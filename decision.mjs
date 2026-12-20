// All dates are elapsed days from the decision instant. All fees are in CNY.
export const defaults={
 handoff:'return',handoffPct:100,memberFee:0,
 horizon:90, rental:'y',exit:'same',strategy:'best',shipping:0,buyCost:0,
 sellWait:0,settle:7,grace:0,shortDays:8,longDays:30,repeats:4,shortWait:3,longWait:4,
 minDays:8,maxDays:60,threshold:15,rentFee:20,saleFee:2,withdraw:0,
 move:0,shock:15,haircut:25,late:3,goal:2,loss:10,minTrades:5,fresh:24,
 weight:'profit'
}
// Public reference terms, not verified account entitlements.
export const uuTiers={
 none:{label:'非会员',annual:0,limit:0,factor:100},
 v1:{label:'V1',annual:998,limit:7000,factor:100},
 v2:{label:'V2',annual:3998,limit:40000,factor:100},
 v3:{label:'V3',annual:9998,limit:null,factor:50}
}
export function setTier(plan,level,platform){
 const t=uuTiers[level]
 return resolveUU({...plan,level,annualDues:t.annual,quota:t.limit??0,unlimited:t.limit===null?'yes':'no',feeFactor:t.factor,
  shareCount:plan.shareCount||1,originMode:plan.originMode||'auto',manualBase:plan.manualBase??20,
  handoffPct:level==='none'?0:(plan.level&&plan.level!=='none'?plan.handoffPct:80)},platform)
}
export function resolveUU(p,platform){
 if(!p.level){
  if(p.handoff==='vip'||(p.rentFee!==5&&p.rentFee!==20))return resolveUU({...p,level:p.handoff==='vip'?'custom':'none',originMode:'manual',manualBase:p.rentFee,feeFactor:100,shareCount:1,annualDues:p.memberFee*12,quota:0,unlimited:'yes'},platform)
  return setTier(p,'none',platform)
 }
 const member=p.level!=='none'
 const baseFee=p.originMode==='manual'?p.manualBase:(p.originMode==='auto'?platform:p.originMode)==='y'?20:25
 const rentFee=Number((baseFee*(member?p.feeFactor:100)/100).toFixed(6))
 return {...p,baseFee,rentFee,handoff:member?'vip':'return',memberFee:member?p.annualDues/p.shareCount/12:0,
  handoffPct:member?p.handoffPct:0,allowance:member&&p.unlimited!=='yes'?p.quota/p.shareCount:null}
}
export const routes={best:'比较全部租法',short:'连续短租',long:'长租一单',mixed:'长租转短租',two:'两次长租',renew:'同客续租',sell:'解锁即售'}
export const situations={buy:'计划买入',ready:'已解锁现货',locked:'保护中',active:'已出租',committed:'已承诺交付',dispute:'争议或撤回',sold:'已售待结算'}
const money2=x=>Math.round((x+1e-9)*100)/100
const floor2=x=>Math.floor(x*100+1e-7)/100
const up2=x=>Math.max(0,Math.ceil(x*100-1e-7)/100)
const valid=x=>Number.isFinite(x)&&x>0
const ceilDay=x=>Math.ceil(x-1e-8)
const mid=xs=>{const a=xs.filter(Number.isFinite).sort((x,y)=>x-y),n=a.length;return n?(a[n>>1]+a[(n-1)>>1])/2:null}
export function routeKey(s,p){return [s.platform,p.rental,p.exit==='same'?s.platform:p.exit].join('')}
export function proceeds(price,site,p){
 if(!valid(price))return null
 const fee=up2(price*(site==='b'?1.5:p.saleFee)/100)
 const wallet=money2(price-fee)
 const cashFee=site==='b'?Math.max(2,Math.ceil(wallet/100-1e-9)):up2(wallet*p.withdraw/100)
 return {fee,wallet,cashFee,net:money2(wallet-cashFee),limited:site==='b'&&(wallet<10||wallet>50000)}
}
// Shared wallet: charge only the incremental fee from adding rent to the sale.
function withRent(sale,rent,exit,p){
 const together=exit===p.rental
 const wallet=money2(rent+(together?sale.wallet:0))
 const fee=!wallet?0:p.rental==='b'?Math.max(2,Math.ceil(wallet/100-1e-9)):up2(wallet*p.withdraw/100)
 const extra=money2(fee-(together?sale.cashFee:0))
 const limited=(!together&&sale.limited)||(p.rental==='b'&&wallet>0&&(wallet<10||wallet>50000))
 return {net:money2(sale.net+rent-extra),rental:money2(rent-extra),extra,limited}
}
export function schedule(kind,p,h={},slow=false,quotes={}){
 const days=[],issues=[]
 const block=(name,n,paid='')=>{if(n>0)days.push({name,n,paid})}
 const st=h.status||'buy'
 if(st==='buy'){block('等待收货',p.shipping);block('买入保护',7)}
 if(st==='locked'||st==='active'){
  if(!valid(h.remaining))issues.push('需填剩余时间')
  block(st==='active'?'现有租约剩余':'剩余保护',h.remaining)
  if(st==='active'){block('归还余量',p.grace/24);block('归还保护',7)}
 }
 if(['committed','dispute','sold'].includes(st))issues.push('先履约、处理争议或等待结算')
 const min=Math.max(p.rental==='b'?8:1,p.minDays),max=Math.min(p.rental==='b'?90:365,p.maxDays)
 const legs={short:Array(p.repeats).fill('short'),long:['long'],mixed:['long','short'],two:['long','long'],renew:['long'],sell:[]}[kind]
 const vip=p.rental==='y'&&p.handoff==='vip'&&!slow
 let remaining=p.allowance??Infinity
 const gap=vip?Math.round(7*(100-p.handoffPct)*100)/10000:7
 for(const [index,tier] of legs.entries()){
  const n=tier==='long'?p.longDays:p.shortDays
  if(n<7)issues.push('普通租期短于承租人收货保护期')
  if(n<min||n>max)issues.push('单次租期超出可设范围')
  if(p.rental==='y'&&(n>=p.threshold)!==(tier==='long'))issues.push('租期与设定的计价切换日不符')
  block('等单',p[tier+'Wait']+(slow?p.late:0))
  block(tier==='long'?'长租':'短租',n,tier)
  if(kind==='renew'){
   if(2*n>max)issues.push('累计续租超过上限')
   block('续租',n,'renew')
  }
  block('归还余量',p.grace/24)
  if(vip&&index<legs.length-1){
   const next=legs[index+1],gross=money2((quotes[next]||0)*p[next+'Days'])
   const eligible=remaining===Infinity||gross>0&&remaining>=gross
   if(eligible){block('转租间隔期望',gap);remaining-=gross*p.handoffPct/100}
   else block('额度不足 · 归还保护',7)
  }
  else block('归还保护',7)
 }
 block('等买家',p.sellWait);block('结算提现',p.settle+(slow?p.late:0))
 const elapsed=days.reduce((v,d)=>v+d.n,0)
 return {days,elapsed:Math.round(elapsed*1e6)/1e6,issues:[...new Set(issues)],count:legs.length,
 paid:days.reduce((v,d)=>v+(d.paid?d.n:0),0)}
}
function required(p,h,kind,legs,quotes,mark){
 const missing=[],out=mark==='b'?'BUFF':'悠悠'
 if(!h.permitted)missing.push('核对账户权限与使用许可')
 if(!h.confirmed)missing.push('核对费用、时限、库存和履约条件')
 if(!h.current)missing.push(h.checked?'手工证据待更新或与当前参数不符':'仅供试算，未核实交易条件')
 if(!h.spec)missing.push('核对版本、款式与附件')
 if(!h.noWear&&h.wear==null)missing.push('缺少精确磨损')
 if(!valid(h.exitBid)||!valid(h.depth))missing.push(out+' 的适配买价及件数未确认')
 if((h.status||'buy')==='buy'&&!valid(h.ask))missing.push('未核实可交付买价')
 if(h.status==='active'&&h.pending==null)missing.push('在途租金未确认')
 if(kind!=='sell'){
  if(!h.terms||!valid(h.deposit))missing.push('核对租期、押金、赔付模式与续租权')
  if(kind==='renew'&&!valid(h.renew))missing.push('续租价格待确认')
  for(const t of new Set(legs.map(x=>x.paid==='renew'?'long':x.paid))){
   const k=t==='short'?'短租':'长租'
   if(!valid(h[t])||!(h[t+'Count']>=p.minTrades))missing.push(k+'缺少足量同档实收样本')
   if(h[t+'P25']!=null&&quotes[t]>2*h[t+'P25'])missing.push(k+'中位价超过下四分位两倍')
  }
  if(kind==='renew'&&!h.renewed)missing.push('续租尚未确认')
 }
 return missing
}
export function evaluate(r,s,record={},now=Date.now()){
 const p={...defaults,...s.plan},exit=p.exit==='same'?s.platform:p.exit
 const linked=record.channel===routeKey(s,p)&&record.item===r.name
 const h=linked?{...record}:{blocked:record.blocked,status:record.status,remaining:record.remaining,pending:record.pending,cost:record.cost}
 const mode=h.status||'buy',owned=mode!=='buy'
 h.current=linked&&record.params===JSON.stringify(p)&&now>=record.checked&&now-record.checked<=p.fresh*3600000
 if(record.item&&record.item!==r.name)h.blocked=true
 if(record.cutoff&&now-Date.parse(record.cutoff+'T23:59:59+08:00')>p.fresh*3600000)h.current=false
 const quote=t=>{
  if(p.rental==='b')return valid(h[t])?h[t]:null
  const k=t==='short'?'sRef':'lRef'
  const base=k in r?r[k]:r[t]
  return valid(h[t])?(valid(base)&&k in r?Math.min(base,h[t]):h[t]):base
 }
 const quotes={short:quote('short'),long:quote('long'),renew:h.renew??quote('long')}
 const market=+r.a[(exit==='y'?'yyyp':'buff')+'_buy_price']
 const reference=exit==='y'?r.y:r.b
 const bid=h.exitBid??(valid(market)&&(!reference||market<=reference)?market:null)
 const spot=proceeds(bid,exit,p)
 const ask=h.ask??r.price
 const cost=owned?spot?.net:valid(ask)?money2(ask+p.buyCost):null
 const fee=p.rental==='b'?0:p.rentFee
 const prior=mode==='active'?h.pending??0:0
 const options=Object.keys(routes).slice(1).map(kind=>{
  const base=schedule(kind,p,h,false,quotes),stress=schedule(kind,p,h,true)
  const issues=[...base.issues],legs=base.days.filter(d=>d.paid)
  const missing=required(p,h,kind,legs,quotes,exit)
  const limit=Math.min(p.maxDays,p.rental==='b'?90:365)
  const maxElapsed=stress.elapsed+(h.fixedTerm?0:Math.max(0,limit*base.count-base.paid))
  if(base.count&&maxElapsed>p.horizon&&stress.elapsed<=p.horizon)missing.push('需限制续租上限，否则最晚到账将超期')
  if(h.wear!=null&&!h.noWear){
   const names=['崭新出厂','略有磨损','久经沙场','破损不堪','战痕累累']
   if(names.includes(r.wear)&&r.wear!==names[[.07,.15,.38,.45].filter(v=>h.wear>=v).length])missing.push('原始磨损与名称不一致，请核实边界')
  }
  if(h.noWear&&['崭新出厂','略有磨损','久经沙场','破损不堪','战痕累累'].includes(r.wear))missing.push('该物品标有磨损，不能免核')
  if(h.blocked)issues.push('账户或物品受限')
  if(h.wear!=null&&!h.noWear&&((h.low!=null&&h.wear<h.low)||(h.high!=null&&h.wear>h.high)))issues.push('磨损超出买单范围')
  if(h.depth===0)issues.push('无可用买盘')
  if(base.elapsed>p.horizon)issues.push('回款超期')
  if(stress.elapsed>p.horizon&&base.elapsed<=p.horizon)issues.push('延迟情景超期')
  if(!valid(cost))missing.push('缺少成本或可变现净额')
  if(!spot)missing.push('求购倒挂或没有参考买单')
  if(legs.some(d=>!valid(quotes[d.paid])))missing.push('缺少对应平台租金')
  if(spot?.limited)missing.push('超出 BUFF 单笔提现范围')
  const hasRent=legs.every(d=>valid(quotes[d.paid]))
  const rental=hasRent?money2(legs.reduce((v,d)=>v+floor2(quotes[d.paid]*d.n*(1-fee/100)),0)):null
  const atOnce=owned&&mode==='ready'&&kind==='sell'&&!p.sellWait
  const sale=spot?proceeds(floor2(bid*(1+(atOnce?0:p.move)/100)),exit,p):null
  const down=spot?proceeds(floor2(bid*(1+(atOnce?0:p.move-p.shock)/100)),exit,p):null
  if(exit!==p.rental&&(sale?.limited||down?.limited))missing.push('情景金额需另核提现批次')
  if(!sale||!down)missing.push('退出价格不可用')
  const can=valid(cost)&&!!sale&&!!down&&hasRent&&!base.issues.length&&!h.blocked&&h.depth!==0&&!issues.some(x=>x.includes('磨损'))
  const membership=base.count&&p.rental==='y'&&p.handoff==='vip'?up2(p.memberFee*12*base.elapsed/365):0
  const stressMembership=stress.count&&p.rental==='y'&&p.handoff==='vip'?up2(p.memberFee*12*stress.elapsed/365):0
  const metrics={membership}
  if(can){
   const received=withRent(sale,rental,exit,p)
   const downside=withRent(down,floor2(rental*(1-p.haircut/100)),exit,p)
   if(received.limited||downside.limited)missing.push('提现需合并或分批，现金未确认')
   const net=money2(received.net-membership),bad=money2(downside.net-stressMembership)
   const earned=money2(received.rental-membership)
   const profit=money2(net-cost),worst=money2(bad-cost)
   const cap=floor2(Math.min(net/(1+p.goal/100),bad/(1-p.loss/100)))
   const unit=base.paid?earned/base.paid:0
   const need=cost<=sale.net&&earned>=0?0:unit>0?ceilDay((cost-sale.net)/unit):null
   if(net+1e-7<cost*(1+p.goal/100))issues.push('低于目标回报')
   if(bad+1e-7<cost*(1-p.loss/100))issues.push('压力损失超限')
   Object.assign(metrics,{profit,worst,roi:money2(profit/cost*100),riskPct:money2(worst/cost*100),
    net:earned,annual:legs.length&&base.elapsed?money2(36500*earned/(cost*base.elapsed)):null,
    efficiency:base.elapsed?Math.round(earned*1e6/(cost*base.elapsed))/1000:null,
    need,maxPrice:owned?null:Math.max(0,floor2(cap-p.buyCost)),breakeven:Math.max(0,money2(cost-earned)),
    rentWithdrawal:received.extra,cash:base.elapsed<=p.horizon&&!received.limited?money2(net+prior):null,downCash:stress.elapsed<=p.horizon&&!downside.limited?money2(bad+prior):null,
    rent:unit||null,orders:base.count})
  }
  // A blocked action never receives an actionable ranking, even for a positive P&L.
  const status=base.issues.length||h.blocked||h.depth===0||issues.includes('磨损超出买单范围')?'禁止':
    base.elapsed>p.horizon?'超期':!can?'缺数据':issues.length?'未达标':missing.length?'待核实':'条件达标'
  return {kind,base,stress,maxElapsed,issues,missing:[...new Set(missing)],sale,down,status,...metrics}
 })
 const order=['条件达标','待核实','未达标','缺数据','超期','禁止']
 const choices=options.filter(x=>x.kind!=='sell')
 choices.sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status)||Number(a.stress.elapsed>p.horizon)-Number(b.stress.elapsed>p.horizon)||(b[p.weight]??-Infinity)-(a[p.weight]??-Infinity)||a.base.elapsed-b.base.elapsed)
 const pick=p.strategy==='best'?choices[0]:options.find(o=>o.kind===p.strategy)
 const flow=t=>h[t+'Exposure']>0&&h[t+'Count']!=null?money2(h[t+'Count']*100/h[t+'Exposure']):null
 return {...r,annual:null,net:null,rent:null,orders:null,...pick,days:pick.status==='禁止'?null:pick.base.elapsed,paid:pick.status==='禁止'?null:pick.base.paid,
  grade:order.length-order.indexOf(pick.status),options,mode,quotes,cost,exit,spot,owned,h,prior,
  shortCount:h.shortCount,longCount:h.longCount,precise:h.noWear?null:h.wear,shortFlow:flow('short'),longFlow:flow('long'),
  gap:pick.maxPrice==null||!valid(ask)?null:money2(pick.maxPrice-ask)}
}
export function compare(rows){
 const byBase=new Map(),byPaint=new Map(),byItem=new Map()
 const group=(map,k,row)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(row)}
 for(const r of rows){
  const [base,paint]=r.name.split('|')
  const version=/StatTrak/i.test(base)?'计数':/纪念品|Souvenir/.test(base)?'纪念':'普通'
  r.baseName=base.trim().replace(/（.*?）/g,'').trim()
  r.finish=paint?.replace(/\s*[(（][^()（）]+[)）]$/,'').trim()||r.name
  r.itemKey=[version,r.baseName,r.finish].join('|')
  r.paintKey=[version,r.finish].join('|')
  r.baseKey=[version,r.baseName,r.wear].join('|')
  group(byBase,r.baseKey,r);group(byPaint,r.paintKey,r);group(byItem,r.itemKey,r)
 }
 const market=mid(rows.map(r=>r.month))
 // Compute the median excluding each row without repeatedly sorting its whole cohort.
 const monthly=new Map()
 for(const [key,items] of byBase){
  const sorted=items.filter(x=>Number.isFinite(x.month)).sort((a,b)=>a.month-b.month)
  monthly.set(key,{sorted,index:new Map(sorted.map((x,i)=>[x,i]))})
 }
 for(const r of rows){
  const {sorted,index}=monthly.get(r.baseKey)
  const skip=index.get(r)??Infinity,n=sorted.length-Number(skip!==Infinity)
  const at=i=>sorted[i+(i>=skip?1:0)].month
  const m=n?(at(n>>1)+at((n-1)>>1))/2:null
  Object.defineProperty(r,'peers',{configurable:true,get(){return [
   byBase.get(r.baseKey).filter(x=>x!==r),
   byPaint.get(r.paintKey).filter(x=>x.baseName!==r.baseName),
   byItem.get(r.itemKey).filter(x=>r.wear!==x.wear)
  ]}})
  r.relative=m!=null&&r.month!=null?money2(r.month-m):null
  r.marketGap=market!=null&&r.month!=null?money2(r.month-market):null
 }
 return rows
}
// Mutually exclusive terminal cash flows. Never add a second sale to a buyout.
export function terminal(site,event,x){
 const {deposit,mark,cap,fee,paid}=x
 if(event==='normal')return x.sale+paid
 if(event==='buff')return site==='b'?money2(deposit-up2(deposit*.015)+paid):null
 if(event==='deposit')return site==='y'?floor2(Math.min(deposit,mark*1.4)*(1-fee/100)+paid):null
 if(event==='cash')return site==='y'?money2(Math.min(mark,cap)+paid):null
 if(event==='replacement'||event==='disputed')return null
 return money2(x.actual+paid)
}
export function profileStats(log,cutoff,window){
 const recent=log.filter(d=>d.date<=cutoff&&Date.parse(cutoff)-Date.parse(d.date)<window*86400000)
 const result={}
 for(const tier of ['short','long']){
  const entries=recent.filter(d=>d.term===tier&&d.status==='settled'&&!d.renewal)
  const rates=entries.map(d=>d.gross/d.days).sort((a,b)=>a-b)
  const median=mid(rates),mad=mid(rates.map(x=>Math.abs(x-median)))
  result[tier]={count:entries.length,median,p25:rates.length?rates[Math.floor((rates.length-1)*.25)]:null,
   mean:rates.length?entries.reduce((s,x)=>s+x.gross,0)/entries.reduce((s,x)=>s+x.days,0):null,
   outliers:rates.filter(x=>Math.abs(x-median)>3*1.4826*mad).length}
 }
 return result
}

