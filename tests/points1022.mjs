// R1022 奪點戰（卡面 docs/tasks/R1022-奪點戰.md）：驗收 1–6 的模擬部分、頁面的純函式與接線。頁面在 tests/points1022-browser.mjs，負面守衛在 tests/points1022-negative.mjs。
// 用法：node tests/points1022.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorld, hashWorld, center, cellIdx, inGrid, blocks, waterAt, wireAt, SUB, ORD_IDLE, ORD_MOVE, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { startZombies } from '../src/sim/zombies.ts';
import { createSandboxWorld } from '../src/sim/sandbox.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { POINTS22, SCORE22, DRAIN22, R22, spots22, held22 } from '../src/sim/points1022.ts';
import { START22, HOLD22, SQUAD22 } from '../src/sim/ai1022.ts';
import { CAPTURE_TICKS, SUPPLY_TICKS } from '../src/sim/bridgehead.ts';
import { togglePoints22, pointsMode22, pointsLine22, pointsGoal22, pointsTitle22, pointsSummary22, pointColor22 } from '../src/ui/points1022.ts';
import { modeStep } from '../src/ui/startMenu.ts';
import { startOrderText } from '../src/ui/startOrder.ts';
import { saveTitle } from '../src/ui/saveGame.ts';
import { makeReport, newStats } from '../src/ui/report.ts';
import { ECO } from '../tools/duel.mjs';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const CARD = { points: 3, score: 500, drain: 40, radius: 4 * 256, capture: 100, supply: 200, start: 1200, hold: [0, 0, 1, 1], squad: [0, 1, 2, 3] };
// 沒有 points 的局：R1021 頭（b4150c6）量的雜湊（scratch 的 pins.mjs）：萊伊電腦第五版對第五版、海斯帶橋頭據點的困難對困難
const PINS = {
  rye: '2dcd2c07 cbef74e6 e7b778db f70685f1 c86d49a4 d58341dc ec687b01 3f5ce14c ec25de91 73c01012 f91bda29 c79ffba1 148f949a',
  hythe: '4a4d60f0 c48a42d7 002a93e9 93c93e78',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const MAPS = { 0: [], 1: [{ t: 'map', id: 1 }], 2: [{ t: 'map', id: 2, vegetation: 1 }], 3: [{ t: 'map', id: 3, vegetation: 1 }], 4: [{ t: 'map', id: 4, vegetation: 1 }], 5: [{ t: 'map', id: 5, vegetation: 1, sym: 1 }] };
const make = (seed, map = 1, extra = []) => { const w = createWorld(seed); step(w, [...MAPS[map], ECO, { t: 'points' }, ...extra]); return w; };
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
// 實驗場：萊伊、奪點；只留我方 a 號與敵方 b 號（都不開火），其他都拿掉；兩座指揮部照舊
function lab(seed = 7) {
  const w = make(seed), a = w.units.find(u => u.alive && u.side === ME), b = w.units.find(u => u.alive && u.side === FOE);
  for (const u of w.units) { if (u !== a && u !== b) { u.alive = false; u.hp = 0; } u.cooldown = 1e9; }
  put(a, center(30), center(2)); put(b, center(2), center(30));   // 兩個角落，離三個據點都遠
  w.events = [];
  return { w, a, b };
}
const at = (w, i) => [center(w.points.pts[i].x), center(w.points.pts[i].z)];

group('same', () => {
  const r = createWorld(22); step(r, [{ t: 'map', id: 1 }, ECO1014, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
  assert.equal(run(r, 4000, 250), PINS.rye, 'same: a Rye AI duel without points hashes as before');
  const h = createWorld(5); step(h, [{ t: 'map', id: 5, vegetation: 1, sym: 1 }, ECO1014, { t: 'bridgehead' }, { t: 'ai', side: 1, level: 3, v: 5 }, { t: 'ai', side: 0, level: 3, v: 5 }]);
  assert.equal(run(h, 6000, 1500), PINS.hythe, 'same: a Hythe bridgehead duel without points hashes as before');
});

group('flag', () => {
  assert(isCommand({ t: 'points' }), 'flag: the net check takes points');
  const w = make(3);
  assert.equal(w.points?.pts.length, CARD.points, 'flag: points after eco at tick 0 sets up three points');
  assert.deepEqual([w.points.score, w.points.caps, w.points.clock], [[CARD.score, CARD.score], [0, 0], 1], 'flag: 500 each, nothing taken, the drain clock ran the first step');
  assert(w.points.pts.every(p => p.owner === -1 && p.claimant === -1 && p.progress === 0 && p.supplyTicks === 0), 'flag: all three start neutral');
  const noEco = createWorld(3); step(noEco, [{ t: 'map', id: 1 }, { t: 'points' }]);
  assert.equal(noEco.points, undefined, 'flag: no points without eco');
  const late = createWorld(3); step(late, [{ t: 'map', id: 1 }, ECO]); step(late, [{ t: 'points' }]);
  assert.equal(late.points, undefined, 'flag: no points after tick 0');
  const z = createWorld(3); startZombies(z); step(z, [ECO, { t: 'points' }]);
  assert(z.zombies && z.points === undefined, 'flag: no points in zombie defence');
  const l = createWorld(3); step(l, [MAPS[5][0], { t: 'landing' }, ECO, { t: 'points' }]);
  assert(l.landing && l.points === undefined, 'flag: no points in coastal defence');
  const sb = createSandboxWorld(3); step(sb, [ECO, { t: 'points' }]);
  assert.equal(sb.points, undefined, 'flag: no points in the sandbox');
  const bh = createWorld(3); step(bh, [MAPS[5][0], ECO, { t: 'bridgehead' }, { t: 'points' }]);
  assert(bh.bridgehead && bh.points === undefined, 'flag: a bridgehead game takes no points');
  const pb = createWorld(3); step(pb, [MAPS[5][0], ECO, { t: 'points' }, { t: 'bridgehead' }]);
  assert(pb.points && pb.bridgehead === undefined, 'flag: a points game takes no bridgehead');
  const again = make(3), twin = make(3); step(again, [{ t: 'points' }]); step(twin, []);
  assert.equal(hashWorld(again), hashWorld(twin), 'flag: a second points command changes nothing');
  const h0 = hashWorld(w), bump = (f) => { const c = structuredClone(w); f(c.points); return hashWorld(c); };
  assert.notEqual(bump(s => { s.score[1]--; }), h0, 'hash: the score is in the hash');
  assert.notEqual(bump(s => { s.caps[0]++; }), h0, 'hash: the capture count is in the hash');
  assert.notEqual(bump(s => { s.clock++; }), h0, 'hash: the drain clock is in the hash');
  assert.notEqual(bump(s => { s.pts[2].owner = 1; }), h0, 'hash: each point\'s owner is in the hash');
  assert.notEqual(bump(s => { s.pts[1].progress = 3; s.pts[1].claimant = 0; }), h0, 'hash: the capture progress is in the hash');
});

group('place', () => {
  for (const map of [0, 1, 2, 3, 4, 5]) {
    const w = make(1, map), pts = w.points?.pts ?? [];
    assert.equal(pts.length, CARD.points, `place: map ${map} has three points`);
    assert.equal(new Set(pts.map(p => cellIdx(w, p.x, p.z))).size, 3, `place: map ${map} — three different cells`);
    // 從玩家指揮部走得到（四鄰、不穿房子與水；跟程式分開寫一份）
    const hq = hqAlive(w, ME), seen = new Uint8Array(w.n * w.n), q = [];
    for (let dz = -1; dz <= hq.d; dz++) for (let dx = -1; dx <= hq.w; dx++) { const x = hq.x + dx, z = hq.z + dz; if (inGrid(w, x, z) && !blocks(w, x, z) && !waterAt(w, x, z) && !seen[cellIdx(w, x, z)]) { seen[cellIdx(w, x, z)] = 1; q.push([x, z]); } }
    for (let i = 0; i < q.length; i++) for (const [x, z] of [[q[i][0] + 1, q[i][1]], [q[i][0] - 1, q[i][1]], [q[i][0], q[i][1] + 1], [q[i][0], q[i][1] - 1]]) if (inGrid(w, x, z) && !blocks(w, x, z) && !waterAt(w, x, z) && !seen[cellIdx(w, x, z)]) { seen[cellIdx(w, x, z)] = 1; q.push([x, z]); }
    for (const p of pts) {
      assert(inGrid(w, p.x, p.z) && !w.occ[cellIdx(w, p.x, p.z)] && !wireAt(w, p.x, p.z) && !waterAt(w, p.x, p.z), `place: map ${map} (${p.x},${p.z}) — on the map, no house, no wire, no water`);
      assert(seen[cellIdx(w, p.x, p.z)], `place: map ${map} (${p.x},${p.z}) — reachable from our headquarters`);
      const d = b => Math.abs(2 * p.x + 1 - (2 * b.x + b.w)) + Math.abs(2 * p.z + 1 - (2 * b.z + b.d));   // 兩倍座標的曼哈頓距離
      assert(Math.abs(d(hqAlive(w, ME)) - d(hqAlive(w, FOE))) <= 8, `place: map ${map} (${p.x},${p.z}) — about as far from both headquarters (${d(hqAlive(w, ME)) / 2}/${d(hqAlive(w, FOE)) / 2})`);
    }
    assert(Math.abs(pts[0].x - (w.n >> 2)) + Math.abs(pts[0].z - (w.n - 1 - (w.n >> 2))) <= 4, `place: map ${map} — the first point sits near a quarter along the far diagonal (${pts[0].x},${pts[0].z})`);
    if (w.sym) assert.deepEqual([pts[2].x, pts[2].z], [w.n - 1 - pts[0].x, w.n - 1 - pts[0].z], `place: map ${map} is symmetric — the third point mirrors the first`);
    assert.deepEqual(spots22(w), pts.map(p => [p.x, p.z]), `place: map ${map} — spots22 gives the same cells again (no randomness)`);
  }
  const r = make(1, 0), r2 = make(2, 0);
  assert.deepEqual(r.points.pts.map(p => [p.x, p.z]), r2.points.pts.map(p => [p.x, p.z]), 'place: the points do not draw from the world RNG (an open village keeps them)');
});

group('capture', () => {
  const { w, a, b } = lab();
  const [x0, z0] = at(w, 0);
  put(a, x0, z0);
  for (let i = 0; i < CARD.capture - 1; i++) step(w, []);
  assert.deepEqual([w.points.pts[0].owner, w.points.pts[0].claimant, w.points.pts[0].progress], [-1, ME, CARD.capture - 1], 'capture: after 99 steps it is still neutral, ours in progress');
  step(w, []);
  assert.deepEqual([w.points.pts[0].owner, w.points.pts[0].claimant, w.points.pts[0].progress, w.points.caps[ME]], [ME, -1, 0, 1], 'capture: on the 100th step the point is ours');
  assert(w.events.some(e => e.e === 'point' && e.i === 0 && e.side === ME), 'capture: a point event is sent');
  assert.equal(held22(w, ME), 1, 'capture: we hold one');
  // 敵人進圈：兩方都在 → 停住
  put(b, x0 + SUB, z0);
  for (let i = 0; i < 30; i++) step(w, []);
  assert.deepEqual([w.points.pts[0].owner, w.points.pts[0].claimant, w.points.pts[0].progress], [ME, -1, 0], 'capture: with both sides inside nothing moves');
  // 我方離開：敵方開始搶；我方回來停住、保留進度
  put(a, center(30), center(2));
  for (let i = 0; i < 40; i++) step(w, []);
  assert.deepEqual([w.points.pts[0].claimant, w.points.pts[0].progress], [FOE, 40], 'capture: alone inside the enemy starts taking it');
  put(a, x0, z0); for (let i = 0; i < 20; i++) step(w, []);
  assert.deepEqual([w.points.pts[0].owner, w.points.pts[0].claimant, w.points.pts[0].progress], [ME, FOE, 40], 'capture: contested again — the progress is kept');
  // 沒人：進度歸零
  put(a, center(30), center(2)); put(b, center(2), center(30)); step(w, []);
  assert.deepEqual([w.points.pts[0].owner, w.points.pts[0].claimant, w.points.pts[0].progress], [ME, -1, 0], 'capture: empty — the progress drops');
  // 圈的邊：剛好 4 格算、再遠一點不算；坐在車上不算
  const e = lab(), [x1, z1] = at(e.w, 1);
  put(e.a, x1 + CARD.radius, z1); step(e.w, []);
  assert.equal(e.w.points.pts[1].claimant, ME, 'capture: exactly 4 cells from the middle counts');
  put(e.a, x1 + CARD.radius + 1, z1); step(e.w, []);
  assert.equal(e.w.points.pts[1].claimant, -1, 'capture: a little further does not');
  put(e.a, x1, z1); e.a.ride = e.b.id; step(e.w, []);
  assert.equal(e.w.points.pts[1].claimant, -1, 'capture: a unit riding in a vehicle does not count');
  // 補給：自己的據點有自己的人，每 10 秒 +1（跟沒有據點的同一局比）
  const s = lab(), c = lab(), [x2, z2] = at(s.w, 2);
  s.w.points.pts[2].owner = ME; c.w.points.pts[2].owner = ME;
  put(s.a, x2, z2);
  const s0 = s.w.eco.supply[ME] - c.w.eco.supply[ME];
  for (let i = 0; i < CARD.supply - 1; i++) { step(s.w, []); step(c.w, []); }
  assert.equal(s.w.eco.supply[ME] - c.w.eco.supply[ME], s0, 'supply: nothing before 10 seconds');
  step(s.w, []); step(c.w, []);
  assert.equal(s.w.eco.supply[ME] - c.w.eco.supply[ME], s0 + 1, 'supply: a held point with our man in it gives +1 every 10 seconds');
});

group('drain', () => {
  const { w } = lab(), own = (...o) => o.forEach((v, i) => { w.points.pts[i].owner = v; });
  own(ME, ME, -1);
  const c0 = w.points.clock;
  for (let i = c0; i < CARD.drain - 1; i++) step(w, []);
  assert.deepEqual(w.points.score, [CARD.score, CARD.score], 'drain: nothing before 2 seconds');
  step(w, []);
  assert.deepEqual(w.points.score, [CARD.score, CARD.score - 2], 'drain: two to none — the enemy loses 2 every 2 seconds');
  own(ME, FOE, -1); for (let i = 0; i < CARD.drain; i++) step(w, []);
  assert.deepEqual(w.points.score, [CARD.score, CARD.score - 2], 'drain: one each — nobody loses');
  own(FOE, FOE, FOE); for (let i = 0; i < CARD.drain; i++) step(w, []);
  assert.deepEqual(w.points.score, [CARD.score - 3, CARD.score - 2], 'drain: none to three — we lose 3');
  own(ME, ME, ME); w.points.score[FOE] = 2; for (let i = 0; i < CARD.drain; i++) step(w, []);
  assert.deepEqual([w.points.score[FOE], w.winner], [0, ME], 'win: run out of points — the other side wins (no negative score)');
  own(FOE, FOE, FOE); w.points.score[ME] = 1; for (let i = 0; i < CARD.drain; i++) step(w, []);
  assert.deepEqual([w.points.score[ME], w.winner], [1, ME], 'win: decided once — nothing drains after the end');
  const h = lab(); hqAlive(h.w, FOE).hp = 0; step(h.w, []);
  assert.equal(h.w.winner, ME, 'win: knocking out the enemy headquarters still wins');
});

group('ai', () => {
  assert.deepEqual([START22, HOLD22, SQUAD22], [CARD.start, CARD.hold, CARD.squad], 'ai: the numbers are the card\'s');
  const w = make(1, 1, [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
  const firstTaken = [-1, -1], sent = [-1, -1], onPoint = u => w.points.pts.some(p => u.tx === p.x && u.tz === p.z);
  while (w.tick < 8000 && w.winner < 0) {
    step(w, []);
    for (const s of [0, 1]) {
      if (firstTaken[s] < 0 && w.points.caps[s]) firstTaken[s] = w.tick;
      if (sent[s] < 0 && w.tick >= CARD.start && w.units.some(u => u.alive && u.side === s && u.order === ORD_MOVE && onPoint(u))) sent[s] = w.tick;
    }
  }
  assert(sent[0] >= CARD.start && sent[1] >= CARD.start && sent[0] < CARD.start + 100 && sent[1] < CARD.start + 100, `ai: a minute in, both computers send units to the point cells (${sent})`);
  assert(firstTaken[0] > 0 && firstTaken[1] > 0, `ai: both computers take points on Rye (${firstTaken})`);
  assert(w.points.caps[0] + w.points.caps[1] >= 2, `ai: at least two captures (${w.points.caps})`);
  // 簡單也會搶（每個點派 1 個）
  const e = make(2, 4, [{ t: 'ai', side: 1, level: 1, v: 5 }, { t: 'ai', side: 0, level: 1, v: 5 }]);
  while (e.tick < 8000 && e.winner < 0 && !(e.points.caps[0] && e.points.caps[1])) step(e, []);
  assert(e.points.caps[0] && e.points.caps[1], `ai: easy computers take points too (${e.points.caps})`);
});

group('save', () => {
  const w = make(3, 1, [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
  while (w.tick < 2500 && w.winner < 0) step(w, []);
  assert(w.points.pts.some(p => p.owner >= 0), 'save: fixture — a point is held');
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
  assert(back && hashWorld(back) === hashWorld(w), 'save: a mid-game save reads back to the same hash');
  for (let i = 0; i < 600; i++) { step(w, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(w), 'save: and runs on the same');
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  // 解得回來時不用 assert.equal 比 null（R1020：錯誤會帶著整個世界）
  assert(bad(() => {}), 'save: fixture — the untouched save reads');
  assert(bad(o => { o.points.score[0] = CARD.score + 1; }) === null, 'save: the score is at most 500');
  assert(bad(o => { o.points.score[1] = -1; }) === null, 'save: the score is not negative');
  assert(bad(o => { o.points.pts.pop(); }) === null, 'save: three points');
  assert(bad(o => { o.points.pts[0].owner = 2; }) === null, 'save: an owner is -1, 0 or 1');
  assert(bad(o => { o.points.pts[0].progress = CARD.capture; o.points.pts[0].claimant = 1 - Math.max(0, o.points.pts[0].owner); }) === null, 'save: the progress is under 5 seconds');
  assert(bad(o => { const p = o.points.pts[0]; p.progress = 3; p.claimant = p.owner >= 0 ? p.owner : 0; p.owner = p.claimant; }) === null, 'save: nobody takes their own point');
  assert(bad(o => { o.points.clock = CARD.drain; }) === null, 'save: the drain clock is under 2 seconds');
  assert(bad(o => { const p = o.points.pts.find(p => p.owner < 0) ?? o.points.pts[0]; p.owner = -1; p.claimant = -1; p.progress = 0; p.supplyTicks = 5; }) === null, 'save: a neutral point has no supply clock');
  assert(bad(o => { o.points.pts[1].x = o.n; }) === null, 'save: the points are on the map');
  assert(bad(o => { o.bridgehead = { owner: -1, claimant: -1, progress: 0, supplyTicks: 0 }; }) === null, 'save: no points with a bridgehead');
  assert(bad(o => { delete o.eco; }) === null, 'save: no points without eco');
});

group('duel', () => {
  for (const map of [1, 2, 3, 4, 5]) {
    const w = make(1, map, [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
    while (w.winner < 0 && w.tick < 40000) step(w, []);
    assert(w.winner >= 0, `duel: map ${map} ends (tick ${w.tick}, score ${w.points.score})`);
    assert(w.points.caps[0] + w.points.caps[1] >= 2, `duel: map ${map} — points change hands (${w.points.caps})`);
  }
});

group('page', () => {
  const q = new URLSearchParams('seed=4&mode=zombies&stage=2');
  togglePoints22(q); assert.equal(q.toString(), 'seed=4&mode=points', 'page: the points key switches the mode to points (and drops the campaign stage)');
  togglePoints22(q); assert.equal(q.toString(), 'seed=4', 'page: pressed again it goes back to a normal battle');
  const w = createWorld(1), on = new URLSearchParams('mode=points');
  assert(pointsMode22(on, true, w), 'page: mode=points with the valve on is a points game');
  assert(!pointsMode22(on, false, w), 'page: without the valve mode=points is ignored');
  assert(!pointsMode22(new URLSearchParams('mode=evac'), true, w), 'page: another mode is not points');
  const z = createWorld(1); startZombies(z); assert(!pointsMode22(on, true, z), 'page: not in zombie defence');
  const g = make(1); g.points.score = [420, 380]; g.points.pts[0].owner = ME; g.points.pts[1].owner = ME; g.points.pts[2].owner = FOE;
  assert.equal(pointsLine22(g, ME), '奪點 · 我方 420 · 敵方 380 · 據點 2／1', 'page: the status line');
  assert.equal(pointsLine22(g, FOE), '奪點 · 我方 380 · 敵方 420 · 據點 1／2', 'page: the status line follows our side (net versus)');
  assert(pointsGoal22().includes('500') && pointsGoal22().includes('5 秒') && pointsGoal22().includes('2 秒') && pointsGoal22().includes('10 秒'), 'page: the start order gives the card\'s numbers');
  const o = startOrderText(1, true, '普通', 'points');
  assert(o.place.includes('奪點') && o.place.includes('普通') && o.goal === pointsGoal22(), 'page: the start order says points and the AI');
  assert.deepEqual([modeStep('battle', 'points'), modeStep('points', 'battle'), modeStep('points', 'zombies'), modeStep('evac', 'points'), modeStep('sandbox', 'points')], ['points-pick', 'points-pick', 'points-pick', 'points-pick', 'sb-exit'], 'page: the menu reaches points with its key');
  assert(saveTitle({ world: g, log: [], at: '', cam: null, stats: null }).startsWith('奪點 · '), 'page: the save title says points');
  g.winner = ME; const r = makeReport(g, newStats(g));
  assert.deepEqual(r.points, { score: [420, 380], held: [2, 1], caps: [0, 0] }, 'page: the report carries the score, the held points and the captures');
  assert.equal(pointsTitle22(true) + pointsTitle22(false), '奪點勝利奪點失利', 'page: the report titles');
  assert.equal(pointsSummary22(r.points), '剩下 420／380 點 · 據點 2／1 · 佔下 0／0 次', 'page: the report line');
  assert.deepEqual([0, 1, 2].map(i => pointColor22(g, i, ME)), ['#8ec9ff', '#8ec9ff', '#ff947d'], 'page: ours blue, theirs red');
  g.points.pts[1].claimant = FOE; g.points.pts[1].progress = 4;
  assert.equal(pointColor22(g, 1, ME), '#ffd36a', 'page: being taken — yellow');
  g.points.pts[1].owner = -1; g.points.pts[1].claimant = -1; g.points.pts[1].progress = 0;
  assert.equal(pointColor22(g, 1, ME), '#e2d6ac', 'page: neutral — beige');
});

group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes("if (V.r019 && pointsMode22(q, V.r1022, w)) issue({ t: 'points' }); else if (V.r149"), 'wiring: the battle start sends points (after eco) instead of the bridgehead');
  assert(main.includes("...(V.r1022 ? { points: () => { togglePoints22(q); reset(); } } : {})"), 'wiring: the points key resets into the mode');
  assert(main.includes("pointsMode22(q, V.r1022, w) ? 'points' : w.sandbox ?"), 'wiring: the start menu sees the points mode');
  assert(main.includes('w.points ? pointsLine22(w, SIDE_PLAYER) : undefined'), 'wiring: the status line shows the score');
  assert(src('src/valves.ts').includes("get r1022() { return on('1022'); }"), 'wiring: the valve exists');
  assert(src('src/ui/minimap.ts').includes('drawPoints22(ctx, w, SIDE_PLAYER, counterbatteryProject)'), 'wiring: the minimap draws the points');
  const battle = src('src/render/battle.ts');
  assert(battle.includes('readonly pts22 = new Points22View(this.scene);') && battle.includes('this.pts22.paint(w);'), 'wiring: the battle view draws the rings and poles');
  assert(src('src/sim/ai2.ts').includes('if (st.five && w.points) points22(w, st, all, seen, override);'), 'wiring: the fifth AI takes points');
  assert(src('src/sim/ai1024.ts').includes('w.points ? away22(w, st, seen) : away1014(w, st, seen)') && src('src/sim/ai.ts').includes('awayFive24(w, st, seen)') && src('src/sim/ai2.ts').includes('awayFive24(w, st, seen)'), 'wiring: the point squads are hidden from the first AI\'s tactics');
  assert(src('src/ui/startMenu.ts').includes("...(el('points-pick') ? ['points' as const] : [])"), 'wiring: the start menu offers points on every map');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1022 = /(^|&)noR1022=/.test(full1021) ? full1021 : `${full1021 ? full1021 + '&' : ''}noR1022=1`;") && /const full1023 = [^\n]*full1022/.test(cdp) && /const full1024 = [^\n]*full1023/.test(cdp) && /const full1025 = [^\n]*full1024/.test(cdp) && /const full1026 = [^\n]*full1025/.test(cdp) && /const full1027 = [^\n]*full1026/.test(cdp) && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /url87 = [^\n]*full1036/.test(cdp),'wiring: tools/cdp.mjs opens pages with noR1022=1 unless a guard says otherwise');
});

assert(groups > 0, `no group named ${only}`);
console.log(`points1022: ${groups} group(s) OK`);
