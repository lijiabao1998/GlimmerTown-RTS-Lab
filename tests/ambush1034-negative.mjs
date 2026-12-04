// R1034 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/ambush1034.mjs 的那一群）。卡面驗收 9。
// 本機接著跑：R1034_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1034-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const C = 'src/sim/convoy1024.ts', A = 'src/sim/ai1024.ts', S = 'src/sim/step.ts', W = 'src/sim/world.ts', UI = 'src/ui/ambush1034.ts', M = 'src/main.ts';
const cases = [
  // 開關、連線檢查、雜湊
  ['no_start', S, [["if (cmd.t === 'ambush') { if (!w.raid && !w.assault) start24(w, true); return; }", "if (cmd.t === 'ambush') return;"]], 'flag', /^flag: ambush after eco at tick 0 sets up the convoy with ambush 1/],
  ['as_convoy', S, [['start24(w, true); return; }', 'start24(w); return; }']], 'flag', /^flag: ambush after eco at tick 0 sets up the convoy with ambush 1/],
  ['own_player', C, [['(w.convoy?.ambush ? SIDE_ENEMY : SIDE_PLAYER)', '(SIDE_PLAYER)']], 'flag', /^flag: the first truck is due at a minute, none sent, two gates, the trucks are the enemy's/],
  ['assault_first', S, [['if (!w.raid && !w.assault) start24(w, true);', 'if (!w.raid) start24(w, true);']], 'flag', /^flag: a assault game takes no ambush/],
  ['raid_first', S, [['if (!w.raid && !w.assault) start24(w, true);', 'if (!w.assault) start24(w, true);']], 'flag', /^flag: a raid game takes no ambush/],
  ['net_closed', 'src/sim/commandCheck.ts', [["case 'ambush': ", '']], 'flag', /^flag: the net check takes ambush/],
  ['hash_flag', W, [['    if (s.ambush) f.int(0x414d4253).int(s.ambush);', '    if (false) f.int(0x414d4253).int(s.ambush);']], 'flag', /^hash: the ambush flag is in the hash/],
  // 進場點與終點
  ['gates_player', C, [['side = ambush ? SIDE_ENEMY : SIDE_PLAYER, reach', 'side = SIDE_PLAYER, reach']], 'gates', /^gates: map 0 — the trucks drive to the enemy headquarters/],
  ['goal_corner', C, [['g = ambush ? snap(w, reach, hq.x + hq.w, hq.z + hq.d) :', 'g = ambush ? snap(w, reach, hq.x + hq.w + 4, hq.z + hq.d + 4) :']], 'gates', /^gates: map 0 — the trucks drive to the enemy headquarters/],
  // 出車
  ['truck_player', C, [['const u: Unit = { id, side: side24(s),', 'const u: Unit = { id, side: SIDE_PLAYER,']], 'send', /^send: a new enemy truck, from gate 0, on the road/],
  // 送到、被毀、勝負
  ['home_player', C, [['  const hq = hqAlive(w, side);', '  const hq = hqAlive(w, SIDE_PLAYER);']], 'deliver', /^deliver: two cells from the enemy headquarters it is delivered/],
  ['supply_player', C, [['w.eco!.supply[side24(s)] += SUPPLY24;', 'w.eco!.supply[SIDE_PLAYER] += SUPPLY24;']], 'deliver', /^deliver: \+30 supply to the enemy/],
  ['win_player', C, [['{ w.winner = side24(s); return; }', '{ w.winner = SIDE_PLAYER; return; }']], 'deliver', /^lose: five delivered — the enemy wins/],
  ['lose_enemy', C, [['{ w.winner = 1 - side24(s); return; }', '{ w.winner = SIDE_ENEMY; return; }']], 'deliver', /^win: four shot down — we win/],
  // 電腦
  ['ai_escort_player', A, [['if (st.side === side24(s)) return road.length', 'if (st.side === 0) return road.length']], 'ai', /^ai: (our computer goes for the enemy trucks|the enemy escorts the first truck on the road)/],
  ['ai_truck_last', A, [['side !== side24(s) && t.kind === UK_TRUCK ? 0 : 1', 'side === side24(s) && t.kind === UK_TRUCK ? 0 : 1']], 'ai', /^ai: our squad shoots the truck before its escort/],
  // 存檔
  ['codec_flag', C, [['  if (s.ambush !== undefined && s.ambush !== 1) return false;', '']], 'save', /^save: ambush is 1 or nothing/],
  ['codec_side', C, [['u.side !== side || (t.st === ON24', '(t.st === ON24']], 'save', /^save: without the flag the enemy trucks are not a convoy/],
  // 頁面
  ['toggle_stage', UI, [["  q.delete('stage');\n", '']], 'page', /^page: the ambush key switches the mode to ambush/],
  ['mode_valve', UI, [["on && q.get('mode') === 'ambush'", "q.get('mode') === 'ambush'"]], 'page', /^page: without the valve mode=ambush is ignored/],
  ['line_swap', UI, [['伏擊 · 打掉 ${s.lost}／${LOSE24} · 送到 ${s.delivered}／${GOAL24}', '伏擊 · 打掉 ${s.delivered}／${LOSE24} · 送到 ${s.lost}／${GOAL24}']], 'page', /^page: the status line$/],
  ['line_countdown', UI, [['left = s.trucks.length < TRUCKS24 ?', 'left = true ?']], 'page', /^page: all eight out — no countdown/],
  ['goal_numbers', UI, [['打掉 ${LOSE24} 台就贏', '打掉 ${GOAL24} 台就贏']], 'page', /^page: the start order gives the card's numbers/],
  ['order_goal', 'src/ui/startOrder.ts', [["zombies === 'ambush' ? ambushGoal34() : ", '']], 'page', /^page: the start order says ambush/],
  ['order_place', 'src/ui/startOrder.ts', [['`${where} · 伏擊${ai ?', '`${where} · 護送${ai ?']], 'page', /^page: the start order says ambush/],
  ['menu_step', 'src/ui/startMenu.ts', [["(to === 'ambush' || from === 'ambush')) return 'ambush-pick';", "to === 'ambush') return 'ambush-pick';"]], 'page', /^page: the menu reaches ambush with its key/],
  ['save_title', 'src/ui/saveGame.ts', [["w.convoy?.ambush ? '伏擊 · ' : ", '']], 'page', /^page: the save title says ambush/],
  ['report_flag', 'src/ui/report.ts', [[', ...(w.convoy.ambush ? { ambush: 1 as const } : {})', '']], 'page', /^page: the report carries shot down/],
  ['summary_swap', UI, [['`打掉 ${r.lost}／${LOSE24} · 送到 ${r.delivered}／', '`打掉 ${r.delivered}／${LOSE24} · 送到 ${r.lost}／']], 'page', /^page: the report line/],
  // 接線
  ['no_issue', M, [["if (V.r019 && ambushMode34(q, V.r1034, w)) issue({ t: 'ambush' }); else if", "if (V.r019 && ambushMode34(q, V.r1034, w)) issue({ t: 'convoy' }); else if"]], 'wiring', /^wiring: the battle start sends ambush/],
  ['menu_state', M, [["...(ambushMode34(q, V.r1034, w) ? { mode: 'ambush' as const } : {})", "...(false ? { mode: 'ambush' as const } : {})"]], 'wiring', /^wiring: the start menu sees the ambush mode/],
  ['status_off', M, [['mode: w.convoy?.ambush ? ambushLine34(w) : ', 'mode: ']], 'wiring', /^wiring: the status line shows the ambush/],
  ['valve_gone', 'src/valves.ts', [["get r1034() { return on('1034'); }", 'get r1034() { return true; }']], 'wiring', /^wiring: the valve exists/],
  ['menu_offer', 'src/ui/startMenu.ts', [["...(el('ambush-pick') ? ['ambush' as const] : []), ", '']], 'wiring', /^wiring: the start menu offers ambush/],
  ['key_made', 'src/ui/zombiesMode.ts', [["ab.id = 'ambush-pick';", "ab.id = 'ambush-key';"]], 'wiring', /^wiring: the ambush key is made/],
  ['title_off', 'src/ui/reportView.ts', [['r.convoy?.ambush ? ambushTitle34(r.winner === 0) : ', '']], 'wiring', /^wiring: the report says ambush/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1034 = /(^|&)noR1034=/.test(full1033) ? full1033 :', 'const full1034 = full1033; const unused1034 = /(^|&)noR1034=/.test(full1033) ? full1033 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1034=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/ambush1034.mjs'), path.join(temp, 'tests/ambush1034.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1034_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1034_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/ambush1034.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED ambush1034/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`ambush1034: ${cases.length} negative controls OK`);
