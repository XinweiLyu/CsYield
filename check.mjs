import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const c=await import('./core.mjs').catch(()=>({}))
const asset={id:7452,name:'翠绿之网',yyyp_sell_price:7800,yyyp_buy_price:7490,yyyp_lease_price:3.57,yyyp_long_lease_price:3,yyyp_lease_num:22,yyyp_sell_num:340,yyyp_buy_num:42,statistic:5492,buff_sell_price:7916.99,buff_buy_price:7040,turnover_number:0}
const calc={days:260,fee:5,term:'long',platform:'y',duration:10}
test('net annual yield uses selected price, fee, rent, days and duration',()=>{
 const r=c.compute(asset,calc)
 assert.equal(r.net,741);assert.equal(r.annual,9.5);assert.equal(r.orders,26)
 assert.equal(r.spread,3.97);assert.equal(r.depth,12.35)
 assert.equal(c.compute(asset,{...calc,platform:'b',term:'short'}).net,881.79)
})
test('unknown quotes are missing, zero activity is known, crossed books have no spread',()=>{
 const r=c.compute({...asset,yyyp_sell_price:0},calc)
 assert.equal(r.annual,null);assert.equal(r.spread,null);assert.equal(r.volume,0)
 assert.equal(c.compute({...asset,yyyp_buy_price:7900},calc).spread,null)
 assert.equal(c.compute({...asset,yyyp_long_lease_price:0},calc).annual,null)
 assert.equal(c.compute(asset,{...calc,days:0}).annual,0)
})
test('range intersection includes equal boundary, excludes unknown values',()=>{
 const r=c.compute(asset,calc)
 assert.ok(c.matches(r,{annual:[9.5,''],price:['',7800],volume:[0,0]}))
 assert.ok(!c.matches(r,{annual:[10,'']}))
 assert.ok(!c.matches(r,{change:[0,'']}))
})
test('validate API envelope and retain zero transaction volume',()=>{
 assert.deepEqual(c.unpack({code:200,data:{goods_info:asset}}),[asset])
 assert.deepEqual(c.unpack({code:200,data:{data:[asset]}}),[asset])
 assert.throws(()=>c.unpack({code:401,data:null}),/401/)
 assert.throws(()=>c.unpack([{id:1,name:'test',yyyp_sell_price:'abc'}]))
})
test('read visible Chinese details without confusing another platform or alternative item',()=>{
 const a=c.fromPage(fs.readFileSync('fixture.txt','utf8'),7452)
 for(const [k,v] of Object.entries(asset)) if(k!=='name') assert.equal(a[k],v,k)
 assert.equal(a.sell_price_rate_7,19.75)
 assert.equal(a.stamp,'2026-12-13 00:19')
 assert.throws(()=>c.fromPage('登录',7452))
})
test('CSV protects user input, keeps signed numbers',()=>{
 assert.equal(c.cell('=2+3'),'"\'=2+3"');assert.equal(c.cell(-5),'"-5"')
})
test('hold scenario prorates rent, charges exit fee on sale and solves break-even price',()=>{
 const r=c.compute(asset,calc)
 const out=c.hold(r,365,-10,2)
 assert.equal(out.sale,7020)
 assert.equal(out.balance,-179.4)
 assert.equal(out.breakEven,7203.06)
 assert.equal(out.rate,-2.3)
 assert.equal(c.hold({...r,net:null},365,-10,2).balance,-920.4)
 assert.equal(c.hold({...r,price:null},365,-10,2),null)
})
test('sample excludes incomplete market records from spread and annual filters',()=>{
 const rows=c.unpack(JSON.parse(fs.readFileSync('sample.json','utf8'))).map(a=>c.compute(a,calc))
 assert.equal(rows.length,30)
 assert.equal(rows.filter(r=>r.annual!=null).length,29)
 assert.equal(rows.filter(r=>r.bid>r.price&&r.spread==null).length,6)
 assert.equal(rows.filter(r=>c.matches(r,{price:[500,10000],spread:['',3],stock:['',20000],annual:[6,'']})).length,4)
})
