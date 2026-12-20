// Shared by the local API and the single-file browser build.
export const trendKeys={
 sell_price:['出售价','price','¥','sell_price'],buy_price:['求购价','bid','¥','buy_price'],
 turnover_number:['日成交量','volume','件','turnover_number',3],
 short_lease_price:['短租租金','short','¥','yyyp_lease_price',2],lease_annual:['短租收益率','shortYield','%','yyyp_lease_annual',2],
 long_lease_price:['长租租金','long','¥','yyyp_long_lease_price',2],long_lease_annual:['长租收益率','longYield','%','yyyp_long_lease_annual',2],
 sell_num:['在售数量','sell','件','sell_num'],buy_num:['求购数量','buy','件','buy_num'],
 lease_num:['在租数量','lease','件','yyyp_lease_num',2],transfer_price:['租赁过户价','transfer','¥','yyyp_transfer_price',2]
}
export const tradeLabels={
 bidDiff:'求购减售价',bidEdge:'求购溢价',afterFees:'费后价差试算',otherDiscount:'跨平台挂牌折价',
 prevAsk:'前一日售价',prevDiscount:'低于前一日',recentAsk:'此前 3 次报价中位数',recentDiscount:'低于前 3 次报价',weekAsk:'7 日挂牌中位价',weekDiscount:'低于 7 日挂牌中位',
 nextAsk:'第二件售价',nextDiscount:'低于第二件',bookMedian:'后 3 件售价中位数',bookDiscount:'低于后 3 件中位',
 lastDeal:'上笔成交价',dealDiscount:'低于上笔成交',shortYield:'悠悠短租收益率',longYield:'悠悠长租收益率',transfer:'悠悠租赁过户价'
}
export const tradeAmounts=['bidDiff','afterFees','prevAsk','recentAsk','weekAsk','nextAsk','bookMedian','lastDeal','transfer']
export const tradeRates=Object.keys(tradeLabels).filter(k=>!tradeAmounts.includes(k))
export const trendDay=t=>Math.floor((t+28800000)/86400000)
export function quoteTime(stamp){
 if(!/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d(:\d\d)?$/.test(stamp))return NaN
 const t=Date.parse(stamp.replace(' ','T')+'+08:00')
 return Number.isFinite(t)&&new Date(t+28800000).toISOString().slice(0,10)===stamp.slice(0,10)?t:NaN
}
export function trendValue(key,v){
 if(!['string','number'].includes(typeof v)||String(v).trim()===''||!Number.isFinite(+v))return null
 return trendKeys[key][2]==='件'?Number.isSafeInteger(+v)&&+v>=0?+v:null:+v>0?+v:null
}
export function snapshotValue(a,key,site){
 const [,,,field,fixed]=trendKeys[key]
 return trendValue(key,a[fixed?field:(site===1?'buff_':'yyyp_')+field])
}
export function previousAsks(points,stamp){
 const day=trendDay(quoteTime(stamp)),byDay=new Map()
 for(const [time,value] of points){
  const d=trendDay(time)
  if(d<day&&d>=day-7&&value>0&&(!byDay.has(d)||time>byDay.get(d)[0]))byDay.set(d,[time,value])
 }
 const before=quoteTime(stamp)
 const previous=points.filter(([t,v])=>t<before&&t>=before-7*86400000&&v>0).sort((a,b)=>b[0]-a[0]).slice(0,3)
 const recentAsk=previous.length===3?previous.map(p=>p[1]).sort((a,b)=>a-b)[1]:null
 const sorted=[...byDay.values()].map(p=>p[1]).sort((a,b)=>a-b),n=sorted.length
 return {recentAsk,prevAsk:byDay.get(day-1)?.[1]??null,weekAsk:n>=4?(sorted[n>>1]+sorted[(n-1)>>1])/2:null,weekCount:n}
}
const dealRound=n=>Math.round(n*100)/100
export function tradeSignals(r,site,exitCash,comparables={},proof){
 comparables??={}
 const {price,bid}=r,other=site==='y'?r.b:r.y
 const below=ref=>price>0&&ref>0?dealRound(100*(ref-price)/ref):null
 const validProof=proof&&proof.ask===price&&proof.stamp===r.a.stamp
 const nextAsk=validProof?proof.asks[0]??null:null
 const bookMedian=validProof?proof.asks[1]??null:null
 const lastDeal=validProof?proof.last:null
 return {...comparables,bidDiff:price&&bid?dealRound(bid-price):null,bidEdge:price&&bid?dealRound(100*(bid-price)/price):null,
  afterFees:price&&bid&&Number.isFinite(exitCash)?dealRound(exitCash-price):null,otherDiscount:below(other),
  recentDiscount:below(comparables.recentAsk),prevDiscount:below(comparables.prevAsk),weekDiscount:below(comparables.weekAsk),
  nextAsk,bookMedian,lastDeal,nextDiscount:below(nextAsk),bookDiscount:below(bookMedian),dealDiscount:below(lastDeal)}
}
// The exact snapshot must match. Never substitute the previous ask for a fill.
export function captureProof(r,quotes,last,when){
 const asks=quotes.trim()?quotes.trim().split(/[\s,，、]+/).map(Number):[]
 const stamp=quoteTime(r.a.stamp)
 if(!r.price||!Number.isFinite(stamp))throw Error('请先同步带时间和售价的行情')
 if(asks.length!==0&&asks.length!==1&&asks.length!==3)throw Error('请填第二件，或依次填第二至第四件的售价')
 if(asks.some((v,i)=>!Number.isFinite(v)||v<(i?asks[i-1]:r.price)))throw Error('其他挂牌应从低到高排列，且不能低于当前售价')
 const deal=String(last).trim()?Number(last):null
 if(deal!==null&&(!(deal>0)||!Number.isFinite(deal)||!(quoteTime(when)<=stamp)))throw Error('请核实成交金额和时间，成交须早于或等于行情时间')
 if(deal==null&&when)throw Error('请补齐上笔成交价或清空成交时间')
 return asks.length||deal?{ask:r.price,stamp:r.a.stamp,asks,last:deal,when}:null
}

