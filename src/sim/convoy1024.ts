// R1024 護送：補給卡車從離雙方指揮部一樣遠的兩個角輪流進場，自己開回玩家的指揮部；送到 GOAL24 台玩家贏，被毀超過 TRUCKS24−GOAL24 台敵方贏。
// 新局送 { t: 'convoy' } 才有（第 0 步、eco 之後；沙盒、喪屍、海岸防守、橋頭、奪點都不套）；沒有 w.convoy 的世界這裡一行都不會走到。
// 卡車用 R092 的卡車（兵種 44：血 40、沒有裝甲、沒有武裝）。整數、決定性、不抽 World.rng。卡面：docs/tasks/R1024-護送.md。
// R1034 伏擊（{ t: 'ambush' }）：同一套規則換一邊——w.convoy.ambush＝1，卡車是敵方的、開回敵方指揮部；送到 GOAL24 台敵方贏，被毀 LOSE24 台玩家贏。卡面：docs/tasks/R1034-伏擊.md。
// R1036 搶運（{ t: 'haul' }，haul1036.ts）：w.convoy 是我方的車隊、w.rival 是敵方的（ambush＝1）；出車、送到、勝負每一支照它自己那一份（side24）算。
import { hqAlive } from './eco.ts';
import { findPath } from './path.ts';
import { blocks, cellIdx, cellOf, center, inGrid, waterAt, wireAt, ORD_IDLE, ORD_MOVE, SIDE_ENEMY, SIDE_PLAYER, SUB, TICK_HZ, UK_TRUCK, UNIT_KINDS, type Unit, type World } from './world.ts';

export const TRUCKS24 = 8;                 // 一共幾台
export const GOAL24 = 5;                   // 送到幾台玩家贏
export const LOSE24 = TRUCKS24 - GOAL24 + 1;   // 被毀幾台敵方贏（剩下的全送到也不夠）
export const FIRST24 = 60 * TICK_HZ;       // 第一台什麼時候進場（開戰 60 秒）
export const EVERY24 = 30 * TICK_HZ;       // 之後每幾步一台
export const REACH24 = 2;                  // 開到指揮部幾格內算送到
export const SUPPLY24 = 30;                // 送到一台玩家 +幾補給
export const ON24 = 0, DONE24 = 1, LOST24 = 2;   // 一台車的狀態：在路上、送到、被毀

export interface Truck24 { id: number; gate: number; st: number }
export interface Convoy24 {
  gates: [number, number][];   // 兩個進場點：[0] 在 (n−1, 0) 那一角旁、[1] 在 (0, n−1) 那一角旁；單數台（第 1、3…台）從 [0]
  goal: [number, number];      // 卡車開往的那一格（玩家指揮部朝中央那一角的外面一格）
  next: number;                // 下一台在第幾步進場（8 台都出了就停在最後一台＋EVERY24，不再用）
  trucks: Truck24[];
  delivered: number;
  lost: number;
  ambush?: number;             // R1034 伏擊：1＝卡車是敵方的（沒有就是護送）
}

// R1034：卡車是哪一方的（伏擊是敵方的，護送是玩家的）
export const own24 = (w: World): number => (w.convoy?.ambush ? SIDE_ENEMY : SIDE_PLAYER);
// R1036：這一支車隊是哪一方的（搶運的 w.rival 有 ambush＝1，是敵方的）
export const side24 = (s: Convoy24): number => (s.ambush ? SIDE_ENEMY : SIDE_PLAYER);

// 從 side 的指揮部旁邊走得到的格（四鄰、不穿房子與水）；同 R1022 的據點
function reachable(w: World, side: number): Uint8Array {
  const out = new Uint8Array(w.n * w.n), hq = hqAlive(w, side);
  if (!hq) return out;
  const open = (x: number, z: number) => inGrid(w, x, z) && !blocks(w, x, z) && !waterAt(w, x, z);
  const q: number[] = [];
  for (let dz = -1; dz <= hq.d; dz++) for (let dx = -1; dx <= hq.w; dx++) {
    const x = hq.x + dx, z = hq.z + dz;
    if (open(x, z) && !out[cellIdx(w, x, z)]) { out[cellIdx(w, x, z)] = 1; q.push(x, z); }
  }
  for (let i = 0; i < q.length; i += 2) {
    const x = q[i], z = q[i + 1];
    for (const [ax, az] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
      if (open(ax, az) && !out[cellIdx(w, ax, az)]) { out[cellIdx(w, ax, az)] = 1; q.push(ax, az); }
    }
  }
  return out;
}

