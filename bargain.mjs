import {quoteTime} from './trends.mjs'
import {proceeds} from './decision.mjs'

export const comparisonDefaults={discount:3,maxLoss:6,days:7}
export const comparisonNames={
 saleMean:'成交均价',saleMedian:'成交中位价',saleCount:'成交样本数',saleDiscount:'低于成交均价',saleDelta:'低于均价金额',
 nextDelta:'第二件价差',bookDelta:'后 3 件中位价差',venueDelta:'跨平台差额',
 exitLoss:'费后退出损失',exitAmount:'退出损失额',limitAsk:'条件买入上限',room:'距离上限',refDiscount:'综合折价',refCount:'有效参照数'
}
export const comparisonAmounts=['saleMean','saleMedian','saleDelta','nextDelta','bookDelta','venueDelta','exitAmount','limitAsk','room']
export const comparisonRates=['saleDiscount','exitLoss','refDiscount']
export const comparisonLabels={pass:'符合条件',watch:'等降价',wide:'退出损失大',cross:'求购倒挂',thin:'样本不足',stale:'报价过期',missing:'缺买卖价',slide:'近期下跌'}
export const fillColumns=['ID','平台','成交时间','成交价','成交编号']
const cashRound=n=>Math.round((n+1e-9)*100)/100
const cashFloor=n=>Math.floor((n+1e-9)*100)/100
const dayMs=86400000
const splitFill=line=>line.split(/[,，\t]/).map(v=>v.trim().replace(/^"(.*)"$/,'$1'))
const fillKey=([t,v,id])=>id?'id-'+id:t+'-'+v
export function fillRows(text,until=Date.now()){
 const result=[],seen=new Set()
 for(const [i,line] of text.split(/\r?\n/).entries()){
  if(!line.trim())continue
  const fields=splitFill(line)
  const [date,price,id='']=fields,t=quoteTime(date)
  if(!Number.isFinite(t)||t>until||fields.length<2||fields.length>3||!/^\d+(?:\.\d{1,2})?$/.test(price)||!(+price>0&&+price<=1e9)||id.length>96)throw Error('第 '+(i+1)+' 行成交时间或价格无效，请按模板录入，不得晚于快照。')
  const item=[t,+price,id],key=fillKey(item)
  if(seen.has(key))throw Error('第 '+(i+1)+' 行重复。相同时间同价的多笔成交请填不同的成交编号。')
  seen.add(key);result.push(item)
 }
 return result.sort((a,b)=>b[0]-a[0])
}
export function importFills(text,items,stored,until=Date.now()){
 const lines=text.trim().replace(/^\uFEFF/,'').split(/\r?\n/)
 const header=splitFill(lines.shift()).join(',')
 if(header!==fillColumns.join(',')&&header!==fillColumns.slice(0,4).join(','))throw Error('请使用逐笔成交模板')
 const rows=new Map(items.map(x=>[x.id,x])),grouped=new Map()
 for(const [i,line] of lines.entries()){
  if(!line.trim())continue
  const [id,market,...values]=splitFill(line)
  const item=rows.get(+id),site=['悠悠','悠悠有品'].includes(market)?'y':['BUFF','网易BUFF','网易 BUFF'].includes(market)?'b':''
  if(!item||!site)throw Error('第 '+(i+2)+' 行未匹配到饰品 ID 或成交平台')
  const key=item.id+'-'+site
  if(!grouped.has(key))grouped.set(key,[])
  try{
   const t=quoteTime(item.stamp)
   if(!Number.isFinite(t))throw Error('该款缺少行情时间')
   const trade=fillRows(values.join(','),Math.min(t,until))[0]
   if(!trade)throw Error('请填成交时间和金额')
   grouped.get(key).push(trade)
  }catch(e){throw Error('第 '+(i+2)+' 行 · '+e.message.replace(/^第 1 行/,''))}
 }
 if(!grouped.size||lines.length>40000)throw Error('一次请导入 1 至 40,000 行成交记录')
 const next={...stored}
 let added=0
 for(const [key,items] of grouped){
  const entries=new Map((stored[key]||[]).map(x=>[fillKey(x),x]))
  for(const fill of items){
   const k=fillKey(fill),old=entries.get(k)
   if(old&&(old[0]!==fill[0]||old[1]!==fill[1]))throw Error('成交编号冲突，请核对后在详情中更正')
   if(!old){entries.set(k,fill);added++}
  }
  next[key]=[...entries.values()].sort((a,b)=>b[0]-a[0])
 }
 return {next,added}
}
export function summarizeFills(fills,anchor,days,proof){
 const collected=Array.from(fills||[])
 const t=quoteTime(proof?.when)
 if(proof?.last>0&&Number.isFinite(t)&&!collected.some(x=>x[0]===t&&x[1]===proof.last))collected.push([t,proof.last,''])
 const valid=collected.filter(([time,value])=>time<=anchor&&time>anchor-days*dayMs&&Number.isFinite(value)&&value>0).sort((a,b)=>b[0]-a[0])
 const values=valid.map(x=>x[1]).sort((a,b)=>a-b),n=values.length
 return {samples:valid,saleCount:n,saleMean:n?cashRound(values.reduce((a,b)=>a+b,0)/n):null,saleMedian:n?cashRound((values[(n-1)>>1]+values[n>>1])/2):null}
}
// Treat independent comparisons separately. A bid constrains liquidation, never the fair price.
export function evaluateBargain(r,site,plan,settings,fills=[],proof,nowMs=Date.now()){
 const {discount,maxLoss,days}=settings
 const ask=r.price,other=site==='y'?r.b:r.y
 const anchor=quoteTime(r.a.stamp)
 const active=proof&&proof.stamp===r.a.stamp&&proof.ask===ask?proof:null
 const {samples,saleCount,saleMean,saleMedian}=summarizeFills(fills,anchor,days,active)
 const delta=v=>v>0&&ask>0?cashRound(v-ask):null
 const below=v=>v>0&&ask>0?cashRound(100*(v-ask)/v):null
 const lastDeal=samples[0]?.[1]??null
 const cost=ask>0?cashRound(ask+plan.buyCost):null
 const crossed=ask>0&&r.bid>ask
 const fees=cost&&!crossed&&r.buy!==0?proceeds(r.bid,site,plan):null
 const cash=fees&&!fees.limited?fees.net:null
 const exitAmount=cash!=null?cashRound(cost-cash):null
 const exitLoss=exitAmount!=null?cashRound(100*exitAmount/cost):null
 const refs=[]
 if(saleCount>=3)refs.push(['成交',Math.min(saleMean,saleMedian)])
 if(r.weekAsk>0)refs.push(['7 日挂牌',r.weekAsk])
 if(r.nextAsk>0)refs.push(['第二件',r.nextAsk])
 if(other>0&&r.a[(site==='y'?'buff':'yyyp')+'_sell_num']!==0)refs.push([site==='y'?'BUFF':'悠悠',other])
 const ref=refs.length?Math.min(...refs.map(x=>x[1])):null
 const refDiscount=below(ref)
 const priceCap=ref?cashFloor(ref*(1-discount/100)-plan.buyCost):null
 const bidCap=cash!=null?cashFloor(cash/(1-maxLoss/100)-plan.buyCost):null
 const stale=!Number.isFinite(anchor)||anchor>nowMs+60000||nowMs-anchor>3600000
 const sliding=r.prevAsk>0&&r.weekAsk>0&&r.prevAsk<=r.weekAsk*0.95
 const qualified=refs.length>=2&&(saleCount>=3||r.weekAsk>0)
 const limitAsk=qualified&&bidCap!=null&&r.sell!==0&&!stale&&!sliding?Math.max(0,Math.min(priceCap,bidCap)):null
 const room=limitAsk!=null&&ask?cashRound(limitAsk-ask):null
 let verdict
 if(!ask||r.sell===0)verdict='missing'
 else if(stale)verdict='stale'
 else if(crossed)verdict='cross'
 else if(cash==null)verdict='missing'
 else if(ask>bidCap)verdict='wide'
 else if(sliding)verdict='slide'
 else if(!qualified)verdict='thin'
 else verdict=room>=0?'pass':'watch'
 return {samples,saleMean,saleCount,saleMedian,saleDiscount:below(saleMean),saleDelta:delta(saleMean),
  lastDeal,dealDiscount:below(lastDeal),nextDelta:delta(r.nextAsk),bookDelta:delta(r.bookMedian),venueDelta:delta(other),
  exitLoss,exitAmount,exitCash:cash,limitAsk,room,priceCap,bidCap,ref,refs,refCount:refs.length,refDiscount,verdict,stale,sliding}
}
