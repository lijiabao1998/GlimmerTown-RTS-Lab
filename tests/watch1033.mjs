// R1033 警報（卡面 docs/tasks/R1033-警報.md）：驗收 1–5 的模擬部分、頁面的純函式與接線。頁面在 tests/watch1033-browser.mjs，負面守衛在 tests/watch1033-negative.mjs。
// 用法：node tests/watch1033.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorld, hashWorld, center, cellOf, inGrid, blocks, cellIdx, ORD_IDLE, TER_ROAD, TER_MUD, UK_INFANTRY, UK_LIGHT, UNIT_KINDS, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step, spotted } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { ring30 } from '../src/sim/assault1030.ts';
import { raid32, away32 } from '../src/sim/ai1032.ts';
import { HELP33, LEG33, WAY33, HELP_KINDS33, leg33 } from '../src/sim/watch1033.ts';
import { ALERT33, SEARCH33, watch33 } from '../src/sim/ai1033.ts';
import { raidLine32, raidSummary32 } from '../src/ui/raid1032.ts';
import { watchPart33, watchGoal33, watchSummary33, watchOrder33 } from '../src/ui/watch1033.ts';
import { makeReport, newStats } from '../src/ui/report.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const CARD = { way: 3, leg: 400, help: 1200, kinds: [UK_LIGHT, UK_INFANTRY, UK_INFANTRY], helpR: 2, alert: 10, search: 1200 };
// 沒有 watch 的局：R1032 頭量的雜湊（scratch 的 r1033/pin.mjs）：萊伊突襲、大河鎮突襲、萊伊對打、萊伊攻堅、鄉間堅守
const PINS = {
  raid: '49175b2b ab55a7fa e13b5c02 333d2595 a55f2704 a6d2f2de 4bf722e5 86a7db7f f6418a63 6cc76301 0cc7db44 7d503990 5660970a c61fa952 ee78386d ca108491 @8000:-1',
  townraid: 'a83213d9 4d4776ea a523faac c304f0f0 e03a07c4 25ea594d d28b485c b6d40882 d83105eb cf040406 3e1cb59d c0e12edf b7f8fe61 57f0f95d @7495:1',
  rye: 'e228044b 3d4e7762 a116e68e b99d7200 bf08aac9 86a5b6a6 2f79f63d 6b0dd72a 8f11e484 70f78c6d dcb64695 ef3e88f7 @6000:-1',
  assault: '2488c3ed 3350db56 68dbc383 b7d18193 6ee16251 b1f39a4b 3b2bed8a 09eca6a1 2b151e82 c168217f @5252:0',
  hold: '87cedb7b a5c5b6d7 82465029 c709dc1f e3e397b7 71d5b89e f00f04ac d72babd3 550cc78c edd863a7 c4e4d675 685666b8 @6000:-1',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const hex = w => hashWorld(w).toString(16).padStart(8, '0');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hex(w)); } h.push(`@${w.tick}:${w.winner}`); return h.join(' '); };
const MAPS = { 0: [], 1: [{ t: 'map', id: 1 }], 2: [{ t: 'map', id: 2, vegetation: 1 }], 3: [{ t: 'map', id: 3, vegetation: 1 }], 4: [{ t: 'map', id: 4, vegetation: 1 }], 5: [{ t: 'map', id: 5, vegetation: 1, sym: 1 }] };
const DUEL = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const FOE_AI = [{ t: 'ai', side: 1, level: 2, v: 5 }];
const RAID = { t: 'raid', watch: 1 };
const make = (seed, map = 1, extra = [], cmd = RAID, rules = []) => { const w = createWorld(seed); step(w, [...MAPS[map], ...rules, ECO1014, cmd, ...extra]); return w; };
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const unit = (w, p) => w.units[p.id - 1];
const kill = u => { u.alive = false; u.hp = 0; };
const at = u => [cellOf(u.x), cellOf(u.z)];

