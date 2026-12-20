
const rentalLabels={sRef:'短租参考/天',lRef:'长租参考/天',sMinDaily:'短租日最低单量',lMinDaily:'长租日最低单量',sCycle:'短租周期天数',lCycle:'长租周期天数',sFirstOrders:'首年短单数',lFirstOrders:'首年长单数',volume1:'当日新租',volume7:'7天新租',volume30:'30天新租',mean7:'7天日均单',mean30:'30天日均单',amount1:'当日签约额',amount7:'7天签约额',amount30:'30天签约额',sRate:'短租预估年化',lRate:'长租预估年化',sRatio:'短租参考日租售比',lRatio:'长租参考日租售比'}
const quickKeys=['price','sell','sRate','lRate','lease','volume1','volume7','volume30']
const viewColumns={
 rent:['price','sell','sRef','sRate','lRef','lRate','lease'],
 volumes:['price','sell','volume1','volume7','volume30','mean7','mean30','amount7','amount30'],
 bargain:['price','limitAsk','otherDiscount','weekDiscount','saleDiscount','nextDiscount','bid','exitLoss','sell','buy','bookDiscount','dealDiscount','recentDiscount','spread','bidEdge','sRate','lRate'],
 trade:['price','bid','sell','buy','volume','short','shortYield','long','longYield','lease','transfer','spread','day','change','month','stock']
}
function currentColumns(){
 if(state.tab==='plan')return ['grade','cost','profit',ownedOnly?'cash':'maxPrice','riskPct','days','paid']
 let cols=state.columns[state.tab]||viewColumns[state.tab]
 if(state.tab==='bargain'&&!state.columns.bargain){
  const optional=['saleDiscount','recentDiscount','weekDiscount','nextDiscount','dealDiscount','prevDiscount','bookDiscount']
  cols=cols.filter(k=>!optional.includes(k)||rangeOn(state.ranges[k])||visible.some(r=>r[k]!=null))
 }
 if(state.tab==='bargain'&&state.sort&&!state.columns.bargain)return [...new Set(['price',state.sort,...cols])]
 if(['rent','bargain','trade'].includes(state.tab)&&state.sort&&!cols.includes(state.sort))return [state.sort,...cols]
 return cols
}
const tierName=()=>({both:'全部租期',short:'短租',long:'长租'})[state.tier]
function cutoffDate(){return state.cutoff||dayName(dateNumber(now().slice(0,10))-1)}
function rentSource(){
 if(!demo)return feeds[state.market]||{}
 const series={},end=dateNumber(cutoffDate())
 for(const [j,r] of rows.slice(0,10).entries()){
  const d=series[r.id]={}
  for(let n=0;n<30;n++){
   const a=(j*17+n*11)%9,b=(j*31+n*5)%4
   d[end-n]=[a,b,a*8,b*21]
  }
 }
 return series
}
function renderRental(){
 const planning=state.tab==='plan'
 by('planControls').hidden=by('overview').hidden=by('plotBox').hidden=!planning
 by('customCols').hidden=planning
 by('rentalPanel').hidden=state.tab!=='volumes'
 renderSummary()
 by('replay').hidden=!planning
 by('basis').onclick=planning?settingsPanel:['bargain','trade'].includes(state.tab)?trendHelp:rentalHelp
 if(planning){
  if(demo){demo=false;cache=null;render();return}
  overview()
  by('overview').insertAdjacentHTML('beforeend','<div class="hint">待核实 · 模拟达到目标，尚缺成交或实物证据。未达标 · 回报、亏损或到账期限未满足设置。点击饰品查看触发原因。</div>')
  return
 }
 by('basis').textContent=state.tab==='rent'?'悠悠试算 · '+(state.plan.handoff==='vip'?'转租冷却最低 '+handoffGap(state.plan)+' 天':'归还后冷却 7 天')+' ↗':'数据口径 ↗'
 if(state.tab!=='volumes')return
 by('sourceMarket').value=state.market
 by('cutoff').value=cutoffDate()
 by('terms').querySelectorAll('button').forEach(x=>x.classList.toggle('active',x.dataset.term===state.tier))
 const tally=[1,7,30].map(n=>{
  const known=visible.filter(x=>x['volume'+n]!=null)
  const sum=known.reduce((v,x)=>v+x['volume'+n],0)
  return `<div>${n===1?'当日':'近 '+n+' 天'}新起租<strong>${known.length?fmt(sum,0):'—'} <small>单</small></strong><small>覆盖 ${known.length} / ${visible.length} 款</small></div>`
 })
 const total=visible.filter(x=>x.sell!=null)
 by('numbers').innerHTML=`<div class="tally"><div>${platform()}在售总量<strong>${total.length?fmt(total.reduce((a,x)=>a+x.sell,0),0):'—'} <small>件</small></strong><small>覆盖 ${total.length} / ${visible.length} 款</small></div>${tally.join('')}</div>`
 const has=Object.keys(feeds[state.market]||{}).length
 by('coverage').className=demo?'demo':''
 by('coverage').innerHTML=`<span>${demo?'体验模式 · 仅前 10 款起租数据为虚构示例，未写入真实记录。':has?'统计已导入的 '+sites[state.market]+' 记录，含截止日。缺少任一天显示 —，已知无新单显示 0。':'暂无'+sites[state.market]+'新起租记录。「在租数」是库存指标，不能换算成新租单量。'}</span><button class="link" id="demo">${demo?'退出体验模式':'体验示例数据'}</button>`
 by('demo').onclick=()=>{demo=!demo;render()}
}
function rentalHelp(){
 show('出租数据口径',`<p>在售量和售价跟随左侧选择。悠悠在租数和日租是 CSQAQ 的库存指标及挂牌底价。「日周月出租」中的平台、租期与截止日只影响新起租统计。市场行情按分类合并 CSQAQ 售价榜与在租榜，同一 ID 只计一次。未返回的在租数量留空。<a href="https://docs.csqaq.com/doc-4589773" target="_blank" rel="noreferrer">查看数据来源 ↗</a></p>
 <h3>日、周、月新租</h3><p>统计截止日当天、含当天的近 7 天及近 30 天，按北京时间起租日计件次，排除取消和续租。汇总仅包含整个窗口均有记录的款式，具体以覆盖数为准。签约额按新单合同总租金计算，未扣费用，不等同于到账收益。导入个人账单只代表个人成交。</p>
 <h3>怎样核验每天至少 11 单</h3>
 <p>悠悠同一 ID、版本和磨损的短租与长租分别计算。所选 1、7 或 30 天内，每天该档新起租都要大于 10 单。达到条件时标记为「单量达标」。未导入或单量不足不影响预估年化。默认截至北京时间昨天。体验数据、在租库存、续租、其他磨损及 BUFF 订单均不作悠悠成交证明。个人订单只能反映导入范围。</p>
 <h3>为什么参考日租可能低于挂牌</h3>
 <p>同底型、同皮肤、同版本内，按短长租分别取本磨损挂牌、久经沙场挂牌、至少两个其他磨损档的挂牌中位数，以及同一 ID 和天数至少 11 笔新单的成交日租中位数中的最低有效值。缺本款报价不借价。只有单一非久经对照时仅列出对照。特殊图案和贴纸溢价需自行核对。</p>
 <h3>持续出租与首年收租</h3>
 <p>每轮天数 = 合同租期 + 归还后 7 天冷却 + 额外等单 + 归还余量。租客收货保护期与租期重叠。会员额度充足时按 7 ×（1 − 转租成功率）估算两单之间的平均冷却时间。额度不足时按单件年额度可覆盖的整单数下调成功率，实际资格、额度和可转租价格以悠悠有品订单页为准。买入和最终回库不免除保护期，压力场景按转租均失败。同客续租没有物品转移，在策略页单独测算。</p>
 <p>每单收入按参考日租乘天数，依次扣租金费和提现费，每步向下取分。会员情景再按每轮天数分摊每件会员费。持续出租年化 =（每单收入 × 365 ÷ 每轮天数 − 年会员费分摊）÷（当前买价 + 买入附加费），用未四舍五入的分摊额计算。首年只计 365 天内已归还的完整合同，先扣收货时间和首次冷却，最后一单归还后的冷却不占收租时间。部分成功时按平均间隔折算整单数。</p>
 <p>年化是租金估算，未含转卖损益、税费、逾期或违约。首次买入、卖出、结算及价格压力请查看策略测算。实际租期、费率和到期日以平台订单和 Steam 解锁时间为准。</p>
 <button class="btn primary" id="goSettings">调整假设</button>`)
 by('goSettings').onclick=settingsPanel
}
function wearSwitcher(r){
 const peers=sameFinish(r)
 if(peers.length===1)return wearLabels.includes(r.wear)?'<small>当前只收录这一档磨损</small>':''
 return `<div id="wearSwitch" role="group" aria-label="同款磨损 · ${platform()}售价">${peers.map(x=>`<button data-variant="${x.id}" aria-pressed="${x.id===r.id}" title="${esc(x.name)} · ID ${x.id}"><strong>${esc(x.wear)}</strong><span>${money(x.price)}</span></button>`).join('')}</div>`
}
function rentalDetail(r,keep=null){
 const series=rentSource()[r.id],p=state.plan,focusRent=state.tab==='rent'
 const row=(cols)=>`<tr>${cols.map(v=>`<td>${v}</td>`).join('')}</tr>`
 const grid=(headers,body)=>`<div class="scroll"><table class="facts"><thead><tr>${headers.map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table></div>`
 show('行情详情 · '+r.name,`<div id="summaryOrders" class="product">${thumb(r.a)}<div><b>${esc(r.name)}</b><small>ID ${r.id} · ${esc(r.wear)}</small></div><button class="btn push" id="runPlan">查看策略测算</button></div>
 ${wearSwitcher(r)}
 ${focusRent?`${rentComparison(r,p)}<details id="rcFees"><summary>周转明细、压力试算与费用</summary>
 <label class="stressPick"><input type="checkbox" id="rentStress"> 每单多等 3 天，日租降 10%</label>
 <p>${esc(uuSummary(p))}</p><div id="rcExtra"></div><div id="rcScenario"></div> <p>${p.handoff==='vip'?'会员转租 · 假设 '+p.handoffPct+'% 成功 · 每件每月分摊 '+money(p.memberFee):'普通归还'} · 预计短租冷却 ${r.sRef?roundRate(quotaGap(p,p.shortDays,p.shortWait,r.sRef)):'—'} 天，长租 ${r.lRef?roundRate(quotaGap(p,p.longDays,p.longWait,r.lRef)):'—'} 天。买入后单独计 7 天保护。</p>
 <p>租金扣费 ${p.rentFee}% · 提现扣费 ${p.withdraw}% · 短租等单 ${p.shortWait} 天 · 长租等单 ${p.longWait} 天 · 归还余量 ${p.grace} 小时。按新买入估算，不含卖出损益。 <button id="howRent" class="link">查看算法</button></p>
<p>榜单年化按持续周转折算，首年及持有期按完整归还的合同计算。会员费按持有天数分摊。跌价情景只比较租收和账面减值，未扣买卖费用。勾选压力情景只影响持有期试算。</p></details>`:''}
 ${risk(r).map(x=>`<p class="warn">${esc(x)}</p>`).join('')}
 ${focusRent?'<section id="trendCard"></section>':state.tab==='bargain'?'<section id="priceProof"></section><section id="trendCard"></section>':'<section id="trendCard"></section><section id="priceProof"></section>'}
 <h3>两平台行情 · ${esc(r.a.stamp||'时间未知')}</h3>
 ${grid(['平台','售价','在售数量','求购价','求购数'],['yyyp','buff'].map(k=>row([k==='yyyp'?'悠悠':'BUFF',money(positive(r.a[k+'_sell_price'])),fmt(num(r.a[k+'_sell_num']),0),money(positive(r.a[k+'_buy_price'])),fmt(num(r.a[k+'_buy_num']),0)])).join(''))}
 ${focusRent?'':` <h3>悠悠出租 · ${platform()}买入 · ${p.handoff==='vip'?'会员转租':'普通归还'}</h3>
 ${grid(['合同','挂牌/天','参考/天','每轮天数','预估年化','首年预计单数'],['s','l'].map((k,i)=>row([(i?'长租 '+p.longDays:'短租 '+p.shortDays)+' 天',money(i?r.long:r.short),money(r[k+'Ref']),fmt(r[k+'Cycle'],2),marketCell(r,k+'Rate'),r[k+'FirstOrders']!=null?r[k+'FirstOrders']+' 单':'—'])).join(''))}
 <p>${p.handoff==='vip'?'会员转租 · 假设 '+p.handoffPct+'% 成功 · 每件每月分摊 '+money(p.memberFee):'普通归还'} · 预计短租冷却 ${r.sRef?roundRate(quotaGap(p,p.shortDays,p.shortWait,r.sRef)):'—'} 天，长租 ${r.lRef?roundRate(quotaGap(p,p.longDays,p.longWait,r.lRef)):'—'} 天。买入后单独计 7 天保护。</p>
 <p>租金扣费 ${p.rentFee}% · 提现扣费 ${p.withdraw}% · 短租等单 ${p.shortWait} 天 · 长租等单 ${p.longWait} 天 · 归还余量 ${p.grace} 小时。按新买入估算，不含卖出损益。 <button id="howRent" class="link">查看算法</button></p>
`}
 <details id="handoffCompare" ${p.handoff==='vip'?'':'hidden'} ${!focusRent&&p.handoff==='vip'?'open':''}><summary>非会员与所选会员 · 持有 90 天试算</summary>
 ${grid(['合同','非会员','所选会员','扣会费后多收','每件月费上限'],['short','long'].map((tier,i)=>{
  const v=compareHandoffs(r,p,tier)
  return row([(i?'长租 ':'短租 ')+p[tier+'Days']+' 天',...(v?[
   v.normal+' 单',v.vip+' 单',money(v.delta),money(v.breakEven)+' / 件'
  ]:['—','—','—','—'])])
 }).join(''))}
 <p>按转租成功率 ${p.handoffPct}%、每件月费 ${money(p.memberFee)} 试算。非会员按基础租金费率 ${p.baseFee}%，会员按 ${p.rentFee}%，以相同参考日租、等单天数和归还时间，扣除收货时间、首次保护和期间会员费，计入 90 天内归还的整单。只比较租金，不含卖出和未到期租单。转租失败按 7 天计算，实际接单和权益以平台为准。</p></details>
 <h3 class="line">悠悠新租单 · 截至 ${esc(cutoffDate())} · 每天至少 11 单 <button class="link push" id="importCurrent">补录本款</button></h3>
 ${grid(['租期','覆盖天数','日最低新单','同天数成交样本','成交日租中位数','单量核验'],['s','l'].map((k,i)=>{
 const g=r[k+'Check']
 return row([i?'长租':'短租',g.covered+' / '+g.span,fmt(g.minimum,0),g.count,money(g.actual),r[k+'Proof']])
 }).join(''))}
 <h3>同款不同磨损 · ${esc(r.edition)} · ${platform()}买入</h3>
 ${grid(['磨损','售价','短租/天','短租年化','长租/天','长租年化','悠悠在租'],sameFinish(r).map(x=>row([x.id===r.id?'<b>'+esc(x.wear)+' · 当前</b>':`<button class="link" data-variant="${x.id}">${esc(x.wear)}</button>`,money(x.price),money(x.sRef),pct(x.sRate),money(x.lRef),pct(x.lRate),fmt(x.lease,0)])).join(''))}
 <small>点击磨损切换详情。日租按榜单参考价计算，包含同款其他磨损的校正。</small>
 <p>${['s','l'].map((k,i)=>{const b=r[k+'Basis'];return (i?'长租':'短租')+' · 其他磨损中位数 '+money(b.other)+'，久经对照 '+money(b.field)+'，参考日租 '+money(b.ref)+(b.adjusted?'（已下调）':'')}).join('<br>')}</p>
 <p>在租是当前库存，其他磨损仅用来校正价格，不能补足当前磨损的单量。存世量 ${fmt(r.stock,0)} 件。</p>
 <h3>${demo?'模拟数据 · ':''}${sites[state.market]}新起租 · 截至 ${esc(cutoffDate())}</h3>
 ${grid(['周期','短租单','长租单','合计','日均新单','签约额','覆盖天数'],[1,7,30].map(n=>{
 const [s,l,a]=['short','long','both'].map(t=>windowStats(series,cutoffDate(),t,n))
 return row([n===1?'当日':'近 '+n+' 天',fmt(s.count,0),fmt(l.count,0),fmt(a.count,0),fmt(a.mean),money(a.gross),a.covered+' / '+n])
 }).join(''))}
 <p>短长租分列统计。未覆盖完整周期显示 —，明确无新单才显示 0。签约额按合同金额计算。</p>
 ${dailyGraph(series)}
 ${focusRent?'<details><summary>买入价与退出风险</summary><section id="priceProof"></section></details>':''}
 <div class="line"><button class="link" id="rentImport">导入租单</button><a target="_blank" href="https://www.csqaq.com/goods/${r.id}" rel="noreferrer">行情原页 ↗</a><button class="btn push" id="single">更新此件</button></div>`)
 if(focusRent)bindRentComparison(r,p,keep)
 mountTrend(r,keep)
 for(const b of by('body').querySelectorAll('[data-variant]'))b.onclick=()=>{
  const target=universe.find(x=>x.id===Number(b.dataset.variant))
  if(!target||target.id===r.id)return
  if([...by('priceProof').querySelectorAll('input,textarea')].some(el=>el.value!==el.defaultValue)&&!confirm('切换磨损将丢失未保存的报价，继续吗？'))return
  const curves=[...by('curveChecks').querySelectorAll(':checked')].map(el=>el.value)
  rentalDetail(target,{days:Number(by('trendPeriods').querySelector('.active')?.dataset.period)||30,
   keys:curves.length?curves:[by('trendPicker').value],hold:Number(by('rentSpan')?.querySelector('.active')?.dataset.hold)||90,stress:by('rentStress')?.checked})
 }
 by('importCurrent').onclick=()=>rentImport(r.id,true)
 by('runPlan').onclick=()=>detail(r.id,true)
 by('howRent').onclick=rentalHelp
 by('rentImport').onclick=()=>rentImport(r.id,state.tab==='rent')
 by('single').onclick=()=>dataPanel(r.id)
}


