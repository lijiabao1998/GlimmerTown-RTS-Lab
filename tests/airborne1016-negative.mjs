// R1016 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/airborne1016.mjs 的那一群）。卡面驗收 10。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1016-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const A = 'src/sim/air93.ts', B = 'src/sim/airborne1016.ts', L = 'src/sim/landing1015.ts', S = 'src/sim/step.ts', W = 'src/sim/world.ts';
const cases = [
  // 開關與開局
  ['flag_dropped', S, [['startLanding(w, c.drop, c.hd, c.stage, c.carry, c.evac);', 'startLanding(w, undefined, c.hd, c.stage, c.carry, c.evac);']], 'flag', /^flag: drop 1 gives an empty airborne state/],
  ['no_air_flies', B, [['if (!a || !d || !w.eco?.air) return;', 'if (!a || !d) return;']], 'flag', /^flag: without air no plane takes off/],
  ['gift_without_air', B, [['if (w.tick === 0 && w.eco?.air) {', 'if (w.tick === 0) {']], 'flag', /^flag: without air there is no AA gun/],
  ['gift_in_house', B, [['at = h ? AROUND16.find(', 'at = h ? [[0, 0] as const].find(']], 'flag', /^flag: a house on that cell moves the AA gun/],   // 審查：布陣蓋在那一格
  ['gift_elsewhere', B, [['? center(x0 + at[0]) : h.x,', '? center(x0 + at[0]) : h.x + SUB,']], 'flag', /^flag: the AA gun stands where the first heavy tank stood/],
  // 表與飛行
  ['hp', A, [['export const HP93 = [0, 100, 60, 60, 40];', 'export const HP93 = [0, 100, 60, 90, 40];']], 'table', /^table: kind 3 comes from the enemy corner/],
  ['delay', A, [['export const DELAY93 = [0, 160, 80, 200, 200];', 'export const DELAY93 = [0, 160, 80, 199, 200];']], 'table', /^table: kind 3 comes from the enemy corner/],
  ['speed', A, [['export const SPEED93 = [0, 160, 128, 96, 80];', 'export const SPEED93 = [0, 160, 128, 100, 80];']], 'table', /^table: kind 3 flies 96 per step/],
  ['zone', B, [['export const DZ16 = 5;', 'export const DZ16 = 4;']], 'table', /^table: wave 3 transports line up across the zone/],
  ['gap', B, [['export const GAP16 = 2;', 'export const GAP16 = 3;']], 'table', /^table: wave 3 transports line up across the zone/],
  ['glide', B, [['export const GLIDE16 = 3;', 'export const GLIDE16 = 2;']], 'table', /^table: wave 5 gliders land 3 cells further inland/],
  ['row', B, [['  2: [2, [I, I, I], []],', '  2: [2, [I, I, M], []],']], 'table', /^table: wave 3 carries what the table on the card says/],
  ['bridge', B, [['  4: [1, [I, I, I, M], [M]],', '  4: [0, [I, I, I, M], [M]],']], 'table', /^table: wave 5 transports line up across the zone/],
  ['release_early', A, [['if (p.hp > 0 && p.t === p.T) drop?.(p);', 'if (p.hp > 0 && p.t === p.T - 1) drop?.(p);']], 'table', /^table: one step before T it still carries/],
  ['no_hook', S, [['w.landing?.air && w.winner < 0 ? p => drop16(w, p) : undefined', 'undefined']], 'table', /^table: at T it releases/],
  // 傘
  ['desc', B, [['export const DESC16 = 6 * TICK_HZ;', 'export const DESC16 = 5 * TICK_HZ;']], 'chute', /^chute: three sticks of a section each, 120 steps/],
  ['land_early', B, [['if (--c.t > 0) fall.push(c);', 'if (--c.t > 1) fall.push(c);']], 'chute', /^chute: one step before 120 still in the air/],
  ['jitter_wide', B, [['export const JIT16 = 1;', 'export const JIT16 = 2;']], 'chute', /^chute: an unhurt transport drops within ±1 cell/],
  ['jitter_none', B, [['export const JIT16 = 1;', 'export const JIT16 = 0;']], 'chute', /^chute: the sticks do scatter/],
  ['no_scatter', B, [['export const SCAT16 = 3;', 'export const SCAT16 = 0;']], 'chute', /^chute: the hurt transport's stick lands forward/],
  ['onto_house', B, [['if (!inGrid(w, x, z) || blocks(w, x, z) || sea15(w, x, z)) continue;', 'if (!inGrid(w, x, z) || sea15(w, x, z)) continue;']], 'chute', /^chute: on a house it moves to the first free cell/],
  ['no_shift', B, [['= [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];', '= [[0, 0]];']], 'chute', /^chute: (each lands as a full section|on a house it moves to the first free cell)/],   // 種子 1944 第 3 波就有兩個傘兵落在房子上
  // 滑翔機
  ['glider_late', A, [['(p.kind === GLIDER16 ? p.T : 2 * p.T', '(p.kind === GLIDER16 ? p.T + 1 : 2 * p.T']], 'glider', /^glider: the glider stays in the field/],
  ['into_wood', B, [[' || vegetationAt(w, x, z) === VEG_WOOD) { a.lost++; return; }', ') { a.lost++; return; }']], 'glider', /^glider: into a small wood it crashes/],
  ['not_parked', B, [[' a.parked.push(p.tx, p.tz);', '']], 'glider', /^glider: the glider stays in the field/],
  // 防空
  ['no_downed', A, [['if (best.hp <= 0) w.landing!.air!.downed++; }', 'if (best.hp <= 0) void 0; }']], 'aa', /^aa: four AA guns on the route/],
  ['cooldown', A, [['if (best.kind > RECON93) { if (best.hp <= 0) w.landing!.air!.downed++; }', 'if (best.kind > RECON93 && best.hp <= 0) w.landing!.air!.downed++;'], ['    else if (best.hp <= 0) { const s = slotOf(', '    if (best.hp <= 0) { const s = slotOf(']], 'aa', /^aa: shooting transports down starts no cooldown/],
  ['cargo_survives', B, [['  a.lost += a.drops.length - keep.length;', '']], 'aa', /^aa: four AA guns on the route/],
  ['records_stay', B, [['const keep = a.drops.filter(d => planes.some(p => p.id === d.id));', 'const keep = a.drops;']], 'aa', /^aa: four AA guns on the route/],
  // 勝負與守著
  ['release_after_end', S, [['w.landing?.air && w.winner < 0 ? p =>', 'w.landing?.air ? p =>']], 'win', /^win: after the end no transport releases/],   // 審查：分出勝負之後
  ['win_early', L, [[' && !(s.air && carrying16(s.air))) return SIDE_PLAYER;', ') return SIDE_PLAYER;']], 'win', /^win: transports still carrying keep the game going/],
  ['chutes_ignored', B, [['a.drops.length > 0 || a.chutes.length > 0;', 'a.drops.length > 0;']], 'win', /^win: a stick still falling keeps the game going/],
  ['no_hold', L, [[' || (!!s.air && carrying16(s.air));', ';']], 'win', /^win: while the airborne is still in the air, those ashore hold/],
  // 存檔與雜湊
  ['codec_open', L, [['  if (l.air !== undefined && !air16Ok(l.air, r)) return false;', '']], 'save', /^save: refused — air version 2/],
  ['air_kinds_open', A, [['!(drop && (q.kind === DROP16 || q.kind === GLIDER16) && q.side === 1)', '!((q.kind === DROP16 || q.kind === GLIDER16) && q.side === 1)']], 'save', /^save: refused — a transport in a coastal defence without drop/],
  ['air_side_open', A, [[' && q.side === 1))) return false;', '))) return false;']], 'save', /^save: refused — a transport on the player side/],
  ['shared_slot', A, [['const s = q.kind > RECON93 ? -q.id : slotOf(q.side, q.kind);', 'const s = slotOf(q.side, q.kind);']], 'save', /^save: a world with airborne in the air reads back/],
  ['plane_cap', A, [['sky.planes.length > (drop ? 4 + 16 : 4)', 'sky.planes.length > 4']], 'save', /^save: a world with airborne in the air reads back/],
  ['end_open', A, [['q.t < -DELAY93[q.kind] || q.t >= end93(q)) return false;', 'q.t < -DELAY93[q.kind] || q.t >= 2 * q.T + HOLD93[q.kind]) return false;']], 'save', /^save: refused — a glider past T/],
  ['drop_past_target', B, [[' && (p.t as number) < (p.T as number);', ';']], 'save', /^save: refused — a drop past its target/],
  ['cargo_any_plane', B, [['return ((p.kind === DROP16 && chute.has(c)) || (p.kind === GLIDER16 && glide.has(c))) &&', 'return (p.kind === DROP16 || p.kind === GLIDER16) && (chute.has(c) || glide.has(c)) &&']], 'save', /^save: refused — a transport carrying an AT gun/],   // 審查
  ['id_not_given', B, [['!int(d.id, 1, next - 1)', '!int(d.id, 1, 0x7fffffff)']], 'save', /^save: refused — a drop on a plane number not yet given/],
  ['state_without_air', B, [['?.air !== 1 && (l.drops.length', '?.air !== 2 && false && (l.drops.length']], 'save', /^save: refused — airborne state without air/],
  ['chute_t_open', B, [['int(c.t, 1, DESC16)', 'int(c.t, 0, DESC16)']], 'save', /^save: refused — a chute at t 0/],
  ['unhashed', W, [['f.int(0x4144).int(a.version).int(a.downed)', 'f.int(0x4144).int(a.version)']], 'hash', /^hash: changing downed changes the hash/],
  ['chutes_unhashed', W, [['for (const c of a.chutes) f.int(c.x).int(c.z).int(c.t).int(c.kind);', '']], 'hash', /^hash: changing chute t changes the hash/],
  ['parked_unhashed', W, [['for (const v of a.parked) f.int(v);', '']], 'hash', /^hash: changing parked changes the hash/],
  ['net_open', 'src/sim/commandCheck.ts', [["case 'landing': return optInt(c.drop) && optInt(c.hd);", "case 'landing': return optInt(c.hd);"]], 'wiring', /^wiring: the net accepts landing with an integer drop only/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/airborne1016.mjs'), path.join(temp, 'tests/airborne1016.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1016_FROM;   // 本機接著跑：R1016_FROM=<突變名> 從那一個開始
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1016_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/airborne1016.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡，不把 CI 的執行機吃到被關（R1016 第一輪 CI 出過一次）
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED airborne1016/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`airborne1016: ${cases.length} negative controls OK`);
