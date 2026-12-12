import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

const ROOT = path.resolve(import.meta.dirname, '../..');
const email = 'admin-policy@example.com', password = 'Test-secure-2026!';
const forged = { 'X-Real-IP': '127.0.0.2', 'X-Forwarded-For': '127.0.0.2' };

test('real PocketBase peer restrictions, proxy spoof resistance, rate limit and MFA', { timeout: 90000 }, async () => {
  assert.ok(process.env.PB_BIN);
  const pb = path.resolve(process.env.PB_BIN);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brewcrm-security-ci-'));
  const listener = net.createServer(); listener.listen(0, '127.0.0.1'); await once(listener, 'listening');
  const base = 'http://127.0.0.1:' + listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const env = { PATH: process.env.PATH, HOME: work, TZ: 'UTC', APP_URL: base, PB_ADMIN_EMAIL: email, PB_ADMIN_PASSWORD: password, RATE_LIMITS: '1' };
  const dirs = ['--dir=' + path.join(work,'data'), '--migrationsDir=' + path.join(ROOT,'pb_migrations'), '--hooksDir=' + path.join(ROOT,'pb_hooks'), '--publicDir=' + path.join(ROOT,'pb_public')];
  const run = (...args) => { const x = spawnSync(pb,args,{env,encoding:'utf8',timeout:20000}); assert.equal(x.status,0,x.stderr || x.stdout); };
  let child;
  const stop = async () => {
    if (!child) return;
    if (child.exitCode === null && child.signalCode === null) { const done = once(child,'exit'); child.kill('SIGTERM'); await done; }
    child = null;
  };
  const start = async extra => {
    child = spawn(pb,['serve','--http='+new URL(base).host,'--hooksWatch=false',...dirs],{env:{...env,...extra},stdio:['ignore','ignore','inherit']});
    for (let i=0;i<100;i++) {
      if (child.exitCode !== null) throw new Error('Security fixture server failed');
      try { if ((await fetch(base+'/health',{signal:AbortSignal.timeout(1000)})).ok) return; } catch (_) {}
      await delay(150);
    }
    throw new Error('Security fixture startup timed out');
  };
  const request = (route, { method='GET', headers={}, body }={}) => fetch(base+route,{method,headers:{...headers,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(10000)});
  const login = (coll, headers={}, pw=password) => request('/api/collections/'+coll+'/auth-with-password',{method:'POST',headers,body:{identity:email,password:pw}});
  try {
    run('migrate','up',...dirs); run('superuser','upsert',email,password,dirs[0]);
    await start({ADMIN_ALLOWED_NETWORKS:'127.0.0.1/32'});
    assert.equal((await request('/_/')).status,200);
    const auth = await login('_superusers'); assert.equal(auth.status,200);
    const token = (await auth.json()).token;
    const settings = await request('/api/settings',{headers:{Authorization:token}});
    assert.equal(settings.status,200);
    const cfg = await settings.json();
    assert.deepEqual(cfg.superuserIPs,['127.0.0.1/32']);
    assert.deepEqual(cfg.trustedProxy.headers,[]);
    await stop();
    await start({ADMIN_ALLOWED_NETWORKS:'127.0.0.2/32'});
    assert.equal((await request('/_/',{headers:forged})).status,403);
    assert.equal((await login('_superusers',forged)).status,403);
    assert.equal((await request('/api/settings',{headers:{...forged,Authorization:token}})).status,403);
    assert.equal((await login('users',forged)).status,200);
    // Forwarded headers cannot evade the native password attempt rate limit.
    let denied = false;
    for (let i=0;i<12;i++) {
      const res = await login('users',{'X-Real-IP':'198.51.100.'+(i+1)},'incorrect-password-2026');
      if(res.status===429) { denied=true; break; }
      assert.equal(res.ok,false);
    }
    assert.equal(denied,true,'password rate limit must apply across forged headers');
    await stop();
    await start({ADMIN_ALLOWED_NETWORKS:'127.0.0.1/32',ADMIN_MFA:'1',SMTP_HOST:'127.0.0.1',SMTP_PORT:'2525',SMTP_SENDER_ADDRESS:'noreply@example.com'});
    const mfa = await login('_superusers');
    assert.equal(mfa.ok,false,'password alone must not issue a superuser session');
    const challenge = await mfa.json();
    assert.ok(challenge.mfaId || challenge.data?.mfaId,'native MFA challenge ID required');
    assert.equal(challenge.token,undefined);
  } finally { await stop(); fs.rmSync(work,{recursive:true,force:true}); }
});
