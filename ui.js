
const $=q=>document.querySelector(q),by=id=>document.getElementById(id)
const esc=v=>String(v??'').replace(/[<>&"']/g,ch=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[ch]))
const icon=k=>icons[k]||''
document.querySelectorAll('i[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
const fmt=(v,d=2)=>v==null?'—':(v===0?0:v).toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d})
const money=v=>v==null?'—':'¥'+fmt(v)
const pct=(v,sign=false)=>v==null?'—':(sign&&v>0?'+':'')+fmt(v)+'%'
const signed=v=>`<span class="${v>0?'pos':v<0?'neg':''}">${pct(v,true)}</span>`
const names={...comparisonNames,...tradeLabels,...rentalLabels,grade:'状态',cost:'成本基准',need:'保本付费日',cash:'按期现金',shortCount:'短单样本',longCount:'长单样本',paid:'收租天数',days:'到账天数',profit:'净盈亏',roi:'总回报',riskPct:'压力回报',maxPrice:'出价上限',gap:'距上限',efficiency:'千元日收',precise:'精确磨损',relative:'同类月差值 (百分点)',marketGap:'样本月差值 (百分点)',shortFlow:'短租百件日新单',longFlow:'长租百件日新单',price:'售价',y:'悠悠售价',b:'BUFF 售价',short:'短租挂牌/天',long:'长租挂牌/天',annual:'租金年化',orders:'新租单数',lease:'悠悠在租数',bid:'求购价',sell:'在售数量',buy:'求购数',spread:'买卖价差',depth:'求购 / 在售',stock:'存世量',day:'今日涨跌',change:'周涨跌',month:'月涨跌',volume:'Steam 日成交'}
const amounts=[...comparisonAmounts,...tradeAmounts,'sRef','lRef','amount1','amount7','amount30','cost','cash','profit','maxPrice','gap','price','y','b','short','long','bid'],rates=[...comparisonRates,...tradeRates,'sRate','lRate','sRatio','lRatio','roi','riskPct','annual','depth','spread','change','month','day']
const label=k=>names[k]+(amounts.includes(k)?' (¥)':rates.includes(k)?' (%)':'')
const opt=(v,t)=>`<option value="${esc(v)}">${esc(t)}</option>`
const initial=()=>({comparison:{...comparisonDefaults},viewSignal:'',plotBasis:'weekDiscount',verifyDays:7,plan:{...defaults},decision:'',platform:'y',wear:[],type:'',edition:'',model:'',priced:false,thin:true,ranges:{},q:'',tab:'rent',sort:'sRate',tier:'both',market:'y',cutoff:'',columns:{},desc:true})
const read=(key,d)=>{try{return JSON.parse(localStorage.getItem('sd2.'+key))??d}catch{return d}}
let state=read('filters4',{...initial(),plan:read('filters3',{}).plan??{...defaults}}),fav=read('fav',[]),presets=read('presets3',[]).filter(x=>!['示例 · 租金与价差','示例 · BUFF 供需'].includes(x.name)),localRows=read('data',seed),rows=localRows,book=read('book3',{}),universe=[],ownedOnly=false,only=false,visible=[],limit=60,fold=read('fold',true),timeout
state={...initial(),...state}
function cleanRanges(){
 state.wear=selectedWears(state.wear)
 state.comparison={...comparisonDefaults,...state.comparison}
 if(!Object.hasOwn(comparisonLabels,state.viewSignal))state.viewSignal=""
 state.plan=resolveUU({...defaults,...state.plan},state.platform)
 for(const k of Object.keys(state.ranges))if(!Object.hasOwn(names,k))delete state.ranges[k]
 for(const [tab,list] of Object.entries(state.columns)){
  const kept=list.filter(k=>Object.hasOwn(names,k))
  if(kept.length)state.columns[tab]=kept
  else delete state.columns[tab]
 }
 if(state.sort&&!Object.hasOwn(names,state.sort))state.sort=state.tab==='rent'?'sRate':state.tab==='bargain'?'otherDiscount':''
 for(const k of quickKeys)if(!rangeOn(state.ranges[k]))delete state.ranges[k]
}
cleanRanges()
if(!read('upgrade5',false)){
 if(state.tab==='rent'&&!state.sort)state.sort=state.tier==='long'?'lRate':'sRate'
 save('upgrade5',true)
}
let feeds=read('rental4',{}),demo=false
function toast(s){const m=by('msg');m.textContent=s;m.hidden=false;clearTimeout(timeout);timeout=setTimeout(()=>m.hidden=true,3500)}
function save(k,v){try{localStorage.setItem('sd2.'+k,JSON.stringify(v));return true}catch{toast('浏览器存储不可用，请导出备份');return false}}
const platform=()=>state.platform==='y'?'悠悠':'BUFF'
const term=()=>routes[state.plan.strategy]
const typeOf=r=>['手套','匕首'].includes(r.type)?r.type:'其他'
const modal=$('dialog')
function show(title,body){
 by('head').querySelector('h2').textContent=title
 by('body').innerHTML=body
 modal.classList.toggle('wide',!!by('summaryOrders')||!!by('columnList')||!!by('cases')||!!by('recordForm')||!!by('planForm'));if(!modal.open)modal.showModal();modal.scrollTop=0
}
by('close').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal&&!(e.clientX>=modal.getBoundingClientRect().left&&e.clientX<=modal.getBoundingClientRect().right&&e.clientY>=modal.getBoundingClientRect().top&&e.clientY<=modal.getBoundingClientRect().bottom))modal.close()}
function closeFilters(){document.body.classList.remove('filtering')}
by('openFilters').onclick=()=>document.body.classList.add('filtering')
by('veil').onclick=by('done').onclick=closeFilters
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.open)closeFilters()})
function filterUI(){
 nameVenues()
 by('platform').value=state.platform
 by('strategy').innerHTML=Object.entries(routes).map(([k,v])=>opt(k,v)).join('')
 by('strategy').value=state.plan.strategy
 by('decision').innerHTML=opt('','全部状态')+['条件达标','待核实','未达标','缺数据','超期','禁止'].map(k=>opt(k,k)).join('')
 by('decision').value=state.decision

 by('saved').hidden=!presets.length
 by('preset').innerHTML=opt('','套用我的筛选（'+presets.length+'）')+presets.map((p,i)=>opt(i,p.name)).join('')
 by('del').hidden=true
 refreshTypes()
 by('floatFields').innerHTML=`<div class="line">${(state.ranges.precise||['','']).map((v,i)=>`<input id="precise${i?'Max':'Min'}" aria-label="精确磨损${i?'最大':'最小'}" type="number" min="0" max="1" step="any" placeholder="${i?'最高 1':'最低 0'}" value="${esc(v)}" data-i="${i}">`).join('–')}</div>`
 by('floatFilter').open=!!rangeOn(state.ranges.precise)
 by('q').value=state.q
 const renderRanges=entries=>entries.map(([k,v])=>`<div class="range">
 <div class="line"><label for="${k}Min">${label(k)}</label><button class="push" data-remove="${k}" title="清除${names[k]}">${icon('x')}</button></div>
 <div class="line">${v.map((s,i)=>`<input type="number" step="any" aria-label="${names[k]}${i?'最高':'最低'}" id="${k}${i?'Max':'Min'}" value="${esc(s)}" data-key="${k}" data-i="${i}" placeholder="${i?'最高':'最低'}">`).join('<span>–</span>')}</div></div>`).join('')
 const primary=state.tab==='bargain'?['price','sell','buy','otherDiscount','bidEdge','weekDiscount']:state.tab==='volumes'?['price','sell','volume1','volume7','volume30','lease']:state.tab==='rent'?['price','sell','sRate','lRate','lease']:['price','sell','lease']

 for(const k of primary)state.ranges[k]??=['','']
 const pairs=Object.entries(state.ranges)
 by('basicRanges').innerHTML=renderRanges(primary.map(k=>[k,state.ranges[k]]))
 by('ranges').innerHTML=renderRanges(pairs.filter(([k])=>k!=='precise'&&!primary.includes(k)))
 by('add').innerHTML=opt('','＋ 添加筛选条件')+Object.keys(names).filter(k=>k!=='grade'&&k!=='precise'&&!state.ranges[k]).map(k=>opt(k,label(k))).join('')
}
function reset(keepType=''){
 const {plan,platform,tab}=state
 state={...initial(),type:typeof keepType==='string'?keepType:'',plan:{...plan,strategy:'best'},platform,tab,verifyDays:state.verifyDays,thin:state.thin,sort:tab==='plan'?'grade':tab==='rent'?'sRate':tab==='bargain'?'otherDiscount':'',market:state.market,tier:state.tier,cutoff:state.cutoff,columns:state.columns}
 filterUI();render()
}
by('strategy').onchange=e=>{state.plan.strategy=e.target.value;render()}
by('decision').onchange=e=>{state.decision=e.target.value;render()}
by('reset').onclick=by('clear').onclick=reset
by('platform').onchange=e=>{state.platform=e.target.value;state.plan=resolveUU(state.plan,state.platform);state.viewSignal='';filterUI();render()}
by('wear').onclick=e=>{
 const b=e.target.closest('[data-wear]')
 if(!b)return
 const w=b.dataset.wear
 state.wear=!w?[]:state.wear.includes(w)?state.wear.filter(x=>x!==w):selectedWears([...state.wear,w])
 render()
 by('wear').querySelector('[data-wear="'+w+'"]')?.focus({preventScroll:true})
}
by('floatFields').oninput=e=>{
 const pair=state.ranges.precise??=['','']
 pair[e.target.dataset.i]=e.target.value
 if(!rangeOn(pair))delete state.ranges.precise
 render()
}
by('types').onclick=e=>{const btn=e.target.closest('[data-type]');if(btn){state.type=btn.dataset.type;state.model='';filterUI();render();chooseCategory()}}
by('basicRanges').oninput=by('ranges').oninput=e=>{const {key,i}=e.target.dataset;state.ranges[key][i]=e.target.value;render()}
by('basicRanges').onclick=by('ranges').onclick=e=>{const btn=e.target.closest('[data-remove]');if(btn){delete state.ranges[btn.dataset.remove];filterUI();render()}}
by('add').onchange=e=>{const k=e.target.value;if(k){state.ranges[k]=['',''];filterUI();by(k+'Min').focus();render()}}
by('q').oninput=e=>{state.q=e.target.value;render()}
by('save').onclick=()=>{
 show('保存筛选方案',`<p>保存当前条件、搜索词、平台、排序和测算设置。下次套用时会重新筛选最新行情。方案仅在当前浏览器可用。</p><label for="presetName">方案名称</label><input id="presetName" maxlength="32" placeholder="例如 500～2000 元匕首 · 短租优先"><p class="err"></p><div class="line"><button id="saveGo" class="btn primary push">保存</button></div>`)
 by('presetName').focus()
 by('saveGo').onclick=()=>{
  const name=by('presetName').value.trim()
  if(!name||presets.some(p=>p.name===name))return $('#body .err').textContent='请填写未使用的方案名'
  presets.push({name,state:structuredClone(state)});save('presets3',presets);modal.close();filterUI()
  by('preset').value=presets.length-1;by('del').hidden=false
 }
}
by('preset').onchange=e=>{
 const n=e.target.value;by('del').hidden=n===''
 if(n!==''){state={...initial(),...structuredClone(presets[n].state)};cleanRanges();filterUI();render();chooseCategory();by('preset').value=n;by('del').hidden=false}
}
by('del').onclick=()=>{const n=by('preset').value;if(n!==''&&confirm('删除方案“'+presets[n].name+'”？')){presets.splice(+n,1);save('presets3',presets);filterUI()}}
by('settings').onclick=by('basis').onclick=settingsPanel
for(const k of ['plan','rent','bargain','volumes','trade'])by(k).onclick=()=>{if(state.tab===k)return;state.tab=k;state.viewSignal='';cleanRanges();if(k!=='volumes')demo=false;state.sort=k==='plan'?'grade':k==='rent'?'sRate':k==='bargain'?'otherDiscount':'';state.desc=true;filterUI();render()}
for(const k of ['all','fav','owned'])by(k).onclick=()=>{only=k==='fav';ownedOnly=k==='owned';render()}
let cache
const quickMetrics=new Set([...Object.keys(comparisonNames),...Object.keys(tradeLabels),'y','b','price','sell','buy','bid','short','long','lease','spread','depth','stock','change','month','day','volume',...Object.keys(rentalLabels)])
function refresh(advanced=false){
 const full=advanced||state.tab==='plan'||!!state.sort&&!quickMetrics.has(state.sort)||Object.entries(state.ranges).some(([k,v])=>rangeOn(v)&&!quickMetrics.has(k))||currentColumns().some(k=>!quickMetrics.has(k))
 const key=state.platform+JSON.stringify([state.comparison,state.plan,state.market,state.tier,cutoffDate(),demo,state.verifyDays])
 if(cache?.rows===rows&&cache.book===book&&cache.key===key&&(!full||cache.full)&&Date.now()-cache.time<60000)return
 const time=Date.now()
 const source=rentSource(),date=cutoffDate()
 const baseRows=rows.map(a=>{
  const r=compute(a,state)
  enrichTrade(r)
  r.model=itemModel(r.name);r.edition=itemEdition(r.name)
  r.searchText=(r.id+' '+r.name+' '+r.type+' '+r.wear+(r.wear==='无涂装'?' '+r.model+'原皮 原版':'')).toLowerCase()
  return r
 })
 wearIndex(baseRows)
 universe=baseRows.map(r=>{
  const record=book[r.id],mode=record?.status||'buy'
  Object.assign(r,rentalMetrics(r,state,source[r.id],date,demo?null:(feeds.y?.[r.id]||null)))
  return full?evaluate(r,state,record,time):Object.assign(r,{mode,owned:mode!=='buy'})
 })
 if(full)compare(universe)
 cache={key,rows,book,time,full}
}
let rentalRanks=new Map()
function render(retainPage=false){
 save('filters4',state)
 const ps=by('preset')
 if(ps.value!==''&&JSON.stringify(presets[ps.value]?.state)!==JSON.stringify(state)){ps.value='';by('del').hidden=true}
 const s=state
 const lookup=s.q.toLowerCase().trim().split(/\s+/)
 refresh()
 const base=universe.filter(r=>(!ownedOnly||r.owned)&&(!only||fav.includes(r.id)))
 const typed=s.type?base.filter(r=>s.type===r.type):base
 const ranges=Object.fromEntries(Object.entries(s.ranges).filter(([,v])=>rangeOn(v)))
 const ranked=s.tab==='rent'&&['sRate','lRate'].includes(s.sort)
 const byName=r=>lookup.every(w=>r.searchText.includes(w))
 const beforeWear=typed.filter(r=>(s.tab!=='plan'||!s.decision||s.decision===r.status)&&(!s.model||s.model===r.model)&&(!s.edition||s.edition===r.edition)&&(!s.priced||r.short||r.long))
 const counts=new Map()
 for(const r of beforeWear)if(byName(r)&&matches(r,ranges)&&(s.tab!=='bargain'||!s.viewSignal||r.verdict===s.viewSignal))counts.set(r.wear,(counts.get(r.wear)||0)+1)
 by('wear').innerHTML=['',...wearOptions].map((w,i)=>{
  const on=w?s.wear.includes(w):!s.wear.length
  const n=w?counts.get(w)||0:[...counts.values()].reduce((a,b)=>a+b,0)
  return `<button type="button" data-wear="${w}" class="${on?'active':''}" aria-pressed="${on}" title="${wearIntervals[i-1]||w||'不限磨损'}"><span>${w||'全部'}${wearIntervals[i-1]?'<small>'+wearIntervals[i-1]+'</small>':''}</span><small>${n}</small></button>`
 }).join('')
 const poolByType=beforeWear.filter(r=>!s.wear.length||s.wear.includes(r.wear))
 const candidates=poolByType.filter(byName)
 const matched=candidates.filter(r=>matches(r,ranges))
 visible=s.tab==='bargain'&&s.viewSignal?matched.filter(r=>r.verdict===s.viewSignal):matched.slice()
 const key=s.sort
 sortMarket(visible,key,s.desc,s.tab==='rent'&&s.thin)
 rentalRanks.clear()
 if(ranked){
  const ordered=s.q.trim()?sortMarket(poolByType.filter(r=>matches(r,ranges)),key,s.desc,s.thin):visible
  ordered.forEach((r,i)=>{if(r[key]!=null)rentalRanks.set(r.id,i+1)})
 }
 by('title').textContent=ownedOnly?'我的持仓':only?'我的自选':s.tab==='plan'?'策略测算':s.tab==='bargain'?'捡漏对比':'出租市场'
 by('nf').textContent=rows.filter(r=>fav.includes(r.id)).length
 for(const k of ['plan','rent','bargain','volumes','trade','fav','all','owned'])by(k).classList.toggle('active',s.tab===k||(ownedOnly?'owned':only?'fav':'all')===k)
 by('count').innerHTML=`${only?'自选':ownedOnly?'持仓':'已载入'} ${fmt(base.length,0)}${s.type?' → '+esc(s.type)+' '+fmt(typed.length,0):''} → 匹配 <b>${fmt(visible.length,0)}</b> 款`
 by('basis').innerHTML=esc(term())+' · '+s.plan.horizon+' 天内到账 · '+(s.plan.rental==='y'?'悠悠':'BUFF')+'出租 '+icon('settings-2')
 renderRental()
 renderTradeTools(candidates,ranges)
 if(s.tab==='bargain')renderBargain(matched)
 if(!retainPage){pageNumber=1;$('.list .scroll').scrollTop=0}
 table();chart()
}
function metric(r,k){
 const v=r[k]
 if(['sRef','lRef'].includes(k)){
  const basis=r[k[0]+'Basis'],raw=k==='sRef'?r.short:r.long
  return money(v)+(basis?.adjusted?' <small class="rawQuote">原 '+money(raw)+'</small>':'')
 }
 if(['sRatio','lRatio'].includes(k))return v==null?'—':fmt(v,4)+'%'
 if(['mean7','mean30','sCycle','lCycle'].includes(k))return fmt(v)
 if(k==='grade')return badge(r.status)
 if(['shortFlow','longFlow','marketGap','relative'].includes(k))return fmt(v,2)
 if(k==='days')return r.status==='禁止'?'—':fmt(v,1)+' 天'
 if(k==='efficiency')return fmt(v,3)
 if(k==='precise')return fmt(v,6)
 if(['profit','roi','riskPct'].includes(k)&&v!=null)return '<b class="'+(v<0?'neg':'pos')+'">'+(k==='profit'?money(v):pct(v,true))+'</b>'
 if(k==='spread'&&r.bid>r.price&&r.price)return '<span class="warn">倒挂</span>'
 if(v==null)return '—'
 if(k==='sRate'||k==='lRate')return v<0?'<span class="negRate">'+pct(v)+'</span>':k===state.sort?'<span class="yield">'+pct(v)+'</span>':pct(v)
 if(k==='annual')return `<span class="yield">${pct(v)}</span>`
 if(['day','change','month','bidEdge','otherDiscount','weekDiscount','recentDiscount','prevDiscount','nextDiscount','bookDiscount','dealDiscount'].includes(k))return signed(v)
 if(rates.includes(k))return pct(v)
 return amounts.includes(k)?money(v):fmt(v,0)
}
function risk(r){
 const reasons=[]
 if(r.price&&r.bid>r.price)reasons.push(`${platform()}求购高于售价，可能限定图案或磨损。请核对可成交数量与报价时间。`)
 const flags=[...new Set(['sRate','lRate'].flatMap(k=>quoteFlags(r,k)))]
 if(flags.length)reasons.push(flags.join('，')+'。请核对实际成交租金。')
 if(r.id===25091&&r.a.origin==='CSQAQ 公开页')reasons.push('页面周涨幅与按 BUFF 现价和涨额反推的结果有差异。')
 return reasons
}
function thumb(a){
 const allowed=typeof a.img==='string'&&/^https:\/\/(market|g)\.fp\.ps\.netease\.com\/(market\/)?file\/[a-zA-Z0-9]+$/.test(a.img)
 return `<div class="thumb">${allowed?`<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${esc(a.img)}">`:icon('photo')}</div>`
}
document.addEventListener('error',e=>{if(e.target.tagName==='IMG'&&e.target.parentNode)e.target.parentNode.innerHTML=icon('photo')},true)
function marketCell(r,k){
 if(state.tab==='bargain'){
  const display=comparisonCell(r,k)
  if(display!=null)return display
 }
 if(['bidEdge','afterFees','bidDiff'].includes(k)&&r.bid>r.price&&r.price&&r[k]!=null)return metric(r,k)+' <small class="crossMark" title="求购可能指定磨损、贴纸或图案，请核查可成交条件">需核对</small>'
 if(r.origins?.[k])return metric(r,k)+'<small class="rawQuote" title="数据时间 '+esc(r.origins[k])+'">'+esc(r.origins[k].slice(5,10))+'</small>'
 if(!['sRate','lRate'].includes(k))return metric(r,k)
 const code=k[0],gate=r[code+'Check'],reason=r[code+'Reason']
 const rank=k===state.sort&&rentalRanks.get(r.id)
 const place=rank?`<small class="subQuote" title="保留筛选条件，按搜索前的列表顺序计算">${state.q.trim()?'搜索前':''}第 ${rank} 名</small>`:''
 if(reason)return '<span class="noEvidence">'+esc(reason)+'</span>'
 return metric(r,k)+place+(gate.pass?'<small class="proofOk">单量达标</small>':'')
}
function table(){
 let cols=currentColumns()
 if(state.tab==='rent'&&!state.columns.rent&&matchMedia('(max-width:760px)').matches){
  const key=['lRate','sRate'].includes(state.sort)?state.sort:'sRate'
  cols=[...new Set([key,'price',key[0]+'Ref','lease',...cols])]
 }
 const pages=Math.max(1,Math.ceil(visible.length/limit))
 pageNumber=Math.min(pages,Math.max(1,pageNumber))
 const start=(pageNumber-1)*limit
 $('thead').innerHTML='<tr><th>饰品名称</th>'+cols.map(k=>`<th class="${k===state.sort?'sorted':''}"><button data-sort="${k}" title="${esc(label(k))}">${k==='price'?platform()+'售价':k==='sell'?platform()+'在售':k==='rent'?term()+'/天':k==='lease'?'悠悠在租':k==='volume'?'Steam 日量':names[k]}${icon(k===state.sort?(state.desc?'arrow-down':'arrow-up'):'arrows-sort')}</button></th>`).join('')+'</tr>'
 $('tbody').innerHTML=visible.slice(start,start+limit).map(r=>{
  const name=r.name.split('|'),star=fav.includes(r.id),warnings=state.tab==='bargain'?[]:risk(r)
  const short=name.length>1?name.slice(1).join('|').replace(/\s*\([^()]+\)$/,''):r.name
  return `<tr data-id="${r.id}"><td><div class="product"><button data-star="${r.id}" aria-label="${star?'取消自选':'加入自选'}" class="star ${star?'sel':''}">${icon('star')}</button>${thumb(r.a)}<div><b><button data-view="${r.id}" title="${esc(r.name)}">${esc(short.trim())}</button> ${state.tab==='bargain'?signalChip(r):''}${warnings.length?`<span class="warn" title="${esc(warnings.join(' '))}">${icon('alert-triangle')}</span>`:''}</b><small>${esc(name.length>1?r.model:r.type)} · ${esc(r.wear)}${r.edition==='普通'?'':' · '+esc(r.edition)}${r.owned?' · '+esc(situations[r.mode]):state.tab==='plan'?' · '+esc(routes[r.kind]):''}</small></div></div></td>${cols.map(k=>`<td>${marketCell(r,k)}</td>`).join('')}</tr>`
 }).join('')
 by('empty').hidden=visible.length>0
 const needVolume=Object.entries(state.ranges).some(([k,v])=>/^(volume|amount|mean)[137]/.test(k)&&v.some(a=>a!=='')&&!universe.some(r=>r[k]!=null))
 const invalid=Object.entries(state.ranges).find(([,v])=>v.every(x=>x!=='')&&+v[0]>+v[1])
 const missing=Object.entries(state.ranges).find(([k,v])=>rangeOn(v)&&universe.length&&!universe.some(r=>r[k]!=null))
 by('noResult').textContent=rangeOn(state.ranges.precise)&&!universe.some(r=>r.precise!=null)?'没有已录入磨损的实物，请清除精确磨损范围后按档位查看市场。':invalid?names[invalid[0]]+'最低值高于最高值':needVolume?'该周期缺少新租单记录，请在「日周月出租」导入租单或调整日期。':missing?(['sMinDaily','lMinDaily'].includes(missing[0])?'缺少符合门槛的日租记录，请导入真实租单或移除单量条件。':names[missing[0]]+(['nextDiscount','dealDiscount','bookDiscount','nextAsk','lastDeal','bookMedian','saleMean','saleMedian','saleDelta','saleDiscount','bookDelta','nextDelta'].includes(missing[0])?'暂无记录，请补录或导入多档报价与成交。':trendFor(missing[0])?'暂无数据，请先补充历史，或移除此条件。':'暂无数据，移除此条件后查看其他行情。')):marketInfo.active?'行情正在加载，已加载部分没有匹配结果。':'没有符合全部条件的饰品。'
 const nav=pages>1?`<div class="pager"><button data-page="1" ${pageNumber===1?'disabled':''}>首页</button><button data-page="${pageNumber-1}" ${pageNumber===1?'disabled':''}>上一页</button><span>${pageNumber} / ${pages}</span><button id="next" data-page="${pageNumber+1}" ${pageNumber===pages?'disabled':''}>下一页</button><button data-page="${pages}" ${pageNumber===pages?'disabled':''}>末页</button></div>`:''
 by('more').innerHTML=nav+(ownedOnly&&!visible.length?'在饰品详情的策略测算中录入持仓。':only&&!visible.length?'点击饰品左侧的星标加入自选。':'点击行查看详情。')+'　<span class="warn">'+icon('alert-triangle')+'</span> 表示报价需复核。'
 by('more').onclick=e=>{const target=e.target.closest('[data-page]');if(target){pageNumber=+target.dataset.page;table();$('.list .scroll').scrollTop=0;$('.list').scrollIntoView({block:'start'})}}

}
$('thead').onclick=e=>{const k=e.target.closest('[data-sort]')?.dataset.sort;if(k){state.desc=k===state.sort?!state.desc:true;state.sort=k;render()}}
$('tbody').onclick=e=>{
 const star=e.target.closest('[data-star]')
 if(star){const id=+star.dataset.star;fav=fav.includes(id)?fav.filter(i=>i!==id):fav.concat(id);save('fav',fav);render(true);return}
 const row=e.target.closest('tr');if(row)detail(+row.dataset.id)
}


