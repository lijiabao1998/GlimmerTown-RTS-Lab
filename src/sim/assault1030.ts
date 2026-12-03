// R1030 攻堅：敵方指揮部外面一圈戰壕（8 格）、一圈鐵絲網（11 格）、一圈雷（13 格），戰壕裡最多 7 個守軍、4 格那一圈一門迫擊砲；
// 守方補給減半；20 分鐘內打掉敵方指揮部玩家贏，時間到敵方贏。
// 新局送 { t: 'assault' } 才有（第 0 步、eco 之後；沙盒、喪屍、海岸防守、橋頭、奪點、護送都不套）；沒有 w.assault 的世界這裡一行都不會走到。
// 工事都用原本的：R118 戰壕、R121 鐵絲網、R1009 雷（eco 帶 mine 才擺）、R1007 沙包（eco 帶 bag 才擺）。整數、決定性、不抽 World.rng。
// 卡面：docs/tasks/R1030-攻堅.md
// R1031 堅守（docs/tasks/R1031-堅守.md）：送 { t: 'hold' } 時同一套陣地圍著玩家的指揮部擺、守軍是玩家的（w.assault.hold＝1）；
// 守方（def30）補給減半；15 分鐘到玩家的指揮部還在玩家贏。沒有 hold 的 w.assault 照 R1030 逐位不變。
import { hqAlive } from './eco.ts';
import { buildKind, wallKeepsOpenCells } from './build.ts';
import { trenchAt, trenchCells } from './trenches.ts';
import { BAG1007, bagAt1007 } from './sandbag1007.ts';
import { MAX1009, mineAt1009 } from './mines1009.ts';
import { clearVegetation } from './vegetation.ts';
import {
  BK_SANDBAG, BK_WIRE, ORD_IDLE, SIDE_ENEMY, SIDE_PLAYER, SUB, TER_MUD, TER_ROAD, TICK_HZ, UK_ATGUN, UK_INFANTRY, UK_MG, UK_MORTAR, UNIT_KINDS,
  bldMaxHp, blocks, cellIdx, cellOf, center, inGrid, wireAt, type Building, type TrenchSegment, type Unit, type World,
} from './world.ts';

export const TIME30 = 20 * 60 * TICK_HZ;   // 時限：20 分鐘（24,000 步）
export const TIME31 = 15 * 60 * TICK_HZ;   // R1031 堅守的時限：15 分鐘（18,000 步）
export const TRENCH30 = 8;                 // 戰壕那一圈離指揮部佔地幾格（八方向）
export const WIRE30 = 11;                  // 鐵絲網那一圈
export const MINE30 = 13;                 // 雷那一圈（R1009：離指揮部要超過 5 格）
export const MORTAR30 = 4;                 // 迫擊砲那一圈
export const GAP30 = 6;                    // 鐵絲網每幾格空一格
export const AP30 = 3;                     // 不是路的格，每幾格擺一格反人員雷
export const SPACE30 = 3;                  // 崗位彼此至少隔幾格（八方向）
export const TRENCH_KIND30 = 0;            // R118 的一般戰壕（兩格一段、掩護 75）
export const HALF30 = 2;                   // 守方補給：每幾次進帳才算一次
// 戰壕裡的守軍：照離玩家指揮部由近到遠輪流挑崗位；最後再加一門迫擊砲在 MORTAR30（4）格那一圈
export const GUARDS30: readonly number[] = [UK_MG, UK_ATGUN, UK_INFANTRY, UK_MG, UK_INFANTRY, UK_INFANTRY, UK_INFANTRY];
export const ALL30 = GUARDS30.length + 1;  // 守軍一共幾個（8）
export const AT_MINE30 = 1, AP_MINE30 = 2;

