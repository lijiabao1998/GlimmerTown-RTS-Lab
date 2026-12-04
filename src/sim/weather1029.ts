// R1029 天候半路變（rules 指令帶 weather＝3 晨霧、4 陣雨才有）：天候照步數換。卡面：docs/tasks/R1029-天候半路變.md（數字暫定：先內容與模式，平衡之後再量）
// 晨霧：開局 FOG_HOLD29 步是 R056 的霧；之後 LIFT29 步裡霧在散（weather056.ts 的 sight56 照步數放寬上限、飛機照樣不飛）；散完是晴天。
// 陣雨：開局 RAIN_HOLD29 步是 R056 的雨；停了看得到的跟晴天一樣；路外的泥到 MUD_END29 才乾（world.ts 的 speedPct；常數放在那裡，這裡轉出）。
// 只用整數、不抽亂數。這個檔只 import world.ts 與 weather1035.ts（weather056.ts 叫這裡，反過來會繞一圈）。
// R1035 天候多變（weather＝6）：now29、fog29、left29 碰到 6 轉到 weather1035.ts。
import { TICK_HZ, RAIN_HOLD29, MUD_END29, type World } from './world.ts';
export { RAIN_HOLD29, MUD_END29 };
import { CHANGING35, now35, fog35, left35, type Phase35 } from './weather1035.ts';   // R1035 多變

export const MORNING29 = 3, SHOWER29 = 4;    // rules.weather 的兩種新值：晨霧、陣雨
export const LIFTING29 = 5;                  // weather56() 回的「現在」：霧在散（不是 rules 的值，rules 收不到 5）
const MIN = 60 * TICK_HZ;
export const FOG_HOLD29 = 5 * MIN;           // 晨霧：開局 5 分鐘濃霧（拂曉第 6,000 步全亮那一刻開始散；卡面出處 1）
export const LIFT29 = 3 * MIN;               // 再 3 分鐘裡散開（卡面出處 2）
export const CLEAR_CELLS29 = 15;             // 散的時候上限從 3 格長到 15 格，長到了就拿掉（最遠的兵 14 格＋站高）
export const DRY29 = MUD_END29 - RAIN_HOLD29;   // 陣雨停了以後地面還要多久才乾

// 現在的天候：0 晴、1 霧、2 雨、LIFTING29 霧在散。rules.weather 是 1、2（R056）照原樣；3、4 照步數換
export function now29(v: number, tick: number): number {
  if (v === MORNING29) return tick < FOG_HOLD29 ? 1 : tick < FOG_HOLD29 + LIFT29 ? LIFTING29 : 0;
  if (v === SHOWER29) return tick < RAIN_HOLD29 ? 2 : 0;
  if (v === CHANGING35) return now35(tick);   // R1035 多變：一輪 20 分鐘
  return v;
}

// 霧散到哪裡（0–LIFT29 步）：沒在散是 -1
export const lifted29 = (tick: number): number => (tick >= FOG_HOLD29 && tick < FOG_HOLD29 + LIFT29 ? tick - FOG_HOLD29 : -1);

// 晨霧到散盡之前都不飛（霧、霧在散）；陣雨的局飛機照飛
export const fog29 = (w: World): boolean => (w.rules?.weather === MORNING29 && w.tick < FOG_HOLD29 + LIFT29) || (w.rules?.weather === CHANGING35 && fog35(w.tick));   // R1035：每一輪的霧到散盡都不飛

// 天候還要多久換下一段（狀態列的倒數用）：晨霧 fog→lift→沒有、陣雨 rain→wet→沒有
export function left29(w: World): { phase: Phase35; ticks: number } | null {   // R1035：多一段 clear（多變的晴）
  const v = w.rules?.weather, t = w.tick;
  if (v === MORNING29) return t < FOG_HOLD29 ? { phase: 'fog', ticks: FOG_HOLD29 - t } : t < FOG_HOLD29 + LIFT29 ? { phase: 'lift', ticks: FOG_HOLD29 + LIFT29 - t } : null;
  if (v === SHOWER29) return t < RAIN_HOLD29 ? { phase: 'rain', ticks: RAIN_HOLD29 - t } : t < MUD_END29 ? { phase: 'wet', ticks: MUD_END29 - t } : null;
  if (v === CHANGING35) return left35(t);   // R1035 多變：一直有下一段
  return null;
}
