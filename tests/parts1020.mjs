// R1020 車輛部位損傷（卡面 docs/tasks/R1020-車輛部位損傷.md）：驗收 1–8 與 10 的模擬部分、頁面的純函式與接線。頁面在 tests/parts1020-browser.mjs，負面守衛在 tests/parts1020-negative.mjs。
// 用法：node tests/parts1020.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createWorld, hashWorld, center, cellOf, SUB, UNIT_KINDS, ORD_IDLE, ORD_MOVE, SIDE_PLAYER as ME, SIDE_ENEMY as FOE,
  UK_TANK, UK_INFANTRY, UK_HALFTRACK, UK_CARRIER, UK_HEAVY, UK_LIGHT, UK_DESTROYER, UK_BARGE, UK_CREW, UK_HOWITZER,
} from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { randInt } from '../src/sim/rng.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { applyRules } from '../src/sim/rules.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { evacKind19 } from '../src/sim/evac1019.ts';
import { hit20, mine20, home20, crewOf20, partsKind20, gunKind20, PARTS20, CREW20 } from '../src/sim/parts1020.ts';
import { rulesCommand, withParts20 } from '../src/ui/skirmish.ts';
import { unitSpec, partsSpec20 } from '../src/ui/unitSpec.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const T = 20, FIX = 40 * T, TABLE = [[25, 10, 0], [10, 35, 15], [0, 20, 45]], TRACK = 1, GUN = 2, ENGINE = 4, CREW_HP = 10, CREW_RANGE = 4 * SUB;
const CREWS = { 0: 5, 6: 3, 7: 5, 8: 3, 9: 4, 10: 4, 12: 3, 13: 2, 14: 4, 15: 5, 16: 5, 17: 4, 18: 4, 19: 4, 20: 5, 23: 4, 24: 5, 25: 5, 26: 5, 27: 5, 29: 3, 30: 5, 31: 5, 32: 5, 33: 4, 35: 3, 36: 4, 37: 4, 38: 5, 39: 5, 45: 2, 51: 2 };
// 沒有 parts 的局：R1019 分支頭（4b8ee82）量的雜湊（scratch 的 pins.mjs；同一份在基線與這張卡上跑出一樣的）
const PINS = {
  village: '3b665ff1 4631ca51 0501d496 043f36e8 357a8a8a 7c216a61 e94c2685 e9ebe6dc 8516e6a9',
  hythe: 'c1a73fe5 f6b6940c 911f146e', landing: 'c57c3c10 a3022c8a de61fd43', evac: 'c8d20b7c bd18ccee 48268a91',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const HYTHE = { t: 'map', id: 5, vegetation: 1, sym: 1 };
// 實驗場：萊伊的開局（我方 1–3 號中戰車、4 榴彈砲、9 觀測員；敵方 5–7 中戰車、8 榴彈砲、10 觀測員），規則帶 parts；只留指定的幾台
function lab(keep = [1, 5], rules = { ap: 1, parts: 1 }) {
  const w = createWorld(7);
  step(w, [{ t: 'rules', ...rules }]);
  for (const u of w.units) if (!keep.includes(u.id)) { u.alive = false; u.hp = 0; }
  w.events = [];
  return w;
}
const put = (u, x, z) => { u.x = center(x); u.z = center(z); u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
// 讓下一次 randInt(w, 100) 依序抽到 want 裡的數字（從 0 起找一個亂數狀態）
function rngFor(...want) {
  for (let s = 0; s < 5e6; s++) { const st = { rng: s }; if (want.every(v => randInt(st, 100) === v)) return s; }
  throw new Error(`fixture: no rng state gives ${want}`);
}
// 敵方 5 號車面向 +x+z（hull 256,256）；從前、側、後各一個開火點
const FROM = [[2000, 2000], [2000, -2000], [-2000, -2000]];
const shoot = (w, t, face, ...rolls) => { w.rng = rngFor(...rolls); hit20(w, t, t.x + FROM[face][0], t.z + FROM[face][1]); };
const events = (w, e) => w.events.filter(x => x.e === e);

group('same', () => {
  const v = createWorld(7); step(v, [{ t: 'rules', ap: 1, morale: 2 }, { t: 'ai', side: 1, level: 2 }, { t: 'ai', side: 0, level: 2 }]);
  assert.equal(run(v, 3000, 100), PINS.village, 'same: a realism duel without parts hashes as before (Rye)');
  const h = createWorld(11); step(h, [HYTHE, { t: 'rules', ap: 1, morale: 2 }, ECO1014, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
  assert.equal(run(h, 6000, 2000), PINS.hythe, 'same: a realism duel without parts hashes as before (Hythe, fifth AI)');
  const l = createWorld(1944); step(l, [HYTHE, { t: 'rules', ap: 1, morale: 2 }, { t: 'landing', hd: 1 }, ECO1014]);
  assert.equal(run(l, 6000, 2000), PINS.landing, 'same: coastal defence without parts hashes as before');
  const e = createWorld(3); step(e, [HYTHE, { t: 'landing', evac: 1, hd: 1 }, ECO1014]);
  assert.equal(run(e, 6000, 2000), PINS.evac, 'same: the evacuation hashes as before');
});

group('flag', () => {
  const on = r => { const w = createWorld(7); applyRules(w, { parts: r }); return w.rules; };
  assert.deepEqual(on(1), { parts: 1 }, 'flag: parts 1 alone is a rule set');
  for (const r of [0, 2, -1, '1', true]) assert.equal(on(r), undefined, `flag: parts ${JSON.stringify(r)} is not taken`);
  const w = createWorld(7); step(w, [{ t: 'rules', ap: 1, morale: 2, parts: 1 }]);
  assert.deepEqual(w.rules, { ap: 1, morale: 2, parts: 1 }, 'flag: the rules command carries parts next to ap and morale');
  const late = createWorld(7); step(late, []); step(late, [{ t: 'rules', parts: 1 }]);
  assert.equal(late.rules, undefined, 'flag: parts only on step 0');
  assert(isCommand({ t: 'rules', ap: 1, parts: 1 }) && isCommand({ t: 'rules', parts: 0 }), 'flag: the net check takes an integer parts');
  for (const p of ['1', 1.5, null, true]) assert(!isCommand({ t: 'rules', parts: p }), `flag: the net check refuses parts ${JSON.stringify(p)}`);
  const a = createWorld(7), b = createWorld(7); step(a, [{ t: 'rules', ap: 1 }]); step(b, [{ t: 'rules', ap: 1, parts: 1 }]);
  assert.notEqual(hashWorld(a), hashWorld(b), 'hash: rules.parts is in the hash');
});

group('kinds', () => {
  assert.equal(UK_CREW, 52, 'kinds: the crew is kind 52, appended');
  assert.equal(UNIT_KINDS.length, 53, 'kinds: the table grew by one');
  const k = UNIT_KINDS[UK_CREW];
  assert(k.men === 5 && k.hp === 5 * CREW_HP && k.range === CREW_RANGE && k.pierce === 0 && k.garrison && !k.armored && k.cost === 0 && k.speed > UNIT_KINDS[UK_INFANTRY].speed, 'kinds: five men at 10 each, 4 cells, no armour piercing, can garrison, not built, a bit faster than a section');
  for (const [kind, n] of Object.entries(CREWS)) assert.equal(crewOf20(+kind), n, `kinds: ${UNIT_KINDS[kind].name} has a crew of ${n}`);
  assert.deepEqual(Object.keys(CREW20).map(Number).sort((x, y) => x - y), Object.keys(CREWS).map(Number).sort((x, y) => x - y), 'kinds: the crew table lists exactly the card\'s vehicles');
  for (let kind = 0; kind < UNIT_KINDS.length; kind++) {
    const v = UNIT_KINDS[kind], mover = v.armored && v.speed > 0 && kind !== UK_BARGE;
    assert.equal(partsKind20(kind), mover, `kinds: ${v.name} ${mover ? 'can' : 'cannot'} lose parts`);
    if (mover) assert(CREWS[kind] !== undefined, `kinds: every armoured mover (${v.name}) has a crew number on the card`);
  }
  assert(!gunKind20(UK_HALFTRACK) && !gunKind20(UK_CARRIER) && gunKind20(UK_TANK), 'kinds: the half-track and the carrier have no main gun');
  assert(evacKind19(UK_CREW), 'kinds: the evacuation boats take crews');
  const w = createWorld(3); step(w, [HYTHE, ECO1014]); w.eco.supply[ME] = 999;
  step(w, [{ t: 'produce', side: ME, kind: UK_CREW }]); for (let i = 0; i < 40; i++) step(w, []);
  assert(w.eco.queue[ME].length === 0 && !w.units.some(u => u.kind === UK_CREW), 'kinds: crews cannot be produced');
});

group('roll', () => {
  assert.deepEqual(PARTS20.map(r => [...r]), TABLE, 'roll: the face table is the card\'s');
  for (let face = 0; face < 3; face++) {
    const [g, tr, en] = TABLE[face];
    const cases = [];
    if (g) cases.push([0, GUN], [g - 1, GUN]);
    if (tr) cases.push([g, TRACK], [g + tr - 1, TRACK]);
    if (en) cases.push([g + tr, ENGINE], [g + tr + en - 1, ENGINE]);
    cases.push([g + tr + en, 0], [99, 0]);
    for (const [r, part] of cases) {
      const w = lab(), t = w.units[4];
      shoot(w, t, face, r);
      assert.equal(t.pd ?? 0, part, `roll: face ${face} roll ${r} breaks ${part || 'nothing'}`);
      assert.deepEqual(events(w, 'part').map(e => [e.unit, e.part]), part ? [[t.id, part]] : [], `roll: face ${face} roll ${r} sends one part event`);
      assert.equal(t.fix, part === TRACK ? FIX : undefined, `roll: face ${face} roll ${r} repair clock`);
    }
  }
  const h = lab([1, 5]), ht = h.units[4]; ht.kind = UK_HALFTRACK; ht.hp = UNIT_KINDS[UK_HALFTRACK].hp;
  shoot(h, ht, 0, 0); assert.equal(ht.pd, undefined, 'roll: a half-track rolling the gun loses nothing');
  const off = lab([1, 5], { ap: 1 }), ot = off.units[4], r0 = off.rng; hit20(off, ot, ot.x + 2000, ot.z); assert(ot.pd === undefined && off.rng === r0, 'roll: without parts nothing is drawn');
  const inf = lab([1, 5]), it = inf.units[4]; it.kind = UK_INFANTRY; const r1 = inf.rng; hit20(inf, it, it.x + 2000, it.z); assert(it.pd === undefined && inf.rng === r1, 'roll: infantry has no parts and draws nothing');
});

group('shells', () => {
  // 我方驅逐戰車從側面打敵方中戰車：打穿的那一發多抽一次亂數；輕戰車從正面打重戰車：彈開，不抽
  const duel = (shooter, target, parts) => {
    const w = lab([1, 5], parts ? { ap: 1, parts: 1 } : { ap: 1 }), a = w.units[0], t = w.units[4];
    a.kind = shooter; a.hp = UNIT_KINDS[shooter].hp; t.kind = target; t.hp = 999; t.cooldown = 1e9;   // 靶不還手（還手打穿射手也會抽）
    put(a, 8, 14); put(t, 14, 14);   // 萊伊第 14 列 3–28 格沒有房子、泥灘、植被
    if (shooter === UK_LIGHT) { t.hullX = -256; t.hullZ = 0; } else { t.hullX = 0; t.hullZ = 256; }   // 輕戰車打車頭、驅逐戰車打側面
    step(w, [{ t: 'attack', side: ME, ids: [a.id], target: t.id }]);
    const draws = [];
    for (let i = 0; i < 400; i++) { const hp = t.hp, r = w.rng; step(w, []); if (t.hp !== hp || w.events.some(e => e.e === 'impact' && e.bounce)) draws.push({ hit: t.hp < hp, bounce: w.events.some(e => e.e === 'impact' && e.bounce), rng: w.rng, before: r }); if (draws.length >= 3) break; }
    return { w, t, draws };
  };
  const on = duel(UK_DESTROYER, UK_TANK, true), off = duel(UK_DESTROYER, UK_TANK, false);
  assert(on.draws.length && on.draws[0].hit && !on.draws[0].bounce, `shells: fixture — the destroyer pierces the tank's side (${JSON.stringify(on.draws[0])})`);
  assert(on.draws.slice(0, 1).every((d, i) => d.before === off.draws[i].before && d.rng !== off.draws[i].rng), 'shells: a piercing hit draws one more number with parts');
  const b = duel(UK_LIGHT, UK_HEAVY, true), bo = duel(UK_LIGHT, UK_HEAVY, false);
  assert(b.draws.length && b.draws.every(d => d.bounce && !d.hit), `shells: fixture — the light tank bounces off the heavy's front (${JSON.stringify(b.draws)})`);
  assert.deepEqual(b.draws.map(d => d.rng), bo.draws.map(d => d.rng), `shells: a bounce draws nothing (${JSON.stringify(b.draws)} vs ${JSON.stringify(bo.draws)})`);
  assert.equal(b.t.pd, undefined, 'shells: a bounce breaks nothing');
  // 步槍打車：不抽
  const r = lab([1, 5]), inf = r.units[0], tk = r.units[4]; inf.kind = UK_INFANTRY; inf.hp = 60; put(inf, 14, 16); put(tk, 16, 16); tk.hp = 999;
  const ro = structuredClone(r); ro.rules = { ap: 1 };
  step(r, [{ t: 'attack', side: ME, ids: [inf.id], target: tk.id }]); step(ro, [{ t: 'attack', side: ME, ids: [inf.id], target: tk.id }]);
  for (let i = 0; i < 300; i++) { step(r, []); step(ro, []); }
  assert(r.rng === ro.rng && tk.pd === undefined, 'shells: rifle fire on a tank draws nothing');
});

group('track', () => {
  const w = lab(), t = w.units[4]; put(t, 10, 10);
  shoot(w, t, 1, 10);   // 側面 10＝履帶
  assert.equal(t.pd, TRACK, 'track: fixture — the side roll broke the track');
  step(w, [{ t: 'move', side: FOE, ids: [t.id], x: 20, z: 10 }]);
  const x0 = t.x, z0 = t.z, hx = t.hullX, hz = t.hullZ;
  for (let i = 0; i < 100; i++) step(w, []);
  assert(t.x === x0 && t.z === z0 && t.hullX === hx && t.hullZ === hz, 'track: a broken track does not move or turn');
  assert(t.order === ORD_MOVE && t.path.length > 0, 'track: it keeps its orders');
  assert.equal(t.fix, FIX - 101, 'track: the repair clock counts every step');
  shoot(w, t, 1, 10); assert.equal(t.fix, FIX, 'track: broken again while repairing starts over');
  while (t.fix) step(w, []);
  assert(t.pd === undefined, 'track: repaired after 40 seconds');
  for (let i = 0; i < 60; i++) step(w, []);
  assert(t.x > x0, 'track: repaired, it drives on along its old path');
  // 斷了履帶的車推不動
  const p = lab([1, 2, 5]), a = p.units[0], b = p.units[1]; put(a, 14, 14); put(b, 14, 14); b.x += 20; a.pd = TRACK; a.fix = FIX;   // 14,14 空地（12,12 旁邊有東西擋著、本來就推不動）
  const ax = a.x, az = a.z; step(p, []);
  assert(a.x === ax && a.z === az, 'track: a broken-track tank is not shoved by its neighbour');
  // 開火照舊
  const f = lab([1, 5]), s = f.units[0], tg = f.units[4]; put(s, 12, 12); put(tg, 15, 12); s.pd = TRACK; s.fix = FIX;
  step(f, [{ t: 'attack', side: ME, ids: [s.id], target: tg.id }]);
  let fired = 0; for (let i = 0; i < 200; i++) { step(f, []); fired += events(f, 'fire').length; }
  assert(fired > 0, 'track: the turret still fires');
});

group('gun', () => {
  const f = lab([1, 5]), s = f.units[0], tg = f.units[4]; put(s, 12, 12); put(tg, 15, 12); s.pd = GUN;
  step(f, [{ t: 'attack', side: ME, ids: [s.id], target: tg.id }]);
  let fired = 0; for (let i = 0; i < 300; i++) { step(f, []); fired += events(f, 'fire').filter(e => e.unit === s.id).length; }
  assert.equal(fired, 0, 'gun: a broken gun does not fire');
  const m = lab([1, 5]), u = m.units[0]; put(u, 6, 22); u.pd = GUN;
  step(m, [{ t: 'move', side: ME, ids: [u.id], x: 20, z: 22 }]); for (let i = 0; i < 60; i++) step(m, []);
  assert(cellOf(u.x) > 6, 'gun: it still drives');
  const h = lab([4, 5]), how = h.units[3]; how.kind = UK_HOWITZER; how.pd = GUN;
  assert.equal(hit20(h, how, 0, 0), undefined);
  assert.equal(how.pd, GUN, 'gun: fixture');
});

group('engine', () => {
  const go = pd => { const w = lab([1, 5]), u = w.units[0]; put(u, 4, 22); if (pd) u.pd = pd; step(w, [{ t: 'move', side: ME, ids: [u.id], x: 28, z: 22 }]); for (let i = 0; i < 20; i++) step(w, []); return u.x - center(4); };
  const full = go(0), half = go(ENGINE);
  assert(half > 0 && Math.abs(half * 2 - full) <= full / 10, `engine: a broken engine runs at half speed (${half} vs ${full})`);
  assert.equal(go(ENGINE | TRACK), 0, 'engine: with the track broken too it does not move');
});

group('mine', () => {
  const lay = (parts, kind) => {
    const w = createWorld(3); step(w, [HYTHE, { t: 'rules', ap: 1, ...(parts ? { parts: 1 } : {}) }, ECO1014]);
    const tk = w.units.find(u => u.alive && u.side === ME && u.kind === UK_TANK); put(tk, 60, 70); tk.hp = 999;
    w.mines = { version: 1, cells: [{ side: FOE, kind, x: 61, z: 70, left: 0, seen: 0 }] };
    step(w, [{ t: 'move', side: ME, ids: [tk.id], x: 64, z: 70 }]);
    for (let i = 0; i < 80 && w.mines.cells.length; i++) step(w, []);
    return tk;
  };
  const at = lay(true, 1);
  assert(at.hp < 999, 'mine: fixture — the tank set the anti-tank mine off');
  assert.equal(at.pd & TRACK, TRACK, 'mine: an anti-tank mine that does not kill breaks the track');
  assert.equal(lay(false, 1).pd, undefined, 'mine: without parts the track holds');
  assert.equal(lay(true, 2).pd, undefined, 'mine: an anti-personnel mine breaks nothing');
  const w = lab([1, 5]), inf = w.units[0]; inf.kind = UK_INFANTRY; mine20(w, inf); assert.equal(inf.pd, undefined, 'mine: infantry has no track');
});

group('bail', () => {
  // 血剩三分之一以下：第二個數字小於 50 棄車
  const low = (second, hp = 33) => { const w = lab([1, 5]), t = w.units[4]; t.hp = hp; shoot(w, t, 0, 99, second); return { w, t }; };
  let { w, t } = low(49);
  assert(!t.alive && t.hp === 0, 'bail: low on blood and the roll under 50 — the crew bails out, the tank counts as knocked out');
  assert.deepEqual(w.events.map(e => e.e), ['kill', 'bail'], 'bail: a kill event, then the bail event');
  const c = w.units[w.units.length - 1];
  assert.deepEqual(events(w, 'bail')[0], { e: 'bail', unit: t.id, crew: c.id }, 'bail: the event names the tank and the crew');
  assert(c.alive && c.kind === UK_CREW && c.side === FOE && c.hp === CREWS[UK_TANK] * CREW_HP && c.x === t.x && c.z === t.z, 'bail: the crew stands where the tank was, five men at 10 each');
  assert(t.pd === undefined && t.fix === undefined, 'bail: the hulk keeps no parts');
  ({ t } = low(50)); assert(t.alive, 'bail: a roll of 50 stays in');
  ({ t } = low(0, 34)); assert(t.alive, 'bail: above a third it stays in');
  const g = lab([1, 5]), gt = g.units[4]; gt.pd = TRACK; gt.fix = FIX; shoot(g, gt, 0, 0);
  assert(!gt.alive && g.units[g.units.length - 1].kind === UK_CREW, 'bail: gun gone with a broken track — always out');
  // 往自己的指揮部走；指揮部倒了就站著
  const e = createWorld(3); step(e, [HYTHE, { t: 'rules', ap: 1, parts: 1 }, ECO1014]);
  const tk = e.units.find(u => u.alive && u.side === ME && u.kind === UK_TANK); put(tk, 70, 70); tk.hp = 20;
  e.rng = rngFor(99, 0); hit20(e, tk, tk.x + 2000, tk.z + 2000);
  const crew = e.units[e.units.length - 1], hq = hqAlive(e, ME);
  assert(crew.order === ORD_MOVE && crew.path.length > 0 && crew.tx >= hq.x - 1 && crew.tx <= hq.x + hq.w && crew.tz >= hq.z - 1 && crew.tz <= hq.z + hq.d, 'bail: the crew heads for the ring around its headquarters');
  let home = null; for (let i = 0; i < 6000 && crew.alive; i++) { step(e, []); home ??= events(e, 'home')[0] ?? null; }
  assert(!crew.alive && crew.hp > 0 && home && home.unit === crew.id && home20(crew), 'bail: at the headquarters the crew goes home (off the field, not dead)');
  const n = createWorld(3); step(n, [HYTHE, { t: 'rules', ap: 1, parts: 1 }, ECO1014]); hqAlive(n, ME).hp = 0;
  const nk = n.units.find(u => u.alive && u.side === ME && u.kind === UK_TANK); nk.hp = 20; n.rng = rngFor(99, 0); hit20(n, nk, nk.x + 2000, nk.z);
  assert.equal(n.units[n.units.length - 1].order, ORD_IDLE, 'bail: no headquarters — the crew stands');
  // 半履帶車上的人下車
  const r = createWorld(3); step(r, [HYTHE, { t: 'rules', ap: 1, parts: 1 }, ECO1014]);
  const ht = r.units.find(u => u.alive && u.side === ME && u.kind === UK_INFANTRY);
  const car = { ...structuredClone(r.units.find(u => u.alive && u.side === ME && u.kind === UK_TANK)), id: r.units.length + 1, kind: UK_HALFTRACK, hp: 10 };
  r.units.push(car); put(car, 80, 80); ht.ride = car.id; ht.x = car.x; ht.z = car.z;
  r.rng = rngFor(99, 0); hit20(r, car, car.x + 2000, car.z); step(r, []);
  assert(!car.alive && !ht.ride && r.units[r.units.length - 1].hp === CREWS[UK_HALFTRACK] * CREW_HP, 'bail: the half-track\'s riders get off, two crew climb out');
});

group('crew', () => {
  const w = lab([1, 5]), c = w.units[0], t = w.units[4]; c.kind = UK_CREW; c.hp = 30; put(c, 12, 12); put(t, 15, 12); t.hp = 100;
  step(w, [{ t: 'attack', side: ME, ids: [c.id], target: t.id }]);
  let fired = 0; for (let i = 0; i < 300; i++) { step(w, []); fired += events(w, 'fire').filter(e => e.unit === c.id).length; }
  assert(fired > 0 && t.hp === 100, `crew: pistols fire but do not hurt a tank (${fired} shots)`);
  // 海岸防守：走回指揮部的乘員不算損失
  const l = createWorld(1944); step(l, [HYTHE, { t: 'rules', ap: 1, parts: 1 }, { t: 'landing', hd: 1 }, ECO1014]);
  const hq = hqAlive(l, ME), lost0 = l.landing.lost;
  l.units.push({ id: l.units.length + 1, side: ME, kind: UK_CREW, x: center(hq.x - 1), z: center(hq.z - 1), hp: 30, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: 0, aimZ: 0 });
  step(l, []);
  assert(!l.units[l.units.length - 1].alive && l.landing.lost === lost0, 'crew: a crew home in coastal defence is no loss');
});

group('save', () => {
  const w = createWorld(2); step(w, [HYTHE, { t: 'rules', ap: 1, morale: 2, parts: 1 }, ECO1014, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
  while (w.tick < 12000 && !(w.units.some(u => u.alive && u.pd & TRACK) && w.units.some(u => u.kind === UK_CREW))) step(w, []);
  assert(w.units.some(u => u.alive && u.pd & TRACK) && w.units.some(u => u.kind === UK_CREW), 'save: fixture — a broken track and a crew on the field');
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
  assert(back && hashWorld(back) === hashWorld(w), 'save: a mid-game save reads back to the same hash');
  for (let i = 0; i < 600; i++) { step(w, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(w), 'save: and runs on the same');
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  const hurt = o => o.units.find(u => u.pd), soft = o => o.units.find(u => u.alive && u.kind === UK_INFANTRY);
  // 解得回來時不用 assert.equal 比 null：錯誤會帶著整個海斯世界，印出來要 24 GB（CI 的機器會被停掉）
  assert(bad(o => { o.rules.parts = 2; }) === null, 'save: parts is only 1');
  assert(bad(o => { hurt(o).pd = 8; }) === null, 'save: parts are 1–7');
  assert(bad(o => { hurt(o).pd = 0; }) === null, 'save: no zero parts');
  assert(bad(o => { const u = hurt(o); u.pd = GUN; }) === null, 'save: no repair clock without a broken track');
  assert(bad(o => { const u = hurt(o); u.pd = TRACK; delete u.fix; }) === null, 'save: a broken track has a repair clock');
  assert(bad(o => { const u = hurt(o); u.pd = TRACK; u.fix = FIX + 1; }) === null, 'save: the repair clock is at most 40 seconds');
  assert(bad(o => { const u = soft(o); u.pd = GUN; }) === null, 'save: infantry has no parts');
  assert(bad(o => { delete o.rules.parts; }) === null, 'save: no parts without the rule');
  assert(bad(o => { const u = hurt(o); u.alive = false; u.hp = 0; }), 'save: a hulk knocked out with broken parts still reads back');
  const a = structuredClone(w), b = structuredClone(w); hurt(b).fix--; assert.notEqual(hashWorld(a), hashWorld(b), 'hash: the repair clock is in the hash');
});

group('page', () => {
  assert.deepEqual(withParts20(rulesCommand(2, 2, true, true, 2), true), { t: 'rules', ap: 1, morale: 2, parts: 1 }, 'page: realism with the valve sends parts');
  assert.deepEqual(withParts20(rulesCommand(2, 2, true, true, 2), false), { t: 'rules', ap: 1, morale: 2 }, 'page: without the valve no parts');
  assert.equal(withParts20(rulesCommand(2, 2, false, false, 2), true), undefined, 'page: classic never sends parts');
  assert.deepEqual(withParts20(rulesCommand(3, 2, false, false, 2), true), { t: 'rules', force: 3 }, 'page: without armour piercing no parts');
  assert.deepEqual(withParts20(rulesCommand(2, 2, true, false, 2), true), { t: 'rules', ap: 1 }, 'page: an old link with only armour on starts exactly that');
  assert.deepEqual(withParts20(rulesCommand(2, 2, false, true, 2), true), { t: 'rules', morale: 2 }, 'page: morale alone sends no parts');
  const w = lab([1, 2, 3, 5]), [a, b, c] = w.units; a.pd = TRACK; a.fix = 641; b.pd = GUN | ENGINE;
  assert.deepEqual(partsSpec20([a]), ['受損：履帶斷了（還要 0:33）'], 'page: one tank — the track and the time left');
  assert.deepEqual(partsSpec20([a, b, c]), ['受損：履帶斷了 1（還要 0:33）、主砲壞了 1、引擎壞了 1'], 'page: a mix counts each part');
  assert.deepEqual(partsSpec20([c]), [], 'page: nothing broken, nothing written');
  const crew = { ...structuredClone(c), kind: UK_CREW, hp: 30 }, crew2 = { ...structuredClone(c), kind: UK_CREW, hp: 20 };
  assert.deepEqual(partsSpec20([crew]), ['乘員 3 人：只有手槍、打不動車，走回指揮部就歸建'], 'page: a crew counts its men');
  assert.deepEqual(partsSpec20([crew, crew2]), ['乘員 2 組 5 人：只有手槍、打不動車，走回指揮部就歸建'], 'page: two crews');
  assert(unitSpec(w, new Set([a.id])).includes('受損：履帶斷了（還要 0:33）'), 'page: the unit line carries the damage');
  const o = lab([1, 5], { ap: 1 }); o.units[0].pd = GUN; assert(!unitSpec(o, new Set([1])).includes('受損'), 'page: without the rule no damage text');
});

group('duel', () => {
  for (const seed of [1, 4, 6]) {
    const w = createWorld(seed); step(w, [HYTHE, { t: 'rules', ap: 1, morale: 2, parts: 1 }, ECO1014, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
    let parts = 0, bails = 0;
    while (w.winner < 0 && w.tick < 24000) { step(w, []); for (const e of w.events) { if (e.e === 'part') parts++; else if (e.e === 'bail') bails++; } }
    assert(w.winner === 0 || w.winner === 1, `duel: seed ${seed} ends in a win (tick ${w.tick})`);
    assert(parts > 0 && bails > 0, `duel: seed ${seed} breaks parts (${parts}) and crews bail out (${bails})`);
  }
});

group('wiring', () => {
  const lines = f => src(f).split('\n').length - 1;
  assert.deepEqual([lines('src/main.ts'), lines('src/render/battle.ts')], [670, 1194], 'wiring: neither hub grew (main.ts 670, battle.ts 1194)');
  const battle = src('src/render/battle.ts'), cdp = src('tools/cdp.mjs');
  assert(battle.includes('(this.w.landing && gone15(this.w, u)) || home20(u)) return false;'), 'wiring: crews gone home are not drawn');
  assert(battle.includes('if (u.pd) partsFx20(this.r4 && this.fxOn ? this.puff : null, u, x, z, simT);'), 'wiring: damaged vehicles smoke');
  assert(src('src/render/section89.ts').includes('CROWD89[UK_CREW] = { men: 5, lay: LAYOUTS89 };'), 'wiring: crews are drawn as men');
  assert(src('src/ui/unitSpec.ts').includes('if (w.rules?.parts) parts.push(...partsSpec20(sel));'), 'wiring: the unit line asks for the damage');
  assert(src('src/main.ts').includes('crew: sel.filter(u => u.kind === UK_CREW).length,') && src('src/ui/hud.ts').includes("${s.crew ? ` 乘員 ${s.crew}` : ''}"), 'wiring: the hint counts selected crews');
  assert(src('src/ui/skirmish.ts').includes('withParts20(rulesCommand(s.force, s.supply, s.ap, s.morale, valves(q).r075 ? 2 : 1), valves(q).r1020)'), 'wiring: the setup sends parts behind the valve');
  assert(/get r1020\(\) \{ return on\('1020'\); \}/.test(src('src/valves.ts')), 'wiring: the valve exists');
  assert(cdp.includes("const full1020 = /(^|&)noR1020=/.test(full1019) ? full1019 : `${full1019 ? full1019 + '&' : ''}noR1020=1`;") && /const full1021 = [^\n]*full1020/.test(cdp) && /const full1022 = [^\n]*full1021/.test(cdp) && /const full1023 = [^\n]*full1022/.test(cdp) && /const full1024 = [^\n]*full1023/.test(cdp) && /const full1025 = [^\n]*full1024/.test(cdp) && /const full1026 = [^\n]*full1025/.test(cdp) && /const full1027 = [^\n]*full1026/.test(cdp) && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1020=1 unless a guard says otherwise');
});

assert(groups > 0, `no group named ${only}`);
console.log(`parts1020: ${groups} group(s) OK`);
