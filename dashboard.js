
const sites={b:'BUFF',y:'悠悠'}
function badge(k){return `<span class="pill ${k==='条件达标'?'ok':k==='待核实'?'review':k==='缺数据'?'':'fail'}">${esc(k)}</span>`}
function overview(){
 const p=state.plan, counts=k=>visible.filter(x=>x.status===k).length
 const overdue=visible.filter(x=>x.status==='超期'||x.issues.includes('延迟情景超期')).length
 const total=visible.filter(x=>x.cash!=null)
 const end=sites[p.exit==='same'?state.platform:p.exit]
 const sum=total.reduce((a,b)=>a+b.cash,0)
 const tally=ownedOnly?[['有回款测算',total.length+' 件'],['预计按期回款',money(sum)],['超期风险',overdue+' 件'],['无法测算',visible.length-total.length+' 件']]:
 [['条件达标',counts('条件达标')+' 件'],['待核实',counts('待核实')+' 件'],['有回款测算',total.length+' 件'],['超期风险',overdue+' 件']]
 by('overview').innerHTML=`<div class="line"><h2>${ownedOnly?'持仓回款':'交易路径'}</h2><span class="push">${p.horizon} 天内到账 · 目标 ${p.goal}% · 最多亏 ${p.loss}%</span></div>
 <div class="path"><b>${ownedOnly?'当前库存':platform()+' 买入'}</b><i></i><b>${sites[p.rental]} 出租</b><i></i><b>${end} 卖出</b><i></i><b>提现到账</b></div>
 <div class="hint">${p.rental==='y'?esc(uuSummary(p)):'BUFF 出租不使用悠悠会员权益或费用'}</div>
 <div class="tally">${tally.map(([a,b])=>`<div>${a}<strong>${b}</strong></div>`).join('')}</div>
 <div class="hint">${ownedOnly?'仅合计可测算的当前筛选项，每个 ID 一件。待结算与争议款不计。':p.rental==='b'?'BUFF 租金需点选饰品录入，悠悠报价仅作对照。':'挂牌与求购仅供试算。点击饰品核对实物、租约与买单。'} <button class="link" id="rules">规则说明</button></div>`
 by('rules').onclick=by('help').onclick
}
function inputs(fields,data,required=false){
 return `<div class="fields">${fields.map(([k,label,min=0,max=100000000,step='any'])=>`<label>${label}${typeof min==='object'?`<select name="${k}">${Object.entries(min).map(([v,l])=>`<option value="${v}" ${data[k]===v?'selected':''}>${esc(l)}</option>`).join('')}</select>`:`<input type="number" name="${k}" placeholder="未知" min="${min}" max="${max}" step="${step}" value="${esc(data[k])}" ${required?'required':''}>`}</label>`).join('')}</div>`
}
function formValues(form){
 const out={}
 for(const e of form.querySelectorAll('[name]')){
  if(e.disabled)continue
  if(e.type==='checkbox')out[e.name]=e.checked
  else if(e.value!=='')out[e.name]=e.type==='number'?+e.value:e.value
 }
 return out
}
function uuSummary(p){
 const tier=uuTiers[p.level]?.label||'自定义会员'
 const origin=p.originMode==='manual'?'自填':(p.originMode==='auto'?state.platform:p.originMode)==='y'?'悠悠合资格购入':'其他渠道'
 const paid=p.handoff==='vip'
 return tier+' · '+origin+' · 租金扣费 '+p.rentFee+'%'+(paid?'（原费率 '+p.baseFee+'%） · 每件每年 '+money(p.memberFee*12)+' · '+(p.allowance==null?'不限额度':'每件额度 '+money(p.allowance))+' · '+(p.allowance===0||!p.handoffPct?'普通归还 7 天':'预计 '+p.handoffPct+'% 成功转租，成功时 0 CD'):' · 归还后 7 天')
}
function settingsPanel(){
 const p=state.plan,group=f=>inputs(f,p,true)
 show('收益测算设置',`<form id="planForm">
 <h3>悠悠有品 · 出租大会员</h3>
 <p>下列为历史公开资料参考，未核实当前账号报价。请按 App 的开通页和结算单修改。切换档位会载入参考值，不会购买会员。</p>
 <div id="tierCards">${Object.entries(uuTiers).map(([key,t])=>`<button type="button" data-tier="${key}"><b>${t.label}</b><strong>${money(t.annual)} / 年</strong><span>${key==='none'?'普通归还 · 7 天':t.limit?'转租额度 ¥'+fmt(t.limit,0)+'/年':'转租不限额 · 租费五折'}</span></button>`).join('')}</div>
 <input type="hidden" name="level" value="${esc(p.level)}">
 ${group([['originMode','悠悠出租的饰品来源',{auto:'跟随买入平台',y:'悠悠合资格购入',b:'外部或不符合优惠',manual:'按账单填写'}],['manualBase','会员折扣前租金费率 %',0,100]])}
 <div id="tierFields">${group([['annualDues','账号年费合计 ¥',0,1000000],['shareCount','共同分摊的饰品件数',1,100000,1],['feeFactor','手续费按原价的几 % 收取（五折填 50）',0,100],['unlimited','年度转租额度',{no:'有年度上限',yes:'不限额'}],['quota','全年转租额度（扣费前租金）¥',0,100000000],['handoffPct','预计成功转租的比例 %',0,100,1]])}</div>
 <div id="feePreview" role="status"></div>
 <p>普通购买、求购、还价或租赁过户所得按 20% 试算，私密购买、赠送和外部购入按 25%。V3 五折即 10% 或 12.5%。出租会员不改变卖出费。</p>
 <p>年费和额度按件均摊。仅成功转租免去两单之间的 7 天冷却，首次买入、最终回库照常。榜单按全年平均额度估算，策略按后续整单的扣费前租金检查剩余额度。80% 为试算假设，无法转租填 0。未计返差或促销。</p>
 <p><a target="_blank" rel="noreferrer" href="https://h5.youpin898.com/pc/userProtocol.html">官方用户协议</a> · <a target="_blank" rel="noreferrer" href="https://www.32r.com/app/81699.html">费率参考</a> · <a target="_blank" rel="noreferrer" href="https://game.3loumao.org/591735932">会员档位参考</a></p>
 <h3>租期与空置</h3>
 ${group([['shortDays','短租每单天数',1,365,1],['longDays','长租每单天数',1,365,1],['repeats','连续短租单数',1,30,1],['shortWait','短租每次额外空置天数',0,365],['longWait','长租每次额外空置天数',0,365],['threshold','租满多少天按长租计价',1,365,1],['minDays','最短可租天数',1,365,1],['maxDays','含续租的最长天数',1,365,1],['grace','每单预计延迟归还小时数',0,720]])}
 <p>悠悠按自设切换日全程同价试算，需在下单页核对。BUFF 在 8–90 天内设定，使用同件单一报价。普通归还窗口按 12 小时复核，默认准时归还。等单天数是在 7 天冷却以外额外等待的时间。</p>
 <h3>卖出与提现</h3>
 ${group([['settle','售出至提现到账 / 天',0,365],['saleFee','悠悠卖出费 %',0,99],['withdraw','悠悠提现费 %',0,99]])}
 <p>买入和普通归还按各 7 天保护。BUFF 按试用期普通租赁免手续费、卖出 1.5%、单笔提现 1% 最低 2 元计算，实际费用需核对。悠悠示例提现设为 0，请按账单填写。</p>
 <h3>卖出价格与不利情景</h3>
 ${group([['move','卖出时求购价预计涨跌 %',-99,1000],['shock','不利时额外下跌百分点',0,99],['haircut','不利时租金下调 %',0,100],['late','每次等单及结算各延迟 / 天',0,365]])}
 <p>例如求购价预计涨 5%，额外下跌 15 个百分点，则不利情景按当前求购价的 90% 卖出。延迟天数会加到每次等单和最终结算。</p><div class="err"></div><div class="line actions"><button type="button" id="defaults" class="link">恢复默认试算</button><button class="btn primary push">保存并重新计算</button></div></form>`)
 const f=by('planForm')
 const field=k=>f.elements.namedItem(k)
 const draft=()=>{
  const data={...p,...formValues(f)}
  for(const el of f.querySelectorAll('[name]:disabled'))if(el.value!=='')data[el.name]=el.type==='number'?Number(el.value):el.value
  return resolveUU(data,state.platform)
 }
 function updatePreview(){
  const current=draft(),paid=current.level!=='none'
  by('tierFields').hidden=!paid
  for(const k of ['manualBase','annualDues','shareCount','feeFactor','unlimited','quota','handoffPct']){
   const el=field(k)
   const hide=k==='manualBase'?current.originMode!=='manual':!paid||k==='quota'&&current.unlimited==='yes'
   el.disabled=el.closest('label').hidden=hide
  }
  for(const b of by('tierCards').children)b.setAttribute('aria-pressed',String(b.dataset.tier===current.level))
  by('feePreview').textContent=f.querySelector('input:enabled:invalid')?'请补齐合法的数值后查看费用。':uuSummary(current)+'。每 ¥100 租金扣费后约剩 '+money(100-current.rentFee)+'，未扣提现费和会费。'
 }
 function fillPlan(next){
  for(const [k,v] of Object.entries(next))if(field(k))field(k).value=v
  updatePreview()
 }
 by('tierCards').onclick=e=>{
  const k=e.target.closest('[data-tier]')?.dataset.tier
  if(k)fillPlan(setTier(draft(),k,state.platform))
 }
 f.oninput=f.onchange=updatePreview
 by('defaults').onclick=()=>fillPlan(setTier(defaults,'none',state.platform))
 updatePreview()
 f.onsubmit=e=>{
  e.preventDefault()
  const values=draft()
  if(values.minDays>values.maxDays||values.move-values.shock<=-100)return f.querySelector('.err').textContent='请核对最短、最长天数和压力跌幅，压力价格必须大于零。'
  if(values.rental==='y'&&['short','long'].some(t=>{
   const [lo,hi]=termLimits(values,t)
   return values[t+'Days']<lo||values[t+'Days']>hi
  }))return f.querySelector('.err').textContent='租期不符合当前上下限或长租起算日。请检查短单、长单和切换日。'
  state.plan={...defaults,...values};modal.close();filterUI();render()
 }
}
function rulesHtml(){
 return `<h3>如何判断</h3><p>先检查交易资格、交付与回款期限，再比较目标收益和压力损失。每项最多代表一件。比较全部租法按状态优先，同状态先看延迟后能否按时到账，再按设置的目标排序。解锁即售单独作对照。点行查看不达标原因和缺失证据。条件达标仍属情景测算。</p>
 <p>成本基准为买价加额外费用，已有库存取可售净额。每千元日收 = 扣费后的租赁收入 × 1,000 ÷ 投入本金 ÷ 到账天数。策略年化按含买卖和结算的总天数计算，无需导入新租单。出租收益页按持续轮转测算。押金、保证金退回和未确认的赔付不计租金。压力情景同时调整退出买价、租赁收入和等待时间。</p>
 <p>出价上限取基准回款 ÷ (1 + 目标回报) 和压力回款 ÷ (1 − 可接受损失) 的较低值，扣除额外买入费用，向下取到分。超期、缺证时仅供参考。逾期或争议暂停分配，已承诺优先履行。</p>
 <p>已持有按当前可售净额计机会成本，既有应收只计入现金。持仓用剩余天数快照，每次复核时更新。持有中不允许按今日报价立即退出。多件深度、分批提现、特殊计费、税费与活动优惠须另核。</p>
 <h3>条款核对 · 2026-12-13</h3><p>${[
 ['Steam 交易保护','https://help.steampowered.com/en/faqs/view/365F-4BEE-2AE2-7BDD'],
 ['Steam 使用限制','https://store.steampowered.com/subscriber_agreement/'],
 ['悠悠租赁','https://protocol.youpin898.com/youpin/youpin-sysconfig/uu898_20260104134804_39.html?id=48&position=3100'],
 ['悠悠出售','https://protocol.youpin898.com/youpin/youpin-sysconfig/uu898_20260104135539_47.html?id=51&position=3100'],
 ['BUFF 租赁','https://buff.163.com/help#N_rental_help'],['BUFF 收费','https://buff.163.com/help#N_fees_new'],['BUFF 预售','https://buff.163.com/help#N_Pre_Sale_FAQ']].map(([n,url])=>`<a target="_blank" rel="noreferrer" href="${url}">${n} ↗</a>`).join('　')}</p><p>按本人账户、订单创建时有效条款及 Steam 库存实际解锁时间复核。仅作本地研究，不会下单、改绑或代操作账户。</p>`
}


