// R1034 伏擊（卡面 docs/tasks/R1034-伏擊.md）：驗收 1–6 的模擬部分、頁面的純函式與接線。頁面在 tests/ambush1034-browser.mjs，負面守衛在 tests/ambush1034-negative.mjs。
// 用法：node tests/ambush1034.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorld, hashWorld, center, cellIdx, inGrid, blocks, waterAt, wireAt, ORD_IDLE, ORD_MOVE, ORD_ATTACK, UK_TRUCK, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { startZombies } from '../src/sim/zombies.ts';
import { createSandboxWorld } from '../src/sim/sandbox.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { ON24, DONE24, LOST24, gates24, own24 } from '../src/sim/convoy1024.ts';
import { START24, focus24, away24, convoy24 } from '../src/sim/ai1024.ts';
import { toggleAmbush34, ambushMode34, ambushLine34, ambushGoal34, ambushTitle34, ambushSummary34 } from '../src/ui/ambush1034.ts';
import { convoyLine24 } from '../src/ui/convoy1024.ts';
import { modeStep } from '../src/ui/startMenu.ts';
import { startOrderText } from '../src/ui/startOrder.ts';
import { saveTitle } from '../src/ui/saveGame.ts';
import { makeReport, newStats } from '../src/ui/report.ts';
import { ECO } from '../tools/duel.mjs';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿；台數、時間、補給照 R1024）
const CARD = { trucks: 8, goal: 5, lose: 4, first: 1200, every: 600, reach: 2, supply: 30 };
// 沒有 ambush 的局：R1033 頭（7fdf1a6）量的雜湊（scratch 的 r1034/pin.mjs）：萊伊護送、大河鎮護送、萊伊對打、萊伊突襲（帶警報）、鄉間攻堅
const PINS = {
  convoy: 'f0c2b7cc a504b8b5 1593a837 db86be0c 2689ade5 2d16d9d4 50a4ced2 @3618:1',
  townconvoy: '631b8ffe f90ff549 80ed3c0c 5ef2882a ff0cfff6 2a7ffe36 e4a2771e 5319235d 0ccb64d0 bd86bc0b @5429:1',
  rye: 'e228044b 3d4e7762 a116e68e b99d7200 bf08aac9 86a5b6a6 2f79f63d 6b0dd72a 8f11e484 70f78c6d dcb64695 ef3e88f7 @6000:-1',
  watch: '168b6a8b ee519e5d 6be5bb6e 34320e5b @2038:1',
  assault: '7897910e 11dcfe64 21f7d74f 41d4cc5e cd26dcf5 9de8fe32 f735234b 0980efc1 37b23539 39d95d0a ae728721 90d0a9db @6000:-1',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const hex = w => hashWorld(w).toString(16).padStart(8, '0');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hex(w)); } h.push(`@${w.tick}:${w.winner}`); return h.join(' '); };
const MAPS = { 0: [], 1: [{ t: 'map', id: 1 }], 2: [{ t: 'map', id: 2, vegetation: 1 }], 3: [{ t: 'map', id: 3, vegetation: 1 }], 4: [{ t: 'map', id: 4, vegetation: 1 }], 5: [{ t: 'map', id: 5, vegetation: 1, sym: 1 }] };
const DUEL = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const AMBUSH = { t: 'ambush' };
const make = (seed, map = 1, extra = [], cmd = AMBUSH, eco = ECO1014) => { const w = createWorld(seed); step(w, [...MAPS[map], eco, cmd, ...extra]); return w; };
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
const truck = (w, i) => w.units[w.convoy.trucks[i].id - 1];
const until = (w, f, max = 20000) => { while (!f() && w.tick < max) step(w, []); };
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
// 實驗場：萊伊、伏擊；只留我方 a 號與敵方 b 號（都不開火、放在自己指揮部旁邊、讓開卡車的路），其他都拿掉；兩座指揮部照舊
function lab(seed = 7) {
  const w = make(seed), a = w.units.find(u => u.alive && u.side === ME), b = w.units.find(u => u.alive && u.side === FOE);
  for (const u of w.units) { if (u !== a && u !== b) { u.alive = false; u.hp = 0; } u.cooldown = 1e9; }
  put(a, center(26), center(26)); put(b, center(8), center(1));
  w.events = [];
  return { w, a, b };
}

