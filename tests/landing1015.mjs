// R1015 海岸防守（卡面 docs/tasks/R1015-海岸防守.md）：驗收 1–6 的模擬部分。頁面在 tests/landing1015-browser.mjs，負面守衛在 tests/landing1015-negative.mjs。
// 用法：node tests/landing1015.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import {
  createWorld, hashWorld, center, cellOf, wireBlocks, SUB, UNIT_KINDS, ORD_IDLE, ORD_ATTACK, ORD_FIRE_AT, SIDE_PLAYER as ME, SIDE_ENEMY as FOE,
  UK_BARGE, UK_TANK, UK_LIGHT, UK_HEAVY, UK_INFANTRY, UK_MG, UK_MORTAR, UK_ASSAULT, UK_ARMORED_CAR,
} from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { VEG_NONE } from '../src/sim/vegetation.ts';
import { MAP_HYTHE } from '../src/sim/hytheMap.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import {
  SEA15, SHORE15, FIRST15, PERIOD15, RAMP15, KEEP_MEDIUM15, THINK15, WAVES15, sea15, lanes15, starts15, startLanding, landingStep, landingWinner, gone15, landOk,
} from '../src/sim/landing1015.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面第 3 節的表（照抄，不從程式拿）
const [I, M, L, T, P, A, C] = [UK_INFANTRY, UK_MG, UK_LIGHT, UK_TANK, UK_MORTAR, UK_ASSAULT, UK_ARMORED_CAR];
const TABLE = [[I, I, I], [I, I, I, M], [I, I, I, M, L], [I, I, I, M, L, T], [I, I, I, I, M, T, P], [I, I, I, I, M, L, T, A], [I, I, I, I, M, M, T, T, A], [I, I, I, I, M, M, T, T, A, C]];
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const MAP = { t: 'map', id: MAP_HYTHE, vegetation: 1, sym: 1 };   // 頁面開海斯的那一條（main.ts：vegetation、R084 sym）
const open = (seed = 1944) => { const w = createWorld(seed); step(w, [MAP, { t: 'landing' }, ECO1014]); return w; };
const until = (w, f, max = 40000) => { while (!f(w) && w.tick < max && w.winner < 0) step(w, []); return w; };
const noop = (w, cmds) => { const a = structuredClone(w), b = structuredClone(w); step(a, cmds); step(b, []); return hashWorld(a) === hashWorld(b) && a.landing === undefined; };
const add = (w, side, kind, cx, cz) => {
  const id = w.units.length + 1;
  w.units.push({ id, side, kind, x: center(cx), z: center(cz), hp: UNIT_KINDS[kind].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB });
  return w.units[id - 1];
};
const count = (w, side, kind) => w.units.filter(u => u.alive && u.side === side && u.kind === kind).length;
const onSea = u => sea15({ landing: 1, n: 128 }, cellOf(u.x), cellOf(u.z));

