// R1030 攻堅（卡面 docs/tasks/R1030-攻堅.md）：驗收 1–7 的模擬部分、頁面的純函式與接線。頁面在 tests/assault1030-browser.mjs，負面守衛在 tests/assault1030-negative.mjs。
// 用法：node tests/assault1030.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorld, hashWorld, center, cellOf, cellIdx, inGrid, blocks, wireAt, wireBlocks, ORD_IDLE, ORD_MOVE, ORD_ATTACK, TER_ROAD, TER_MUD, UK_MG, UK_ATGUN, UK_INFANTRY, UK_MORTAR, BK_SANDBAG, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { startZombies } from '../src/sim/zombies.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { trenchAt, trenchCells } from '../src/sim/trenches.ts';
import { TIME30, TRENCH30, WIRE30, MINE30, MORTAR30, GAP30, AP30, SPACE30, ALL30, GUARDS30, HALF30, ring30, around30, left30, minesLeft30 } from '../src/sim/assault1030.ts';
import { POST30, away30, assault30 } from '../src/sim/ai1030.ts';
import { toggleAssault30, assaultMode30, assaultLine30, assaultGoal30, assaultTitle30, assaultSummary30 } from '../src/ui/assault1030.ts';
import { modeStep } from '../src/ui/startMenu.ts';
import { startOrderText } from '../src/ui/startOrder.ts';
import { saveTitle } from '../src/ui/saveGame.ts';
import { makeReport, newStats } from '../src/ui/report.ts';
import { ECO } from '../tools/duel.mjs';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const CARD = { time: 24000, trench: 8, wire: 11, mine: 13, mortar: 4, gap: 6, ap: 3, space: 3, all: 8, mines: 24, post: 1, half: 2,
  guards: [UK_MG, UK_ATGUN, UK_INFANTRY, UK_MG, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY] };
// 沒有 assault 的局：R1029 頭（6263968）量的雜湊（scratch 的 r1030/pin.mjs）：萊伊第五版對打、萊伊護送、大河鎮奪點
const PINS = {
  rye: 'e228044b 3d4e7762 a116e68e b99d7200 bf08aac9 86a5b6a6 2f79f63d 6b0dd72a 8f11e484 70f78c6d dcb64695 ef3e88f7',
  convoy: '7cb94b35 ad07e4a9 ffb008b9 3443a71f a3c276d8 9da9f3c7 a79223b8',
  points: 'e0e188ac 4527a7fd c1a7460b 5612c0fb 31a526ee d448f91f e2cc2111 ede40fac',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const hex = w => hashWorld(w).toString(16).padStart(8, '0');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hex(w)); } return h.join(' '); };
const MAPS = { 0: [], 1: [{ t: 'map', id: 1 }], 2: [{ t: 'map', id: 2, vegetation: 1 }], 3: [{ t: 'map', id: 3, vegetation: 1 }], 4: [{ t: 'map', id: 4, vegetation: 1 }], 5: [{ t: 'map', id: 5, vegetation: 1, sym: 1 }] };
const DUEL = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const make = (seed, map = 1, extra = [], eco = ECO1014) => { const w = createWorld(seed); step(w, [...MAPS[map], eco, { t: 'assault' }, ...extra]); return w; };
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const guardUnits = w => w.assault.guards.map(g => w.units[g.id - 1]);
// 徒步的走得到嗎：從玩家指揮部旁邊（四鄰、八鄰都算，照 wireBlocks 擋步兵）找得到離敵方指揮部 TRENCH30 格以內的格
function footReach(w) {
  const home = hqAlive(w, ME), hq = hqAlive(w, FOE), seen = new Uint8Array(w.n * w.n), q = [];
  const open = (x, z) => inGrid(w, x, z) && !blocks(w, x, z) && !wireBlocks(w, x, z, UK_INFANTRY);
  for (let z = home.z - 1; z <= home.z + home.d; z++) for (let x = home.x - 1; x <= home.x + home.w; x++) if (open(x, z) && !seen[cellIdx(w, x, z)]) { seen[cellIdx(w, x, z)] = 1; q.push([x, z]); }
  for (let i = 0; i < q.length; i++) {
    const [x, z] = q[i];
    if (ring30(hq, x, z) < CARD.trench) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = z + dz; if (open(a, b) && !seen[cellIdx(w, a, b)]) { seen[cellIdx(w, a, b)] = 1; q.push([a, b]); } }
  }
  return false;
}

