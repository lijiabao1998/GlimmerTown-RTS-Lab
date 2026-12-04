// R1029 天候半路變：晨霧散開、陣雨停（卡面 docs/tasks/R1029-天候半路變.md）：驗收 1–5 的模擬部分、頁面的純函式、畫面（three 的場景，不用顯示卡）與接線。
// 頁面在 tests/weather1029-browser.mjs，負面守衛在 tests/weather1029-negative.mjs。
// 用法：node tests/weather1029.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createWorld, hashWorld, center, cellOf, speedPct, ORD_IDLE, UNIT_KINDS, UK_TANK, UK_INFANTRY, UK_OBSERVER, SUB, TICK_HZ, TER_GRASS, TER_ROAD, TER_FIELD, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step, spotted } from '../src/sim/step.ts';
import { applyRules } from '../src/sim/rules.ts';
import { findPath } from '../src/sim/path.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { FOG56, RAIN56, FOG_SIGHT56, sight56, fog56, weather56, lift56 } from '../src/sim/weather056.ts';
import { MORNING29, SHOWER29, LIFTING29, FOG_HOLD29, LIFT29, CLEAR_CELLS29, RAIN_HOLD29, MUD_END29, DRY29, now29, left29 } from '../src/sim/weather1029.ts';
import { RECON93 } from '../src/sim/air93.ts';
import { START27, FADE27 } from '../src/sim/dusk1027.ts';
import { wx56, withWeather56, wxSummary56, note56, NO_FLY56 } from '../src/ui/weather056.ts';
import { MORNING_SUB29, SHOWER_SUB29, MORNING_NOTE29, SHOWER_NOTE29, LIFT_NOTE29, CLEAR_NOTE29, STOP_NOTE29, DRY_NOTE29, NOTE_TICKS29, clock29 } from '../src/ui/weather1029.ts';
import { clock27, DAWN_NOTE27 } from '../src/ui/dusk1027.ts';
import { hint50 } from '../src/ui/tech50.ts';
import { why93 } from '../src/ui/air93.ts';
import { restoreSetup, initSkirmish, loadSetup, saveSetup, SETUP_KEY } from '../src/ui/skirmish.ts';
import { menuLayout } from '../src/ui/startMenu.ts';
import { Weather56View, WX_LOOK56, LIFT_FAR29 } from '../src/render/weather056.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const MIN = 60 * TICK_HZ;
const CARD = { hold: 5, lift: 3, clear: 15, rain: 6, dry: 4, note: 10 };
// 沒有 weather 的局與霧、雨、夜戰、黃昏、拂曉：tests/cycle1028.mjs 同一組（R1028 頭 d7b2cbb 照樣過）；
// 日夜：R1028 的頭（d7b2cbb）量的（r1004-scratch/r1029/pin.mjs，兩個工作樹各跑一次一樣）
const PINS = {
  rye: '2dcd2c07 cbef74e6 e7b778db f70685f1 c86d49a4 d58341dc ec687b01 3f5ce14c ec25de91 73c01012 f91bda29 c79ffba1 148f949a',
  night: 'b2eb30cc cfbd410a 824fd9c5 5cd17d73 5bb63021 58f5d11c de5c6098 f748d291 cc46b475 c924d428 a9f50985 611ba74d dd2bfd01 af79afd2 0669d98d bb617f4e',
  dusk: 'bd665f90 84bb9eed b41c0377 cd83ac07 fc6471ee e40fde4c 51c5a5a6 735c5a76 2bfb4f71 7f6bc2fb 4f8c1885 145a7eb9 a68dd540 1ea96e2c',
  dawn: 'b3844319 20a3361c a795cc0c 5858e095 abe8c87c a3c4b993 81c05caf eff7d950 313f84ca 30663512 18768413',
  fog: 'e86158b6 86d042e5 50841538 2300e5e8 fd8cb21a ee22e24e 1916e2cd 5ed3eb7e',
  rain: '3441b736 fcfd590f 892a0684 df4427ce a7e27b1b c82016d5 b77e9671 e12d07e0 c6ed0410 76fa286e a5cb6c41 4070a4cc',
  cycle: '857beba4 ec399291 d9ea1261 cce4f9d4 d0d01bc8 ab96e56b 9d9e0101 2baaa151 f04ab7c6 894ecef6 a8942e04 c498ef64 b2119366 4a418034',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const AI = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
// 實驗場（同 tests/weather056.mjs）：空地圖，只留我方 a 號（kind）與敵方 b 號，都不開火；rules 可以帶 weather、night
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
const MORNING = { weather: 3 }, SHOWER = { weather: 4 }, FOG = { weather: 1 }, RAIN = { weather: 2 };
const at = (rules, tick) => { const w = createWorld(1); step(w, rules ? [{ t: 'rules', ...rules }] : []); w.tick = tick; return w; };
// 兩局的單位一步一步比（rules 不同所以雜湊不比）：位置、血量、活著沒、目標
const units = w => w.units.map(u => `${u.id}:${u.kind}:${u.x},${u.z}:${u.hp}:${u.alive ? 1 : 0}:${u.target}`).join('|') + `#${w.blds.map(b => b.hp).join(',')}#${w.eco?.supply?.join(',')}`;

group('same', () => {
  const r = createWorld(22); step(r, [{ t: 'map', id: 1 }, ECO1014, ...AI]);
  assert.equal(run(r, 4000, 250), PINS.rye, 'same: a Rye AI duel without weather hashes as before');
  const n = createWorld(22); step(n, [{ t: 'map', id: 1 }, { t: 'rules', night: 1 }, ECO1014, ...AI]);
  assert.equal(run(n, 4000, 250), PINS.night, 'same: a Rye night duel hashes as at R1026');
  const d = createWorld(1); step(d, [{ t: 'map', id: 1 }, { t: 'rules', night: 2 }, ECO1014, ...AI]);
  assert.equal(run(d, 7000, 500), PINS.dusk, 'same: a Rye dusk duel hashes as at R1027');
  const m = createWorld(2); step(m, [{ t: 'map', id: 4 }, { t: 'rules', ap: 1, morale: 2, night: 3 }, ECO1014, ...AI]);
  assert.equal(run(m, 6500, 500), PINS.dawn, 'same: a hills dawn duel with the realism rules hashes as at R1027');
  const f = createWorld(1); step(f, [{ t: 'map', id: 1 }, { t: 'rules', weather: 1 }, ECO1014, ...AI]);
  assert.equal(run(f, 4000, 500), PINS.fog, 'same: a Rye fog duel hashes as at R056');
  const g = createWorld(2); step(g, [{ t: 'map', id: 4 }, { t: 'rules', ap: 1, morale: 2, night: 3, weather: 2 }, ECO1014, ...AI]);
  assert.equal(run(g, 6000, 500), PINS.rain, 'same: a hills rain-at-dawn duel hashes as at R056');
  const c = createWorld(3); step(c, [{ t: 'map', id: 1 }, { t: 'rules', night: 4 }, ECO1014, ...AI]);
  assert.equal(run(c, 8000, 500), PINS.cycle, 'same: a Rye day-and-night duel hashes as at R1028');
});

group('flag', () => {
  assert.deepEqual([MORNING29, SHOWER29, FOG_HOLD29, LIFT29, CLEAR_CELLS29, RAIN_HOLD29, MUD_END29, DRY29],
    [3, 4, CARD.hold * MIN, CARD.lift * MIN, CARD.clear, CARD.rain * MIN, (CARD.rain + CARD.dry) * MIN, CARD.dry * MIN], 'flag: the card numbers');
  assert.equal(FOG_HOLD29, START27 + FADE27, 'flag: the morning fog starts to lift when the dawn is full (R1027)');
  assert(LIFTING29 !== MORNING29 && LIFTING29 !== SHOWER29 && LIFTING29 > SHOWER29, 'flag: the lifting state is not a rules value');
  for (const weather of [3, 4]) {
    const w = createWorld(3); step(w, [{ t: 'rules', weather }]);
    assert.deepEqual(w.rules, { weather }, `flag: rules weather=${weather} sets w.rules.weather`);
  }
  for (const bad of [5, LIFTING29, '3', '4', 7, -3]) {   // R1035：6 是多變，換成 7（多變的霧在散，rules 一樣收不到）
    const v = createWorld(3); step(v, [{ t: 'rules', weather: bad }]); assert.equal(v.rules?.weather, undefined, `flag: weather ${JSON.stringify(bad)} is not a weather`); }
  const h = [1, 2, 3, 4].map(weather => { const w = createWorld(3); step(w, [{ t: 'rules', weather }]); return hashWorld(w); });
  assert(new Set(h).size === 4, `flag: fog, rain, morning fog and shower hash apart (${h})`);
  const both = createWorld(3); step(both, [{ t: 'rules', ap: 1, morale: 2, night: 3, weather: 3 }]);
  assert.deepEqual(both.rules, { ap: 1, morale: 2, night: 3, weather: 3 }, 'flag: the morning fog rides along with the time and the other rules');
});

group('morning', () => {
  // 現在的天候：霧 → 在散 → 晴
  const T = [0, FOG_HOLD29 - 1, FOG_HOLD29, FOG_HOLD29 + LIFT29 - 1, FOG_HOLD29 + LIFT29, 30000];
  assert.deepEqual(T.map(t => weather56(at(MORNING, t))), [FOG56, FOG56, LIFTING29, LIFTING29, 0, 0], 'morning: fog for 5 minutes, then lifting for 3, then clear');
  assert.deepEqual(T.map(t => now29(1, t)).concat(T.map(t => now29(2, t))), [...T.map(() => 1), ...T.map(() => 2)], 'morning: fog and rain stay what they are');
  // 上限：從 3 格一直長，只長不縮，長到 15 格就拿掉
  assert.equal(lift56(FOG_HOLD29), FOG_SIGHT56, 'morning: the lifting starts at 3 cells');
  assert.equal(lift56(FOG_HOLD29 + LIFT29 / 2), 9 * SUB, 'morning: half way it is 9 cells');
  let prev = 0;
  for (let t = FOG_HOLD29; t < FOG_HOLD29 + LIFT29; t += 37) { const c = lift56(t); assert(c >= prev, `morning: the cap only grows (${t}: ${c} < ${prev})`); prev = c; }
  assert(lift56(FOG_HOLD29 + LIFT29 - 1) > (CARD.clear - 1) * SUB && lift56(FOG_HOLD29 + LIFT29 - 1) < CARD.clear * SUB, 'morning: it ends just short of 15 cells');
  // 看得到：霧那段跟霧一樣、散一半 9 格、散完跟晴天一樣
  const cap = 3 * SUB, mid = FOG_HOLD29 + LIFT29 / 2;
  for (const t of [0, FOG_HOLD29 - 1]) assert.deepEqual([seen(MORNING, UK_TANK, cap, t), seen(MORNING, UK_TANK, cap + 1, t)], [true, false], `morning: at step ${t} the tank sees 3 cells and no further`);
  assert.deepEqual([seen(MORNING, UK_TANK, 8 * SUB, mid), seen(MORNING, UK_TANK, 9 * SUB, mid), seen(MORNING, UK_TANK, 9 * SUB + 1, mid), seen(null, UK_TANK, 9 * SUB + 1)], [true, true, false, true], 'morning: half way through the lifting the tank sees 9 cells (10 when clear)');
  assert.deepEqual([seen(MORNING, UK_INFANTRY, 7 * SUB, mid), seen(MORNING, UK_INFANTRY, 7 * SUB + 1, mid)], [true, false], 'morning: infantry already see their own 7 cells');
  const end = FOG_HOLD29 + LIFT29, obs = UNIT_KINDS[UK_OBSERVER].sight;
  assert.deepEqual([seen(MORNING, UK_OBSERVER, obs, end - 1), seen(MORNING, UK_OBSERVER, obs, end), seen(MORNING, UK_OBSERVER, obs + 1, end)], [true, true, false], 'morning: the observer sees its own 14 cells at the end and after');
  assert.deepEqual([sight56(10 * SUB, LIFTING29, mid), sight56(5 * SUB, LIFTING29, mid), sight56(10 * SUB, LIFTING29, FOG_HOLD29)], [9 * SUB, 5 * SUB, cap], 'morning: sight56 takes the lifting cap');
  // 開局 5 分鐘每一步跟霧的局一樣（兩個電腦對打）
  const a = createWorld(3), b = createWorld(3);   // 萊伊種子 3：霧、雨都打過 6 分鐘
  step(a, [{ t: 'map', id: 1 }, { t: 'rules', weather: 1 }, ECO1014, ...AI]); step(b, [{ t: 'map', id: 1 }, { t: 'rules', weather: 3 }, ECO1014, ...AI]);
  let same = true;
  while (a.tick < FOG_HOLD29 && a.winner < 0) { step(a, []); step(b, []); if (a.tick % 200 === 0 && units(a) !== units(b)) { same = false; break; } }
  assert(same && units(a) === units(b) && a.tick === FOG_HOLD29, `morning: for the first 5 minutes a Rye duel plays exactly as in fog (tick ${a.tick})`);
  for (let i = 0; i < 1200; i++) { step(a, []); step(b, []); }
  assert.notEqual(units(a), units(b), 'morning: and then they part');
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
  assert.deepEqual([fly(MORNING, 0), fly(MORNING, FOG_HOLD29 + 100), fly(MORNING, FOG_HOLD29 + LIFT29 - 2)], [[false, NO_FLY56], [false, NO_FLY56], [false, NO_FLY56]], 'air: no plane while the morning fog is thick or lifting, the key says 霧裡不飛');
  assert.deepEqual(fly(MORNING, FOG_HOLD29 + LIFT29), [true, ''], 'air: once it has lifted the planes come');
  assert.deepEqual([fly(SHOWER, 0), fly(SHOWER, RAIN_HOLD29 + 10)], [[true, ''], [true, '']], 'air: a shower grounds nothing');
  assert.deepEqual([fog56(at(MORNING, 0)), fog56(at(MORNING, FOG_HOLD29 + LIFT29 - 1)), fog56(at(MORNING, FOG_HOLD29 + LIFT29)), fog56(at(SHOWER, 0)), fog56(at(FOG, 99999))], [true, true, false, false, true], 'air: fog56 follows the morning fog');
});

group('shower', () => {
  const T = [0, RAIN_HOLD29 - 1, RAIN_HOLD29, MUD_END29 - 1, MUD_END29, 30000];
  assert.deepEqual(T.map(t => weather56(at(SHOWER, t))), [RAIN56, RAIN56, 0, 0, 0, 0], 'shower: rain for 6 minutes, then it stops');
  // 看得到：雨的時候八成，停了就跟晴天一樣
  const r = Math.floor((UNIT_KINDS[UK_TANK].sight * 80) / 100);
  assert.deepEqual([seen(SHOWER, UK_TANK, r, RAIN_HOLD29 - 1), seen(SHOWER, UK_TANK, r + 1, RAIN_HOLD29 - 1), seen(SHOWER, UK_TANK, r + 1, RAIN_HOLD29), seen(SHOWER, UK_TANK, UNIT_KINDS[UK_TANK].sight, RAIN_HOLD29)], [true, false, true, true], 'shower: the tank sees 8 cells in the rain, 10 once it stops');
  // 速度：路外到地面乾都是泥；路上一直不變
  const pct = (tick, ter) => { const w = at(SHOWER, tick); const c = 5 * w.n + 5; w.ter[c] = ter; w.occ[c] = 0; w.crater[c] = 0; return speedPct(w, 5, 5); };
  assert.deepEqual(T.map(t => [pct(t, TER_GRASS), pct(t, TER_FIELD), pct(t, TER_ROAD)]), [[63, 52, 100], [63, 52, 100], [63, 52, 100], [63, 52, 100], [85, 70, 100], [85, 70, 100]], 'shower: off the road it is mud until the ground dries 4 minutes after the rain; the road never changes');
  const wet = (rules, tick) => { const w = at(rules, tick); const c = 5 * w.n + 5; w.ter[c] = TER_GRASS; w.occ[c] = 0; w.crater[c] = 0; return speedPct(w, 5, 5); };
  assert.deepEqual([wet(RAIN, MUD_END29 + 5), wet(MORNING, 0), wet(FOG, 0), wet(null, 0)], [63, 85, 85, 85], 'shower: plain rain stays muddy, fog and morning fog change no speeds');
  // 尋路：雨裡走路、乾了穿田
  const roads = tick => {
    const w = at(SHOWER, tick);
    w.blds = []; w.occ.fill(0); w.crater.fill(0); w.vegetation = undefined; w.ter.fill(TER_FIELD);
    for (let z = 6; z <= 10; z++) { w.ter[z * w.n + 2] = TER_ROAD; w.ter[z * w.n + 12] = TER_ROAD; }
    for (let x = 2; x <= 12; x++) w.ter[6 * w.n + x] = TER_ROAD;
    const p = findPath(w, 2, 10, 12, 10);
    return { len: p.length, road: p.filter(i => w.ter[i] === TER_ROAD).length };
  };
  const mud = roads(RAIN_HOLD29 + 10), dry = roads(MUD_END29);
  assert(mud.road === mud.len && dry.road < dry.len / 2, `shower: after the rain the path still keeps to the road (${mud.road}/${mud.len}) until it dries (${dry.road}/${dry.len})`);
  // 開局 6 分鐘每一步跟雨的局一樣
  const a = createWorld(3), b = createWorld(3);   // 萊伊種子 3：霧、雨都打過 6 分鐘
  step(a, [{ t: 'map', id: 1 }, { t: 'rules', weather: 2 }, ECO1014, ...AI]); step(b, [{ t: 'map', id: 1 }, { t: 'rules', weather: 4 }, ECO1014, ...AI]);
  let same = true;
  while (a.tick < RAIN_HOLD29 && a.winner < 0) { step(a, []); step(b, []); if (a.tick % 200 === 0 && units(a) !== units(b)) { same = false; break; } }
  assert(same && units(a) === units(b) && a.tick === RAIN_HOLD29, `shower: for the first 6 minutes a Rye duel plays exactly as in rain (tick ${a.tick})`);
});

group('save', () => {
  for (const [weather, tick, name] of [[3, FOG_HOLD29 + LIFT29 / 2, 'half-lifted morning fog'], [4, RAIN_HOLD29 + DRY29 / 2, 'shower that has stopped but not dried']]) {
    const w = createWorld(2); step(w, [{ t: 'map', id: 3 }, { t: 'rules', weather }, ECO1014, ...AI]);   // 鎮種子 2：晨霧、陣雨都打過第 9,600 步
    while (w.tick < tick && w.winner < 0) step(w, []);
    assert.equal(w.tick, tick, `save: fixture — the ${name} game is still on`);
    const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
    assert(back && hashWorld(back) === hashWorld(w), `save: a ${name} save at step ${tick} reads back to the same hash`);
    for (let i = 0; i < 400; i++) { step(w, []); step(back, []); }
    assert.equal(hashWorld(back), hashWorld(w), 'save: and runs on the same');
  }
  const w = createWorld(3); step(w, [{ t: 'rules', weather: 4 }]);
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  assert(bad(o => { o.rules.weather = 3; }) && bad(o => { o.rules.weather = 4; }), 'save: morning fog and shower read');
  assert(bad(o => { o.rules.weather = 5; }) === null && bad(o => { o.rules.weather = '4'; }) === null, 'save: weather 5 does not');
});

group('page', () => {
  // 網址、本機記的、按鍵：3、4 要閥開著（change）
  assert.deepEqual(['3', '4', 3, 4, '1', 2, '5', null].map(v => wx56(v, true)), [3, 4, 3, 4, 1, 2, 0, 0], 'page: weather=3, 4 from the address, the store and the keys');
  assert.deepEqual(['3', '4', 3, 4].map(v => wx56(v)), [0, 0, 0, 0], 'page: without the valve they are clear');
  assert.deepEqual(withWeather56({ t: 'rules', night: 3 }, 3, true), { t: 'rules', night: 3, weather: 3 }, 'page: the morning fog rides on the dawn');
  assert.deepEqual([wxSummary56(3), wxSummary56(4)], [' · 晨霧', ' · 陣雨'], 'page: the summary');
  assert.deepEqual([MORNING_SUB29, SHOWER_SUB29], [`${CARD.hold} 分後散`, `${CARD.rain} 分後停`], 'page: the key subtitles');
  // 倒數：沒有時間倒數時寫天候的
  const ck = (rules, t, on = true) => { const w = at(rules, t); return clock29(w, w.rules?.night ? clock27(w) : undefined, on); };
  assert.deepEqual([ck(MORNING, 0), ck(MORNING, FOG_HOLD29), ck(MORNING, FOG_HOLD29 + LIFT29 - 20), ck(MORNING, FOG_HOLD29 + LIFT29)], ['霧散還有 5:00', '散盡還有 3:00', '散盡還有 0:01', undefined], 'page: the countdown — 霧散 then 散盡 then nothing');
  assert.deepEqual([ck(SHOWER, 0), ck(SHOWER, RAIN_HOLD29 - 1), ck(SHOWER, RAIN_HOLD29), ck(SHOWER, MUD_END29 - 1), ck(SHOWER, MUD_END29)], ['雨停還有 6:00', '雨停還有 0:01', '地面乾還有 4:00', '地面乾還有 0:01', undefined], 'page: the countdown — 雨停 then 地面乾 then nothing');
  assert.deepEqual([ck({ night: 3, weather: 3 }, 0), ck({ night: 3, weather: 3 }, START27), ck({ night: 3, weather: 3 }, FOG_HOLD29), ck({ night: 1, weather: 4 }, 0), ck({ night: 4, weather: 4 }, 0)], ['天亮還有 3:00', '全亮還有 2:00', '散盡還有 3:00', '雨停還有 6:00', '天黑還有 3:00'], 'page: the time countdown goes first, the weather fills in after');
  assert.deepEqual([ck(MORNING, 0, false), ck(FOG, 0), ck(null, 0)], [undefined, undefined, undefined], 'page: valve off, fog and clear have no countdown');
  // 提示列：開局說一次，換段那一刻各說 10 秒
  const S = CARD.note * TICK_HZ;
  assert.equal(NOTE_TICKS29, S, 'page: 10 seconds');
  assert(MORNING_NOTE29.includes(`${CARD.hold} 分鐘`) && MORNING_NOTE29.includes(`${CARD.lift} 分鐘`) && MORNING_NOTE29.includes('3 格') && SHOWER_NOTE29.includes(`${CARD.rain} 分鐘`) && SHOWER_NOTE29.includes(`${CARD.dry} 分鐘`), 'page: the notes give the card numbers');
  const n = (rules, t) => { const w = at(rules, t); return [note56(w), hint50(w)]; };
  assert.deepEqual([n(MORNING, 0), n(SHOWER, S - 1), n(MORNING, S)], [[MORNING_NOTE29, MORNING_NOTE29], [SHOWER_NOTE29, SHOWER_NOTE29], [undefined, undefined]], 'page: the hint line says how the weather goes for 10 seconds');
  const moments = [[MORNING, FOG_HOLD29, LIFT_NOTE29], [MORNING, FOG_HOLD29 + LIFT29, CLEAR_NOTE29], [SHOWER, RAIN_HOLD29, STOP_NOTE29], [SHOWER, MUD_END29, DRY_NOTE29]];
  for (const [rules, t, words] of moments) {
    assert.deepEqual([n(rules, t - 1)[0], n(rules, t)[1], n(rules, t + S - 1)[1], n(rules, t + S)[0]], [undefined, words, words, undefined], `page: at step ${t} the hint line says 「${words.slice(0, 6)}…」 for 10 seconds`);
  }
  assert.deepEqual([n(FOG, FOG_HOLD29)[0], n(RAIN, RAIN_HOLD29)[0]], [undefined, undefined], 'page: fog and rain say nothing later');
  assert.deepEqual([n({ night: 3, weather: 3 }, 0)[1], n({ night: 3, weather: 3 }, S)[1]], [DAWN_NOTE27, MORNING_NOTE29], 'page: with a time of day it waits for the time note');
  // 設定頁：「天候」五顆
  const base = { kind: 'start', map: 'rye', mode: 'battle', ai: 2, maps: ['rye'], modes: ['battle'], aiOn: true, rye: true, tutorial: false, audio: false, resume: false, page: 'setup' };
  const row = s => menuLayout({ ...base, setup: { force: 2, supply: 2, seed: 1944, ...s } }).rows.find(r => r.id === 'sm-wx')?.items.map(i => `${i.id}:${i.pressed}`).join();
  assert.equal(row({ weather: 3, change: true }), 'sm-clear:false,sm-fog:false,sm-rain:false,sm-morning:true,sm-shower:false', 'page: five keys, 晨霧 pressed');
  assert.equal(row({ weather: 4, change: true }), 'sm-clear:false,sm-fog:false,sm-rain:false,sm-morning:false,sm-shower:true', 'page: five keys, 陣雨 pressed');
  assert.equal(row({ weather: 0 }), 'sm-clear:true,sm-fog:false,sm-rain:false', 'page: valve off has three');
  const sum = menuLayout({ ...base, page: undefined, setup: { force: 2, supply: 2, seed: 1944, night: 3, dusk: true, weather: 3, change: true } }).rows.find(r => r.id === 'sm-setups')?.items[0].sub;
  assert(sum?.endsWith(' · 拂曉 · 晨霧'), `page: the setup line ends with the time and the weather (${sum})`);
  // 開局、記在本機、閥關著、接回存檔
  const mem = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  const store = mem(), sk = initSkirmish(restoreSetup(new URLSearchParams('weather=3'), store), true);
  assert(sk.canChange && sk.weather === 3, 'page: ?weather=3 opens on 晨霧');
  assert.equal(sk.start(createWorld(5))?.weather, 3, 'page: the new game carries weather=3');
  sk.set({ weather: 4 }); assert.equal(sk.start(createWorld(5))?.weather, 4, 'page: and the 陣雨 key sets weather=4');
  sk.set({ force: 3 });
  assert.equal(loadSetup(store)?.weather, 4, `page: 陣雨 is remembered (${store.m.get(SETUP_KEY)})`);
  assert.equal(restoreSetup(new URLSearchParams(''), store).get('weather'), '4', 'page: and restored into the address');
  const off = initSkirmish(restoreSetup(new URLSearchParams('noR1029=1&weather=3'), mem()), true);
  assert(off.canWeather && !off.canChange && off.weather === 0 && off.start(createWorld(5))?.weather === undefined, 'page: valve off ignores weather=3');
  const kept = mem(); saveSetup(kept, { v: 1, map: 'rye', mode: 'battle', ai: 2, force: 2, supply: 2, seed: 7, weather: 4 });
  const k2 = initSkirmish(restoreSetup(new URLSearchParams('noR1029=1'), kept), true);
  assert.equal(k2.weather, 0, 'page: valve off shows clear');
  k2.start(createWorld(7)); k2.set({ force: 1 });
  assert.equal(loadSetup(kept)?.weather, 4, `page: valve off keeps the remembered 陣雨 (${kept.m.get(SETUP_KEY)})`);
  k2.set({ weather: 1 }); assert.equal(loadSetup(kept)?.weather, 1, 'page: until another weather is chosen there');
  const ad = initSkirmish(restoreSetup(new URLSearchParams(''), mem()), true), dw = createWorld(4); step(dw, [{ t: 'rules', weather: 3 }]);
  ad.adopt(dw); assert.equal(ad.weather, 3, 'page: a loaded 晨霧 game sets 晨霧');
});

group('look', () => {
  const scene = new THREE.Scene(), v = new Weather56View(scene);
  v.paint(at(MORNING, 0));
  assert(scene.fog === v.fog && v.wx === FOG56 && v.fog.far === WX_LOOK56[FOG56].far && v.fog.color.getHex() === WX_LOOK56[FOG56].color, 'look: the morning fog starts as fog');
  v.paint(at(MORNING, FOG_HOLD29 + LIFT29 / 2));
  const half = v.fog.far;
  assert(scene.fog === v.fog && v.wx === LIFTING29 && half > WX_LOOK56[FOG56].far && half < LIFT_FAR29 && v.fog.color.getHex() === WX_LOOK56[FOG56].color, `look: half way it is thinner (far ${half})`);
  v.paint(at(MORNING, FOG_HOLD29 + LIFT29 - 1));
  assert(v.fog.far > half && v.fog.far <= LIFT_FAR29, `look: and thinner still at the end (far ${v.fog.far})`);
  v.paint(at(MORNING, FOG_HOLD29 + LIFT29));
  assert(scene.fog === null && v.wx === 0, 'look: then it is gone');
  v.paint(at(SHOWER, RAIN_HOLD29 - 1));
  assert(scene.fog === v.fog && v.wx === RAIN56 && v.fog.far === WX_LOOK56[RAIN56].far, 'look: a shower looks like rain');
  v.paint(at(SHOWER, RAIN_HOLD29));
  assert(scene.fog === null && v.wx === 0, 'look: and clears when it stops');
  v.paint(at({ night: 1, weather: 3 }, FOG_HOLD29 + 60));
  assert(scene.fog === v.fog && v.fog.color.getHex() !== WX_LOOK56[FOG56].color, 'look: lifting fog at night is dark');
});

group('wiring', () => {
  const lines = f => src(f).split('\n').length - 1;
  assert.deepEqual([lines('src/main.ts'), lines('src/render/battle.ts')], [670, 1194], 'wiring: neither hub grew (main.ts 670, battle.ts 1194)');
  assert(src('src/valves.ts').includes("get r1029() { return on('1029'); },"), 'wiring: the valve exists');
  assert(src('src/sim/rules.ts').includes('cmd.weather === 1 || cmd.weather === 2 || cmd.weather === 3 || cmd.weather === 4 ? cmd.weather : 0;'), 'wiring: rules take weather 3 and 4');
  assert(src('src/sim/world.ts').includes('if (w.rules?.weather === 4 && w.tick < MUD_END29 && w.ter[i] !== TER_ROAD && !w.occ[i]) p = Math.floor((p * RAIN_MUD56) / 100);'), 'wiring: speedPct keeps the shower mud until it dries');
  assert(src('src/sim/step.ts').includes('sight56(UNIT_KINDS[u.kind].sight + highSight(w, u.x, u.z, x, z), wx, w.tick)) continue;'), 'wiring: spotted() passes the tick for the lifting fog');
  const sk = src('src/ui/skirmish.ts');
  assert(sk.includes('canChange = canWeather && valves(q).r1029') && sk.split(', canChange, canMany)').length - 1 === 4 && sk.includes('r.weather === 3 || r.weather === 4 ? { weather: r.weather }'), 'wiring: the skirmish takes 晨霧 and 陣雨 when the valve is on');
  const menu = src('src/ui/startMenu.ts');
  assert(menu.includes('...(sk.canChange ? { change: true } : {})') && menu.includes("sk.set({ weather: id === 'sm-morning' ? 3 : 4 })"), 'wiring: the 晨霧 and 陣雨 keys');
  assert(src('src/main.ts').includes('clock: (t => (w.rules?.weather ? clock29(w, t, V.r1029) : t))(V.r1027 && w.rules?.night ? clock27(w) : undefined),'), 'wiring: the status line gets the weather countdown');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1029 = /(^|&)noR1029=/.test(full1028) ? full1028 : `${full1028 ? full1028 + '&' : ''}noR1029=1`;") && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /const url87 = [^\n]*full1036/.test(cdp), 'wiring: the cdp valve chain adds noR1029=1');
  assert(left29(at(FOG, 0)) === null && left29(at(null, 0)) === null, 'wiring: left29 only for the two new weathers');
});

console.log(`weather1029: ${groups} groups ok`);
