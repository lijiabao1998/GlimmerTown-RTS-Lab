// R1035 天候多變：晴、雨、雨停、霧、霧散，20 分鐘一輪一直輪下去（卡面 docs/tasks/R1035-天候多變.md）：驗收 1–6 的模擬部分、頁面的純函式、畫面（three 的場景，不用顯示卡）與接線。
// 頁面在 tests/weather1035-browser.mjs，負面守衛在 tests/weather1035-negative.mjs。
// 用法：node tests/weather1035.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createWorld, hashWorld, center, speedPct, ORD_IDLE, UNIT_KINDS, UK_TANK, UK_INFANTRY, UK_OBSERVER, SUB, TICK_HZ, TER_GRASS, TER_ROAD, TER_FIELD, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step, spotted } from '../src/sim/step.ts';
import { applyRules } from '../src/sim/rules.ts';
import { findPath } from '../src/sim/path.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { FOG56, RAIN56, FOG_SIGHT56, sight56, fog56, weather56, lift35 } from '../src/sim/weather056.ts';
import { LIFTING29, LIFT29, CLEAR_CELLS29, left29 } from '../src/sim/weather1029.ts';
import { CHANGING35, LIFTING35, CYCLE35, RAIN_FROM35, RAIN_TO35, MUD_TO35, FOG_FROM35, LIFT_FROM35, now35 } from '../src/sim/weather1035.ts';
import { RECON93 } from '../src/sim/air93.ts';
import { wx56, withWeather56, wxSummary56, note56, NO_FLY56 } from '../src/ui/weather056.ts';
import { clock29 } from '../src/ui/weather1029.ts';
import { MANY_NAME35, MANY_SUB35, MANY_NOTE35, RAIN_NOTE35, STOP_NOTE35, FOG_NOTE35, LIFT_NOTE35, CLEAR_NOTE35, NOTE_TICKS35 } from '../src/ui/weather1035.ts';
import { clock27 } from '../src/ui/dusk1027.ts';
import { NIGHT_NOTE26 } from '../src/ui/night1026.ts';
import { CYCLE_NAME28 } from '../src/ui/cycle1028.ts';
import { hint50 } from '../src/ui/tech50.ts';
import { why93 } from '../src/ui/air93.ts';
import { restoreSetup, initSkirmish, loadSetup, saveSetup, SETUP_KEY } from '../src/ui/skirmish.ts';
import { menuLayout } from '../src/ui/startMenu.ts';
import { Weather56View, WX_LOOK56, LIFT_FAR29 } from '../src/render/weather056.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）：一輪 20 分鐘；第 4 分鐘下雨、第 9 分鐘雨停、第 13 分鐘地面乾且起霧、第 17 分鐘開始散、散 3 分鐘
const MIN = 60 * TICK_HZ;
const CARD = { cycle: 20, rain: 4, stop: 9, dry: 13, fog: 17, lift: 3, clear: 15, note: 10 };
const C = CARD.cycle * MIN;
// R1034 的頭（dd51ed3）量的：萊伊晨霧（種子 3）、鎮日夜陣雨（種子 2）、萊伊對打（種子 22）；r1004-scratch/r1035/pin.mjs，兩個樹各跑一次一樣
const PINS = {
  morning: '9000:-1 3aa9f52d 8e0a8722 ad6e9584 a1a9ceac fc5fc102 c0761697 7682c04e dd3bc474 bc1e7ee5 a451dd2e d5f91eda 42af7bac dd6a6a6f 1179c9a4 dbb41371 3981a5f1 9a98befa c5abd6b3',
  shower: '12000:-1 5f325a8f 15fdf954 5de019d9 631f7f31 0140ddaa f18b23f0 40de5e56 9bc4e84c 1cb21259 a5bfc1bd ba4e8221 2f9f9675',
  rye: '3278:0 2dcd2c07 cbef74e6 e7b778db f70685f1 c86d49a4 d58341dc ec687b01 3f5ce14c ec25de91 73c01012 f91bda29 c79ffba1 148f949a',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return `${w.tick}:${w.winner} ` + h.join(' '); };
