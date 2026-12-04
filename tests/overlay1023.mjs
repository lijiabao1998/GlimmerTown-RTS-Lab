// R1023 戰報與說明蓋在最上面（卡面 docs/tasks/R1023-戰報與說明蓋在最上面.md）：index.html 的那一條規則、閥、body.r1023、tools/cdp.mjs 的閥鏈。
// 真的版面在 tests/overlay1023-browser.mjs（直式手機、戰報與說明開著時點三顆鍵的位置，點到的是面板），負面守衛在 tests/overlay1023-negative.mjs。
// 用法：node tests/overlay1023.mjs [群組]
import assert from 'node:assert/strict';
import fs from 'node:fs';

const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

group('css', () => {
  const html = src('index.html'), rules = html.split('\n').filter(l => l.includes('#r901-') && l.includes(':has('));
  const rule = rules.find(l => /visibility:\s*hidden/.test(l));
  assert(rule, 'css: a rule hides the three keys while a panel is open');
  const sel = rule.slice(0, rule.indexOf('{'));
  assert(/^\s*body\.r1023:has\(/.test(sel), `css: the rule hangs on body.r1023 (${sel.trim()})`);
  assert(sel.includes('#report:not([hidden])'), 'css: the report hides the keys');
  assert(sel.includes('#help:not([hidden])'), 'css: the help panel hides the keys too');
  assert(/#r901-chrome\s*$/.test(sel), 'css: it hides the whole key column (#r901-chrome)');
  assert(html.indexOf(rule) > html.indexOf('#r901-chrome { display: flex;'), 'css: it comes after the R901 rules it overrides');
});

group('wiring', () => {
  assert(src('src/main.ts').includes("document.body.classList.toggle('r1023', V.r1023);"), 'wiring: main.ts hangs body.r1023 from the valve');
  assert(src('src/valves.ts').includes("get r1023() { return on('1023'); }"), 'wiring: the valve exists and ?noR1023=1 turns it off');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1023 = /(^|&)noR1023=/.test(full1022) ? full1022 : `${full1022 ? full1022 + '&' : ''}noR1023=1`;") && /const full1024 = [^\n]*full1023/.test(cdp) && /const full1025 = [^\n]*full1024/.test(cdp) && /const full1026 = [^\n]*full1025/.test(cdp) && /const full1027 = [^\n]*full1026/.test(cdp) && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1023=1 unless a guard says otherwise');
});

assert(groups > 0, `no group named ${only}`);
console.log(`overlay1023: ${groups} group(s) OK`);
