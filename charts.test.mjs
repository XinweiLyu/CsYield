import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chartStore,parseChart,chartRequest} from './charts.mjs'
import {tradeSignals,quoteTime,captureProof,previousAsks,trendKeys,snapshotValue} from './trends.mjs'
import {makeServer} from './server.mjs'
import {ApiError} from './market.mjs'

const row={id:123,price:80,bid:84,b:100,y:80,a:{stamp:'2024-04-10 12:00'}}
const date=quoteTime(row.a.stamp),day=86400000
const q={id:123,key:'sell_price',platform:2}
const example={data:{timestamp:[date-day,date],main_data:[100,80]}}
test('different denominators and signs for discounts, crossed books and fees',()=>{
 const a=tradeSignals(row,'y',81.04)
 assert.deepEqual([a.bidDiff,a.bidEdge,a.otherDiscount,a.afterFees],[4,5,20,1.04])
 assert.equal(a.lastDeal,null);assert.equal(a.weekDiscount,null)
 const b=tradeSignals({...row,price:100},'b',null)
 assert.equal(b.bidEdge,-16);assert.equal(b.otherDiscount,-25);assert.equal(b.afterFees,null)
 assert.equal(tradeSignals({...row,price:null},'y',99).bidEdge,null)
})
test('three observed points, previous natural day and 7-day median exclude future and sparse observations',()=>{
 const history=[[-8,7],[-5,100],[-4,110],[-2,700],[-1,120],[-.8,130],[-.2,99],[0,1],[1,1]].map(([n,v])=>[date+n*day,v])
 const b=previousAsks(history,row.a.stamp)
 assert.deepEqual(b,{recentAsk:120,prevAsk:130,weekAsk:120,weekCount:4})
 assert.equal(previousAsks(history.slice(2),row.a.stamp).weekAsk,null)
 assert.equal(previousAsks(history.slice(-4),row.a.stamp).recentAsk,null)
 assert.equal(previousAsks(history.slice(-3),row.a.stamp).prevAsk,null)
 assert.equal(tradeSignals(row,'y',81,b).recentDiscount,33.33)
})
test('order book and actual transaction require valid same-snapshot evidence',()=>{
 const p=captureProof(row,'80,100,980','125','2024-04-10T10:00')
 const z=tradeSignals(row,'y',80,{},p)
 assert.deepEqual([z.nextDiscount,z.bookDiscount,z.dealDiscount],[0,20,36])
 assert.equal(tradeSignals({...row,a:{stamp:'2024-04-10 12:01'}},'y',80,{},p).lastDeal,null)
 assert.equal(tradeSignals({...row,price:81},'y',80,{},p).nextAsk,null)
 assert.throws(()=>captureProof(row,'95 80 90','',''))
 assert.throws(()=>captureProof(row,'','95','2024-04-10T12:01'))
 assert.throws(()=>captureProof(row,'','98','2024-02-30T01:01'))
 assert.equal(captureProof(row,'','',''),null)
})
test('restricted graph request, complete metric set and correct per-site keys',()=>{
 assert.equal(Object.keys(trendKeys).length,11)
 for(const [key,definition] of Object.entries(trendKeys)){
  const platform=definition[4]||1
  const {body}=chartRequest({...q,key,platform})
  assert.deepEqual(body,{key,good_id:'123',period:'1095',style:'all_style',platform})
 }
 for(const bad of [{key:'constructor'},{key:'__proto__'},{platform:'2'},{id:-2},{key:'transfer_price',platform:1},{key:'turnover_number'}])
  assert.throws(()=>chartRequest({...q,...bad}),{status:400})
 assert.equal(snapshotValue({yyyp_sell_price:90,buff_sell_price:2},'sell_price',1),2)
})
test('sort timestamps, reject ambiguous pairs, keep zero volume, drop invalid price and missing data',()=>{
 const data={timestamp:[date,(date-day)/1000,date+day,date-2*day],main_data:['20','0',null,6]}
 assert.deepEqual(parseChart(data,'sell_price'),[[date-2*day,6],[date,20]])
 assert.equal(parseChart(data,'turnover_number')[1][1],0)
 assert.throws(()=>parseChart({...data,main_data:[2]},'buy_num'),{status:502})
})
test('cache coalesces calls and keeps last good data and first/last local snapshots through whitelist failure',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'skindesk-history-'))
 t.after(()=>rmSync(dir,{force:true,recursive:true}))
 let calls=0
 const api=chartStore(async()=>{calls++;return example},dir)
 await Promise.all([api.get(q),api.get(q)])
 assert.equal((await api.get(q)).cached,true);assert.equal(calls,1)
 api.remember([10,11,12].map(hour=>({id:123,stamp:'2024-04-10 '+hour+':00',yyyp_sell_price:hour,buff_sell_price:5})))
 const offline=chartStore(async()=>{throw new ApiError(401,'白名单不匹配')},dir)
 const x=await offline.get({...q,refresh:true})
 assert.equal(x.status,401);assert.equal(x.cached,true);assert.equal(x.points.length,2)
 assert.deepEqual(x.local.map(p=>p[1]),[10,12])
 const buff=await offline.get({...q,platform:1})
 assert.deepEqual(buff.points,[]);assert.deepEqual(buff.local.map(p=>p[1]),[5,5])
})
test('local chart endpoint validates origin and never relays credentials or arbitrary response fields',async t=>{
 const server=makeServer('server-only',{dir:null,interval:0,remote:async(url,opts)=>{
  assert.equal(url,'https://api.csqaq.com/api/v1/info/chart')
  assert.equal(opts.headers.ApiToken,'server-only')
  return Response.json({code:200,...example,extra:'server-only'})
 }})
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 t.after(()=>server.close())
 const home='http://127.0.0.1:'+server.address().port
 const post=(data,origin=home)=>fetch(home+'/chart',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)})
 assert.equal((await post(q,'http://external.test')).status,403)
 assert.equal((await post({...q,key:'other'})).status,400)
 const r=await (await post(q)).json()
 assert.equal(r.points.length,2)
 assert.ok(!JSON.stringify(r).includes('server-only'))
})

