// R1016 空降：海岸防守的第 3、5、7 波多一批運輸機（天上第 3 種）與滑翔機（第 4 種），傘兵落在運河橋的內陸那一頭。
// landing 指令帶 drop＝1 才有 w.landing.air；還要 eco.air（R093）才真的出飛機。飛、被防空打、放人的那一步都在 air93.ts；這裡管出發、傘落地、滑翔機的貨、開局的防空砲。
// 只用整數；亂數只抽 World.rng（每個傘兵抽兩次落點）。卡面：docs/tasks/R1016-空降.md。數字都是暫定（業主 2026-12-02：先內容與模式，平衡之後再量）。
import { dist } from './math.ts';
import { randInt } from './rng.ts';
import { HYTHE_BRIDGES } from './hytheMap.ts';
import { vegetationAt, VEG_WOOD } from './vegetation.ts';
import { DROP16, GLIDER16, DELAY93, SPEED93, HP93, MIN_T93 } from './air93.ts';
import {
  SUB, TICK_HZ, SIDE_PLAYER, SIDE_ENEMY, UNIT_KINDS, UK_INFANTRY, UK_MG, UK_ATGUN, UK_AA, UK_HEAVY, ORD_IDLE,
  center, cellOf, blocks, inGrid, gridLimit, sea15, type World, type Plane93,
} from './world.ts';

export const DESC16 = 6 * TICK_HZ;   // 傘兵放出後幾步落地
export const DZ16 = 5;               // 空降場：橋的中心往內陸幾格（x、z 各加）
export const GAP16 = 2;              // 同一批排開，每架隔幾格（沿著跟飛行方向垂直的那一條線）
export const GLIDE16 = 3;            // 滑翔機落在空降場再往內陸幾格
export const JIT16 = 1;              // 傘兵落點：目標 ±1 格
export const SCAT16 = 3;             // 運輸機打到剩 0 血時，落點最多再往前偏幾格
// 第幾波（0 起算，跟 WAVES15 的列一樣）→ [第幾座橋（HYTHE_BRIDGES）, 運輸機載的（每架一個）, 滑翔機載的（每架一個）]
const I = UK_INFANTRY, M = UK_MG, G = UK_ATGUN;
export const DROPS16: Readonly<Record<number, readonly [number, readonly number[], readonly number[]]>> = {
  2: [2, [I, I, I], []],                 // 第 3 波：海斯橋
  4: [1, [I, I, I, M], [M]],             // 第 5 波：西海斯橋
  6: [3, [I, I, I, I, M], [G, M]],       // 第 7 波：海斯東橋
};

// 天上還載著人的（id＝w.sky 那一架；放了人、落了地、被打下來就拿掉）；傘（落點、還有幾步落地、落地是什麼）；落地的滑翔機（畫面用，x、z 兩兩一組）
export interface Drop16 { id: number; cargo: number }
export interface Chute16 { x: number; z: number; t: number; kind: number }
export interface Air16 { version: 1; drops: Drop16[]; chutes: Chute16[]; parked: number[]; downed: number; dropped: number; lost: number }

export const startAir16 = (): Air16 => ({ version: 1, drops: [], chutes: [], parked: [], downed: 0, dropped: 0, lost: 0 });

const ceilDiv = (a: number, b: number): number => Math.floor((a + b - 1) / b);
const clamp = (w: World, v: number): number => Math.max(0, Math.min(gridLimit(w), v));
// 第 i 架（共 n 架）在垂直線上的偏移（格）：n＝3 → −2、0、2
export const spread16 = (i: number, n: number): number => ((2 * i - n + 1) * GAP16) >> 1;
// 這一波的空降場（格）：[x, z]
export const zone16 = (bridge: number): [number, number] => [HYTHE_BRIDGES[bridge][0] + DZ16, HYTHE_BRIDGES[bridge][1] + DZ16];

function fly(w: World, a: Air16, kind: number, cargo: number, gx: number, gz: number): void {
  const sky = w.sky!, s = center(0), tx = center(gx), tz = center(gz), id = sky.next++;
  sky.planes.push({ id, side: SIDE_ENEMY, kind, x: s, z: s, sx: s, sz: s, tx, tz, t: -DELAY93[kind], T: Math.max(MIN_T93, ceilDiv(dist(s, s, tx, tz), SPEED93[kind])), hp: HP93[kind] });
  a.drops.push({ id, cargo });
}