group('same', () => {
  const a = createWorld(4); step(a, [{ t: 'map', id: 1 }, ECO1014, ...DUEL]);
  assert.equal(run(a, 6000, 500), PINS.rye, 'same: a Rye AI duel without assault hashes as before');
  const b = createWorld(6); step(b, [{ t: 'map', id: 1 }, ECO1014, { t: 'convoy' }, ...DUEL]);
  assert.equal(run(b, 6000, 500), PINS.convoy, 'same: a Rye convoy duel hashes as before');
  const c = createWorld(8); step(c, [{ t: 'map', id: 3, vegetation: 1 }, ECO1014, { t: 'points' }, ...DUEL]);
  assert.equal(run(c, 4000, 500), PINS.points, 'same: a town points duel hashes as before');
});

group('flag', () => {
  assert(isCommand({ t: 'assault' }), 'flag: the net check takes assault');
  assert.deepEqual([TIME30, TRENCH30, WIRE30, MINE30, MORTAR30, GAP30, AP30, SPACE30, ALL30, HALF30, [...GUARDS30]], [CARD.time, CARD.trench, CARD.wire, CARD.mine, CARD.mortar, CARD.gap, CARD.ap, CARD.space, CARD.all, CARD.half, CARD.guards], 'flag: the numbers are the card\'s');
  const w = make(3);
  assert(w.assault && w.assault.until === CARD.time, 'flag: assault after eco at tick 0 digs in');
  const noEco = createWorld(3); step(noEco, [MAPS[1][0], { t: 'assault' }]);
  assert(!noEco.assault, 'flag: no eco, no assault');
  const late = createWorld(3); step(late, [MAPS[1][0], ECO1014]); step(late, [{ t: 'assault' }]);
  assert(!late.assault, 'flag: only at tick 0');
  const z = createWorld(3); startZombies(z); step(z, [ECO1014, { t: 'assault' }]);
  assert(!z.assault, 'flag: not in zombie defence');
  for (const first of ['convoy', 'points']) { const o = createWorld(3); step(o, [MAPS[1][0], ECO1014, { t: first }, { t: 'assault' }]); assert(!o.assault && o[first], `flag: not after ${first}`); }
  for (const after of ['convoy', 'points', 'bridgehead']) { const o = make(3, 1, [{ t: after }]); assert(o.assault && !o[after], `flag: ${after} after assault is ignored`); }
  const twice = make(3, 1, [{ t: 'assault' }]), once = make(3);   // 同一步（第 0 步）送兩次：第二次不再擺
  assert.equal(hex(twice), hex(once), 'flag: a second assault does nothing');
  const h = hex(once); once.assault.guards[0].x++; assert.notEqual(hex(once), h, 'flag: the hash folds the assault'); once.assault.guards[0].x--;
  const again = make(3); assert.equal(hex(again), hex(make(3)), 'flag: the same map and seed dig in the same way (no randomness)');
});