// 驗收 1：沒有 landing 的局逐位照舊（雜湊是 main 6e4f349 的隔離副本〔git archive〕跑出來的）；landing 只在海斯第 0 步收
group('same', () => {
  const run = (seed, opening, end) => { const w = createWorld(seed); step(w, opening); const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % 1000 === 0) h.push(hashWorld(w)); } return h.join(' '); };
  assert.equal(run(15, [MAP, ECO1014, { t: 'bridgehead' }, { t: 'ai', side: 1, level: 3, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }], 3000), '172c4d1b e29e36da 227c6e15', 'same: Hythe with the bridgehead and two computers plays bit for bit as on main');
  assert.equal(run(16, [{ t: 'map', id: 1, vegetation: 1, sym: 1 }, ECO1014, { t: 'ai', side: 1, level: 3, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }], 3000), 'a20c5998 e1580d5b', 'same: Rye with two computers plays bit for bit as on main');
  assert.equal(run(17, [{ t: 'map', id: 1, vegetation: 1 }, { t: 'zombies' }, ECO1014], 2000), '0dccd6c2 62e3376b', 'same: zombie defence plays bit for bit as on main');
  const fresh = (id) => { const w = createWorld(3); step(w, [{ ...MAP, id }]); return w; };
  { const a = createWorld(3), b = createWorld(3); step(a, [{ t: 'map', id: 1, vegetation: 1, sym: 1 }, { t: 'landing' }, ECO1014]); step(b, [{ t: 'map', id: 1, vegetation: 1, sym: 1 }, ECO1014]);
    assert(a.landing === undefined && hashWorld(a) === hashWorld(b), 'same: landing on Rye is inert'); }
  assert(noop(fresh(MAP_HYTHE), [{ t: 'landing' }]), 'same: landing at tick 1 is inert (only tick 0)');
  const direct = edit => { const a = createWorld(3); a.map = MAP_HYTHE; edit(a); startLanding(a); return a.landing !== undefined; };
  assert(direct(() => {}), 'same: fixture — startLanding takes a Hythe world at tick 0');
  assert(!direct(a => { a.zombies = { version: 1 }; }), 'same: landing together with zombies is inert');
  assert(!direct(a => { a.sandbox = true; }), 'same: landing in the sandbox is inert');
  assert(!direct(a => { a.eco = { version: 1 }; }), 'same: landing after eco is inert');
});

// 驗收 2：開局——敵方起手、電腦、指揮部都沒有；玩家只留兩輛中坦克、沒有重坦克；海上沒有植被；敵方的指令一律不收
group('start', () => {
  const w = open();
  const s = w.landing;
  assert(s && s.version === 1 && s.wave === 0 && s.next === FIRST15 && s.boats.length === 0, 'start: fixture — the landing state is set at tick 0');
  assert.equal(w.units.filter(u => u.alive && u.side === FOE).length, 0, 'start: no enemy unit is left on the map');
  assert.equal(w.ai, undefined, 'start: no computer opponent');
  assert(w.eco.hq[ME] > 0 && w.eco.hq[FOE] === 0 && w.eco.supply[FOE] === 0, 'start: only the player gets a headquarters; the enemy has no supply');
  assert.deepEqual([count(w, ME, UK_TANK), count(w, ME, UK_HEAVY), count(w, ME, UK_LIGHT)], [2, 0, 2], 'start: the player keeps two medium tanks, no heavy tank, both light tanks');
  assert.equal(s.cut, w.units.filter(u => !u.alive && u.side === ME).length, 'start: cut counts the player units taken away at the start');
  assert.equal(s.lost, 0, 'start: the cut is not a loss');
  for (let z = 0; z < w.n; z++) for (let x = 0; x < w.n; x++) if (sea15(w, x, z)) assert.equal(w.vegetation.cells[z * w.n + x], VEG_NONE, `start: no vegetation on the sea (${x},${z})`);
  assert.equal(w.units.filter(u => u.alive && onSea(u)).length, 0, 'start: nobody starts on the sea');
  { const v = until(open(), x => x.landing.wave === 1), barge = v.units[v.landing.boats[0].id - 1], a = structuredClone(v), b = structuredClone(v);
    step(a, [{ t: 'stop', side: FOE, ids: [barge.id] }, { t: 'produce', side: FOE, kind: UK_INFANTRY }]); step(b, []);
    assert.equal(hashWorld(a), hashWorld(b), 'start: enemy commands are rejected (the barges and the landed troops take no orders)'); }
  assert.equal(sea15(w, 3, 20), true, 'start: (3,20) is sea');
  assert.equal(sea15(w, 4, 20), false, 'start: (4,20) is beach — the sea is x+z < 24');
  assert.equal(sea15(createWorld(3), 3, 3), false, 'start: no sea without landing');
});