group('same', () => {
  const a = createWorld(3); step(a, [{ t: 'map', id: 1 }, ECO1014, { t: 'convoy' }, ...DUEL]);
  assert.equal(run(a, 9000, 500), PINS.convoy, 'same: a Rye convoy without ambush hashes as before (R1024)');
  const b = createWorld(1); step(b, [{ t: 'map', id: 3, vegetation: 1 }, ECO1014, { t: 'convoy' }, ...DUEL]);
  assert.equal(run(b, 9000, 500), PINS.townconvoy, 'same: a town convoy without ambush hashes as before (R1024)');
  const c = createWorld(4); step(c, [{ t: 'map', id: 1 }, ECO1014, ...DUEL]);
  assert.equal(run(c, 6000, 500), PINS.rye, 'same: a Rye AI duel hashes as before');
  const d = createWorld(1944); step(d, [{ t: 'map', id: 1 }, ECO1014, { t: 'raid', watch: 1 }, ...DUEL]);
  assert.equal(run(d, 6000, 500), PINS.watch, 'same: a Rye raid with watch hashes as before (R1033)');
  const e = createWorld(5); step(e, [{ t: 'map', id: 2, vegetation: 1 }, ECO1014, { t: 'assault' }, ...DUEL]);
  assert.equal(run(e, 6000, 500), PINS.assault, 'same: a country assault duel hashes as before (R1030)');
});

group('flag', () => {
  assert(isCommand(AMBUSH), 'flag: the net check takes ambush');
  const w = make(3);
  assert(w.convoy && w.convoy.ambush === 1, 'flag: ambush after eco at tick 0 sets up the convoy with ambush 1');
  assert.deepEqual([w.convoy.next, w.convoy.trucks.length, w.convoy.delivered, w.convoy.lost, w.convoy.gates.length, own24(w)], [CARD.first, 0, 0, 0, 2, FOE], 'flag: the first truck is due at a minute, none sent, two gates, the trucks are the enemy\'s');
  const noEco = createWorld(3); step(noEco, [{ t: 'map', id: 1 }, AMBUSH]);
  assert.equal(noEco.convoy, undefined, 'flag: no ambush without eco');
  const late = createWorld(3); step(late, [{ t: 'map', id: 1 }, ECO1014]); step(late, [AMBUSH]);
  assert.equal(late.convoy, undefined, 'flag: no ambush after tick 0');
  const z = createWorld(3); startZombies(z); step(z, [ECO1014, AMBUSH]);
  assert(z.zombies && z.convoy === undefined, 'flag: no ambush in zombie defence');
  const l = createWorld(3); step(l, [MAPS[5][0], { t: 'landing' }, ECO1014, AMBUSH]);
  assert(l.landing && l.convoy === undefined, 'flag: no ambush in coastal defence');
  const sb = createSandboxWorld(3); step(sb, [ECO1014, AMBUSH]);
  assert.equal(sb.convoy, undefined, 'flag: no ambush in the sandbox');
  for (const first of ['bridgehead', 'points', 'assault', 'hold', 'raid']) {
    const f = createWorld(3); step(f, [MAPS[first === 'bridgehead' ? 5 : 1][0], ECO1014, { t: first }, AMBUSH]);
    assert.equal(f.convoy, undefined, `flag: a ${first} game takes no ambush`);
  }
  const cv = createWorld(3); step(cv, [MAPS[1][0], ECO1014, { t: 'convoy' }, AMBUSH]);
  assert(cv.convoy && cv.convoy.ambush === undefined, 'flag: a convoy game stays a convoy');
  const again = make(3), twin = make(3); step(again, [{ t: 'convoy' }]); step(twin, []);
  assert.equal(hashWorld(again), hashWorld(twin), 'flag: a convoy command after the ambush changes nothing');
  for (const later of ['bridgehead', 'points', 'assault', 'hold', 'raid']) {
    const g = createWorld(3); step(g, [MAPS[later === 'bridgehead' ? 5 : 1][0], ECO1014, AMBUSH, { t: later }]);
    assert(g.convoy?.ambush === 1 && !g.bridgehead && !g.points && !g.assault && !g.raid, `flag: an ambush game takes no ${later}`);
  }
  const plain = createWorld(3); step(plain, [MAPS[1][0], ECO1014]);
  assert.equal(w.rng, plain.rng, 'flag: setting up the ambush draws nothing from the world RNG');
  const h0 = hashWorld(w), c = structuredClone(w); delete c.convoy.ambush;
  assert.notEqual(hashWorld(c), h0, 'hash: the ambush flag is in the hash');
});