group('same', () => {
  const a = createWorld(1944); step(a, [{ t: 'map', id: 1 }, ECO1014, { t: 'raid' }, ...DUEL]);
  assert.equal(run(a, 8000, 500), PINS.raid, 'same: a Rye raid without watch hashes as before (R1032)');
  const b = createWorld(1); step(b, [{ t: 'map', id: 3, vegetation: 1 }, ECO1014, { t: 'raid' }, ...DUEL]);
  assert.equal(run(b, 8000, 500), PINS.townraid, 'same: a town raid without watch hashes as before (R1032)');
  const c = createWorld(4); step(c, [{ t: 'map', id: 1 }, ECO1014, ...DUEL]);
  assert.equal(run(c, 6000, 500), PINS.rye, 'same: a Rye AI duel hashes as before');
  const d = createWorld(7); step(d, [{ t: 'map', id: 1 }, ECO1014, { t: 'assault' }, ...DUEL]);
  assert.equal(run(d, 6000, 500), PINS.assault, 'same: a Rye assault duel hashes as before');
  const e = createWorld(5); step(e, [{ t: 'map', id: 2, vegetation: 1 }, ECO1014, { t: 'hold' }, ...DUEL]);
  assert.equal(run(e, 6000, 500), PINS.hold, 'same: a hold duel hashes as before');
});

group('flag', () => {
  assert(isCommand(RAID), 'flag: the net check takes raid with watch');
  assert.deepEqual([WAY33, LEG33, HELP33, ALERT33, SEARCH33], [CARD.way, CARD.leg, CARD.help, CARD.alert, CARD.search], 'flag: the card\'s numbers');
  assert.deepEqual(HELP_KINDS33, CARD.kinds, 'flag: a light tank and two infantry squads');
  const w = make(3);
  assert(w.raid?.watch && w.raid.watch.at === -1 && w.raid.watch.help.length === 0, 'flag: raid with watch 1 sets up the watch (no alarm yet, no help)');
  assert(!make(3, 1, [], { t: 'raid' }).raid.watch, 'flag: a raid without watch has none');
  assert(!make(3, 1, [], { t: 'raid', watch: 2 }).raid.watch, 'flag: only watch 1 counts');
  const plain = make(3, 1, [RAID], { t: 'raid' });
  assert(plain.raid && !plain.raid.watch, 'flag: a watch raid after a plain raid does nothing');
  const noEco = createWorld(3); step(noEco, [MAPS[1][0], RAID]);
  assert(!noEco.raid, 'flag: no eco, no raid');
  const late = createWorld(3); step(late, [MAPS[1][0], ECO1014]); step(late, [RAID]);
  assert(!late.raid, 'flag: only at tick 0');
  assert.equal(hex(make(3, 1, [RAID])), hex(make(3)), 'flag: a second raid does nothing');
  const h = hex(w), keep = w.raid.watch; delete w.raid.watch; assert.notEqual(hex(w), h, 'flag: the hash folds the watch'); w.raid.watch = keep;
  keep.at = 7; assert.notEqual(hex(w), h, 'flag: the hash folds the alarm step'); keep.at = -1;
  const b0 = keep.patrols[0].b[0]; keep.patrols[0].b[0] = b0 + 1; assert.notEqual(hex(w), h, 'flag: the hash folds the patrol points'); keep.patrols[0].b[0] = b0;
  assert.equal(hex(w), h, 'flag: fixture — put back');
  assert.equal(hex(make(3)), hex(make(3)), 'flag: the same map and seed set up the same way (no randomness)');
});

group('patrols', () => {
  for (const m of [0, 1, 2, 3, 4, 5]) for (const seed of [1, 2]) {
    const w = make(seed, m), s = w.raid, v = s.watch, hq = hqAlive(w, ME), tag = `map ${m} seed ${seed}`;
    assert.equal(v.patrols.length, s.guns.length - 1, `patrols: one patrol between each pair of guns (${tag})`);
    v.patrols.forEach((p, i) => {
      const u = unit(w, p);
      assert(u && u.alive && u.side === FOE && u.kind === UK_INFANTRY, `patrols: a patrol is one enemy infantry squad (${tag})`);
      assert.deepEqual(at(u), p.a, `patrols: it starts on its first point (${tag})`);
      assert.deepEqual([p.x, p.z], p.a, `patrols: its post is its first point (${tag})`);
      for (const [pt, gun] of [[p.a, s.guns[i]], [p.b, s.guns[i + 1]]]) {
        assert.equal(cheb(pt, [gun.x, gun.z]), CARD.way, `patrols: the points are three cells from the guns (${tag})`);
        assert(inGrid(w, pt[0], pt[1]) && !blocks(w, pt[0], pt[1]) && ![TER_ROAD, TER_MUD].includes(w.ter[cellIdx(w, pt[0], pt[1])]), `patrols: the points are open ground (${tag})`);
      }
      const d2 = c => (c[0] - hq.x) ** 2 + (c[1] - hq.z) ** 2, ring = [];
      const g = s.guns[i]; for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (Math.max(Math.abs(dx), Math.abs(dz)) === 3) ring.push([g.x + dx, g.z + dz]);
      assert(ring.filter(c => d2(c) < d2(p.a)).every(c => !inGrid(w, c[0], c[1]) || blocks(w, c[0], c[1]) || [TER_ROAD, TER_MUD].includes(w.ter[cellIdx(w, c[0], c[1])]) || w.units.some(x => x.alive && cellOf(x.x) === c[0] && cellOf(x.z) === c[1])), `patrols: the first point is the open cell nearest our HQ (${tag})`);
    });
  }
});

