// R1021 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/he1021.mjs 的那一群）。卡面驗收 8。
// 本機接著跑：R1021_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1021-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const H = 'src/sim/he1021.ts', S = 'src/sim/step.ts', R = 'src/sim/rules.ts', W = 'src/sim/world.ts', U = 'src/ui/unitSpec.ts', K = 'src/ui/skirmish.ts';
const cases = [
  // 沒有 he 的局照舊
  ['always_on', R, [['const he = cmd.he === 1 ? 1 : 0;', 'const he = 1;']], 'same', /^same: a realism-with-parts duel without he hashes as before/],
  // 開關、連線檢查、雜湊
  ['rules_drop', R, [['const he = cmd.he === 1 ? 1 : 0;', 'const he = 0;']], 'flag', /^flag: he 1 alone is a rule set/],
  ['rules_loose', R, [['const he = cmd.he === 1 ? 1 : 0;', 'const he = cmd.he ? 1 : 0;']], 'flag', /^flag: he 2 is not taken/],
  ['net_open', 'src/sim/commandCheck.ts', [["case 'rules': return optInt(c.he) && ", "case 'rules': return "]], 'flag', /^flag: the net check refuses he "1"/],
  ['hash_rules', W, [[' if (w.rules.he) f.int(0x4845).int(w.rules.he);', '']], 'flag', /^hash: rules\.he is in the hash/],
  // 表
  ['class_unit', H, [['[SUB >> 1, 18, 10],', '[SUB >> 1, 20, 10],']], 'kinds', /^kinds: the class table is the card's/],
  ['pierce', H, [['export const PIERCE21 = 10;', 'export const PIERCE21 = 25;']], 'kinds', /^kinds: armour in the blast takes a tenth/],
  ['kind_class', H, [['28: 3, 36: 3,', '28: 3, 36: 4,']], 'kinds', /^kinds: every gun is in the class the card gives it/],
  ['heavy_he', H, [['  6: 1, 8: 1, 29: 1,', '  6: 1, 7: 2, 8: 1, 29: 1,']], 'kinds', /^kinds: every gun is in the class the card gives it/],
  // 換彈
  ['no_switch', S, [['  if (hc) { sh.kind = SHELL_HE; sh.he = hc; }', '']], 'pick', /^pick: a medium tank fires HE \(class 2\) at infantry/],
  ['he_at_armour', H, [['return c && !(target && UNIT_KINDS[target.kind].armored) ? c : 0;', 'return c;']], 'pick', /^pick: a tank fires AP at a tank/],
  ['target_lost', S, [['heClass21(w, u, aim.unit ?? null)', 'heClass21(w, u, null)']], 'pick', /^pick: a tank fires AP at a tank/],
  ['without_rule', H, [['  if (!w.rules?.he) return 0;\n', '']], 'pick', /^pick: without he a tank fires AP at infantry/],
  ['class_less', S, [['if (hc) { sh.kind = SHELL_HE; sh.he = hc; }', 'if (hc) { sh.kind = SHELL_HE; }']], 'pick', /^pick: a medium tank fires HE \(class 2\) at infantry/],
  // 濺射
  ['spec_ignored', S, [['const k = s.he ? heSpec21(w, s) : s.shooter ?', 'const k = s.shooter ?']], 'splash', /^splash: 75 mm HE — full at the burst/],
  ['armour_full', H, [['pierce: PIERCE21, soft: 100', 'pierce: 100, soft: 100']], 'splash', /^splash: 75 mm HE — full at the burst/],
  ['radius_75', H, [['[(SUB * 9) / 10 | 0, 30, 24]', '[SUB, 30, 24]']], 'splash', /^splash: 75 mm HE — full at the burst/],
  ['house_dmg', H, [['[(SUB * 9) / 10 | 0, 30, 24]', '[(SUB * 9) / 10 | 0, 30, 12]']], 'house', /^splash: a house in the burst takes the class's building damage/],
  // 存檔與雜湊
  ['codec_open', 'src/sim/worldCodec.ts', [['  if (!heOk21(r)) return null;', '']], 'save', /^save: he is only 1/],
  ['codec_range', H, [['(s.he as number) < HE_CLASS21.length', 'true']], 'save', /^save: classes are 1–7/],
  ['codec_kind', H, [['on && s.kind === SHELL_HE && ', 'on && ']], 'save', /^save: only HE shells carry a class/],
  ['codec_rule', H, [['s.he === undefined || (on && ', 's.he === undefined || (']], 'save', /^save: no class without the rule/],
  ['hash_shell', W, [[' if (s.he) f.int(0x6865).int(s.he);', '']], 'save', /^hash: the shell's class is in the hash/],
  // 頁面
  ['page_one_rule', K, [['(on && cmd?.ap && cmd.morale ? { ...cmd, he: 1 }', '(on && cmd?.ap ? { ...cmd, he: 1 }']], 'page', /^page: an old link with only armour on starts exactly that/],
  ['page_no_valve', K, [['(on && cmd?.ap && cmd.morale ? { ...cmd, he: 1 }', '(cmd?.ap && cmd.morale ? { ...cmd, he: 1 }']], 'page', /^page: without the valve no he/],
  ['spec_radius', U, [['Math.round((HE_CLASS21[cs[0]][0] * 100) / SUB) / 100', 'Math.round(HE_CLASS21[cs[0]][0] / SUB)']], 'page', /^page: one Sherman — 75 mm and its radius/],
  ['spec_order', U, [['.sort((a, b) => b - a)', '.sort((a, b) => a - b)']], 'page', /^page: a mix counts each class, biggest first/],
  ['spec_off', U, [['  if (w.rules?.he) parts.push(...heSpec21(sel));   // R1021 帶哪一種高爆彈\n', '']], 'page', /^page: the unit line carries the HE/],
  ['spec_gate', U, [['!w.rules?.parts && !w.rules?.he && !w.height', '!w.rules?.parts && !w.height']], 'page', /^page: he alone \(no armour, no morale\) still writes the line/],
  // 接線
  ['arc_drawn', 'src/render/battle.ts', [['const indirect = (s.kind === SHELL_HE && !s.he) || s.kind === SHELL_SMOKE;', 'const indirect = s.kind === SHELL_HE || s.kind === SHELL_SMOKE;']], 'wiring', /^wiring: tank HE flies flat/],
  ['valve_gone', 'src/valves.ts', [["get r1021() { return on('1021'); }", "get r1021() { return true; }"]], 'wiring', /^wiring: the valve exists/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1021 = /(^|&)noR1021=/.test(full1020) ? full1020 :', 'const full1021 = full1020; const unused1021 = /(^|&)noR1021=/.test(full1020) ? full1020 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1021=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/he1021.mjs'), path.join(temp, 'tests/he1021.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1021_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1021_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/he1021.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED he1021/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`he1021: ${cases.length} negative controls OK`);
