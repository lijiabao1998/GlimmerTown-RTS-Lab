// R1014 電腦第五版：搶西海斯橋頭據點（卡面 docs/tasks/R1014-電腦搶橋.md）：驗收 1、4 與雜湊。
// 驗收 2（單人調查 16 局）在 tests/ai1014-survey.mjs；驗收 3（第五版對第四版 40 局）太慢不進 CI，量法是 node tools/r1014-duel.mjs，數字記在卡面。
import assert from 'node:assert/strict';
import {
  createWorld, hashWorld, center, SUB, UNIT_KINDS, ORD_IDLE, ORD_MOVE, ORD_ATTACK, TER_MUD, TER_ROAD, SIDE_PLAYER as ME, SIDE_ENEMY as FOE,
  UK_TANK, UK_LIGHT, UK_HEAVY, UK_HOWITZER, UK_OBSERVER, UK_INFANTRY, UK_ENGINEER, UK_ARMORED_CAR, UK_MG, UK_AT91,
} from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { aiThink, setAi } from '../src/sim/ai.ts';
import { aiThink2, WAVE_GO } from '../src/sim/ai2.ts';
import { BRIDGE_X, BRIDGE_Z } from '../src/sim/bridgehead.ts';
import { MAP_HYTHE } from '../src/sim/maps.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { START_TICKS, HOLD, SQUAD, THREAT_CELLS, FIGHT_CELLS, HOME_CELLS, PICK, want1014, held1014, away1014, bridge1014, inCircle } from '../src/sim/ai1014.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const plain = w => { const saved = (w.ai ?? []).map(a => a.five); for (const a of w.ai ?? []) delete a.five; const h = hashWorld(w); (w.ai ?? []).forEach((a, i) => { if (saved[i]) a.five = saved[i]; }); return h; };

// 驗收 1：沒有據點的局，第五版跟第四版逐位相同（比雜湊時拿掉 five）；有據點的局開局 3 分鐘內也相同，之後第五版派人去橋
group('same', () => {
  const run = (map, v, point, until) => {
    const w = createWorld(30 + map), h = [];
    step(w, [{ t: 'map', id: map, vegetation: 1, sym: 1 }, ECO1014, ...(point ? [{ t: 'bridgehead' }] : []), { t: 'ai', side: 1, level: 3, v }, { t: 'ai', side: 0, level: 2, v }]);
    while (w.tick < until && w.winner < 0) { step(w, []); if (w.tick % 500 === 0) h.push(plain(w)); }
    return { w, h };
  };
  for (const map of [1, 2, MAP_HYTHE]) {
    const a = run(map, 5, false, map === MAP_HYTHE ? START_TICKS + 1500 : 3000), b = run(map, 4, false, map === MAP_HYTHE ? START_TICKS + 1500 : 3000);
    assert(a.w.ai.every(x => x.v === 3 && x.four === 1 && x.five === 1) && b.w.ai.every(x => !x.five), `same: fixture — v 5 is stored as v 3 plus four and five (map ${map})`);
    assert.equal(a.w.bridgehead, undefined, `same: fixture — no bridgehead on map ${map}`);
    assert.deepEqual(a.h, b.h, `same: map ${map} without the bridgehead, the fifth version plays bit for bit like the fourth`);
  }
  const a = run(MAP_HYTHE, 5, true, START_TICKS + 600), b = run(MAP_HYTHE, 4, true, START_TICKS + 600);
  const early = Math.floor((START_TICKS - 1) / 500);
  assert.deepEqual(a.h.slice(0, early), b.h.slice(0, early), 'same: with the bridgehead, the first three minutes are bit for bit the fourth version');
  const sent = w => w.units.filter(u => u.alive && u.side === 1 && (inCircle(u) || (u.order === ORD_MOVE && u.tx === BRIDGE_X && u.tz === BRIDGE_Z))).length;
  assert(sent(a.w) >= 1 && sent(b.w) === 0, `same: thirty seconds after the three minutes the fifth version has someone going to or on the bridge, the fourth none (${sent(a.w)}, ${sent(b.w)})`);
});

