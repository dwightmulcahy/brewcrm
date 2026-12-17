import { test, describe } from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import { createRuntime, requestEvent, authUser, Record, BadRequestError, ForbiddenError, HOOKS as HOOKS_DIR } from './pbfake.mjs';

function boot(env = {}, routes = []) {
  const rt = createRuntime({ env, routes });
  const reg = rt.loadHooks();
  const route = (method, p) => {
    const r = reg.routes.find((x) => x.method === method && x.path === p);
    assert.ok(r, `route ${method} ${p}`);
    return r;
  };
  const recordHook = (hook, col) => reg.record.filter((x) => x.hook === hook && x.cols.includes(col)).map((x) => x.fn);
  return { rt, reg, route, recordHook, crm: rt.lib() };
}

describe('registration', () => {
  test('every CRM route except the public ones requires auth', () => {
    const { reg } = boot();
    const open = new Set(['/health', '/api/crm/public-config', '/api/crm/google/callback']);
    for (const r of reg.routes) {
      assert.strictEqual(r.mw.some((m) => m && m.requireAuth), !open.has(r.path), r.path);
    }
    assert.deepEqual(reg.cron.map((c) => [c.name, c.spec]), [['crm_gmail_sync', '*/15 * * * *'], ['crm_pos_sync', '7 * * * *'], ['crm_dormant_sweep', '15 6 * * *'], ['crm_reminders', '*/15 * * * *']]);
  });
});

describe('bootstrap from .env', () => {
  const admin = { PB_ADMIN_EMAIL: ' Owner@Brewery.CR\r', PB_ADMIN_PASSWORD: 'Brew-pass-2026!x\r' };
  const run = (rt, reg) => { const e = { nextCalls: 0, next() { this.nextCalls++; } }; reg.bootstrap[0](e); return e; };

  test('applies settings and creates the CRM admin once', () => {
    const { rt, reg, crm } = boot({ ...admin, APP_URL: 'https://crm.x' });
    const e = run(rt, reg);
    assert.strictEqual(e.nextCalls, 1);
    assert.strictEqual(rt.app.settings().meta.appURL, 'https://crm.x');
    const u = rt.app.rows('users')[0];
    assert.deepEqual([u.email, u.password, u.verified, u.must_change_password, u.name], ['owner@brewery.cr', 'Brew-pass-2026!x', true, false, 'Admin']);
    assert.ok(crm.kvGet('bootstrap:admin_fingerprint', ''));
    const saves = rt.app.log.saves;
    run(rt, reg);
    assert.strictEqual(rt.app.log.saves, saves, 'unchanged .env does not touch the user');
  });

  test('re-applies a changed .env password but keeps in-app changes otherwise', () => {
    const { rt, reg } = boot(admin);
    run(rt, reg);
    rt.app.rows('users')[0].password = 'changed-in-app-2026';
    run(rt, reg);
    assert.strictEqual(rt.app.rows('users')[0].password, 'changed-in-app-2026');
    rt.env.PB_ADMIN_PASSWORD = 'New-env-pass-2027!';
    run(rt, reg);
    assert.strictEqual(rt.app.rows('users')[0].password, 'New-env-pass-2027!');
    assert.strictEqual(rt.app.rows('users').length, 1);
  });

  test('refuses weak passwords with a JSON error, and skips when unset or before migrations', () => {
    const weak = boot({ PB_ADMIN_EMAIL: 'carlos@x.cr', PB_ADMIN_PASSWORD: 'carlos12' });
    run(weak.rt, weak.reg);
    assert.strictEqual(weak.rt.app.rows('users').length, 0);
    const line = JSON.parse(weak.rt.stdout[0]);
    assert.strictEqual(line.level, 'ERROR');
    assert.match(line.message, /too weak .*needs at least 12 characters.*contains the email name/);

    const none = boot();
    run(none.rt, none.reg);
    assert.strictEqual(none.rt.app.rows('users').length, 0);

    const early = boot(admin);
    const orig = early.rt.app.findCollectionByNameOrId;
    early.rt.app.findCollectionByNameOrId = (n) => { if (n === 'users') throw new Error('no such collection'); return orig(n); };
    assert.doesNotThrow(() => run(early.rt, early.reg));
  });

  test('logs failures instead of crashing startup', () => {
    const { rt, reg } = boot(admin);
    rt.app.settings = () => { throw new Error('settings broken'); };
    rt.app.failNextSave('users');
    run(rt, reg);
    const msgs = rt.stdout.map((l) => JSON.parse(l));
    assert.deepEqual(msgs.map((m) => [m.level, m.message, m.detail]), [
      ['ERROR', 'could not apply settings from .env', 'settings broken'],
      ['ERROR', 'could not create CRM user from PB_ADMIN_EMAIL', 'save failed for users'],
    ]);
  });
});

describe('users: password policy hooks', () => {
  const usersRecord = (rt, data) => new Record(rt.app.findCollectionByNameOrId('users'), data);

  test('create: enforces policy and makes the password temporary unless the admin says otherwise', () => {
    const { rt, recordHook } = boot();
    const [create] = recordHook('onRecordCreateRequest', 'users');
    const rec = usersRecord(rt, { email: 'ana@x.cr' });
    assert.throws(() => create(requestEvent({ body: { email: 'ana@x.cr', password: 'short' }, record: rec })), BadRequestError);
    const e = requestEvent({ body: { password: 'Kq7vT2mXpL9wR4nZbH6c' }, record: rec });
    create(e);
    assert.deepEqual([rec.get('must_change_password'), e.nextCalls], [true, 1]);
    const rec2 = usersRecord(rt, { email: 'b@x.cr' });
    create(requestEvent({ body: { email: 'b@x.cr', password: 'Kq7vT2mXpL9wR4nZbH6c', must_change_password: false }, record: rec2 }));
    assert.strictEqual(rec2.get('must_change_password'), undefined, 'explicit choice is kept');
    assert.throws(() => create(requestEvent({ body: null, record: usersRecord(rt, { email: 'c@x.cr' }) })), /Password needs/);
  });

  test('update: admin resets flag the password; self-change clears it; users cannot clear it otherwise', () => {
    const { rt, recordHook } = boot();
    const [update] = recordHook('onRecordUpdateRequest', 'users');
    const existing = authUser(rt.app, { email: 'ana@x.cr', must_change_password: true });
    const fresh = () => rt.app.findRecordById('users', existing.id);

    const self = fresh();
    self.set('must_change_password', false);
    update(requestEvent({ body: { must_change_password: false, name: 'Ana' }, record: self }));
    assert.strictEqual(self.get('must_change_password'), true, 'reverted to the stored value');

    assert.throws(() => update(requestEvent({ body: { password: 'Same-pass-2026!', oldPassword: 'Same-pass-2026!' }, record: fresh() })), /different from the current one/);
    assert.throws(() => update(requestEvent({ body: { password: 'weak', oldPassword: 'x' }, record: fresh() })), /Password needs/);
    const changed = fresh();
    update(requestEvent({ body: { password: 'Mine-own-pass-77', oldPassword: 'Temp-pass-2026!' }, record: changed }));
    assert.strictEqual(changed.get('must_change_password'), false);

    const byAdmin = fresh();
    byAdmin.set('must_change_password', false);
    update(requestEvent({ superuser: true, body: { password: 'Admin-reset-9988' }, record: byAdmin }));
    assert.strictEqual(byAdmin.get('must_change_password'), true);
    const adminChoice = fresh();
    adminChoice.set('must_change_password', false);
    update(requestEvent({ superuser: true, body: { password: 'Admin-reset-9988', must_change_password: false }, record: adminChoice }));
    assert.strictEqual(adminChoice.get('must_change_password'), false);
    const adminEdit = fresh();
    adminEdit.set('must_change_password', false);
    update(requestEvent({ superuser: true, body: { must_change_password: false }, record: adminEdit }));
    assert.strictEqual(adminEdit.get('must_change_password'), false, 'admins may untick the flag');
    const noBody = fresh();
    assert.doesNotThrow(() => update(requestEvent({ body: null, record: noBody })));
  });

  test('confirm reset: enforces policy and clears the flag', () => {
    const { rt, recordHook } = boot();
    const [confirm] = recordHook('onRecordConfirmPasswordResetRequest', 'users');
    const rec = usersRecord(rt, { email: 'ana@x.cr', must_change_password: true });
    assert.throws(() => confirm(requestEvent({ body: { password: 'short' }, record: rec })), BadRequestError);
    assert.throws(() => confirm(requestEvent({ body: null, record: rec })), BadRequestError);
    const e = requestEvent({ body: { password: 'Reset-by-email-42' }, record: rec });
    confirm(e);
    assert.deepEqual([rec.get('must_change_password'), e.nextCalls], [false, 1]);
  });
});

