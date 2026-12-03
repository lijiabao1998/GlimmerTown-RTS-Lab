// R1026 夜戰（rules 指令帶 night＝1 才有：w.rules.night）：天黑了，每一種兵看得到的距離剩白天的三分之一（最少 2 格）；
// 照亮的地方照白天的距離看：開火的砲口火光（開火後 3 秒，看得到開火的那一格）、照明彈（迫擊砲、榴彈砲打，落點 3 格內亮 30 秒）。
// 只用整數、不抽亂數。沒有 night 的世界逐位照舊（雜湊只在有 w.flares、u.fl 時多折）。卡面：docs/tasks/R1026-夜戰.md（數字暫定：先內容與模式，平衡之後再量）。
import { SUB, TICK_HZ, UNIT_KINDS, UK_HOWITZER, UK_MORTAR, ORD_FIRE_AT, cellOf, inGrid, type World, type Unit, type Shell } from './world.ts';
import { dist } from './math.ts';
import { light27, AI_LIGHT27 } from './dusk1027.ts';   // R1027 黃昏與拂曉：亮度

export const SIGHT26 = 33;              // 夜裡看得到白天的幾成（百分比）：有月亮的晚上（卡面出處 1、2）
export const SIGHT_MIN26 = 2 * SUB;     // 再黑也看得到 2 格（200 公尺）以內
export const FLASH26 = 3 * TICK_HZ;     // 開火後幾步之內，砲口火光讓對方照白天的距離看得到開火的那一格
export const FLARE26 = 30 * TICK_HZ;    // 照明彈亮多久（卡面出處 3）
export const FLARE_R26 = 3 * SUB;       // 照亮半徑（300 公尺）
export const FLARE_CAP26 = 8;           // 同時最多幾發（多了先熄最舊的）
export const SHELL_FLARE26 = 9;         // u.fireAmmo＝照明彈（飛的那一發照舊是煙幕彈那一類：不傷人、不挖坑，s.fl＝1）
export const FLARE_ROUNDS26 = 1;        // 點一次打一發

export interface Flare26 { id: number; side: number; x: number; z: number; until: number }

export const night26 = (w: World): boolean => !!w.rules?.night;   // R1027：夜晚（1）、黃昏（2）、拂曉（3）都算有時間的局（亮不亮看 light27）
// 能打照明彈的：榴彈砲、迫擊砲（夜裡才收）
export const flares26 = (w: World, kind: number): boolean => night26(w) && (kind === UK_HOWITZER || kind === UK_MORTAR);

// 這一點（給 side 看）亮不亮：在照明彈的光圈裡，或站著剛開過火的對方單位
export function lit26(w: World, side: number, x: number, z: number): boolean {
  if (w.flares) for (const f of w.flares) if (f.until > w.tick && dist(f.x, f.z, x, z) <= FLARE_R26) return true;
  const cx = cellOf(x), cz = cellOf(z);
  for (const u of w.units) if (u.fl !== undefined && u.fl > w.tick && u.alive && !u.ride && u.side !== side && cellOf(u.x) === cx && cellOf(u.z) === cz) return true;
  return false;
}

// spotted() 用：暗的地方看得到的距離（亮的地方照原樣）
export const sight26 = (r: number, dark: boolean): number => (dark ? Math.min(r, Math.max(SIGHT_MIN26, Math.floor((r * SIGHT26) / 100))) : r);   // 再怎麼樣不比白天遠
// R1027：亮度 light（0–100）下看得到的距離——白天的 SIGHT26% ＋ (100 − SIGHT26)% × 亮度／100；最少 2 格、不比白天遠。亮度 0 就是上面那一行（夜晚的局逐位照舊）
export const sight27 = (r: number, light: number): number =>
  light <= 0 ? sight26(r, true) : light >= 100 ? r : Math.min(r, Math.max(SIGHT_MIN26, Math.floor((r * (SIGHT26 * 100 + (100 - SIGHT26) * light)) / 10000)));

// 開火：夜裡記下火光亮到哪一步
export function flash26(w: World, u: Unit): void { if (night26(w) && light27(w) < 100) u.fl = w.tick + FLASH26; }   // R1027：天還亮著（黃昏前、拂曉後）不算

// 照明彈落地（step.ts 的 land）：落在圖外的不算
export function spawnFlare26(w: World, s: Shell): void {
  if (!inGrid(w, cellOf(s.ex), cellOf(s.ez))) return;
  const list = (w.flares ??= []);
  while (list.length >= FLARE_CAP26) list.shift();
  list.push({ id: s.id, side: s.side, x: s.ex, z: s.ez, until: w.tick + FLARE26 });
}