group('works', () => {
  for (const m of [0, 1, 2, 3, 4, 5]) for (const eco of [ECO, ECO1014]) {
    const w = make(3, m, [], eco), hq = hqAlive(w, FOE), home = hqAlive(w, ME), tag = `map ${m}${eco === ECO ? '' : ' full'}`;
    const tr = w.trenches.segments.filter(s => s.side === FOE).flatMap(s => trenchCells(s));
    assert(tr.length >= 4, `works: ${tag} — trenches dug (${tr.length} cells)`);
    for (const [x, z] of tr) {
      const t = w.ter[cellIdx(w, x, z)];
      assert(inGrid(w, x, z) && ring30(hq, x, z) === CARD.trench && t !== TER_ROAD && t !== TER_MUD && !blocks(w, x, z), `works: ${tag} — trench cell ${x},${z} on open ground ${CARD.trench} cells out`);
    }
    const wires = w.wires.segments;
    assert(wires.length >= 8, `works: ${tag} — wire strung (${wires.length})`);
    for (const b of wires) assert(ring30(hq, b.x, b.z) === CARD.wire && w.ter[cellIdx(w, b.x, b.z)] !== TER_ROAD && b.builtBy === FOE && b.hp === b.maxHp, `works: ${tag} — wire ${b.x},${b.z} ${CARD.wire} cells out, off the road`);
    around30(hq, CARD.wire).forEach(([x, z], i) => { if (i % CARD.gap === CARD.gap - 1) assert(!wireAt(w, x, z), `works: ${tag} — every ${CARD.gap}th cell of the wire ring is a gap`); });
    assert(footReach(w), `works: ${tag} — infantry can still walk from our HQ to inside the trench line`);
    const mines = w.mines?.cells ?? [];
    if (eco === ECO) assert(!w.mines && w.assault.mines === 0, `works: ${tag} — no mines without the mine flag`);
    else {
      assert(mines.length >= 6 && mines.length <= CARD.mines && w.assault.mines === mines.length, `works: ${tag} — mines laid (${mines.length})`);
      for (const c of mines) assert(c.side === FOE && c.left === 0 && c.seen === 0 && ring30(hq, c.x, c.z) === CARD.mine && ring30(home, c.x, c.z) > 5 && (c.kind === 1) === (w.ter[cellIdx(w, c.x, c.z)] === TER_ROAD), `works: ${tag} — mine ${c.x},${c.z}: hidden, ${CARD.mine} cells out, anti-tank on the road`);
    }
  }
});

group('guards', () => {
  for (const m of [0, 1, 2, 3, 4, 5]) for (const eco of [ECO, ECO1014]) {
    const w = make(3, m, [], eco), hq = hqAlive(w, FOE), s = w.assault, tag = `map ${m}${eco === ECO ? '' : ' full'}`;
    assert(s.guards.length >= 5 && s.guards.length <= CARD.all, `works: ${tag} — a garrison (${s.guards.length})`);
    const us = guardUnits(w), kinds = us.map(u => u.kind);
    assert.deepEqual(kinds.slice(0, -1), CARD.guards.slice(0, kinds.length - 1), `guards: ${tag} — the trench posts go machine gun, AT gun, infantry, machine gun, infantry…`);
    assert.equal(kinds.at(-1), UK_MORTAR, `guards: ${tag} — and a mortar`);
    s.guards.forEach((g, i) => {
      const u = us[i];
      assert(u.side === FOE && u.alive && cellOf(u.x) === g.x && cellOf(u.z) === g.z && u.order === ORD_IDLE, `guards: ${tag} — guard ${i} stands on its post`);
      assert.equal(ring30(hq, g.x, g.z), u.kind === UK_MORTAR ? CARD.mortar : CARD.trench, `guards: ${tag} — guard ${i} on the ${u.kind === UK_MORTAR ? 'mortar' : 'trench'} ring`);
      if (u.kind !== UK_MORTAR) {
        const bag = w.bags?.segments.find(b => b.x === g.x && b.z === g.z);
        if (u.kind === UK_MG && eco === ECO1014) assert(bag && bag.kind === BK_SANDBAG && bag.left === 0 && bag.hp === bag.maxHp && bag.builtBy === FOE && !trenchAt(w, g.x, g.z), `guards: ${tag} — the machine gun sits behind a finished sandbag`);
        else assert(!bag && trenchAt(w, g.x, g.z), `guards: ${tag} — guard ${i} stands in the trench`);
      }
    });
    const trenchPosts = s.guards.slice(0, -1);
    for (const a of trenchPosts) for (const b of trenchPosts) if (a !== b) assert(cheb([a.x, a.z], [b.x, b.z]) >= CARD.space, `guards: ${tag} — posts are ${CARD.space} cells apart`);
    const home = hqAlive(w, ME), d2 = g => (g.x - home.x) ** 2 + (g.z - home.z) ** 2;
    assert(d2(trenchPosts[0]) <= Math.min(...trenchPosts.map(d2)), `guards: ${tag} — the first machine gun takes the post nearest our HQ`);
  }
  assert(!make(3, 1, [], ECO).bags, 'guards: without the sandbag flag no sandbags');
});

