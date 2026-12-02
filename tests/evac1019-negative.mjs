// R1019 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/evac1019.mjs 的那一群）。卡面驗收 9。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1019-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const E = 'src/sim/evac1019.ts', L = 'src/sim/landing1015.ts', S = 'src/sim/step.ts', W = 'src/sim/world.ts', M = 'src/main.ts';
const cases = [
  // 開關、連線檢查
  ['flag_dropped', S, [['startLanding(w, c.drop, c.hd, c.stage, c.carry, c.evac);', 'startLanding(w, c.drop, c.hd, c.stage, c.carry);']], 'flag', /^flag: evac ignores drop, stage and carry/],
  ['drop_kept', L, [['if (drop === 1 && !ev) w.landing.air', 'if (drop === 1) w.landing.air']], 'flag', /^flag: evac ignores drop, stage and carry/],
  ['stage_kept', L, [['const st = !ev && (stage === 1 || stage === 2 || stage === 3) ? stage : 0', 'const st = (stage === 1 || stage === 2 || stage === 3) ? stage : 0']], 'flag', /^flag: evac ignores drop, stage and carry/],
  ['net_open', 'src/sim/commandCheck.ts', [["  if (c.t === 'landing' && !evacCmdOk19(c)) return false;", '']], 'flag', /^flag: the net check refuses evac "1"/],
  ['net_mix', E, [['(c.evac !== 1 || (c.drop === undefined && c.stage === undefined && c.carry === undefined))', 'true']], 'flag', /^flag: the net check refuses evac with drop/],
  // 開局
  ['no_column', E, [['  ring(w, COLUMN19, COLUMN_AT19[0], COLUMN_AT19[1], SIDE_PLAYER);', '']], 'start', /^start: a column of eight sections/],
  ['early_ships', E, [['export const SHIP_FIRST19 = 150 * TICK_HZ;', 'export const SHIP_FIRST19 = 90 * TICK_HZ;']], 'start', /^start: the evac state starts empty/],
  ['early_wave', E, [['if (w.tick >= s.next) {', 'if (w.tick >= s.next - 600) {']], 'start', /^start: no enemy before 60 s/],
  // 敵人
  ['wave_rows', E, [['waves[Math.min(s.wave, waves.length - 1)]', 'waves[s.wave % waves.length]']], 'foes', /^foes: wave 9 carries its row/],
  ['flank_swap', E, [['s.wave % 2 === 1); s.wave++;', 's.wave % 2 === 0); s.wave++;']], 'foes', /^foes: wave 1 enters from an inland edge/],
  ['flank_near', E, [['export const FLANK19 = 64;', 'export const FLANK19 = 8;']], 'foes', /^foes: wave \d+ enters from a flank edge/],
  ['hq_close', E, [['< HQ_CLEAR19)) continue;', '< 0)) continue;']], 'foes', /^foes: wave \d+ enters from an inland edge/],
  ['inland_ignores_hq', E, [['if (hq && inland(w, ux, uz)) {', 'if (false && hq && inland(w, ux, uz)) {']], 'foes', /^foes: the inland wave goes for the HQ/],
  ['no_march', E, [["!(u.order === ORD_MOVE && u.tx === gx && u.tz === gz)) out.push({ t: 'move', side: SIDE_ENEMY, ids: [u.id], x: gx, z: gz });", '!(u.order === ORD_MOVE && u.tx === gx && u.tz === gz)) continue;']], 'foes', /^foes: the flank wave heads for a pickup point/],
  // 船
  ['ships_early', E, [['if (s.called < SHIPS19 && w.tick >= s.due) call(w, s);', 'if (s.called < SHIPS19 && w.tick >= s.due - 600) call(w, s);']], 'ships', /^ships: no boat before 150 s/],
  ['one_point', E, [['const at = s.called % POINTS19.length,', 'const at = 0,']], 'ships', /^ships: boat 2 sets out from the offing for point 1/],
  ['ship_obeys', E, [['      if (u.order !== ORD_MOVE || u.tx !== b.lx || u.tz !== b.lz) steer(w, u, b.lx, b.lz);   // 玩家的指令動不了小船', '']], 'ships', /^ships: a player order does not move the boat/],
  ['docked_obeys', E, [['      if (u.order !== ORD_IDLE || u.path.length) { u.order = ORD_IDLE; u.path = []; u.pathIdx = 0; }', '']], 'ships', /^ships: a docked boat ignores orders/],
  ['never_leaves', E, [['if (++b.t > DOCK19 || b.load.length >= CAP19)', 'if (++b.t > DOCK19 * 9 || b.load.length >= CAP19)']], 'ships', /^ships: the empty boat sails off the map/],
  // 上船
  ['no_cap', E, [['    if (b.load.length >= CAP19) break;\n', '']], 'board', /^board: four men within two cells go aboard/],
  ['reach_wide', E, [['> REACH19) continue;', '> REACH19 + 1) continue;']], 'board', /^board: four men within two cells go aboard/],
  ['tanks_board', E, [['u.ride || u.towBy || !evacKind19(u.kind)) continue;', 'u.ride || u.towBy) continue;']], 'board', /^board: four men within two cells go aboard/],
  ['riders_board', E, [['u.ride || u.towBy || !evacKind19(u.kind)) continue;', 'u.towBy || !evacKind19(u.kind)) continue;']], 'board', /^board: a man riding a vehicle is not taken/],
  ['aboard_drawn', L, [['(u.hp > 0 || atSea(w, cellOf(u.x), cellOf(u.z)))', '(atSea(w, cellOf(u.x), cellOf(u.z)))']], 'board', /^board: men aboard are not losses and not drawn/],
  ['aboard_lost', L, [['if ((!s.evac || (u.hp <= 0 && u.kind !== UK_BARGE)) && !home20(u)) lost++;', 'if (!home20(u)) lost++;']], 'board', /^board: men aboard are not losses and not drawn/],
  ['not_saved', E, [['u.alive = false; u.order = ORD_IDLE; s.saved += b.load.length; continue; }', 'u.alive = false; u.order = ORD_IDLE; continue; }']], 'board', /^board: they count as evacuated/],
  // 沉船
  ['sink_spares', E, [['if (!u.alive) { s.sunk++; s.drowned += b.load.length; for (const id of b.load) { const p = w.units[id - 1]; p.hp = 0; p.x = u.x; p.z = u.z; } continue; }', 'if (!u.alive) { s.sunk++; continue; }']], 'sink', /^sink: the boat counts as sunk and its men as drowned/],
  ['sink_on_beach', E, [['p.hp = 0; p.x = u.x; p.z = u.z; }', 'p.hp = 0; }']], 'sink', /^sink: the men go down with it, at sea/],
  // 勝負
  ['hq_loses', L, [['  if (s.evac) return evacWinner(w);   // R1019 撤退：指揮部倒了不算輸，看撤出幾個\n', '']], 'win', /^win: the simple plan gets/],
  ['no_goal', E, [['s.saved >= GOAL19 ? SIDE_PLAYER : SIDE_ENEMY', 's.saved >= 0 ? SIDE_PLAYER : SIDE_ENEMY']], 'win', /^win: left alone the evacuation fails/],
  ['no_early_end', E, [['const done = (s.called >= SHIPS19 && !s.ships.length)\n    || (', 'const done = (s.called >= SHIPS19 && !s.ships.length)\n    || (false && ']], 'win', /^win: with nothing left ashore and no boat carrying anyone it ends early/],
  // 存檔、雜湊
  ['save_unchecked', L, [['  if (l.evac !== undefined && !evac19Ok(l.evac, r, l)) return false;   // R1019\n', '']], 'save', /^save: refused — version 2/],
  ['save_on_map', E, [['p.side === SIDE_PLAYER && p.alive === false &&', 'p.side === SIDE_PLAYER &&']], 'save', /^save: refused — a man aboard still on the map/],
  ['save_any_kind', E, [['p.hp > 0 && evacKind19(p.kind as number);', 'p.hp > 0;']], 'save', /^save: refused — a tank aboard/],
  ['save_twice', E, [['if (!int(id, 1, units.length) || seen.has(id as number)) return false;', 'if (!int(id, 1, units.length)) return false;']], 'save', /^save: refused — the same man twice/],
  ['hash_no_evac', W, [[' if (l.evac) { const e = l.evac; f.int(0x4556)', ' if (l.evac && false) { const e = l.evac; f.int(0x4556)']], 'hash', /^hash: saved is folded in/],
  ['hash_no_ships', W, [['for (const b of e.ships) { f.int(b.id)', 'for (const b of e.ships.slice(9)) { f.int(b.id)']], 'hash', /^hash: a boat's t is folded in/],
  // 頁面
  ['line_no_goal', 'src/ui/evac1019.ts', [['撤出 ${e.saved}／${GOAL19} · 船', '撤出 ${e.saved} · 船']], 'page', /^page: the status line counts the men away/],
  ['menu_no_evac', 'src/ui/startMenu.ts', [["  if (from !== 'sandbox' && (to === 'evac' || from === 'evac')) return 'evac-pick';", '']], 'page', /^page: the menu enters the evacuation with the evac key/],
  ['report_no_evac', 'src/ui/report.ts', [['    ...(w.landing?.evac ? { evac: {', '    ...(w.landing?.evac && false ? { evac: {']], 'page', /^page: the report carries the evacuation/],
  ['start_text', 'src/ui/startOrder.ts', [["goal: (zombies === 'evac' ? evacGoal19() : stage ?", 'goal: (stage ?']], 'page', /^page: the start order explains the evacuation/],
  ['valve_ignored', M, [["V.r1015 && V.r1019 && q.get('mode') === 'evac')", "V.r1015 && q.get('mode') === 'evac')"]], 'wiring', /^wiring: the page starts an evacuation from mode=evac, only with the R1019 valve/],
  ['record_drops_evac', M, [["else if (w.landing?.evac) issue({ t: 'landing', evac: 1, ...(w.landing.hd ? { hd: 1 } : {}) }); ", '']], 'wiring', /^wiring: the record says evac/],
  ['report_title', 'src/ui/reportView.ts', [['const title = r.evac ? evacTitle19(r.winner === 0) : st ?', 'const title = st ?']], 'wiring', /^wiring: the report titles the evacuation/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1019 = /(^|&)noR1019=/.test(full1018) ? full1018 :', 'const full1019 = full1018; const unused1019 = /(^|&)noR1019=/.test(full1018) ? full1018 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1019=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/evac1019.mjs'), path.join(temp, 'tests/evac1019.mjs'));
  fs.copyFileSync(path.join(root, 'index.html'), path.join(temp, 'index.html'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1019_FROM;   // 本機接著跑：R1019_FROM=<突變名> 從那一個開始
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1019_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/evac1019.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED evac1019/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`evac1019: ${cases.length} negative controls OK`);
