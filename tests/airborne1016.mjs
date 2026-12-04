// R1016 空降（卡面 docs/tasks/R1016-空降.md）：驗收 1–7、9 的模擬部分。頁面在 tests/airborne1016-browser.mjs，負面守衛在 tests/airborne1016-negative.mjs。
// 用法：node tests/airborne1016.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createWorld, hashWorld, center, cellOf, blocks, SUB, UNIT_KINDS, ORD_IDLE, ORD_FIRE_AT, SIDE_PLAYER as ME, SIDE_ENEMY as FOE,
  UK_HEAVY, UK_INFANTRY, UK_MG, UK_ATGUN, UK_AA, UK_BARGE,
} from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { dist } from '../src/sim/math.ts';
import { MAP_HYTHE } from '../src/sim/hytheMap.ts';
import { VEG_WOOD } from '../src/sim/vegetation.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { FIRST15, PERIOD15, WAVES15, landingWinner } from '../src/sim/landing1015.ts';
import { DROP16, GLIDER16, MIN_T93 } from '../src/sim/air93.ts';
import { DESC16, carrying16 } from '../src/sim/airborne1016.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面第 2、3 節（照抄，不從程式拿）：血、每步飛、幾步進地圖；第幾波、空降場（橋往內陸 5 格）、運輸機載的、滑翔機載的
const [I, M, G] = [UK_INFANTRY, UK_MG, UK_ATGUN];
const PLANE = { [DROP16]: [60, 96, 200], [GLIDER16]: [40, 80, 200] };
const TABLE = [[3, [69, 69], [I, I, I], []], [5, [47, 91], [I, I, I, M], [M]], [7, [93, 45], [I, I, I, I, M], [G, M]]];
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const MAP = { t: 'map', id: MAP_HYTHE, vegetation: 1, sym: 1 };   // 頁面開海斯的那一條
const ECO_NOAIR = { ...ECO1014 }; delete ECO_NOAIR.air;
const open = (seed = 1944, drop = 1, eco = ECO1014) =>   // drop＝null：不帶 drop（R1015 的海岸防守）
  { const w = createWorld(seed); step(w, [MAP, { t: 'landing', ...(drop === null ? {} : { drop }) }, eco]); return w; };
const to = (w, t) => { while (w.tick < t) step(w, []); return w; };
const launchTick = wave => FIRST15 + (wave - 1) * PERIOD15;   // 第 wave 波（1 起算）在這一步出發
const add = (w, side, kind, cx, cz) => {
  const id = w.units.length + 1;
  w.units.push({ id, side, kind, x: center(cx), z: center(cz), hp: UNIT_KINDS[kind].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB });
  return w.units[id - 1];
};
const quiet = w => { for (const u of w.units) if (u.alive && u.side === FOE && u.kind !== UK_BARGE) { u.alive = false; u.hp = 0; } return w; };   // 夾具：岸上的敵人先清掉（不然會走去打防空砲）
const air = w => (w.sky?.planes ?? []).filter(p => p.kind === DROP16 || p.kind === GLIDER16);
const run = (w, end, every = 2000) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };

// 驗收 1：沒有 drop 的海岸防守逐位照 R1015（雜湊是 R1015 分支 50c1a3f 的程式跑出來的；main 合併 R1015 之後同一份）；drop 只跟著海斯第 0 步的 landing
group('same', () => {
  assert.equal(run(open(1944, null), 8000), '6153bfd1 16c6efdc b075039c c0f4bbc1', 'same: coastal defence without drop plays bit for bit as R1015');
  const w = open(7, null), h = [];
  while (w.tick < 6000) { step(w, w.tick === 1900 ? [{ t: 'air', side: ME, kind: 2, x: 20, z: 20 }] : []); if (w.tick % 2000 === 0) h.push(hashWorld(w)); }
  assert.equal(h.join(' '), '955e5a72 6744c9dd ef0c0969', 'same: a recon plane called in coastal defence without drop flies as in R1015');
  const rye = createWorld(3); step(rye, [{ ...MAP, id: 1 }, { t: 'landing', drop: 1 }, ECO1014]);
  assert(rye.landing === undefined && !rye.sky, 'same: drop on Rye is inert');
  const late = to(open(3, null), 5), b = structuredClone(late); step(late, [{ t: 'landing', drop: 1 }]); step(b, []);
  assert(hashWorld(late) === hashWorld(b) && late.landing.air === undefined, 'same: landing with drop after tick 0 is inert');
});

