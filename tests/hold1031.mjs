// R1031 堅守（卡面 docs/tasks/R1031-堅守.md）：驗收 1–7 的模擬部分、頁面的純函式與接線。頁面在 tests/hold1031-browser.mjs，負面守衛在 tests/hold1031-negative.mjs。
// 用法：node tests/hold1031.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorld, hashWorld, center, cellOf, cellIdx, inGrid, blocks, wireAt, wireBlocks, ORD_IDLE, ORD_MOVE, TER_ROAD, TER_MUD, UK_MG, UK_ATGUN, UK_INFANTRY, UK_MORTAR, BK_SANDBAG, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { startZombies } from '../src/sim/zombies.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { trenchAt, trenchCells } from '../src/sim/trenches.ts';
import { TIME30, TIME31, ring30, around30, left30, minesLeft30, def30 } from '../src/sim/assault1030.ts';
import { away30, assault30 } from '../src/sim/ai1030.ts';
import { toggleHold31, holdMode31, holdLine31, holdGoal31, holdTitle31, holdSummary31 } from '../src/ui/hold1031.ts';
import { modeStep } from '../src/ui/startMenu.ts';
import { startOrderText } from '../src/ui/startOrder.ts';
import { saveTitle } from '../src/ui/saveGame.ts';
import { makeReport, newStats } from '../src/ui/report.ts';
import { ECO } from '../tools/duel.mjs';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿；距離與守軍照 R1030）
const CARD = { time: 18000, trench: 8, wire: 11, mine: 13, mortar: 4, gap: 6, space: 3, all: 8, mines: 24, post: 1,
  guards: [UK_MG, UK_ATGUN, UK_INFANTRY, UK_MG, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY] };
// 沒有 hold 的局：R1030 頭（01cf46d）量的雜湊（scratch 的 r1031/pin.mjs）：萊伊第五版對打、萊伊護送、萊伊攻堅、大河鎮攻堅
const PINS = {
  rye: 'e228044b 3d4e7762 a116e68e b99d7200 bf08aac9 86a5b6a6 2f79f63d 6b0dd72a 8f11e484 70f78c6d dcb64695 ef3e88f7',
  convoy: '7cb94b35 ad07e4a9 ffb008b9 3443a71f a3c276d8 9da9f3c7 a79223b8',
  assault: '2488c3ed 3350db56 68dbc383 b7d18193 6ee16251 b1f39a4b 3b2bed8a 09eca6a1 2b151e82 c168217f',
  town: 'a4aed17f 580ad9b1 86967757 49ed7e42 bbfc6bed e115defb 5eb66cd0 e0857377',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const hex = w => hashWorld(w).toString(16).padStart(8, '0');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hex(w)); } return h.join(' '); };
const MAPS = { 0: [], 1: [{ t: 'map', id: 1 }], 2: [{ t: 'map', id: 2, vegetation: 1 }], 3: [{ t: 'map', id: 3, vegetation: 1 }], 4: [{ t: 'map', id: 4, vegetation: 1 }], 5: [{ t: 'map', id: 5, vegetation: 1, sym: 1 }] };
const DUEL = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const make = (seed, map = 1, extra = [], eco = ECO1014) => { const w = createWorld(seed); step(w, [...MAPS[map], eco, { t: 'hold' }, ...extra]); return w; };
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const guardUnits = w => w.assault.guards.map(g => w.units[g.id - 1]);
// 敵方的步兵走得到嗎：從敵方指揮部旁邊（照 wireBlocks 擋步兵）找得到離玩家指揮部 TRENCH30 格以內的格
function footReach(w) {
  const from = hqAlive(w, FOE), hq = hqAlive(w, ME), seen = new Uint8Array(w.n * w.n), q = [];
  const open = (x, z) => inGrid(w, x, z) && !blocks(w, x, z) && !wireBlocks(w, x, z, UK_INFANTRY);
  for (let z = from.z - 1; z <= from.z + from.d; z++) for (let x = from.x - 1; x <= from.x + from.w; x++) if (open(x, z) && !seen[cellIdx(w, x, z)]) { seen[cellIdx(w, x, z)] = 1; q.push([x, z]); }
  for (let i = 0; i < q.length; i++) {
    const [x, z] = q[i];
    if (ring30(hq, x, z) < CARD.trench) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = z + dz; if (open(a, b) && !seen[cellIdx(w, a, b)]) { seen[cellIdx(w, a, b)] = 1; q.push([a, b]); } }
  }
  return false;
}

