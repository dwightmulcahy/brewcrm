import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('all static translation calls and navigation labels have a Spanish entry', () => {
  const app = readFileSync('pb_public/app.js', 'utf8');
  const html = readFileSync('pb_public/index.html', 'utf8');
  const messages = JSON.parse(app.match(/const messages = (\{[\s\S]*?\n\});/)[1]);
  const keys = [...app.matchAll(/\btr\("([^"]+)"\)/g), ...html.matchAll(/data-route="[^"]+">([^<]+)</g)];
  assert.ok(keys.length > 100);
  for (const [,key] of keys) assert.ok(messages[key]?.trim(), key);
});
