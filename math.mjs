// All ledger amounts are integer sen. Stock calculations use USD separately.
export function amount(input) {
  const s = String(input).trim().replace(',', '.')
  if (!/^\d{1,9}(?:\.\d{0,2})?$/.test(s)) return 0
  const [whole, part=''] = s.split('.')
  return Number(whole)*100 + Number(part.padEnd(2,'0'))
}
export function summary(rows, needsPct, savePct) {
  const totals = {income:0, needs:0, wants:0, savings:0}
  for (const row of rows) totals[row.type] += row.value
  const {income, needs, wants, savings} = totals
  const expenses = needs + wants
  const balance = income - expenses - savings
  const needsCap = Math.round(income*needsPct/100)
  const goal = Math.min(income-needsCap, Math.round(income*savePct/100))
  const wantsCap = income-needsCap-goal
  const reserve = Math.max(0,needsCap-needs)
  const gap = Math.max(0,goal-savings)
  const flexible = Math.max(0,Math.min(wantsCap-wants,balance-reserve-gap))
  return {...totals, balance, expenses, needsCap, wantsCap, goal, gap, flexible,
    availableToSave: Math.max(0,Math.min(gap,balance-reserve))}
}
export function scenario(eps, multiple, discount) {
  if (![eps,multiple,discount].every(Number.isFinite) || eps<=0 || multiple<=0 ||
    eps>100000 || multiple>500 || discount<0 || discount>=100) return null
  return Math.round((eps*multiple*(1-discount/100)+1e-9)*100)/100
}
export function validDate(s) {
  return typeof s==='string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
    !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s
}
export function validPlan(needs,save) {
  return [needs,save].every(n=>Number.isInteger(n)&&n>=0) && needs+save<=100
}
export function validBackup(s) {
  if (!s || s.version!==1 || !validPlan(s.needs,s.save) || !Array.isArray(s.rows) ||
      s.rows.length>50000) return false
  const ids = new Set()
  for (const r of s.rows) {
    if (!r || typeof r.id!=='string' || !/^[a-zA-Z0-9-]{1,64}$/.test(r.id) || ids.has(r.id) ||
      !['income','needs','wants','savings'].includes(r.type) || !validDate(r.date) ||
      typeof r.category!=='string' || !r.category.trim() || r.category.length>40 ||
      typeof r.note!=='string' || r.note.length>100 || !Number.isSafeInteger(r.value) ||
      r.value<=0 || r.value>99999999999) return false
    ids.add(r.id)
  }
  return true
}
