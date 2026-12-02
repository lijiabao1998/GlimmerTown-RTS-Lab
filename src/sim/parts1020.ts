// R1020 車輛部位損傷（rules.parts＝1 才有）：打穿有裝甲、會動的車的那一發，照打到的那一面抽一個部位——履帶斷了（原地等乘員修）、
// 主砲壞了（不能開火）、引擎壞了（之後半速）；傷重的、或者主砲壞了又斷了履帶的，乘員棄車，原地多一組「乘員」往指揮部走。
// 反戰車雷炸不死的車履帶斷。沒有 parts 的世界一次亂數也不多抽（逐位照舊）。卡面：docs/tasks/R1020-車輛部位損傷.md
import {
  UNIT_KINDS, UK_BARGE, UK_CREW, ORD_IDLE, ORD_MOVE, TICK_HZ, cellOf, inGrid,
  type World, type Unit,
} from './world.ts';
import { randInt } from './rng.ts';
import { armorFace } from './armor.ts';
import { hqAlive } from './eco.ts';
import { findPath } from './path.ts';

export const PART_TRACK = 1, PART_GUN = 2, PART_ENGINE = 4;
export const TRACK_FIX20 = 40 * TICK_HZ;   // 履帶修好要幾步（40 秒；修的時候再斷從頭算）
// 打到哪一面（armor.ts 的 FACE_FRONT、FACE_SIDE、FACE_REAR）抽到主砲、履帶、引擎的機會（0–99 裡佔幾個；剩下的沒事）。暫定
export const PARTS20: readonly (readonly [number, number, number])[] = [[25, 10, 0], [10, 35, 15], [0, 20, 45]];
export const BAIL_HP20 = 3, BAIL_PCT20 = 50;   // 血剩三分之一以下：一半的機會棄車
export const CREW_HP20 = 10;                   // 乘員每人 10 血
// 每一種車的乘員人數（照實車，五人封頂；表外的有裝甲的車 3 人）。出處在卡面最後一節
export const CREW20: Readonly<Record<number, number>> = {
  0: 5, 6: 3, 7: 5, 8: 3, 9: 4, 10: 4,                                  // 中、輕、重戰車、裝甲車、驅逐戰車、突擊砲
  12: 3, 13: 2, 14: 4, 15: 5, 16: 5, 17: 4, 18: 4, 19: 4, 20: 5,         // BT-7、T-70、T-34/76、T-34/85、KV-1、IS-2、SU-76M、SU-85、SU-152
  23: 4, 24: 5, 25: 5, 26: 5, 27: 5,                                     // M3 Stuart、M4、M4A3(76)、M18、M7（實車 7 人）
  29: 3, 30: 5, 31: 5, 32: 5, 33: 4,                                     // Panzer II、Panzer IV、Panther、Tiger I、StuG III
  35: 3, 36: 4, 37: 4, 38: 5, 39: 5,                                     // 九五式、九七式、新砲塔九七式、一式 Chi-He、一式 Ho-Ni I
  45: 2, 51: 2,                                                          // 半履帶車、布倫機槍車
};
export const crewOf20 = (kind: number): number => CREW20[kind] ?? 3;

// 會壞部位的車：有裝甲、會動（駁船不算裝甲，寫明白）
export const partsKind20 = (kind: number): boolean => { const k = UNIT_KINDS[kind]; return !!k && k.armored && k.speed > 0 && kind !== UK_BARGE; };
// 有主砲的：有射程、不是只有機槍（半履帶車、布倫機槍車抽到主砲當沒事）
export const gunKind20 = (kind: number): boolean => UNIT_KINDS[kind].range > 0 && !UNIT_KINDS[kind].mgun;

// 移動（step.ts moveUnit）：履帶斷著這一步不動；引擎壞了速度一半
export const move20 = (u: Unit, mv: number): number => (!u.pd ? mv : u.pd & PART_TRACK ? 0 : u.pd & PART_ENGINE ? mv >> 1 : mv);
// 開火（step.ts fireUnit）：主砲壞了不開火
export const gunOut20 = (u: Unit): boolean => !!u.pd && (u.pd & PART_GUN) !== 0;

function breakPart(w: World, u: Unit, part: number): void {
  u.pd = (u.pd ?? 0) | part;
  if (part === PART_TRACK) u.fix = TRACK_FIX20;
  w.events.push({ e: 'part', unit: u.id, part });
}