group('same', () => {
  const a = createWorld(4); step(a, [{ t: 'map', id: 1 }, ECO1014, ...DUEL]);
  assert.equal(run(a, 6000, 500), PINS.rye, 'same: a Rye AI duel without hold hashes as before');
  const b = createWorld(6); step(b, [{ t: 'map', id: 1 }, ECO1014, { t: 'convoy' }, ...DUEL]);
  assert.equal(run(b, 6000, 500), PINS.convoy, 'same: a Rye convoy duel hashes as before');
  const c = createWorld(7); step(c, [{ t: 'map', id: 1 }, ECO1014, { t: 'assault' }, ...DUEL]);
  assert.equal(run(c, 6000, 500), PINS.assault, 'same: a Rye assault duel (R1030) hashes as before');
  const d = createWorld(9); step(d, [{ t: 'map', id: 3, vegetation: 1 }, ECO1014, { t: 'assault' }, ...DUEL]);
  assert.equal(run(d, 4000, 500), PINS.town, 'same: a town assault duel (R1030) hashes as before');
});

group('flag', () => {
  assert(isCommand({ t: 'hold' }), 'flag: the net check takes hold');
  assert.deepEqual([TIME31, TIME30], [CARD.time, 24000], 'flag: fifteen minutes to hold (the assault keeps twenty)');
  const w = make(3);
  assert(w.assault && w.assault.hold === 1 && w.assault.until === CARD.time && def30(w) === ME, 'flag: hold after eco at tick 0 digs in around our HQ');
  const noEco = createWorld(3); step(noEco, [MAPS[1][0], { t: 'hold' }]);
  assert(!noEco.assault, 'flag: no eco, no hold');
  const late = createWorld(3); step(late, [MAPS[1][0], ECO1014]); step(late, [{ t: 'hold' }]);
  assert(!late.assault, 'flag: only at tick 0');
  const z = createWorld(3); startZombies(z); step(z, [ECO1014, { t: 'hold' }]);
  assert(!z.assault, 'flag: not in zombie defence');
  for (const first of ['convoy', 'points']) { const o = createWorld(3); step(o, [MAPS[1][0], ECO1014, { t: first }, { t: 'hold' }]); assert(!o.assault && o[first], `flag: not after ${first}`); }
  const a = createWorld(3); step(a, [MAPS[1][0], ECO1014, { t: 'assault' }, { t: 'hold' }]);
  assert(a.assault && !a.assault.hold, 'flag: not after assault');
  for (const after of ['convoy', 'points', 'bridgehead']) { const o = make(3, 1, [{ t: after }]); assert(o.assault && !o[after], `flag: ${after} after hold is ignored`); }
  const h2 = make(3, 1, [{ t: 'assault' }]), once = make(3);
  assert.equal(hex(h2), hex(once), 'flag: assault after hold is ignored');
  const twice = make(3, 1, [{ t: 'hold' }]);
  assert.equal(hex(twice), hex(once), 'flag: a second hold does nothing');
  const h = hex(once); delete once.assault.hold; assert.notEqual(hex(once), h, 'flag: the hash folds hold'); once.assault.hold = 1;
  assert.equal(hex(make(3)), hex(make(3)), 'flag: the same map and seed dig in the same way (no randomness)');
});