// 驗收 2：drop 只跟著 landing；沒有 air 的局什麼都不做；有 air 的局重坦克換成防空砲、位置一樣
group('flag', () => {
  const w = open();
  assert.deepEqual(w.landing.air, { version: 1, drops: [], chutes: [], parked: [], downed: 0, dropped: 0, lost: 0 }, 'flag: drop 1 gives an empty airborne state');
  assert.equal(open(1944, 0).landing.air, undefined, 'flag: drop 0 gives none');
  const heavy = w.units.find(u => u.side === ME && u.kind === UK_HEAVY);
  const aa = w.units.filter(u => u.alive && u.side === ME && u.kind === UK_AA);
  assert(heavy && !heavy.alive, 'flag: fixture — the heavy tank is taken away (R1015)');
  assert.equal(aa.length, 1, 'flag: one AA gun at the start');
  assert.deepEqual([aa[0].x, aa[0].z, aa[0].hp], [heavy.x, heavy.z, UNIT_KINDS[UK_AA].hp], 'flag: the AA gun stands where the first heavy tank stood');
  { // 審查：布陣時在那一格蓋了房子（第 0 步，先於 landingStep），防空砲挪到旁邊八格第一個空的，不卡在房子裡
    const [hx, hz] = [cellOf(heavy.x), cellOf(heavy.z)], b = createWorld(1944);
    step(b, [MAP, { t: 'landing', drop: 1 }, ECO1014, { t: 'build', side: ME, kind: 1, x: hx, z: hz }]);
    const g = b.units.filter(u => u.alive && u.side === ME && u.kind === UK_AA);
    assert(blocks(b, hx, hz), 'flag: fixture — a house stands where the heavy tank stood');
    assert(g.length === 1 && !blocks(b, cellOf(g[0].x), cellOf(g[0].z)) && Math.abs(cellOf(g[0].x) - hx) <= 1 && Math.abs(cellOf(g[0].z) - hz) <= 1 && g[0].x === center(cellOf(g[0].x)), `flag: a house on that cell moves the AA gun to the first free cell beside it (${g.map(u => [cellOf(u.x), cellOf(u.z)])})`);
  }
  const a = open(1944, 1, ECO_NOAIR), b = open(1944, 0, ECO_NOAIR);
  assert(a.landing.air && !a.eco.air, 'flag: fixture — drop without air');
  assert(!a.units.some(u => u.kind === UK_AA), 'flag: without air there is no AA gun');
  to(a, launchTick(3) + 900); to(b, launchTick(3) + 900);
  assert(!a.sky && a.landing.air.drops.length === 0 && a.landing.air.dropped === 0, 'flag: without air no plane takes off');
  assert(JSON.stringify(a.units) === JSON.stringify(b.units), 'flag: without air the battle goes exactly as without drop');   // 不印差異：整份單位表太大
});

