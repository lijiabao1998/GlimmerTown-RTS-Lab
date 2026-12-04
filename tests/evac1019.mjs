// R1019 撤退（卡面 docs/tasks/R1019-撤退.md）：驗收 1–7 的模擬部分、頁面的純函式與接線。頁面在 tests/evac1019-browser.mjs，負面守衛在 tests/evac1019-negative.mjs。
// 用法：node tests/evac1019.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createWorld, hashWorld, center, cellOf, blocks, sea15, UNIT_KINDS, ORD_IDLE, ORD_MOVE, ORD_FIRE_AT, ORD_ATTACK, SIDE_PLAYER as ME, SIDE_ENEMY as FOE,
  UK_INFANTRY, UK_MG, UK_TANK, UK_HEAVY, UK_OBSERVER, UK_BARGE,
} from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { MAP_HYTHE } from '../src/sim/hytheMap.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { WAVES15, gone15 } from '../src/sim/landing1015.ts';
import { left19 } from '../src/sim/evac1019.ts';
import { toggleEvac19, evacLine19, evacGoal19, evacTitle19, evacSummary19 } from '../src/ui/evac1019.ts';
import { landingLine } from '../src/ui/zombiesMode.ts';
import { startOrderText } from '../src/ui/startOrder.ts';
import { modeStep } from '../src/ui/startMenu.ts';
import { newStats, makeReport } from '../src/ui/report.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const T = 20, FIRST = 60 * T, PERIOD = 60 * T, SHIP_FIRST = 150 * T, SHIP_EVERY = 30 * T, SHIPS = 16, DOCK = 20 * T, CAP = 4, REACH = 2, GOAL = 10;
const POINTS = [[3, 21], [11, 13], [19, 5]], COLUMN = [UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_MG, UK_MG], COLUMN_AT = [116, 116];
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const MAP = { t: 'map', id: MAP_HYTHE, vegetation: 1, sym: 1 };   // 頁面開海斯的那一條
const open = (seed = 1944, extra = {}) => { const w = createWorld(seed); step(w, [MAP, { t: 'landing', evac: 1, ...extra }, ECO1014]); return w; };
const to = (w, t) => { while (w.tick < t && w.winner < 0) step(w, []); return w; };
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const noop = (w, cmds) => { const a = structuredClone(w), b = structuredClone(w); step(a, cmds); step(b, []); return hashWorld(a) === hashWorld(b); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const cheb = (ax, az, bx, bz) => Math.max(Math.abs(ax - bx), Math.abs(az - bz));
const cellsOf = u => [cellOf(u.x), cellOf(u.z)];
const foot = k => [UK_INFANTRY, UK_MG, UK_OBSERVER].includes(k) || (UNIT_KINDS[k].men ?? 0) > 0;
const quiet = w => { w.landing.evac.next = 1e9; return w; };   // 量船的群組：不出敵人
const put = (u, x, z) => { u.x = center(x); u.z = center(z); u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
const ships = w => w.landing.evac.ships.map(b => ({ b, u: w.units[b.id - 1] }));
// 卡面驗收 6 的簡單打法：生產步兵；徒步的往下一艘船（正靠岸的、或下一艘要去的）的接運點走；開局的車開到灘頭（16, 18）斷後
function bot(w) {
  if (w.tick % 20) return [];
  const e = w.landing.evac, out = [];
  if (w.eco.supply[ME] >= UNIT_KINDS[UK_INFANTRY].cost && w.eco.queue[ME].length < 2) out.push({ t: 'produce', side: ME, kind: UK_INFANTRY });
  const b = e.ships.find(b => b.t >= 0 && b.load.length < CAP), [px, pz] = POINTS[b ? b.at : e.called % 3];
  const ids = w.units.filter(u => u.alive && u.side === ME && !u.ride && foot(u.kind) && cheb(...cellsOf(u), px, pz) > REACH - 1 && !(u.tx === px && u.tz === pz)).map(u => u.id);
  if (ids.length) out.push({ t: 'move', side: ME, ids, x: px, z: pz });
  if (w.tick === 20) out.push({ t: 'move', side: ME, ids: w.units.filter(u => u.alive && u.side === ME && !foot(u.kind) && UNIT_KINDS[u.kind].speed > 0).map(u => u.id), x: 16, z: 18 });
  return out;
}
const play = w => { while (w.winner < 0 && w.tick < 30000) step(w, bot(w)); return w; };

// 驗收 1：沒有 evac 的海岸防守逐位照 R1018（雜湊是 R1018 分支 4454ccb 的程式跑出來的，同 tests/campaign1018.mjs 的 same）；evac 只跟著海斯第 0 步的 landing
group('same', () => {
  const plain = seed => { const w = createWorld(seed); step(w, [MAP, { t: 'landing', drop: 1, hd: 1 }, ECO1014]); return w; };
  assert.equal(run(plain(1944), 8000, 2000), 'e76e7ff5 af57b1f7 ac12c6dd 29066f4a', 'same: coastal defence without evac plays bit for bit as R1018');
  assert.equal(plain(1944).landing.evac, undefined, 'same: no evac, no evac state');
  const rye = createWorld(3); step(rye, [{ ...MAP, id: 1 }, { t: 'landing', evac: 1 }, ECO1014]);
  assert(rye.landing === undefined && !rye.units.some(u => u.kind === UK_BARGE), 'same: evac on Rye is inert');
  const late = to(plain(3), 5);
  assert(noop(late, [{ t: 'landing', evac: 1 }]) && late.landing.evac === undefined, 'same: landing with evac after tick 0 is inert');
});

// 驗收 2：evac 收 1；帶 evac 時 drop、stage、carry 不看；連線檢查只收整數，evac＝1 不跟 drop、stage、carry 一起
group('flag', () => {
  const w = open(1944, { drop: 1, stage: 2, carry: [UK_TANK], hd: 1 });
  assert(w.landing.evac && w.landing.air === undefined && w.landing.stage === undefined && w.landing.carried === undefined && w.landing.hd === 1, 'flag: evac ignores drop, stage and carry, keeps hd');
  assert.equal(open(1944, { evac: 2 }).landing.evac, undefined, 'flag: evac 2 is plain coastal defence');
  const ok = c => isCommand({ t: 'landing', ...c });
  assert(ok({ evac: 1 }) && ok({ evac: 1, hd: 1 }) && ok({ evac: 0 }) && ok({ drop: 1, stage: 2 }), 'flag: the net check takes evac 1, with hd, and the old commands');
  for (const [name, c] of [['"1"', { evac: '1' }], ['1.5', { evac: 1.5 }], ['with drop', { evac: 1, drop: 1 }], ['with stage', { evac: 1, stage: 1 }], ['with carry', { evac: 1, carry: [UK_TANK] }]]) assert(!ok(c), `flag: the net check refuses evac ${name}`);
});

// 驗收 3：開局——敵方清空、車照 R1015 拿掉、多一支縱隊；海上沒有船；60 秒前沒有敵人
group('start', () => {
  const w = open(1944), e = w.landing.evac;
  assert.deepEqual(e, { version: 1, wave: 0, next: FIRST, called: 0, due: SHIP_FIRST, ships: [], saved: 0, sunk: 0, drowned: 0 }, 'start: the evac state starts empty');
  assert(!w.units.some(u => u.alive && u.side === FOE), 'start: no enemy on the map');
  assert(!w.units.some(u => u.alive && u.kind === UK_HEAVY) && w.units.filter(u => u.alive && u.side === ME && u.kind === UK_TANK).length <= 2, 'start: the tanks are cut as in coastal defence');
  const col = w.units.slice(w.landing.from, w.landing.from + COLUMN.length);   // 縱隊緊接在開局的單位後面（eco 第 0 步再送的步兵、機槍組排在它們後面）
  assert.deepEqual(col.map(u => u.kind), COLUMN, 'start: a column of eight sections and two machine-gun teams joins');
  assert(col.every(u => u.alive && u.side === ME && cheb(...cellsOf(u), ...COLUMN_AT) <= 7 && !blocks(w, ...cellsOf(u))) && new Set(col.map(u => cellsOf(u).join())).size === col.length, 'start: the column stands on free cells near (116, 116)');
  assert(!w.units.some(u => u.kind === UK_BARGE), 'start: no boat at sea');
  to(w, FIRST);
  assert(!w.units.some(u => u.alive && u.side === FOE), 'start: no enemy before 60 s');
  step(w, []);
  assert.equal(w.units.filter(u => u.alive && u.side === FOE).length, WAVES15[0].length, 'start: the first wave comes at 60 s');
});

// 驗收 4：單數波從內陸那兩條邊、雙數波從兩翼那兩條邊；人數照表（第 9 波起照第 8 波）；內陸的打指揮部、倒了往接運點；兩翼的往接運點
group('foes', () => {
  for (const seed of [1944, 7, 31]) {
    const w = open(seed), n = w.n, hq = hqAlive(w, ME);
    for (let k = 0; k < 10; k++) {
      to(w, FIRST + k * PERIOD);
      if (w.winner >= 0) break;
      const top = w.units.length;
      step(w, []);
      const fresh = w.units.slice(top).filter(u => u.side === FOE);
      assert.deepEqual(fresh.map(u => u.kind), [...WAVES15[Math.min(k, WAVES15.length - 1)]], `foes: wave ${k + 1} carries its row (seed ${seed})`);
      const [x, z] = cellsOf(fresh[0]), h = hqAlive(w, ME);
      if (k % 2 === 0) assert((x === n - 1 || z === n - 1) && x + z >= n + 16 && (!h || cheb(x, z, h.x, h.z) >= 24), `foes: wave ${k + 1} enters from an inland edge (${x}, ${z}; seed ${seed})`);
      else assert((x === 0 || z === 0) && x + z >= 64 && x + z <= n - 8, `foes: wave ${k + 1} enters from a flank edge (${x}, ${z}; seed ${seed})`);
      assert(fresh.every(u => cheb(...cellsOf(u), x, z) <= 7 && !sea15(w, ...cellsOf(u))), `foes: wave ${k + 1} crowds round its entry (seed ${seed})`);
      if (k < 2) {
        for (let i = 0; i < 20; i++) step(w, []);
        for (const u of fresh) if (u.alive && u.order !== ORD_ATTACK) {
          if (k === 0) assert(u.order === ORD_FIRE_AT && u.tx === hq.x && u.tz === hq.z, `foes: the inland wave goes for the HQ (seed ${seed})`);
          else assert(u.order === ORD_MOVE && POINTS.some(([px, pz]) => u.tx === px && u.tz === pz), `foes: the flank wave heads for a pickup point (seed ${seed})`);
        }
      }
    }
  }
  const w = to(open(7), FIRST + 1);
  hqAlive(w, ME).hp = 0;
  for (let i = 0; i < 20; i++) step(w, []);
  const inland = w.units.filter(u => u.alive && u.side === FOE && u.order !== ORD_ATTACK);
  assert(inland.length && inland.every(u => u.order === ORD_MOVE && POINTS.some(([px, pz]) => u.tx === px && u.tz === pz)), 'foes: with the HQ down the inland wave heads for a pickup point');
});

// 驗收 5（一）：船照時間表出發、輪流停三個接運點、全程在海上；玩家的指令動不了；停滿 20 秒（或裝滿）開回外海、開出地圖不算被打掉
group('ships', () => {
  const w = quiet(open(1944));
  to(w, SHIP_FIRST);
  assert(!w.units.some(u => u.kind === UK_BARGE), 'ships: no boat before 150 s');
  for (let i = 0; i < 4; i++) {
    to(w, SHIP_FIRST + i * SHIP_EVERY); step(w, []);
    const b = w.landing.evac.ships.at(-1), u = w.units[b.id - 1], [px, pz] = POINTS[i % 3];
    assert(u.side === ME && u.kind === UK_BARGE && u.alive && b.at === i % 3 && b.lx === px && b.lz === pz - 1 && cellOf(u.x) + cellOf(u.z) === 7 && b.sx + b.sz === 7, `ships: boat ${i + 1} sets out from the offing for point ${i % 3} (${cellOf(u.x)}, ${cellOf(u.z)})`);
    assert(u.path.length >= 8 && u.path.every(c => sea15(w, c % w.n, (c - (c % w.n)) / w.n)) && u.path.at(-1) === b.lz * w.n + b.lx, `ships: boat ${i + 1}'s course stays at sea and ends at its point`);
  }
  const w2 = quiet(open(31));
  to(w2, SHIP_FIRST + 1);
  const [{ b, u }] = ships(w2);
  step(w2, [{ t: 'move', side: ME, ids: [u.id], x: 1, z: 1 }]);   // 海上的一格：駁船本來開得過去
  assert(u.tx === b.lx && u.tz === b.lz && u.order === ORD_MOVE, 'ships: a player order does not move the boat');
  let docked = -1;
  while (w2.tick < SHIP_FIRST + 3000 && u.alive) { step(w2, []); if (b.t > 0 && docked < 0) { docked = w2.tick; assert.deepEqual(cellsOf(u), [b.lx, b.lz], 'ships: the boat docks at its point'); step(w2, [{ t: 'move', side: ME, ids: [u.id], x: 2, z: 2 }]); assert(u.order === ORD_IDLE && !u.path.length, 'ships: a docked boat ignores orders'); } }
  assert(docked > 0 && !u.alive && u.hp > 0 && gone15(w2, u), 'ships: the empty boat sails off the map and is not drawn as a wreck');
  assert(b.t === -1, 'ships: it turned back after docking');
  const w3 = quiet(open(7));
  to(w3, SHIP_FIRST + SHIPS * SHIP_EVERY + 2000);
  assert(w3.landing.evac.called === SHIPS && w3.units.filter(u => u.kind === UK_BARGE).length === SHIPS, 'ships: sixteen boats in all');
});

// 驗收 5（二）：兩格以內的徒步兵一艘最多 4 個（照編號）；車與坐車的不收；上了船的不算損失、不畫殘骸；開出地圖才算撤出
group('board', () => {
  const w = quiet(open(1944));
  to(w, SHIP_FIRST + 1);
  const [{ b, u: boat }] = ships(w), [px, pz] = POINTS[b.at];
  const mine = w.units.filter(u => u.alive && u.side === ME);
  const men = mine.filter(u => foot(u.kind)).slice(0, 6), tank = mine.find(u => u.kind === UK_TANK), far = men[0], near = men.slice(1);
  assert(tank.id < men[1].id, 'board: fixture — the tank comes before the men in id order');
  put(far, px + 3, pz + 1);   // 三格：不收（編號最小，放寬了就會先上船）
  put(near[0], px, pz); put(near[1], px + 2, pz); put(near[2], px, pz + 1); put(near[3], px + 1, pz + 2); put(near[4], px + 2, pz + 2);   // 五個在兩格以內
  put(tank, px + 1, pz);          // 車：不收
  const lost0 = w.landing.lost;
  while (b.t <= 0 && boat.alive) step(w, []);
  assert(near.slice(0, CAP).every(u => !u.alive && u.hp > 0 && left19(u) && b.load.includes(u.id)) && b.load.length === CAP, 'board: four men within two cells go aboard, in id order');
  assert(near[4].alive && far.alive && tank.alive, 'board: the fifth, the one three cells off and the tank stay ashore');
  assert(b.t === -1, 'board: a full boat leaves at once');
  assert(near.slice(0, CAP).every(u => gone15(w, u)) && w.landing.lost === lost0, 'board: men aboard are not losses and not drawn');
  while (boat.alive) step(w, []);
  assert.equal(w.landing.evac.saved, CAP, 'board: they count as evacuated once the boat leaves the map');
  // 坐在車上的不收（同一個點，下一艘）
  const w2 = quiet(open(7));
  to(w2, SHIP_FIRST + 1);
  const [{ b: b2 }] = ships(w2), [qx, qz] = POINTS[b2.at], m2 = w2.units.filter(u => u.alive && u.side === ME && foot(u.kind));
  const tk = w2.units.find(u => u.alive && u.side === ME && u.kind === UK_TANK);
  put(m2[1], qx + 1, qz);
  while (b2.t <= 0) { put(m2[0], qx, qz); m2[0].ride = tk.id; step(w2, []); }   // 車停著時 carry92 會在這一步最後放他下車：每一步開始前重新掛上，靠岸那一步他就坐在車上
  assert(!b2.load.includes(m2[0].id) && b2.load.includes(m2[1].id), 'board: a man riding a vehicle is not taken');
});

// 驗收 5（三）：船在半路被打沉，船上的一起沒了（算損失），不在岸上畫殘骸
group('sink', () => {
  const w = quiet(open(1944));
  to(w, SHIP_FIRST + 1);
  const [{ b, u: boat }] = ships(w), [px, pz] = POINTS[b.at], men = w.units.filter(u => u.alive && u.side === ME && foot(u.kind)).slice(0, 2);
  put(men[0], px, pz); put(men[1], px, pz + 1);
  while (b.t <= 0) step(w, []);
  for (let i = 0; i < DOCK + 20 && b.t !== -1; i++) step(w, []);
  for (let i = 0; i < 40; i++) step(w, []);
  assert(b.load.length === 2 && b.t === -1 && boat.alive, 'sink: fixture — two men aboard, the boat heading out');
  const lost0 = w.landing.lost;
  boat.hp = 0; boat.alive = false;
  step(w, []);
  const e = w.landing.evac;
  assert(e.sunk === 1 && e.drowned === 2 && e.saved === 0 && !e.ships.some(s => s.id === b.id), 'sink: the boat counts as sunk and its men as drowned');
  assert(men.every(u => u.hp === 0 && !left19(u) && gone15(w, u) && cellOf(u.x) === cellOf(boat.x)), 'sink: the men go down with it, at sea, not drawn on the beach');
  assert.equal(w.landing.lost, lost0 + 2, 'sink: the drowned are losses');
});

// 驗收 6：放著不動撤不到 10 個（失敗）；照簡單打法三個種子都撤到 10 個以上（成功）；指揮部倒了不算輸；都倒了、沒有載人的船就提早結束
group('win', () => {
  for (const seed of [1944, 7, 31]) {
    const idle = to(open(seed), 30000);
    assert(idle.winner === FOE && idle.landing.evac.saved < GOAL && idle.landing.evac.called === SHIPS, `win: left alone the evacuation fails (seed ${seed}, saved ${idle.landing.evac.saved})`);
    const w = play(open(seed));
    assert(w.winner === ME && w.landing.evac.saved >= GOAL, `win: the simple plan gets ${w.landing.evac.saved} away (seed ${seed})`);
  }
  const w = to(open(31), FIRST + 10);
  hqAlive(w, ME).hp = 0;
  for (let i = 0; i < 100; i++) step(w, []);
  assert.equal(w.winner, -1, 'win: losing the HQ is not the end');
  for (const u of w.units) if (u.alive && u.side === ME) { u.alive = false; u.hp = 0; }
  step(w, []);
  assert(w.winner === FOE && w.landing.evac.called === 0, 'win: with nothing left ashore and no boat carrying anyone it ends early');
});

// 驗收 7：存檔——evac 的欄位範圍對、每艘船指到玩家的駁船、船上的指到離開戰場的玩家徒步兵；半路存、讀回接著跑雜湊一樣
group('save', () => {
  const w = quiet(open(1944));
  to(w, SHIP_FIRST + 1);
  const [{ b }] = ships(w), [px, pz] = POINTS[b.at], men = w.units.filter(u => u.alive && u.side === ME && foot(u.kind)).slice(0, 2);
  put(men[0], px, pz); put(men[1], px, pz + 1);
  while (b.t <= 0) step(w, []);
  w.landing.evac.next = w.tick + 10;   // 讀回之後也照樣出敵人
  assert(b.load.length === 2, 'save: fixture — two men aboard');
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w)))), a = structuredClone(w);
  assert(back && back.landing.evac.ships[0].load.length === 2, 'save: an evacuation reads back with its boats and their loads');
  for (let i = 0; i < 1200; i++) { step(a, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(a), 'save: read back it plays on bit for bit');
  const snap = JSON.parse(JSON.stringify(encodeWorld(w)));
  const bad = (name, edit) => { const r = structuredClone(snap); edit(r); assert(decodeWorld(r) === null, `save: refused — ${name}`); };
  bad('version 2', r => { r.landing.evac.version = 2; });
  bad('evac with a stage', r => { r.landing.stage = 1; });
  bad('evac with airborne', r => { r.landing.air = { version: 1 }; });
  bad('17 boats called', r => { r.landing.evac.called = 17; });
  bad('saved 1.5', r => { r.landing.evac.saved = 1.5; });
  bad('a boat that is a tank', r => { r.landing.evac.ships[0].id = r.units.find(u => u.kind === UK_TANK && u.alive).id; });
  bad('an enemy boat', r => { r.units[r.landing.evac.ships[0].id - 1].side = FOE; });
  bad('point 3', r => { r.landing.evac.ships[0].at = 3; });
  bad('the wrong landing cell', r => { r.landing.evac.ships[0].lx += 1; });
  bad('an offing off its row', r => { r.landing.evac.ships[0].sz += 1; });
  bad('t past the dock', r => { r.landing.evac.ships[0].t = DOCK + 2; });
  bad('a man aboard still on the map', r => { r.units[r.landing.evac.ships[0].load[0] - 1].alive = true; });
  bad('a dead man aboard', r => { r.units[r.landing.evac.ships[0].load[0] - 1].hp = 0; });
  bad('a tank aboard', r => { const t = r.units.find(u => u.kind === UK_TANK); r.landing.evac.ships[0].load[0] = t.id; t.alive = false; });
  bad('five aboard', r => { const more = r.units.filter(u => u.alive && u.side === ME && foot(u.kind)).slice(0, 3); for (const u of more) u.alive = false; r.landing.evac.ships[0].load.push(...more.map(u => u.id)); });   // 三個別的徒步兵：只有人數不對
  bad('the same man twice', r => { r.landing.evac.ships[0].load[1] = r.landing.evac.ships[0].load[0]; });
  bad('a boat counted twice', r => { r.landing.evac.ships.push(structuredClone(r.landing.evac.ships[0])); });
  { const r = structuredClone(snap); assert(decodeWorld(r), 'save: fixture — the snapshot itself reads back'); }
});