const AI = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
// 實驗場（同 tests/weather1029.mjs）：空地圖，只留我方 a 號（kind）與敵方 b 號，都不開火
function lab(rules, kind = UK_INFANTRY, seed = 7) {
  const w = createWorld(seed);
  step(w, rules ? [{ t: 'rules', ...rules }] : []);
  const a = w.units.find(u => u.alive && u.side === ME && u.kind === kind) ?? w.units.find(u => u.alive && u.side === ME), b = w.units.find(u => u.alive && u.side === FOE);
  for (const u of w.units) { if (u !== a && u !== b) { u.alive = false; u.hp = 0; } u.cooldown = 1e9; }
  a.kind = kind; put(a, center(4), center(16)); put(b, center(4), center(16));
  w.blds.length = 0; w.occ?.fill?.(0);
  w.events = [];
  return { w, a, b };
}
const seen = (rules, kind, at, tick = 0) => { const { w, b } = lab(rules, kind); w.tick = tick; put(b, center(4) + at, center(16)); return spotted(w, ME, b.x, b.z); };
const MANY = { weather: 6 }, FOG = { weather: 1 }, RAIN = { weather: 2 };
const at = (rules, tick) => { const w = createWorld(1); step(w, rules ? [{ t: 'rules', ...rules }] : []); w.tick = tick; return w; };
const units = w => w.units.map(u => `${u.id}:${u.kind}:${u.x},${u.z}:${u.hp}:${u.alive ? 1 : 0}:${u.target}`).join('|') + `#${w.blds.map(b => b.hp).join(',')}#${w.eco?.supply?.join(',')}`;
// 一輪裡每一段的頭與尾
const T = [0, CARD.rain * MIN - 1, CARD.rain * MIN, CARD.stop * MIN - 1, CARD.stop * MIN, CARD.dry * MIN - 1, CARD.dry * MIN, CARD.fog * MIN - 1, CARD.fog * MIN, C - 1];

group('same', () => {
  const m = createWorld(3); step(m, [{ t: 'map', id: 1 }, { t: 'rules', weather: 3 }, ECO1014, ...AI]);
  assert.equal(run(m, 9000, 500), PINS.morning, 'same: a Rye morning-fog duel hashes as at R1034');
  const s = createWorld(2); step(s, [{ t: 'map', id: 3 }, { t: 'rules', night: 4, weather: 4 }, ECO1014, ...AI]);
  assert.equal(run(s, 12000, 1000), PINS.shower, 'same: a town shower duel with day and night hashes as at R1034');
  const r = createWorld(22); step(r, [{ t: 'map', id: 1 }, ECO1014, ...AI]);
  assert.equal(run(r, 4000, 250), PINS.rye, 'same: a Rye AI duel without weather hashes as at R1034');
});

group('flag', () => {
  assert.deepEqual([CHANGING35, CYCLE35, RAIN_FROM35, RAIN_TO35, MUD_TO35, FOG_FROM35, LIFT_FROM35, C - LIFT_FROM35],
    [6, C, CARD.rain * MIN, CARD.stop * MIN, CARD.dry * MIN, CARD.dry * MIN, CARD.fog * MIN, CARD.lift * MIN], 'flag: the card numbers');
  assert.equal(C - LIFT_FROM35, LIFT29, 'flag: the fog lifts as long as the R1029 morning fog');
  assert(LIFTING35 !== CHANGING35 && LIFTING35 !== LIFTING29 && LIFTING35 > CHANGING35, 'flag: the lifting state is not a rules value');
  const w = createWorld(3); step(w, [{ t: 'rules', weather: 6 }]);
  assert.deepEqual(w.rules, { weather: 6 }, 'flag: rules weather=6 sets w.rules.weather');
  for (const bad of [LIFTING35, '6', 8, 5]) { const v = createWorld(3); step(v, [{ t: 'rules', weather: bad }]); assert.equal(v.rules?.weather, undefined, `flag: weather ${JSON.stringify(bad)} is not a weather`); }
  const h = [1, 2, 3, 4, 6].map(weather => { const v = createWorld(3); step(v, [{ t: 'rules', weather }]); return hashWorld(v); });
  assert(new Set(h).size === 5, `flag: fog, rain, morning fog, shower and changing hash apart (${h})`);
  const both = createWorld(3); step(both, [{ t: 'rules', ap: 1, morale: 2, night: 4, weather: 6 }]);
  assert.deepEqual(both.rules, { ap: 1, morale: 2, night: 4, weather: 6 }, 'flag: it rides along with the time and the other rules');
  const a = createWorld(3), b = createWorld(3); step(a, []); step(b, [{ t: 'rules', weather: 6 }]);
  assert.deepEqual(a.rng, b.rng, 'flag: it draws no random numbers');
});