function rentImport(id,onlyUU=false){
 show('导入新起租记录',`<p>支持批量导入多款，使用商品的 CSQAQ ID。仅在本机浏览器存储每日汇总，不保存订单号。个人记录仅代表自己的出租情况。短租和长租按同款同磨损逐日分别统计，各档每天至少 11 单时标记单量达标，不影响预估年化。订单明细可额外核对相同合同天数的成交日租。</p>
 <div class="two"><label>记录平台<select id="orderPlatform">${opt('y','悠悠有品')+opt('b','BUFF')}</select></label>
 <label>数据格式<select id="orderType">${opt('daily','每日汇总')+opt('orders','脱敏订单明细')}</select></label></div>
 <div id="period" hidden><div class="two"><label>完整记录首日<input type="date" id="startDay" value="${dayName(dateNumber(cutoffDate())-29)}"></label><label>完整记录末日<input type="date" id="endDay" value="${cutoffDate()}"></label></div>
 <p class="warn">仅导入区间完整的账单。出现的饰品在区间内没有订单的日期会记为 0。缺日请改用每日汇总。</p></div>
 <p id="instruction"></p>
 <div class="line"><button class="link" id="template">下载 CSV 模板</button><button class="btn push" id="rentFile">选择 CSV</button><input hidden id="readRental" type="file" accept=".csv,.txt"></div>
 <textarea id="rentText" aria-label="粘贴起租记录"></textarea><p id="rentErr" class="err"></p>
 <div class="line"><button id="backupRent" class="link">导出该平台每日汇总</button><button class="btn primary push" id="rentGo">检查并导入</button></div>`)
 const type=by('orderType'),ch=by('orderPlatform'),txt=by('rentText'),err=by('rentErr')
 const header='id,date,shortCount,longCount,shortGross,longGross'
 ch.value=onlyUU?'y':state.market;ch.disabled=onlyUU
 type.onchange=()=>{
  const daily=type.value==='daily'
  by('period').hidden=daily
  by('instruction').textContent=daily?'每行依次为 ID、日期、短租新单数、长租新单数、短租签约额、长租签约额。最后两列可省。空值代表未知。':'每行依次为 ID、脱敏单号、起租日、short 或 long、租期、合同租金和状态。active 和 settled 计新单，renewal、cancelled 不计。'
  const sample=(id||rows[0].id)+','+(daily?cutoffDate()+',2,1,16,21':'A01,'+cutoffDate()+',short,8,8,active')
  txt.placeholder='粘贴 CSV 或从表格复制，如\n'+sample
  by('template').onclick=()=>{
   const entries=[daily?header:'id,order,date,term,days,gross,status']
   if(daily){
    const ids=id?[id]:visible.map(r=>r.id)
    const days=state.verifyDays||7,stop=dateNumber(cutoffDate())
    if(ids.length*days>50000)return err.textContent='当前筛选超过 5 万行，请缩小范围或选择单件导入。'
    for(const item of ids)for(let n=days-1;n>=0;n--)entries.push([item,dayName(stop-n),'','','',''].join(','))
   }
   download('rental-'+type.value+'.csv','\ufeff'+entries.join('\r\n')+'\r\n','text/csv;charset=utf-8')
  }
 }
 type.onchange()
 by('rentFile').onclick=()=>by('readRental').click()
 by('readRental').onchange=async e=>{
  const f=e.target.files[0];if(!f)return
  if(f.size>6e6)return err.textContent='文件超过 6 MB'
  txt.value=await f.text()
 }
 by('backupRent').onclick=()=>{
  const lines=[header+',orderRates']
  for(const [key,data] of Object.entries(feeds[ch.value]||{}))for(const [day,arr] of Object.entries(data))lines.push([key,dayName(+day),...arr.slice(0,4),arr[4]?.map(v=>v.join(':')).join('|')||''].join(','))
  if(lines.length===1)return err.textContent='当前平台没有已导入的记录'
  download('daily-'+ch.value+'.csv','\ufeff'+lines.join('\r\n'),'text/csv;charset=utf-8')
 }
 by('rentGo').onclick=()=>{
  try{
   const channel=ch.value
   const result=readRentals(txt.value,new Set(rows.map(r=>r.id)),channel,type.value,by('startDay').value,by('endDay').value)
   if(result.cutoff>now().slice(0,10))throw Error('记录不能晚于北京时间今天')
   const next=structuredClone(feeds),source=next[channel]??={}
   let overwritten=0,lines=0
   for(const [key,d] of Object.entries(result.byId)){
    const dest=source[key]??={}
    for(const [day,a] of Object.entries(d)){
     if(dest[day])overwritten++
     dest[day]=a;lines++
    }
   }
   if(!confirm('将导入 '+sites[channel]+' '+Object.keys(result.byId).length+' 款、'+lines+' 条每日记录，覆盖 '+overwritten+' 条同款同日数据。继续？'))return
   if(!save('rental4',next))throw Error('本地空间不足，请减少导入条数')
   feeds=next;demo=false;cache=null;state.market=channel;state.cutoff=result.cutoff;if(!onlyUU){state.tab='volumes';cleanRanges();state.sort=''}
   modal.close();filterUI();render();if(id&&onlyUU)rentalDetail(universe.find(r=>r.id===id));toast('已导入 '+lines+' 条每日记录')
  }catch(e){err.textContent=e.message}
 }
}
function exportRental(){
 const keys=[...new Set([...currentColumns(),...(state.tab==='bargain'?['y','b','saleMean','saleMedian','saleCount','lastDeal','nextAsk','bookMedian','weekAsk','refCount','refDiscount','limitAsk','room','exitLoss','exitAmount']:[]),...(state.tab==='rent'?['short','long','sRef','lRef','sMinDaily','lMinDaily','sCycle','lCycle','sRate','lRate']:[])])]
 const lines=[['ID','饰品名称','行情时间','行情来源','售价平台','起租平台','起租数据来源','截至','统计租期',...(state.tab==='bargain'?['判断','折价下限 (%)','退出损失上限 (%)','成交天数']:[]),...keys.map(label),'悠悠验单天数','短租年化说明','长租年化说明','测算参数'],
 ...visible.map(r=>[r.id,r.name,r.a.stamp,r.a.origin,platform(),sites[state.market],demo?'虚构示例':feeds[state.market]?.[r.id]?'用户导入':'无记录',cutoffDate(),tierName(),...(state.tab==='bargain'?[comparisonLabels[r.verdict],state.comparison.discount,state.comparison.maxLoss,state.comparison.days]:[]),...keys.map(k=>r[k]),state.verifyDays,r.sReason||'预估 · '+r.sProof,r.lReason||'预估 · '+r.lProof,JSON.stringify(state.plan)])]
 download((demo?'模拟数据-':'')+'CsYield-'+state.tab+'.csv','\ufeff'+lines.map(l=>l.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8')
}
function columnsPanel(){
 const tab=state.tab,keys=currentColumns()
 const all=[...new Set([...keys,...Object.values(viewColumns).flat(),...Object.keys(comparisonNames),...Object.keys(tradeLabels),...Object.keys(rentalLabels),'stock','y','b','relative','marketGap','depth','precise'])]
 show('自定义列',`<p>勾选要比较的数据，调整顺序后保存。表格可左右滑动，导出 CSV 使用当前列。</p><div id="columnList" class="checks">${all.map(k=>`<label class="result"><input type="checkbox" value="${k}" ${keys.includes(k)?'checked':''}>${label(k)}<button type="button" class="link push" aria-label="${names[k]}置顶" data-top="${k}">置顶</button></label>`).join('')}</div>
 <div class="line actions"><button class="link" id="resetCols">恢复默认</button><button class="btn primary push" id="keepCols">保存列</button></div>`)
 by('columnList').onclick=e=>{if(e.target.dataset.top){const node=e.target.closest('label');node.querySelector('input').checked=true;by('columnList').prepend(node)}}
 const apply=a=>{state.columns[tab]=a;state.sort='';modal.close();render()}
 by('keepCols').onclick=()=>{const selected=[...by('columnList').querySelectorAll(':checked')].map(e=>e.value);if(selected.length)apply(selected);else alert('请至少选择一列')}
 by('resetCols').onclick=()=>apply(viewColumns[tab])
}
function bindRental(){
 bindPricingControls()
 by('ordersFile').onclick=()=>rentImport()
 by('customCols').onclick=columnsPanel
 by('terms').onclick=e=>{if(e.target.dataset.term){state.tier=e.target.dataset.term;render()}}
 by('sourceMarket').onchange=e=>{state.market=e.target.value;render()}
 by('cutoff').onchange=e=>{if(e.target.value&&e.target.validity.valid){state.cutoff=e.target.value;render()}}
}


function dailyGraph(series){
 if(!series)return ''
 const end=dateNumber(cutoffDate())
 const entries=Array.from({length:30},(_,i)=>{
  const date=dayName(end-29+i)
  return {date,...windowStats(series,date,state.tier,1)}
 })
 const max=Math.max(1,...entries.map(x=>x.count??0))
 return `<h3>近 30 天每日新租 · ${tierName()}${demo?'（模拟）':''}</h3>
 <div class="bars">${entries.map(x=>`<div title="${x.date} · ${fmt(x.count,0)} 单"><b>${x.count==null?'—':x.count}</b><span style="height:${x.count==null?0:Math.max(2,x.count/max*65)}px"></span></div>`).join('')}</div>
 <div class="line"><small>${entries[0].date}</small><small class="push">${entries[29].date}</small></div>
 <details><summary>逐日明细</summary><div class="scroll"><table class="facts"><thead><tr><th>日期</th><th>短租</th><th>长租</th><th>所选租期</th><th>签约额</th></tr></thead><tbody>${entries.reverse().map(x=>`<tr><td>${x.date}</td><td>${fmt(series[dateNumber(x.date)]?.[0],0)}</td><td>${fmt(series[dateNumber(x.date)]?.[1],0)}</td><td>${fmt(x.count,0)}</td><td>${money(x.gross)}</td></tr>`).join('')}</tbody></table></div></details>`
}


function bindPricingControls(){
 by('cycleSettings').onclick=settingsPanel
 by('quickTier').onchange=e=>{
  const level=e.target.value
  if(!uuTiers[level])return
  state.plan=setTier(state.plan,level,state.platform)
  render()
 }
 for(const k of ['handoffPct','shareCount']){
  const input=by(k)
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
  input.onchange=()=>{
   if(input.value===''||!input.validity.valid){
    input.value=state.plan[k]
    toast(k==='handoffPct'?'成功比例请填 0 到 100 的整数':'请填写共同分摊年费的饰品件数，至少 1 件')
    return
   }
   state.plan=resolveUU({...state.plan,[k]:+input.value},state.platform)
   render()
  }
 }
 by('proofImport').onclick=()=>rentImport(null,true)
 by('proofHelp').onclick=rentalHelp
 by('verifySpan').onchange=e=>{state.verifyDays=Number(e.target.value);render()}
 by('proofDate').onchange=e=>{
  if(e.target.value&&e.target.validity.valid){state.cutoff=e.target.value;render()}
  else e.target.value=cutoffDate()
 }
 const change=(t,next,field)=>{
  const p=state.plan,[min,max]=field==='Days'?termLimits(p,t):[0,365]
  const box=by('termError')
  if(next===''||!Number.isFinite(+next)||field==='Days'&&!Number.isInteger(+next)||+next<min||+next>max){
   box.textContent=(t==='short'?'短租':'长租')+(field==='Days'?'租期须为 '+min+'～'+max+' 天的整数':'等单时间须在 0～365 天内')+'。仍按上次有效设置计算。'
   box.hidden=false
   by(t+field+'Quick').value=p[t+field]
   return
  }
  box.hidden=true
  state.plan={...p,[t+field]:Number(next)}
  render()
 }
 by('rentTerms').onclick=e=>{
  const a=e.target.closest('[data-days]')
  if(a)change(a.dataset.kind,a.dataset.days,'Days')
 }
 by('rentTerms').onchange=e=>{
  const a=e.target
  if(a.dataset.field)change(a.dataset.kind,a.value,a.dataset.field)
 }
 by('rentTerms').onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('input'))e.target.blur()}
}
function renderPricingControls(){
 const p=state.plan
 const panel=by('rentTerms')
 if(panel.dataset.plan!==JSON.stringify(p)){
  panel.dataset.plan=JSON.stringify(p)
  by('quickTier').innerHTML=Object.entries(uuTiers).map(([k,t])=>opt(k,t.label+(t.annual?' · ¥'+fmt(k===p.level?p.annualDues:t.annual,2)+'/年':''))).join('')+(p.level==='custom'?opt('custom','自定义会员'):'')
  by('quickTier').value=p.level
  by('vipFields').hidden=p.handoff!=='vip'
  by('handoffPct').value=p.handoffPct
  by('shareCount').value=p.shareCount
  by('vipNote').textContent=uuSummary(p)+'。参考试算，以 App 账单为准。'+(p.handoff==='vip'?'额度不足按普通归还，首次买入和最终回库仍有保护。':'')
  by('termError').hidden=true
  panel.innerHTML=['short','long'].map(t=>{
   const name=t==='short'?'短租':'长租',n=p[t+'Days'],w=p[t+'Wait']
   const [lo,hi]=termLimits(p,t)
   const shortcuts=(t==='short'?[8,10,14]:[22,30,45]).filter(v=>v>=lo&&v<=hi)
   const preset=shortcuts.map(v=>`<button data-kind="${t}" data-days="${v}" aria-pressed="${n===v}" class="${n===v?'active':''}">${v} 天</button>`).join('')
   const valid=n>=lo&&n<=hi
   return `<div class="termChoice"><div class="line"><b>${name}</b><div class="chips">${preset}</div>
    <label class="termCustom">自定<input id="${t}DaysQuick" type="number" aria-label="${name}自定义天数" data-field="Days" data-kind="${t}" value="${n}" min="${lo}" max="${hi}" step="1">天</label></div>
    <div class="line cycleText"><span>${n} 天租期 + ${p.allowance!=null?'至少 ':''}${handoffGap(p)} 天冷却${p.grace?' + '+p.grace+' 小时归还':''} +</span>
    <label>等单<input id="${t}WaitQuick" aria-label="${name}等单天数" type="number" min="0" max="365" step="any" value="${w}" data-kind="${t}" data-field="Wait">天</label>
    <strong>${valid?(p.allowance!=null?'≥ ':'= ')+roundRate(n+handoffGap(p)+w+p.grace/24)+' 天 / 轮':'超出租期范围'}</strong></div></div>`
  }).join('')
 }
 by('verifySpan').value=String(state.verifyDays)
 by('proofDate').value=cutoffDate()
 by('proofDate').max=by('cutoff').max=now().slice(0,10)
}
function rentOverview(){
 renderPricingControls()
 const card=(label,value,note)=>`<div><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`
 const quoted=visible.filter(r=>r.short||r.long).length
 const adjusted=visible.filter(r=>r.sBasis.adjusted||r.lBasis.adjusted).length
 const cover=visible.filter(r=>r.sCheck.covered||r.lCheck.covered).length
 const rates=visible.filter(r=>r.sRate!=null||r.lRate!=null).length
 const tile=(k,name)=>{
  const annual=visible.map(r=>r[k+'Rate']).filter(Number.isFinite)
  return annual.length?card(name+'预估年化中位数',pct(median(annual)),fmt(annual.length,0)+' 款可估算'):
    card(name+'参考日租中位数',money(median(visible.map(r=>r[k+'Ref']))),'0 款可算年化')
 }
 by('rentTotals').innerHTML=card('有日租报价',fmt(quoted,0)+' <small>款</small>','当前匹配 '+fmt(visible.length,0)+' 款')+
 tile('s','短租')+tile('l','长租')+card('下调参考租金',fmt(adjusted,0)+' <small>款</small>','按其他磨损或成交价校正')
 by('proofInfo').textContent=fmt(rates,0)+' 款可估算年化。按参考日租、费用和周转时间测算，不要求日租单量，不含转售损益。'+
   (cover?' 已导入的租单可用于核验单量和校正同天数租金。':'')
}


