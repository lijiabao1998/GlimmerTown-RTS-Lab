// R1036 搶運（卡面 docs/tasks/R1036-搶運.md）：驗收 1–6、8 的模擬部分、頁面的純函式與接線。頁面在 tests/haul1036-browser.mjs，負面守衛在 tests/haul1036-negative.mjs。
// 用法：node tests/haul1036.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorld, hashWorld, center, SUB, ORD_IDLE, ORD_MOVE, ORD_ATTACK, UK_TRUCK, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { startZombies } from '../src/sim/zombies.ts';
import { createSandboxWorld } from '../src/sim/sandbox.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { ON24, DONE24, LOST24, gates24, side24 } from '../src/sim/convoy1024.ts';
import { START24, focus24, away24, convoy24, rival36 } from '../src/sim/ai1024.ts';
import { toggleHaul36, haulMode36, haulLine36, haulGoal36, haulTitle36, haulSummary36 } from '../src/ui/haul1036.ts';
import { modeStep } from '../src/ui/startMenu.ts';
import { startOrderText } from '../src/ui/startOrder.ts';
import { saveTitle } from '../src/ui/saveGame.ts';
import { makeReport, newStats } from '../src/ui/report.ts';
import { ECO } from '../tools/duel.mjs';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿；台數、時間、補給照 R1024）
const CARD = { trucks: 8, goal: 5, lose: 4, first: 1200, every: 600, reach: 2, supply: 30 };
// 沒有 haul 的局：R1035 的頭（e6085b6）量的雜湊（scratch 的 r1036/pin.mjs，兩個樹各跑一次一樣）：萊伊護送、大河鎮伏擊、萊伊對打、萊伊突襲（帶警報）、鄉間攻堅
const PINS = {
  convoy: 'f0c2b7cc a504b8b5 1593a837 db86be0c 2689ade5 2d16d9d4 50a4ced2 @3618:1',
  townambush: '3bf899a0 893f4c47 e0f6d54f 2acd3d6f 77099c6a 7eb0506a 5ba31898 bef41e9f 67f93fca @4612:1',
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
const HAUL = { t: 'haul' };
const make = (seed, map = 1, extra = [], cmd = HAUL, eco = ECO1014) => { const w = createWorld(seed); step(w, [...MAPS[map], eco, cmd, ...extra]); return w; };
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
const truck = (w, s, i) => w.units[s.trucks[i].id - 1];
const until = (w, f, max = 20000) => { while (!f() && w.tick < max) step(w, []); };
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const cellOf = u => [Math.floor(u.x / 256), Math.floor(u.z / 256)];
// 實驗場：萊伊、搶運；只留我方 a 號與敵方 b 號（都不開火、放在自己指揮部旁邊），其他都拿掉；兩座指揮部照舊
function lab(seed = 7) {
  const w = make(seed), a = w.units.find(u => u.alive && u.side === ME), b = w.units.find(u => u.alive && u.side === FOE);
  for (const u of w.units) { if (u !== a && u !== b) { u.alive = false; u.hp = 0; } u.cooldown = 1e9; }
  put(a, center(26), center(26)); put(b, center(8), center(1));
  w.events = [];
  return { w, a, b };
}
// 兩支車隊的車都停在原地（不讓它送到）
const hold = w => { for (const s of [w.convoy, w.rival]) for (const t of s.trucks) { const u = w.units[t.id - 1]; if (u.alive) put(u, u.x, u.z); } };
// 把 s 的第 i 台放到它自己指揮部旁邊（下一步就送到）
const home = (w, s, i) => { const hq = hqAlive(w, side24(s)); put(truck(w, s, i), center(hq.x + hq.w), center(hq.z)); };

group('same', () => {
  const a = createWorld(3); step(a, [{ t: 'map', id: 1 }, ECO1014, { t: 'convoy' }, ...DUEL]);
  assert.equal(run(a, 9000, 500), PINS.convoy, 'same: a Rye convoy hashes as before (R1024)');
  const b = createWorld(1); step(b, [{ t: 'map', id: 3, vegetation: 1 }, ECO1014, { t: 'ambush' }, ...DUEL]);
  assert.equal(run(b, 9000, 500), PINS.townambush, 'same: a town ambush hashes as before (R1034)');
  const c = createWorld(4); step(c, [{ t: 'map', id: 1 }, ECO1014, ...DUEL]);
  assert.equal(run(c, 6000, 500), PINS.rye, 'same: a Rye AI duel hashes as before');
  const d = createWorld(1944); step(d, [{ t: 'map', id: 1 }, ECO1014, { t: 'raid', watch: 1 }, ...DUEL]);
  assert.equal(run(d, 6000, 500), PINS.watch, 'same: a Rye raid with watch hashes as before (R1033)');
  const e = createWorld(5); step(e, [{ t: 'map', id: 2, vegetation: 1 }, ECO1014, { t: 'assault' }, ...DUEL]);
  assert.equal(run(e, 6000, 500), PINS.assault, 'same: a country assault duel hashes as before (R1030)');
});

group('flag', () => {
  assert(isCommand(HAUL), 'flag: the net check takes haul');
  const w = make(3);
  assert(w.convoy && w.convoy.ambush === undefined && w.rival && w.rival.ambush === 1, 'flag: haul after eco at tick 0 sets up our convoy and the enemy one (ambush 1)');
  assert.deepEqual([w.convoy.next, w.rival.next, w.convoy.trucks.length, w.rival.trucks.length, w.rival.delivered, w.rival.lost, side24(w.convoy), side24(w.rival)], [CARD.first, CARD.first, 0, 0, 0, 0, ME, FOE], 'flag: both due at a minute, none sent, ours and theirs');
  const noEco = createWorld(3); step(noEco, [{ t: 'map', id: 1 }, HAUL]);
  assert(noEco.convoy === undefined && noEco.rival === undefined, 'flag: no haul without eco');
  const late = createWorld(3); step(late, [{ t: 'map', id: 1 }, ECO1014]); step(late, [HAUL]);
  assert(late.convoy === undefined && late.rival === undefined, 'flag: no haul after tick 0');
  const z = createWorld(3); startZombies(z); step(z, [ECO1014, HAUL]);
  assert(z.zombies && z.rival === undefined && z.convoy === undefined, 'flag: no haul in zombie defence');
  const l = createWorld(3); step(l, [MAPS[5][0], { t: 'landing' }, ECO1014, HAUL]);
  assert(l.landing && l.rival === undefined && l.convoy === undefined, 'flag: no haul in coastal defence');
  const sb = createSandboxWorld(3); step(sb, [ECO1014, HAUL]);
  assert(sb.rival === undefined && sb.convoy === undefined, 'flag: no haul in the sandbox');
  for (const first of ['bridgehead', 'points', 'assault', 'hold', 'raid', 'convoy', 'ambush']) {
    const f = createWorld(3); step(f, [MAPS[first === 'bridgehead' ? 5 : 1][0], ECO1014, { t: first }, HAUL]);
    assert.equal(f.rival, undefined, `flag: a ${first} game takes no haul`);
    if (first === 'convoy' || first === 'ambush') assert.equal(f.convoy.ambush, first === 'ambush' ? 1 : undefined, `flag: a ${first} game stays a ${first}`);
  }
  for (const later of ['bridgehead', 'points', 'assault', 'hold', 'raid', 'convoy', 'ambush']) {
    const g = createWorld(3), twin = createWorld(3);
    step(g, [MAPS[later === 'bridgehead' ? 5 : 1][0], ECO1014, HAUL, { t: later }]); step(twin, [MAPS[later === 'bridgehead' ? 5 : 1][0], ECO1014, HAUL]);
    assert(g.rival && hashWorld(g) === hashWorld(twin), `flag: a haul game takes no ${later}`);
  }
  const plain = createWorld(3); step(plain, [MAPS[1][0], ECO1014]);
  assert.equal(w.rng, plain.rng, 'flag: setting up the haul draws nothing from the world RNG');
  const h0 = hashWorld(w), c = structuredClone(w); delete c.rival;
  assert.notEqual(hashWorld(c), h0, 'hash: the enemy convoy is in the hash');
  const d = structuredClone(w); d.rival.next++;
  assert.notEqual(hashWorld(d), h0, 'hash: the enemy convoy\'s state is in the hash');
});

group('gates', () => {
  for (const map of [0, 1, 2, 3, 4, 5]) {
    const w = make(1, map), c = w.convoy, r = w.rival, n = w.n;
    assert(c && r, `gates: map ${map} takes the haul`);
    const mine = gates24(w), theirs = gates24(w, true);
    assert.deepEqual([c.gates, c.goal], [mine.gates, mine.goal], `gates: map ${map} — our convoy as R1024`);
    assert.deepEqual([r.gates, r.goal], [[theirs.gates[1], theirs.gates[0]], theirs.goal], `gates: map ${map} — the enemy convoy as R1034, gates the other way round`);
    assert(cheb(c.gates[0], [n - 1, 0]) <= 4 && cheb(r.gates[0], [0, n - 1]) <= 4 && cheb(c.gates[1], [0, n - 1]) <= 4 && cheb(r.gates[1], [n - 1, 0]) <= 4, `gates: map ${map} — our first from the (n−1, 0) corner, theirs from the (0, n−1) corner (${JSON.stringify([c.gates, r.gates])})`);
    const hm = hqAlive(w, ME), hf = hqAlive(w, FOE);
    assert(cheb(c.goal, [hm.x - 1, hm.z - 1]) <= 2 && cheb(r.goal, [hf.x + hf.w, hf.z + hf.d]) <= 2, `gates: map ${map} — each drives home (${c.goal} / ${r.goal})`);
  }
});

group('send', () => {
  const { w } = lab();
  const c = w.convoy, r = w.rival, n = w.n;
  until(w, () => w.tick === CARD.first);
  assert.equal(c.trucks.length + r.trucks.length, 0, 'send: nothing before a minute');
  step(w, []);
  assert.deepEqual([c.trucks.length, r.trucks.length], [1, 1], 'send: a minute in, one truck each');
  const u = truck(w, c, 0), v = truck(w, r, 0);
  assert.deepEqual([u.side, v.side, u.kind, v.kind, c.trucks[0].st, r.trucks[0].st], [ME, FOE, UK_TRUCK, UK_TRUCK, ON24, ON24], 'send: ours and theirs, both trucks on the road');
  assert(cheb(cellOf(u), [n - 1, 0]) <= 4 && cheb(cellOf(v), [0, n - 1]) <= 4, `send: ours from the (n−1, 0) corner, theirs from the (0, n−1) corner (${cellOf(u)} / ${cellOf(v)})`);
  assert(u.order === ORD_MOVE && u.tx === c.goal[0] && u.tz === c.goal[1] && v.order === ORD_MOVE && v.tx === r.goal[0] && v.tz === r.goal[1], 'send: each drives to its own headquarters');
  hold(w);
  until(w, () => w.tick === CARD.first + CARD.every);
  assert.deepEqual([c.trucks.length, r.trucks.length], [1, 1], 'send: the second ones are not early');
  step(w, []);
  assert(cheb(cellOf(truck(w, c, 1)), [0, n - 1]) <= 4 && cheb(cellOf(truck(w, r, 1)), [n - 1, 0]) <= 4, 'send: thirty seconds later the corners swap');
  while (w.tick < CARD.first + CARD.trucks * CARD.every + 600) { step(w, []); hold(w); }
  assert.deepEqual([c.trucks.length, r.trucks.length], [CARD.trucks, CARD.trucks], 'send: eight each in all');
  assert(c.trucks.every(t => w.units[t.id - 1].side === ME) && r.trucks.every(t => w.units[t.id - 1].side === FOE), 'send: ours are ours, theirs are theirs');
});

group('deliver', () => {
  const { w } = lab();
  until(w, () => w.convoy.trucks.length === 1);
  const c = w.convoy, r = w.rival, far = structuredClone(w);
  home(w, c, 0); home(w, r, 0); hold(far);
  const s0 = [...w.eco.supply];
  step(w, []); step(far, []);
  assert.deepEqual([c.trucks[0].st, c.delivered, r.trucks[0].st, r.delivered, truck(w, c, 0).alive, truck(w, r, 0).alive], [DONE24, 1, DONE24, 1, false, false], 'deliver: each truck at its own headquarters is delivered and leaves');
  assert.deepEqual([w.eco.supply[ME] - far.eco.supply[ME], w.eco.supply[FOE] - far.eco.supply[FOE]], [CARD.supply, CARD.supply], `deliver: +30 supply to each side (${s0})`);
  // 四種結局：每一台一出來就送到或打掉，另一支停在進場點
  const play = (mine, theirs) => {
    const k = lab().w;
    while (k.winner < 0 && k.tick < 20000) {
      const before = [k.convoy.trucks.length, k.rival.trucks.length];
      step(k, []);
      if (k.winner >= 0) break;
      hold(k);
      for (const [s, act, was] of [[k.convoy, mine, before[0]], [k.rival, theirs, before[1]]]) if (s.trucks.length > was) {
        const i = s.trucks.length - 1;
        if (act === 'home') home(k, s, i); else if (act === 'kill') { const t = truck(k, s, i); t.alive = false; t.hp = 0; }
      }
    }
    return k;
  };
  const a = play('home', 'stay');
  assert.deepEqual([a.winner, a.convoy.delivered, a.rival.delivered], [ME, CARD.goal, 0], 'win: we deliver five — we win');
  const b = play('stay', 'home');
  assert.deepEqual([b.winner, b.rival.delivered, b.convoy.delivered], [FOE, CARD.goal, 0], 'lose: they deliver five — they win');
  const d = play('stay', 'kill');
  assert.deepEqual([d.winner, d.rival.lost, d.convoy.lost], [ME, CARD.lose, 0], 'win: four of theirs shot down — we win');
  const e = play('kill', 'stay');
  assert.deepEqual([e.winner, e.convoy.lost, e.rival.lost], [FOE, CARD.lose, 0], 'lose: four of ours shot down — they win');
  // 同一步兩邊都到了：先看我方的車隊
  const same = play('home', 'home');
  assert.deepEqual([same.winner, same.convoy.delivered, same.rival.delivered], [ME, CARD.goal, CARD.goal - 1], 'same step: both fifth deliveries in one step — ours is counted first');
  const both = play('kill', 'kill');
  assert.deepEqual([both.winner, both.convoy.lost], [FOE, CARD.lose], 'same step: both fourth losses in one step — ours is counted first, they win');
  for (let i = 0; i < 2000; i++) step(a, []);
  assert.deepEqual([a.winner, a.convoy.trucks.length, a.rival.trucks.length], [ME, CARD.goal, CARD.goal], 'win: nothing more after the end');
  const h = lab(); hqAlive(h.w, FOE).hp = 0; step(h.w, []);
  assert.equal(h.w.winner, ME, 'win: knocking out the enemy headquarters still wins');
  const m = lab(); hqAlive(m.w, ME).hp = 0; step(m.w, []);
  assert.equal(m.w.winner, FOE, 'lose: losing our headquarters still loses');
});

group('ai', () => {
  // 焦點：每一方兩個——我方護送自己的、攔敵方的；敵方攔我方的、護送自己的
  const f = make(3, 1, DUEL), foe = f.ai.find(a => a.side === FOE), me = f.ai.find(a => a.side === ME);
  f.tick = START24;
  assert.deepEqual([focus24(f, me, []), focus24(f, foe, [])], [f.convoy.gates[0], f.convoy.gates[0]], 'ai: a minute in, at our next gate: our escort and their interceptors');
  assert.deepEqual([focus24(f, me, [], f.rival), focus24(f, foe, [], f.rival)], [f.rival.gates[0], f.rival.gates[0]], 'ai: and at their next gate: our interceptors and their escort');
  step(f, []); f.tick = START24 + CARD.every; step(f, []);
  assert.deepEqual([f.convoy.trucks.map(t => t.st), f.rival.trucks.map(t => t.st)], [[ON24, ON24], [ON24, ON24]], 'ai: fixture — two trucks each on the road');
  const hm = hqAlive(f, ME), hf = hqAlive(f, FOE), r0 = truck(f, f.rival, 0), r1 = truck(f, f.rival, 1), c0 = truck(f, f.convoy, 0);
  put(c0, center(20), center(12)); put(r0, center(12), center(20)); put(r1, center(hm.x - 12), center(hm.z - 12));
  assert.deepEqual([focus24(f, me, []), focus24(f, foe, [], f.rival)], [[20, 12], [12, 20]], 'ai: each escort follows its first truck on the road');
  assert.deepEqual(focus24(f, me, [r0, r1], f.rival), [hm.x - 12, hm.z - 12], 'ai: our interceptors go for the seen enemy truck nearest our headquarters');
  assert.deepEqual(focus24(f, foe, [c0], f.convoy), [20, 12], 'ai: their interceptors go for our seen truck');
  assert(cheb([hf.x, hf.z], [12, 20]) > 10, 'ai: fixture — the enemy truck is clear of their headquarters');
  assert.equal(focus24(f, { ...me, five: undefined }, [r0], f.rival), null, 'ai: older computers ignore the haul');
  // 兩組不重疊：第一組（w.convoy）照 convoy24，第二組（w.rival）從剩下的人裡挑；away24 是兩組合起來（大河鎮：開局一分鐘雙方都有 4 個以上能派的兵，萊伊不夠兩組）
  const g = make(3, 3, DUEL, HAUL, ECO);
  until(g, () => g.convoy.trucks.length >= 1);
  for (const st of g.ai) {
    const mine = g.units.filter(u => u.alive && u.side === st.side), seen = g.units.filter(u => u.alive && u.side !== st.side);
    const o1 = new Map(), o2 = new Map();
    convoy24(g, st, mine, seen, o1); rival36(g, st, mine, seen, o2);
    const a = [...o1.keys()], b = [...o2.keys()], away = [...(away24(g, st, seen) ?? [])];
    assert(a.length > 0 && b.length > 0, `ai: side ${st.side} — two squads (${a} / ${b})`);
    assert(a.every(id => !b.includes(id)), `ai: side ${st.side} — the squads do not share units`);
    assert.deepEqual(away.slice().sort((x, y) => x - y), [...a, ...b].sort((x, y) => x - y), `ai: side ${st.side} — the earlier tactics leave both squads alone`);
  }
  // 攔截的先打卡車：我方第二組旁邊有一個敵方護衛、焦點上有敵方卡車
  const k = make(3, 3, DUEL, HAUL, ECO), kme = k.ai.find(a => a.side === ME);
  k.tick = START24; step(k, []);
  const tr = truck(k, k.rival, 0), guard = k.units.find(u => u.alive && u.side === FOE && u.kind !== UK_TRUCK);
  put(tr, center(18), center(18));
  const all = k.units.filter(u => u.alive && u.side === ME), o = new Map();
  rival36(k, kme, all, [tr, guard], o);
  const sq = [...o.keys()].map(id => k.units[id - 1]);
  assert(sq.length > 0, 'ai: fixture — our second squad');
  // 護衛站在卡車往我方攔截者那一邊一格：比卡車近，也在焦點旁邊（不動我方的人：兩組照離焦點遠近分，人一動組就可能換）
  put(guard, center(18 + Math.sign(Math.floor(sq[0].x / SUB) - 18)), center(18 + Math.sign(Math.floor(sq[0].z / SUB) - 18)));
  const d2 = u => (u.x - sq[0].x) * (u.x - sq[0].x) + (u.z - sq[0].z) * (u.z - sq[0].z);
  assert(d2(guard) < d2(tr), 'ai: fixture — the escort is nearer our interceptor than the truck');
  const o2 = new Map(); rival36(k, kme, all, [tr, guard], o2);
  assert.equal(o2.get(sq[0].id)?.target, tr.id, 'ai: our interceptors shoot the enemy truck before its escort');
  // 對打：電腦不改車的路、照卡車分出勝負
  const w = make(1, 1, DUEL, HAUL, ECO), hit = [new Set(), new Set()];
  let steered = 0;
  while (w.tick < 12000 && w.winner < 0) {
    step(w, []);
    for (const [s, sd] of [[w.convoy, FOE], [w.rival, ME]]) {
      const ids = new Set(s.trucks.map(t => t.id));
      for (const u of w.units) if (u.alive && u.side === sd && u.order === ORD_ATTACK && ids.has(u.target)) hit[sd].add(u.target);
      for (const t of s.trucks) { const u = w.units[t.id - 1]; if (t.st === ON24 && u.alive && u.order !== ORD_IDLE && !(u.order === ORD_MOVE && u.tx === s.goal[0] && u.tz === s.goal[1])) steered++; }
    }
  }
  assert(hit[ME].size >= 1 && hit[FOE].size >= 1, `ai: both computers go for the other side's trucks (${hit[ME].size} / ${hit[FOE].size})`);
  assert.equal(steered, 0, 'ai: the computers leave the trucks on their road home');
  const [c, r] = [w.convoy, w.rival];
  assert(w.winner >= 0 && (c.delivered >= CARD.goal || r.delivered >= CARD.goal || c.lost >= CARD.lose || r.lost >= CARD.lose), `ai: the duel ends by the trucks (${c.delivered}/${c.lost} · ${r.delivered}/${r.lost})`);
});

group('save', () => {
  for (const eco of [ECO1014, ECO]) {   // ECO 沒有 tp：卡車照 R1024 不用 tp（R092 的存檔檢查放過兩支車隊的車）
    const fixture = () => { const w = make(3, 1, DUEL, HAUL, eco); until(w, () => (w.convoy.trucks.some(t => t.st === ON24) && w.rival.trucks.some(t => t.st === ON24) && w.rival.trucks.length >= 2) || w.winner >= 0); return w; };
    const w = fixture();
    assert(w.rival.trucks.some(t => t.st === ON24), 'save: fixture — an enemy truck on the road');
    const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
    assert(back && hashWorld(back) === hashWorld(w), `save: a mid-game save reads back to the same hash (${eco.tp ? 'tp' : 'no tp'})`);
    for (let i = 0; i < 600; i++) { step(w, []); step(back, []); }
    assert.equal(hashWorld(back), hashWorld(w), 'save: and runs on the same');
  }
  // 壞掉的存檔；解得回來時不用 assert.equal 比 null（R1020：錯誤會帶著整個世界）
  const v = make(3, 1, DUEL); until(v, () => v.rival.trucks.some(t => t.st === ON24) && v.rival.trucks.length >= 2);
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(v))); mut(o); return decodeWorld(o); };
  const road = o => o.rival.trucks.find(t => t.st === ON24);
  assert(bad(() => {}), 'save: fixture — the untouched save reads');
  assert(bad(o => { delete o.rival.ambush; }) === null, 'save: the enemy convoy carries ambush 1');
  assert(bad(o => { o.rival.ambush = 2; }) === null, 'save: ambush is 1');
  assert(bad(o => { delete o.convoy; }) === null, 'save: no enemy convoy without ours');
  assert(bad(o => { o.convoy.ambush = 1; }) === null, 'save: our convoy is not an ambush');
  assert(bad(o => { o.units[road(o).id - 1].side = ME; }) === null, 'save: an enemy convoy truck is the enemy\'s');
  assert(bad(o => { o.rival.delivered++; }) === null, 'save: the delivered count matches the trucks');
  // 第一台出來之前（沒有車可以對 side）：兩支的 ambush 只能靠 ok36 擋
  const early = make(3, 1, DUEL), bad0 = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(early))); mut(o); return decodeWorld(o); };
  assert(bad0(() => {}), 'save: fixture — an early save reads');
  assert(bad0(o => { delete o.rival.ambush; }) === null, 'save: the enemy convoy carries ambush 1, even before its first truck');
  assert(bad0(o => { o.convoy.ambush = 1; }) === null, 'save: our convoy is not an ambush, even before its first truck');
  const cv = make(3, 1, DUEL, { t: 'convoy' }); until(cv, () => cv.convoy.trucks.length >= 2);
  assert(decodeWorld(JSON.parse(JSON.stringify(encodeWorld(cv)))), 'save: a convoy save still reads');
  const ab = make(3, 1, DUEL, { t: 'ambush' }); until(ab, () => ab.convoy.trucks.length >= 2);
  assert(decodeWorld(JSON.parse(JSON.stringify(encodeWorld(ab)))), 'save: an ambush save still reads');
});