group('legs', () => {
  const w = make(4, 1, FOE_AI), p = w.raid.watch.patrols[0], u = unit(w, p);
  for (const t of [0, 399, 800, 1199]) { w.tick = t; assert.deepEqual(leg33(w, p), p.a, `legs: tick ${t} heads for the first point`); }
  for (const t of [400, 799, 1200]) { w.tick = t; assert.deepEqual(leg33(w, p), p.b, `legs: tick ${t} heads for the second point`); }
  const v = make(4, 1, FOE_AI), q = v.raid.watch.patrols[0], qu = unit(v, q);
  while (v.tick < CARD.leg + 350) step(v, []);
  assert.equal(v.raid.watch.at, -1, 'legs: fixture — no alarm while the team waits at home');
  assert(cheb(at(qu), q.b) <= 1, `legs: the patrol walks to its second point in the second leg (${at(qu)} vs ${q.b})`);
  while (v.tick < 2 * CARD.leg + 350) step(v, []);
  assert(cheb(at(qu), q.a) <= 1, 'legs: and back to the first in the third');
  void u;
});

// 找一個離守衛 d 格、白天看得到的格（給警報與夜裡用）
function seenCell(w, g, d) {
  for (let dz = -d; dz <= d; dz++) for (let dx = -d; dx <= d; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
    const x = g[0] + dx, z = g[1] + dz;
    if (inGrid(w, x, z) && !blocks(w, x, z) && spotted(w, FOE, center(x), center(z))) return [x, z];
  }
  return null;
}

group('alarm', () => {
  const w = make(5, 1);
  for (let i = 0; i < 200; i++) step(w, []);
  assert.equal(w.raid.watch.at, -1, 'alarm: not raised while nobody is seen or hurt');
  const g = unit(w, w.raid.guards[0]), c = seenCell(w, at(g), 5), r = unit(w, w.raid.team[0]);
  assert(c, 'alarm: fixture — a cell five from a guard that the enemy sees');
  put(r, center(c[0]), center(c[1]));
  const t = w.tick; step(w, []);
  assert.deepEqual([w.raid.watch.at, w.raid.watch.ax, w.raid.watch.az], [t, ...c], 'alarm: raised the step a raider is seen, at that raider\'s cell');
  const h = make(5, 1), hg = unit(h, h.raid.guards[1]);
  for (let i = 0; i < 50; i++) step(h, []);
  hg.hp -= 1; const t2 = h.tick, c2 = at(hg); step(h, []);
  assert.deepEqual([h.raid.watch.at, h.raid.watch.ax, h.raid.watch.az], [t2, ...c2], 'alarm: a hurt guard raises it (shots wake the camp), at the guard\'s cell');
  const k = make(5, 1), tk = k.tick; kill(unit(k, k.raid.guns[2])); step(k, []);
  assert.equal(k.raid.watch.at, tk, 'alarm: a downed gun raises it');
  const pz = make(5, 1), tp = pz.tick; unit(pz, pz.raid.watch.patrols[0]).hp -= 1; step(pz, []);
  assert.equal(pz.raid.watch.at, tp, 'alarm: a hurt patrol raises it');
  const first = h.raid.watch.at; for (let i = 0; i < 30; i++) step(h, []); unit(h, h.raid.guards[0]).hp -= 1; step(h, []);
  assert.equal(h.raid.watch.at, first, 'alarm: raised only once');
  // 夜裡：白天 5 格看得到的地方，夜裡看不到（R1026 只看三分之一）
  const day = make(6, 1), night = make(6, 1, [], RAID, [{ t: 'rules', night: 1 }]);
  assert(night.rules?.night === 1 && night.raid?.watch, 'alarm: fixture — a night raid with watch');
  const dg = at(unit(day, day.raid.guards[0])), dc = seenCell(day, dg, 5);
  assert(dc, 'alarm: fixture — a day cell five from a guard');
  put(unit(day, day.raid.team[0]), center(dc[0]), center(dc[1])); put(unit(night, night.raid.team[0]), center(dc[0]), center(dc[1]));
  step(day, []); step(night, []);
  assert(day.raid.watch.at >= 0 && night.raid.watch.at === -1, 'alarm: five cells off a guard is seen by day, not at night');
});

