// R1019 撤退：海岸防守的 landing 指令帶 evac＝1 才有（w.landing.evac）。海上不來登陸駁船；敵人從內陸與兩翼的地圖邊緣一波波進場，
// 玩家這一方的小船（登陸駁船）輪流停在三個接運點，接走站在旁邊的徒步兵；船開出地圖才算撤出。只用整數；亂數只抽 World.rng（每一波抽一次進場點）。
// 卡面：docs/tasks/R1019-撤退.md（數字暫定：先內容與模式，平衡之後再量）。
import { hqAlive } from './eco.ts';
import { shielded17 } from './homeDefence1017.ts';   // R1017：打不動的碉堡不耗
import { randInt } from './rng.ts';
import { dist } from './math.ts';
import type { AiCmd } from './ai.ts';
import {
  SUB, TICK_HZ, SIDE_PLAYER, SIDE_ENEMY, UNIT_KINDS, UK_BARGE, UK_ZOMBIE, UK_INFANTRY, UK_MG, ORD_IDLE, ORD_MOVE, ORD_ATTACK, ORD_FIRE_AT, SEA15,
  center, cellOf, cellIdx, inGrid, blocks, sea15, onFoot, type World, type Unit,
} from './world.ts';

export const FIRST19 = 60 * TICK_HZ;        // 第一波敵人進場（開戰 60 秒）
export const PERIOD19 = 60 * TICK_HZ;       // 之後每 60 秒一波
export const SHIP_FIRST19 = 150 * TICK_HZ;  // 第一艘小船出發（從指揮部走到海邊要兩分多鐘）
export const SHIP_EVERY19 = 30 * TICK_HZ;   // 之後每 30 秒一艘
export const SHIPS19 = 16;                  // 一共幾艘
export const DOCK19 = 20 * TICK_HZ;         // 靠岸最多停多久
export const CAP19 = 4;                     // 一艘最多接幾個
export const REACH19 = 2;                   // 接運點幾格以內的上得了船
export const GOAL19 = 10;                   // 撤出幾個算成功
export const THINK19 = 20;                  // 進了場的敵人每 20 步想一次（照編號錯開，同 R1015）
export const OFFING19 = 7;                  // 小船出發與離開的那一排（x＋z＝7，同 R1015 的駁船）
export const HQ_CLEAR19 = 24;               // 內陸的進場點離指揮部至少幾格
export const FLANK19 = 64;                  // 兩翼的進場點 x＋z 至少多少（離接運點四十格上下）
// 開局多一支撤退下來的縱隊，排在指揮部前面（照順序一圈一圈往外找空格）：八個步兵班、兩個機槍組
export const COLUMN19: readonly number[] = [UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_MG, UK_MG];
export const COLUMN_AT19: readonly [number, number] = [116, 116];
// 三個接運點：海灘第一排（x＋z＝SEA15），三座圓形砲塔前面；船停在它往海那一格（x＋z＝SEA15−1）
export const POINTS19: readonly (readonly [number, number])[] = [[3, 21], [11, 13], [19, 5]];

// 一艘小船：id＝單位編號；at＝停哪個接運點；(lx, lz) 靠岸的格、(sx, sz) 出發與離開的格；t：0 開往岸邊、1–DOCK19 靠岸、−1 開回外海；load＝船上的單位編號
export interface Ship19 { id: number; at: number; lx: number; lz: number; sx: number; sz: number; t: number; load: number[] }
// wave、next：敵人出了幾波、下一波哪一步；called、due：叫了幾艘船、下一艘哪一步；saved：撤出幾個；sunk：沉了幾艘；drowned：跟著船沉的
export interface Evac19 { version: 1; wave: number; next: number; called: number; due: number; ships: Ship19[]; saved: number; sunk: number; drowned: number }

export function startEvac19(w: World): Evac19 {
  ring(w, COLUMN19, COLUMN_AT19[0], COLUMN_AT19[1], SIDE_PLAYER);
  return { version: 1, wave: 0, next: FIRST19, called: 0, due: SHIP_FIRST19, ships: [], saved: 0, sunk: 0, drowned: 0 };
}

// 上得了船的：徒步的兵與班組（步兵、機槍組、迫擊砲、觀測員、狙擊手、反戰車小組、工兵、火焰噴射器、本土防衛隊）；車、砲、卡車不收
export const evacKind19 = (k: number): boolean => k !== UK_ZOMBIE && (onFoot(k) || (UNIT_KINDS[k]?.men ?? 0) > 0);
// 這一格在運河的內陸那一側（運河是 x＋z＝n 那一條）
const inland = (w: World, x: number, z: number): boolean => x + z > w.n;