// 夾具：海斯帶據點，電腦在 1 方（第五版）；兩邊的單位全清掉，只放要用的
function fixture(level = 3, v = 5) {
  const w = createWorld(7);
  step(w, [{ t: 'map', id: MAP_HYTHE, vegetation: 1, sym: 1 }, ECO1014, { t: 'bridgehead' }, { t: 'ai', side: FOE, level, v }]);
  for (const u of w.units) u.alive = false;
  w.tick = START_TICKS;
  return { w, st: w.ai.find(a => a.side === FOE) };
}
const add = (w, side, kind, cx, cz) => {
  const k = UNIT_KINDS[kind], id = w.units.length + 1;
  w.units.push({ id, side, kind, x: center(cx), z: center(cz), hp: k.hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: 0 });
  return w.units[id - 1];
};
const mineOf = (w, side = FOE) => w.units.filter(u => u.alive && u.side === side);
const think = (w, st, seen) => { const o = new Map(); bridge1014(w, st, mineOf(w), seen, o); return o; };

// 驗收 4：小隊規則
group('squad', () => {
  assert.deepEqual([HOLD, SQUAD, START_TICKS, THREAT_CELLS, FIGHT_CELLS, HOME_CELLS], [[0, 0, 1, 1], [0, 0, 2, 3], 3600, 10, 6, 10], 'squad: fixture — the numbers on the card are the numbers in src/sim/ai1014.ts');
  assert.deepEqual(PICK.slice().sort((a, b) => a - b), [UK_TANK, UK_INFANTRY, UK_LIGHT, UK_ARMORED_CAR, UK_MG].sort((a, b) => a - b), 'squad: fixture — direct-fire units that can hold a point, not the most expensive in the army, not the armour-only AT team');
  // 幾個：沒人來搶留一個；對方佔著、正在佔、或橋 10 格內看得到敵人時普通 2、困難 3；簡單、第四版、開局 3 分鐘內不搶
  for (const [lv, hold, squad] of [[1, 0, 0], [2, 1, 2], [3, 1, 3]]) {
    const { w, st } = fixture(lv), foe = add(w, ME, UK_TANK, BRIDGE_X + THREAT_CELLS, BRIDGE_Z), far = add(w, ME, UK_TANK, BRIDGE_X + THREAT_CELLS + 1, BRIDGE_Z);
    assert.equal(want1014(w, st, []), hold, `squad: level ${lv} keeps ${hold} on the bridge when nobody comes`);
    assert.equal(want1014(w, st, [far]), hold, `squad: level ${lv} — a seen enemy ${THREAT_CELLS + 1} cells from the bridge is no threat`);
    assert.equal(want1014(w, st, [foe]), squad, `squad: level ${lv} — a seen enemy ${THREAT_CELLS} cells from the bridge raises it to ${squad}`);
    w.bridgehead.owner = ME;
    assert.equal(want1014(w, st, []), squad, `squad: level ${lv} — the player owning the bridge raises it to ${squad}`);
    w.bridgehead.owner = -1; w.bridgehead.claimant = ME; w.bridgehead.progress = 1;
    assert.equal(want1014(w, st, []), squad, `squad: level ${lv} — the player taking the bridge raises it to ${squad}`);
  }
  { const { w, st } = fixture(3, 4); assert.equal(want1014(w, st, []), 0, 'squad: the fourth version never goes'); }
  { const { w, st } = fixture(); w.tick = START_TICKS - 1; assert.equal(want1014(w, st, []), 0, 'squad: not in the first three minutes'); }
  { const { w, st } = fixture(); delete w.bridgehead; assert.equal(want1014(w, st, []), 0, 'squad: no bridgehead, no squad'); }

  // 挑誰：只挑跑得快、不用架設的，離橋最近的先；重坦克、砲、觀測員、工兵再近也不挑
  {
    const { w, st } = fixture();
    const skip = [UK_HEAVY, UK_HOWITZER, UK_OBSERVER, UK_ENGINEER, UK_AT91].map((k, i) => add(w, FOE, k, BRIDGE_X + 5 + i, BRIDGE_Z + 1));
    const near = add(w, FOE, UK_INFANTRY, BRIDGE_X + 12, BRIDGE_Z), farther = add(w, FOE, UK_TANK, BRIDGE_X + 20, BRIDGE_Z);
    const o = think(w, st, []);
    assert.deepEqual([...o.keys()], [near.id], 'squad: with nobody coming it sends the one nearest fast unit');
    assert.deepEqual(o.get(near.id), { t: 'move', side: FOE, ids: [near.id], x: BRIDGE_X, z: BRIDGE_Z }, 'squad: the order is a move onto the bridge cell');
    assert(skip.every(u => !o.has(u.id)) && !o.has(farther.id), 'squad: heavy tanks, guns, observers, engineers and AT teams are never picked');
    w.bridgehead.owner = ME;
    const o2 = think(w, st, []);
    assert.deepEqual([...o2.keys()].sort((a, b) => a - b), [near.id, farther.id], 'squad: the player owns it — both fast units go, still none of the others');
    // 正在走過去的不重下
    near.order = ORD_MOVE; near.tx = BRIDGE_X; near.tz = BRIDGE_Z; near.path = [[BRIDGE_X, BRIDGE_Z]]; near.pathIdx = 0;
    assert.equal(think(w, st, []).get(near.id), null, 'squad: one already on its way is not ordered again');
    // 正在打看得到的敵人的不挑
    const { w: w2, st: st2 } = fixture(), busy = add(w2, FOE, UK_TANK, BRIDGE_X + 8, BRIDGE_Z), idle = add(w2, FOE, UK_TANK, BRIDGE_X + 30, BRIDGE_Z), t = add(w2, ME, UK_TANK, BRIDGE_X + 40, BRIDGE_Z);
    busy.order = ORD_ATTACK; busy.target = t.id;
    assert.deepEqual([...think(w2, st2, [t]).keys()], [idle.id], 'squad: a unit fighting a seen enemy is not pulled away');
  }

  // 圈裡：沒有敵人停著守；6 格內看得到敵人打最近的；被別的指令帶走的停下來
  {
    const { w, st } = fixture();
    const g = add(w, FOE, UK_TANK, BRIDGE_X, BRIDGE_Z);
    assert(inCircle(g), 'squad: fixture — on the bridge cell is in the circle');
    assert.equal(think(w, st, []).get(g.id), null, 'squad: on the bridge with nobody near it holds (no order, and nobody else may order it)');
    g.order = ORD_MOVE; g.tx = 120; g.tz = 120; g.path = [[43, 86], [44, 86]]; g.pathIdx = 0;
    assert.deepEqual(think(w, st, []).get(g.id), { t: 'stop', side: FOE, ids: [g.id] }, 'squad: on the bridge but led away by another order — it stops');
    g.order = ORD_IDLE; g.path = []; g.tx = 0; g.tz = 0;
    const e1 = add(w, ME, UK_INFANTRY, BRIDGE_X + FIGHT_CELLS, BRIDGE_Z), e2 = add(w, ME, UK_INFANTRY, BRIDGE_X - FIGHT_CELLS - 1, BRIDGE_Z);
    // 不偷看：看不到的敵人就算站在橋邊也不打、不算有人來搶
    assert.equal(want1014(w, st, []), HOLD[3], 'squad: an unseen enemy at the bridge is no threat');
    assert.equal(think(w, st, []).get(g.id), null, 'squad: an enemy it cannot see does not exist for it');
    assert.deepEqual(think(w, st, [e1, e2]).get(g.id), { t: 'attack', side: FOE, ids: [g.id], target: e1.id }, `squad: a seen enemy ${FIGHT_CELLS} cells from the bridge is attacked`);
    assert.equal(think(w, st, [e2]).get(g.id), null, `squad: one ${FIGHT_CELLS + 1} cells away is not chased`);
    g.order = ORD_ATTACK; g.target = e1.id;
    assert.equal(think(w, st, [e1]).get(g.id), null, 'squad: already attacking it — no new order');
  }

  // 路過圈裡的大部隊不扣下來：小隊滿了，路過的不在小隊裡
  {
    const { w, st } = fixture();
    const g = add(w, FOE, UK_TANK, BRIDGE_X, BRIDGE_Z), pass = add(w, FOE, UK_TANK, BRIDGE_X + 1, BRIDGE_Z);
    pass.order = ORD_MOVE; pass.tx = 10; pass.tz = 10; pass.path = [[BRIDGE_X, BRIDGE_Z], [BRIDGE_X - 1, BRIDGE_Z]]; pass.pathIdx = 0;
    assert.deepEqual(held1014(mineOf(w), 1).map(u => u.id), [g.id], 'squad: the one standing on the bridge is the squad, not the one passing through');
    assert(!think(w, st, []).has(pass.id), 'squad: a unit passing through is not stopped');
  }

  // 放掉：家裡 10 格內看得到敵人；橋斷了
  {
    const { w, st } = fixture(), hq = hqAlive(w, FOE);
    const g = add(w, FOE, UK_TANK, BRIDGE_X + 20, BRIDGE_Z), raider = add(w, ME, UK_TANK, hq.x + 5, hq.z);
    assert.equal(think(w, st, [raider]).size, 0, 'squad: an enemy seen near home — this time nobody is sent or held');
    assert.equal(think(w, st, []).size, 1, 'squad: the same raider unseen — the squad goes as usual');
    assert.equal(away1014(w, st, [raider]), null, 'squad: released — the rest of the AI may use everyone');
    const deck = BRIDGE_Z * w.n + BRIDGE_X;
    assert.equal(w.br?.wet[deck], 1, 'squad: fixture — the bridge deck is a wet cell');
    w.ter[deck] = TER_MUD;
    assert.equal(think(w, st, []).size, 0, 'squad: the bridge is broken — nobody is sent');
    w.ter[deck] = TER_ROAD;
    assert.equal(think(w, st, []).size, 1, 'squad: repaired — the squad goes again');
    void g;
  }
});