group('cycle', () => {
  const want = [0, 0, RAIN56, RAIN56, 0, 0, FOG56, FOG56, LIFTING35, LIFTING35];
  for (const k of [0, 1, 2]) assert.deepEqual(T.map(t => weather56(at(MANY, t + k * C))), want, `cycle: round ${k + 1} — clear 4, rain 5, stopped 4, fog 4, lifting 3 minutes`);
  assert.deepEqual(T.map(t => now35(t)), want, 'cycle: now35 says the same');
  // 霧在散：上限從 3 格長到快 15 格，只長不縮；每一輪一樣
  const mid = CARD.fog * MIN + LIFT29 / 2;
  assert.deepEqual([lift35(CARD.fog * MIN), lift35(mid), lift35(mid + C), lift35(mid + 2 * C)], [FOG_SIGHT56, 9 * SUB, 9 * SUB, 9 * SUB], 'cycle: the lifting starts at 3 cells and is 9 half way, every round');
  let prev = 0;
  for (let t = CARD.fog * MIN; t < C; t += 37) { const c = lift35(t); assert(c >= prev, `cycle: the cap only grows (${t}: ${c} < ${prev})`); prev = c; }
  assert(lift35(C - 1) > (CARD.clear - 1) * SUB && lift35(C - 1) < CARD.clear * SUB, 'cycle: it ends just short of 15 cells');
  assert.deepEqual([sight56(10 * SUB, LIFTING35, mid), sight56(5 * SUB, LIFTING35, mid), sight56(10 * SUB, LIFTING35, CARD.fog * MIN)], [9 * SUB, 5 * SUB, FOG_SIGHT56], 'cycle: sight56 takes the lifting cap of the round');
  // 看得到：晴 10 格、雨 8 格、雨停 10 格、霧 3 格、散一半 9 格、散盡 10 格
  const tank = UNIT_KINDS[UK_TANK].sight, r = Math.floor((tank * 80) / 100), cap = 3 * SUB;
  assert.deepEqual([seen(MANY, UK_TANK, tank, 0), seen(MANY, UK_TANK, tank, CARD.stop * MIN), seen(MANY, UK_TANK, tank, C)], [true, true, true], 'cycle: clear, stopped and the next round see 10 cells');
  assert.deepEqual([seen(MANY, UK_TANK, r, CARD.rain * MIN), seen(MANY, UK_TANK, r + 1, CARD.rain * MIN), seen(MANY, UK_TANK, r + 1, C + CARD.rain * MIN)], [true, false, false], 'cycle: the rain sees 8 cells, every round');
  assert.deepEqual([seen(MANY, UK_TANK, cap, CARD.dry * MIN), seen(MANY, UK_TANK, cap + 1, CARD.dry * MIN), seen(MANY, UK_TANK, cap + 1, CARD.fog * MIN - 1)], [true, false, false], 'cycle: the fog sees 3 cells');
  assert.deepEqual([seen(MANY, UK_TANK, 9 * SUB, mid), seen(MANY, UK_TANK, 9 * SUB + 1, mid), seen(MANY, UK_TANK, 9 * SUB + 1, mid + C)], [true, false, false], 'cycle: half way through the lifting the tank sees 9 cells');
  const obs = UNIT_KINDS[UK_OBSERVER].sight;
  assert.deepEqual([seen(MANY, UK_OBSERVER, obs, C - 1), seen(MANY, UK_OBSERVER, obs, C), seen(MANY, UK_OBSERVER, obs + 1, C)], [true, true, false], 'cycle: the observer sees its own 14 cells at the end and after');
  // 開局 4 分鐘跟晴天一模一樣（萊伊種子 3 晴天打到第 9,427 步）
  const a = createWorld(3), b = createWorld(3);
  step(a, [{ t: 'map', id: 1 }, ECO1014, ...AI]); step(b, [{ t: 'map', id: 1 }, { t: 'rules', weather: 6 }, ECO1014, ...AI]);
  let same = true;
  while (a.tick < RAIN_FROM35 && a.winner < 0) { step(a, []); step(b, []); if (a.tick % 200 === 0 && units(a) !== units(b)) { same = false; break; } }
  assert(same && units(a) === units(b) && a.tick === RAIN_FROM35, `cycle: for the first 4 minutes a Rye duel plays exactly as in clear weather (tick ${a.tick})`);
  for (let i = 0; i < 1200; i++) { step(a, []); step(b, []); }
  assert.notEqual(units(a), units(b), 'cycle: and the rain parts them');
});