group('gates', () => {
  for (const map of [0, 1, 2, 3, 4, 5]) {
    const w = make(1, map), s = w.convoy;
    assert(s?.ambush === 1, `gates: map ${map} takes the ambush`);
    // 從敵方指揮部走得到（四鄰、不穿房子與水；跟程式分開寫一份）
    const hq = hqAlive(w, FOE), seen = new Uint8Array(w.n * w.n), q = [];
    for (let dz = -1; dz <= hq.d; dz++) for (let dx = -1; dx <= hq.w; dx++) { const x = hq.x + dx, z = hq.z + dz; if (inGrid(w, x, z) && !blocks(w, x, z) && !waterAt(w, x, z) && !seen[cellIdx(w, x, z)]) { seen[cellIdx(w, x, z)] = 1; q.push([x, z]); } }
    for (let i = 0; i < q.length; i++) for (const [x, z] of [[q[i][0] + 1, q[i][1]], [q[i][0] - 1, q[i][1]], [q[i][0], q[i][1] + 1], [q[i][0], q[i][1] - 1]]) if (inGrid(w, x, z) && !blocks(w, x, z) && !waterAt(w, x, z) && !seen[cellIdx(w, x, z)]) { seen[cellIdx(w, x, z)] = 1; q.push([x, z]); }
    for (const [x, z] of [...s.gates, s.goal]) {
      assert(inGrid(w, x, z) && !w.occ[cellIdx(w, x, z)] && !wireAt(w, x, z) && !waterAt(w, x, z), `gates: map ${map} (${x},${z}) — on the map, no house, no wire, no water`);
      assert(seen[cellIdx(w, x, z)], `gates: map ${map} (${x},${z}) — reachable from the enemy headquarters`);
    }
    const n = w.n;
    assert(cheb(s.gates[0], [n - 1, 0]) <= 4 && cheb(s.gates[1], [0, n - 1]) <= 4, `gates: map ${map} — gate 0 by the (n−1, 0) corner, gate 1 by the (0, n−1) corner (${JSON.stringify(s.gates)})`);
    assert(cheb(s.goal, [hq.x + hq.w, hq.z + hq.d]) <= 2, `gates: map ${map} — the trucks drive to the enemy headquarters (${s.goal})`);
    assert.deepEqual(gates24(w, true), { gates: s.gates, goal: s.goal }, `gates: map ${map} — gates24 gives the same cells again (no randomness)`);
  }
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
  assert.deepEqual([u.id, u.side, u.kind, u.alive, s.trucks[0].gate, s.trucks[0].st], [n0 + 1, FOE, UK_TRUCK, true, 0, ON24], 'send: a new enemy truck, from gate 0, on the road');
  assert.deepEqual([u.x, u.z], [center(s.gates[0][0]), center(s.gates[0][1])], 'send: it starts on the gate cell');
  assert(u.order === ORD_MOVE && u.tx === s.goal[0] && u.tz === s.goal[1] && u.path.length > 0, 'send: it is told to drive to the enemy headquarters');
  stop();
  until(w, () => w.tick === CARD.first + CARD.every);
  assert.equal(s.trucks.length, 1, 'send: the second truck is not early');
  step(w, []);
  assert.deepEqual([s.trucks.length, s.trucks[1].gate, truck(w, 1).side], [2, 1, FOE], 'send: thirty seconds later the second comes on at the other gate');
  while (w.tick < CARD.first + CARD.trucks * CARD.every + 600) { step(w, []); stop(); }
  assert.deepEqual(s.trucks.map(t => t.gate), [0, 1, 0, 1, 0, 1, 0, 1], 'send: eight trucks in all, turn about from the two gates');
  assert(s.trucks.every(t => w.units[t.id - 1].kind === UK_TRUCK && w.units[t.id - 1].side === FOE), 'send: all enemy trucks');
});