function resultPanel(r,x){
 const p=state.plan
 const path=x.base.days,locked=x.status==='禁止'
 const notes=x.issues.length?x.issues:x.missing
 const graph=path.map(d=>`<span title="${d.name} ${fmt(d.n,1)} 天" class="${d.paid?'earning':(d.name.includes('保护')||d.name.includes('间隔'))?'cooling':d.name==='等单'?'vacant':'cash'}" style="flex:${d.n}">${d.n/Math.max(p.horizon,x.base.elapsed)>.08?fmt(d.n,d.n%1?1:0):''}</span>`).join('')
 const sale=x.sale
 const available=x.net!=null
 const ready=r.mode==='ready',liquid=r.options.at(-1)
 const timing=locked?'':`<div class="line"><strong>${routes[x.kind]} · 第 ${fmt(x.base.elapsed,1)} 天到账</strong><small class="push">延迟情景 ${fmt(x.stress.elapsed,1)} 天</small></div>
 <div class="track">${graph}<span style="flex:${Math.max(0,p.horizon-x.base.elapsed)}"></span></div>
 <p class="timeline">${path.map(d=>d.name+' '+fmt(d.n,d.n%1?2:0)+' 天').join(' → ')}</p>`
 const values=[['本金 / 机会成本',money(r.cost)],['卖出净得',available?money(sale.net):'—'],['净盈亏',money(x.profit)],['压力盈亏',money(x.worst)],['出价上限',money(x.maxPrice)],['按期可用现金',money(x.cash)],['压力按期现金',money(x.downCash)],['保本退出净额',money(x.breakeven)]]
 return `<div class="line">${badge(x.status)}<strong>${routes[x.kind]}</strong><button id="record" class="btn primary push">录入证据 · 持仓</button></div>
 ${state.plan.handoff==='vip'&&state.plan.rental==='y'?`<p>${esc(uuSummary(state.plan))} · 当前策略分摊会员费 ${money(x.membership)}。中间换租按期望等待，压力情景按普通归还。首次买入和最终回库保留保护期。</p>`:''}
 ${notes.length?`<p class="warn">${esc(notes.join(' · '))}</p>`:'<p class="explain">按录入条件通过校验，尚需在交易前核对有效订单。</p>'}
 ${x.issues.length&&x.missing.length?`<details><summary>还需核验 ${x.missing.length} 项</summary><p>${esc(x.missing.join(' · '))}</p></details>`:''}
 ${!locked&&x.base.count&&!r.h.fixedTerm&&x.maxElapsed>x.stress.elapsed?`<p>若每单都续至允许上限，含延迟最多占用 ${fmt(x.maxElapsed,1)} 天。请按单限制续租，不能保证提前收回。</p>`:''}
 ${r.mode==='active'?'<p>现有租约按最长剩余天数倒排。只计算归还后的新租金，原单应收 '+money(r.h.pending)+' 单列计入现金。</p>':''}
 ${locked?'<p>当前不能安排这条路径。请核对状态、交易限制和未完成的义务。</p>':timing+`<div class="stats">${values.map(([a,b])=>`<div><small>${a}</small><b>${b}</b></div>`).join('')}</div>`}
 ${available?`<p>${sites[r.exit]}参考买价 ${money(r.h.exitBid??r.a[(r.exit==='y'?'yyyp':'buff')+'_buy_price'])}，情景卖出费 ${money(sale.fee)}，售款提现费 ${money(sale.cashFee)}，租金新增提现费 ${money(x.rentWithdrawal)}。总回报 ${pct(x.roi,true)}，压力回报 ${pct(x.riskPct,true)}。${x.base.paid?'按此租金组合需 '+(x.need==null?'更多租金':x.need+' 个付费日')+' 保本。':''}${x.cash==null||x.downCash==null?'超期情景的现金不计入可用金额。':''}</p>`:''}
 ${available&&r.owned&&liquid.cash!=null&&x.kind!=='sell'?`<p class="explain">相对${ready?'直接卖出':'解锁后卖出'}，此方案多收 ${money(money2(x.profit-liquid.profit))}，多占用 ${fmt(x.base.elapsed-liquid.base.elapsed,1)} 天。${r.h.cost!=null?'相对历史成本的盈亏为 '+money(money2(x.profit+r.cost+r.prior-r.h.cost))+'，未纳入历史已收租金。':''}</p>`:''}
 ${x.kind==='renew'&&x.net!=null&&r.options[1].profit!=null&&x.profit>r.options[1].profit?`<p>假设不续则一单后退出，期望保本要求续租概率 ${pct(Math.max(0,-100*r.options[1].profit/(x.profit-r.options[1].profit)))}。超过 100% 表示无法靠续租保本。</p>`:''}`
}
function decisionHtml(r){
 const view=(a,k)=>a==null?'—':fmt(a,k)
 return `<div id="decisionResult">${resultPanel(r,r)}</div>
 <h3>六条路径 · 点击查看明细</h3>
 <div class="scroll"><table id="cases"><thead><tr><th>策略</th><th>状态</th><th>收租天</th><th>到账天</th><th>净盈亏</th><th>压力回报</th></tr></thead>
 <tbody>${r.options.map(x=>`<tr class="${x.kind===r.kind?'selected':''}" data-path="${x.kind}"><td><button>${routes[x.kind]}</button></td><td>${badge(x.status)}</td><td>${x.status==='禁止'?'—':x.base.paid}</td><td>${x.status==='禁止'?'—':fmt(x.base.elapsed,1)}</td><td>${money(x.profit)}</td><td>${signed(x.riskPct)}</td></tr>`).join('')}</tbody></table></div>

 <p>${sites[state.plan.rental]} · 短单 ${money(r.quotes.short)} / 天，长单 ${money(r.quotes.long)} / 天。${r.h.current?'使用本次核对的记录。':'未核对的挂牌和过往记录仅作试算。'}报价、租赁收入和退出价均不保证成交。</p>
 <details><summary>异常订单与买断测算</summary><div id="exception"></div></details>
 <details open><summary>同类比较与需求证据</summary>
 <p>月涨跌相对全样本 ${view(r.marketGap,2)} 个百分点，相对同底型同磨损中位数 ${view(r.relative,2)} 个百分点。样本不代表大盘，超跌不加分。</p>
 ${r.peers.map((arr,i)=>`<div class="peer"><b>${['同底型 · 不同皮肤','同皮肤 · 不同底型','同款 · 不同磨损'][i]}</b> ${arr.length} 件
 ${arr.length?arr.slice(0,6).map(x=>`<button data-peer="${x.id}">${esc(x.name)}<span>${money(x.price)} · 千元日收 ${fmt(x.efficiency,3)} · ${x.status}</span></button>`).join(''):'<small> 请补充同版本行情</small>'}</div>`).join('')}
 <p>每百可租件日新单量 · 短租 ${fmt(r.shortFlow)}，长租 ${fmt(r.longFlow)}。缺失时不以在租存量推算。</p></details>`
}
function bindDetail(r){
 const edit=()=>recordPanel(r)
 by('record').onclick=edit
 by('cases').onclick=e=>{
  const row=e.target.closest('[data-path]');if(!row)return
  by('cases').querySelectorAll('tr').forEach(t=>t.classList.toggle('selected',row===t))
  by('decisionResult').innerHTML=resultPanel(r,r.options.find(x=>x.kind===row.dataset.path))
  by('record').onclick=edit;modal.scrollTop=0
 }
 document.querySelectorAll('[data-peer]').forEach(el=>el.onclick=()=>detail(+el.dataset.peer))
 const site=state.plan.rental,form=by('exception')
 const events=site==='b'?{buff:'BUFF 押金买断'}:{deposit:'悠悠押金赔付',cash:'悠悠常规定损代赔',replacement:'补回同等实物'}
 form.innerHTML=`<form id="claim">${inputs([['event','终局',{...events,actual:'已确认净买断款',disputed:'逾期 / 撤回待裁定'}],['deposit','押金 ¥'],['mark','定损市价 ¥'],['cap','买断总费用上限 ¥'],['fee','赔付费率 %',0,100],['actual','净买断款 ¥'],['paid','另计租赁收入（已扣费）¥']],{deposit:r.h.deposit,paid:0})}</form><p id="claimResult" class="explain"></p>
 <p>仅计算该终局，不叠加正常出售。租金已包含在赔款内时另计填 0。悠悠押金赔付以定损价 1.4 倍为上限，常规代赔按同等或更佳规格并受买断总费用限制。BUFF 买断扣 1.5%。另核提现费用和时间。</p>
 <p>普通提前归还按全租期核对，买断停止未来计租。逾期先核对 12 小时归还窗口和责任。悠悠需区分三日恶意逾期、库存缺失仲裁及 Steam 受限续租。BUFF 出租方无法接收可能免罚且不触发自动买断。撤回或争议请将持仓改为争议中，暂停新承诺。</p>`
 const f=by('claim')
 f.oninput=()=>{
  const x=formValues(f),fields={buff:['deposit'],deposit:['deposit','mark','fee'],cash:['mark','cap'],actual:['actual']}[x.event]
  for(const a of f.elements)a.disabled=a.parentElement.hidden=!['event','paid',...(fields||[])].includes(a.name)
  const v=terminal(site,x.event,x)
  by('claimResult').textContent=!fields?'不确认现金，等待裁定或重新验货排期。':!Number.isFinite(v)||!f.checkValidity()?'请补齐当前终局的有效金额。':'提现前预计结算 '+money(v)+'，不再计入实物残值。'
 }
 f.oninput()
}


