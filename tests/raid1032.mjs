// R1032 突襲（卡面 docs/tasks/R1032-突襲.md）：驗收 1–7 的模擬部分、頁面的純函式與接線。頁面在 tests/raid1032-browser.mjs，負面守衛在 tests/raid1032-negative.mjs。
// 用法：node tests/raid1032.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorld, hashWorld, center, cellOf, cellIdx, inGrid, blocks, ORD_IDLE, ORD_MOVE, TER_ROAD, TER_MUD, UK_MG, UK_INFANTRY, UK_SNIPER, UK_ENGINEER, UK_HOWITZER, SIDE_PLAYER as ME, SIDE_ENEMY as FOE } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { startZombies } from '../src/sim/zombies.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { ring30 } from '../src/sim/assault1030.ts';
import { TIME32, gunsLeft32, teamLeft32, home32 } from '../src/sim/raid1032.ts';
import { away32, raid32 } from '../src/sim/ai1032.ts';
import { toggleRaid32, raidMode32, raidLine32, raidGoal32, raidTitle32, raidSummary32 } from '../src/ui/raid1032.ts';
import { modeStep } from '../src/ui/startMenu.ts';
import { startOrderText } from '../src/ui/startOrder.ts';
import { saveTitle } from '../src/ui/saveGame.ts';
import { makeReport, newStats, statsStep } from '../src/ui/report.ts';
import { ECO } from '../tools/duel.mjs';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const CARD = { time: 18000, team: [UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_MG, UK_SNIPER, UK_ENGINEER], start: 2, guns: 3, near: 6, far: 10, space: 6, guards: [UK_MG, UK_INFANTRY], guardR: 2, home: 4, alert: 6, post: 1 };
// 沒有 raid 的局：R1031 頭（c8072f5）量的雜湊（scratch 的 r1032/pin.mjs）：萊伊第五版對打、萊伊護送、萊伊攻堅、大河鎮攻堅、鄉間堅守
const PINS = {
  rye: 'e228044b 3d4e7762 a116e68e b99d7200 bf08aac9 86a5b6a6 2f79f63d 6b0dd72a 8f11e484 70f78c6d dcb64695 ef3e88f7',
  convoy: '7cb94b35 ad07e4a9 ffb008b9 3443a71f a3c276d8 9da9f3c7 a79223b8',
  assault: '2488c3ed 3350db56 68dbc383 b7d18193 6ee16251 b1f39a4b 3b2bed8a 09eca6a1 2b151e82 c168217f',
  town: 'a4aed17f 580ad9b1 86967757 49ed7e42 bbfc6bed e115defb 5eb66cd0 e0857377',
  hold: '87cedb7b a5c5b6d7 82465029 c709dc1f e3e397b7 71d5b89e f00f04ac d72babd3 550cc78c edd863a7 c4e4d675 685666b8',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const hex = w => hashWorld(w).toString(16).padStart(8, '0');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hex(w)); } return h.join(' '); };
