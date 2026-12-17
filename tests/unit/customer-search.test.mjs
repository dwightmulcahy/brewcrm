import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('large directory reuses page results and preserves selection across sorts',()=>{
  const source=readFileSync('pb_public/app.js','utf8');
  const lookup=runInNewContext(source.slice(source.indexOf('function customerLookup('),source.indexOf('async function customersView('))+'\ncustomerLookup');
  const rows=Array.from({length:12501},(_,i)=>({id:String(i),label:'Bar '+i,owner:String(i),
    status:i?'Unlinked':'Linked',total_visits:i,last_visit:i===1?'2026-10-01':''}));
  const start=performance.now();
  const search=lookup(rows,new Map([['0','Café Oro']]));
  const first=search('','All','label');
  assert.equal(first.length,12501);
  for(let i=0;i<501;i++) assert.equal(search('','All','label'),first);
  console.log('Index, initial sort and 501 page lookups (ms)',performance.now()-start);
  assert.deepEqual(search('oro','Linked','label'),[rows[0]]);
  assert.equal(search('oro','Unlinked','label').length,0);
  assert.equal(search('','All','total_visits')[0],rows[12500]);
  assert.equal(search('','All','last_visit')[0],rows[1]);
  assert.equal(rows[0].id,'0');
});
