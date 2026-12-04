// R1029 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/weather1029.mjs 的那一群）。卡面驗收 7。
// 本機接著跑：R1029_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1029-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const C = 'src/sim/weather1029.ts', X = 'src/sim/weather056.ts', W = 'src/sim/world.ts', S = 'src/sim/step.ts', R = 'src/sim/rules.ts';
const UC = 'src/ui/weather1029.ts', UX = 'src/ui/weather056.ts', K = 'src/ui/skirmish.ts', SM = 'src/ui/startMenu.ts', V = 'src/render/weather056.ts', M = 'src/main.ts';
const MUD = 'if (w.rules?.weather === 4 && w.tick < MUD_END29 && w.ter[i] !== TER_ROAD && !w.occ[i])';
const cases = [
  // 別的局逐位照舊
  ['mud_for_all', W, [[MUD, 'if (w.rules?.weather !== 1 && w.tick < MUD_END29 && w.ter[i] !== TER_ROAD && !w.occ[i])']], 'same', /^same: a Rye AI duel without weather hashes as before/],
  ['now_for_all', C, [['  if (v === MORNING29) return tick < FOG_HOLD29', '  if (v !== SHOWER29 && v !== 2) return tick < FOG_HOLD29']], 'same', /^same: a Rye AI duel without weather hashes as before/],
  // 開關
  ['card_hold', C, [['export const FOG_HOLD29 = 5 * MIN;', 'export const FOG_HOLD29 = 4 * MIN;']], 'flag', /^flag: the card numbers/],
  ['card_lift', C, [['export const LIFT29 = 3 * MIN;', 'export const LIFT29 = 4 * MIN;']], 'flag', /^flag: the card numbers/],
  ['card_clear', C, [['export const CLEAR_CELLS29 = 15;', 'export const CLEAR_CELLS29 = 14;']], 'flag', /^flag: the card numbers/],
  ['card_rain', W, [['export const RAIN_HOLD29 = 6 * 60 * TICK_HZ,', 'export const RAIN_HOLD29 = 5 * 60 * TICK_HZ,']], 'flag', /^flag: the card numbers/],
  ['card_dry', W, [['MUD_END29 = 10 * 60 * TICK_HZ;', 'MUD_END29 = 11 * 60 * TICK_HZ;']], 'flag', /^flag: the card numbers/],
  ['lifting_is_three', C, [['export const LIFTING29 = 5;', 'export const LIFTING29 = 3;']], 'flag', /^flag: the lifting state is not a rules value/],
  ['rules_no4', R, [['|| cmd.weather === 3 || cmd.weather === 4 ? cmd.weather : 0;', '|| cmd.weather === 3 ? cmd.weather : 0;']], 'flag', /^flag: rules weather=4 sets w\.rules\.weather/],
  ['rules_any', R, [['|| cmd.weather === 3 || cmd.weather === 4 ? cmd.weather : 0;', '|| cmd.weather === 3 || cmd.weather >= 4 ? cmd.weather : 0;']], 'flag', /^flag: weather 5 is not a weather/],
  // 晨霧
  ['no_lifting', C, [['tick < FOG_HOLD29 + LIFT29 ? LIFTING29 : 0;', 'tick < FOG_HOLD29 + LIFT29 ? 1 : 0;']], 'morning', /^morning: fog for 5 minutes, then lifting for 3/],
  ['fog_long', C, [['return tick < FOG_HOLD29 ? 1 :', 'return tick <= FOG_HOLD29 ? 1 :']], 'morning', /^morning: fog for 5 minutes, then lifting for 3/],
  ['raw_changed', C, [['  return v;\n}', '  return v === 2 ? 0 : v;\n}']], 'morning', /^morning: fog and rain stay what they are/],
  ['lift_flat', X, [['FOG_SIGHT56 + Math.floor((lifted29(tick)', 'FOG_SIGHT56 + 0 * Math.floor((lifted29(tick)']], 'morning', /^morning: half way it is 9 cells/],
  ['spot_no_tick', S, [['highSight(w, u.x, u.z, x, z), wx, w.tick)) continue;', 'highSight(w, u.x, u.z, x, z), wx)) continue;']], 'morning', /^morning: half way through the lifting the tank sees 9 cells/],
  ['sight_no_lift', X, [['weather === LIFTING29 ? Math.min(r, lift56(tick)) :', 'weather === LIFTING29 ? r :']], 'morning', /^morning: half way through the lifting the tank sees 9 cells/],
  // 飛機
  ['air_in_lifting', C, [['(w.rules?.weather === MORNING29 && w.tick < FOG_HOLD29 + LIFT29) ||', '(w.rules?.weather === MORNING29 && w.tick < FOG_HOLD29) ||']], 'air', /^air: no plane while the morning fog is thick or lifting/],
  ['air_never', X, [['w.rules?.weather === FOG56 || fog29(w);', 'w.rules?.weather === FOG56;']], 'air', /^air: no plane while the morning fog is thick or lifting/],
  ['air_forever', C, [['(w.rules?.weather === MORNING29 && w.tick < FOG_HOLD29 + LIFT29) ||', '(w.rules?.weather === MORNING29) ||']], 'air', /^air: once it has lifted the planes come/],
  // 陣雨
  ['rain_stays', C, [['if (v === SHOWER29) return tick < RAIN_HOLD29 ? 2 : 0;', 'if (v === SHOWER29) return 2;']], 'shower', /^shower: rain for 6 minutes, then it stops/],
  ['mud_none', W, [[MUD, 'if (false)']], 'shower', /^shower: off the road it is mud until the ground dries/],
  ['mud_forever', W, [[MUD, 'if (w.rules?.weather === 4 && w.ter[i] !== TER_ROAD && !w.occ[i])']], 'shower', /^shower: off the road it is mud until the ground dries/],
  ['mud_stops_with_rain', W, [[MUD, 'if (w.rules?.weather === 4 && w.tick < RAIN_HOLD29 && w.ter[i] !== TER_ROAD && !w.occ[i])']], 'shower', /^shower: off the road it is mud until the ground dries/],
  ['mud_road', W, [[MUD, 'if (w.rules?.weather === 4 && w.tick < MUD_END29 && !w.occ[i])']], 'shower', /^shower: off the road it is mud until the ground dries/],
  // 存檔
  ['save_no3', X, [['|| rules.weather === MORNING29 || rules.weather === SHOWER29;', '|| rules.weather === SHOWER29;']], 'save', /^save: a half-lifted morning fog save at step \d+ reads back/],
  ['save_any', X, [['|| rules.weather === MORNING29 || rules.weather === SHOWER29;', '|| rules.weather === MORNING29 || rules.weather >= SHOWER29;']], 'save', /^save: weather 5 does not/],
  // 頁面
  ['wx_no3', UX, [["(change === true && (v === 3 || v === '3') ? MORNING29 :", '(false ? MORNING29 :']], 'page', /^page: weather=3, 4 from the address/],
  ['wx_novalve', UX, [["change === true && (v === 4 || v === '4') ? SHOWER29 :", "(v === 4 || v === '4') ? SHOWER29 :"]], 'page', /^page: without the valve they are clear/],
  ['name_drop', UX, [['[MORNING29]: MORNING_NAME29, ', '']], 'page', /^page: the summary/],
  ['sub_numbers', UC, [['`${FOG_HOLD29 / MIN} 分後散`', '`${FOG_HOLD29 / MIN + 1} 分後散`']], 'page', /^page: the key subtitles/],
  ['clock_none', UC, [["  if (!l || (time && time.includes('還有'))) return time;", '  return time;']], 'page', /^page: the countdown — 霧散 then 散盡/],
  ['word_swap', UC, [["lift: '散盡'", "lift: '散完'"]], 'page', /^page: the countdown — 霧散 then 散盡/],
  ['left_no_wet', C, [["t < MUD_END29 ? { phase: 'wet'", "false ? { phase: 'wet'"]], 'page', /^page: the countdown — 雨停 then 地面乾/],
  ['clock_time_last', UC, [["(time && time.includes('還有'))", 'false']], 'page', /^page: the time countdown goes first/],
  ['clock_valve', UC, [['const l = on ? left29(w) : null;', 'const l = left29(w);']], 'page', /^page: valve off, fog and clear have no countdown/],
  ['note_numbers', UC, [['還要 ${DRY29 / MIN} 分鐘才乾', '還要 ${DRY29 / MIN + 1} 分鐘才乾']], 'page', /^page: the notes give the card numbers/],
  ['note_start', UX, [[': start29(wx);', ': undefined;']], 'page', /^page: the hint line says how the weather goes for 10 seconds/],
  ['note_moment', UX, [['return note29(w);   // R1029', 'return undefined;   // R1029']], 'page', /^page: at step \d+ the hint line says/],
  ['note_long', UC, [['t >= from && t < from + NOTE_TICKS29;', 't >= from && t <= from + NOTE_TICKS29;']], 'page', /^page: at step \d+ the hint line says/],
  ['menu_no_keys', SM, [["...(s.change ? [{ id: 'sm-morning'", "...(false ? [{ id: 'sm-morning'"]], 'page', /^page: five keys, 晨霧 pressed/],
  ['menu_pressed', SM, [['pressed: s.weather === 4 }] : [])', 'pressed: false }] : [])']], 'page', /^page: five keys, 陣雨 pressed/],
  ['menu_always', SM, [["...(s.change ? [{ id: 'sm-morning'", "...(true ? [{ id: 'sm-morning'"]], 'page', /^page: valve off has three/],
  ['sk_url', K, [["wx56(q.get('weather'), canChange, canMany)", "wx56(q.get('weather'), false, canMany)"]], 'page', /^page: \?weather=3 opens on 晨霧/],
  ['sk_set', K, [['{ weather = wx56(p.weather, canChange, canMany); keptWx = 0; }', '{ weather = wx56(p.weather, false, canMany); keptWx = 0; }']], 'page', /^page: and the 陣雨 key sets weather=4/],
  ['sk_load', K, [['r.weather === 3 || r.weather === 4 ? { weather: r.weather }', 'r.weather === 3 ? { weather: r.weather }']], 'page', /^page: 陣雨 is remembered/],
  ['sk_valve', K, [['canChange = canWeather && valves(q).r1029', 'canChange = canWeather']], 'page', /^page: valve off ignores weather=3/],
  ['sk_kept', K, [['let keptWx = storedWx && (canWeather ? wx56(storedWx, canChange, canMany) : 0) !== storedWx ? storedWx : 0;', 'let keptWx = !canWeather && storedWx ? storedWx : 0;']], 'page', /^page: valve off keeps the remembered 陣雨/],
  ['sk_adopt', K, [['wx56(w.rules?.weather, canChange, canMany)', 'wx56(w.rules?.weather, false, canMany)']], 'page', /^page: a loaded 晨霧 game sets 晨霧/],
  // 畫面
  ['look_raw', V, [['const v = weather56(w), wx =', 'const v = w.rules?.weather ?? 0, wx =']], 'look', /^look: the morning fog starts as fog/],
  ['look_no_lifting', V, [['v === FOG56 || v === RAIN56 || v === LIFTING29 ? v : v === LIFTING35', 'v === FOG56 || v === RAIN56 ? v : v === LIFTING35']], 'look', /^look: half way it is thinner/],
  ['look_far_flat', V, [['this.fog.far = far || k.far;', 'this.fog.far = k.far;']], 'look', /^look: half way it is thinner/],
  ['look_cache', V, [['&& light === this.light && far === this.far) return;', '&& light === this.light) return;']], 'look', /^look: and thinner still at the end/],
  // 接線
  ['valve', 'src/valves.ts', [["    get r1029() { return on('1029'); },", "    get r1029x() { return on('1029'); },"]], 'wiring', /^wiring: the valve exists/],
  ['main_clock', M, [['clock: (t => (w.rules?.weather ? clock29(w, t, V.r1029) : t))(V.r1027 && w.rules?.night ? clock27(w) : undefined),', 'clock: V.r1027 && w.rules?.night ? clock27(w) : undefined,']], 'wiring', /^wiring: the status line gets the weather countdown/],
  ['menu_view', SM, [['...(sk.canChange ? { change: true } : {})', '...({})']], 'wiring', /^wiring: the 晨霧 and 陣雨 keys/],
  ['menu_click', SM, [["sk.set({ weather: id === 'sm-morning' ? 3 : 4 })", "sk.set({ weather: id === 'sm-morning' ? 1 : 2 })"]], 'wiring', /^wiring: the 晨霧 and 陣雨 keys/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1029 = /(^|&)noR1029=/.test(full1028) ? full1028 :', 'const full1029 = full1028; const unused1029 = /(^|&)noR1029=/.test(full1028) ? full1028 :']], 'wiring', /^wiring: the cdp valve chain adds noR1029=1/],
  ['hub_grew', M, [["import { vehicleDurability } from './ui/vehicleDurability.ts';", "import { vehicleDurability } from './ui/vehicleDurability.ts';\n// 多一行"]], 'wiring', /^wiring: neither hub grew/],
];

try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/weather1029.mjs'), path.join(temp, 'tests/weather1029.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1029_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1029_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/weather1029.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED weather1029/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`weather1029: ${cases.length} negative controls OK`);
