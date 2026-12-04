// R1024 護送（卡面 docs/tasks/R1024-護送.md）：驗收 1–6 的模擬部分、頁面的純函式與接線。頁面在 tests/convoy1024-browser.mjs，負面守衛在 tests/convoy1024-negative.mjs。
// 用法：node tests/convoy1024.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorld, hashWorld, center, cellIdx, inGrid, blocks, waterAt, wireAt, ORD_IDLE, ORD_MOVE, ORD_ATTACK, UK_TRUCK, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { startZombies } from '../src/sim/zombies.ts';
import { createSandboxWorld } from '../src/sim/sandbox.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { TRUCKS24, GOAL24, LOSE24, FIRST24, EVERY24, REACH24, SUPPLY24, ON24, DONE24, LOST24, gates24 } from '../src/sim/convoy1024.ts';
import { START24, SQUAD24, NEAR24, focus24 } from '../src/sim/ai1024.ts';
import { toggleConvoy24, convoyMode24, convoyLine24, convoyGoal24, convoyTitle24, convoySummary24 } from '../src/ui/convoy1024.ts';
import { modeStep } from '../src/ui/startMenu.ts';
import { startOrderText } from '../src/ui/startOrder.ts';
import { saveTitle } from '../src/ui/saveGame.ts';
import { makeReport, newStats } from '../src/ui/report.ts';
import { ECO } from '../tools/duel.mjs';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const CARD = { trucks: 8, goal: 5, lose: 4, first: 1200, every: 600, reach: 2, supply: 30, start: 1200, squad: [0, 1, 2, 3], near: 3 };
// 沒有 convoy 的局：R1023 頭（00dc008）量的雜湊（scratch 的 pins.mjs）：萊伊電腦第五版對第五版、海斯帶橋頭據點的困難對困難、萊伊奪點戰電腦對電腦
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
const MAPS = { 0: [], 1: [{ t: 'map', id: 1 }], 2: [{ t: 'map', id: 2, vegetation: 1 }], 3: [{ t: 'map', id: 3, vegetation: 1 }], 4: [{ t: 'map', id: 4, vegetation: 1 }], 5: [{ t: 'map', id: 5, vegetation: 1, sym: 1 }] };
const make = (seed, map = 1, extra = [], eco = ECO) => { const w = createWorld(seed); step(w, [...MAPS[map], eco, { t: 'convoy' }, ...extra]); return w; };
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
const truck = (w, i) => w.units[w.convoy.trucks[i].id - 1];
const until = (w, f, max = 20000) => { while (!f() && w.tick < max) step(w, []); };
// 實驗場：萊伊、護送；只留我方 a 號與敵方 b 號（都不開火、放在自己指揮部旁邊），其他都拿掉；兩座指揮部照舊
function lab(seed = 7) {
  const w = make(seed), a = w.units.find(u => u.alive && u.side === ME), b = w.units.find(u => u.alive && u.side === FOE);
  for (const u of w.units) { if (u !== a && u !== b) { u.alive = false; u.hp = 0; } u.cooldown = 1e9; }
  put(a, center(26), center(26)); put(b, center(4), center(4));
  w.events = [];
  return { w, a, b };
}

