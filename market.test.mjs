import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {apiClient,ApiError,collect,combine,feedRequest,marketStore,quote} from './market.mjs'
import {quoteFlags,sortMarket} from './rental.mjs'
import {compare} from './decision.mjs'
const row=id=>({name:'示例（★） | 测试 (略有磨损)',id,yyyp_sell_price:500,yyyp_lease_price:2,yyyp_sell_num:10})
const response=data=>({code:200,data:{current_page:1,data}})
async function finish(store){
 for(let i=0;i<50;i++){
  const info=store.handle({action:'read'})
  if(!info.active)return info
  await new Promise(ok=>setImmediate(ok))
 }
 throw Error('同步未结束')
}
test('two rank feeds have independent coverage and duplicate IDs merge once',async()=>{
 const calls=[]
 const mock=async({body})=>{
  calls.push(body)
  const page=body.page_index
  if(page===1)return response(Array.from({length:500},(_,i)=>row(i+1)))
  if(page===2)return response([row(500),row(501)])
  return response([])
 }
 const a=await collect('匕首',mock)
 assert.equal(a.length,501)
 assert.deepEqual(calls.map(x=>x.page_index),[1,2,3])
 assert.deepEqual(calls[0].filter['类型'],['不限_匕首'])
 const both=combine(a,[{...row(501),yyyp_lease_num:55},row(502)])
 assert.equal(both.length,502)
 assert.equal(both.find(x=>x.id===501).yyyp_lease_num,55)
 assert.equal(both[0].yyyp_lease_num,undefined)
 assert.equal(both[0].type_localized_name,'匕首')
})
test('do not stop at 3000 entries or the first short page',async()=>{
 const list=await collect('手套',async({body:{page_index:p}})=>response(p>8?[]:Array.from({length:400},(_,i)=>row((p-1)*400+i+1))))
 assert.equal(list.length,3200)
})
test('duplicate pages, unknown groups and API errors never masquerade as complete lists',async()=>{
 await assert.rejects(()=>collect('匕首',async()=>response([row(1)])),/重复页/)
 await assert.rejects(()=>collect('匕首',async()=>response([])),/未返回/)
 assert.throws(()=>feedRequest('其他',1))
 assert.throws(()=>feedRequest('匕首',-2))
 const clean=quote({...row(1),name:'AWP | 测试',extra:'ignore'},'步枪')
 assert.equal(clean.type_localized_name,'狙击步枪')
 assert.ok(!('extra' in clean))
})
test('rate client only displays the provider-reported IP on a mismatch',async()=>{
 const client=apiClient('fixture',async()=>new Response(JSON.stringify({code:401,msg:'IP 与绑定不符 192.0.2.12 fixture'}),{status:401}),0)
 await assert.rejects(()=>client(feedRequest('手套',1)),e=>e.status===401&&e.message.includes('192.0.2.12')&&!e.message.includes('fixture'))
})
test('an intermittent IP mismatch rechecks only the original read and preserves queue order',async()=>{
 const requests=[]
 const client=apiClient('fixture',async(url,{body})=>{
  requests.push([url,body])
  return Response.json(requests.length===1?{code:401,msg:'IP 与绑定不符 192.0.2.12'}:response([]))
 },0)
 const a=feedRequest('手套',1),b=feedRequest('手套',2)
 await Promise.all([client(a),client(b)])
 assert.deepEqual(requests,[a,a,b].map(q=>[q.url,JSON.stringify(q.body)]))
 assert.equal(client.access().ok,true)
})
test('other authorization errors and rate limits do not trigger a recheck',async()=>{
 for(const code of [401,403,429]){
  let calls=0
  const client=apiClient('fixture',async()=>{calls++;return Response.json({code,msg:'Token 无效 fixture'})},0)
  await assert.rejects(()=>client(feedRequest('手套',1)),{status:code})
  assert.equal(calls,1)
  assert.doesNotMatch(JSON.stringify(client.access()),/fixture|白名单/)
 }
})
test('two distinct reported exits stop the update, a fresh successful read clears the old whitelist warning only',async()=>{
 let calls=0
 const client=apiClient('fixture',async()=>{
  calls++
  return Response.json(calls<=2?{code:401,msg:'白名单 IP 不匹配 192.0.2.'+calls+' fixture'}:response([row(1)]))
 },0)
 const store=marketStore(client,null)
 store.handle({action:'start',group:'手套'})
 while(store.handle({action:'read'}).active)await new Promise(r=>setTimeout(r,5))
 const failed=store.handle({action:'read'})
 assert.equal(calls,2)
 assert.equal(failed.failedWhitelist,true)
 assert.match(failed.error,/连续两次出口不同/)
 assert.doesNotMatch(JSON.stringify(failed),/fixture/)
 await client(feedRequest('手套',1))
 const after=store.handle({action:'read'})
 assert.equal(after.failedWhitelist,false)
 assert.match(after.error,/连接已恢复.*中断/)
 assert.equal(after.groups.length,0)
})
test('cache survives restarts and failed, stopped or incomplete refreshes',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'sd-test-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 let error=false
 const call=async({body})=>{
  if(body.page_index>1)return response([])
  if(body.filter['排序'][0]==='在租数量_降序'){
   if(error)throw new ApiError(401,'白名单不匹配')
   return response([{...row(2),yyyp_lease_num:20},row(3)])
  }
  return response([row(1),row(2)])
 }
 const store=marketStore(call,dir)
 store.handle({action:'start',group:'匕首'})
 const good=(await finish(store)).groups[0]
 assert.equal(good.count,3)
 assert.equal(good.complete,true)
 const reload=marketStore(call,dir)
 error=true
 reload.handle({action:'start',group:'匕首',force:true})
 const info=await finish(reload)
 assert.match(info.error,/白名单/)
 assert.deepEqual(info.groups[0].rows,good.rows)
 const known={匕首:info.groups[0].version}
 assert.equal(reload.handle({action:'read',known}).groups[0].rows,undefined)
 reload.handle({action:'start',group:'匕首',force:true})
 reload.handle({action:'stop'})
 assert.deepEqual((await finish(reload)).groups[0].rows,good.rows)
})
test('risk display order is optional, keeps every item and places unknown returns last',()=>{
 const a={id:1,lease:1,sell:9,short:20,sRate:180},b={id:2,lease:50,sell:50,short:2,sRate:15},c={id:3,sRate:null}
 assert.equal(quoteFlags(a,'sRate').length,2)
 assert.deepEqual(sortMarket([a,b,c],'sRate',true,true),[b,a,c])
 assert.deepEqual(sortMarket([a,b,c],'sRate',true,false),[a,b,c])
 assert.deepEqual(sortMarket([c,a,b],'sRate',false,false),[b,a,c])
})
test('relative returns exclude the current row and ignore missing monthly prices',()=>{
 const rows=compare([null,-8,1,5,11].map((month,i)=>({name:'同款 | 涂装'+i,wear:'略有磨损',month})))
 assert.deepEqual(rows.map(x=>x.relative),[null,-13,-4,4,10])
 assert.equal(rows[0].peers[0].length,4)
})