group('ground', () => {
  const pct = (tick, ter, rules = MANY) => { const w = at(rules, tick); const c = 5 * w.n + 5; w.ter[c] = ter; w.occ[c] = 0; w.crater[c] = 0; return speedPct(w, 5, 5); };
  const mud = [63, 52, 100], dry = [85, 70, 100];
  const want = [dry, dry, mud, mud, mud, mud, dry, dry, dry, dry];
  for (const k of [0, 1, 2]) assert.deepEqual(T.map(t => [pct(t + k * C, TER_GRASS), pct(t + k * C, TER_FIELD), pct(t + k * C, TER_ROAD)]), want, `ground: round ${k + 1} — mud off the road from the rain to 4 minutes after it stops; the road never changes`);
  assert.deepEqual([pct(CARD.rain * MIN, TER_GRASS, FOG), pct(0, TER_GRASS, RAIN), pct(CARD.rain * MIN, TER_GRASS, null)], [85, 63, 85], 'ground: fog, rain and clear as before');
  const roads = tick => {
    const w = at(MANY, tick);
    w.blds = []; w.occ.fill(0); w.crater.fill(0); w.vegetation = undefined; w.ter.fill(TER_FIELD);
    for (let z = 6; z <= 10; z++) { w.ter[z * w.n + 2] = TER_ROAD; w.ter[z * w.n + 12] = TER_ROAD; }
    for (let x = 2; x <= 12; x++) w.ter[6 * w.n + x] = TER_ROAD;
    const p = findPath(w, 2, 10, 12, 10);
    return { len: p.length, road: p.filter(i => w.ter[i] === TER_ROAD).length };
  };
  const wet = roads(CARD.stop * MIN + 10), dried = roads(CARD.dry * MIN), again = roads(C + CARD.rain * MIN);
  assert(wet.road === wet.len && dried.road < dried.len / 2 && again.road === again.len, `ground: the path keeps to the road while it is wet (${wet.road}/${wet.len}), cuts across once dry (${dried.road}/${dried.len}), and keeps to it in the next rain (${again.road}/${again.len})`);
});

