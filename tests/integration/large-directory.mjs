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

test('large directory restart benchmark', { timeout: 120000 }, async () => {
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
      ...(body ? { body: JSON.stringify(body) } : {}), redirect: 'manual', signal: AbortSignal.timeout(90000),
    });
    assert.ok(response.ok, method + ' ' + route + ': HTTP ' + response.status);
    return response.status === 204 ? null : response.json();
  };
  const login = async coll => (await call('POST', '/api/collections/' + coll + '/auth-with-password', '', { identity: email, password })).token;
  try {
    const legacy=path.join(work,'legacy');
    fs.mkdirSync(legacy);
    for(const file of fs.readdirSync(path.join(ROOT,'pb_migrations')).filter(f=>/^173[01]\d+_/.test(f)&&f<'1731400000')){
      fs.copyFileSync(path.join(ROOT,'pb_migrations',file),path.join(legacy,file));
    }
    fs.writeFileSync(path.join(legacy,'1731300001_fixture.js'),`
      migrate(app=>{
        for(const [name,id] of [["First","shop0"],["Second","shop0"],["Third","shop1"],["Fourth",""],["Fifth",""]]){
          const row=new Record(app.findCollectionByNameOrId("accounts"));
          row.set("name",name);row.set("pos_customer_id",id);app.save(row);
        }
      },()=>{});
    `);
    run("migrate","up",...args(data).map(a=>a.startsWith('--migrationsDir=')?'--migrationsDir='+legacy:a));
    run("migrate","up",...args(data));
    run("superuser","upsert",email,password,"--dir="+data,"--encryptionEnv=PB_ENCRYPTION_KEY");
    await start(data);
    const auth=await login('users');
    const admin=await login('_superusers');
    const before=await call('GET','/api/collections/accounts/records',auth);
    assert.equal(before.totalItems,5);
    assert.equal(before.items.filter(a=>a.pos_pending==='shop0'&&!a.pos_customer_id).length,2);
    assert.equal(before.items.filter(a=>!a.pos_pending&&!a.pos_customer_id).length,2);
    assert.equal(before.items.find(a=>a.name==='Third').pos_customer_id,'shop1');
    await assert.rejects(call('POST','/api/collections/accounts/records',admin,{name:'Collision',pos_customer_id:'shop1'}),/HTTP 400/);
    async function review(refresh=false){
      const t=performance.now();
      const response=await call('POST','/api/crm/pos/directory',auth,{refresh});
      assert.equal(response.rows.length,12501);
      assert.equal(response.rows[0].matches.length,2);
      assert.equal(response.rows[1].status,'Linked');
      assert.equal(response.rows.at(-1).id,'shop12500');
      console.log('review ms',Math.round(performance.now()-t),'provider calls',calls);
    }
    await review();
    assert.equal(calls,51);
    await review();
    assert.equal(calls,51);
    await stop();
    await start(data);
    await review();
    assert.equal(calls,51);
    await review(true);
    assert.equal(calls,102);
  } finally {
    await stop();mock.closeAllConnections();mock.close();fs.rmSync(work,{recursive:true,force:true});
  }
});
let calls=0;
async function server(){
  const s=http.createServer((req,res)=>{
    const u=new URL(req.url,'http://localhost');
    calls++;
    const start=Number(u.searchParams.get('cursor')||0);
    const customers=Array.from({length:Math.min(250,12501-start)},(_,i)=>({id:'shop'+(start+i),name:'Cafe '+(start+i),email:'user'+(start+i)+'@example.invalid'}));
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({customers,cursor:start+250<12501?String(start+250):''}));
  });
  s.listen(0,'127.0.0.1'); await once(s,'listening');return s;
}