// 進場點：單數波（wave 0、2、4…＝第 1、3、5 波）從內陸那兩條邊、雙數波從兩翼那兩條邊；擋著、在海上的不算
function entries(w: World, flank: boolean): number[] {
  const n = w.n, out: number[] = [], hq = hqAlive(w, SIDE_PLAYER);
  for (let i = 0; i < n; i++) for (const [x, z] of flank ? [[0, i], [i, 0]] : [[n - 1, i], [i, n - 1]]) {
    if (blocks(w, x, z) || sea15(w, x, z)) continue;
    if (flank ? x + z < FLANK19 || x + z > n - 8 : x + z < n + 16 || (!!hq && Math.max(Math.abs(x - hq.x), Math.abs(z - hq.z)) < HQ_CLEAR19)) continue;
    const c = cellIdx(w, x, z);
    if (!out.includes(c)) out.push(c);
  }
  return out;
}

const spawn = (w: World, side: number, kind: number, x: number, z: number, extra: Partial<Unit> = {}): Unit => {
  const id = w.units.length + 1, u: Unit = { id, side, kind, x: center(x), z: center(z), hp: UNIT_KINDS[kind].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB, ...extra };
  w.units.push(u);
  w.events.push({ e: 'spawn', unit: id, x: u.x, z: u.z });
  return u;
};

// 把一串單位照編號擠在 (ex, ez) 旁邊的空格（一圈一圈往外找；不站海、房子、別人站著的格）
function ring(w: World, cargo: readonly number[], ex: number, ez: number, side: number): void {
  const used = new Set(w.units.filter(u => u.alive).map(u => cellIdx(w, cellOf(u.x), cellOf(u.z))));
  let k = 0;
  for (let r = 0; k < cargo.length && r < 8; r++) for (let z = ez - r; z <= ez + r && k < cargo.length; z++) for (let x = ex - r; x <= ex + r && k < cargo.length; x++) {
    if (Math.max(Math.abs(x - ex), Math.abs(z - ez)) !== r || !inGrid(w, x, z) || blocks(w, x, z) || sea15(w, x, z) || used.has(cellIdx(w, x, z))) continue;
    used.add(cellIdx(w, x, z));
    spawn(w, side, cargo[k++], x, z);
  }
}
// 一波：抽一次進場點，整波擠在它旁邊
function wave(w: World, cargo: readonly number[], flank: boolean): void {
  const at = entries(w, flank);
  if (!at.length) return;
  const e = at[randInt(w, at.length)], ex = e % w.n;
  ring(w, cargo, ex, (e - ex) / w.n, SIDE_ENEMY);
}

// 從 (x, z) 一格一格開到 (gx, gz)（先斜、再直；全程在海上：岸邊那一排到 x＋z＝7 那一排之間）
function sail(w: World, x: number, z: number, gx: number, gz: number): number[] {
  const out: number[] = [];
  while (x !== gx || z !== gz) { x += Math.sign(gx - x); z += Math.sign(gz - z); out.push(cellIdx(w, x, z)); }
  return out;
}
const steer = (w: World, u: Unit, gx: number, gz: number): void => { u.order = ORD_MOVE; u.tx = gx; u.tz = gz; u.target = 0; u.path = sail(w, cellOf(u.x), cellOf(u.z), gx, gz); u.pathIdx = 0; };

// 叫一艘船：照順序停三個接運點；出發的格照接運點在岸邊的位置等比例放在 x＋z＝OFFING19 那一排（同 R1015 的 starts15）
function call(w: World, s: Evac19): void {
  const at = s.called % POINTS19.length, [px, pz] = POINTS19[at], lx = px, lz = pz - 1;
  const sx = Math.min(Math.floor((lx * OFFING19) / (SEA15 - 1)), OFFING19), sz = OFFING19 - sx;
  const u = spawn(w, SIDE_PLAYER, UK_BARGE, sx, sz);
  steer(w, u, lx, lz);
  s.ships.push({ id: u.id, at, lx, lz, sx, sz, t: 0, load: [] });
  s.called++; s.due = w.tick + SHIP_EVERY19;
}

