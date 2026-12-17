import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import http from 'node:http';

const ROOT = path.resolve(import.meta.dirname, '../..');
const email = 'restart-admin@example.com', password = 'Restore-strong-2026!';
const key = '0123456789abcdef0123456789abcdef';
const settingsKey = 'abcdef0123456789abcdef0123456789';
async function port() {
  const s = net.createServer();
  s.listen(0, '127.0.0.1'); await once(s, 'listening');
  const p = s.address().port;
  await new Promise(resolve => s.close(resolve));
  return p;
}
async function eventually(fn) {
  for (let i = 0; i < 100; i++) {
    if (await fn()) return;
    await delay(150);
  }
  throw new Error('Timed out waiting for PocketBase or provider page two');
}

test('interrupted sync replay', { timeout: 120000 }, async () => {
  assert.ok(process.env.PB_BIN, 'Set PB_BIN to the checksum-verified PocketBase binary');
  const pb = path.resolve(process.env.PB_BIN);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brewcrm-restart-ci-'));
  const data = path.join(work, 'source');
  const mock = await server();
  const mockURL = 'http://127.0.0.1:' + mock.address().port;
  const base = 'http://127.0.0.1:' + await port();
  const env = {
    PATH: process.env.PATH, HOME: work, TZ: 'UTC',
    LOYVERSE_ACCESS_TOKEN:"test", LOYVERSE_BASE_URL:mockURL,
    APP_URL: base, RATE_LIMITS: '0', PB_ADMIN_EMAIL: email, PB_ADMIN_PASSWORD: password,
    PB_ENCRYPTION_KEY: settingsKey, CRM_TOKEN_ENCRYPTION_KEY: key,
  };
  let child;
  const args = dir => ['--dir=' + dir, '--migrationsDir=' + path.join(ROOT, 'pb_migrations'), '--hooksDir=' + path.join(ROOT, 'pb_hooks'), '--publicDir=' + path.join(ROOT, 'pb_public'), '--encryptionEnv=PB_ENCRYPTION_KEY'];
  const run = (...a) => {
    const result = spawnSync(pb, a, { env, encoding: 'utf8', timeout: 20000 });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  };
  const stop = async () => {
    if (!child) return;
    if (child.exitCode === null && child.signalCode === null) {
      const ended = once(child, 'exit'); child.kill('SIGTERM'); await ended;
    }
    child = null;
  };
  const start = async (dir, tokenKey = key, previousKey = "") => {
    child = spawn(pb, ['serve', '--http=' + new URL(base).host, '--hooksWatch=false', ...args(dir)], {
      env: { ...env, CRM_TOKEN_ENCRYPTION_KEY: tokenKey, CRM_TOKEN_PREVIOUS_KEY: previousKey }, stdio: ['ignore', 'ignore', 'inherit'],
    });
    await eventually(async () => {
      if (child.exitCode !== null) throw new Error('PocketBase exited during startup');
      try { return (await fetch(base + '/health', { signal: AbortSignal.timeout(1000) })).ok; } catch (_) { return false; }
    });
  };
  const call = async (method, route, token, body) => {
    const response = await fetch(base + route, {
      method, headers: { ...(token ? { Authorization: token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), redirect: 'manual', signal: AbortSignal.timeout(15000),
    });
    assert.ok(response.ok, method + ' ' + route + ': HTTP ' + response.status);
    return response.status === 204 ? null : response.json();
  };
  const login = async coll => (await call('POST', '/api/collections/' + coll + '/auth-with-password', '', { identity: email, password })).token;
  try {
    run("migrate","up",...args(data));
    await start(data);
    const auth=await login('users');
    await call('POST','/api/crm/pos/directory',auth,{changes:[{id:'abc',action:'import'}]});
    const sync=()=>call('POST','/api/crm/sync/pos',auth,{full:true});
    const interrupted=sync().catch(()=>null);
    await eventually(()=>blocked);
    const status=async()=> (await call('GET','/api/crm/status',auth)).pos;
    const first=await status();
    assert.equal(first.job.pages,1);
    const end=once(child,'exit'); child.kill('SIGKILL'); await end; child=null;
    await interrupted;
    await start(data);
    assert.equal((await status()).pendingGlobal,true);
    await assert.rejects(sync(),/HTTP 400/);
    await call('POST','/api/crm/sync/pos/cancel',auth,{id:first.job.id});
    assert.equal((await status()).job.state,'cancelled');
    const res=await sync();
    assert.equal(res.created,0);
    assert.equal(res.updatedTouches,1);
    assert.equal((await status()).job.from,first.job.from);
    assert.equal((await status()).pendingGlobal,false);
    const accounts=await call('GET','/api/collections/accounts/records',auth);
    assert.equal(accounts.items[0].order_total,25);
  } finally {
    await stop();mock.closeAllConnections();mock.close();fs.rmSync(work,{recursive:true,force:true});
  }
});
let blocked=false;
async function server(){
  const s=http.createServer((req,res)=>{
    const u=new URL(req.url,'http://localhost');
    if(u.searchParams.has('cursor')) { blocked=true; return; }
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify(u.pathname==='/customers'?{customers:[{id:'abc',name:'Test Shop'}]}:
      {receipts:[{receipt_number:'one',customer_id:'abc',total_money:25,receipt_date:new Date().toISOString()}],cursor:blocked?'':'next'}));
  });
  s.listen(0,'127.0.0.1'); await once(s,'listening');return s;
}