// Validation is prospective: features are frozen before outcomes are supplied.
export function reviewBatch(batch,today){
 if(!Array.isArray(batch)||!batch.length||batch.length>30000)throw Error('请选择有效的决策记录数组')
 const seen=new Set(),groups=new Map()
 for(const row of batch){
  const {time,id,horizon,capital,kind,state,channel,actual,relative}=row
  const key=[id,time,kind,channel].join('/')
  if(seen.has(key))throw Error('决策记录重复，请按时点、渠道、策略和 ID 去重')
  seen.add(key)
  if(!Number.isInteger(id)||!Number.isSafeInteger(time)||time>today||!valid(horizon)||!Object.hasOwn(routes,kind)||!['条件达标','待核实','未达标','缺数据','禁止','超期'].includes(state)||!/^[by]{3}$/.test(channel))throw Error('记录字段不完整或决策时点晚于复核日')
  const name=[channel,kind,horizon,state,relative==null?'无同类':relative<0?'跑输同类':'持平或跑赢'].join('/')
  if(!groups.has(name))groups.set(name,{name,n:0,open:0,late:0,returns:[],idle:[],errors:[],controls:[]})
  const g=groups.get(name);g.n++
  if(time+horizon*86400000>today||actual?.cash==null){g.open++;continue}
  if(!valid(capital)||!Number.isFinite(actual.cash)||typeof actual.complete!=='boolean'||!Number.isFinite(actual.idle)||actual.idle<0||actual.idle>horizon)throw Error('请核对本金、截止日现金、完成状态及空置天数')
  if(!actual.complete)g.late++
  g.returns.push((actual.cash-capital)*100/capital)
  if(Number.isFinite(row.estimate))g.errors.push(actual.cash-row.estimate)
  if(Number.isFinite(actual.holdCash))g.controls.push(actual.cash-actual.holdCash)
  g.idle.push(actual.idle)
 }
 return [...groups.values()].map(g=>{
  const n=g.returns.length
  const worst=g.returns.sort((a,b)=>a-b).slice(0,Math.ceil(n/10))
  return {name:g.name,n,open:g.open,late:n?g.late*100/n:null,median:mid(g.returns),
   tail:n?worst.reduce((v,y)=>v+y,0)/worst.length:null,idle:mid(g.idle),bias:mid(g.errors),vsHold:mid(g.controls)}
 })
}
