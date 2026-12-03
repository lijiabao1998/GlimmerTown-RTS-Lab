// R1033 警報：突襲多了巡邏、警報與援兵（raid 指令帶 watch＝1 才有；沒有 w.raid.watch 的世界這裡一行都不會走到）。
// 巡邏：相鄰兩門砲之間一組（一班步兵），在兩門砲前面 3 格的巡邏點之間來回，每 LEG33 步換一次方向（照步數算，不記狀態）。
// 警報：敵方看見還活著的突擊隊員，或砲、守衛、巡邏有誰受傷倒下，就拉（只拉一次，記步數與格子）。
// 援兵：警報後 HELP33 步，敵方指揮部佔地外 2 格那一圈（不夠往外 3、4 格）、離玩家指揮部最近的空格多一輛輕坦克、兩班步兵（敵方指揮部倒了不派）。
// 整數、決定性、不抽 World.rng。卡面：docs/tasks/R1033-警報.md
import { hqAlive } from './eco.ts';
import { spotted } from './step.ts';
import { around30 } from './assault1030.ts';
import { GUNS32, byNear32, free32, spawn32, type Post32, type Raid32 } from './raid1032.ts';
import { SIDE_ENEMY, SIDE_PLAYER, TICK_HZ, UK_INFANTRY, UK_LIGHT, UNIT_KINDS, cellOf, type Unit, type World } from './world.ts';

export const WAY33 = 3;                       // 巡邏點離砲幾格（八方向）
export const LEG33 = 20 * TICK_HZ;            // 巡邏每 20 秒換一次方向
export const HELP33 = 60 * TICK_HZ;           // 警報後幾步派援兵
export const HELP_KINDS33: readonly number[] = [UK_LIGHT, UK_INFANTRY, UK_INFANTRY];
export const HELP_R33 = 2;                    // 援兵擺在敵方指揮部佔地外幾格那一圈
export const PATROL33 = UK_INFANTRY;

export interface Patrol33 extends Post32 { a: [number, number]; b: [number, number] }   // 兩個巡邏點（出發在 a）
export interface Watch33 {
  at: number;            // 第幾步拉的警報（還沒拉＝-1）
  ax: number; az: number;   // 警報那一格（還沒拉＝-1）
  patrols: Patrol33[];
  help: Post32[];        // 援兵（還沒來＝空）
}

const cheb = (x: number, z: number, p: { x: number; z: number }): number => Math.max(Math.abs(x - p.x), Math.abs(z - p.z));

// 巡邏點：離那門砲 WAY33 格那一圈的空格，離玩家指揮部最近的那一格
function way(w: World, gun: Post32, home: Parameters<typeof byNear32>[0]): [number, number] | null {
  const cells: [number, number][] = [];
  for (let dz = -WAY33; dz <= WAY33; dz++) for (let dx = -WAY33; dx <= WAY33; dx++) if (cheb(gun.x + dx, gun.z + dz, gun) === WAY33) cells.push([gun.x + dx, gun.z + dz]);
  cells.sort(byNear32(home));
  return cells.find(([x, z]) => free32(w, x, z)) ?? null;
}

// start32 之後叫（同一個 raid 指令）
export function start33(w: World): void {
  const s = w.raid;
  if (!s || s.watch || w.tick !== 0) return;
  const hq = hqAlive(w, SIDE_PLAYER);
  if (!hq) return;
  const points = s.guns.map(g => way(w, g, hq)), patrols: Patrol33[] = [];
  for (let i = 0; i + 1 < s.guns.length; i++) {
    const a = points[i], b = points[i + 1];
    if (a && b && free32(w, a[0], a[1])) patrols.push({ ...spawn32(w, SIDE_ENEMY, PATROL33, a[0], a[1]), a: [a[0], a[1]], b: [b[0], b[1]] });   // 各自一份（相鄰兩組共用的那個點不共用陣列）
  }
  s.watch = { at: -1, ax: -1, az: -1, patrols, help: [] };
}