// 驗收 3：照表出發；第 200 步才進地圖；運輸機在空降場上空放人、原路飛回離開，不算擊落
group('table', () => {
  const w = quiet(to(open(), launchTick(3) - 1));
  for (const [wave, [zx, zz], para, glide] of TABLE) {
    to(w, launchTick(wave)); quiet(w);
    assert.equal(air(w).length, 0, `table: nothing in the air just before wave ${wave}`);
    step(w, []);
    const ps = air(w), tr = ps.filter(p => p.kind === DROP16), gl = ps.filter(p => p.kind === GLIDER16);
    assert.deepEqual([tr.length, gl.length], [para.length, glide.length], `table: wave ${wave} sends ${para.length} transports and ${glide.length} gliders`);
    const cargo = id => w.landing.air.drops.find(d => d.id === id)?.cargo;
    assert.deepEqual([tr.map(p => cargo(p.id)), gl.map(p => cargo(p.id))], [para, glide], `table: wave ${wave} carries what the table on the card says`);
    const spread = n => Array.from({ length: n }, (_, i) => i * 2 - (n - 1));   // 每架隔 2 格（卡面）
    assert.deepEqual(tr.map(p => [cellOf(p.tx), cellOf(p.tz)]), spread(para.length).map(o => [zx + o, zz - o]), `table: wave ${wave} transports line up across the zone (${zx}, ${zz})`);
    assert.deepEqual(gl.map(p => [cellOf(p.tx), cellOf(p.tz)]), spread(glide.length).map(o => [zx + 3 + o, zz + 3 - o]), `table: wave ${wave} gliders land 3 cells further inland`);
    for (const p of ps) {
      const [hp, v, delay] = PLANE[p.kind];
      assert.deepEqual([p.side, p.hp, p.sx, p.sz, p.t], [FOE, hp, center(0), center(0), -delay + 1], `table: kind ${p.kind} comes from the enemy corner over the sea with ${hp} hit points, ${delay} steps later`);
      assert.equal(p.T, Math.max(MIN_T93, Math.ceil(dist(p.sx, p.sz, p.tx, p.tz) / v)), `table: kind ${p.kind} flies ${v} per step`);
    }
    const t0 = w.tick, first = ps[0];
    to(w, t0 + 199); quiet(w); assert.equal(first.t, 0, `table: wave ${wave} enters the map 200 steps after it sails`);
  }
  const v = quiet(to(open(31), launchTick(3) + 1)), p = air(v)[0], T = p.T, end = v.tick + 199 + 2 * T;
  to(v, v.tick + 199 + T - 1); assert(v.landing.air.drops.some(d => d.id === p.id) && v.landing.air.chutes.length === 0, 'table: one step before T it still carries');
  step(v, []); assert(!v.landing.air.drops.some(d => d.id === p.id) && v.landing.air.chutes.length === 3, 'table: at T it releases (three sticks)');
  const kills = []; while (v.tick < end + 2) { v.events = []; step(v, []); kills.push(...v.events.filter(e => e.e === 'kill')); quiet(v); }
  assert(!air(v).some(q => q.id === p.id) && v.landing.air.downed === 0 && v.landing.air.lost === 0, 'table: the transport flies home and leaves without counting as shot down');
});