// 驗收 2：海——陸上的走不進去、駁船上不了岸；推擠也推不過海岸線
group('sea', () => {
  const w = open();
  for (const [x, z] of [[0, 0], [10, 13], [23, 0]]) {
    assert(sea15(w, x, z), `sea: fixture (${x},${z}) is sea`);
    for (const k of [UK_INFANTRY, UK_TANK, UK_LIGHT]) assert.equal(wireBlocks(w, x, z, k), true, `sea: kind ${k} cannot enter the sea at (${x},${z})`);
    assert.equal(wireBlocks(w, x, z, UK_BARGE), false, `sea: the barge sails at (${x},${z})`);
  }
  for (const [x, z] of [[24, 0], [12, 12], [40, 40]]) assert.equal(wireBlocks(w, x, z, UK_BARGE), true, `sea: the barge cannot go ashore at (${x},${z})`);
  const t = w.units.find(u => u.alive && u.side === ME && u.kind === UK_LIGHT);
  t.x = center(14); t.z = center(12);
  step(w, [{ t: 'move', side: ME, ids: [t.id], x: 4, z: 4 }]);
  for (let i = 0; i < 600; i++) { step(w, []); assert(!onSea(t), `sea: a light tank ordered into the sea stays ashore (tick ${w.tick})`); }
  // 六輛輕坦克擠在第一格沙灘、六艘駁船擠在最後一格海上：推擠只往自己那一邊推（步兵沒有碰撞半徑，不會被推）
  for (const [kind, cx, cz, wet] of [[UK_LIGHT, 12, 12, false], [UK_TANK, 5, 19, false], [UK_BARGE, 12, 11, true]]) {
    const c = open(), crowd = Array.from({ length: 6 }, () => add(c, kind === UK_BARGE ? FOE : ME, kind, cx, cz));
    for (let i = 0; i < 200; i++) { step(c, []); for (const u of crowd) assert.equal(onSea(u), wet, `sea: pushing apart never moves kind ${kind} across the shoreline (tick ${c.tick})`); }
    assert(crowd.some(u => u.x !== center(cx) || u.z !== center(cz)), `sea: fixture — the crowd of kind ${kind} did push apart`);
  }
});

// 驗收 3：波次——90 秒出第一波、之後每 120 秒一波、共 8 波；每艘載什麼照表；航道分開、都在海上、靠岸那格在岸邊一排
group('waves', () => {
  for (let n = 3; n <= 10; n++) for (let r = 0; r < 20; r++) {
    const w = createWorld(100 + r), at = lanes15(w, n);
    assert.equal(new Set(at).size, n, `waves: ${n} lanes are distinct`);
    assert(at.every((a, i) => a >= 2 && a <= SHORE15 - 2 && (i === 0 || a > at[i - 1])), `waves: ${n} lanes lie along the shore between 2 and ${SHORE15 - 2}, in order (${at})`);
    const st = starts15(at);
    assert.equal(new Set(st.map(([x, z]) => x * 64 + z)).size, n, `waves: ${n} barges of a wave start on distinct cells (${JSON.stringify(st)})`);
    assert(st.every(([x, z]) => x >= 0 && z >= 0 && x + z >= 1 && x + z <= 7), `waves: ${n} barges start well out at sea, 1 to 7 rows from the corner`);
  }
  const w = open(), seen = [];
  while (w.landing.wave < WAVES15.length && w.winner < 0) {
    const was = w.landing.wave;
    step(w, []);
    if (w.landing.wave === was) continue;
    const ids = new Set(w.units.slice(-WAVES15[was].length).map(u => u.id)), boats = w.landing.boats.filter(b => ids.has(b.id));
    seen.push({ tick: w.tick - 1, cargo: boats.map(b => b.cargo) });
    for (const b of boats) {
      const u = w.units[b.id - 1];
      assert(u.kind === UK_BARGE && u.side === FOE && u.alive && b.t === 0, 'waves: each boat is a live enemy barge, under way');
      assert(sea15(w, cellOf(u.x), cellOf(u.z)) && b.lx + b.lz === SHORE15, 'waves: the barge starts on the sea and heads for the last row of sea');
      assert(u.path.every(i => sea15(w, i % w.n, Math.floor(i / w.n))), 'waves: the whole course is on the sea');
    }
    assert.equal(new Set(boats.map(b => b.lx)).size, boats.length, 'waves: no two barges of a wave share a lane');
    assert.equal(new Set(boats.map(b => b.sx * 64 + b.sz)).size, boats.length, 'waves: no two barges of a wave start on the same cell');
  }
  assert.deepEqual([FIRST15, PERIOD15, RAMP15, SEA15], [90 * 20, 120 * 20, 2 * 20, 24], 'waves: the numbers on the card (20 steps a second)');
  assert.deepEqual(seen.map(s => s.tick), TABLE.map((_, i) => 1800 + i * 2400), 'waves: the first wave sails at 90 s, then one every 120 s');
  assert.deepEqual(seen.map(s => s.cargo), TABLE, 'waves: each wave carries what the table on the card says, one unit a boat');
  const last = w.units.length;
  for (let i = 0; i < PERIOD15 + 20 && w.winner < 0; i++) step(w, []);
  assert(w.landing.wave === WAVES15.length && !w.units.slice(last).some(u => u.kind === UK_BARGE), 'waves: after eight waves no more barges come');
});