// 上船：接運點 REACH19 格以內、活著、沒坐在車上、上得了船的玩家單位，照編號，裝到 CAP19 為止；上了船的離開戰場（alive＝false、血不歸零：不算倒下）
function board(w: World, b: Ship19): void {
  const [px, pz] = POINTS19[b.at];
  for (const u of w.units) {
    if (b.load.length >= CAP19) break;
    if (!u.alive || u.side !== SIDE_PLAYER || u.ride || u.towBy || !evacKind19(u.kind)) continue;
    if (Math.max(Math.abs(cellOf(u.x) - px), Math.abs(cellOf(u.z) - pz)) > REACH19) continue;
    u.alive = false; u.order = ORD_IDLE; u.path = []; u.pathIdx = 0; u.target = 0;
    b.load.push(u.id);
  }
}

// 每一步（玩家指令與 eco 之後、單位移動之前；landing1015.ts 的 landingStep 叫）：出敵人、叫船、船靠岸接人退回、敵人想下一步。
// waves＝海岸防守的波表（WAVES15，由 landing1015.ts 傳進來，免得兩個檔互相 import）；回傳敵人的指令，由 step.ts 照玩家指令那樣套用
export function evacStep(w: World, sees: (side: number, x: number, z: number) => boolean, waves: readonly (readonly number[])[]): AiCmd[] {
  const s = w.landing!.evac!;
  if (w.tick >= s.next) { wave(w, waves[Math.min(s.wave, waves.length - 1)], s.wave % 2 === 1); s.wave++; s.next = w.tick + PERIOD19; }
  if (s.called < SHIPS19 && w.tick >= s.due) call(w, s);
  const keep: Ship19[] = [];
  for (const b of s.ships) {
    const u = w.units[b.id - 1];
    if (!u.alive) { s.sunk++; s.drowned += b.load.length; for (const id of b.load) { const p = w.units[id - 1]; p.hp = 0; p.x = u.x; p.z = u.z; } continue; }   // 打沉了：船上的一起沒了（血歸零＝倒下，算損失；位置搬到船沉的地方，不在岸上畫殘骸）
    if (b.t === 0) {
      if (u.order !== ORD_MOVE || u.tx !== b.lx || u.tz !== b.lz) steer(w, u, b.lx, b.lz);   // 玩家的指令動不了小船
      if (u.pathIdx >= u.path.length) b.t = 1;
    }
    if (b.t > 0) {
      if (u.order !== ORD_IDLE || u.path.length) { u.order = ORD_IDLE; u.path = []; u.pathIdx = 0; }
      board(w, b);
      if (++b.t > DOCK19 || b.load.length >= CAP19) { b.t = -1; steer(w, u, b.sx, b.sz); }
    } else if (b.t < 0) {
      if (u.order !== ORD_MOVE || u.tx !== b.sx || u.tz !== b.sz) steer(w, u, b.sx, b.sz);
      if (u.pathIdx >= u.path.length) { u.alive = false; u.order = ORD_IDLE; s.saved += b.load.length; continue; }   // 開出地圖：船上的撤出了（船不算被打掉，同 R1015 退回的駁船）
    }
    keep.push(b);
  }
  s.ships = keep;
  // 敵人：看得到的打最近的；運河內陸那一側的、指揮部還站著就打指揮部；其餘往最近的接運點走。每個人每 THINK19 步想一次，照編號錯開
  const hq = hqAlive(w, SIDE_PLAYER), out: AiCmd[] = [];
  let foes: Unit[] | null = null;
  for (const u of w.units) {
    if (!u.alive || u.side !== SIDE_ENEMY || u.kind === UK_BARGE || (u.id + w.tick) % THINK19) continue;
    const k = UNIT_KINDS[u.kind];
    if (u.order === ORD_ATTACK) { const t = w.units[u.target - 1]; if (t?.alive && !t.ride && sees(SIDE_ENEMY, t.x, t.z) && !shielded17(w, u, t)) continue; }
    foes ??= w.units.filter(t => t.alive && t.side === SIDE_PLAYER && !t.ride);
    let best: Unit | null = null, bd = k.sight + 1;
    for (const t of foes) { if (shielded17(w, u, t)) continue; const d = dist(u.x, u.z, t.x, t.z); if (d < bd && sees(SIDE_ENEMY, t.x, t.z)) { best = t; bd = d; } }
    if (best) { if (u.order !== ORD_ATTACK || u.target !== best.id) out.push({ t: 'attack', side: SIDE_ENEMY, ids: [u.id], target: best.id }); continue; }
    const ux = cellOf(u.x), uz = cellOf(u.z);
    if (hq && inland(w, ux, uz)) { if (u.order !== ORD_FIRE_AT || u.tx !== hq.x || u.tz !== hq.z) out.push({ t: 'fireAt', side: SIDE_ENEMY, ids: [u.id], x: hq.x, z: hq.z }); continue; }
    let gx = POINTS19[0][0], gz = POINTS19[0][1], gd = Infinity;
    for (const [px, pz] of POINTS19) { const d = dist(u.x, u.z, center(px), center(pz)); if (d < gd) { gx = px; gz = pz; gd = d; } }
    if (Math.max(Math.abs(ux - gx), Math.abs(uz - gz)) > REACH19 && !(u.order === ORD_MOVE && u.tx === gx && u.tz === gz)) out.push({ t: 'move', side: SIDE_ENEMY, ids: [u.id], x: gx, z: gz });
  }
  return out;
}

