// Beijing calendar dates. Missing observations never count as zero.
const ONE_DAY=86400000
export function dateNumber(date){
 const t=Date.parse(date+'T00:00:00Z')
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==date)throw Error('日期请按 YYYY-MM-DD 填写')
 return t/ONE_DAY
}
export function dayName(n){return new Date(n*ONE_DAY).toISOString().slice(0,10)}
export function readRentals(text,ids,channel,scope,from,to){
 const lines=text.trim().replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim())
 const parts=s=>s.split(/[,，\t]/).map(v=>v.trim().replace(/^"(.*)"$/,'$1'))
 if(!lines.length||lines.length>50001)throw Error('请提供 1 至 50,000 行数据')
 const header=parts(lines[0])
 if(/^(id|饰品ID)$/i.test(header[0]))lines.shift()
 const byId={},orders=new Set()
 const range=scope==='orders'
 if(range&&(dateNumber(to)<dateNumber(from)||dateNumber(to)-dateNumber(from)>365))throw Error('请填写连续的订单覆盖区间，最长 366 天')
 let count=0
 for(const [i,line] of lines.entries()){
  const a=parts(line),id=Number(a[0])
  const fail=msg=>{throw Error('数据第 '+(i+1)+' 行，'+msg)}
  if(!ids.has(id))fail('找不到饰品 ID，请先导入对应行情')
  const series=byId[id]??={}
  if(range){
   const [,key,date,term,n,g,status]=a
   if(a.length!==7||!key||!['short','long'].includes(term)||!['active','settled','cancelled','renewal'].includes(status))fail('请按订单模板填写')
   const d=dateNumber(date)
   if(date<from||date>to)fail('起租日超出声明的覆盖区间')
   const unique=id+'|'+key
   if(orders.has(unique))fail('订单编号重复')
   orders.add(unique)
   if(!['active','settled'].includes(status))continue
   if(!Number.isInteger(+n)||+n<1||+n>365||!Number.isFinite(+g)||+g<=0||+g>1e9)fail('核对租期和租金')
   const arr=series[d]??=[0,0,0,0]
   const j=term==='short'?0:1
   arr[j]++;arr[j+2]=Math.round((arr[j+2]+Number(g))*100)/100
   // Keep daily rates and terms for like-for-like pricing. Discard order numbers.
   ;(arr[4]??=[]).push([j,+n,Math.round(1e4*Number(g)/Number(n))/1e4])
   count++
  }else{
   const d=dateNumber(a[1])
   if(series[d])fail('同件同日重复')
   if(![4,6,7].includes(a.length))fail('请使用每日汇总模板')
   if(a.slice(2).every(x=>x==='')){
    if(!Object.keys(series).length)delete byId[id]
    continue
   }
   const values=a.slice(2,4).map(v=>v===''?null:Number(v))
   if(values.some(v=>v!=null&&(!Number.isInteger(v)||v<0||v>1e7))||values.every(v=>v==null))fail('新租单数须为非负整数，未知留空')
   for(let j=0;j<2;j++){
    const value=a[4+j]
    const money=value==null||value===''?(values[j]===0?0:null):Number(value)
    if(money!=null&&(!Number.isFinite(money)||money<0||money>1e10||values[j]===null||values[j]===0&&money>0))fail('核对租金总额与单数')
    values.push(money)
   }
   if(a[6]){
    const used=[0,0]
    values.push(a[6].split('|').map(record=>{
     const [kind,n,rate]=record.split(':').map(Number)
     if(![0,1].includes(kind)||!Number.isInteger(n)||n<1||n>365||!(rate>0)||!Number.isFinite(rate)||++used[kind]>values[kind])fail('核对按租期保存的订单日租')
     return [kind,n,rate]
    }))
   }
   series[d]=values;count++
  }
 }
 if(!Object.keys(byId).length)throw Error('文件中没有可导入的记录')
 if(range)for(const series of Object.values(byId))for(let d=dateNumber(from);d<=dateNumber(to);d++)series[d]??=[0,0,0,0]
 const dates=Object.values(byId).flatMap(s=>Object.keys(s).map(Number))
 return {channel,byId,count,cutoff:dayName(dates.reduce((a,b)=>Math.max(a,b)))}
}
export function windowStats(series={},date,tier='both',n=30){
 const end=dateNumber(date),idx=tier==='both'?[0,1]:[tier==='short'?0:1]
 let count=0,gross=0,covered=0,priced=0
 for(let i=0;i<n;i++){
  const d=series[end-i]
  if(!d||idx.some(k=>d[k]==null))continue
  covered++
  for(const k of idx)count+=d[k]
  if(idx.every(k=>d[k+2]!=null)){
   priced++
   for(const k of idx)gross+=d[k+2]
  }
 }
 return {covered,count:covered===n?count:null,gross:priced===n?Math.round(gross*100)/100:null,
  mean:covered===n?Math.round(count/n*100)/100:null}
}
const wearLabels=['崭新出厂','略有磨损','久经沙场','破损不堪','战痕累累']
const roundRate=x=>Math.round((x+1e-9)*100)/100
const toCents=x=>Math.floor(x*100+1e-7)/100
const midpoint=values=>{
 const v=values.filter(x=>Number.isFinite(x)&&x>0).sort((a,b)=>a-b)
 return v.length?(v[v.length>>1]+v[(v.length-1)>>1])/2:null
}
// Drop only the wear suffix. Preserve finish, phase, base item, souvenir and StatTrak.
export function wearIndex(rows){
 const index=new Map()
 for(const r of rows){
  if(!wearLabels.includes(r.wear)||!r.name.includes('|'))continue
  const identity=r.name.replace(/\s*[(（](崭新出厂|略有磨损|久经沙场|破损不堪|战痕累累)[)）]\s*$/,'').trim()
  const key=[r.type,r.edition,identity].join('\t')
  if(!index.has(key))index.set(key,[])
  const peers=index.get(key)
  peers.push(r)
  r.wearPeers=peers
 }
 return index
}
export function verifyOrders(series,date,tier,windowDays,days){
 const span=[1,7,30].includes(windowDays)?windowDays:7
 let minimum=null,covered=0
 const prices=[]
 if(series){
  const j=tier==='short'?0:1,end=dateNumber(date)
  for(let i=0;i<span;i++){
   const d=series[end-i]
   if(!Number.isSafeInteger(d?.[j])||d[j]<0)continue
   covered++
   minimum=minimum==null?d[j]:Math.min(minimum,d[j])
   for(const v of d[4]||[]){
    const [kind,n,rate]=v
    if(kind===j&&days===n&&rate>0)prices.push(rate)
   }
  }
 }
 const complete=covered===span
 return {span,covered,minimum:complete?minimum:null,pass:complete&&minimum>10,
  count:prices.length,actual:prices.length>10?midpoint(prices):null}
}
export function referenceRent(row,tier,observed){
 const groups=new Map()
 for(const peer of row.wearPeers||[]){
  if(peer.wear===row.wear||!(peer[tier]>0))continue
  if(!groups.has(peer.wear))groups.set(peer.wear,[])
  groups.get(peer.wear).push(peer[tier])
 }
 const field=midpoint(groups.get('久经沙场')||[])
 const other=groups.size>=2?midpoint([...groups.values()].map(midpoint)):null
 const raw=row[tier]
 const candidates=[raw,other,field,observed].filter(x=>x>0)
 const ref=raw>0?toCents(Math.min(...candidates)):null
 return {field,other,peers:groups.size,ref:ref>0?ref:null,adjusted:raw>0&&ref<raw}
}
export function termLimits(p,t){
 return t==='short'?[Math.max(7,p.minDays),Math.min(p.maxDays,p.threshold-1,365)]:
  [Math.max(7,p.minDays,p.threshold),Math.min(p.maxDays,365)]
}
// 0 CD models a successful platform handoff. Ordinary returns remain protected.
export function handoffGap(p){
 return p.handoff==='vip'&&p.allowance!==0?Math.round(7*(100-(p.handoffPct??100))*100)/10000:7
}
// A transfer consumes the next contract's gross rent. Cap expected successful transfers.
export function quotaGap(p,n,wait,rate){
 const gap=handoffGap(p)
 if(p.handoff!=='vip'||p.allowance==null||!rate)return gap
 const transfers=Math.floor((p.allowance+1e-8)/(rate*n))
 const cycle=n+wait+p.grace/24+7
 return Math.max(gap,7*(1-Math.min(1,transfers*cycle/(365+7*transfers))))
}
function finishedContracts(days,p,cycle,gap){
 return Math.max(0,Math.floor((days-p.shipping-7+gap+1e-8)/cycle))
}
function afterFees(p,rate,n){
 const wallet=toCents(rate*n*(1-p.rentFee/100))
 return toCents(wallet*(1-(p.withdraw||0)/100))
}
// Compare a fixed 90-day holding period, without turning an unverified quote into annual earnings.
export function compareHandoffs(r,p,t){
 const key=t==='long'?'l':'s',n=p[t+'Days']
 const rate=r[key+'Ref'],[lo,hi]=termLimits(p,t)
 if(!rate||!Number.isInteger(n)||n<lo||n>hi)return null
 const period=90,net=afterFees(p,rate,n),normalNet=afterFees({...p,rentFee:p.baseFee??p.rentFee},rate,n)
 const count=gap=>finishedContracts(period,p,n+p[t+'Wait']+p.grace/24+gap,gap)
 const normal=count(7),vip=count(quotaGap({...p,handoff:'vip'},n,p[t+'Wait'],rate))
 const cost=roundRate((p.memberFee||0)*12*period/365)
 return {normal,vip,cost,base:roundRate(normalNet*normal),member:roundRate(net*vip-cost),
  delta:roundRate((net*vip-normalNet*normal)-cost),breakEven:toCents((vip*net-normal*normalNet)*365/period/12)}
}
export function rentalMetrics(r,s,series,date,uu=undefined){
 const out={},p=s.plan
 for(const n of [1,7,30]){
  const w=series?windowStats(series,date,s.tier,n):{count:null,gross:null,mean:null,covered:0}
  out['volume'+n]=w.count;out['amount'+n]=w.gross;out['mean'+n]=w.mean;out['coverage'+n]=w.covered
 }
 // Volume counts must come from the requested venue and the exact ID. Never substitute inventory.
 const proof=uu===undefined?(s.market==='b'?null:series):uu
 for(const t of ['short','long']){
  const n=p[t+'Days'],k=t==='short'?'s':'l',cost=r.price+p.buyCost
  const gate=verifyOrders(proof,date,t,s.verifyDays,n)
  const basis=referenceRent(r,t,gate.actual)
  const rate=basis.ref
  const [lo,hi]=termLimits(p,t)
  const allowed=Number.isInteger(n)&&n>=lo&&n<=hi
  const wait=p[t+'Wait'],grace=p.grace/24
  const gap=quotaGap(p,n,wait,rate)
  const cycle=n+gap+wait+grace
  const annualFee=p.handoff==='vip'?(p.memberFee||0)*12:0
  const net=allowed&&rate?afterFees(p,rate,n):null
  const can=net!=null&&r.price>0&&cost>0
  const firstOrders=can?finishedContracts(365,p,cycle,gap):null
  out[k+'Check']=gate
  out[k+'Basis']=basis
  out[k+'MinDaily']=gate.minimum
  out[k+'Ref']=rate
  out[k+'Ratio']=r.price&&rate?+((100*rate/r.price).toFixed(4)):null
  out[k+'Net']=net==null?null:roundRate(net-annualFee*cycle/365)
  out[k+'Rate']=can?roundRate((net*365/cycle-annualFee)*100/cost):null
  out[k+'Cycle']=allowed?cycle:null
  out[k+'FirstOrders']=firstOrders
  out[k+'FirstNet']=can?roundRate(net*firstOrders-annualFee):null
  out[k+'Reason']=!allowed?'租期超限':!rate?'缺日租':!(r.price>0)?'缺售价':''
  out[k+'Proof']=!gate.covered?'未核验':gate.minimum==null?'缺 '+(gate.span-gate.covered)+' 天':
    !gate.pass?'最低 '+gate.minimum+' 单':'单量达标'
 }
 return out
}