const editFields=[
 [['status','当前状态',situations],['remaining','剩余保护或最长剩余租期 / 天',0,365],['pending','原单净应收 ¥'],['cost','历史含费成本 ¥'],['ask','实物买价 ¥',.01],['wear','原始磨损',0,1]],
 [['exitBid','匹配求购 ¥',.01],['depth','可承接件数',0,99999,1],['low','买单磨损下界',0,1],['high','买单磨损上界',0,1],['deposit','押金 ¥',.01],['renew','续租日价 ¥',.001]],
 [['short','短单成交日价 ¥',.001],['shortCount','短单数',0,999999,1],['shortExposure','短档可租件日',.001],['long','长单成交日价 ¥',.001],['longCount','长单数',0,999999,1],['longExposure','长档可租件日',.001]]
]
const flags={permitted:'已核实名、出租授权与账户权限',confirmed:'已核费用、发货窗口与实际可交付时间',spec:'版本、款式、附件及买单条件均匹配',terms:'已核押金、租期上限、续租权和计费方式',fixedTerm:'已限制每单累计租期至计划天数',renewed:'已确认同客续租',noWear:'该物品无磨损属性',blocked:'当前账户或物品受限，暂停交易'}
function recordPanel(r){
 const p=state.plan,h=r.h,old=book[r.id],site=p.rental
 const current=h.current
 show('单件核验 · '+r.name,`<form id="recordForm">
 <p>${platform()}买入 → ${sites[site]}出租 → ${sites[r.exit]}退出。一个 ID 保存一件，改平台后重录将替换旧记录。未知留空。${old?'上次记录 '+esc(new Date(old.checked).toLocaleString('zh-CN'))+'。':''}</p>
 <h3>库存与待收款</h3>${inputs(editFields[0],h)}
 <p>保护中填剩余冷却，已出租填至最晚归还的天数。小数天可表示小时。请按当前时刻更新，计划买入按付款后收货另加 7 天。</p>
 <h3>实物与买单核对</h3>${inputs(editFields[1],h)}
 <h3>同规格同条件的真实租单</h3>
 <p>填扣费前成交日价中位数。可租件日按可交付库存逐日相加。${site==='b'?'BUFF 同一件使用统一日价，下方长短单价应相同。':'同件双报价只占一件库存。'}</p>
 ${inputs(editFields[2],h)}
 <details><summary>从脱敏租单计算 · 7 / 28 / 90 天</summary>
 <p>每行填订单编号、起租日、short 或 long、原租期天数、税前总租金、settled 或 cancelled 或 renewal，用英文逗号分隔。只处理本件同档样本，原文不保存。</p>
 <textarea id="ledger" placeholder="A001,2026-12-01,short,8,9.6,settled"></textarea>
 <div class="line"><input aria-label="截止日" type="date" id="asof" value="${now().slice(0,10)}"><select id="window" aria-label="窗口" style="width:110px"><option>7</option><option selected>28</option><option>90</option></select><button type="button" class="btn" id="parseLog">统计并填入</button></div><p id="logMsg"></p></details>
 <h3>证据确认</h3><div class="checks">${Object.entries(flags).map(([k,t])=>`<label class="result"><input type="checkbox" name="${k}" ${(current||k==='blocked'||k==='noWear')&&h[k]?'checked':''}>${t}</label>`).join('')}</div>
 <div id="issue" class="err"></div><div class="line actions"><button type="button" class="link" id="goBack">返回</button>${old?'<button type="button" id="removeRecord" class="link">删除记录</button>':''}<button class="btn primary push">保存并重算</button></div></form>`)
 const f=by('recordForm')
 let stats={}
 by('parseLog').onclick=()=>{
  try{
   const cutoff=by('asof').value,ids=new Set()
   if(!cutoff)throw Error('缺少截止日')
   const log=by('ledger').value.trim().split(/\r?\n/).map((line,i)=>{
    const cols=line.split(',').map(x=>x.trim()),[id,date,term,n,g,status]=cols
    if(!id||ids.has(id)||cols.length!==6||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||!['short','long'].includes(term)||!['settled','cancelled','renewal'].includes(status)||!Number.isInteger(+n)||+n<1||!Number.isFinite(+g)||+g<0||status==='settled'&&+g<=0)throw Error('第 '+(i+1)+' 行重复或格式错误')
    ids.add(id);return {date,term,days:+n,gross:+g,status}
   })
   const summary=profileStats(log,cutoff,+by('window').value)
   by('logMsg').textContent=Object.entries(summary).map(([key,x])=>{
    f.elements[key].value=x.median??''
    f.elements[key+'Count'].value=x.count
    stats[key+'P25']=x.p25
    return (key==='short'?'短租':'长租')+' '+x.count+' 单，日均 '+money(x.mean)+'，中位 '+money(x.median)+'，下四分位 '+money(x.p25)+'，异常 '+x.outliers+' 单'
   }).join('。')
   stats.cutoff=cutoff;stats.window=+by('window').value
  }catch(e){by('logMsg').textContent=e.message}
 }
 by('goBack').onclick=()=>detail(r.id,true)
 const update=data=>{if(save('book3',data)){book=data;render();detail(r.id,true)}else by('issue').textContent='保存失败，请检查空间。'}
 if(by('removeRecord'))by('removeRecord').onclick=()=>{
  if(confirm('清除本件持仓和证据？')){const next={...book};delete next[r.id];update(next)}
 }
 f.onsubmit=e=>{
  e.preventDefault()
  if(!stats.cutoff&&h.cutoff&&['short','long','shortCount','longCount'].every(k=>String(h[k]??'')===f.elements[k].value)){
   stats={cutoff:h.cutoff,window:h.window,shortP25:h.shortP25,longP25:h.longP25}
  }
  const x=formValues(f),bad=t=>by('issue').textContent=t
  if(x.low>x.high)return bad('磨损下界不能超过上界')
  if(x.noWear&&[x.wear,x.low,x.high].some(v=>v!=null))return bad('无磨损饰品请清空磨损条件')
  if(['active','locked'].includes(x.status)&&!x.remaining)return bad('请填写剩余时间')
  if(site==='b'&&x.short&&x.long&&x.short!==x.long)return bad('BUFF 同一件请统一租金')
  if(site==='b')x.short=x.long=x.short||x.long
  if(stats.cutoff>now().slice(0,10))return bad('样本截止日不可晚于今天')
  update({...book,[r.id]:{...x,...stats,channel:routeKey(state,p),checked:Date.now(),item:r.name,params:JSON.stringify(p)}})
 }
}
function recordBackup(){
 by('backup').parentElement.insertAdjacentHTML('afterend','<div class="line"><button id="exportBook" class="link">备份单件记录</button><button class="link" id="restoreBook">导入单件记录</button><input type="file" accept=".json" hidden id="bookFile"></div>')
 by('exportBook').onclick=()=>download('CsYield-records.json',JSON.stringify(book,null,2),'application/json')
 by('restoreBook').onclick=()=>by('bookFile').click()
 by('bookFile').onchange=async e=>{
  try{
   const file=e.target.files[0];if(!file)return
   if(file.size>4e6)throw Error('文件过大')
   const entries=Object.entries(JSON.parse(await file.text()))
   if(!entries.length)throw Error('没有记录')
   const next={...book}
   for(const [id,v] of entries){
    if(!rows.some(x=>String(x.id)===id&&x.name===v.item)||!/^[yb]{3}$/.test(v.channel)||!Object.hasOwn(situations,v.status))throw Error('记录与本地行情不匹配，请先导入行情')
    const x={status:v.status,item:v.item,channel:v.channel,checked:0,blocked:v.blocked===true,noWear:v.noWear===true}
    for(const [k,,min=0,max=1e8,step] of editFields.flat()){
     if(k==='status'||v[k]==null)continue
     if(!Number.isFinite(v[k])||v[k]<min||v[k]>max||step===1&&!Number.isInteger(v[k]))throw Error('数值无效 '+k)
     x[k]=v[k]
    }
    next[id]=x
   }
   if(confirm('合并 '+entries.length+' 条记录并覆盖对应 ID？导入后需要重新核验。')&&save('book3',next)){book=next;modal.close();render();toast('已恢复，核验标记已清除')}
  }catch(err){by('feedback').textContent=err.message}
 }
}


