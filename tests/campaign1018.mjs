// R1018 戰役（卡面 docs/tasks/R1018-戰役.md）：驗收 1–9 的模擬部分、頁面的純函式與接線。頁面在 tests/campaign1018-browser.mjs，負面守衛在 tests/campaign1018-negative.mjs。
// 用法：node tests/campaign1018.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createWorld, hashWorld, center, cellOf, blocks, sea15, SUB, UNIT_KINDS, ORD_IDLE, ORD_FIRE_AT, ORD_ATTACK, SIDE_PLAYER as ME, SIDE_ENEMY as FOE,
  UK_INFANTRY, UK_MG, UK_ATGUN, UK_TANK, UK_MORTAR, UK_LIGHT, UK_HOWITZER, UK_OBSERVER, UK_HG, UK_CARRIER, UK_AA, UK_ZOMBIE, UK_BARGE,
} from '../src/sim/world.ts';
import { step, runLog } from '../src/sim/step.ts';
import { hqAlive } from '../src/sim/eco.ts';
import { dist } from '../src/sim/math.ts';
import { MAP_HYTHE, HYTHE_PILLBOXES, HYTHE_BRIDGES, MARTELLO } from '../src/sim/hytheMap.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { WAVES15, FIRST15, THINK15, gone15, span15 } from '../src/sim/landing1015.ts';
import { STAGES18, STAGE_NAMES18, CARRY18, landCmd18, stageTitle18 } from '../src/sim/campaign1018.ts';
import { parseProgress18, readProgress18, writeProgress18, stageParam18, landingArgs18, survivors18, goStage18, toggleStage18, stageGoal18, KEY18 } from '../src/ui/campaign1018.ts';
import { landingLine } from '../src/ui/zombiesMode.ts';
import { startOrderText } from '../src/ui/startOrder.ts';
import { modeStep } from '../src/ui/startMenu.ts';
import { newStats, makeReport } from '../src/ui/report.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面第 1 節的表（照抄，不從程式拿）：[第一波, 最後一波（不含）, 開局的敵人：[橋或圓形砲塔, 往內陸幾格, 種類]]
const I = UK_INFANTRY, M = UK_MG, G = UK_ATGUN, T = UK_TANK, P = UK_MORTAR;
const CARD = [
  { name: '灘頭', waves: [0, 3], foes: [] },
  { name: '運河橋', waves: [3, 5], foes: [['bridge', 2, 7, [I, I, M, G]], ['bridge', 1, 7, [I, I]], ['bridge', 3, 7, [I, I, M]]] },
  { name: '停止線', waves: [5, 8], foes: [['tower', 0, 1, [I, I, M]], ['tower', 1, 1, [I, T, P]], ['tower', 2, 1, [I, I, M]]] },
];
const BRIDGES = [[20, 108], [42, 86], [64, 64], [88, 40], [106, 20]], TOWERS = [[3, 27], [9, 21], [27, 3]];   // 照抄 hytheMap.ts
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const MAP = { t: 'map', id: MAP_HYTHE, vegetation: 1, sym: 1 };   // 頁面開海斯的那一條
const land = (stage, carry, extra = { drop: 1, hd: 1 }) => ({ t: 'landing', ...extra, ...(stage === null ? {} : { stage }), ...(carry ? { carry } : {}) });
const open = (seed = 1944, stage = 2, carry, extra) => { const w = createWorld(seed); step(w, [MAP, land(stage, carry, extra), ECO1014]); return w; };
const to = (w, t) => { while (w.tick < t && w.winner < 0) step(w, []); return w; };
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const noop = (w, cmds) => { const a = structuredClone(w), b = structuredClone(w); step(a, cmds); step(b, []); return hashWorld(a) === hashWorld(b); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const foesAt0 = w => w.units.filter(u => u.side === FOE && u.id > w.landing.from && u.kind !== UK_BARGE && u.id <= w.landing.from + 40 && !w.landing.boats.some(b => b.id === u.id));
const MIX = [UK_TANK, UK_MG, UK_INFANTRY, UK_HG, UK_CARRIER];
// 最笨的一直生產（同 R1017 的 win）：每 100 步看一次，佇列不到 2 個、錢夠就輪流造
const produce = w => { let i = 0; while (w.tick < 30000 && w.winner < 0) { const cmds = []; if (w.tick % 100 === 0 && w.eco.queue[ME].length < 2) { const k = MIX[i % MIX.length]; if (w.eco.supply[ME] >= UNIT_KINDS[k].cost) { cmds.push({ t: 'produce', side: ME, kind: k }); i++; } } step(w, cmds); } return w; };
const store = () => { const m = new Map(); globalThis.localStorage = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; return m; };

// 驗收 1：沒有 stage 的海岸防守逐位照 R1017（雜湊是 R1017 分支 7088f71 的程式跑出來的）；stage 只跟著海斯第 0 步的 landing
group('same', () => {
  assert.equal(run(open(1944, null), 8000, 2000), 'e76e7ff5 af57b1f7 ac12c6dd 29066f4a', 'same: coastal defence with drop and hd, without stage, plays bit for bit as R1017');
  assert.equal(run(open(31, null), 6000, 2000), '9984f84e 2e4c852d 1e1920d3', 'same: a second seed plays bit for bit as R1017');
  assert.equal(run(open(7, null, undefined, {}), 6000, 2000), 'a36f06a2 2406a390 689186b7', 'same: plain coastal defence (no drop, no hd) plays bit for bit as R1017');
  assert.equal(run(open(1944, null, undefined, { hd: 1 }), 4000, 2000), 'e483c178 0e1c9082', 'same: hd without drop plays bit for bit as R1017');
  const rye = createWorld(3); step(rye, [{ ...MAP, id: 1 }, land(2), ECO1014]);
  assert(rye.landing === undefined && !rye.units.some(u => u.side === FOE && u.alive && u.id > 30), 'same: a stage on Rye is inert');
  const late = to(open(3, null), 5);
  assert(noop(late, [land(2)]) && late.landing.stage === undefined, 'same: landing with a stage after tick 0 is inert');
});

// 驗收 2：stage 只收 1–3；連線檢查只收 1–3、carry 只收第 2、3 段、40 個以內的真兵種（50、51 要 hd）
group('flag', () => {
  assert.deepEqual([1, 2, 3].map(s => open(1944, s).landing.stage), [1, 2, 3], 'flag: stages 1, 2 and 3 are stored');
  for (const bad of [0, 4, '2', 1.5]) assert.equal(open(1944, bad).landing.stage, undefined, `flag: stage ${JSON.stringify(bad)} stores nothing`);
  assert.deepEqual([open(1944, 2, [UK_TANK]).landing.carried, open(1944, 1, [UK_TANK]).landing.carried, open(1944, 2).landing.carried], [1, undefined, undefined], 'flag: carry is taken on stage 2 only when sent (never on stage 1)');
  assert.equal(open(1944, 3, [UK_HG], { drop: 1 }).landing.carried, undefined, 'flag: a Home Guard carried without hd is refused (the whole carry)');
  assert.equal(open(1944, 2, [UK_ZOMBIE]).landing.carried, undefined, 'flag: a zombie is not a carried unit');
  const ok = c => isCommand({ t: 'landing', ...c });
  assert(ok({ stage: 1 }) && ok({ stage: 3, drop: 1, hd: 1 }) && ok({ stage: 2, carry: [] }) && ok({ stage: 3, carry: Array(CARRY18).fill(UK_TANK) }) && ok({ stage: 2, hd: 1, carry: [UK_HG, UK_CARRIER] }), 'flag: the net takes stages 1–3 and a carry of real kinds');
  for (const [name, c] of [['stage 0', { stage: 0 }], ['stage 4', { stage: 4 }], ['stage "2"', { stage: '2' }], ['carry on stage 1', { stage: 1, carry: [] }], ['carry without stage', { carry: [UK_TANK] }],
    ['41 carried', { stage: 2, carry: Array(CARRY18 + 1).fill(UK_TANK) }], ['a barge', { stage: 2, carry: [UK_BARGE] }], ['a zombie', { stage: 2, carry: [UK_ZOMBIE] }], ['a kind past the table', { stage: 2, carry: [UNIT_KINDS.length] }],
    ['kind 50 without hd', { stage: 2, carry: [UK_HG] }], ['a carry that is not an array', { stage: 2, carry: 3 }], ['a fractional kind', { stage: 2, carry: [1.5] }]]) assert(!ok(c), `flag: the net refuses ${name}`);
});

// 驗收 3：段的表照卡面
group('table', () => {
  assert.deepEqual([BRIDGES, TOWERS], [HYTHE_BRIDGES.map(b => [...b]), MARTELLO.map(t => [...t])], 'table: fixture — the bridges and towers are where the card copied them from');
  assert.deepEqual(STAGE_NAMES18, CARD.map(c => c.name), 'table: the three stages are 灘頭, 運河橋, 停止線');
  const want = CARD.map(c => [...c.waves, c.foes.map(([what, i, d, kinds]) => { const [x, z] = (what === 'bridge' ? BRIDGES : TOWERS)[i]; return [x + d, z + d, kinds]; })]);
  assert.deepEqual(STAGES18.map(([a, b, f]) => [a, b, f.map(([x, z, k]) => [x, z, [...k]])]), want, 'table: each stage plays the waves and starts with the foes on the card');
  assert.equal(STAGES18[2][1], WAVES15.length, 'table: the last stage ends with the last wave');
  assert.equal(CARRY18, 40, 'table: at most 40 carried');
  assert.deepEqual([1, 2, 3].map(stageTitle18), ['戰役 1／3 · 灘頭', '戰役 2／3 · 運河橋', '戰役 3／3 · 停止線'], 'table: the stage titles');
});

// 驗收 4：開局——第 1 段沒有敵人；第 2、3 段的敵人站在表上那一群的線上附近、不站海或房子、不疊；第 2 段在碉堡的射程外；從那一段的第一波開始
group('start', () => {
  for (const stage of [1, 2, 3]) {
    const w = open(1944, stage), s = w.landing, [first, , foes] = STAGES18[stage - 1], got = foesAt0(w);
    assert.deepEqual([s.wave, s.next, span15(s)], [first, FIRST15, [first, STAGES18[stage - 1][1]]], `start: stage ${stage} starts at wave ${first + 1}, the first one sailing at 90 s`);
    assert.deepEqual(got.map(u => u.kind), foes.flatMap(([, , k]) => [...k]), `start: stage ${stage} starts with the card's foes, in the card's order`);
    assert(got.every(u => u.alive && u.hp === UNIT_KINDS[u.kind].hp && u.order === ORD_IDLE), `start: stage ${stage} — every one fresh and idle`);
    let k = 0;
    for (const [cx, cz, kinds] of foes) kinds.forEach((_, i) => {
      const u = got[k++], o = ((2 * i - kinds.length + 1) * 2) >> 1, x = cellOf(u.x), z = cellOf(u.z);
      assert(Math.abs(x - (cx + o)) <= 1 && Math.abs(z - (cz - o)) <= 1 && !blocks(w, x, z) && !sea15(w, x, z), `start: stage ${stage} foe ${k} stands by (${cx + o}, ${cz - o}) on open land (${x}, ${z})`);
    });
    assert.equal(new Set(got.map(u => `${cellOf(u.x)},${cellOf(u.z)}`)).size, got.length, `start: stage ${stage} — no two on one cell`);
    if (stage === 2) assert(got.every(u => HYTHE_PILLBOXES.every(([px, pz]) => dist(u.x, u.z, center(px), center(pz)) > UNIT_KINDS[UK_HG].range + SUB)), 'start: stage 2 — every paratrooper stands outside the pillboxes\' reach');
    if (stage === 3) assert(got.every(u => cellOf(u.x) + cellOf(u.z) < 34), 'start: stage 3 — the beachhead is on the beach');
  }
  const plain = open(1944, null);
  assert.equal(foesAt0(plain).length, 0, 'start: without a stage nobody is ashore at the start');
  assert(foesAt0(open(1944, 2, undefined, {})).length === 9, 'start: the paratroopers are there without drop or hd too');
});

// 驗收 5：開局就在岸上的敵人守著——這一段第一波上岸之前不往內陸走；第一波放完人之後往指揮部推
group('hold', () => {
  const w = open(1944, 2), foes = foesAt0(w), at = foes.map(u => [u.x, u.z]);
  to(w, FIRST15);
  assert(foes.every((u, i) => u.alive && dist(u.x, u.z, at[i][0], at[i][1]) <= SUB), 'hold: before the stage\'s first wave sails, the paratroopers stay put');
  while (w.tick < FIRST15 + 4000 && (w.landing.boats.length === 0 || w.landing.boats.some(b => b.t >= 0))) step(w, []);
  const landed = w.tick;
  assert(w.landing.wave === 4 && w.landing.landed > 0 && landed < FIRST15 + 4000, `hold: fixture — wave 4 lands by tick ${landed}`);
  assert(foes.filter(u => u.alive).every((u, i) => dist(u.x, u.z, at[foes.indexOf(u)][0], at[foes.indexOf(u)][1]) <= 2 * SUB), 'hold: they still hold while the wave is at sea');
  to(w, landed + 2 * THINK15);
  const hq = hqAlive(w, ME), pushing = foes.filter(u => u.alive && ((u.order === ORD_FIRE_AT && u.tx === hq.x && u.tz === hq.z) || u.order === ORD_ATTACK));
  assert(pushing.length >= foes.filter(u => u.alive).length - 1, `hold: once the wave is ashore, they push for the HQ (${pushing.length} of ${foes.filter(u => u.alive).length})`);
  const calm = open(1944, 2); calm.landing.next = 1e9; to(calm, 3000);
  assert(foesAt0(calm).every(u => u.order === ORD_IDLE || u.order === ORD_ATTACK), 'hold: with no wave coming they never march on the HQ');
});

// 驗收 6：帶兵——開局玩家的兵＝carry（照順序、滿血）＋每段的援兵；拿掉的裝甲連不算損失、不畫殘骸；40 個也擺得下、指揮部照舊在角落
group('carry', () => {
  const base = open(1944, 2), kinds = Array.from({ length: CARRY18 }, (_, i) => [UK_TANK, UK_INFANTRY, UK_MG, UK_LIGHT, UK_HG, UK_CARRIER, UK_AA, UK_HOWITZER][i % 8]);
  const w = open(1944, 2, kinds), s = w.landing, mine = w.units.slice(s.from - s.carried, s.from);
  assert.equal(s.carried, CARRY18, 'carry: all 40 are placed');
  assert.deepEqual(mine.map(u => [u.side, u.kind, u.hp, u.alive]), kinds.map(k => [ME, k, UNIT_KINDS[k].hp, true]), 'carry: the carried units are the carry, in order, at full strength');
  const start = base.units.filter(u => u.id <= 30 && u.side === ME && u.alive);
  assert.deepEqual(mine.slice(0, start.length).map(u => [cellOf(u.x), cellOf(u.z)]), start.map(u => [cellOf(u.x), cellOf(u.z)]), 'carry: the first ones stand where the armoured company stood');
  const cells = mine.map(u => `${cellOf(u.x)},${cellOf(u.z)}`), n = w.n;
  assert(new Set(cells).size === CARRY18 && mine.every(u => !blocks(w, cellOf(u.x), cellOf(u.z)) && !sea15(w, cellOf(u.x), cellOf(u.z)) && !(cellOf(u.x) >= n - 3 && cellOf(u.z) >= n - 3)), 'carry: one per cell, on open land, clear of the HQ corner');
  assert(!w.units.some(u => u.id <= 30 && u.side === ME && u.alive), 'carry: the armoured company is gone');
  const hq = b => b.blds[b.eco.hq[ME] - 1];
  assert.deepEqual([hq(w).x, hq(w).z], [hq(base).x, hq(base).z], 'carry: the HQ stands where it always does');
  assert.deepEqual([s.lost, s.cut], [0, base.landing.cut + start.length], 'carry: the removed company is not counted as lost');
  const extra = w.units.filter(u => u.alive && u.side === ME && u.id > s.from).map(u => u.kind).sort((a, b) => a - b);
  assert.deepEqual(extra, [UK_INFANTRY, UK_MG, UK_AA, UK_HG, UK_HG, UK_HG, UK_HG].sort((a, b) => a - b), 'carry: each stage still brings its own: a section and an MG team at the HQ, the Home Guard in the pillboxes, the AA gun');
  assert(w.units.filter(u => u.id <= 30 && u.side === ME).every(u => gone15(w, u)), 'carry: the removed company is not drawn as wrecks');
  mine[0].alive = false; mine[0].hp = 0;
  assert(!gone15(w, mine[0]), 'carry: a carried unit that falls is drawn as a wreck');
  assert.deepEqual(landCmd18(w), { stage: 2, carry: kinds }, 'carry: the page reads the command back off the world');
  assert.deepEqual([landCmd18(open(1944, 3)), landCmd18(open(1944, null))], [{ stage: 3 }, {}], 'carry: no carry, no carry in the command; no stage, nothing');
  const empty = open(1944, 3, []);
  assert(empty.landing.carried === 0 && !empty.units.some(u => u.id <= empty.landing.from && u.side === ME && u.alive), 'carry: an empty carry (nobody survived) still clears the company');
  const two = open(1944, 2, [UK_TANK, UK_TANK]);
  assert.equal(two.units.filter(u => u.alive && u.side === ME && u.kind === UK_TANK).length, 2, 'carry: two carried tanks, two tanks');
});

// 驗收 7：勝負——每一段只打自己那幾波；第 3 段放著不守會失守；最笨的一直生產三段都守得住（三個種子）
group('win', () => {
  for (const seed of [1944, 7, 31]) {
    const a = to(open(seed, 3), 30000);
    assert(a.winner === FOE && !hqAlive(a, ME), `win: stage 3 left alone falls (seed ${seed}: ${a.tick})`);
    for (const stage of [1, 2, 3]) {
      const w = produce(open(seed, stage)), last = STAGES18[stage - 1][1];
      assert(w.winner === ME && w.landing.wave === last, `win: stage ${stage} held by a defence that keeps producing (seed ${seed}: tick ${w.tick}, wave ${w.landing.wave})`);
    }
  }
  const one = to(open(1944, 1), 30000);
  assert(one.winner === ME && one.landing.wave === 3 && one.landing.landed === WAVES15.slice(0, 3).flat().length, `win: stage 1 left alone ends after its three waves, every boat ashore (${one.tick})`);
});

// 驗收 8：一路打——Node 照頁面的接法：上一段守住時活著的我方兵餵下一段
group('chain', () => {
  let carry, w;
  for (const stage of [1, 2, 3]) {
    w = createWorld(1944); step(w, [MAP, land(stage, stage > 1 ? carry : undefined), ECO1014]);
    if (stage > 1) assert.deepEqual(w.units.slice(w.landing.from - w.landing.carried, w.landing.from).map(u => u.kind), carry, `chain: stage ${stage} starts with what stage ${stage - 1} kept`);
    produce(w);
    assert(w.winner === ME, `chain: stage ${stage} is held (${w.tick})`);
    carry = survivors18(w);
    assert(carry.length > 0 && carry.length <= CARRY18, `chain: stage ${stage} hands on ${carry.length}`);
  }
});

// 驗收 9：存檔——stage 只能 1–3、carried 只在第 2、3 段、不超過 40 與 from、波數在那一段的範圍裡；半路存、讀回接著跑雜湊一樣
group('save', () => {
  const w = to(open(1944, 2, [UK_TANK, UK_HG, UK_CARRIER]), 3000);
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w)))), a = structuredClone(w);
  assert(back && back.landing.stage === 2 && back.landing.carried === 3, 'save: a campaign game reads back with its stage and carry count');
  for (let i = 0; i < 600; i++) { step(a, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(a), 'save: read back it plays on bit for bit');
  const snap = JSON.parse(JSON.stringify(encodeWorld(w)));
  const bad = (name, edit, from = snap) => { const r = structuredClone(from); edit(r); assert(decodeWorld(r) === null, `save: refused — ${name}`); };
  bad('stage 0', r => { r.landing.stage = 0; });
  bad('stage 4', r => { r.landing.stage = 4; });
  bad('stage "2"', r => { r.landing.stage = '2'; delete r.landing.carried; });   // 不帶兵：只看 stage 那一句
  bad('carried without a stage', r => { delete r.landing.stage; r.landing.wave = 3; });
  bad('carried on stage 1', r => { r.landing.stage = 1; r.landing.wave = 1; });
  bad('41 carried', r => { r.landing.carried = 41; });
  bad('more carried than units at the start', r => { r.landing.carried = r.landing.from + 1; });
  bad('carried 1.5', r => { r.landing.carried = 1.5; });
  bad('a wave before the stage', r => { r.landing.wave = 2; });
  bad('a wave past the stage', r => { r.landing.wave = 6; });
  const s3 = JSON.parse(JSON.stringify(encodeWorld(open(1944, 3))));
  bad('stage 3 at wave 4', r => { r.landing.wave = 4; }, s3);
  { const r = structuredClone(s3); assert(decodeWorld(r), 'save: fixture — a fresh stage 3 reads back'); }
  { const r = structuredClone(snap); delete r.landing.stage; delete r.landing.carried; assert(decodeWorld(r), 'save: fixture — the same world without stage and carried reads back (as plain coastal defence)'); }
});