// 從 (x, z) 一圈圈往外找第一個能站的格：圖裡、走得到、沒有鐵絲網。每一圈照 z、x 由小到大
function snap(w: World, reach: Uint8Array, x: number, z: number): [number, number] | null {
  for (let r = 0; r < w.n; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const cx = x + dx, cz = z + dz;
    if (inGrid(w, cx, cz) && reach[cellIdx(w, cx, cz)] && !wireAt(w, cx, cz)) return [cx, cz];
  }
  return null;
}

// 兩個進場點與卡車開往的格。雙方指揮部在對角（玩家右下、敵方左上），另外兩個角離雙方一樣遠。
// R1034 伏擊：照敵方指揮部找（從它走得到；開往它朝中央那一角的外面一格）
export function gates24(w: World, ambush = false): { gates: [number, number][]; goal: [number, number] } | null {
  const n = w.n, side = ambush ? SIDE_ENEMY : SIDE_PLAYER, reach = reachable(w, side), hq = hqAlive(w, side);
  if (!hq) return null;
  const a = snap(w, reach, n - 1, 0), b = snap(w, reach, 0, n - 1), g = ambush ? snap(w, reach, hq.x + hq.w, hq.z + hq.d) : snap(w, reach, hq.x - 1, hq.z - 1);
  if (!a || !b || !g || cellIdx(w, a[0], a[1]) === cellIdx(w, b[0], b[1])) return null;
  return { gates: [a, b], goal: g };
}

export function start24(w: World, ambush = false): void {
  if (w.tick !== 0 || !w.eco || w.sandbox || w.zombies || w.landing || w.bridgehead || w.points || w.convoy) return;
  const at = gates24(w, ambush);
  if (!at) return;
  w.convoy = { gates: at.gates, goal: at.goal, next: FIRST24, trucks: [], delivered: 0, lost: 0, ...(ambush ? { ambush: 1 } : {}) };
}

// 開到指揮部幾格內（照指揮部的佔地算，不是照中心；R1034 伏擊是敵方的指揮部）
export function nearHome24(w: World, u: Unit, side = own24(w)): boolean {   // R1036：搶運的敵方車隊帶 side
  const hq = hqAlive(w, side);
  if (!hq) return false;
  const x = cellOf(u.x), z = cellOf(u.z);
  const dx = Math.max(hq.x - x, 0, x - (hq.x + hq.w - 1)), dz = Math.max(hq.z - z, 0, z - (hq.z + hq.d - 1));
  return Math.max(dx, dz) <= REACH24;
}

export const onRoad24 = (w: World, s = w.convoy): Unit[] => (s?.trucks ?? []).filter(t => t.st === ON24).map(t => w.units[t.id - 1]);

// 出一台：進場點那一格、往指揮部的移動指令（玩家照樣能改它的路、叫它停；R1034 伏擊是敵方的車）
function send(w: World, s: Convoy24): void {
  const gate = s.trucks.length % 2, [x, z] = s.gates[gate], id = w.units.length + 1;
  const u: Unit = { id, side: side24(s), kind: UK_TRUCK, x: center(x), z: center(z), hp: UNIT_KINDS[UK_TRUCK].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: -SUB, aimZ: -SUB };
  w.units.push(u);
  w.events.push({ e: 'spawn', unit: id, x: u.x, z: u.z });
  const p = findPath(w, x, z, s.goal[0], s.goal[1], 0, 0, UK_TRUCK);
  if (p.length) { u.order = ORD_MOVE; u.tx = s.goal[0]; u.tz = s.goal[1]; u.path = p; u.pathIdx = 0; }
  s.trucks.push({ id, gate, st: ON24 });
  s.next += EVERY24;
}

