import { test, expect } from './fixtures.mjs';

test('OAuth callback rejects an administrator demoted after authorization starts', async ({ api, request }) => {
  const email = 'oauth-revoked@brewery.cr', password = 'Cerveza-strong-2026!x';
  const user = await api.newUser(email, password, { must_change_password: false, role: 'administrator' });
  const token = await api.login('users', email, password);
  const start = await request.get('/api/crm/google/auth-url', { headers: { Authorization: token } });
  expect(start.ok()).toBeTruthy();
  const state = new URL((await start.json()).url).searchParams.get('state');
  await api.call('PATCH', '/api/collections/users/records/' + user.id, { role: 'salesperson' }, 'super');
  const cb = await request.get('/api/crm/google/callback?code=CODE&state=' + encodeURIComponent(state), { maxRedirects: 0 });
  expect(cb.status()).toBe(302);
  expect(decodeURIComponent(cb.headers().location)).toContain('Administrator access required');
  const replay = await request.get('/api/crm/google/callback?code=CODE&state=' + encodeURIComponent(state), { maxRedirects: 0 });
  expect(decodeURIComponent(replay.headers().location)).toContain('Invalid or expired OAuth state');
});