const MAPS = { 0: [], 1: [{ t: 'map', id: 1 }], 2: [{ t: 'map', id: 2, vegetation: 1 }], 3: [{ t: 'map', id: 3, vegetation: 1 }], 4: [{ t: 'map', id: 4, vegetation: 1 }], 5: [{ t: 'map', id: 5, vegetation: 1, sym: 1 }] };
const DUEL = [{ t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }];
const make = (seed, map = 1, extra = [], eco = ECO1014) => { const w = createWorld(seed); step(w, [...MAPS[map], eco, { t: 'raid' }, ...extra]); return w; };
const put = (u, x, z) => { u.x = x; u.z = z; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const unit = (w, p) => w.units[p.id - 1];
const kill = u => { u.alive = false; u.hp = 0; };

group('same', () => {
  const a = createWorld(4); step(a, [{ t: 'map', id: 1 }, ECO1014, ...DUEL]);
  assert.equal(run(a, 6000, 500), PINS.rye, 'same: a Rye AI duel without raid hashes as before');
  const b = createWorld(6); step(b, [{ t: 'map', id: 1 }, ECO1014, { t: 'convoy' }, ...DUEL]);
  assert.equal(run(b, 6000, 500), PINS.convoy, 'same: a Rye convoy duel hashes as before');
  const c = createWorld(7); step(c, [{ t: 'map', id: 1 }, ECO1014, { t: 'assault' }, ...DUEL]);
  assert.equal(run(c, 6000, 500), PINS.assault, 'same: a Rye assault duel (R1030) hashes as before');
  const d = createWorld(9); step(d, [{ t: 'map', id: 3, vegetation: 1 }, ECO1014, { t: 'assault' }, ...DUEL]);
  assert.equal(run(d, 4000, 500), PINS.town, 'same: a town assault duel (R1030) hashes as before');
  const e = createWorld(5); step(e, [{ t: 'map', id: 2, vegetation: 1 }, ECO1014, { t: 'hold' }, ...DUEL]);
  assert.equal(run(e, 6000, 500), PINS.hold, 'same: a hold duel (R1031) hashes as before');
});

group('flag', () => {
  assert(isCommand({ t: 'raid' }), 'flag: the net check takes raid');
  assert.equal(TIME32, CARD.time, 'flag: fifteen minutes');
  const w = make(3);
  assert(w.raid && w.raid.until === CARD.time && w.raid.guns.length && w.raid.team.length, 'flag: raid after eco at tick 0 sets up the raid');
  const noEco = createWorld(3); step(noEco, [MAPS[1][0], { t: 'raid' }]);
  assert(!noEco.raid, 'flag: no eco, no raid');
  const late = createWorld(3); step(late, [MAPS[1][0], ECO1014]); step(late, [{ t: 'raid' }]);
  assert(!late.raid, 'flag: only at tick 0');
  const z = createWorld(3); startZombies(z); step(z, [ECO1014, { t: 'raid' }]);
  assert(!z.raid, 'flag: not in zombie defence');
  for (const first of ['convoy', 'points', 'assault', 'hold']) { const o = createWorld(3); step(o, [MAPS[1][0], ECO1014, { t: first }, { t: 'raid' }]); assert(!o.raid && (o[first] || o.assault), `flag: not after ${first}`); }
  for (const after of ['convoy', 'points', 'bridgehead', 'assault', 'hold']) { const o = make(3, 1, [{ t: after }]); assert(o.raid && !o[after] && !o.assault, `flag: ${after} after raid is ignored`); }
  const once = make(3), twice = make(3, 1, [{ t: 'raid' }]);
  assert.equal(hex(twice), hex(once), 'flag: a second raid does nothing');
  const h = hex(once), keep = once.raid; delete once.raid; assert.notEqual(hex(once), h, 'flag: the hash folds the raid'); once.raid = keep;
  const g = once.raid.guards[0], gun = g.gun; g.gun = gun ? 0 : 1; assert.notEqual(hex(once), h, 'flag: the hash folds which gun a guard keeps'); g.gun = gun;
  assert.equal(hex(make(3)), hex(make(3)), 'flag: the same map and seed set up the same way (no randomness)');
});

group('clear', () => {
  for (const m of [0, 1, 3, 5]) {
    const w = make(3, m), s = w.raid, ids = new Set([...s.team, ...s.guns, ...s.guards].map(p => p.id));
    assert.deepEqual(w.units.filter(u => u.alive).map(u => u.id).sort((a, b) => a - b), [...ids].sort((a, b) => a - b), `clear: map ${m} — only the raid team, the guns and their guards are on the field`);
    assert(w.units.filter(u => !ids.has(u.id)).every(u => !u.alive && u.hp === 0 && u.order === ORD_IDLE && !u.path.length), `clear: map ${m} — the opening forces are taken off`);
  }
});

group('supply', () => {
  const w = make(3, 1, [], ECO);
  assert.deepEqual(w.eco.supply, [0, 0], 'supply: zero after the first tick');
  const w0 = make(3, 1, [{ t: 'produce', side: ME, kind: UK_INFANTRY }, { t: 'produce', side: FOE, kind: UK_INFANTRY }], ECO);
  assert.deepEqual(w0.eco.queue, [[], []], 'supply: zero at the start — a produce sent right after the raid at tick 0 queues nothing');
  let most = 0;
  while (w.tick < 2400) { step(w, w.tick === 100 ? [{ t: 'produce', side: ME, kind: UK_INFANTRY }, { t: 'produce', side: FOE, kind: UK_INFANTRY }] : []); most = Math.max(most, w.eco.supply[ME], w.eco.supply[FOE]); }
  assert.equal(most, 0, 'supply: ticks 1–2400 bring nothing to either side');
  assert.deepEqual(w.eco.queue, [[], []], 'supply: produce queues nothing');
});

group('team', () => {
  for (const m of [0, 1, 2, 3, 4, 5]) for (const eco of [ECO, ECO1014]) {
    const w = make(3, m, [], eco), hq = hqAlive(w, ME), s = w.raid, tag = `map ${m}${eco === ECO ? '' : ' full'}`;
    assert.deepEqual(s.team.map(p => unit(w, p).kind), CARD.team, `team: ${tag} — six: three infantry, a machine gun, a sniper, an engineer`);
    for (const p of s.team) {
      const u = unit(w, p), t = w.ter[cellIdx(w, p.x, p.z)];
      assert(u.side === ME && u.alive && cellOf(u.x) === p.x && cellOf(u.z) === p.z && u.order === ORD_IDLE, `team: ${tag} — ${p.id} is ours and stands on its start cell`);
      assert(ring30(hq, p.x, p.z) === CARD.start && t !== TER_ROAD && t !== TER_MUD && !blocks(w, p.x, p.z), `team: ${tag} — ${p.id} starts ${CARD.start} cells out from our HQ on open ground`);
    }
  }
});

group('guns', () => {
  for (const m of [0, 1, 2, 3, 4, 5]) for (const eco of [ECO, ECO1014]) {
    const w = make(3, m, [], eco), foe = hqAlive(w, FOE), hq = hqAlive(w, ME), s = w.raid, tag = `map ${m}${eco === ECO ? '' : ' full'}`;
    assert.equal(s.guns.length, CARD.guns, `guns: ${tag} — three guns`);
    for (const g of s.guns) {
      const u = unit(w, g), t = w.ter[cellIdx(w, g.x, g.z)], r = ring30(foe, g.x, g.z);
      assert(u.side === FOE && u.kind === UK_HOWITZER && u.alive && cellOf(u.x) === g.x && cellOf(u.z) === g.z, `guns: ${tag} — gun ${g.id} is an enemy howitzer on its post`);
      assert(r >= CARD.near && r <= CARD.far && t !== TER_ROAD && t !== TER_MUD && !blocks(w, g.x, g.z), `guns: ${tag} — gun ${g.id} ${CARD.near}–${CARD.far} cells out from the enemy HQ on open ground (${r})`);
    }
    for (const a of s.guns) for (const b of s.guns) if (a !== b) assert(cheb([a.x, a.z], [b.x, b.z]) >= CARD.space, `guns: ${tag} — guns are ${CARD.space} cells apart`);
    const d2 = g => (g.x - hq.x) ** 2 + (g.z - hq.z) ** 2;
    assert(d2(s.guns[0]) <= Math.min(...s.guns.map(d2)), `guns: ${tag} — the first gun is the one nearest our HQ`);
    assert.equal(s.guards.length, s.guns.length * CARD.guards.length, `guns: ${tag} — two guards a gun`);
    s.guns.forEach((g, i) => {
      const gs = s.guards.filter(x => x.gun === i);
      assert.deepEqual(gs.map(x => unit(w, x).kind), CARD.guards, `guns: ${tag} — gun ${i} has a machine gun and an infantry squad`);
      for (const x of gs) { const u = unit(w, x); assert(u.side === FOE && u.alive && cellOf(u.x) === x.x && cellOf(u.z) === x.z && cheb([x.x, x.z], [g.x, g.z]) <= CARD.guardR && cheb([x.x, x.z], [g.x, g.z]) > 0, `guns: ${tag} — guard ${x.id} within ${CARD.guardR} cells of its gun`); }
    });
  }
});

group('win', () => {
  const w = make(3, 1, [], ECO), s = w.raid;
  step(w, []);
  assert(w.winner < 0 && home32(w) === s.team.length, 'win: everyone at home but the guns stand — not yet');
  for (const g of s.guns) kill(unit(w, g));
  const far = unit(w, s.team[0]); put(far, center(20), center(20));
  step(w, []);
  assert(w.winner < 0, 'win: guns down but one raider still out — not yet');
  put(far, center(s.team[0].x), center(s.team[0].z));
  step(w, []);
  assert.equal(w.winner, ME, 'win: guns down and every raider back — the raid succeeds');
  step(w, []); assert.equal(w.winner, ME, 'win: decided once');
  const d = make(3, 1, [], ECO); for (const g of d.raid.guns) kill(unit(d, g)); kill(unit(d, d.raid.team[1])); put(unit(d, d.raid.team[0]), center(20), center(20)); step(d, []);
  assert(d.winner < 0, 'win: the dead do not have to come home, the living do');
  put(unit(d, d.raid.team[0]), center(d.raid.team[0].x), center(d.raid.team[0].z)); step(d, []);
  assert.equal(d.winner, ME, 'win: the living home with the guns down wins');
  const x = make(3, 1, [], ECO); for (const p of x.raid.team) kill(unit(x, p)); step(x, []);
  assert.equal(x.winner, FOE, 'win: the whole team lost — the raid fails');
  const t = make(3, 1, [], ECO); t.tick = CARD.time - 2; step(t, []);
  assert(t.tick === CARD.time - 1 && t.winner < 0, 'win: tick 17,999 still undecided');
  step(t, []);
  assert(t.tick === CARD.time && t.winner === FOE, 'win: tick 18,000 — out of time');
  const e = make(3, 1, [], ECO); hqAlive(e, FOE).hp = 0; step(e, []); step(e, []);
  assert(e.winner < 0, 'win: the enemy HQ falling does not end a raid');
  const o = make(3, 1, [], ECO); hqAlive(o, ME).hp = 0; step(o, []); step(o, []);
  assert.equal(o.winner, FOE, 'win: losing our HQ loses (nowhere to come home to)');
});

group('ai', () => {
  const w = make(5, 3, DUEL), s = w.raid, me = w.ai.find(a => a.side === ME), foe = w.ai.find(a => a.side === FOE);
  assert.deepEqual([...(away32(w, me) ?? [])].sort(), s.team.map(p => p.id).sort(), 'ai: our team is hidden from our computer\'s tactics');
  assert.deepEqual([...(away32(w, foe) ?? [])].sort(), [...s.guns, ...s.guards].map(p => p.id).sort(), 'ai: the guns and guards are hidden from the enemy computer\'s tactics');
  const g0 = s.guards[0], u0 = unit(w, g0), gun = s.guns[g0.gun];
  put(u0, center(g0.x + 3), center(g0.z));
  let o = new Map(); raid32(w, foe, [], o);
  assert.deepEqual(o.get(u0.id), { t: 'move', side: FOE, ids: [u0.id], x: g0.x, z: g0.z }, 'ai: a guard pulled off its post walks back');
  put(u0, center(g0.x), center(g0.z)); u0.order = ORD_MOVE; o = new Map(); raid32(w, foe, [], o);
  assert.deepEqual(o.get(u0.id), { t: 'stop', side: FOE, ids: [u0.id] }, 'ai: a guard on its post that was sent off stops');
  const r = unit(w, s.team[0]), far = unit(w, s.team[1]);
  put(r, center(gun.x + CARD.alert), center(gun.z)); put(far, center(gun.x + CARD.alert + 2), center(gun.z));
  o = new Map(); raid32(w, foe, [far], o);
  assert(![...o.values()].some(c => c && c.t === 'attack'), 'ai: raiders farther than six cells from a gun are left alone');
  o = new Map(); raid32(w, foe, [r, far], o);
  const mine = s.guards.filter(x => x.gun === g0.gun).map(x => unit(w, x));
  assert(mine.every(u => o.get(u.id)?.t === 'attack' && o.get(u.id).target === r.id), 'ai: a raider within six cells of a gun draws its guards');
  // 玩家那一方：去打離玩家指揮部最近、還在的那一門；那門附近看得到的敵人先打；砲都沒了走回出發那一格
  const v = make(5, 3, DUEL), sv = v.raid, mv = v.ai.find(a => a.side === ME), hq = hqAlive(v, ME);
  const d2 = g => (g.x - hq.x) ** 2 + (g.z - hq.z) ** 2, goal = sv.guns.slice().sort((a, b) => d2(a) - d2(b))[0];
  for (const p of sv.team) { const u = unit(v, p); put(u, u.x, u.z); }   // 第 0 步電腦已經下過指令：清掉，看這一步給什麼
  o = new Map(); raid32(v, mv, [], o);
  assert(sv.team.every(p => o.get(p.id)?.t === 'attack' && o.get(p.id).target === goal.id), 'ai: our team goes for the gun nearest our HQ');
  const near = sv.guards.find(x => sv.guns[x.gun] === goal), nu = unit(v, near);
  o = new Map(); raid32(v, mv, [nu], o);
  assert(sv.team.every(p => o.get(p.id)?.target === nu.id), 'ai: a guard seen near that gun is shot first');
  kill(unit(v, goal)); o = new Map(); raid32(v, mv, [], o);
  assert(sv.team.every(p => o.get(p.id)?.target !== goal.id && o.get(p.id)?.t === 'attack'), 'ai: a downed gun is dropped for the next');
  for (const g of sv.guns) kill(unit(v, g));
  const back = unit(v, sv.team[2]); put(back, center(sv.team[2].x - 5), center(sv.team[2].z - 5));
  o = new Map(); raid32(v, mv, [], o);
  assert.deepEqual(o.get(back.id), { t: 'move', side: ME, ids: [back.id], x: sv.team[2].x, z: sv.team[2].z }, 'ai: with the guns down each raider walks back to its start cell');
});

group('duel', () => {
  for (const [m, seed] of [[2, 1], [5, 1]]) {
    const w = make(seed, m, DUEL);
    while (w.winner < 0 && w.tick < CARD.time + 10) step(w, []);
    assert(w.winner === ME || w.winner === FOE, `duel: map ${m} seed ${seed} ends (${w.winner} at ${w.tick})`);
    assert(w.tick <= CARD.time, 'duel: never past the time limit');
    if (w.winner === ME) assert(!gunsLeft32(w) && home32(w) === teamLeft32(w), 'duel: a win means the guns are down and the living are home');
  }
});

group('save', () => {
  const w = make(3, 3, DUEL);
  while (w.tick < 2000 && w.winner < 0) step(w, []);
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
  assert(back && hex(back) === hex(w), 'save: a mid-game save reads back to the same hash');
  for (let i = 0; i < 400; i++) { step(w, []); step(back, []); }
  assert.equal(hex(back), hex(w), 'save: and runs on the same');
  const bad = mut => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); mut(o); return decodeWorld(o); };
  assert(bad(() => {}), 'save: fixture — the untouched save reads');
  const slot = (side, kind) => w.units.findIndex(u => !u.alive && u.side === side && (kind === undefined || u.kind === kind)) + 1;   // 開局拿掉的空槽（不在任何一張清單裡）
  assert(bad(o => { o.raid.guns[0].id = slot(ME); }) === null, 'save: guns are enemy howitzers');
  assert(bad(o => { o.raid.team[0].id = slot(FOE, UK_INFANTRY); }) === null, 'save: the team is ours');
  assert(bad(o => { o.raid.until = 24000; }) === null, 'save: the time limit is fifteen minutes');
  assert(bad(o => { o.raid.guns.push({ ...o.raid.guns[0], id: slot(FOE, UK_HOWITZER) }); }) === null, 'save: at most three guns');
  assert(bad(o => { o.raid.guards[0].gun = o.raid.guns.length; }) === null, 'save: a guard keeps one of the guns');
  assert(bad(o => { o.raid.guns = []; o.raid.guards = []; }) === null, 'save: a raid has a gun');
  const p = createWorld(3); step(p, [MAPS[3][0], ECO1014, { t: 'points' }]);
  const pts = JSON.parse(JSON.stringify(encodeWorld(p))).points;
  assert(bad(o => { o.points = pts; }) === null, 'save: not with another mode');
});