// 雜湊：stage、carried 折進去
group('hash', () => {
  const w = open(1944, 2, [UK_TANK]), h = hashWorld(w);
  const a = structuredClone(w); a.landing.stage = 3;
  const b = structuredClone(w); b.landing.carried = 0;
  const c = structuredClone(w); delete c.landing.carried;
  assert(hashWorld(a) !== h && hashWorld(b) !== h && hashWorld(c) !== h, 'hash: the stage and the carried count are folded into the hash');
});

// 頁面的純函式：進度、網址、帶兵、按鈕、狀態列、開局說明、戰報、開始選單的換模式
group('page', () => {
  assert.deepEqual(parseProgress18(JSON.stringify({ v: 1, stage: 2, carry: [UK_TANK, UK_HG] })), { v: 1, stage: 2, carry: [UK_TANK, UK_HG] }, 'page: a good progress reads');
  for (const [name, raw] of [['nothing', null], ['not JSON', '{'], ['v 2', JSON.stringify({ v: 2, stage: 2, carry: [] })], ['stage 4', JSON.stringify({ v: 1, stage: 4, carry: [] })], ['stage 1 with a carry', JSON.stringify({ v: 1, stage: 1, carry: [UK_TANK] })],
    ['41 carried', JSON.stringify({ v: 1, stage: 2, carry: Array(41).fill(0) })], ['a zombie', JSON.stringify({ v: 1, stage: 2, carry: [UK_ZOMBIE] })], ['no carry', JSON.stringify({ v: 1, stage: 3 })]]) assert.equal(parseProgress18(raw), null, `page: progress — ${name} reads as none`);
  const m = store();
  const q = s => new URLSearchParams(s);
  assert.deepEqual([stageParam18(q('mode=landing&stage=2'), true), stageParam18(q('mode=landing&stage=2'), false), stageParam18(q('stage=2'), true), stageParam18(q('mode=landing&stage=5'), true)], [2, 0, 0, 0], 'page: the URL stage counts only in coastal defence with the valve on');
  assert.deepEqual(landingArgs18(q('mode=landing&stage=2'), true), [2], 'page: stage 2 with no progress starts without a carry');
  const p = q('mode=landing&stage=1');
  goStage18(p, 2, [UK_TANK, UK_MG]);
  assert.deepEqual([p.get('mode'), p.get('stage'), JSON.parse(m.get(KEY18))], ['landing', '2', { v: 1, stage: 2, carry: [UK_TANK, UK_MG] }], 'page: 下一段 stores the stage and the carry');
  assert.deepEqual([landingArgs18(p, true), landingArgs18(q('mode=landing&stage=3'), true)], [[2, [UK_TANK, UK_MG]], [3]], 'page: the stored carry goes only to its own stage');
  const k = q('map=hythe');
  toggleStage18(k);
  assert.deepEqual([k.get('mode'), k.get('stage')], ['landing', '2'], 'page: the campaign key picks up where the progress is');
  toggleStage18(k);
  assert.deepEqual([k.get('mode'), k.get('stage')], ['landing', null], 'page: pressed again it goes back to plain coastal defence');
  goStage18(p, 1);
  assert.deepEqual([p.get('stage'), m.has(KEY18), readProgress18()], ['1', false, null], 'page: 從第 1 段 clears the progress');
  writeProgress18(null); toggleStage18(k);
  assert.equal(k.get('stage'), '1', 'page: with no progress the campaign key starts at stage 1');
  m.set(KEY18, '{broken'); assert.equal(readProgress18(), null, 'page: a broken progress reads as none');
  delete globalThis.localStorage;
  assert.equal(readProgress18(), null, 'page: no storage at all reads as none');
  const w = open(1944, 2, Array(CARRY18).fill(UK_TANK));
  assert.equal(survivors18(w).length, CARRY18, 'page: at most 40 survivors are handed on');
  assert.deepEqual(survivors18(open(1944, 1)), open(1944, 1).units.filter(u => u.alive && u.side === ME).map(u => u.kind), 'page: survivors are the living player units in id order');
  const s = open(1944, 2).landing;
  assert.equal(landingLine(s), '戰役 2／3 · 運河橋 · 第 0／2 波 · 擊沉 0 · 擊落 0', 'page: the status line counts the stage\'s waves');
  assert.equal(landingLine(open(1944, null).landing), '海岸防守 · 第 0／8 波 · 擊沉 0 · 擊落 0', 'page: without a stage the status line is as before');
  const o = st => startOrderText(MAP_HYTHE, true, undefined, 'drop', true, st);
  assert(o(2).place.endsWith('· 戰役 2／3 · 運河橋') && o(2).goal.includes('傘兵守著運河三座橋') && o(2).goal.includes('第 2 波另有空降'), `page: the start order names the stage and its opening (${o(2).goal})`);
  assert(o(1).goal.includes('這一段 3 波') && o(1).goal.includes('第 3 波另有空降') && o(3).goal.includes('圓形砲塔') && o(3).goal.includes('打完戰役'), 'page: each stage has its own start text');
  assert(!startOrderText(MAP_HYTHE, true, undefined, 'landing', false, 2).goal.includes('空降'), 'page: no airborne, no word of it');
  assert(o(0).place.endsWith('· 海岸防守') && o(0).goal.includes('一共 8 波'), 'page: without a stage the start order is as before');
  assert.equal(stageGoal18(1, true), o(1).goal.replace(/ 運河的四座碉堡.*$/, ''), 'page: the stage text is stageGoal18');
  const won = produce(open(1944, 2)), r = makeReport(won, newStats(won));
  assert.deepEqual([r.landing.stage, r.landing.wave, r.landing.waves, r.winner], [2, 2, 2, 0], 'page: the report counts the stage\'s waves and knows the stage');
  assert.equal(makeReport(open(1944, null), newStats(open(1944, null))).landing.waves, 8, 'page: without a stage the report counts eight waves');
  const steps = (from, to) => { const out = []; let at = from; for (let i = 0; i < 3; i++) { const b = modeStep(at, to); if (!b) break; out.push(b); at = b === 'landing-pick' ? (at === 'landing' || at === 'campaign' ? 'battle' : 'landing') : b === 'campaign-pick' ? (at === 'campaign' ? 'landing' : 'campaign') : b === 'zombies-pick' ? (at === 'zombies' ? 'battle' : 'zombies') : b === 'sb-enter' ? 'sandbox' : 'battle'; } return [out, at]; };
  assert.deepEqual(steps('battle', 'campaign'), [['landing-pick', 'campaign-pick'], 'campaign'], 'page: the menu reaches the campaign through the coast key, then the campaign key');
  assert.deepEqual(steps('campaign', 'landing'), [['campaign-pick'], 'landing'], 'page: from the campaign to coastal defence presses the campaign key');
  assert.deepEqual(steps('campaign', 'battle'), [['landing-pick'], 'battle'], 'page: from the campaign to a battle presses the coast key (it closes both)');
  assert.deepEqual([modeStep('campaign', 'sandbox'), modeStep('sandbox', 'campaign')], ['sb-enter', 'sb-exit'], 'page: the sandbox is entered and left as before');
});