// 送到：車上的人、拖著的砲先放下來（不然 carry92 當成車被打爛、扣跳車的血），車離開戰場（alive＝false、血不歸零：不算倒下）
function deliver(w: World, s: Convoy24, t: Truck24, u: Unit): void {
  for (const r of w.units) if (r.alive && (r.ride === u.id || r.towBy === u.id)) {
    delete r.ride; delete r.towBy; r.x = u.x; r.z = u.z; r.order = ORD_IDLE; r.path = []; r.pathIdx = 0;
  }
  u.alive = false; u.order = ORD_IDLE; u.path = []; u.pathIdx = 0; u.target = 0;
  t.st = DONE24; s.delivered++;
  w.eco!.supply[side24(s)] += SUPPLY24;   // R1034 伏擊：送到的補給歸敵方（R1036 搶運：歸那一支車隊的那一方）
  w.events.push({ e: 'deliver', unit: u.id });
}

// 每一步最後（勝負判定之後，同 R1022）：算送到、被毀，出下一台，定勝負
export function step24(w: World, s = w.convoy): void {   // R1036 搶運：w.rival 再叫一次
  if (!s || !w.eco || w.winner >= 0) return;
  for (const t of s.trucks) {
    if (t.st !== ON24) continue;
    const u = w.units[t.id - 1];
    if (!u.alive) { t.st = LOST24; s.lost++; }
    else if (nearHome24(w, u, side24(s))) deliver(w, s, t, u);
  }
  if (s.delivered >= GOAL24) { w.winner = side24(s); return; }   // R1034 伏擊：送到 5 台敵方贏、被毀 4 台玩家贏
  if (s.lost >= LOSE24) { w.winner = 1 - side24(s); return; }
  if (s.trucks.length < TRUCKS24 && w.tick >= s.next) send(w, s);
}

// 存檔檢查：沒有就照舊；有的話要 eco、不是沙盒喪屍海岸防守、沒有橋頭與據點；車的編號是卡車、送到加被毀對得上；R1034 ambush 只能是 1，車是敵方的
export function ok24(r: Record<string, unknown>): boolean {
  if (r.convoy === undefined) return true;
  if (!r.eco || r.sandbox || r.zombies || r.landing || r.bridgehead || r.points) return false;
  const s = r.convoy as Convoy24, n = r.n as number, units = r.units as Unit[];
  if (!s || typeof s !== 'object' || !Array.isArray(s.trucks) || !Array.isArray(s.gates) || s.gates.length !== 2 || !Array.isArray(units)) return false;
  if (s.ambush !== undefined && s.ambush !== 1) return false;   // R1034
  const side = s.ambush ? SIDE_ENEMY : SIDE_PLAYER;
  const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
  const cell = (c: unknown) => Array.isArray(c) && c.length === 2 && int(c[0], 0, n - 1) && int(c[1], 0, n - 1);
  if (!s.gates.every(cell) || !cell(s.goal) || s.trucks.length > TRUCKS24) return false;
  if (!int(s.next, FIRST24, FIRST24 + TRUCKS24 * EVERY24) || s.next !== FIRST24 + s.trucks.length * EVERY24) return false;
  const ids = new Set<number>();
  for (const [i, t] of s.trucks.entries()) {
    if (!t || typeof t !== 'object' || !int(t.id, 1, units.length) || ids.has(t.id) || t.gate !== i % 2 || ![ON24, DONE24, LOST24].includes(t.st)) return false;
    const u = units[t.id - 1];
    if (!u || u.kind !== UK_TRUCK || u.side !== side || (t.st === ON24 && !u.alive) || (t.st !== ON24 && u.alive)) return false;
    ids.add(t.id);
  }
  return int(s.delivered, 0, GOAL24) && int(s.lost, 0, LOSE24)
    && s.delivered === s.trucks.filter(t => t.st === DONE24).length && s.lost === s.trucks.filter(t => t.st === LOST24).length;
}
