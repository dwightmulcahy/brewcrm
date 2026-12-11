// Run after c8. Keep each provider visible even when the aggregate is green.
import { readFileSync } from 'node:fs';
const report = readFileSync('coverage/unit/lcov.info', 'utf8').split('end_of_record');
for (const name of ['auth', 'shared', 'gmail', 'places', 'loyverse', 'products', 'forecast']) {
  const section = report.find(s => s.includes('SF:pb_hooks/lib/' + name + '.js\n'));
  if (!section) throw Error('No critical coverage for ' + name);
  const lines = [...section.matchAll(/^DA:\d+,(\d+)/gm)];
  const hit = lines.filter(m => Number(m[1]) > 0).length;
  console.log(name, hit + '/' + lines.length, (100 * hit / lines.length).toFixed(2) + '%');
  if (!lines.length || hit * 100 < lines.length * 95) process.exitCode = 1;
}