group('air', () => {
  const field = rules => {
    const w = createWorld(7);
    w.blds = []; w.occ.fill(0); w.ter.fill(0); w.crater.fill(0); w.units = []; w.vegetation = { version: 1, cells: new Uint8Array(w.n * w.n) };
    if (rules) applyRules(w, rules);
    step(w, [{ t: 'eco', air: 1 }]);
    w.eco.supply = [500, 500];
    const k = UNIT_KINDS[UK_TANK];
    w.units.push({ id: 1, side: ME, kind: UK_TANK, x: center(6), z: center(6), hp: k.hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 1e9, aimX: SUB, aimZ: 0, hullX: SUB, hullZ: 0 });
    return w;
  };
  const fly = (rules, tick) => { const w = field(rules); w.tick = tick; const why = why93(w, ME, RECON93); step(w, [{ t: 'air', side: ME, kind: RECON93, x: 5, z: 5 }]); return [!!w.sky?.planes.length, why]; };
  const up = [true, ''], down = [false, NO_FLY56];
  assert.deepEqual([fly(MANY, 0), fly(MANY, CARD.rain * MIN + 10), fly(MANY, CARD.stop * MIN + 10)], [up, up, up], 'air: clear, rain and the wet ground ground nothing');
  assert.deepEqual([fly(MANY, CARD.dry * MIN), fly(MANY, CARD.fog * MIN + 100), fly(MANY, C - 2)], [down, down, down], 'air: no plane in the fog or while it lifts, the key says 霧裡不飛');
  assert.deepEqual([fly(MANY, C), fly(MANY, C + CARD.dry * MIN), fly(MANY, 2 * C)], [up, down, up], 'air: once it has lifted the planes come, and the next fog grounds them again');
  assert.deepEqual(T.map(t => fog56(at(MANY, t))), [false, false, false, false, false, false, true, true, true, true], 'air: fog56 follows the round');
});

group('save', () => {
  // 雨停了還沒乾：鎮種子 2 電腦對打（晴天打過第 12,000 步）；霧在散、第二輪下雨：鎮種子 5 不開電腦，一個兵穿過地圖
  const duel = createWorld(2); step(duel, [{ t: 'map', id: 3 }, { t: 'rules', weather: 6 }, ECO1014, ...AI]);
  const idle = createWorld(5); step(idle, [{ t: 'map', id: 3 }, { t: 'rules', weather: 6 }, ECO1014]);
  const walker = idle.units.find(u => u.alive && u.side === ME && u.kind === UK_INFANTRY);
  step(idle, [{ t: 'move', side: ME, ids: [walker.id], x: 80, z: 80 }]);
  for (const [w, tick, name] of [[duel, CARD.stop * MIN + 2 * MIN, 'stopped but wet'], [idle, CARD.fog * MIN + LIFT29 / 2, 'lifting'], [idle, C + CARD.rain * MIN + 2 * MIN, 'second-round rain']]) {
    while (w.tick < tick && w.winner < 0) step(w, []);
    assert.equal(w.tick, tick, `save: fixture — the ${name} game is still on`);
    const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
    assert(back && hashWorld(back) === hashWorld(w), `save: a ${name} save at step ${tick} reads back to the same hash`);
    for (let i = 0; i < 400; i++) { step(w, []); step(back, []); }
    assert.equal(hashWorld(back), hashWorld(w), `save: and the ${name} game runs on the same`);
  }
  const w = createWorld(3); step(w, [{ t: 'rules', weather: 6 }]);
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  assert(bad(() => {}) && bad(o => { o.rules.weather = 4; }), 'save: changing and shower read');
  assert(bad(o => { o.rules.weather = 7; }) === null && bad(o => { o.rules.weather = '6'; }) === null, 'save: weather 7 does not');
});