// 雜湊：evac 的欄位折進去
group('hash', () => {
  const w = quiet(open(1944));
  to(w, SHIP_FIRST + 1);
  const h = hashWorld(w), alter = f => { const a = structuredClone(w); f(a.landing.evac); return hashWorld(a); };
  for (const [name, f] of [['saved', e => { e.saved = 1; }], ['sunk', e => { e.sunk = 1; }], ['drowned', e => { e.drowned = 1; }], ['called', e => { e.called = 2; }], ['wave', e => { e.wave = 3; }], ['a boat\'s t', e => { e.ships[0].t = 5; }], ['a boat\'s load', e => { e.ships[0].load.push(1); }]]) assert.notEqual(alter(f), h, `hash: ${name} is folded in`);
});

// 頁面的純函式：網址、撤退鍵、狀態列、開局說明、戰報、開始選單的換模式
group('page', () => {
  const q = s => new URLSearchParams(s);
  const k = q('map=hythe&mode=landing&stage=2');
  toggleEvac19(k);
  assert.deepEqual([k.get('mode'), k.get('stage')], ['evac', null], 'page: the evac key enters the evacuation and drops the stage');
  toggleEvac19(k);
  assert.equal(k.get('mode'), null, 'page: pressed again it goes back to a battle');
  const w = quiet(open(1944));
  w.landing.evac.saved = 6; w.landing.evac.called = 5; w.landing.evac.wave = 3;
  assert.equal(landingLine(w.landing), '撤退 · 撤出 6／10 · 船 5／16 · 第 3 波', 'page: the status line counts the men away, the boats and the wave');
  assert.equal(evacLine19(w.landing.evac), landingLine(w.landing), 'page: the status line is evacLine19');
  const o = startOrderText(MAP_HYTHE, true, undefined, 'evac', true);
  assert(o.place.endsWith('· 撤退') && o.goal.startsWith(evacGoal19()) && o.goal.includes('2:30 起每 30 秒') && o.goal.includes('一共 16 艘') && o.goal.includes('撤出 10 個'), `page: the start order explains the evacuation (${o.goal})`);
  assert(!o.place.includes('海岸防守'), 'page: the start order does not call it coastal defence');
  const won = play(open(7)), r = makeReport(won, newStats(won));
  assert(r.evac && r.evac.saved === won.landing.evac.saved && r.evac.sunk === won.landing.evac.sunk && r.evac.lost === won.landing.lost && r.winner === 0, 'page: the report carries the evacuation');
  assert.equal(r.evac.ashore, won.units.filter(u => u.alive && u.side === ME && u.kind !== UK_BARGE).length, 'page: the report counts what was left ashore');
  assert.deepEqual([evacTitle19(true), evacTitle19(false)], ['撤退成功', '撤退失敗'], 'page: the report titles');
  assert(evacSummary19(r.evac).startsWith(`撤出 ${r.evac.saved}／10 · 沉了 ${r.evac.sunk} 艘`), 'page: the report line');
  const plain = createWorld(3); step(plain, [MAP, { t: 'landing', hd: 1 }, ECO1014]);
  assert.equal(makeReport(plain, newStats(plain)).evac, undefined, 'page: no evacuation, no evac in the report');
  const steps = (from, too) => { const out = []; let at = from; for (let i = 0; i < 3; i++) { const b = modeStep(at, too); if (!b) break; out.push(b); at = b === 'evac-pick' ? (at === 'evac' ? 'battle' : 'evac') : b === 'landing-pick' ? (at === 'landing' || at === 'campaign' ? 'battle' : 'landing') : b === 'campaign-pick' ? (at === 'campaign' ? 'landing' : 'campaign') : b; } return [out, at]; };
  assert.deepEqual(steps('battle', 'evac'), [['evac-pick'], 'evac'], 'page: the menu enters the evacuation with the evac key');
  assert.deepEqual(steps('campaign', 'evac'), [['evac-pick'], 'evac'], 'page: from the campaign too');
  assert.deepEqual(steps('evac', 'landing'), [['evac-pick', 'landing-pick'], 'landing'], 'page: out to coastal defence: the evac key, then the coast key');
  assert.deepEqual(steps('evac', 'campaign'), [['evac-pick', 'landing-pick', 'campaign-pick'], 'campaign'], 'page: out to the campaign in three presses');
  assert.deepEqual([modeStep('evac', 'sandbox'), modeStep('sandbox', 'evac')], ['sb-enter', 'sb-exit'], 'page: the sandbox is entered and left as before');
});