// 驗收 4：傘兵 120 步落地；落點在目標 ±1 格、被打過的往前偏；落在房子上挪到旁邊；在天上不是單位
group('chute', () => {
  const w = quiet(to(open(), launchTick(3) + 1)), ps = air(w), T = ps[0].T;
  ps[2].hp = 15;   // 第三架先受了重傷（還剩 15）：落點往前偏 3 × 45／60 格（取整）
  const n0 = w.units.length;
  to(w, launchTick(3) + 200 + T); quiet(w);
  const cs = w.landing.air.chutes;
  assert.deepEqual(cs.map(c => [c.t, c.kind]), [[120, I], [120, I], [120, I]], 'chute: three sticks of a section each, 120 steps to the ground');
  assert.equal(w.units.length, n0, 'chute: a falling stick is not a unit (nothing to shoot, nothing that shoots)');
  // 沒受傷的：六個種子、每個種子的三架，落點都在目標 ±1 格、在格子中心；九種偏法都出現過（真的有散開）
  const offs = new Set();
  for (const seed of [1944, 1, 2, 3, 4, 5]) {
    const v = quiet(to(open(seed), launchTick(3) + 1)), qs = air(v);
    to(v, launchTick(3) + 200 + qs[0].T); quiet(v);
    for (const [i, c] of v.landing.air.chutes.entries()) {
      const dx = cellOf(c.x) - cellOf(qs[i].tx), dz = cellOf(c.z) - cellOf(qs[i].tz);
      assert(Math.abs(dx) <= 1 && Math.abs(dz) <= 1 && c.x === center(cellOf(c.x)) && c.z === center(cellOf(c.z)), `chute: an unhurt transport drops within ±1 cell of its target, on a cell centre (seed ${seed}: ${dx}, ${dz})`);
      offs.add(`${dx},${dz}`);
    }
  }
  assert(offs.size >= 7, `chute: the sticks do scatter (${offs.size} of 9 offsets seen)`);
  { const p = ps[2], c = cs[2], miss = Math.trunc((3 * SUB * 45) / 60), d = dist(p.sx, p.sz, p.tx, p.tz);
    const ex = cellOf(p.tx + Math.trunc(((p.tx - p.sx) * miss) / d)), ez = cellOf(p.tz + Math.trunc(((p.tz - p.sz) * miss) / d));
    assert(Math.abs(cellOf(c.x) - ex) <= 1 && Math.abs(cellOf(c.z) - ez) <= 1 && cellOf(c.x) + cellOf(c.z) > cellOf(p.tx) + cellOf(p.tz), `chute: the hurt transport's stick lands forward of the target (${cellOf(c.x)}, ${cellOf(c.z)} vs ${ex}, ${ez})`); }
  to(w, w.tick + 120 - 1); quiet(w);
  assert.equal(w.landing.air.chutes.length, 3, 'chute: one step before 120 still in the air');
  step(w, []);
  const landed = w.units.slice(n0).filter(u => u.side === FOE && u.alive);
  assert.equal(w.landing.air.chutes.length, 0, 'chute: at 120 they are down');
  assert.deepEqual(landed.map(u => [u.kind, u.hp]), [[I, UNIT_KINDS[I].hp], [I, UNIT_KINDS[I].hp], [I, UNIT_KINDS[I].hp]], 'chute: each lands as a full section');
  assert.equal(w.landing.air.dropped, 3, 'chute: dropped counts them');
  // 落在房子上：挪到旁邊八格第一個空的（右、下、左、上……）；都擋著就沒了
  const v = quiet(to(open(), launchTick(3) + 1)), house = [...Array(128 * 128).keys()].map(i => [i % 128, (i / 128) | 0]).find(([x, z]) => x > 60 && blocks(v, x, z) && !blocks(v, x + 1, z));
  assert(house, 'chute: fixture — a house with a free cell east of it');
  v.landing.air.chutes.push({ x: center(house[0]), z: center(house[1]), t: 1, kind: M });
  const m0 = v.units.length; step(v, []);
  assert.deepEqual([cellOf(v.units[m0].x), cellOf(v.units[m0].z), v.units[m0].kind], [house[0] + 1, house[1], M], 'chute: on a house it moves to the first free cell around (east first)');
  const lost0 = v.landing.air.lost, stuck = v.units.length;
  v.landing.air.chutes.push({ x: center(house[0]), z: center(house[1]), t: 1, kind: I });
  const saved = [];
  for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]) { const i = (house[1] + dz) * 128 + house[0] + dx; saved.push([i, v.occ[i]]); if (!v.occ[i]) v.occ[i] = v.occ[house[1] * 128 + house[0]]; }
  step(v, []);
  assert.deepEqual([v.units.length, v.landing.air.lost], [stuck, lost0 + 1], 'chute: boxed in by houses all round, the stick is lost');
});

// 驗收 5：滑翔機在目標那一格落地、貨同一步下來、留在田裡；那一格擋著就摔毀
group('glider', () => {
  const w = quiet(to(open(), launchTick(5) + 1)), g = air(w).find(p => p.kind === GLIDER16), n0 = w.units.length;
  assert(g, 'glider: fixture — wave 5 has a glider');
  to(w, launchTick(5) + 200 + g.T - 1); quiet(w);
  assert(air(w).includes(g) && w.landing.air.parked.length === 0, 'glider: one step before T it is still gliding');
  step(w, []);
  const u = w.units.slice(n0).find(v => v.kind === M && v.x === g.tx + SUB && v.z === g.tz + SUB);
  assert(u && u.alive && u.side === FOE, 'glider: at T its machine-gun team steps out one cell ahead (inland)');
  assert(!air(w).includes(g) && w.landing.air.parked.join() === [g.tx, g.tz].join() && w.landing.air.downed === 0, 'glider: the glider stays in the field (drawn), not counted as shot down');
  const v = quiet(to(open(), launchTick(5) + 1)), h = air(v).find(p => p.kind === GLIDER16), m0 = v.units.length;
  v.vegetation.cells[cellOf(h.tz) * 128 + cellOf(h.tx)] = VEG_WOOD;
  to(v, launchTick(5) + 200 + h.T); quiet(v);
  assert(!v.units.slice(m0).some(x => x.kind === M && Math.abs(x.x - h.tx) <= SUB && Math.abs(x.z - h.tz) <= SUB) && v.landing.air.parked.length === 0 && v.landing.air.lost === 1, 'glider: into a small wood it crashes and the cargo is lost');
});

