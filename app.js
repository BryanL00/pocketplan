import icons from './icons.js'
import {amount, summary, scenario, validDate, validPlan, validBackup} from './math.mjs'
const $ = q=>document.querySelector(q)
const esc = s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const icon = (name,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${icons[name]}</svg>`
const action=(id,name,title)=>`<button class="icon" data-do="${id}" aria-label="${title}" title="${title}">${icon(name)}</button>`
const link=(url,t)=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${t} ${icon('external-link',14)}</a>`
const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const dateLabel=(s,opts)=>new Date(s+'T12:00').toLocaleDateString('en-GB',opts)
const monthName=m=>dateLabel(m+'-01',{month:'long',year:'numeric'})
const num=n=>n.toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2})
const usd=n=>'US$'+num(n)
const key='pocketplan-ledger-v1'
const fresh=()=>({version:1,rows:[],needs:50,save:30})
let data=fresh(), raw=null, demo=false, hidden=false, blocked=false
let month=today().slice(0,7), page='Overview', query='', filter='all'
let rows, totals
const rm=v=>hidden?'••••':(v<0?'−':'')+'RM '+num(Math.abs(v)/100)
const groups={needs:'Needs',wants:'Wants',savings:'Savings',income:'Income'}
const categories={
  needs:{Groceries:'shopping-cart',Housing:'house',Transport:'car',Bills:'zap',Health:'heart-pulse',Education:'graduation-cap',Debt:'landmark',Insurance:'shield-check'},
  wants:{Dining:'utensils',Shopping:'shopping-bag',Leisure:'gamepad-2',Travel:'plane',Coffee:'coffee',Gifts:'gift'},
  savings:{'Emergency fund':'shield-check',Investments:'trending-up',Deposit:'piggy-bank',Goal:'target'},
  income:{Salary:'briefcase-business',Freelance:'wallet',Bonus:'gift',Dividends:'chart-no-axes-combined',Interest:'landmark',Refund:'hand-coins'}
}
const sections={'Overview':'layout-dashboard','Activity':'arrow-left-right','Budget':'chart-pie','Invest':'trending-up'}
const dialog=$('dialog')
let timer
function toast(s){
  $('#toast').textContent=s
  clearTimeout(timer)
  timer=setTimeout(()=>$('#toast').textContent='',3300)
}
function load(){
  try {
    raw=localStorage.getItem(key)
    data=raw===null?fresh():JSON.parse(raw)
    if(!validBackup(data)) throw Error()
    blocked=false
  } catch {blocked=true; data=fresh()}
}
function commit(next) {
  if(!validBackup(next)) return fail('Check the entry. Up to 50,000 transactions are supported.')
  if(!demo) {
    try {
      if(blocked || raw!==localStorage.getItem(key)) return fail('Storage changed or is unavailable. Reload before editing.')
      const json=JSON.stringify(next)
      localStorage.setItem(key,json)
      raw=json
    } catch {return fail('Unable to save. Check device storage and browser permissions.')}
  }
  data=next
  return true
}
function fail(s){
  const e=$('#error')
  if(dialog.open && e) e.textContent=s
  else toast(s)
  return false
}
function shell() {
  $('header').innerHTML=`<div class="wrap"><button class="brand" data-do="Overview"><img src="logo.svg" alt="" width="36" height="36">PocketPlan</button>
    <nav aria-label="Main">${Object.entries(sections).map(([name,i],index)=>`${index===2?'<button class="mobile add" aria-label="Add record" data-do="add">'+icon('plus',26)+'</button>':''}<button data-do="${name}" ${page===name?'aria-current="page"':''}>${icon(i,19)}${name}</button>`).join('')}</nav>
    <div class="tools">${action('settings','settings','Settings and backup')}<button data-do="add" class="primary desktop">${icon('plus')} Add transaction</button></div></div>`
  $('#notice').innerHTML=demo?'Sample data · Changes are temporary <button class="link" data-do="demo">Exit preview</button>':blocked?'Device storage unavailable or unreadable. Saving is disabled.':''
}
function dates() {
  return `<div class="dates">${action('prev','chevron-left','Previous month')}<button data-do="dates">${monthName(month)} ${icon('chevron-down',15)}</button>${action('next','chevron-right','Next month')}</div>`
}
function render(){
  shell()
  rows=data.rows.filter(r=>r.date.startsWith(month)).sort((a,b)=>b.date.localeCompare(a.date))
  totals=summary(rows,data.needs,data.save)
  const names={Overview:'Monthly overview',Activity:'Transactions',Budget:'Monthly budget',Invest:'US stock ideas'}
  $('main').innerHTML=`<div class="heading"><h1>${names[page]}</h1>${page==='Invest'?'<span class="pill">USD per share</span>':dates()}</div>`+
    ({Overview:home,Activity:activity,Budget:budget,Invest:invest}[page])()
}
function home(){
  const t=totals
  return `<div class="grid">
    <section class="hero">
      <div class="line">Available balance ${action('hide',hidden?'eye-off':'eye',hidden?'Show amounts':'Hide amounts')}</div>
      <div class="balance">${rm(t.balance)}</div>
      <div class="metrics">${[['income','arrow-down-left','Income'],['expenses','arrow-up-right','Expenses'],['savings','piggy-bank','Saved']].map(([k,i,l])=>`<div><div class="line"><span class="doticon ${k}">${icon(i,15)}</span>${l}</div><strong>${rm(t[k])}</strong></div>`).join('')}</div>
    </section>
    <section><div class="row"><h2>Budget plan</h2><button class="link" data-do="Budget">View plan ${icon('arrow-right',16)}</button></div>${donut()}</section>
    <section class="recent"><div class="row"><h2>Recent transactions</h2><button class="link" data-do="Activity">View all ${icon('arrow-right',16)}</button></div>
    ${rows.length?list(rows.slice(0,5)):`<div class="empty"><span class="tile">${icon('receipt-text',27)}</span><h3>No transactions yet</h3><p>Start with your take-home pay for ${monthName(month)}.</p><button data-do="income" class="primary">${icon('plus',18)} Add income</button>
    ${!data.rows.length?'<button data-do="demo" class="link sample">Preview with sample data</button>':''}</div>`}</section>
    <div class="stack">${insight()}${spending()}</div>
  </div>`
}
function donut(){
  const wants=100-data.needs-data.save
  return `<div class="allocation"><div class="ring" style="background:conic-gradient(var(--needs) ${data.needs}%,var(--wants) 0 ${100-data.save}%,var(--savings) 0)"><div><strong>${data.save}%</strong><small>Save</small></div></div>
  <div class="legend">${[['needs',data.needs,totals.needsCap],['wants',wants,totals.wantsCap],['savings',data.save,totals.goal]].map(([k,p,n])=>`<div class="row"><div><b style="background:var(--${k})"></b>${groups[k]} <small>${p}%</small></div>${totals.income?'<strong>'+rm(n)+'</strong>':''}</div>`).join('')}</div></div>`
}
function insight(){
  const t=totals
  let headline='Make saving a habit', body=`Aim to set aside ${data.save}% of each paycheck. Add your income to see how much you can spend this month.`
  if(t.balance<0) {
    headline='Short by '+rm(-t.balance)
    body='Recorded outflows exceed income. Check missing income and prioritize upcoming bills before adding more spending.'
  } else if(t.income){
    headline=rm(t.flexible)+' left for wants'
    body=t.gap?`You can still set aside ${rm(t.availableToSave)} toward your ${rm(t.goal)} goal after reserving for needs.${t.availableToSave<t.gap?' Your plan is short by '+rm(t.gap-t.availableToSave)+'.':''}`:`${t.goal?'Savings target reached.':'No savings goal set.'} You’ve saved ${rm(t.savings)} this month. Keep money for upcoming bills available.`
  }
  return `<section class="insight"><div class="line">${icon('sparkles',19)} Savings tip</div><h2>${headline}</h2><p>${body}</p>
    <button class="link" data-do="${t.availableToSave?'save':'plan'}">${t.availableToSave?'Record savings':'Adjust budget'} ${icon('arrow-right',16)}</button></section>`
}
function spending(){
  const map=new Map()
  for(const r of rows) if(['needs','wants'].includes(r.type)) map.set(r.category,(map.get(r.category)||0)+r.value)
  const sorted=[...map].sort((a,b)=>b[1]-a[1])
  return `<section><h2>Spending by category</h2>${sorted.length?sorted.map(([name,n])=>bar(esc(name),rm(n),n/totals.expenses,'needs')).join(''):'<p>Your expenses will appear here as you record them.</p>'}${cutback()}</section>`
}
function cutback(){
  const wants=new Map()
  for(const r of rows) if(r.type==='wants') wants.set(r.category,(wants.get(r.category)||0)+r.value)
  if(!wants.size) return ''
  const [name,spent]=[...wants].sort((a,b)=>b[1]-a[1])[0]
  if(spent<10) return ''
  const cut=Math.round(spent*.1)
  return `<div class="cutback"><div class="line">${icon('lightbulb',17)} One way to spend less</div>
    <p>Your biggest optional expense was ${esc(name)} at ${rm(spent)}. If next month is similar, try a 10% lower limit of ${rm(spent-cut)}. That would free up ${rm(cut)} for bills or savings.</p></div>`
}
function bar(a,b,ratio,k){
  return `<div class="bar"><div class="row"><strong>${a}</strong><span>${b}</span></div><div><div style="width:${Math.min(100,100*ratio)}%;background:var(--${k})"></div></div></div>`
}
function list(items){
  return items.map(r=>`<button class="item" data-id="${r.id}"><span class="tile ${r.type}">${icon(Object.hasOwn(categories[r.type],r.category)?categories[r.type][r.category]:'tag')}</span>
    <span><strong>${esc(r.note||r.category)}</strong><small>${esc(r.note?r.category:groups[r.type])} · ${dateLabel(r.date,{day:'numeric',month:'short'})}</small></span>
    <strong class="${r.type}">${hidden?'':r.type==='income'?'+':'−'}${rm(r.value)}</strong></button>`).join('')
}
function filtered(){
  const items=rows.filter(r=>(filter==='all'||r.type===filter) && (r.note+' '+r.category).toLowerCase().includes(query.toLowerCase().trim()))
  return items.length?list(items):'<div class="empty">No matching transactions</div>'
}
function activity(){
  return `<section><div class="filters"><input type="search" id="query" aria-label="Search" placeholder="Search notes or categories" value="${esc(query)}"><select id="filter" aria-label="Filter">${Object.entries({all:'All types',...groups}).map(([k,v])=>`<option value="${k}" ${filter===k?'selected':''}>${v}</option>`).join('')}</select></div>
  <div id="results">${filtered()}</div></section>`
}
function budget(){
  const t=totals
  return `<div class="grid"><div class="stack"><section><div class="row"><h2>Income allocation</h2><button class="link" data-do="plan">${icon('sliders-horizontal',16)} Adjust</button></div>
   ${donut()}<p>Based on ${rm(t.income)} take-home pay. Needs cover essentials. Wants cover optional purchases. Savings are transfers you record separately.</p></section>
   <section><h2>Plan vs. actual</h2>${['needs','wants','savings'].map((k,i)=>{
     const cap=[t.needsCap,t.wantsCap,t.goal][i]
     return bar(groups[k],rm(t[k])+' / '+rm(cap),cap?t[k]/cap:t[k]?1:0,k)+(i!==2&&t[k]>cap?`<small class="danger">${rm(t[k]-cap)} over budget</small>`:'')
   }).join('')}<p>Available balance is income less expenses and savings for this month. It does not include prior months.</p></section></div>
   <div class="stack">${insight()}${spending()}<section><h2>About this plan</h2><p>The ${link('https://files.consumerfinance.gov/f/documents/cfpb_building_block_activities_analyzing-budgets_guide.pdf','50/30/20 rule')} is a starting point. PocketPlan shifts 10% of income from wants to savings by default. Adjust it to fit your commitments.</p><p>The suggested amount for wants reserves unused needs and the remaining savings goal. It cannot predict unrecorded bills.</p></section></div></div>`
}
const stocks=[
  ['MSFT','Microsoft',17.95,'Jun 2026','Cloud and business software bring recurring revenue. Watch data center costs and the effect of investment gains on reported earnings.','https://www.microsoft.com/en-us/investor/earnings/fy-2026-q4/press-release-webcast'],
  ['AAPL','Apple',8.98,'Sep 2026','Compare device demand with services growth. Tariffs and product cycles can change margins.','https://www.apple.com/newsroom/pdfs/fy2026q4/FY26_Q4_Consolidated_Financial_Statements.pdf'],
  ['PG','Procter & Gamble',6.62,'Jun 2026','Household essentials offer exposure outside technology. Watch sales volumes, store brands and input costs.','https://www.pginvestor.com/news/news-details/2026/PG-Announces-Fourth-Quarter-and-Fiscal-Year-2026-Results/default.aspx']
]
let selected=0, multiple='20', discount='15', fx=''
const estimates=stocks.map(s=>({eps:String(s[2]),price:''}))
const number=s=>Number(s.replace(',','.'))
function invest(){
  const [ticker,name,eps,date,reason,url]=stocks[selected]
  const field=(label,id,value,placeholder='')=>`<label>${label}<input id="${id}" inputmode="decimal" maxlength="10" value="${esc(value)}" placeholder="${placeholder}"></label>`
  return `<div class="grid"><div class="stack">
   <section><h2>Research shortlist</h2><p>Three established companies to compare across software, devices and household products. Tap a stock to explore an entry price.</p>
   ${stocks.map(([sym,n],i)=>`<button class="item stock ${selected===i?'selected':''}" data-stock="${i}" aria-pressed="${selected===i}"><span class="tile">${sym[0]}</span><span><strong>${sym}</strong><small>${n}</small></span><span><small>Entry scenario</small><strong id="target${i}">${target(i)}</strong></span>${icon('chevron-right',16)}</button>`).join('')}</section>
   <section class="desktop-info">${research()}</section></div>
   <div class="stack"><section id="calculator"><div class="row"><h2>${ticker} · ${name}</h2>${icon('trending-up')}</div><p>${reason}</p>
   <div class="estimate" id="result" aria-live="polite">${result()}</div>
   <div class="fields">${field('Annual EPS ($)','eps',estimates[selected].eps)}${field('Assumed P/E','multiple',multiple)}${field('Discount (%)','discount',discount)}${field('Share price ($)','price',estimates[selected].price,'Optional')}${field('RM per US$','fx',fx,'Optional')}</div>
   <p>${link(url,'Fiscal year to '+date)} · Diluted earnings per share were ${usd(eps)}. Update after new results or a share split.</p>
   <p>${link('https://finance.yahoo.com/quote/'+ticker+'/','Check '+ticker+' quote')} · ${link('https://finance.yahoo.com/quote/USDMYR=X/','Check USD/MYR')}</p>
   <button class="link" data-do="resetStock">Reset assumptions</button></section><section class="mobile-info">${research()}</section></div></div>`
}
function research(){
  return `<h2>How to use these prices</h2><p>Multiply annual earnings per share by an assumed ${link('https://www.investor.gov/introduction-investing/investing-basics/glossary/price-earnings-pe-ratio','P/E ratio')}, then subtract the discount. The 20× multiple and 15% discount are examples shared across all three stocks. Compare each company’s history and peers before choosing your assumptions.</p>
  <p>These are hypothetical prices, not live quotes, forecasts or personal buy recommendations. Earnings can fall, and a low price can reflect new risks. Currency moves and trading costs affect your return. Inputs reset on reload.</p>
  <h3>Before buying</h3><p>Keep emergency money accessible, ${link('https://www.investor.gov/build-wealth-over-time-through-saving-and-investing','address expensive debt')} and consider a ${link('https://www.investor.gov/introduction-investing/investing-basics/investment-products/mutual-funds-and-exchange-traded-4','broad index fund')} for diversification. Individual stocks can lose their entire value.</p>`
}
function valueAt(i){
  return discount.trim()?scenario(number(estimates[i].eps),number(multiple),number(discount)):null
}
function target(i){
  const n=valueAt(i)
  return n?usd(n):'—'
}
function result(){
  const n=valueAt(selected), price=number(estimates[selected].price), rate=number(fx)
  if(!n) return 'Use positive earnings and P/E (up to 500×), with a discount from 0 to below 100%.'
  const compare=price>0&&isFinite(price)?(n===price?'At your entered price':num(Math.abs(1-n/price)*100)+'% '+(n>price?'above':'below')+' your entered price'):estimates[selected].price?'Check the share price.':'Enter a quote to compare.'
  return `<small>Illustrative entry per share</small><h2>${usd(n)}</h2>${rate>0&&isFinite(rate)?'≈ RM '+num(n*rate)+' before fees<br>':fx?'Check the exchange rate.<br>':''}${compare}`
}
function modal(title,content){
  dialog.innerHTML=`<div class="row"><h2 id="title">${title}</h2>${action('close','x','Close')}</div>${content}<div id="error" role="alert"></div>`
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
}
const submit=t=>`<button type="submit" class="primary full">${t}</button>`
function plan(){
  modal('Adjust budget',`<form id="plan"><p>Set percentages of take-home pay for all months. The rest goes to wants.</p><div class="fields">
    <label>Needs (%)<input required type="number" inputmode="numeric" min="0" max="100" id="needs" value="${data.needs}"></label>
    <label>Savings (%)<input required type="number" inputmode="numeric" min="0" max="100" id="save" value="${data.save}"></label></div>
    <p id="remainder">Wants · ${100-data.needs-data.save}%</p>${submit('Save budget')}</form>`)
}
function categoryOptions(type,active=''){
  const names=new Set([...Object.keys(categories[type]),...data.rows.filter(r=>r.type===type).map(r=>r.category)])
  return [...names].map(n=>`<option ${active===n?'selected':''} value="${esc(n)}">${esc(n)}</option>`).join('')+'<option value="">+ Custom category</option>'
}
function entry(type='needs',r=null){
  const date=month===today().slice(0,7)?today():month+'-01'
  modal(r?'Edit transaction':'Add transaction',`<form id="entry" data-id="${r?.id||''}">
    <div class="switch">${Object.entries(groups).map(([k,v])=>`<label><input type="radio" name="type" value="${k}" ${type===k?'checked':''}><span>${v}</span></label>`).join('')}</div>
    <label>Amount (RM)<input id="amount" required inputmode="decimal" maxlength="12" placeholder="0.00" autocomplete="off" value="${r?(r.value/100).toFixed(2):''}"></label>
    <label>Category<select id="category">${categoryOptions(type,r?.category)}</select></label>
    <label hidden id="customRow">New category<input id="custom" maxlength="40" placeholder="Category name"></label>
    <label>Date<input id="date" required type="date" min="1000-01-01" max="9999-12-31" value="${r?.date||date}"></label>
    <label>Note (optional)<input id="note" maxlength="100" placeholder="What was it for?" value="${esc(r?.note||'')}"></label>
    ${submit(r?'Save changes':'Save transaction')}${r?'<button data-do="delete" type="button" class="danger full">Delete transaction</button>':''}</form>`)
  $('#amount').focus()
}
function settings(){
  modal('Settings & backup',`<p>Budget currency · Malaysian ringgit (MYR)</p>
    <h3>Device storage</h3><p>Records stay in this browser or installed app, unencrypted. Clearing website data or removing the app can erase them. Other sites on this same GitHub Pages origin may share storage. Never enter passwords, account or card numbers.</p>
    <button class="primary full" data-do="export">${icon('download')} Export JSON backup</button>
    <button class="soft full" data-do="import">${icon('upload')} Restore backup</button>
    <input type="file" accept=".json,application/json" id="backup" hidden>
    <p>Backups contain your private data in plain text. Keep them safe and out of GitHub. There is no automatic sync.</p>
    <h3>Install on iPhone</h3><p>Open this page in Safari, tap Share → Add to Home Screen, enable Open as Web App, then tap Add. Start entering records from that icon.</p>
    <button class="link" data-do="demo">${demo?'Exit preview':'Preview with sample data'}</button>`)
}
function exportData(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([blocked&&!demo?raw:JSON.stringify(data)],{type:'application/json'}))
  a.download='pocketplan-'+(demo?'demo-':'')+'backup-'+today()+'.json'
  dialog.append(a)
  a.click()
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},30000)
}
async function restore(file){
  if(!file) return
  try{
    if(file.size>30000000) throw Error()
    const next=JSON.parse(await file.text())
    if(!validBackup(next)) throw Error()
    const clean={version:1,needs:next.needs,save:next.save,rows:next.rows.map(({id,note,date,category,type,value})=>({id,note,date,category,type,value}))}
    if(!dialog.open||!$('#backup')) return
    modal('Restore backup?',`<p>This replaces the current ${demo?'sample ':''}budget and all ${data.rows.length} transactions with the budget and ${clean.rows.length} transactions in this file.</p><button class="primary full" id="restore">Replace and restore</button><button class="full" data-do="close">Cancel</button>`)
    $('#restore').onclick=()=>{if(commit(clean)){dialog.close();go('Overview');toast('Backup restored')}}
  }catch{fail('Choose a valid PocketPlan JSON backup. No changes made.')}
}
function go(name){
  page=name;query='';filter='all';render();window.scrollTo(0,0)
}
function preview(){
  dialog.close()
  demo=!demo
  month=today().slice(0,7)
  if(!demo) load()
  else {
    data=fresh()
    data.rows=[['wants','Dining',2850,'Lunch'],['needs','Groceries',16320,'Weekly groceries'],['needs','Transport',6500,'Petrol'],['savings','Emergency fund',120000,''],['needs','Housing',145000,'Rent'],['income','Salary',560000,'Monthly pay']].map(([type,category,value,note],i)=>({type,category,value,note,id:'sample'+i,date:month+'-'+String(Math.max(1,Number(today().slice(-2))-i)).padStart(2,'0')}))
  }
  go('Overview')
}
function jump(m){
  if(validDate(m+'-01')) {month=m;render()}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b || b.type==='submit'&&b.form&&!b.dataset.do) return
  const k=b.dataset.do
  if(Object.hasOwn(sections,k)) return go(k)
  if(b.dataset.id){
    const r=rows.find(x=>x.id===b.dataset.id)
    return entry(r.type,r)
  }
  if(b.hasAttribute('data-stock')){
    selected=Number(b.dataset.stock);render()
    if(innerWidth<=820) $('#calculator').scrollIntoView({block:'start'})
    return
  }
  switch(k){
    case 'hide': hidden=!hidden;render();break
    case 'add':entry(totals.income?'needs':'income');break
    case 'income':entry('income');break
    case 'save':entry('savings');$('#amount').value=(totals.availableToSave/100).toFixed(2);break
    case 'close':dialog.close();break
    case 'plan':plan();break
    case 'settings':settings();break
    case 'export':exportData();break
    case 'import':$('#backup').click();break
    case 'demo':preview();break
    case 'resetStock':multiple='20';discount='15';fx='';estimates[selected]={eps:String(stocks[selected][2]),price:''};render();break
    case 'delete':{
      const id=$('#entry').dataset.id
      modal('Delete transaction?',`<p>This entry will be removed from your records.</p><button id="confirm" class="full danger soft">Delete</button><button class="full" data-do="close">Cancel</button>`)
      $('#confirm').onclick=()=>{if(commit({...data,rows:data.rows.filter(r=>r.id!==id)})){dialog.close();render();toast('Transaction deleted')}}
      break
    }
    case 'prev':case 'next':{
      const d=new Date(month+'-01T00:00Z')
      d.setUTCMonth(d.getUTCMonth()+(k==='prev'?-1:1))
      jump(d.toISOString().slice(0,7));break
    }
    case 'dates':modal('Choose month',`<form id="dates"><label>Month<input type="month" id="period" min="1000-01" max="9999-12" value="${month}" required></label>${submit('View month')}</form><button class="link full" data-do="today">Current month</button>`);break
    case 'today':jump(today().slice(0,7));dialog.close();break
  }
})
document.addEventListener('change',e=>{
  const el=e.target
  if(el.name==='type') {$('#category').innerHTML=categoryOptions(el.value);$('#customRow').hidden=true}
  if(el.id==='category') $('#customRow').hidden=!!el.value
  if(el.id==='filter'){filter=el.value;$('#results').innerHTML=filtered()}
  if(el.id==='backup') restore(el.files[0])
})
document.addEventListener('input',e=>{
  const {id,value}=e.target
  if(id==='query'){query=value;$('#results').innerHTML=filtered()}
  if(['needs','save'].includes(id)){
    const n=100-Number($('#needs').value)-Number($('#save').value)
    $('#remainder').textContent=n<0?'Total exceeds 100%':'Wants · '+n+'%'
  }
  if(e.target.closest('#calculator')){
    if(id==='multiple')multiple=value
    if(id==='discount')discount=value
    if(id==='fx')fx=value
    if(['price','eps'].includes(id)) estimates[selected][id]=value
    $('#result').innerHTML=result()
    stocks.forEach((_,i)=>$('#target'+i).textContent=target(i))
  }
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  const f=e.target
  if(f.id==='entry'){
    const value=amount($('#amount').value), type=f.elements.type.value
    const category=$('#category').value||$('#custom').value.trim()
    const date=$('#date').value
    if(!value) return fail('Use a positive amount with up to two decimals and no thousands separators.')
    if(!category||!validDate(date)) return fail('Enter a category and a valid date.')
    const id=f.dataset.id||crypto.randomUUID()
    const row={id,value,type,category,date,note:$('#note').value.trim()}
    const next=f.dataset.id?data.rows.map(r=>r.id===id?row:r):[row,...data.rows]
    if(!commit({...data,rows:next})) return
    month=date.slice(0,7);filter='all';query=''
    if(page==='Invest') page='Overview'
    toast(demo?'Sample transaction saved':'Transaction saved')
  }
  if(f.id==='plan'){
    const needs=Number($('#needs').value),save=Number($('#save').value)
    if(!validPlan(needs,save)) return fail('Use whole percentages adding up to 100% or less.')
    if(!commit({...data,needs,save})) return
    toast('Budget updated')
  }
  if(f.id==='dates'){
    const m=$('#period').value
    if(!validDate(m+'-01')) return fail('Use YYYY-MM.')
    month=m
  }
  dialog.close();render()
})
window.addEventListener('storage',e=>{
  if(!demo && (e.key===key||e.key===null)){
    dialog.close();load();render();toast('Records changed in another window. Please check your entries.')
  }
})
load()
render()
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline mode unavailable. Check your connection.'))



