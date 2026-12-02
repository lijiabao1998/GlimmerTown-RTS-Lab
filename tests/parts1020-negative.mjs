// R1020 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/parts1020.mjs 的那一群）。卡面驗收 11。
// 本機接著跑：R1020_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1020-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const P = 'src/sim/parts1020.ts', S = 'src/sim/step.ts', R = 'src/sim/rules.ts', W = 'src/sim/world.ts', B = 'src/render/battle.ts', U = 'src/ui/unitSpec.ts', K = 'src/ui/skirmish.ts';
const cases = [
  // 沒有 parts 的局照舊
  ['always_on', R, [['const parts = cmd.parts === 1 ? 1 : 0;', 'const parts = 1;']], 'same', /^same: a realism duel without parts hashes as before/],
  // 開關、連線檢查、雜湊
  ['rules_drop', R, [['const parts = cmd.parts === 1 ? 1 : 0;', 'const parts = 0;']], 'flag', /^flag: parts 1 alone is a rule set/],
  ['rules_loose', R, [['const parts = cmd.parts === 1 ? 1 : 0;', 'const parts = cmd.parts ? 1 : 0;']], 'flag', /^flag: parts 2 is not taken/],
  ['net_open', 'src/sim/commandCheck.ts', [[' && optInt(c.parts);', ';']], 'flag', /^flag: the net check refuses parts "1"/],
  ['hash_rules', W, [[' if (w.rules.parts) f.int(0x5250).int(w.rules.parts);', '']], 'flag', /^hash: rules\.parts is in the hash/],
  // 兵種
  ['crew_table', P, [['12: 3, 13: 2,', '12: 3, 13: 3,']], 'kinds', /^kinds: T-70 has a crew of 2/],
  ['carrier_gun', P, [[' && !UNIT_KINDS[kind].mgun', '']], 'kinds', /^kinds: the half-track and the carrier have no main gun/],
  ['crew_built', 'src/sim/eco.ts', [['export const PRODUCIBLE = [', 'export const PRODUCIBLE = [52, ']], 'kinds', /^kinds: crews cannot be produced/],
  // 抽部位
  ['table_front', P, [['[[25, 10, 0],', '[[30, 10, 0],']], 'roll', /^roll: the face table is the card's/],
  ['face_ignored', P, [['PARTS20[armorFace(t, sx, sz)]', 'PARTS20[1]']], 'roll', /^roll: face 0 roll 24 breaks 2/],
  ['gun_on_halftrack', P, [['if (r < gun) { if (gunKind20(t.kind)) breakPart(w, t, PART_GUN); }', 'if (r < gun) breakPart(w, t, PART_GUN);']], 'roll', /^roll: a half-track rolling the gun loses nothing/],
  ['draws_without_rule', P, [['  if (!w.rules?.parts || !t.alive || !partsKind20(t.kind)) return;', '  if (!t.alive || !partsKind20(t.kind)) return;']], 'roll', /^roll: without parts nothing is drawn/],
  ['no_part_event', P, [['  w.events.push({ e: \'part\', unit: u.id, part });\n', '']], 'roll', /^roll: face 0 roll 0 sends one part event/],
  ['no_hit', S, [['      if (w.rules?.parts && s.kind === SHELL_AP && t && t.alive && t.hp < hp0) hit20(w, t, s.sx, s.sz);', '']], 'shells', /^shells: a piercing hit draws one more number with parts/],
  ['bounce_rolls', S, [['t.alive && t.hp < hp0) hit20(', 't.alive && t.hp <= hp0) hit20(']], 'shells', /^shells: a bounce draws nothing/],
  // 履帶、主砲、引擎
  ['track_moves', S, [['  const mv = move20(u, w.rules?.morale ? movePct(u) : 100);', '  const mv = w.rules?.morale ? movePct(u) : 100;']], 'track', /^track: a broken track does not move or turn/],
  ['clock_stuck', P, [['if (!u.fix || --u.fix > 0) continue;', 'if (!u.fix || u.fix > 0) continue;']], 'track', /^track: the repair clock counts every step/],
  ['clock_short', P, [['TRACK_FIX20 = 40 * TICK_HZ', 'TRACK_FIX20 = 30 * TICK_HZ']], 'track', /^track: the repair clock counts every step/],
  ['shoved', S, [[' || (!!u.pd && (u.pd & PART_TRACK) !== 0);', ';']], 'track', /^track: a broken-track tank is not shoved by its neighbour/],
  ['gun_fires', S, [['  if (gunOut20(u)) { if (k.indirect) syncRanging(w, u, null); return; }   // R1020：主砲壞了不開火\n', '']], 'gun', /^gun: a broken gun does not fire/],
  ['engine_full', P, [['u.pd & PART_ENGINE ? mv >> 1 : mv', 'mv']], 'engine', /^engine: a broken engine runs at half speed/],
  // 反戰車雷
  ['mine_no_track', 'src/sim/mines1009.ts', [[' if (m.kind === 1) mine20(w, t);', '']], 'mine', /^mine: an anti-tank mine that does not kill breaks the track/],
  ['mine_any', 'src/sim/mines1009.ts', [[' if (m.kind === 1) mine20(w, t);', ' mine20(w, t);']], 'mine', /^mine: an anti-personnel mine breaks nothing/],
  ['mine_no_rule', P, [['  if (w.rules?.parts && t.alive && partsKind20(t.kind)) breakPart(w, t, PART_TRACK);', '  if (t.alive && partsKind20(t.kind)) breakPart(w, t, PART_TRACK);']], 'mine', /^mine: without parts the track holds/],
  // 棄車與乘員
  ['bail_half', P, [['t.hp * BAIL_HP20 <= UNIT_KINDS[t.kind].hp', 't.hp * 2 <= UNIT_KINDS[t.kind].hp']], 'bail', /^bail: above a third it stays in/],
  ['bail_pct', P, [['randInt(w, 100) < BAIL_PCT20', 'randInt(w, 100) <= BAIL_PCT20']], 'bail', /^bail: a roll of 50 stays in/],
  ['no_kill_event', P, [['  w.events.push({ e: \'kill\', unit: t.id });\n', '']], 'bail', /^bail: low on blood and the roll under 50|^bail: a kill event, then the bail event/],
  ['crew_is_infantry', P, [['kind: UK_CREW, x: t.x, z: t.z,', 'kind: UK_INFANTRY, x: t.x, z: t.z,'], ['  UNIT_KINDS, UK_BARGE, UK_CREW,', '  UNIT_KINDS, UK_BARGE, UK_CREW, UK_INFANTRY,']], 'bail', /^bail: the crew stands where the tank was/],
  ['crew_full', P, [['hp: men * CREW_HP20,', 'hp: UNIT_KINDS[UK_CREW].hp,']], 'bail', /^bail: the half-track's riders get off, two crew climb out/],
  ['gun_track_stays', P, [['  if (t.pd && (t.pd & (PART_GUN | PART_TRACK)) === (PART_GUN | PART_TRACK)) bail(w, t);   // 不能打也不能跑\n  else if', '  if']], 'bail', /^bail: gun gone with a broken track — always out/],
  ['no_walk_home', P, [['  if (p.length) { c.order = ORD_MOVE;', '  if (!p) { c.order = ORD_MOVE;']], 'bail', /^bail: the crew heads for the ring around its headquarters/],
  ['never_home', P, [['{ u.alive = false; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; w.events.push({ e: \'home\'', '{ u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; w.events.push({ e: \'home\'']], 'bail', /^bail: at the headquarters the crew goes home/],
  ['crew_lost', 'src/sim/landing1015.ts', [[' && !home20(u)) lost++;', ') lost++;']], 'crew', /^crew: a crew home in coastal defence is no loss/],
  // 存檔
  ['codec_open', 'src/sim/worldCodec.ts', [['  if (!partsOk20(r)) return null;', '']], 'save', /^save: parts is only 1/],
  ['codec_clock', P, [['return Number.isInteger(fix) && (fix as number) >= 1 && (fix as number) <= TRACK_FIX20;', 'return Number.isInteger(fix);']], 'save', /^save: the repair clock is at most 40 seconds/],
  ['hash_clock', W, [['if (u.pd) f.int(0x5044).int(u.pd).int(u.fix ?? 0);', 'if (u.pd) f.int(0x5044).int(u.pd);']], 'save', /^hash: the repair clock is in the hash/],
  // 頁面
  ['page_one_rule', K, [['(on && cmd?.ap && cmd.morale ? { ...cmd, parts: 1 }', '(on && cmd?.ap ? { ...cmd, parts: 1 }']], 'page', /^page: an old link with only armour on starts exactly that/],
  ['page_no_valve', K, [['(on && cmd?.ap && cmd.morale ? { ...cmd, parts: 1 }', '(cmd?.ap && cmd.morale ? { ...cmd, parts: 1 }']], 'page', /^page: without the valve no parts/],
  ['spec_floor', U, [['const s = Math.ceil(ticks / TICK_HZ);', 'const s = Math.floor(ticks / TICK_HZ);']], 'page', /^page: one tank — the track and the time left/],
  ['spec_off', U, [['  if (w.rules?.parts) parts.push(...partsSpec20(sel));', '']], 'page', /^page: the unit line carries the damage/],
  // 接線
  ['home_drawn', B, [['(this.w.landing && gone15(this.w, u)) || home20(u)) return false;', '(this.w.landing && gone15(this.w, u))) return false;']], 'wiring', /^wiring: crews gone home are not drawn/],
  ['no_smoke', B, [[' if (u.pd) partsFx20(this.r4 && this.fxOn ? this.puff : null, u, x, z, simT);', '']], 'wiring', /^wiring: damaged vehicles smoke/],
  ['hint_no_crew', 'src/ui/hud.ts', [["${s.crew ? ` 乘員 ${s.crew}` : ''}", '']], 'wiring', /^wiring: the hint counts selected crews/],
  ['no_crowd', 'src/render/section89.ts', [['CROWD89[UK_CREW] = { men: 5, lay: LAYOUTS89 };', '']], 'wiring', /^wiring: crews are drawn as men/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1020 = /(^|&)noR1020=/.test(full1019) ? full1019 :', 'const full1020 = full1019; const unused1020 = /(^|&)noR1020=/.test(full1019) ? full1019 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1020=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/parts1020.mjs'), path.join(temp, 'tests/parts1020.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1020_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1020_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/parts1020.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED parts1020/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`parts1020: ${cases.length} negative controls OK`);