group('deliver', () => {
  const { w } = lab();
  until(w, () => w.convoy.trucks.length === 1);
  const s = w.convoy, hq = hqAlive(w, FOE), u = truck(w, 0);
  const far = structuredClone(w);
  put(u, center(hq.x + hq.w - 1 + CARD.reach), center(hq.z));
  put(far.units[u.id - 1], center(hq.x + hq.w + CARD.reach), center(hq.z));
  const hp = u.hp;
  w.events = []; step(w, []); step(far, []);
  assert.equal(far.convoy.trucks[0].st, ON24, 'deliver: three cells from the enemy headquarters is not there yet');
  assert.deepEqual([s.trucks[0].st, s.delivered, u.alive, u.hp], [DONE24, 1, false, hp], 'deliver: two cells from the enemy headquarters it is delivered and leaves (not shot down)');
  assert.equal(w.eco.supply[FOE] - far.eco.supply[FOE], CARD.supply, 'deliver: +30 supply to the enemy');
  assert.equal(w.eco.supply[ME] - far.eco.supply[ME], 0, 'deliver: nothing to us');
  // 沒人擋：五台送到敵方贏
  const free = lab(); until(free.w, () => free.w.winner >= 0);
  assert.deepEqual([free.w.winner, free.w.convoy.delivered, free.w.convoy.lost], [FOE, CARD.goal, 0], 'lose: five delivered — the enemy wins');
  // 被打爛的算被毀；四台玩家贏
  const k = lab(), ks = k.w.convoy;
  for (let i = 0; i < CARD.lose; i++) {
    until(k.w, () => ks.trucks.length === i + 1);
    const v = truck(k.w, i); v.alive = false; v.hp = 0;
    step(k.w, []);
    assert.deepEqual([ks.trucks[i].st, ks.lost], [LOST24, i + 1], `win: truck ${i + 1} shot down counts`);
    if (i < CARD.lose - 1) assert.equal(k.w.winner, -1, `win: ${i + 1} shot down is not over yet`);
  }
  assert.equal(k.w.winner, ME, 'win: four shot down — we win');
  for (let i = 0; i < 2000; i++) step(k.w, []);
  assert.deepEqual([k.w.winner, ks.trucks.length, ks.lost], [ME, CARD.lose, CARD.lose], 'win: nothing more after the end');
  const h = lab(); hqAlive(h.w, FOE).hp = 0; step(h.w, []);
  assert.equal(h.w.winner, ME, 'win: knocking out the enemy headquarters still wins');
  const m = lab(); hqAlive(m.w, ME).hp = 0; step(m.w, []);
  assert.equal(m.w.winner, FOE, 'lose: losing our headquarters still loses');
});

