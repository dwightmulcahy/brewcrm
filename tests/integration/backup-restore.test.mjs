import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { startMockServer } from '../e2e/mock-server.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const email = 'backup-admin@example.com', password = 'Restore-strong-2026!';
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
  throw new Error('Timed out waiting for PocketBase or backup archive');
}

test('native backup restores records and encrypted credentials into an isolated database', { timeout: 120000 }, async () => {
  assert.ok(process.env.PB_BIN, 'Set PB_BIN to the checksum-verified PocketBase binary');
  const pb = path.resolve(process.env.PB_BIN);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brewcrm-backup-ci-'));
  const data = path.join(work, 'source'), restored = path.join(work, 'restored');
  const mock = await startMockServer(0);
  const mockURL = 'http://127.0.0.1:' + mock.address().port;
  const base = 'http://127.0.0.1:' + await port();
  const env = {
    PATH: process.env.PATH, HOME: work, TZ: 'UTC',
    APP_URL: base, RATE_LIMITS: '0', PB_ADMIN_EMAIL: email, PB_ADMIN_PASSWORD: password,
    PB_ENCRYPTION_KEY: settingsKey, CRM_TOKEN_ENCRYPTION_KEY: key,
    GOOGLE_CLIENT_ID: 'fixture', GOOGLE_CLIENT_SECRET: 'fixture',
    GOOGLE_TOKEN_URL: mockURL + '/token', GMAIL_BASE_URL: mockURL,
    BACKUP_CRON: '0 3 * * *', BACKUP_KEEP: '7',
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
  const create = (coll, token, body) => call('POST', '/api/collections/' + coll + '/records', token, body);
  const record = (coll, token, id) => call('GET', '/api/collections/' + coll + '/records/' + id, token);
  try {
    // Create a pre-role installation, including data written before the upgrade.
    const legacy = path.join(work, 'legacy');
    fs.mkdirSync(legacy);
    for (const file of ['1730700000_init_crm.js', '1730800000_password_policy.js']) {
      fs.copyFileSync(path.join(ROOT, 'pb_migrations', file), path.join(legacy, file));
    }
    fs.writeFileSync(path.join(legacy, '1730800001_fixture.js'), `
      migrate(app => {
        const account = new Record(app.findCollectionByNameOrId("accounts"));
        account.set("name", "Pre-upgrade account");
        app.save(account);
      }, () => {});
    `);
    run('migrate', 'up', ...args(data).map(a => a.startsWith('--migrationsDir=') ? '--migrationsDir=' + legacy : a));
    run('migrate', 'up', ...args(data));
    run('superuser', 'upsert', email, password, '--dir=' + data, '--encryptionEnv=PB_ENCRYPTION_KEY');
    await start(data);
    let user = await login('users'), admin = await login('_superusers');
    const before = await call('GET', '/api/collections/accounts/records', user);
    assert.equal(before.items[0].name, 'Pre-upgrade account');
    const settings = await call('GET', '/api/settings', admin);
    assert.equal(settings.backups.cron, '0 3 * * *');
    assert.equal(settings.backups.cronMaxKeep, 7);
    const account = await create('accounts', user, { name: 'Recovery fixture account' });
    const deal = await create('deals', user, { account: account.id, title: 'Recovery fixture deal', stage: 'prospect' });
    const touch = await create('touches', user, { account: account.id, deal: deal.id, type: 'visit', summary: 'Recovery fixture activity', occurred_at: new Date().toISOString() });
    const auth = await call('GET', '/api/crm/google/auth-url', user);
    const state = new URL(auth.url).searchParams.get('state');
    const callback = await fetch(base + '/api/crm/google/callback?code=CODE&state=' + encodeURIComponent(state), { redirect: 'manual' });
    assert.equal(callback.status, 302);
    assert.match(callback.headers.get('location'), /google=connected$/);
    const status = () => call('GET', '/api/crm/status', user);
    assert.equal((await status()).google.connected, true);
    const list = await call('GET', '/api/collections/kv/records?filter=' + encodeURIComponent('key="google:tokens"'), admin);
    assert.equal(list.items.length, 1);
    const tokenId = list.items[0].id;
    // Simulate a pre-encryption installation and require migration before backup.
    await call("PATCH", "/api/collections/kv/records/" + tokenId, admin, { value: JSON.stringify({ refresh_token: "legacy-fixture-refresh", access_token: "legacy-fixture-access", email: "brewer@example.com", expires_at: Date.now() + 3600000 }) });
    assert.equal((await status()).google.connected, true);
    const ciphertext = (await record("kv", admin, tokenId)).value;
    assert.ok(!ciphertext.includes("legacy-fixture-refresh"));
    assert.match(ciphertext, /^enc:v1:/);
    await call('POST', '/api/backups', admin, { name: 'recovery-fixture.zip' });
    const archive = path.join(data, 'backups', 'recovery-fixture.zip');
    await eventually(async () => fs.existsSync(archive) && spawnSync('unzip', ['-tq', archive], { stdio: 'ignore' }).status === 0);
    await stop();
    fs.mkdirSync(restored);
    assert.equal(spawnSync('unzip', ['-q', archive, '-d', restored]).status, 0);
    assert.ok(fs.existsSync(path.join(restored, 'data.db')), 'backup archive contains database');
    await start(restored, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    user = await login('users'); admin = await login('_superusers');
    assert.equal((await status()).google.credential_error, true);
    assert.equal((await record('kv', admin, tokenId)).value, ciphertext);
    await stop();
    await start(restored);
    user = await login('users'); admin = await login('_superusers');
    assert.equal((await record('accounts', user, before.items[0].id)).name, 'Pre-upgrade account');
    assert.equal((await record('accounts', user, account.id)).name, account.name);
    assert.equal((await record('deals', user, deal.id)).title, deal.title);
    assert.equal((await record('touches', user, touch.id)).summary, touch.summary);
    assert.equal((await status()).google.connected, true);
    assert.equal((await status()).google.email, 'brewer@example.com');
    assert.equal((await record('kv', admin, tokenId)).value, ciphertext);
    assert.equal((await call('GET', '/api/settings', admin)).backups.cronMaxKeep, 7);
    await stop();
    const newKey = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    await start(restored, newKey, key);
    user = await login("users"); admin = await login("_superusers");
    assert.equal((await status()).google.connected, true);
    const rotated = (await record("kv", admin, tokenId)).value;
    assert.match(rotated, /^enc:v1:/);
    assert.notEqual(rotated, ciphertext);
    await stop();
    await start(restored, newKey);
    user = await login("users"); admin = await login("_superusers");
    assert.equal((await status()).google.connected, true);
    assert.equal((await record("kv", admin, tokenId)).value, rotated);
  } finally {
    await stop();
    await new Promise(resolve => mock.close(resolve));
    fs.rmSync(work, { recursive: true, force: true });
  }
});