// An explicit, reversible display order. Never use quote quality as a hidden filter.
export function quoteFlags(r,key){
 const rate=key==='lRate'?r.long:r.short
 const flags=[]
 const prefix=key==='lRate'?'l':'s'
 if(r[prefix+'Basis']?.adjusted)flags.push((prefix==='s'?'短租':'长租')+'报价高于参考，已调低')
 if(!rate)return flags
 if(r.lease==null||r.lease<=3)flags.push(r.lease==null?'在租量未知':'在租仅 '+r.lease+' 件')
 if(r.sell==null||r.sell<=3)flags.push(r.sell==null?'在售量未知':'在售仅 '+r.sell+' 件')
 if(rate<=0.01)flags.push('日租低至一分钱')
 if(r[key]>=100)flags.push('挂牌估算年化达到 100% 或更高')
 return flags
}
export function sortMarket(list,key,desc,deprioritize){
 if(!key)return list
 const quality=deprioritize&&['sRate','lRate'].includes(key)
 const bands=quality?new Map(list.map(r=>[r,r[key]==null?2:Number(quoteFlags(r,key).length>0)])):null
 return list.sort((a,b)=>{
  if(bands&&bands.get(a)!==bands.get(b))return bands.get(a)-bands.get(b)
  if(a[key]==null&&b[key]==null&&['sRate','lRate'].includes(key)){
   const k=key[0]+'Net'
   if((a[k]==null)!==(b[k]==null))return a[k]==null?1:-1
   if(deprioritize){
    const high=r=>Number(quoteFlags(r,key).length>0)
    const delta=high(a)-high(b)
    if(delta)return delta
   }
   return (b.lease??-1)-(a.lease??-1)
  }
  if(a[key]==null)return b[key]==null?0:1
  if(b[key]==null)return -1
  return (desc?-1:1)*(a[key]-b[key])||0
 })
}