// 小隊之外的電腦看不到小隊：第一版的坦克組、第二版的分波次都不再拿它算（不然它被當成帶頭的那台、或「前面還有一組人」）；小隊的指令照樣送出去
group('hide', () => {
  const touches = (cmds, id) => cmds.some(c => c.t !== 'produce' && c.ids.includes(id)), see = () => true;
  {
    const { w, st } = fixture();
    const g = add(w, FOE, UK_TANK, BRIDGE_X, BRIDGE_Z), army = [0, 1, 2].map(i => add(w, FOE, UK_TANK, 20 + i, 20)), e = add(w, ME, UK_TANK, 70, 100);
    assert.deepEqual([...away1014(w, st, [e])], [g.id], 'hide: the squad is the one on the bridge');
    const base = aiThink(w, st, see);
    assert(!touches(base, g.id), 'hide: the first version gives the squad no order');
    assert(touches(base, army[0].id), 'hide: fixture — the first version still orders the army');
    assert(!touches(aiThink2(w, st, see, base), g.id), 'hide: holding the bridge, the squad gets no order from anyone');
    const e2 = add(w, ME, UK_INFANTRY, BRIDGE_X + 3, BRIDGE_Z), base2 = aiThink(w, st, see);
    assert(!touches(base2, g.id), 'hide: an enemy at the bridge — still no first-version order for the squad');
    assert.deepEqual(aiThink2(w, st, see, base2).filter(c => c.t !== 'produce' && c.ids.includes(g.id)), [{ t: 'attack', side: FOE, ids: [g.id], target: e2.id }], 'hide: the squad gets its own attack order');
  }
  { // 第四版照舊看得到它
    const { w, st } = fixture(3, 4);
    const g = add(w, FOE, UK_TANK, BRIDGE_X, BRIDGE_Z);
    [0, 1, 2].forEach(i => add(w, FOE, UK_TANK, 20 + i, 20));
    add(w, ME, UK_TANK, 70, 100);
    assert(touches(aiThink(w, st, see), g.id), 'hide: the fourth version orders that tank like any other');
  }
  // 分波次：第一波走了、前面沒有別人，只有守橋的車在外面——第五版在基地湊下一波，第四版把守橋的車當成「前面還有一組人」不湊
  for (const v of [5, 4]) {
    const { w, st } = fixture(3, v), hq = hqAlive(w, FOE);
    add(w, FOE, UK_TANK, BRIDGE_X, BRIDGE_Z); add(w, FOE, UK_TANK, hq.x + hq.w + 1, hq.z + hq.d + 1);
    st.go = w.tick - WAVE_GO - 1; st.size = 3;
    aiThink2(w, st, () => false, aiThink(w, st, () => false));
    assert.equal(st.gather, v === 5 ? w.tick : undefined, v === 5 ? 'hide: the fifth version gathers the next wave (the bridge tank is not "someone up front")' : 'hide: fixture — the fourth version counts the bridge tank as someone up front');
  }
});

// 雜湊：five 只有在時才折，第四版的世界雜湊不受影響
group('hash', () => {
  const a = createWorld(3), b = createWorld(3);
  setAi(a, FOE, 3, 5); setAi(b, FOE, 3, 4);
  assert.deepEqual([a.ai[0].v, a.ai[0].four, a.ai[0].five, b.ai[0].five], [3, 1, 1, undefined], 'hash: fixture — v 5 is v 3 plus four and five');
  assert.notEqual(hashWorld(a), hashWorld(b), 'hash: five is folded into the world hash');
  delete a.ai[0].five;
  assert.equal(hashWorld(a), hashWorld(b), 'hash: and nothing else differs');
});

assert(groups > 0, `no group named ${only}`);
console.log(`OK R1014 bridge squad: ${groups} group(s)`);
