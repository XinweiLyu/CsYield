import test from 'node:test'
import assert from 'node:assert/strict'
const s=await import('./server.mjs').catch(()=>({}))
test('only positive CSQAQ ids allowed and list search uses a bounded page',()=>{
 assert.throws(()=>s.requestFor({id:-1}))
 assert.throws(()=>s.requestFor({id:'1&x'}))
 assert.equal(s.requestFor({id:7452}).url,'https://api.csqaq.com/api/v1/info/good?id=7452')
 assert.deepEqual(s.requestFor({q:'手套',page:2}).body,{page_index:2,page_size:18,search:'手套',filter:{}})
})
test('local service rejects cross-origin posts and identifies missing token before network access',async()=>{
 const srv=s.makeServer('',0);await new Promise(ok=>srv.listen(0,'127.0.0.1',ok))
 try{
 const root='http://127.0.0.1:'+srv.address().port
 for(const [origin,status] of [['https://example.org',403],[root,401]]){
  const res=await fetch(root+'/sync',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{"id":7452}'})
  assert.equal(res.status,status)
 }
 }finally{srv.close()}
})
test('use an explicit environment setting before the macOS Keychain entry',()=>{
 assert.equal(s.configuredToken(' manual ',()=>{throw Error('unexpected lookup')}),'manual')
})
test('on Mac load only the SkinDesk item and gracefully handle missing credentials',()=>{
 const check=(file,args,opts)=>{
   assert.equal(file,'/usr/bin/security')
   assert.deepEqual(args,['find-generic-password','-s','com.skindesk.csqaq','-a','SkinDesk','-w'])
   return ' test-fixture\n'
 }
 assert.equal(s.configuredToken('',check,'darwin'),'test-fixture')
 assert.equal(s.configuredToken('',()=>{throw Error()},'darwin'),'')
 assert.equal(s.configuredToken('',check,'linux'),'')
})

import {directCSQAQ,apiLookup} from './direct.mjs'
import https from 'node:https'
import {EventEmitter} from 'node:events'
import {Readable} from 'node:stream'

function resolveAPI(resolve,host='api.csqaq.com'){
 return new Promise((ok,fail)=>resolve(host,{family:4},(err,ip)=>err?fail(err):ok(ip)))
}
test('only the official origin uses a stable current DNS answer, without pinning removed addresses',async()=>{
 let answers=['203.0.113.30','203.0.113.8']
 const resolve=apiLookup(async()=>[{address:'198.18.3.4'}],async()=>answers)
 assert.equal(await resolveAPI(resolve),'203.0.113.8')
 answers=['203.0.113.8','203.0.113.1','203.0.113.30']
 assert.equal(await resolveAPI(resolve),'203.0.113.8')
 answers=['203.0.113.30','203.0.113.1']
 assert.equal(await resolveAPI(resolve),'203.0.113.1')
 await assert.rejects(resolveAPI(resolve,'test.invalid'),/无效/)
})
test('normal system DNS does not use a router override and synthetic answers fall back safely',async()=>{
 let calls=0
 const resolve=apiLookup(async()=>[{address:'203.0.113.22'}],async()=>{calls++;return []})
 assert.equal(await resolveAPI(resolve),'203.0.113.22')
 assert.equal(calls,0)
 const system=async()=>[{address:'198.19.0.2'}]
 assert.equal(await resolveAPI(apiLookup(system,async()=>{throw Error('offline')})),'198.19.0.2')
 assert.equal(await resolveAPI(apiLookup(system,async()=>['127.0.0.1','10.0.0.1','198.18.0.2'])),'198.19.0.2')
})

test('dedicated HTTPS agent applies only to CSQAQ with normal certificate verification',async()=>{
 const observed=[]
 const transport=(url,opts,cb)=>{
  const req=new EventEmitter()
  req.end=body=>{
   observed.push({url,opts,body})
   const res=Readable.from(['{"code":','200}'])
   res.statusCode=200;cb(res)
  }
  return req
 }
 for(const args of [{id:3},{q:'test',page:1}]){
  const {url,body}=s.requestFor(args)
  const response=await directCSQAQ(url,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined},transport)
  assert.deepEqual(await response.json(),{code:200})
 }
 assert.equal(observed.length,2)
 assert.equal(observed[0].opts.agent,observed[1].opts.agent)
 assert.notEqual(observed[0].opts.agent,https.globalAgent)
 assert.deepEqual(observed[0].opts.agent.options.proxyEnv,{})
 assert.equal(observed[0].opts.family,4)
 assert.equal(observed[0].opts.rejectUnauthorized,true)
 assert.equal(JSON.parse(observed[1].body).search,'test')
})
test('refuse external destinations and redirects',async()=>{
 const opts={method:'GET'}
 for(const url of ['http://api.csqaq.com/api/v1/info/good','https://api.csqaq.com.example.org/api/v1/info/good','https://api.csqaq.com/api/v1/sys/bind_local_ip']){
  assert.throws(()=>directCSQAQ(url,opts),/无效/)
 }
 let calls=0
 const redirect=(_url,_options,cb)=>{
  const req=new EventEmitter()
  req.end=()=>{calls++;cb({statusCode:302,resume(){}})}
  return req
 }
 await assert.rejects(()=>directCSQAQ(s.requestFor({id:1}).url,opts,redirect),/重定向/)
 assert.equal(calls,1)
})
