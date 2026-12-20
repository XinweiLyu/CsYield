
function showProof(r,site,expanded=false){
 const proof=priceRecords[proofKey(r,site)],active=proof?.stamp===r.a.stamp&&proof?.ask===r.price?proof:null
 const basis=trendSummary(r,'sell_price',site)?.basis
 const costs=proceeds(r.bid,site,state.plan)
 const signals=tradeSignals(r,site,costs&&!costs.limited?costs.net-state.plan.buyCost:null,basis,active)
 const holder=by('priceProof')
 const item={...r,...signals}
 Object.assign(item,evaluateBargain(item,site,state.plan,state.comparison,fillRecords[proofKey(r,site)],active))
 holder.innerHTML=`${decisionView(item,site)}
 <details ${expanded?'open':''}><summary>${active?'核对已补录的报价和成交':'补录后续挂单和逐笔成交'}${proof&&!active?' · 原记录已过期':''}</summary>
 <p>仅使用同一平台、款式、版本和磨损的报价，核对图案及贴纸溢价。多档挂单和单独填写的上笔成交只绑定当前快照。</p>
 <form id="proofForm"><div class="proofFields"><label>第 2 件或第 2～4 件售价<input id="otherAsks" placeholder="从低到高，逗号分隔" value="${esc(active?.asks.join(', '))}"></label>
 <label>上笔实际成交价<input id="lastTrade" type="number" step="any" min="0.01" placeholder="元" value="${esc(active?.last)}"></label>
 <label>成交时间（北京时间）<input id="tradeTime" type="datetime-local" max="${esc(r.a.stamp?.replace(' ','T'))}" value="${esc(active?.when)}"></label></div>
 <label for="dealList">最近逐笔成交 · 每行填写北京时间、成交价，可加成交编号</label>
 <textarea id="dealList" placeholder="YYYY-MM-DD HH:mm,成交价,成交编号">${esc((fillRecords[proofKey(r,site)]||[]).map(([t,v,id])=>[new Date(t+28800000).toISOString().slice(0,t%60000?19:16).replace('T',' '),v,id].join(',')).join('\n'))}</textarea>
 <small>只录同平台、同版本、同磨损档可比成交。上笔与逐笔重复时只计一次。更新快照后逐笔记录按所选天数滚动保留。</small>
 <div class="line"><span class="err" role="alert"></span><button type="button" id="emptyProof" class="link push">清空</button><button class="btn primary">保存对照</button></div></form></details>`
 const form=by('proofForm')
 by('emptyProof').onclick=()=>form.querySelectorAll('input,textarea').forEach(el=>el.value='')
 form.onsubmit=e=>{
  e.preventDefault()
  try{
   const data=captureProof(r,by('otherAsks').value,by('lastTrade').value,by('tradeTime').value)
   const trades=fillRows(by('dealList').value,quoteTime(r.a.stamp))
   const updated={...fillRecords}
   if(trades.length)updated[proofKey(r,site)]=trades
   else delete updated[proofKey(r,site)]
   const next={...priceRecords}
   if(data)next[proofKey(r,site)]=data
   else delete next[proofKey(r,site)]
   if(!save('fills9',updated))throw Error('存储空间不足')
   if(!save('priceRecords8',next)){save('fills9',fillRecords);throw Error('存储空间不足')}
   fillRecords=updated
   priceRecords=next;cache=null;render(true);showProof(r,site)
   holder.querySelector('h3').textContent+=(data||trades.length)?' · 已保存':' · 已清除'
  }catch(e){form.querySelector('.err').textContent=e.message}
 }
}
function drawTrend(holder,key,info,days){
 const latest=info.series.at(-1)?.[0]
 const data=info.series.filter(([t])=>trendDay(t)>trendDay(latest)-days)
 const n=data.length,name=trendKeys[key][0],value=v=>metricText(key,v)
 const note=info.warning?`<div class="trendAlert" role="status">${esc(info.warning)}</div>`:''
 const tip=key==='turnover_number'?'Steam 成交量与悠悠租单量分开统计。':key.endsWith('annual')?'此处为平台收益率。自定义租期和冷却见「出租收益」。':key==='sell_price'?'平台最低挂牌价，实际成交价可能不同。':key.includes('lease_price')?'日租为平台挂牌底价。':''
 if(!n){
  holder.innerHTML=`<div class="trendEmpty">暂无${name}记录</div>${note}<small>${tip}</small>`;return
 }
 const first=data[0],last=data.at(-1),raw=data.map(x=>x[1]),low=Math.min(...raw),high=Math.max(...raw)
 const diff=first[1]?100*(last[1]-first[1])/first[1]:null
 const imported=data.filter(([t])=>info.imported.has(t)).length
 const snapshots=data.filter(([t])=>info.times.has(t)).length
 const caption=`${chartDate(first[0])}${n>1?' 至 '+chartDate(last[0]):''} · ${n} 个点`
 holder.innerHTML=`<div class="trendStats"><div>最新<b>${value(last[1])}</b></div><div>区间变化<b>${n>1?signed(diff):'—'}</b></div><div>最低<b>${value(low)}</b></div><div>最高<b>${value(high)}</b></div></div>
 <div class="trendPlot"></div><div class="trendCaption">${caption}${snapshots?' · 含 '+snapshots+' 个本机快照':''}${imported?' · 含 '+imported+' 个手动导入点':''}${info.cached?' · 缓存':''}</div>${note}<small>${tip}</small>`
 const plot=holder.querySelector('.trendPlot')
 if(n<2){plot.innerHTML='<div class="trendEmpty">仅有一个观测点，暂无法连线</div>';return}
 const W=Math.max(250,Math.floor(holder.clientWidth)),H=W<460?188:218
 const margin=Math.min(W*.31,Math.max(54,value(high).length*7+10)),end=W-14,bottom=H-28
 const pad=Math.max((high-low)*0.12,high===low?Math.max(0.02,high*.035):0.00001)
 const count=trendKeys[key][2]==='件',floor=Math.max(0,count?Math.floor(low-pad):low-pad)
 const ceiling=count?floor+4*Math.ceil((high+pad-floor)/4):high+pad
 const X=t=>margin+(end-margin)*(t-first[0])/(last[0]-first[0])
 const Y=v=>bottom-(v-floor)/(ceiling-floor)*(bottom-14)
 let svg=`<svg viewBox="0 0 ${W} ${H}" class="trendSvg" role="img" aria-label="${name}，${caption}"><defs><linearGradient id="blueShade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2867ed" stop-opacity=".18"/><stop offset="1" stop-color="#2867ed" stop-opacity=".01"/></linearGradient></defs>`
 for(let i=0;i<5;i++){
  const v=floor+(ceiling-floor)*i/4,y=Y(v)
  svg+=`<path d="M${margin} ${y}H${end}" stroke="#e6edf6" stroke-dasharray="3 3"/><text x="${margin-7}" y="${y+4}" text-anchor="end">${count?fmt(v,0):value(v)}</text>`
 }
 const ticks=W<430?3:5,span=last[0]-first[0]
 for(let i=0;i<ticks;i++){
  const t=first[0]+span*i/(ticks-1),d=chartDate(t)
  svg+=`<text x="${X(t)}" y="${H-5}" text-anchor="${!i?'start':i===ticks-1?'end':'middle'}">${span<86400000?d.slice(11):span>300*86400000?d.slice(0,10):d.slice(5,10)}</text>`
 }
 const runs=[]
 for(const pair of data){
  if(!runs.length||pair[0]-runs.at(-1).at(-1)[0]>86400000*1.75)runs.push([])
  runs.at(-1).push(pair)
 }
 for(const run of runs){
  const coords=run.map(([t,v])=>X(t).toFixed(2)+' '+Y(v).toFixed(2)).join(' L')
  svg+=`<path d="M${coords} V${bottom} H${X(run[0][0])} Z" fill="url(#blueShade)"/><path d="M${coords}" stroke="#2362dc" stroke-width="2" stroke-linejoin="round" fill="none"/>`
  for(const [t,v] of run)if(run.length===1||n<50||info.times.has(t)||t===last[0])svg+=`<circle cx="${X(t)}" cy="${Y(v)}" r="3.3" stroke="white" stroke-width="1.2" fill="${info.times.has(t)?'#cb781a':info.imported.has(t)?'#078870':'#2362dc'}"/>`
 }
 plot.innerHTML=svg+`<g class="cursorLine" visibility="hidden"><path stroke="#7387a6" stroke-dasharray="3 3" d="M0 14 V${bottom}"/><circle r="4.5" fill="#1d56d6" stroke="white" stroke-width="2"/></g></svg><output hidden></output>`
 const cursor=plot.querySelector('g'),output=plot.querySelector('output')
 let index=n-1
 const inspect=i=>{
  index=Math.min(n-1,Math.max(0,i))
  const [t,v]=data[index],x=X(t)
  cursor.setAttribute('visibility','visible');cursor.setAttribute('transform','translate('+x+' 0)')
  cursor.lastElementChild.setAttribute('cy',Y(v))
  output.hidden=false;output.textContent=chartDate(t)+(info.times.has(t)?' · 快照':info.imported.has(t)?' · 手动导入':'')+'\n'+name+'  '+value(v)
  output.style.left=Math.max(0,Math.min(W-output.offsetWidth,x>W/2?x-output.offsetWidth-9:x+9))+'px'
 }
 plot.tabIndex=0
 plot.onpointermove=plot.onpointerdown=e=>{
  const box=plot.getBoundingClientRect(),x=(e.clientX-box.left)*W/box.width
  const t=first[0]+(x-margin)/(end-margin)*span
  let start=0,stop=n-1
  while(start<stop){const m=(start+stop)>>1;if(data[m][0]<t)start=m+1;else stop=m}
  inspect(start&&t-data[start-1][0]<data[start][0]-t?start-1:start)
 }
 plot.onpointerleave=plot.onblur=()=>{cursor.setAttribute('visibility','hidden');output.hidden=true}
 plot.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();inspect(index+(e.key==='ArrowRight'?1:-1))}}
}
function mountTrend(r,keep=null){
 const card=by('trendCard'),site=state.platform
 let key=state.tab==='bargain'?'sell_price':({sRate:'short_lease_price',sRef:'short_lease_price',lRate:'long_lease_price',lRef:'long_lease_price'}[state.sort]||trendFor(state.sort)||'sell_price'),days=30
 card.innerHTML=`<div class="trendTitle"><strong>历史走势</strong><span id="trendSource"></span><button class="link push" id="refreshTrend" ${local?'':'hidden'}>重新获取</button></div>
 <div class="trendButtons"><select aria-label="走势指标" id="trendPicker">${Object.entries(trendKeys).map(([k,[n]])=>opt(k,n)).join('')}</select>
 <div class="chips" id="trendPeriods">${[[7,'7 天'],[15,'15 天'],[30,'30 天'],[90,'90 天'],[180,'半年'],[365,'1 年'],[1095,'3 年']].map(([d,n])=>`<button data-period="${d}">${n}</button>`).join('')}</div></div><div id="curveChecks"></div><div id="trendContent"></div>`
 const picker=by('trendPicker'),area=by('trendContent')
 picker.value=key
 showProof(r,site)
 const group=by('curveChecks'),records=new Map(),pending=new Map()
 let selected=keep?.keys||[key]
 if(keep){days=keep.days;key=selected[0]}
 group.innerHTML=Object.entries(curveColors).map(([k,c])=>`<label style="--curve:${c}"><input type="checkbox" value="${k}">${k==='sell_price'?chartSites[chartSite(k,site)]+'售价':trendKeys[k][0]}</label>`).join('')
 function paint(){
  if(!card.isConnected)return
  for(const b of by('trendPeriods').children)b.classList.toggle('active',+b.dataset.period===days)
  group.hidden=!Object.hasOwn(curveColors,key)
  for(const el of group.querySelectorAll('input')){
   el.checked=selected.includes(el.value)
   el.disabled=selected.length===1&&el.checked
  }
  picker.value=key
  by('trendSource').textContent=[...new Set(selected.map(k=>chartSites[chartSite(k,site)]))].join(' / ')+' · CSQAQ'
  by('refreshTrend').disabled=selected.some(k=>pending.has(k))
  if(selected.length>1)return drawCombined(area,selected,records,days,site)
  const info=records.get(key)
  if(info)drawTrend(area,key,info,days)
  else area.innerHTML='<div class="trendEmpty" role="status">正在读取'+trendKeys[key][0]+'…</div>'
 }
 function load(refresh=false){
  for(const k of selected){
   if(refresh)records.delete(k)
   if(!records.has(k)&&!pending.has(k)){
    const request=fetchTrend(r,k,site,refresh).catch(e=>({series:[],warning:e.message})).then(info=>{
     records.set(k,info);pending.delete(k)
     if(!card.isConnected||!modal.open){commitTrends();return}
     if(k==='sell_price'&&!by('priceProof').querySelector('details[open]'))showProof(r,site)
     if(selected.includes(k))paint()
    })
    pending.set(k,request)
   }
  }
  paint()
 }
 by('trendPeriods').onclick=e=>{if(e.target.dataset.period){days=+e.target.dataset.period;paint()}}
 by('refreshTrend').onclick=()=>load(true)
 picker.onchange=()=>{key=picker.value;selected=[key];load()}
 group.onchange=e=>{
  const k=e.target.value
  selected=e.target.checked?[...selected,k]:selected.filter(t=>t!==k)
  key=selected[0];load()
 }
 load()
}

