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