// 驗收 3：靠岸 2 秒放人、人站在第一格沙灘；船退回外緣後離開，不算被擊毀
group('unload', () => {
  const w = until(open(), x => x.landing.wave === 1), b = w.landing.boats[0], u = w.units[b.id - 1], cargo = b.cargo;
  let arrive = -1, out = null, kills = 0, spot = null;
  while (w.tick < FIRST15 + 4000 && w.winner < 0) {
    const t = b.t, n = w.units.length;
    step(w, []);
    kills += w.events.filter(e => e.e === 'kill' && e.unit === u.id).length;
    if (t === 0 && b.t === 1) { arrive = w.tick; assert.deepEqual([cellOf(u.x), cellOf(u.z)], [b.lx, b.lz], 'unload: the barge stops at its landing cell'); }
    if (t > 0 && b.t < 0) { out = w.units.slice(n).find(v => v.side === FOE && v.kind !== UK_BARGE); spot = out && [cellOf(out.x), cellOf(out.z), cellOf(out.x) + cellOf(out.z)]; assert.equal(w.tick - arrive, 40, 'unload: the cargo comes off 2 s after the barge stops'); }
    if (out && !u.alive) break;
  }
  assert(out, 'unload: fixture — the first barge unloaded');
  assert.equal(out.kind, cargo, 'unload: what comes off is what the barge carried');
  assert.deepEqual(spot, [b.lx, b.lz + 1, SEA15], 'unload: the cargo stands on the first beach cell');
  assert(!u.alive && u.hp > 0 && kills === 0, 'unload: the barge leaves the map with its hit points kept and no kill');
  assert(gone15(w, u), 'unload: the departed barge is not drawn');
  assert(!w.landing.boats.some(x => x.id === u.id) && w.landing.sunk === 0, 'unload: the departed barge is dropped and not counted as sunk');
  assert(w.landing.landed >= 1 && w.landing.killed === 0, 'unload: landed counts it; killed does not count the barge');
});

