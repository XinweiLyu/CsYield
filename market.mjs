import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'
import {unpack} from './core.mjs'
import {directCSQAQ} from './direct.mjs'

export const categories=['匕首','手套','步枪','手枪','微型冲锋枪','探员']
export const pageSize=500
const numeric=['statistic','turnover_number','yyyp_transfer_price','yyyp_lease_annual','yyyp_long_lease_annual','sell_price_rate_1','sell_price_rate_7','sell_price_rate_30','yyyp_lease_num','yyyp_lease_price','yyyp_long_lease_price',
 ...['yyyp','buff'].flatMap(p=>['sell_price','buy_price','sell_num','buy_num'].map(f=>p+'_'+f))]
const marketStamp=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'})
export function quote(item,group){
 const safe={id:Number(item.id),name:item.name}
 for(const key of ['img','exterior_localized_name','type_localized_name','period_at']){
  if(typeof item[key]==='string')safe[key]=item[key].slice(0,500)
 }
 for(const key of numeric){
  const v=item[key]
  if(v!=null&&v!==''&&Number.isFinite(+v)&&(key.startsWith('sell_price_rate')||+v>=0))safe[key]=+v
 }
 if(group){
  safe.type_localized_name=group==='步枪'&&/^(AWP|SSG 08|SCAR-20|G3SG1)\s/i.test(item.name)?'狙击步枪':group
  safe.stamp=marketStamp.format(Date.now())
  safe.origin='CSQAQ 榜单'
 }
 return unpack([safe])[0]
}
export function feedRequest(group,page,order='价格_售价_降序'){
 if(!categories.includes(group)||!Number.isInteger(page)||page<1||page>100)throw Error('无效分类或分页')
 return {url:'https://api.csqaq.com/api/v1/info/get_rank_list',body:{
  page_index:page,page_size:pageSize,show_recently_price:false,filter:{'类型':['不限_'+group],'排序':[order]}}}
}
export class ApiError extends Error{
 constructor(status,message){super(message);this.status=status}
}
class WhitelistError extends ApiError{
 constructor(ip,previous){
  const changed=ip&&previous&&ip!==previous
  const message=changed?'连续两次出口不同（'+previous+'、'+ip+'），请先检查网络出口是否稳定。':
   (ip?'本次出口为 '+ip+'。':'')+'请在「数据管理」检测连接后核对白名单。'
  super(401,'CSQAQ 白名单不匹配。'+message)
  this.ip=ip
 }
}
export function apiClient(token,remote=directCSQAQ,interval=1150){
 let tail=Promise.resolve(),next=0,access=null
 async function perform({url,body}){
  if(!token)throw new ApiError(401,'请在本机服务中配置 CSQAQ 令牌')
  await delay(Math.max(0,next-Date.now()))
  next=Date.now()+interval
  const r=await remote(url,{redirect:'error',signal:AbortSignal.timeout(30000),method:body?'POST':'GET',
    headers:{ApiToken:token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
  const x=await r.json().catch(()=>null)
  if(!r.ok||+x?.code!==200){
   const status=r.ok?(Number(x?.code)||502):r.status
   const msg=String(x?.msg||'')
   if(status===401&&/(?:IP.*(?:不符|不匹配|白名单|未绑定)|白名单.*(?:IP|不符|不匹配))/i.test(msg)){
    const ips=msg.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)||[]
    const ip=ips.length===1&&ips[0].split('.').every(n=>Number(n)<=255)?ips[0]:undefined
    throw new WhitelistError(ip)
   }
   throw new ApiError(status>=400&&status<=599?status:422,'CSQAQ 返回 '+status+(status===429?'，请稍后重试':'，请核对接口权限或网络。'))
  }
  return x
 }
 // Recheck only an explicitly reported IP mismatch on the same read-only
 // market request. Neither path can change the account or the network route.
 async function read(request){
  let first
  try{
   const result=await perform(request).catch(err=>{
    if(!(err instanceof WhitelistError)||!request.url.startsWith('https://api.csqaq.com/api/v1/info/'))throw err
    first=err
    return perform(request)
   })
   access={ok:true,at:Date.now(),rechecked:!!first}
   return result
  }catch(e){
   const error=e instanceof WhitelistError?new WhitelistError(e.ip,first?.ip):e
   access={ok:false,at:Date.now(),message:error instanceof ApiError?error.message:'行情请求未完成，请检查网络。'}
   throw error
  }
 }
 const call=request=>{
  const result=tail.then(()=>read(request))
  tail=result.catch(()=>{})
  return result
 }
 call.access=()=>access
 return call
}
export async function collect(group,call,report=()=>{},stopped=()=>false,order){
 const rows=new Map()
 for(let page=1;page<=100;page++){
  if(stopped())return null
  const result=await call(feedRequest(group,page,order))
  const list=result?.data?.data
  if(!Array.isArray(list))throw Error('返回格式错误')
  if(!list.length){
   if(!rows.size&&!order)throw new ApiError(502,group+'未返回任何行情，请稍后重试。')
   return [...rows.values()]
  }
  const before=rows.size
  for(const a of list){
   const row=quote(a,group)
   rows.set(row.id,row)
  }
  if(rows.size===before)throw new ApiError(502,'接口返回重复页，未能确认列表末尾。')
  report([...rows.values()],page)
 }
 throw new ApiError(502,'分页达到上限，未能确认列表末尾。')
}
export function combine(prices,rentals){
 const all=new Map(prices.map(r=>[r.id,r]))
 for(const row of rentals)all.set(row.id,{...all.get(row.id),...row})
 return [...all.values()]
}
export function marketStore(call,dir=join(homedir(),'.skindesk','market-v5'),remember=null){
 const groups=new Map(),files=group=>join(dir,group+'.json')
 let stage='',active=null,error='',stopping=false,queue=[],page=0,received=0,revision=0,failedWhitelist=false
 for(const group of categories){
  try{
   const file=JSON.parse(readFileSync(files(group),'utf8'))
   if(file.group===group&&file.rows?.length&&file.time>0){
    file.rows.forEach(a=>unpack([a]))
    groups.set(group,{...file,rev:++revision})
   }
  }catch{}
 }
 function publish(group,rows,complete){
  const data={group,rows,time:Date.now(),complete}
  if(complete&&remember){
   const old=groups.get(group)
   try{remember(old?.complete?[...old.rows,...rows]:rows)}catch{error='行情已更新，未能保存历史快照。'}
  }
  groups.set(group,{...data,rev:++revision})
  if(complete&&dir){
   mkdirSync(dir,{recursive:true,mode:0o700})
   const path=files(group),tmp=path+'.'+process.pid+'.tmp'
   writeFileSync(tmp,JSON.stringify(data),{mode:0o600})
   renameSync(tmp,path)
  }
 }
 async function run(){
  try{
   while(queue.length&&!stopping){
    active=queue.shift()
    stage='售价';page=0;received=0
    const keep=groups.get(active)?.complete
    const rows=await collect(active,call,(batch,p)=>{
     received=batch.length;page=p
     if(!keep)publish(active,batch,false)
    },()=>stopping)
    if(!rows||stopping)break
    stage='在租量';page=0;received=0
    const rentals=await collect(active,call,(batch,p)=>{
     received=batch.length;page=p
    },()=>stopping,'在租数量_降序')
    if(rentals&&!stopping)publish(active,combine(rows,rentals),true)
   }
  }catch(e){
   failedWhitelist=e instanceof WhitelistError
   error=e instanceof ApiError?e.message:e?.code==='EACCES'?'无法保存行情，请检查缓存目录权限。':'行情更新中断，请检查网络或接口返回格式。'
  }finally{queue=[];active=null;stopping=false}
 }
 const epoch=Date.now().toString(36)+'-'+process.pid
 function handle({action,group='',known={},force=false}){
  if(group&&!categories.includes(group))throw new ApiError(400,'分类无效')
  if(action==='stop'){stopping=!!active;queue=[]}
  else if(action==='start'){
   const add=(group?[group]:categories).filter(g=>g!==active&&(force||!groups.get(g)?.complete||Date.now()-groups.get(g).time>3600000))
   queue=[...new Set([...add,...queue])]
   if(!active&&queue.length){error='';failedWhitelist=false;void run()}
  }else if(action!=='read')throw new ApiError(400,'无效的行情操作')
  const access=call.access?.()
  if(failedWhitelist&&access?.ok){
   failedWhitelist=false
   error='CSQAQ 连接已恢复。上次行情更新中断，请重新获取。'
  }
  return {active,stage,stopping,queue,error,failedWhitelist,access,page,received,groups:[...groups.values()].map(({rows,group,complete,time,rev})=>{
   const version=epoch+'-'+rev
   return {group,complete,time,version,count:rows.length,rows:known?.[group]===version?undefined:rows}
  })}
 }
 return {handle}
}
