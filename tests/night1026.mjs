// R1026 夜戰（卡面 docs/tasks/R1026-夜戰.md）：驗收 1–5 的模擬部分、頁面的純函式、畫面（three 的場景，不用顯示卡）與接線。
// 頁面在 tests/night1026-browser.mjs，負面守衛在 tests/night1026-negative.mjs。
// 用法：node tests/night1026.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createWorld, hashWorld, center, cellOf, ORD_IDLE, ORD_FIRE_AT, UNIT_KINDS, UK_HOWITZER, UK_MORTAR, UK_TANK, UK_INFANTRY, SUB, TICK_HZ, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step, spotted } from '../src/sim/step.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { startZombies } from '../src/sim/zombies.ts';
import { SIGHT26, SIGHT_MIN26, FLASH26, FLARE26, FLARE_R26, FLARE_CAP26, SHELL_FLARE26, AHEAD26, sight26, lit26, aiFlare26, SIGHT_TEXT26 } from '../src/sim/night1026.ts';
import { withNight26, nextAmmo26, ammoLabel26, flareRoute26, nightSummary26, note26, NIGHT_NOTE26, NOTE_TICKS26, NIGHT_ROW26 } from '../src/ui/night1026.ts';
import { restoreSetup, initSkirmish, loadSetup, SETUP_KEY } from '../src/ui/skirmish.ts';
import { menuLayout } from '../src/ui/startMenu.ts';
import { Night26View, NIGHT_LOOK26, LIGHTS26 } from '../src/render/night1026.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
// R1027 黃昏與拂曉把「時間」從真假改成數字（0 白天、1 夜晚、2 黃昏、3 拂曉）：這裡的頁面那一群跟著傳數字；night 2、3 不再是壞值（壞值改用 4）
const CARD = { sight: 33, min: 2, flash: 3, flare: 30, radius: 3, cap: 8, ahead: 3, lights: 4, note: 10 };
// 沒有 night 的局：R1023 頭（00dc008）量的雜湊（R1024 的 tests/convoy1024.mjs 同一組，R1024、R1025 都沒動模擬）
const PINS = {
  rye: '2dcd2c07 cbef74e6 e7b778db f70685f1 c86d49a4 d58341dc ec687b01 3f5ce14c ec25de91 73c01012 f91bda29 c79ffba1 148f949a',
  hythe: '4a4d60f0 c48a42d7 002a93e9 93c93e78',
  points: 'a0963c1c 8cd9a653 3f7e3f97 0f0eae6a 437a20fe bbf2e20e 2774917a b6a34ae1 4fc2a765 3efe762b',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const AI = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
// 實驗場：空地圖（createWorld 沒有地圖指令＝沒有房子），只留我方 a 號（kind）與敵方 b 號，都不開火
function lab(night, kind = UK_INFANTRY, seed = 7) {
  const w = createWorld(seed);
  step(w, night ? [{ t: 'rules', night: 1 }] : []);
  const a = w.units.find(u => u.alive && u.side === ME && u.kind === kind) ?? w.units.find(u => u.alive && u.side === ME), b = w.units.find(u => u.alive && u.side === FOE);
  for (const u of w.units) { if (u !== a && u !== b) { u.alive = false; u.hp = 0; } u.cooldown = 1e9; }
  a.kind = kind; put(a, center(4), center(16)); put(b, center(4), center(16));
  w.blds.length = 0; w.occ?.fill?.(0);
  w.events = [];
  return { w, a, b };
}
const away = (w, b, cells) => { put(b, center(4) + cells * SUB, center(16)); };

group('same', () => {
  const r = createWorld(22); step(r, [{ t: 'map', id: 1 }, ECO1014, ...AI]);
  assert.equal(run(r, 4000, 250), PINS.rye, 'same: a Rye AI duel without night hashes as before');
  const h = createWorld(5); step(h, [{ t: 'map', id: 5, vegetation: 1, sym: 1 }, ECO1014, { t: 'bridgehead' }, { t: 'ai', side: 1, level: 3, v: 5 }, { t: 'ai', side: 0, level: 3, v: 5 }]);
  assert.equal(run(h, 6000, 1500), PINS.hythe, 'same: a Hythe bridgehead duel without night hashes as before');
  const p = createWorld(9); step(p, [{ t: 'map', id: 1 }, ECO1014, { t: 'points' }, ...AI]);
  assert.equal(run(p, 5000, 500), PINS.points, 'same: a Rye points duel without night hashes as before');
});

group('flag', () => {
  assert(isCommand({ t: 'rules', night: 1 }), 'flag: the net check takes a night rule');
  for (const ammo of ['flare', 'smoke', undefined]) assert(isCommand({ t: 'fireAt', side: 0, ids: [1], x: 3, z: 4, ...(ammo ? { ammo } : {}) }), `flag: the net check takes fireAt ammo ${ammo}`);
  assert(!isCommand({ t: 'fireAt', side: 0, ids: [1], x: 3, z: 4, ammo: 'star' }), 'flag: other ammo is refused');
  const w = createWorld(3); step(w, [{ t: 'rules', night: 1 }]);
  assert.deepEqual(w.rules, { night: 1 }, 'flag: rules night=1 sets w.rules.night');
  for (const bad of [5, '1', true, 0]) {   // R1028 起 4 是日夜輪替
  const v = createWorld(3); step(v, [{ t: 'rules', night: bad }]); assert.equal(v.rules?.night, undefined, `flag: night ${JSON.stringify(bad)} is not night`); }
  const d = createWorld(3), n = createWorld(3); step(d, [{ t: 'rules', ap: 1 }]); step(n, [{ t: 'rules', ap: 1, night: 1 }]);
  assert.notEqual(hashWorld(n), hashWorld(d), 'flag: the night rule is in the hash (next to another rule)');
  const late = createWorld(3); step(late, [{ t: 'map', id: 1 }, ECO1014]); step(late, [{ t: 'rules', night: 1 }]);
  assert.equal(late.rules?.night, undefined, 'flag: rules after the first step are refused as before');
  const z = createWorld(3); startZombies(z); step(z, [{ t: 'rules', night: 1 }]);
  assert.equal(z.rules?.night, undefined, 'flag: zombie defence takes no rules (unchanged)');
  const hw = createWorld(3); step(hw, [{ t: 'rules', night: 1 }]);
  const h0 = hashWorld(hw); hw.flares = [{ id: 1, side: 0, x: 10, z: 10, until: 50 }]; const h1 = hashWorld(hw);
  assert.notEqual(h1, h0, 'hash: the flares are in the hash');
  hw.flares[0].until = 51; assert.notEqual(hashWorld(hw), h1, 'hash: the fields of each flare are in the hash');
  hw.units[0].fl = 30; const h2 = hashWorld(hw); hw.units[0].fl = 31;
  assert.notEqual(hashWorld(hw), h2, 'hash: the flash is in the hash');
  const both = createWorld(3); step(both, [{ t: 'rules', ap: 1, morale: 2, night: 1 }]);
  assert.deepEqual(both.rules, { ap: 1, morale: 2, night: 1 }, 'flag: night rides along with the other rules');
});

group('sight', () => {
  assert.equal(SIGHT26, CARD.sight, 'sight: the card number');
  assert.equal(SIGHT_MIN26, CARD.min * SUB, 'sight: at least 2 cells');
  for (const kind of [UK_INFANTRY, UK_TANK, UK_HOWITZER]) {
    const r = UNIT_KINDS[kind].sight;
    assert.equal(sight26(r, false), r, 'sight: lit = day');
    assert.equal(sight26(r, true), Math.min(r, Math.max(CARD.min * SUB, Math.floor((r * CARD.sight) / 100))), `sight: dark = a third of ${UNIT_KINDS[kind].name}'s day sight`);
    assert.equal(SIGHT_TEXT26(kind), sight26(r, true), 'sight: the text uses the same number');
  }
  assert.equal(sight26(SUB, true), SUB, 'sight: never farther than by day');
  const r = UNIT_KINDS[UK_TANK].sight, far = Math.floor(r / SUB) - 1, near = Math.floor(sight26(r, true) / SUB) - 1;
  for (const night of [false, true]) {
    const { w, b } = lab(night, UK_TANK);
    away(w, b, far);
    assert.equal(spotted(w, ME, b.x, b.z), !night, `sight: ${far} cells away is seen by day, not at night`);
    away(w, b, near);
    assert(spotted(w, ME, b.x, b.z), `sight: ${near} cells away is seen ${night ? 'at night' : 'by day'}`);
  }
  // 照明彈：光圈裡照白天看；光圈外照舊暗
  const { w, b } = lab(true, UK_TANK);
  away(w, b, far);
  w.flares = [{ id: 99, side: FOE, x: b.x + 2 * SUB, z: b.z, until: w.tick + 10 }];
  assert(lit26(w, ME, b.x, b.z) && spotted(w, ME, b.x, b.z), 'sight: inside a flare (either side\'s) the cell is seen at day range');
  w.flares[0].x = b.x + CARD.radius * SUB + 1;
  assert(!lit26(w, ME, b.x, b.z) && !spotted(w, ME, b.x, b.z), 'sight: just outside the 3-cell radius it is dark');
  w.flares[0].x = b.x; w.flares[0].until = w.tick;
  assert(!spotted(w, ME, b.x, b.z), 'sight: a burnt-out flare lights nothing');
  delete w.flares;
  // 火光：對方開過火，那一格照白天的距離看得到 3 秒
  b.fl = w.tick + FLASH26;
  assert(spotted(w, ME, b.x, b.z), 'sight: a unit that just fired shows its cell at day range');
  assert(!lit26(w, FOE, b.x, b.z), 'sight: its own side gets nothing from its flash');
  b.fl = w.tick;
  assert(!spotted(w, ME, b.x, b.z), 'sight: when the flash is over it is dark again');
  assert.equal(FLASH26, CARD.flash * TICK_HZ, 'sight: the flash lasts 3 seconds');
});

group('flash', () => {
  const { w, a, b } = lab(true, UK_TANK);
  away(w, b, 5); a.cooldown = 0; b.cooldown = 1e9;
  step(w, [{ t: 'attack', side: ME, ids: [a.id], target: b.id }]);
  let shot = -1;
  for (let i = 0; i < 200 && shot < 0; i++) { if (w.events.some(e => e.e === 'fire' && e.unit === a.id)) shot = w.tick; else step(w, []); }
  assert(shot >= 0, 'flash: fixture — the tank fires');
  assert.equal(a.fl, shot - 1 + FLASH26, 'flash: firing at night marks the cell for 3 seconds');
  const day = lab(false, UK_TANK); away(day.w, day.b, 5); day.a.cooldown = 0;
  step(day.w, [{ t: 'attack', side: ME, ids: [day.a.id], target: day.b.id }]);
  for (let i = 0; i < 200; i++) step(day.w, []);
  assert(day.w.units.every(u => u.fl === undefined), 'flash: by day nobody is marked');
  a.cooldown = 1e9;
  for (let i = 0; i <= FLASH26; i++) step(w, []);
  assert.equal(a.fl, undefined, 'flash: the mark is taken off when it runs out');
});

group('flare', () => {
  assert.deepEqual([FLARE26, FLARE_R26, FLARE_CAP26, AHEAD26], [CARD.flare * TICK_HZ, CARD.radius * SUB, CARD.cap, CARD.ahead * SUB], 'flare: the card numbers');
  for (const kind of [UK_HOWITZER, UK_MORTAR]) {
    const { w, a } = lab(true, kind);
    const k = UNIT_KINDS[kind], cells = Math.floor((k.minRange + k.range) / 2 / SUB), tx = cellOf(a.x) + cells, tz = cellOf(a.z);
    step(w, [{ t: 'fireAt', side: ME, ids: [a.id], x: tx, z: tz, ammo: 'flare' }]);
    assert(a.order === ORD_FIRE_AT && a.fireAmmo === SHELL_FLARE26 && a.target === 1, `flare: a ${k.name} takes one flare round at night`);
    a.cooldown = 0;
    let flew = null;
    for (let i = 0; i < 400 && !w.flares?.length; i++) {
      step(w, []);
      if (flew) continue;
      flew = w.shells.find(s => s.side === ME && s.fl === 1) ?? null;
      if (flew) { const h = hashWorld(w); delete flew.fl; assert.notEqual(hashWorld(w), h, 'hash: the flare mark on a shell is in the hash'); flew.fl = 1; }
    }
    assert(flew && flew.kind === 3, `flare: the shell flies as a smoke-class shell marked fl (${JSON.stringify(flew)})`);
    assert.equal(w.flares?.length, 1, `flare: a ${k.name}'s flare lands and lights`);
    const f = w.flares[0];
    assert(f.side === ME && f.until - w.tick === FLARE26 - 1, `flare: it burns 30 seconds from the step it lands (${f.until - w.tick})`);
    assert(Math.abs(cellOf(f.x) - tx) <= 3 && Math.abs(cellOf(f.z) - tz) <= 3, `flare: it lands near the cell (${cellOf(f.x)},${cellOf(f.z)} vs ${tx},${tz})`);
    assert(w.smoke === undefined || w.smoke.length === 0, 'flare: no smoke cloud');
    assert.equal(a.order, ORD_IDLE, 'flare: one round and the gun stops');
    for (let i = 0; i < FLARE26; i++) step(w, []);
    assert.deepEqual(w.flares, [], 'flare: after 30 seconds it is gone');
  }
  // 白天、別的兵種：不接
  const day = lab(false, UK_HOWITZER);
  step(day.w, [{ t: 'fireAt', side: ME, ids: [day.a.id], x: cellOf(day.a.x) + 12, z: cellOf(day.a.z), ammo: 'flare' }]);
  assert.equal(day.a.order, ORD_IDLE, 'flare: by day a flare order is ignored');
  const tank = lab(true, UK_TANK);
  step(tank.w, [{ t: 'fireAt', side: ME, ids: [tank.a.id], x: cellOf(tank.a.x) + 5, z: cellOf(tank.a.z), ammo: 'flare' }]);
  assert.equal(tank.a.order, ORD_IDLE, 'flare: a tank has no flares');
  // 最多 8 發：多了先熄最舊的
  const cap = lab(true, UK_HOWITZER);
  cap.w.flares = Array.from({ length: CARD.cap }, (_, i) => ({ id: 500 + i, side: ME, x: center(10), z: center(10), until: cap.w.tick + FLARE26 }));
  cap.w.shells.push({ id: 900, side: ME, kind: 3, x: center(10), z: center(10), ex: center(12), ez: center(12), t: 0, T: 1, fl: 1, from: cap.a.id });
  step(cap.w, []);
  assert(cap.w.flares.length <= CARD.cap && !cap.w.flares.some(f => f.id === 500), `flare: at most eight, the oldest goes first (${cap.w.flares.map(f => f.id)})`);
});

group('ai', () => {
  let flares = 0, nightWins = 0, days = 0;
  for (const seed of [1, 2]) {
    const n = createWorld(seed); step(n, [{ t: 'map', id: 1 }, { t: 'rules', night: 1 }, ECO1014, ...AI]);
    const seen = new Set();
    while (n.tick < 4000 && n.winner < 0) { step(n, []); for (const f of n.flares ?? []) seen.add(`${f.side}:${f.id}`); }
    flares += seen.size;
    assert([...seen].some(s => s.startsWith('0:')) && [...seen].some(s => s.startsWith('1:')), `ai: both fifth AIs fire flares at night (seed ${seed}: ${[...seen].join(' ')})`);
    const d = createWorld(seed); step(d, [{ t: 'map', id: 1 }, ECO1014, ...AI]);
    while (d.tick < 4000 && d.winner < 0) { step(d, []); days += d.flares?.length ?? 0; }
    nightWins += n.winner >= 0 ? 1 : 0;
  }
  assert(flares >= 4 && days === 0, `ai: flares only at night (${flares} at night, ${days} by day)`);
  const old = createWorld(1); step(old, [{ t: 'map', id: 1 }, { t: 'rules', night: 1 }, ECO1014, { t: 'ai', side: 1, level: 2 }, { t: 'ai', side: 0, level: 2 }]);
  let oldFlares = 0; while (old.tick < 3000 && old.winner < 0) { step(old, []); oldFlares += old.flares?.length ?? 0; }
  assert.equal(oldFlares, 0, 'ai: the older AIs do not fire flares');
  // 想的規則：自己有一發亮著或在飛就不再打；白天、分出勝負不打
  const w = createWorld(1); step(w, [{ t: 'map', id: 1 }, { t: 'rules', night: 1 }, ECO1014]);
  const c = aiFlare26(w, FOE);
  assert(c && c.ammo === 'flare' && c.side === FOE && c.ids.length === 1 && [UK_HOWITZER, UK_MORTAR].includes(w.units[c.ids[0] - 1].kind), `ai: a gun is picked (${JSON.stringify(c)})`);
  w.flares = [{ id: 1, side: FOE, x: center(5), z: center(5), until: w.tick + 5 }];
  assert.equal(aiFlare26(w, FOE), null, 'ai: not while its own flare burns');
  assert(aiFlare26(w, ME) !== null, 'ai: the other side\'s flare does not count');
  w.flares = []; w.winner = 0; assert.equal(aiFlare26(w, FOE), null, 'ai: not after the game is decided');
  const dw = createWorld(1); step(dw, [{ t: 'map', id: 1 }, ECO1014]); assert.equal(aiFlare26(dw, FOE), null, 'ai: not by day');
  console.log(`  (${flares} AI flares in two night games, ${nightWins} decided by tick 4000)`);
});

group('save', () => {
  const w = createWorld(2); step(w, [{ t: 'map', id: 1 }, { t: 'rules', night: 1 }, ECO1014, ...AI]);
  while (!(w.flares?.length && w.units.some(u => u.fl) ) && w.tick < 6000) step(w, []);
  assert(w.flares?.length && w.units.some(u => u.fl), 'save: fixture — a flare burns and someone has just fired');
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
  assert(back && hashWorld(back) === hashWorld(w), 'save: a night save reads back to the same hash');
  for (let i = 0; i < 400; i++) { step(w, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(w), 'save: and runs on the same');
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  while (!(w.flares?.length && w.units.some(u => u.fl)) && w.tick < 9000) step(w, []);
  assert(bad(() => {}), 'save: fixture — the untouched save reads');
  assert(bad(o => { o.rules.night = 5; }) === null, 'save: night is only 1');   // R1027 起 2、3 是黃昏、拂曉；R1028 起 4 是日夜輪替
  const strip = o => { delete o.rules.night; if (!Object.keys(o.rules).length) delete o.rules; for (const u of o.units) { delete u.fl; if (u.fireAmmo === SHELL_FLARE26) delete u.fireAmmo; } for (const s of o.shells) delete s.fl; delete o.flares; };
  assert(bad(strip), 'save: fixture — the same save with everything of the night taken out reads');
  assert(bad(o => { const f = o.flares; strip(o); o.flares = f; }) === null, 'save: no flares without night');
  assert(bad(o => { const id = o.units.find(u => u.fl).id, fl = o.units[id - 1].fl; strip(o); o.units[id - 1].fl = fl; }) === null, 'save: no flashes without night');
  assert(bad(o => { strip(o); o.units.find(u => u.alive && u.kind === UK_HOWITZER).fireAmmo = SHELL_FLARE26; }) === null, 'save: no flare round without night');
  assert(bad(o => { o.flares[0].until = o.tick + FLARE26 + 1; }) === null, 'save: a flare burns at most 30 seconds');
  assert(bad(o => { o.flares[0].until = o.tick; }) === null, 'save: a burnt-out flare is not kept');
  assert(bad(o => { o.flares.push({ ...o.flares[0] }); }) === null, 'save: each flare once');
  assert(bad(o => { o.flares[0].x = o.n * SUB; }) === null, 'save: flares are on the map');
  assert(bad(o => { o.flares[0].side = 2; }) === null, 'save: a flare has a side');
  assert(bad(o => { while (o.flares.length <= FLARE_CAP26) o.flares.push({ ...o.flares[0], id: 10000 + o.flares.length }); }) === null, 'save: at most eight flares');
  assert(bad(o => { o.units.find(u => u.fl).fl = o.tick + FLASH26 + 1; }) === null, 'save: a flash lasts at most 3 seconds');
  assert(bad(o => { const u = o.units.find(u => u.alive && u.kind === UK_TANK); u.fireAmmo = SHELL_FLARE26; }) === null, 'save: only howitzers and mortars hold a flare round');
  assert(bad(o => { o.shells.push({ ...(o.shells[0] ?? { id: 1, side: 0, x: 0, z: 0, ex: 0, ez: 0, t: 0, T: 1 }), id: 99999, kind: 1, fl: 1 }); }) === null, 'save: a flare shell is a smoke-class shell');
});

group('page', () => {
  assert.equal(withNight26(undefined, 0, true), undefined, 'page: day sends no rules');
  assert.deepEqual(withNight26(undefined, 1, true), { t: 'rules', night: 1 }, 'page: night alone is a rules command');
  assert.deepEqual(withNight26({ t: 'rules', ap: 1 }, 1, true), { t: 'rules', ap: 1, night: 1 }, 'page: night rides on the other rules');
  assert.deepEqual(withNight26({ t: 'rules', ap: 1 }, 1, false), { t: 'rules', ap: 1 }, 'page: valve off leaves the command as is');
  assert.deepEqual(['he', 'smoke', 'flare'].map(a => nextAmmo26(a, true)), ['smoke', 'flare', 'he'], 'page: at night 高爆 → 煙幕 → 照明 → 高爆');
  assert.deepEqual(['he', 'smoke', 'flare'].map(a => nextAmmo26(a, false)), ['smoke', 'he', 'he'], 'page: by day 高爆 ↔ 煙幕');
  assert.equal(ammoLabel26('smoke', true), '彈種：煙幕；點按切換照明', 'page: the key label');
  assert.equal(nightSummary26(1) + nightSummary26(0), ' · 夜晚', 'page: the summary');
  assert(NIGHT_NOTE26.includes(`${CARD.sight}%`) && NIGHT_NOTE26.includes(`${CARD.radius} 格`) && NIGHT_NOTE26.includes(`${CARD.flare} 秒`) && NIGHT_NOTE26.includes('3 秒'), 'page: the note gives the card numbers');
  const nw = createWorld(1); step(nw, [{ t: 'rules', night: 1 }]);
  assert.equal(note26(nw), NIGHT_NOTE26, 'page: the note shows at the start of a night game');
  nw.tick = CARD.note * TICK_HZ; assert.equal(note26(nw), undefined, 'page: and goes after 10 seconds');
  assert.equal(NOTE_TICKS26, CARD.note * TICK_HZ, 'page: 10 seconds');
  assert.equal(note26(createWorld(1)), undefined, 'page: no note by day');
  // 點地面：選取裡的榴彈砲與迫擊砲打照明；別的彈種交給下一段
  const { w, a, b } = lab(true, UK_HOWITZER);
  const hit = (o = {}) => ({ unit: 0, building: null, ground: { x: 14.2, z: 16.5 }, ...o });
  assert.equal(flareRoute26(w, [a.id], true, 'smoke', hit()), undefined, 'page: smoke is not this route');
  assert.equal(flareRoute26(w, [a.id], false, 'flare', hit()), undefined, 'page: not in fire mode, not this route');
  const c2 = w.units.find(u => u.side === ME && u !== a); c2.alive = true; c2.hp = 10; c2.kind = UK_TANK;
  assert.deepEqual(flareRoute26(w, [a.id, b.id, c2.id], true, 'flare', hit()).commands, [{ t: 'fireAt', side: ME, ids: [a.id], x: 14, z: 16, ammo: 'flare' }], 'page: a ground tap sends one flare order from the guns');
  assert.deepEqual(flareRoute26(w, [a.id], true, 'flare', hit({ unit: b.id })).commands[0].x, cellOf(b.x), 'page: tapping a unit lights its cell');
  for (const ground of [{ x: -1, z: 3 }, { x: w.n + 0.2, z: 3 }, { x: 3, z: w.n + 0.2 }]) assert.equal(flareRoute26(w, [a.id], true, 'flare', hit({ ground })), null, 'page: off the map, nothing');
  assert.equal(flareRoute26(lab(false, UK_HOWITZER).w, [a.id], true, 'flare', hit()), null, 'page: by day, nothing');
  // 設定頁：「時間」一列；網址 night=1；記在本機
  const base = { kind: 'start', map: 'rye', mode: 'battle', ai: 2, maps: ['rye'], modes: ['battle'], aiOn: true, rye: true, tutorial: false, audio: false, resume: false, page: 'setup' };
  const rows = s => menuLayout({ ...base, setup: { force: 2, supply: 2, seed: 1944, ...s } }).rows;
  const t = rows({ night: 1 }).find(r => r.id === 'sm-times');
  assert(t && t.title === NIGHT_ROW26 && t.items.map(i => `${i.id}:${i.pressed}`).join() === 'sm-day:false,sm-night:true', 'page: the setup page has a 時間 row');
  assert(!rows({}).some(r => r.id === 'sm-times'), 'page: no night field, no row (valve off)');
  const mem = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  const store = mem(), q = restoreSetup(new URLSearchParams('night=1'), store), sk = initSkirmish(q, true);
  assert(sk.canNight && sk.night, 'page: ?night=1 opens on night');
  const cmd = sk.start(createWorld(5));
  assert.equal(cmd?.night, 1, 'page: the new game carries night');
  sk.set({ night: 0 }); assert.equal(sk.start(createWorld(5))?.night, undefined, 'page: back to day');
  const s2 = mem(), q2 = restoreSetup(new URLSearchParams(''), s2), k2 = initSkirmish(q2, true);
  k2.set({ night: 1 }); k2.start(createWorld(6)); k2.set({ force: 3 });
  assert.equal(loadSetup(s2)?.night, 1, `page: night is remembered (${s2.m.get(SETUP_KEY)})`);
  assert.equal(restoreSetup(new URLSearchParams(''), s2).get('night'), '1', 'page: and restored into the address');
  assert.equal(restoreSetup(new URLSearchParams('noR1026=1'), s2).get('night'), null, 'page: valve off restores no night');
  const off = initSkirmish(restoreSetup(new URLSearchParams('noR1026=1&night=1'), mem()), true);
  assert(!off.canNight && !off.night && off.start(createWorld(5))?.night === undefined, 'page: valve off ignores night=1');
});

group('look', () => {
  const scene = new THREE.Scene(), hemi = new THREE.HemisphereLight(0xe4ecff, 0x5b5444, 1.35), sun = new THREE.DirectionalLight(0xfff1d6, 2.1);
  scene.background = new THREE.Color(0x3c4a3a); scene.add(hemi, sun, sun.target);
  const v = new Night26View(scene), kids = scene.children.length;
  const day = createWorld(1); v.paint(day);
  assert(!v.night && scene.children.length === kids && hemi.intensity === 1.35 && sun.intensity === 2.1 && scene.background.getHex() === 0x3c4a3a, 'look: a day game changes nothing and adds nothing');
  const n = createWorld(1); step(n, [{ t: 'rules', night: 1 }]); v.paint(n);
  assert(v.night && hemi.intensity === NIGHT_LOOK26.hemi && sun.intensity === NIGHT_LOOK26.sun && sun.color.getHex() === NIGHT_LOOK26.moon && scene.background.getHex() === NIGHT_LOOK26.bg, 'look: a night game dims the sky, turns the sun into moonlight and darkens the background');
  assert(hemi.intensity < 1.35 / 2 && sun.intensity < 2.1 / 3, 'look: noticeably darker');
  assert.equal(v.lights.length, CARD.lights, 'look: four point lights');
  assert.equal(LIGHTS26, CARD.lights, 'look: the card number');
  const added = scene.children.length;
  assert(v.lights.every(l => l.intensity === 0 && !l.castShadow) && v.dots.every(d => !d.visible), 'look: no flare, all dark');
  n.flares = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, side: i % 2, x: center(5 + i), z: center(8), until: n.tick + FLARE26 - 40 * i }));
  v.paint(n);
  assert.equal(v.dots.filter(d => d.visible).length, 6, 'look: a dot per flare');
  assert.equal(v.lights.filter(l => l.intensity > 0).length, CARD.lights, 'look: the newest four get a light');
  assert(v.lights[0].position.x === n.flares[5].x / SUB, 'look: the newest flare gets the first light');
  const y0 = v.dots[0].position.y; n.tick += 200; v.paint(n);
  assert(v.dots[0].position.y < y0, 'look: the flare sinks');
  n.tick = n.flares[0].until - 10; v.paint(n);
  const dim = v.lights.find(l => l.position.x === n.flares[0].x / SUB) ?? null;
  assert(!dim || dim.intensity < 14 * 0.5, 'look: it dims in the last seconds');
  v.paint(day);
  assert(!v.night && hemi.intensity === 1.35 && sun.intensity === 2.1 && sun.color.getHex() === 0xfff1d6 && scene.background.getHex() === 0x3c4a3a, 'look: back to a day game restores the day light');
  assert(scene.children.length === added && v.lights.every(l => l.intensity === 0) && v.dots.every(d => !d.visible), 'look: the lights stay in the scene but are off (no shader rebuild)');
  v.paint(n); v.paint(n);
  assert.equal(scene.children.length, added, 'look: nothing is added twice');
});

