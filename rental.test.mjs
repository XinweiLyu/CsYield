import test from 'node:test'
import assert from 'node:assert/strict'
import {readRentals,windowStats,rentalMetrics,dateNumber,dayName,wearIndex,verifyOrders,handoffGap} from './rental.mjs'
import {defaults} from './decision.mjs'
const end='2026-12-12',from='2026-11-13'
const parse=(s,mode='daily')=>readRentals(s,new Set([1]),'y',mode,from,end).byId[1]
test('rolling windows include the end date and keep both tiers separate',()=>{
 const d=parse('1,a,2026-11-13,long,30,25,settled\n1,b,2026-12-10,short,8,3,settled\n1,c,2026-12-12,long,20,10,active','orders')
 assert.equal(windowStats(d,end,'both',30).count,3)
 assert.equal(windowStats(d,end,'both',7).count,2)
 assert.equal(windowStats(d,end,'short',7).gross,3)
 assert.equal(windowStats(d,end,'both',1).count,1)
 assert.equal(windowStats(d,end,'both',30).gross,38)
})
test('exclude renewals, cancellations and duplicate orders',()=>{
 const text='1,a,2026-12-12,short,8,11,renewal\n1,b,2026-12-08,long,20,12,cancelled'
 assert.equal(windowStats(parse(text,'orders'),end,'both',30).count,0)
 assert.throws(()=>parse(text+'\n'+text,'orders'),/重复/)
})
test('missing periods and missing contract prices cannot become zeros',()=>{
 const d=parse('id,date,shortCount,longCount\n1,2026-12-12,0,2')
 assert.equal(windowStats(d,end,'short',1).count,0)
 assert.equal(windowStats(d,end,'both',1).gross,null)
 assert.equal(windowStats(d,end,'both',7).count,null)
 assert.equal(windowStats(d,end,'both',7).covered,1)
 const e=parse('1\t2026-12-12\t\t3')
 assert.equal(windowStats(e,end,'long',1).count,3)
 assert.equal(windowStats(e,end,'both',1).count,null)
})
test('date and ID validation',()=>{
 assert.throws(()=>parse('1,2026-02-29,0,3'))
 assert.throws(()=>parse('2,2026-12-12,0,0'))
 assert.throws(()=>parse('1,2026-12-12,0,0\n1,2026-12-12,2,3'))
 assert.equal(dayName(dateNumber(end)-29),from)
})
test('estimate both terms without orders and keep volume unknown',()=>{
 const x=rentalMetrics({price:762,short:.64,long:.5},{plan:{...defaults,rentFee:5}},undefined,end)
 assert.equal(x.sNet,4.86);assert.equal(x.lNet,14.25)
 assert.equal(x.sRate,12.93);assert.equal(x.lRate,16.65);assert.equal(x.sProof,'未核验')
 assert.equal(x.volume1,null);assert.equal(x.sCycle,18);assert.equal(x.lCycle,41)
})