group('duel', () => {
  for (const map of [1, 2, 3, 4, 5]) {
    const w = make(1, map, DUEL);
    while (w.winner < 0 && w.tick < 40000) step(w, []);
    const [c, r] = [w.convoy, w.rival];
    assert(w.winner >= 0, `duel: map ${map} ends (tick ${w.tick}; ours ${c.delivered}/${c.lost}, theirs ${r.delivered}/${r.lost})`);
    assert(c.trucks.length >= CARD.goal && r.trucks.length >= CARD.goal && c.trucks.length === r.trucks.length, `duel: map ${map} — both convoys come, the same count (${c.trucks.length} / ${r.trucks.length})`);
  }
});

group('page', () => {
  const q = new URLSearchParams('seed=4&mode=zombies&stage=2');
  toggleHaul36(q); assert.equal(q.toString(), 'seed=4&mode=haul', 'page: the haul key switches the mode to haul (and drops the campaign stage)');
  toggleHaul36(q); assert.equal(q.toString(), 'seed=4', 'page: pressed again it goes back to a normal battle');
  const w = createWorld(1), on = new URLSearchParams('mode=haul');
  assert(haulMode36(on, true, w), 'page: mode=haul with the valve on is a haul game');
  assert(!haulMode36(on, false, w), 'page: without the valve mode=haul is ignored');
  assert(!haulMode36(new URLSearchParams('mode=ambush'), true, w), 'page: ambush is not haul');
  const z = createWorld(1); startZombies(z); assert(!haulMode36(on, true, z), 'page: not in zombie defence');
  const g = make(1);
  assert.equal(haulLine36(g), '搶運 · 我方送到 0／5 被毀 0／4 · 敵方送到 0／5 被毀 0／4 · 下一台 60 秒', 'page: the status line counts down to the first trucks');
  g.tick = 1210; g.convoy.delivered = 2; g.convoy.lost = 1; g.rival.delivered = 3; g.rival.lost = 2;
  assert.equal(haulLine36(g), '搶運 · 我方送到 2／5 被毀 1／4 · 敵方送到 3／5 被毀 2／4 · 下一台 0 秒', 'page: the status line');
  const full = make(1); full.convoy.trucks = Array.from({ length: CARD.trucks }, (_, i) => ({ id: 1, gate: i % 2, st: DONE24 }));
  assert.equal(haulLine36(full), '搶運 · 我方送到 0／5 被毀 0／4 · 敵方送到 0／5 被毀 0／4', 'page: all eight out — no countdown');
  assert(['60 秒', '30 秒', '8 台', '4 台', '5 台', '30 補給', '不同的角'].every(x => haulGoal36().includes(x)), 'page: the start order gives the card\'s numbers');
  const o = startOrderText(1, true, '普通', 'haul');
  assert(o.place.includes('搶運') && o.place.includes('普通') && o.goal === haulGoal36(), 'page: the start order says haul and the AI');
  assert.deepEqual([modeStep('battle', 'haul'), modeStep('haul', 'battle'), modeStep('haul', 'ambush'), modeStep('convoy', 'haul'), modeStep('sandbox', 'haul')], ['haul-pick', 'haul-pick', 'ambush-pick', 'haul-pick', 'sb-exit'], 'page: the menu reaches haul with its key');
  assert(saveTitle({ world: g, log: [], at: '', cam: null, stats: null }).startsWith('搶運 · '), 'page: the save title says haul');
  const r0 = lab().w;
  while (r0.rival.trucks.length < 3) { step(r0, []); hold(r0); }
  truck(r0, r0.rival, 0).alive = false; step(r0, []); hold(r0);
  r0.winner = ME; const rep = makeReport(r0, newStats(r0));
  assert.deepEqual([rep.convoy, rep.rival], [{ delivered: 0, lost: 0, road: 3, sent: 3 }, { delivered: 0, lost: 1, road: 2, sent: 3 }], 'page: the report carries both convoys');
  assert.equal(haulTitle36(true) + haulTitle36(false), '搶運成功搶運失敗', 'page: the report titles');
  assert.equal(haulSummary36(rep.convoy, rep.rival), '我方：送到 0／5 · 被毀 0／4 · 路上 3 · 出車 3／8<br>敵方：送到 0／5 · 被毀 1／4 · 路上 2 · 出車 3／8', 'page: the report lines');
  const c = make(1, 1, [], { t: 'convoy' });
  assert.equal(makeReport(c, newStats(c)).rival, undefined, 'page: a convoy report has no enemy convoy');
});

