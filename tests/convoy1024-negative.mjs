// R1024 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/convoy1024.mjs 的那一群）。卡面驗收 9。
// 本機接著跑：R1024_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1024-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const C = 'src/sim/convoy1024.ts', A = 'src/sim/ai1024.ts', S = 'src/sim/step.ts', W = 'src/sim/world.ts', UI = 'src/ui/convoy1024.ts', M = 'src/main.ts';
const cases = [
  // 開關、連線檢查、雜湊
  ['no_start', S, [["if (cmd.t === 'convoy') { start24(w); return; }", "if (cmd.t === 'convoy') return;"]], 'flag', /^flag: convoy after eco at tick 0 sets up the convoy/],
  ['any_tick', C, [['if (w.tick !== 0 || !w.eco ||', 'if (!w.eco ||']], 'flag', /^flag: no convoy after tick 0/],
  ['zombies_ok', C, [['!w.eco || w.sandbox || w.zombies || w.landing || w.bridgehead || w.points || w.convoy) return;', '!w.eco || w.sandbox || w.landing || w.bridgehead || w.points || w.convoy) return;']], 'flag', /^flag: no convoy in zombie defence/],
  ['landing_ok', C, [['w.zombies || w.landing || w.bridgehead || w.points || w.convoy) return;', 'w.zombies || w.bridgehead || w.points || w.convoy) return;']], 'flag', /^flag: no convoy in coastal defence/],
  ['bridge_ok', C, [['w.landing || w.bridgehead || w.points || w.convoy) return;', 'w.landing || w.points || w.convoy) return;']], 'flag', /^flag: a bridgehead game takes no convoy/],
  ['points_ok', C, [['w.bridgehead || w.points || w.convoy) return;', 'w.bridgehead || w.convoy) return;']], 'flag', /^flag: a points game takes no convoy/],
  ['bridge_after', S, [["if ((cmd.t === 'bridgehead' || cmd.t === 'points') && w.convoy) return;", "if (cmd.t === 'points' && w.convoy) return;"]], 'flag', /^flag: a convoy game takes no bridgehead/],
  ['points_after', S, [["if ((cmd.t === 'bridgehead' || cmd.t === 'points') && w.convoy) return;", "if (cmd.t === 'bridgehead' && w.convoy) return;"]], 'flag', /^flag: a convoy game takes no points/],
  ['net_closed', 'src/sim/commandCheck.ts', [["case 'points': case 'convoy': ", "case 'points': "]], 'flag', /^flag: the net check takes convoy/],
  ['hash_next', W, [['f.int(0x43563234).int(s.next).int(s.delivered)', 'f.int(0x43563234).int(s.delivered)']], 'flag', /^hash: the next truck's tick is in the hash/],
  ['hash_counts', W, [['.int(s.delivered).int(s.lost)', '']], 'flag', /^hash: the delivered count is in the hash/],
  ['hash_cells', W, [['.int(s.goal[0]).int(s.goal[1]).int(s.gates[0][0]).int(s.gates[0][1]).int(s.gates[1][0]).int(s.gates[1][1])', '']], 'flag', /^hash: the goal cell is in the hash/],
  ['hash_trucks', W, [['for (const t of s.trucks) f.int(t.id).int(t.gate).int(t.st);', 'for (const t of s.trucks) f.int(t.id);']], 'flag', /^hash: each truck's state is in the hash/],
  // 進場點
  ['gate_middle', C, [['const a = snap(w, reach, n - 1, 0),', 'const a = snap(w, reach, n >> 1, 0),']], 'gates', /^gates: map 0 \(\d+,\d+\) — about as far from both headquarters/],
  ['no_reach', C, [['if (inGrid(w, cx, cz) && reach[cellIdx(w, cx, cz)] && !wireAt(w, cx, cz))', 'if (inGrid(w, cx, cz) && !wireAt(w, cx, cz))']], 'gates', /^gates: a walled-in corner/],
  // 出車
  ['first_late', C, [['export const FIRST24 = 60 * TICK_HZ;', 'export const FIRST24 = 61 * TICK_HZ;']], 'send', /^send: the first truck comes on at a minute/],
  ['every_fast', C, [['export const EVERY24 = 30 * TICK_HZ;', 'export const EVERY24 = 29 * TICK_HZ;']], 'send', /^send: the second truck is not early/],
  ['one_gate', C, [['const gate = s.trucks.length % 2, [x, z]', 'const gate = 0, [x, z]']], 'send', /^send: thirty seconds later the second comes on at the other gate/],
  ['no_order', C, [['if (p.length) { u.order = ORD_MOVE;', 'if (!p.length) { u.order = ORD_MOVE;']], 'send', /^send: it is told to drive to our headquarters/],
  ['no_spawn', C, [["  w.events.push({ e: 'spawn', unit: id, x: u.x, z: u.z });\n", '']], 'send', /^send: a spawn event is sent/],
  ['no_cap', C, [['if (s.trucks.length < TRUCKS24 && w.tick >= s.next) send(w, s);', 'if (w.tick >= s.next) send(w, s);']], 'send', /^send: eight trucks in all/],
  // 送到、被毀、勝負
  ['reach_far', C, [['export const REACH24 = 2;', 'export const REACH24 = 3;']], 'deliver', /^deliver: three cells from our headquarters is not there yet/],
  ['hp_zero', C, [['u.alive = false; u.order = ORD_IDLE;', 'u.alive = false; u.hp = 0; u.order = ORD_IDLE;']], 'deliver', /^deliver: two cells from our headquarters it is delivered/],
  ['no_supply', C, [['  w.eco!.supply[side24(s)] += SUPPLY24;', '  ;']], 'deliver', /^deliver: \+30 supply/],
  ['no_deliver_event', C, [["  w.events.push({ e: 'deliver', unit: u.id });\n", '']], 'deliver', /^deliver: a deliver event is sent/],
  ['riders_stay', C, [['for (const r of w.units) if (r.alive && (r.ride === u.id', 'for (const r of [] as Unit[]) if (r.alive && (r.ride === u.id']], 'deliver', /^deliver: who rode on it gets off first/],
  ['no_win', C, [['  if (s.delivered >= GOAL24) { w.winner = side24(s); return; }', '  if (false) { return; }']], 'deliver', /^win: five delivered — we win/],
  ['no_lost', C, [['if (!u.alive) { t.st = LOST24; s.lost++; }', 'if (!u.alive) { t.st = LOST24; }']], 'deliver', /^lose: truck 1 shot down counts as lost/],
  ['lose_early', C, [['export const LOSE24 = TRUCKS24 - GOAL24 + 1;', 'export const LOSE24 = TRUCKS24 - GOAL24;']], 'deliver', /^lose: 3 lost is not over yet/],
  ['win_again', C, [['if (!s || !w.eco || w.winner >= 0) return;', 'if (!s || !w.eco) return;']], 'deliver', /^win: decided once/],
  // 電腦
  ['ai_late', A, [['export const START24 = FIRST24;', 'export const START24 = FIRST24 * 2;']], 'ai', /^ai: the numbers are the card's/],
  ['ai_easy', A, [['export const SQUAD24 = [0, 1, 2, 3];', 'export const SQUAD24 = [0, 0, 2, 3];']], 'ai', /^ai: the numbers are the card's/],
  ['ai_off', 'src/sim/ai2.ts', [['  if (st.five && w.convoy) convoy24(w, st, all, seen, override);', '']], 'ai', /^ai: a minute in, both computers send units to the first gate/],
  ['ai_no_wait', A, [['  if (next) return next;\n', '']], 'ai', /^ai: the enemy computer goes for the trucks/],
  ['ai_old', A, [['if (!st.five || !s || !hq || w.tick < START24) return null;', 'if (!s || !hq || w.tick < START24) return null;']], 'ai', /^ai: older computers ignore the convoy/],
  ['ai_home', A, [['  if (seen.some(t => dist(t.x, t.z, hx, hz) <= HOME_CELLS * SUB)) return null;\n', '']], 'ai', /^ai: home first when ours is attacked/],
  // 存檔
  ['codec_open', 'src/sim/worldCodec.ts', [['  if (!ok24(r)) return null;', '']], 'save', /^save: at most eight trucks/],
  ['codec_len', C, [['|| s.trucks.length > TRUCKS24) return false;', ') return false;'], ['int(s.next, FIRST24, FIRST24 + TRUCKS24 * EVERY24)', 'int(s.next, FIRST24, FIRST24 + 99 * EVERY24)']], 'save', /^save: at most eight trucks/],
  ['codec_next', C, [['|| s.next !== FIRST24 + s.trucks.length * EVERY24) return false;', ') return false;']], 'save', /^save: the next truck is due thirty seconds after the last/],
  ['codec_done', C, [['&& s.delivered === s.trucks.filter(t => t.st === DONE24).length ', '']], 'save', /^save: the delivered count matches the trucks/],
  ['codec_lost', C, [['&& s.lost === s.trucks.filter(t => t.st === LOST24).length;', ';']], 'save', /^save: the lost count matches the trucks/],
  ['codec_gate', C, [['ids.has(t.id) || t.gate !== i % 2 ||', 'ids.has(t.id) ||']], 'save', /^save: the trucks take turns at the gates/],
  ['codec_kind', C, [['if (!u || u.kind !== UK_TRUCK || u.side', 'if (!u || u.side']], 'save', /^save: a convoy truck is a truck/],
  ['codec_alive', C, [['(t.st === ON24 && !u.alive) || ', '']], 'save', /^save: a truck on the road is alive/],
  ['codec_twice', C, [['|| ids.has(t.id) || t.gate', '|| t.gate']], 'save', /^save: each truck once/],
  ['codec_xy', C, [['int(c[0], 0, n - 1)', 'int(c[0], 0, n)']], 'save', /^save: the gates are on the map/],
  ['codec_points', C, [['r.landing || r.bridgehead || r.points) return false;', 'r.landing || r.bridgehead) return false;']], 'save', /^save: no convoy with points/],
  ['tp_strict', 'src/sim/transport92.ts', [['(car(u.kind) && !convoy.has(u.id as number))', 'car(u.kind)']], 'save', /^save: a mid-game save reads back to the same hash/],
  // 頁面
  ['toggle_stage', UI, [["  q.delete('stage');\n", '']], 'page', /^page: the convoy key switches the mode to convoy/],
  ['mode_valve', UI, [["on && q.get('mode') === 'convoy'", "q.get('mode') === 'convoy'"]], 'page', /^page: without the valve mode=convoy is ignored/],
  ['line_countdown', UI, [['left = s.trucks.length < TRUCKS24 ?', 'left = true ?']], 'page', /^page: all eight out — no countdown/],
  ['menu_step', 'src/ui/startMenu.ts', [["(to === 'convoy' || from === 'convoy')) return 'convoy-pick';", "to === 'convoy') return 'convoy-pick';"]], 'page', /^page: the menu reaches convoy with its key/],
  ['order_goal', 'src/ui/startOrder.ts', [["zombies === 'convoy' ? convoyGoal24() : ", '']], 'page', /^page: the start order says convoy/],
  ['save_title', 'src/ui/saveGame.ts', [["w.convoy ? '護送 · ' : ", '']], 'page', /^page: the save title says convoy/],
  ['report_off', 'src/ui/report.ts', [['    ...(w.convoy ? { convoy:', '    ...(false ? { convoy:']], 'page', /^page: the report carries delivered, lost/],
  ['report_road', 'src/ui/report.ts', [['road: w.convoy.trucks.length - w.convoy.delivered - w.convoy.lost,', 'road: w.convoy.trucks.length,']], 'page', /^page: the report carries delivered, lost/],
  // 接線
  ['no_issue', M, [["issue({ t: 'convoy' }); else if (V.r019 && pointsMode22", "issue({ t: 'points' }); else if (V.r019 && pointsMode22"]], 'wiring', /^wiring: the battle start sends convoy/],
  ['status_off', M, [['w.convoy ? convoyLine24(w) : w.points', 'w.points']], 'wiring', /^wiring: the status line shows the convoy/],
  ['valve_gone', 'src/valves.ts', [["get r1024() { return on('1024'); }", 'get r1024() { return true; }']], 'wiring', /^wiring: the valve exists/],
  ['minimap_off', 'src/ui/minimap.ts', [[' drawConvoy24(ctx, w, counterbatteryProject);', '']], 'wiring', /^wiring: the minimap draws the gates/],
  ['render_off', 'src/render/battle.ts', [[' this.cv24.paint(w);', '']], 'wiring', /^wiring: the battle view marks the gates/],
  ['ai_hidden', A, [['w.convoy ? away24(w, st, seen) : ', '']], 'wiring', /^wiring: the convoy squads are hidden/],
  ['menu_offer', 'src/ui/startMenu.ts', [["...(el('convoy-pick') ? ['convoy' as const] : []), ", '']], 'wiring', /^wiring: the start menu offers convoy/],
  ['title_off', 'src/ui/reportView.ts', [['r.convoy ? convoyTitle24(r.winner === 0) : ', '']], 'wiring', /^wiring: the report title says convoy/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1024 = /(^|&)noR1024=/.test(full1023) ? full1023 :', 'const full1024 = full1023; const unused1024 = /(^|&)noR1024=/.test(full1023) ? full1023 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1024=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/convoy1024.mjs'), path.join(temp, 'tests/convoy1024.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1024_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1024_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/convoy1024.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED convoy1024/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`convoy1024: ${cases.length} negative controls OK`);
