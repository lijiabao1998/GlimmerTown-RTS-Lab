// R1017 本土防衛的兵器（卡面 docs/tasks/R1017-本土防衛的兵器.md）：驗收 1–7、9 的模擬部分與接線。頁面在 tests/homeDefence1017-browser.mjs，負面守衛在 tests/homeDefence1017-negative.mjs。
// 用法：node tests/homeDefence1017.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import {
  createWorld, hashWorld, center, cellOf, bldAt, onFoot, SUB, UNIT_KINDS, ORD_IDLE, ORD_ATTACK, BK_PILLBOX, SIDE_PLAYER as ME, SIDE_ENEMY as FOE,
  UK_HG, UK_CARRIER, UK_INFANTRY, UK_TANK, UK_LIGHT, UK_MG, UK_ARMORED_CAR, UK_HOWITZER, SHELL_SMALL, blocks,
} from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { ARMOR_MM, PEN_MM } from '../src/sim/ballistics.ts';
import { rides92 } from '../src/sim/transport92.ts';
import { MAP_HYTHE, HYTHE_PILLBOXES } from '../src/sim/hytheMap.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { WAVES15, THINK15, startLanding } from '../src/sim/landing1015.ts';
import { productionBlockReason } from '../src/ui/productionBlockReason.ts';
import { shielded17 } from '../src/sim/homeDefence1017.ts';
import { home17Items } from '../src/ui/homeDefence1017.ts';
import { startOrderText } from '../src/ui/startOrder.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面第 2 節的表（照抄，不從程式拿）：血、人、每步走、射程（格）、裝填、對人、對房、看多遠（格）、價錢、造多久；裝甲、穿深（公釐）
const CARD = {
  [UK_HG]: { hp: 40, men: 4, speed: 11, range: 5, reload: 30, dmgUnit: 9, dmgBld: 2, sight: 8, cost: 12, buildTicks: 90, garrison: true, armored: false },
  [UK_CARRIER]: { hp: 45, men: 0, speed: 30, range: 7, reload: 14, dmgUnit: 7, dmgBld: 1, sight: 11, cost: 18, buildTicks: 130, garrison: false, armored: true, openTop: true },
};
const CARD_ARMOR = { [UK_CARRIER]: [10, 7, 7] }, CARD_PEN = { [UK_HG]: [10, 3], [UK_CARRIER]: [10, 3] };
const PILLBOXES = [[22, 109], [42, 89], [66, 66], [90, 42]];   // R090 運河前四座橋內陸那一頭的碉堡（照抄 hytheMap.ts 算出來的格子）
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const MAP = { t: 'map', id: MAP_HYTHE, vegetation: 1, sym: 1 };   // 頁面開海斯的那一條
const open = (seed = 1944, hd = 1, drop = 1) => { const w = createWorld(seed); step(w, [MAP, { t: 'landing', ...(drop === null ? {} : { drop }), ...(hd === null ? {} : { hd }) }, ECO1014]); return w; };
const calm = w => { w.landing.next = 1e9; return w; };   // 夾具：不再有船來
const to = (w, t) => { while (w.tick < t) step(w, []); return w; };
const add = (w, side, kind, cx, cz) => {
  const id = w.units.length + 1;
  w.units.push({ id, side, kind, x: center(cx), z: center(cz), hp: UNIT_KINDS[kind].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB });
  return w.units[id - 1];
};
const clear = w => { for (const u of w.units) if (u.alive && u.side === ME) { u.alive = false; u.hp = 0; } return w; };   // 夾具：玩家原有的單位拿掉，只留擺上去的
const hgs = w => w.units.filter(u => u.alive && u.kind === UK_HG);
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const noop = (w, cmds) => { const a = structuredClone(w), b = structuredClone(w); step(a, cmds); step(b, []); return hashWorld(a) === hashWorld(b); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// 驗收 1：沒有 hd 的海岸防守逐位照 R1016（雜湊是 R1016 分支 18d3fa3 的程式跑出來的）；兵種表 0–49 列一字不動；hd 只跟著海斯第 0 步的 landing
group('same', () => {
  assert.equal(run(open(1944, null), 8000, 2000), 'fc95c768 83f4dffa edbf3ca7 416ec6c8', 'same: coastal defence with drop and without hd plays bit for bit as R1016');
  assert.equal(run(open(31, null), 6000, 2000), '02beb963 d20b86e8 911886c0', 'same: a second seed plays bit for bit as R1016');
  assert.equal(createHash('sha256').update(JSON.stringify(UNIT_KINDS.slice(0, 50))).digest('hex').slice(0, 16), '141fe0a8e680a730', 'same: unit kinds 0–49 are unchanged (R1016 18d3fa3)');
  { // 沒有 hd 的局：玩家自己把步兵班放進碉堡，岸上的步兵班照 R1015 去打它（R1016 18d3fa3 跑出來的雜湊）
    const w = calm(open(1944, null, 0)), [px, pz] = HYTHE_PILLBOXES[2];
    const me = add(w, ME, UK_INFANTRY, px, pz), foe = add(w, FOE, UK_INFANTRY, px - 4, pz - 4), h = [];
    let aimed = false;
    for (let i = 0; i < 300; i++) { step(w, []); aimed ||= foe.order === ORD_ATTACK && foe.target === me.id; if (i % 100 === 99) h.push(hashWorld(w)); }
    assert(aimed, 'same: without hd a landed section still goes for a section in a pillbox (R1015)');
    assert.equal(h.join(' '), 'cd2eabb8 c7cf084c eed278f0', 'same: without hd the pillbox fight plays bit for bit as R1016');
  }
  const rye = createWorld(3); step(rye, [{ ...MAP, id: 1 }, { t: 'landing', hd: 1 }, ECO1014]);
  assert(rye.landing === undefined && !rye.units.some(u => u.kind === UK_HG), 'same: hd on Rye is inert');
  const late = to(open(3, null), 5);
  assert(noop(late, [{ t: 'landing', hd: 1 }]) && late.landing.hd === undefined, 'same: landing with hd after tick 0 is inert');
  const z = createWorld(3); step(z, [MAP]); z.tick = 0; z.zombies = { version: 1 }; startLanding(z, 0, 1);   // 同 landing1015 的「跟喪屍一起」：直接叫
  assert(z.landing === undefined && !z.units.some(u => u.kind === UK_HG), 'same: hd in zombie defence is inert');
});

// 驗收 2：hd 只能是 1；連線只收整數；沒有 hd 的局造不出 50、51（海岸防守、一般對戰都一樣）
group('flag', () => {
  assert.equal(open().landing.hd, 1, 'flag: hd 1 is stored');
  assert.deepEqual([open(1944, 0).landing.hd, open(1944, 2).landing.hd, open(1944, null).landing.hd], [undefined, undefined, undefined], 'flag: hd 0, hd 2 or no hd store nothing');
  assert.equal(open(1944, 1, null).landing.hd, 1, 'flag: hd works without drop too');
  for (const [name, w] of [['coastal defence without hd', open(1944, null)], ['an ordinary battle', (() => { const b = createWorld(4); step(b, [MAP, ECO1014]); return b; })()]]) {
    w.eco.supply[ME] = 500;
    for (const kind of [UK_HG, UK_CARRIER]) assert(noop(w, [{ t: 'produce', side: ME, kind }]), `flag: ${name} cannot produce ${UNIT_KINDS[kind].name}`);
    assert.deepEqual([productionBlockReason(w, UK_HG), productionBlockReason(w, UK_CARRIER)], ['只在海岸防守', '只在海岸防守'], `flag: ${name} greys them out (只在海岸防守)`);
  }
  assert(isCommand({ t: 'landing', hd: 1 }) && isCommand({ t: 'landing', drop: 1, hd: 1 }), 'flag: the net takes landing with an integer hd');
  assert(!isCommand({ t: 'landing', hd: '1' }) && !isCommand({ t: 'landing', hd: 1.5 }), 'flag: the net refuses a hd that is not an integer');
});

// 驗收 3：兩列的每個數字照卡面；穿深、裝甲表有這兩列；本土防衛隊同步兵班（進房子、被鐵絲網擋、上得了車）
group('table', () => {
  assert.deepEqual([UK_HG, UK_CARRIER, UNIT_KINDS.length], [50, 51, 53], 'table: the Home Guard is kind 50 and the carrier 51, appended (R1020 appends the crew as 52)');
  for (const [kind, c] of Object.entries(CARD)) {
    const k = UNIT_KINDS[kind];
    assert.deepEqual({ hp: k.hp, men: k.men, speed: k.speed, range: k.range / SUB, reload: k.reload, dmgUnit: k.dmgUnit, dmgBld: k.dmgBld, sight: k.sight / SUB, cost: k.cost, buildTicks: k.buildTicks, garrison: k.garrison, armored: k.armored, ...(c.openTop ? { openTop: k.openTop } : {}) }, c, `table: ${k.name} is the card's row`);
    assert.deepEqual([k.minRange, k.indirect, k.splash, k.setup], [0, false, 0, false], `table: ${k.name} fires direct, no splash, no setting up`);
  }
  assert.deepEqual([ARMOR_MM[UK_CARRIER], ARMOR_MM[UK_HG], PEN_MM[UK_HG], PEN_MM[UK_CARRIER]], [CARD_ARMOR[UK_CARRIER], undefined, CARD_PEN[UK_HG], CARD_PEN[UK_CARRIER]], 'table: the carrier has 10/7/7 mm; both fire rifle-calibre (10, 3)');
  assert.equal(UNIT_KINDS[UK_HG].openTop, undefined, 'table: the Home Guard is not a vehicle');
  assert(onFoot(UK_HG) && !onFoot(UK_CARRIER), 'table: the Home Guard is stopped by wire like a section; the carrier drives over it');
  assert(rides92(UK_HG) && !rides92(UK_CARRIER), 'table: the Home Guard rides a truck; the carrier does not');
  assert(UNIT_KINDS[UK_CARRIER].mgun === true && UNIT_KINDS[UK_HG].mgun === undefined, 'table: the carrier has a machine gun (fires bullets)');
});

// 驗收 4：開局四座碉堡各一班本土防衛隊、站在碉堡那一格；不帶 hd 沒有
group('start', () => {
  assert.deepEqual(HYTHE_PILLBOXES.map(p => [...p]), PILLBOXES, 'start: fixture — the four canal pillboxes are where R090 put them');
  const w = open();
  const g = hgs(w);
  assert.deepEqual(g.map(u => [cellOf(u.x), cellOf(u.z)]), PILLBOXES, 'start: one Home Guard section in each of the four pillboxes');
  for (const u of g) {
    assert.deepEqual([u.side, u.hp, u.x, u.z, u.order], [ME, CARD[UK_HG].hp, center(cellOf(u.x)), center(cellOf(u.z)), ORD_IDLE], 'start: each is the player\'s, at full strength, on the cell centre, idle');
    assert.equal(bldAt(w, cellOf(u.x), cellOf(u.z))?.kind, BK_PILLBOX, 'start: each stands inside its pillbox');
    assert(w.events.some(e => e.e === 'spawn' && e.unit === u.id), 'start: each comes with a spawn event');
  }
  assert(g.every(u => u.id > w.landing.from), 'start: they are numbered after the start of the landing (not cleared as start-of-game units)');
  assert.deepEqual([hgs(open(1944, null)).length, hgs(open(1944, 0)).length], [0, 0], 'start: without hd there are none');
  const b = open(1944, null), a = open(1944);
  assert.equal(a.units.length - b.units.length, 4, 'start: hd adds exactly four units');
  const rest = w => JSON.stringify(w.units.filter(u => u.kind !== UK_HG).map(({ id: _id, ...u }) => u));   // 指揮部出來的幾個（R1014 的開局兵、R1016 的防空砲）排在本土防衛隊後面，編號往後移四號
  assert(rest(a) === rest(b), 'start: every other unit starts as without hd (only numbered four later)');
});

// 驗收 5：帶 hd 的局造得出、價錢照表、造好從指揮部出來；不用兵營、車廠
group('produce', () => {
  const w = calm(open());
  assert.equal(w.eco.tech, 1, 'produce: fixture — the tech lock (R050) is on in this game');
  w.eco.supply[ME] = 100;
  assert.deepEqual([productionBlockReason(w, UK_HG), productionBlockReason(w, UK_CARRIER)], ['', ''], 'produce: both can be ordered at once, with no barracks or depot');
  const hq = hqAlive(w, ME), n0 = w.units.length;
  step(w, [{ t: 'produce', side: ME, kind: UK_CARRIER }, { t: 'produce', side: ME, kind: UK_HG }]);
  assert.deepEqual([w.eco.supply[ME], w.eco.queue[ME]], [100 - 18 - 12, [UK_CARRIER, UK_HG]], 'produce: 18 and 12 supply, queued in order');
  let carrier = null, hg = null;
  while (w.tick < 1 + 130 + 90 + 20 && !hg) { step(w, []); carrier ??= w.units.slice(n0).find(u => u.kind === UK_CARRIER) ?? null; hg ??= w.units.slice(n0).find(u => u.kind === UK_HG) ?? null; }
  assert(carrier && hg, 'produce: both come out');
  const dHq = u => Math.max(Math.abs(cellOf(u.x) - hq.x), Math.abs(cellOf(u.z) - hq.z));
  assert(dHq(carrier) <= 6 && dHq(hg) <= 6 && carrier.side === ME && hg.side === ME, `produce: they come out by the headquarters (${dHq(carrier)}, ${dHq(hg)} cells)`);
  assert(carrier.id < hg.id, 'produce: the carrier (130 steps) first, then the Home Guard (90 more)');
});

// 驗收 6：打得起來——本土防衛隊打得到五格內的步兵、打不到六格；碉堡裡的打得死經過的步兵班；布倫機槍車打車沒用、被步兵打得動（開頂）
group('fight', () => {
  const duel = (a, b, d, hold = false) => { const w = clear(calm(open())), u = add(w, ME, a, 60, 100), v = add(w, FOE, b, 60 + d, 100); if (hold) u.holdFire = 1; for (let i = 0; i < 300; i++) step(w, []); return [u, v]; };
  { const [, v] = duel(UK_HG, UK_INFANTRY, 4); assert(v.hp < UNIT_KINDS[UK_INFANTRY].hp, `fight: the Home Guard hits a section 4 cells off (${v.hp})`); }
  { const [, v] = duel(UK_HG, UK_INFANTRY, 6); assert.equal(v.hp, UNIT_KINDS[UK_INFANTRY].hp, 'fight: a section 6 cells off is out of the Home Guard\'s reach'); }
  for (const k of [UK_TANK, UK_LIGHT]) { const [, v] = duel(UK_CARRIER, k, 5); assert.equal(v.hp, UNIT_KINDS[k].hp, `fight: the carrier's gun does nothing to a ${UNIT_KINDS[k].name}`); }
  { const [c] = duel(UK_CARRIER, UK_INFANTRY, 4, true), [a] = duel(UK_ARMORED_CAR, UK_INFANTRY, 4, true);
    assert(UNIT_KINDS[UK_CARRIER].hp - c.hp > UNIT_KINDS[UK_ARMORED_CAR].hp - a.hp, `fight: a section hurts the open-topped carrier more than an armoured car (${c.hp} / ${a.hp})`); }
  const pill = (hd, kind, edit = () => {}) => {
    const w = calm(open(1944, hd)), [px, pz] = HYTHE_PILLBOXES[2];
    const me = hd ? hgs(w).find(u => cellOf(u.x) === px && cellOf(u.z) === pz) : add(w, ME, UK_HG, px, pz), foe = add(w, FOE, kind, px - 4, pz - 4);
    edit(w, px, pz);
    let aimed = false;
    for (let i = 0; i < 400; i++) { step(w, []); aimed ||= foe.alive && foe.order === ORD_ATTACK && foe.target === me.id; }
    return { me, foe, aimed };
  };
  { const { me, foe, aimed } = pill(1, UK_INFANTRY);
    assert(!aimed, 'fight: with hd a landed section does not stop to fight the Home Guard in a pillbox (it cannot hurt them)');
    assert(!foe.alive && me.hp === CARD[UK_HG].hp, `fight: the Home Guard in the pillbox kills the section walking past, unhurt (${foe.hp}, ${me.hp})`); }
  { const { aimed } = pill(1, UK_TANK); assert(aimed, 'fight: a tank (it can hurt a pillbox) still goes for them'); }
  { const { aimed } = pill(1, UK_MG); assert(!aimed, 'fight: neither does a machine-gun team'); }
  { const { aimed } = pill(0, UK_INFANTRY); assert(aimed, 'fight: without hd nothing changes (a section goes for anyone in a pillbox, R1015)'); }
  { // 審查：打成瓦礫的碉堡不是掩護（照 damageUnit：要還立著）；站在碉堡那一格的砲也不算（不能進駐）
    const { aimed } = pill(1, UK_INFANTRY, (w, px, pz) => { bldAt(w, px, pz).hp = 0; assert(!blocks(w, px, pz), 'fight: fixture — the pillbox is rubble'); });
    assert(aimed, 'fight: a section goes for the Home Guard on a knocked-down pillbox (no cover there)');
    const w = calm(open()), [px, pz] = HYTHE_PILLBOXES[2], foe = add(w, FOE, UK_INFANTRY, px - 4, pz - 4), gun = add(w, ME, UK_HOWITZER, px, pz), hg = hgs(w).find(u => cellOf(u.x) === px && cellOf(u.z) === pz);
    assert(shielded17(w, foe, hg) && !shielded17(w, foe, gun), 'fight: only a unit that can garrison is covered by the pillbox (a gun on that cell is not)'); }
  { // 在碉堡外被盯上的本土防衛隊躲進碉堡：盯著它的步兵班下一次想的時候（20 步一次）就放手、繞過去，經過時被打死
    const w = calm(open()), [px, pz] = HYTHE_PILLBOXES[2], me = hgs(w).find(u => cellOf(u.x) === px && cellOf(u.z) === pz);
    me.x = center(px - 1); me.z = center(pz - 1);
    const foe = add(w, FOE, UK_INFANTRY, px - 6, pz - 6);
    while (w.tick < 1000 && !(foe.order === ORD_ATTACK && foe.target === me.id)) step(w, []);
    assert(foe.order === ORD_ATTACK && foe.target === me.id && me.hp > 0, 'fight: fixture — the section goes for the Home Guard standing outside the pillbox');
    me.x = center(px); me.z = center(pz); me.order = ORD_IDLE; me.path = [];
    const t0 = w.tick, hp = me.hp;
    while (w.tick < t0 + 2 * THINK15) step(w, []);
    assert(!(foe.alive && foe.order === ORD_ATTACK && foe.target === me.id), 'fight: once they are inside, a section already attacking them gives it up at its next think');
    while (w.tick < t0 + 400) step(w, []);
    assert(!foe.alive && me.hp === hp, `fight: and is killed walking past (${foe.hp}, ${me.hp}/${hp})`);
  }
  { // 審查：一整波還沒落地（守著）的時候也一樣放手（夾具：一頂很久才落地的傘）
    const w = calm(open()), [px, pz] = HYTHE_PILLBOXES[2], me = hgs(w).find(u => cellOf(u.x) === px && cellOf(u.z) === pz);
    me.x = center(px - 1); me.z = center(pz - 1);
    const foe = add(w, FOE, UK_INFANTRY, px - 6, pz - 6);
    while (w.tick < 1000 && !(foe.order === ORD_ATTACK && foe.target === me.id)) step(w, []);
    w.landing.air.chutes.push({ x: center(100), z: center(20), t: 5000, kind: UK_INFANTRY });   // 從這一步起守著
    step(w, []);
    assert(foe.order === ORD_ATTACK && foe.target === me.id && me.hp > 0 && w.landing.air.chutes.length === 1, 'fight: fixture — the section goes for the Home Guard outside, then a chute is still coming down (holding)');
    me.x = center(px); me.z = center(pz); me.order = ORD_IDLE; me.path = [];
    const t0 = w.tick;
    let held = 0;
    while (w.tick < t0 + 200) { step(w, []); if (w.tick >= t0 + 2 * THINK15 && foe.alive && foe.order === ORD_ATTACK && foe.target === me.id) held++; }
    assert.equal(held, 0, 'fight: while a wave is still coming down, a section attacking them also lets go at its next think');
  }
  { // 審查：布倫機槍車打的是子彈：擬真（ap）規則下也打不動裝甲車的側面
    for (const [kind, ap] of [[UK_CARRIER, 1], [UK_CARRIER, 0]]) {
      const w = createWorld(1944); step(w, [MAP, ...(ap ? [{ t: 'rules', ap: 1 }] : []), { t: 'landing', drop: 1, hd: 1 }, ECO1014]); calm(w);
      for (const u of w.units) if (u.alive && u.side === ME) { u.alive = false; u.hp = 0; }
      const me = add(w, ME, kind, 60, 100), car = add(w, FOE, UK_ARMORED_CAR, 63, 100);
      me.hullX = -SUB; me.hullZ = 0; car.hullX = 0; car.hullZ = SUB; car.holdFire = 1;
      const kinds = new Set();
      let fired = 0;
      for (let i = 0; i < 200; i++) { step(w, []); for (const e of w.events) { if (e.e === 'fire' && e.unit === me.id) fired++; if (e.e === 'impact') kinds.add(e.kind); } }   // 場上只有它開火（子彈同一步就落地，不看 w.shells）
      assert(fired > 5 && kinds.size === 1 && kinds.has(SHELL_SMALL), `fight: the carrier fires bullets, not shells (ap ${ap}: ${fired} shots, ${[...kinds]})`);
      assert(car.alive && car.hp >= UNIT_KINDS[UK_ARMORED_CAR].hp - 7, `fight: and does next to nothing to an armoured car's side (ap ${ap}: ${car.hp})`);
    }
  }
});

// 驗收 7：帶 hd 的局放著不守照樣失守；最笨的一直生產（連這兩種一起）照樣守得住，三個種子
group('win', () => {
  { const w = open(1944); while (w.tick < 40000 && w.winner < 0) step(w, []);
    assert(w.winner === FOE && !hqAlive(w, ME), `win: left alone the coast still falls (${w.tick})`); }
  const mix = [UK_TANK, UK_MG, UK_INFANTRY, UK_HG, UK_CARRIER];
  for (const seed of [1944, 7, 31]) {
    const w = open(seed);
    let i = 0, made = 0;
    while (w.tick < 40000 && w.winner < 0) {
      const cmds = [];
      if (w.tick % 100 === 0 && w.eco.queue[ME].length < 2) { const k = mix[i % mix.length]; if (w.eco.supply[ME] >= UNIT_KINDS[k].cost) { cmds.push({ t: 'produce', side: ME, kind: k }); i++; if (k === UK_HG || k === UK_CARRIER) made++; } }
      step(w, cmds);
    }
    assert(w.winner === ME && w.landing.wave === WAVES15.length && made > 0, `win: a defence that keeps producing, Home Guard and carriers too, holds (seed ${seed}: tick ${w.tick}, winner ${w.winner}, killed ${w.landing.killed}, made ${made})`);
  }
});

// 驗收 9：存檔——hd 只能是 1；沒有 hd 不能有 50、51（單位與佇列）；半路存、讀回接著跑，雜湊一樣
group('save', () => {
  const w = to(open(), 3000);
  w.eco.supply[ME] = 100; step(w, [{ t: 'produce', side: ME, kind: UK_CARRIER }, { t: 'produce', side: ME, kind: UK_HG }]); to(w, w.tick + 150);
  assert(w.units.some(u => u.kind === UK_CARRIER) && w.eco.queue[ME].includes(UK_HG), 'save: fixture — a carrier out and a Home Guard in the queue');
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w)))), a = structuredClone(w);
  assert(back, 'save: a game with hd reads back');
  for (let i = 0; i < 600; i++) { step(a, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(a), 'save: read back it plays on bit for bit');
  const snap = JSON.parse(JSON.stringify(encodeWorld(w)));
  const bad = (name, edit) => { const r = structuredClone(snap); edit(r); assert(decodeWorld(r) === null, `save: refused — ${name}`); };
  bad('hd 2', r => { r.landing.hd = 2; });
  bad('hd "1"', r => { r.landing.hd = '1'; });
  const noHd = r => { delete r.landing.hd; };
  bad('Home Guard without hd', r => { noHd(r); for (const u of r.units) if (u.kind === UK_CARRIER) u.kind = UK_TANK; r.eco.queue = r.eco.queue.map(q => q.filter(k => k !== UK_HG)); });
  bad('a carrier without hd', r => { noHd(r); for (const u of r.units) if (u.kind === UK_HG) u.kind = UK_INFANTRY; r.eco.queue = r.eco.queue.map(q => q.filter(k => k !== UK_HG)); });
  bad('a Home Guard queued without hd', r => { noHd(r); for (const u of r.units) if (u.kind === UK_HG) u.kind = UK_INFANTRY; else if (u.kind === UK_CARRIER) u.kind = UK_TANK; });
  { const r = structuredClone(snap); noHd(r); for (const u of r.units) if (u.kind === UK_HG) u.kind = UK_INFANTRY; else if (u.kind === UK_CARRIER) u.kind = UK_TANK; r.eco.queue = r.eco.queue.map(q => q.filter(k => k !== UK_HG));
    assert(decodeWorld(r), 'save: fixture — the same game without hd and without kinds 50 and 51 reads back'); }
  { const r = JSON.parse(JSON.stringify(encodeWorld(open(1944, null)))); r.landing.hd = 2; assert(decodeWorld(r) === null, 'save: refused — hd 2 even with no Home Guard about'); }
  const flat = JSON.parse(JSON.stringify(encodeWorld(open(1944, null))));
  flat.units.push({ ...flat.units.find(u => u.alive && u.side === ME), id: flat.units.length + 1, kind: UK_HG });
  assert(decodeWorld(flat) === null, 'save: refused — a Home Guard in coastal defence without hd');   // 不用 assert.equal：讀得回來時 actual 是整個世界
  const plain = createWorld(4); step(plain, [MAP, ECO1014]);
  const p = JSON.parse(JSON.stringify(encodeWorld(plain))); p.eco.queue[ME] = [UK_CARRIER];
  assert(decodeWorld(p) === null, 'save: refused — a carrier queued in an ordinary battle');
});

