const askCache=new Map()
let fillRecords={}
const venueTitle=site=>site==='y'?'悠悠有品':'网易 BUFF'
const peerTitle=()=>venueTitle(state.platform==='y'?'b':'y')
const shortPeer=()=>state.platform==='y'?'BUFF':'悠悠'
const signMoney=v=>v==null?'—':(v>0?'+':v<0?'−':'')+money(Math.abs(v))
const basisOptions=()=>({weekDiscount:'7 日挂牌中位价',saleDiscount:state.comparison.days+' 日成交均价',otherDiscount:peerTitle()+' 挂牌价',nextDiscount:'第二件挂牌价',bookDiscount:'后 3 件挂牌中位价',refDiscount:'保守参考价'})
function nameVenues(){
 names.otherDiscount='低于'+shortPeer()+'挂牌'
 names.venueDelta=shortPeer()+'售价减现价'
 names.saleMean=state.comparison.days+' 日成交均价'
 names.saleDiscount='低于'+state.comparison.days+' 日成交均价'
 names.bid=platform()+'最高求购'
 names.bidEdge=platform()+'求购溢价'
 names.refDiscount='低于保守参考价'
 names.room='买入空间'
}
function cachedBasis(r,site){
 const idx=indexKey(r.id,'sell_price',site)
 const series=new Map(askCache.get(idx)?.points||[])
 const sample=baseSamples.get(r.id)
 if(sample){
  const t=quoteTime(sample.stamp),v=snapshotValue(sample,'sell_price',chartSite('sell_price',site))
  if(v!=null&&Number.isFinite(t)&&!series.has(t))series.set(t,v)
 }
 for(const [t,v] of historyImports[idx]||[])if(!series.has(t))series.set(t,v)
 return previousAsks([...series],r.a.stamp)
}
async function loadCachedPrices(){
 if(!local)return
 try{
  const res=await fetch('/cached-asks',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  if(!res.ok)return
  const records=await res.json()
  for(const [key,time,points] of records){
   if(time>(askCache.get(key)?.time||0))askCache.set(key,{time,points})
  }
  if(records.length){cache=null;render(true)}
 }catch{ /* A file-only or older server can still use manual records. */ }
}
function signalChip(r){
 return `<span class="signalBadge tag-${r.verdict}" title="${esc(signalReason(r))}">${comparisonLabels[r.verdict]}</span>`
}
function signalReason(r){
 switch(r.verdict){
  case 'cross':return '最高求购高于售价，需核对买家对磨损、图案和贴纸的限制。'
  case 'missing':return '买卖报价或可用数量不足，或卖出金额不符合提现范围。'
  case 'stale':return '快照已超过 1 小时或时间无效，请先更新报价。'
  case 'wide':return '若按当前最高求购卖出，扣费后将亏 '+money(r.exitAmount)+'，超过所设比例。'
  case 'slide':return '昨日挂牌比前 7 日中位价低至少 5%，先核对是否仍在下跌。'
  case 'thin':return '至少需要两组参照，其中一组须是有效成交样本或本平台 7 日挂牌。'
  case 'watch':return '当前售价还需降低 '+money(-r.room)+'，才同时满足折价和退出损失条件。'
  default:return (r.saleCount>=3?'已纳入可比成交。':'仅按挂牌试算，仍需核对实际成交。')+' 现价低于或等于条件上限。'
 }
}
function comparisonCell(r,k){
 const peer=state.platform==='y'?r.b:r.y
 const small=t=>`<small class="subQuote">${t}</small>`
 const head=(v,tone='')=>`<b class="quoteMain ${tone}">${v}</b>`
 const discount=(value,ref)=>value==null?'—':head(pct(value,true),value>0?'goodQuote':'')+small(ref)
 switch(k){
  case 'price':return head(money(r.price))+small(fmt(r.sell,0)+' 件在售')
  case 'bid':return head(money(r.bid))+small(r.bidDiff==null?'—':(r.bidDiff>0?'高于售价 ':r.bidDiff<0?'低于售价 ':'同价')+(r.bidDiff?money(Math.abs(r.bidDiff)):''))
  case 'exitLoss':return r.exitLoss!=null?head(pct(r.exitLoss),r.exitLoss>state.comparison.maxLoss?'riskQuote':'')+small('亏 '+money(r.exitAmount)):r.verdict==='cross'?'<span class="riskQuote">待核价</span>':'—'
  case 'limitAsk':return r.limitAsk!=null?head(money(r.limitAsk))+small(r.room>=0?'余 '+money(r.room):'差 '+money(-r.room)):'—'
  case 'room':return r.room!=null?head(signMoney(r.room),r.room>=0?'goodQuote':'')+small('上限 '+money(r.limitAsk)):'—'
  case 'otherDiscount':return discount(r[k],shortPeer()+' '+money(peer))
  case 'weekDiscount':return discount(r[k],money(r.weekAsk)+' · '+(r.weekCount||0)+' 天')
  case 'saleDiscount':return discount(r[k],money(r.saleMean)+' · '+r.saleCount+' 笔')
  case 'nextDiscount':return discount(r[k],money(r.nextAsk))
  case 'bookDiscount':return discount(r[k],money(r.bookMedian))
  case 'dealDiscount':return discount(r[k],money(r.lastDeal))
  case 'refDiscount':return discount(r[k],money(r.ref)+' · '+r.refCount+' 组')
  case 'afterFees':if(r.bid>r.price&&r.price)return '需核价'
 }
 return null
}
function rulesExplanation(){
 const c=state.comparison
 return `<h3>怎样算符合条件</h3>
 <p>买入平台是${venueTitle(state.platform)}，跨平台只对比${peerTitle()}同款最低售价。Steam 只提供日成交量参考。</p>
 <p>最近 ${c.days} 天逐笔成交按一笔一个样本计算均价、中位价和最新成交，时间截至该款行情快照。满 3 笔取均价与中位价较低者，减少高价个例的影响。后 3 件中位价用于检查挂牌是否集中，买入判断只取更接近的第二件。避免重复计算同一组报价。</p>
 <p>保守参考价取有效成交、7 日挂牌中位、第二件和跨平台最低挂牌中的最小值。至少需要两组，且有成交或本平台历史。满足上限仍可能没有真实成交佐证。</p>
 <p>折价上限 = 参考价 × (1 − ${c.discount}%) − 买入附加费。退出上限 = 最高求购扣费所得 ÷ (1 − ${c.maxLoss}%) − 买入附加费。两者取低并向下取分，买入空间 = 上限 − 当前售价。费后退出损失按含买入附加费的成本计算。</p>
 <p>超过 1 小时的快照、求购倒挂、缺少有效买卖报价、昨日挂牌比前 7 天中位低至少 5% 时暂停给出上限。上限只对应当前情景，交易保护结束后的求购价格可能变化。</p>`
}
function bindBargain(){
 fillRecords=read('fills9',{})
 by('showFillImport').onclick=tradeImportPanel
 by('mapReference').onchange=e=>{state.plotBasis=e.target.value;render(true)}
 by('salePeriod').onclick=e=>{
  if(!e.target.dataset.span)return
  state.comparison.days=+e.target.dataset.span;state.viewSignal=''
  filterUI();render()
 }
 by('restoreBuy').onclick=()=>{state.comparison={...comparisonDefaults};state.viewSignal='';filterUI();render()}
 for(const [id,k] of [['wantDiscount','discount'],['allowLoss','maxLoss']]){
  const el=by(id)
  el.onchange=()=>{
   if(!el.value||!Number.isFinite(+el.value)||+el.value<0||+el.value>90){el.value=state.comparison[k];return toast('请填 0 到 90 之间的百分比')}
   state.comparison[k]=+el.value
   render()
  }
 }
 by('compareStates').onclick=e=>{
  const b=e.target.closest('[data-view-signal]')
  if(b){state.viewSignal=state.viewSignal===b.dataset.viewSignal?'':b.dataset.viewSignal;render()}
 }
 let width
 new ResizeObserver(([e])=>{
  const next=Math.round(e.contentRect.width)
  if(next>0&&state.tab==='bargain'&&width!==next){width=next;drawPriceMap(visible)}
 }).observe(by('priceMap'))
}
function renderBargain(list){
 by('venuePair').textContent=venueTitle(state.platform)+' 买入　·　对比 '+peerTitle()
 const optMap=basisOptions()
 const picker=by('mapReference')
 if(!Object.hasOwn(optMap,state.plotBasis))state.plotBasis='weekDiscount'
 if(picker.dataset.site!==state.platform+state.comparison.days){
  picker.innerHTML=Object.entries(optMap).map(([k,v])=>opt(k,v)).join('')
  picker.dataset.site=state.platform+state.comparison.days
 }
 picker.value=state.plotBasis
 by('edgePicks').querySelector('[data-edge="otherDiscount"]').textContent=names.otherDiscount
 by('wantDiscount').value=state.comparison.discount
 by('allowLoss').value=state.comparison.maxLoss
 for(const b of by('salePeriod').children)b.classList.toggle('active',+b.dataset.span===state.comparison.days)
 const count=fn=>fmt(list.filter(fn).length,0)
 by('buyEvidence').innerHTML=`<div>7 日挂牌 <b>${count(r=>r.weekAsk!=null)}</b> 款　成交 ≥ 3 笔 <b>${count(r=>r.saleCount>=3)}</b> 款</div><div>有第二件 <b>${count(r=>r.nextAsk!=null)}</b> 款　后 3 件齐全 <b>${count(r=>r.bookMedian!=null)}</b> 款</div>`
 const badges=[['','全部'],...Object.entries(comparisonLabels)]
 by('compareStates').innerHTML=badges.map(([code,title])=>{
  const n=code?list.filter(r=>r.verdict===code).length:list.length
  return !n&&code&&code!=='pass'&&state.viewSignal!==code?'':`<button class="${state.viewSignal===code?'active':''}" data-view-signal="${code}">${title} <b>${fmt(n,0)}</b></button>`
 }).join('')
 drawPriceMap(visible)
}


function drawPriceMap(rows){
 const host=by('priceMap'),caption=by('mapCaption'),k=state.plotBasis
 const all=rows.filter(r=>Number.isFinite(r[k])&&r.exitLoss!=null&&r.sell!==0&&Number.isFinite(quoteTime(r.a.stamp)))
 const current=all.filter(r=>!r.stale)
 const replay=!current.length&&all.length>0
 const points=replay?all:current
 host.onpointermove=host.onpointerleave=host.onclick=null
 const m=state.comparison
 if(!points.length){
  const fallback=k==='saleDiscount'||k==='bookDiscount'||k==='nextDiscount'?'该项需要补录成交或多档挂牌。':k==='weekDiscount'?'请补充历史售价，或选择跨平台挂牌价。':'核对报价时间、买卖数量和平台选择。'
  host.innerHTML=`<div class="noPriceMap"><b>暂无可比较的报价</b><span>${rows.length?fallback:'请调整筛选条件'}</span>${rows.length&&k!=='otherDiscount'?'<button class="link" id="seePeer">看'+shortPeer()+'挂牌对比</button>':''}</div>`
  if(by('seePeer'))by('seePeer').onclick=()=>{state.plotBasis='otherDiscount';render(true)}
  caption.textContent='超过 1 小时、求购倒挂或数据不全的款式不入图，列表仍可查看。'
  return
 }
 const W=Math.max(250,host.clientWidth),H=192,L=53,R=W-21,T=17,B=H-27
 const bound=values=>Math.ceil((values.sort((a,b)=>a-b)[Math.floor((values.length-1)*.96)]||1)/5)*5
 const left=-Math.min(30,Math.max(5,bound(points.map(r=>-r[k]))))
 const right=Math.max(10,Math.ceil((m.discount+3)/5)*5,Math.min(40,bound(points.map(r=>r[k]))))
 const bottom=Math.max(10,Math.ceil((m.maxLoss+2)/5)*5,Math.min(50,bound(points.map(r=>r.exitLoss))))
 const X=x=>L+(R-L)*(Math.min(right,Math.max(left,x))-left)/(right-left),Y=y=>T+(B-T)*Math.min(bottom,Math.max(0,y))/bottom
 const nx=W<430?3:5
 const xx=[...new Set(Array.from({length:nx+1},(_,i)=>Math.round((left+(right-left)*i/nx)*10)/10))]
 let svg=`<svg role="img" aria-label="${basisOptions()[k]}折价与费后退出损失分布" viewBox="0 0 ${W} ${H}"><rect x="${X(m.discount)}" y="${T}" width="${R-X(m.discount)}" height="${Y(m.maxLoss)-T}" rx="3" fill="${replay?'#ebf0f8':'#e0f6ef'}"/>`
 for(let i=0;i<=4;i++){
  const d=bottom*i/4,y=Y(d)
  svg+=`<path d="M${L} ${y}H${R}" stroke="#dbe4f1" stroke-dasharray="3 3"/><text x="${L-7}" y="${y+4}" text-anchor="end">${d}%</text>`
 }
 for(const x of xx)svg+=`<path d="M${X(x)} ${T}V${B}" stroke="#e2e9f2"/><text x="${X(x)}" y="${B+18}" text-anchor="middle">${x}%</text>`
 svg+=`<path d="M${X(0)} ${T} V${B}" stroke="#bac9da"/><path d="M${L} ${Y(m.maxLoss)}H${R} M${X(m.discount)} ${T}V${B}" stroke="#439b87" stroke-dasharray="4 3"/>`
 const inZone=r=>r[k]>=m.discount&&r.exitLoss<=m.maxLoss
 const outside=r=>r[k]<left||r[k]>right||r.exitLoss>bottom
 const radius=points.length>800?2.5:points.length>80?3.4:4.5
 points.sort((a,b)=>Number(inZone(a))-Number(inZone(b)))
 const map=new Map()
 for(const r of points){
  map.set(r.id,r)
  const color=replay?'#8496b2':inZone(r)?'#05846d':r.exitLoss>m.maxLoss?'#d48a32':'#3672de'
  svg+=`<circle data-dot="${r.id}" cx="${X(r[k]).toFixed(1)}" cy="${Y(r.exitLoss).toFixed(1)}" r="${inZone(r)?radius+1:radius}" fill="${color}" fill-opacity="${inZone(r)?.93:.63}" stroke="#fff" stroke-width=".75"/>`
 }
 host.innerHTML=svg+'</svg><output hidden></output>'
 const out=host.querySelector('output')
 host.onpointermove=e=>{
  const r=map.get(+e.target.dataset.dot)
  out.hidden=!r
  if(!r)return
  const box=host.getBoundingClientRect()
  out.textContent=r.name+'\n'+money(r.price)+'　折价 '+pct(r[k],true)+'\n费后损失 '+pct(r.exitLoss)+'　'+comparisonLabels[r.verdict]
  out.style.left=Math.max(0,Math.min(W-out.offsetWidth,e.clientX-box.left+9))+'px'
  out.style.top=Math.max(0,e.clientY-box.top-out.offsetHeight-10)+'px'
 }
 host.onpointerleave=()=>out.hidden=true
 host.onclick=e=>{if(map.has(+e.target.dataset.dot))detail(+e.target.dataset.dot)}
 if(replay){
  caption.textContent='历史快照 · '+fmt(points.length,0)+' 款。报价已超过 1 小时，请更新行情后再核对买入条件。'
  return
 }
 caption.innerHTML=`<span class="keyDot"></span>图中两项达标 ${fmt(points.filter(inZone).length,0)} 款 <span class="keyDot high"></span>损失超限 <span class="keyDot rest"></span>折价不足　入图 ${fmt(points.length,0)} / ${fmt(rows.length,0)}${points.some(outside)?' · 超出坐标的点贴边显示':''}<span class="mapHint">绿点仅满足图中两项。「符合条件」还会核对其他对照价、样本和近期跌幅。</span>`
}
function comparisonBar(title,value,r,note=''){
 const d=value&&r.price?100*(value-r.price)/value:null
 const edge=d!=null?Math.min(49,Math.abs(d)*2.45):0
 const color=d>0?'lower':d<0?'higher':''
 const hint=d==null?'—':pct(d,true)
 return `<div class="priceLine"><div>${esc(title)}${note?'<small>'+esc(note)+'</small>':''}</div><b>${money(value)}</b><div class="spreadLine" title="折价以对照价为分母，条长最多显示 20%"><i class="${color}" style="width:${edge}%;left:${d>0?50:50-edge}%"></i></div><strong class="${d==null?'':color}">${hint}</strong><span>${value&&r.price?signMoney(cashRound(value-r.price)):'—'}</span></div>`
}
function decisionView(r,site){
 const days=state.comparison.days,proof=priceRecords[proofKey(r,site)]
 const asks=proof&&proof.stamp===r.a.stamp&&proof.ask===r.price?proof.asks:[]
 const siteName=venueTitle(site)
 const line=(name,v,note)=>comparisonBar(name,v,r,note)
 const gap=r.bidDiff==null?'':r.bidDiff===0?'最高求购与售价相同。':'最高求购比售价'+(r.bidDiff>0?'高':'低')+' '+money(Math.abs(r.bidDiff))+'（'+pct(Math.abs(r.bidEdge))+'）。'
 const historyCount=r.weekCount? r.weekCount+' 天有价':'待补历史'
 const statement=`<section class="decisionHead"><div class="buyHead"><h3>${siteName} · 买入对照</h3>${signalChip(r)}<small class="push">${esc(r.a.stamp||'时间未知')}</small></div>
 <div class="decisionValues"><div>当前最低售价<b>${money(r.price)}</b></div><div>条件买入上限<b>${money(r.limitAsk)}</b></div><div>最高求购<b>${money(r.bid)}</b></div><div>费后退出损失<b class="${r.verdict==='wide'?'riskQuote':''}">${pct(r.exitLoss)}</b></div></div>
 <div class="judgement">${esc(signalReason(r))}</div>
 <div class="bidSummary">${gap}${r.buy!=null?'求购 '+fmt(r.buy,0)+' 件，在售 '+fmt(r.sell,0)+' 件。':''}${r.exitCash!=null?'按最高求购扣费可得 '+money(r.exitCash)+'，预计亏 '+money(r.exitAmount)+'。':''}</div></section>`
 const proofLine=r.saleCount?'共 '+r.saleCount+' 笔'+(r.saleCount<3?'，未计入上限':''):'尚无可比成交'
 const other=site==='y'?r.b:r.y
 const summary=`<div class="compareBoard"><div class="priceLine lineLabels"><span>对照依据</span><span>对照价</span><div>现价偏贵　│　现价更低</div><span>现价折价</span><span>便宜金额</span></div>
 ${line(days+' 日成交均价',r.saleMean,proofLine)}
 ${r.saleCount?line('成交中位价',r.saleMedian)+line('上笔成交',r.lastDeal,chartDate(r.samples[0][0])):''}
 ${line('第二件挂牌',r.nextAsk,r.nextAsk?'与现价同一快照':'待补录')}
 ${line('后 3 件中位价',r.bookMedian,asks.length===3?'第 2 至 4 件':'需 3 个报价')}
 ${line('7 日挂牌中位价',r.weekAsk,historyCount)}
 ${line(peerTitle()+' 挂牌',other,'同款最低价')}
 </div>`
 const data=asks.length?`<div class="askLadder">${[r.price,...asks].map((price,i)=>`<div>第 ${i+1} 件<b>${money(price)}</b></div>`).join('<span>→</span>')}</div>`:''
 const actual=r.saleCount?`<details class="filledList"><summary>逐笔已售 · ${r.saleCount} 笔</summary><div>${r.samples.map(([t,v])=>`<div>${chartDate(t)}<b>${money(v)}</b></div>`).join('')}</div></details>`:''
 return statement+summary+data+actual+`<p class="basisLine">求购数量包含其他价位。首次买入按 7 天保护期考虑，届时价格和挂单可能变化。</p>
 <div class="basisLimits">${r.limitAsk!=null?'折价上限 '+money(r.priceCap)+' · 退出上限 '+money(r.bidCap)+'，取较低值。':'当前缺少可靠上限。'}<br>${r.refCount?'参考价 '+money(r.ref)+'，取 '+r.refs.map(pair=>pair[0]).join('、')+' 的较低值。':''} 折价 ≥ ${state.comparison.discount}% · 损失 ≤ ${state.comparison.maxLoss}%</div>`
}
