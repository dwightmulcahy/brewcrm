import { test, expect } from './fixtures.mjs';

test('CRM security headers and fonts are local', async ({ request }) => {
  const res = await request.get('/');
  expect(res.ok()).toBeTruthy();
  const headers = res.headers();
  expect(headers['content-security-policy']).toContain("script-src 'self'");
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['x-frame-options']).toBe('DENY');
  expect(await res.text()).not.toContain('fonts.googleapis.com');
});