group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes("else if (V.r019 && haulMode36(q, V.r1036, w)) issue({ t: 'haul' }); else if"), 'wiring: the battle start sends haul (after eco)');
  assert(main.includes("...(V.r1036 ? { haul: () => { toggleHaul36(q); reset(); } } : {})"), 'wiring: the haul key resets into the mode');
  assert(main.includes("...(V.r1036 ? { haul: phase === 'build' && !w.sandbox, hl: haulMode36(q, V.r1036, w) } : {})"), 'wiring: the haul key shows while setting up');
  assert(main.includes("...(haulMode36(q, V.r1036, w) ? { mode: 'haul' as const } : {})"), 'wiring: the start menu sees the haul mode');
  assert(main.includes(': w.rival ? haulLine36(w) : '), 'wiring: the status line shows the haul');
  assert(main.includes("|| (haulMode36(q, V.r1036, w) && 'haul')"), 'wiring: the start order says haul');
  assert(src('src/valves.ts').includes("get r1036() { return on('1036'); }"), 'wiring: the valve exists');
  assert(src('src/ui/startMenu.ts').includes("...(el('haul-pick') ? ['haul' as const] : [])"), 'wiring: the start menu offers haul on every map');
  assert(src('src/ui/zombiesMode.ts').includes("hl = document.createElement('button'); hl.id = 'haul-pick';"), 'wiring: the haul key is made');
  const view = src('src/ui/reportView.ts');
  assert(view.includes(': r.rival ? haulTitle36(r.winner === 0) : ') && view.includes('${haulSummary36(r.convoy, r.rival)}'), 'wiring: the report says haul');
  assert(src('src/ui/saveGame.ts').includes("w.rival ? '搶運 · ' : "), 'wiring: the save title says haul');
  const step36 = src('src/sim/step.ts');
  assert(step36.includes("if (cmd.t === 'haul') { start36(w); return; }") && step36.includes('if (w.rival) step24(w, w.rival);'), 'wiring: the haul command sets up both convoys and the step runs the enemy one');
  assert(src('src/sim/ai2.ts').includes('if (st.five && w.rival) rival36(w, st, all, seen, override);'), 'wiring: the computer runs the second squad');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1036 = /(^|&)noR1036=/.test(full1035) ? full1035 : `${full1035 ? full1035 + '&' : ''}noR1036=1`;") && /url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1036=1 unless a guard says otherwise');
});

assert(groups > 0, `no group named ${only}`);
console.log(`haul1036: ${groups} group(s) OK`);
