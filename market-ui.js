const channels=['匕首','手套','步枪','手枪','微型冲锋枪','探员']
const typeList=['匕首','手套','步枪','狙击步枪','手枪','微型冲锋枪','探员']
const groupFor=t=>t==='狙击步枪'?'步枪':channels.includes(t)?t:''
const marketGroups=new Map()
let marketInfo={},onlineReady=false,pollMarket,marketJobs=Promise.resolve(),pageNumber=1
const itemModel=name=>name.split('|')[0].replace(/（.*?）/g,'').trim()
const itemEdition=name=>/StatTrak/i.test(name)?'计数':/纪念品|Souvenir/.test(name)?'纪念':'普通'
const rangeOn=v=>v?.some(x=>x!=='')
function accessNote(access){
 if(!access)return '尚未验证当前连接。'
 const stamp=new Date(access.at+28800000).toISOString().slice(5,19).replace('T',' ')
 return stamp+' · '+(access.ok?(access.rechecked?'复查成功，接口可用。':'接口请求成功。'):access.message)
}
let checkingConnection=false
async function checkConnection(){
 if(checkingConnection)return
 checkingConnection=true
 const result=by('apiStatus')
 const button=by('checkConnection')
 if(button)button.disabled=true
 if(result)result.textContent='正在向 CSQAQ 请求单件行情…'
 showMarket()
 try{
  const item=await post({id:7310})
  if(item.id!==7310)throw Error('没有收到有效行情，请重试。')
  if(result)result.textContent='连接正常，已取得最新单件行情。未更改白名单。'
  if(!modal.open)toast('CSQAQ 连接正常。')
 }catch(err){
  if(result)result.textContent=err.message
  if(!modal.open)toast(err.message)
 }finally{
  checkingConnection=false
  if(button)button.disabled=false
  await marketCall()
 }
}
function applyMarket(){
 const combined=new Map()
 for(const g of marketGroups.values())for(const row of g.rows)combined.set(row.id,row)
 for(const row of localRows){
  const other=combined.get(row.id)
  if(!marketGroups.size){combined.set(row.id,row);continue}
  if(row.origin==='CSQAQ 公开页'){
   if(!other&&(fav.includes(row.id)||book[row.id]))combined.set(row.id,row)
   continue
  }
  if(!other||!row.stamp||row.stamp>=other.stamp)combined.set(row.id,{...row,type_localized_name:row.type_localized_name||other?.type_localized_name})
 }
 rows=[...combined.values()]
 cache=null
}
function showMarket(){
 const {error,active,stage,received,page,stopping}=marketInfo
 const good=[...marketGroups.values()].filter(g=>g.complete)
 const count=good.length
 const group=groupFor(state.type)
 const offline=(!local||!onlineReady)&&!count
 const btn=by('syncMarket'),note=by('marketNote')
 btn.hidden=!local
 btn.querySelector('span').textContent=active?'停止更新':group?'更新'+group:'更新行情'
 btn.disabled=!!stopping
 btn.classList.toggle('working',!!active)
 const current=group?marketGroups.get(group):null
 const stamps=Array.from(group?[current].filter(Boolean):marketGroups.values()).map(g=>g.time)
 const min=stamps.length?Math.min(...stamps):0,max=stamps.length?Math.max(...stamps):0
 const date=v=>new Date(v+8*3600e3).toISOString().slice(0,16).replace('T',' ')
 const stamp=min?date(min)+(max-min>=60000?' – '+(date(min).slice(0,10)===date(max).slice(0,10)?date(max).slice(11):date(max)):''):''
 const ready=group?current?.complete:count===channels.length
 const onlySample=!marketGroups.size&&rows.every(r=>r.origin==='CSQAQ 公开页')
 const status=by('status')
 status.classList.toggle('fresh',!!ready&&!error&&!active&&Date.now()-min<3600000)
 status.textContent=marketGroups.size?'CSQAQ · 已缓存 '+count+' / '+channels.length+' 个分类'+(stamp?' · '+(group?group:'行情')+'更新于 '+stamp:'')+(rows.some(r=>r.origin!=='CSQAQ 榜单')?' · 含本地记录':''):
   onlySample?'离线样本 · '+rows.length+' 款 · 未加载市场行情':'本地行情 · '+rows.length+' 款'
 let line=''
 if(active)line=stopping?'正在停止更新…':'正在获取'+active+' · '+stage+'榜'+(page?'第 '+page+' 页，已读 '+fmt(received,0)+' 款':'…')+(marketGroups.get(active)?.complete?'。更新完成前保留原行情。':'。当前为部分结果。')
 else if(error)line=(marketInfo.failedWhitelist&&marketInfo.access?'上次更新中断。'+accessNote(marketInfo.access):error)+(marketGroups.size?' 继续显示已缓存的行情。':' 当前只有本地数据。')
 else if(offline)line=local?'连接本机服务后可加载行情。':'单文件仅展示本地数据。使用「启动.command」可加载市场行情。'
 else if(!ready)line='当前仅显示已加载的数据。可继续获取'+(group||'各类')+'行情。'
 else if(Date.now()-min>=3600000)line='行情已超过一小时，比较前可更新报价。'
 note.hidden=!line
 note.classList.toggle('notice',!active)
 const check=marketInfo.failedWhitelist&&onlineReady&&!active
 note.innerHTML='<span>'+esc(line)+'</span>'+(check?'<button class="link push" id="checkMarket" '+(checkingConnection?'disabled':'')+'>'+(checkingConnection?'检测中…':'检测连接')+'</button>':'')+
  (active||!local?'':'<button class="link '+(check?'':'push')+'" id="retryMarket">'+(onlineReady?'重新获取':'数据管理')+'</button>')
 if(by('checkMarket'))by('checkMarket').onclick=checkConnection
 if(by('retryMarket'))by('retryMarket').onclick=()=>onlineReady?marketCall('start',group,true):dataPanel()
}
function marketCall(action='read',group='',force=false){
 marketJobs=marketJobs.then(async()=>{
  clearTimeout(pollMarket)
  try{
   const known=Object.fromEntries([...marketGroups].map(([k,g])=>[k,g.version]))
   const res=await fetch('/market',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,group,force,known})})
   const info=await res.json()
   if(!res.ok||!Array.isArray(info.groups))throw Error()
   marketInfo=info
   if(info.access?.ok&&by('batchLog').textContent.includes('白名单不匹配')&&!scanJob)by('batchLog').textContent='接口连接已恢复。上次历史查询中断，可继续补充。'
   let changed=false
   for(const g of info.groups)if(g.rows){marketGroups.set(g.group,g);changed=true}
   if(changed){
    applyMarket()
    refreshTypes()
    render(true)
   }else showMarket()
   if(info.active)pollMarket=setTimeout(()=>marketCall(),1400)
  }catch{
   marketInfo={error:'本机行情服务暂时无法连接，请检查启动窗口。'}
   showMarket()
  }
 })
 return marketJobs
}
function chooseCategory(){
 const g=groupFor(state.type)
 if(onlineReady&&(g?!marketGroups.get(g)?.complete:channels.some(k=>!marketGroups.get(k)?.complete)))marketCall('start',g)
}
async function openMarket(){
 by('syncMarket').onclick=()=>onlineReady?marketCall(marketInfo.active?'stop':'start',groupFor(state.type),true):dataPanel()
 if(!local)return
 by('status').textContent='正在读取本机行情…'
 try{
  onlineReady=(await (await fetch('/status')).json()).ready
  await marketCall()
  if(onlineReady&&!marketInfo.active&&!marketInfo.error&&[...marketGroups.values()].filter(g=>g.complete).length<channels.length){
   const g=groupFor(state.type)
   if(g&&!marketGroups.get(g)?.complete)await marketCall('start',g)
   if(!marketInfo.error)await marketCall('start')
  }
 }catch{marketInfo={error:'未连接本机服务。'};showMarket()}
}
function refreshTypes(){
 const counts=new Map(),models=new Set()
 for(const a of rows){
  const t=a.type_localized_name||'其他'
  counts.set(t,(counts.get(t)||0)+1)
  if(t===state.type)models.add(itemModel(a.name))
 }
 const types=[...new Set([...(local?typeList:typeList.filter(k=>counts.has(k))),...counts.keys(),state.type].filter(Boolean))]
 by('types').innerHTML=['',...types].map(x=>`<button data-type="${esc(x)}" aria-pressed="${state.type===x}" class="${state.type===x?'active':''}">${esc(x||'全部')}<small>${x?counts.get(x)??'…':rows.length}</small></button>`).join('')
 if(state.model)models.add(state.model)
 by('modelBlock').hidden=!state.type||models.size<2&&!state.model
 by('model').innerHTML=opt('','全部'+state.type)+[...models].sort((a,b)=>a.localeCompare(b,'zh')).map(v=>opt(v,v)).join('')
 by('model').value=state.model||''
 by('edition').value=state.edition||''
}
function filterTags(){
 const s=state,active=[]
 if(s.tab==='bargain'&&s.viewSignal)active.push(['viewSignal',comparisonLabels[s.viewSignal]])
 if(s.type)active.push(['type',s.type])
 if(s.model)active.push(['model',s.model])
 for(const wear of s.wear)active.push(['wear.'+wear,wear])
 if(s.edition)active.push(['edition',s.edition==='计数'?'StatTrak™':s.edition])
 if(s.q)active.push(['q','搜索 '+s.q])
 if(s.priced)active.push(['priced','有租金'])
 if(s.tab==='plan'&&s.decision)active.push(['decision',s.decision])
 for(const [k,v] of Object.entries(s.ranges)){
  if(!rangeOn(v))continue
  const [lo,hi]=v,unit=rates.includes(k)?'%':''
  active.push(['range.'+k,(k==='price'||k==='sell'?platform():'')+names[k]+' '+(lo===''?'≤ '+hi:hi===''?'≥ '+lo:lo+'–'+hi)+unit])
 }
 const el=by('activeFilters')
 el.hidden=!active.length
 el.innerHTML=active.map(([k,v])=>`<button data-drop="${esc(k)}" title="移除筛选">${esc(v)} ${icon('x')}</button>`).join('')+(state.type&&active.length>1?'<button class="link" data-drop="keep">只保留'+esc(state.type)+'</button>':'')+'<button class="link" data-drop="*">清空全部</button>'
 by('openFilters').innerHTML=icon('filter')+'筛选'+(active.length?' '+active.length:'')
}
function renderSummary(){
 const rent=state.tab==='rent',box=by('rentSummary')
 box.hidden=by('shortcuts').hidden=!rent
 filterTags()
 showMarket()
 if(!rent)return
 by('priced').checked=!!state.priced
 by('thin').checked=!!state.thin
 by('thinLabel').hidden=by('thinHelp').hidden=!['sRate','lRate'].includes(state.sort)
 by('sortPicks').querySelectorAll('button').forEach(b=>{
  const active=state.sort===b.dataset.pick&&state.desc
  b.classList.toggle('active',active)
  b.setAttribute('aria-pressed',active)
 })
 rentOverview()

}
function bindMarket(){
 by('model').onchange=e=>{state.model=e.target.value;render()}
 by('edition').onchange=e=>{state.edition=e.target.value;render()}
 by('thin').onchange=e=>{state.thin=e.target.checked;render()}
 by('thinHelp').onclick=()=>show('年化排序与异常报价',`<p>年化采用参考租金估算，不要求新租单量。此开关只影响排序。</p><p>开启后，所选租期符合以下任一情况的款式会排在常规报价之后。每组按年化排序，缺年化的款式放在最后。匹配数量和中位数保持不变。</p>
 <ul><li>参考日租经同皮肤其他磨损或订单日租向下修正</li><li>在租或在售不超过 3 件，或任一数量未知</li><li>挂牌日租不超过 0.01 元</li><li>按本页设置估算的年化达到 100% 或以上</li></ul>
 <p>这些阈值用于提醒复核。关闭「异常报价后排」可按原始年化排序。若要自己指定最低数量，可在左侧填写在售和在租条件。</p>`)
 by('priced').onchange=e=>{state.priced=e.target.checked;render()}
 by('sortPicks').onclick=e=>{
  const k=e.target.closest('[data-pick]')?.dataset.pick
  if(!k)return
  state.sort=state.sort===k&&state.desc?'':k;state.desc=true;render()
 }
 by('activeFilters').onclick=e=>{
  const k=e.target.closest('[data-drop]')?.dataset.drop
  if(!k)return
  if(k==='*')return reset()
  if(k==='keep')return reset(state.type)
  if(k.startsWith('wear.'))state.wear=state.wear.filter(w=>w!==k.slice(5))
  else if(k.startsWith('range.'))state.ranges[k.slice(6)]=['','']
  else state[k]=k==='priced'?false:''
  if(k==='type')state.model=''
  filterUI();render()
 }
}
