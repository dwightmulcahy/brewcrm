import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=readFileSync('pb_public/app.js','utf8');
const report=runInNewContext(src.slice(src.indexOf('const purchaseDay ='),src.indexOf('async function variantLookup'))+src.slice(src.indexOf('function backtestRows('),src.indexOf('function accountSignals('))+'\nbacktestRows');
test('walk-forward reporting keeps training dates outside the filter and excludes future purchases',()=>{
  const accounts=[{id:'own',owner:'rep'}];
  const rows=[1,3,5,8,10,10,13,28].map(n=>({occurred_at:'2024-01-'+String(n).padStart(2,'0')+'T12:00:00Z',amount:20,account:'own',external_id:'loyverse:'+n}));
  const now=Date.parse('2024-01-15');
  assert.equal(report(rows,accounts,'2024-01-10','2024-01-10',now)[0].join(','),'own,rep,1,0.00,1.00,0.00');
  assert.equal(report(rows.reverse(),accounts,'','',now)[0].join(','),'own,rep,2,0.50,1.00,0.50');
  assert.equal(report(rows,[],null,null,now).length,0);
});

const pace=runInNewContext(src.slice(src.indexOf('function monthPace('),src.indexOf('function historicalPace('))+src.slice(src.indexOf('function paceRows('),src.indexOf('function backtestRows('))+'\npaceRows');
test('pace report flags deviations only after a week and withholds unsupported comparisons',()=>{
  const deal={account:'a',value:200,currency:'CRC',est_liters_month:100};
  const run=(day,unknown=false,currency='CRC')=>pace([{id:'a',owner:'o'},{id:'b'}],[deal],[{account:'a',months:new Map([['2026-04',{net:5000,liters:90,unknown}]])}],day,currency);
  assert.equal(run('2026-04-01')[0].at(-1),'early');
  const rows=run('2026-04-15');
  assert.equal(rows.length,1);
  assert.equal(rows[0][9],'above');
  assert.equal(rows[0].at(-1),'below');
  assert.equal(run('2026-04-15',true,'USD')[0].filter(n=>n==='unavailable').length,2);
});
