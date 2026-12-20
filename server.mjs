import {execFileSync} from 'node:child_process'
import {chartStore} from './charts.mjs'
import http from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {apiClient,marketStore,quote,ApiError} from './market.mjs'
import {unpack} from './core.mjs'
export function configuredToken(envToken, read=execFileSync, os=process.platform) {
 const override=envToken?.trim()
 if(override)return override
 if(os!=='darwin')return ''
 try {
  return read('/usr/bin/security',['find-generic-password','-s','com.skindesk.csqaq','-a','SkinDesk','-w'],
   {encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:20000}).trim()
 }catch{return ''}
}
export function requestFor({id,q,page}){
 const root='https://api.csqaq.com/api/v1/info/'
 if(Number.isSafeInteger(id)&&id>0)return {url:root+'good?id='+id}
 if(typeof q==='string'&&q.trim()&&q.length<=80&&Number.isInteger(page)&&page>=1&&page<=1000)
  return {url:root+'get_page_list',body:{page_index:page,page_size:18,search:q.trim(),filter:{}}}
 throw Error('请输入有效 ID 或关键词和页码')
}
export function makeServer(token,options={}){
 const call=apiClient(token,options.remote,options.interval)
 const charts=chartStore(call,options.chartDir??(options.dir===undefined?undefined:options.dir&&options.dir+'/charts'))
 const market=marketStore(call,options.dir,charts.remember)
 return http.createServer(async(req,res)=>{
  const host='127.0.0.1:'+res.socket.localPort
  const send=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
  if(req.headers.host!==host)return send(403,{error:'仅限本机'})
  if(req.method==='GET'&&req.url==='/'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'})
   return res.end(readFileSync(new URL('./CS2.html',import.meta.url)))
  }
  if(req.method==='GET'&&req.url==='/status')return send(200,{ready:Boolean(token),csqaqTransport:'direct-ipv4',access:call.access()})
  if(req.method!=='POST'||!['/sync','/market','/chart','/cached-asks'].includes(req.url)||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send(403,{error:'仅支持本机网页请求'})
  try{
   let raw=''
   req.setEncoding('utf8')
   for await(const chunk of req){raw+=chunk;if(raw.length>4096)return send(400,{error:'参数过长'})}
   const query=JSON.parse(raw)
   if(req.url==='/cached-asks')return send(200,await charts.cachedAsks())
   if(req.url==='/chart')return send(200,await charts.get(query))
   if(req.url==='/market')return send(200,market.handle(query))
   if(!token)return send(401,{error:'启动时未配置 ApiToken'})
   const request=requestFor(query)
   const x=await call(request)
   if(request.body){
    if(!Array.isArray(x.data?.data))throw Error()
    return send(200,x.data.data.slice(0,18).map(({id,name})=>({id:Number(id),name})))
   }
   const a=unpack(x)[0]
   if(+a.id!==query.id)throw Error()
   return send(200,quote(a))
  }catch(e){
   if(e instanceof ApiError)return send(e.status,{error:e.message})
   return send(502,{error:'同步失败，请检查网络、参数或返回格式。已保留旧数据。'})
  }
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const token=configuredToken(process.env.CSQAQ_TOKEN)
 delete process.env.CSQAQ_TOKEN
 makeServer(token).on('error',e=>console.error(e.code==='EADDRINUSE'?'端口已占用，请检查现有窗口':'启动失败')).listen(17362,'127.0.0.1',()=>{
 console.log('请在浏览器打开 http://127.0.0.1:17362/   按 Control+C 停止')
 console.log(token?'已读取令牌，打开市场筛选页即可加载行情。':'无令牌模式，可查看快照及手动导入。')
 })
}
