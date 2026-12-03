// R1032 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/raid1032.mjs 的那一群）。卡面驗收 10。
// 本機接著跑：R1032_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1032-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const X = 'src/sim/raid1032.ts', A = 'src/sim/ai1032.ts', S = 'src/sim/step.ts', UI = 'src/ui/raid1032.ts', M = 'src/main.ts', R = 'src/ui/report.ts', V = 'src/ui/reportView.ts';
const cases = [
  // 開關、雜湊
  ['no_start', S, [["if (cmd.t === 'raid') { start32(w); return; }", "if (cmd.t === 'raid') return;"]], 'flag', /^flag: raid after eco at tick 0 sets up the raid/],
  ['late', X, [['if (w.tick !== 0 || !w.eco ||', 'if (!w.eco ||']], 'flag', /^flag: only at tick 0/],
  ['after_assault', X, [['|| w.convoy || w.assault || w.raid) return;', '|| w.convoy || w.raid) return;']], 'flag', /^flag: not after assault/],
  ['gate', S, [["  if ((cmd.t === 'assault' || cmd.t === 'hold' || cmd.t === 'bridgehead' || cmd.t === 'points' || cmd.t === 'convoy') && w.raid) return;", "  if ((cmd.t === 'assault' || cmd.t === 'hold') && w.raid) return;"]], 'flag', /^flag: convoy after raid is ignored/],
  ['hash_off', 'src/sim/world.ts', [['  if (w.raid) {   // R1032 只在有時折', '  if (w.raid && !w.raid) {']], 'flag', /^flag: the hash folds the raid/],
  ['hash_gun', 'src/sim/world.ts', [['for (const g of s.guards) f.int(g.id).int(g.x).int(g.z).int(g.gun);', 'for (const g of s.guards) f.int(g.id).int(g.x).int(g.z);']], 'flag', /^flag: the hash folds which gun a guard keeps/],
  // 開局的兵、補給
  ['no_clear', X, [['for (const u of w.units) if (u.alive && !g.some(p => p.id === u.id))', 'for (const u of w.units) if (u.alive && !g.some(p => p.id === u.id) && u.side === SIDE_ENEMY)']], 'clear', /^clear: map 0 — only the raid team, the guns and their guards are on the field/],
  ['supply_start', X, [['  e.supply = [0, 0]; ', '  ']], 'supply', /^supply: zero at the start — a produce sent right after the raid/],
  ['supply_step', 'src/sim/eco.ts', [['    if (w.raid) broke32(w, side);', '    if (w.raid && side) broke32(w, side);']], 'supply', /^supply: zero after the first tick/],
  // 突擊隊
  ['team_kind', X, [['[UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_MG, UK_SNIPER, UK_ENGINEER]', '[UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_MG, UK_SNIPER, UK_INFANTRY]']], 'team', /^team: map 0 — six: three infantry/],
  ['team_ring', X, [['export const START32 = 2;', 'export const START32 = 3;']], 'team', /^team: map 0 — \d+ starts 2 cells out from our HQ/],
  // 砲與守衛
  ['gun_kind', X, [['spawn(w, SIDE_ENEMY, UK_HOWITZER, c[0], c[1])', 'spawn(w, SIDE_ENEMY, UK_INFANTRY, c[0], c[1])']], 'guns', /^guns: map 0 — gun \d+ is an enemy howitzer/],
  ['gun_far', X, [['export const NEAR32 = 6, FAR32 = 10;', 'export const NEAR32 = 6, FAR32 = 14;']], 'guns', /^guns: map 0 — gun \d+ 6–10 cells out from the enemy HQ/],
  ['gun_space', X, [['export const SPACE32 = 6;', 'export const SPACE32 = 2;']], 'guns', /^guns: map 0 — guns are 6 cells apart/],
  ['gun_three', X, [['export const GUNS32 = 3;', 'export const GUNS32 = 2;']], 'guns', /^guns: map 0 — three guns/],
  ['guard_two', X, [['export const GUARD32: readonly number[] = [UK_MG, UK_INFANTRY];', 'export const GUARD32: readonly number[] = [UK_MG];']], 'guns', /^guns: map 0 — two guards a gun/],
  ['guard_near', X, [['export const GUARD_R32 = 2;', 'export const GUARD_R32 = 5;']], 'guns', /^guns: map \d.* — guard \d+ within 2 cells of its gun/],
  // 勝負
  ['win_guns', X, [['if (!gunsLeft32(w) && home32(w) === left)', 'if (home32(w) === left)']], 'win', /^win: everyone at home but the guns stand — not yet/],
  ['win_all', X, [['if (!gunsLeft32(w) && home32(w) === left)', 'if (!gunsLeft32(w) && home32(w) > 0)']], 'win', /^win: guns down but one raider still out — not yet/],
  ['win_living', X, [['live(w, w.raid.team).filter(u => !u.ride && ring30', 'w.raid.team.map(p => w.units[p.id - 1]).filter(u => !u.ride && ring30']], 'win', /^win: the dead do not have to come home, the living do/],
  ['win_wiped', X, [['if (!left || !hqAlive(w, SIDE_PLAYER))', 'if (!hqAlive(w, SIDE_PLAYER))']], 'win', /^win: the whole team lost — the raid fails/],
  ['win_time', X, [['if (w.tick + 1 >= s.until) w.winner = SIDE_ENEMY;', 'if (w.tick >= s.until) w.winner = SIDE_ENEMY;']], 'win', /^win: tick 18,000 — out of time/],
  ['win_hq', S, [['  if (w.raid) return;   // R1032 突襲：勝負只看 step32（敵方指揮部倒了不算贏）\n', '']], 'win', /^win: the enemy HQ falling does not end a raid/],
  ['win_home', X, [['if (!left || !hqAlive(w, SIDE_PLAYER))', 'if (!left)']], 'win', /^win: losing our HQ loses/],
  ['step_off', S, [['  if (w.raid) step32(w);', '  if (w.raid && !w.raid) step32(w);']], 'win', /^win: guns down and every raider back — the raid succeeds/],
  // 電腦
  ['ai_hide_me', A, [['(st.side === SIDE_PLAYER ? w.raid.team :', '(st.side === SIDE_PLAYER ? [] :']], 'ai', /^ai: our team is hidden/],
  ['ai_hide_guns', A, [[': [...w.raid.guns, ...w.raid.guards])', ': [...w.raid.guards])']], 'ai', /^ai: the guns and guards are hidden/],
  ['ai_post', A, [['else goBack(override, side, u, g, POST32);', 'else goBack(override, side, u, g, 4);']], 'ai', /^ai: a guard pulled off its post walks back/],
  ['ai_alert', A, [['export const ALERT32 = 6;', 'export const ALERT32 = 8;']], 'ai', /^ai: raiders farther than six cells from a gun are left alone/],
  ['ai_goal', A, [['|| a.id - b.id)[0] : guns[0];', '|| a.id - b.id).at(-1) : guns[0];']], 'ai', /^ai: our team goes for the gun nearest our HQ/],
  ['ai_foes', A, [['attack(override, side, u, closest(u, foes) ?? goal)', 'attack(override, side, u, goal)']], 'ai', /^ai: a guard seen near that gun is shot first/],
  ['ai_home', A, [['else goBack(override, side, u, p, 0);', 'else goBack(override, side, u, p, 6);']], 'ai', /^ai: with the guns down each raider walks back/],
  // 存檔
  ['codec_side', X, [['if (!u || u.side !== side || !kinds.includes(u.kind)) return false;', 'if (!u || !kinds.includes(u.kind)) return false;']], 'save', /^save: guns are enemy howitzers|^save: the team is ours/],
  ['codec_time', X, [['if (s.until !== TIME32 ||', 'if (s.until < 0 ||']], 'save', /^save: the time limit is fifteen minutes/],
  ['codec_max', X, [['s.guns.length > GUNS32 ||', 's.guns.length > 9 ||']], 'save', /^save: at most three guns/],
  ['codec_gun', X, [['int(p.gun, 0, s.guns.length - 1)', 'int(p.gun, 0, 9)']], 'save', /^save: a guard keeps one of the guns/],
  ['codec_empty', X, [['|| !s.guns.length ||', '||']], 'save', /^save: a raid has a gun/],
  ['codec_mode', X, [['r.bridgehead || r.points || r.convoy || r.assault) return false;', 'r.bridgehead || r.convoy || r.assault) return false;']], 'save', /^save: not with another mode/],
  // 頁面
  ['toggle_stage', UI, [["  q.delete('stage');\n", '']], 'page', /^page: the raid key switches the mode to raid/],
  ['mode_valve', UI, [["on && q.get('mode') === 'raid'", "q.get('mode') === 'raid'"]], 'page', /^page: without the valve mode=raid is ignored/],
  ['line_guns', UI, [['`突襲 · 砲 ${left}／', '`突襲 · 砲 ${s.guns.length}／']], 'page', /^page: the status line counts the guns and the team left/],
  ['line_back', UI, [['撤回 ${home32(w)}／', '撤回 ${team}／']], 'page', /^page: with the guns down it counts who is back/],
  ['goal_time', UI, [['${TIME32 / TICK_HZ / 60} 分鐘', '20 分鐘']], 'page', /^page: the start order gives the card's numbers/],
  ['title_swap', UI, [["(win ? '突襲成功' : '突襲失敗')", "(win ? '突襲失敗' : '突襲成功')"]], 'page', /^page: the report titles/],
  ['summary_time', UI, [['用了 ${mmss(r.used)}', '用了 ${r.used}']], 'page', /^page: the report line/],
  ['menu_step', 'src/ui/startMenu.ts', [["(to === 'raid' || from === 'raid')) return 'raid-pick';", "to === 'raid') return 'raid-pick';"]], 'page', /^page: the menu reaches raid with its key/],
  ['order_goal', 'src/ui/startOrder.ts', [["zombies === 'raid' ? raidGoal32() : ", '']], 'page', /^page: the start order says raid/],
  ['save_title', 'src/ui/saveGame.ts', [["w.raid ? '突襲 · ' : ", '']], 'page', /^page: the save title says raid/],
  ['report_start', R, [['  if (ecoStart && w.tick === 1 && w.raid) st.start', '  if (ecoStart && w.tick === 1 && !w.raid) st.start']], 'page', /^page: the report's opening row counts the team/],
  ['report_down', R, [['down: w.raid.guns.filter(g => !w.units[g.id - 1]?.alive).length', 'down: 0']], 'page', /^page: the report carries guns downed/],
  // 接線
  ['no_issue', M, [["issue({ t: 'raid' }); else if (V.r019 && holdMode31", "issue({ t: 'hold' }); else if (V.r019 && holdMode31"]], 'wiring', /^wiring: the battle start sends raid/],
  ['key_reset', M, [[' ...(V.r1032 ? { raid: () => { toggleRaid32(q); reset(); } } : {}),', '']], 'wiring', /^wiring: the raid key resets into the mode/],
  ['key_show', M, [[", ...(V.r1032 ? { raid: phase === 'build' && !w.sandbox, rd: raidMode32(q, V.r1032, w) } : {})", '']], 'wiring', /^wiring: the raid key shows while deploying/],
  ['menu_mode', M, [["raidMode32(q, V.r1032, w) ? 'raid' : w.zombies", 'w.zombies']], 'wiring', /^wiring: the start menu sees the raid mode/],
  ['status_off', M, [['w.raid ? raidLine32(w) : ', '']], 'wiring', /^wiring: the status line shows the raid/],
  ['order_main', M, [[" || (raidMode32(q, V.r1032, w) && 'raid')", '']], 'wiring', /^wiring: the start order says raid/],
  ['valve_gone', 'src/valves.ts', [["get r1032() { return on('1032'); }", 'get r1032() { return true; }']], 'wiring', /^wiring: the valve exists/],
  ['menu_offer', 'src/ui/startMenu.ts', [["...(el('raid-pick') ? ['raid' as const] : []), ", '']], 'wiring', /^wiring: the start menu offers raid/],
  ['title_off', V, [['r.raid ? raidTitle32(r.winner === 0) : ', '']], 'wiring', /^wiring: the report title says raid/],
  ['line_off', V, [['r.raid ? `<p class="survival">${raidSummary32(r.raid)}</p>` : ', '']], 'wiring', /^wiring: the report line says raid/],
  ['paint_off', 'src/render/battle.ts', [[' this.rd32.paint(w);', '']], 'wiring', /^wiring: the gun rings are painted/],
  ['away_hook', 'src/sim/ai1024.ts', [['w.raid ? away32(w, st) : ', '']], 'wiring', /^wiring: the fifth computer hides the raid units/],
  ['ai_hook', 'src/sim/ai2.ts', [['  if (st.five && w.raid) raid32(w, st, seen, override);', '']], 'wiring', /^wiring: the fifth computer runs the raid orders/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1032 = /(^|&)noR1032=/.test(full1031) ? full1031 :', 'const full1032 = full1031; const unused1032 = /(^|&)noR1032=/.test(full1031) ? full1031 :']], 'wiring', /^wiring: the cdp valve chain adds noR1032=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/raid1032.mjs'), path.join(temp, 'tests/raid1032.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1032_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1032_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/raid1032.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED raid1032/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`raid1032: ${cases.length} negative controls OK`);