group('page', () => {
  const q = new URLSearchParams('seed=4&mode=hold&stage=2');
  toggleRaid32(q); assert.equal(q.toString(), 'seed=4&mode=raid', 'page: the raid key switches the mode to raid');
  toggleRaid32(q); assert.equal(q.toString(), 'seed=4', 'page: pressed again it goes back to a normal battle');
  const w = createWorld(1), on = new URLSearchParams('mode=raid');
  assert(raidMode32(on, true, w), 'page: mode=raid with the valve on is a raid');
  assert(!raidMode32(on, false, w), 'page: without the valve mode=raid is ignored');
  assert(!raidMode32(new URLSearchParams('mode=hold'), true, w), 'page: hold is not raid');
  const z = createWorld(1); startZombies(z); assert(!raidMode32(on, true, z), 'page: not in zombie defence');
  const g = make(1, 1, [], ECO), s = g.raid, n = s.guns.length;
  assert.equal(raidLine32(g), `突襲 · 砲 ${n}／${n} · 突擊隊 6／6 · 還有 15:00`, 'page: the status line counts guns and team, fifteen minutes');
  g.tick = CARD.time - 61 * 20; kill(unit(g, s.team[0])); kill(unit(g, s.guns[0]));
  assert.equal(raidLine32(g), `突襲 · 砲 ${n - 1}／${n} · 突擊隊 5／6 · 還有 1:01`, 'page: the status line counts the guns and the team left');
  for (const p of s.guns) kill(unit(g, p));
  put(unit(g, s.team[1]), center(20), center(20));
  assert.equal(raidLine32(g), '突襲 · 撤回 4／5 · 還有 1:01', 'page: with the guns down it counts who is back');
  assert(['3 門砲', '機槍', '15 分鐘', '4 格', '6 格', '不能造兵'].every(x => raidGoal32().includes(x)), 'page: the start order gives the card\'s numbers');
  const o = startOrderText(1, true, '普通', 'raid');
  assert(o.place.includes('突襲') && o.place.includes('普通') && o.goal === raidGoal32(), 'page: the start order says raid and the AI');
  assert.deepEqual([modeStep('battle', 'raid'), modeStep('raid', 'battle'), modeStep('raid', 'hold'), modeStep('hold', 'raid'), modeStep('sandbox', 'raid'), modeStep('battle', 'hold')], ['raid-pick', 'raid-pick', 'raid-pick', 'raid-pick', 'sb-exit', 'hold-pick'], 'page: the menu reaches raid with its key');
  assert(saveTitle({ world: g, log: [], at: '', cam: null, stats: null }).startsWith('突襲 · '), 'page: the save title says raid');
  const r0 = make(1, 1, [], ECO);
  kill(unit(r0, r0.raid.guns[1])); kill(unit(r0, r0.raid.team[2])); kill(unit(r0, r0.raid.team[4]));
  r0.tick = 3000; r0.winner = FOE;
  const st = newStats(r0); st.endTick = 2990;
  assert.deepEqual(makeReport(r0, st).raid, { used: 2990, down: 1, guns: r0.raid.guns.length, left: 4, team: 6 }, 'page: the report carries guns downed, team left and time used');
  const s1 = make(1, 1, [], ECO), st1 = newStats(s1); statsStep(st1, s1, [], true);
  const sum = a => a.reduce((p, x) => p + x, 0);
  assert.deepEqual([sum(st1.start[0]), sum(st1.start[1])], [6, s1.raid.guns.length + s1.raid.guards.length], "page: the report's opening row counts the team, the guns and the guards, not the cleared slots");
  assert.equal(raidTitle32(true) + raidTitle32(false), '突襲成功突襲失敗', 'page: the report titles');
  assert.equal(raidSummary32({ used: 2990, down: 2, guns: 3, left: 4, team: 6 }), '炸掉砲 2／3 · 突擊隊剩 4／6 · 用了 2:30', 'page: the report line');
});

