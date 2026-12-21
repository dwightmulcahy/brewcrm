import {test,expect} from './fixtures.mjs';

test('real BrewForecast reports physical stock separately from remaining orders',async({api})=>{
  test.skip(!process.env.E2E_FORECAST_URL,'Run through tests/integration/forecast_service.py with BrewForecast on PYTHONPATH');
  const {account}=await api.account('Private contract fixture');
  const post=(path,data)=>api.call('POST','/api/crm/'+path,data);
  const product=await post('products',{name:'Test IPA',pack:'sixtel',active:true,origin_kind:'brewed',variant_key:'fixture-keg',crc:50000,usd:110});
  const quote=await post('product-events',{account:account.id,product:product.id,kind:'quote',quantity:3,currency:'CRC'});
  const order=event=>post('v1/orders',{quote:quote.id,...event});
  async function verify(remaining){
    const {status,data}=await post('v1/wholesale',{});
    expect(status).toBe('stale-pos');
    expect(data.stocks.find(s=>s.physical_pool && s.stock_type==='draft').volume_ml).toBe(78240);
    expect(data.allocation.find(s=>s.stock_type==='draft')).toMatchObject({
      volume_ml:78240,reserved_ml:remaining*19560,available_ml:null,shortfall_ml:null
    });
    expect(data.demand.map(d=>[d.event_id,d.committed_ml])).toEqual(remaining?[[quote.id,remaining*19560]]:[]);
  }
  await order({kind:'commit',quantity:3,key:'contract-commit-001'});
  await verify(3);
  expect((await post('v1/wholesale',{version:2})).status).toBe('delivery-date-required');
  await order({kind:'delivery_date',delivery_date:'2027-01-15',key:'contract-date-00001'});
  async function verifyDated(remaining) {
    const {status,data}=await post('v1/wholesale',{version:2});
    expect(status).toBe('stale-pos');
    expect(data.version).toBe(2);
    expect(data.reservation_mode).toBe('caller_snapshot_only');
    expect(data.stocks.find(s=>s.stock_type==='draft')).toMatchObject({
      physical_ml:78240,committed_ml:remaining*19560,available_to_promise_ml:null
    });
    expect(data.demand.map(d=>[d.event_id,d.delivery_date,d.committed_ml])).toEqual(
      remaining?[[quote.id,'2027-01-15',remaining*19560]]:[]
    );
  }
  await verifyDated(3);
  const mapping=await post('variant-history',{variant:'fixture-keg',pack:'sixtel',product:product.id,effective:'2020-01-01'});
  const preview=await post('v1/wholesale',{probes:[mapping.id]});
  expect(preview.data.demand.find(d=>d.event_id==='sample-0')).toMatchObject({state:'potential',committed_ml:0,beer_id:1});
  expect(preview.data.allocation.find(p=>p.stock_type==='draft').reserved_ml).toBe(58680);
  await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',external_id:'loyverse:fixture-1',occurred_at:new Date().toISOString(),amount:50000,pos_lines:JSON.stringify([{variant:'fixture-keg',quantity:1,currency:'CRC',unit:50000}])},'super');
  const delivery={kind:'deliver',key:'contract-delivery-01',receipt:'fixture-1',asset:'K-1',due:'2027-01-02',quantity:1};
  const results=await Promise.all([order(delivery),order(delivery)]);
  expect(results.map(r=>r.status).sort()).toEqual(['duplicate','ok']);
  await verify(2);
  await verifyDated(2);
  await order({kind:'cancel',key:'contract-cancel-001',quantity:2});
  await verify(0);
  await verifyDated(0);
});