const rentRow={price:1000,short:2,long:1,lease:1000}
const daily=(s,l,n=7)=>Object.fromEntries(Array.from({length:n},(_,i)=>[dateNumber(end)-i,[s,l,null,null]]))
const settings=(changes={})=>({verifyDays:7,market:'y',tier:'both',plan:{...defaults,shortWait:0,longWait:0,shortDays:10,longDays:22,rentFee:0,...changes}})
test('a 10-order day affects verification but not annualization',()=>{
 const input=daily(200,11)
 input[dateNumber(end)-1][0]=10
 const m=rentalMetrics(rentRow,settings(),input,end)
 assert.equal(m.sCheck.pass,false);assert.equal(m.sRate,42.94)
 assert.equal(m.sMinDaily,10)
 assert.equal(m.lMinDaily,11)
 assert.equal(m.lRate,27.69)
 assert.equal(m.lCycle,29)
 assert.equal(m.lFirstOrders,12)
 assert.equal(m.lFirstNet,264)
 assert.ok(verifyOrders(input,end,'short',1,10).pass)
 assert.ok(!verifyOrders(input,end,'short',30,10).pass)
 input[dateNumber(end)-1][0]=11
 assert.equal(rentalMetrics(rentRow,settings(),input,end).sRate,42.94)
 delete input[dateNumber(end)-2]
 const incomplete=rentalMetrics(rentRow,settings(),input,end)
 assert.equal(incomplete.sRate,42.94)
 assert.equal(incomplete.lRate,27.69)
 assert.equal(incomplete.sMinDaily,null)
})
test('do not pool terms, cross venues or qualify using demo volumes',()=>{
 const m=rentalMetrics(rentRow,settings(),daily(7,9),end)
 assert.equal(m.volume1,16)
 assert.equal(m.sRate,42.94);assert.equal(m.lRate,27.69);assert.equal(m.sCheck.pass,false)
 assert.equal(rentalMetrics(rentRow,{...settings(),market:'b'},daily(11,22),end).sCheck.pass,false)
 assert.equal(rentalMetrics(rentRow,settings(),daily(100,100),end,null).sCheck.pass,false)
 assert.equal(rentalMetrics(rentRow,settings(),daily(1,1),end,daily(1,11)).lRate,27.69)
 assert.equal(rentalMetrics(rentRow,settings({longDays:14}),daily(11,11),end).lRate,null)
})
test('wear reference uses independent terms and never mixes editions or finishes',()=>{
 const make=(wear,short,long=1,edition='普通',paint='漆')=>({type:'手套',edition,name:'款式 | '+paint+' ('+wear+')',wear,short,long,price:1000})
 const r=make('崭新出厂',50,.8),f=make('久经沙场',1.1),w=make('略有磨损',1.9),low=make('破损不堪',.6)
 wearIndex([r,f,w,low,make('久经沙场',.05,.05,'计数'),make('久经沙场',.03,.03,'普通','其他')])
 const result=rentalMetrics(r,settings(),daily(11,11),end)
 assert.equal(result.sRef,1.1)
 assert.equal(result.sNet,11)
 assert.equal(result.lRef,.8)
 assert.ok(result.sBasis.adjusted)
 assert.equal(result.sBasis.peers,3)
 assert.equal(rentalMetrics({...r,short:null},settings(),daily(11,11),end).sRate,null)
 assert.equal(rentalMetrics(low,settings(),daily(11,11),end).sRef,.6)
 assert.ok(rentalMetrics(f,settings(),null,end).sRate>0)
})
test('same-duration confirmed rental median guards against a high posted rent',()=>{
 const orders=Array.from({length:12},(_,i)=>[1,'abc'+i,end,'long',i===11?30:22,i===10?999:11,'settled'].join(',')).join('\n')
 const proof=parse(orders,'orders')
 const data=rentalMetrics(rentRow,{...settings(),verifyDays:1},proof,end)
 assert.equal(data.lCheck.count,11);assert.equal(data.lCheck.actual,.5)
 assert.equal(data.lNet,11)
 const other=rentalMetrics(rentRow,{...settings({longDays:30}),verifyDays:1},proof,end)
 assert.equal(other.lCheck.actual,null)
 assert.equal(other.lNet,30)
})
test('0 CD removes the re-rental gap only, preserves the initial protection, waiting and membership costs',()=>{
 const f=changes=>rentalMetrics(rentRow,settings({handoff:'vip',...changes}),daily(11,11),end)
 assert.equal(f({}).lCycle,22)
 assert.equal(f({}).lRate,36.5)
 assert.equal(f({}).lFirstOrders,16)
 assert.equal(f({longDays:30}).lFirstOrders,11)
 assert.equal(f({handoffPct:0}).lRate,27.69)
 assert.equal(handoffGap({handoff:'vip',handoffPct:80}),1.4)
 assert.equal(f({handoffPct:80,longWait:3,grace:12}).lCycle,26.9)
 assert.equal(f({memberFee:2}).lRate,34.1)
 assert.equal(f({memberFee:2}).lFirstNet,328)
 assert.equal(f({memberFee:2}).lNet,20.55)
 assert.equal(f({memberFee:40}).lRate,-11.5)
 assert.equal(f({longDays:30,withdraw:1,rentFee:5}).lNet,28.21)
 assert.equal(f({shipping:7,settle:21,sellWait:9}).lRate,36.5)
})


import {compareHandoffs} from './rental.mjs'
test('90 days starts with buy protection, charges the per-piece member fee and never counts an unfinished contract',()=>{
 const p=settings({memberFee:2}).plan
 const m=compareHandoffs({lRef:1},p,'long')
 assert.deepEqual(m,{normal:3,vip:3,cost:5.92,base:66,member:60.08,delta:-5.92,breakEven:0})
 const s=compareHandoffs({sRef:1},p,'short')
 assert.equal(s.normal,5);assert.equal(s.vip,8);assert.equal(s.delta,24.08)
 const late=compareHandoffs({lRef:1},{...p,shipping:4},'long')
 assert.equal(late.normal,2);assert.equal(late.vip,3)
 assert.equal(compareHandoffs({lRef:null},p,'long'),null)
})
test('a prefilled empty template row is unknown and cannot overwrite evidence',()=>{
 const result=parse('1,2026-12-10,,,,\n1,2026-12-11,0,0,,\n1,2026-12-12,11,12,,')
 assert.equal(result[dateNumber('2026-12-10')],undefined)
 assert.equal(result[dateNumber('2026-12-11')][0],0)
 assert.throws(()=>parse('1,2026-12-10,,,,'),/没有可导入/)
})