const chartSites={1:'BUFF',2:'悠悠有品',3:'Steam'}
const trendFields={sell_price:['recentDiscount','recentAsk','prevDiscount','weekDiscount','prevAsk','weekAsk'],turnover_number:['volume'],lease_annual:['shortYield'],long_lease_annual:['longYield'],transfer_price:['transfer']}
const chartDate=t=>new Date(t+28800000).toISOString().slice(0,16).replace('T',' ')
const chartSite=(key,site)=>trendKeys[key][4]||(site==='b'?1:2)
const indexKey=(id,key,site)=>id+'-'+chartSite(key,site)+'-'+key
const proofKey=(r,site)=>r.id+'-'+site
const trendFor=k=>Object.keys(trendFields).find(key=>trendFields[key].includes(k))||Object.keys(trendKeys).find(key=>trendKeys[key][1]===k)
const metricText=(key,n)=>trendKeys[key][2]==='¥'?money(n):trendKeys[key][2]==='%'?pct(n):n==null?'—':fmt(n,0)+' 件'
let trendIndex,historyImports,priceRecords,baseSamples,batchCandidates=[],scanJob,chartDirty=false,manualKey=''
function enrichTrade(r){
 const site=state.platform,stamp=trendDay(quoteTime(r.a.stamp)),cost=proceeds(r.bid,site,state.plan)
 const basis=trendSummary(r,'sell_price',site)?.basis
 Object.assign(r,tradeSignals(r,site,cost&&!cost.limited?cost.net-state.plan.buyCost:null,basis,priceRecords[proofKey(r,site)]))
 Object.assign(r,evaluateBargain(r,site,state.plan,state.comparison,fillRecords[proofKey(r,site)],priceRecords[proofKey(r,site)]))
 const sample=baseSamples.get(r.id)
 for(const key of ['turnover_number','lease_annual','long_lease_annual','transfer_price']){
  const field=trendKeys[key][1],info=trendSummary(r,key,site)
  const current=snapshotValue(r.a,key,chartSite(key,site))
  const fallback=sample&&trendDay(quoteTime(sample.stamp))===stamp&&sample.stamp<=r.a.stamp?snapshotValue(sample,key,chartSite(key,site)):null
  const fromChart=info?.last
  r[field]=current??fromChart??fallback
  if(r[field]!=null&&current==null)(r.origins??={})[field]=fromChart!=null?chartDate(info.time):sample.stamp
 }
}
function trendHelp(){
 show('如何比较和筛选',`${rulesExplanation()}<p>正折价表示当前售价更低。折价率 =（对照价 − 当前售价）÷ 对照价。切换买入平台时，求购、对照平台、挂牌和历史基准一同切换。</p>
 <p>求购溢价 =（最高求购 − 最低售价）÷ 最低售价。买卖价差只统计求购不高于售价的情况，价差大可能意味着很难卖出。费后价差按照本平台最高求购价，扣当前设置的出售、提现及买入费用后减去售价。超出单笔提现范围时留空。</p>
 <p>买入后考虑 7 天保护期，会员转租假设不缩短首次保护。求购可能限定磨损、图案或贴纸，同一 ID 内也有溢价差异。价格倒挂无法保证届时成交。</p>
 <p>前 3 次报价取本次快照前 7 天内最近 3 个采样点，包含同日记录。前一日和前 7 日对照按北京时间自然日计算。每天取最后一个有效挂牌，前 7 天至少有 4 天才算中位数。后 3 件取同一平台第二至第四件挂牌的中位数。点击行可补录，更新行情或更换平台后独立核对。</p>
 <p>左侧「添加筛选条件」可选图表中的全部指标。日成交量来自 Steam。悠悠收益率采用平台发布值，与「出租收益」中的自定义预估年化分开。部分指标需打开图表或使用「补充历史」，过户价为 0 视为缺报价。</p>
 <p>批量补充会按所选排序依次查询候选中尚未查过的 20 款。候选保留价格、分类等限制，暂时忽略需要补齐的历史条件。筛选结果只包含满足全部条件的款式。图表数据取行情当天或前一天最近的有效发布值。</p>`)
}
function renderTradeTools(candidates,ranges){
 const bargain=state.tab==='bargain',trade=state.tab==='trade'
 const historyFilters=Object.keys(ranges).filter(k=>Object.values(trendFields).some(fields=>fields.includes(k))||['room','refCount','limitAsk','refDiscount'].includes(k))
 by('bargainTools').hidden=!bargain
 by('historyTools').hidden=!(trade||bargain||historyFilters.length||scanJob)
 if(bargain){
  for(const b of by('edgePicks').children)b.classList.toggle('active',state.sort===b.dataset.edge&&state.desc)
  const notes={room:'买入空间 = 条件买入上限 − 当前售价。负数表示仍需降价。',saleDiscount:'逐笔成交来自手动录入或 CSV。均价和中位价至少有 3 笔才计入上限。',bookDiscount:'比较第二至第四件的挂牌中位价，需补录同一时点的三件报价。',bidEdge:'求购高于售价时为正。请核对磨损、图案限制及 7 天后可成交的价格。',spread:'价差越大，按求购退出时的损失可能越大。倒挂请看求购溢价。',recentDiscount:'取报价前 7 天内最近 3 次挂牌采样的中位数，含同日记录。',weekDiscount:'按行情日前 7 天的挂牌中位数比较，至少 4 天有价才计算。',nextDiscount:'第二件与最低价相同，折价为零。',dealDiscount:'请核对成交时间和特殊图案溢价。'}
  by('edgeNote').textContent=(notes[state.sort]||'正折价表示当前售价低于对照价。跨平台比较按同一饰品 ID 计算。')+(state.sort==='otherDiscount'?' 对照平台为'+peerTitle()+'，不含 Steam。':'')
 }
 if(by('historyTools').hidden)return
 const picker=by('collectMetric')
 const target=historyFilters.at(-1)||state.sort
 const auto=['room','refCount','limitAsk','refDiscount'].includes(target)?'sell_price':Object.keys(trendFields).find(k=>trendFields[k].includes(target))
 picker.value=scanJob?.key||manualKey||auto||(bargain?'sell_price':'turnover_number')
 const key=picker.value,site=state.platform,fields=trendFields[key]
 const active=Object.fromEntries(Object.entries(ranges).filter(([k])=>!historyFilters.includes(k)))
 const pool=candidates.filter(r=>matches(r,active))
 const known=pool.filter(r=>key==='sell_price'?r[fields.includes(target)?target:'weekDiscount']!=null:r[fields[0]]!=null).length
 batchCandidates=pool.filter(r=>{
  const idx=indexKey(r.id,key,site)
  const summary=trendIndex[idx]
  if(key==='sell_price'&&r.weekAsk!=null&&Date.now()-askCache.get(idx)?.time<3600000)return false
  if(!r.a.stamp||key==='sell_price'&&!r.price)return false
  if(key!=='sell_price'&&snapshotValue(r.a,key,chartSite(key,site))!=null)return false
  return !summary||summary.stamp!==r.a.stamp||Date.now()-summary.checked>=3600000
 })
 sortMarket(batchCandidates,state.sort,state.desc,false)
 by('historyCoverage').textContent=chartSites[chartSite(key,site)]+' · '+fmt(known,0)+' / '+fmt(pool.length,0)+' 款'+(key==='sell_price'?'可对照':'有值')
 const button=by('batchHistory')
 button.textContent=scanJob?'停止补充':!local?'需本机服务':!batchCandidates.length?'已查完':'补充前 '+Math.min(20,batchCandidates.length)+' 款'
 button.disabled=!scanJob&&(!local||!batchCandidates.length)
 picker.disabled=!!scanJob
}
async function fetchTrend(r,key,site,refresh=false){
 const platform=chartSite(key,site)
 let info={points:[],warning:'离线模式仅显示已保存的快照'}
 if(local){
  const res=await fetch('/chart',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:r.id,key,platform,refresh})})
  info=await res.json()
  if(!res.ok)throw Error(info.error||'无法读取图表')
 }
 const points=new Map(info.points),times=new Set()
 for(const pair of info.local||[])if(!points.has(pair[0])){points.set(...pair);times.add(pair[0])}
 for(const item of [baseSamples.get(r.id),r.a]){
  if(!item)continue
  const t=quoteTime(item.stamp),v=snapshotValue(item,key,platform)
  if(v!=null&&Number.isFinite(t)&&!points.has(t)){points.set(t,v);times.add(t)}
 }
 const imported=new Set()
 for(const [t,v] of historyImports[indexKey(r.id,key,site)]||[])if(!points.has(t)){points.set(t,v);imported.add(t)}
 const series=[...points].sort((a,b)=>a[0]-b[0])
 if(key==='sell_price'&&info.points.length)askCache.set(indexKey(r.id,key,site),{time:info.fetched,points:info.points.slice(-64)})
 const anchor=quoteTime(r.a.stamp),day=trendDay(anchor)
 if(trendFields[key]&&Number.isFinite(day)){
  const idx=indexKey(r.id,key,site)
  const last=series.findLast(([t])=>t<=anchor&&trendDay(t)>=day-1)
  const basis=key==='sell_price'?previousAsks(series,r.a.stamp):null
  if(!info.status||info.status===404||last||basis?.weekCount){
   const entry={stamp:r.a.stamp,basis,time:last?.[0],last:last?.[1],checked:info.status&&info.status!==404?0:Date.now()}
   if(!info.status||trendIndex[idx]?.stamp!==r.a.stamp||info.points.length||basis?.weekCount){
    trendIndex[idx]=entry
    chartDirty=true
   }
  }
 }
 return {...info,series,times,imported}
}
function commitTrends(redraw=true){
 if(!chartDirty)return
 chartDirty=false
 save('trendIndex8',trendIndex)
 cache=null
 if(redraw)render(true)
}
async function scanHistory(){
 if(scanJob){scanJob.stop=true;return}
 const key=by('collectMetric').value,site=state.platform
 const job=scanJob={key,stop:false},entries=batchCandidates.slice(0,20)
 const log=by('batchLog')
 by('batchHistory').textContent='停止补充';by('collectMetric').disabled=true
 let n=0,err='',missing=0
 try{
  for(const r of entries){
   if(job.stop)break
   log.textContent=`${chartSites[chartSite(key,site)]} · ${trendKeys[key][0]}　${n+1} / ${entries.length}　${r.name}`
   const info=await fetchTrend(r,key,site)
   if(info.status&&info.status!==404){err=info.warning;break}
   const metric=trendIndex[indexKey(r.id,key,site)]
   if(key==='sell_price'?metric?.basis?.weekAsk==null:metric?.last==null)missing++
   n++
  }
 }catch(e){err=e.message}
 finally{
  scanJob=null;commitTrends(false);render(true)
  log.textContent=(job.stop?'已停止，':'')+'已查 '+n+' 款，'+(key==='sell_price'?'缺 7 日中位数':'缺有效数据')+' '+missing+' 款。'+err
 }
}
function bindTrends(){
 historyImports=read('historyImports8',{})
 by('importTrade').onclick=tradeImportPanel
 priceRecords=read('priceRecords8',{})
 trendIndex=read('trendIndex8',{})
 baseSamples=new Map(seed.map(a=>[a.id,a]))
 by('compareHelp').onclick=by('batchHelp').onclick=trendHelp
 by('collectMetric').innerHTML=Object.keys(trendFields).map(k=>opt(k,k==='sell_price'?'历史售价':trendKeys[k][0])).join('')
 by('collectMetric').onchange=e=>{manualKey=e.target.value;by('batchLog').textContent='';render(true)}
 by('batchHistory').onclick=scanHistory
 by('edgePicks').onclick=e=>{
  const k=e.target.closest('[data-edge]')?.dataset.edge
  if(k){state.sort=k;state.desc=true;manualKey='';render()}
 }
 modal.addEventListener('close',()=>commitTrends())
}

