// R056 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/weather056.mjs 的那一群）。卡面驗收 7。
// 本機接著跑：R056_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r056-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const X = 'src/sim/weather056.ts', W = 'src/sim/world.ts', S = 'src/sim/step.ts', R = 'src/sim/rules.ts', A = 'src/sim/air93.ts', C = 'src/sim/worldCodec.ts';
const UX = 'src/ui/weather056.ts', UA = 'src/ui/air93.ts', T = 'src/ui/tech50.ts', K = 'src/ui/skirmish.ts', SM = 'src/ui/startMenu.ts', V = 'src/render/weather056.ts', M = 'src/main.ts', B = 'src/render/battle.ts';
const RAIN_LINE = '  if (w.rules?.weather === 2 && w.ter[i] !== TER_ROAD && !w.occ[i]) p = Math.floor((p * RAIN_MUD56) / 100);   // R056 雨：路外踩成泥\n';
const CRATER_LINE = '  if (w.crater[i]) p = Math.min(p, 75 - w.crater[i] * 10);\n';
const cases = [
  // 沒有 weather 的局逐位照舊
  ['hash_always', W, [['  if (w.rules?.weather) f.int(0x5758).int(w.rules.weather);', '  f.int(0x5758).int(w.rules?.weather ?? 0);']], 'same', /^same: a Rye AI duel without weather hashes as before/],
  ['rain_everywhere', W, [['if (w.rules?.weather === 2 && w.ter[i] !== TER_ROAD', 'if (w.rules?.weather !== 1 && w.ter[i] !== TER_ROAD']], 'same', /^same: a Rye AI duel without weather hashes as before/],
  // 開關
  ['card_fog', X, [['export const FOG_SIGHT56 = 3 * SUB;', 'export const FOG_SIGHT56 = 4 * SUB;']], 'flag', /^flag: the card numbers/],
  ['card_rain', X, [['export const RAIN_SIGHT56 = 80;', 'export const RAIN_SIGHT56 = 75;']], 'flag', /^flag: the card numbers/],
  ['card_mud', W, [['export const RAIN_MUD56 = 75;', 'export const RAIN_MUD56 = 70;']], 'flag', /^flag: the card numbers/],
  ['no_rain_flag', R, [['cmd.weather === 1 || cmd.weather === 2 || cmd.weather === 3', 'cmd.weather === 1 || cmd.weather === 3']], 'flag', /^flag: rules weather=2 sets w\.rules\.weather/],
  ['any_weather', R, [['const weather = cmd.weather === CHANGING35 || cmd.weather === 1 || cmd.weather === 2 || cmd.weather === 3 || cmd.weather === 4 ? cmd.weather : 0;', 'const weather = cmd.weather ? cmd.weather : 0;']], 'flag', /^flag: weather 5 is not a weather/],
  ['early_return', R, [['&& !night && !weather) return;', '&& !night) return;']], 'flag', /^flag: rules weather=1 sets w\.rules\.weather/],
  ['rules_drop', R, [[', ...(weather ? { weather } : {}) };', ' };']], 'flag', /^flag: rules weather=1 sets w\.rules\.weather/],
  ['no_hash', W, [['  if (w.rules?.weather) f.int(0x5758).int(w.rules.weather);   // R056 天候：只在有時折\n', '']], 'flag', /^flag: clear, fog and rain hash apart/],
  // 霧
  ['spot_no_fog', S, [['    if (wx && dist(u.x, u.z, x, z) > sight56(', '    if (false && dist(u.x, u.z, x, z) > sight56(']], 'fog', /^fog: a .+ sees 3 cells and no further/],
  ['fog_by_kind', X, [['weather === FOG56 ? Math.min(r, FOG_SIGHT56) :', 'weather === FOG56 ? Math.min(r, FOG_SIGHT56 + (r >> 3)) :']], 'fog', /^fog: a .+ sees 3 cells and no further/],
  ['fog_flat', X, [['weather === FOG56 ? Math.min(r, FOG_SIGHT56) :', 'weather === FOG56 ? FOG_SIGHT56 :']], 'fog', /^fog: a shorter sight stays, clear changes nothing/],
  ['fog_lit', S, [['sight56(UNIT_KINDS[u.kind].sight + highSight(w, u.x, u.z, x, z), wx, w.tick)) continue;', 'sight56(UNIT_KINDS[u.kind].sight + highSight(w, u.x, u.z, x, z), wx, w.tick) && !lit26(w, side, x, z)) continue;']], 'fog', /^fog: a flare 3\.5 cells away is lost in the fog/],
  // 飛機
  ['air_flies', A, [['  if (fog56(w)) return;   // R056', '  if (false) return;   // R056']], 'air', /^air: in fog no recon plane takes off/],
  ['air_why', UA, [['  if (fog56(w)) return NO_FLY56;', '  if (false) return NO_FLY56;']], 'air', /^air: the air key says 霧裡不飛/],
  ['air_rain', X, [['export const fog56 = (w: World): boolean => w.rules?.weather === FOG56 ||', 'export const fog56 = (w: World): boolean => !!w.rules?.weather ||']], 'air', /^air: rain does not ground the planes/],
  // 雨
  ['rain_sight', X, [['weather === RAIN56 ? Math.floor((r * RAIN_SIGHT56) / 100) : r', 'r']], 'rain', /^rain: sight is 80%/],
  ['spot_rain', S, [['    if (wx && dist(u.x, u.z, x, z) > sight56(', '    if (wx === 1 && dist(u.x, u.z, x, z) > sight56(']], 'rain', /^rain: the tank sees 8 cells and no further/],
  ['rain_dusk', S, [['    if (light < 100 && dist(u.x, u.z, x, z) > sight27(', '    if (light < 100 && !wx && dist(u.x, u.z, x, z) > sight27(']], 'rain', /^rain: at dusk the shorter of the two holds/],
  ['rain_road', W, [['w.rules?.weather === 2 && w.ter[i] !== TER_ROAD && !w.occ[i]', 'w.rules?.weather === 2 && !w.occ[i]']], 'rain', /^rain: grass, field, mud and off-road craters slow to 75%; road and rubble do not/],
  ['rain_rubble', W, [['w.rules?.weather === 2 && w.ter[i] !== TER_ROAD && !w.occ[i]', 'w.rules?.weather === 2 && w.ter[i] !== TER_ROAD']], 'rain', /^rain: grass, field, mud and off-road craters slow to 75%; road and rubble do not/],
  ['rain_first', W, [[RAIN_LINE, ''], [CRATER_LINE, RAIN_LINE + CRATER_LINE]], 'rain', /^rain: grass, field, mud and off-road craters slow to 75%; road and rubble do not/],
  ['fog_slows', W, [['if (w.rules?.weather === 2 && w.ter[i]', 'if (w.rules?.weather && w.ter[i]']], 'rain', /^rain: fog changes no speeds/],
  // 存檔
  ['save_any', X, [['return rules?.weather === undefined || rules.weather === FOG56 || rules.weather === RAIN56 || rules.weather === MORNING29 || rules.weather === SHOWER29;', 'return true;']], 'save', /^save: weather is only 1–4/],
  ['save_skip', C, [['  if (!ok56(r)) return null;', '  if (false) return null;']], 'save', /^save: weather is only 1–4/],
  // 頁面
  ['url_three', UX, [["v === 2 || v === '2' ? RAIN56 : 0", "v === 2 || v === '2' || v === '3' ? RAIN56 : 0"]], 'page', /^page: weather=1, 2 from the address/],
  ['with_off', UX, [['on && weather ? { ...(cmd', 'weather ? { ...(cmd']], 'page', /^page: valve off or clear sends nothing/],
  ['summary', UX, [["(WX_NAME56[weather] ? ` · ${WX_NAME56[weather]}` : '')", "''"]], 'page', /^page: the summary/],
  ['note_at_once', UX, [['const t0 = w.rules?.night ? NOTE_TICKS56 : 0,', 'const t0 = 0,']], 'page', /^page: with a time of day it waits for the time note/],
  ['note_chain', T, [['?? note26(w) ?? note56(w);', '?? note26(w);']], 'page', /^page: the hint line says fog or rain for 10 seconds/],
  ['menu_row', SM, [["...(s.weather === undefined ? [] : [{ id: 'sm-wx'", "...(true ? [] : [{ id: 'sm-wx'"]], 'page', /^page: the 天候 row has three keys/],
  ['menu_pressed', SM, [["sub: FOG_SUB56, pressed: s.weather === 1 }", "sub: FOG_SUB56, pressed: s.weather === 2 }"]], 'page', /^page: the 天候 row has three keys, 霧 pressed/],
  ['menu_summary', SM, [[' + wxSummary56(v.setup.weather ?? 0)', '']], 'page', /^page: the setup line ends with the time and the weather/],
  ['valve_ignored', K, [["let weather = canWeather ? wx56(q.get('weather'), canChange, canMany) : 0;", "let weather = wx56(q.get('weather'), canChange, canMany);"]], 'page', /^page: valve off ignores weather=1/],
  ['start_out', K, [['const out = withWeather56(withNight26(cmd, night, canNight), weather, canWeather);', 'const out = withNight26(cmd, night, canNight);']], 'page', /^page: the new game carries weather=1/],
  ['set_ignored', K, [['      if (p.weather !== undefined && canWeather) { weather = wx56(p.weather, canChange, canMany); keptWx = 0; }   // R056；R1029；R1035\n', '']], 'page', /^page: 雨 carries weather=2/],
  ['persist', K, [[', ...(weather || keptWx ? { weather: weather || keptWx } : {})', '']], 'page', /^page: rain is remembered/],
  ['restore', K, [["  if (s.weather && V.r056) q.set('weather', String(s.weather));   // R056 天候\n", '']], 'page', /^page: and restored into the address/],
  ['kept', K, [['let keptWx = storedWx && (canWeather ? wx56(storedWx, canChange, canMany) : 0) !== storedWx ? storedWx : 0;', 'let keptWx = 0;']], 'page', /^page: valve off keeps the remembered fog/],
  ['adopt', K, [['      weather = canWeather ? wx56(w.rules?.weather, canChange, canMany) : 0;   // R056；R1029；R1035\n', '']], 'page', /^page: a loaded rain game sets 雨/],
  // 畫面
  ['look_none', V, [['    this.scene.fog = this.fog;\n', '']], 'look', /^look: fog puts the fog colour in the scene/],
  ['look_dense', V, [['[FOG56]: { color: 0xc9cdd1, far: 130 },', '[FOG56]: { color: 0xc9cdd1, far: 300 },']], 'look', /^look: mid-screen fog is/],
  ['look_day_night', V, [['.lerp(this.night, 1 - light / 100);', ';']], 'look', /^look: fog at night is the night colour/],
  ['look_cache', V, [['if (wx === this.wx && light === this.light && far === this.far) return;', 'if (wx === this.wx && far === this.far) return;']], 'look', /^look: half way through dusk it is in between/],
  ['look_stays', V, [['if (!wx) { if (this.scene.fog === this.fog) this.scene.fog = null; return; }', 'if (!wx) return;']], 'look', /^look: a clear game takes it away again/],
  ['look_clobber', V, [['if (!wx) { if (this.scene.fog === this.fog) this.scene.fog = null; return; }', 'if (!wx) { this.scene.fog = null; return; }']], 'look', /^look: and leaves someone else's fog alone/],
  // 接線
  ['valve', 'src/valves.ts', [["    get r056() { return on('056'); },", "    get r056x() { return on('056'); },"]], 'wiring', /^wiring: the valve exists/],
  ['menu_view', SM, [['...(sk.canWeather ? { weather: sk.weather } : {})', '...({})']], 'wiring', /^wiring: the setup page gets the 天候 row/],
  ['menu_click', SM, [["sk.set({ weather: id === 'sm-fog' ? 1 : id === 'sm-rain' ? 2 : 0 })", "sk.set({ weather: id === 'sm-fog' ? 1 : 0 })"]], 'wiring', /^wiring: the three keys set the weather/],
  ['battle_paint', B, [['this.nt26.paint(w); this.wx56.paint(w);', 'this.nt26.paint(w);']], 'wiring', /^wiring: the haze is painted every frame/],
  ['main_hook', M, [[' weather: () => ({ rules: w.rules?.weather ?? 0, wx: view.wx56.wx,', ' weather2: () => ({ rules: w.rules?.weather ?? 0, wx: view.wx56.wx,']], 'wiring', /^wiring: the test hook/],
  ['cdp_default', 'tools/cdp.mjs', [['const full056 = /(^|&)noR056=/.test(full1027) ? full1027 :', 'const full056 = full1027; const unused056 = /(^|&)noR056=/.test(full1027) ? full1027 :']], 'wiring', /^wiring: the cdp valve chain adds noR056=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/weather056.mjs'), path.join(temp, 'tests/weather056.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R056_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R056_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/weather056.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED weather056/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`weather056: ${cases.length} negative controls OK`);