group('help', () => {
  const w = make(7, 1), v = w.raid.watch;
  unit(w, w.raid.guards[0]).hp -= 1; step(w, []);
  const t = v.at; assert(t >= 0, 'help: fixture — alarm raised');
  while (w.tick < t + CARD.help) step(w, []);
  assert.equal(v.help.length, 0, 'help: not one step early');
  const n = w.units.length; step(w, []);
  assert.equal(v.help.length, 3, 'help: three units on the step sixty seconds after the alarm');
  assert.equal(w.units.length, n + 3, 'help: new units');
  const foe = hqAlive(w, FOE);
  v.help.forEach((p, i) => { const u = unit(w, p); assert(u.alive && u.side === FOE && u.kind === CARD.kinds[i] && ring30(foe, p.x, p.z) === CARD.helpR, 'help: a light tank and two squads, two cells out from the enemy HQ'); });
  for (let i = 0; i < 400; i++) step(w, []);
  assert.equal(v.help.length, 3, 'help: sent once');
  const d = make(7, 1); for (const b of d.blds) if (b === hqAlive(d, FOE)) b.hp = 0;
  unit(d, d.raid.guards[0]).hp -= 1; step(d, []);
  while (d.tick <= d.raid.watch.at + CARD.help + 1) step(d, []);
  assert.equal(d.raid.watch.help.length, 0, 'help: no enemy HQ, no help');
});

group('ai', () => {
  const w = make(5, 3, DUEL), s = w.raid, v = s.watch, foe = w.ai.find(a => a.side === FOE);
  const hidden = [...(away32(w, foe) ?? [])].sort();
  assert.deepEqual(hidden, [...s.guns, ...s.guards, ...v.patrols].map(p => p.id).sort(), 'ai: the patrols are hidden from the enemy computer\'s tactics');
  const p = v.patrols[0], pu = unit(w, p);
  put(pu, center(p.a[0]), center(p.a[1])); w.tick = CARD.leg;
  let o = new Map(); watch33(w, foe, [], o);
  assert.deepEqual(o.get(pu.id), { t: 'move', side: FOE, ids: [pu.id], x: p.b[0], z: p.b[1] }, 'ai: a patrol walks its leg');
  const r = unit(w, s.team[0]);
  o = new Map(); watch33(w, foe, [r], o);
  assert.deepEqual(o.get(pu.id), { t: 'attack', side: FOE, ids: [pu.id], target: r.id }, 'ai: a patrol that sees a raider shoots');
  // 警報後：守衛管 10 格
  const g0 = s.guards[0], gun = s.guns[g0.gun], gu = unit(w, g0);
  put(r, center(gun.x + 8), center(gun.z));
  o = new Map(); raid32(w, foe, [r], o); watch33(w, foe, [r], o);
  assert.notEqual(o.get(gu.id)?.t, 'attack', 'ai: before the alarm a raider eight cells off is left to the gun\'s own range');
  v.at = w.tick; v.ax = gun.x; v.az = gun.z;
  o = new Map(); raid32(w, foe, [r], o); watch33(w, foe, [r], o);
  assert.deepEqual(o.get(gu.id), { t: 'attack', side: FOE, ids: [gu.id], target: r.id }, 'ai: after the alarm guards take raiders within ten cells');
  put(r, center(gun.x + CARD.alert + 2), center(gun.z));
  o = new Map(); raid32(w, foe, [r], o); watch33(w, foe, [r], o);
  assert.notEqual(o.get(gu.id)?.t, 'attack', 'ai: but not farther than ten');
  o = new Map(); watch33(w, foe, [], o); put(pu, center(p.b[0]), center(p.b[1])); o = new Map(); watch33(w, foe, [], o);
  assert.deepEqual(o.get(pu.id), { t: 'move', side: FOE, ids: [pu.id], x: p.a[0], z: p.a[1] }, 'ai: after the alarm a patrol with nobody to shoot goes back to its first gun');
  // 援兵：先去警報那一格，搜完往突擊隊出發的地方追
  while (w.tick < v.at + CARD.help + 1 && w.winner < 0) step(w, []);
  assert(v.help.length === 3, 'ai: fixture — help is out');
  const hu = unit(w, v.help[0]); put(hu, hu.x, hu.z);
  o = new Map(); watch33(w, foe, [], o);
  assert.deepEqual(o.get(hu.id), { t: 'move', side: FOE, ids: [hu.id], x: v.ax, z: v.az }, 'ai: help first heads for the alarm cell');
  w.tick = v.at + CARD.help + CARD.search; put(hu, hu.x, hu.z);
  const home = s.team.find(q => unit(w, q).alive);
  o = new Map(); watch33(w, foe, [], o);
  assert.deepEqual(o.get(hu.id), { t: 'move', side: FOE, ids: [hu.id], x: home.x, z: home.z }, 'ai: after the search it chases to where the team set out');
  const seen = unit(w, home);
  o = new Map(); watch33(w, foe, [seen], o);
  assert.deepEqual(o.get(hu.id), { t: 'attack', side: FOE, ids: [hu.id], target: seen.id }, 'ai: help shoots a raider it sees');
});

