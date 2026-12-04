// R1027 黃昏與拂曉（卡面 docs/tasks/R1027-黃昏與拂曉.md）：驗收 1–5 的模擬部分、頁面的純函式、畫面（three 的場景，不用顯示卡）與接線。
// 頁面在 tests/dusk1027-browser.mjs，負面守衛在 tests/dusk1027-negative.mjs。
// 用法：node tests/dusk1027.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createWorld, hashWorld, center, cellOf, ORD_IDLE, ORD_FIRE_AT, UNIT_KINDS, UK_HOWITZER, UK_MORTAR, UK_TANK, UK_INFANTRY, SUB, TICK_HZ, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step, spotted } from '../src/sim/step.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { light27, left27, START27, FADE27, AI_LIGHT27, DUSK27, DAWN27 } from '../src/sim/dusk1027.ts';
import { SIGHT26, SIGHT_MIN26, FLASH26, SHELL_FLARE26, sight26, sight27, aiFlare26 } from '../src/sim/night1026.ts';
import { time27, clock27, note27, DUSK_NOTE27, DAWN_NOTE27, NOTE_TICKS27, DUSK_SUB27, DAWN_SUB27 } from '../src/ui/dusk1027.ts';
import { note26, nightSummary26, withNight26 } from '../src/ui/night1026.ts';
import { restoreSetup, initSkirmish, loadSetup, saveSetup, SETUP_KEY } from '../src/ui/skirmish.ts';
import { menuLayout } from '../src/ui/startMenu.ts';
import { Night26View, NIGHT_LOOK26 } from '../src/render/night1026.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const CARD = { start: 3, fade: 2, ai: 50, note: 10 };
// 沒有 night 的局：R1023 頭（00dc008）量的雜湊（tests/night1026.mjs 同一組）；夜晚（night＝1）的局：R1026 頭（4dc44d6）量的雜湊
const PINS = {
  rye: '2dcd2c07 cbef74e6 e7b778db f70685f1 c86d49a4 d58341dc ec687b01 3f5ce14c ec25de91 73c01012 f91bda29 c79ffba1 148f949a',
  night: 'b2eb30cc cfbd410a 824fd9c5 5cd17d73 5bb63021 58f5d11c de5c6098 f748d291 cc46b475 c924d428 a9f50985 611ba74d dd2bfd01 af79afd2 0669d98d bb617f4e',
  night64: 'e760adb7 caf88c34 2763daef c1e66608 3887f3ec',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const AI = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
// 實驗場（同 tests/night1026.mjs）：空地圖，只留我方 a 號（kind）與敵方 b 號，都不開火；night＝0 白天、1 夜晚、2 黃昏、3 拂曉
function lab(night, kind = UK_INFANTRY, seed = 7) {
  const w = createWorld(seed);
  step(w, night ? [{ t: 'rules', night }] : []);
  const a = w.units.find(u => u.alive && u.side === ME && u.kind === kind) ?? w.units.find(u => u.alive && u.side === ME), b = w.units.find(u => u.alive && u.side === FOE);
  for (const u of w.units) { if (u !== a && u !== b) { u.alive = false; u.hp = 0; } u.cooldown = 1e9; }
  a.kind = kind; put(a, center(4), center(16)); put(b, center(4), center(16));
  w.blds.length = 0; w.occ?.fill?.(0);
  w.events = [];
  return { w, a, b };
}
const away = (w, b, cells) => { put(b, center(4) + cells * SUB, center(16)); };
const END = (CARD.start + CARD.fade) * 60 * TICK_HZ;   // 轉完的那一步
const MID = (CARD.start * 60 + (CARD.fade * 60) / 2) * TICK_HZ;   // 轉到一半

group('same', () => {
  const r = createWorld(22); step(r, [{ t: 'map', id: 1 }, ECO1014, ...AI]);
  assert.equal(run(r, 4000, 250), PINS.rye, 'same: a Rye AI duel without night hashes as before');
  const n = createWorld(22); step(n, [{ t: 'map', id: 1 }, { t: 'rules', night: 1 }, ECO1014, ...AI]);
  assert.equal(run(n, 4000, 250), PINS.night, 'same: a Rye night duel (night=1) hashes as at R1026');
  const m = createWorld(2); step(m, [{ t: 'map', id: 2 }, { t: 'rules', ap: 1, morale: 2, night: 1 }, ECO1014, ...AI]);
  assert.equal(run(m, 6000, 1000), PINS.night64, 'same: a 64 night duel with the realism rules hashes as at R1026');
});

group('flag', () => {
  for (const night of [2, 3]) {
    assert(isCommand({ t: 'rules', night }), `flag: the net check takes night ${night}`);
    const w = createWorld(3); step(w, [{ t: 'rules', night }]);
    assert.deepEqual(w.rules, { night }, `flag: rules night=${night} sets w.rules.night`);
  }
  for (const bad of [5, '2', '3', -1, 2.5]) {   // R1028 起 4 是日夜輪替
  const v = createWorld(3); step(v, [{ t: 'rules', night: bad }]); assert.equal(v.rules?.night, undefined, `flag: night ${JSON.stringify(bad)} is not a time of day`); }
  const h = [1, 2, 3].map(night => { const w = createWorld(3); step(w, [{ t: 'rules', night }]); return hashWorld(w); });
  assert(h[0] !== h[1] && h[1] !== h[2] && h[0] !== h[2], `flag: night, dusk and dawn hash apart (${h})`);
  const both = createWorld(3); step(both, [{ t: 'rules', ap: 1, morale: 2, night: 3 }]);
  assert.deepEqual(both.rules, { ap: 1, morale: 2, night: 3 }, 'flag: dawn rides along with the other rules');
});

group('light', () => {
  assert.deepEqual([START27, FADE27, AI_LIGHT27, DUSK27, DAWN27], [CARD.start * 60 * TICK_HZ, CARD.fade * 60 * TICK_HZ, CARD.ai, 2, 3], 'light: the card numbers');
  const at = (night, ticks) => ticks.map(t => { const w = createWorld(1); if (night) step(w, [{ t: 'rules', night }]); w.tick = t; return light27(w); });
  const T = [0, START27, START27 + 1, START27 + FADE27 / 100, MID, END - 1, END, END * 3];
  assert.deepEqual(at(2, T), [100, 100, 100, 99, 50, 1, 0, 0], 'light: dusk stays light for 3 minutes, then darkens one step every 1.2 s to 0 at 5 minutes');
  assert.deepEqual(at(3, T), [0, 0, 0, 1, 50, 99, 100, 100], 'light: dawn is the other way round');
  assert.deepEqual(at(1, T), T.map(() => 0), 'light: night is dark all game');
  assert.deepEqual(at(0, T), T.map(() => 100), 'light: no night is day all game');
  const prev = { 2: 101, 3: -1 };
  for (let t = 0; t <= END + 30; t += 7) for (const night of [2, 3]) { const [l] = at(night, [t]); assert(night === 2 ? l <= prev[2] : l >= prev[3], `light: ${night === 2 ? 'dusk only darkens' : 'dawn only brightens'} (${t})`); prev[night] = l; }
  const left = (night, t) => { const w = createWorld(1); step(w, [{ t: 'rules', night }]); w.tick = t; return left27(w); };
  assert.deepEqual([left(2, 0), left(2, START27), left(3, END - 1), left(2, END)], [{ phase: 'wait', ticks: START27 }, { phase: 'fade', ticks: FADE27 }, { phase: 'fade', ticks: 1 }, { phase: 'done', ticks: 0 }], 'light: the countdown');
  assert.equal(left(1, 0), null, 'light: night has no countdown');
});

group('sight', () => {
  for (const kind of [UK_INFANTRY, UK_TANK, UK_HOWITZER]) {
    const r = UNIT_KINDS[kind].sight;
    assert.equal(sight27(r, 0), sight26(r, true), 'sight: light 0 is R1026\'s night');
    assert.equal(sight27(r, 100), r, 'sight: light 100 is day');
    assert.equal(sight27(r, 50), Math.min(r, Math.max(2 * SUB, Math.floor((r * (SIGHT26 * 100 + (100 - SIGHT26) * 50)) / 10000))), `sight: half light is ${SIGHT26}% + half of the rest (${UNIT_KINDS[kind].name})`);
    let last = 0;
    for (let l = 0; l <= 100; l++) { const s = sight27(r, l); assert(s >= last && s >= Math.min(r, SIGHT_MIN26) && s <= r, `sight: grows with light, at least 2 cells, never past day (${l}: ${s})`); last = s; }
  }
  assert.deepEqual([1, 10, 20].map(l => sight27(3 * SUB, l)), [2 * SUB, 2 * SUB, 2 * SUB], 'sight: grows with light, at least 2 cells — a 3-cell sight keeps 2 cells in the dusk');   // 現有兵種白天都看 6 格以上，碰不到這一條
  const r = UNIT_KINDS[UK_TANK].sight, far = Math.floor(r / SUB) - 1, half = Math.floor(sight27(r, 50) / SUB) - 1;
  assert(half < far && half * SUB > sight26(r, true), 'sight: fixture — half light reaches past the night range and short of day');
  const seen = (night, tick, cells) => { const { w, b } = lab(night, UK_TANK); w.tick = tick; away(w, b, cells); return spotted(w, ME, b.x, b.z); };
  assert.deepEqual([seen(2, 0, far), seen(2, MID, far), seen(2, MID, half), seen(2, END, half), seen(2, END * 2, far)], [true, false, true, false, false], `sight: at dusk ${far} cells are seen while it is light, ${half} at half light, neither once dark`);
  assert.deepEqual([seen(3, 0, half), seen(3, MID, half), seen(3, MID, far), seen(3, END, far)], [false, true, false, true], 'sight: at dawn it opens up the other way');
  // 半暗的時候照明彈照樣照白天看
  const { w, b } = lab(2, UK_TANK); w.tick = MID; away(w, b, far);
  w.flares = [{ id: 99, side: FOE, x: b.x, z: b.z, until: w.tick + 10 }];
  assert(spotted(w, ME, b.x, b.z), 'sight: a flare lights the dusk too');
});

group('flash', () => {
  const fire = (night, tick) => {
    const { w, a, b } = lab(night, UK_TANK); w.tick = tick;
    away(w, b, 5); a.cooldown = 0;
    step(w, [{ t: 'attack', side: ME, ids: [a.id], target: b.id }]);
    for (let i = 0; i < 200 && !w.events.some(e => e.e === 'fire' && e.unit === a.id); i++) step(w, []);
    assert(w.events.some(e => e.e === 'fire' && e.unit === a.id), 'flash: fixture — the tank fires');
    return a.fl !== undefined;
  };
  assert.deepEqual([fire(2, 0), fire(2, MID), fire(2, END), fire(3, 0), fire(3, MID), fire(3, END)], [false, true, true, true, true, false], 'flash: firing marks the cell only once it is getting dark (dusk) or until it is fully light (dawn)');
});

group('flare', () => {
  // 黃昏、拂曉的局：照明彈一直能打（天亮著打了也白打）
  for (const [night, tick] of [[2, 0], [3, END]]) {
    const { w, a } = lab(night, UK_HOWITZER); w.tick = tick;
    const k = UNIT_KINDS[UK_HOWITZER], cells = Math.floor((k.minRange + k.range) / 2 / SUB);
    step(w, [{ t: 'fireAt', side: ME, ids: [a.id], x: cellOf(a.x) + cells, z: cellOf(a.z), ammo: 'flare' }]);
    assert(a.order === ORD_FIRE_AT && a.fireAmmo === SHELL_FLARE26, `flare: a ${night === 2 ? 'dusk' : 'dawn'} game takes flare orders in daylight`);
    a.cooldown = 0;
    for (let i = 0; i < 400 && !w.flares?.length; i++) step(w, []);
    assert.equal(w.flares?.length, 1, 'flare: and the flare lands and burns');
  }
});

group('ai', () => {
  // 想的規則：亮度到 50（含）以下才打
  const at = (night, tick) => { const w = createWorld(1); step(w, [{ t: 'map', id: 1 }, { t: 'rules', night }, ECO1014]); w.tick = tick; return aiFlare26(w, FOE) !== null; };
  const just = START27 + Math.ceil((FADE27 * (100 - CARD.ai)) / 100), before = just - FADE27 / 100;   // 黃昏亮度剛到 50、還是 51 的那一步
  assert.deepEqual([at(2, 0), at(2, before), at(2, just), at(2, END)], [false, false, true, true], `ai: at dusk the fifth AI fires flares from light ${CARD.ai} on`);
  assert.deepEqual([at(3, 0), at(3, just), at(3, just + FADE27 / 100), at(3, END)], [true, true, false, false], `ai: at dawn it stops above light ${CARD.ai}`);
  // 電腦對打：每一道照明彈命令下的那一步亮度都 ≤ 50
  let orders = 0;
  for (const [map, night, seed, end] of [[2, 2, 3, 6000], [2, 3, 1, 5500]]) {
    const w = createWorld(seed); step(w, [{ t: 'map', id: map }, { t: 'rules', night }, ECO1014, ...AI]);
    while (w.tick < end && w.winner < 0) {
      const L = light27(w), before = new Set(w.units.filter(u => u.order === ORD_FIRE_AT && u.fireAmmo === SHELL_FLARE26).map(u => u.id));
      step(w, []);
      for (const u of w.units) if (u.order === ORD_FIRE_AT && u.fireAmmo === SHELL_FLARE26 && !before.has(u.id)) { orders++; assert(L <= CARD.ai, `ai: no flare order above light ${CARD.ai} (map ${map}, ${night === 2 ? 'dusk' : 'dawn'}, tick ${w.tick - 1}, light ${L})`); }
    }
  }
  assert(orders >= 3, `ai: fixture — the AIs did fire flares (${orders})`);
  console.log(`  (${orders} AI flare orders in a dusk and a dawn game, all at light ≤ ${CARD.ai})`);
});

group('save', () => {
  const w = createWorld(3); step(w, [{ t: 'map', id: 1 }, { t: 'rules', night: 3 }, ECO1014, ...AI]);
  while (!(w.flares?.length && w.units.some(u => u.fl)) && w.tick < 4000) step(w, []);
  assert(w.flares?.length && w.units.some(u => u.fl), 'save: fixture — at dawn a flare burns and someone has just fired');
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
  assert(back && hashWorld(back) === hashWorld(w), 'save: a dawn save reads back to the same hash');
  for (let i = 0; i < 400; i++) { step(w, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(w), 'save: and runs on the same');
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  assert(bad(o => { o.rules.night = 2; }), 'save: dusk reads');
  assert(bad(o => { o.rules.night = 5; }) === null && bad(o => { o.rules.night = '3'; }) === null, 'save: night is only 1–3');   // R1028 起 4 是日夜輪替
});

group('page', () => {
  assert.deepEqual([time27('1', false), time27('2', false), time27('3', false), time27('2', true), time27('3', true), time27('4', true), time27(null, true), time27(1, false), time27(2, true), time27(true, true)], [1, 0, 0, 2, 3, 0, 0, 1, 2, 1], 'page: night=2, 3 count only where the page has 黃昏, 拂曉');
  const clock = (night, t) => { const w = createWorld(1); if (night) step(w, [{ t: 'rules', night }]); w.tick = t; return clock27(w); };
  assert.deepEqual([clock(2, 0), clock(2, START27 - 1), clock(2, START27), clock(2, END - 21), clock(2, END)], ['天黑還有 3:00', '天黑還有 0:01', '全黑還有 2:00', '全黑還有 0:02', '夜'], 'page: the dusk countdown');
  assert.deepEqual([clock(3, 0), clock(3, START27), clock(3, END)], ['天亮還有 3:00', '全亮還有 2:00', '白天'], 'page: the dawn countdown');
  assert.deepEqual([clock(1, 0), clock(0, 0)], [undefined, undefined], 'page: night and day have no countdown');
  assert.deepEqual([nightSummary26(2), nightSummary26(3), nightSummary26(1), nightSummary26(0)], [' · 黃昏', ' · 拂曉', ' · 夜晚', ''], 'page: the summary');
  assert.deepEqual(withNight26({ t: 'rules', ap: 1 }, 3, true), { t: 'rules', ap: 1, night: 3 }, 'page: dawn rides on the other rules');
  assert(DUSK_NOTE27.includes(`${CARD.start} 分鐘`) && DUSK_NOTE27.includes(`${CARD.fade} 分鐘`) && DUSK_NOTE27.includes(`${SIGHT26}%`) && DAWN_NOTE27.includes(`${CARD.start} 分鐘`), 'page: the notes give the card numbers');
  assert(DUSK_SUB27 === `${CARD.start} 分後天黑` && DAWN_SUB27 === `${CARD.start} 分後天亮`, 'page: the key subtitles');
  const note = (night, t) => { const w = createWorld(1); step(w, [{ t: 'rules', night }]); w.tick = t; return [note26(w), note27(w)]; };
  assert.deepEqual([note(2, 0), note(3, 0)], [[DUSK_NOTE27, DUSK_NOTE27], [DAWN_NOTE27, DAWN_NOTE27]], 'page: the hint line says how dusk and dawn go');
  assert.deepEqual(note(2, CARD.note * TICK_HZ), [undefined, undefined], 'page: and goes after 10 seconds');
  assert.equal(NOTE_TICKS27, CARD.note * TICK_HZ, 'page: 10 seconds');
  // 設定頁：「時間」四顆（白天／黃昏／拂曉／夜晚）
  const base = { kind: 'start', map: 'rye', mode: 'battle', ai: 2, maps: ['rye'], modes: ['battle'], aiOn: true, rye: true, tutorial: false, audio: false, resume: false, page: 'setup' };
  const row = s => menuLayout({ ...base, setup: { force: 2, supply: 2, seed: 1944, ...s } }).rows.find(r => r.id === 'sm-times')?.items.map(i => `${i.id}:${i.pressed}`).join();
  assert.equal(row({ night: 2, dusk: true }), 'sm-day:false,sm-dusk:true,sm-dawn:false,sm-night:false', 'page: the 時間 row has four keys, 黃昏 pressed');
  assert.equal(row({ night: 3, dusk: true }), 'sm-day:false,sm-dusk:false,sm-dawn:true,sm-night:false', 'page: 拂曉 pressed');
  assert.equal(row({ night: 0 }), 'sm-day:true,sm-night:false', 'page: valve off keeps two keys');
  const mem = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  const store = mem(), sk = initSkirmish(restoreSetup(new URLSearchParams('night=2'), store), true);
  assert(sk.canDusk && sk.night === 2, 'page: ?night=2 opens on dusk');
  assert.equal(sk.start(createWorld(5))?.night, 2, 'page: the new game carries night=2');
  sk.set({ night: 3 }); assert.equal(sk.start(createWorld(5))?.night, 3, 'page: 拂曉 carries night=3');
  sk.set({ force: 3 });
  assert.equal(loadSetup(store)?.night, 3, `page: dawn is remembered (${store.m.get(SETUP_KEY)})`);
  assert.equal(restoreSetup(new URLSearchParams(''), store).get('night'), '3', 'page: and restored into the address');
  const off = initSkirmish(restoreSetup(new URLSearchParams('noR1027=1&night=2'), mem()), true);
  assert(off.canNight && !off.canDusk && off.night === 0 && off.start(createWorld(5))?.night === undefined, 'page: valve off ignores night=2');
  // 閥關著的那一頁不洗掉本機記著的黃昏（照 R1026 的規矩），在那一頁選了別的才換
  const kept = mem(); saveSetup(kept, { v: 1, map: 'rye', mode: 'battle', ai: 2, force: 2, supply: 2, seed: 7, night: 2 });
  const k2 = initSkirmish(restoreSetup(new URLSearchParams('noR1027=1'), kept), true);
  assert.equal(k2.night, 0, 'page: valve off shows day');
  k2.start(createWorld(7)); k2.set({ force: 1 });
  assert.equal(loadSetup(kept)?.night, 2, `page: valve off keeps the remembered dusk (${kept.m.get(SETUP_KEY)})`);
  k2.set({ night: 0 }); assert.equal(loadSetup(kept)?.night, undefined, 'page: until the player picks another time there (白天)');
  const ad = initSkirmish(restoreSetup(new URLSearchParams(''), mem()), true), dw = createWorld(4); step(dw, [{ t: 'rules', night: 3 }]);
  ad.adopt(dw); assert.equal(ad.night, 3, 'page: a loaded dawn game sets 拂曉');
});

group('look', () => {
  const scene = new THREE.Scene(), hemi = new THREE.HemisphereLight(0xe4ecff, 0x5b5444, 1.35), sun = new THREE.DirectionalLight(0xfff1d6, 2.1);
  scene.background = new THREE.Color(0x3c4a3a); scene.add(hemi, sun, sun.target);
  const v = new Night26View(scene), kids = scene.children.length;
  const dusk = createWorld(1); step(dusk, [{ t: 'rules', night: 2 }]); dusk.tick = 0; v.paint(dusk);
  assert(!v.night && v.dark === 0 && hemi.intensity === 1.35 && sun.intensity === 2.1 && scene.background.getHex() === 0x3c4a3a, 'look: dusk starts as day');
  assert(scene.children.length > kids && v.lights.every(l => l.intensity === 0), 'look: the lights go in at the start, off');
  const added = scene.children.length;
  dusk.tick = MID; v.paint(dusk);
  assert(v.night && v.dark === 50 && hemi.intensity < 1.35 && hemi.intensity > NIGHT_LOOK26.hemi && sun.intensity < 2.1 && sun.intensity > NIGHT_LOOK26.sun, `look: half way it is half dark (${hemi.intensity.toFixed(3)}, ${sun.intensity.toFixed(3)})`);
  const mid = scene.background.getHex();
  assert(mid !== 0x3c4a3a && mid !== NIGHT_LOOK26.bg, 'look: the background is in between');
  dusk.tick = END; v.paint(dusk);
  assert(v.dark === 100 && hemi.intensity === NIGHT_LOOK26.hemi && sun.intensity === NIGHT_LOOK26.sun && sun.color.getHex() === NIGHT_LOOK26.moon && scene.background.getHex() === NIGHT_LOOK26.bg, 'look: when dark it is exactly the night look');
  const dawn = createWorld(1); step(dawn, [{ t: 'rules', night: 3 }]); dawn.tick = 0; v.paint(dawn);
  assert(v.dark === 100 && hemi.intensity === NIGHT_LOOK26.hemi, 'look: dawn starts dark');
  dawn.tick = END; v.paint(dawn);
  assert(!v.night && hemi.intensity === 1.35 && sun.intensity === 2.1 && sun.color.getHex() === 0xfff1d6 && hemi.color.getHex() === 0xe4ecff && scene.background.getHex() === 0x3c4a3a, 'look: when light it is exactly the day look again');
  assert.equal(scene.children.length, added, 'look: nothing is added twice');
  const steps = new Set(); for (let t = START27; t <= END; t += 24) { dusk.tick = t; v.paint(dusk); steps.add(v.dark); }
  assert(steps.size >= 90, `look: the light changes in small steps (${steps.size})`);
});

group('wiring', () => {
  const lines = f => src(f).split('\n').length - 1;
  assert.deepEqual([lines('src/main.ts'), lines('src/render/battle.ts')], [670, 1194], 'wiring: neither hub grew (main.ts 670, battle.ts 1194)');
  const main = src('src/main.ts');
  assert(main.includes('V.r1027 && w.rules?.night ? clock27(w) : undefined'), 'wiring: the HUD gets the countdown');
  assert(src('src/ui/hud.ts').includes("${s.clock ? `　${whole27(s.clock)}` : ''}"), 'wiring: the status line shows it');
  assert(src('src/valves.ts').includes("get r1027() { return on('1027'); },"), 'wiring: the valve exists');
  const menu = src('src/ui/startMenu.ts');
  assert(menu.includes('...(sk.canNight ? { night: sk.night, ...(sk.canDusk ? { dusk: true } : {})'),'wiring: the setup page gets the two keys when the valve is on');
  assert(menu.includes("sk.set({ night: id === 'sm-night' ? 1 : id === 'sm-dusk' ? 2 : id === 'sm-dawn' ? 3 : 0 })"), 'wiring: the four keys set the time');
  const step = src('src/sim/step.ts');
  assert(step.includes('const light = light27(w); let lit') && step.includes('if (light < 100 && dist(u.x, u.z, x, z) > sight27('), 'wiring: spotted() uses the light');
  const n = src('src/sim/night1026.ts');
  assert(n.includes('if (night26(w) && light27(w) < 100) u.fl') && n.includes('if (light27(w) > AI_LIGHT27) return null;'), 'wiring: the flash and the AI look at the light');
  assert(src('src/render/night1026.ts').includes('const dark = 100 - light27(w)'), 'wiring: the look follows the light');
  assert(src('src/ui/night1026.ts').includes('NIGHT_NOTE26 : note27(w))'), 'wiring: the hint line gets the dusk and dawn notes');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1027 = /(^|&)noR1027=/.test(full1026) ? full1026 : `${full1026 ? full1026 + '&' : ''}noR1027=1`;") && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /const url87 = [^\n]*full1036/.test(cdp), 'wiring: the cdp valve chain adds noR1027=1');
});

console.log(`dusk1027: ${groups} groups ok`);
