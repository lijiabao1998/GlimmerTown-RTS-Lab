// R1030 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/assault1030.mjs 的那一群）。卡面驗收 10。
// 本機接著跑：R1030_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1030-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const X = 'src/sim/assault1030.ts', A = 'src/sim/ai1030.ts', S = 'src/sim/step.ts', UI = 'src/ui/assault1030.ts', M = 'src/main.ts';
const cases = [
  // 開關、雜湊
  ['no_start', S, [["if (cmd.t === 'assault') { start30(w); return; }", "if (cmd.t === 'assault') return;"]], 'flag', /^flag: assault after eco at tick 0 digs in/],
  ['late', X, [['if (w.tick !== 0 || !w.eco || w.sandbox', 'if (!w.eco || w.sandbox']], 'flag', /^flag: only at tick 0/],
  ['after_convoy', X, [['w.points || w.convoy || w.assault) return;', 'w.points || w.assault) return;']], 'flag', /^flag: not after convoy/],
  ['convoy_after', S, [["  if ((cmd.t === 'bridgehead' || cmd.t === 'points' || cmd.t === 'convoy') && w.assault) return;", '']], 'flag', /^flag: convoy after assault is ignored/],
  ['twice', X, [['w.convoy || w.assault) return;', 'w.convoy) return;']], 'flag', /^flag: a second assault does nothing/],
  ['hash_off', 'src/sim/world.ts', [['    for (const g of s.guards) f.int(g.id).int(g.x).int(g.z);\n', '']], 'flag', /^flag: the hash folds the assault/],
  // 陣地
  ['trench_road', X, [['(!road && t === TER_ROAD) || ', '']], 'works', /^works: map \d.* — trench cell .* on open ground/],
  ['wire_road', X, [['GAP30 - 1 || !open(w, x, z) ||', 'GAP30 - 1 || !open(w, x, z, true) ||']], 'works', /^works: map \d.* — wire .* off the road/],
  ['wire_gap', X, [['if (i % GAP30 === GAP30 - 1 || !open', 'if (!open']], 'works', /^works: map \d.* — every 6th cell of the wire ring is a gap/],
  ['mine_flag', X, [['  if (w.eco?.mine !== 1) return 0;\n', '']], 'works', /^works: map \d — no mines without the mine flag/],
  ['mine_seen', X, [['left: 0, seen: 0 });', 'left: 0, seen: 1 });']], 'works', /^works: map \d.* — mine .* hidden/],
  ['mine_kind', X, [['[[AT_MINE30, at], [AP_MINE30, ap]]', '[[AP_MINE30, at], [AP_MINE30, ap]]']], 'works', /^works: map \d.* — mine .* anti-tank on the road/],
  // 守軍
  ['guard_space', X, [['>= SPACE30)', '>= 1)']], 'guards', /^guards: map \d.* — posts are 3 cells apart/],
  ['guard_near', X, [['d2(a) - d2(b) ||', 'd2(b) - d2(a) ||']], 'guards', /^guards: map \d.* — the first machine gun takes the post nearest our HQ/],
  ['bag_off', X, [['if (kind === UK_MG && w.eco?.bag === 1) {', 'if (false) {']], 'guards', /^guards: map \d full — the machine gun sits behind a finished sandbag/],
  ['bag_in_trench', X, [['      segs.splice(segs.indexOf(s), 1);\n', '']], 'guards', /^guards: map \d full — the machine gun sits behind a finished sandbag/],
  ['mortar_ring', X, [['around30(hq, MORTAR30)', 'around30(hq, MORTAR30 + 1)']], 'guards', /^guards: map \d.* — guard \d on the mortar ring/],
  // 補給、勝負
  ['half_off', 'src/sim/eco.ts', [['    if (w.assault) e.supply[side] -= half30(w, side, incomeTicks(w) || ECO_INCOME_TICKS);', '']], 'supply', /^supply: ticks 1–2399 bring us 119 and the besieged enemy 59/],
  ['half_both', X, [['(side === def30(w) && w.tick % per === 0', '(w.tick % per === 0']], 'supply', /^supply: ticks 1–2399 bring us 119 and the besieged enemy 59/],
  ['time_late', X, [['if (w.tick + 1 >= s.until)', 'if (w.tick >= s.until)']], 'win', /^win: tick 24,000 the enemy holds/],
  ['time_twice', X, [['if (!s || w.winner >= 0) return;', 'if (!s) return;']], 'win', /^win: taking the enemy HQ wins even on the last tick/],
  ['step_off', S, [['  if (w.assault) step30(w);', '']], 'win', /^win: tick 24,000 the enemy holds/],
  // 電腦
  ['ai_back', A, [['> POST30) {', '> POST30 + 5) {']], 'ai', /^ai: a guard pulled off its post walks back/],
  ['ai_stop', A, [["u.order === ORD_IDLE ? null : { t: 'stop', side, ids: [u.id] }", 'null']], 'ai', /^ai: a guard on its post that was sent off stops/],
  ['ai_inside', A, [['< TRENCH30);', '< TRENCH30 + 99);']], 'ai', /^ai: attackers outside the trench line are left to the guns/],
  ['ai_side', A, [['(w.assault && st.side === def30(w) ?', '(w.assault ?']], 'ai', /^ai: the attacking computer is not touched/],
  ['ai_wire', 'src/sim/ai2.ts', [['  if (st.five && w.assault) assault30(w, st, seen, override);', '']], 'wiring', /^wiring: the fifth AI holds the trench line/],
  ['away_off', 'src/sim/ai1024.ts', [['w.assault ? away30(w, st) : ', '']], 'wiring', /^wiring: the garrison is hidden/],
  // 存檔
  ['codec_off', 'src/sim/worldCodec.ts', [['  if (!ok30(r)) return null;', '']], 'save', /^save: at most eight guards/],
  ['codec_count', X, [['s.guards.length > ALL30 || ', '']], 'save', /^save: at most eight guards/],
  ['codec_side', X, [['if (!u || u.side !== (s.hold ? SIDE_PLAYER : SIDE_ENEMY) || ', 'if (!u || ']], 'save', /^save: guards are enemy units/],
  ['codec_twice', X, [['|| ids.has(g.id) || ', '|| ']], 'save', /^save: each guard once/],
  ['codec_until', X, [['if (s.until !== (s.hold ? TIME31 : TIME30) || ', 'if (']], 'save', /^save: the time limit is twenty minutes/],
  ['codec_xy', X, [['int(g.x, 0, n - 1)', 'int(g.x, 0, n)']], 'save', /^save: posts on the map/],
  ['codec_mines', X, [['int(s.mines, 0, MAX1009)', 'int(s.mines, 0, 99)']], 'save', /^save: at most 24 mines laid/],
  ['codec_convoy', X, [['r.points || r.convoy) return false;', 'r.points) return false;']], 'save', /^save: not together with a convoy/],
  // 頁面
  ['toggle_stage', UI, [["  q.delete('stage');\n", '']], 'page', /^page: the assault key switches the mode to assault/],
  ['mode_valve', UI, [["on && q.get('mode') === 'assault'", "q.get('mode') === 'assault'"]], 'page', /^page: without the valve mode=assault is ignored/],
  ['line_guards', UI, [['守軍 ${left30(w)}／', '守軍 ${w.assault!.guards.length}／']], 'page', /^page: the status line counts the guards left/],
  ['menu_step', 'src/ui/startMenu.ts', [["(to === 'assault' || from === 'assault')) return 'assault-pick';", "to === 'assault') return 'assault-pick';"]], 'page', /^page: the menu reaches assault with its key/],
  ['order_goal', 'src/ui/startOrder.ts', [["zombies === 'assault' ? assaultGoal30() : ", '']], 'page', /^page: the start order says assault/],
  ['save_title', 'src/ui/saveGame.ts', [["w.assault ? '攻堅 · ' : ", '']], 'page', /^page: the save title says assault/],
  ['report_off', 'src/ui/report.ts', [['    ...(w.assault ? { assault:', '    ...(false ? { assault:']], 'page', /^page: the report carries time used/],
  ['report_alive', 'src/ui/report.ts', [['guards: w.assault.guards.filter(g => w.units[g.id - 1]?.alive).length,', 'guards: w.assault.guards.length,']], 'page', /^page: the report carries time used/],
  ['summary_time', UI, [['`用了 ${mmss(r.used)} ·', '`用了 ${r.used} ·']], 'page', /^page: the report line/],
  // 接線
  ['no_issue', M, [["issue({ t: 'assault' }); else if (V.r019 && convoyMode24", "issue({ t: 'convoy' }); else if (V.r019 && convoyMode24"]], 'wiring', /^wiring: the battle start sends assault/],
  ['key_reset', M, [[' ...(V.r1030 ? { assault: () => { toggleAssault30(q); reset(); } } : {}),', '']], 'wiring', /^wiring: the assault key resets into the mode/],
  ['key_show', M, [[", ...(V.r1030 ? { assault: phase === 'build' && !w.sandbox, as: assaultMode30(q, V.r1030, w) } : {})", '']], 'wiring', /^wiring: the assault key shows while deploying/],
  ['menu_mode', M, [["rye: V.r026, ...(assaultMode30(q, V.r1030, w) ? { mode: 'assault' as const } : {}) })", "rye: V.r026 })"]], 'wiring', /^wiring: the start menu sees the assault mode/],
  ['status_off', M, [['w.assault ? assaultLine30(w) : w.convoy', 'w.convoy']], 'wiring', /^wiring: the status line shows the assault/],
  ['order_place', M, [[" || (assaultMode30(q, V.r1030, w) && 'assault')", '']], 'wiring', /^wiring: the start order says assault/],
  ['valve_gone', 'src/valves.ts', [["get r1030() { return on('1030'); }", 'get r1030() { return true; }']], 'wiring', /^wiring: the valve exists/],
  ['menu_offer', 'src/ui/startMenu.ts', [["...(el('assault-pick') ? ['assault' as const] : []), ", '']], 'wiring', /^wiring: the start menu offers assault/],
  ['title_off', 'src/ui/reportView.ts', [['r.assault ? assaultTitle30(r.winner === 0) : ', '']], 'wiring', /^wiring: the report title says assault/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1030 = /(^|&)noR1030=/.test(full1029) ? full1029 :', 'const full1030 = full1029; const unused1030 = /(^|&)noR1030=/.test(full1029) ? full1029 :']], 'wiring', /^wiring: the cdp valve chain adds noR1030=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/assault1030.mjs'), path.join(temp, 'tests/assault1030.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1030_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1030_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/assault1030.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED assault1030/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`assault1030: ${cases.length} negative controls OK`);