// 巡邏這一段要往哪一點（照步數）
export const leg33 = (w: World, p: Patrol33): [number, number] => (Math.floor(w.tick / LEG33) % 2 ? p.b : p.a);

const alive = (w: World, p: Post32) => { const u = w.units[p.id - 1]; return u && u.alive ? u : null; };
const hurt = (w: World, p: Post32): boolean => { const u = w.units[p.id - 1]; return !!u && (!u.alive || u.hp < UNIT_KINDS[u.kind].hp); };

// 每一步（step32 之前）：還沒拉就查警報；拉了之後第 HELP33 步派援兵
export function step33(w: World): void {
  const s = w.raid, v = s?.watch;
  if (!s || !v || w.winner >= 0) return;
  if (v.at < 0) {
    const seen = s.team.map(p => alive(w, p)).find(u => u && !u.ride && spotted(w, SIDE_ENEMY, u.x, u.z));
    const hit = seen ? null : [...s.guns, ...s.guards, ...v.patrols].find(p => hurt(w, p));
    const where = seen ?? (hit ? w.units[hit.id - 1] : null);
    if (where) { v.at = w.tick; v.ax = cellOf(where.x); v.az = cellOf(where.z); }
  }
  if (v.at >= 0 && w.tick === v.at + HELP33) {   // 只在那一步派（那時敵方指揮部倒了就不派）
    const foe = hqAlive(w, SIDE_ENEMY), hq = hqAlive(w, SIDE_PLAYER);
    if (!foe || !hq) return;
    const cells = [HELP_R33, HELP_R33 + 1, HELP_R33 + 2].flatMap(r => around30(foe, r).sort(byNear32(hq)));   // 那一圈不夠（指揮部在角落）往外 1、2 格
    for (const kind of HELP_KINDS33) {
      const c = cells.find(([x, z]) => free32(w, x, z));
      if (c) v.help.push(spawn32(w, SIDE_ENEMY, kind, c[0], c[1]));
    }
  }
}

// 存檔檢查（worldCodec 在 ok32 之後叫）：沒有就照舊；警報步數在時限內、拉了才有那一格與援兵；巡邏是敵方步兵、兩個巡邏點在圖裡；援兵最多三個、種類對；誰都不在兩張清單上
export function ok33(r: Record<string, unknown>): boolean {
  const s = r.raid as Raid32 | undefined;
  if (!s || typeof s !== 'object' || s.watch === undefined) return true;
  const v = s.watch, n = r.n as number, units = r.units as Unit[];
  if (!v || typeof v !== 'object' || !Array.isArray(v.patrols) || !Array.isArray(v.help) || !Array.isArray(units)) return false;
  const int = (x: unknown, lo: number, hi: number) => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
  if (!int(v.at, -1, s.until - 1) || v.patrols.length > GUNS32 - 1 || v.help.length > HELP_KINDS33.length) return false;
  if (v.at < 0 ? v.ax !== -1 || v.az !== -1 || v.help.length > 0 : !int(v.ax, 0, n - 1) || !int(v.az, 0, n - 1)) return false;
  const ids = new Set([...s.team, ...s.guns, ...s.guards].map(p => p.id));
  const cell = (c: unknown): boolean => Array.isArray(c) && c.length === 2 && int(c[0], 0, n - 1) && int(c[1], 0, n - 1);
  const one = (p: Post32, kinds: readonly number[]): boolean => {
    if (!p || typeof p !== 'object' || !int(p.id, 1, units.length) || ids.has(p.id) || !int(p.x, 0, n - 1) || !int(p.z, 0, n - 1)) return false;
    const u = units[p.id - 1];
    if (!u || u.side !== SIDE_ENEMY || !kinds.includes(u.kind)) return false;
    ids.add(p.id);
    return true;
  };
  return v.patrols.every(p => one(p, [PATROL33]) && cell(p.a) && cell(p.b)) && v.help.every(p => one(p, HELP_KINDS33));
}
