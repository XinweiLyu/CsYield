import https from 'node:https'
import {lookup,Resolver} from 'node:dns/promises'
import {isIPv4} from 'node:net'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'

const runNetworkCommand=promisify(execFile)
const apiHost='api.csqaq.com'
const virtualIP=ip=>/^198\.1[89]\./.test(ip)
const lanIP=ip=>/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip)
const publicIP=ip=>isIPv4(ip)&&!virtualIP(ip)&&!lanIP(ip)&&
 !/^(?:0\.|127\.|169\.254\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)&&Number(ip.split('.')[0])<224

// macOS enhanced proxy modes can return a synthetic address even for a
// DIRECT rule. Only consult the active network's own DHCP DNS in this case.
async function routerAnswers(host){
 if(process.platform!=='darwin'||host!==apiHost)return []
 const opts={encoding:'utf8',timeout:1500,maxBuffer:16384}
 const {stdout:route}=await runNetworkCommand('/sbin/route',['-n','get','default'],opts)
 const iface=route.match(/^\s*interface:\s*(en\d+)\s*$/m)?.[1]
 if(!iface)return []
 const {stdout}=await runNetworkCommand('/usr/sbin/ipconfig',['getoption',iface,'domain_name_server'],opts)
 const servers=stdout.split(/[\s,{}]+/).filter(ip=>isIPv4(ip)&&lanIP(ip))
 if(!servers.length)return []
 const resolver=new Resolver({timeout:1800,tries:1})
 resolver.setServers(servers.slice(0,2))
 return resolver.resolve4(host)
}

// Select a consistent member of the current DNS answer set for each new
// connection. Never store a fixed IP or change TLS hostname verification.
export function apiLookup(system=lookup,router=routerAnswers){
 let preferred=''
 async function resolve(host){
  if(host!==apiHost)throw Error('无效的 CSQAQ 主机')
  const records=await system(host,{family:4,all:true})
  const fallback=records[0]?.address
  if(!fallback)throw Error('未解析到 CSQAQ 地址')
  let addresses=records.map(r=>r.address)
  if(virtualIP(fallback)){
   try{addresses=await router(host)}catch{return fallback}
  }
  const valid=addresses.filter(publicIP)
  if(!valid.length)return fallback
  if(!valid.includes(preferred)){
   const numeric=ip=>ip.split('.').reduce((a,v)=>a*256+Number(v),0)
   preferred=valid.sort((a,b)=>numeric(a)-numeric(b))[0]
  }
  return preferred
 }
 return (host,options,callback)=>{
  resolve(host).then(address=>{
   if(options?.all)callback(null,[{address,family:4}])
   else callback(null,address,4)
  },callback)
 }
}

// Dedicated HTTPS sockets for CSQAQ. No environment proxy or global dispatcher.
// This does not modify the OS routing table or override a VPN's routing rules.
const agent=new https.Agent({
 keepAlive:true,maxSockets:1,maxFreeSockets:1,timeout:30000,
 proxyEnv:{},family:4,lookup:apiLookup()
})

export function directCSQAQ(url,{method,headers,body,signal},request=https.request){
 const endpoint=new URL(url)
 if(endpoint.origin!=='https://api.csqaq.com'||endpoint.username||endpoint.password||
    !endpoint.pathname.startsWith('/api/v1/info/')||!['GET','POST'].includes(method))
  throw Error('无效的 CSQAQ 行情地址')
 return new Promise((resolve,reject)=>{
  const req=request(endpoint,{agent,method,headers,signal,family:4,rejectUnauthorized:true},res=>{
   const status=res.statusCode
   // Never forward the authentication header to a redirected destination.
   if(status>=300&&status<400){
    res.resume()
    reject(Error('行情地址返回重定向'))
    return
   }
   res.on('error',reject)
   res.setEncoding('utf8')
   let text=''
   res.on('data',chunk=>{
    text+=chunk
    if(text.length>16*1024*1024)res.destroy(Error('行情响应超出限制'))
   })
   res.on('end',()=>resolve({status,ok:status>=200&&status<300,json:async()=>JSON.parse(text)}))
  })
  req.on('error',reject)
  req.end(body)
 })
}