function median(values){
 const series=values.filter(v=>v!=null).sort((a,b)=>a-b),n=series.length
 return n?(series[n>>1]+series[(n-1)>>1])/2:null
}
function chart(){
 by('collapse').innerHTML=icon(fold?'chevron-down':'chevron-up')
 by('plotBody').hidden=fold
 by('tip').hidden=true
 if(fold||state.tab!=='plan')return
 const graph=by('graph'),w=graph.offsetWidth,h=graph.offsetHeight
 const pts=visible.filter(r=>r.annual!=null&&r.annual>=0&&r.change!=null)
 by('summary').innerHTML=`<div>可绘制饰品<strong>${pts.length} <small>/ ${visible.length} 件</small></strong></div><div>测算年化中位数<strong class="accent">${pct(median(pts.map(r=>r.annual)))}</strong></div><div>周涨跌中位数<strong>${signed(median(pts.map(r=>r.change)))}</strong></div>`
 if(!pts.length||w<160){graph.innerHTML='<p class="minor">暂无同时具备年化和周涨跌的记录。请检查租金与交易条件。</p>';return}
 const left=42,right=w-14,top=26,bottom=h-39
 const min=Math.min(-2,...pts.map(r=>r.change)),max=Math.max(2,...pts.map(r=>r.change))
 const step=[1,2,5,10,20,50,100,200,500,1000].find(s=>s>=(max-min)/(w<470?4:7))||Math.ceil((max-min)/5)
 const low=Math.floor(min/step)*step,high=Math.ceil(max/step)*step
 const peak=Math.max(2,...pts.map(r=>r.annual))
 const ymarks=[0,2,5,10,20,50,100,200,500,1000,2000,5000,10000]
 let ticks=ymarks.slice(0,ymarks.findIndex(v=>v>=peak)+1||ymarks.length)
 if(peak>10000)ticks.push(Math.ceil(peak))
 if(ticks.length>6)ticks=ticks.filter((t,i)=>!i||!((ticks.length-i-1)%Math.ceil(ticks.length/5)))
 const X=x=>left+(right-left)*(x-low)/(high-low)
 const Y=y=>bottom-(bottom-top)*Math.log1p(y)/Math.log1p(ticks.at(-1))
 const txt=(x,y,t,align='middle')=>`<text x="${x}" y="${y}" text-anchor="${align}">${t}</text>`
 let svg=txt(0,12,'测算年化 · 对数刻度','start')+txt((right+left)/2,h-1,'周涨跌')
 for(const v of ticks)svg+=`<path d="M${left} ${Y(v)}H${right}" stroke="#dfe6f1" stroke-dasharray="4 4"/>`+txt(left-8,Y(v)+4,v+'%','end')
 for(let i=low;i<=high;i+=step)svg+=`<path d="M${X(i)} ${top}V${bottom}" stroke="${i===0?'#a8b7cb':'#ecf0f6'}"/>`+txt(X(i),bottom+16,i+'%')
 const color={'手套':'#3975ed','匕首':'#e49921','其他':'#13a792'}
 for(const r of pts)svg+=`<circle tabindex="0" role="button" aria-label="${esc(r.name)}" data-point="${r.id}" cx="${X(r.change)}" cy="${Y(r.annual)}" r="${w<440?4.7:6}" fill="${color[typeOf(r)]}"/>`
 graph.innerHTML=`<svg class="plot" viewBox="0 0 ${w} ${h}">${svg}</svg>`
}
const plot=by('graph'),tip=by('tip')
plot.onpointermove=e=>{
 const r=visible.find(r=>r.id===+e.target.dataset.point)
 tip.hidden=!r;if(!r)return
 tip.textContent=r.name+'\n测算年化 '+pct(r.annual)+' · 周涨跌 '+pct(r.change,true)
 tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-8,e.clientX+10))+'px'
 tip.style.top=Math.max(5,e.clientY-tip.offsetHeight-12)+'px'
}
plot.onpointerleave=()=>tip.hidden=true
plot.onclick=e=>{if(e.target.dataset.point){tip.hidden=true;detail(+e.target.dataset.point)}}
plot.onkeydown=e=>{if(e.key==='Enter')plot.onclick(e)}
by('collapse').onclick=()=>{fold=!fold;save('fold',fold);chart()}
new ResizeObserver(chart).observe(plot)
matchMedia('(max-width:760px)').addEventListener('change',table)
function detail(id,advanced=false){
 refresh(advanced)
 const r=universe.find(r=>r.id===id);if(!r)return
 if(!advanced&&state.tab!=='plan')return rentalDetail(r)
 const a=r.a
 const grid=entries=>`<div class="stats">${entries.map(([k,v])=>`<div><small>${esc(k)}</small><b>${v}</b></div>`).join('')}</div>`
 const list=keys=>grid(keys.map(k=>[names[k],metric(r,k)]))
 const other=compute(a,{...state,platform:state.platform==='b'?'y':'b'})
 const direct={7452:['★ Specialist Gloves | Emerald Web (Field-Tested)',1,'10,213.51','00:19'],236:['AWP | Asiimov (Well-Worn)',9,'643.03','00:20']}[id]
 show('策略测算',`<div class="product">${thumb(a)}<div><strong>${esc(r.name)}</strong><div class="minor">${esc(a.origin)} · ${esc(a.stamp||'时间未知')} · ID ${id}</div></div><button class="btn push" id="viewTrend">行情走势</button></div>
 ${risk(r).map(t=>`<p class="warn">${esc(t)}</p>`).join('')}
 ${decisionHtml(r)}
 <h3>悠悠挂牌与库存</h3>${list(['short','long','lease'])}
 <h3>交易行情 · ${platform()}</h3>
 ${list(['price','bid','spread','sell','buy','depth'])}
 <h3>${state.platform==='y'?'网易 BUFF':'悠悠有品'}对照</h3>
 ${grid(['price','bid','spread','sell','buy','depth'].map(k=>[names[k],metric(other,k)]))}
 <h3>CSQAQ 行情及数量统计</h3>
 ${list(['day','change','month','stock','volume'])}
 <p>涨跌沿用数据源展示，平台切换不会改变此列。Steam 量仅供参考${a.period_at?'，数据期 '+esc(a.period_at):'，本条未核实统计日期'}。在租数无法反映实际租出单数。</p>
 ${direct?`<p class="explain">另一次 <a target="_blank" rel="noopener noreferrer" href="https://steamcommunity.com/market/priceoverview/?appid=730&currency=23&market_hash_name=${encodeURIComponent(direct[0])}">Steam 公开接口</a>核验（2026-12-13 ${direct[3]} 左右）返回最低价 ¥${direct[2]}、volume ${direct[1]}。接口未标注起止时间，与聚合页分开记录。</p>`:''}
 <div class="line"><a href="https://www.csqaq.com/goods/${id}" target="_blank" rel="noopener noreferrer">查看 CSQAQ 原页 ${icon('external-link')}</a><button class="btn push" id="single">更新此件</button></div>`)
 bindDetail(r)
 by('viewTrend').onclick=()=>rentalDetail(r)
 by('single').onclick=()=>dataPanel(id)
}
by('help').onclick=by('footHelp').onclick=()=>show('数据与测算口径',`
 <p>本机服务按分类分页获取 CSQAQ 售价榜和在租榜，按 ID 去重。只覆盖接口返回的款式，非平台全部挂单。时间是北京时间的获取时间。单文件版附带 30 款离线样本。</p>
 ${rulesHtml()}
 <h3>交易行情</h3><p>价差 = (售价 − 求购价) ÷ 售价。求购 / 在售 = 求购挂单数 ÷ 在售挂单数。报价倒挂可能来自异步更新或款式差异，显示为“倒挂”，不参与价差筛选。价格或租金为零按缺失处理，数量为零按原值保留。</p>
 <p>页面样本采用今日、本周、本月涨跌。API 采用 sell_price_rate_1 / 7 / 30，口径可能有差异。显示红涨绿跌。图中横轴为周涨跌，纵轴按 ln(1 + 年化百分数) 排布，刻度为原值。中位数仅统计可以绘制的记录。</p>
 <h3>数量的边界</h3><p>存世量是第三方统计，覆盖度未知。Steam 日成交来源于 CSQAQ，不能替代 BUFF 或悠悠成交量。悠悠在租数为来源展示值，无法推算市场真实出租率、实际租出单量。零值也可能来自数据源暂缺。每个条件同时生效，缺失项无法满足有边界的筛选。</p>
 <p>导入、收藏和设置存储于当前浏览器。离线版和本机服务的数据分开保存。缩略图加载自网易图片服务，断网不影响筛选。建议定期备份。</p>
 <p><a target="_blank" rel="noreferrer" href="https://docs.csqaq.com/doc-4589773">CSQAQ 数据说明 ↗</a></p>`)
