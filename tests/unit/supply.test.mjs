import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRuntime} from './pbfake.mjs';
test('shared versus separate pools, stale POS, unknown counts and incomplete demand',()=>{
  const rt=createRuntime();
  const {allocate}=rt.ctx.require(rt.ctx.__hooks+'/lib/supply.js');
  const draft={beer_id:3,physical_pool:true,stock_type:'draft',volume_ml:1000};
  const can={...draft,stock_type:'can',volume_ml:3000};
  const a={event_id:'a',state:'committed',beer_id:3,package:'can',committed_ml:1500};
  const b={...a,event_id:'b',package:'sixtel',committed_ml:500};
  const events=[a,b];
  const run=(stocks,demand=events,stale=false)=>allocate({stocks,demand},events,stale);
  assert.equal(run([draft])[0].shortfall_ml,1000);
  assert.deepEqual(Array.from(run([draft,can]),p=>p.available_ml),[500,1500]);
  assert.equal(run([draft],events,true)[0].available_ml,null);
  assert.equal(run([{...draft,volume_ml:null}])[0].available_ml,null);
  assert.equal(run([draft],[a,{...b,committed_ml:0}])[0].reserved_ml,1500);
  for(const bad of [run([],events),run([draft],[a]),run([draft],[a,a]),run([draft,draft]),run([draft],[a,{...b,committed_ml:-1}])]) assert.equal(bad,null);
});

test('restock observations preserve transitions, expire alerts and ignore late replies',()=>{
  const rt=createRuntime();
  const {restocks}=rt.ctx.require(rt.ctx.__hooks+'/lib/forecast.js');
  const day=86400000;
  const observe=(n,ml=3000)=>{
    const stock={beer_id:9,stock_type:'draft',available_ml:ml};
    restocks([stock],n*day);
    return stock.restored_at;
  };
  assert.equal(observe(1),undefined);
  assert.equal(observe(2,0),undefined);
  assert.equal(observe(3,null),undefined);
  assert.equal(observe(4),new Date(4*day).toISOString());
  assert.equal(observe(3,0),undefined);
  assert.equal(observe(6),new Date(4*day).toISOString());
  assert.equal(observe(12),undefined);
  observe(13,0);
  assert.equal(observe(45),undefined);
});
