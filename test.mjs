import assert from 'node:assert/strict'
import {amount,summary,scenario,validDate,validBackup} from './math.mjs'
assert.equal(amount('5.1'),510)
assert.equal(amount('23,04'),2304)
for(const x of ['-1','1e4','1.333','','Infinity','1,000']) assert.equal(amount(x),0)
const month=(income,needs,wants,savings)=>summary(Object.entries({income,needs,wants,savings}).map(([type,value])=>({type,value})),50,30)
assert.deepEqual(month(500000,100000,50000,10000),{
 income:500000,needs:100000,wants:50000,savings:10000,balance:340000,expenses:150000,
 needsCap:250000,wantsCap:100000,goal:150000,gap:140000,flexible:50000,availableToSave:140000})
assert.equal(month(100,70,5,0).availableToSave,25)
assert.equal(month(100,70,5,0).flexible,0)
assert.equal(month(100,0,0,40).flexible,10)
assert.equal(month(0,100,0,0).balance,-100)
for(let i=0;i<500;i++){
 const x=month(i,0,0,0)
 assert.equal(x.needsCap+x.wantsCap+x.goal,i)
}
assert.equal(scenario(17.95,20,15),305.15)
assert.equal(scenario(-4,20,10),null)
assert.equal(scenario(8,10,100),null)
assert(!validDate('2025-02-29'))
assert(validDate('2024-02-29'))
const row={id:'1',category:'Bills',note:'',date:'2026-01-01',type:'needs',value:1000}
const good={version:1,needs:50,save:30,rows:[row]}
assert(validBackup(good))
for(const bad of [{rows:[row,row]},{save:55},{rows:[{...row,value:1.5}]},{rows:[{...row,type:'fake'}]}]) assert(!validBackup({...good,...bad}))
console.log('Ledger, allocation, dates, valuation and backup checks passed.')

import {validData,normalize,saved,payments,datesDue,readReceipt,performance} from './extras.mjs'
import {setup,openBox,seal} from './vault.js'
const migrated=normalize(good)
assert(validData(migrated))
const rent={id:'rent',name:'Rent',type:'needs',cycle:'Monthly',start:'2024-01-31',cost:125000,paused:false}
assert.deepEqual(datesDue(rent,'2024-02'),['2024-02-29'])
assert.deepEqual(datesDue(rent,'2025-02'),['2025-02-28'])
assert.deepEqual(datesDue({...rent,paused:true},'2024-02'),[])
assert.equal(datesDue({...rent,cycle:'Weekly'},'2024-03').length,4)
assert.deepEqual(datesDue({...rent,cycle:'Yearly',start:'2024-02-29'},'2025-02'),['2025-02-28'])
const paid={...row,bill:rent.id,due:'2024-02-29'}
const household={...migrated,rows:[paid],bills:[rent]}
assert(validData(household))
assert.equal(payments(household,'2024-02')[0].paid.id,paid.id)
assert(!validData({...household,rows:[paid,{...paid,id:'second'}]}))
assert(!validData({...migrated,holdings:[{}]}))
assert(!validData({...migrated,goals:[{name:'',target:0}]}))
assert.equal(saved({rows:[{goal:'trip',value:4500},row]},{id:'trip',initial:20000}),24500)
assert.deepEqual(performance([{qty:2.5,cost:5000,quote:6000,dividend:300}]),{basis:12500,market:15000,dividends:300,gain:2800,percent:22.4})
assert.equal(performance([]).percent,null)
assert.deepEqual(readReceipt('Merchant: Test Cafe\n12 May 2026\nTotal RM 1,234.50\nBalance RM 5,000.00'),{value:123450,merchant:'Test Cafe',date:'2026-05-12'})
assert.equal(readReceipt('No total').value,0)
const active=await setup('test-only secret string')
const sealed=await seal(active,household)
assert.equal(JSON.stringify(sealed).includes('Rent'),false)
assert.deepEqual((await openBox(sealed,'test-only secret string')).data,household)
await assert.rejects(openBox(sealed,'incorrect phrase'))
console.log('Schedules, goals, positions, OCR parsing, migration and encrypted storage passed.')