group('works', () => {
  for (const m of [0, 1, 2, 3, 4, 5]) for (const eco of [ECO, ECO1014]) {
    const w = make(3, m, [], eco), hq = hqAlive(w, ME), foe = hqAlive(w, FOE), tag = `map ${m}${eco === ECO ? '' : ' full'}`;
    assert(!(w.trenches?.segments ?? []).some(s => s.side === FOE) && !(w.wires?.segments ?? []).some(b => b.builtBy === FOE), `works: ${tag} — nothing dug for the enemy`);
    const tr = w.trenches.segments.filter(s => s.side === ME).flatMap(s => trenchCells(s));
    assert(tr.length >= 4, `works: ${tag} — our trenches dug (${tr.length} cells)`);
    for (const [x, z] of tr) {
      const t = w.ter[cellIdx(w, x, z)];
      assert(inGrid(w, x, z) && ring30(hq, x, z) === CARD.trench && t !== TER_ROAD && t !== TER_MUD && !blocks(w, x, z), `works: ${tag} — trench cell ${x},${z} on open ground ${CARD.trench} cells out from our HQ`);
    }
    const wires = w.wires.segments;
    assert(wires.length >= 8, `works: ${tag} — wire strung (${wires.length})`);
    for (const b of wires) assert(ring30(hq, b.x, b.z) === CARD.wire && w.ter[cellIdx(w, b.x, b.z)] !== TER_ROAD && b.builtBy === ME && b.hp === b.maxHp, `works: ${tag} — our wire ${b.x},${b.z} ${CARD.wire} cells out, off the road`);
    around30(hq, CARD.wire).forEach(([x, z], i) => { if (i % CARD.gap === CARD.gap - 1) assert(!wireAt(w, x, z), `works: ${tag} — every ${CARD.gap}th cell of the wire ring is a gap`); });
    assert(footReach(w), `works: ${tag} — enemy infantry can still walk to inside our trench line`);
    const mines = w.mines?.cells ?? [];
    if (eco === ECO) assert(!w.mines && w.assault.mines === 0, `works: ${tag} — no mines without the mine flag`);
    else {
      assert(mines.length >= 3 && mines.length <= CARD.mines && w.assault.mines === mines.length, `works: ${tag} — mines laid (${mines.length})`);   // 亂數村莊種子 3：玩家那一角的 13 格那一圈穿過房子，只擺得下 3 格
      for (const c of mines) assert(c.side === ME && c.left === 0 && c.seen === 0 && ring30(hq, c.x, c.z) === CARD.mine && ring30(foe, c.x, c.z) > 5 && (c.kind === 1) === (w.ter[cellIdx(w, c.x, c.z)] === TER_ROAD), `works: ${tag} — our mine ${c.x},${c.z}: hidden from the enemy, ${CARD.mine} cells out, anti-tank on the road`);
    }
  }
});

group('guards', () => {
  for (const m of [0, 1, 2, 3, 4, 5]) for (const eco of [ECO, ECO1014]) {
    const w = make(3, m, [], eco), hq = hqAlive(w, ME), s = w.assault, tag = `map ${m}${eco === ECO ? '' : ' full'}`;
    assert(s.guards.length >= 5 && s.guards.length <= CARD.all, `guards: ${tag} — a garrison (${s.guards.length})`);
    const us = guardUnits(w), kinds = us.map(u => u.kind);
    assert.deepEqual(kinds.slice(0, -1), CARD.guards.slice(0, kinds.length - 1), `guards: ${tag} — the trench posts go machine gun, AT gun, infantry, machine gun, infantry…`);
    assert.equal(kinds.at(-1), UK_MORTAR, `guards: ${tag} — and a mortar`);
    s.guards.forEach((g, i) => {
      const u = us[i];
      assert(u.side === ME && u.alive && cellOf(u.x) === g.x && cellOf(u.z) === g.z && u.order === ORD_IDLE, `guards: ${tag} — guard ${i} is ours and stands on its post`);
      assert.equal(ring30(hq, g.x, g.z), u.kind === UK_MORTAR ? CARD.mortar : CARD.trench, `guards: ${tag} — guard ${i} on the ${u.kind === UK_MORTAR ? 'mortar' : 'trench'} ring`);
      if (u.kind !== UK_MORTAR) {
        const bag = w.bags?.segments.find(b => b.x === g.x && b.z === g.z);
        if (u.kind === UK_MG && eco === ECO1014) assert(bag && bag.kind === BK_SANDBAG && bag.left === 0 && bag.hp === bag.maxHp && bag.builtBy === ME && !trenchAt(w, g.x, g.z), `guards: ${tag} — the machine gun sits behind a finished sandbag`);
        else assert(!bag && trenchAt(w, g.x, g.z), `guards: ${tag} — guard ${i} stands in the trench`);
      }
    });
    const trenchPosts = s.guards.slice(0, -1);
    for (const a of trenchPosts) for (const b of trenchPosts) if (a !== b) assert(cheb([a.x, a.z], [b.x, b.z]) >= CARD.space, `guards: ${tag} — posts are ${CARD.space} cells apart`);
    const foe = hqAlive(w, FOE), d2 = g => (g.x - foe.x) ** 2 + (g.z - foe.z) ** 2;
    assert(d2(trenchPosts[0]) <= Math.min(...trenchPosts.map(d2)), `guards: ${tag} — the first machine gun takes the post nearest the enemy HQ`);
  }
});