// 驗收 4：海上被打沉的船，貨不會出現、戰報算一艘連人；放完人才沉的不算
group('sink', () => {
  const w = until(open(), x => x.landing.wave === 1), [b0, b1] = w.landing.boats, u0 = w.units[b0.id - 1];
  u0.hp = 0; u0.alive = false; u0.path = []; u0.pathIdx = 0;
  step(w, []);
  assert.equal(w.landing.sunk, 1, 'sink: a barge sunk at sea counts as sunk');
  assert(!w.landing.boats.some(b => b.id === b0.id), 'sink: its record is dropped');
  until(w, x => x.landing.boats.every(b => b.t < 0) || x.landing.wave > 1);
  assert.equal(w.landing.landed, WAVES15[0].length - 1, 'sink: the cargo never comes ashore');
  assert(!w.units.some(u => u.alive && u.side === FOE && u.kind !== UK_BARGE && cellOf(u.x) === b0.lx && cellOf(u.z) === b0.lz + 1), 'sink: nobody stands at the sunk lane');
  assert(!gone15(w, u0), 'sink: the sunk barge is drawn as a wreck');
  const u1 = w.units[b1.id - 1];
  assert(b1.t === -1 && u1.alive, 'sink: fixture — the second barge has unloaded and is heading out');
  u1.hp = 0; u1.alive = false;
  step(w, []);
  assert.equal(w.landing.sunk, 1, 'sink: a barge sunk after unloading is not counted');
});

// 驗收 5：上了岸的敵人——看得到才打、打最近的；整波上岸之前守著灘頭；之後往指揮部打；每 20 步想一次、照編號錯開
group('think', () => {
  const fix = () => { const w = open(); w.landing.next = 1e9; for (const u of w.units) if (u.side === ME) u.alive = false; return w; };
  const at = (w, u) => { while ((u.id + w.tick) % THINK15) w.tick++; };
  {
    const w = fix(), e = add(w, FOE, UK_INFANTRY, 20, 10), near = add(w, ME, UK_INFANTRY, 23, 10), far = add(w, ME, UK_INFANTRY, 25, 10);
    at(w, e);
    assert.deepEqual(landingStep(w, () => true), [{ t: 'attack', side: FOE, ids: [e.id], target: near.id }], 'think: a seen player unit within sight is attacked, the nearest one');
    assert.deepEqual(landingStep(w, (s, x, z) => !(x === near.x && z === near.z)), [{ t: 'attack', side: FOE, ids: [e.id], target: far.id }], 'think: a hidden player unit is not attacked');
    w.tick++;
    assert.deepEqual(landingStep(w, () => true), [], 'think: staggered by id — not on the other steps');
    w.tick += THINK15 - 1;
    e.order = ORD_ATTACK; e.target = far.id;
    assert.deepEqual(landingStep(w, () => true), [], 'think: an attack on a seen target is kept');
    far.x = center(20 + 1 + UNIT_KINDS[UK_INFANTRY].sight / SUB); near.alive = false;
    e.order = ORD_IDLE; e.target = 0;
    const hq = hqAlive(w, ME);
    assert.deepEqual(landingStep(w, () => true), [{ t: 'fireAt', side: FOE, ids: [e.id], x: hq.x, z: hq.z }], 'think: beyond sight it is not attacked; with the wave ashore it heads for the headquarters');
    e.order = ORD_FIRE_AT; e.tx = hq.x; e.tz = hq.z;
    assert.deepEqual(landingStep(w, () => true), [], 'think: already firing at the headquarters, no new order');
  }
  {
    const w = until(open(), x => x.landing.wave === 1);
    w.landing.next = 1e9;
    for (const u of w.units) if (u.side === ME) u.alive = false;
    const e = add(w, FOE, UK_INFANTRY, 20, 10);
    at(w, e);
    assert(w.landing.boats.some(b => b.t >= 0), 'think: fixture — a barge of the wave is still at sea');
    const o = landingStep(w, () => true).filter(c => c.ids.includes(e.id));
    assert.deepEqual(o, [], 'think: while a wave is still at sea, nobody heads for the headquarters');
  }
});

