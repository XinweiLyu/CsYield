import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,schedule,evaluate,proceeds,terminal,profileStats,compare} from './decision.mjs'
import {compute} from './core.mjs'
const a={id:1,name:'测试 | 甲 (久经沙场)',yyyp_sell_price:1000,yyyp_buy_price:980,yyyp_lease_price:1.20,yyyp_long_lease_price:.9}
const at=Date.now()
const calc=(params={},h={},asset=a)=>{
 const s={plan:{...defaults,rentFee:5,...params},platform:'y'}
 return evaluate({...compute(asset,s),lCheck:{pass:true},sCheck:{pass:true}},s,{channel:'yyy',item:asset.name,checked:at,params:JSON.stringify(s.plan),...h},at)
}
const verified={ask:955,exitBid:980,depth:1,low:.2,high:.36,wear:.36,permitted:true,confirmed:true,spec:true,terms:true,fixedTerm:true,deposit:1000,long:1,longCount:9}
test('five cash paths match the 90 day examples',()=>{
 const x=calc()
 assert.deepEqual(x.options.map(k=>k.base.elapsed),[86,55,73,96,85,14])
 assert.deepEqual(x.options.map(k=>k.base.paid),[32,30,38,60,60,0])
 assert.equal(x.options[3].cash,null)
 assert.equal(x.options[3].status,'超期')
 assert.equal(x.options[4].downCash,null)
 assert.equal(x.options[4].profit,11.70)
 assert.equal(x.options[1].profit,-13.95)
 assert.ok(x.stress.elapsed<=90)
})
test('actual receipt, grace and renewal windows',()=>{
 assert.equal(schedule('short',{...defaults,shipping:2,grace:12}).elapsed,90)
 assert.equal(calc({maxDays:45,strategy:'renew'}).status,'禁止')
 assert.equal(calc({minDays:1,shortDays:6,strategy:'short'}).status,'禁止')
 assert.equal(calc({threshold:40,strategy:'long'}).status,'禁止')
 assert.equal(calc({rental:'b',minDays:1,shortDays:7,strategy:'short'}).status,'禁止')
})
test('different evidence is required per venue, depth and float',()=>{
 const p={strategy:'long',shock:5}
 assert.equal(calc(p,verified).status,'条件达标')
 for(const edit of [{depth:0},{low:.37},{high:.33},{blocked:true},{status:'dispute'},{status:'committed'},{status:'sold'}])assert.equal(calc(p,{...verified,...edit}).status,'禁止')
 for(const edit of [{checked:0},{params:'expired'},{wear:.4,high:.45},{longCount:2},{terms:false},{permitted:false},{spec:false},{longP25:.42},{fixedTerm:false}])assert.equal(calc(p,{...verified,...edit}).status,'待核实',JSON.stringify(edit))
 assert.equal(calc({...p,rental:'b'},verified).status,'缺数据')
 assert.equal(calc({...p,rental:'b'},{...verified,blocked:true}).status,'禁止')
})
test('do not infer an executable bid or rental',()=>{
 assert.equal(calc({}, {},{...a,yyyp_buy_price:1100}).profit,undefined)
 assert.equal(calc({strategy:'long'}, {},{...a,yyyp_long_lease_price:null}).status,'缺数据')
})
test('locked items and outstanding leases use residual days and opportunity cost',()=>{
 const p={strategy:'long'}
 assert.equal(calc(p,{status:'locked',remaining:2.5}).days,50.5)
 const x=calc(p,{status:'active',remaining:10,pending:35,cost:750})
 assert.equal(x.days,65)
 assert.equal(x.profit,25.65)
 assert.equal(x.cash,1021.05)
 assert.equal(calc({strategy:'sell'},{status:'ready'}).profit,0)
})
test('BUFF fee round up and minimum withdrawal',()=>{
 assert.equal(proceeds(100,'b',defaults).net,96.5)
 assert.equal(proceeds(100.01,'b',defaults).fee,1.51)
 assert.equal(proceeds(10,'b',defaults).limited,true)
 const r=calc({exit:'b',strategy:'sell'},{},{...a,buff_buy_price:5,buff_sell_price:6})
 assert.equal(r.cash,null)
})
test('mutually exclusive endpoints and cap',()=>{
 assert.equal(terminal('b','buff',{deposit:1000,paid:4}),989)
 assert.equal(terminal('y','deposit',{deposit:1600,mark:1000,fee:5,paid:0}),1330)
 assert.equal(terminal('y','cash',{mark:2000,cap:1250,paid:0}),1250)
 assert.equal(terminal('y','disputed',{}),null)
})
test('snapshot sensitivity, exit limits and latest day',()=>{
 const asset={...a,yyyp_sell_price:762,yyyp_buy_price:745,yyyp_long_lease_price:.5}
 const x=calc({strategy:'long',longDays:69,maxDays:69,longWait:0},{},asset)
 assert.equal(x.days,90);assert.equal(x.need,68)
 assert.equal(calc({strategy:'long'},{exitBid:735},asset).need,88)
 assert.ok(x.maxPrice*1.02<=x.cash)
})
test('order statistics count only settled new rentals known at cutoff',()=>{
 const x={date:'2026-12-01',term:'long',status:'settled',days:30,gross:45}
 const a=profileStats([x,{...x,renewal:true},{...x,date:'2026-12-15'},{...x,status:'cancelled'},{...x,gross:33}], '2026-12-03',7)
 assert.equal(a.long.count,2);assert.equal(a.short.median,null);assert.equal(a.long.mean,1.3)
})
test('comparables exclude different versions and the item itself',()=>{
 const list=compare(['测试 | 甲 (久经沙场)','测试 | 乙 (久经沙场)','测试 | 甲 (略有磨损)','测试（StatTrak™） | 甲 (略有磨损)','其他 | 甲 (崭新出厂)'].map((name,id)=>calc({}, {},{...a,id,name})))
 assert.deepEqual(list[0].peers.map(x=>x.length),[1,1,1])
})
import {reviewBatch} from './decision.mjs'
test('expired rows with no known cash and immature cohorts cannot leak into results',()=>{
 const row={time:0,id:1,channel:'yyy',kind:'short',state:'待核实',capital:1000,horizon:90,relative:-4,estimate:1010,actual:{cash:950,complete:false,idle:6}}
 const day=86400000
 const [x]=reviewBatch([row,{...row,id:2,actual:null},{...row,id:3,time:day*10}],day*90)
 assert.equal(x.n,1);assert.equal(x.open,2);assert.equal(x.median,-5);assert.equal(x.late,100);assert.equal(x.bias,-60)
 assert.throws(()=>reviewBatch([row,row],day*90))
})