// 一波出發時（landing1015.ts 的 landingStep，wave＝剛出發的是第幾波、0 起算）：照表放上天。從敵方那一角（海上）進來
export function launch16(w: World, wave: number): void {
  const a = w.landing?.air, d = DROPS16[wave];
  if (!a || !d || !w.eco?.air) return;
  const [bridge, para, glide] = d, [cx, cz] = zone16(bridge);
  w.sky ??= { version: 1, next: 1, ready: [0, 0, 0, 0], planes: [] };
  para.forEach((k, i) => { const o = spread16(i, para.length); fly(w, a, DROP16, k, cx + o, cz - o); });
  glide.forEach((k, i) => { const o = spread16(i, glide.length); fly(w, a, GLIDER16, k, cx + GLIDE16 + o, cz + GLIDE16 - o); });
}

function spawn16(w: World, side: number, kind: number, x: number, z: number): void {
  const id = w.units.length + 1;
  w.units.push({ id, side, kind, x, z, hp: UNIT_KINDS[kind].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB });
  w.events.push({ e: 'spawn', unit: id, x, z });
}

// air93.ts 的 air93Step 在那一架到了的那一步叫（還沒被打下來）：運輸機放人（傘 DESC16 步後落地）、滑翔機落地（貨同一步下來）
export function drop16(w: World, p: Plane93): void {
  const a = w.landing!.air!, i = a.drops.findIndex(d => d.id === p.id);
  if (i < 0) return;
  const cargo = a.drops[i].cargo;
  a.drops.splice(i, 1);
  if (p.kind === GLIDER16) {
    const x = cellOf(p.tx), z = cellOf(p.tz);
    if (blocks(w, x, z) || sea15(w, x, z) || vegetationAt(w, x, z) === VEG_WOOD) { a.lost++; return; }   // 落進房子、樹林：摔毀，貨沒了
    const ok = inGrid(w, x + 1, z + 1) && !blocks(w, x + 1, z + 1) && !sea15(w, x + 1, z + 1);   // 貨下來、往前（機頭的方向，往內陸）走一格，滑翔機留在原地；前面擋著就站在滑翔機那一格
    spawn16(w, SIDE_ENEMY, cargo, ok ? center(x + 1) : p.tx, ok ? center(z + 1) : p.tz); a.parked.push(p.tx, p.tz); a.dropped++;
    return;
  }
  // 傘：目標格 ±JIT16 格，被打過的往前（飛行方向）偏，最多 SCAT16 格（同 R093 炸彈）
  const H = HP93[DROP16], miss = Math.trunc((SCAT16 * SUB * (H - p.hp)) / H), d = dist(p.sx, p.sz, p.tx, p.tz);
  const fx = d ? Math.trunc(((p.tx - p.sx) * miss) / d) : 0, fz = d ? Math.trunc(((p.tz - p.sz) * miss) / d) : 0;
  const jx = (randInt(w, 2 * JIT16 + 1) - JIT16) * SUB, jz = (randInt(w, 2 * JIT16 + 1) - JIT16) * SUB;
  a.chutes.push({ x: center(cellOf(clamp(w, p.tx + fx + jx))), z: center(cellOf(clamp(w, p.tz + fz + jz))), t: DESC16, kind: cargo });
}

// 傘落地：那一格擋著就挪到旁邊八格第一個空的（固定順序）；都擋著就沒了
export const AROUND16: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
function touchdown(w: World, a: Air16, c: Chute16): void {
  const x0 = cellOf(c.x), z0 = cellOf(c.z);
  for (const [dx, dz] of AROUND16) {
    const x = x0 + dx, z = z0 + dz;
    if (!inGrid(w, x, z) || blocks(w, x, z) || sea15(w, x, z)) continue;
    spawn16(w, SIDE_ENEMY, c.kind, center(x), center(z)); a.dropped++;
    return;
  }
  a.lost++;
}