// 驗收 6：防空砲打得到運輸機；放人之前打下來，貨沒了、算擊落；放完人才打下來，只算擊落；不碰 R093 的冷卻
group('aa', () => {
  const trial = cells => {
    const w = quiet(to(open(), launchTick(3) - 100));
    for (const [x, z] of cells) add(w, ME, UK_AA, x, z);
    const ready = w.sky ? [...w.sky.ready] : null;
    while (w.tick < launchTick(3) + 800) { step(w, []); quiet(w); }
    const a = w.landing.air;
    return { downed: a.downed, lost: a.lost, dropped: a.dropped, ready: w.sky.ready.join(), ready0: ready };
  };
  const route = trial([[58, 58], [59, 59], [58, 60], [60, 58]]);
  assert.deepEqual([route.downed, route.lost, route.dropped], [3, 3, 0], 'aa: four AA guns on the route shoot all three down before the drop — the sections go down with them');
  assert.equal(route.ready, '0,0,0,0', 'aa: shooting transports down starts no cooldown');
  const near = trial([[66, 66], [67, 67]]);
  assert.deepEqual([near.downed, near.lost, near.dropped], [3, 1, 2], 'aa: two AA guns by the zone: one down before the drop (lost), two after (only counted as shot down)');
  const none = trial([]);
  assert.deepEqual([none.downed, none.lost, none.dropped], [0, 0, 3], 'aa: fixture — with no AA all three sections land');
});

// 驗收 7：天上還有載著人的、還有傘在落，都不算守住
group('win', () => {
  const w = quiet(to(open(), launchTick(3) + 1));
  const s = w.landing; s.wave = WAVES15.length; s.boats = [];
  assert(carrying16(s.air) && landingWinner(w) === -1, 'win: transports still carrying keep the game going');
  s.air.drops = []; s.air.chutes = [{ x: center(70), z: center(70), t: 5, kind: I }];
  assert.equal(landingWinner(w), -1, 'win: a stick still falling keeps the game going');
  s.air.chutes = [];
  for (const u of w.units) if (u.side === FOE) u.alive = false;
  assert.equal(landingWinner(w), ME, 'win: fixture — nothing at sea, in the air or ashore: held');
  // 一整波還在天上（運輸機載著人）時，上了岸的守著、不往指揮部打；都落地了才推（R1015 的 hold）
  const h = quiet(to(open(), launchTick(3) + 1)); h.landing.boats = [];
  const u = add(h, FOE, I, 20, 8);
  for (let i = 0; i < 40; i++) step(h, []);
  assert(h.landing.air.drops.length && u.order === ORD_IDLE, 'win: while the airborne is still in the air, those ashore hold');
  h.landing.air.drops = [];
  for (let i = 0; i < 40; i++) step(h, []);
  assert.equal(u.order, ORD_FIRE_AT, 'win: once it is all down, they head for the headquarters');
  const o = open(1944); while (o.tick < 40000 && o.winner < 0) step(o, []);
  assert(o.winner === FOE && o.landing.air.dropped === 15, `win: left alone the coast falls, with all 15 airborne down (${o.tick}, ${o.landing.air.dropped})`);
  { // 審查：分出勝負之後不再放人（同駁船：landing1015.ts 不再走）——指揮部在第 3 波飛來時倒下，運輸機到了也不放
    const e = to(open(), launchTick(3) + 10), hq = e.blds[e.eco.hq[ME] - 1];
    hq.hp = 0; step(e, []);
    assert.equal(e.winner, FOE, 'win: fixture — the headquarters falls while the transports are on their way');
    const n = e.landing.air.drops.length; to(e, launchTick(3) + 200 + 400);
    assert(n === 3 && e.landing.air.drops.length === 3 && e.landing.air.chutes.length === 0 && e.landing.air.dropped === 0, `win: after the end no transport releases (${e.landing.air.drops.length}, ${e.landing.air.chutes.length})`);
  }
});