group('supply', () => {
  const w = make(3, 1, [], ECO), s0 = w.eco.supply.slice();
  while (w.tick < 2400) step(w, []);
  assert.deepEqual([w.eco.supply[ME] - s0[ME], w.eco.supply[FOE] - s0[FOE]], [119, 59], 'supply: ticks 1–2399 bring us 119 and the besieged enemy 59');
  const o = createWorld(3); step(o, [MAPS[1][0], ECO]); const o0 = o.eco.supply.slice();
  while (o.tick < 2400) step(o, []);
  assert.deepEqual([o.eco.supply[ME] - o0[ME], o.eco.supply[FOE] - o0[FOE]], [119, 119], 'supply: without assault both sides get the full income');
  const r = make(3, 1, [{ t: 'rules', income: 1 }], ECO), r0 = r.eco.supply.slice();
  while (r.tick < 2400) step(r, []);
  assert(r.eco.supply[FOE] - r0[FOE] < r.eco.supply[ME] - r0[ME] && r.eco.supply[FOE] - r0[FOE] > 0, 'supply: a slow-income rule halves the enemy too');
});

group('win', () => {
  const w = make(3, 1, [], ECO);
  w.tick = CARD.time - 2; step(w, []);
  assert(w.tick === CARD.time - 1 && w.winner < 0, 'win: tick 23,999 still undecided');
  step(w, []);
  assert(w.tick === CARD.time && w.winner === FOE, 'win: tick 24,000 the enemy holds — the assault failed');
  const v = make(3, 1, [], ECO), hq = hqAlive(v, FOE);
  v.tick = CARD.time - 1; hq.hp = 0; step(v, []);
  assert.equal(v.winner, ME, 'win: taking the enemy HQ wins even on the last tick');
  step(v, []); step(v, []);
  assert.equal(v.winner, ME, 'win: decided once');
  const l = make(3, 1, [], ECO); hqAlive(l, ME).hp = 0; step(l, []);
  assert.equal(l.winner, FOE, 'win: losing our HQ still loses');
});

group('ai', () => {
  assert.equal(POST30, CARD.post, 'ai: the number is the card\'s');
  const w = make(5, 3, [{ t: 'ai', side: 1, level: 2, v: 5 }]), st = w.ai.find(a => a.side === FOE), mine = { ...st, side: ME };
  assert.deepEqual([...away30(w, st)].sort(), w.assault.guards.map(g => g.id).sort(), 'ai: the garrison is hidden from the first AI\'s tactics');
  assert.equal(away30(w, mine), null, 'ai: the attacking computer is not touched');
  const g0 = w.assault.guards[0], u0 = w.units[g0.id - 1];
  // 拉離崗位 3 格：走回去
  put(u0, center(g0.x - 3), center(g0.z));
  let o = new Map(); assault30(w, st, [], o);
  assert.deepEqual(o.get(u0.id), { t: 'move', side: FOE, ids: [u0.id], x: g0.x, z: g0.z }, 'ai: a guard pulled off its post walks back');
  // 在崗位上：不動
  put(u0, center(g0.x), center(g0.z));
  o = new Map(); assault30(w, st, [], o);
  assert(o.has(u0.id) && o.get(u0.id) === null, 'ai: a guard on its post stays put');
  u0.order = ORD_MOVE; o = new Map(); assault30(w, st, [], o);
  assert.deepEqual(o.get(u0.id), { t: 'stop', side: FOE, ids: [u0.id] }, 'ai: a guard on its post that was sent off stops');
  // 進了戰壕那一圈：反擊最近的
  const hq = hqAlive(w, FOE), raider = w.units.find(u => u.alive && u.side === ME);
  put(raider, center(hq.x + hq.w + 2), center(hq.z + hq.d + 2));
  const outside = w.units.find(u => u.alive && u.side === ME && u !== raider); put(outside, center(hq.x + hq.w + CARD.trench + 2), center(hq.z));
  o = new Map(); assault30(w, st, [outside], o);
  assert(![...o.values()].some(c => c && c.t === 'attack'), 'ai: attackers outside the trench line are left to the guns');
  o = new Map(); assault30(w, st, [raider, outside], o);
  assert(guardUnits(w).every(u => !u.alive || o.get(u.id)?.t === 'attack' && o.get(u.id).target === raider.id), 'ai: attackers inside the trench line draw the whole garrison');
  // 舊版不管
  const old = make(5, 3, [{ t: 'ai', side: 1, level: 2, v: 4 }]);
  let moved = 0;
  while (old.tick < 3000) { step(old, []); moved += guardUnits(old).filter(u => u.alive && u.order === ORD_MOVE).length; }
  assert(moved > 0, 'ai: an older computer uses the garrison like any other troops');
  // 第五版：守軍待在崗位附近，直到有人進到戰壕那一圈
  const f = make(5, 3, DUEL), hf = hqAlive(f, FOE);
  let strayed = 0;
  while (f.tick < 4000 && f.winner < 0) {
    step(f, []);
    if (f.units.some(u => u.alive && u.side === ME && ring30(hf, cellOf(u.x), cellOf(u.z)) < CARD.trench + 2)) break;
    if (f.tick % 100 === 0) strayed += f.assault.guards.filter(g => { const u = f.units[g.id - 1]; return u.alive && cheb([cellOf(u.x), cellOf(u.z)], [g.x, g.z]) > CARD.post + 1; }).length;
  }
  assert.equal(strayed, 0, 'ai: the fifth computer keeps its garrison on post');
});

