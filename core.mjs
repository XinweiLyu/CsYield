const round=n=>Math.round(n*100)/100
const num=n=>n==null||String(n).trim()===''||!Number.isFinite(+n)?null:+n
const positive=n=>num(n)>0?+n:null
export function compute(a,s){
 const y=positive(a.yyyp_sell_price),b=positive(a.buff_sell_price)
 const prefix=s.platform==='b'?'buff':'yyyp'
 const ask=s.platform==='b'?b:y,bid=positive(a[prefix+'_buy_price'])
 const sell=num(a[prefix+'_sell_num']),buy=num(a[prefix+'_buy_num'])
 const short=positive(a.yyyp_lease_price),long=positive(a.yyyp_long_lease_price)
 const rent=s.term==='long'?long:short
 const income=s.plan||rent==null?null:rent*s.days*(1-s.fee/100)
 return {a,id:a.id,name:a.name,y,b,price:ask,bid,sell,buy,short,long,rent,
  net:income==null?null:round(income),orders:rent&&s.duration>0?round(s.days/s.duration):null,
  annual:ask&&income!=null?round(100*income/ask):null,
  spread:ask&&bid&&bid<=ask?round(100*(ask-bid)/ask):null,
  depth:sell>0&&buy!=null?round(100*buy/sell):null,stock:positive(a.statistic),
  change:num(a.sell_price_rate_7),month:num(a.sell_price_rate_30),day:num(a.sell_price_rate_1),
  volume:num(a.turnover_number),lease:num(a.yyyp_lease_num),
  wear:a.exterior_localized_name||a.name.match(/崭新出厂|略有磨损|久经沙场|破损不堪|战痕累累/)?.[0]||'其他',
  type:a.type_localized_name||'其他'}
}
export function matches(row,ranges){
 return Object.entries(ranges).every(([key,[lo,hi]])=>{
  const v=row[key]
  return (lo===''||v!=null&&v>=+lo)&&(hi===''||v!=null&&v<=+hi)
 })
}
export function unpack(x){
 if(x?.code!=null&&+x.code!==200)throw Error('CSQAQ 返回 '+x.code)
 const d=x?.data??x
 const arr=Array.isArray(d)?d:Array.isArray(d?.data)?d.data:[d?.goods_info??d]
 if(!arr.length||arr.length>3000)throw Error('每次请导入 1 至 3000 条记录')
 for(const r of arr){
  if(!Number.isSafeInteger(+r?.id)||+r.id<=0||typeof r.name!=='string'||!r.name.trim()||r.name.length>250)throw Error('需要有效的 CSQAQ id 和 name')
  if(!('buff_sell_price' in r||'yyyp_sell_price' in r))throw Error('缺少平台售价字段')
  for(const k of Object.keys(r)){
   if(/^yyyp_(transfer_price|lease_annual|long_lease_annual)$|^(buff|yyyp)_(sell|buy|lease|long_lease)_(price|num)$|^(statistic|turnover_number|sell_price_rate_\d+)$/.test(k)&&r[k]!=null){
    if(!['string','number'].includes(typeof r[k])||num(r[k])==null||(!k.startsWith('sell_price_rate')&&+r[k]<0))throw Error('数值无效 '+k)
   }
  }
 }
 return arr
}
export function fromPage(str,id){
 const s=str.replace(/\r/g,'').replaceAll(',','')
 const m=s.match(/([^\n]+)\s+属性：([^\n]+)/)
 const n=re=>num(s.match(re)?.[1])
 const p={id:+id,name:m?.[1]?.trim(),type_localized_name:m?.[2].trim().split(/\s+/).at(-1),
  stamp:s.match(/更新时间：\s*(\d{4}-\d\d-\d\d \d\d:\d\d)/)?.[1],statistic:n(/存世量：\s*(\d+)/),
  yyyp_lease_price:n(/短租价格：\s*[￥¥]([\d.]+)/),yyyp_long_lease_price:n(/长租价格：\s*[￥¥]([\d.]+)/),
  yyyp_transfer_price:n(/过户底价：\s*[￥¥]([\d.]+)/),yyyp_lease_annual:n(/短租年收益：\s*([\d.]+)/),yyyp_long_lease_annual:n(/长租年收益：\s*([\d.]+)/),
  yyyp_lease_num:n(/在租数量：\s*(\d+)/),turnover_number:n(/Steam日成交量：\s*(\d+)/),
  sell_price_rate_1:n(/今日\s*[￥¥][-+.\d]+（([-+.\d]+)%/),sell_price_rate_7:n(/本周\s*[￥¥][-+.\d]+（([-+.\d]+)%/),
  sell_price_rate_30:n(/本月\s*[￥¥][-+.\d]+（([-+.\d]+)%/)}
 for(const [key,title] of [['buff','BUFF'],['yyyp','悠悠有品']]){
  const result=s.split(title+'\n').at(-1).match(/^\s*在售价:\s*([\d.]+).*?求购价:\s*([\d.]+).*?在售数:\s*(\d+).*?求购数:\s*(\d+)/s)
  if(!result||!s.includes(title+'\n')||!p.stamp)throw Error('请复制完整详情，包括更新时间和两平台报价')
  ;['sell_price','buy_price','sell_num','buy_num'].forEach((field,i)=>p[key+'_'+field]=num(result[i+1]))
 }
 return unpack([p])[0]
}
export function cell(v){
 let s=String(v??'')
 if(typeof v==='string'&&/^\s*[=+@-]/.test(s))s="'"+s
 return '"'+s.replaceAll('"','""')+'"'
}
export function hold(r,days,movement,exitFee){
 if(!r.price||days<1||movement<-100||exitFee>=100||exitFee<0)return null
 const income=(r.net??0)*days/365
 const sale=r.price*(1+movement/100)
 const balance=income+sale*(1-exitFee/100)-r.price
 return {sale:round(sale),balance:round(balance),rate:round(100*balance/r.price),breakEven:round(Math.max(0,(r.price-income)/(1-exitFee/100)))}
}
