import {test,expect} from './fixtures.mjs';
test('wholesale ledger is disabled by default and cannot be written through REST',async({api,request})=>{
  const {account}=await api.account('Wholesale ledger disabled');
  const product=await api.call('POST','/api/crm/products',{name:'Ledger test',pack:'sixtel',active:true,origin_kind:'brewed',variant_key:'ledger-fixture',crc:50000,usd:110});
  const q=await api.call('POST','/api/crm/product-events',{account:account.id,product:product.id,kind:'quote',quantity:2,currency:'CRC'});
  expect((await api.call('POST','/api/crm/v1/orders',{quote:q.id,kind:'status'})).status).toBe('disabled');
  const token=await api.token();
  const response=await request.post('/api/collections/wholesale_ledger/records',{headers:{Authorization:token},data:{event_key:'forged',quote:q.id,payload:'{}',actor:'forged',sequence:1}});
  expect(response.ok()).toBeFalsy();
});
