// R1031 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/hold1031.mjs 的那一群）。卡面驗收 10。
// 本機接著跑：R1031_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1031-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const X = 'src/sim/assault1030.ts', A = 'src/sim/ai1030.ts', S = 'src/sim/step.ts', UI = 'src/ui/hold1031.ts', M = 'src/main.ts', R = 'src/ui/report.ts', V = 'src/ui/reportView.ts';
const cases = [
  // 開關、雜湊
  ['no_start', S, [["if (cmd.t === 'hold') { start30(w, true); return; }", "if (cmd.t === 'hold') return;"]], 'flag', /^flag: hold after eco at tick 0 digs in/],
  ['as_assault', S, [['{ start30(w, true); return; }', '{ start30(w); return; }']], 'flag', /^flag: hold after eco at tick 0 digs in/],
  ['time31', X, [['until: hold ? TIME31 : TIME30,', 'until: TIME30,']], 'flag', /^flag: hold after eco at tick 0 digs in/],
  ['hold_field', X, [[', ...(hold ? { hold: 1 as const } : {}) };', ' };']], 'flag', /^flag: hold after eco at tick 0 digs in/],
  ['hash_off', 'src/sim/world.ts', [['    if (s.hold) f.int(0x484f4c44).int(s.hold);', '']], 'flag', /^flag: the hash folds hold/],
  // 陣地、守軍
  ['def_side', X, [['const def = hold ? SIDE_PLAYER : SIDE_ENEMY,', 'const def = SIDE_ENEMY,']], 'works', /^works: map \d.* — nothing dug for the enemy/],
  ['home_from', X, [['home = hqAlive(w, 1 - def);', 'home = hqAlive(w, def);']], 'guards', /^guards: map \d.* — the first machine gun takes the post nearest the enemy HQ/],
  // 補給、勝負
  ['half_def', X, [['(side === def30(w) && w.tick % per === 0', '(side === SIDE_ENEMY && w.tick % per === 0']], 'supply', /^supply: ticks 1–2399 bring the besieged us 59/],
  ['step_win', X, [['w.winner = s.hold ? SIDE_PLAYER : SIDE_ENEMY;', 'w.winner = SIDE_ENEMY;']], 'win', /^win: tick 18,000 our HQ stands/],
  // 電腦
  ['ai_away', A, [['(w.assault && st.side === def30(w) ?', '(w.assault && st.side === 1 ?']], 'ai', /^ai: our garrison is hidden/],
  ['ai_guard', A, [['if (!s || st.side !== def30(w) || !hq) return;', 'if (!s || st.side !== 1 || !hq) return;']], 'ai', /^ai: a guard pulled off its post walks back/],
  // 存檔
  ['codec_side', X, [['u.side !== (s.hold ? SIDE_PLAYER : SIDE_ENEMY)', 'u.side !== (s.hold ? u.side : SIDE_ENEMY)']], 'save', /^save: guards are our units/],
  ['codec_time', X, [['s.until !== (s.hold ? TIME31 : TIME30)', 's.until !== (s.hold ? s.until : TIME30)']], 'save', /^save: the time limit is fifteen minutes/],
  ['codec_hold', X, [['  if (s.hold !== undefined && s.hold !== 1) return false;   // R1031\n', '']], 'save', /^save: hold is 1/],
  // 頁面
  ['mines_left', X, [['m.side === def30(w)).length', 'm.side === SIDE_ENEMY).length']], 'page', /^page: mines left counts ours/],
  ['report_mines', R, [['m.side === (w.assault!.hold ? 0 : 1)', 'm.side === 1']], 'page', /^page: the report carries time held/],
  ['report_hold', R, [[', ...(w.assault.hold ? { hold: 1 as const } : {})', '']], 'page', /^page: the report carries time held/],
  ['toggle_stage', UI, [["  q.delete('stage');\n", '']], 'page', /^page: the hold key switches the mode to hold/],
  ['mode_valve', UI, [["on && q.get('mode') === 'hold'", "q.get('mode') === 'hold'"]], 'page', /^page: without the valve mode=hold is ignored/],
  ['line_guards', UI, [['守軍 ${left30(w)}／', '守軍 ${w.assault!.guards.length}／']], 'page', /^page: the status line counts the guards left/],
  ['goal_time', UI, [['${TIME31 / TICK_HZ / 60} 分鐘', '20 分鐘']], 'page', /^page: the start order gives the card's numbers/],
  ['title_swap', UI, [["(win ? '守住陣地' : '陣地失守')", "(win ? '陣地失守' : '守住陣地')"]], 'page', /^page: the report titles/],
  ['summary_time', UI, [['`守了 ${mmss(r.used)} ·', '`守了 ${r.used} ·']], 'page', /^page: the report line/],
  ['menu_step', 'src/ui/startMenu.ts', [["(to === 'hold' || from === 'hold')) return 'hold-pick';", "to === 'hold') return 'hold-pick';"]], 'page', /^page: the menu reaches hold with its key/],
  ['order_goal', 'src/ui/startOrder.ts', [["zombies === 'hold' ? holdGoal31() : ", '']], 'page', /^page: the start order says hold/],
  ['save_title', 'src/ui/saveGame.ts', [["w.assault?.hold ? '堅守 · ' : ", '']], 'page', /^page: the save title says hold/],
  // 接線
  ['no_issue', M, [["issue({ t: 'hold' }); else if (V.r019 && assaultMode30", "issue({ t: 'assault' }); else if (V.r019 && assaultMode30"]], 'wiring', /^wiring: the battle start sends hold/],
  ['key_reset', M, [[' ...(V.r1031 ? { hold: () => { toggleHold31(q); reset(); } } : {}),', '']], 'wiring', /^wiring: the hold key resets into the mode/],
  ['key_show', M, [[", ...(V.r1031 ? { hold: phase === 'build' && !w.sandbox, hd: holdMode31(q, V.r1031, w) } : {})", '']], 'wiring', /^wiring: the hold key shows while deploying/],
  ['menu_mode', M, [["holdMode31(q, V.r1031, w) ? 'hold' : w.landing?.evac", 'w.landing?.evac']], 'wiring', /^wiring: the start menu sees the hold mode/],
  ['status_off', M, [['w.assault?.hold ? holdLine31(w) : ', '']], 'wiring', /^wiring: the status line shows the hold/],
  ['order_main', M, [[" || (holdMode31(q, V.r1031, w) && 'hold')", '']], 'wiring', /^wiring: the start order says hold/],
  ['valve_gone', 'src/valves.ts', [["get r1031() { return on('1031'); }", 'get r1031() { return true; }']], 'wiring', /^wiring: the valve exists/],
  ['menu_offer', 'src/ui/startMenu.ts', [["...(el('hold-pick') ? ['hold' as const] : []), ", '']], 'wiring', /^wiring: the start menu offers hold/],
  ['title_off', V, [['r.assault?.hold ? holdTitle31(r.winner === 0) : ', '']], 'wiring', /^wiring: the report title says hold/],
  ['line_off', V, [['r.assault?.hold ? `<p class="survival">${holdSummary31(r.assault)}</p>` : ', '']], 'wiring', /^wiring: the report line says hold/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1031 = /(^|&)noR1031=/.test(full1030) ? full1030 :', 'const full1031 = full1030; const unused1031 = /(^|&)noR1031=/.test(full1030) ? full1030 :']], 'wiring', /^wiring: the cdp valve chain adds noR1031=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/hold1031.mjs'), path.join(temp, 'tests/hold1031.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1031_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1031_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/hold1031.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED hold1031/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`hold1031: ${cases.length} negative controls OK`);