// 驗收 9：存檔——空降的每一欄、天上的第 3、4 種都檢查；半空中存、讀回接著跑，雜湊一樣
group('save', () => {
  const w = quiet(to(open(), launchTick(5) + 200 + 240));
  assert(air(w).length && w.landing.air.drops.length, 'save: fixture — planes with cargo in the air');
  const mid = structuredClone(w); while (mid.landing.air.chutes.length === 0) step(mid, []);
  for (const v of [w, mid]) {
    const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(v)))), a = structuredClone(v);
    assert(back, 'save: a world with airborne in the air reads back');
    for (let i = 0; i < 400; i++) { step(a, []); step(back, []); }
    assert.equal(hashWorld(back), hashWorld(a), 'save: read back mid-air it plays on bit for bit');
  }
  const snap = JSON.parse(JSON.stringify(encodeWorld(mid)));
  const bad = (name, edit) => { const r = structuredClone(snap); edit(r); assert(decodeWorld(r) === null, `save: refused — ${name}`); };
  assert(decodeWorld(structuredClone(snap)), 'save: fixture — the snapshot reads back');
  bad('a transport without drop', r => { delete r.landing.air; });
  bad('air version 2', r => { r.landing.air.version = 2; });
  bad('downed −1', r => { r.landing.air.downed = -1; });
  bad('a chute at t 0', r => { r.landing.air.chutes[0].t = 0; });
  bad('a chute at t 121', r => { r.landing.air.chutes[0].t = DESC16 + 1; });
  bad('a chute carrying a tank', r => { r.landing.air.chutes[0].kind = 0; });
  bad('a chute off the map', r => { r.landing.air.chutes[0].x = 128 * SUB; });
  bad('parked odd', r => { r.landing.air.parked = [1]; });
  bad('a drop carrying a barge', r => { r.landing.air.drops[0].cargo = UK_BARGE; });
  bad('two drops on one plane', r => { r.landing.air.drops.push({ ...r.landing.air.drops[0] }); });
  bad('a drop on a strike plane', r => { const p = r.sky.planes.find(q => q.id === r.landing.air.drops[0].id); p.kind = 1; });
  bad('a drop past its target', r => { const p = r.sky.planes.find(q => q.id === r.landing.air.drops[0].id); p.t = p.T; });
  bad('a transport on the player side', r => { r.sky.planes.find(q => q.kind === DROP16).side = ME; });
  bad('a glider past T', r => { const p = r.sky.planes.find(q => q.kind === GLIDER16); p.t = p.T; r.landing.air.drops = r.landing.air.drops.filter(d => d.id !== p.id); });   // 拿掉它的貨，只剩天上那一關擋
  bad('a transport over 60 hit points', r => { r.sky.planes.find(q => q.kind === DROP16).hp = 61; });
  bad('a transport carrying an AT gun', r => { const d = r.landing.air.drops.find(x => r.sky.planes.find(q => q.id === x.id)?.kind === DROP16); d.cargo = UK_ATGUN; });   // 審查：反戰車砲只坐滑翔機
  bad('a drop on a plane number not yet given', r => { r.landing.air.drops[0].id = r.sky.next; });
  bad('airborne state without air', r => { delete r.eco.air; delete r.sky; for (const u of r.units) if (u.kind === UK_AA) u.kind = UK_INFANTRY; r.eco.queue = r.eco.queue.map(q => q.filter(k => k !== UK_AA)); r.landing.air.drops = []; r.landing.air.chutes = []; r.landing.air.parked = []; });   // 還剩 dropped
  { const r = structuredClone(snap); r.landing.air.drops = []; r.landing.air.chutes = []; assert(decodeWorld(r), 'save: fixture — an empty airborne state reads back'); }
  const flat = JSON.parse(JSON.stringify(encodeWorld(open(1944, null))));
  assert(decodeWorld(structuredClone(flat)), 'save: fixture — coastal defence without drop reads back');
  flat.sky = { version: 1, next: 2, ready: [0, 0, 0, 0], planes: [{ id: 1, side: FOE, kind: DROP16, x: 128, z: 128, sx: 128, sz: 128, tx: 9000, tz: 9000, t: 0, T: 100, hp: 60 }] };
  assert(decodeWorld(flat) === null, 'save: refused — a transport in a coastal defence without drop');   // 不用 assert.equal：讀得回來時 actual 是整個世界，產生差異訊息會吃掉十幾 GB（CI 的執行機被關掉）
});