test('VIP modeled handoffs preserve original purchase, final protection, renewals and fallback stress',()=>{
 const p={...defaults,rentFee:5,handoff:'vip',handoffPct:100,memberFee:2}
 assert.equal(schedule('short',p).elapsed,65)
 assert.equal(schedule('long',p).elapsed,55)
 assert.equal(schedule('two',p).elapsed,89)
 assert.equal(schedule('two',p,{},true).elapsed,schedule('two',defaults,{},true).elapsed)
 assert.equal(schedule('short',{...p,rental:'b'}).elapsed,86)
 assert.equal(schedule('short',{...p,handoffPct:0}).elapsed,86)
 assert.equal(schedule('short',{...p,handoffPct:50}).elapsed,75.5)
 assert.equal(schedule('renew',p).elapsed,85)
 assert.equal(schedule('sell',p).elapsed,14)
 const m=calc({...p,strategy:'long'})
 assert.equal(m.membership,3.62)
 assert.equal(m.profit,-17.57)
})
test('strategy estimates remain available without daily counts',()=>{
 const s={plan:{...defaults,strategy:'long',shock:5},platform:'y'}
 const x=evaluate(compute(a,s),s,{channel:'yyy',item:a.name,checked:at,params:JSON.stringify(s.plan),...verified},at)
 assert.ok(x.annual>0)
 assert.equal(x.status,'条件达标')
 const y=evaluate({...compute(a,s),lCheck:{pass:true},sCheck:{pass:false}},s,{},at)
 assert.ok(y.options.find(k=>k.kind==='mixed').annual>0)
 assert.ok(y.annual>0)
})
