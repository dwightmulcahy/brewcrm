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