// 驗收 6：勝負
group('win', () => {
  {
    const w = open();
    step(w, []);
    assert.equal(w.winner, -1, 'win: no winner at the start');
    const hq = hqAlive(w, ME); hq.hp = 0;
    step(w, []);
    assert.equal(w.winner, FOE, 'win: the headquarters falls — the enemy wins');
  }
  {
    const w = until(open(), x => x.landing.wave === WAVES15.length - 1);
    for (const u of w.units) if (u.side === FOE && u.kind !== UK_BARGE) u.alive = false;
    w.landing.boats = []; w.landing.next = 1e9;
    step(w, []);
    assert.equal(w.winner, -1, 'win: not before all eight waves have sailed');
    w.landing.wave = WAVES15.length;
    step(w, []);
    assert.equal(w.winner, ME, 'win: eight waves sailed, nothing still carrying, nobody ashore — the player wins');
  }
  {
    const w = until(open(), x => x.landing.wave === WAVES15.length);
    w.landing.next = 1e9;
    for (const u of w.units) if (u.side === FOE && u.kind !== UK_BARGE) u.alive = false;
    assert(w.landing.boats.some(b => b.t >= 0), 'win: fixture — the last wave is at sea');
    step(w, []);
    assert.equal(w.winner, -1, 'win: a barge still carrying keeps the game going');
  }
  {
    const w = until(open(1944), () => false);
    assert(w.winner === FOE && w.landing.wave >= 5 && !hqAlive(w, ME), `win: left undefended the coast falls (tick ${w.tick}, wave ${w.landing.wave})`);
  }
  {
    const w = open(1944), mix = [UK_TANK, UK_MG, UK_INFANTRY];
    let i = 0;
    while (w.tick < 40000 && w.winner < 0) {
      const cmds = [];
      if (w.tick % 100 === 0 && w.eco.queue[ME].length < 2) { const k = mix[i % mix.length]; if (w.eco.supply[ME] >= UNIT_KINDS[k].cost) { cmds.push({ t: 'produce', side: ME, kind: k }); i++; } }
      step(w, cmds);
    }
    assert(w.winner === ME && w.landing.wave === WAVES15.length && w.landing.killed > 20, `win: a defence that keeps producing holds the coast (tick ${w.tick}, winner ${w.winner}, killed ${w.landing.killed})`);
  }
});