import {parseTradeCsv,historyColumns,proofColumns} from './trends.mjs'
test('CSV import validates platform, time and same-snapshot offer and keeps zero Steam trades',()=>{
 const items=[{id:123,stamp:'2024-04-10 12:00',yyyp_sell_price:80}]
 const csv=text=>parseTradeCsv(historyColumns.join(',')+'\n'+text,items)
 const x=csv('123,Steam,2024-04-09 12:00,日成交量,0\n123,悠悠,2024-04-09 12:00,出售价,100')
 assert.equal(x.result['123-3-turnover_number'][0][1],0)
 assert.equal(x.result['123-2-sell_price'][0][1],100)
 assert.throws(()=>csv('123,BUFF,2024-04-09 12:00,日成交量,0'))
 assert.throws(()=>csv('123,悠悠,2024-04-09 12:00,短租租金,0'))
 const line=proofColumns.join(',')+'\n123,悠悠有品,2024-04-10 12:00,80,90,100,150,95,2024-04-10 10:00'
 assert.equal(parseTradeCsv(line,items).result['123-y'].asks[1],100)
 assert.throws(()=>parseTradeCsv(line.replace(',80,',',81,'),items))
 assert.throws(()=>parseTradeCsv(line.replace('12:00','12:02'),items))
})

import {dailyComparison} from './trends.mjs'
test('overlay aligns Beijing calendar days, picks latest and preserves holes',()=>{
 const t=quoteTime('2026-12-10 23:59'),d=86400000
 const data=dailyComparison([['sell_price',[[t,70],[t+60000,85],[t+d,90],[t+3*d,91]]],['lease_annual',[[t+2*d,17]]],['long_lease_annual',[]]],3)
 assert.equal(data.dates.length,3)
 assert.deepEqual(data.series[0].byDay.get(data.dates[0]),[t+d,90])
 assert.equal(data.series[0].byDay.has(data.dates[1]),false)
 assert.equal(data.series[1].byDay.get(data.dates[1])[1],17)
 assert.equal(data.series[2].byDay.size,0)
 assert.deepEqual(dailyComparison([],30).dates,[])
})
