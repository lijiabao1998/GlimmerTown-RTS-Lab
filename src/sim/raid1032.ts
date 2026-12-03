// R1032 突襲：雙方補給歸零、整局不能造兵；玩家指揮部旁邊一支 6 個人的突擊隊，敵方指揮部前面 3 門榴彈砲、每門 2 個守衛。
// 開局雙方原本的兵都拿掉（同海岸防守：留下不畫、不當目標的空槽）。
// 砲全打掉、活著的突擊隊全回到玩家指揮部外 4 格以內玩家贏；突擊隊全倒、玩家指揮部倒了或 15 分鐘到敵方贏；敵方指揮部倒了不算（step.ts 的 checkWinner 不看突襲的局）。
// 新局送 { t: 'raid' } 才有（第 0 步、eco 之後；沙盒、喪屍、海岸防守、橋頭、奪點、護送、攻堅、堅守都不套）；沒有 w.raid 的世界這裡一行都不會走到。
// 整數、決定性、不抽 World.rng。卡面：docs/tasks/R1032-突襲.md
import { hqAlive } from './eco.ts';
import { trenchAt } from './trenches.ts';
import { bagAt1007 } from './sandbag1007.ts';
import { around30, ring30 } from './assault1030.ts';
import type { Watch33 } from './watch1033.ts';   // R1033 警報（只用型別）
import {
  ORD_IDLE, SIDE_ENEMY, SIDE_PLAYER, SUB, TER_MUD, TER_ROAD, TICK_HZ, UK_ENGINEER, UK_HOWITZER, UK_INFANTRY, UK_MG, UK_SNIPER, UNIT_KINDS,
  blocks, cellIdx, cellOf, center, inGrid, wireAt, type Building, type Unit, type World,
} from './world.ts';

export const TIME32 = 15 * 60 * TICK_HZ;   // 時限：15 分鐘（18,000 步）
export const TEAM32: readonly number[] = [UK_INFANTRY, UK_INFANTRY, UK_INFANTRY, UK_MG, UK_SNIPER, UK_ENGINEER];   // 突擊隊（照這個順序挑位置）
export const START32 = 2;                  // 突擊隊擺在玩家指揮部佔地外幾格那一圈
export const GUNS32 = 3;                   // 砲最多幾門
export const NEAR32 = 6, FAR32 = 10;       // 砲擺在敵方指揮部佔地外幾格到幾格
export const SPACE32 = 6;                  // 砲彼此至少隔幾格（八方向）
export const GUARD32: readonly number[] = [UK_MG, UK_INFANTRY];   // 每門砲旁邊的守衛
export const GUARD_R32 = 2;                // 守衛離砲幾格以內
export const HOME32 = 4;                   // 撤回：玩家指揮部佔地外幾格以內算回來了

export interface Post32 { id: number; x: number; z: number }   // 單位的編號與出發（崗位）那一格
export interface Guard32 extends Post32 { gun: number }        // gun＝守哪一門砲（guns 的索引）
export interface Raid32 {
  until: number;      // 到第幾步還沒成功就是敵方贏
  team: Post32[];     // 突擊隊（死了也留著）
  guns: Post32[];     // 目標：敵方的砲（打掉了也留著，畫面畫灰圈）
  guards: Guard32[];  // 砲旁邊的守衛
  watch?: Watch33;    // R1033 警報：巡邏、警報、援兵（raid 指令帶 watch＝1 才有）
}

const unitOn = (w: World, x: number, z: number): boolean => w.units.some(u => u.alive && !u.ride && !u.towBy && cellOf(u.x) === x && cellOf(u.z) === z);
// 能放人的空地：圖裡、不是路與泥（水）、沒有房子、戰壕、鐵絲網、沙包、雷、站著的人
function free(w: World, x: number, z: number): boolean {
  if (!inGrid(w, x, z)) return false;
  const t = w.ter[cellIdx(w, x, z)];
  if (t === TER_MUD || t === TER_ROAD || blocks(w, x, z) || trenchAt(w, x, z) || wireAt(w, x, z) || bagAt1007(w, x, z)) return false;
  return !(w.mines?.cells.some(m => m.x === x && m.z === z)) && !unitOn(w, x, z);
}

// 照離 from 由近到遠、平手照 z、x
const byNear = (from: Building) => (a: [number, number], b: [number, number]): number => {
  const d = ([x, z]: [number, number]) => (x - from.x) * (x - from.x) + (z - from.z) * (z - from.z);
  return d(a) - d(b) || a[1] - b[1] || a[0] - b[0];
};
const cheb = (a: [number, number], b: { x: number; z: number }): number => Math.max(Math.abs(a[0] - b.x), Math.abs(a[1] - b.z));

function spawn(w: World, side: number, kind: number, x: number, z: number): Post32 {
  const id = w.units.length + 1;
  const u: Unit = { id, side, kind, x: center(x), z: center(z), hp: UNIT_KINDS[kind].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB };
  w.units.push(u);
  w.events.push({ e: 'spawn', unit: id, x: u.x, z: u.z });
  return { id, x, z };
}

// 突擊隊：玩家指揮部外 START32 格那一圈，照離敵方指揮部由近到遠挑空格
function team(w: World, hq: Building, foe: Building): Post32[] {
  const cells = around30(hq, START32).sort(byNear(foe)), out: Post32[] = [];
  for (const kind of TEAM32) {
    const c = cells.find(([x, z]) => free(w, x, z));
    if (c) out.push(spawn(w, SIDE_PLAYER, kind, c[0], c[1]));
  }
  return out;
}