group('wiring', () => {
  const lines = f => src(f).split('\n').length - 1;
  assert.deepEqual([lines('src/main.ts'), lines('src/render/battle.ts')], [670, 1194], 'wiring: neither hub grew (main.ts 670, battle.ts 1194)');
  const main = src('src/main.ts');
  assert(main.includes("toggleAmmo: () => { ammo = ammo === 'he' ? 'smoke' : ammo === 'smoke' && V.r1026 && w.rules?.night ? 'flare' : 'he'; if (ammo !== 'he') fireMode = true; },"), 'wiring: the ammo key cycles through flare at night');   // R1027：黃昏、拂曉的局也有
  assert(main.includes('fireMode, ammo, night: V.r1026 && !!w.rules?.night, clock:'), 'wiring: the HUD knows it is night');   // R1027：黃昏、拂曉的局也是
  assert(src('src/valves.ts').includes("get r1026() { return on('1026'); },"), 'wiring: the valve exists');
  const battle = src('src/render/battle.ts');
  assert(battle.includes('readonly nt26 = new Night26View(this.scene);') && battle.includes('this.nt26.paint(w);'), 'wiring: the battle view paints the night');
  const step = src('src/sim/step.ts');
  assert(step.includes('if (st.five && w.rules?.night) { const c = aiFlare26(w, st.side); if (c) applyCommand(w, c); }'), 'wiring: the fifth AI fires flares');
  assert(step.includes('if (w.rules?.night) step26(w);'), 'wiring: flares and flashes expire each step');
  assert(step.includes("if (s.kind === SHELL_SMOKE) { if (s.fl) spawnFlare26(w, s); else spawnSmoke(w, s); return; }"), 'wiring: a flare shell lands as light');
  assert(src('src/ui/smoke.ts').includes('const f26 = flareRoute26('), 'wiring: the order route asks the flare route first');
  assert(src('src/ui/tech50.ts').includes('if (!armed) return hint1010(w) ?? note26(w)'), 'wiring: the hint line ends with the night note');   // R056 天候那一句接在後面
  assert(src('src/ui/skirmish.ts').includes('const out = withWeather56(withNight26(cmd, night, canNight), ') && src('src/ui/skirmish.ts').includes('if (out) applyRules(w, out);'), 'wiring: the new game carries night');
  assert(src('src/sim/worldCodec.ts').includes('if (!ok26(r)) return null;'), 'wiring: saves are checked');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1026 = /(^|&)noR1026=/.test(full1025) ? full1025 : `${full1025 ? full1025 + '&' : ''}noR1026=1`;") && /const full1027 = [^\n]*full1026/.test(cdp) && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /const url87 = [^\n]*full1036/.test(cdp), 'wiring: the cdp valve chain adds noR1026=1');   // R1027 接在後面
  assert(!/import [^;]*from/.test(src('src/ui/hud.ts').replace(/import type [^;]*;/g, '')), 'wiring: hud.ts keeps type-only imports');
});

if (!only) assert.equal(groups, 10, 'all groups ran');
console.log(`night1026: ${groups} groups ok`);