export interface Guard30 { id: number; x: number; z: number }   // 守軍的編號與崗位那一格
export interface Assault30 {
  until: number;      // 到第幾步還沒打掉指揮部就是敵方贏
  guards: Guard30[];  // 開局放的守軍（死了也留著，狀態列數活著的）
  mines: number;      // 開局擺了幾格雷（戰報寫還剩幾格）
  hold?: 1;           // R1031 堅守：守的是玩家（沒有＝R1030 攻堅，守的是敵方）
}

// 守方：攻堅是敵方、堅守是玩家
export const def30 = (w: World): number => (w.assault?.hold ? SIDE_PLAYER : SIDE_ENEMY);

// 離指揮部佔地的八方向距離
export function ring30(hq: Building, x: number, z: number): number {
  return Math.max(Math.max(hq.x - x, 0, x - (hq.x + hq.w - 1)), Math.max(hq.z - z, 0, z - (hq.z + hq.d - 1)));
}

// 那一圈的格（含圖外的），照一圈走：上邊左到右、右邊上到下、下邊右到左、左邊下到上（每一格只出現一次）
export function around30(hq: Building, r: number): [number, number][] {
  const x0 = hq.x - r, z0 = hq.z - r, x1 = hq.x + hq.w - 1 + r, z1 = hq.z + hq.d - 1 + r, out: [number, number][] = [];
  for (let x = x0; x <= x1; x++) out.push([x, z0]);
  for (let z = z0 + 1; z <= z1; z++) out.push([x1, z]);
  for (let x = x1 - 1; x >= x0; x--) out.push([x, z1]);
  for (let z = z1 - 1; z > z0; z--) out.push([x0, z]);
  return out;
}

const unitOn = (w: World, x: number, z: number): boolean => w.units.some(u => u.alive && !u.ride && !u.towBy && cellOf(u.x) === x && cellOf(u.z) === z);
// 能擺東西的空地：圖裡、不是路與泥（水）、沒有房子、戰壕、鐵絲網、沙包、雷、站著的人
function open(w: World, x: number, z: number, road = false): boolean {
  if (!inGrid(w, x, z)) return false;
  const t = w.ter[cellIdx(w, x, z)];
  if (t === TER_MUD || (!road && t === TER_ROAD) || blocks(w, x, z) || trenchAt(w, x, z) || wireAt(w, x, z)) return false;
  return !bagAt1007(w, x, z) && !(w.mines?.cells.some(m => m.x === x && m.z === z)) && !unitOn(w, x, z);
}

// 戰壕：那一圈的四條直邊（上下兩邊橫的、左右兩邊直的，角上那一格算橫的）各從頭走到尾，相鄰兩格都能擺就擺一段、跳過這兩格，不然往下一格
function trenches(w: World, hq: Building, def: number): void {
  const r = TRENCH30, x0 = hq.x - r, z0 = hq.z - r, x1 = hq.x + hq.w - 1 + r, z1 = hq.z + hq.d - 1 + r;
  const edges: [number, number, number, number, number][] = [[x0, z0, 1, 0, x1 - x0 + 1], [x0, z1, 1, 0, x1 - x0 + 1], [x0, z0 + 1, 0, 1, z1 - z0 - 1], [x1, z0 + 1, 0, 1, z1 - z0 - 1]];
  for (const [ax, az, dx, dz, len] of edges) for (let i = 0; i + 1 < len; i++) {
    const s: TrenchSegment = { side: def, kind: TRENCH_KIND30, x: ax + dx * i, z: az + dz * i, rot: dz };
    const cells = trenchCells(s);
    if (!cells.every(([x, z]) => open(w, x, z))) continue;
    (w.trenches ??= { version: 1, segments: [] }).segments.push(s);
    for (const [x, z] of cells) clearVegetation(w, x, z, 1, 1);
    i++;
  }
  w.events.push({ e: 'trench' });
}