// 勝負（landing1015.ts 的 landingWinner 叫）：16 艘都叫過、海上沒有船了；或玩家地上一個都不剩、指揮部也倒了、海上沒有載著人的船——撤出 GOAL19 個以上玩家勝，不然敵方；還沒結束 −1
export function evacWinner(w: World): number {
  const s = w.landing!.evac!;
  const done = (s.called >= SHIPS19 && !s.ships.length)
    || (!hqAlive(w, SIDE_PLAYER) && !w.units.some(u => u.alive && u.side === SIDE_PLAYER && u.kind !== UK_BARGE) && !s.ships.some(b => b.load.length));
  return !done ? -1 : s.saved >= GOAL19 ? SIDE_PLAYER : SIDE_ENEMY;
}

// 畫面與戰果用：撤出或還在船上的（離開戰場、血沒歸零）不算倒下、不畫殘骸
export const left19 = (u: Unit): boolean => !u.alive && u.hp > 0 && u.side === SIDE_PLAYER;

// 連線檢查（commandCheck.ts）：evac 只能是整數；evac＝1 不跟 drop、stage、carry 一起
export const evacCmdOk19 = (c: Record<string, unknown>): boolean =>
  c.evac === undefined || (Number.isInteger(c.evac) && (c.evac !== 1 || (c.drop === undefined && c.stage === undefined && c.carry === undefined)));

// 存檔（landing1015.ts 的 landOk）：欄位都是範圍內的整數；每艘船指到活著的玩家駁船、船上的每一個指到離開戰場的玩家單位、不重複
export function evac19Ok(raw: unknown, r: Record<string, unknown>, l: Record<string, unknown>): boolean {
  const units = r.units as Record<string, unknown>[], e = raw as Record<string, unknown>;
  const int = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
  if (typeof e !== 'object' || e === null || Array.isArray(e) || e.version !== 1 || l.air !== undefined || l.stage !== undefined || l.carried !== undefined) return false;
  if (!int(e.wave, 0, 0x7fff) || !int(e.next, 0, 0x7fffffff) || !int(e.called, 0, SHIPS19) || !int(e.due, 0, 0x7fffffff) || !['saved', 'sunk', 'drowned'].every(k => int(e[k], 0, units.length)) || !Array.isArray(e.ships)) return false;
  const seen = new Set<number>();
  return (e.ships as unknown[]).every(x => {
    const b = x as Record<string, unknown>;
    if (typeof b !== 'object' || b === null || !int(b.id, 1, units.length) || seen.has(b.id as number) || !int(b.at, 0, POINTS19.length - 1) || !int(b.t, -1, DOCK19 + 1) || !Array.isArray(b.load) || (b.load as unknown[]).length > CAP19) return false;
    const u = units[(b.id as number) - 1];
    if (u.kind !== UK_BARGE || u.side !== SIDE_PLAYER || u.alive !== true) return false;
    const [px, pz] = POINTS19[b.at as number];
    if (b.lx !== px || b.lz !== pz - 1 || !int(b.sx, 0, OFFING19) || b.sz !== OFFING19 - (b.sx as number)) return false;
    seen.add(b.id as number);
    return (b.load as unknown[]).every(id => {
      if (!int(id, 1, units.length) || seen.has(id as number)) return false;
      const p = units[(id as number) - 1];
      seen.add(id as number);
      return p.side === SIDE_PLAYER && p.alive === false && typeof p.hp === 'number' && p.hp > 0 && evacKind19(p.kind as number);
    });
  });
}
