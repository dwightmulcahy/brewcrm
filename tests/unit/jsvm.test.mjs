import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('JSVM modules have acyclic local dependencies and avoid Node/browser APIs', () => {
  const root = new URL('../../pb_hooks/lib/', import.meta.url);
  const seen = new Set();
  function inspect(file, ancestors) {
    assert.ok(!ancestors.includes(file), [...ancestors, file].join(' -> '));
    if (seen.has(file)) return;
    seen.add(file);
    const source = fs.readFileSync(new URL(file, root), 'utf8');
    assert.doesNotMatch(source, /\b(?:fetch|setTimeout|setInterval|requireSync)\s*\(|\b(?:process|window|document)\./, file);
    for (const [, path] of source.matchAll(/\brequire\(([^)]+)\)/g)) {
      const match = path.match(/^`\$\{__hooks\}\/lib\/([\w-]+\.js)`$/);
      assert.ok(match, file + ' uses unsupported import ' + path);
      inspect(match[1], [...ancestors, file]);
    }
  }
  for (const file of fs.readdirSync(root).filter(name => name.endsWith('.js'))) inspect(file, []);
});
