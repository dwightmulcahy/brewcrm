import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=readFileSync('pb_public/app.js','utf8');
const predict=runInNewContext(src.slice(src.indexOf('function purchaseCadence('),src.indexOf('async function productHistory('))+'\npurchaseCadence');
const day=86400000, start=Date.parse('2026-01-01T12:00:00Z');
const sale=(d,amount=10)=>({amount,occurred_at:new Date(start+d*day).toISOString()});

test('local dates, sparse histories, late purchases and variable intervals',()=>{
  const rows=[sale(0),sale(14),sale(28),sale(28.7),sale(30,-1),sale(80)];
  assert.equal(predict(rows,start+61*day),null);
  const p=predict([...rows,sale(42)],start+61*day);
  assert.deepEqual([p.count,p.typical,p.expected,p.overdue,p.confidence],[4,14,'2026-02-26',5,'Low']);
  assert.equal(predict([0,2,4,6,8,10,100].map(d=>sale(d)),start+101*day).confidence,'Low');
});

test('walk forward without future observations and compare median with last interval and mean',()=>{
  for(const gaps of [Array(12).fill(14),[14,14,28,14,14,14,28,14,14,14,28,14]]){
    const days=[0];
    for(const gap of gaps) days.push(days.at(-1)+gap);
    const errors=[0,0,0];
    for(let i=3;i<gaps.length;i++){
      const p=predict(days.slice(0,i+1).map(d=>sale(d)),start+days[i]*day);
      [p.typical,gaps[i-1],p.average].forEach((n,j)=>errors[j]+=Math.abs(n-gaps[i]));
      if(i===6 && gaps[2]===14) assert.equal(p.confidence,'Moderate');
    }
    assert.equal(errors[0],gaps[2]===14?0:28);
    console.log('Synthetic MAE days (median, last, mean)',errors.map(e=>e/(gaps.length-3)));
  }
});

const aggregate=runInNewContext(src.slice(src.indexOf('const purchaseDay ='),src.indexOf('async function variantLookup'))+src.slice(src.indexOf('function observedPurchases('),src.indexOf('function purchaseReport('))+'\nobservedPurchases');
test('signed imported totals, same-receipt variants, exclusions and rolling local windows',()=>{
  const receipt=(days,amount,lines)=>({...sale(-days,amount),id:String(days),pos_lines:JSON.stringify(lines)});
  const line={variant:'V',quantity:2};
  const map={find:v=>v==='V'?{milliliters:500,product:'p',pack:'draft'}:v==='X'?{milliliters:0}:null};
  const {windows,preferences,months}=aggregate([receipt(0,100,[line,line]),receipt(29,-10,[{...line,quantity:-1}]),receipt(30,20,[{variant:'X',quantity:1}]),receipt(60,10,[]),receipt(90,5,[{variant:'missing'}]),receipt(365,1,null),receipt(-1,50,[line])],map,start);
  assert.deepEqual(Array.from(windows,r=>r.net),[9000,11000,12000,12500,12600]);
  assert.deepEqual(Array.from(windows,r=>r.unknown),[0,0,1,2,3]);
  assert.equal(windows[0].refunds,1000);
  assert.equal(windows[0].liters,1.5);
  assert.equal(preferences[0].receipts.size,1);
  assert.equal(months.get('2026-01').items[0].cents,10000);
});

const pace=runInNewContext(src.slice(src.indexOf('function monthPace('),src.indexOf('function paceReport('))+'\nmonthPace');
test('calendar pace respects leap years, missing mappings, overachievement and currencies',()=>{
  const deal={stage:'recurring',currency:'CRC',value:100,est_liters_month:29};
  const goals=[deal,{...deal,stage:'lost'},{...deal,stage:'dormant'}];
  const m=pace(goals,{net:11000,liters:14},'CRC','2024-02-14');
  assert.equal(m.volume.expected,14);
  assert.equal(m.volume.remaining,15);
  assert.equal(m.revenue.remaining,0);
  assert.equal(m.active.length,1);
  const mixed=pace([...goals,{...deal,currency:'USD'}],{unknown:1},'CRC','2026-02-28');
  assert.equal(mixed.elapsed,1);
  assert.equal(mixed.revenue,null);
  assert.equal(mixed.volume,null);
  assert.equal(pace([],null,'CRC','2026-01-01').volume,null);
});

