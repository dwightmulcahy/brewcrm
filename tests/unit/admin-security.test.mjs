import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime, requestEvent, ForbiddenError } from './pbfake.mjs';

test('admin peer policy rejects spoofed headers, nonmatching CIDRs and malformed configuration', () => {
  const rt = createRuntime({ env: { ADMIN_ALLOWED_NETWORKS: '192.168.7.0/24, 10.0.0.5, ::1' } });
  const reg = rt.loadHooks();
  const mw = reg.middlewares[1];
  for (const ip of ['192.168.7.9','10.0.0.5','::1','0:0:0:0:0:0:0:1']) {
    const e = requestEvent({ path: '/_/', ip });
    mw(e); assert.equal(e.nextCalls, 1);
  }
  for (const path of ['/_','/_/','/_/assets/a.js','/api/collections/_superusers/auth-with-password']) {
    const e = requestEvent({ path, ip: '198.51.100.5', headers: { 'X-Real-IP': '192.168.7.9', 'X-Forwarded-For': '10.0.0.5' } });
    assert.throws(() => mw(e), ForbiddenError);
    assert.equal(e.nextCalls, 0);
  }
  assert.throws(() => mw(requestEvent({ path: '/api/settings', superuser: true, ip: '2001:db8::1' })), ForbiddenError);
  const publicPage = requestEvent({ path: '/', ip: '198.51.100.5' });
  mw(publicPage); assert.equal(publicPage.nextCalls, 1);
  assert.match(publicPage.res.headers['Content-Security-Policy'], /script-src 'self'/);
  assert.equal(publicPage.res.headers['Referrer-Policy'], 'no-referrer');
  assert.equal(publicPage.res.headers['X-Frame-Options'], 'DENY');
  const api = requestEvent({ path: '/api/crm/status' }); mw(api);
  assert.equal(api.res.headers['Content-Security-Policy'], undefined);
  for (const raw of ['0.0.0.0/0','1.2.3','999.1.1.1','1.2.3.4/33','1.2.3.4/2/3','01.2.3.4','1.2.3.4,','::/0']) {
    rt.env.ADMIN_ALLOWED_NETWORKS = raw;
    assert.throws(() => mw(requestEvent()), /ADMIN_ALLOWED_NETWORKS/);
  }
  rt.env.ADMIN_ALLOWED_NETWORKS = '';
  const legacy = requestEvent({ path: '/_/' }); mw(legacy); assert.equal(legacy.nextCalls, 1);
});

test('explicit admin config disables trusted forwarded headers and enables native MFA only with SMTP', () => {
  const rt = createRuntime({ env: { ADMIN_ALLOWED_NETWORKS: '127.0.0.1/32' } });
  const s = rt.app.settings();
  s.trustedProxy.headers = ['X-Real-IP']; s.trustedProxy.useLeftmostIP = true;
  const reg = rt.loadHooks(); const boot = () => reg.bootstrap[0]({ next() {} });
  boot();
  assert.deepEqual(Array.from(s.superuserIPs), ['127.0.0.1/32']);
  assert.deepEqual(Array.from(s.trustedProxy.headers), []);
  assert.equal(s.trustedProxy.useLeftmostIP, false);
  const saves = rt.app.log.settingsSaves; boot(); assert.equal(rt.app.log.settingsSaves, saves);
  rt.env.ADMIN_MFA = 'yes'; assert.throws(boot, /ADMIN_MFA/);
  rt.env.ADMIN_MFA = '1'; assert.throws(boot, /SMTP/);
  const c = rt.app.defineCollection('_superusers', { mfa: { enabled: false }, otp: { enabled: false } });
  s.smtp.enabled = true;
  // Fake collection saves expect records; intercept only this collection.
  const save = rt.app.save; rt.app.save = model => model === c ? undefined : save(model);
  boot(); assert.equal(c.otp.enabled, true); assert.equal(c.mfa.enabled, true);
  boot(); assert.equal(c.mfa.enabled, true);
  rt.env.ADMIN_MFA = ''; rt.env.ADMIN_ALLOWED_NETWORKS = ''; boot();
  assert.equal(c.mfa.enabled, true); assert.equal(s.superuserIPs.length, 1);
});