group('duel', () => {
  const w = make(1944, 1, DUEL);
  while (w.winner < 0 && w.tick < 20000) step(w, []);
  assert(w.winner >= 0, 'duel: a computer-vs-computer raid with watch ends');
  assert(w.raid.watch.at >= 0, 'duel: the alarm goes up');
});

group('save', () => {
  const w = make(1, 1, DUEL);
  while (w.tick < 1900 && w.winner < 0) step(w, []);
  assert(w.winner < 0 && w.raid.watch.at >= 0 && w.raid.watch.help.length, 'save: fixture — alarm and help by tick 1900 on Rye');
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
  assert(back && hex(back) === hex(w), 'save: a mid-game save reads back to the same hash');
  for (let i = 0; i < 400; i++) { step(w, []); step(back, []); }
  assert.equal(hex(back), hex(w), 'save: and runs on the same');
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  assert(bad(() => {}), 'save: fixture — the untouched save reads');
  const slot = (side, kind) => w.units.findIndex(u => !u.alive && u.side === side && (kind === undefined || u.kind === kind)) + 1;
  assert(bad(o => { o.raid.watch.patrols[0].id = slot(ME, UK_INFANTRY); }) === null, 'save: patrols are enemy infantry');
  assert(bad(o => { o.raid.watch.patrols[0].b = [-1, 0]; }) === null, 'save: patrol points are on the map');
  assert(bad(o => { o.raid.watch.help.push({ ...o.raid.watch.help[0], id: slot(FOE, UK_INFANTRY) }); }) === null, 'save: at most three help units');
  assert(bad(o => { o.raid.watch.at = o.raid.until; }) === null, 'save: the alarm is within the time limit');
  assert(bad(o => { o.raid.watch.ax = -1; }) === null, 'save: a raised alarm has its cell on the map');
  assert(bad(o => { o.raid.watch.help[0].id = o.raid.guards.find(g => o.units[g.id - 1].kind === UK_INFANTRY).id; }) === null, 'save: no unit is on two lists');
});

