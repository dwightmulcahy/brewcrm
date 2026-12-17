import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './pbfake.mjs';

// Minimal stand-ins for PocketBase's migration API (Collection, fields, migrate)
class Fields {
  constructor(list = []) { this.list = list.map((f) => ({ ...f })); }
  getByName(n) { return this.list.find((f) => f.name === n); }
  add(f) { this.list.push(f); }
  removeByName(n) { this.list = this.list.filter((f) => f.name !== n); }
}
class Collection {
  constructor(cfg) {
    Object.assign(this, { listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null, indexes: [] }, cfg);
    this.fields = new Fields(cfg.fields || []);
    this.id = this.id || 'pbc_' + cfg.name;
  }
}
class SelectField { constructor(cfg) { Object.assign(this, { type: "select" }, cfg); } }
class BoolField { constructor(cfg) { Object.assign(this, { type: 'bool' }, cfg); } }

function makeApp() {
  const cols = new Map();
  const users = new Collection({ name: 'users', type: 'auth', createRule: '', fields: [{ name: 'password', type: 'password', min: 8 }, { name: 'email', type: 'email' }] });
  users.resetPasswordTemplate = { subject: 'Reset your {APP_NAME} password', body: '{APP_URL}/_/#/auth/confirm-password-reset/{TOKEN}' };
  cols.set('users', users);
  return {
    cols,
    findCollectionByNameOrId(n) { const c = cols.get(n); if (!c) throw new Error('missing ' + n); return c; },
    save(c) { cols.set(c.name, c); },
    delete(c) { if (!cols.has(c.name)) throw new Error('missing'); cols.delete(c.name); },
  };
}

function loadMigration(file) {
  const steps = {};
  const ctx = vm.createContext({ Collection, BoolField, SelectField, TextField: class { constructor(cfg) { Object.assign(this, cfg); } }, migrate: (up, down) => { steps.up = up; steps.down = down; } });
  const abs = path.join(ROOT, 'pb_migrations', file);
  vm.compileFunction(fs.readFileSync(abs, 'utf8'), [], { filename: abs, parsingContext: ctx })();
  return steps;
}

const CRM = ['accounts', 'contacts', 'deals', 'touches', 'leads'];
const rules = (c) => [c.listRule, c.viewRule, c.createRule, c.updateRule, c.deleteRule];