// 砲：敵方指揮部外 NEAR32–FAR32 格的空格，照離玩家指揮部由近到遠、彼此隔 SPACE32 格以上
function guns(w: World, foe: Building, home: Building): Post32[] {
  const cells: [number, number][] = [], out: Post32[] = [];
  for (let r = NEAR32; r <= FAR32; r++) for (const c of around30(foe, r)) if (free(w, c[0], c[1])) cells.push(c);
  cells.sort(byNear(home));
  for (const c of cells) {
    if (out.length >= GUNS32) break;
    if (out.every(g => cheb(c, g) >= SPACE32) && free(w, c[0], c[1])) out.push(spawn(w, SIDE_ENEMY, UK_HOWITZER, c[0], c[1]));
  }
  return out;
}

// 守衛：每門砲 GUARD_R32 格以內的空格，照離玩家指揮部由近到遠
function guards(w: World, list: Post32[], home: Building): Guard32[] {
  const out: Guard32[] = [];
  list.forEach((g, gun) => {
    const cells: [number, number][] = [];
    for (let dz = -GUARD_R32; dz <= GUARD_R32; dz++) for (let dx = -GUARD_R32; dx <= GUARD_R32; dx++) if (dx || dz) cells.push([g.x + dx, g.z + dz]);
    cells.sort(byNear(home));
    for (const kind of GUARD32) {
      const c = cells.find(([x, z]) => free(w, x, z));
      if (c) out.push({ ...spawn(w, SIDE_ENEMY, kind, c[0], c[1]), gun });
    }
  });
  return out;
}

export function start32(w: World): void {
  if (w.tick !== 0 || !w.eco || w.sandbox || w.zombies || w.landing || w.bridgehead || w.points || w.convoy || w.assault || w.raid) return;
  const hq = hqAlive(w, SIDE_PLAYER), foe = hqAlive(w, SIDE_ENEMY);
  if (!hq || !foe) return;
  const g = guns(w, foe, hq);
  if (!g.length) return;
  for (const u of w.units) if (u.alive && !g.some(p => p.id === u.id)) { u.alive = false; u.hp = 0; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; }   // 開局原本的兵拿掉（砲是剛放的）
  const e = w.eco;
  e.supply = [0, 0]; e.queue = [[], []]; e.prog = [0, 0];
  w.raid = { until: TIME32, team: team(w, hq, foe), guns: g, guards: guards(w, g, hq) };
}

// 補給歸零（eco.ts 每一步進帳之後叫）
export const broke32 = (w: World, side: number): void => { if (w.raid) w.eco!.supply[side] = 0; };

const live = (w: World, list: Post32[]): Unit[] => list.map(p => w.units[p.id - 1]).filter(u => u && u.alive);
export const gunsLeft32 = (w: World): number => (w.raid ? live(w, w.raid.guns).length : 0);
export const teamLeft32 = (w: World): number => (w.raid ? live(w, w.raid.team).length : 0);
// 活著的突擊隊有幾個已經回到玩家指揮部外 HOME32 格以內
export function home32(w: World): number {
  const hq = hqAlive(w, SIDE_PLAYER);
  return w.raid && hq ? live(w, w.raid.team).filter(u => !u.ride && ring30(hq, cellOf(u.x), cellOf(u.z)) <= HOME32).length : 0;
}

// 每一步最後（同 R1030）：突擊隊全倒、玩家指揮部倒了敵方贏；砲打完、活著的全回來玩家贏；時間到敵方贏
export function step32(w: World): void {
  const s = w.raid;
  if (!s || w.winner >= 0) return;
  const left = teamLeft32(w);
  if (!left || !hqAlive(w, SIDE_PLAYER)) { w.winner = SIDE_ENEMY; return; }
  if (!gunsLeft32(w) && home32(w) === left) { w.winner = SIDE_PLAYER; return; }
  if (w.tick + 1 >= s.until) w.winner = SIDE_ENEMY;
}

// 存檔檢查：沒有就照舊；有的話要 eco、不跟別的模式一起；時限對、隊伍與砲與守衛的數量、陣營、種類對、位置在圖裡
export function ok32(r: Record<string, unknown>): boolean {
  if (r.raid === undefined) return true;
  if (!r.eco || r.sandbox || r.zombies || r.landing || r.bridgehead || r.points || r.convoy || r.assault) return false;
  const s = r.raid as Raid32, n = r.n as number, units = r.units as Unit[];
  if (!s || typeof s !== 'object' || !Array.isArray(s.team) || !Array.isArray(s.guns) || !Array.isArray(s.guards) || !Array.isArray(units)) return false;
  if (s.until !== TIME32 || s.team.length > TEAM32.length || !s.guns.length || s.guns.length > GUNS32 || s.guards.length > GUNS32 * GUARD32.length) return false;
  const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
  const ids = new Set<number>();
  const one = (p: Post32, side: number, kinds: readonly number[]): boolean => {
    if (!p || typeof p !== 'object' || !int(p.id, 1, units.length) || ids.has(p.id) || !int(p.x, 0, n - 1) || !int(p.z, 0, n - 1)) return false;
    const u = units[p.id - 1];
    if (!u || u.side !== side || !kinds.includes(u.kind)) return false;
    ids.add(p.id);
    return true;
  };
  return s.team.every(p => one(p, SIDE_PLAYER, TEAM32)) && s.guns.every(p => one(p, SIDE_ENEMY, [UK_HOWITZER]))
    && s.guards.every(p => one(p, SIDE_ENEMY, GUARD32) && int(p.gun, 0, s.guns.length - 1));
}

// R1033 警報借用的放人規則（同一套空地、遠近、出生）
export { free as free32, byNear as byNear32, spawn as spawn32 };