import {rentWindow} from './rental.mjs'
test('rental detail uses full contracts, fresh purchase protection, same charges and terms as ranking',()=>{
 const row={price:1227.99,short:1.74,long:1.74}
 for(const plan of [defaults,{...defaults,handoff:'vip',memberFee:3,handoffPct:77,shipping:1,grace:4,buyCost:20}]){
  const r={...row,...rentalMetrics(row,{plan,verifyDays:7},null,end)}
  for(const [t,k] of [['short','s'],['long','l']]){
   const a=rentWindow(r,plan,t,365)
   assert.equal(a.orders,r[k+'FirstOrders'])
   assert.equal(a.income,r[k+'FirstNet'])
   assert.equal(rentWindow(r,plan,t,30)?.orders,t==='short'?1:0)
   assert.ok(rentWindow(r,plan,t,90,true).income<a.income)
   assert.ok(rentWindow(r,plan,t,90,true).income<rentWindow(r,plan,t,90).income)
   assert.equal(rentWindow({...r,price:null},plan,t,90),null)
   assert.equal(rentWindow({...r,[k+'Ref']:null},plan,t,90),null)
  }
 }
})

import {selectedWears,sameFinish} from './rental.mjs'
test('wear filter supports earlier saved choices, multiple grades and distinct variants',()=>{
 assert.deepEqual(selectedWears('久经沙场'),['久经沙场'])
 assert.deepEqual(selectedWears(''),[])
 assert.deepEqual(selectedWears(['战痕累累','崭新出厂','战痕累累']),['崭新出厂','战痕累累'])
 const make=(id,wear,edition='普通')=>({id,wear,name:'M9 刺刀（★） | 自由之手 ('+wear+')',edition,type:'匕首'})
 const variants=[make(7319,'久经沙场'),make(7318,'崭新出厂'),make(7902,'久经沙场','计数')]
 wearIndex(variants)
 assert.deepEqual(sameFinish(variants[0]).map(x=>x.id),[7318,7319])
 assert.equal(sameFinish(variants[2]).length,1)
})

import {setTier,resolveUU,schedule,evaluate} from './decision.mjs'
import {quotaGap} from './rental.mjs'
test('UU reference rates, membership allocation, venue, and quota stay consistent',()=>{
 const base=setTier(defaults,'none','y')
 assert.equal(base.rentFee,20)
 assert.equal(resolveUU(base,'b').rentFee,25)
 const v1=setTier({...base,shareCount:10},'v1','y')
 assert.equal(v1.allowance,700)
 assert.equal(v1.rentFee,20)
 assert.equal(v1.handoffPct,80)
 const v2=setTier(v1,'v2','y')
 assert.equal(v2.allowance,4000)
 const v3=setTier(v2,'v3','y')
 assert.equal(v3.memberFee*12,999.8)
 assert.equal(v3.rentFee,10)
 assert.equal(resolveUU(v3,'b').rentFee,12.5)
 assert.equal(resolveUU({...v3,originMode:'manual',manualBase:16},'b').rentFee,8)
 assert.equal(resolveUU({...v3,originMode:'y'},'b').rentFee,10)
 assert.equal(v3.allowance,null)
 assert.equal(quotaGap(v3,8,3,20),1.4)
 assert.equal(quotaGap(v1,8,3,100),7)
 assert.equal(schedule('short',v1,{},false,{short:100}).elapsed,86)
 assert.equal(schedule('short',v3,{},false,{short:100}).elapsed,69.2)
 const zero=resolveUU({...v1,quota:0},'y')
 assert.equal(quotaGap(zero,8,3,1),7)
 assert.equal(schedule('short',zero,{},false,{short:1}).elapsed,86)
 assert.equal(schedule('short',{...v3,rental:'b'}).elapsed,86)
 assert.deepEqual([base,v1,v2,v3].map(t=>t.annualDues),[0,998,3998,9998])
 assert.equal(resolveUU({...defaults,rentFee:5},'y').rentFee,20)
 assert.equal(resolveUU({...defaults,rentFee:8},'y').rentFee,8)
})
test('V3 has separate rental fees and membership costs in comparisons and scenarios',()=>{
 const p=setTier({...defaults,shareCount:100},'v3','y')
 const r={...rentRow,...rentalMetrics(rentRow,{plan:p},null,end)}
 const cmp=compareHandoffs(r,p,'short')
 assert.equal(cmp.base,12.8*5)
 assert.equal(cmp.member,rentWindow(r,p,'short',90).income)
 assert.equal(rentWindow(r,p,'short',365).income,r.sFirstNet)
 const a={...r,a:{yyyp_buy_price:950},y:1000,name:'测试'}
 const result=evaluate(a,{platform:'y',plan:p})
 assert.equal(result.options.find(o=>o.kind==='sell').membership,0)
 assert.ok(result.options.find(o=>o.kind==='short').membership>0)
 const b=evaluate(a,{platform:'y',plan:{...p,rental:'b'}})
 assert.equal(b.options.find(o=>o.kind==='short').membership,0)
})

test('fee discount adds value even when no transfer succeeds',()=>{
 const p=resolveUU({...setTier(defaults,'v3','y'),handoffPct:0},'y')
 const v=compareHandoffs({sRef:2},p,'short')
 assert.equal(v.vip,v.normal)
 assert.equal(v.breakEven,2.70)
})