// 接線
group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes('startLanding(w, V.r1016 && V.r093 ? 1 : 0, V.r1017 ? 1 : 0, ...landingArgs18(q, V.r1018));'), 'wiring: the page starts the stage from the URL and the progress, only with the R1018 valve');
  assert(main.includes("issue({ t: 'landing', ...landCmd18(w), "), 'wiring: the record carries the stage and the carry');
  assert(main.includes('{ stage: (n: number) => { goStage18(q, n, n > 1 ? survivors18(w) : undefined); reset(); } }') && main.includes('...(V.r1018 ? { stage:'), 'wiring: the report\'s stage buttons follow the valve and hand on the survivors');
  assert(main.includes("q.delete('stage'); reset(); } } : {}), ...(V.r1015 && V.r1018 ? { campaign: () => { toggleStage18(q); reset(); } } : {}),"), 'wiring: the coast key closes the campaign; the campaign key follows the valve');
  assert(main.includes("w.landing ? (w.landing.stage ? 'campaign' : 'landing') : 'battle'"), 'wiring: the menu sees the campaign as its own mode');
  assert(main.includes('w.landing?.hd === 1, w.landing?.stage ?? 0)'), 'wiring: the start text knows the stage');
  assert(main.includes('stage: w.landing?.stage }'), 'wiring: the campaign key knows the stage');
  assert(src('src/valves.ts').includes("get r1018() { return on('1018'); }"), 'wiring: ?noR1018=1 turns it off');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1018 = /(^|&)noR1018=/.test(full1017) ? full1017 : `${full1017 ? full1017 + '&' : ''}noR1018=1`;") && /const full1019 = [^\n]*full1018/.test(cdp) && /const full1020 = [^\n]*full1019/.test(cdp) && /const full1021 = [^\n]*full1020/.test(cdp) && /const full1022 = [^\n]*full1021/.test(cdp) && /const full1023 = [^\n]*full1022/.test(cdp) && /const full1024 = [^\n]*full1023/.test(cdp) && /const full1025 = [^\n]*full1024/.test(cdp) && /const full1026 = [^\n]*full1025/.test(cdp) && /const full1027 = [^\n]*full1026/.test(cdp) && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1018=1 unless a guard says otherwise');
  assert(src('src/sim/step.ts').includes('startLanding(w, c.drop, c.hd, c.stage, c.carry, c.evac);'), 'wiring: step passes the stage and the carry on');
  assert(src('src/ui/startMenu.ts').includes("...(el('campaign-pick') && sk?.hythe && s.map === 'rye' ? ['campaign' as const] : [])") && src('src/ui/startMenu.ts').includes('body.r069 #campaign-pick { display: none; }'), 'wiring: the menu lists 戰役 on Hythe and hides the old key');
  const view = src('src/ui/reportView.ts');
  assert(view.includes('<button id="rp-next">下一段：${STAGE_NAMES18[st]}</button><button id="rp-again">重打這一段</button>') && view.includes('<button id="rp-first">從第 1 段再打</button>') && view.includes("${st > 1 ? '<button id=\"rp-first\">從第 1 段重來</button>' : ''}"), 'wiring: the report offers 下一段, 重打這一段 and 從第 1 段');
  assert(view.includes("const st = actions.stage && r.landing?.stage ? r.landing.stage : 0"), 'wiring: with the valve off a campaign report reads as coastal defence');
  assert(src('index.html').includes('#campaign-pick[hidden], body.r901-top-off #campaign-pick, body.r901-bar-off #campaign-pick { display: none; }'), 'wiring: the campaign key hides with the others');
});

assert(groups > 0, `no group named ${only}`);
console.log(`campaign1018: ${groups} group(s) OK`);