// 鐵絲網：那一圈一格一格擺；路不擺、每 GAP30 格空一格、把空地切開的不擺（同建造的檢查）
function wires(w: World, hq: Building, def: number): void {
  const k = buildKind(BK_WIRE)!, maxHp = bldMaxHp(BK_WIRE, 1, 1, k.floors);
  around30(hq, WIRE30).forEach(([x, z], i) => {
    if (i % GAP30 === GAP30 - 1 || !open(w, x, z) || !wallKeepsOpenCells(w, x, z, 1, 1, true)) return;
    const list = (w.wires ??= { version: 1, segments: [] }).segments;
    list.push({ id: list.length + 1, kind: BK_WIRE, x, z, w: 1, d: 1, floors: k.floors, hp: maxHp, maxHp, builtBy: def });
    clearVegetation(w, x, z, 1, 1);
  });
  w.events.push({ e: 'wire' });
}

// 雷（eco 帶 mine 才有）：那一圈的路擺反戰車雷，不是路的每 AP30 格擺一格反人員雷；反戰車雷先擺，最多 MAX1009 格；攻方不知道
function mines(w: World, hq: Building, def: number): number {
  if (w.eco?.mine !== 1) return 0;
  const ring = around30(hq, MINE30), road = (x: number, z: number) => w.ter[cellIdx(w, x, z)] === TER_ROAD;
  const at = ring.filter(([x, z]) => open(w, x, z, true) && road(x, z));
  const ap = ring.filter(([x, z], i) => i % AP30 === 0 && open(w, x, z));
  const list = (w.mines ??= { version: 1, cells: [] }).cells;
  let n = 0;
  for (const [kind, cells] of [[AT_MINE30, at], [AP_MINE30, ap]] as const) for (const [x, z] of cells) {
    if (list.filter(m => m.side === def).length >= MAX1009 || mineAt1009(w, def, x, z)) continue;
    list.push({ side: def, kind, x, z, left: 0, seen: 0 });
    n++;
  }
  return n;
}

// 崗位：候選格照離攻方指揮部（中心）由近到遠、平手照 z、x；跟挑好的都隔 SPACE30 格以上
function pick(cands: [number, number][], from: [number, number], taken: [number, number][]): [number, number] | null {
  const d2 = ([x, z]: [number, number]) => (x - from[0]) * (x - from[0]) + (z - from[1]) * (z - from[1]);
  const sorted = cands.slice().sort((a, b) => d2(a) - d2(b) || a[1] - b[1] || a[0] - b[0]);
  return sorted.find(c => taken.every(t => Math.max(Math.abs(t[0] - c[0]), Math.abs(t[1] - c[1])) >= SPACE30)) ?? null;
}

function guard(w: World, kind: number, [x, z]: [number, number], def: number): Guard30 {
  const id = w.units.length + 1;
  const u: Unit = { id, side: def, kind, x: center(x), z: center(z), hp: UNIT_KINDS[kind].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB };
  w.units.push(u);
  w.events.push({ e: 'spawn', unit: id, x: u.x, z: u.z });
  return { id, x, z };
}

// 守軍：戰壕的格裡挑 7 個崗位；機槍的那一格（eco 帶 bag 時）拿掉那一段戰壕、擺一包蓋好的沙包；迫擊砲在 MORTAR30（4）格那一圈
function guards(w: World, hq: Building, home: Building, def: number): Guard30[] {
  const from: [number, number] = [home.x, home.z], taken: [number, number][] = [], out: Guard30[] = [];
  const cells = (w.trenches?.segments ?? []).filter(s => s.side === def).flatMap(s => trenchCells(s)).filter(([x, z]) => ring30(hq, x, z) === TRENCH30 && !unitOn(w, x, z));
  for (const kind of GUARDS30) {
    const c = pick(cells, from, taken);
    if (!c) continue;
    taken.push(c);
    if (kind === UK_MG && w.eco?.bag === 1) {
      const segs = w.trenches!.segments, s = trenchAt(w, c[0], c[1])!;
      segs.splice(segs.indexOf(s), 1);
      const list = (w.bags ??= { version: 1, segments: [] }).segments;
      list.push({ id: list.length + 1, kind: BK_SANDBAG, x: c[0], z: c[1], w: 1, d: 1, floors: 1, hp: BAG1007.hp, maxHp: BAG1007.hp, builtBy: def, left: 0 });
    }
    out.push(guard(w, kind, c, def));
  }
  const back = around30(hq, MORTAR30).filter(([x, z]) => open(w, x, z, true)), m = pick(back, from, []);
  if (m) out.push(guard(w, UK_MORTAR, m, def));
  return out;
}