group('same', () => {
  const r = createWorld(22); step(r, [{ t: 'map', id: 1 }, ECO1014, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
  assert.equal(run(r, 4000, 250), PINS.rye, 'same: a Rye AI duel without convoy hashes as before');
  const h = createWorld(5); step(h, [{ t: 'map', id: 5, vegetation: 1, sym: 1 }, ECO1014, { t: 'bridgehead' }, { t: 'ai', side: 1, level: 3, v: 5 }, { t: 'ai', side: 0, level: 3, v: 5 }]);
  assert.equal(run(h, 6000, 1500), PINS.hythe, 'same: a Hythe bridgehead duel without convoy hashes as before');
  const p = createWorld(9); step(p, [{ t: 'map', id: 1 }, ECO1014, { t: 'points' }, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
  assert.equal(run(p, 5000, 500), PINS.points, 'same: a Rye points duel hashes as before');
});

group('flag', () => {
  assert(isCommand({ t: 'convoy' }), 'flag: the net check takes convoy');
  const w = make(3);
  assert(w.convoy, 'flag: convoy after eco at tick 0 sets up the convoy');
  assert.deepEqual([w.convoy.next, w.convoy.trucks.length, w.convoy.delivered, w.convoy.lost, w.convoy.gates.length], [CARD.first, 0, 0, 0, 2], 'flag: the first truck is due at a minute, none sent, two gates');
  const noEco = createWorld(3); step(noEco, [{ t: 'map', id: 1 }, { t: 'convoy' }]);
  assert.equal(noEco.convoy, undefined, 'flag: no convoy without eco');
  const late = createWorld(3); step(late, [{ t: 'map', id: 1 }, ECO]); step(late, [{ t: 'convoy' }]);
  assert.equal(late.convoy, undefined, 'flag: no convoy after tick 0');
  const z = createWorld(3); startZombies(z); step(z, [ECO, { t: 'convoy' }]);
  assert(z.zombies && z.convoy === undefined, 'flag: no convoy in zombie defence');
  const l = createWorld(3); step(l, [MAPS[5][0], { t: 'landing' }, ECO, { t: 'convoy' }]);
  assert(l.landing && l.convoy === undefined, 'flag: no convoy in coastal defence');
  const sb = createSandboxWorld(3); step(sb, [ECO, { t: 'convoy' }]);
  assert.equal(sb.convoy, undefined, 'flag: no convoy in the sandbox');
  const bh = createWorld(3); step(bh, [MAPS[5][0], ECO, { t: 'bridgehead' }, { t: 'convoy' }]);
  assert(bh.bridgehead && bh.convoy === undefined, 'flag: a bridgehead game takes no convoy');
  const pc = createWorld(3); step(pc, [MAPS[1][0], ECO, { t: 'points' }, { t: 'convoy' }]);
  assert(pc.points && pc.convoy === undefined, 'flag: a points game takes no convoy');
  const cb = createWorld(3); step(cb, [MAPS[5][0], ECO, { t: 'convoy' }, { t: 'bridgehead' }]);
  assert(cb.convoy && cb.bridgehead === undefined, 'flag: a convoy game takes no bridgehead');
  const cp = createWorld(3); step(cp, [MAPS[1][0], ECO, { t: 'convoy' }, { t: 'points' }]);
  assert(cp.convoy && cp.points === undefined, 'flag: a convoy game takes no points');
  const again = make(3), twin = make(3); step(again, [{ t: 'convoy' }]); step(twin, []);
  assert.equal(hashWorld(again), hashWorld(twin), 'flag: a second convoy command changes nothing');
  const plain = createWorld(3); step(plain, [MAPS[1][0], ECO]);
  assert.equal(w.rng, plain.rng, 'flag: setting up the convoy draws nothing from the world RNG');
  const h0 = hashWorld(w), bump = (f) => { const c = structuredClone(w); f(c.convoy); return hashWorld(c); };
  assert.notEqual(bump(s => { s.next++; }), h0, 'hash: the next truck\'s tick is in the hash');
  assert.notEqual(bump(s => { s.delivered++; }), h0, 'hash: the delivered count is in the hash');
  assert.notEqual(bump(s => { s.lost++; }), h0, 'hash: the lost count is in the hash');
  assert.notEqual(bump(s => { s.goal[0]--; }), h0, 'hash: the goal cell is in the hash');
  assert.notEqual(bump(s => { s.gates[1][1]--; }), h0, 'hash: the gates are in the hash');
  const t = lab(); until(t.w, () => t.w.convoy.trucks.length === 1);
  const h1 = hashWorld(t.w), bt = (f) => { const c = structuredClone(t.w); f(c.convoy.trucks[0]); return hashWorld(c); };
  assert.notEqual(bt(x => { x.st = LOST24; }), h1, 'hash: each truck\'s state is in the hash');
  assert.notEqual(bt(x => { x.gate = 1; }), h1, 'hash: each truck\'s gate is in the hash');
});

group('gates', () => {
  for (const map of [0, 1, 2, 3, 4, 5]) {
    const w = make(1, map), s = w.convoy;
    assert(s, `gates: map ${map} takes the convoy`);
    // 從玩家指揮部走得到（四鄰、不穿房子與水；跟程式分開寫一份）
    const hq = hqAlive(w, ME), seen = new Uint8Array(w.n * w.n), q = [];
    for (let dz = -1; dz <= hq.d; dz++) for (let dx = -1; dx <= hq.w; dx++) { const x = hq.x + dx, z = hq.z + dz; if (inGrid(w, x, z) && !blocks(w, x, z) && !waterAt(w, x, z) && !seen[cellIdx(w, x, z)]) { seen[cellIdx(w, x, z)] = 1; q.push([x, z]); } }
    for (let i = 0; i < q.length; i++) for (const [x, z] of [[q[i][0] + 1, q[i][1]], [q[i][0] - 1, q[i][1]], [q[i][0], q[i][1] + 1], [q[i][0], q[i][1] - 1]]) if (inGrid(w, x, z) && !blocks(w, x, z) && !waterAt(w, x, z) && !seen[cellIdx(w, x, z)]) { seen[cellIdx(w, x, z)] = 1; q.push([x, z]); }
    for (const [x, z] of [...s.gates, s.goal]) {
      assert(inGrid(w, x, z) && !w.occ[cellIdx(w, x, z)] && !wireAt(w, x, z) && !waterAt(w, x, z), `gates: map ${map} (${x},${z}) — on the map, no house, no wire, no water`);
      assert(seen[cellIdx(w, x, z)], `gates: map ${map} (${x},${z}) — reachable from our headquarters`);
    }
    const d = (g, b) => Math.abs(2 * g[0] + 1 - (2 * b.x + b.w)) + Math.abs(2 * g[1] + 1 - (2 * b.z + b.d));   // 兩倍座標的曼哈頓距離
    for (const g of s.gates) assert(Math.abs(d(g, hq) - d(g, hqAlive(w, FOE))) <= 8, `gates: map ${map} (${g}) — about as far from both headquarters`);
    const n = w.n, cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
    assert(cheb(s.gates[0], [n - 1, 0]) <= 4 && cheb(s.gates[1], [0, n - 1]) <= 4, `gates: map ${map} — gate 0 by the (n−1, 0) corner, gate 1 by the (0, n−1) corner (${JSON.stringify(s.gates)})`);
    assert(cheb(s.goal, [hq.x - 1, hq.z - 1]) <= 2, `gates: map ${map} — the trucks drive to our headquarters (${s.goal})`);
    assert.deepEqual(gates24(w), { gates: s.gates, goal: s.goal }, `gates: map ${map} — gates24 gives the same cells again (no randomness)`);
  }
  // 角落那一格被房子圍住（自己空著、但從指揮部走不到）：往裡找第一個走得到的格
  const c = make(1, 1), n = c.n, house = c.blds.findIndex(b => b.hp > 0) + 1;
  for (const [x, z] of [[n - 2, 0], [n - 2, 1], [n - 1, 1]]) c.occ[cellIdx(c, x, z)] = house;
  assert.deepEqual(gates24(c).gates[0], [n - 3, 0], 'gates: a walled-in corner — the gate moves to the first cell we can reach');
});

group('send', () => {
  const { w } = lab();
  const stop = () => { for (const t of w.convoy.trucks) { const u = w.units[t.id - 1]; if (u.alive) put(u, u.x, u.z); } };   // 車停在進場點（不讓它送到，才看得到 8 台）
  until(w, () => w.tick === CARD.first);
  assert.equal(w.convoy.trucks.length, 0, 'send: nothing before a minute');
  const n0 = w.units.length;
  step(w, []);
  assert.equal(w.convoy.trucks.length, 1, 'send: the first truck comes on at a minute');
  const s = w.convoy, u = truck(w, 0);
  assert.deepEqual([u.id, u.side, u.kind, u.alive, s.trucks[0].gate, s.trucks[0].st], [n0 + 1, ME, UK_TRUCK, true, 0, ON24], 'send: a new truck of ours, from gate 0, on the road');
  assert.deepEqual([u.x, u.z], [center(s.gates[0][0]), center(s.gates[0][1])], 'send: it starts on the gate cell');
  assert(u.order === ORD_MOVE && u.tx === s.goal[0] && u.tz === s.goal[1] && u.path.length > 0, 'send: it is told to drive to our headquarters');
  assert(w.events.some(e => e.e === 'spawn' && e.unit === u.id), 'send: a spawn event is sent');
  stop();
  until(w, () => w.tick === CARD.first + CARD.every);
  assert.equal(s.trucks.length, 1, 'send: the second truck is not early');
  step(w, []);
  assert.deepEqual([s.trucks.length, s.trucks[1].gate, truck(w, 1).x, truck(w, 1).z], [2, 1, center(s.gates[1][0]), center(s.gates[1][1])], 'send: thirty seconds later the second comes on at the other gate');
  while (w.tick < CARD.first + CARD.trucks * CARD.every + 600) { step(w, []); stop(); }
  assert.deepEqual(s.trucks.map(t => t.gate), [0, 1, 0, 1, 0, 1, 0, 1], 'send: eight trucks in all, turn about from the two gates');
  assert(s.trucks.every(t => w.units[t.id - 1].kind === UK_TRUCK), 'send: all trucks');
});

group('deliver', () => {
  const { w, a } = lab();
  until(w, () => w.convoy.trucks.length === 1);
  const s = w.convoy, hq = hqAlive(w, ME), u = truck(w, 0);
  const far = structuredClone(w);
  put(u, center(hq.x - CARD.reach), center(hq.z)); put(a, u.x, u.z); a.ride = u.id;
  put(far.units[u.id - 1], center(hq.x - CARD.reach - 1), center(hq.z));
  const hp = u.hp;
  w.events = []; step(w, []); step(far, []);
  assert.equal(far.convoy.trucks[0].st, ON24, 'deliver: three cells from our headquarters is not there yet');
  assert.deepEqual([s.trucks[0].st, s.delivered, u.alive, u.hp], [DONE24, 1, false, hp], 'deliver: two cells from our headquarters it is delivered and leaves (not shot down)');
  assert.equal(w.eco.supply[ME] - far.eco.supply[ME], CARD.supply, 'deliver: +30 supply');
  assert(w.events.some(e => e.e === 'deliver' && e.unit === u.id), 'deliver: a deliver event is sent');
  assert(a.alive && a.ride === undefined && a.x === u.x && a.z === u.z, 'deliver: who rode on it gets off first');
  // 沒人擋：五台送到玩家贏
  const free = lab(); until(free.w, () => free.w.winner >= 0);
  assert.deepEqual([free.w.winner, free.w.convoy.delivered, free.w.convoy.lost], [ME, CARD.goal, 0], 'win: five delivered — we win');
  // 被打爛的算被毀；四台敵方贏
  const k = lab(), ks = k.w.convoy;
  for (let i = 0; i < CARD.lose; i++) {
    until(k.w, () => ks.trucks.length === i + 1);
    const v = truck(k.w, i); v.alive = false; v.hp = 0;
    step(k.w, []);
    assert.deepEqual([ks.trucks[i].st, ks.lost], [LOST24, i + 1], `lose: truck ${i + 1} shot down counts as lost`);
    if (i < CARD.lose - 1) assert.equal(k.w.winner, -1, `lose: ${i + 1} lost is not over yet`);
  }
  assert.equal(k.w.winner, FOE, 'lose: four lost — the enemy wins');
  for (let i = 0; i < 2000; i++) step(k.w, []);
  assert.deepEqual([k.w.winner, ks.trucks.length, ks.lost], [FOE, CARD.lose, CARD.lose], 'lose: nothing more after the end');
  const h = lab(); hqAlive(h.w, FOE).hp = 0; step(h.w, []);
  assert.equal(h.w.winner, ME, 'win: knocking out the enemy headquarters still wins');
  until(h.w, () => h.w.tick > CARD.first + CARD.every);
  assert.equal(h.w.convoy.trucks.length, 0, 'win: decided once — no trucks come after the end');
});

group('ai', () => {
  assert.deepEqual([START24, SQUAD24, NEAR24], [CARD.start, CARD.squad, CARD.near], 'ai: the numbers are the card\'s');
  const w = make(1, 1, [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
  const s = w.convoy, sent = [-1, -1], hit = [], at = (u, c) => u.order === ORD_MOVE && u.tx === c[0] && u.tz === c[1];
  let steered = 0;
  while (w.tick < 12000 && w.winner < 0) {
    step(w, []);
    const ids = new Set(s.trucks.map(t => t.id));
    for (const sd of [0, 1]) if (sent[sd] < 0 && w.tick >= CARD.start && w.units.some(u => u.alive && u.side === sd && u.kind !== UK_TRUCK && at(u, s.gates[0]))) sent[sd] = w.tick;
    for (const u of w.units) if (u.alive && u.side === FOE && u.order === ORD_ATTACK && ids.has(u.target) && !hit.includes(u.target)) hit.push(u.target);
    for (const t of s.trucks) { const u = w.units[t.id - 1]; if (t.st === ON24 && u.alive && u.order !== ORD_IDLE && !at(u, s.goal)) steered++; }
  }
  assert(sent[0] >= CARD.start && sent[1] >= CARD.start && sent[0] < CARD.start + 100 && sent[1] < CARD.start + 100, `ai: a minute in, both computers send units to the first gate (${sent})`);
  assert(hit.length >= 2, `ai: the enemy computer goes for the trucks (${hit.length} attacked)`);
  assert.equal(steered, 0, 'ai: our computer leaves the trucks on their road home');
  assert(w.winner >= 0 && (s.delivered >= CARD.goal || s.lost >= CARD.lose), `ai: the duel ends by the convoy (${s.delivered}/${s.lost})`);
  // 簡單也會攔（一組 1 個）
  const e = make(2, 2, [{ t: 'ai', side: 1, level: 1, v: 5 }, { t: 'ai', side: 0, level: 1, v: 5 }]);
  let easy = 0;
  while (e.tick < 12000 && e.winner < 0 && !easy) { step(e, []); const ids = new Set(e.convoy.trucks.map(t => t.id)); easy = e.units.filter(u => u.alive && u.side === FOE && u.order === ORD_ATTACK && ids.has(u.target)).length; }
  assert(easy > 0, 'ai: an easy computer goes for the trucks too');
  // 什麼時候不管：不是第五版、還沒一分鐘、家裡被打
  const f = make(3, 1, [{ t: 'ai', side: 1, level: 2, v: 5 }]), st = f.ai.find(a => a.side === FOE);
  assert.equal(focus24(f, st, []), null, 'ai: nothing before a minute');
  f.tick = CARD.start;
  assert.deepEqual(focus24(f, st, []), f.convoy.gates[0], 'ai: a minute in, the enemy waits at the next gate');
  assert.equal(focus24(f, { ...st, five: undefined }, []), null, 'ai: older computers ignore the convoy');
  const hq = hqAlive(f, FOE), raider = f.units.find(u => u.alive && u.side === ME); put(raider, center(hq.x), center(hq.z + hq.d + 1));
  assert.equal(focus24(f, st, [raider]), null, 'ai: home first when ours is attacked');
});

group('save', () => {
  const AI = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
  const fixture = (eco) => { const w = make(3, 1, AI, eco); until(w, () => w.convoy.trucks.length >= 3 && w.convoy.trucks.some(t => t.st === ON24) || w.winner >= 0); return w; };
  // 沒有 tp（卡車照理不該出現）：護送的卡車照樣存得回來
  const w = fixture(ECO);
  assert(w.convoy.trucks.some(t => t.st === ON24) && w.eco.tp === undefined, 'save: fixture — a truck on the road, no transport flag');
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
  assert(back && hashWorld(back) === hashWorld(w), 'save: a mid-game save reads back to the same hash');
  for (let i = 0; i < 600; i++) { step(w, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(w), 'save: and runs on the same');
  const noConvoy = JSON.parse(JSON.stringify(encodeWorld(w))); delete noConvoy.convoy;
  assert(decodeWorld(noConvoy) === null, 'save: without the convoy its trucks need the transport flag again');
  // 壞掉的存檔（用有 tp 的一局，免得 R092 的檢查先擋下）；解得回來時不用 assert.equal 比 null（R1020：錯誤會帶著整個世界）
  const v = fixture(ECO1014);
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(v))); mut(o); return decodeWorld(o); };
  const first = o => o.convoy.trucks[0], road = o => o.convoy.trucks.find(t => t.st === ON24);
  const pw = createWorld(3); step(pw, [MAPS[1][0], ECO1014, { t: 'points' }]);
  assert(v.convoy.trucks.some(t => t.st === ON24) && bad(() => {}), 'save: fixture — the untouched save reads');
  const more = o => { while (o.convoy.trucks.length <= CARD.trucks) { const u = { ...o.units[road(o).id - 1], id: o.units.length + 1 }; o.units.push(u); o.convoy.trucks.push({ id: u.id, gate: o.convoy.trucks.length % 2, st: ON24 }); } o.convoy.next = CARD.first + o.convoy.trucks.length * CARD.every; };
  assert(bad(o => { const c = o.convoy.trucks.length; more(o); o.convoy.trucks.length = c + 1; o.convoy.next = CARD.first + (c + 1) * CARD.every; }), 'save: fixture — one more truck of the same make still reads');
  assert(bad(more) === null, 'save: at most eight trucks');
  assert(bad(o => { o.convoy.next += 1; }) === null, 'save: the next truck is due thirty seconds after the last');
  assert(bad(o => { o.convoy.delivered++; }) === null, 'save: the delivered count matches the trucks');
  assert(bad(o => { o.convoy.lost++; }) === null, 'save: the lost count matches the trucks');
  assert(bad(o => { first(o).gate = 1; }) === null, 'save: the trucks take turns at the gates');
  assert(bad(o => { o.units[first(o).id - 1].kind = 0; }) === null, 'save: a convoy truck is a truck');
  assert(bad(o => { o.units[road(o).id - 1].alive = false; }) === null, 'save: a truck on the road is alive');
  assert(bad(o => { o.convoy.trucks[1].id = first(o).id; }) === null, 'save: each truck once');
  assert(bad(o => { o.convoy.gates[0] = [o.n, 0]; }) === null, 'save: the gates are on the map');
  assert(bad(o => { o.points = JSON.parse(JSON.stringify(pw.points)); }) === null, 'save: no convoy with points');
  assert(bad(o => { delete o.eco; }) === null, 'save: no convoy without eco');
});

group('duel', () => {
  for (const map of [1, 2, 3, 4, 5]) {
    const w = make(1, map, [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }], ECO1014);
    while (w.winner < 0 && w.tick < 40000) step(w, []);
    const s = w.convoy;
    assert(w.winner >= 0, `duel: map ${map} ends (tick ${w.tick}, ${s.delivered} delivered, ${s.lost} lost)`);
    assert(s.trucks.length >= CARD.goal && s.delivered + s.lost >= 4, `duel: map ${map} — the trucks come and go (${s.trucks.length} sent, ${s.delivered}/${s.lost})`);
  }
});

group('page', () => {
  const q = new URLSearchParams('seed=4&mode=zombies&stage=2');
  toggleConvoy24(q); assert.equal(q.toString(), 'seed=4&mode=convoy', 'page: the convoy key switches the mode to convoy (and drops the campaign stage)');
  toggleConvoy24(q); assert.equal(q.toString(), 'seed=4', 'page: pressed again it goes back to a normal battle');
  const w = createWorld(1), on = new URLSearchParams('mode=convoy');
  assert(convoyMode24(on, true, w), 'page: mode=convoy with the valve on is a convoy game');
  assert(!convoyMode24(on, false, w), 'page: without the valve mode=convoy is ignored');
  assert(!convoyMode24(new URLSearchParams('mode=points'), true, w), 'page: another mode is not convoy');
  const z = createWorld(1); startZombies(z); assert(!convoyMode24(on, true, z), 'page: not in zombie defence');
  const g = make(1);
  assert.equal(convoyLine24(g), '護送 · 送到 0／5 · 被毀 0／4 · 下一台 60 秒', 'page: the status line counts down to the first truck');
  g.tick = 1210; g.convoy.delivered = 2; g.convoy.lost = 1;
  assert.equal(convoyLine24(g), '護送 · 送到 2／5 · 被毀 1／4 · 下一台 0 秒', 'page: the status line');
  const full = make(1); full.convoy.trucks = Array.from({ length: CARD.trucks }, (_, i) => ({ id: 1, gate: i % 2, st: DONE24 }));
  assert.equal(convoyLine24(full), '護送 · 送到 0／5 · 被毀 0／4', 'page: all eight out — no countdown');
  assert(['60 秒', '30 秒', '8 台', '5 台', '4 台', '+30'].every(x => convoyGoal24().includes(x)), 'page: the start order gives the card\'s numbers');
  const o = startOrderText(1, true, '普通', 'convoy');
  assert(o.place.includes('護送') && o.place.includes('普通') && o.goal === convoyGoal24(), 'page: the start order says convoy and the AI');
  assert.deepEqual([modeStep('battle', 'convoy'), modeStep('convoy', 'battle'), modeStep('convoy', 'zombies'), modeStep('evac', 'convoy'), modeStep('sandbox', 'convoy'), modeStep('points', 'convoy')], ['convoy-pick', 'convoy-pick', 'convoy-pick', 'convoy-pick', 'sb-exit', 'points-pick'], 'page: the menu reaches convoy with its key');
  assert(saveTitle({ world: g, log: [], at: '', cam: null, stats: null }).startsWith('護送 · '), 'page: the save title says convoy');
  const r0 = lab().w;
  while (r0.convoy.trucks.length < 3) { step(r0, []); for (const t of r0.convoy.trucks) { const u = r0.units[t.id - 1]; if (u.alive) put(u, u.x, u.z); } }   // 車停在進場點
  truck(r0, 0).alive = false; step(r0, []);
  r0.winner = ME; const r = makeReport(r0, newStats(r0));
  assert.deepEqual(r.convoy, { delivered: 0, lost: 1, road: 2, sent: 3 }, 'page: the report carries delivered, lost, on the road and sent');
  assert.equal(convoyTitle24(true) + convoyTitle24(false), '護送成功護送失敗', 'page: the report titles');
  assert.equal(convoySummary24(r.convoy), '送到 0／5 · 被毀 1／4 · 路上 2 · 出車 3／8', 'page: the report line');
});

group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes("if (V.r019 && convoyMode24(q, V.r1024, w)) issue({ t: 'convoy' }); else if (V.r019 && pointsMode22"), 'wiring: the battle start sends convoy (after eco) before points and the bridgehead');
  assert(main.includes("...(V.r1024 ? { convoy: () => { toggleConvoy24(q); reset(); } } : {})"), 'wiring: the convoy key resets into the mode');
  assert(main.includes("mode: convoyMode24(q, V.r1024, w) ? 'convoy' : pointsMode22"), 'wiring: the start menu sees the convoy mode');
  assert(main.includes('w.convoy ? convoyLine24(w) : w.points'), 'wiring: the status line shows the convoy');
  assert(main.includes("|| (convoyMode24(q, V.r1024, w) && 'convoy')"), 'wiring: the start order says convoy');
  assert(src('src/valves.ts').includes("get r1024() { return on('1024'); }"), 'wiring: the valve exists');
  assert(src('src/ui/minimap.ts').includes('drawConvoy24(ctx, w, counterbatteryProject)'), 'wiring: the minimap draws the gates');
  const battle = src('src/render/battle.ts');
  assert(battle.includes('readonly cv24 = new Convoy24View(this.scene);') && battle.includes('this.cv24.paint(w);'), 'wiring: the battle view marks the gates');
  assert(src('src/sim/ai2.ts').includes('if (st.five && w.convoy) convoy24(w, st, all, seen, override);'), 'wiring: the fifth AI escorts and intercepts');
  assert(src('src/sim/ai1024.ts').includes('w.convoy ? away24(w, st, seen) :'), 'wiring: the convoy squads are hidden from the first AI\'s tactics');
  assert(src('src/ui/startMenu.ts').includes("...(el('convoy-pick') ? ['convoy' as const] : [])"), 'wiring: the start menu offers convoy on every map');
  assert(src('src/ui/reportView.ts').includes('r.convoy ? convoyTitle24(r.winner === 0)'), 'wiring: the report title says convoy');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1024 = /(^|&)noR1024=/.test(full1023) ? full1023 : `${full1023 ? full1023 + '&' : ''}noR1024=1`;") && /const full1025 = [^\n]*full1024/.test(cdp) && /const full1026 = [^\n]*full1025/.test(cdp) && /const full1027 = [^\n]*full1026/.test(cdp) && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1024=1 unless a guard says otherwise');
});

assert(groups > 0, `no group named ${only}`);
console.log(`convoy1024: ${groups} group(s) OK`);
