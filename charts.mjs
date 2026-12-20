import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {readdir,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {trendKeys,trendValue,quoteTime,trendDay,snapshotValue} from './trends.mjs'
import {ApiError} from './market.mjs'

export function chartRequest({id,key,platform}){
 const fixed=Object.hasOwn(trendKeys,key)?trendKeys[key][4]:null
 if(!Number.isSafeInteger(id)||id<1||typeof key!=='string'||fixed===null||!(fixed?fixed===platform:[1,2].includes(platform)))
  throw new ApiError(400,'无效的饰品、指标或平台')
 return {url:'https://api.csqaq.com/api/v1/info/chart',body:{good_id:String(id),key,platform,period:'1095',style:'all_style'}}
}
export function parseChart(data,key){
 const {timestamp,main_data:values}=data??{}
 if(!Array.isArray(timestamp)||!Array.isArray(values)||timestamp.length!==values.length)throw new ApiError(502,'图表时间与数值无法对应')
 const series=new Map()
 for(let i=0;i<Math.min(timestamp.length,values.length);i++){
  const raw=+timestamp[i],t=raw<1e11?raw*1000:raw
  if(!Number.isSafeInteger(t)||t<1325376000000||t>Date.now()+86400000)continue
  const value=trendValue(key,values[i])
  if(value!==null)series.set(t,value)
 }
 return [...series].sort((a,b)=>a[0]-b[0])
}
function load(path){try{return JSON.parse(readFileSync(path,'utf8'))}catch{return null}}
function store(dir,path,value){
 mkdirSync(dir,{recursive:true,mode:0o700})
 const tmp=path+'.'+process.pid+'.tmp'
 writeFileSync(tmp,JSON.stringify(value),{mode:0o600})
 renameSync(tmp,path)
}
// Keep real observations even when a later update cannot reach the chart endpoint.
// One file per ID bucket. Each day retains its first and most recent observation.
const fields=Object.entries(trendKeys).flatMap(([,v])=>v[4]?[v[3]]:['yyyp_'+v[3],'buff_'+v[3]])
export function chartStore(call,dir=join(homedir(),'.skindesk','charts-v8')){
 const pending=new Map()
 const file=name=>dir?join(dir,name+'.json'):''
 const bucket=id=>'snap-'+id%128
 const recent=new Map()
 function remember(rows){
  if(!dir)return
  const updates=new Map()
  for(const row of rows){
   const time=quoteTime(row.stamp)
   if(!Number.isFinite(time))continue
   const key=bucket(row.id)
   if(!updates.has(key))updates.set(key,load(file(key))||{})
   const block=updates.get(key)
   const history=block[row.id]??=[]
   const day=trendDay(time)
   const item=[time,...fields.map(k=>row[k]??null)]
   const older=history.filter(p=>trendDay(p[0])>=day-30&&trendDay(p[0])!==day)
   const today=history.filter(p=>trendDay(p[0])===day&&p[0]!==time).concat([item]).sort((a,b)=>a[0]-b[0])
   block[row.id]=older.concat(today.length>1?[today[0],today.at(-1)]:today)
  }
  for(const [key,block] of updates)store(dir,file(key),block)
 }
 function observations(id,key,platform){
  const history=load(file(bucket(id)))?.[id]||[]
  return history.map(([t,...values])=>[t,snapshotValue(Object.fromEntries(fields.map((k,i)=>[k,values[i]])),key,platform)]).filter(p=>p[1]!==null)
 }
 async function get(query){
  const request=chartRequest(query),{id,key,platform,refresh}=query
  const tag=[id,platform,key].join('-')
  const cached=recent.get(tag)||load(file(tag))
  const local=observations(id,key,platform)
  if(!refresh&&cached&&Date.now()-cached.fetched<3600000)return {...cached,local,cached:true}
  if(pending.has(tag))return pending.get(tag)
  if(pending.size>=10)throw new ApiError(429,'图表请求较多，请稍后再试')
  const job=(async()=>{
   try{
    const response=await call(request)
    const points=parseChart(response.data,key)
    if(!points.length)throw new ApiError(404,'接口未返回该指标的有效历史点')
    const result={points,fetched:Date.now()}
    if(recent.size>=60)recent.delete(recent.keys().next().value)
    recent.set(tag,result)
    try{if(dir)store(dir,file(tag),result)}catch{return {...result,local,warning:'历史数据未能写入本机缓存'}}
    return {...result,local}
   }catch(err){
    return {...(cached||{points:[]}),local,cached:!!cached,warning:err instanceof ApiError?err.message:'图表连接失败，请稍后重试',status:err instanceof ApiError?err.status:502}
   }
  })()
  pending.set(tag,job)
  try{return await job}finally{pending.delete(tag)}
 }
 // Hydrate the comparison table from prior chart downloads. No upstream calls.
 async function cachedAsks(){
  if(!dir)return []
  const paths=(await readdir(dir).catch(()=>[])).filter(name=>/^\d+-[12]-sell_price\.json$/.test(name))
  const result=[],cutoff=Date.now()-32*86400000
  for(let i=0;i<paths.length;i+=16){
   await Promise.all(paths.slice(i,i+16).map(async name=>{
    try{
     const {points,fetched}=JSON.parse(await readFile(join(dir,name),'utf8'))
     const values=points.filter(([t,v])=>Number.isSafeInteger(t)&&t>=cutoff&&Number.isFinite(v)&&v>0).slice(-64)
     if(values.length&&Number.isFinite(fetched))result.push([name.slice(0,-5),fetched,values])
    }catch{} // Skip unreadable entries without losing the remaining market.
   }))
  }
  return result
 }
 return {get,remember,cachedAsks}
}