// 雜湊：hd 折進去
group('hash', () => {
  const w = open(), v = structuredClone(w);
  delete v.landing.hd;
  assert.notEqual(hashWorld(v), hashWorld(w), 'hash: hd is folded into the hash');
});

// 驗收 8 的接線（頁面的守衛在 homeDefence1017-browser）：閥、開局指令、紀錄、生產列、開局說明、cdp 的預設
group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes('startLanding(w, V.r1016 && V.r093 ? 1 : 0, V.r1017 ? 1 : 0, ...landingArgs18(q, V.r1018));'), 'wiring: the page sends hd only when the R1017 valve is on');
  assert(main.includes("...(w.landing.air ? { drop: 1 } : {}), ...(w.landing.hd ? { hd: 1 } : {}) });"), 'wiring: the record says hd when the game has it');
  assert(main.includes('...(V.r1017 ? home17Items() : [])'), 'wiring: the 本土防衛 group follows the valve');
  assert(main.includes('w.landing?.hd === 1, '), 'wiring: the start text knows about hd');
  assert(src('src/valves.ts').includes("get r1017() { return on('1017'); }"), 'wiring: ?noR1017=1 turns it off');
  const cdp = src('tools/cdp.mjs');
  assert(/const full1017 = \/\(\^\|&\)noR1017=\/\.test\(full1016\) \? full1016 : `\$\{full1016 \? full1016 \+ '&' : ''\}noR1017=1`;/.test(cdp) && /const full1018 = [^\n]*full1017/.test(cdp) && /const full1019 = [^\n]*full1018/.test(cdp) && /const full1020 = [^\n]*full1019/.test(cdp) && /const full1021 = [^\n]*full1020/.test(cdp) && /const full1022 = [^\n]*full1021/.test(cdp) && /const full1023 = [^\n]*full1022/.test(cdp) && /const full1024 = [^\n]*full1023/.test(cdp) && /const full1025 = [^\n]*full1024/.test(cdp) && /const full1026 = [^\n]*full1025/.test(cdp) && /const full1027 = [^\n]*full1026/.test(cdp) && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1017=1 unless a guard says otherwise');
  assert.deepEqual(home17Items().map(i => [i.kind, i.label, i.cost, i.group]), [[UK_HG, '本土防衛隊', 12, '本土防衛'], [UK_CARRIER, '布倫機槍車', 18, '本土防衛']], 'wiring: the 本土防衛 group lists the two, with the card\'s prices');
  const t = (hd) => startOrderText(MAP_HYTHE, true, undefined, 'drop', hd).goal;
  assert(t(true).includes('本土防衛隊') && t(true).includes('本土防衛') && !t(false).includes('本土防衛'), 'wiring: the start text mentions the Home Guard only with hd');
  assert(isCommand({ t: 'landing' }) && !isCommand({ t: 'landing', hd: 'yes' }), 'wiring: the net accepts landing with an integer hd only');
  const battle = src('src/render/battle.ts');
  assert(battle.includes('if (!this.sec89.has(u.kind) && u.kind === UK_HG) nm = this.squad21('), 'wiring: with R089 off the Home Guard is still drawn as men');
  assert(battle.includes('u.kind === UK_FLAME || u.kind === UK_HG || u.kind === UK_CARRIER) {'), 'wiring: the Home Guard and the carrier get the small-arms muzzle flash');
});

assert(groups > 0, `no group named ${only}`);
console.log(`homeDefence1017: ${groups} group(s) OK`);