function rentComparison(r,p){
 const cost=r.price>0?money(r.price+p.buyCost):'—'
 return `<section class="rentCompare">
 <div class="rcBase"><strong>${platform()}买入成本 ${cost}</strong><span>悠悠在租 ${fmt(r.lease,0)} 件</span><span>${p.handoff==='vip'?(uuTiers[p.level]?.label||'自定义会员')+(p.allowance===0||!p.handoffPct?' · 普通归还':' · 转租成功率 '+p.handoffPct+'%'):'普通归还'} · 租金扣费 ${p.rentFee}%</span><span>${!r.sCheck.covered&&!r.lCheck.covered?'仅按报价估算':'租单核验见明细'}</span><small>${esc(r.a.stamp)}</small></div>
 <div id="rentMatrix"></div>
 <div id="rentWindowRows" aria-live="polite"></div>
 <div class="rcActions"><div class="chips" id="rentSpan">${[30,90,180,365].map(n=>`<button data-hold="${n}">${n} 天</button>`).join('')}</div><span id="rentDifference"></span></div>
 </section>`
}
function bindRentComparison(r,p,keep){
 const tiers=['short','long']
 const line=(name,values,cls='')=>`<div class="rcLine ${cls}"><span>${name}</span>${values.map(x=>`<div>${x}</div>`).join('')}</div>`
 const both=fn=>['s','l'].map((k,i)=>fn(k,tiers[i]))
 const rank=k=>state.sort===k+'Rate'&&rentalRanks.get(r.id)?' · 第 '+rentalRanks.get(r.id)+' 名':''
 by('rentMatrix').innerHTML=
  line('榜单预估年化',both((k,t)=>`<small>${k==='s'?'短租':'长租'} ${p[t+'Days']} 天${rank(k)}</small><b>${r[k+'Reason']||pct(r[k+'Rate'])}</b>`),'rcRate')+
  line('参考日租',both((k,t)=>money(r[k+'Ref'])+(r[k+'Basis'].adjusted?' · 已下调':'')))
 by('rcExtra').innerHTML=line('挂牌日租',both((k,t)=>money(r[t])))+
  line('等单 / 每轮',both((k,t)=>p[t+'Wait']+' 天 / '+(r[k+'Cycle']!=null?roundRate(r[k+'Cycle'])+' 天':'—')))+
  line('首年预估租收',both(k=>r[k+'FirstOrders']==null?'—':money(r[k+'FirstNet'])+' · '+r[k+'FirstOrders']+' 单'))+
  line('租单核验',both(k=>r[k+'Check'].covered?esc(r[k+'Proof']):'仅按报价估算'))
 let days=keep?.hold||90
 by("rentStress").checked=!!keep?.stress
 const paint=()=>{
  const stress=by('rentStress').checked
  for(const b of by('rentSpan').children){
   const selected=Number(b.dataset.hold)===days
   b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected))
  }
  const data=tiers.map(t=>rentWindow(r,p,t,days,stress))
  const [a,b]=data
  const diff=a&&b?roundRate(b.income-a.income):null
  const result=diff==null?'资料不足，暂无法比较。':diff===0?'两种租法预计租收相同。':(diff>0?'长租':'短租')+'预计多收 '+money(Math.abs(diff))+'。'
  const drop=r.price?roundRate(r.price*.05):null
  const pair=fn=>data.map(x=>x?fn(x):'—')
  by('rentWindowRows').innerHTML=
   line(days+' 天租收'+(stress?' · 压力':''),
     pair(x=>money(x.income)+' · '+x.orders+' 单'),'rcCash')
  by('rentDifference').textContent=result
  by('rcScenario').innerHTML=
   line('完成单数 / 计租',pair(x=>x.orders+' 单 / '+x.paid+' 天'))+
   line('租收占成本',pair(x=>pct(x.yieldPct)))+
   (stress?line('情景日租 / 等单',pair(x=>money(x.daily)+' / '+x.wait+' 天')):'')+
   `<div class="rcSummary"><strong>${days} 天内，${result}</strong>${drop!=null&&a&&b?'若售价跌 5%，账面减值 '+money(drop)+'，抵扣后短租 '+signMoney(roundRate(a.income-drop))+'，长租 '+signMoney(roundRate(b.income-drop))+'。':''}</div>`
 }
 by('rentSpan').onclick=e=>{if(e.target.dataset.hold){days=Number(e.target.dataset.hold);paint()}}
 by('rentStress').onchange=paint
 paint()
}