group('page', () => {
  const w = make(8, 1);
  assert.equal(watchPart33(w), '沒被發現', 'page: not seen yet');
  assert.match(raidLine32(w), /^突襲 · 砲 3／3 · 突擊隊 6／6 · 沒被發現 · 還有 \d+:\d\d$/, 'page: the status line carries the watch part before the clock');
  unit(w, w.raid.guards[0]).hp -= 1; step(w, []);
  assert.equal(watchPart33(w), '警報！援兵 1:00', 'page: the alarm counts down to the help');
  for (let i = 0; i < 100; i++) step(w, []);
  assert.equal(watchPart33(w), '警報！援兵 0:55', 'page: the countdown runs');
  while (w.tick <= w.raid.watch.at + CARD.help) step(w, []);
  assert.equal(watchPart33(w), '援兵到了', 'page: help is here');
  assert.equal(watchPart33(make(8, 1, [], { t: 'raid' })), '', 'page: nothing without watch');
  assert.match(raidLine32(make(8, 1, [], { t: 'raid' })), /^突襲 · 砲 3／3 · 突擊隊 6／6 · 還有 \d+:\d\d$/, 'page: the R1032 status line without watch');
  assert(['20 秒', '10 格', '60 秒', '輕坦克', '兩班步兵', '夜裡'].every(x => watchGoal33().includes(x)), 'page: the start order gives the card\'s numbers');
  const o = { place: 'p', title: 't', goal: 'g' };
  assert.equal(watchOrder33(true, o).goal, `g${watchGoal33()}`, 'page: the watch line follows the raid goal');
  assert.equal(watchOrder33(false, o), o, 'page: no watch, same start order');
  assert.equal(watchSummary33(undefined), '', 'page: no watch, nothing on the report line');
  assert.equal(watchSummary33(-1), ' · 沒拉警報', 'page: the report line says the alarm never went up');
  assert.equal(watchSummary33(2410), ' · 警報 2:01', 'page: the report line gives when the alarm went up');
  assert.equal(raidSummary32({ used: 6000, down: 1, guns: 3, left: 4, team: 6, alarm: 2410 }), '炸掉砲 1／3 · 突擊隊剩 4／6 · 用了 5:00 · 警報 2:01', 'page: the report line with the alarm');
  assert.equal(raidSummary32({ used: 6000, down: 1, guns: 3, left: 4, team: 6 }), '炸掉砲 1／3 · 突擊隊剩 4／6 · 用了 5:00', 'page: the R1032 report line');
  const r = make(8, 1);
  unit(r, r.raid.guards[0]).hp -= 1; step(r, []); r.tick = 3000; r.winner = FOE;
  const st = newStats(r); st.endTick = 2990;
  assert.deepEqual(makeReport(r, st).raid, { used: 2990, down: 0, guns: 3, left: 6, team: 6, alarm: r.raid.watch.at }, 'page: the report keeps the alarm step');
  const q = make(8, 1, [], { t: 'raid' }); q.winner = FOE;
  assert(!('alarm' in makeReport(q, newStats(q)).raid), 'page: no alarm field without watch');
});

group('wiring', () => {
  const S = src('src/sim/step.ts'), M = src('src/main.ts');
  assert(S.includes("if (cmd.t === 'raid' && cmd.watch === 1) { if (!w.raid) { start32(w); start33(w); } return; }"), 'wiring: raid with watch sets up the raid and the watch');
  assert(S.includes('if (w.raid?.watch) step33(w);'), 'wiring: the watch runs every step');
  assert(src('src/sim/ai2.ts').includes('if (st.five && w.raid?.watch) watch33(w, st, seen, override);'), 'wiring: the fifth computer runs the watch');
  assert(/raid32\(w, st, seen, override\);[^\n]*\n  if \(st\.five && w\.raid\?\.watch\) watch33\(w, st, seen, override\);/.test(src('src/sim/ai2.ts')), 'wiring: the watch runs after the raid orders (its orders win)');
  assert(src('src/sim/ai1032.ts').includes('...(st.side === SIDE_PLAYER ? [] : away33(w))'), 'wiring: the patrols and help are hidden from the enemy tactics');
  assert(src('src/sim/worldCodec.ts').includes('if (!ok33(r)) return null;'), 'wiring: the save check reads the watch');
  assert(M.includes("if (V.r019 && V.r1033 && raidMode32(q, V.r1032, w)) issue({ t: 'raid', watch: 1 }); else if (V.r019 && raidMode32(q, V.r1032, w)) issue({ t: 'raid' });"), 'wiring: the battle start sends raid with watch (without the valve the R1032 raid)');
  assert(M.includes('watchOrder33(raidMode32(q, V.r1032, w) && V.r1033, startOrderText('), 'wiring: the start order adds the watch line');
  assert(src('src/ui/raid1032.ts').includes('watchPart33(w)'), 'wiring: the status line shows the watch');
  assert(src('src/ui/raid1032.ts').includes('watchSummary33(r.alarm)'), 'wiring: the report line shows the alarm');
  assert(src('src/valves.ts').includes("get r1033() { return on('1033'); }"), 'wiring: the valve');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1033 = /(^|&)noR1033=/.test(full1032) ? full1032 : `${full1032 ? full1032 + '&' : ''}noR1033=1`;") && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /const url87 = [^\n]*full1036/.test(cdp), 'wiring: the cdp valve chain adds noR1033=1');
});

assert(groups > 0, `no group named ${only}`);
console.log(`watch1033: ${groups} group(s) OK`);
