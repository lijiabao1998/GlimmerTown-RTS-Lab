// R1014 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/ai1014.mjs 的那一群）。卡面驗收 8。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1014-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const A = 'src/sim/ai.ts', A2 = 'src/sim/ai2.ts', F = 'src/sim/ai1014.ts';
const cases = [
  // five 不存、不進雜湊
  ['five_not_stored', A, [['...(v === 5 ? { v: 3, four: 1, five: 1 } : {})', '...(v === 5 ? { v: 3, four: 1 } : {})']], 'hash', /^hash: fixture — v 5 is v 3 plus four and five/],
  ['five_unhashed', 'src/sim/world.ts', [[' if (a.five) f.int(0x4135).int(a.five);', '']], 'hash', /^hash: five is folded into the world hash/],
  // 小隊不派
  ['never_sent', A2, [['  if (st.five && w.bridgehead) bridge1014(w, st, all, seen, override);', '']], 'hide', /^hide: the squad gets its own attack order/],
  // 小隊挑到砲（什麼都挑）
  ['picks_guns', F, [['const ok = (u: Unit): boolean => PICK.includes(u.kind) && !u.ride', 'const ok = (u: Unit): boolean => !u.ride']], 'squad', /^squad: with nobody coming it sends the one nearest fast unit/],
  // 圈裡的小隊被叫走：不守、被帶走不停
  ['not_held', F, [['      else override.set(u.id, null);   // 守著', '      else {}   // 守著']], 'squad', /^squad: on the bridge with nobody near it holds/],
  ['led_away', F, [["      else if (moving(u) && !headed(u)) override.set(u.id, { t: 'stop', side, ids: [u.id] });", '']], 'squad', /^squad: on the bridge but led away by another order — it stops/],
  // 家裡被打不放人
  ['home_no_release', F, [['  if (seen.some(t => dist(t.x, t.z, hx, hz) <= HOME_CELLS * SUB)) return 0;', '']], 'squad', /^squad: an enemy seen near home — this time nobody is sent or held/],
  // 橋斷了還派
  ['broken_sent', F, [['w.tick < START_TICKS || waterAt(w, BRIDGE_X, BRIDGE_Z)) return 0;', 'w.tick < START_TICKS) return 0;']], 'squad', /^squad: the bridge is broken — nobody is sent/],
  // 偷看：看不到的敵人算有人來搶、看不到的敵人也打
  ['peek_threat', F, [['seen.some(t => dist(t.x, t.z, BX, BZ) <= THREAT_CELLS * SUB)', 'w.units.some(t => t.alive && t.side !== st.side && dist(t.x, t.z, BX, BZ) <= THREAT_CELLS * SUB)']], 'squad', /^squad: level 2 keeps 1 on the bridge when nobody comes/],
  ['peek_fight', F, [['const near = seen.filter(t => dist(t.x, t.z, BX, BZ) <= FIGHT_CELLS * SUB)', 'const near = w.units.filter(t => t.alive && t.side !== side && dist(t.x, t.z, BX, BZ) <= FIGHT_CELLS * SUB)']], 'squad', /^squad: an enemy it cannot see does not exist for it/],
  // 施工中加的：開局 3 分鐘內就派、對方佔著不補人、路過的大部隊被扣下
  ['start_early', F, [['!hq || w.tick < START_TICKS || waterAt', '!hq || waterAt']], 'squad', /^squad: not in the first three minutes/],
  ['owner_no_threat', F, [['const threat = p.owner === foe || p.claimant === foe ||', 'const threat = p.claimant === foe ||']], 'squad', /^squad: level 2 — the player owning the bridge raises it to 2/],
  ['passers_held', F, [['.sort((a, b) => rank(a) - rank(b) || a.id - b.id).slice(0, want);', '.sort((a, b) => rank(a) - rank(b) || a.id - b.id);']], 'squad', /^squad: the one standing on the bridge is the squad, not the one passing through/],
  // 小隊之外的電腦看得到小隊（量過：第五版對第四版 2 勝 26 敗）；小隊的指令沒送出去
  ['v1_sees_squad', A, [['  const away = st.five ? (w.points ? away22(w, st, seen) : away1014(w, st, seen)) : null;', '  const away = null as Set<number> | null;']], 'hide', /^hide: the first version gives the squad no order/],
  ['v2_sees_squad', A2, [['  const mine = away ? all.filter(u => !away.has(u.id)) : all;', '  const mine = all;']], 'hide', /^hide: the fifth version gathers the next wave/],
  ['merge_skips_squad', A2, [['  for (const u of all) {   // R1014', '  for (const u of mine) {   // R1014']], 'hide', /^hide: the squad gets its own attack order/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/ai1014.mjs'), path.join(temp, 'tests/ai1014.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  for (const [name, file, edits, group, message] of cases) {
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['tests/ai1014.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 100000 });
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED ai1014/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`ai1014: ${cases.length} negative controls OK`);