describe('access log middleware', () => {
  const mw = (env = {}) => { const b = boot(env); return { ...b, use: b.reg.middlewares[0] }; };
  test('one logwatch JSON line per request with level by status', () => {
    const { rt, use } = mw();
    for (const [status, level] of [[200, 'INFO'], [404, 'WARNING'], [503, 'ERROR'], [0, 'INFO']]) {
      const e = requestEvent({ method: 'GET', path: '/x', status, headers: { 'User-Agent': 'UA' }, ip: '198.51.100.9' });
      use(e);
      const line = JSON.parse(rt.stdout.at(-1));
      assert.deepEqual([line.level, line.status_code, line.path, line.client, line.user_agent, line.method, line.api_key], [level, status || 200, '/x', '198.51.100.9', 'UA', 'GET', null]);
      assert.ok(line.duration_ms >= 0);
    }
  });
  test('logs thrown errors with their status and rethrows; ACCESS_LOG=0 is silent', () => {
    const { rt, use } = mw();
    const goErr = Object.assign(new Error('wrapped'), { value: { status: 401 } });
    for (const [err, want] of [[goErr, 401], [new ForbiddenError('no'), 403], [new Error('boom'), 500]]) {
      const e = requestEvent({ path: '/api/crm/status' });
      e.next = () => { throw err; };
      assert.throws(() => use(e), (x) => x === err);
      assert.strictEqual(JSON.parse(rt.stdout.at(-1)).status_code, want);
    }
    const broken = requestEvent();
    broken.realIP = () => { throw new Error('no ip'); };
    assert.doesNotThrow(() => use(broken));
    const quiet = mw({ ACCESS_LOG: '0' });
    const e = requestEvent();
    quiet.use(e);
    assert.deepEqual([quiet.rt.stdout.length, e.nextCalls], [0, 1]);
  });
});