group('page', () => {
  // 網址、本機記的、按鍵：6 要兩個閥都開著（change、many）
  assert.deepEqual(['6', 6, '3', 4, '1', '7', null].map(v => wx56(v, true, true)), [6, 6, 3, 4, 1, 0, 0], 'page: weather=6 from the address, the store and the keys');
  assert.deepEqual([wx56('6', true), wx56(6), ['6'].map(wx56)[0]], [0, 0, 0], 'page: without the valve it is clear');
  assert.deepEqual(withWeather56({ t: 'rules', night: 4 }, 6, true), { t: 'rules', night: 4, weather: 6 }, 'page: it rides on the day and night');
  assert.deepEqual([wxSummary56(6), MANY_NAME35, MANY_SUB35], [' · 多變', '多變', `${CARD.cycle} 分一輪`], 'page: the summary and the key');
  // 倒數：一輪五段，第二輪照樣
  const ck = (rules, t, on = true) => { const w = at(rules, t); return clock29(w, w.rules?.night ? clock27(w) : undefined, on); };
  assert.deepEqual([0, CARD.rain, CARD.stop, CARD.dry, CARD.fog].map(m => ck(MANY, m * MIN)), ['下雨還有 4:00', '雨停還有 5:00', '地面乾還有 4:00', '霧散還有 4:00', '散盡還有 3:00'], 'page: the countdown — 下雨, 雨停, 地面乾, 霧散, 散盡');
  assert.deepEqual([ck(MANY, C - 20), ck(MANY, C), ck(MANY, C + CARD.rain * MIN), ck(MANY, 2 * C + CARD.dry * MIN)], ['散盡還有 0:01', '下雨還有 4:00', '雨停還有 5:00', '霧散還有 4:00'], 'page: and round again');
  assert.deepEqual([ck({ night: 4, weather: 6 }, 0), ck({ night: 1, weather: 6 }, 0), ck(MANY, 0, false)], ['天黑還有 3:00', '下雨還有 4:00', undefined], 'page: the time countdown goes first; valve off has none');
  assert(left29(at(MANY, 0)) && left29(at(MANY, 3 * C)), 'page: left29 always has a next part for the changing weather');
  // 提示列：開局說一次，每一輪五個時刻各說 10 秒（第一輪開局不說散盡）
  const S = CARD.note * TICK_HZ;
  assert.equal(NOTE_TICKS35, S, 'page: 10 seconds');
  assert(MANY_NOTE35.includes(`晴 ${CARD.rain} 分鐘`) && MANY_NOTE35.includes(`下雨 ${CARD.stop - CARD.rain} 分鐘`) && MANY_NOTE35.includes(`${CARD.dry - CARD.stop} 分鐘`) && MANY_NOTE35.includes(`起霧 ${CARD.fog - CARD.dry} 分鐘`) && MANY_NOTE35.includes(`${CARD.lift} 分鐘裡散開`) && MANY_NOTE35.includes(`${CARD.cycle} 分鐘一輪`), `page: the start note gives the card numbers (${MANY_NOTE35})`);
  const n = (rules, t) => { const w = at(rules, t); return [note56(w), hint50(w)]; };
  assert.deepEqual([n(MANY, 0), n(MANY, S - 1), n(MANY, S)], [[MANY_NOTE35, MANY_NOTE35], [MANY_NOTE35, MANY_NOTE35], [undefined, undefined]], 'page: the hint line says how the weather goes for 10 seconds');
  const moments = [[CARD.rain * MIN, RAIN_NOTE35], [CARD.stop * MIN, STOP_NOTE35], [CARD.dry * MIN, FOG_NOTE35], [CARD.fog * MIN, LIFT_NOTE35], [C, CLEAR_NOTE35], [C + CARD.rain * MIN, RAIN_NOTE35], [2 * C + CARD.dry * MIN, FOG_NOTE35], [3 * C, CLEAR_NOTE35]];
  for (const [t, words] of moments) {
    assert.deepEqual([n(MANY, t - 1)[0], n(MANY, t)[1], n(MANY, t + S - 1)[1], n(MANY, t + S)[0]], [undefined, words, words, undefined], `page: at step ${t} the hint line says 「${words.slice(0, 6)}…」 for 10 seconds`);
  }
  assert(RAIN_NOTE35.includes('5 分鐘後停') && STOP_NOTE35.includes('4 分鐘後才乾') && FOG_NOTE35.includes('3 格') && FOG_NOTE35.includes('4 分鐘後開始散') && LIFT_NOTE35.includes(`${CARD.clear} 格`) && CLEAR_NOTE35.includes('4 分鐘後又下雨'), 'page: the moment notes give the card numbers');
  assert.deepEqual([n({ night: 1, weather: 6 }, 0)[1], n({ night: 1, weather: 6 }, S)[1]], [NIGHT_NOTE26, MANY_NOTE35], 'page: with a time of day it waits for the time note');
  assert.deepEqual([n({ night: 1, weather: 6 }, 0)[0], n({ night: 1, weather: 6 }, C)[0]], [undefined, CLEAR_NOTE35], 'page: the start of the first round is not a fog that lifted');
  // 設定頁：「天候」六顆
  const base = { kind: 'start', map: 'rye', mode: 'battle', ai: 2, maps: ['rye'], modes: ['battle'], aiOn: true, rye: true, tutorial: false, audio: false, resume: false, page: 'setup' };
  const row = s => menuLayout({ ...base, setup: { force: 2, supply: 2, seed: 1944, ...s } }).rows.find(r => r.id === 'sm-wx')?.items.map(i => `${i.id}:${i.pressed}`).join();
  assert.equal(row({ weather: 6, change: true, many: true }), 'sm-clear:false,sm-fog:false,sm-rain:false,sm-morning:false,sm-shower:false,sm-many:true', 'page: six keys, 多變 pressed');
  assert.equal(row({ weather: 3, change: true }), 'sm-clear:false,sm-fog:false,sm-rain:false,sm-morning:true,sm-shower:false', 'page: valve off has five');
  const sum = menuLayout({ ...base, page: undefined, setup: { force: 2, supply: 2, seed: 1944, night: 4, dusk: true, cycle: true, weather: 6, change: true, many: true } }).rows.find(r => r.id === 'sm-setups')?.items[0].sub;
  assert(sum?.endsWith(` · ${CYCLE_NAME28} · 多變`), `page: the setup line ends with the time and the weather (${sum})`);
  // 開局、記在本機、閥關著、接回存檔
  const mem = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  const store = mem(), sk = initSkirmish(restoreSetup(new URLSearchParams('weather=6'), store), true);
  assert(sk.canChange && sk.canMany && sk.weather === 6, 'page: ?weather=6 opens on 多變');
  assert.equal(sk.start(createWorld(5))?.weather, 6, 'page: the new game carries weather=6');
  sk.set({ weather: 3 }); sk.set({ weather: 6 }); assert.equal(sk.start(createWorld(5))?.weather, 6, 'page: and the 多變 key sets weather=6');
  sk.set({ force: 3 });
  assert.equal(loadSetup(store)?.weather, 6, `page: 多變 is remembered (${store.m.get(SETUP_KEY)})`);
  assert.equal(restoreSetup(new URLSearchParams(''), store).get('weather'), '6', 'page: and restored into the address');
  const off = initSkirmish(restoreSetup(new URLSearchParams('noR1035=1&weather=6'), mem()), true);
  assert(off.canChange && !off.canMany && off.weather === 0 && off.start(createWorld(5))?.weather === undefined, 'page: valve off ignores weather=6 (晨霧 and 陣雨 stay)');
  const kept = mem(); saveSetup(kept, { v: 1, map: 'rye', mode: 'battle', ai: 2, force: 2, supply: 2, seed: 7, weather: 6 });
  const k2 = initSkirmish(restoreSetup(new URLSearchParams('noR1035=1'), kept), true);
  assert.equal(k2.weather, 0, 'page: valve off shows clear');
  k2.start(createWorld(7)); k2.set({ force: 1 });
  assert.equal(loadSetup(kept)?.weather, 6, `page: valve off keeps the remembered 多變 (${kept.m.get(SETUP_KEY)})`);
  k2.set({ weather: 4 }); assert.equal(loadSetup(kept)?.weather, 4, 'page: until another weather is chosen there');
  const ad = initSkirmish(restoreSetup(new URLSearchParams(''), mem()), true), dw = createWorld(4); step(dw, [{ t: 'rules', weather: 6 }]);
  ad.adopt(dw); assert.equal(ad.weather, 6, 'page: a loaded 多變 game sets 多變');
});