const health=runInNewContext(src.slice(src.indexOf('const purchaseDay ='),src.indexOf('async function variantLookup'))+src.slice(src.indexOf('function customerHealth('),src.indexOf('function healthReport('))+'\ncustomerHealth');
test('health ignores future data, excludes missing denominators and never marks sparse accounts lost',()=>{
  const score=(rows,config)=>health(rows,predict(rows,start),config,start);
  assert.equal(score([sale(-1)]),null);
  const recent=[-21,-14,-7,0].map(d=>sale(d));
  assert.equal(score(recent,'0,50,50'),null);
  assert.equal(score(recent,'bad').label,'Healthy');
  const growing=[...recent,sale(-91),sale(-95),sale(-181),sale(1,-5000)];
  assert.equal(score(growing,'0,0,50').label,'Growing');
  assert.equal(score([...growing,sale(-2,-100)],'0,0,50').label,'At risk');
  assert.equal(score([-150,-140,-130,-120].map(d=>sale(d))).label,'Dormant');
  assert.equal(score([-45,-35,-25,-15].map(d=>sale(d))).label,'Needs attention');
  assert.equal(score([-43,-33,-23,-13].map(d=>sale(d))).label,'Stable');
});

const historyPace=runInNewContext(src.slice(src.indexOf('function monthPace('),src.indexOf('function paceReport('))+'\nhistoricalPace');
test('historical comparisons never use later estimates or incomplete months',()=>{
  const deals=[{estimate_history:JSON.stringify([{day:'2026-01-16',est_liters_month:40,value:100},{day:'2026-02-01',est_liters_month:80,value:200}])}];
  const months=new Map(['01','02','03'].map(m=>['2026-'+m,{liters:20,net:20000}]));
  const result=historyPace(deals,months,'2026-03-22','CRC');
  assert.equal(result.length,1);
  assert.equal(result[0].volume.achieved,50);
  assert.equal(result[0].revenue.achieved,200);
});

const orderEstimate=runInNewContext(src.slice(src.indexOf('const purchaseDay ='),src.indexOf('async function variantLookup'))+src.slice(src.indexOf('function expectedOrder('),src.indexOf('function salesOverview('))+'\nexpectedOrder');
test('next-order medians group same-day orders and condition on observed elapsed time',()=>{
  const data=[0,10,20,30,45,60,75,75].map(d=>({...sale(d),pos_lines:JSON.stringify([{variant:'can',quantity:2}])}));
  const map={find:()=>({milliliters:500})};
  const row=orderEstimate(data,{elapsed:11},map,3);
  assert.equal(row.examples,3);
  assert.equal(row.within,0);
  assert.equal(row.cents,1000);
  assert.equal(row.liters,1);
  assert.equal(orderEstimate(data,{elapsed:11},map,4).within,3);
  data.at(-1).pos_lines='invalid';
  assert.equal(orderEstimate(data,{elapsed:11},map,4).liters,null);
});