function tradeImportPanel(){
 const n=Object.values(historyImports).reduce((v,list)=>v+list.length,0)
 show('导入历史或多档报价',`<p>选择下方任一模板。使用 UTF-8 CSV，时间按北京时间填写到分钟。记录只存于当前浏览器。</p>
 <h3>逐笔已售记录</h3>
 <p>同一 ID、平台、成交时间和成交价相同的行默认去重。多笔同价同时成交请提供不同编号。成交时间需早于或等于当前快照。</p>
 <button class="btn" id="fillTemplate">下载逐笔成交模板</button>
 <h3>历史走势</h3>
 <p>每行一个观测值，平台填写悠悠有品、BUFF 或 Steam。收益率按百分数填写，12.5 表示 12.5%。当前已有 ${fmt(n,0)} 条手动历史。</p>
 <p>指标可填 ${Object.values(trendKeys).map(v=>v[0]).join('、')}。日成交量只支持 Steam，租赁类只支持悠悠有品。导入历史补充折线和历史对照，当前挂牌仍取行情快照。</p>
 <button class="btn" id="historyTemplate">下载历史模板</button>
 <h3>多档报价与上笔成交</h3>
 <p>按当前筛选和买入平台生成模板。填写第二件或第二到第四件的售价，也可单独填写上笔成交价和时间。请保留原 ID、快照时间和当前售价。</p>
 <button class="btn" id="bookTemplate">导出待补录清单</button>
 <p>同一平台、ID、指标及时间的手动历史会被新记录替换。多档报价按平台与 ID 整行替换。未填写的行跳过。</p>
 <div class="line actions"><input id="tradeFile" aria-label="选择报价 CSV" type="file" accept=".csv,.tsv,.txt"><button class="btn primary" id="importTradeNow">确认导入</button></div><p id="csvError" role="alert" class="err"></p>`)
 const downloadCsv=(name,list)=>download(name,'\ufeff'+list.map(line=>line.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8')
 by('fillTemplate').onclick=()=>downloadCsv('逐笔成交.csv',[fillColumns])
 by('historyTemplate').onclick=()=>downloadCsv('历史走势.csv',[historyColumns])
 by('bookTemplate').onclick=()=>{
  const data=visible.filter(r=>r.price&&r.a.stamp).map(r=>[r.id,chartSites[chartSite('sell_price',state.platform)],r.a.stamp,r.price,'','','','',''])
  if(!data.length){by('csvError').textContent='请先移除缺数据的条件，筛出有售价的款式。';return}
  downloadCsv('多档报价与成交.csv',[proofColumns,...data])
 }
 const file=by('tradeFile'),error=by('csvError')
 by('importTradeNow').onclick=async()=>{
  try{
   if(!file.files.length||file.files[0].size>5*1024*1024)throw Error('请选择 5 MB 以内的 CSV')
   const text=await file.files[0].text()
   if(!file.isConnected)return
   if(text.split(/\r?\n/,1)[0].replaceAll('"','').includes('成交时间,成交价')||text.split(/\r?\n/,1)[0].includes('成交编号')||text.split(/\r?\n/,1)[0].includes('成交时间\t成交价')){
    const {next,added}=importFills(text,rows,fillRecords)
    if(!save('fills9',next))throw Error('浏览器存储空间不足')
    fillRecords=next;cache=null;modal.close();render();toast('新增 '+added+' 笔成交，重复记录已跳过');return
   }
   const {isHistory,result,count}=parseTradeCsv(text,rows)
   if(isHistory){
    const updated={...historyImports}
    for(const [idx,points] of Object.entries(result)){
     const all=new Map(updated[idx])
     for(const [t,v] of points)all.set(t,v)
     updated[idx]=[...all].sort((a,b)=>a[0]-b[0])
    }
    if(!save('historyImports8',updated))throw Error('浏览器存储空间不足，请缩小导入范围')
    historyImports=updated
    for(const idx of Object.keys(result))delete trendIndex[idx]
    chartDirty=true;commitTrends(false)
   }else{
    const updated={...priceRecords,...result}
    if(!save('priceRecords8',updated))throw Error('浏览器存储空间不足')
    priceRecords=updated
   }
   cache=null;modal.close();render();toast('已导入 '+count+' 条'+(isHistory?'走势记录':'报价对照'))
  }catch(e){error.textContent=e.message}
 }
}
function trendSummary(r,key,site){
 const idx=indexKey(r.id,key,site),item=trendIndex[idx]
 if(item?.stamp===r.a.stamp)return item
 const points=historyImports[idx]
 if(key==='sell_price'&&(points||askCache.has(idx)))return {basis:cachedBasis(r,site)}
 if(!points)return
 const t=quoteTime(r.a.stamp)
 const last=points.findLast(([time])=>time<=t&&trendDay(time)>=trendDay(t)-1)
 return last?{last:last[1],time:last[0],manual:true}:null
}

const curveColors={sell_price:'#235ed8',lease_annual:'#00866c',long_lease_annual:'#bb5719',short_lease_price:'#7045ba',long_lease_price:'#b03671'}
function drawCombined(area,keys,records,days,site){
 const {series,dates}=dailyComparison(keys.map(k=>[k,records.get(k)?.series||[]]),days)
 const label=k=>(k==='sell_price'?chartSites[chartSite(k,site)]:'悠悠')+trendKeys[k][0]
 const notices=series.map(({key,byDay})=>{
  const entry=records.get(key)
  const note=!entry?'加载中…':entry.warning||(!byDay.size?'区间无数据':'')
  return note?label(key)+' · '+note:''
 }).filter(Boolean)
 area.innerHTML='<div class="trendPlot"></div><div class="trendCaption"></div>'+notices.map(x=>'<div class="trendAlert">'+esc(x)+'</div>').join('')+
 '<small>按北京时间每天最后一个有效值对齐，缺日报价留空。收益率采用悠悠发布值，与上方自定义年化口径不同。</small>'
 const plot=area.querySelector('.trendPlot'),caption=area.querySelector('.trendCaption')
 if(!dates.length){plot.innerHTML='<div class="trendEmpty">暂无可绘制的对照数据</div>';return}
 const W=Math.max(245,area.clientWidth),left=W<420?55:72,right=W-(W<420?48:64)
 const date=d=>dayName(d)
 const X=d=>dates.length===1?(left+right)/2:left+(right-left)*(d-dates[0])/(dates.length-1)
 const active=series.filter(s=>s.byDay.size)
 const price=active.filter(s=>s.key==='sell_price')
 const rents=active.filter(s=>s.key.endsWith('lease_price'))
 const rates=active.filter(s=>s.key.endsWith('annual'))
 const split=price.length&&rents.length
 const bottom=split?315:213
 let svg=`<svg class="trendSvg" role="img" aria-label="${keys.map(label).join('、')}，${date(dates[0])} 至 ${date(dates.at(-1))}" viewBox="0 0 ${W} ${bottom+26}">`
 function axis(group,top,base,isRight=false){
  if(!group.length)return
  const raw=group.flatMap(s=>Array.from(s.byDay.values(),p=>p[1]))
  const high=Math.max(...raw),low=Math.min(...raw),pad=Math.max((high-low)*.09,high*.002,.01)
  const min=Math.max(0,low-pad),max=high+pad
  const Y=v=>base-(base-top)*(v-min)/(max-min)
  const ticks=top>200?2:4
  for(let j=0;j<=ticks;j++){
   const v=min+(max-min)*j/ticks,y=Y(v)
   const text=isRight?fmt(v,1)+'%':'¥'+fmt(v,high>=100?0:2)
   if(!isRight||!price.length&&!rents.length)svg+=`<path d="M${left} ${y}H${right}" stroke="#e1e8f3" stroke-dasharray="3 3"/>`
   svg+=`<text x="${isRight?right+5:left-5}" y="${y+4}" text-anchor="${isRight?'start':'end'}">${text}</text>`
  }
  for(const item of group){
   const {key,byDay}=item
   const color=curveColors[key]
   let path=''
   for(const d of dates){
    if(!byDay.has(d))continue
    const x=X(d).toFixed(1),y=Y(byDay.get(d)[1]).toFixed(1)
    path+=(byDay.has(d-1)?'L':'M')+x+' '+y
    if(dates.length<=30||!byDay.has(d-1)&&!byDay.has(d+1))svg+=`<circle cx="${x}" cy="${y}" r="2.5" fill="${color}"/>`
   }
   svg+=`<path d="${path}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>`
  }
 }
 axis(price.length?price:rents,14,split?182:bottom)
 axis(rates,14,split?182:bottom,true)
 if(split){
  svg+=`<text x="${left}" y="209">日租金（元）</text>`
  axis(rents,223,bottom)
 }
 const ticks=Math.min(W<460?3:5,dates.length)
 for(let i=0;i<ticks;i++){
  const d=dates[Math.round((dates.length-1)*i/Math.max(1,ticks-1))]
  svg+=`<text x="${X(d)}" y="${bottom+20}" text-anchor="${ticks===1?'middle':!i?'start':i===ticks-1?'end':'middle'}">${dates.length>300?date(d).slice(0,7):date(d).slice(5)}</text>`
 }
 plot.innerHTML=svg+`<path class="crosshair" visibility="hidden" d="M0 10V${bottom}" stroke="#586c89" stroke-dasharray="4 3"/></svg><output hidden></output>`
 caption.textContent=date(dates[0])+' 至 '+date(dates.at(-1))+' · '+series.map(({key,byDay})=>trendKeys[key][0]+' '+byDay.size+' 天').join(' · ')
 const cursor=plot.querySelector('.crosshair'),out=plot.querySelector('output')
 let index=dates.length-1
 function inspect(i){
  index=Math.min(dates.length-1,Math.max(0,i))
  const d=dates[index],x=X(d)
  cursor.setAttribute('visibility','visible');cursor.setAttribute('transform','translate('+x+' 0)')
  out.textContent=[date(d),...series.map(({key,byDay})=>{
   const point=byDay.get(d)
   return label(key)+'  '+(point?metricText(key,point[1])+'  '+chartDate(point[0]).slice(11):'—')
  })].join('\n')
  out.hidden=false
  out.style.left=Math.max(0,Math.min(W-out.offsetWidth,x>W/2?x-out.offsetWidth-8:x+8))+'px'
 }
 plot.tabIndex=0
 plot.onpointerdown=plot.onpointermove=e=>{
  const box=plot.getBoundingClientRect()
  inspect(Math.round(((e.clientX-box.left)*W/box.width-left)/(right-left)*(dates.length-1)))
 }
 plot.onpointerleave=plot.onblur=()=>{out.hidden=true;cursor.setAttribute('visibility','hidden')}
 plot.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();inspect(index+(e.key==='ArrowRight'?1:-1))}}
}