// hold＝R1031 堅守：陣地圍著玩家的指揮部（hq 是守方的、home 是攻方的）
export function start30(w: World, hold = false): void {
  if (w.tick !== 0 || !w.eco || w.sandbox || w.zombies || w.landing || w.bridgehead || w.points || w.convoy || w.assault) return;
  const def = hold ? SIDE_PLAYER : SIDE_ENEMY, hq = hqAlive(w, def), home = hqAlive(w, 1 - def);
  if (!hq || !home) return;
  trenches(w, hq, def);
  wires(w, hq, def);
  const laid = mines(w, hq, def);
  w.assault = { until: hold ? TIME31 : TIME30, guards: guards(w, hq, home, def), mines: laid, ...(hold ? { hold: 1 as const } : {}) };
}

// 守方補給減半：這一步有進帳、又是單數次的那一次，就收回來（eco.ts 進帳那一行之後叫；先加後減，補給不會變負）
export const half30 = (w: World, side: number, per: number): number => (side === def30(w) && w.tick % per === 0 && Math.floor(w.tick / per) % HALF30 !== 0 ? 1 : 0);

// 還活著的守軍、還在的雷（狀態列與戰報）
export const left30 = (w: World): number => w.assault?.guards.filter(g => w.units[g.id - 1]?.alive).length ?? 0;
export const minesLeft30 = (w: World): number => w.mines?.cells.filter(m => m.side === def30(w)).length ?? 0;

// 每一步最後（勝負判定之後，同 R1024）：時間到、守方的指揮部還在，守方贏（攻堅是敵方、堅守是玩家）
export function step30(w: World): void {
  const s = w.assault;
  if (!s || w.winner >= 0) return;
  if (w.tick + 1 >= s.until) w.winner = s.hold ? SIDE_PLAYER : SIDE_ENEMY;
}

// 存檔檢查：沒有就照舊；有的話要 eco、不跟沙盒喪屍海岸防守橋頭據點護送一起；時限對、守軍不超過 8 個、是敵方的那幾種、崗位在圖裡
export function ok30(r: Record<string, unknown>): boolean {
  if (r.assault === undefined) return true;
  if (!r.eco || r.sandbox || r.zombies || r.landing || r.bridgehead || r.points || r.convoy) return false;
  const s = r.assault as Assault30, n = r.n as number, units = r.units as Unit[];
  if (!s || typeof s !== 'object' || !Array.isArray(s.guards) || !Array.isArray(units)) return false;
  const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
  if (s.hold !== undefined && s.hold !== 1) return false;   // R1031
  if (s.until !== (s.hold ? TIME31 : TIME30) || s.guards.length > ALL30 || !int(s.mines, 0, MAX1009)) return false;
  const ids = new Set<number>(), kinds = [...GUARDS30, UK_MORTAR];
  for (const g of s.guards) {
    if (!g || typeof g !== 'object' || !int(g.id, 1, units.length) || ids.has(g.id) || !int(g.x, 0, n - 1) || !int(g.z, 0, n - 1)) return false;
    const u = units[g.id - 1];
    if (!u || u.side !== (s.hold ? SIDE_PLAYER : SIDE_ENEMY) || !kinds.includes(u.kind)) return false;
    ids.add(g.id);
  }
  return true;
}