export const historyColumns=['ID','平台','北京时间','指标','数值']
export const proofColumns=['ID','平台','快照时间','当前售价','第二件','第三件','第四件','上笔成交价','成交时间']
export function parseTradeCsv(raw,items,until=Date.now()){
 const lines=raw.trim().replace(/^\uFEFF/,'').split(/\r?\n/)
 const parts=line=>line.split(/[,，\t]/).map(v=>v.trim().replace(/^"(.*)"$/,'$1'))
 const header=parts(lines.shift()).join(',')
 const isHistory=header===historyColumns.join(',')
 if(!isHistory&&header!==proofColumns.join(','))throw Error('请使用历史走势或多档对照模板的表头')
 if(lines.length>40000)throw Error('一次最多导入 40,000 行')
 const result={},seen=new Set(),rows=new Map(items.map(a=>[a.id,a]))
 for(const [i,line] of lines.entries()){
  if(!line.trim())continue
  try{
   const data=parts(line)
   if(data.length!==(isHistory?5:9))throw Error('列数不符，请使用模板')
   const [id,platform,stamp,amount,a2,a3,a4,last,when]=data
   const a=rows.get(+id),site=['BUFF','网易BUFF','网易 BUFF'].includes(platform)?1:['悠悠','悠悠有品'].includes(platform)?2:platform==='Steam'?3:null
   if(!a||!site)throw Error('未载入该 ID 或平台名称错误')
   const t=quoteTime(stamp)
   if(!Number.isFinite(t)||t>until)throw Error('请填真实的北京时间，格式为 YYYY-MM-DD HH:mm')
   if(isHistory){
    const key=Object.keys(trendKeys).find(k=>k===amount||trendKeys[k][0]===amount)
    if(!key||!(trendKeys[key][4]?site===trendKeys[key][4]:site!==3))throw Error('该指标或平台不支持')
    const value=trendValue(key,a2),index=a.id+'-'+site+'-'+key
    if(value==null)throw Error('无效数值，价格与收益率须为正值，数量须为非负整数')
    if(seen.has(index+t))throw Error('同款、同指标的时间重复')
    seen.add(index+t)
    ;(result[index]??=[]).push([t,value])
   }else{
    if(![a2,a3,a4,last,when].some(Boolean))continue
    if(site===3||t!==quoteTime(a.stamp)||Number(amount)!==snapshotValue(a,'sell_price',site))throw Error('快照时间、平台或售价与当前列表不符，请重新下载模板')
    if((a3||a4)&&!(a2&&a3&&a4))throw Error('第二至第四件必须连续填写')
    const k=a.id+'-'+(site===1?'b':'y')
    if(seen.has(k))throw Error('同一 ID 和平台请保留一行')
    seen.add(k)
    result[k]=captureProof({price:Number(amount),a},[a2,a3,a4].join(' '),last,when.replace(' ','T'))
   }
  }catch(e){throw Error('第 '+(i+2)+' 行 · '+e.message)}
 }
 if(!seen.size)throw Error('请先填写需要导入的记录')
 if(isHistory)for(const points of Object.values(result))points.sort((a,b)=>a[0]-b[0])
 return {isHistory,result,count:seen.size}
}

// Align independently collected quotes to Beijing days. Never forward-fill missing dates.
export function dailyComparison(entries,days){
 const series=entries.map(([key,points])=>{
  const byDay=new Map()
  for(const [time,value] of points){
   const d=trendDay(time)
   if(Number.isFinite(d)&&Number.isFinite(value)&&(!byDay.has(d)||byDay.get(d)[0]<time))byDay.set(d,[time,value])
  }
  return {key,byDay}
 })
 const dates=series.flatMap(s=>Array.from(s.byDay.keys()))
 if(!dates.length)return {series,dates:[]}
 const end=Math.max(...dates)
 for(const {byDay} of series)for(const d of byDay.keys())if(d<=end-days)byDay.delete(d)
 const first=Math.min(...dates.filter(d=>d>end-days))
 return {series,dates:Array.from({length:end-first+1},(_,i)=>first+i)}
}