// 每一步尾端（tick 遞增之後）：熄掉的照明彈拿掉、過了的火光拿掉
export function step26(w: World): void {
  if (w.flares) w.flares = w.flares.filter(f => f.until > w.tick);
  for (const u of w.units) if (u.fl !== undefined && u.fl <= w.tick) delete u.fl;
}

// 存檔讀回：night 只有 1（R1027 起 1–3）；沒有 night 就沒有照明彈、火光、照明彈任務；欄位是整數、範圍對
export function ok26(r: Record<string, unknown>): boolean {
  const rules = r.rules as { night?: unknown } | undefined, on = rules?.night !== undefined;
  if (on && rules!.night !== 1 && rules!.night !== 2 && rules!.night !== 3 && rules!.night !== 4) return false;   // R1027：2 黃昏、3 拂曉；R1028：4 日夜輪替
  const tick = r.tick as number, n = r.n as number, limit = n * SUB - 1;
  if (r.flares !== undefined) {
    if (!on || !Array.isArray(r.flares) || r.flares.length > FLARE_CAP26) return false;
    const ids = new Set<number>();
    for (const f of r.flares as Record<string, unknown>[]) {
      if (typeof f !== 'object' || f === null) return false;
      const { id, side, x, z, until } = f as Record<string, unknown>;
      if (![id, side, x, z, until].every(Number.isInteger)) return false;
      if ((side !== 0 && side !== 1) || (x as number) < 0 || (x as number) > limit || (z as number) < 0 || (z as number) > limit) return false;
      if ((until as number) <= tick || (until as number) > tick + FLARE26 || ids.has(id as number)) return false;
      ids.add(id as number);
    }
  }
  for (const u of r.units as Record<string, unknown>[]) {
    if (u.fl !== undefined && (!on || !Number.isInteger(u.fl) || (u.fl as number) <= tick || (u.fl as number) > tick + FLASH26)) return false;
    if (u.fireAmmo === SHELL_FLARE26 && (!on || !(u.kind === UK_HOWITZER || u.kind === UK_MORTAR))) return false;
  }
  return (r.shells as Record<string, unknown>[]).every(s => s.fl === undefined || (on && s.fl === 1 && s.kind === 3));
}

// 第五版電腦（step.ts 在它想完之後叫）：夜裡自己這一方沒有照明彈亮著、也沒有在飛的，就叫一門沒在走、沒在對地射擊、射程夠得到的迫擊砲或榴彈砲（編號最小的），
// 往最前面那個兵（離對方指揮部最近的）再往前 3 格打一發——照亮自己前線的前面（對方指揮部在哪本來就知道；不看看不到的敵人）
export const AHEAD26 = 3 * SUB;
export function aiFlare26(w: World, side: number): { t: 'fireAt'; side: number; ids: number[]; x: number; z: number; ammo: 'flare' } | null {
  if (!night26(w) || w.winner >= 0) return null;
  if (light27(w) > AI_LIGHT27) return null;   // R1027：黃昏要暗過一半才打、拂曉亮過一半就不打
  if (w.flares?.some(f => f.side === side && f.until > w.tick) || w.shells.some(s => s.fl && s.side === side)) return null;
  const id = w.eco?.hq[1 - side] ?? 0, hq = id ? w.blds[id - 1] : null;
  if (!hq || hq.hp <= 0) return null;
  const hx = hq.x * SUB + ((hq.w * SUB) >> 1), hz = hq.z * SUB + ((hq.d * SUB) >> 1);
  let front: Unit | null = null, best = Infinity;
  for (const u of w.units) if (u.alive && !u.ride && u.side === side) { const d = dist(u.x, u.z, hx, hz); if (d < best) { best = d; front = u; } }
  if (!front || best === 0) return null;
  const limit = w.n * SUB - 1, step = Math.min(AHEAD26, best);
  const px = Math.max(0, Math.min(limit, front.x + Math.trunc(((hx - front.x) * step) / best))), pz = Math.max(0, Math.min(limit, front.z + Math.trunc(((hz - front.z) * step) / best)));
  for (const g of w.units) {
    if (!g.alive || g.ride || g.towBy || g.side !== side || g.order === ORD_FIRE_AT || g.pathIdx < g.path.length || !flares26(w, g.kind)) continue;   // 沒在對地射擊、沒在走（在打的那一發打完照舊回去打，電腦下一次想會再派）
    const k = UNIT_KINDS[g.kind], d = dist(g.x, g.z, px, pz);
    if (d <= k.range && d >= k.minRange) return { t: 'fireAt', side, ids: [g.id], x: cellOf(px), z: cellOf(pz), ammo: 'flare' };
  }
  return null;
}

// 給畫面與說明用
export const SIGHT_TEXT26 = (kind: number): number => sight26(UNIT_KINDS[kind].sight, true);