group('supply', () => {
  const w = make(3, 1, [], ECO), s0 = w.eco.supply.slice();
  while (w.tick < 2400) step(w, []);
  assert.deepEqual([w.eco.supply[ME] - s0[ME], w.eco.supply[FOE] - s0[FOE]], [59, 119], 'supply: ticks 1–2399 bring the besieged us 59 and the enemy 119');
});

group('win', () => {
  const w = make(3, 1, [], ECO);
  w.tick = CARD.time - 2; step(w, []);
  assert(w.tick === CARD.time - 1 && w.winner < 0, 'win: tick 17,999 still undecided');
  step(w, []);
  assert(w.tick === CARD.time && w.winner === ME, 'win: tick 18,000 our HQ stands — we held');
  const l = make(3, 1, [], ECO); l.tick = CARD.time - 1; hqAlive(l, ME).hp = 0; step(l, []);
  assert.equal(l.winner, FOE, 'win: losing our HQ on the last tick still loses');
  step(l, []); step(l, []);
  assert.equal(l.winner, FOE, 'win: decided once');
  const v = make(3, 1, [], ECO); hqAlive(v, FOE).hp = 0; step(v, []);
  assert.equal(v.winner, ME, 'win: taking the enemy HQ still wins');
});

group('ai', () => {
  const w = make(5, 3, [{ t: 'ai', side: 0, level: 2, v: 5 }]), st = w.ai.find(a => a.side === ME), foeSt = { ...st, side: FOE };
  assert.deepEqual([...(away30(w, st) ?? [])].sort(), w.assault.guards.map(g => g.id).sort(), 'ai: our garrison is hidden from our computer\'s tactics');
  assert.equal(away30(w, foeSt), null, 'ai: the attacking computer is not touched');
  const g0 = w.assault.guards[0], u0 = w.units[g0.id - 1];
  put(u0, center(g0.x + 3), center(g0.z));
  let o = new Map(); assault30(w, st, [], o);
  assert.deepEqual(o.get(u0.id), { t: 'move', side: ME, ids: [u0.id], x: g0.x, z: g0.z }, 'ai: a guard pulled off its post walks back');
  put(u0, center(g0.x), center(g0.z));
  u0.order = ORD_MOVE; o = new Map(); assault30(w, st, [], o);
  assert.deepEqual(o.get(u0.id), { t: 'stop', side: ME, ids: [u0.id] }, 'ai: a guard on its post that was sent off stops');
  const hq = hqAlive(w, ME), raider = w.units.find(u => u.alive && u.side === FOE);
  put(raider, center(hq.x - 2), center(hq.z - 2));
  const outside = w.units.find(u => u.alive && u.side === FOE && u !== raider); put(outside, center(hq.x - CARD.trench - 2), center(hq.z));
  o = new Map(); assault30(w, st, [outside], o);
  assert(![...o.values()].some(c => c && c.t === 'attack'), 'ai: attackers outside the trench line are left to the guns');
  o = new Map(); assault30(w, st, [raider, outside], o);
  assert(guardUnits(w).every(u => !u.alive || o.get(u.id)?.t === 'attack' && o.get(u.id).target === raider.id), 'ai: attackers inside the trench line draw the whole garrison');
  o = new Map(); assault30(w, foeSt, [], o);
  assert.equal(o.size, 0, 'ai: the enemy computer gets no garrison orders');
  // 第五版：玩家那一方的守軍待在崗位附近，直到有敵人進到戰壕那一圈
  const f = make(5, 3, DUEL), hf = hqAlive(f, ME);
  let strayed = 0;
  while (f.tick < 4000 && f.winner < 0) {
    step(f, []);
    if (f.units.some(u => u.alive && u.side === FOE && ring30(hf, cellOf(u.x), cellOf(u.z)) < CARD.trench + 2)) break;
    if (f.tick % 100 === 0) strayed += f.assault.guards.filter(g => { const u = f.units[g.id - 1]; return u.alive && cheb([cellOf(u.x), cellOf(u.z)], [g.x, g.z]) > CARD.post + 1; }).length;
  }
  assert.equal(strayed, 0, 'ai: the fifth computer keeps our garrison on post');
});

