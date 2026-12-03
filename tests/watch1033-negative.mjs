// R1033 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/watch1033.mjs 的那一群）。卡面驗收 8。
// 本機接著跑：R1033_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1033-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const W = 'src/sim/watch1033.ts', A = 'src/sim/ai1033.ts', S = 'src/sim/step.ts', UI = 'src/ui/watch1033.ts', R32 = 'src/ui/raid1032.ts', M = 'src/main.ts', H = 'src/sim/world.ts';
const cases = [
  // 開關、雜湊
  ['watch_any', S, [["if (cmd.t === 'raid' && cmd.watch === 1)", "if (cmd.t === 'raid' && cmd.watch)"]], 'flag', /^flag: only watch 1 counts/],
  ['after_plain', S, [['{ if (!w.raid) { start32(w); start33(w); } return; }', '{ start32(w); start33(w); return; }']], 'flag', /^flag: a watch raid after a plain raid does nothing/],
  ['no_start', S, [['{ if (!w.raid) { start32(w); start33(w); } return; }', '{ if (!w.raid) { start32(w); } return; }']], 'flag', /^flag: raid with watch 1 sets up the watch/],
  ['hash_off', H, [['    if (s.watch) {   // R1033', '    if (s.watch && !s.watch) {   // R1033']], 'flag', /^flag: the hash folds the watch/],
  ['hash_at', H, [['.int(0x57415443).int(v.at)', '.int(0x57415443)']], 'flag', /^flag: the hash folds the alarm step/],
  ['hash_points', H, [['.int(p.b[0]).int(p.b[1])', '.int(p.b[1])']], 'flag', /^flag: the hash folds the patrol points/],
  ['help_time', W, [['export const HELP33 = 60 * TICK_HZ;', 'export const HELP33 = 90 * TICK_HZ;']], 'flag', /^flag: the card's numbers/],
  ['help_kinds', W, [['[UK_LIGHT, UK_INFANTRY, UK_INFANTRY]', '[UK_INFANTRY, UK_INFANTRY, UK_INFANTRY]']], 'flag', /^flag: a light tank and two infantry squads/],
  // 巡邏
  ['patrol_count', W, [['for (let i = 0; i + 1 < s.guns.length; i++)', 'for (let i = 0; i + 2 < s.guns.length; i++)']], 'patrols', /^patrols: one patrol between each pair of guns/],
  ['patrol_kind', W, [['export const PATROL33 = UK_INFANTRY;', 'export const PATROL33 = UK_LIGHT;']], 'patrols', /^patrols: a patrol is one enemy infantry squad/],
  ['patrol_side', W, [['spawn32(w, SIDE_ENEMY, PATROL33,', 'spawn32(w, SIDE_PLAYER, PATROL33,']], 'patrols', /^patrols: a patrol is one enemy infantry squad/],
  ['patrol_start', W, [['a: [a[0], a[1]], b: [b[0], b[1]] });', 'a: [b[0], b[1]], b: [a[0], a[1]] });']], 'patrols', /^patrols: it starts on its first point/],
  ['way_ring', W, [['if (cheb(gun.x + dx, gun.z + dz, gun) === WAY33)', 'if (cheb(gun.x + dx, gun.z + dz, gun) === WAY33 - 1)']], 'patrols', /^patrols: the points are three cells from the guns/],
  ['way_near', W, [['  cells.sort(byNear32(home));\n  return cells.find', '  return cells.find']], 'patrols', /^patrols: the first point is the open cell nearest our HQ/],
  // 來回
  ['leg_flip', W, [['% 2 ? p.b : p.a', '% 2 ? p.a : p.b']], 'legs', /^legs: tick 0 heads for the first point/],
  ['leg_len', W, [['Math.floor(w.tick / LEG33)', 'Math.floor(w.tick / (LEG33 * 2))']], 'legs', /^legs: tick \d+ heads for the (first|second) point/],
  ['patrol_walk', A, [['if (!up) { const [x, z] = leg33(w, p); walk(override, side, u, x, z); return; }', 'if (!up) return;']], 'legs', /^legs: the patrol walks to its second point/],
  ['ai_hook', 'src/sim/ai2.ts', [['  if (st.five && w.raid?.watch) watch33(w, st, seen, override);', '']], 'legs', /^legs: the patrol walks to its second point/],
  // 警報
  ['seen_off', W, [['spotted(w, SIDE_ENEMY, u.x, u.z)', 'false']], 'alarm', /^alarm: raised the step a raider is seen/],
  ['seen_side', W, [['spotted(w, SIDE_ENEMY, u.x, u.z)', 'spotted(w, SIDE_PLAYER, u.x, u.z)']], 'alarm', /^alarm: not raised while nobody is seen or hurt/],
  ['step_hook', S, [['  if (w.raid?.watch) step33(w);', '  if (w.raid?.watch && !w.raid) step33(w);']], 'alarm', /^alarm: raised the step a raider is seen/],
  ['hurt_off', W, [['.find(p => hurt(w, p));', '.find(p => hurt(w, p) && false);']], 'alarm', /^alarm: a hurt guard raises it/],
  ['hurt_guns', W, [['[...s.guns, ...s.guards, ...v.patrols].find', '[...s.guards, ...v.patrols].find']], 'alarm', /^alarm: a downed gun raises it/],
  ['hurt_patrols', W, [['[...s.guns, ...s.guards, ...v.patrols].find', '[...s.guns, ...s.guards].find']], 'alarm', /^alarm: a hurt patrol raises it/],
  ['alarm_cell', W, [['v.ax = cellOf(where.x); v.az = cellOf(where.z);', 'v.ax = cellOf(where.x); v.az = cellOf(where.x);']], 'alarm', /^alarm: raised the step a raider is seen, at that raider's cell/],
  ['alarm_once', W, [['  if (v.at < 0) {\n', '  if (v.at < 0 || v.ax >= 0) {\n']], 'alarm', /^alarm: raised only once/],
  // 援兵
  ['help_early', W, [['w.tick === v.at + HELP33)', 'w.tick === v.at + HELP33 - 1)']], 'help', /^help: not one step early/],
  ['help_again', W, [['w.tick === v.at + HELP33)', 'w.tick >= v.at + HELP33)']], 'help', /^help: sent once/],
  ['help_kind', W, [['spawn32(w, SIDE_ENEMY, kind, c[0], c[1])', 'spawn32(w, SIDE_ENEMY, UK_INFANTRY, c[0], c[1])']], 'help', /^help: a light tank and two squads/],
  ['help_ring', W, [['export const HELP_R33 = 2;', 'export const HELP_R33 = 3;']], 'help', /^help: a light tank and two squads, two cells out/],
  // 電腦
  ['away_off', 'src/sim/ai1032.ts', [['...(st.side === SIDE_PLAYER ? [] : away33(w))', '...[]']], 'ai', /^ai: the patrols are hidden/],
  ['patrol_shoot', A, [['    const t = closest(u, seen);\n    if (t) { attack(override, side, u, t); return; }', '    const t = closest(u, seen);\n    if (t && !t) { attack(override, side, u, t); return; }']], 'ai', /^ai: a patrol that sees a raider shoots/],
  ['guards_early', A, [['  if (!up) return;\n', '']], 'ai', /^ai: before the alarm a raider eight cells off is left/],
  ['guards_range', A, [['near(e, gun.x, gun.z) <= ALERT33', 'near(e, gun.x, gun.z) <= ALERT33 - 4']], 'ai', /^ai: after the alarm guards take raiders within ten cells/],
  ['patrol_back', A, [['walk(override, side, u, p.a[0], p.a[1]);', 'walk(override, side, u, p.b[0], p.b[1]);']], 'ai', /^ai: after the alarm a patrol with nobody to shoot goes back/],
  ['help_search', A, [['if (w.tick < v.at + HELP33 + SEARCH33)', 'if (w.tick < v.at + HELP33)']], 'ai', /^ai: help first heads for the alarm cell/],
  ['help_chase', A, [['else if (home) walk(override, side, u, home.x, home.z);', 'else if (home) walk(override, side, u, v.ax, v.az);']], 'ai', /^ai: after the search it chases to where the team set out/],
  ['help_shoot', A, [['    if (t) { attack(override, side, u, t); continue; }', '    if (t && !t) { attack(override, side, u, t); continue; }']], 'ai', /^ai: help shoots a raider it sees/],
  // 存檔
  ['codec_off', 'src/sim/worldCodec.ts', [['  if (!ok33(r)) return null;', '']], 'save', /^save: patrols are enemy infantry/],
  ['codec_side', W, [['if (!u || u.side !== SIDE_ENEMY || !kinds.includes(u.kind)) return false;', 'if (!u || !kinds.includes(u.kind)) return false;']], 'save', /^save: patrols are enemy infantry/],
  ['codec_cell', W, [['one(p, [PATROL33]) && cell(p.a) && cell(p.b)', 'one(p, [PATROL33]) && cell(p.a)']], 'save', /^save: patrol points are on the map/],
  ['codec_help', W, [['v.help.length > HELP_KINDS33.length) return false;', 'v.help.length > 9) return false;']], 'save', /^save: at most three help units/],
  ['codec_at', W, [['!int(v.at, -1, s.until - 1)', '!int(v.at, -1, s.until)']], 'save', /^save: the alarm is within the time limit/],
  ['codec_ax', W, [['!int(v.ax, 0, n - 1) || !int(v.az, 0, n - 1)', '!int(v.ax, -1, n - 1) || !int(v.az, 0, n - 1)']], 'save', /^save: a raised alarm has its cell on the map/],
  ['codec_ids', W, [['!int(p.id, 1, units.length) || ids.has(p.id) ||', '!int(p.id, 1, units.length) ||']], 'save', /^save: no unit is on two lists/],
  // 頁面
  ['part_seen', UI, [["return '沒被發現';", "return '沒有被發現';"]], 'page', /^page: not seen yet/],
  ['part_clock', UI, [['mmss(v.at + HELP33 - w.tick)', 'mmss(HELP33)']], 'page', /^page: the countdown runs/],
  ['part_here', UI, [["return '援兵到了';", "return '援兵來了';"]], 'page', /^page: help is here/],
  ['line_part', R32, [["clock = `${watch ? ` · ${watch}` : ''} · 還有 ${time}`", "clock = ` · 還有 ${time}`"]], 'page', /^page: the status line carries the watch part/],
  ['goal_help', UI, [['${HELP33 / TICK_HZ} 秒後', '90 秒後']], 'page', /^page: the start order gives the card's numbers/],
  ['order_on', UI, [['(on ? { ...o, goal: `${o.goal}${watchGoal33()}` } : o)', '(o)']], 'page', /^page: the watch line follows the raid goal/],
  ['summary_none', UI, [["alarm < 0 ? ' · 沒拉警報' :", "alarm < 0 ? '' :"]], 'page', /^page: the report line says the alarm never went up/],
  ['summary_time', UI, [['` · 警報 ${mmss(alarm)}`', '` · 警報 ${alarm}`']], 'page', /^page: the report line gives when the alarm went up/],
  ['summary_wire', R32, [['用了 ${mmss(r.used)}${watchSummary33(r.alarm)}', '用了 ${mmss(r.used)}']], 'page', /^page: the report line with the alarm/],
  ['report_alarm', 'src/ui/report.ts', [[', ...(w.raid.watch ? { alarm: w.raid.watch.at } : {})', '']], 'page', /^page: the report keeps the alarm step/],
  // 接線
  ['issue_watch', M, [["issue({ t: 'raid', watch: 1 })", "issue({ t: 'raid' })"]], 'wiring', /^wiring: the battle start sends raid with watch/],
  ['order_wire', M, [['watchOrder33(raidMode32(q, V.r1032, w) && V.r1033, startOrderText(', 'watchOrder33(false, startOrderText(']], 'wiring', /^wiring: the start order adds the watch line/],
  ['valve_off', 'src/valves.ts', [["get r1033() { return on('1033'); }", 'get r1033() { return false; }']], 'wiring', /^wiring: the valve/],
  ['hook_order', 'src/sim/ai2.ts', [['  if (st.five && w.raid) raid32(w, st, seen, override);', '  if (st.five && w.raid) void 0;'], ['watch33(w, st, seen, override);   // R1033', 'watch33(w, st, seen, override); if (st.five && w.raid) raid32(w, st, seen, override);   // R1033']], 'wiring', /^wiring: the watch runs after the raid orders/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1033 = /(^|&)noR1033=/.test(full1032) ? full1032 :', 'const full1033 = full1032; const unused1033 = /(^|&)noR1033=/.test(full1032) ? full1032 :']], 'wiring', /^wiring: the cdp valve chain adds noR1033=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/watch1033.mjs'), path.join(temp, 'tests/watch1033.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1033_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1033_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/watch1033.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED watch1033/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`watch1033: ${cases.length} negative controls OK`);
