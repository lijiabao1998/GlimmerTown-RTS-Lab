// R1022 奪點戰：地圖上三個據點，佔得多的一方每 2 秒扣對方「據點數的差」點，扣到 0 的一方輸。
// 新局送 { t: 'points' } 才有（第 0 步、eco 之後；沙盒、喪屍、海岸防守、已經有橋頭的不套）；沒有 w.points 的世界這裡一行都不會走到。
// 佔法照 R149 的橋頭據點（bridgehead.ts）：圈裡只有一方 5 秒就是那一方的、兩方都在停住、沒人歸零；自己的據點有自己的人每 10 秒 +1 補給。
// 整數、決定性、不抽 World.rng。卡面：docs/tasks/R1022-奪點戰.md。
import { CAPTURE_RADIUS, CAPTURE_TICKS, SUPPLY_TICKS } from './bridgehead.ts';
import { hqAlive } from './eco.ts';
import { blocks, cellIdx, center, inGrid, SUB, TICK_HZ, waterAt, wireAt, type World } from './world.ts';

export const POINTS22 = 3;                 // 據點幾個
export const SCORE22 = 500;                // 雙方開局各幾點
export const DRAIN22 = 2 * TICK_HZ;        // 幾步扣一次
export const R22 = CAPTURE_RADIUS * SUB;   // 圈的半徑（跟橋頭一樣 4 格）
const R2 = R22 * R22;

export interface Point22 {
  x: number; z: number;   // 據點那一格
  owner: number;          // -1 中立，0、1 為陣營
  claimant: number;       // 正在佔的一方（-1 沒有）；兩方都在圈裡時保留
  progress: number;       // 佔了幾步（到 CAPTURE_TICKS 換手）
  supplyTicks: number;    // 現任守方駐守、還沒結算的步數
}
export interface Points22 {
  pts: Point22[];
  score: number[];        // 雙方剩幾點
  clock: number;          // 離下一次扣點走了幾步
  caps: number[];         // 雙方各佔下過幾次（戰報用）
}

// 從 (x, z) 一圈圈往外找第一個能站的格：圖裡、不是水、沒有房子、沒有鐵絲網、從玩家的指揮部走得到。每一圈照 z、x 由小到大
function snap(w: World, reach: Uint8Array, x: number, z: number): [number, number] | null {
  for (let r = 0; r < w.n; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const cx = x + dx, cz = z + dz;
    if (inGrid(w, cx, cz) && reach[cellIdx(w, cx, cz)] && !wireAt(w, cx, cz)) return [cx, cz];
  }
  return null;
}

// 從玩家指揮部旁邊走得到的格（四鄰、不穿房子與水）
function reachable(w: World): Uint8Array {
  const out = new Uint8Array(w.n * w.n), hq = hqAlive(w, 0);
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

// 三個據點：雙方指揮部在對角（玩家右下、敵方左上），據點放在另一條對角線上——正中間一個、離中間四分之一張圖兩個，離雙方一樣遠。
// 三個各自找；對稱的海斯三個剛好照鏡像對稱（守衛驗；本來寫了「第三個照第一個鏡像」，量出來跟各自找的一樣，拿掉）
export function spots22(w: World): [number, number][] | null {
  const n = w.n, q = n >> 2, h = (n - 1) >> 1, reach = reachable(w);
  const a = snap(w, reach, q, n - 1 - q), b = snap(w, reach, h, n - 1 - h), c = snap(w, reach, n - 1 - q, q);
  if (!a || !b || !c) return null;
  const out = [a, b, c];
  return new Set(out.map(([x, z]) => cellIdx(w, x, z))).size === POINTS22 ? out : null;
}

export function start22(w: World): void {
  if (w.tick !== 0 || !w.eco || w.sandbox || w.zombies || w.landing || w.bridgehead || w.points) return;
  const at = spots22(w);
  if (!at) return;
  w.points = { pts: at.map(([x, z]) => ({ x, z, owner: -1, claimant: -1, progress: 0, supplyTicks: 0 })), score: [SCORE22, SCORE22], clock: 0, caps: [0, 0] };
}

// 每個據點圈裡有誰：兩個低位元各代表一方。坐在車上、被拖的不算（跟橋頭一樣）
export function presence22(w: World, p: Point22): number {
  const cx = center(p.x), cz = center(p.z);
  let present = 0;
  for (const u of w.units) {
    if (!u.alive || u.ride || u.towBy) continue;
    const dx = u.x - cx, dz = u.z - cz;
    if (dx * dx + dz * dz <= R2) present |= 1 << u.side;
    if (present === 3) break;
  }
  return present;
}

export const held22 = (w: World, side: number): number => w.points?.pts.filter(p => p.owner === side).length ?? 0;

export function step22(w: World): void {
  const s = w.points;
  if (!s || !w.eco || w.winner >= 0) return;
  for (const p of s.pts) {
    const present = presence22(w, p);
    if (present === 3) continue;
    if (present === 0) { p.claimant = -1; p.progress = 0; continue; }
    const side = present === 1 ? 0 : 1;
    if (side === p.owner) {
      p.claimant = -1; p.progress = 0;
      if (++p.supplyTicks === SUPPLY_TICKS) { w.eco.supply[side]++; p.supplyTicks = 0; }
    } else {
      if (side !== p.claimant) { p.claimant = side; p.progress = 0; }
      if (++p.progress === CAPTURE_TICKS) { p.owner = side; p.claimant = -1; p.progress = 0; p.supplyTicks = 0; s.caps[side]++; w.events.push({ e: 'point', i: s.pts.indexOf(p), side }); }
    }
  }
  if (++s.clock < DRAIN22) return;
  s.clock = 0;
  const diff = held22(w, 0) - held22(w, 1);
  if (!diff) return;
  const loser = diff > 0 ? 1 : 0;
  s.score[loser] = Math.max(0, s.score[loser] - Math.abs(diff));
  if (!s.score[loser]) w.winner = 1 - loser;
}

// 存檔檢查：沒有就照舊；有的話要 eco、不是沙盒喪屍海岸防守、沒有橋頭；三個據點在圖裡；點數 0–500；進度、駐守、扣點的鐘在範圍裡
export function ok22(r: Record<string, unknown>): boolean {
  if (r.points === undefined) return true;
  if (!r.eco || r.sandbox || r.zombies || r.landing || r.bridgehead) return false;
  const s = r.points as Points22, n = r.n as number;
  if (!s || typeof s !== 'object' || !Array.isArray(s.pts) || s.pts.length !== POINTS22) return false;
  const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
  if (!Array.isArray(s.score) || s.score.length !== 2 || !s.score.every(v => int(v, 0, SCORE22))) return false;
  if (!Array.isArray(s.caps) || s.caps.length !== 2 || !s.caps.every(v => int(v, 0, 1e9))) return false;
  if (!int(s.clock, 0, DRAIN22 - 1)) return false;
  return s.pts.every(p => p && typeof p === 'object' && int(p.x, 0, n - 1) && int(p.z, 0, n - 1)
    && [-1, 0, 1].includes(p.owner) && [-1, 0, 1].includes(p.claimant)
    && int(p.progress, 0, CAPTURE_TICKS - 1) && (p.progress === 0 ? p.claimant === -1 : p.claimant >= 0 && p.claimant !== p.owner)
    && int(p.supplyTicks, 0, SUPPLY_TICKS - 1) && (p.owner >= 0 || p.supplyTicks === 0));
}