group('ai', () => {
  const w = make(1, 1, DUEL, AMBUSH, ECO);   // 開局的兵照 R1024 的 ai 群（ECO：雙方一開始就有步兵可派）
  const s = w.convoy, sent = [-1, -1], hit = [], at = (u, c) => u.order === ORD_MOVE && u.tx === c[0] && u.tz === c[1];
  let steered = 0;
  while (w.tick < 12000 && w.winner < 0) {
    step(w, []);
    const ids = new Set(s.trucks.map(t => t.id));
    for (const sd of [0, 1]) if (sent[sd] < 0 && w.tick >= START24 && w.units.some(u => u.alive && u.side === sd && u.kind !== UK_TRUCK && s.gates.some(g => at(u, g)))) sent[sd] = w.tick;   // 攔截的一方：第一台一出來（還看不到）就改去下一台的進場點，所以兩個都算
    for (const u of w.units) if (u.alive && u.side === ME && u.order === ORD_ATTACK && ids.has(u.target) && !hit.includes(u.target)) hit.push(u.target);
    for (const t of s.trucks) { const u = w.units[t.id - 1]; if (t.st === ON24 && u.alive && u.order !== ORD_IDLE && !at(u, s.goal)) steered++; }
  }
  assert(sent[0] >= START24 && sent[1] >= START24 && sent[0] < START24 + 100 && sent[1] < START24 + 100, `ai: a minute in, both computers send units to a gate (${sent})`);
  assert(hit.length >= 2, `ai: our computer goes for the enemy trucks (${hit.length} attacked)`);
  assert.equal(steered, 0, 'ai: the enemy computer leaves its trucks on their road home');
  assert(w.winner >= 0 && (s.delivered >= CARD.goal || s.lost >= CARD.lose), `ai: the duel ends by the trucks (${s.delivered}/${s.lost})`);
  // 焦點：敵方護送最前面那台、玩家攔截看得到的那台
  const f = make(3, 1, DUEL), foe = f.ai.find(a => a.side === FOE), me = f.ai.find(a => a.side === ME);
  f.tick = START24;
  assert.deepEqual([focus24(f, foe, []), focus24(f, me, [])], [f.convoy.gates[0], f.convoy.gates[0]], 'ai: a minute in, both wait at the next gate');
  step(f, []); f.tick = START24 + CARD.every; step(f, []);   // 跳過中間那 30 秒（免得第一台在路上就被打掉）：兩步出兩台
  assert.deepEqual(f.convoy.trucks.map(t => t.st), [ON24, ON24], 'ai: fixture — two trucks on the road');
  const t0 = truck(f, 0), t1 = truck(f, 1), hq = hqAlive(f, ME);
  put(t0, center(10), center(10)); put(t1, center(hq.x - 12), center(hq.z - 12));   // 離我方指揮部 10 格外（10 格內看到敵人電腦先回防，卡車也算）
  assert.deepEqual(focus24(f, foe, []), [10, 10], 'ai: the enemy escorts the first truck on the road');
  assert.deepEqual(focus24(f, me, [t0, t1]), [hq.x - 12, hq.z - 12], 'ai: we go for the seen truck nearest our headquarters');
  assert.equal(focus24(f, { ...me, five: undefined }, [t0]), null, 'ai: older computers ignore the ambush');
  const raider = f.units.find(u => u.alive && u.side === FOE && u.kind !== UK_TRUCK); put(raider, center(hq.x), center(hq.z - 1));
  assert.equal(focus24(f, me, [raider, t0]), null, 'ai: home first when ours is attacked');
  // 攔截的先打卡車：小隊旁邊有一個護衛、焦點上有卡車，先打卡車（同 R1024 的攔截）
  const g = make(3, 1, DUEL, AMBUSH, ECO), gme = g.ai.find(a => a.side === ME);
  g.tick = START24; step(g, []);
  const tr = truck(g, 0), guard = g.units.find(u => u.alive && u.side === FOE && u.kind !== UK_TRUCK);
  put(tr, center(18), center(18));
  const squad = [...(away24(g, gme, [tr]) ?? [])].map(id => g.units[id - 1]);
  assert(squad.length > 0, 'ai: fixture — our computer picks a squad');
  put(squad[0], center(21), center(18)); put(guard, center(22), center(18));
  const override = new Map();
  convoy24(g, gme, g.units.filter(u => u.alive && u.side === ME), [tr, guard], override);
  assert.equal(override.get(squad[0].id)?.target, tr.id, 'ai: our squad shoots the truck before its escort');
});

