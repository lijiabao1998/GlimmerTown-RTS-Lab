// R1023 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/overlay1023.mjs 的那一群）。
// 版面本身的反證在 tests/overlay1023-browser.mjs 的對照（?noR1023=1 時三顆鍵照舊蓋在戰報與說明上）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1023-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const H = 'index.html';
const cases = [
  ['css_gone', H, [['    body.r1023:has(#report:not([hidden]), #help:not([hidden])) #r901-chrome { visibility: hidden; }\n', '']], 'css', /^css: a rule hides the three keys/],
  ['css_shown', H, [['#r901-chrome { visibility: hidden; }', '#r901-chrome { visibility: visible; }']], 'css', /^css: a rule hides the three keys/],
  ['css_any_body', H, [['    body.r1023:has(#report', '    body:has(#report']], 'css', /^css: the rule hangs on body\.r1023/],
  ['css_no_report', H, [['body.r1023:has(#report:not([hidden]), #help', 'body.r1023:has(#help']], 'css', /^css: the report hides the keys/],
  ['css_no_help', H, [['#report:not([hidden]), #help:not([hidden]))', '#report:not([hidden]))']], 'css', /^css: the help panel hides the keys too/],
  ['css_one_key', H, [['#help:not([hidden])) #r901-chrome { visibility', '#help:not([hidden])) #r901-box { visibility']], 'css', /^css: it hides the whole key column/],
  ['class_off', 'src/main.ts', [[" document.body.classList.toggle('r1023', V.r1023);", '']], 'wiring', /^wiring: main\.ts hangs body\.r1023/],
  ['valve_stuck', 'src/valves.ts', [["get r1023() { return on('1023'); }", 'get r1023() { return true; }']], 'wiring', /^wiring: the valve exists/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1023 = /(^|&)noR1023=/.test(full1022) ? full1022 :', 'const full1023 = full1022; const unused1023 = /(^|&)noR1023=/.test(full1022) ? full1022 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1023=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.copyFileSync(path.join(root, H), path.join(temp, H));
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/overlay1023.mjs'), path.join(temp, 'tests/overlay1023.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  for (const [name, file, edits, group, message] of cases) {
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/overlay1023.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 60000 });
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED overlay1023/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`overlay1023: ${cases.length} negative controls OK`);
