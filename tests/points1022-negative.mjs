// R1022 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/points1022.mjs 的那一群）。卡面驗收 9。
// 本機接著跑：R1022_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1022-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const P = 'src/sim/points1022.ts', A = 'src/sim/ai1022.ts', S = 'src/sim/step.ts', W = 'src/sim/world.ts', C = 'src/sim/worldCodec.ts', UI = 'src/ui/points1022.ts', M = 'src/main.ts';
const cases = [
  // 開關、連線檢查、雜湊
  ['no_start', S, [["if (cmd.t === 'points') { start22(w); return; }", "if (cmd.t === 'points') return;"]], 'flag', /^flag: points after eco at tick 0 sets up three points/],
  ['any_tick', P, [['if (w.tick !== 0 || !w.eco ||', 'if (!w.eco ||']], 'flag', /^flag: no points after tick 0/],
  ['zombies_ok', P, [['!w.eco || w.sandbox || w.zombies || w.landing', '!w.eco || w.sandbox || w.landing']], 'flag', /^flag: no points in zombie defence/],
  ['landing_ok', P, [['!w.eco || w.sandbox || w.zombies || w.landing || w.bridgehead', '!w.eco || w.sandbox || w.zombies || w.bridgehead']], 'flag', /^flag: no points in coastal defence/],
  ['bridge_ok', P, [['w.landing || w.bridgehead || w.points) return;', 'w.landing || w.points) return;']], 'flag', /^flag: a bridgehead game takes no points/],
  ['bridge_after', 'src/sim/bridgehead.ts', [['&& !w.bridgehead && !w.points) {', '&& !w.bridgehead) {']], 'flag', /^flag: a points game takes no bridgehead/],
  ['net_closed', 'src/sim/commandCheck.ts', [["case 'bridgehead': case 'points': ", "case 'bridgehead': "]], 'flag', /^flag: the net check takes points/],
  ['hash_score', W, [['f.int(0x50543232).int(s.score[0]).int(s.score[1])', 'f.int(0x50543232)']], 'flag', /^hash: the score is in the hash/],
  ['hash_caps', W, [['.int(s.clock).int(s.caps[0]).int(s.caps[1]);', '.int(s.clock);']], 'flag', /^hash: the capture count is in the hash/],
  ['hash_pts', W, [['    for (const p of s.pts) f.int(p.x).int(p.z).int(p.owner)', '    for (const p of s.pts) f.int(p.x).int(p.z)']], 'flag', /^hash: each point's owner is in the hash/],
  // 位置
  ['no_reach', P, [['if (inGrid(w, cx, cz) && reach[cellIdx(w, cx, cz)] && !wireAt(w, cx, cz))', 'if (inGrid(w, cx, cz) && !wireAt(w, cx, cz))']], 'place', /^place: map \d \(\d+,\d+\) — on the map, no house, no wire, no water/],
  ['quarter', P, [['const n = w.n, q = n >> 2,', 'const n = w.n, q = n >> 3,']], 'place', /^place: map 0 — the first point sits near a quarter/],
  // 佔
  ['capture_fast', P, [['if (++p.progress === CAPTURE_TICKS)', 'if (++p.progress === CAPTURE_TICKS - 1)']], 'capture', /^capture: after 99 steps it is still neutral/],
  ['contested_moves', P, [['    if (present === 3) continue;\n', '']], 'capture', /^capture: with both sides inside nothing moves/],
  ['no_reset', P, [['if (present === 0) { p.claimant = -1; p.progress = 0; continue; }', 'if (present === 0) continue;']], 'capture', /^capture: empty — the progress drops/],
  ['no_event', P, [[" w.events.push({ e: 'point', i: s.pts.indexOf(p), side });", '']], 'capture', /^capture: a point event is sent/],
  ['no_caps', P, [[' s.caps[side]++;', '']], 'capture', /^capture: on the 100th step the point is ours/],
  ['ride_counts', P, [['if (!u.alive || u.ride || u.towBy) continue;', 'if (!u.alive || u.towBy) continue;']], 'capture', /^capture: a unit riding in a vehicle does not count/],
  ['radius_wide', P, [['const R2 = R22 * R22;', 'const R2 = (R22 + 2) * (R22 + 2);']], 'capture', /^capture: a little further does not/],
  ['no_supply', P, [['if (++p.supplyTicks === SUPPLY_TICKS) { w.eco.supply[side]++; p.supplyTicks = 0; }', 'if (++p.supplyTicks === SUPPLY_TICKS) { p.supplyTicks = 0; }']], 'capture', /^supply: a held point with our man in it gives \+1/],
  // 扣點與勝負
  ['drain_fast', P, [['if (++s.clock < DRAIN22) return;', 'if (++s.clock < DRAIN22 - 1) return;']], 'drain', /^drain: nothing before 2 seconds/],
  ['drain_flat', P, [['s.score[loser] - Math.abs(diff)', 's.score[loser] - 1']], 'drain', /^drain: two to none/],
  ['drain_side', P, [['const loser = diff > 0 ? 1 : 0;', 'const loser = diff > 0 ? 0 : 1;']], 'drain', /^drain: two to none/],
  ['score_negative', P, [['s.score[loser] = Math.max(0, s.score[loser] - Math.abs(diff));', 's.score[loser] = s.score[loser] - Math.abs(diff);']], 'drain', /^win: run out of points/],
  ['no_win', P, [['  if (!s.score[loser]) w.winner = 1 - loser;\n', '']], 'drain', /^win: run out of points/],
  ['win_again', P, [['if (!s || !w.eco || w.winner >= 0) return;', 'if (!s || !w.eco) return;']], 'drain', /^win: decided once/],
  // 電腦
  ['ai_late', A, [['export const START22 = 60 * TICK_HZ;', 'export const START22 = 120 * TICK_HZ;']], 'ai', /^ai: the numbers are the card's/],
  ['ai_easy', A, [['export const SQUAD22 = [0, 1, 2, 3];', 'export const SQUAD22 = [0, 0, 2, 3];']], 'ai', /^ai: the numbers are the card's/],
  ['ai_off', 'src/sim/ai2.ts', [['  if (st.five && w.points) points22(w, st, all, seen, override);', '']], 'ai', /^ai: a minute in, both computers send units to the point cells/],
  ['ai_ignores', A, [['const threat = p.owner !== st.side ||', 'const threat = p.owner === st.side ||']], 'ai', /^ai: both computers take points on Rye/],
  // 存檔
  ['codec_open', C, [['  if (!ok22(r)) return null;', '']], 'save', /^save: the score is at most 500/],
  ['codec_score', P, [['s.score.every(v => int(v, 0, SCORE22))', 's.score.every(v => int(v, -1e9, 1e9))']], 'save', /^save: the score is at most 500/],
  ['codec_len', P, [['s.pts.length !== POINTS22', 's.pts.length < 1']], 'save', /^save: three points/],
  ['codec_owner', P, [['&& [-1, 0, 1].includes(p.owner) && [-1, 0, 1].includes(p.claimant)', '&& [-1, 0, 1, 2].includes(p.owner) && [-1, 0, 1].includes(p.claimant)']], 'save', /^save: an owner is -1, 0 or 1/],
  ['codec_progress', P, [['int(p.progress, 0, CAPTURE_TICKS - 1)', 'int(p.progress, 0, CAPTURE_TICKS)']], 'save', /^save: the progress is under 5 seconds/],
  ['codec_own', P, [['p.claimant >= 0 && p.claimant !== p.owner)', 'p.claimant >= 0)']], 'save', /^save: nobody takes their own point/],
  ['codec_clock', P, [['int(s.clock, 0, DRAIN22 - 1)', 'int(s.clock, 0, DRAIN22)']], 'save', /^save: the drain clock is under 2 seconds/],
  ['codec_neutral', P, [['&& (p.owner >= 0 || p.supplyTicks === 0));', ');']], 'save', /^save: a neutral point has no supply clock/],
  ['codec_xy', P, [['int(p.x, 0, n - 1)', 'int(p.x, 0, n)']], 'save', /^save: the points are on the map/],
  // 頁面
  ['toggle_stage', UI, [["  q.delete('stage');\n", '']], 'page', /^page: the points key switches the mode to points/],
  ['mode_valve', UI, [["on && q.get('mode') === 'points'", "q.get('mode') === 'points'"]], 'page', /^page: without the valve mode=points is ignored/],
  ['line_side', UI, [['${s.score[me]} · 敵方 ${s.score[1 - me]}', '${s.score[0]} · 敵方 ${s.score[1]}']], 'page', /^page: the status line follows our side/],
  ['menu_step', 'src/ui/startMenu.ts', [["(to === 'points' || from === 'points')) return 'points-pick';", "to === 'points') return 'points-pick';"]], 'page', /^page: the menu reaches points with its key/],
  ['order_goal', 'src/ui/startOrder.ts', [["goal: (zombies === 'points' ? pointsGoal22() : ", 'goal: (']], 'page', /^page: the start order says points/],
  ['save_title', 'src/ui/saveGame.ts', [["w.points ? '奪點 · ' : ", '']], 'page', /^page: the save title says points/],
  ['report_off', 'src/ui/report.ts', [['    ...(w.points ? { points:', '    ...(false ? { points:']], 'page', /^page: the report carries the score/],
  ['color_taking', UI, [['if (p.claimant >= 0 || presence22(w, p) === 3) return CONTESTED;', 'if (presence22(w, p) === 3) return CONTESTED;']], 'page', /^page: being taken — yellow/],
  // 接線
  ['no_issue', M, [["issue({ t: 'points' }); else if (V.r149", "issue({ t: 'bridgehead' }); else if (V.r149"]], 'wiring', /^wiring: the battle start sends points/],
  ['status_off', M, [['w.points ? pointsLine22(w, SIDE_PLAYER) : undefined', 'undefined']], 'wiring', /^wiring: the status line shows the score/],
  ['valve_gone', 'src/valves.ts', [["get r1022() { return on('1022'); }", 'get r1022() { return true; }']], 'wiring', /^wiring: the valve exists/],
  ['minimap_off', 'src/ui/minimap.ts', [[' drawPoints22(ctx, w, SIDE_PLAYER, counterbatteryProject);', '']], 'wiring', /^wiring: the minimap draws the points/],
  ['render_off', 'src/render/battle.ts', [[' this.pts22.paint(w);', '']], 'wiring', /^wiring: the battle view draws/],
  ['ai_hidden', 'src/sim/ai1024.ts', [['w.points ? away22(w, st, seen) : away1014(w, st, seen)', 'away1014(w, st, seen)']], 'wiring', /^wiring: the point squads are hidden/],
  ['menu_offer', 'src/ui/startMenu.ts', [["...(el('points-pick') ? ['points' as const] : []), ", '']], 'wiring', /^wiring: the start menu offers points/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1022 = /(^|&)noR1022=/.test(full1021) ? full1021 :', 'const full1022 = full1021; const unused1022 = /(^|&)noR1022=/.test(full1021) ? full1021 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1022=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/points1022.mjs'), path.join(temp, 'tests/points1022.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1022_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1022_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/points1022.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED points1022/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`points1022: ${cases.length} negative controls OK`);