group('save', () => {
  const fixture = () => { const w = make(3, 1, DUEL); until(w, () => w.convoy.trucks.length >= 3 && w.convoy.trucks.some(t => t.st === ON24) || w.winner >= 0); return w; };
  const w = fixture();
  assert(w.convoy.trucks.some(t => t.st === ON24), 'save: fixture — a truck on the road');
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
  assert(back && hashWorld(back) === hashWorld(w), 'save: a mid-game save reads back to the same hash');
  for (let i = 0; i < 600; i++) { step(w, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(w), 'save: and runs on the same');
  // 壞掉的存檔；解得回來時不用 assert.equal 比 null（R1020：錯誤會帶著整個世界）
  const v = fixture();
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(v))); mut(o); return decodeWorld(o); };
  const road = o => o.convoy.trucks.find(t => t.st === ON24);
  assert(bad(() => {}), 'save: fixture — the untouched save reads');
  assert(bad(o => { o.convoy.ambush = 2; }) === null, 'save: ambush is 1 or nothing');
  assert(bad(o => { delete o.convoy.ambush; }) === null, 'save: without the flag the enemy trucks are not a convoy');
  assert(bad(o => { o.units[road(o).id - 1].side = ME; }) === null, 'save: an ambush truck is the enemy\'s');
  assert(bad(o => { o.convoy.delivered++; }) === null, 'save: the delivered count matches the trucks');
});

group('duel', () => {
  for (const map of [1, 2, 3, 4, 5]) {
    const w = make(1, map, DUEL);
    while (w.winner < 0 && w.tick < 40000) step(w, []);
    const s = w.convoy;
    assert(w.winner >= 0, `duel: map ${map} ends (tick ${w.tick}, ${s.delivered} delivered, ${s.lost} lost)`);
    assert(s.trucks.length >= CARD.goal && s.delivered + s.lost >= 4, `duel: map ${map} — the trucks come and go (${s.trucks.length} sent, ${s.delivered}/${s.lost})`);
  }
});

group('page', () => {
  const q = new URLSearchParams('seed=4&mode=zombies&stage=2');
  toggleAmbush34(q); assert.equal(q.toString(), 'seed=4&mode=ambush', 'page: the ambush key switches the mode to ambush (and drops the campaign stage)');
  toggleAmbush34(q); assert.equal(q.toString(), 'seed=4', 'page: pressed again it goes back to a normal battle');
  const w = createWorld(1), on = new URLSearchParams('mode=ambush');
  assert(ambushMode34(on, true, w), 'page: mode=ambush with the valve on is an ambush game');
  assert(!ambushMode34(on, false, w), 'page: without the valve mode=ambush is ignored');
  assert(!ambushMode34(new URLSearchParams('mode=convoy'), true, w), 'page: convoy is not ambush');
  const z = createWorld(1); startZombies(z); assert(!ambushMode34(on, true, z), 'page: not in zombie defence');
  const g = make(1);
  assert.equal(ambushLine34(g), '伏擊 · 打掉 0／4 · 送到 0／5 · 下一台 60 秒', 'page: the status line counts down to the first truck');
  g.tick = 1210; g.convoy.delivered = 2; g.convoy.lost = 1;
  assert.equal(ambushLine34(g), '伏擊 · 打掉 1／4 · 送到 2／5 · 下一台 0 秒', 'page: the status line');
  const full = make(1); full.convoy.trucks = Array.from({ length: CARD.trucks }, (_, i) => ({ id: 1, gate: i % 2, st: DONE24 }));
  assert.equal(ambushLine34(full), '伏擊 · 打掉 0／4 · 送到 0／5', 'page: all eight out — no countdown');
  assert(['60 秒', '30 秒', '8 台', '4 台', '5 台', '+30', '敵方指揮部'].every(x => ambushGoal34().includes(x)), 'page: the start order gives the card\'s numbers');
  const o = startOrderText(1, true, '普通', 'ambush');
  assert(o.place.includes('伏擊') && o.place.includes('普通') && o.goal === ambushGoal34(), 'page: the start order says ambush and the AI');
  assert.deepEqual([modeStep('battle', 'ambush'), modeStep('ambush', 'battle'), modeStep('ambush', 'convoy'), modeStep('convoy', 'ambush'), modeStep('raid', 'ambush'), modeStep('sandbox', 'ambush')], ['ambush-pick', 'ambush-pick', 'ambush-pick', 'ambush-pick', 'ambush-pick', 'sb-exit'], 'page: the menu reaches ambush with its key');
  assert(saveTitle({ world: g, log: [], at: '', cam: null, stats: null }).startsWith('伏擊 · '), 'page: the save title says ambush');
  const r0 = lab().w;
  while (r0.convoy.trucks.length < 3) { step(r0, []); for (const t of r0.convoy.trucks) { const u = r0.units[t.id - 1]; if (u.alive) put(u, u.x, u.z); } }   // 車停在進場點
  truck(r0, 0).alive = false; step(r0, []);
  r0.winner = ME; const r = makeReport(r0, newStats(r0));
  assert.deepEqual(r.convoy, { delivered: 0, lost: 1, road: 2, sent: 3, ambush: 1 }, 'page: the report carries shot down, delivered, on the road, sent and the ambush');
  assert.equal(ambushTitle34(true) + ambushTitle34(false), '伏擊成功伏擊失敗', 'page: the report titles');
  assert.equal(ambushSummary34(r.convoy), '打掉 1／4 · 送到 0／5 · 路上 2 · 出車 3／8', 'page: the report line');
  const c = make(1, 1, [], { t: 'convoy' });
  assert.equal(makeReport(c, newStats(c)).convoy.ambush, undefined, 'page: a convoy report has no ambush');
  assert(convoyLine24(c).startsWith('護送 · '), 'page: a convoy keeps its status line');
});