// 雜湊：空降的每一欄都折進去
group('hash', () => {
  const w = quiet(to(open(), launchTick(5) + 200 + 240)); while (w.landing.air.chutes.length === 0) step(w, []);
  w.landing.air.parked.push(center(1), center(1));
  const h = hashWorld(w);
  for (const [name, edit] of [['downed', a => a.downed++], ['dropped', a => a.dropped++], ['lost', a => a.lost++], ['drop cargo', a => a.drops[0].cargo++], ['chute t', a => a.chutes[0].t++], ['chute x', a => a.chutes[0].x++], ['parked', a => a.parked[0]++]]) {
    const v = structuredClone(w); edit(v.landing.air); assert.notEqual(hashWorld(v), h, `hash: changing ${name} changes the hash`);
  }
});

// 驗收 8 的接線（頁面的守衛在 airborne1016-browser）：閥、開局指令、狀態列、戰報、開局說明、cdp 的預設
group('wiring', () => {
  const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert(src('src/main.ts').includes("startLanding(w, V.r1016 && V.r093 ? 1 : 0, V.r1017 ? 1 : 0, ...landingArgs18(q, V.r1018));"), 'wiring: the page starts coastal defence with drop only when the R1016 valve and air support (R093) are on');
  assert(src('src/render/airborne1016.ts').includes('for (const c of w.winner < 0 ? a.chutes : [])'), 'wiring: no chute is drawn hanging in the air after the end');
  assert(src('src/main.ts').includes("issue({ t: 'landing', ...landCmd18(w), ...(w.landing.air ? { drop: 1 } : {}), ...(w.landing.hd ? { hd: 1 } : {}) });"), 'wiring: the record says drop when the game has it');
  assert(src('src/valves.ts').includes("get r1016() { return on('1016'); }"), 'wiring: ?noR1016=1 turns it off');
  assert(/const full1016 = \/\(\^\|&\)noR1016=\/\.test\(full1015\) \? full1015 : `\$\{full1015 \? full1015 \+ '&' : ''\}noR1016=1`;/.test(src('tools/cdp.mjs')), 'wiring: tools/cdp.mjs opens pages with noR1016=1 unless a guard says otherwise');
  assert(/const full1017 = [^\n]*full1016/.test(src('tools/cdp.mjs')) && /const full1018 = [^\n]*full1017/.test(src('tools/cdp.mjs')) && /const full1019 = [^\n]*full1018/.test(src('tools/cdp.mjs')) && /const full1020 = [^\n]*full1019/.test(src('tools/cdp.mjs')) && /const full1021 = [^\n]*full1020/.test(src('tools/cdp.mjs')) && /const full1022 = [^\n]*full1021/.test(src('tools/cdp.mjs')) && /const full1023 = [^\n]*full1022/.test(src('tools/cdp.mjs')) && /const full1024 = [^\n]*full1023/.test(src('tools/cdp.mjs')) && /const full1025 = [^\n]*full1024/.test(src('tools/cdp.mjs')) && /const full1026 = [^\n]*full1025/.test(src('tools/cdp.mjs')) && /const full1027 = [^\n]*full1026/.test(src('tools/cdp.mjs')) && /const full056 = [^\n]*full1027/.test(src('tools/cdp.mjs')) && /const full1028 = [^\n]*full056/.test(src('tools/cdp.mjs')) && /const full1029 = [^\n]*full1028/.test(src('tools/cdp.mjs')) && /const full1030 = [^\n]*full1029/.test(src('tools/cdp.mjs')) && /const full1031 = [^\n]*full1030/.test(src('tools/cdp.mjs')) && /const full1032 = [^\n]*full1031/.test(src('tools/cdp.mjs')) && /const full1033 = [^\n]*full1032/.test(src('tools/cdp.mjs')) && /const full1034 = [^\n]*full1033/.test(src('tools/cdp.mjs')) && /const full1035 = [^\n]*full1034/.test(src('tools/cdp.mjs')) && /const full1036 = [^\n]*full1035/.test(src('tools/cdp.mjs')) && /url87 = [^\n]*full1036/.test(src('tools/cdp.mjs')), 'wiring: the default reaches the URL (R1017, R1018, R1019 chain on from it)');
  assert(isCommand({ t: 'landing', drop: 1 }) && isCommand({ t: 'landing' }) && !isCommand({ t: 'landing', drop: 'yes' }) && !isCommand({ t: 'landing', drop: 1.5 }), 'wiring: the net accepts landing with an integer drop only');
});

assert(groups > 0, `no group named ${only}`);
console.log(`airborne1016: ${groups} group(s) OK`);