group('duel', () => {
  for (const [m, seed] of [[1, 2], [5, 1]]) {
    const w = make(seed, m, DUEL);
    while (w.winner < 0 && w.tick < CARD.time + 10) step(w, []);
    assert(w.winner === ME || w.winner === FOE, `duel: map ${m} seed ${seed} ends (${w.winner} at ${w.tick})`);
    assert(w.tick <= CARD.time, 'duel: never past the time limit');
  }
});

group('save', () => {
  const w = make(3, 3, DUEL);
  while (w.tick < 3000 && w.winner < 0) step(w, []);
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
  assert(back && hex(back) === hex(w), 'save: a mid-game save reads back to the same hash');
  for (let i = 0; i < 400; i++) { step(w, []); step(back, []); }
  assert.equal(hex(back), hex(w), 'save: and runs on the same');
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  assert(bad(() => {}), 'save: fixture — the untouched save reads');
  assert(bad(o => { o.assault.guards[0].id = o.units.findIndex(u => u.side === FOE && u.kind === UK_INFANTRY) + 1; }) === null, 'save: guards are our units');
  assert(bad(o => { o.assault.until = TIME30; }) === null, 'save: the time limit is fifteen minutes');
  assert(bad(o => { o.assault.hold = 2; }) === null, 'save: hold is 1');
  assert(bad(o => { delete o.assault.hold; }) === null, 'save: without hold the guards would be the enemy\'s');
});