group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes("if (V.r019 && ambushMode34(q, V.r1034, w)) issue({ t: 'ambush' }); else if"), 'wiring: the battle start sends ambush (after eco)');
  assert(main.includes("...(V.r1034 ? { ambush: () => { toggleAmbush34(q); reset(); } } : {})"), 'wiring: the ambush key resets into the mode');
  assert(main.includes("...(V.r1034 ? { ambush: phase === 'build' && !w.sandbox, ab: ambushMode34(q, V.r1034, w) } : {})"), 'wiring: the ambush key shows while setting up');
  assert(main.includes("...(ambushMode34(q, V.r1034, w) ? { mode: 'ambush' as const } : {})"), 'wiring: the start menu sees the ambush mode');
  assert(main.includes('mode: w.convoy?.ambush ? ambushLine34(w) : '), 'wiring: the status line shows the ambush');
  assert(main.includes("|| (ambushMode34(q, V.r1034, w) && 'ambush')"), 'wiring: the start order says ambush');
  assert(src('src/valves.ts').includes("get r1034() { return on('1034'); }"), 'wiring: the valve exists');
  assert(src('src/ui/startMenu.ts').includes("...(el('ambush-pick') ? ['ambush' as const] : [])"), 'wiring: the start menu offers ambush on every map');
  assert(src('src/ui/zombiesMode.ts').includes("ab = document.createElement('button'); ab.id = 'ambush-pick';"), 'wiring: the ambush key is made');
  const view = src('src/ui/reportView.ts');
  assert(view.includes('r.convoy?.ambush ? ambushTitle34(r.winner === 0) : r.convoy ?') && view.includes('r.convoy?.ambush ? `<p class="survival">${ambushSummary34(r.convoy)}</p>` : r.convoy ?'), 'wiring: the report says ambush');
  assert(src('src/ui/saveGame.ts').includes("w.convoy?.ambush ? '伏擊 · ' : w.convoy ?"), 'wiring: the save title says ambush');
  assert(src('src/sim/step.ts').includes("if (cmd.t === 'ambush') { if (!w.raid && !w.assault) start24(w, true); return; }"), 'wiring: the ambush command sets up the convoy the other way round');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1034 = /(^|&)noR1034=/.test(full1033) ? full1033 : `${full1033 ? full1033 + '&' : ''}noR1034=1`;") && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1034=1 unless a guard says otherwise');
});

assert(groups > 0, `no group named ${only}`);
console.log(`ambush1034: ${groups} group(s) OK`);
