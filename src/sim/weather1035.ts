// R1035 天候多變（rules 指令帶 weather＝6 才有）：每 20 分鐘一輪，一直輪下去——晴 4 分鐘、R056 的雨 5 分鐘、雨停後路外的泥再 4 分鐘、R056 的霧 4 分鐘、照 R1029 散開 3 分鐘。卡面：docs/tasks/R1035-天候多變.md（數字暫定：先內容與模式，平衡之後再量）
// weather1029.ts 的 now29、fog29、left29 碰到 6 轉到這裡；看得到的距離（weather056.ts 的 sight56）與畫面（render/weather056.ts）另認「多變的霧在散」LIFTING35。
// 只用整數、不抽亂數。這個檔只 import world.ts（weather1029.ts 叫這裡，反過來會繞一圈）。
import { TICK_HZ, CYCLE35, RAIN_FROM35, MUD_TO35 } from './world.ts';
export { CYCLE35, RAIN_FROM35, MUD_TO35 };

export const CHANGING35 = 6;                 // rules.weather 的新值：多變
export const LIFTING35 = 7;                  // weather56() 回的「現在」：多變的霧在散（不是 rules 的值，rules 收不到 7；R1029 的 LIFTING29 是開局那一場晨霧在散）
const MIN = 60 * TICK_HZ;
export const RAIN_TO35 = 9 * MIN;            // 一輪裡第 4–9 分鐘下雨
export const FOG_FROM35 = MUD_TO35;          // 第 13 分鐘地面乾了、起霧
export const LIFT_FROM35 = 17 * MIN;         // 第 17 分鐘霧開始散，散 3 分鐘（＝R1029 的 LIFT29），第 20 分鐘散盡、下一輪
export const at35 = (tick: number): number => tick % CYCLE35;   // 一輪裡的第幾步

// 現在的天候：0 晴、2 雨、1 霧、LIFTING35 霧在散
export function now35(tick: number): number {
  const c = at35(tick);
  return c < RAIN_FROM35 ? 0 : c < RAIN_TO35 ? 2 : c < FOG_FROM35 ? 0 : c < LIFT_FROM35 ? 1 : LIFTING35;
}

// 霧散到哪裡（0 到 3 分鐘的步數）：沒在散是 -1
export const lifted35 = (tick: number): number => { const c = at35(tick); return c >= LIFT_FROM35 ? c - LIFT_FROM35 : -1; };

// 霧與霧在散的時候飛機不飛
export const fog35 = (tick: number): boolean => at35(tick) >= FOG_FROM35;

// 還要多久換下一段（狀態列的倒數用）：晴→下雨、雨→雨停、雨停→地面乾（同時起霧）、霧→開始散、散→散盡（下一輪的晴）
export type Phase35 = 'clear' | 'rain' | 'wet' | 'fog' | 'lift';
export function left35(tick: number): { phase: Phase35; ticks: number } {
  const c = at35(tick);
  return c < RAIN_FROM35 ? { phase: 'clear', ticks: RAIN_FROM35 - c } : c < RAIN_TO35 ? { phase: 'rain', ticks: RAIN_TO35 - c } : c < FOG_FROM35 ? { phase: 'wet', ticks: FOG_FROM35 - c }
    : c < LIFT_FROM35 ? { phase: 'fog', ticks: LIFT_FROM35 - c } : { phase: 'lift', ticks: CYCLE35 - c };
}
