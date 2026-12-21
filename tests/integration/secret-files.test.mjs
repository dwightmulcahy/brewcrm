import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const root = path.resolve(import.meta.dirname, '../..');
const pbEmail = 'owner@brewery.test', pbPassword = 'PB-file-fixture-2027!';
const crmEmail = 'sales@brewery.test', crmPassword = 'CRM-file-fixture-2027!';
const integrationToken = 'test-only-wholesale-token-2027-123456789';
const key = '0123456789abcdef0123456789abcdef';

test('real PocketBase file-backed admins and HTTPS forecast trust with no insecure fallback', { timeout: 60000 }, async () => {
  assert.ok(process.env.PB_BIN);
  const pb = path.resolve(process.env.PB_BIN);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brewcrm-secrets-ci-'));
  const trust = path.join(work, 'trust');
  fs.mkdirSync(trust, { mode: 0o700 });
  const openssl = (...args) => {
    const r = spawnSync('openssl', args, { cwd: work, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  openssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'ca.key', '-out', 'trust/ca.crt',
    '-days', '1', '-subj', '/CN=BrewStack fixture CA', '-addext', 'basicConstraints=critical,CA:TRUE');
  openssl('req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'server.key', '-out', 'server.csr',
    '-subj', '/CN=localhost');
  fs.writeFileSync(path.join(work, 'server.ext'), 'subjectAltName=DNS:localhost\nextendedKeyUsage=serverAuth\n');
  openssl('x509', '-req', '-in', 'server.csr', '-CA', 'trust/ca.crt', '-CAkey', 'ca.key',
    '-CAcreateserial', '-out', 'server.crt', '-days', '1', '-extfile', 'server.ext');
  let forwarded = 0;
  const forecast = https.createServer({
    key: fs.readFileSync(path.join(work, 'server.key')), cert: fs.readFileSync(path.join(work, 'server.crt')),
  }, (req, res) => {
    if (req.url !== '/api/v2/wholesale/projection' || req.headers.authorization !== 'Bearer ' + integrationToken) {
      res.writeHead(401).end();
      return;
    }
    forwarded++;
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      version: 2, demand: [], stocks: [], schedule: [], generated_at: new Date().toISOString(),
      fresh: true, reservation_mode: 'caller_snapshot_only',
    }));
  });
  forecast.listen(0);
  await once(forecast, 'listening');
  const posPort = forecast.address().port;
  const listener = net.createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const host = '127.0.0.1:' + listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const conf = { PATH: process.env.PATH, HOME: work, RATE_LIMITS: '0', BREWFORECAST_WHOLESALE: '1' };
  for (const [name, value] of Object.entries({
    PB_ADMIN_EMAIL: pbEmail, PB_ADMIN_PASSWORD: pbPassword, CRM_ADMIN_EMAIL: crmEmail, CRM_ADMIN_PASSWORD: crmPassword,
    CRM_TOKEN_ENCRYPTION_KEY: key, BREWFORECAST_WHOLESALE_TOKEN: integrationToken,
  })) {
    const file = path.join(work, name);
    fs.writeFileSync(file, value + '\r\n', { mode: 0o600 });
    conf[name + '_FILE'] = file;
  }
  const dirs = ['--dir=' + path.join(work, 'data'), '--migrationsDir=' + path.join(root, 'pb_migrations'),
    '--hooksDir=' + path.join(root, 'pb_hooks'), '--publicDir=' + path.join(root, 'pb_public')];
  let child;
  let captured = '';
  const stop = async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      const ended = once(child, 'exit');
      child.kill('SIGTERM');
      await ended;
    }
    child = null;
  };
  const start = async (forecastHost, mountTrust) => {
    const env = { ...conf, BREWFORECAST_URL: 'https://' + forecastHost + ':' + posPort };
    if (mountTrust) env.SSL_CERT_DIR = trust;
    child = spawn(pb, ['serve', '--http=' + host, '--hooksWatch=false', ...dirs], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', chunk => { captured += chunk; });
    child.stderr.on('data', chunk => { captured += chunk; });
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) break;
      try { if ((await fetch('http://' + host + '/health', { signal: AbortSignal.timeout(1000) })).ok) return; } catch (_) {}
      await wait(100);
    }
    const safeLog = [pbPassword, crmPassword, integrationToken, key].reduce((log, value) => log.replaceAll(value, '[redacted]'), captured);
    throw new Error('PocketBase did not become healthy: ' + safeLog.slice(-3000));
  };
  const post = (route, body, token) => fetch('http://' + host + route, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { Authorization: token } : {}) },
    body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  const login = async (collection, email, password) => {
    const response = await post('/api/collections/' + collection + '/auth-with-password', { identity: email, password });
    assert.equal(response.status, 200);
    return (await response.json()).token;
  };
  const project = async () => {
    const token = await login('users', crmEmail, crmPassword);
    const response = await post('/api/crm/v1/wholesale', { version: 2 }, token);
    assert.equal(response.status, 200);
    return (await response.json()).status;
  };
  try {
    const migration = spawnSync(pb, ['migrate', 'up', ...dirs], { env: conf, encoding: 'utf8', timeout: 15000 });
    assert.equal(migration.status, 0);
    await start('localhost', false);
    await login('_superusers', pbEmail, pbPassword);
    assert.equal(await project(), 'unavailable');
    assert.equal(forwarded, 0);
    await stop();

    await start('127.0.0.1', true);
    assert.equal(await project(), 'unavailable', 'the trusted CA does not disable hostname verification');
    assert.equal(forwarded, 0);
    await stop();

    await start('localhost', true);
    assert.equal(await project(), 'ok');
    assert.equal(forwarded, 1);
    assert.ok(![pbPassword, crmPassword, integrationToken, key].some(value => captured.includes(value)));
  } finally {
    await stop();
    await new Promise(resolve => forecast.close(resolve));
    fs.rmSync(work, { recursive: true, force: true });
  }
});
