// R1015 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/landing1015.mjs 的那一群）。卡面驗收 8。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1015-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const L = 'src/sim/landing1015.ts', S = 'src/sim/step.ts', W = 'src/sim/world.ts', E = 'src/sim/eco.ts', C = 'src/sim/worldCodec.ts';
const cases = [
  // 開局：只在海斯、第 0 步、不跟喪屍與沙盒
  ['late', L, [['if (w.tick !== 0 || w.landing ||', 'if (w.landing ||']], 'same', /^same: landing at tick 1 is inert/],
  ['other_map', L, [['|| w.eco || w.map !== MAP_HYTHE) return;', '|| w.eco) return;']], 'same', /^same: landing on Rye is inert/],
  ['with_zombies', L, [['|| w.landing || w.zombies || w.sandbox', '|| w.landing || w.sandbox']], 'same', /^same: landing together with zombies is inert/],
  ['in_sandbox', L, [['|| w.landing || w.zombies || w.sandbox', '|| w.landing || w.zombies']], 'same', /^same: landing in the sandbox is inert/],
  ['enemy_orders', S, [['if (w.landing) cmds = cmds.filter(', 'if (false && w.landing) cmds = cmds.filter(']], 'start', /^start: enemy commands are rejected/],
  ['keep_three', L, [['KEEP_MEDIUM15 = 2;', 'KEEP_MEDIUM15 = 3;']], 'start', /^start: the player keeps two medium tanks/],
  ['enemy_hq', E, [['w.zombies || w.landing ? [SIDE_PLAYER]', 'w.zombies ? [SIDE_PLAYER]']], 'start', /^start: (no enemy unit is left on the map|only the player gets a headquarters)/],
  // 海
  ['sea_open', W, [['  if (w.landing && sea15(w, x, z) !== (kind === UK_BARGE)) return true;', '']], 'sea', /^sea: kind \d+ cannot enter the sea/],
  ['push_across', S, [[' && (!w.landing || !u || sea15(w, cellOf(x), cellOf(z)) === (u.kind === UK_BARGE))', '']], 'sea', /^sea: pushing apart never moves kind \d+ across the shoreline/],
  // 波次與航道
  ['first_wave', L, [['FIRST15 = 90 * TICK_HZ', 'FIRST15 = 89 * TICK_HZ']], 'waves', /^waves: the numbers on the card/],
  ['period', L, [['PERIOD15 = 120 * TICK_HZ', 'PERIOD15 = 119 * TICK_HZ']], 'waves', /^waves: the numbers on the card/],
  ['table', L, [['  [I, I, I, M, L],\n', '  [I, I, M, M, L],\n']], 'waves', /^waves: each wave carries what the table on the card says/],
  ['lanes_off_shore', L, [['const lo = 2, span', 'const lo = 0, span']], 'waves', /^waves: \d+ lanes lie along the shore/],
  ['lanes_overlap', L, [['lo + i * gap + ((off + i) % gap)', 'lo + Math.floor(i / 2) * gap + ((off + i) % gap)']], 'waves', /^waves: \d+ lanes (are distinct|lie along the shore)/],
  ['stacked_starts', L, [['    while (row > 0 && used.has(Math.min(want, row) * 64 + row)) row--;', '']], 'waves', /^waves: \d+ barges of a wave start on distinct cells/],
  // 靠岸、放人、離開
  ['ramp', L, [['RAMP15 = 2 * TICK_HZ', 'RAMP15 = 1 * TICK_HZ']], 'unload', /^unload: the cargo comes off 2 s after the barge stops/],
  ['unload_wet', L, [['const x = b.lx, z = b.lz + 1,', 'const x = b.lx, z = b.lz,']], 'unload', /^unload: the cargo stands on the first beach cell/],
  ['barge_killed', L, [['{ u.alive = false; u.order = ORD_IDLE; continue; }', "{ u.alive = false; u.hp = 0; u.order = ORD_IDLE; w.events.push({ e: 'kill', unit: u.id }); continue; }"]], 'unload', /^unload: the barge leaves the map with its hit points kept and no kill/],
  ['barge_as_kill', L, [['else if (u.id > s.from && u.kind !== UK_BARGE) killed++;', 'else if (u.id > s.from) killed++;']], 'unload', /^unload: landed counts it; killed does not count the barge/],
  // 打沉
  ['sunk_uncounted', L, [['if (!u.alive) { if (b.t >= 0) s.sunk++; continue; }', 'if (!u.alive) { if (b.t > 0) s.sunk++; continue; }']], 'sink', /^sink: a barge sunk at sea counts as sunk/],
  ['cargo_swims', L, [['if (!u.alive) { if (b.t >= 0) s.sunk++; continue; }', 'if (!u.alive) { if (b.t >= 0) { s.sunk++; unload(w, b); } continue; }']], 'sink', /^sink: the cargo never comes ashore/],
  ['late_sink', L, [['if (!u.alive) { if (b.t >= 0) s.sunk++; continue; }', 'if (!u.alive) { s.sunk++; continue; }']], 'sink', /^sink: a barge sunk after unloading is not counted/],
  ['wreck_hidden', L, [['if (u.kind === UK_BARGE) return u.hp > 0;', 'if (u.kind === UK_BARGE) return true;']], 'sink', /^sink: the sunk barge is drawn as a wreck/],
  // 上了岸的敵人
  ['peek', L, [['if (d < bd && sees(SIDE_ENEMY, t.x, t.z))', 'if (d < bd)']], 'think', /^think: a hidden player unit is not attacked/],
  ['no_stagger', L, [['(u.id + w.tick) % THINK15', 'w.tick % THINK15']], 'think', /^think: (a seen player unit within sight is attacked|staggered by id)/],
  ['beyond_sight', L, [['bd = k.sight + 1', 'bd = 0x7fffffff']], 'think', /^think: beyond sight it is not attacked/],
  ['no_hold', L, [['if (hold || !hq ||', 'if (!hq ||']], 'think', /^think: while a wave is still at sea, nobody heads for the headquarters/],
  // 勝負
  ['no_hook', S, [['if (w.landing) { if (w.winner < 0) w.winner = landingWinner(w); return; }', '']], 'win', /^win: no winner at the start/],
  ['hq_ignored', L, [['if (id ? !hqAlive(w, SIDE_PLAYER) :', 'if (id ? false :']], 'win', /^win: the headquarters falls/],
  ['early_win', L, [['if (s.wave >= last18(s, WAVES15.length) && !s.boats', 'if (s.wave >= last18(s, WAVES15.length) - 1 && !s.boats']], 'win', /^win: not before all eight waves have sailed/],
  ['carrying_ignored', L, [['&& !s.boats.some(b => b.t >= 0) && !w.units.some(ashore)', '&& !w.units.some(ashore)']], 'win', /^win: a barge still carrying keeps the game going/],
  // 雜湊與存檔
  ['unhashed', W, [['.int(l.next).int(l.sunk).int(l.landed)', '.int(l.next).int(l.landed)']], 'save', /^save: the landing state is folded into the world hash/],
  ['boats_unhashed', W, [['for (const b of l.boats) f.int(b.id).int(b.cargo).int(b.sx).int(b.sz).int(b.lx).int(b.lz).int(b.t);', '']], 'save', /^save: each boat is folded into the world hash/],
  ['codec_open', C, [['  if (!landOk(r)) return null;', '']], 'save', /^save: refused — a barge without landing/],
  ['codec_map', L, [['|| r.map !== MAP_HYTHE ||', '||']], 'save', /^save: landOk itself refuses landing off Hythe/],
  ['cargo_t_open', L, [[' && (b.t === -1) === (b.cargo === -1)', '']], 'save', /^save: refused — a boat under way with no cargo/],
  // 審查：駁船吃壓制
  ['barge_pinned', 'src/sim/morale.ts', [[' && u.kind !== UK_BARGE;', ';']], 'morale', /^morale: a barge takes no suppression/],
  // 畫面不畫的
  ['heavy_drawn', L, [['if (u.side === SIDE_ENEMY || u.kind === UK_HEAVY) return true;', 'if (u.side === SIDE_ENEMY) return true;']], 'gone', /^gone: the heavy tanks taken away are not drawn/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/landing1015.mjs'), path.join(temp, 'tests/landing1015.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  for (const [name, file, edits, group, message] of cases) {
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['tests/landing1015.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 120000 });
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED landing1015/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`landing1015: ${cases.length} negative controls OK`);