group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes("if (V.r019 && raidMode32(q, V.r1032, w)) issue({ t: 'raid' }); else if (V.r019 && holdMode31(q, V.r1031, w))"), 'wiring: the battle start sends raid (after eco) before the other modes');
  assert(main.includes("...(V.r1032 ? { raid: () => { toggleRaid32(q); reset(); } } : {})"), 'wiring: the raid key resets into the mode');
  assert(main.includes("...(V.r1032 ? { raid: phase === 'build' && !w.sandbox, rd: raidMode32(q, V.r1032, w) } : {})"), 'wiring: the raid key shows while deploying');
  assert(main.includes("w.sandbox ? 'sandbox' : raidMode32(q, V.r1032, w) ? 'raid' : w.zombies ? 'zombies'"), 'wiring: the start menu sees the raid mode');
  assert(main.includes('w.raid ? raidLine32(w) : w.assault?.hold ? holdLine31(w)'), 'wiring: the status line shows the raid');
  assert(main.includes("|| (raidMode32(q, V.r1032, w) && 'raid')"), 'wiring: the start order says raid');
  assert(src('src/valves.ts').includes("get r1032() { return on('1032'); }"), 'wiring: the valve exists');
  assert(src('src/sim/step.ts').includes("if (cmd.t === 'raid') { start32(w); return; }"), 'wiring: the raid command sets up the raid');
  assert(src('src/ui/startMenu.ts').includes("...(el('raid-pick') ? ['raid' as const] : [])"), 'wiring: the start menu offers raid on every map');
  assert(src('src/ui/reportView.ts').includes('r.raid ? raidTitle32(r.winner === 0) : '), 'wiring: the report title says raid');
  assert(src('src/ui/reportView.ts').includes('r.raid ? `<p class="survival">${raidSummary32(r.raid)}</p>` : '), 'wiring: the report line says raid');
  assert(src('src/render/battle.ts').includes('this.rd32.paint(w);'), 'wiring: the gun rings are painted');
  assert(src('src/sim/ai1024.ts').includes('w.raid ? away32(w, st) : w.assault ? away30(w, st)'), 'wiring: the fifth computer hides the raid units from its tactics');
  assert(src('src/sim/ai2.ts').includes('if (st.five && w.raid) raid32(w, st, seen, override);'), 'wiring: the fifth computer runs the raid orders');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1032 = /(^|&)noR1032=/.test(full1031) ? full1031 : `${full1031 ? full1031 + '&' : ''}noR1032=1`;") && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /const url87 = [^\n]*full1036/.test(cdp), 'wiring: the cdp valve chain adds noR1032=1');
});

assert(groups > 0, `no group named ${only}`);
console.log(`raid1032: ${groups} group(s) OK`);
