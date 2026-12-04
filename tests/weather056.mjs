// R056 天候：霧與雨（卡面 docs/tasks/R056-天候.md）：驗收 1–5 的模擬部分、頁面的純函式、畫面（three 的場景，不用顯示卡）與接線。
// 頁面在 tests/weather056-browser.mjs，負面守衛在 tests/weather056-negative.mjs。
// 用法：node tests/weather056.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createWorld, hashWorld, center, cellOf, speedPct, ORD_IDLE, UNIT_KINDS, UK_TANK, UK_INFANTRY, UK_OBSERVER, SUB, TICK_HZ, TER_GRASS, TER_ROAD, TER_FIELD, TER_MUD, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step, spotted } from '../src/sim/step.ts';
import { applyRules } from '../src/sim/rules.ts';
import { findPath } from '../src/sim/path.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { FOG56, RAIN56, FOG_SIGHT56, RAIN_SIGHT56, RAIN_MUD56, sight56, fog56, weather56 } from '../src/sim/weather056.ts';
import { RECON93, STRIKE93 } from '../src/sim/air93.ts';
import { START27, FADE27 } from '../src/sim/dusk1027.ts';
import { sight27 } from '../src/sim/night1026.ts';
import { wx56, withWeather56, wxSummary56, note56, FOG_NOTE56, RAIN_NOTE56, NOTE_TICKS56, FOG_SUB56, NO_FLY56 } from '../src/ui/weather056.ts';
import { note26 } from '../src/ui/night1026.ts';
import { DUSK_NOTE27 } from '../src/ui/dusk1027.ts';
import { hint50 } from '../src/ui/tech50.ts';
import { why93 } from '../src/ui/air93.ts';
import { restoreSetup, initSkirmish, loadSetup, saveSetup, SETUP_KEY } from '../src/ui/skirmish.ts';
import { menuLayout } from '../src/ui/startMenu.ts';
import { Weather56View, WX_LOOK56 } from '../src/render/weather056.ts';
import { NIGHT_LOOK26 } from '../src/render/night1026.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const CARD = { fog: 3, rain: 80, mud: 75, note: 10 };
// 沒有 weather 的局：R1023 頭（00dc008）量的萊伊雜湊、R1026 頭（4dc44d6）量的夜戰雜湊（tests/dusk1027.mjs 同一組）；
// 黃昏、拂曉：R1027 的頭（748198b）量的（r1004-scratch/r056/pin.mjs，兩個工作樹各跑一次一樣）
const PINS = {
  rye: '2dcd2c07 cbef74e6 e7b778db f70685f1 c86d49a4 d58341dc ec687b01 3f5ce14c ec25de91 73c01012 f91bda29 c79ffba1 148f949a',
  night: 'b2eb30cc cfbd410a 824fd9c5 5cd17d73 5bb63021 58f5d11c de5c6098 f748d291 cc46b475 c924d428 a9f50985 611ba74d dd2bfd01 af79afd2 0669d98d bb617f4e',
  dusk: 'bd665f90 84bb9eed b41c0377 cd83ac07 fc6471ee e40fde4c 51c5a5a6 735c5a76 2bfb4f71 7f6bc2fb 4f8c1885 145a7eb9 a68dd540 1ea96e2c',
  dawn: 'b3844319 20a3361c a795cc0c 5858e095 abe8c87c a3c4b993 81c05caf eff7d950 313f84ca 30663512 18768413',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const AI = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
// 實驗場（同 tests/dusk1027.mjs）：空地圖，只留我方 a 號（kind）與敵方 b 號，都不開火；rules 可以帶 weather、night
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
const seen = (rules, kind, at, flare = false, tick = 0) => {
  const { w, b } = lab(rules, kind); w.tick = tick; put(b, center(4) + at, center(16));
  if (flare) w.flares = [{ id: 99, side: FOE, x: b.x, z: b.z, until: w.tick + 10 }];
  return spotted(w, ME, b.x, b.z);
};
const FOG = { weather: 1 }, RAIN = { weather: 2 };

group('same', () => {
  const r = createWorld(22); step(r, [{ t: 'map', id: 1 }, ECO1014, ...AI]);
  assert.equal(run(r, 4000, 250), PINS.rye, 'same: a Rye AI duel without weather hashes as before');
  const n = createWorld(22); step(n, [{ t: 'map', id: 1 }, { t: 'rules', night: 1 }, ECO1014, ...AI]);
  assert.equal(run(n, 4000, 250), PINS.night, 'same: a Rye night duel hashes as at R1026');
  const d = createWorld(1); step(d, [{ t: 'map', id: 1 }, { t: 'rules', night: 2 }, ECO1014, ...AI]);
  assert.equal(run(d, 7000, 500), PINS.dusk, 'same: a Rye dusk duel hashes as at R1027');
  const m = createWorld(2); step(m, [{ t: 'map', id: 4 }, { t: 'rules', ap: 1, morale: 2, night: 3 }, ECO1014, ...AI]);
  assert.equal(run(m, 6500, 500), PINS.dawn, 'same: a hills dawn duel with the realism rules hashes as at R1027');
});

group('flag', () => {
  assert.deepEqual([FOG56, RAIN56, FOG_SIGHT56, RAIN_SIGHT56, RAIN_MUD56], [1, 2, CARD.fog * SUB, CARD.rain, CARD.mud], 'flag: the card numbers');
  for (const weather of [1, 2]) {
    assert(isCommand({ t: 'rules', weather }), `flag: the net check takes weather ${weather}`);
    const w = createWorld(3); step(w, [{ t: 'rules', weather }]);
    assert.deepEqual(w.rules, { weather }, `flag: rules weather=${weather} sets w.rules.weather`);
    assert.equal(weather56(w), weather, 'flag: weather56 reads it');
  }
  for (const bad of [5, '1', '2', -1, 1.5, 0, true]) { const v = createWorld(3); step(v, [{ t: 'rules', weather: bad }]); assert.equal(v.rules?.weather, undefined, `flag: weather ${JSON.stringify(bad)} is not a weather`); }
  const h = [0, 1, 2].map(weather => { const w = createWorld(3); step(w, weather ? [{ t: 'rules', weather }] : []); return hashWorld(w); });
  assert(h[0] !== h[1] && h[1] !== h[2] && h[0] !== h[2], `flag: clear, fog and rain hash apart (${h})`);
  const both = createWorld(3); step(both, [{ t: 'rules', ap: 1, morale: 2, night: 3, weather: 1 }]);
  assert.deepEqual(both.rules, { ap: 1, morale: 2, night: 3, weather: 1 }, 'flag: fog rides along with the time and the other rules');
  const late = createWorld(3); step(late, []); step(late, [{ t: 'rules', weather: 1 }]);
  assert.equal(late.rules, undefined, 'flag: only at step 0');
});

group('fog', () => {
  const cap = CARD.fog * SUB;
  for (const kind of [UK_INFANTRY, UK_TANK, UK_OBSERVER]) {
    const name = UNIT_KINDS[kind].name;
    assert.deepEqual([seen(FOG, kind, cap), seen(FOG, kind, cap + 1)], [true, false], `fog: a ${name} sees 3 cells and no further`);
    assert(seen(null, kind, cap + SUB), `fog: fixture — on a clear day the ${name} sees 4 cells`);
    assert.equal(sight56(UNIT_KINDS[kind].sight, FOG56), cap, `fog: sight56 caps the ${name} at 3 cells`);
  }
  assert.deepEqual([sight56(2 * SUB, FOG56), sight56(5 * SUB, 0), sight56(5 * SUB, FOG56)], [2 * SUB, 5 * SUB, cap], 'fog: a shorter sight stays, clear changes nothing');
  // 夜裡起霧：取小的那個。步兵夜裡看 2.31 格（照亮的地方照白天看），霧 3 格
  const night = { night: 1, weather: 1 }, k = Math.round(2.8 * SUB), far = Math.round(3.5 * SUB);
  assert.deepEqual([seen(night, UK_INFANTRY, k), seen(night, UK_INFANTRY, k, true)], [false, true], 'fog: at night 2.8 cells are dark, a flare lights them within the fog');
  assert.deepEqual([seen(night, UK_INFANTRY, far, true), seen({ night: 1 }, UK_INFANTRY, far, true)], [false, true], 'fog: a flare 3.5 cells away is lost in the fog (seen without it)');
  const t = Math.round(3.2 * SUB);   // 坦克夜裡看 3.3 格
  assert.deepEqual([seen({ night: 1 }, UK_TANK, t), seen(night, UK_TANK, t)], [true, false], 'fog: the tank\'s night sight past 3 cells is cut by the fog');
});

group('air', () => {
  // 一片空地（同 tests/air93.mjs 的 field）：只送 air，開局在兩角放指揮部；我方一輛坦克看著 (5,5)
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
  for (const kind of [RECON93, STRIKE93]) {
    const clear = field(null); step(clear, [{ t: 'air', side: ME, kind, x: 5, z: 5 }]);
    assert(clear.sky?.planes.length === 1 && clear.eco.supply[ME] < 500, `air: fixture — on a clear day the ${kind === RECON93 ? 'recon plane' : 'dive bomber'} comes`);
    const fog = field(FOG), h = hashWorld(fog), c = structuredClone(fog);
    step(fog, [{ t: 'air', side: ME, kind, x: 5, z: 5 }]); step(c, []);
    assert(!fog.sky && fog.eco.supply[ME] === 500, `air: in fog no ${kind === RECON93 ? 'recon plane' : 'dive bomber'} takes off`);
    assert.equal(hashWorld(fog), hashWorld(c), `air: and the order changes nothing at all (${h})`);
    assert.equal(why93(fog, ME, kind), NO_FLY56, 'air: the air key says 霧裡不飛');
    assert.equal(why93(field(RAIN), ME, kind), '', 'air: rain does not ground the planes');
  }
  assert.equal(NO_FLY56, '霧裡不飛', 'air: the words');
});

group('rain', () => {
  const tank = UNIT_KINDS[UK_TANK].sight, inf = UNIT_KINDS[UK_INFANTRY].sight;
  assert.deepEqual([sight56(tank, RAIN56), sight56(inf, RAIN56)], [Math.floor((tank * CARD.rain) / 100), Math.floor((inf * CARD.rain) / 100)], 'rain: sight is 80%');
  assert.equal(sight56(tank, RAIN56), 8 * SUB, 'rain: a tank sees 8 cells instead of 10');
  const r = sight56(tank, RAIN56);
  assert.deepEqual([seen(RAIN, UK_TANK, r), seen(RAIN, UK_TANK, r + 1), seen(null, UK_TANK, r + 1)], [true, false, true], 'rain: the tank sees 8 cells and no further (further when clear)');
  const i = sight56(inf, RAIN56);
  assert.deepEqual([seen(RAIN, UK_INFANTRY, i), seen(RAIN, UK_INFANTRY, i + 1)], [true, false], 'rain: infantry see 80% of 7 cells');
  // 黃昏下雨：兩個都過才看得到
  const mid = START27 + FADE27 / 2, dusk = sight27(tank, 50);
  assert(dusk < r, 'rain: fixture — half-dark dusk is shorter than rain');
  assert.deepEqual([seen({ night: 2, weather: 2 }, UK_TANK, dusk, false, mid), seen({ night: 2, weather: 2 }, UK_TANK, dusk + 1, false, mid), seen({ night: 2, weather: 2 }, UK_TANK, r + 1, false, 0)], [true, false, false], 'rain: at dusk the shorter of the two holds');
  // 地形速度
  const pct = (weather, ter, occ = 0, crater = 0) => { const w = createWorld(5); if (weather) step(w, [{ t: 'rules', weather }]); const c = 5 * w.n + 5; w.ter[c] = ter; w.occ[c] = occ; w.crater[c] = crater; return speedPct(w, 5, 5); };
  const T = [[TER_GRASS], [TER_FIELD], [TER_MUD], [TER_ROAD], [TER_GRASS, 1], [TER_GRASS, 0, 1], [TER_ROAD, 0, 1]];
  assert.deepEqual(T.map(t => pct(0, ...t)), [85, 70, 40, 100, 45, 65, 65], 'rain: fixture — the clear speeds');
  assert.deepEqual(T.map(t => pct(2, ...t)), [63, 52, 30, 100, 45, 48, 65], 'rain: grass, field, mud and off-road craters slow to 75%; road and rubble do not');
  assert.deepEqual(T.map(t => pct(1, ...t)), [85, 70, 40, 100, 45, 65, 65], 'rain: fog changes no speeds');
  // 走路：同一段草地，雨裡慢；路上一樣
  const walk = (weather, ter) => {
    const { w, a } = lab(weather ? { weather } : null, UK_TANK); w.ter.fill(ter); w.crater.fill(0); w.vegetation = undefined;
    a.cooldown = 1e9; step(w, [{ t: 'move', side: ME, ids: [a.id], x: 12, z: 16 }]);
    while (cellOf(a.x) !== 12 && w.tick < 4000) step(w, []);
    return w.tick;
  };
  const [g0, g2, r0, r2] = [walk(0, TER_GRASS), walk(2, TER_GRASS), walk(0, TER_ROAD), walk(2, TER_ROAD)];
  assert(g2 * 100 >= g0 * 125 && g2 * 100 <= g0 * 140, `rain: the same grass takes about a third longer (${g0} → ${g2} ticks)`);
  assert.equal(r2, r0, `rain: the road takes as long (${r0})`);
  // 尋路：田裡一條直線 vs. 路繞一圈——晴天穿田、雨天走路
  const roads = weather => {
    const w = createWorld(5); if (weather) step(w, [{ t: 'rules', weather }]);
    w.blds = []; w.occ.fill(0); w.crater.fill(0); w.vegetation = undefined; w.ter.fill(TER_FIELD);
    for (let z = 6; z <= 10; z++) { w.ter[z * w.n + 2] = TER_ROAD; w.ter[z * w.n + 12] = TER_ROAD; }
    for (let x = 2; x <= 12; x++) w.ter[6 * w.n + x] = TER_ROAD;
    const p = findPath(w, 2, 10, 12, 10);
    return { len: p.length, road: p.filter(i => w.ter[i] === TER_ROAD).length };
  };
  const c = roads(0), wet = roads(2);
  assert(c.road < c.len / 2 && wet.road === wet.len, `rain: the path cuts across the field when clear (${c.road}/${c.len} road) and keeps to the road in rain (${wet.road}/${wet.len})`);
});

group('save', () => {
  for (const weather of [1, 2]) {
    const w = createWorld(3); step(w, [{ t: 'map', id: 1 }, { t: 'rules', night: 1, weather }, ECO1014, ...AI]);
    for (let i = 0; i < 1500; i++) step(w, []);
    const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
    assert(back && hashWorld(back) === hashWorld(w), `save: a ${weather === 1 ? 'fog' : 'rain'} save reads back to the same hash`);
    for (let i = 0; i < 400; i++) { step(w, []); step(back, []); }
    assert.equal(hashWorld(back), hashWorld(w), 'save: and runs on the same');
  }
  const w = createWorld(3); step(w, [{ t: 'rules', weather: 2 }]);
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  assert(bad(o => { o.rules.weather = 1; }), 'save: fog reads');
  assert(bad(o => { o.rules.weather = 5; }) === null && bad(o => { o.rules.weather = '2'; }) === null && bad(o => { o.rules.weather = 0; }) === null, 'save: weather is only 1–4');
});

group('ai', () => {
  // 電腦不改：霧、雨裡照樣找得到、打得起來（量打得完在卡面）
  for (const weather of [1, 2]) {
    const w = createWorld(1); step(w, [{ t: 'map', id: 1 }, { t: 'rules', weather }, ECO1014, ...AI]);
    let fired = 0, air = 0;
    while (w.tick < 4000 && w.winner < 0) { step(w, []); fired += w.events.filter(e => e.e === 'fire').length; air += w.sky?.planes.length ?? 0; }
    assert(fired > 20, `ai: the fifth AIs still find each other and fight in ${weather === 1 ? 'fog' : 'rain'} (${fired} shots)`);
    assert.equal(air, 0, 'ai: and call no planes');
  }
});

group('page', () => {
  assert.deepEqual(['1', '2', '3', null, 1, 2, true, 'fog', 0].map(wx56), [1, 2, 0, 0, 1, 2, 0, 0, 0], 'page: weather=1, 2 from the address, the store and the keys');
  assert.deepEqual(withWeather56({ t: 'rules', night: 2 }, 1, true), { t: 'rules', night: 2, weather: 1 }, 'page: fog rides on the other rules');
  assert.deepEqual(withWeather56(undefined, 2, true), { t: 'rules', weather: 2 }, 'page: rain alone makes a rules command');
  assert.deepEqual([withWeather56(undefined, 1, false), withWeather56(undefined, 0, true)], [undefined, undefined], 'page: valve off or clear sends nothing');
  assert.deepEqual([wxSummary56(1), wxSummary56(2), wxSummary56(0)], [' · 霧', ' · 雨', ''], 'page: the summary');
  assert.equal(FOG_SUB56, `只看 ${CARD.fog} 格`, 'page: the fog key subtitle');
  assert(FOG_NOTE56.includes(`${CARD.fog} 格`) && FOG_NOTE56.includes('飛機不飛') && RAIN_NOTE56.includes(`${CARD.mud}%`) && RAIN_NOTE56.includes(`${CARD.rain}%`), 'page: the notes give the card numbers');
  const note = (rules, t) => { const w = createWorld(1); step(w, [{ t: 'rules', ...rules }]); w.tick = t; return [note56(w), hint50(w)]; };
  const S = CARD.note * TICK_HZ;
  assert.equal(NOTE_TICKS56, S, 'page: 10 seconds');
  assert.deepEqual([note(FOG, 0), note(RAIN, S - 1), note(FOG, S)], [[FOG_NOTE56, FOG_NOTE56], [RAIN_NOTE56, RAIN_NOTE56], [undefined, undefined]], 'page: the hint line says fog or rain for 10 seconds');
  assert.deepEqual([note({ night: 2, weather: 1 }, 0), note({ night: 2, weather: 1 }, S), note({ night: 2, weather: 1 }, 2 * S)], [[undefined, DUSK_NOTE27], [FOG_NOTE56, FOG_NOTE56], [undefined, undefined]], 'page: with a time of day it waits for the time note, then says the weather');
  const w0 = createWorld(1); step(w0, [{ t: 'rules', night: 2, weather: 1 }]);
  assert.equal(note26(w0), DUSK_NOTE27, 'page: fixture — the time note first');
  // 設定頁：「天候」三顆（晴／霧／雨）
  const base = { kind: 'start', map: 'rye', mode: 'battle', ai: 2, maps: ['rye'], modes: ['battle'], aiOn: true, rye: true, tutorial: false, audio: false, resume: false, page: 'setup' };
  const row = s => menuLayout({ ...base, setup: { force: 2, supply: 2, seed: 1944, ...s } }).rows.find(r => r.id === 'sm-wx')?.items.map(i => `${i.id}:${i.pressed}`).join();
  assert.equal(row({ weather: 1 }), 'sm-clear:false,sm-fog:true,sm-rain:false', 'page: the 天候 row has three keys, 霧 pressed');
  assert.equal(row({ weather: 0 }), 'sm-clear:true,sm-fog:false,sm-rain:false', 'page: 晴 pressed by default');
  assert.equal(row({}), undefined, 'page: valve off has no row');
  const sum = menuLayout({ ...base, page: undefined, setup: { force: 2, supply: 2, seed: 1944, night: 2, dusk: true, weather: 2 } }).rows.find(r => r.id === 'sm-setups')?.items[0].sub;
  assert(sum?.endsWith(' · 黃昏 · 雨'), `page: the setup line ends with the time and the weather (${sum})`);
  const mem = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  const store = mem(), sk = initSkirmish(restoreSetup(new URLSearchParams('weather=1'), store), true);
  assert(sk.canWeather && sk.weather === 1, 'page: ?weather=1 opens on fog');
  assert.equal(sk.start(createWorld(5))?.weather, 1, 'page: the new game carries weather=1');
  sk.set({ weather: 2 }); assert.equal(sk.start(createWorld(5))?.weather, 2, 'page: 雨 carries weather=2');
  sk.set({ night: 3 }); assert.deepEqual(sk.start(createWorld(5)), { t: 'rules', night: 3, weather: 2 }, 'page: with a time of day both ride');
  sk.set({ force: 3 });
  assert.equal(loadSetup(store)?.weather, 2, `page: rain is remembered (${store.m.get(SETUP_KEY)})`);
  assert.equal(restoreSetup(new URLSearchParams(''), store).get('weather'), '2', 'page: and restored into the address');
  sk.set({ weather: 0 }); assert.equal(loadSetup(store)?.weather, undefined, 'page: 晴 forgets it');
  const off = initSkirmish(restoreSetup(new URLSearchParams('noR056=1&weather=1'), mem()), true);
  assert(!off.canWeather && off.weather === 0 && off.start(createWorld(5))?.weather === undefined, 'page: valve off ignores weather=1');
  // 閥關著的那一頁不洗掉本機記著的霧（照 R1026 的規矩）
  const kept = mem(); saveSetup(kept, { v: 1, map: 'rye', mode: 'battle', ai: 2, force: 2, supply: 2, seed: 7, weather: 1 });
  const k2 = initSkirmish(restoreSetup(new URLSearchParams('noR056=1'), kept), true);
  assert.equal(k2.weather, 0, 'page: valve off shows clear');
  k2.start(createWorld(7)); k2.set({ force: 1 });
  assert.equal(loadSetup(kept)?.weather, 1, `page: valve off keeps the remembered fog (${kept.m.get(SETUP_KEY)})`);
  const ad = initSkirmish(restoreSetup(new URLSearchParams(''), mem()), true), dw = createWorld(4); step(dw, [{ t: 'rules', weather: 2 }]);
  ad.adopt(dw); assert.equal(ad.weather, 2, 'page: a loaded rain game sets 雨');
});

group('look', () => {
  const scene = new THREE.Scene(), v = new Weather56View(scene), w = rules => { const x = createWorld(1); if (rules) step(x, [{ t: 'rules', ...rules }]); return x; };
  v.paint(w(null));
  assert(scene.fog === null && v.wx === 0, 'look: a clear game has no haze');
  v.paint(w(FOG));
  assert(scene.fog === v.fog && v.wx === 1 && v.fog.near === 0 && v.fog.far === WX_LOOK56[1].far && v.fog.color.getHex() === WX_LOOK56[1].color, 'look: fog puts the fog colour in the scene');
  const rain = w(RAIN); v.paint(rain);
  assert(scene.fog === v.fog && v.wx === 2 && v.fog.far === WX_LOOK56[2].far && v.fog.color.getHex() === WX_LOOK56[2].color, 'look: rain too');
  const s = (far, d = 60) => { const t = Math.min(1, d / far); return t * t * (3 - 2 * t); };
  assert(s(WX_LOOK56[1].far) > 0.4 && s(WX_LOOK56[2].far) < 0.3 && s(WX_LOOK56[2].far) > 0.2, `look: mid-screen fog is ${s(WX_LOOK56[1].far).toFixed(2)}, rain ${s(WX_LOOK56[2].far).toFixed(2)} — fog thicker`);
  v.paint(w({ night: 1, weather: 1 }));
  assert.equal(v.fog.color.getHex(), NIGHT_LOOK26.bg, 'look: fog at night is the night colour');
  const dusk = w({ night: 2, weather: 1 }); dusk.tick = START27 + FADE27 / 2; v.paint(dusk);
  const c = v.fog.color.getHex();
  assert(c !== NIGHT_LOOK26.bg && c !== WX_LOOK56[1].color, 'look: half way through dusk it is in between');
  v.paint(w(null));
  assert(scene.fog === null && v.wx === 0, 'look: a clear game takes it away again');
  const other = new THREE.FogExp2(0x123456), fresh = new Weather56View(scene); scene.fog = other; fresh.paint(w(null));
  assert.equal(scene.fog, other, 'look: and leaves someone else\'s fog alone');
});

group('wiring', () => {
  const lines = f => src(f).split('\n').length - 1;
  assert.deepEqual([lines('src/main.ts'), lines('src/render/battle.ts')], [670, 1194], 'wiring: neither hub grew (main.ts 670, battle.ts 1194)');
  assert(src('src/valves.ts').includes("get r056() { return on('056'); },"), 'wiring: the valve exists');
  const step = src('src/sim/step.ts');
  assert(step.includes('const wx = weather56(w);') && step.includes('if (wx && dist(u.x, u.z, x, z) > sight56(UNIT_KINDS[u.kind].sight + highSight(w, u.x, u.z, x, z), wx, w.tick)) continue;'), 'wiring: spotted() caps sight by the weather');
  const world = src('src/sim/world.ts');
  assert(world.includes('if (w.rules?.weather === 2 && w.ter[i] !== TER_ROAD && !w.occ[i]) p = Math.floor((p * RAIN_MUD56) / 100);'), 'wiring: speedPct slows off-road in rain');
  assert(world.includes('if (w.rules?.weather) f.int(0x5758).int(w.rules.weather);'), 'wiring: the hash folds the weather');
  assert(src('src/sim/air93.ts').includes('if (fog56(w)) return;'), 'wiring: call93 grounds planes in fog');
  assert(src('src/sim/worldCodec.ts').includes('if (!ok56(r)) return null;'), 'wiring: saves check the weather');
  assert(src('src/ui/air93.ts').includes('if (fog56(w)) return NO_FLY56;'), 'wiring: the air key says why');
  assert(src('src/ui/tech50.ts').includes('?? note26(w) ?? note56(w);'), 'wiring: the hint line ends with the weather note');
  assert(src('src/ui/skirmish.ts').includes('const out = withWeather56(withNight26(cmd, night, canNight), weather, canWeather);'), 'wiring: the new game carries weather');
  const menu = src('src/ui/startMenu.ts');
  assert(menu.includes('...(sk.canWeather ? { weather: sk.weather } : {})'), 'wiring: the setup page gets the 天候 row when the valve is on');
  assert(menu.includes("sk.set({ weather: id === 'sm-fog' ? 1 : id === 'sm-rain' ? 2 : 0 })"), 'wiring: the three keys set the weather');
  assert(src('src/render/battle.ts').includes('this.nt26.paint(w); this.wx56.paint(w);'), 'wiring: the haze is painted every frame');
  assert(src('src/main.ts').includes('weather: () => ({ rules: w.rules?.weather ?? 0, wx: view.wx56.wx'), 'wiring: the test hook');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full056 = /(^|&)noR056=/.test(full1027) ? full1027 : `${full1027 ? full1027 + '&' : ''}noR056=1`;") && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /const url87 = [^\n]*full1036/.test(cdp), 'wiring: the cdp valve chain adds noR056=1');
  assert(fog56({ rules: { weather: 1 } }) && !fog56({ rules: { weather: 2 } }) && !fog56({}), 'wiring: fog56');
});

console.log(`weather056: ${groups} groups ok`);
