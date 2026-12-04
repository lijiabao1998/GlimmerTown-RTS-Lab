// R1028 日夜輪替（卡面 docs/tasks/R1028-日夜輪替.md）：驗收 1–5 的模擬部分、頁面的純函式、畫面（three 的場景，不用顯示卡）與接線。
// 頁面在 tests/cycle1028-browser.mjs，負面守衛在 tests/cycle1028-negative.mjs。
// 用法：node tests/cycle1028.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createWorld, hashWorld, center, ORD_IDLE, ORD_FIRE_AT, UK_TANK, SUB, TICK_HZ, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step, spotted } from '../src/sim/step.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { CYCLE28, DAY28, FADE28, NIGHT28, PERIOD28, OFFSET28, light28, phase28 } from '../src/sim/cycle1028.ts';
import { light27, FADE27, START27 } from '../src/sim/dusk1027.ts';
import { SHELL_FLARE26, aiFlare26, flash26, sight27 } from '../src/sim/night1026.ts';
import { CYCLE_NOTE28, CYCLE_SUB28, CYCLE_NAME28, WORD28 } from '../src/ui/cycle1028.ts';
import { time27, clock27, note27, NOTE_TICKS27 } from '../src/ui/dusk1027.ts';
import { note26, nightSummary26 } from '../src/ui/night1026.ts';
import { note56, FOG_NOTE56 } from '../src/ui/weather056.ts';
import { restoreSetup, initSkirmish, loadSetup, saveSetup, SETUP_KEY } from '../src/ui/skirmish.ts';
import { menuLayout } from '../src/ui/startMenu.ts';
import { Night26View, NIGHT_LOOK26 } from '../src/render/night1026.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const CARD = { day: 12, dusk: 2, night: 6, dawn: 2, lead: 3, ai: 50, note: 10 };
const MIN = 60 * TICK_HZ;
// 沒有 night、夜晚、黃昏、拂曉：同 tests/weather056.mjs（R1023、R1026、R1027 的頭量的）；霧、雨：R056 的頭（f086482）量的（r1004-scratch/r1028/pin.mjs，兩個工作樹各跑一次一樣）
const PINS = {
  rye: '2dcd2c07 cbef74e6 e7b778db f70685f1 c86d49a4 d58341dc ec687b01 3f5ce14c ec25de91 73c01012 f91bda29 c79ffba1 148f949a',
  night: 'b2eb30cc cfbd410a 824fd9c5 5cd17d73 5bb63021 58f5d11c de5c6098 f748d291 cc46b475 c924d428 a9f50985 611ba74d dd2bfd01 af79afd2 0669d98d bb617f4e',
  dusk: 'bd665f90 84bb9eed b41c0377 cd83ac07 fc6471ee e40fde4c 51c5a5a6 735c5a76 2bfb4f71 7f6bc2fb 4f8c1885 145a7eb9 a68dd540 1ea96e2c',
  dawn: 'b3844319 20a3361c a795cc0c 5858e095 abe8c87c a3c4b993 81c05caf eff7d950 313f84ca 30663512 18768413',
  fog: 'e86158b6 86d042e5 50841538 2300e5e8 fd8cb21a ee22e24e 1916e2cd 5ed3eb7e',
  rain: '3441b736 fcfd590f 892a0684 df4427ce a7e27b1b c82016d5 b77e9671 e12d07e0 c6ed0410 76fa286e a5cb6c41 4070a4cc',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const AI = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const at = (night, tick) => { const w = createWorld(1); if (night) step(w, [{ t: 'rules', night }]); w.tick = tick; return w; };
// 卡面驗收 2 的那幾步
const T = { dusk: CARD.lead * MIN, half: CARD.lead * MIN + CARD.dusk * MIN / 2, dark: (CARD.lead + CARD.dusk) * MIN };
T.dawn = T.dark + CARD.night * MIN; T.dawnHalf = T.dawn + CARD.dawn * MIN / 2; T.day = T.dawn + CARD.dawn * MIN; T.dusk2 = T.day + CARD.day * MIN;

group('same', () => {
  const r = createWorld(22); step(r, [{ t: 'map', id: 1 }, ECO1014, ...AI]);
  assert.equal(run(r, 4000, 250), PINS.rye, 'same: a Rye AI duel without night hashes as before');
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
});

group('flag', () => {
  assert.deepEqual([CYCLE28, DAY28, FADE28, NIGHT28, PERIOD28, OFFSET28], [4, CARD.day * MIN, CARD.dusk * MIN, CARD.night * MIN, (CARD.day + CARD.dusk + CARD.night + CARD.dawn) * MIN, (CARD.day - CARD.lead) * MIN], 'flag: the card numbers');
  assert.equal(FADE28, FADE27, 'flag: dusk and dawn take as long as at R1027');
  assert(isCommand({ t: 'rules', night: 4 }), 'flag: the net check takes night 4');
  const w = createWorld(3); step(w, [{ t: 'rules', night: 4 }]);
  assert.deepEqual(w.rules, { night: 4 }, 'flag: rules night=4 sets w.rules.night');
  for (const bad of [5, '4', -4, 4.5]) { const v = createWorld(3); step(v, [{ t: 'rules', night: bad }]); assert.equal(v.rules?.night, undefined, `flag: night ${JSON.stringify(bad)} is not a time of day`); }
  const h = [2, 4].map(night => { const x = createWorld(3); step(x, [{ t: 'rules', night }]); return hashWorld(x); });
  assert.notEqual(h[0], h[1], 'flag: 日夜 and dusk hash apart');
  const both = createWorld(3); step(both, [{ t: 'rules', ap: 1, morale: 2, night: 4, weather: 1 }]);
  assert.deepEqual(both.rules, { ap: 1, morale: 2, night: 4, weather: 1 }, 'flag: it rides along with the weather and the other rules');
});

group('light', () => {
  const ticks = [0, T.dusk, T.half, T.dark, T.dawn, T.dawnHalf, T.day, T.dusk2, T.dusk2 + CARD.dusk * MIN / 2, T.dusk2 + CARD.dusk * MIN];
  assert.deepEqual(ticks, [0, 3600, 4800, 6000, 13200, 14400, 15600, 30000, 31200, 32400], 'light: fixture — the card ticks');
  assert.deepEqual(ticks.map(t => light27(at(4, t))), [100, 100, 50, 0, 0, 50, 100, 100, 50, 0], 'light: day, dusk, night, dawn, day, dusk again');
  for (let t = 0; t <= T.dawn; t += 7) assert.equal(light27(at(4, t)), light27(at(2, t)), `light: up to the dawn it is R1027's dusk (tick ${t})`);
  for (let t = 0; t < PERIOD28; t += 13) assert.equal(light28(t), light28(t + PERIOD28), `light: it comes round every ${PERIOD28} ticks (${t})`);
  for (let t = T.dusk; t < T.dark; t++) assert(light28(t + 1) <= light28(t), 'light: dusk only darkens');
  for (let t = T.dawn; t < T.day; t++) assert(light28(t + 1) >= light28(t), 'light: dawn only brightens');
  const lights = new Set(); for (let t = 0; t < PERIOD28; t++) lights.add(light28(t));
  assert.equal(lights.size, 101, 'light: every level 0–100 shows up in a turn');
  assert.deepEqual([phase28(at(2, 0)), phase28(at(0, 0))], [null, null], 'light: only 日夜 has phases');
  assert.deepEqual([0, T.dusk, T.dark, T.dawn, T.day, T.day - 1].map(t => phase28(at(4, t))), [{ phase: 'day', ticks: 3600 }, { phase: 'dusk', ticks: 2400 }, { phase: 'night', ticks: 7200 }, { phase: 'dawn', ticks: 2400 }, { phase: 'day', ticks: 14400 }, { phase: 'dawn', ticks: 1 }], 'light: the phases and what is left');
});

// 實驗場（同 tests/dusk1027.mjs）：空地圖，只留我方坦克與敵方一個，都不開火
function lab(tick) {
  const w = createWorld(7); step(w, [{ t: 'rules', night: 4 }]);
  const a = w.units.find(u => u.alive && u.side === ME && u.kind === UK_TANK) ?? w.units.find(u => u.alive && u.side === ME), b = w.units.find(u => u.alive && u.side === FOE);
  for (const u of w.units) { if (u !== a && u !== b) { u.alive = false; u.hp = 0; } u.cooldown = 1e9; }
  a.kind = UK_TANK;
  for (const u of [a, b]) { u.x = center(4); u.z = center(16); u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; }
  b.x = center(13);   // 9 格外
  w.blds.length = 0; w.occ?.fill?.(0); w.events = []; w.tick = tick;
  return { w, a, b };
}

group('follow', () => {
  const sees = t => { const { w, b } = lab(t); return spotted(w, ME, b.x, b.z); };
  assert.deepEqual([sees(0), sees(T.dark + 600), sees(T.day + 600), sees(T.dusk2 + CARD.dusk * MIN + 600)], [true, false, true, false], 'follow: a tank sees 9 cells by day, not at night, again next day, not the next night');
  const half = lab(T.dawnHalf).w;
  assert.equal(sight27(1000, light27(half)), sight27(1000, 50), 'follow: half way through the dawn sight is R1027\'s half');
  const fl = t => { const { w, a } = lab(t); flash26(w, a); return a.fl !== undefined; };
  assert.deepEqual([fl(0), fl(T.half), fl(T.dark + 600), fl(T.day + 600)], [false, true, true, false], 'follow: muzzle flash is marked only when it is not full day');
  const ai = t => { const w = createWorld(1); step(w, [{ t: 'map', id: 1 }, { t: 'rules', night: 4 }, ECO1014]); w.tick = t; return aiFlare26(w, FOE) !== null; };
  const just = T.dusk2 + Math.ceil((FADE28 * (100 - CARD.ai)) / 100);
  assert.deepEqual([ai(0), ai(T.dark + 600), ai(T.day + 600), ai(just - 1), ai(just)], [false, true, false, false, true], `follow: the fifth AI fires flares at night, not by day, and on the second dusk from light ${CARD.ai}`);
  // 電腦對打：第一個夜裡打過照明彈，每一道命令下的那一步亮度都 ≤ 50
  let orders = 0;
  const w = createWorld(3); step(w, [{ t: 'map', id: 2 }, { t: 'rules', night: 4 }, ECO1014, ...AI]);
  while (w.tick < T.day + 600 && w.winner < 0) {
    const L = light27(w), before = new Set(w.units.filter(u => u.order === ORD_FIRE_AT && u.fireAmmo === SHELL_FLARE26).map(u => u.id));
    step(w, []);
    for (const u of w.units) if (u.order === ORD_FIRE_AT && u.fireAmmo === SHELL_FLARE26 && !before.has(u.id)) { orders++; assert(L <= CARD.ai, `follow: no flare order above light ${CARD.ai} (tick ${w.tick - 1}, light ${L})`); }
  }
  assert(orders >= 1, `follow: fixture — the AIs did fire flares in the night (${orders}, game ended at ${w.tick})`);
});

group('save', () => {
  const w = createWorld(1); step(w, [{ t: 'map', id: 3, vegetation: 1 }, { t: 'rules', night: 4 }, ECO1014, ...AI]);   // 鎮 96：打得過天亮
  for (const end of [T.dark + 1200, T.dawnHalf]) {
    while (w.tick < end && w.winner < 0) step(w, []);
    assert.equal(w.winner, -1, `save: fixture — the game is still on at ${end}`);
    const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
    assert(back && hashWorld(back) === hashWorld(w), `save: a 日夜 save at tick ${end} (light ${light27(w)}) reads back to the same hash`);
    const c = structuredClone(w);
    for (let i = 0; i < 400; i++) { step(c, []); step(back, []); }
    assert.equal(hashWorld(back), hashWorld(c), 'save: and runs on the same');
  }
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  assert(bad(o => { o.rules.night = 4; }), 'save: 日夜 reads');
  assert(bad(o => { o.rules.night = 5; }) === null && bad(o => { o.rules.night = '4'; }) === null, 'save: night is only 1–4');
});

group('page', () => {
  assert.deepEqual([time27('4', true, true), time27(4, true, true), time27('4', true, false), time27(4, false, true) === 4, time27('2', true, true)], [4, 4, 0, true, 2], 'page: night=4 from the address, the store and the key, only with the 日夜 key');
  assert.deepEqual([CYCLE_NAME28, CYCLE_SUB28, nightSummary26(4)], ['日夜', '一直輪替', ' · 日夜'], 'page: the key and the setup line');
  const clock = t => clock27(at(4, t));
  assert.deepEqual([0, T.dusk, T.dark, T.dawn, T.day, T.day - 1, T.dusk2].map(clock), ['天黑還有 3:00', '全黑還有 2:00', '天亮還有 6:00', '全亮還有 2:00', '天黑還有 12:00', '全亮還有 0:01', '全黑還有 2:00'], 'page: the countdown never stops');
  assert.deepEqual(WORD28, { day: '天黑', dusk: '全黑', night: '天亮', dawn: '全亮' }, 'page: the four words');
  assert.equal(clock27(at(2, T.dark)), '夜', 'page: fixture — dusk still ends with 夜');
  const S = CARD.note * TICK_HZ;
  assert.equal(NOTE_TICKS27, S, 'page: fixture — 10 seconds');
  assert.deepEqual([note26(at(4, 0)), note27(at(4, S - 1)), note26(at(4, S))], [CYCLE_NOTE28, CYCLE_NOTE28, undefined], 'page: the hint line explains the turn for 10 seconds');
  for (const n of [CARD.lead, CARD.dusk, CARD.night, CARD.day]) assert(CYCLE_NOTE28.includes(`${n} 分鐘`), `page: the note gives ${n} minutes`);
  const fog = createWorld(1); step(fog, [{ t: 'rules', night: 4, weather: 1 }]); fog.tick = S;
  assert.equal(note56(fog), FOG_NOTE56, 'page: R056\'s weather note still follows');
  // 設定頁：「時間」五顆
  const base = { kind: 'start', map: 'rye', mode: 'battle', ai: 2, maps: ['rye'], modes: ['battle'], aiOn: true, rye: true, tutorial: false, audio: false, resume: false, page: 'setup' };
  const row = s => menuLayout({ ...base, setup: { force: 2, supply: 2, seed: 1944, night: 0, dusk: true, ...s } }).rows.find(r => r.id === 'sm-times')?.items.map(i => `${i.id}:${i.pressed}`).join();
  assert.equal(row({ cycle: true, night: 4 }), 'sm-day:false,sm-dusk:false,sm-dawn:false,sm-night:false,sm-cycle:true', 'page: five keys, 日夜 last and pressed');
  assert.equal(row({}), 'sm-day:true,sm-dusk:false,sm-dawn:false,sm-night:false', 'page: valve off has four');
  const mem = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  const store = mem(), sk = initSkirmish(restoreSetup(new URLSearchParams('night=4'), store), true);
  assert(sk.canCycle && sk.night === 4, 'page: ?night=4 opens on 日夜');
  assert.deepEqual(sk.start(createWorld(5)), { t: 'rules', night: 4 }, 'page: the new game carries night=4');
  sk.set({ force: 3 });
  assert.equal(loadSetup(store)?.night, 4, `page: 日夜 is remembered (${store.m.get(SETUP_KEY)})`);
  assert.equal(restoreSetup(new URLSearchParams(''), store).get('night'), '4', 'page: and restored into the address');
  sk.set({ night: 2 }); assert.equal(sk.start(createWorld(5))?.night, 2, 'page: another key changes it');
  sk.set({ night: 4 }); assert.equal(sk.start(createWorld(5))?.night, 4, 'page: and the 日夜 key sets it back');
  const off = initSkirmish(restoreSetup(new URLSearchParams('noR1028=1&night=4'), mem()), true);
  assert(!off.canCycle && off.night === 0 && off.start(createWorld(5)) === undefined, 'page: valve off ignores night=4');
  // 閥關著的那一頁不洗掉本機記著的日夜（照 R1026 的規矩）
  const kept = mem(); saveSetup(kept, { v: 1, map: 'rye', mode: 'battle', ai: 2, force: 2, supply: 2, seed: 7, night: 4 });
  const k2 = initSkirmish(restoreSetup(new URLSearchParams('noR1028=1'), kept), true);
  assert.equal(k2.night, 0, 'page: valve off shows day');
  k2.start(createWorld(7)); k2.set({ force: 1 });
  assert.equal(loadSetup(kept)?.night, 4, `page: valve off keeps the remembered 日夜 (${kept.m.get(SETUP_KEY)})`);
  const ad = initSkirmish(restoreSetup(new URLSearchParams(''), mem()), true), dw = createWorld(4); step(dw, [{ t: 'rules', night: 4 }]);
  ad.adopt(dw); assert.equal(ad.night, 4, 'page: a loaded 日夜 game sets 日夜');
});

group('look', () => {
  const scene = new THREE.Scene(), hemi = new THREE.HemisphereLight(0xe4ecff, 0x5b5444, 1.35), sun = new THREE.DirectionalLight(0xfff1d6, 2.1);
  scene.background = new THREE.Color(0x3c4a3a); scene.add(hemi, sun, sun.target);
  const v = new Night26View(scene), kids = scene.children.length, w = at(4, 0);
  v.paint(w);
  assert(!v.night && v.dark === 0 && hemi.intensity === 1.35 && scene.background.getHex() === 0x3c4a3a, 'look: 日夜 starts as day');
  assert(scene.children.length > kids && v.lights.every(l => l.intensity === 0), 'look: the lights go in at the start, off');
  w.tick = T.dark + 600; v.paint(w);
  assert(v.night && v.dark === 100 && hemi.intensity === NIGHT_LOOK26.hemi && scene.background.getHex() === NIGHT_LOOK26.bg, 'look: the night is R1026\'s night');
  w.tick = T.dawnHalf; v.paint(w);
  assert(v.night && v.dark === 50 && hemi.intensity > NIGHT_LOOK26.hemi && hemi.intensity < 1.35, 'look: half way through the dawn it is half dark');
  w.tick = T.day; v.paint(w);
  assert(!v.night && v.dark === 0 && hemi.intensity === 1.35 && scene.background.getHex() === 0x3c4a3a, 'look: and then it is day again');
});

group('wiring', () => {
  const lines = f => src(f).split('\n').length - 1;
  assert.deepEqual([lines('src/main.ts'), lines('src/render/battle.ts')], [670, 1194], 'wiring: neither hub grew (main.ts 670, battle.ts 1194)');
  assert(src('src/sim/dusk1027.ts').includes('if (n === CYCLE28) return light28(w.tick);'), 'wiring: light27 asks the 日夜 clock');
  assert(src('src/sim/rules.ts').includes('cmd.night === 3 || cmd.night === 4 ? cmd.night : 0;'), 'wiring: rules take night 4');
  assert(src('src/sim/night1026.ts').includes('&& rules!.night !== 3 && rules!.night !== 4) return false;'), 'wiring: saves take night 4');
  const dusk = src('src/ui/dusk1027.ts');
  assert(dusk.includes("cycle && (v === 4 || v === '4') ? CYCLE28 :") && dusk.includes('if (!l) { const c = phase28(w); return c ?') && dusk.includes('w.rules?.night === CYCLE28 ? CYCLE_NOTE28 : undefined;'), 'wiring: the page reads 日夜, counts down and explains');
  const sk = src('src/ui/skirmish.ts');
  assert(sk.includes('canCycle = canDusk && valves(q).r1028') && sk.split(', canDusk, canCycle)').length - 1 === 4 && sk.includes('r.night === 3 || r.night === 4 ? { night: r.night }'), 'wiring: the skirmish takes 日夜 when the valve is on');
  const menu = src('src/ui/startMenu.ts');
  assert(menu.includes("...(s.cycle ? [{ id: 'sm-cycle', label: CYCLE_NAME28, sub: CYCLE_SUB28, pressed: s.night === 4 }] : [])") && menu.includes('...(sk.canCycle ? { cycle: true } : {})') && menu.includes("else if (sk && id === 'sm-cycle') { sk.set({ night: 4 }); fresh = true; }"), 'wiring: the 日夜 key');
  assert(src('src/valves.ts').includes("get r1028() { return on('1028'); },"), 'wiring: the valve exists');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1028 = /(^|&)noR1028=/.test(full056) ? full056 : `${full056 ? full056 + '&' : ''}noR1028=1`;") && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /const url87 = [^\n]*full1036/.test(cdp), 'wiring: the cdp valve chain adds noR1028=1');
});

console.log(`cycle1028: ${groups} groups ok`);