// 存檔與雜湊：landing 的狀態進雜湊、存檔讀回來逐位相同；壞的存檔不收
group('save', () => {
  const w = until(open(), x => x.landing.wave === 2 && x.landing.boats.some(b => b.t === 0));
  const twin = structuredClone(w); twin.landing.sunk++;
  assert.notEqual(hashWorld(twin), hashWorld(w), 'save: the landing state is folded into the world hash');
  const twin2 = structuredClone(w); twin2.landing.boats[0].t++;
  assert.notEqual(hashWorld(twin2), hashWorld(w), 'save: each boat is folded into the world hash');
  const snap = JSON.parse(JSON.stringify(encodeWorld(w)));   // 第二波還在海上的那一刻（下面的壞存檔從這裡改）
  const back = decodeWorld(structuredClone(snap));
  assert(back && hashWorld(back) === hashWorld(w), 'save: a saved landing game reads back with the same hash');
  for (let i = 0; i < 800; i++) { step(w, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(w), 'save: and plays on bit for bit');
  const bad = (name, edit) => { const r = structuredClone(snap); edit(r); assert(decodeWorld(r) === null, `save: refused — ${name}`); };
  bad('a barge without landing', r => { delete r.landing; });
  bad('landing off Hythe', r => { r.map = 1; });
  bad('landing with zombies', r => { r.zombies = { version: 1 }; });
  bad('a boat that is no barge', r => { r.landing.boats.push({ ...r.landing.boats[0], id: 1 }); });
  bad('a boat listed twice', r => { r.landing.boats.push({ ...r.landing.boats[0] }); });
  bad('a boat step out of range', r => { r.landing.boats[0].t = RAMP15 + 1; });
  bad('a cargo the table never carries', r => { r.landing.boats[0].cargo = UK_HEAVY; });
  bad('a wave past eight', r => { r.landing.wave = WAVES15.length + 1; });
  bad('a boat under way with no cargo', r => { r.landing.boats.find(b => b.t >= 0).cargo = -1; });
  bad('a returning boat still carrying', r => { r.landing.boats.find(b => b.t >= 0).t = -1; });
  const good = JSON.parse(JSON.stringify(encodeWorld(w)));
  assert(landOk(good), 'save: fixture — the good save passes');
  assert(!landOk({ ...good, map: 1 }) && !landOk({ ...good, zombies: { version: 1 } }), 'save: landOk itself refuses landing off Hythe or with zombies (not only because of the river check)');
  const plain = createWorld(3); step(plain, [MAP, ECO1014]);
  assert(landOk(JSON.parse(JSON.stringify(encodeWorld(plain)))), 'save: a game without landing passes');
});

// 審查（R1015）：擬真規則的士氣開著時，駁船不吃壓制（不會在海上「趴下」停住）
group('morale', () => {
  const w = createWorld(1944);
  step(w, [MAP, { t: 'rules', ap: 1, morale: 2 }, { t: 'landing' }, ECO1014]);
  assert.equal(w.rules?.morale, 2, 'morale: fixture — the morale rules are on');
  const guns = [];
  for (let x = 3; x <= 21; x += 2) guns.push(add(w, ME, x % 4 === 1 ? UK_MG : UK_INFANTRY, x, 25 - x));
  let sup = 0, hit = 0, stuck = 0;
  const last = new Map();
  until(w, x => x.landing.wave === 1);
  for (let i = 0; i < 900 && w.winner < 0; i++) {
    step(w, []);
    for (const b of w.landing.boats) {
      const u = w.units[b.id - 1];
      if (!u.alive || b.t !== 0) continue;
      sup = Math.max(sup, u.sup ?? 0);
      if (u.hp < UNIT_KINDS[UK_BARGE].hp) hit++;
      const p = `${u.x},${u.z}`;
      if (last.get(u.id) === p) stuck++;
      last.set(u.id, p);
    }
  }
  assert(hit > 0, 'morale: fixture — the beach guns hit the barges');
  assert.equal(sup, 0, 'morale: a barge takes no suppression');
  assert(stuck < 20, `morale: a barge under fire keeps sailing (${stuck} still steps)`);
});

// 畫面用：開局拿掉的、退出地圖的駁船不畫；留下的坦克、打倒的人照常畫成殘骸
group('gone', () => {
  const w = open(), s = w.landing;
  const start = w.units.slice(0, s.from);
  assert(start.filter(u => u.side === FOE).every(u => gone15(w, u)), 'gone: the enemy start units are not drawn');
  assert(start.filter(u => u.side === ME && u.kind === UK_HEAVY).every(u => gone15(w, u)), 'gone: the heavy tanks taken away are not drawn');
  const tanks = start.filter(u => u.side === ME && u.kind === UK_TANK);
  assert.deepEqual(tanks.map(u => gone15(w, u)), tanks.map((_, i) => i >= KEEP_MEDIUM15), 'gone: the medium tanks beyond the first two are not drawn');
  const kept = tanks[0]; kept.alive = false; kept.hp = 0;
  assert.equal(gone15(w, kept), false, 'gone: a kept tank knocked out later is drawn as a wreck');
  const e = add(w, FOE, UK_INFANTRY, 30, 30); e.alive = false; e.hp = 0;
  assert.equal(gone15(w, e), false, 'gone: a landed enemy knocked out is drawn');
  const plain = createWorld(3); step(plain, [MAP, ECO1014]);
  assert(plain.units.every(u => !gone15(plain, u)), 'gone: nothing is hidden without landing');
});

assert(groups > 0, `no group named ${only}`);
console.log(`landing1015: ${groups} group(s) OK`);
