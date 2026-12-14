import { test, expect } from './fixtures.mjs';

test('REST authorization denies salesperson deletion and self-promotion', async ({ api, request }) => {
  const email = 'role-test@brewery.cr', password = 'Cerveza-strong-2026!x';
  const user = await api.newUser(email, password, { must_change_password: false, role: 'salesperson' });
  const a = await api.create('accounts', { name: 'Role boundary account' });
  const token = await api.login('users', email, password);
  const headers = { Authorization: token };
  const del = await request.delete('/api/collections/accounts/records/' + a.id, { headers });
  expect(del.ok()).toBeFalsy();
  const patch = await request.patch('/api/collections/users/records/' + user.id, { headers, data: { role: 'administrator' } });
  if (patch.ok()) expect((await patch.json()).role).toBe('salesperson');
  const denied = await request.post('/api/crm/google/disconnect', { headers });
  expect(denied.status()).toBe(403);
  const stillThere = await request.get('/api/collections/accounts/records/' + a.id, { headers });
  expect(stillThere.ok()).toBeTruthy();
});

test('CRM admin cannot forge imported POS receipts or modify trusted receipt provenance',async({api,request})=>{
  const {account}=await api.account('Receipt provenance fixture');
  const headers={Authorization:await api.token()};
  const data={account:account.id,type:'order',source:'loyverse',external_id:'loyverse:fake',occurred_at:new Date().toISOString(),amount:100,pos_lines:'[]'};
  expect((await request.post('/api/collections/touches/records',{headers,data})).status()).toBe(403);
  const receipt=await api.call('POST','/api/collections/touches/records',data,'super');
  const url='/api/collections/touches/records/'+receipt.id;
  expect((await request.patch(url,{headers,data:{amount:1}})).status()).toBe(403);
  expect((await request.delete(url,{headers})).status()).toBe(403);
  expect((await api.call('GET',url)).amount).toBe(100);
});