describe('migrations', () => {
  test('init: CRM collections need auth, kv is superuser-only, public sign-up closed; down removes them', () => {
    const app = makeApp();
    const m = loadMigration('1730700000_init_crm.js');
    m.up(app);
    assert.strictEqual(app.cols.get('users').createRule, null);
    for (const n of CRM) assert.deepEqual(rules(app.cols.get(n)), Array(5).fill("@request.auth.id != ''"), n);
    assert.deepEqual(rules(app.cols.get('kv')), Array(5).fill(null));
    const deals = app.cols.get('deals');
    assert.deepEqual(deals.fields.getByName('stage').values, ['prospect', 'contacted', 'sampling', 'proposal', 'first_order', 'recurring', 'dormant', 'lost']);
    assert.ok(app.cols.get('touches').indexes.some((i) => /UNIQUE INDEX idx_touches_ext/.test(i)));
    assert.strictEqual(app.cols.get('contacts').fields.getByName('account').cascadeDelete, true);
    m.down(app);
    assert.deepEqual([...app.cols.keys()], ['users']);
    assert.strictEqual(app.cols.get('users').createRule, '');
    assert.doesNotThrow(() => m.down(app), 'down is safe to re-run');
  });

  test('password policy: flag field, 12-char minimum, BrewCRM reset link, CRM locked until changed; down restores', () => {
    const app = makeApp();
    loadMigration('1730700000_init_crm.js').up(app);
    const m = loadMigration('1730800000_password_policy.js');
    m.up(app);
    const users = app.cols.get('users');
    assert.strictEqual(users.fields.getByName('must_change_password').type, 'bool');
    assert.strictEqual(users.fields.getByName('password').min, 12);
    assert.match(users.resetPasswordTemplate.body, /\{APP_URL\}\/#\/reset\/\{TOKEN\}/);
    assert.strictEqual(users.resetPasswordTemplate.subject, 'Reset your BrewCRM password');
    for (const n of CRM) assert.deepEqual(rules(app.cols.get(n)), Array(5).fill("@request.auth.id != '' && @request.auth.must_change_password = false"), n);
    m.up(app);
    assert.strictEqual(users.fields.list.filter((f) => f.name === 'must_change_password').length, 1, 'up is idempotent');
    m.down(app);
    assert.strictEqual(users.fields.getByName('must_change_password'), undefined);
    assert.strictEqual(users.fields.getByName('password').min, 8);
    for (const n of CRM) assert.deepEqual(rules(app.cols.get(n)), Array(5).fill("@request.auth.id != ''"), n);
  });
});

test('role migration preserves shared access and restricts destructive actions', () => {
  const app = makeApp();
  loadMigration('1730700000_init_crm.js').up(app);
  loadMigration('1730800000_password_policy.js').up(app);
  const migration = loadMigration('1730900000_crm_roles.js');
  migration.up(app);
  assert.deepEqual(Array.from(app.cols.get('users').fields.getByName('role').values), ['salesperson', 'manager', 'administrator']);
  for (const name of CRM) {
    const c = app.cols.get(name);
    assert.match(c.deleteRule, /role = 'manager'.*role = 'administrator'/);
    assert.match(c.deleteRule, /must_change_password = false/);
    assert.equal(c.createRule, c.updateRule);
  }
  migration.down(app);
  assert.equal(app.cols.get('users').fields.getByName('role'), undefined);
  for (const name of CRM) assert.equal(app.cols.get(name).deleteRule, app.cols.get(name).updateRule);
});

test('stage history migration preserves the stage field on rollback', () => {
  const app = makeApp();
  loadMigration('1730700000_init_crm.js').up(app);
  const m = loadMigration('1731000000_stage_history.js');
  const fields = app.cols.get('deals').fields;
  m.up(app);
  assert.ok(fields.getByName('stage_history'));
  m.down(app);
  assert.ok(fields.getByName('stage'));
  assert.ok(!fields.getByName('stage_history'));
});

test('products and history are read-only for ordinary REST writes', () => {
  const app = makeApp();
  loadMigration('1730700000_init_crm.js').up(app);
  const m = loadMigration('1731100000_products.js');
  m.up(app);
  for (const name of ['products','product_events']) {
    const c = app.cols.get(name);
    assert.match(c.listRule,/must_change_password/);
    assert.deepEqual(rules(c).slice(2),[null,null,null]);
  }
  m.down(app);
  assert.ok(!app.cols.has('products'));
});

test('wholesale ledger migration denies direct REST mutation and protects history on rollback', () => {
  const app = makeApp();
  app.countRecords = () => 0;
  const m = loadMigration('1731200000_wholesale_ledger.js');
  m.up(app);
  const c = app.cols.get('wholesale_ledger');
  assert.deepEqual(rules(c),Array(5).fill(null));
  assert.equal(c.indexes.length,3);
  app.countRecords = () => 1;
  assert.throws(()=>m.down(app),/preserve the wholesale ledger/);
  app.countRecords = () => 0;
  m.down(app);
  assert.ok(!app.cols.has('wholesale_ledger'));
});

test('deal package estimate migration is additive and rollback preserves legacy totals',()=>{
  const app=makeApp();loadMigration('1730700000_init_crm.js').up(app);
  const fields=app.cols.get('deals').fields,m=loadMigration('1731300000_deal_package_estimate.js');
  m.up(app);assert.ok(fields.getByName('package_estimate'));assert.equal(fields.getByName('package_estimate').max,2000);
  m.down(app);assert.ok(!fields.getByName('package_estimate'));assert.ok(fields.getByName('est_liters_month'));assert.ok(fields.getByName('value'));
});

test('quarantines duplicate claims before uniqueness, restores unresolved claims on rollback',()=>{
  const app=makeApp(),sql=[];
  app.db=()=>({newQuery:q=>({execute:()=>sql.push(q)})});
  loadMigration('1730700000_init_crm.js').up(app);
  const m=loadMigration('1731400000_pos_identity.js'), accounts=app.cols.get('accounts');
  m.up(app);
  assert.match(sql[0],/HAVING count\(\*\)>1/);
  assert.match(accounts.indexes.at(-1),/UNIQUE INDEX idx_pos_identity/);
  m.down(app);
  assert.match(sql[1],/pos_customer_id=pos_pending/);
  assert.equal(accounts.fields.getByName('pos_pending'),undefined);
});

test('dated variants require authenticated reads and cannot be dropped with data',()=>{
  const app=makeApp(), migration=loadMigration('1731500000_variant_history.js');
  migration.up(app);
  const c=app.cols.get('variant_history');
  assert.match(c.listRule,/must_change_password/);
  assert.deepEqual(rules(c).slice(2),[null,null,null]);
  app.countRecords=()=>1;
  assert.throws(()=>migration.down(app),/Export/);
  app.countRecords=()=>0;
  migration.down(app);
  assert.ok(!app.cols.has('variant_history'));
});

test('opportunity event history is server-only and rollback protects decisions',()=>{
  const app=makeApp(),m=loadMigration('1731600000_opportunity_events.js');
  m.up(app);
  assert.ok(rules(app.cols.get('opportunity_events')).every(r=>r===null));
  app.countRecords=()=>1;
  assert.throws(()=>m.down(app),/Preserve/);
  app.countRecords=()=>0;
  m.down(app);
  assert.ok(!app.cols.has('opportunity_events'));
});

test('estimate history is additive and refuses lossy rollback',()=>{
  const app=makeApp();loadMigration('1730700000_init_crm.js').up(app);
  const m=loadMigration('1731700000_estimate_history.js');
  m.up(app);
  assert.ok(app.cols.get('deals').fields.getByName('estimate_history'));
  app.countRecords=()=>1;
  assert.throws(()=>m.down(app),/Preserve/);
  app.countRecords=()=>0;
  m.down(app);
  assert.ok(!app.cols.get('deals').fields.getByName('estimate_history'));
});

test('sales index upgrade and downgrade preserve unique receipt and account history indexes',()=>{
  const app=makeApp();
  loadMigration('1730700000_init_crm.js').up(app);
  const touches=app.cols.get('touches'),original=Array.from(touches.indexes);
  const m=loadMigration('1731800000_receipt_index.js');
  m.up(app);
  assert.deepEqual(Array.from(touches.indexes).slice(0,-1),original);
  assert.match(touches.indexes.at(-1),/idx_touch_sales_date ON touches \(source,type,occurred_at DESC,id\)/);
  m.down(app);
  assert.deepEqual(Array.from(touches.indexes),original);
});