function download(filename,data,mime){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([data],{type:mime}))
 link.download=filename;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),3000)
}
by('csv').onclick=()=>{
 if(state.tab!=='plan')return exportRental()
 const keys=Object.keys(names)
 const lines=[['ID','名称','来源','快照或获取时间','日租核验期','核验截至','买入平台','策略','持仓','结论','压力到账天数','限制与待核实','场景参数','来源链接',...keys.map(label)],
 ...visible.map(r=>[r.id,r.name,r.a.origin,r.a.stamp,state.verifyDays,cutoffDate(),platform(),routes[r.kind],situations[r.mode],r.status,r.stress.elapsed,[...r.issues,...r.missing,...risk(r)].join(' '),JSON.stringify(state.plan),'https://www.csqaq.com/goods/'+r.id,...keys.map(k=>k==='grade'?r.status:r[k])])]
 download('CS2-'+state.tab+'.csv','\ufeff'+lines.map(line=>line.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8')
}


const local=location.hostname==='127.0.0.1'
const now=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date())
let syncing=false
function merge(list,origin){
 const items=new Map(localRows.filter(r=>!marketGroups.size||r.origin!=='CSQAQ 公开页'||fav.includes(r.id)||book[r.id]).map(a=>[a.id,a]))
 const fields=[...Object.keys(seed[0]),'yyyp_transfer_price','yyyp_lease_annual','yyyp_long_lease_annual','exterior_localized_name','period_at']
 for(const a of unpack(list)){
  const clean={id:+a.id}
  for(const k of fields)if(!['id','origin'].includes(k)&&['string','number'].includes(typeof a[k]))clean[k]=a[k]
  clean.origin=origin
  clean.stamp=origin==='CSQAQ API 获取'?now():/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(clean.stamp)?clean.stamp:null
  items.set(clean.id,clean)
 }
 const data=Array.from(items.values())
 if(data.length>3000)throw Error('本地最多保留 3000 件手动添加的饰品')
 if(!save('data',data))throw Error('保存失败，请检查存储空间')
 localRows=data;applyMarket();filterUI();render()
}
async function post(body){
 const res=await fetch('/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const value=await res.json()
 if(!res.ok)throw Error(value.error||'请求失败')
 return value
}
function dataPanel(id){
 const fixed=id||''
 show('数据管理',`
 <p>当前行情 ${fmt(rows.length,0)} 款。${local?'市场列表按分类自动分页，首页可更新全部或当前分类。':''}此处可单独补充行情或备份个人导入。</p>
 <div class="line"><button id="backup" class="btn">备份本地导入 JSON</button><button id="load" class="btn">导入 JSON</button><input type="file" id="file" accept=".json" hidden></div>
 <p>支持本页行情备份、CSQAQ 单件详情和排行榜原始 JSON。备份只包含浏览器本地添加的行情和离线样本。接口市场缓存单独保存在本机，表格可导出全部匹配项。</p>
 <div class="divider"></div>
 <h3>粘贴 CSQAQ 公开详情</h3>
 <p>打开 <a href="https://www.csqaq.com/goods/${fixed||7452}" target="_blank" rel="noreferrer">饰品详情页 ↗</a>，填写网址末尾的 ID，复制从饰品名称至 Steam 日成交量的页面文字。</p>
 <div class="line"><input type="number" id="pageId" placeholder="饰品 ID" value="${fixed}"><button id="pasteGo" class="btn primary">解析并更新</button></div>
 <textarea style="margin-top:10px" id="paste" aria-label="详情原文" placeholder="在这里粘贴页面文字"></textarea>
 <div id="feedback" class="err"></div>
 <div class="divider"></div>
 <h3>CSQAQ 开放 API</h3>
 <p id="apiStatus">${local?'正在检测本机服务…':'当前为单文件版。使用完整版的「启动.command」开启本地同步。'}</p>
 <button class="btn" id="checkConnection" hidden>检测连接</button>
 <p>按<a href="https://docs.csqaq.com/doc-4588854" target="_blank" rel="noreferrer">接入指南</a>在 CSQAQ 绑定本机公网 IP。本机服务保管 ApiToken，网页只读取行情。</p>
 <div id="online" hidden>
 <div class="line"><input id="keywords" maxlength="80" placeholder="搜索全站饰品"><input style="flex:0 1 75px" type="number" value="1" min="1" max="1000" aria-label="页码" id="page"><button id="find" class="btn">查找</button></div>
 <div id="choices"></div>
 <p>此处用于补充单件详情。搜索每页 18 款，单次最多更新 60 款。首页市场列表不受此限制。</p>
 <input id="ids" placeholder="多个 ID 用逗号隔开" value="${fixed}"><div class="line"><button id="useVisible" class="link">填入当前结果前 60 件</button><button class="btn primary push" id="go">同步详情</button><button id="stop" class="link" hidden>停止</button></div></div>
 <p id="syncMsg"></p>`)
 const status=by('apiStatus'),online=by('online'),feedback=by('feedback'),out=by('syncMsg')
 if(local)fetch('/status').then(r=>r.json()).then(x=>{
  if(!status.isConnected)return
  status.textContent=x.ready?'已配置令牌。'+accessNote(x.access)+' 检测将请求一次单件行情，不会修改白名单或导入记录。':'本机未读取到令牌，请检查钥匙串条目后重启服务。'
  by('checkConnection').hidden=!x.ready
  by('checkConnection').onclick=checkConnection
  online.hidden=!x.ready
 }).catch(()=>status.textContent='无法连接本机服务')
 recordBackup()
 by('backup').onclick=()=>download('CS2-snapshot.json',JSON.stringify(localRows,null,2),'application/json')
 by('load').onclick=()=>by('file').click()
 by('file').onchange=async e=>{
  try{
   const f=e.target.files[0];if(!f)return
   if(f.size>12e6)throw Error('文件超过 12 MB')
   const arr=unpack(JSON.parse((await f.text()).replace(/^\ufeff/,'')))
   const previousIds=new Set(rows.map(r=>r.id))
   const overwritten=arr.filter(x=>previousIds.has(+x.id)).length
   if(confirm('导入 '+arr.length+' 条，覆盖 '+overwritten+' 条现有行情？')){merge(arr,'手动导入');modal.close();toast('已导入 '+arr.length+' 条行情')}
  }catch(err){feedback.textContent=err.message}
  finally{e.target.value=''}
 }
 by('pasteGo').onclick=()=>{
  try{
   const a=fromPage(by('paste').value,+by('pageId').value)
   const previous=rows.find(i=>i.id===a.id)
   if(previous&&previous.name!==a.name)throw Error('ID 对应名称与现有记录不同，请核对')
   if(previous?.stamp>a.stamp&&!confirm('新快照较早，仍要覆盖？'))return
   merge([{...a,img:previous?.img}],'手动粘贴');modal.close();toast('已更新 '+a.name)
  }catch(e){feedback.textContent=e.message}
 }
 const go=by('go'),find=by('find'),stop=by('stop'),choices=by('choices'),ids=by('ids')
 let cancel=false
 by('useVisible').onclick=()=>ids.value=visible.slice(0,60).map(r=>r.id).join(',')
 find.onclick=async()=>{
  if(syncing)return
  const q=by('keywords').value.trim(),page=+by('page').value
  if(!q||!Number.isInteger(page)||page<1||page>1000)return out.textContent='请填写关键词和有效页码'
  find.disabled=true;choices.innerHTML='';out.textContent='加载中…'
  try{
   const arr=await post({q,page})
   choices.innerHTML=arr.filter(x=>Number.isSafeInteger(x.id)).map(x=>`<label class="result"><input type="checkbox" value="${x.id}">${esc(x.name)} · ${x.id}</label>`).join('')
   out.textContent=arr.length?'':'没有匹配结果'
  }catch(e){out.textContent=e.message}finally{find.disabled=false}
 }
 stop.onclick=()=>{cancel=true;out.textContent='本次请求结束后停止'}
 go.onclick=async()=>{
  if(syncing||find.disabled)return
  const selected=[...new Set([...ids.value.split(/[,，\s]+/).filter(Boolean),...Array.from(choices.querySelectorAll(':checked'),el=>el.value)].map(Number))]
  if(!selected.length||selected.length>60||selected.some(v=>!Number.isSafeInteger(v)||v<=0))return out.textContent='请指定 1 至 60 个有效 ID'
  go.disabled=find.disabled=syncing=true;stop.hidden=false;cancel=false
  let done=0
  try{
   for(const id of selected){
    if(cancel||!modal.open||!go.isConnected)break
    out.textContent='正在请求 '+id+'   ·   '+done+' / '+selected.length
    const a=await post({id})
    merge([a],'CSQAQ API 获取');done++
   }
   out.textContent='已更新 '+done+' / '+selected.length+' 件'
   if(!modal.open)toast(out.textContent)
  }catch(err){out.textContent='已更新 '+done+' 件。'+err.message;if(!modal.open)toast(out.textContent)}
  finally{go.disabled=find.disabled=syncing=false;stop.hidden=true}
 }
}
by('replay').onclick=replayPanel
by('data').onclick=()=>dataPanel()
function refreshLocalView(){
 if(document.hidden||modal.open)return
 render(true)
 if(local&&!marketInfo.active)marketCall()
}
document.addEventListener('visibilitychange',refreshLocalView)
setInterval(refreshLocalView,60000)
function visitKnives(){
 if(location.hash==='#bargain'){
  state.tab='bargain';state.viewSignal='';state.sort='otherDiscount';state.desc=true
  history.replaceState(null,'',location.pathname+location.search)
  return
 }
 if(location.hash!=='#knives')return
 state={...initial(),platform:state.platform,type:'匕首',verifyDays:state.verifyDays,cutoff:state.cutoff,plan:state.plan,columns:state.columns,thin:state.thin}
 history.replaceState(null,'',location.pathname+location.search)
 only=ownedOnly=demo=false
}
visitKnives()
window.addEventListener('hashchange',()=>{visitKnives();filterUI();render();chooseCategory()})
bindRental()
bindMarket()
bindTrends()
bindBargain()
if(local)document.body.classList.add('connecting')
filterUI()
render()
openMarket().then(loadCachedPrices).finally(()=>document.body.classList.remove('connecting'))
