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