// 每一步（landing1015.ts 的 landingStep，駁船之後、上了岸的敵人想之前）：開局換防空砲、被打下來的貨沒了、傘落地
export function air16Step(w: World): void {
  const a = w.landing!.air!;
  if (w.tick === 0 && w.eco?.air) {   // R1015 拿掉的第一輛重坦克，換成一門防空砲（同一個位置；布陣時在那一格蓋了東西，就挪到旁邊八格第一個空的，同傘）
    const h = w.units.find(u => u.side === SIDE_PLAYER && u.kind === UK_HEAVY && !u.alive && u.id <= w.landing!.from);
    const x0 = h ? cellOf(h.x) : 0, z0 = h ? cellOf(h.z) : 0, at = h ? AROUND16.find(([dx, dz]) => inGrid(w, x0 + dx, z0 + dz) && !blocks(w, x0 + dx, z0 + dz)) : undefined;
    if (h && at) spawn16(w, SIDE_PLAYER, UK_AA, at[0] || at[1] ? center(x0 + at[0]) : h.x, at[0] || at[1] ? center(z0 + at[1]) : h.z);
  }
  const planes = w.sky?.planes ?? [];
  const keep = a.drops.filter(d => planes.some(p => p.id === d.id));
  a.lost += a.drops.length - keep.length;   // 還沒放人、還沒落地就被打下來：貨一起沒了
  a.drops = keep;
  const fall: Chute16[] = [];
  for (const c of a.chutes) if (--c.t > 0) fall.push(c); else touchdown(w, a, c);
  a.chutes = fall;
}

// 天上還有載著人的、還有傘在落（landing1015.ts：一整波還沒落地就先守著、還沒算守住）
export const carrying16 = (a: Air16): boolean => a.drops.length > 0 || a.chutes.length > 0;

// 存檔（landing1015.ts 的 landOk）：欄位都是範圍內的整數；天上的每一架指到 w.sky 的第 3、4 種、還沒到
export function air16Ok(a: unknown, r: Record<string, unknown>): boolean {
  const int = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
  if (typeof a !== 'object' || a === null || Array.isArray(a)) return false;
  const l = a as Record<string, unknown>, lim = (r.n as number) * SUB - 1;
  if (l.version !== 1 || !['downed', 'dropped', 'lost'].every(k => int(l[k], 0, 0x7fffffff))) return false;
  if (!Array.isArray(l.drops) || !Array.isArray(l.chutes) || !Array.isArray(l.parked) || l.parked.length % 2 || !l.parked.every(v => int(v, 0, lim))) return false;
  if ((r.eco as { air?: unknown } | undefined)?.air !== 1 && (l.drops.length || l.chutes.length || l.parked.length || l.downed || l.dropped || l.lost)) return false;   // 沒有 air 就什麼都沒飛過
  const sky = r.sky as { next?: unknown; planes?: unknown } | undefined, planes = (Array.isArray(sky?.planes) ? sky.planes : []) as Record<string, unknown>[], next = Number.isInteger(sky?.next) ? sky!.next as number : 1;
  const chute = new Set(Object.values(DROPS16).flatMap(([, p]) => p)), glide = new Set(Object.values(DROPS16).flatMap(([, , g]) => g)), ids = new Set<number>();
  const dropsOk = (l.drops as unknown[]).every(x => {
    const d = x as Record<string, unknown>;
    if (typeof d !== 'object' || d === null || !int(d.id, 1, next - 1) || ids.has(d.id as number)) return false;   // 指到天上發過的號碼
    ids.add(d.id as number);
    const p = planes.find(q => q?.id === d.id), c = d.cargo as number;
    if (!p) return chute.has(c) || glide.has(c);   // 被打下來、剛拿掉的那一步（下一步才清）
    return ((p.kind === DROP16 && chute.has(c)) || (p.kind === GLIDER16 && glide.has(c))) && (p.t as number) < (p.T as number);   // 運輸機只載表上跳傘的、滑翔機只載表上滑翔機的
  });
  return dropsOk && (l.chutes as unknown[]).every(x => {
    const c = x as Record<string, unknown>;
    return typeof c === 'object' && c !== null && int(c.x, 0, lim) && int(c.z, 0, lim) && int(c.t, 1, DESC16) && chute.has(c.kind as number);
  });
}