// 接線
group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes("V.r1015 && V.r1019 && q.get('mode') === 'evac') startLanding(w, 0, V.r1017 ? 1 : 0, 0, undefined, 1); else if"), 'wiring: the page starts an evacuation from mode=evac, only with the R1019 valve');
  assert(main.includes("else if (w.landing?.evac) issue({ t: 'landing', evac: 1, ...(w.landing.hd ? { hd: 1 } : {}) }); else if (w.landing) issue("), 'wiring: the record says evac');
  assert(main.includes("...(V.r1015 && V.r1019 ? { evac: () => { toggleEvac19(q); reset(); } } : {}),") && main.includes('evac: !!w.landing?.evac,'), 'wiring: the evac key follows the valve and knows the mode');
  assert(main.includes("w.landing?.evac ? 'evac' : w.landing ? (w.landing.stage ? 'campaign' : 'landing') : 'battle'"), 'wiring: the menu sees the evacuation as its own mode');
  assert(main.includes("(w.landing ? (w.landing.evac ? 'evac' : w.landing.air ? 'drop' : 'landing') : false)"), 'wiring: the start text knows the evacuation');
  assert(src('src/valves.ts').includes("get r1019() { return on('1019'); }"), 'wiring: ?noR1019=1 turns it off');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1019 = /(^|&)noR1019=/.test(full1018) ? full1018 : `${full1018 ? full1018 + '&' : ''}noR1019=1`;") && /const full1020 = [^\n]*full1019/.test(cdp) && /const full1021 = [^\n]*full1020/.test(cdp) && /const full1022 = [^\n]*full1021/.test(cdp) && /const full1023 = [^\n]*full1022/.test(cdp) && /const full1024 = [^\n]*full1023/.test(cdp) && /const full1025 = [^\n]*full1024/.test(cdp) && /const full1026 = [^\n]*full1025/.test(cdp) && /const full1027 = [^\n]*full1026/.test(cdp) && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1019=1 unless a guard says otherwise');
  assert(src('src/sim/step.ts').includes('startLanding(w, c.drop, c.hd, c.stage, c.carry, c.evac);'), 'wiring: step passes evac on');
  const menu = src('src/ui/startMenu.ts');
  assert(menu.includes("...(el('evac-pick') && sk?.hythe && s.map === 'rye' ? ['evac' as const] : [])") && menu.includes('body.r069 #evac-pick { display: none; }'), 'wiring: the menu lists 撤退 on Hythe and hides the old key');
  assert(src('src/ui/reportView.ts').includes('const title = r.evac ? evacTitle19(r.winner === 0) : st ?'), 'wiring: the report titles the evacuation');
  assert(src('src/ui/saveGame.ts').includes("w.landing.evac ? '撤退 · '"), 'wiring: a saved evacuation is labelled 撤退');
  assert(src('index.html').includes('#evac-pick[hidden], body.r901-top-off #evac-pick, body.r901-bar-off #evac-pick { display: none; }'), 'wiring: the evac key hides with the others');
});

assert(groups > 0, `no group named ${only}`);
console.log(`evac1019: ${groups} group(s) OK`);