const signals=runInNewContext(src.slice(src.indexOf('const purchaseDay ='),src.indexOf('async function variantLookup'))+src.slice(src.indexOf('function observedPurchases('),src.indexOf('function customerHealth('))+src.slice(src.indexOf('function monthPace('),src.indexOf('function historicalPace('))+src.slice(src.indexOf('function accountSignals('),src.indexOf('function reorderContacts('))+'\naccountSignals');
test('decline evidence respects incomplete mappings, package substitutions and partial months',()=>{
  const now=Date.parse('2026-04-15T12:00:00Z');
  const row=(age,variant)=>({id:String(age),amount:20,occurred_at:new Date(now-age*day).toISOString(),pos_lines:JSON.stringify([{quantity:1,variant}])});
  const prior=[100,120,140].map(n=>row(n,'ipa'));
  const mappings={find:v=>v==='unknown'?null:{name:v,product_name:v,product:v.split('-')[0],pack:v,milliliters:1000}};
  const reasons=rows=>signals(rows,mappings,[{stage:'recurring',est_liters_month:20,value:0}],{elapsed:2,typical:20},'CRC',now).join(' ');
  const result=reasons([...prior,row(2,'lager')]);
  for(const phrase of ['Frequency fell','Mapped volume fell','Below monthly pace','No ipa']) assert.ok(result.includes(phrase));
  assert.doesNotMatch(reasons([...prior,row(2,'ipa-can')]),/No ipa/);
  assert.doesNotMatch(reasons([...prior,row(2,'unknown')]),/No ipa|Mapped volume|Below monthly/);
  assert.match(signals(prior,mappings,[],{elapsed:100,typical:20},'CRC',now).join(' '),/Reactivation/);
});

const evidence=runInNewContext(src.slice(src.indexOf('const purchaseDay ='),src.indexOf('async function variantLookup'))+src.slice(src.indexOf('function expectedOrder('),src.indexOf('function salesOverview('))+'\nreorderEvidence');
test('reorder evidence combines same-day variants and excludes occasional formats',()=>{
  const receipts=[0,10,20,30,40,50,60,60].map(d=>({...sale(d),pos_lines:JSON.stringify([{variant:'k',quantity:2},{variant:'can',quantity:d===20?6:0}])}));
  const map={find:v=>({product:'ipa',pack:v,milliliters:500})};
  const result=evidence(receipts,{elapsed:1},map,7);
  assert.equal(result.likely.length,1);
  assert.equal(result.likely[0].quantity,2);
  assert.equal(result.likely[0].frequency,6);
  assert.equal(result.order.within,0);
  assert.equal(evidence(receipts,{elapsed:1},map,14).order.within,6);
});

const loadDashboard=runInNewContext(src.slice(src.indexOf('const purchaseDay ='),src.indexOf('async function variantLookup'))+src.slice(src.indexOf('async function dashboardReceipts('),src.indexOf('route("sales",'))+'\ndashboardReceipts');
test('large dashboard keeps old headers and hydrates only the last six active days',async()=>{
  const older=Array.from({length:50000},(_,i)=>({...sale(-200-Math.floor(i/100)),account:String(i%100),external_id:'loyverse:'+i,id:String(i)}));
  let requested=0;
  const rows=await loadDashboard({getFullList:async({filter,fields})=>{
    if(filter.includes('occurred_at')) return filter.includes('>=')?[]:older;
    assert.equal(fields,'id,pos_lines');
    const ids=filter.split(" || ").map(term=>term.split("'")[1]);
    assert.ok(ids.length<=40);
    requested+=ids.length;
    return ids.map(id=>({id,pos_lines:'[]'}));
  }},start);
  assert.equal(rows.length,50000);
  assert.equal(requested,600);
  assert.equal(rows[599].pos_lines,'[]');
  assert.equal(rows[600].pos_lines,undefined);
});

test('two same-month gaps require adjacent activity and lower trust without changing baseline',()=>{
  const rows=['2024-03-01','2024-05-01','2025-03-01','2025-05-01','2026-02-22','2026-03-01','2026-03-08','2026-03-15','2026-03-22','2026-03-29'].map(day=>({amount:50,occurred_at:day+'T14:00:00Z'}));
  const now=Date.parse('2026-04-07T12:00:00Z');
  assert.equal(predict(rows,now).seasonal,true);
  assert.equal(predict(rows.slice(1),now).seasonal,false);
  assert.equal(predict([...rows,{amount:1,occurred_at:'2026-04-01T18:00:00Z'}],now).seasonal,false);
  const drift=predict([0,10,20,30,45,60,75].map(d=>sale(d)),start+76*day);
  assert.equal(drift.drift,true);
  assert.equal(drift.confidence,'Low');
});