group('look', () => {
  const scene = new THREE.Scene(), v = new Weather56View(scene);
  v.paint(at(MANY, 0));
  assert(scene.fog === null && v.wx === 0, 'look: it starts clear');
  v.paint(at(MANY, CARD.rain * MIN));
  assert(scene.fog === v.fog && v.wx === RAIN56 && v.fog.far === WX_LOOK56[RAIN56].far, 'look: the rain looks like rain');
  v.paint(at(MANY, CARD.stop * MIN));
  assert(scene.fog === null && v.wx === 0, 'look: and clears when it stops');
  v.paint(at(MANY, CARD.dry * MIN));
  assert(scene.fog === v.fog && v.wx === FOG56 && v.fog.far === WX_LOOK56[FOG56].far && v.fog.color.getHex() === WX_LOOK56[FOG56].color, 'look: then the fog comes in');
  const mid = CARD.fog * MIN + LIFT29 / 2;
  v.paint(at(MANY, mid));
  const half = v.fog.far;
  assert(scene.fog === v.fog && v.wx === LIFTING29 && half > WX_LOOK56[FOG56].far && half < LIFT_FAR29 && v.fog.color.getHex() === WX_LOOK56[FOG56].color, `look: half way it is thinner (far ${half})`);
  v.paint(at(MANY, C - 1));
  assert(v.fog.far > half && v.fog.far <= LIFT_FAR29, `look: and thinner still at the end (far ${v.fog.far})`);
  v.paint(at(MANY, C));
  assert(scene.fog === null && v.wx === 0, 'look: then it is gone');
  v.paint(at(MANY, C + mid));
  assert(scene.fog === v.fog && v.fog.far === half, 'look: the next round lifts the same way');
  v.paint(at({ night: 1, weather: 6 }, mid));
  assert(scene.fog === v.fog && v.fog.color.getHex() !== WX_LOOK56[FOG56].color, 'look: lifting fog at night is dark');
});

