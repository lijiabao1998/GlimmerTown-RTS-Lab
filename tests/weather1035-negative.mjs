// R1035 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/weather1035.mjs 的那一群）。卡面驗收 8。
// 本機接著跑：R1035_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1035-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const W = 'src/sim/world.ts', R = 'src/sim/rules.ts', S35 = 'src/sim/weather1035.ts', S29 = 'src/sim/weather1029.ts', X = 'src/sim/weather056.ts', V = 'src/render/weather056.ts';
const U35 = 'src/ui/weather1035.ts', U29 = 'src/ui/weather1029.ts', UX = 'src/ui/weather056.ts', K = 'src/ui/skirmish.ts', SM = 'src/ui/startMenu.ts';
const cases = [
  // 開關與數字
  ['rules_off', R, [['cmd.weather === CHANGING35 || cmd.weather === 1', 'cmd.weather === 1']], 'flag', /^flag: rules weather=6 sets w\.rules\.weather/],
  ['rules_seven', R, [['cmd.weather === CHANGING35 || cmd.weather === 1', 'cmd.weather === CHANGING35 || cmd.weather === 7 || cmd.weather === 1']], 'flag', /^flag: weather 7 is not a weather/],
  ['cycle_len', W, [['CYCLE35 = 20 * 60 * TICK_HZ', 'CYCLE35 = 21 * 60 * TICK_HZ']], 'flag', /^flag: the card numbers/],
  ['lifting_rule', S35, [['export const LIFTING35 = 7;', 'export const LIFTING35 = 6;']], 'flag', /^flag: the lifting state is not a rules value/],
  // 一輪的天候與看得到的距離
  ['no_cycle', S29, [['  if (v === CHANGING35) return now35(tick);', '']], 'cycle', /^cycle: round 1/],
  ['no_wrap', S35, [['export const at35 = (tick: number): number => tick % CYCLE35;', 'export const at35 = (tick: number): number => tick;']], 'cycle', /^cycle: round 2/],
  ['rain_late', S35, [['export const RAIN_TO35 = 9 * MIN;', 'export const RAIN_TO35 = 10 * MIN;']], 'cycle', /^cycle: round 1/],
  ['lift_ignored', X, [['weather === LIFTING35 ? Math.min(r, lift35(tick)) : ', '']], 'cycle', /^cycle: sight56 takes the lifting cap of the round/],
  ['lift_fast', X, [['(lifted35(tick) * (CLEAR_CELLS29 * SUB - FOG_SIGHT56)) / LIFT29)', '(lifted35(tick) * (CLEAR_CELLS29 * SUB - FOG_SIGHT56)) / (LIFT29 / 2))']], 'cycle', /^cycle: the lifting starts at 3 cells/],
  ['lift_clock', X, [['FOG_SIGHT56 + Math.floor((lifted35(tick) *', 'FOG_SIGHT56 + Math.floor((lifted29(tick) *']], 'cycle', /^cycle: the lifting starts at 3 cells/],
  // 地面
  ['no_mud', W, [['  if (w.rules?.weather === 6 && mud35(w.tick) && w.ter[i] !== TER_ROAD && !w.occ[i]) p = Math.floor((p * RAIN_MUD56) / 100);', '']], 'ground', /^ground: round 1/],
  ['mud_wrap', W, [['{ const c = tick % CYCLE35; return c >= RAIN_FROM35', '{ const c = tick; return c >= RAIN_FROM35']], 'ground', /^ground: round 2/],
  ['mud_road', W, [['mud35(w.tick) && w.ter[i] !== TER_ROAD && !w.occ[i]', 'mud35(w.tick) && !w.occ[i]']], 'ground', /^ground: round 1/],
  // 飛機
  ['air_never', S29, [[' || (w.rules?.weather === CHANGING35 && fog35(w.tick))', '']], 'air', /^air: no plane in the fog or while it lifts/],
  ['air_wrap', S35, [['export const fog35 = (tick: number): boolean => at35(tick) >= FOG_FROM35;', 'export const fog35 = (tick: number): boolean => tick >= FOG_FROM35;']], 'air', /^air: once it has lifted the planes come/],
  ['air_lift', S35, [['export const fog35 = (tick: number): boolean => at35(tick) >= FOG_FROM35;', 'export const fog35 = (tick: number): boolean => at35(tick) >= FOG_FROM35 && at35(tick) < LIFT_FROM35;']], 'air', /^air: no plane in the fog or while it lifts/],
  // 存檔
  ['codec_off', X, [['  if (rules?.weather === CHANGING35) return true;   // R1035 多變\n', '']], 'save', /^save: a stopped but wet save/],
  ['codec_any', X, [['  if (rules?.weather === CHANGING35) return true;', '  if (rules?.weather === CHANGING35 || rules?.weather === 7) return true;']], 'save', /^save: weather 7 does not/],
  // 頁面
  ['wx_open', UX, [["many === true && (v === 6 || v === '6') ? CHANGING35 :", "(v === 6 || v === '6') ? CHANGING35 :"]], 'page', /^page: without the valve it is clear/],
  ['wx_closed', UX, [["many === true && (v === 6 || v === '6') ? CHANGING35 :", 'false ? CHANGING35 :']], 'page', /^page: weather=6 from the address/],
  ['summary', UX, [['[CHANGING35]: MANY_NAME35', '[CHANGING35]: SHOWER_NAME29']], 'page', /^page: the summary and the key/],
  ['word_clear', U29, [["clear: '下雨'", "clear: '天晴'"]], 'page', /^page: the countdown — 下雨/],
  ['left_none', S29, [['  if (v === CHANGING35) return left35(t);', '']], 'page', /^page: the countdown — 下雨/],
  ['start_note', U29, [['wx === CHANGING35 ? MANY_NOTE35 : ', '']], 'page', /^page: the hint line says how the weather goes/],
  ['note_none', U29, [['  if (v === CHANGING35) return note35(w);', '']], 'page', /^page: at step 4800 the hint line/],
  ['note_late', U35, [['at(RAIN_FROM35) ? RAIN_NOTE35', 'at(RAIN_FROM35 + 1) ? RAIN_NOTE35']], 'page', /^page: at step 4800 the hint line/],
  ['note_wrap', U35, [['const c = at35(w.tick), at =', 'const c = w.tick, at =']], 'page', /^page: at step 24000 the hint line/],
  ['note_first', U35, [['w.tick >= CYCLE35 && at(0)', 'at(0)']], 'page', /^page: the start of the first round is not a fog that lifted/],
  ['menu_key', SM, [["...(s.many ? [{ id: 'sm-many'", "...(false ? [{ id: 'sm-many'"]], 'page', /^page: six keys, 多變 pressed/],
  ['sk_valve', K, [['canMany = canChange && valves(q).r1035', 'canMany = canChange']], 'page', /^page: valve off ignores weather=6/],
  ['sk_url', K, [["wx56(q.get('weather'), canChange, canMany)", "wx56(q.get('weather'), canChange)"]], 'page', /^page: \?weather=6 opens on 多變/],
  ['sk_set', K, [['{ weather = wx56(p.weather, canChange, canMany); keptWx = 0; }', '{ weather = wx56(p.weather, canChange); keptWx = 0; }']], 'page', /^page: and the 多變 key sets weather=6/],
  ['sk_load', K, [['r.weather === 6 || r.weather === 1', 'r.weather === 1']], 'page', /^page: 多變 is remembered/],
  ['sk_kept', K, [['let keptWx = storedWx && (canWeather ? wx56(storedWx, canChange, canMany) : 0) !== storedWx ? storedWx : 0;', 'let keptWx = !canWeather && storedWx ? storedWx : 0;']], 'page', /^page: valve off keeps the remembered 多變/],
  ['sk_adopt', K, [['wx56(w.rules?.weather, canChange, canMany)', 'wx56(w.rules?.weather, canChange)']], 'page', /^page: a loaded 多變 game sets 多變/],
  // 畫面
  ['look_no_lifting', V, [['? v : v === LIFTING35 ? LIFTING29 : 0,', '? v : 0,']], 'look', /^look: half way it is thinner/],
  ['look_far', V, [['(v === LIFTING35 ? far35(w.tick) : far29(w.tick))', 'far29(w.tick)']], 'look', /^look: half way it is thinner/],
  // 接線
  ['valve_gone', 'src/valves.ts', [["get r1035() { return on('1035'); }", 'get r1035() { return true; }']], 'wiring', /^wiring: the valve exists/],
  ['menu_wire', SM, [['...(sk.canMany ? { many: true } : {})', '...({})']], 'wiring', /^wiring: the 多變 key/],
  ['menu_click', SM, [["    else if (sk && id === 'sm-many') { sk.set({ weather: 6 }); fresh = true; }   // R1035 多變\n", '']], 'wiring', /^wiring: the 多變 key/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1035 = /(^|&)noR1035=/.test(full1034) ? full1034 :', 'const full1035 = full1034; const unused1035 = /(^|&)noR1035=/.test(full1034) ? full1034 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1035=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/weather1035.mjs'), path.join(temp, 'tests/weather1035.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1035_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1035_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/weather1035.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED weather1035/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`weather1035: ${cases.length} negative controls OK`);