group('duel', () => {
  for (const [m, seed] of [[1, 2], [3, 2]]) {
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
  // 多出來的守軍：複製一個敵方步兵當新單位（存檔裡空著的敵方步兵不一定夠）
  assert(bad(o => { const inf = o.units.find(u => u.side === FOE && u.kind === UK_INFANTRY); while (o.assault.guards.length <= CARD.all) { o.units.push({ ...inf, id: o.units.length + 1 }); o.assault.guards.push({ ...o.assault.guards[0], id: o.units.length }); } }) === null, 'save: at most eight guards');
  assert(bad(o => { o.assault.guards[0].id = o.units.findIndex(u => u.side === ME && u.kind === UK_INFANTRY) + 1; }) === null, 'save: guards are enemy units');
  assert(bad(o => { o.assault.guards[1].id = o.assault.guards[0].id; }) === null, 'save: each guard once');
  assert(bad(o => { o.assault.until += 1; }) === null, 'save: the time limit is twenty minutes');
  assert(bad(o => { o.assault.guards[0].x = o.n; }) === null, 'save: posts on the map');
  assert(bad(o => { o.assault.mines = CARD.mines + 1; }) === null, 'save: at most 24 mines laid');
  assert(bad(o => { o.convoy = { gates: [[0, 0], [1, 1]], goal: [2, 2], next: 1200, trucks: [], delivered: 0, lost: 0 }; }) === null, 'save: not together with a convoy');
  assert(bad(o => { delete o.eco; }) === null, 'save: needs eco');
});

group('page', () => {
  const q = new URLSearchParams('seed=4&mode=convoy&stage=2');
  toggleAssault30(q); assert.equal(q.toString(), 'seed=4&mode=assault', 'page: the assault key switches the mode to assault');
  toggleAssault30(q); assert.equal(q.toString(), 'seed=4', 'page: pressed again it goes back to a normal battle');
  const w = createWorld(1), on = new URLSearchParams('mode=assault');
  assert(assaultMode30(on, true, w), 'page: mode=assault with the valve on is an assault game');
  assert(!assaultMode30(on, false, w), 'page: without the valve mode=assault is ignored');
  assert(!assaultMode30(new URLSearchParams('mode=points'), true, w), 'page: another mode is not assault');
  const z = createWorld(1); startZombies(z); assert(!assaultMode30(on, true, z), 'page: not in zombie defence');
  const g = make(1, 1, [], ECO), n = g.assault.guards.length;
  assert.equal(assaultLine30(g), `攻堅 · 還有 20:00 · 守軍 ${n}／${n}`, 'page: the status line counts down from twenty minutes');
  g.tick = CARD.time - 61 * 20; g.units[g.assault.guards[0].id - 1].alive = false;
  assert.equal(assaultLine30(g), `攻堅 · 還有 1:01 · 守軍 ${n - 1}／${n}`, 'page: the status line counts the guards left');
  assert.equal(left30(g), n - 1, 'page: guards left');
  assert(['8 格', '11 格', '13 格', '8 個', '20 分鐘', '一半'].every(x => assaultGoal30().includes(x)), 'page: the start order gives the card\'s numbers');
  const o = startOrderText(1, true, '普通', 'assault');
  assert(o.place.includes('攻堅') && o.place.includes('普通') && o.goal === assaultGoal30(), 'page: the start order says assault and the AI');
  assert.deepEqual([modeStep('battle', 'assault'), modeStep('assault', 'battle'), modeStep('assault', 'zombies'), modeStep('convoy', 'assault'), modeStep('points', 'assault'), modeStep('sandbox', 'assault'), modeStep('convoy', 'points')], ['assault-pick', 'assault-pick', 'assault-pick', 'assault-pick', 'assault-pick', 'sb-exit', 'points-pick'], 'page: the menu reaches assault with its key');
  assert(saveTitle({ world: g, log: [], at: '', cam: null, stats: null }).startsWith('攻堅 · '), 'page: the save title says assault');
  const r0 = make(1, 1, []), mines = minesLeft30(r0);
  r0.units[r0.assault.guards[1].id - 1].alive = false; r0.mines.cells.pop();
  r0.tick = 3000; r0.winner = ME;
  const st = newStats(r0); st.endTick = 2990;
  const r = makeReport(r0, st);
  assert.deepEqual(r.assault, { used: 2990, guards: r0.assault.guards.length - 1, all: r0.assault.guards.length, mines: mines - 1, laid: r0.assault.mines }, 'page: the report carries time used, guards left and mines left');
  assert.equal(assaultTitle30(true) + assaultTitle30(false), '攻下陣地攻勢失敗', 'page: the report titles');
  assert.equal(assaultSummary30({ used: 2990, guards: 3, all: 7, mines: 8, laid: 10 }), '用了 2:30 · 守軍剩 3／7 · 雷剩 8／10', 'page: the report line');
});

group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes("if (V.r019 && assaultMode30(q, V.r1030, w)) issue({ t: 'assault' }); else if (V.r019 && convoyMode24(q, V.r1024, w))"), 'wiring: the battle start sends assault (after eco) before convoy, points and the bridgehead');
  assert(main.includes("...(V.r1030 ? { assault: () => { toggleAssault30(q); reset(); } } : {})"), 'wiring: the assault key resets into the mode');
  assert(main.includes("...(V.r1030 ? { assault: phase === 'build' && !w.sandbox, as: assaultMode30(q, V.r1030, w) } : {})"), 'wiring: the assault key shows while deploying');
  assert(main.includes("rye: V.r026, ...(assaultMode30(q, V.r1030, w) ? { mode: 'assault' as const } : {}) })"), 'wiring: the start menu sees the assault mode');
  assert(main.includes('w.assault ? assaultLine30(w) : w.convoy'), 'wiring: the status line shows the assault');
  assert(main.includes("|| (assaultMode30(q, V.r1030, w) && 'assault')"), 'wiring: the start order says assault');
  assert(src('src/valves.ts').includes("get r1030() { return on('1030'); }"), 'wiring: the valve exists');
  assert(src('src/sim/ai2.ts').includes('if (st.five && w.assault) assault30(w, st, seen, override);'), 'wiring: the fifth AI holds the trench line');
  assert(src('src/sim/ai1024.ts').includes('w.assault ? away30(w, st) : w.convoy ?'), 'wiring: the garrison is hidden from the first AI\'s tactics');
  assert(src('src/sim/eco.ts').includes('if (w.assault) e.supply[side] -= half30(w, side, incomeTicks(w) || ECO_INCOME_TICKS);'), 'wiring: the besieged enemy gets half the income');
  assert(src('src/ui/startMenu.ts').includes("...(el('assault-pick') ? ['assault' as const] : [])"), 'wiring: the start menu offers assault on every map');
  assert(src('src/ui/reportView.ts').includes('r.assault ? assaultTitle30(r.winner === 0)'), 'wiring: the report title says assault');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1030 = /(^|&)noR1030=/.test(full1029) ? full1029 : `${full1029 ? full1029 + '&' : ''}noR1030=1`;") && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /const url87 = [^\n]*full1036/.test(cdp), 'wiring: the cdp valve chain adds noR1030=1');
});

assert(groups > 0, `no group named ${only}`);
console.log(`assault1030: ${groups} group(s) OK`);