group('wiring', () => {
  const lines = f => src(f).split('\n').length - 1;
  assert.deepEqual([lines('src/main.ts'), lines('src/render/battle.ts')], [670, 1194], 'wiring: neither hub grew (main.ts 670, battle.ts 1194)');
  assert(src('src/valves.ts').includes("get r1035() { return on('1035'); },"), 'wiring: the valve exists');
  assert(src('src/sim/rules.ts').includes('const weather = cmd.weather === CHANGING35 || cmd.weather === 1 ||'), 'wiring: rules take weather 6');
  assert(src('src/sim/world.ts').includes('if (w.rules?.weather === 6 && mud35(w.tick) && w.ter[i] !== TER_ROAD && !w.occ[i]) p = Math.floor((p * RAIN_MUD56) / 100);'), 'wiring: speedPct makes the round muddy');
  const w29 = src('src/sim/weather1029.ts');
  assert(w29.includes('if (v === CHANGING35) return now35(tick);') && w29.includes('if (v === CHANGING35) return left35(t);') && w29.includes('(w.rules?.weather === CHANGING35 && fog35(w.tick))'), 'wiring: now29, left29 and fog29 hand weather 6 on');
  assert(src('src/sim/weather056.ts').includes('weather === LIFTING35 ? Math.min(r, lift35(tick)) :') && src('src/sim/weather056.ts').includes('if (rules?.weather === CHANGING35) return true;'), 'wiring: sight56 and the save check know the changing weather');
  const u29 = src('src/ui/weather1029.ts');
  assert(u29.includes('if (v === CHANGING35) return note35(w);') && u29.includes('wx === CHANGING35 ? MANY_NOTE35 :') && u29.includes("clear: '下雨'"), 'wiring: the hint line and the countdown know the changing weather');
  const sk = src('src/ui/skirmish.ts');
  assert(sk.includes('canMany = canChange && valves(q).r1035') && sk.split(', canChange, canMany)').length - 1 === 4 && sk.includes('r.weather === 6 || r.weather === 1'), 'wiring: the skirmish takes 多變 when the valve is on');
  const menu = src('src/ui/startMenu.ts');
  assert(menu.includes('...(sk.canMany ? { many: true } : {})') && menu.includes("else if (sk && id === 'sm-many') { sk.set({ weather: 6 }); fresh = true; }"), 'wiring: the 多變 key');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1035 = /(^|&)noR1035=/.test(full1034) ? full1034 : `${full1034 ? full1034 + '&' : ''}noR1035=1`;") && /const full1036 = [^\n]*full1035/.test(cdp) && /const url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1035=1 unless a guard says otherwise');
});

console.log(`weather1035: ${groups} groups ok`);
