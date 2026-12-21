import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime } from './pbfake.mjs';

const pb = 'A-different-fixture-2027!';
const crm = 'Only-for-crm-2027!';
const key = '0123456789abcdef0123456789abcdef';

test('file-based secrets keep format, trim exactly one line ending and fail closed without disclosing values', () => {
  const rt = createRuntime({ env: { PB_ADMIN_PASSWORD_FILE: '/run/secrets/pw' },
    files: { '/run/secrets/pw': pb + '\r\n', '/run/secrets/multiple': 'example\nother',
      '/run/secrets/large': 'x'.repeat(16385), '/run/secrets/empty': '\n' } });
  const { credential } = rt.ctx.require(rt.ctx.__hooks + '/lib/secret-files.js');
  assert.equal(credential('PB_ADMIN_PASSWORD'), pb);
  assert.equal(credential('SMTP_PASSWORD', 'fallback'), 'fallback');
  rt.env.PB_ADMIN_PASSWORD = 'not-selected';
  assert.throws(() => credential('PB_ADMIN_PASSWORD'), /^Error: Conflicting PB_ADMIN_PASSWORD configuration$/);
  delete rt.env.PB_ADMIN_PASSWORD;
  for (const path of ['absent', 'multiple', 'large', 'empty']) {
    rt.env.PB_ADMIN_PASSWORD_FILE = '/run/secrets/' + path;
    assert.throws(() => credential('PB_ADMIN_PASSWORD'), /^Error: Could not read a valid PB_ADMIN_PASSWORD_FILE$/);
  }
});

test('real hook entrypoints provision distinct administrators and read existing token encryption keys from files', () => {
  const env = {
    PB_ADMIN_EMAIL_FILE: '/run/secrets/pb-email', PB_ADMIN_PASSWORD_FILE: '/run/secrets/pb-pw',
    CRM_ADMIN_EMAIL_FILE: '/run/secrets/crm-email', CRM_ADMIN_PASSWORD_FILE: '/run/secrets/crm-pw',
    CRM_TOKEN_ENCRYPTION_KEY_FILE: '/run/secrets/enc',
  };
  const rt = createRuntime({ env, files: {
    '/run/secrets/pb-email': 'OWNER@example.test\n', '/run/secrets/pb-pw': pb + '\n',
    '/run/secrets/crm-email': 'SALES@example.test\n', '/run/secrets/crm-pw': crm + '\n',
    '/run/secrets/enc': key + '\n',
  } });
  const hooks = rt.loadHooks();
  const bootstrap = hooks.bootstrap[0], app = rt.app;
  let called = 0;
  const event = { app, next() { called++; } };
  bootstrap(event);
  assert.equal(app.rows('users')[0].email, 'sales@example.test');
  assert.equal(app.rows('users')[0].password, crm);
  bootstrap(event);
  bootstrap(event);
  assert.equal(app.rows('_superusers').length, 1);
  assert.equal(app.rows('_superusers')[0].email, 'owner@example.test');
  assert.equal(app.rows('_superusers')[0].password, pb);
  assert.equal(called, 3);
  rt.lib().kvSet('google:tokens:fixture', { access_token: 'test-token' });
  assert.equal(rt.lib().kvGet('google:tokens:fixture').access_token, 'test-token');
  delete env.PB_ADMIN_PASSWORD_FILE;
  assert.throws(() => bootstrap(event), /Incomplete PocketBase administrator file configuration/);
  env.PB_ADMIN_PASSWORD_FILE = '/run/secrets/pb-pw';
  app.failNextSave('_superusers');
  assert.throws(() => bootstrap(event), /^Error: Could not provision the file-backed PocketBase administrator$/);
  delete env.PB_ADMIN_EMAIL_FILE;
  delete env.PB_ADMIN_PASSWORD_FILE;
  bootstrap(event);
  assert.equal(called, 6);
});