group('page', () => {
  const q = new URLSearchParams('seed=4&mode=assault&stage=2');
  toggleHold31(q); assert.equal(q.toString(), 'seed=4&mode=hold', 'page: the hold key switches the mode to hold');
  toggleHold31(q); assert.equal(q.toString(), 'seed=4', 'page: pressed again it goes back to a normal battle');
  const w = createWorld(1), on = new URLSearchParams('mode=hold');
  assert(holdMode31(on, true, w), 'page: mode=hold with the valve on is a hold game');
  assert(!holdMode31(on, false, w), 'page: without the valve mode=hold is ignored');
  assert(!holdMode31(new URLSearchParams('mode=assault'), true, w), 'page: assault is not hold');
  const z = createWorld(1); startZombies(z); assert(!holdMode31(on, true, z), 'page: not in zombie defence');
  const g = make(1, 1, [], ECO), n = g.assault.guards.length;
  assert.equal(holdLine31(g), `堅守 · 還有 15:00 · 守軍 ${n}／${n}`, 'page: the status line counts down from fifteen minutes');
  g.tick = CARD.time - 61 * 20; g.units[g.assault.guards[0].id - 1].alive = false;
  assert.equal(holdLine31(g), `堅守 · 還有 1:01 · 守軍 ${n - 1}／${n}`, 'page: the status line counts the guards left');
  assert(['8 格', '11 格', '13 格', '8 個', '15 分鐘', '一半'].every(x => holdGoal31().includes(x)), 'page: the start order gives the card\'s numbers');
  const o = startOrderText(1, true, '普通', 'hold');
  assert(o.place.includes('堅守') && o.place.includes('普通') && o.goal === holdGoal31(), 'page: the start order says hold and the AI');
  assert.deepEqual([modeStep('battle', 'hold'), modeStep('hold', 'battle'), modeStep('hold', 'assault'), modeStep('assault', 'hold'), modeStep('convoy', 'hold'), modeStep('sandbox', 'hold'), modeStep('battle', 'assault')], ['hold-pick', 'hold-pick', 'hold-pick', 'hold-pick', 'hold-pick', 'sb-exit', 'assault-pick'], 'page: the menu reaches hold with its key');
  assert(saveTitle({ world: g, log: [], at: '', cam: null, stats: null }).startsWith('堅守 · '), 'page: the save title says hold');
  const r0 = make(1, 1, []), mines = minesLeft30(r0);
  assert.equal(mines, r0.assault.mines, 'page: mines left counts ours');
  r0.units[r0.assault.guards[1].id - 1].alive = false; r0.mines.cells.pop();
  r0.tick = 3000; r0.winner = ME;
  const st = newStats(r0); st.endTick = 2990;
  const r = makeReport(r0, st);
  assert.deepEqual(r.assault, { used: 2990, guards: r0.assault.guards.length - 1, all: r0.assault.guards.length, mines: mines - 1, laid: r0.assault.mines, hold: 1 }, 'page: the report carries time held, guards left and our mines left');
  assert.equal(left30(r0), r0.assault.guards.length - 1, 'page: guards left');
  assert.equal(holdTitle31(true) + holdTitle31(false), '守住陣地陣地失守', 'page: the report titles');
  assert.equal(holdSummary31({ used: 2990, guards: 3, all: 7, mines: 8, laid: 10 }), '守了 2:30 · 守軍剩 3／7 · 雷剩 8／10', 'page: the report line');
});

group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes("if (V.r019 && holdMode31(q, V.r1031, w)) issue({ t: 'hold' }); else if (V.r019 && assaultMode30(q, V.r1030, w))"), 'wiring: the battle start sends hold (after eco) before assault, convoy, points and the bridgehead');
  assert(main.includes("...(V.r1031 ? { hold: () => { toggleHold31(q); reset(); } } : {})"), 'wiring: the hold key resets into the mode');
  assert(main.includes("...(V.r1031 ? { hold: phase === 'build' && !w.sandbox, hd: holdMode31(q, V.r1031, w) } : {})"), 'wiring: the hold key shows while deploying');
  assert(main.includes("w.zombies ? 'zombies' : holdMode31(q, V.r1031, w) ? 'hold' : w.landing?.evac"), 'wiring: the start menu sees the hold mode');
  assert(main.includes('w.assault?.hold ? holdLine31(w) : w.assault ? assaultLine30(w)'), 'wiring: the status line shows the hold');
  assert(main.includes("|| (holdMode31(q, V.r1031, w) && 'hold')"), 'wiring: the start order says hold');
  assert(src('src/valves.ts').includes("get r1031() { return on('1031'); }"), 'wiring: the valve exists');
  assert(src('src/sim/step.ts').includes("if (cmd.t === 'hold') { start30(w, true); return; }"), 'wiring: the hold command digs in around our HQ');
  assert(src('src/ui/startMenu.ts').includes("...(el('hold-pick') ? ['hold' as const] : [])"), 'wiring: the start menu offers hold on every map');
  assert(src('src/ui/reportView.ts').includes('r.assault?.hold ? holdTitle31(r.winner === 0) : r.assault ? assaultTitle30'), 'wiring: the report title says hold');
  assert(src('src/ui/reportView.ts').includes('r.assault?.hold ? `<p class="survival">${holdSummary31(r.assault)}</p>`'), 'wiring: the report line says hold');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1031 = /(^|&)noR1031=/.test(full1030) ? full1030 : `${full1030 ? full1030 + '&' : ''}noR1031=1`;") && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /const url87 = [^\n]*full1036/.test(cdp), 'wiring: the cdp valve chain adds noR1031=1');
});

assert(groups > 0, `no group named ${only}`);
console.log(`hold1031: ${groups} group(s) OK`);