function replayPanel(){
 const stamp=Date.now(),p=state.plan
 const batch=visible.filter(x=>!x.owned).map(x=>({
  time:stamp,id:x.id,name:x.name,channel:routeKey(state,p),horizon:p.horizon,kind:x.kind,
  state:x.status,capital:x.cost??null,relative:x.relative,estimate:x.cash??null,
  snapshot:x.a.stamp,settings:p,actual:{cash:null,complete:null,idle:null,holdCash:null}
 }))
 show('决策复盘',`<h3>保存今天的判断</h3>
 <p>冻结筛选中的 ${batch.length} 个计划买入项，包含未达标项。记录交易参数、预测和当时的同类月差值，供日后核对。请勿补写当时未知的条件。</p>
 <button class="btn primary" id="freeze" ${!batch.length?'disabled':''}>下载复盘模板</button>
 <h3>导入到期结果</h3>
 <p>在 JSON 的 actual 中填写截止日已到账总金额 cash、是否全部收回 complete（true / false）和空置天数 idle。可选填同期限仅持有的净回款 holdCash。未卖出也要记录实际到账额，没跟踪的留 null。</p>
 <p>同平台组合、策略、期限、决策状态与相对跌幅分组。缺失和未到期数据仅报数量。未变现实物不计入现金，负值可能代表现金缺口。</p>
 <input type="file" id="results" accept=".json" aria-label="上传复盘结果"><div id="reviewResults"></div>`)
 by('freeze').onclick=()=>download('CsYield-'+stamp+'.json',JSON.stringify(batch,null,2),'application/json')
 const box=by('reviewResults')
 by('results').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  try{
   if(file.size>32e6)throw Error('文件超过 32 MB')
   const stats=reviewBatch(JSON.parse(await file.text()),Date.now())
   box.innerHTML=stats.map(g=>{
    const [channel,k,n,status,relative]=g.name.split('/')
    return `<h3>${channel.split('').map(c=>sites[c]).join(' → ')} · ${routes[k]} · ${n} 天</h3>
    <p>${status} · ${relative} · 已知 ${g.n} 件 · 未到期或未知 ${g.open} 件</p>
    <div class="stats">${[['现金回报中位数',pct(g.median)],['未按期收回',pct(g.late)],['最差一成均值',pct(g.tail)],['空置天数中位数',fmt(g.idle,1)],['回款偏差中位数',money(g.bias)],['较仅持有中位数',money(g.vsHold)]].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`
   }).join('')
  }catch(err){box.textContent=err.message}
 }
}
