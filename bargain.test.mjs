import {test} from 'node:test'
import assert from 'node:assert/strict'
import {evaluateBargain,fillRows,importFills,comparisonDefaults,fillColumns,summarizeFills} from './bargain.mjs'
import {defaults,proceeds} from './decision.mjs'
import {quoteTime} from './trends.mjs'
import {chartStore} from './charts.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const stamp='2026-12-13 12:00',now=quoteTime(stamp)
const a={stamp,id:1,yyyp_sell_num:12,buff_sell_num:24}
const src={price:100,y:100,b:115,bid:98,buy:12,sell:20,weekAsk:108,prevAsk:108,a}
const check=(attrs={},settings={},samples=[],proof=null,fees={})=>evaluateBargain({...src,...attrs},'y',{...defaults,...fees},{...comparisonDefaults,...settings},samples,proof,now)
test('two independent quotes and capped exit loss allow a comparison, never infer trades',()=>{
 const x=check()
 assert.equal(x.saleCount,0);assert.equal(x.saleMean,null);assert.equal(x.saleDiscount,null)
 assert.equal(x.verdict,'pass');assert.equal(x.ref,108)
 assert.equal(x.exitCash,96.04);assert.equal(x.exitAmount,3.96);assert.equal(x.limitAsk,102.17)
 assert.equal(check({weekAsk:null}).verdict,'thin')
 assert.equal(check({weekAsk:null}).limitAsk,null)
 assert.equal(check({nextAsk:100,bookMedian:120}).verdict,'watch')
 assert.equal(check({nextAsk:100,bookMedian:120}).limitAsk,97)
 assert.equal(check({},{discount:10}).limitAsk,97.2)
 assert.equal(check({},{maxLoss:3}).verdict,'wide')
 assert.equal(check({},{},[],null,{buyCost:3}).verdict,'wide')
})
test('never rank crossed, thin, stale, sliding or absent bids as actionable',()=>{
 for(const [attr,verdict] of [[{price:null},'missing'],[{bid:155},'cross'],[{bid:61},'wide'],[{buy:0},'missing'],[{sell:0},'missing'],[{bid:null},'missing'],[{prevAsk:97},'slide'],[{a:{...a,stamp:'2026-12-13 10:55'}},'stale']]){
  const x=check(attr)
  assert.equal(x.verdict,verdict);if(verdict!=='wide')assert.equal(x.limitAsk,null)
 }
 assert.equal(check({bid:155}).exitLoss,null)
 const reverse=evaluateBargain({...src,price:115,bid:112},'b',defaults,comparisonDefaults,[],null,now)
 assert.equal(reverse.venueDelta,-15)
 assert.equal(reverse.exitCash,proceeds(112,'b',defaults).net)
})
test('one-off trade, duplicate and older data do not inflate sample size or pricing',()=>{
 const fills=fillRows('2026-12-13 09:00,103\n2026-12-12 12:00,104\n2026-12-11 10:00,950\n2026-12-06 11:59,50',now)
 const record={stamp,ask:100,asks:[],last:103,when:'2026-12-13T09:00'}
 const x=check({weekAsk:null},{},fills,record)
 assert.equal(x.saleCount,3);assert.equal(x.saleMean,385.67);assert.equal(x.saleMedian,104)
 assert.equal(x.lastDeal,103);assert.equal(x.ref,104);assert.equal(x.venueDelta,15)
 assert.equal(check({},{days:30},fills).saleCount,4)
 assert.equal(check({weekAsk:null},{},fills.slice(0,2)).verdict,'thin')
 assert.equal(check({}, {},[],{...record,stamp:'2026-12-13 10:00'}).saleCount,0)
 assert.equal(summarizeFills([[now+1000,25]],now,7,null).saleCount,0)
 assert.throws(()=>fillRows('2026-12-13 13:00,220',now))
 assert.throws(()=>fillRows('2026-12-12 09:20,0',now))
})
test('trade import deduplicates per ID and platform, validates date and rejects ambiguous updates',()=>{
 const input=fillColumns.join(',')+'\n1,悠悠,2026-12-13 09:00,103,x\n1,BUFF,2026-12-13 09:00,107,x'
 const {added,next}=importFills(input,[a],{},now)
 assert.equal(added,2);assert.equal(next['1-b'][0][1],107);assert.equal(next['1-y'][0][1],103)
 assert.equal(importFills(input,[a],next,now).added,0)
 for(const bad of [input.replace('103','11'),input.replace('悠悠','Steam'),input.replace('09:00','15:01')])assert.throws(()=>importFills(bad,[a],next,now))
})
test('cached comparisons load only local ask series and cannot trigger remote requests',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'cs2-asks-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 let calls=0
 const store=chartStore(async()=>{calls++;return {data:{timestamp:[Date.now()-50*86400000,Date.now()],main_data:[321,100]}}},dir)
 await store.get({id:1,key:'sell_price',platform:2})
 await store.get({id:1,key:'buy_price',platform:2})
 const asks=await store.cachedAsks()
 assert.equal(calls,2);assert.equal(asks.length,1);assert.equal(asks[0][0],'1-2-sell_price')
 assert.equal(asks[0][2].length,1)
})

test('absent snapshot stays unverified, blank fills are rejected before import',()=>{
 assert.equal(evaluateBargain({...src,a:{id:1}},'y',defaults,comparisonDefaults).verdict,'stale')
 assert.throws(()=>importFills(fillColumns.join(',')+'\n1,悠悠,',[a],{},now),/请填成交时间和金额/)
})
