// R1036 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/haul1036.mjs 的那一群）。卡面驗收 9。
// 本機接著跑：R1036_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1036-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const H = 'src/sim/haul1036.ts', C = 'src/sim/convoy1024.ts', A = 'src/sim/ai1024.ts', S = 'src/sim/step.ts', W = 'src/sim/world.ts', UI = 'src/ui/haul1036.ts', M = 'src/main.ts';
const cases = [
  // 開局、互斥、連線檢查、雜湊
  ['no_start', S, [["if (cmd.t === 'haul') { start36(w); return; }", "if (cmd.t === 'haul') return;"]], 'flag', /^flag: haul after eco at tick 0 sets up our convoy and the enemy one/],
  ['no_rival', H, [['  w.rival = { gates:', '  if (false) w.rival = { gates:']], 'flag', /^flag: haul after eco at tick 0 sets up our convoy and the enemy one/],
  ['rival_ours', H, [['lost: 0, ambush: 1 };', 'lost: 0 };']], 'flag', /^flag: haul after eco at tick 0 sets up our convoy and the enemy one/],
  ['convoy_first', H, [['w.points || w.convoy || w.raid', 'w.points || w.raid']], 'flag', /^flag: a convoy game takes no haul/],
  ['raid_first', H, [['w.convoy || w.raid || w.assault)', 'w.convoy || w.assault)']], 'flag', /^flag: a raid game takes no haul/],
  ['assault_first', H, [['w.raid || w.assault) return;', 'w.raid) return;']], 'flag', /^flag: a assault game takes no haul/],
  ['net_closed', 'src/sim/commandCheck.ts', [["case 'haul': ", '']], 'flag', /^flag: the net check takes haul/],
  ['hash_rival', W, [['  if (w.rival) {   // R1036', '  if (false) {   // R1036']], 'flag', /^hash: the enemy convoy is in the hash/],
  ['hash_state', W, [['.int(0x48554c36).int(r.next)', '.int(0x48554c36)']], 'flag', /^hash: the enemy convoy's state is in the hash/],
  // 進場點與終點
  ['gates_same', H, [['w.rival = { gates: [theirs.gates[1], theirs.gates[0]],', 'w.rival = { gates: theirs.gates,']], 'gates', /^gates: map 0 — the enemy convoy as R1034, gates the other way round/],
  ['goal_ours', H, [['goal: theirs.goal, next', 'goal: mine.goal, next']], 'gates', /^gates: map 0 — the enemy convoy as R1034, gates the other way round/],
  // 出車
  ['no_rival_step', S, [['  if (w.rival) step24(w, w.rival);', '']], 'send', /^send: a minute in, one truck each/],
  ['truck_ours', C, [['const u: Unit = { id, side: side24(s),', 'const u: Unit = { id, side: own24(w),']], 'send', /^send: ours and theirs, both trucks on the road/],
  ['side_flip', C, [['(s: Convoy24): number => (s.ambush ? SIDE_ENEMY : SIDE_PLAYER)', '(s: Convoy24): number => (s.ambush ? SIDE_PLAYER : SIDE_ENEMY)']], 'send', /^send: ours and theirs, both trucks on the road/],
  // 送到、被毀、勝負
  ['home_ours', C, [['else if (nearHome24(w, u, side24(s))) deliver', 'else if (nearHome24(w, u)) deliver']], 'deliver', /^deliver: each truck at its own headquarters is delivered and leaves/],
  ['supply_ours', C, [['w.eco!.supply[side24(s)] += SUPPLY24;', 'w.eco!.supply[own24(w)] += SUPPLY24;']], 'deliver', /^deliver: \+30 supply to each side/],
  ['win_ours', C, [['{ w.winner = side24(s); return; }', '{ w.winner = own24(w); return; }']], 'deliver', /^lose: they deliver five — they win/],
  ['lose_ours', C, [['{ w.winner = 1 - side24(s); return; }', '{ w.winner = 1 - own24(w); return; }']], 'deliver', /^win: four of theirs shot down — we win/],
  ['theirs_first', S, [['  if (w.convoy) step24(w);   // R1024', '  if (false) step24(w);   // R1024'], ['  if (w.rival) step24(w, w.rival);', '  if (w.rival) step24(w, w.rival); if (w.convoy) step24(w);']], 'deliver', /^same step: both fifth deliveries in one step — ours is counted first/],
  ['after_end', C, [['if (!s || !w.eco || w.winner >= 0) return;', 'if (!s || !w.eco) return;']], 'deliver', /^same step: both fifth deliveries in one step — ours is counted first/],
  // 電腦
  ['focus_side', A, [['if (st.side === side24(s)) return road.length', 'if (st.side === 0) return road.length']], 'ai', /^ai: (and at their next gate|each escort follows its first truck)/],
  ['away_first', A, [['return f || g ? new Set([...a, ...b].map(u => u.id)) : null;', 'return f ? new Set(a.map(u => u.id)) : null;']], 'ai', /^ai: side \d — the earlier tactics leave both squads alone/],
  ['squads_share', A, [['convoy24(w, st, mine.filter(u => !first.includes(u)), seen, override, w.rival);', 'convoy24(w, st, mine, seen, override, w.rival);']], 'ai', /^ai: side \d — (the squads do not share units|the earlier tactics leave both squads alone)/],
  ['truck_last', A, [['side !== side24(s) && t.kind === UK_TRUCK ? 0 : 1', 'side === side24(s) && t.kind === UK_TRUCK ? 0 : 1']], 'ai', /^ai: our interceptors shoot the enemy truck before its escort/],
  // 存檔
  ['codec_off', 'src/sim/worldCodec.ts', [['  if (!ok36(r)) return null;', '']], 'save', /^save: the enemy convoy carries ambush 1$/],
  ['ok_ambush', H, [['|| s.ambush !== 1) return false;', ') return false;']], 'save', /^save: the enemy convoy carries ambush 1, even before its first truck/],
  ['ok_our_ambush', H, [["typeof c !== 'object' || c.ambush !== undefined ||", "typeof c !== 'object' ||"]], 'save', /^save: our convoy is not an ambush, even before its first truck/],
  ['ok_trucks', H, [['  return ok24({ ...r, convoy: s });', '  return true;']], 'save', /^save: an enemy convoy truck is the enemy's/],
  ['tp_rival', 'src/sim/transport92.ts', [['convoy.add(t.id);   // R1036', '0;   // R1036']], 'save', /^save: a mid-game save reads back to the same hash \(no tp\)/],   // 帶 tp 的局（ECO1014）本來就能有卡車；沒有 tp 的局（ECO）R092 的檢查只放過車隊的卡車
  // 頁面
  ['toggle_stage', UI, [["  q.delete('stage');\n", '']], 'page', /^page: the haul key switches the mode to haul/],
  ['mode_valve', UI, [["on && q.get('mode') === 'haul'", "q.get('mode') === 'haul'"]], 'page', /^page: without the valve mode=haul is ignored/],
  ['mode_zombies', UI, [['!w.sandbox && !w.zombies && !w.landing', '!w.sandbox && !w.landing']], 'page', /^page: not in zombie defence/],
  ['line_swap', UI, [['我方送到 ${c.delivered}／${GOAL24} 被毀 ${c.lost}', '我方送到 ${c.lost}／${GOAL24} 被毀 ${c.delivered}']], 'page', /^page: the status line$/],
  ['line_theirs', UI, [['敵方送到 ${r.delivered}／${GOAL24} 被毀 ${r.lost}', '敵方送到 ${c.delivered}／${GOAL24} 被毀 ${c.lost}']], 'page', /^page: the status line$/],
  ['line_countdown', UI, [['left = c.trucks.length < TRUCKS24 ?', 'left = true ?']], 'page', /^page: all eight out — no countdown/],
  ['goal_numbers', UI, [['或先打掉對方 ${LOSE24} 台的贏', '或先打掉對方 ${GOAL24} 台的贏']], 'page', /^page: the start order gives the card's numbers/],
  ['order_goal', 'src/ui/startOrder.ts', [["zombies === 'haul' ? haulGoal36() : ", '']], 'page', /^page: the start order says haul/],
  ['order_place', 'src/ui/startOrder.ts', [['`${where} · 搶運${ai ?', '`${where} · 護送${ai ?']], 'page', /^page: the start order says haul/],
  ['menu_step', 'src/ui/startMenu.ts', [["(to === 'haul' || from === 'haul')) return 'haul-pick';", "to === 'haul') return 'haul-pick';"]], 'page', /^page: the menu reaches haul with its key/],
  ['save_title', 'src/ui/saveGame.ts', [["w.rival ? '搶運 · ' : ", '']], 'page', /^page: the save title says haul/],
  ['report_rival', 'src/ui/report.ts', [['    ...(w.rival ? { rival:', '    ...(false ? { rival:']], 'page', /^page: the report carries both convoys/],
  ['title_swap', UI, [["(win ? '搶運成功' : '搶運失敗')", "(win ? '搶運失敗' : '搶運成功')"]], 'page', /^page: the report titles/],
  ['summary_swap', UI, [['我方：${one(mine)}<br>敵方：${one(rival)}', '我方：${one(rival)}<br>敵方：${one(mine)}']], 'page', /^page: the report lines/],
  // 接線
  ['no_issue', M, [["issue({ t: 'haul' }); else if", "issue({ t: 'convoy' }); else if"]], 'wiring', /^wiring: the battle start sends haul/],
  ['key_noreset', M, [['{ haul: () => { toggleHaul36(q); reset(); } }', '{ haul: () => { toggleHaul36(q); } }']], 'wiring', /^wiring: the haul key resets into the mode/],
  ['key_always', M, [["{ haul: phase === 'build' && !w.sandbox, hl:", '{ haul: !w.sandbox, hl:']], 'wiring', /^wiring: the haul key shows while setting up/],
  ['menu_state', M, [["...(haulMode36(q, V.r1036, w) ? { mode: 'haul' as const } : {})", "...(false ? { mode: 'haul' as const } : {})"]], 'wiring', /^wiring: the start menu sees the haul mode/],
  ['status_off', M, [[': w.rival ? haulLine36(w) : ', ': ']], 'wiring', /^wiring: the status line shows the haul/],
  ['order_off', M, [["(haulMode36(q, V.r1036, w) && 'haul') || ", '']], 'wiring', /^wiring: the start order says haul/],
  ['valve_gone', 'src/valves.ts', [["get r1036() { return on('1036'); }", 'get r1036() { return true; }']], 'wiring', /^wiring: the valve exists/],
  ['menu_offer', 'src/ui/startMenu.ts', [["...(el('haul-pick') ? ['haul' as const] : []), ", '']], 'wiring', /^wiring: the start menu offers haul/],
  ['key_made', 'src/ui/zombiesMode.ts', [["hl.id = 'haul-pick';", "hl.id = 'haul-key';"]], 'wiring', /^wiring: the haul key is made/],
  ['title_off', 'src/ui/reportView.ts', [['r.rival ? haulTitle36(r.winner === 0) : ', '']], 'wiring', /^wiring: the report says haul/],
  ['ai_off', 'src/sim/ai2.ts', [['  if (st.five && w.rival) rival36(w, st, all, seen, override);', '']], 'wiring', /^wiring: the computer runs the second squad/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1036 = /(^|&)noR1036=/.test(full1035) ? full1035 :', 'const full1036 = full1035; const unused1036 = /(^|&)noR1036=/.test(full1035) ? full1035 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1036=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/haul1036.mjs'), path.join(temp, 'tests/haul1036.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1036_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1036_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/haul1036.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED haul1036/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`haul1036: ${cases.length} negative controls OK`);
