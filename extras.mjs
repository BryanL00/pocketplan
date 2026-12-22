import {amount,validDate,validBackup} from './math.mjs'
const id=s=>typeof s==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(s)
const name=s=>typeof s==='string'&&s.trim()&&s.length<=50
const price=n=>Number.isSafeInteger(n)&&n>=0&&n<=99999999999
export function validData(d){
  if(!validBackup(d)) return false
  for(const key of ['goals','bills','holdings']){
    const a=d[key]===undefined?[]:d[key]
    if(!Array.isArray(a)||a.length>2000 || a.some(x=>!x||!id(x.id)) || new Set(a.map(x=>x.id)).size!==a.length) return false
  }
  if(d.goals?.some(x=>!name(x.name)||!price(x.target)||!x.target||!price(x.initial)||!(x.due===''||validDate(x.due))))return false
  if(d.bills?.some(x=>!name(x.name)||!price(x.cost)||!x.cost||!validDate(x.start)||!['needs','wants'].includes(x.type)||!['Monthly','Weekly','Yearly'].includes(x.cycle)||typeof x.paused!=='boolean'))return false
  if(d.holdings?.some(x=>typeof x.symbol!=='string'||!/^[A-Z][A-Z0-9.-]{0,11}$/.test(x.symbol)||!(x.qty>0&&x.qty<=1000000&&typeof x.qty==='number')||![x.cost,x.quote,x.dividend].every(price)||!x.cost||x.cost>100000000||x.quote>100000000||!validDate(x.date)))return false
  const seen=new Set()
  for(const r of d.rows){
    if(r.goal!==undefined&&(!id(r.goal)||r.type!=='savings'))return false
    if(r.bill!==undefined){
      if(!id(r.bill)||!validDate(r.due)||!['needs','wants'].includes(r.type)||seen.has(r.bill+':'+r.due))return false
      seen.add(r.bill+':'+r.due)
    }
  }
  return true
}
export function normalize(d){
  // Keep only documented fields, including links on older transaction records.
  const fields=(arr,keys)=>(arr||[]).map(x=>Object.fromEntries(keys.split(' ').filter(k=>Object.hasOwn(x,k)).map(k=>[k,x[k]])))
  return {version:1,needs:d.needs,save:d.save,rows:fields(d.rows,'id type category value date note goal bill due'),
    goals:fields(d.goals,'id name target initial due'),bills:fields(d.bills,'id name cost start type cycle paused'),
    holdings:fields(d.holdings,'id symbol qty cost quote dividend date')}
}
const at=s=>Date.parse(s+'T00:00:00Z')
export function datesDue(b,month){
  const first=month+'-01'
  if(b.paused||month<b.start.slice(0,7))return []
  const last=new Date(at(first))
  last.setUTCMonth(last.getUTCMonth()+1,0)
  if(b.cycle==='Weekly'){
    const week=604800000,start=at(b.start)
    const out=[]
    for(let t=start+Math.max(0,Math.ceil((at(first)-start)/week))*week;t<=last.getTime();t+=week)out.push(new Date(t).toISOString().slice(0,10))
    return out
  }
  if(b.cycle==='Yearly'&&month.slice(5)!==b.start.slice(5,7))return []
  return [month+'-'+String(Math.min(last.getUTCDate(),Number(b.start.slice(-2)))).padStart(2,'0')]
}
export function payments(data,month){
  const paid=new Map(data.rows.filter(r=>r.bill).map(r=>[r.bill+':'+r.due,r]))
  return data.bills.flatMap(b=>datesDue(b,month).map(due=>({b,due,paid:paid.get(b.id+':'+due)}))).sort((x,y)=>x.due.localeCompare(y.due))
}
export const saved=(data,g)=>data.rows.reduce((n,r)=>n+(r.goal===g.id?r.value:0),g.initial)
export function performance(assets){
  let basis=0,market=0,dividends=0
  for(const a of assets){
    basis+=Math.round(a.qty*a.cost)
    market+=Math.round(a.qty*a.quote)
    dividends+=a.dividend
  }
  const gain=market+dividends-basis
  return {basis,market,dividends,gain,percent:basis?gain*100/basis:null}
}
export function readReceipt(text){
  const lines=text.split(/[\r\n]+/).map(s=>s.trim()).filter(Boolean)
  const candidates=[]
  let date='',merchant=''
  for(const [i,line] of lines.entries()){
    const match=line.match(/\b(\d{1,4})[-/. ](\d{1,2}|[a-z]{3,9})[-/. ](\d{2,4})\b/i)
    if(match&&!date){
      let [,day,m,year]=match
      if(day.length===4)[year,day]=[day,year]
      if(year.length===2)year='20'+year
      if(isNaN(+m))m=String(1+['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m.slice(0,3).toLowerCase()))
      const d=[year,m.padStart(2,'0'),day.padStart(2,'0')].join('-')
      if(validDate(d))date=d
    }
    const to=line.match(/^(?:paid to|transfer(?:red)? to|merchant|recipient(?: name)?|payee|to|penerima)\s*[:\-]?\s+(.+)/i)
    if(to)merchant=to[1]
    if(/balance|baki|cash tendered|change|sub.?total|fees?|tax|sst|discount|service charge/i.test(line))continue
    for(const m of line.matchAll(/(?:^|[^\d.])(RM|MYR)?\s*([0-9]{1,3}(?:,\d{3})+|\d+)[.,](\d{2})(?![\d.])/gi)){
      const value=amount(m[2].replaceAll(',','')+'.'+m[3])
      const keyword=/grand total|total|amaun|jumlah|amount|paid/i
      const score=(keyword.test(line)?8:keyword.test(lines[i-1]||'')?4:0)+(m[1]?2:0)
      if(value)candidates.push({score,value})
    }
  }
  const best=candidates.sort((a,b)=>b.score-a.score||b.value-a.value)[0]
  if(!merchant && /^[a-z][a-z &'.-]{2,45}$/i.test(lines[0]||'')&&!/bank|payment|receipt|transfer|successful|transaction|duitnow/i.test(lines[0]))merchant=lines[0]
  if(/\d{5}|@|account|reference/i.test(merchant))merchant=''
  return {date,value:best?.value||0,merchant:merchant.slice(0,60)}
}