describe('routes', () => {
  test('health and public config', () => {
    const { route, rt } = boot({ SMTP_HOST: 'x' });
    assert.deepEqual(route('GET', '/health').handler(requestEvent()).body, { status: 'ok' });
    rt.app.settings().smtp.enabled = true;
    assert.deepEqual(route('GET', '/api/crm/public-config').handler(requestEvent()).body, { password_reset: true, password_min: 12, password_long: 16 });
  });

  test('status, and temporary-password users are blocked from every guarded route', () => {
    const { route, rt, reg } = boot();
    const flagged = authUser(rt.app, { must_change_password: true });
    assert.strictEqual(route('GET', '/api/crm/status').handler(requestEvent({ auth: flagged })).status, 200);
    const guarded = reg.routes.filter((r) => r.path.startsWith('/api/crm/') && !['/api/crm/status', '/api/crm/public-config', '/api/crm/google/callback'].includes(r.path));
    assert.strictEqual(guarded.length, 22);
    for (const r of guarded) assert.throws(() => r.handler(requestEvent({ auth: flagged })), ForbiddenError, r.path);
  });

  test('build info: build.json fields + server start time; tolerates missing/garbled files', () => {
    const buildJson = path.resolve(HOOKS_DIR, '..', 'build.json');
    const rt = createRuntime({ files: { [buildJson]: JSON.stringify({ edition: 'web', version: '1.2.0', commit: 'abc1234', pocketbase: '0.40.6', builtAt: '2026-11-06T10:00:00.000Z' }) } });
    const reg = rt.loadHooks();
    reg.bootstrap[0]({ next() {} });
    const get = () => reg.routes.find((r) => r.path === '/api/crm/build').handler(requestEvent({ auth: authUser(rt.app) })).body;
    const info = get();
    assert.match(info.started_at, /^\d{4}-\d\d-\d\dT/);
    assert.deepEqual({ ...info, started_at: '' }, { version: '1.2.0', commit: 'abc1234', edition: 'web', pocketbase: '0.40.6', built_at: '2026-11-06T10:00:00.000Z', started_at: '' });
    for (const raw of [undefined, 'not json', 'null', JSON.stringify({ version: 7, commit: 1, edition: [], pocketbase: {}, builtAt: 0 })]) {
      const r2 = createRuntime({ files: raw === undefined ? {} : { [buildJson]: raw } });
      const info2 = r2.lib().buildInfo();
      assert.deepEqual(info2, { version: 'dev', commit: '', edition: '', pocketbase: '', built_at: '', started_at: '' });
    }
    const r3 = createRuntime();
    r3.app.store = () => { throw new Error('no store'); };
    assert.doesNotThrow(() => r3.lib().markStarted());
    assert.strictEqual(r3.lib().buildInfo().started_at, '');
  });

  test('leads: search, enrich, convert', () => {
    const { route, rt } = boot({ GOOGLE_PLACES_API_KEY: 'k' }, [
      { match: /searchText/, reply: () => ({ json: { places: [{ id: 'p1', displayName: { text: 'Bar' }, formattedAddress: 'A, Escazú, Costa Rica' }] } }) },
      { match: /\/v1\/places\/p1/, reply: () => ({ json: { internationalPhoneNumber: '+506 2222', websiteUri: 'https://bar.cr' } }) },
    ]);
    const me = authUser(rt.app);
    assert.throws(() => route('POST', '/api/crm/leads/search').handler(requestEvent({ auth: me, body: { query: ' ab ' } })), /Query too short/);
    assert.throws(() => route('POST', '/api/crm/leads/search').handler(requestEvent({ auth: me, body: null })), /Query too short/);
    const s = route('POST', '/api/crm/leads/search').handler(requestEvent({ auth: me, body: { query: 'bar en Escazú', pageToken: null } }));
    assert.strictEqual(s.body.created, 1);
    const leadId = rt.app.rows('leads')[0].id;
    const en = route('POST', '/api/crm/leads/{id}/enrich').handler(requestEvent({ auth: me, pathValues: { id: leadId } }));
    assert.deepEqual(en.body, { phone: '+506 2222', website: 'https://bar.cr' });
    const cv = route('POST', '/api/crm/leads/{id}/convert').handler(requestEvent({ auth: me, pathValues: { id: leadId } }));
    assert.strictEqual(cv.body.existing, false);
    assert.strictEqual(rt.app.rows('accounts')[0].phone, '+506 2222');
    const rt2 = boot({ GOOGLE_PLACES_API_KEY: 'k' }, [{ match: /\/v1\/places\//, reply: () => ({ json: {} }) }]);
    const lead = new Record(rt2.rt.app.findCollectionByNameOrId('leads'), { place_id: 'p2' });
    rt2.rt.app.save(lead);
    assert.deepEqual(rt2.route('POST', '/api/crm/leads/{id}/enrich').handler(requestEvent({ auth: authUser(rt2.rt.app), pathValues: { id: lead.id } })).body, { phone: '', website: '' });
  });

  test('google: auth url, callback outcomes, disconnect, sync', () => {
    const env = { GOOGLE_CLIENT_ID: 'cid', GMAIL_BASE_URL: 'http://g', GOOGLE_TOKEN_URL: 'http://t' };
    const { route, rt, crm } = boot(env, [
      { method: 'POST', match: 'http://t', reply: () => ({ json: { access_token: 'AT', refresh_token: 'RT', expires_in: 3600 } }) },
      { match: 'http://g/gmail/v1/users/me/profile', reply: () => ({ json: { emailAddress: 'me@x.cr' } }) },
    ]);
    const me = authUser(rt.app, { role: "administrator" });
    const url = new URL(route('GET', '/api/crm/google/auth-url').handler(requestEvent({ auth: me })).body.url);
    const cb = route('GET', '/api/crm/google/callback').handler;
    assert.strictEqual(cb(requestEvent({ query: { error: 'access_denied' } })).redirect, '/#/settings?google=access_denied');
    assert.match(cb(requestEvent({ query: { code: 'C', state: 'bad' } })).redirect, /^\/#\/settings\?google=Invalid%20or%20expired/);
    crm.googleAuthUrl(me.id);
    const ok = cb(requestEvent({ query: { code: 'C', state: crm.kvGet('google:oauth_state', {}).state } }));
    assert.strictEqual(ok.redirect, '/#/settings?google=connected');
    assert.ok(url.searchParams.get('state'));
    // the initial sync fails (contacts exist, no messages route) and is logged, not fatal
    rt.app.save(new Record(rt.app.findCollectionByNameOrId('contacts'), { email: 'a@bar.cr', account: 'x' }));
    crm.googleAuthUrl(me.id);
    const ok2 = cb(requestEvent({ query: { code: 'C', state: crm.kvGet('google:oauth_state', {}).state } }));
    assert.strictEqual(ok2.redirect, '/#/settings?google=connected');
    assert.strictEqual(JSON.parse(rt.stdout.find((l) => l.includes('initial gmail sync failed'))).level, 'ERROR');
    assert.throws(() => route('POST', '/api/crm/sync/gmail').handler(requestEvent({ auth: me })), /Could not reach/);
    assert.deepEqual(route('POST', '/api/crm/google/disconnect').handler(requestEvent({ auth: me })).body, { ok: true });
    assert.strictEqual(crm.kvGet('google:tokens', null), null);
    assert.deepEqual(route('POST', '/api/crm/sync/gmail').handler(requestEvent({ auth: me })).body, { skipped: 'gmail not connected' });
    const plainErr = boot(env);
    const plainAdmin = authUser(plainErr.rt.app, { role: 'administrator' });
    plainErr.crm.kvSet('google:oauth_state', { state: 's', user: plainAdmin.id, collection: 'users', exp: Date.now() + 1e5 });
    const r = plainErr.route('GET', '/api/crm/google/callback').handler(requestEvent({ query: { code: 'C', state: 's' } }));
    assert.match(r.redirect, /google=Could%20not%20reach/);
  });

  test('pos: customers and sync', () => {
    const { route, rt } = boot({ LOYVERSE_ACCESS_TOKEN: 't' }, [{ match: /customers/, reply: () => ({ json: { customers: [{ id: 'C1', name: 'Bar' }] } }) }]);
    const me = authUser(rt.app);
    assert.strictEqual(route('GET', '/api/crm/pos/customers').handler(requestEvent({ auth: me, query: { q: 'bar' } })).body[0].id, 'C1');
    assert.deepEqual(route('POST', '/api/crm/sync/pos').handler(requestEvent({ auth: me })).body, { updated: 0, note: 'no accounts linked to Loyverse customers' });
  });
});

describe('record hooks', () => {
  test('touches: defaults, user stamp, side effects (errors logged)', () => {
    const { rt, recordHook } = boot();
    const t = new Record(rt.app.findCollectionByNameOrId('touches'), {});
    recordHook('onRecordCreate', 'touches')[0](requestEvent({ record: t }));
    assert.strictEqual(t.get('source'), 'manual');
    assert.ok(t.get('occurred_at'));
    const t2 = new Record(rt.app.findCollectionByNameOrId('touches'), { source: 'gmail', occurred_at: 'x' });
    recordHook('onRecordCreate', 'touches')[0](requestEvent({ record: t2 }));
    assert.deepEqual([t2.get('source'), t2.get('occurred_at')], ['gmail', 'x']);

    const me = authUser(rt.app);
    const stamp = recordHook('onRecordCreateRequest', 'touches')[0];
    const t3 = new Record(rt.app.findCollectionByNameOrId('touches'), {});
    stamp(requestEvent({ auth: me, record: t3 }));
    assert.strictEqual(t3.get('user'), me.id);
    const t4 = new Record(rt.app.findCollectionByNameOrId('touches'), { user: 'other' });
    stamp(requestEvent({ auth: me, record: t4 }));
    stamp(requestEvent({ auth: null, record: t4 }));
    assert.strictEqual(t4.get('user'), me.id);

    const after = recordHook('onRecordAfterCreateSuccess', 'touches')[0];
    const acc = new Record(rt.app.findCollectionByNameOrId('accounts'), { name: 'Bar' });
    rt.app.save(acc);
    const e = requestEvent({ record: new Record(rt.app.findCollectionByNameOrId('touches'), { account: acc.id, type: 'visit', occurred_at: new Date().toISOString() }), app: rt.app });
    after(e);
    assert.ok(rt.app.rows('accounts')[0].last_touch_at);
    after(requestEvent({ record: new Record(rt.app.findCollectionByNameOrId('touches'), { account: 'missing' }), app: rt.app }));
    assert.match(rt.stdout.at(-1), /touch side-effects failed/);
  });

  test('deals: default stage and stage_changed_at only when the stage changes', () => {
    const { rt, recordHook } = boot();
    const d = new Record(rt.app.findCollectionByNameOrId('deals'), {});
    recordHook('onRecordCreate', 'deals')[0](requestEvent({ record: d }));
    assert.strictEqual(d.get('stage'), 'prospect');
    const d2 = new Record(rt.app.findCollectionByNameOrId('deals'), { stage: 'proposal' });
    recordHook('onRecordCreate', 'deals')[0](requestEvent({ record: d2 }));
    assert.strictEqual(d2.get('stage'), 'proposal');
    rt.app.save(d2);
    const upd = recordHook('onRecordUpdate', 'deals')[0];
    const same = rt.app.findRecordById('deals', d2.id);
    same.set('stage_changed_at', 'forged');
    upd(requestEvent({ record: same }));
    assert.strictEqual(same.get('stage_changed_at'), d2.get('stage_changed_at'));
    const moved = rt.app.findRecordById('deals', d2.id);
    moved.set('stage', 'lost');
    upd(requestEvent({ record: moved }));
    assert.equal(JSON.parse(moved.get('stage_history'))[0].stage, 'proposal');
  });

  test('accounts: relinking POS resets backfill; owner stamp for accounts and deals', () => {
    const { rt, recordHook } = boot();
    const a = new Record(rt.app.findCollectionByNameOrId('accounts'), { pos_customer_id: 'C1', pos_backfilled: true });
    rt.app.save(a);
    const upd = recordHook('onRecordUpdate', 'accounts')[0];
    const same = rt.app.findRecordById('accounts', a.id);
    upd(requestEvent({ record: same }));
    assert.strictEqual(same.get('pos_backfilled'), true);
    const relinked = rt.app.findRecordById('accounts', a.id);
    relinked.set('pos_customer_id', 'C2');
    upd(requestEvent({ record: relinked }));
    assert.strictEqual(relinked.get('pos_backfilled'), false);

    const owner = recordHook('onRecordCreateRequest', 'accounts').at(-1);
    assert.strictEqual(recordHook('onRecordCreateRequest', 'deals')[0], owner);
    const me = authUser(rt.app);
    const n = new Record(rt.app.findCollectionByNameOrId('accounts'), {});
    owner(requestEvent({ auth: me, record: n }));
    assert.strictEqual(n.get('owner'), me.id);
    const kept = new Record(rt.app.findCollectionByNameOrId('accounts'), { owner: 'x' });
    owner(requestEvent({ auth: me, record: kept }));
    owner(requestEvent({ record: kept }));
    assert.strictEqual(kept.get('owner'), 'x');
  });
});

describe('cron jobs', () => {
  test('log results as INFO and failures as ERROR', () => {
    const { rt, reg } = boot({ LOYVERSE_ACCESS_TOKEN: 't' });
    rt.app.save(new Record(rt.app.findCollectionByNameOrId('accounts'), { pos_customer_id: 'C1' }));
    for (const c of reg.cron) c.fn();
    const lines = rt.stdout.map((l) => JSON.parse(l));
    assert.deepEqual(lines.map((l) => [l.level, l.message]), [['INFO', 'gmail sync'], ['ERROR', 'loyverse sync failed'], ['INFO', 'dormant sweep']]);
    assert.deepEqual(lines[0].detail, { skipped: 'gmail not connected' });
    rt.app.findRecordsByFilter = () => { throw new Error('db locked'); };
    reg.cron[2].fn();
    assert.deepEqual(JSON.parse(rt.stdout.at(-1)).detail, 'db locked');
    reg.cron[0].fn();
    assert.strictEqual(JSON.parse(rt.stdout.at(-1)).message, 'gmail sync');
    rt.lib().kvSet('google:tokens', { access_token: 'AT', expires_at: Date.now() + 1e6 });
    reg.cron[0].fn();
    assert.strictEqual(JSON.parse(rt.stdout.at(-1)).message, 'gmail sync failed');
  });
});

test('configured bootstrap account is promoted without resetting its changed password', () => {
  const { rt, reg, crm } = boot({ PB_ADMIN_EMAIL: 'owner@x.cr', PB_ADMIN_PASSWORD: 'Strong-pass-2026!' });
  reg.bootstrap[0]({ next() {} });
  const user = rt.app.rows('users')[0];
  user.role = '';
  user.password = 'changed-in-app-2027';
  reg.bootstrap[0]({ next() {} });
  assert.equal(rt.app.rows('users')[0].role, 'administrator');
  assert.equal(rt.app.rows('users')[0].password, 'changed-in-app-2027');
});
test('separate CRM administrator credentials take precedence', () => {
  const { rt, reg } = boot({ PB_ADMIN_EMAIL: 'root@x.cr', PB_ADMIN_PASSWORD: 'Strong-pass-2026!', CRM_ADMIN_EMAIL: 'sales@x.cr', CRM_ADMIN_PASSWORD: 'Other-pass-2027!' });
  reg.bootstrap[0]({ next() {} });
  assert.equal(rt.app.rows('users')[0].email, 'sales@x.cr');
  assert.equal(rt.app.rows('users')[0].role, 'administrator');
});
test('ordinary users cannot promote themselves or manage the shared mailbox', () => {
  const { rt, recordHook, route, crm } = boot();
  const me = authUser(rt.app, { role: 'salesperson' });
  const record = rt.app.findRecordById('users', me.id);
  record.set('role', 'administrator');
  recordHook('onRecordUpdateRequest', 'users')[0](requestEvent({ auth: me, record, body: { role: 'administrator' } }));
  assert.equal(record.getString('role'), 'salesperson');
  for (const [method, p] of [['GET','/api/crm/google/auth-url'],['POST','/api/crm/google/disconnect'],['POST','/api/crm/sync/gmail']]) {
    assert.throws(() => route(method,p).handler(requestEvent({ auth: me })), ForbiddenError);
    assert.throws(() => route(method,p).handler(requestEvent({ auth: authUser(rt.app, { role: 'manager', email: 'manager@x.cr' }) })), ForbiddenError);
  }
  assert.throws(() => crm.requireAdministrator({ auth: null }), ForbiddenError);
  assert.doesNotThrow(() => crm.requireAdministrator({ auth: new Record({ name: '_superusers' }) }));
});

test('partial separate administrator configuration never mixes credentials', () => {
  const { rt, reg } = boot({ PB_ADMIN_EMAIL: 'root@x.cr', PB_ADMIN_PASSWORD: 'Strong-pass-2026!', CRM_ADMIN_EMAIL: 'sales@x.cr' });
  reg.bootstrap[0]({ next() {} });
  assert.equal(rt.app.rows('users').length, 0);
  assert.match(rt.stdout.at(-1), /refusing mixed credentials/);
});

test('digests isolate owners, respect local day and reserve once even on mail failure', () => {
  const {rt, route, crm} = boot();
  const app = rt.app;
  const user = authUser(app, {verified:true});
  const second = authUser(app, {verified:true, email:'other@example.org'});
  const read = auth => route('GET','/api/crm/reminders').handler(requestEvent({auth})).body;
  const write = (auth, body) => route('POST','/api/crm/reminders').handler(requestEvent({auth,body}));
  assert.equal(read(user).enabled, false);
  assert.throws(() => write(user, { enabled:true, hour:24 }), /Invalid/);
  assert.throws(() => read(new Record({name:'_superusers'}, {})), /CRM users/);
  const pref = {enabled:true, hour:0, zone:'America/Costa_Rica', language:'es'};
  write(user, {...pref, user:second.id});
  assert.equal(read(second).enabled, false);
  const run = rt.ctx.require(path.join(HOOKS_DIR,'lib/reminders.js')).run;
  const now = Date.parse('2026-12-11T06:00:00Z');
  const sent = [];
  rt.ctx.MailerMessage = class { constructor(o) { Object.assign(this,o); } };
  app.newMailClient = () => ({send: msg => sent.push(msg)});
  app.settings().smtp.enabled = true;
  app.save(new Record(app.findCollectionByNameOrId('accounts'), {owner:user.id, next_followup_at:'2026-12-11 05:59:59Z', last_order_at:'2026-01-01 00:00:00Z'}));
  for (const owner of [user.id, second.id]) app.save(new Record(app.findCollectionByNameOrId('deals'), {owner, next_followup_at:'2026-12-11 06:00:00Z'}));
  run(now);
  rt.env.CRM_REMINDERS = '1';
  run(now - 1);
  assert.equal(sent.length,0);
  run(now);
  run(now);
  assert.equal(sent.length,1);
  assert.equal(sent[0].to[0].address,user.email());
  assert.match(sent[0].text,/Vencidos: 1\nHoy: 1\nCuentas inactivas: 1/);
  assert.equal(crm.kvGet('digest:'+user.id+':2026-12-11'), 'sent');
  write(user, {...pref,enabled:false});
  write(second, {...pref,zone:'UTC',hour:6,language:'en'});
  app.newMailClient = () => ({send: () => {throw Error('private');}});
  run(now);
  run(now);
  assert.equal(rt.stdout.length,1);
  assert.doesNotMatch(rt.stdout[0],/private/);
});

test('catalog prices round in minor units and quote snapshots survive edits', () => {
  const {rt,route} = boot();
  for (const name of ['products','product_events']) rt.app.defineCollection(name);
  const admin = authUser(rt.app,{role:'manager'}), rep = authUser(rt.app);
  const call = (path,auth,body) => route('POST','/api/crm/'+path).handler(requestEvent({auth,body})).body;
  const base = {name:'IPA',pack:'sixtel',origin_kind:'brewed',active:true,crc:'1999.995',usd:'1.005'};
  assert.throws(()=>call('products',rep,base),ForbiddenError);
  assert.throws(()=>call('products',admin,{...base,crc:'-1'}),BadRequestError);
  assert.throws(()=>call('products',admin,{...base,pack:'unknown'}),BadRequestError);
  const {id} = call('products',admin,base);
  const quote = {account:'a',kind:'quote',quantity:3,product:id,currency:'USD'};
  const save = data=>call('product-events',rep,{...quote,...data});
  assert.equal(save({}).total_minor,303);
  assert.equal(save({currency:'CRC'}).total_minor,600000);
  assert.throws(()=>save({currency:'EUR'}),BadRequestError);
  assert.throws(()=>save({quantity:Number.MAX_SAFE_INTEGER}),BadRequestError);
  save({kind:'tap_on'});
  call('products',admin,{...base,id,usd:'3.00',pack:'can'});
  assert.throws(()=>save({kind:'tap_off'}),BadRequestError);
  assert.equal(save({}).total_minor,900);
  assert.equal(rt.app.rows('product_events')[0].total_minor,303);
  call('products',admin,{...base,id,active:false});
  assert.throws(()=>save({}),BadRequestError);
});

test('CSV dry run, mapping, duplicates, owner exports, injection and merge guards', () => {
  const {rt,route} = boot();
  rt.app.defineCollection('product_events');
  const admin = authUser(rt.app,{role:'manager'}), rep = authUser(rt.app);
  const call = (body,auth=admin)=>route('POST','/api/crm/accounts/transfer').handler(requestEvent({auth,body})).body;
  const input = {csv:'Business,contact,email\r\n"=1, ""Cafe""",Ana,a@x.cr\nBar,,\nBar,,',mapping:{name:'business'}};
  assert.throws(()=>call({action:'import',...input},rep),ForbiddenError);
  for (const csv of ['name\n"oops','name\nx"y','name,name\na,b','bad\nb']) assert.throws(()=>call({action:'preview',csv}),BadRequestError);
  assert.throws(()=>call({action:'bad'}),BadRequestError);
  assert.throws(()=>call({action:'preview',csv:null}),BadRequestError);
  assert.deepEqual(call({action:'preview',...input}).preview.map(r=>r.create),[true,true,false]);
  assert.equal(rt.app.rows('accounts').length,0);
  assert.throws(()=>call({action:'import',csv:'name,email\nTest,bad'}),BadRequestError);
  call({action:'import',...input});
  assert.ok(call({action:'import',...input}).preview.every(r=>!r.create&&!r.add));
  assert.equal(rt.app.rows('contacts').length,1);
  assert.match(call({action:'export'}).csv,/"'=1, ""Cafe"""/);
  assert.doesNotMatch(call({action:'export'},rep).csv,/Cafe/);
  const [a,b] = rt.app.rows('accounts');
  const merge = {action:'merge',from:a.id,into:b.id};
  assert.throws(()=>call({...merge,into:a.id}),BadRequestError);
  a.pos_customer_id='A'; b.pos_customer_id='B';
  assert.throws(()=>call(merge),BadRequestError);
  b.pos_customer_id='';
  call(merge);
  assert.equal(rt.app.rows('contacts')[0].account,b.id);
  assert.equal(rt.app.rows('accounts')[0].pos_customer_id,'A');
});

test('wholesale v1 retries safely, snapshots variants and rejects stale responses',()=>{
  const secret='z'.repeat(36);
  const data={version:1,stocks:[],schedule:[],capacity:[],demand:[],generated_at:new Date().toISOString()};
  let response={json:data};
  const {rt,route}=boot({},[{match:/projection$/,reply:(cfg,n)=>{
    assert.equal(cfg.headers.Authorization,'Bearer '+secret);
    assert.equal(cfg.timeout,5);
    if (n===1) throw Error('offline');
    return response;
  }}]);
  const admin=authUser(rt.app,{role:'administrator'});
  const run=(body={},auth=admin)=>route('POST','/api/crm/v1/wholesale').handler(requestEvent({body,auth})).body;
  assert.throws(()=>run({},authUser(rt.app)),ForbiddenError);
  assert.equal(run().status,'disabled');
  rt.env.BREWFORECAST_WHOLESALE='1';
  assert.equal(run().status,'unconfigured');
  assert.equal(rt.httpCalls.length,0);
  Object.assign(rt.env,{BREWFORECAST_URL:'https://forecast.local',BREWFORECAST_WHOLESALE_TOKEN:secret});
  for(const name of ['product_events','products']) rt.app.defineCollection(name);
  const product=new Record(rt.app.findCollectionByNameOrId('products'),{variant_key:'v1'});
  rt.app.save(product);
  const q=new Record(rt.app.findCollectionByNameOrId('product_events'),{product:product.id,kind:'quote',pack:'can',quantity:12,account:'private'});
  rt.app.save(q);
  assert.throws(()=>run({id:'bad'}),BadRequestError);
  assert.throws(()=>run({id:q.id,state:'fulfilled'}),BadRequestError);
  assert.throws(()=>run({id:q.id,state:'bad'}),BadRequestError);
  assert.equal(run({id:q.id,state:'potential'}).status,'stale-pos');
  assert.equal(rt.httpCalls[0].body,rt.httpCalls[1].body);
  assert.doesNotMatch(rt.httpCalls[0].body,/private/);
  product.set('variant_key','v2'); rt.app.save(product);
  data.receipt_watermark=new Date().toISOString();
  assert.equal(run({id:q.id,state:'committed'}).status,'ok');
  assert.equal(JSON.parse(rt.httpCalls.at(-1).body).events[0].variant_id,'v1');
  rt.app.defineCollection('variant_history');
  const mapping=new Record(rt.app.findCollectionByNameOrId('variant_history'),{variant:'v1',origin_kind:'brewed',pack:'can12',effective:'2020-01-01'});
  rt.app.save(mapping);
  assert.throws(()=>run({probes:[mapping.id],id:q.id}),BadRequestError);
  run({probes:[mapping.id]});
  const sample=JSON.parse(rt.httpCalls.at(-1).body).events.at(-1);
  assert.deepEqual(sample,{event_id:'sample-0',variant_id:'v1',quantity:1,package:'can',state:'potential',receipt:''});
  mapping.set('origin_kind','resold');rt.app.save(mapping);
  assert.throws(()=>run({probes:[mapping.id]}),BadRequestError);
  data.generated_at='2020-01-01T00:00:00Z';
  assert.equal(run().status,'stale');
  response={json:{}};
  assert.equal(run().status,'invalid');
  response={status:401};
  assert.equal(run().code,401);
  response={status:503};
  assert.equal(run({id:q.id,state:'cancelled'}).status,'unavailable');
  product.set('origin_kind','resold'); rt.app.save(product);
  assert.throws(()=>run({id:q.id,state:'potential'}),BadRequestError);
});

test('OAuth callback removes sensitive query data before request logging and sanitizes arbitrary error redirects', () => {
  const { route } = boot();
  const cb = route('GET','/api/crm/google/callback').handler;
  const event = requestEvent({ query: { error: 'private-code-fixture' } });
  event.request.url.rawQuery = 'error=private-code-fixture&state=secret-state';
  assert.equal(cb(event).redirect, '/#/settings?google=authorization_failed');
  assert.equal(event.request.url.rawQuery, '');
});

test('integration activity provenance and replay identifiers cannot be forged or modified by CRM users',()=>{
  const {rt,recordHook}=boot(),app=rt.app;
  const admin=authUser(app,{role:'administrator'});
  const superuser=new Record({name:'_superusers'},{id:'super'});
  const col=app.findCollectionByNameOrId('touches');
  const create=recordHook('onRecordCreateRequest','touches')[0],update=recordHook('onRecordUpdateRequest','touches')[0],del=recordHook('onRecordDeleteRequest','touches')[0];
  const event=(record,auth=admin)=>requestEvent({record,auth});
  for(const data of [{source:'loyverse'},{source:'gmail'},{external_id:'loyverse:fake'},{pos_lines:'[]'}]){
    assert.throws(()=>create(event(new Record(col,data))),ForbiddenError);
  }
  const manual=new Record(col,{source:'manual',user:admin.id});app.save(manual);
  update(event(manual));del(event(manual));
  for(const [key,value] of [['external_id','loyverse:fake'],['source','loyverse'],['pos_lines','[]'],['user','different']]){
    const row=app.findRecordById('touches',manual.id);row.set(key,value);
    assert.throws(()=>update(event(row)),ForbiddenError);
  }
  for(const data of [{source:'loyverse',external_id:'loyverse:real'},{source:'manual',external_id:'offline-visit:real'},{source:'gmail'}]){
    const row=new Record(col,data);create(event(row,superuser));app.save(row);
    assert.throws(()=>update(event(row)),ForbiddenError);
    assert.throws(()=>del(event(row)),ForbiddenError);
    update(event(row,superuser));del(event(row,superuser));
  }
});

test('overdue keg digest is opt-in, owner-scoped, includes unassigned accounts for admins, and sends once',()=>{
  const {rt,route}=boot({WHOLESALE_ORDERS:'1',CRM_REMINDERS:'1'});
  const app=rt.app;
  app.defineCollection('wholesale_ledger');app.defineCollection('product_events');
  const owner=authUser(app,{verified:true,role:'manager',email:'owner@example.org'}),other=authUser(app,{verified:true,role:'salesperson',email:'other@example.org'}),admin=authUser(app,{verified:true,role:'administrator',email:'admin@example.org'});
  const add=(coll,data)=>{const row=new Record(app.findCollectionByNameOrId(coll),data);app.save(row);return row;};
  let seq=0;
  for(const user of [owner.id,'']){
    const acc=add('accounts',{owner:user,name:'Confidential account'});
    const quote=add('product_events',{kind:'quote',account:acc.id});
    for(const event of [{kind:'commit',quantity:2,currency:'CRC',unit_minor:5000},{kind:'deliver',quantity:1,asset:'PRIVATE-KEG',due:'2020-01-01',deposit_minor:1000},{kind:'deliver',quantity:1,asset:'RETURNED-KEG',due:'2020-01-01',deposit_minor:1000},{kind:'return',asset:'RETURNED-KEG'}])add('wholesale_ledger',{event_key:'event-'+(++seq),quote:quote.id,actor:owner.id,sequence:seq,payload:JSON.stringify(event)});
  }
  const pref={enabled:true,hour:6,zone:'UTC',language:'en'};
  for(const user of [owner,other,admin])route('POST','/api/crm/reminders').handler(requestEvent({auth:user,body:{...pref,language:user.id===admin.id?'es':'en'}}));
  const sent=[];rt.ctx.MailerMessage=class{constructor(o){Object.assign(this,o);}};
  app.settings().smtp.enabled=true;app.newMailClient=()=>({send:msg=>sent.push(msg)});
  const run=rt.ctx.require(path.join(HOOKS_DIR,'lib/reminders.js')).run,now=Date.parse('2026-12-11T06:00:00Z');
  rt.env.WHOLESALE_ORDERS='0';run(now);assert.equal(sent.length,0);
  rt.env.WHOLESALE_ORDERS='1';run(now);run(now);assert.equal(sent.length,2);
  assert.match(sent.find(m=>m.to[0].address===owner.email()).text,/Overdue kegs: 1/);
  assert.match(sent.find(m=>m.to[0].address===admin.email()).text,/Barriles vencidos: 1/);
  assert.doesNotMatch(JSON.stringify(sent),/PRIVATE-KEG|Confidential account|RETURNED-KEG/);
});

test('deal package estimates validate four formats and calculate authoritative liters and currency value on every save',()=>{
  const {rt,recordHook}=boot(),col=rt.app.findCollectionByNameOrId('deals');
  const create=recordHook('onRecordCreate','deals')[0],update=recordHook('onRecordUpdate','deals')[0];
  const rows={can12:{quantity:24,unit_minor:150},can16:{quantity:12,unit_minor:200},sixtel:{quantity:2,unit_minor:12000},half_bbl:{quantity:1,unit_minor:26000}};
  const d=new Record(col,{currency:'USD',package_estimate:JSON.stringify(rows),value:1,est_liters_month:1});
  create(requestEvent({record:d}));assert.equal(d.getFloat('est_liters_month'),111.99);assert.equal(d.getFloat('value'),560);
  rt.app.save(d);
  const changed=rt.app.findRecordById('deals',d.id);changed.set('value',999);changed.set('est_liters_month',999);
  update(requestEvent({record:changed}));assert.equal(changed.getFloat('est_liters_month'),111.99);assert.equal(changed.getFloat('value'),560);
  changed.set('package_estimate','');assert.throws(()=>update(requestEvent({record:changed})),/cannot be cleared/);
  const bad=(raw,currency='USD')=>create(requestEvent({record:new Record(col,{currency,package_estimate:raw})}));
  assert.throws(()=>bad('bad'),/Invalid package estimate/);
  for(const raw of ['null','[]','{}',JSON.stringify({...rows,half_bbl:undefined,other:rows.half_bbl})])assert.throws(()=>bad(raw),/Four package formats/);
  assert.throws(()=>bad(JSON.stringify(rows),'EUR'),/CRC or USD/);
  for(const row of [null,{quantity:-1,unit_minor:1},{quantity:1.5,unit_minor:1},{quantity:1000001,unit_minor:1},{quantity:1,unit_minor:-1},{quantity:1,unit_minor:1000000001},{quantity:1,unit_minor:1.1}])assert.throws(()=>bad(JSON.stringify({...rows,can12:row})),/Invalid package quantity or price/);
  const legacy=new Record(col,{value:50,est_liters_month:25});create(requestEvent({record:legacy}));assert.equal(legacy.getFloat('value'),50);assert.equal(legacy.getFloat('est_liters_month'),25);
});

test('account deletion cannot orphan a ledger after wholesale is disabled',()=>{
  const {rt,recordHook}=boot(),app=rt.app;
  for(const name of ['product_events','wholesale_ledger']) app.defineCollection(name);
  const quote=new Record(app.findCollectionByNameOrId('product_events'),{account:'account1',kind:'quote'});
  app.save(quote);
  const remove=recordHook('onRecordDelete','accounts')[0];
  let calls=0;
  const attempt=id=>remove({app,record:{id},next:()=>calls++});
  attempt('account1');
  app.save(new Record(app.findCollectionByNameOrId('wholesale_ledger'),{quote:quote.id}));
  assert.throws(()=>attempt('account1'),ForbiddenError);
  attempt('account2');
  assert.equal(calls,2);
});

test('selective directory review, ownership, confirmation, audit and exclusions',()=>{
  const {rt,route,recordHook}=boot({LOYVERSE_ACCESS_TOKEN:'tok'},[{match:/customers/,reply:()=>({json:{customers:[
    {id:'A',name:'Café Oro',email:'a@ex.cr',phone_number:'+506 8888 3333',customer_code:'code'},
    {id:'B',name:'New'},{id:'C',name:'Retail'}]}})}]);
  const auth=authUser(rt.app,{role:'manager'});
  const run=(changes,user=auth)=>route('POST','/api/crm/pos/directory').handler(requestEvent({auth:user,body:{changes}})).body;
  const add=(table,data)=>{const r=new Record(rt.app.findCollectionByNameOrId(table),data);rt.app.save(r);return r;};
  const a=add('accounts',{name:'Cafe Oro',phone:'8888-3333',pos_code:'CODE'});
  add('contacts',{account:a.id,email:'A@EX.CR'});
  assert.equal(run().rows[0].matches[0].reasons.length,4);
  assert.throws(()=>run([{id:'A',action:'import'}]),/Confirm/);
  assert.throws(()=>run([{id:'A',action:'exclude'}],authUser(rt.app)),/Manager/);
  const batch=[{id:'B',action:'import'},{id:'C',action:'exclude'}];
  run(batch);run(batch);
  assert.equal(run().rows[2].status,'Excluded');
  assert.throws(()=>run([{id:'C',action:'import'}]),/Restore/);
  run([{id:'C',action:'restore'},{id:'A',action:'import',confirm:true}]);
  assert.equal(run().rows[2].status,'Unlinked');
  const owner=run().rows[0].owner;
  assert.equal(rt.app.rows('accounts').length,3);
  assert.equal(rt.app.rows('contacts').length,2);
  add('touches',{account:owner,source:'loyverse',type:'order',occurred_at:new Date().toISOString(),amount:35});
  run([{id:'A',action:'link',target:a.id,owner}]);
  assert.equal(rt.app.rows('touches')[0].account,a.id);
  assert.equal(rt.app.findRecordById('accounts',a.id).getFloat('order_total'),35);
  assert.equal(rt.app.findRecordById('accounts',owner).getFloat('order_total'),0);
  assert.throws(()=>run([{id:'A',action:'link',target:owner,owner}]),/Ownership/);
  run([{id:'A',action:'unlink',owner:a.id}]);
  assert.ok(rt.app.rows('kv').some(r=>r.key.startsWith('pos:audit:') && JSON.parse(r.value).receipt));
  assert.equal(rt.app.rows('touches').length,0);
  const pending=add('accounts',{pos_pending:'C'});
  assert.throws(()=>run([{id:'C',action:'exclude'}]),/ownership/);
  run([{id:'C',action:'link',target:pending.id}]);
  assert.equal(run().rows[2].owner,pending.id);
  const guard=recordHook('onRecordUpdateRequest','accounts')[0];
  guard(requestEvent({auth,record:a}));
  a.set('pos_customer_id','fake');
  assert.throws(()=>guard(requestEvent({auth,record:a})),ForbiddenError);
});

test('ordinary account writes cannot bypass pending claims or linking controls',()=>{
  const {rt,recordHook,route}=boot({LOYVERSE_ACCESS_TOKEN:'t'},[{match:/customers/,reply:()=>({json:{customers:[]}})}]);
  const auth=authUser(rt.app),record=new Record(rt.app.findCollectionByNameOrId('accounts'));
  const create=recordHook('onRecordCreateRequest','accounts')[0],del=recordHook('onRecordDeleteRequest','accounts')[0];
  const e=requestEvent({auth,record});
  create(e);del(e);
  record.set('pos_pending','missing');
  assert.throws(()=>create(e),ForbiddenError);
  assert.throws(()=>del(e),ForbiddenError);
  rt.app.save(record);
  const rows=route('POST','/api/crm/pos/directory').handler(requestEvent({auth})).body.rows;
  assert.equal(rows[0].status,'Potential duplicate');
});

test('administrator cancellation fences the running worker without advancing success',()=>{
  const {rt,route,crm}=boot({LOYVERSE_ACCESS_TOKEN:'tok'},[{match:/receipts/,reply:()=>{
    const {id}=crm.kvGet('loyverse:job');
    assert.throws(()=>cancel(admin,'old'),/Refresh/);
    cancel(admin,id);
    assert.throws(()=>cancel(admin,id),/Refresh/);
    return {json:{receipts:[]}};
  }}]);
  const admin=authUser(rt.app,{role:'administrator'});
  const cancel=(auth,id)=>route('POST','/api/crm/sync/pos/cancel').handler(requestEvent({auth,body:{id}}));
  assert.throws(()=>cancel(authUser(rt.app),'x'),/Administrator/);
  assert.throws(()=>cancel(admin,'x'),/Refresh/);
  const account=new Record(rt.app.findCollectionByNameOrId('accounts'),{pos_customer_id:'A'});
  rt.app.save(account);
  assert.throws(()=>crm.loyverseSync(),/cancelled/);
  assert.equal(crm.kvGet('loyverse:job').state,'cancelled');
  assert.equal(crm.kvGet('loyverse:job').cancelledBy,admin.id);
  assert.equal(crm.kvGet('loyverse:watermark','unset'),'unset');
});

test('variant history snapshots commercial formats, guards edits and distinguishes exclusions',()=>{
  const {rt,route}=boot();
  for(const name of ['products','variant_history']) rt.app.defineCollection(name);
  const admin=authUser(rt.app,{role:'administrator'});
  const p=new Record(rt.app.findCollectionByNameOrId('products'),{name:'IPA',origin_kind:'resold'});
  rt.app.save(p);
  const send=(data,user=admin)=>route('POST','/api/crm/variant-history').handler(requestEvent({auth:user,body:{
    product:p.id,variant:'V',effective:'2026-01-01',pack:'can12',...data}})).body;
  assert.throws(()=>send({},authUser(rt.app)),ForbiddenError);
  for(const bad of [{effective:'2026-02-30'},{pack:'custom',milliliters:-1},{variant:' '},{pack:'other'}]) assert.throws(()=>send(bad),BadRequestError);
  const {id}=send({});
  const read=()=>rt.app.findRecordById('variant_history',id);
  assert.equal(read().getString('origin_kind'),'resold');
  assert.equal(read().getFloat('milliliters'),354.88235475);
  assert.throws(()=>send({id,updated:'stale'}),/Refresh/);
  for(const [pack,expected] of Object.entries({can16:473.176473,sixtel:19557.960884,half:58673.882652,custom:500,draft:500,excluded:0,nonbeer:0})){
    send({id,updated:read().getString('updated'),pack,milliliters:500});
    assert.equal(read().getFloat('milliliters'),expected);
    assert.equal(read().getString('product_name'),expected?'IPA':'');
  }
});

test('sales CSV restricts representatives, neutralizes formulas and groups refunds in local months',()=>{
  const {rt,route}=boot();
  const rep=authUser(rt.app),manager=authUser(rt.app,{role:'manager'});
  const add=(col,data)=>{const r=new Record(rt.app.findCollectionByNameOrId(col),data);rt.app.save(r);return r;};
  const a=add('accounts',{name:'=BAD',owner:rep.id}),b=add('accounts',{name:'Private',owner:manager.id});
  for(const [i,id] of [a.id,a.id,b.id].entries()) add('touches',{account:id,source:'loyverse',type:'order',occurred_at:'2026-04-01T05:30:00Z',amount:i===1?-20:10,external_id:'loyverse:'+i});
  const report=(auth,body={})=>route('POST','/api/crm/accounts/transfer').handler(requestEvent({auth,body:{action:'sales-export',...body}})).body.csv;
  assert.match(report(rep),/"2026-03".*"'=BAD".*,1,10.00,20.00,-10.00/);
  assert.doesNotMatch(report(rep,{account:b.id,salesperson:manager.id}),/Private/);
  assert.match(report(manager),/Private/);
  assert.doesNotMatch(report(manager,{from:'2026-04-01'}),/Private/);
  assert.doesNotMatch(report(manager,{salesperson:rep.id}),/Private/);
  assert.match(report(manager),/first-observed,50.00/);
  assert.match(report(rep),/first-observed,100.00/);
  for (const [month,amount] of [['04',10],['05',-10],['06',30]]) add('touches',{account:a.id,source:'loyverse',type:'order',occurred_at:'2026-'+month+'-10T12:00:00Z',amount,external_id:'loyverse:month'+month});
  const later=report(rep,{from:'2026-04-01'});
  assert.match(later,/"2026-04".*retained,100.00/);
  assert.match(later,/"2026-05".*no-purchase,/);
  assert.match(later,/"2026-06".*reactivated,100.00/);
  assert.throws(()=>report(rep,{through:'2026-02-30'}),BadRequestError);
  assert.throws(()=>report(rep,{through:'2026-02-01',from:'2026-03-01'}),BadRequestError);
});

test('opportunities isolate owners and retain terminal decisions despite stale tabs',()=>{
  const {rt,route}=boot();
  rt.app.defineCollection('opportunity_events');
  const owner=authUser(rt.app),other=authUser(rt.app),admin=authUser(rt.app,{role:'administrator'});
  const a=new Record(rt.app.findCollectionByNameOrId('accounts'),{owner:owner.id});
  rt.app.save(a);
  const send=(action,sequence,auth=owner)=>route('POST','/api/crm/opportunities').handler(requestEvent({auth,body:{action,sequence,account:a.id,cycle:'reorder:2026-01-01'}})).body;
  assert.throws(()=>send('wrong',0),BadRequestError);
  assert.throws(()=>send('accept',0,other),ForbiddenError);
  assert.throws(()=>send('accept',0),/Purchase history/);
  rt.app.save(new Record(rt.app.findCollectionByNameOrId('touches'),{account:a.id,type:'order',source:'loyverse',amount:1,occurred_at:'2026-01-01T12:00:00Z'}));
  send('accept',0);
  assert.throws(()=>send('dismiss',0),/changed/);
  send('snooze',1,admin);
  assert.ok(send('list')[0].until>Date.now());
  assert.equal(send('list',0,other).length,0);
  send('stock-delay',2);
  assert.ok(send('list')[0].until>Date.now());
  send('stock-lost',3);
  assert.throws(()=>send('accept',4),/changed/);
  assert.deepEqual(send('list',0,admin).map(e=>e.action),['stock-lost','stock-delay','snooze','accept']);
});

test('deal server history ignores forged input and preserves previous days',()=>{
  const {rt,recordHook}=boot();
  const col=rt.app.findCollectionByNameOrId('deals');
  const d=new Record(col,{account:'A',value:10,estimate_history:'[{"day":"2025-01-01","value":5}]'});
  rt.app.save(d);
  const update=recordHook('onRecordUpdate','deals')[0];
  for(const value of [20,25]){
    const r=rt.app.findRecordById('deals',d.id);
    r.set('estimate_history','forged');r.set('value',value);
    update(requestEvent({record:r}));rt.app.save(r);
    assert.deepEqual(JSON.parse(r.getString('estimate_history')).map(x=>x.value),[5,value]);
  }
});

test('provider peers require confirmation even across pages and selection boundaries',()=>{
  let other='Cafe Azul';
  const {rt,route}=boot({LOYVERSE_ACCESS_TOKEN:'t'},[{match:/customers/,reply:cfg=>({json:cfg.url.includes('cursor=')?
    {customers:[{id:'B',name:other,phone_number:'8888-8888'}]}:
    {customers:[{id:'A',name:'Café Azul',phone_number:'+506 8888 8888'}],cursor:'next'}})}]);
  const auth=authUser(rt.app,{role:'manager'});
  const run=changes=>route('POST','/api/crm/pos/directory').handler(requestEvent({auth,body:{changes}})).body;
  const c=run().rows[0];
  assert.equal(c.status,'Potential duplicate');
  assert.equal(c.peers.length,2);
  const change={id:'A',action:'import'};
  assert.throws(()=>run([change]),/Confirm/);
  const snapshot=JSON.stringify([c.label,c.email,c.phone,c.code,c.status,[],c.peers]);
  other='Different name';
  assert.throws(()=>run([{...change,confirm:true,snapshot}]),/Preview changed/);
  assert.equal(rt.app.rows('accounts').length,0);
  run([{...change,confirm:true}]);
  assert.equal(rt.app.rows('accounts').length,1);
});

test('encrypted directory cache separates credentials, refreshes on writes and purges expired snapshots',()=>{
  const env={LOYVERSE_ACCESS_TOKEN:'token',CRM_TOKEN_ENCRYPTION_KEY:'x'.repeat(32)};
  const {rt,route}=boot(env,[{match:/customers/,reply:()=>({json:{customers:Array.from({length:300},(_,i)=>({id:'shop'+i,name:'Confidential Café 🍺 '+i}))}})}]);
  const auth=authUser(rt.app,{role:'administrator'});
  const load=body=>route('POST','/api/crm/pos/directory').handler(requestEvent({auth,body})).body;
  assert.equal(load({}).rows.length,300);
  assert.equal(load({}).rows[299].label,'Confidential Café 🍺 299');
  assert.equal(rt.httpCalls.length,1);
  assert.ok(rt.app.rows('kv').length>1);
  assert.doesNotMatch(JSON.stringify(rt.app.rows('kv')),/Confidential/);
  load({refresh:true});
  rt.env.LOYVERSE_ACCESS_TOKEN='other';
  load({});
  rt.env.CRM_TOKEN_ENCRYPTION_KEY='y'.repeat(32);
  load({});
  assert.equal(rt.httpCalls.length,4);
  load({changes:[{id:'shop0',action:'exclude'}]});
  assert.equal(load({}).rows[0].status,'Excluded');
  assert.equal(rt.httpCalls.length,5);
  const cache=rt.ctx.require(rt.ctx.__hooks+'/lib/customer-cache.js');
  cache.cleanup();
  for(const row of rt.app.findRecordsByFilter('kv',"key ~ 'pos:directory:'",'',0,0)){
    row.set('key',row.getString('key').replace(/v1:\d+:/,'v1:1:'));rt.app.save(row);
  }
  cache.cleanup();
  assert.equal(rt.app.rows('kv').filter(r=>r.key.startsWith('pos:directory:')).length,0);
  assert.ok(rt.app.rows('kv').some(r=>r.key.startsWith('pos:exclude:')));
});

test('only an administrator can request all provider history independent of lookback',()=>{
  const {rt,route,crm}=boot({LOYVERSE_ACCESS_TOKEN:'fixture',LOYVERSE_LOOKBACK_DAYS:'1'},[{match:/receipts/,reply:()=>({json:{receipts:[]}})}]);
  const a=new Record(rt.app.findCollectionByNameOrId('accounts'),{pos_customer_id:'A',pos_backfilled:true});
  rt.app.save(a);
  const run=(auth,body)=>route('POST','/api/crm/sync/pos').handler(requestEvent({auth,body})).body;
  const admin=authUser(rt.app,{role:'administrator'});
  assert.throws(()=>run(authUser(rt.app),{allHistory:true}),ForbiddenError);
  assert.throws(()=>run(admin,{allHistory:true,account:a.id}),BadRequestError);
  assert.equal(rt.httpCalls.length,0);
  crm.kvSet('loyverse:watermark',new Date().toISOString());
  assert.equal(run(admin,{allHistory:true}).backfill,true);
  assert.equal(new URL(rt.httpCalls[0].url).searchParams.get('updated_at_min'),new Date(0).toISOString());
  assert.equal(crm.kvGet('loyverse:job').state,'complete');
});

test('custom deal packages validate quantities and prices before calculating mixed totals',()=>{
  const {rt,recordHook}=boot();
  const create=recordHook('onRecordCreate','deals')[0];
  const base={quantity:1,unit_minor:150};
  const run=custom=>{
    const record=new Record(rt.app.findCollectionByNameOrId('deals'),{currency:'USD',package_estimate:JSON.stringify({can12:base,can16:base,sixtel:base,half_bbl:base,custom})});
    create(requestEvent({record}));
    return record;
  };
  const item={label:' IPA bottle ',quantity:3,unit_minor:250,ml:500};
  const d=run([item]);
  assert.equal(d.getFloat('value'),13.5);
  assert.equal(d.getFloat('est_liters_month'),80.56);
  assert.equal(JSON.parse(d.getString('package_estimate')).custom[0].label,'IPA bottle');
  for(const custom of [null,Array(7).fill(item),[{...item,label:' '}],[{...item,ml:0}],[{...item,quantity:-1}],[{...item,unit_minor:2.5}]]) assert.throws(()=>run(custom),BadRequestError);
});

test('volume export uses historical formats, verified receipt links and owner scope',()=>{
  const {rt,route}=boot();
  for(const c of ['variant_history','wholesale_ledger','product_events']) rt.app.defineCollection(c);
  const rep=authUser(rt.app),other=authUser(rt.app);
  const add=(c,data)=>{const r=new Record(rt.app.findCollectionByNameOrId(c),data);rt.app.save(r);return r;};
  const a=add('accounts',{name:'Volume',owner:rep.id});
  const q=add('product_events',{kind:'quote',account:a.id,currency:'CRC'});
  for(const [i,event] of [{kind:'commit',variant_id:'v'},{kind:'deliver',receipt:'old',quantity:1},{kind:'reconcile',previous:'old',receipt:'new'}].entries()) add('wholesale_ledger',{sequence:i+1,quote:q.id,payload:JSON.stringify(event)});
  for(const [effective,pack,milliliters] of [['2025-01-01','custom',500],['2026-01-01','draft',400]]) add('variant_history',{effective,variant:'v',pack,milliliters,product:'p',product_name:'IPA'});
  for(const [id,year,n] of [['new',2025,2],['later',2026,-1]]) add('touches',{account:a.id,source:'loyverse',type:'order',external_id:'loyverse:'+id,occurred_at:year+'-03-04T12:00:00Z',amount:20*n,pos_lines:JSON.stringify([{variant:'v',quantity:n,currency:'CRC'},{variant:'unknown'}])});
  const csv=(auth,filters={})=>route('POST','/api/crm/accounts/transfer').handler(requestEvent({auth,body:{action:'sales-export',report:'volume',...filters}})).body.csv;
  assert.match(csv(rep),/wholesale-linked.*custom.*2,1.000,0/);
  assert.match(csv(rep),/unclassified.*draft.*-1,-0.400,0/);
  assert.match(csv(rep),/unmapped.*0,0.000,1/);
  assert.doesNotMatch(csv(other),/Volume/);
  assert.doesNotMatch(csv(rep,{product:'p',channel:'wholesale-linked'}),/unmapped|draft/);
  assert.doesNotMatch(csv(rep,{pack:'draft',from:'2026-01-01'}),/"custom"/);
});

test('outcome export counts accepted cycles once, preserves delays and scopes ownership',()=>{
  const {rt,route}=boot();
  rt.app.defineCollection('opportunity_events');
  const rep=authUser(rt.app),other=authUser(rt.app);
  const add=(c,data)=>{const r=new Record(rt.app.findCollectionByNameOrId(c),data);rt.app.save(r);return r;};
  const a=add('accounts',{owner:rep.id,name:'Sales fixture'});
  for(const [index,action] of ['accept','stock-delay','accept','stock-lost'].entries()) add('opportunity_events',{account:a.id,cycle:'reorder:2023-11-01',created:'2023-11-12 12:00:00.000Z',sequence:index+1,action,actor:rep.id});
  const csv=(auth,params={})=>route('POST','/api/crm/accounts/transfer').handler(requestEvent({auth,body:{action:'sales-export',report:'outcomes',...params}})).body.csv;
  assert.doesNotMatch(csv(other),/Sales fixture/);
  assert.doesNotMatch(csv(rep,{through:'2023-10-31'}),/Sales fixture/);
  assert.equal(csv(rep).split('\r\n').length,2);
  assert.match(csv(rep),/stock-lost.*"1","not-observed"/);
});