export function rentWindow(r,p,t,days,stress=false){
 const k=t==='short'?'s':'l',n=p[t+'Days'],rate=r[k+'Ref']
 const [lo,hi]=termLimits(p,t)
 if(!(rate>0&&r.price>0)||!Number.isInteger(n)||n<lo||n>hi||!Number.isInteger(days)||days<1||days>365)return null
 const wait=p[t+'Wait']+(stress?3:0)
 const daily=toCents(rate*(stress?.9:1))
 const gap=quotaGap(p,n,wait,daily)
 const cycle=n+wait+gap+p.grace/24
 const orders=finishedContracts(days,p,cycle,gap)
 const fees=p.handoff==='vip'?(p.memberFee||0)*12*days/365:0
 const income=roundRate(afterFees(p,daily,n)*orders-fees)
 return {daily,orders,cycle,wait,paid:orders*n,income,yieldPct:roundRate(100*income/(r.price+p.buyCost))}
}

export const wearOptions=[...wearLabels,'无涂装','其他']
export const wearIntervals=['0–0.07','0.07–0.15','0.15–0.38','0.38–0.45','0.45–1']
export function selectedWears(value){
 const choices=Array.isArray(value)?value:[value]
 return wearOptions.filter(w=>choices.includes(w))
}
export function sameFinish(r){
 return [...(r.wearPeers||[r])].sort((a,b)=>wearLabels.indexOf(a.wear)-wearLabels.indexOf(b.wear))
}
