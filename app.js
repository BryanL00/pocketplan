import * as vault from './vault.js'
import {validData,normalize,readReceipt,saved,performance,payments} from './extras.mjs'
import icons from './icons.js'
import {amount, summary, scenario, validDate, validPlan} from './math.mjs'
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
const fresh=()=>({version:1,goals:[],bills:[],holdings:[],rows:[],needs:50,save:30})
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
const sections={'Overview':'house','Insights':'chart-no-axes-combined','Activity':'arrow-left-right','Budget':'chart-pie','Invest':'trending-up'}
const dialog=$('dialog')
let timer
function toast(s){
  $('#toast').textContent=s
  clearTimeout(timer)
  timer=setTimeout(()=>$('#toast').textContent='',3300)
}
let session=null,locked=false,busy=false,saving=false,passInfo=null
function load(){
  session=null;locked=false;data=fresh()
  try{
    raw=localStorage.getItem(key)
    const value=raw===null?fresh():JSON.parse(raw)
    if(value?.locked===1){locked=true;blocked=false;return}
    if(!validData(value))throw Error()
    data=normalize(value);blocked=false
  }catch{blocked=true}
}
async function commit(next,active=session){
  if(!validData(next))return fail('Check this entry. Up to 50,000 transactions are supported.')
  if(locked||saving)return false
  if(!demo){
    saving=true
    try{
      const json=JSON.stringify(active?await vault.seal(active,next):next)
      if(blocked||locked||raw!==localStorage.getItem(key))return fail('Storage changed or is unavailable. Reload before editing.')
      localStorage.setItem(key,json)
      raw=json;session=active
    }catch{return fail('Unable to save. Check device storage and browser permissions.')}
    finally{saving=false}
  }
  data=next;return true
}
const passwordInput=(label,id='secret',create=false)=>`<label>${label}<input type="password" id="${id}" name="${id}" autocomplete="${create?'new-password':'current-password'}" minlength="12" maxlength="256" required></label>`
function lockScreen(){
  dialog.close();dialog.innerHTML=''
  $('header').innerHTML='';$('#notice').innerHTML='';$('#toast').textContent=''
  $('main').innerHTML=`<section class="locked"><img src="logo.svg" width="77" alt=""><h1>NetMonth is locked</h1><p>Unlock your private financial records.</p>
    ${JSON.parse(raw).passkey?`<button class="primary full" data-do="unlockFace">${icon('scan-face')} Unlock with passkey</button>`:''}
    <form id="unlockForm">${passwordInput('Recovery passphrase')}${submit('Unlock with passphrase')}</form>
    <p>Only your saved passkey or passphrase can unlock this data.</p><div id="lockMessage" role="alert"></div></section>`
}
function security(){
  if(demo)return fail('Exit preview to configure your lock.')
  if(!session){
    modal('Protect your records',`<p>Choose a unique recovery passphrase first. It encrypts this device’s ledger, goals, subscriptions and portfolio. You can then enable Face ID using a compatible passkey.</p>
      <p>Save the passphrase somewhere safe. Without it or your enrolled passkey, NetMonth cannot recover locked data. Back up before setup.</p>
      <form id="protect">${passwordInput('Passphrase · 12+ characters','secret',true)}${passwordInput('Confirm passphrase','repeatSecret',true)}${submit('Turn on encryption')}</form>`)
  }else{
    modal('App lock',`<p>Encryption is on. NetMonth locks when reopened or after one minute in the background. Your passphrase also unlocks the app.</p>
      ${session.meta.passkey?`<button class="soft full" data-do="forget">Remove passkey access</button>`:`<button class="soft full" data-do="enroll">${icon('scan-face')} Set up Face ID / passkey</button>`}
      <p>Use a passkey provider that supports PRF, such as a compatible Apple Passwords version. Your device chooses Face ID, Touch ID or another verification method. No biometric data is stored in NetMonth.</p>
      <button class="primary full" data-do="lock">${icon('lock-keyhole')} Lock now</button>
      <button class="full danger" data-do="disable">Turn off app lock</button>`)
  }
}
async function auth(mode){
  if(busy||demo||blocked)return
  const pass=$('#secret')?.value,expected=raw
  const msg=$('#lockMessage')||$('#error')
  if(!msg)return
  msg.textContent='Please wait…'
  busy=true
  try{
    if(mode==='protect'){
      if(pass!==$('#repeatSecret').value||pass.trim().length<12){msg.textContent='Use matching passphrases of at least 12 characters.';return}
      const active=await vault.setup(pass)
      if(!msg.isConnected||!dialog.open)return
      if(await commit(data,active))security()
    }else if(mode==='enroll'){
      passInfo=await vault.register()
      if(!dialog.open||!msg.isConnected)return
      modal('Verify your passkey',`<p>Enter your recovery passphrase and confirm the new passkey to link it with this device’s records.</p><form id="pair">${passwordInput('Recovery passphrase')}${submit('Confirm passkey')}</form>`)
    }else if(mode==='pair'){
      const current=await vault.enable(session,pass,passInfo)
      if(!dialog.open||!msg.isConnected)return
      if(await commit(data,current)){passInfo=null;security();toast('Passkey enabled')}
    }else{
      const result=await vault.openBox(JSON.parse(expected),mode==='unlockFace'?undefined:pass)
      if(!msg.isConnected||expected!==localStorage.getItem(key)||!validData(result.data))throw Error()
      if(mode==='disable'||mode==='forget'){
        if(!dialog.open)return
        delete result.session.meta.passkey
        if(await commit(data,mode==='disable'?null:result.session)){settings();toast('App lock updated')}
      }else{
        locked=false;session=result.session;data=normalize(result.data)
        if(location.hash==='#preview') preview()
        else go('Overview')
      }
    }
  }catch{
    msg.textContent=['enroll','pair','unlockFace'].includes(mode)?'Passkey cancelled or unavailable. Check your provider’s PRF support and passphrase. You can still use the recovery passphrase.':'Could not unlock or update. Check your passphrase and try again.'
  }finally{busy=false}
}
function lockNow(){
  if(!session)return
  if(saving){setTimeout(lockNow,100);return}
  session=null;locked=true;demo=false;data=fresh();rows=[];totals=null;query='';focusCategory=null;passInfo=null
  lockScreen();location.reload()
}
let hiddenAt=0
function handleVisibility(){
  if(!session)return
  if(document.hidden){
    document.documentElement.classList.add('curtain')
    hiddenAt=Date.now()
  }else{
    if(hiddenAt&&Date.now()-hiddenAt>=60000){lockNow();return}
    hiddenAt=0;document.documentElement.classList.remove('curtain')
  }
}
document.addEventListener('visibilitychange',handleVisibility)
window.addEventListener('pageshow',e=>{if(session&&e.persisted)lockNow()})
const prefersDark=matchMedia('(prefers-color-scheme:dark)')
let theme='system'
try{theme=localStorage.getItem('netmonth-appearance')||theme}catch{}
function applyTheme(){
  const dark=theme==='dark'||theme==='system'&&prefersDark.matches
  document.documentElement.classList.toggle('dark',dark)
  $('meta[name="theme-color"]').content=dark?'#111411':'#f8f9f7'
}
applyTheme()
prefersDark.addEventListener('change',applyTheme)
function preferences(){
  return `<h3>Appearance</h3><div class="period themes">${[['system','monitor','Auto'],['light','sun','Light'],['dark','moon','Dark']].map(([k,i,t])=>`<button data-theme="${k}" aria-pressed="${theme===k}">${icon(i,16)} ${t}</button>`).join('')}</div>
  ${demo?'<p>Exit preview to change app lock settings.</p>':`<button class="more full" data-do="security">${icon('scan-face')} Face ID & app lock · ${session?'On':'Off'} ${icon('chevron-right',15)}</button>`}
  ${session?'<button class="link" data-do="lock">Lock now</button>':''}`
}
function fail(s){
  const e=$('#error')
  if(dialog.open && e) e.textContent=s
  else toast(s)
  return false
}
let span='Month',anchor=today(),focusCategory=null
const navLabels={Overview:'Home',Insights:'Insights',Activity:'Activity',Budget:'Budget',Invest:'Invest'}
let panel=''
function subnav(){
  const tabs={Budget:[['','Plan'],['goals','Goals']],Activity:[['','Transactions'],['bills','Subscriptions']],Invest:[['','Stock ideas'],['holdings','Portfolio']]}[page]
  return tabs?`<div class="period subnav">${tabs.map(([id,label])=>`<button data-panel="${id}" aria-pressed="${panel===id}">${label}</button>`).join('')}</div>`:''
}
function launchers(){
  const due=payments(data,month).filter(x=>!x.paid)
  return `<div class="launchers">
    <button data-do="scan">${icon('scan-line')}Scan receipt</button>
    <button data-do="goals">${icon('target')}Goals</button>
    <button data-do="bills">${icon('repeat')}Bills ${due.length?`<b>${due.length}</b>`:''}</button>
  </div>`
}
function labelDate(date){
  return dateLabel(date,{day:'numeric',month:'short',year:'numeric'})
}
const dollars=v=>hidden?'••••':(v<0?'−':'')+usd(Math.abs(v)/100)
function goals(){
  return `<div class="feature"><section class="row"><div><h2>Savings goals</h2><p>Totals include all linked savings entries across months.</p></div><button class="primary" data-edit="goals">${icon('plus',17)} New goal</button></section>
  <div class="cards">${data.goals.map(g=>{
    const value=saved(data,g),ratio=value/g.target,remaining=Math.max(0,g.target-value)
    const months=g.due?(+g.due.slice(0,4)-Number(today().slice(0,4)))*12+Number(g.due.slice(5,7))-Number(today().slice(5,7))+1:0
    const note=!remaining?'Goal reached':!g.due?rm(remaining)+' to go':g.due<today()?'Past target date · '+rm(remaining)+' to go':rm(Math.ceil(remaining/months))+' / month until '+labelDate(g.due)
    return `<section class="goal"><div class="row"><div class="line"><span class="tile">${icon(ratio>=1?'trophy':'target')}</span><h2>${esc(g.name)}</h2></div><button class="icon" data-edit="goals" data-ref="${g.id}" aria-label="Edit goal">${icon('pencil',18)}</button></div>
      <div class="row goalvalue"><strong>${rm(value)}</strong><small>of ${rm(g.target)}</small></div>
      <div class="milestone"><div style="width:${Math.min(100,ratio*100)}%"></div>${[25,50,75,100].map(p=>`<i class="${ratio*100>=p?'hit':''}">${ratio*100>=p?icon('check',12):''}</i>`).join('')}</div>
      <div class="row"><span>${note}</span><strong>${Math.floor(ratio*100)}%</strong></div>
      <button class="soft full" data-goal="${g.id}">${icon('plus',16)} Record savings</button></section>`
  }).join('')}</div>${data.goals.length?'':emptyPanel('target','What are you saving for?','Give your emergency fund, next trip or new phone a target. Add a starting amount if you already have money set aside.')}</div>`
}
function emptyPanel(i,title,s){
  return `<section class="empty"><span class="tile">${icon(i,28)}</span><h3>${title}</h3><p>${s}</p></section>`
}
function bills(){
  const all=payments(data,month),due=all.filter(x=>!x.paid)
  return `<div class="grid"><section><div class="row"><h2>${monthName(month)}</h2><button class="primary" data-edit="bills">${icon('plus',16)} Add bill</button></div>
    <div class="billtotal"><small>Still to record · ${due.length}</small><h2>${rm(due.reduce((s,p)=>s+p.b.cost,0))}</h2></div>
    ${all.map(({b,due,paid})=>`<button class="item" ${paid?`data-id="${paid.id}"`:`data-pay="${b.id}" data-due="${due}"`}><span class="tile ${paid?'mint':'peach'}">${icon(paid?'circle-check':'calendar-days')}</span><span><strong>${esc(b.name)}</strong><small>${labelDate(due)} · ${paid?'Recorded':due<today()?'Overdue':due===today()?'Due today':'Upcoming'}</small></span><span><strong>${rm(paid?.value??b.cost)}</strong><small>${paid?'Edit entry':'Record'}</small></span></button>`).join('')||'<p>No payments scheduled this month.</p>'}
    <p>Tap a bill to confirm a payment. Only confirmed payments affect your balance and budget. NetMonth never charges you or contacts the provider.</p></section>
    <section><h2>Manage subscriptions</h2>
    ${data.bills.map(b=>`<button class="item" data-edit="bills" data-ref="${b.id}"><span class="tile">${icon(b.paused?'pause':'repeat')}</span><span><strong>${esc(b.name)}</strong><small>${b.paused?'Paused':b.cycle} · ${rm(b.cost)}</small></span>${icon('pencil',16)}</button>`).join('')||'<p>Add a weekly, monthly or yearly payment to start a schedule.</p>'}
    <p>Pause or edit a schedule here. Changes apply to all months. Recorded entries stay in Activity.</p></section></div>`
}
function portfolio(){
  const p=performance(data.holdings)
  const pct=v=>hidden?'••••':v===null?'—':(v>0?'+':'')+num(v)+'%'
  return `<div class="grid"><section><div class="row"><h2>Holdings</h2><button class="primary" data-edit="holdings">${icon('plus',16)} Add holding</button></div>
    <div class="port"><small>Market value · USD</small><h2>${dollars(p.market)}</h2><div class="row"><span>Total return</span><strong>${dollars(p.gain)} · ${pct(p.percent)}</strong></div></div>
    <div class="row"><span>Cost basis</span><strong>${dollars(p.basis)}</strong></div><div class="row"><span>Cash dividends</span><strong>${dollars(p.dividends)}</strong></div>
    <p>Tap a holding to update its quote or position. Quotes are manual. This tracks open positions separately from your MYR ledger.</p></section>
    <section><h2>Performance by holding</h2>${data.holdings.map(h=>{
      const perf=performance([h])
      return `<button class="item" data-edit="holdings" data-ref="${h.id}"><span class="tile ${perf.gain<0?'peach':'mint'}">${icon(perf.gain<0?'arrow-down-left':'arrow-up-right')}</span><span><strong>${esc(h.symbol)}</strong><small>${hidden?'••••':h.qty} × ${dollars(h.quote)}</small><small>${labelDate(h.date)}</small></span><span><strong>${dollars(perf.market)}</strong><small>${pct(perf.percent)}</small></span></button>`
    }).join('')||'<p>Add a US holding and its latest share price to see your gains or losses.</p>'}
    <p>Return equals market value plus cash dividends minus cost, divided by cost. This simple return excludes closed positions, taxes, fees and exchange rates.</p></section></div>`
}
function editExtra(key,id){
  const x=data[key].find(r=>r.id===id)||{}
  const title={bills:'subscription',goals:'goal',holdings:'holding'}[key]
  const field=(label,k,opt='',fallback='',value=x[k])=>`<label>${label}<input name="${k}" ${opt} value="${esc(value??fallback)}"></label>`
  const cash=(label,k,allowZero=false)=>field(label,k,'required inputmode="decimal" maxlength="12" placeholder="0.00"',allowZero?'0.00':'',x[k]===undefined?undefined:(x[k]/100).toFixed(2))
  const date=(label,k,optional=false)=>field(label,k,`type="date" min="1000-01-01" max="9999-12-31" ${optional?'':'required'}`,optional?'':today())
  const name=field('Name','name','required maxlength="50"')
  const fields={
    goals:name+cash('Target (RM)','target')+cash('Already saved outside NetMonth (RM)','initial',true)+date('Target date (optional)','due',true)+'<p>Starting savings only affect goal progress. Link deposits in the Savings form to update your ledger too.</p>',
    bills:name+cash('Recurring amount (RM)','cost')+date('First due date','start')+`<div class="fields"><label>Repeat<select name="cycle">${['Monthly','Weekly','Yearly'].map(v=>`<option ${x.cycle===v?'selected':''}>${v}</option>`).join('')}</select></label><label>Budget<select name="type"><option value="needs">Needs</option><option value="wants" ${x.type==='wants'?'selected':''}>Wants</option></select></label></div>
    <label>Status<select name="status"><option>Active</option><option ${x.paused?'selected':''}>Paused</option></select></label><p>For shorter months the due date moves to the last day. Editing dates can change which payments appear due.</p>`,
    holdings:field('US ticker','symbol','required maxlength="12" placeholder="AAPL" autocapitalize="characters"')+field('Shares held','qty','required inputmode="decimal" placeholder="0.00"')+`<div class="fields">${cash('Avg cost (USD)','cost')}${cash('Quote (USD)','quote')}</div>`+date('Quote as of','date')+cash('Cash dividends received (USD)','dividend',true)+`<p>${link('https://finance.yahoo.com/','Find a US quote')} · Enter per-share prices. Use total dividends on these shares.</p>`
  }
  modal((id?'Edit ':'New ')+title,`<form id="extra" data-key="${key}" data-ref="${id||''}">${fields[key]}${submit('Save '+title)}
  ${id?`<button type="button" class="danger full" data-remove="${key}" data-ref="${id}">Remove ${title}</button>`:''}</form>`)
}
async function saveExtra(f){
  const {key,ref}=f.dataset, v=Object.fromEntries(new FormData(f))
  const item={id:ref||crypto.randomUUID()}
  if(key==='goals'){
    if(!amount(v.initial)&&!/^0+([.,]0{1,2})?$/.test(v.initial))return fail('Check starting savings.')
    Object.assign(item,{name:v.name.trim(),target:amount(v.target),initial:amount(v.initial),due:v.due})
  }else if(key==='bills'){
    Object.assign(item,{name:v.name.trim(),cost:amount(v.cost),cycle:v.cycle,type:v.type,start:v.start,paused:v.status==='Paused'})
  }else{
    if(!/^\d+([.,]\d{1,6})?$/.test(v.qty)||[v.quote,v.dividend].some(n=>!amount(n)&&!/^0+([.,]0{1,2})?$/.test(n)))return fail('Use up to six decimals for shares and two for prices.')
    Object.assign(item,{symbol:v.symbol.trim().toUpperCase(),qty:number(v.qty),cost:amount(v.cost),quote:amount(v.quote),date:v.date,dividend:amount(v.dividend)})
    if(item.date>today()||Math.round(item.qty*item.cost)<1)return fail('Check the quote date and use a cost basis of at least one cent.')
  }
  const next={...data,[key]:ref?data[key].map(r=>r.id===ref?item:r):[item,...data[key]]}
  if(!validData(next))return fail('Check the name, date, ticker and amounts. Targets, costs and quantities must be positive.')
  if(await commit(next)){
    if(key==='bills'&&!ref&&v.start.slice(0,7)>month)month=v.start.slice(0,7)
    dialog.close();render();toast('Saved')
  }
}
function removeExtra(key,id){
  modal('Remove this item?',`<p>This removes it from the tracker. Any recorded transactions stay in your ledger.</p><button class="soft full danger" id="remove">Remove</button><button class="full" data-do="close">Cancel</button>`)
  $('#remove').onclick=async()=>{
    const next={...data,[key]:data[key].filter(r=>r.id!==id)}
    if(key==='goals')next.rows=data.rows.map(r=>{if(r.goal!==id)return r;const {goal,...rest}=r;return rest})
    if(key==='bills')next.rows=data.rows.map(r=>{if(r.bill!==id)return r;const {bill,due,...rest}=r;return rest})
    if(await commit(next)){dialog.close();render();toast('Removed')}
  }
}
function pay(id,due){
  const record=payments(data,month).find(p=>p.b.id===id&&p.due===due&&!p.paid)
  if(!record)return
  const {b}=record
  entry(b.type)
  const f=$('#entry')
  f.dataset.bill=id;f.dataset.due=due
  $('#title').textContent='Confirm payment'
  $('#amount').value=(b.cost/100).toFixed(2)
  $('#date').value=due
  $('#note').value=b.name
  if(![...$('#category').options].some(o=>o.value==='Subscriptions'))$('#category').add(new Option('Subscriptions','Subscriptions'))
  $('#category').value='Subscriptions'
  f.querySelectorAll('input[name="type"]').forEach(el=>el.disabled=['income','savings'].includes(el.value))
}
function scan(){
  modal('Scan a receipt',`<div class="scanbox">${icon('scan-line',48)}<h3>Photo or bank screenshot</h3><p>Use a clear, cropped image showing the amount and date. Cover private numbers.</p></div>
  <button class="primary full" data-do="camera">${icon('camera')} Take photo</button>
  <button class="soft full" data-do="photo">${icon('image')} Choose image</button>
  <input hidden type="file" accept="image/*" capture="environment" id="cameraFile"><input hidden type="file" accept="image/*" id="photoFile">
  <p>English text and RM amounts work best. Processing stays on your device. NetMonth does not save the image. Always verify the result.</p>
  <details><summary>Paste text instead</summary><textarea id="paste" aria-label="Receipt text" rows="5" maxlength="12000" placeholder="Paste receipt text here"></textarea><button class="soft full" data-do="parse">Review details</button></details>`)
}
function review(text){
  const receipt=readReceipt(text)
  entry('needs',null,false)
  $('#title').textContent='Review receipt'
  $('#amount').value=receipt.value?(receipt.value/100).toFixed(2):''
  $('#date').value=receipt.date
  $('#note').value=receipt.merchant
  const duplicate=data.rows.some(r=>r.date===receipt.date&&r.value===receipt.value)
  $('#entry').insertAdjacentHTML('afterbegin',`<p class="review">${duplicate?'Same date and amount already recorded. Check for a duplicate. ':''}Check amount, date, type and category before saving. Missing fields need manual entry.</p>`)
}
async function recognize(file){
  if(!file)return
  modal('Reading receipt',`<div class="scanbox">${icon('scan-line',42)}<p id="reading" role="status">Preparing image…</p></div><button class="link full" data-do="close">Cancel</button>`)
  const status=$('#reading'),active=()=>dialog.open&&status.isConnected&&!locked
  let worker,timeout
  const url=URL.createObjectURL(file)
  try{
    const photo=new Image()
    photo.src=url;await photo.decode()
    const size=Math.max(photo.naturalWidth,photo.naturalHeight)
    const scale=Math.min(2,1950/size),canvas=document.createElement('canvas')
    canvas.width=Math.floor(photo.naturalWidth*scale);canvas.height=Math.floor(photo.naturalHeight*scale)
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(photo,0,0,canvas.width,canvas.height)
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
    const a=pixels.data
    let sum=0
    for(let i=0;i<a.length;i+=4)sum+=a[i+1]
    const invert=sum/(a.length/4)<110
    for(let i=0;i<a.length;i+=4){
      const shade=(a[i]*.299+a[i+1]*.587+a[i+2]*.114)
      a[i]=a[i+1]=a[i+2]=((invert?255-shade:shade)-128)*1.3+128
    }
    ctx.putImageData(pixels,0,0)
    if(!active())return
    status.textContent='Starting on-device reader…'
    if(!window.Tesseract)await new Promise((resolve,reject)=>{
      const el=document.createElement('script')
      el.src='./ocr/tesseract.min.js';el.onload=resolve;el.onerror=reject;document.head.append(el)
    })
    if(!active())return
    const path=new URL('./ocr/',location.href).href
    await new Promise((resolve,reject)=>{
      timeout=setTimeout(()=>reject(Error('Timeout')),90000)
      window.Tesseract.createWorker('eng',1,{
        workerPath:path+'worker.min.js',corePath:path+'tesseract-core-lstm.wasm.js',langPath:path.slice(0,-1),
        workerBlobURL:false,cacheMethod:'none',errorHandler:reject,
        logger:m=>{if(m.status==='recognizing text')status.textContent='Reading text · '+Math.round(m.progress*100)+'%'}
      }).then(async w=>{
        if(!active()){await w.terminate();return resolve()}
        worker=w
        await w.setParameters({tessedit_pageseg_mode:'6'})
        const result=await w.recognize(canvas)
        if(active())review(result.data.text)
        resolve()
      }).catch(reject)
    })
  }catch{
    if(active()){scan();fail('Could not read that image. Try a smaller screenshot, paste text or enter the receipt manually.')}
  }finally{
    clearTimeout(timeout);URL.revokeObjectURL(url)
    if(worker)await worker.terminate()
  }
}
function shell() {
  $('header').innerHTML=`<div class="wrap"><button class="brand" data-do="Overview"><img src="logo.svg" alt="" width="40" height="40">NetMonth</button>
    <nav aria-label="Main">${Object.entries(sections).map(([name,i])=>`<button data-do="${name}" ${page===name?'aria-current="page"':''}>${icon(i,20)}${navLabels[name]}</button>`).join('')}</nav>
    <div class="tools">${page==='Overview'?`<button class="mobile month" data-do="dates">${dateLabel(month+'-01',{month:'short',year:'numeric'})} ${icon('chevron-down',16)}</button>`:`<button class="mobile icon plus" aria-label="New transaction" data-do="add">${icon('plus')}</button>`}${action('settings','settings','Settings and backup')}<button data-do="add" class="primary desktop">${icon('plus')} Add transaction</button></div></div>`
  $('#notice').innerHTML=demo?'Sample data <button class="link" data-do="demo">Exit preview '+icon('x',14)+'</button>':blocked?'Device storage unavailable or unreadable. Saving is disabled.':''
}
function dates() {
  if(page==='Insights'&&span!=='Month'){
    const [a,b]=interval()
    const fmt=d=>dateLabel(d,{day:'numeric',month:'short'})
    const text=span==='Week'?fmt(a)+' – '+fmt(b)+', '+b.slice(0,4):a.slice(0,4)
    return `<div class="dates">${action('backPeriod','chevron-left','Previous '+span)}<button data-do="pickPeriod">${text} ${icon('chevron-down',15)}</button>${action('forwardPeriod','chevron-right','Next '+span)}</div>`
  }
  return `<div class="dates">${action('prev','chevron-left','Previous month')}<button data-do="dates">${monthName(month)} ${icon('chevron-down',15)}</button>${action('next','chevron-right','Next month')}</div>`
}
function render(){
  if(locked)return lockScreen()
  if(!anchor.startsWith(month)) anchor=today().startsWith(month)?today():month+'-01'
  shell()
  rows=data.rows.filter(r=>r.date.startsWith(month)).sort((a,b)=>b.date.localeCompare(a.date))
  totals=summary(rows,data.needs,data.save)
  const names={Overview:'Overview',Activity:'Transactions',Budget:'Monthly budget',Insights:'Insights',Invest:'Invest'}
  $('main').innerHTML=`<div class="heading ${page}"><h1>${names[page]}</h1>${panel==='goals'?'<span class="pill">All months</span>':page==='Invest'?'<span class="pill">USD per share</span>':dates()}</div>`+
    subnav() + (panel?{goals,bills,holdings:portfolio}[panel]():{Overview:home,Activity:activity,Budget:budget,Insights:insights,Invest:invest}[page]())
}
function home(){
  const t=totals
  const cap=t.needsCap+t.wantsCap
  const used=cap?t.expenses/cap*100:t.expenses?100:0
  return `<div class="grid home">
    <div class="wallet">
    <section class="hero" aria-label="Monthly balance. Swipe to change month.">
      <div class="line">Available balance ${action('hide',hidden?'eye-off':'eye',hidden?'Show amounts':'Hide amounts')}</div>
      <div class="balance ${Math.abs(t.balance)>=10000000?'long':''}">${rm(t.balance)}</div>
      <div class="metrics">${[['income','arrow-down-left','Income'],['expenses','arrow-up-right','Expenses'],['savings','piggy-bank','Saved']].map(([k,i,l])=>`<div><div class="line">${icon(i,16)} ${l}</div><strong>${rm(t[k])}</strong></div>`).join('')}</div>
    </section>
    <div class="quick">${[['income','arrow-down-left','Income'],['expense','arrow-up-right','Expense'],['save','piggy-bank','Save']].map(([k,i,l])=>`<button data-do="${k}" aria-label="Record ${l==='Save'?'savings':l.toLowerCase()}">${icon(i,18)}${l}</button>`).join('')}</div>
    ${launchers()}</div>
    <section class="plan"><div class="row"><h2>Monthly budget</h2><button class="link" data-do="Budget">View plan ${icon('arrow-up-right',16)}</button></div>${donut()}
    <div class="limit"><div class="row"><span>Spending limit</span><strong>${cap?rm(t.expenses)+' / '+rm(cap):'Set by income'}</strong></div><div class="rail"><div style="width:${Math.min(used,100)}%;background:${t.expenses>cap?'#db523c':'#161815'}"></div></div></div></section>
    <section class="recent"><div class="row"><h2>Recent transactions</h2><button class="link" data-do="Activity">See all ${icon('chevron-right',16)}</button></div>
    ${rows.length?list(rows.slice(0,6)):`<div class="empty"><span class="tile">${icon('receipt-text',27)}</span><h3>No transactions yet</h3><p>Log your first income or expense to start tracking.</p>
    ${!data.rows.length?'<button data-do="demo" class="link sample">Try sample data '+icon('arrow-right',16)+'</button>':'<button data-do="income" class="link sample">Add income</button>'}</div>`}</section>
    <div class="stack side">${daily()}${insight()}<button class="more" data-do="Insights">${icon('chart-no-axes-combined')} Spending insights ${icon('arrow-right',17)}</button></div>
  </div>`
}
function daily(){
  const now=today(), end=new Date(month+'-01T00:00Z')
  end.setUTCMonth(end.getUTCMonth()+1,0)
  if(month<now.slice(0,7)||!totals.income) return ''
  const left=end.getUTCDate()-(now.startsWith(month)?Number(now.slice(-2))-1:0)
  return `<section class="pace"><div class="row"><h2>Daily pace</h2><span class="pill">${left} ${left===1?'day':'days'} left</span></div><strong>${rm(Math.floor(totals.flexible/left))}<small> / day</small></strong><p>For wants, with your remaining needs and savings target reserved.</p></section>`
}
function wheel(parts,center,labels=false){
  const total=parts.reduce((s,p)=>s+p.value,0)
  let at=0
  const badges=[]
  const arcs=parts.filter(p=>p.value>0).map(({value,color})=>{
    const share=value/total, middle=(at+share/2)*2*Math.PI
    const radius=89, length=2*Math.PI*radius, size=share*length
    const width=labels?19:22
    const round=size>width+7
    const inset=share===1?0:round?width+5:Math.min(4,size*.2)
    const offset=at*360+inset/length*180
    at+=share
    if(labels&&share>=.10&&share<1) badges.push(`<span class="percent" style="left:${50+45*Math.sin(middle)}%;top:${50-45*Math.cos(middle)}%">${Math.round(share*100)}%</span>`)
    return `<circle cx="110" cy="110" r="89" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="${round?'round':'butt'}" transform="rotate(${offset-90} 110 110)" stroke-dasharray="${size-inset} ${length}"/>`
  }).join('')
  return `<div class="wheel"><svg viewBox="0 0 220 220" aria-hidden="true">${arcs||'<circle cx="110" cy="110" r="89" stroke="#e9ece7" fill="none" stroke-width="19"/>'}</svg><div class="center">${center}</div>${badges.join('')}</div>`
}
function donut(needs=data.needs,save=data.save,t=totals){
  const parts=[['needs',needs,t.needsCap],['wants',100-needs-save,t.wantsCap],['savings',save,t.goal]]
  return `<div class="allocation">${wheel(parts.map(([k,value])=>({value,color:'var(--'+k+')'})),`<strong>${save}%</strong><small>Save goal</small>`)}
  <div class="legend">${parts.map(([k,p,n])=>`<div class="row"><div><b style="background:var(--${k})"></b>${groups[k]} ${t.income?`<small>${p}%</small>`:''}</div><strong>${t.income?rm(n):p+'%'}</strong></div>`).join('')}</div></div>`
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
const tones=['#7184fa','#ffaf39','#31bf8a','#a37aee','#ff7663','#36b8d2','#fb89ba','#80924a']
function shift(date,days){
  const d=new Date(date+'T00:00Z')
  d.setUTCDate(d.getUTCDate()+days)
  return d.toISOString().slice(0,10)
}
function interval(){
  if(span==='Year') return [month.slice(0,4)+'-01-01',month.slice(0,4)+'-12-31']
  const start=shift(anchor,-((new Date(anchor+'T00:00Z').getUTCDay()+6)%7))
  return [start,shift(start,6)]
}
function periodRows(){
  const [start,end]=interval()
  return (span==='Month'?rows:data.rows.filter(r=>r.date>=start&&r.date<=end)).filter(r=>r.type==='wants'||r.type==='needs').sort((a,b)=>b.date.localeCompare(a.date))
}
function categoryIcon(r){
  return Object.hasOwn(categories[r.type],r.category)?categories[r.type][r.category]:'tag'
}
function breakdown(items){
  const cats=new Map()
  for(const r of items){
    if(!cats.has(r.category)) cats.set(r.category,{name:r.category,value:0,icon:categoryIcon(r),count:0})
    const c=cats.get(r.category)
    c.value+=r.value
    c.count++
  }
  return [...cats.values()].sort((a,b)=>b.value-a.value).map((c,i)=>({...c,color:tones[i%tones.length]}))
}
function insights(){
  const items=periodRows(), cats=breakdown(items)
  const total=cats.reduce((s,c)=>s+c.value,0)
  const active=cats.find(c=>c.name===focusCategory)
  const center=`<small>${active?esc(active.name):'Total spent'}</small><strong class="${total>=10000000?'compact':''}">${rm(active?.value??total)}</strong>`
  return `<div class="grid analysis">
   <section class="chart">${wheel(cats.map(c=>({...c,color:!active||active===c?c.color:'#e8ebe6'})),center,true)}
    <div class="period">${['Week','Month','Year'].map(p=>`<button data-period="${p}" aria-pressed="${span===p}">${p}</button>`).join('')}</div>
   </section>
   <section class="breakdown"><div class="row"><h2>Spending categories</h2>${active?'<button class="link" data-do="clearCat">Show all</button>':''}</div>
    ${cats.length?`<div class="cats">${cats.map((c,i)=>`<button data-cat="${i}" aria-pressed="${active===c}" style="--tone:${c.color}"><span class="row"><span class="tile">${icon(c.icon,19)}</span><small>${c.value/total<.01?'&lt;1':Math.round(c.value/total*100)}%</small></span><strong>${rm(c.value)}</strong><span>${esc(c.name)}</span></button>`).join('')}</div>`:'<div class="empty"><span class="tile">'+icon('chart-pie',28)+'</span><h3>No spending recorded</h3><p>Needs and wants appear here. Savings are tracked separately.</p><button class="primary" data-do="expense">Add expense</button></div>'}
    </section>${items.length?`<section class="drill"><div class="row"><h2>${active?esc(active.name):'All expenses'}</h2><small>${active?.count??items.length} records</small></div>${list(active?items.filter(r=>r.category===active.name):items)}</section>`:''}</div>`
}
function list(items){
  const time=today()
  const tints={Housing:'blue',Groceries:'mint',Transport:'violet',Dining:'peach',Shopping:'pink',Bills:'peach',Coffee:'peach',Travel:'blue',Leisure:'violet'}
  let last=''
  return items.map(r=>{
    const group=r.date===time?'Today':r.date===shift(time,-1)?'Yesterday':dateLabel(r.date,{day:'numeric',month:'short',year:'numeric'})
    const label=last===group?'':`<div class="day">${group}</div>`
    last=group
    const tint=Object.hasOwn(tints,r.category)?tints[r.category]:r.type
    return `${label}<button class="item" data-id="${r.id}"><span class="tile ${tint}">${icon(categoryIcon(r))}</span>
    <span><strong>${esc(r.note||r.category)}</strong><small>${esc(r.note?r.category:groups[r.type])}</small></span>
    <strong class="${r.type}">${hidden?'':r.type==='income'?'+':'−'}${rm(r.value)}</strong></button>`
  }).join('')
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
   <div class="stack">${insight()}${spending()}<section><h2>About this plan</h2><p>The ${link('https://files.consumerfinance.gov/f/documents/cfpb_building_block_activities_analyzing-budgets_guide.pdf','50/30/20 rule')} is a starting point. NetMonth shifts 10% of income from wants to savings by default. Adjust it to fit your commitments.</p><p>The suggested amount for wants reserves unused needs and the remaining savings goal. It cannot predict unrecorded bills.</p></section></div></div>`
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
  const setting=(id,label)=>`<label class="row">${label} (%)<input required type="number" inputmode="numeric" min="0" max="100" id="${id}" value="${data[id]}"></label>
  <input type="range" min="0" max="100" aria-label="${label} percentage" id="${id}Range" value="${data[id]}">`
  modal('Adjust budget',`<form id="plan"><p>Preview your split for ${monthName(month)}. Saving updates all months.</p>
    <div id="preview">${donut()}</div>${setting('needs','Needs')}${setting('save','Savings')}
    <p id="remainder">Wants · ${100-data.needs-data.save}%</p>${submit('Save budget')}</form>`)
}
function updatePlan(id,value){
  const k=id.replace('Range','')
  const other=k==='needs'?'save':'needs'
  if(id.endsWith('Range')) {
    $('#'+k).value=value
    const limit=100-Number(value)
    if(Number($('#'+other).value)>limit) $('#'+other).value=$('#'+other+'Range').value=limit
  } else $('#'+id+'Range').value=value
  const needs=Number($('#needs').value),save=Number($('#save').value)
  const valid=validPlan(needs,save)
  $('#error').textContent=''
  $('#remainder').textContent=valid?'Wants · '+(100-needs-save)+'%':'Use whole percentages adding up to 100% or less.'
  $('#preview').style.opacity=valid?1:.35
  if(valid) $('#preview').innerHTML=donut(needs,save,summary(rows,needs,save))
}
function categoryOptions(type,active=''){
  const names=new Set([...Object.keys(categories[type]),...data.rows.filter(r=>r.type===type).map(r=>r.category)])
  return [...names].map(n=>`<option ${active===n?'selected':''} value="${esc(n)}">${esc(n)}</option>`).join('')+'<option value="">+ Custom category</option>'
}
function entry(type='needs',r=null,focus=true){
  const date=month===today().slice(0,7)?today():month+'-01'
  modal(r?'Edit transaction':'Add transaction',`<form id="entry" data-id="${r?.id||''}">
    <div class="switch">${Object.entries(groups).map(([k,v])=>`<label><input type="radio" name="type" value="${k}" ${type===k?'checked':''}><span>${v}</span></label>`).join('')}</div>
    <label>Amount (RM)<input id="amount" required inputmode="decimal" maxlength="12" placeholder="0.00" autocomplete="off" value="${r?(r.value/100).toFixed(2):''}"></label>
    <label>Category<select id="category">${categoryOptions(type,r?.category)}</select></label>
    <label hidden id="customRow">New category<input id="custom" maxlength="40" placeholder="Category name"></label>
    <label id="goalRow" ${type==='savings'&&data.goals.length?'':'hidden'}>Link savings goal<select id="goalId"><option value="">No goal</option>${data.goals.map(g=>`<option value="${g.id}" ${g.id===r?.goal?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label>
    <label>Date<input id="date" required type="date" min="1000-01-01" max="9999-12-31" value="${r?.date||date}"></label>
    <label>Note (optional)<input id="note" maxlength="100" placeholder="What was it for?" value="${esc(r?.note||'')}"></label>
    ${submit(r?'Save changes':'Save transaction')}${r?'<button data-do="delete" type="button" class="danger full">Delete transaction</button>':''}</form>`)
  if(r?.bill){
    $('#entry').dataset.bill=r.bill;$('#entry').dataset.due=r.due
    $('#entry').querySelectorAll('input[name="type"]').forEach(el=>el.disabled=['income','savings'].includes(el.value))
  }
  if(focus)$('#amount').focus()
}
function settings(){
  modal('Settings & backup',`${preferences()}<p>Budget currency · Malaysian ringgit (MYR)</p>
    <h3>Device storage</h3><p>Records stay in this browser or installed app. ${session?'Your stored records are encrypted.':'Enable app lock to encrypt your records.'} Clearing website data or removing the app can erase them. Other sites on this same GitHub Pages origin may share storage. Never enter passwords, account or card numbers.</p>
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
  a.download='netmonth-'+(demo?'demo-':'')+'backup-'+today()+'.json'
  dialog.append(a)
  a.click()
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},30000)
}
async function restore(file){
  if(!file) return
  try{
    if(file.size>30000000) throw Error()
    const next=JSON.parse(await file.text())
    if(!validData(next)) throw Error()
    const clean=normalize(next)
    if(!dialog.open||!$('#backup')) return
    modal('Restore backup?',`<p>This replaces the current ${demo?'sample ':''}budget, ${data.rows.length} transactions, goals, subscriptions and portfolio with the file’s ${clean.rows.length} transactions, ${clean.goals.length} goals, ${clean.bills.length} subscriptions and ${clean.holdings.length} holdings. Backups from older versions may contain only a budget and transactions.</p><button class="primary full" id="restore">Replace and restore</button><button class="full" data-do="close">Cancel</button>`)
    $('#restore').onclick=async()=>{if(await commit(clean)){dialog.close();go('Overview');toast('Backup restored')}}
  }catch{fail('Choose a valid NetMonth JSON backup. No changes made.')}
}
function go(name,view=""){
  panel=view
  focusCategory=null;page=name;query='';filter='all';render();window.scrollTo(0,0)
}
function preview(){
  span='Month';anchor=today()
  dialog.close()
  if(location.hash==='#preview') history.replaceState(null,'',location.pathname+location.search)
  demo=!demo
  month=today().slice(0,7)
  if(!demo) load()
  else {
    data=fresh()
    data.goals=[{id:'sampleGoal',name:'Japan trip',initial:175000,target:500000,due:''}]
    data.bills=[{id:'sampleBill',name:'Music plan',cost:1690,type:'wants',cycle:'Monthly',start:month+'-25',paused:false}]
    data.holdings=[{id:'demoAsset',symbol:'DEMO',qty:10,cost:12000,quote:13700,dividend:1200,date:today()}]
    data.rows=[['wants','Dining',2850,'Lunch'],['needs','Groceries',16320,'Weekly groceries'],['needs','Transport',6500,'Petrol'],['savings','Emergency fund',120000,''],['needs','Housing',145000,'Rent'],['needs','Bills',22900,'Utilities'],['needs','Groceries',32500,'Market'],['needs','Transport',28700,'Car service'],['income','Salary',560000,'Monthly pay']].map(([type,category,value,note],i)=>({type,category,value,note,id:'sample'+i,date:month+'-'+String(Math.max(1,Number(today().slice(-2))-Math.floor(i/2))).padStart(2,'0')}))
  }
  go('Overview')
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let swipe=null
function changeMonth(dir){
  const date=new Date(month+'-01T00:00Z')
  date.setUTCMonth(date.getUTCMonth()+dir)
  jump(date.toISOString().slice(0,7))
  if(!reduced.matches) $('.hero')?.animate([{transform:`translateX(${dir*28}px)`,opacity:.6},{transform:'none',opacity:1}],{duration:300,easing:'ease-out'})
}
function shine(el,e){
  if(reduced.matches) return
  const box=el.getBoundingClientRect()
  const x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height
  el.classList.add('tracking')
  el.style.setProperty('--shine',x*100+'%')
  el.style.setProperty('--shineY',y*100+'%')
  el.style.setProperty('--roll',(x-.5)*6+'deg')
  el.style.setProperty('--tilt',(.5-y)*6+'deg')
}
function release(el){
  el.classList.remove('tracking')
  el.removeAttribute('style')
}
document.addEventListener('pointerdown',e=>{
  const el=e.target.closest('.hero')
  if(!el||e.target.closest('button')||!e.isPrimary||e.button!==0) return
  el.setPointerCapture(e.pointerId)
  swipe={el,x:e.clientX,y:e.clientY,id:e.pointerId}
  shine(el,e)
})
document.addEventListener('pointermove',e=>{
  const el=e.target.closest('.hero')
  if(el&&(swipe?.id===e.pointerId||e.pointerType==='mouse')) shine(el,e)
})
document.addEventListener('pointerout',e=>{
  const el=e.target.closest('.hero')
  if(el&&!swipe&&!el.contains(e.relatedTarget)) release(el)
})
function endSwipe(e){
  if(swipe?.id!==e.pointerId) return
  const {el,x,y}=swipe
  swipe=null
  release(el)
  const dx=e.clientX-x
  if(e.type==='pointerup'&&Math.abs(dx)>60&&Math.abs(dx)>Math.abs(e.clientY-y)*1.5) changeMonth(dx<0?1:-1)
}
document.addEventListener('pointerup',endSwipe)
document.addEventListener('pointercancel',endSwipe)
function jump(m){
  if(validDate(m+'-01')) {focusCategory=null;month=m;render()}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b || b.type==='submit'&&b.form&&!b.dataset.do) return
  const k=b.dataset.do
  if(locked){
    if(k==='unlockFace')auth(k)
    return
  }
  if(b.hasAttribute('data-theme')){
    theme=b.dataset.theme;applyTheme()
    try{localStorage.setItem('netmonth-appearance',theme)}catch{}
    for(const opt of document.querySelectorAll('[data-theme]'))opt.setAttribute('aria-pressed',String(opt===b))
    return
  }
  if(b.hasAttribute('data-panel'))return go(page,b.dataset.panel)
  if(b.dataset.edit)return editExtra(b.dataset.edit,b.dataset.ref)
  if(b.dataset.remove)return removeExtra(b.dataset.remove,b.dataset.ref)
  if(b.dataset.pay)return pay(b.dataset.pay,b.dataset.due)
  if(b.dataset.goal){
    entry('savings');$('#goalId').value=b.dataset.goal
    $('#category').value='Goal'
    $('#note').value=data.goals.find(g=>g.id===b.dataset.goal).name
    return
  }
  if(k==='goals')return go('Budget','goals')
  if(k==='bills')return go('Activity','bills')
  if(k==='security')return security()
  if(k==='lock')return lockNow()
  if(k==='enroll')return auth(k)
  if(k==='disable'||k==='forget'){
    modal(k==='disable'?'Turn off encryption?':'Unlink passkey?',`<p>${k==='disable'?'The records on this device will be stored in plain text.':'The passphrase will still be required. You can manage the passkey itself in your device settings.'}</p>
    <form id="${k}">${passwordInput('Recovery passphrase')}${submit('Confirm')}</form>`)
    return
  }
  if(k==='scan')return scan()
  if(k==='camera'||k==='photo')return $('#'+k+'File').click()
  if(k==='parse')return review($('#paste').value)
  if(Object.hasOwn(sections,k)) return go(k)
  if(b.dataset.id){
    const r=data.rows.find(x=>x.id===b.dataset.id)
    return entry(r.type,r)
  }
  if(b.hasAttribute('data-stock')){
    selected=Number(b.dataset.stock);render()
    if(innerWidth<=820) $('#calculator').scrollIntoView({block:'start'})
    return
  }
  if(b.dataset.period){
    span=b.dataset.period;focusCategory=null;render();return
  }
  if(b.hasAttribute('data-cat')){
    const c=breakdown(periodRows())[Number(b.dataset.cat)]
    focusCategory=focusCategory===c.name?null:c.name
    render()
    if(innerWidth<=820) window.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'})
    return
  }
  switch(k){
    case 'clearCat':focusCategory=null;render();break
    case 'expense':entry('needs');break
    case 'backPeriod':case 'forwardPeriod':{
      const dir=k==='backPeriod'?-1:1
      const d=span==='Week'?shift(anchor,7*dir):(Number(month.slice(0,4))+dir)+month.slice(4)+'-01'
      if(validDate(d)){anchor=d;jump(d.slice(0,7))}
      break
    }
    case 'pickPeriod':modal('Choose '+span.toLowerCase(),`<form id="pick"><label>${span==='Week'?'Date in week':'Year'}<input id="anchor" required ${span==='Week'?`type="date" min="1000-01-01" max="9999-12-31" value="${anchor}"`:`type="number" inputmode="numeric" min="1000" max="9999" value="${month.slice(0,4)}"`}></label>${submit('View '+span.toLowerCase())}</form><button class="link full" data-do="today">Current ${span.toLowerCase()}</button>`);break
    case 'hide': hidden=!hidden;render();break
    case 'add':entry(totals.income?'needs':'income');break
    case 'income':entry('income');break
    case 'save':entry('savings');if(totals.availableToSave) $('#amount').value=(totals.availableToSave/100).toFixed(2);break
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
      $('#confirm').onclick=async()=>{if(await commit({...data,rows:data.rows.filter(r=>r.id!==id)})){dialog.close();render();toast('Transaction deleted')}}
      break
    }
    case 'prev':case 'next':changeMonth(k==='prev'?-1:1);break
    case 'dates':modal('Choose month',`<form id="dates"><label>Month<input type="month" id="period" min="1000-01" max="9999-12" value="${month}" required></label>${submit('View month')}</form><button class="link full" data-do="today">Current month</button>`);break
    case 'today':anchor=today();jump(today().slice(0,7));dialog.close();break
  }
})
document.addEventListener('change',e=>{
  const el=e.target
  if(el.name==='type') {$('#category').innerHTML=categoryOptions(el.value);$('#customRow').hidden=true;$('#goalRow').hidden=el.value!=='savings'||!data.goals.length}
  if(el.id==='category') $('#customRow').hidden=!!el.value
  if(el.id==='filter'){filter=el.value;$('#results').innerHTML=filtered()}
  if(['photoFile','cameraFile'].includes(el.id))recognize(el.files[0])
  if(el.id==='backup') restore(el.files[0])
})
document.addEventListener('input',e=>{
  const {id,value}=e.target
  if(id==='query'){query=value;$('#results').innerHTML=filtered()}
  if(e.target.closest('#plan')) updatePlan(id,value)
  if(e.target.closest('#calculator')){
    if(id==='multiple')multiple=value
    if(id==='discount')discount=value
    if(id==='fx')fx=value
    if(['price','eps'].includes(id)) estimates[selected][id]=value
    $('#result').innerHTML=result()
    stocks.forEach((_,i)=>$('#target'+i).textContent=target(i))
  }
})
document.addEventListener('submit',async e=>{
  e.preventDefault()
  const f=e.target
  if(['unlockForm','protect','pair','disable','forget'].includes(f.id))return auth(f.id)
  if(locked)return
  if(f.id==='extra')return saveExtra(f)
  if(f.id==='entry'){
    const value=amount($('#amount').value), type=f.elements.type.value
    const category=$('#category').value||$('#custom').value.trim()
    const date=$('#date').value
    if(!value) return fail('Use a positive amount with up to two decimals and no thousands separators.')
    if(!category||!validDate(date)) return fail('Enter a category and a valid date.')
    const id=f.dataset.id||crypto.randomUUID()
    const row={id,value,type,category,date,note:$('#note').value.trim()}
    const previous=data.goals.map(g=>saved(data,g)/g.target)
    if(type==='savings'&&$('#goalId').value)row.goal=$('#goalId').value
    if(f.dataset.bill){row.bill=f.dataset.bill;row.due=f.dataset.due}
    const next=f.dataset.id?data.rows.map(r=>r.id===id?row:r):[row,...data.rows]
    if(!await commit({...data,rows:next})) return
    anchor=date;focusCategory=null;month=date.slice(0,7);filter='all';query=''
    if(page==='Invest'||(page==='Insights'&&['income','savings'].includes(type))){page='Overview';panel=''}
    const achievement=data.goals.findIndex((g,i)=>Math.min(4,Math.floor(saved(data,g)*4/g.target))>Math.min(4,Math.floor(previous[i]*4)))
    if(achievement>=0){
      const g=data.goals[achievement],level=Math.min(4,Math.floor(saved(data,g)*4/g.target))*25
      toast(`★ ${level}% milestone · ${g.name}`)
      if(!reduced.matches)$('#toast').animate([{transform:'translateX(-50%) scale(.7)'},{transform:'translateX(-50%) scale(1.08)'},{transform:'translateX(-50%)'}],{duration:520})
    }else toast(demo?'Sample transaction saved':'Transaction saved')
  }
  if(f.id==='plan'){
    const needs=Number($('#needs').value),save=Number($('#save').value)
    if(!validPlan(needs,save)) return fail('Use whole percentages adding up to 100% or less.')
    if(!await commit({...data,needs,save})) return
    toast('Budget updated')
  }
  if(f.id==='pick'){
    const value=$('#anchor').value
    const d=span==='Week'?value:value+month.slice(4)+'-01'
    if(!validDate(d)) return fail('Select a valid date.')
    anchor=d;month=d.slice(0,7);focusCategory=null
  }
  if(f.id==='dates'){
    const m=$('#period').value
    if(!validDate(m+'-01')) return fail('Use YYYY-MM.')
    month=m;focusCategory=null
  }
  dialog.close();render()
})
window.addEventListener('storage',e=>{
  if(!demo && (e.key===key||e.key===null)){
    if(session||locked){location.reload();return}
    dialog.close();load();render();toast('Records changed in another window. Please check your entries.')
  }
})
load()
if(!locked&&location.hash==='#preview') preview()
else render()
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline mode unavailable. Check your connection.'))