// 打穿的那一發之後（step.ts land；車還活著才叫）：(sx, sz) 是開火的位置
export function hit20(w: World, t: Unit, sx: number, sz: number): void {
  if (!w.rules?.parts || !t.alive || !partsKind20(t.kind)) return;
  const [gun, track, engine] = PARTS20[armorFace(t, sx, sz)], r = randInt(w, 100);
  if (r < gun) { if (gunKind20(t.kind)) breakPart(w, t, PART_GUN); }
  else if (r < gun + track) breakPart(w, t, PART_TRACK);
  else if (r < gun + track + engine) breakPart(w, t, PART_ENGINE);
  if (t.pd && (t.pd & (PART_GUN | PART_TRACK)) === (PART_GUN | PART_TRACK)) bail(w, t);   // 不能打也不能跑
  else if (t.hp * BAIL_HP20 <= UNIT_KINDS[t.kind].hp && randInt(w, 100) < BAIL_PCT20) bail(w, t);
}

// 反戰車雷炸不死的車：履帶一定斷（mines1009.ts）
export function mine20(w: World, t: Unit): void {
  if (w.rules?.parts && t.alive && partsKind20(t.kind)) breakPart(w, t, PART_TRACK);
}

// 每一步、移動之前：履帶修理倒數；走到自己指揮部旁邊（外面一圈以內）的乘員歸建，離開戰場（不算損失、空出人數；hp 留著）
export function parts20Step(w: World): void {
  for (const u of w.units) {
    if (!u.alive) continue;
    if (u.kind === UK_CREW) { const hq = hqAlive(w, u.side), x = cellOf(u.x), z = cellOf(u.z); if (hq && x >= hq.x - 1 && x <= hq.x + hq.w && z >= hq.z - 1 && z <= hq.z + hq.d) { u.alive = false; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; w.events.push({ e: 'home', unit: u.id }); } continue; }
    if (!u.fix || --u.fix > 0) continue;
    delete u.fix;
    u.pd = (u.pd ?? 0) & ~PART_TRACK;
    if (!u.pd) delete u.pd;
  }
}
// 歸建的乘員（離開戰場、沒倒下）：畫面不畫、海岸防守不算損失
export const home20 = (u: Unit): boolean => u.kind === UK_CREW && !u.alive && u.hp > 0;

// 棄車：車當場算打掉（同打到 0 血），原地多一組同一方的乘員，往指揮部走
function bail(w: World, t: Unit): void {
  t.hp = 0; t.alive = false; t.path = []; t.pathIdx = 0; t.order = ORD_IDLE; delete t.pd; delete t.fix;
  w.events.push({ e: 'kill', unit: t.id });
  const id = w.units.length + 1, men = crewOf20(t.kind);
  w.units.push({ id, side: t.side, kind: UK_CREW, x: t.x, z: t.z, hp: men * CREW_HP20, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: t.aimX, aimZ: t.aimZ });
  w.events.push({ e: 'bail', unit: t.id, crew: id });
  const c = w.units[id - 1], hq = hqAlive(w, t.side);
  if (!hq) return;
  const cx = cellOf(c.x), cz = cellOf(c.z);
  const tx = Math.max(hq.x - 1, Math.min(hq.x + hq.w, cx)), tz = Math.max(hq.z - 1, Math.min(hq.z + hq.d, cz));   // 指揮部外面一圈、離乘員最近的那一格
  if (!inGrid(w, tx, tz) || (tx === cx && tz === cz)) return;
  const p = findPath(w, cx, cz, tx, tz, 0, 0, UK_CREW);
  if (p.length) { c.order = ORD_MOVE; c.tx = tx; c.tz = tz; c.path = p; c.pathIdx = 0; }
}

// 存檔（worldCodec.ts）：rules.parts 只有 1；pd 只在會壞部位的車上（1–7；打掉的車留著打掉前的），沒有 parts 就沒有 pd；fix 只跟著斷著的履帶（1–TRACK_FIX20）
export function partsOk20(r: Record<string, unknown>): boolean {
  const rules = r.rules as { parts?: unknown } | undefined, on = rules?.parts !== undefined;
  if (on && rules!.parts !== 1) return false;
  return (r.units as Record<string, unknown>[]).every(u => {
    if (u.pd === undefined) return u.fix === undefined;
    const pd = u.pd, fix = u.fix;
    if (!on || !Number.isInteger(pd) || (pd as number) < 1 || (pd as number) > 7 || !partsKind20(u.kind as number)) return false;   // 打掉的車身上留著打掉之前壞的部位（不再數修理）
    if (((pd as number) & PART_TRACK) === 0) return fix === undefined;
    return Number.isInteger(fix) && (fix as number) >= 1 && (fix as number) <= TRACK_FIX20;
  });
}
