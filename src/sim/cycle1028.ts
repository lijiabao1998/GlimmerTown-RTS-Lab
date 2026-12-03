// R1028 日夜輪替（rules.night＝4）：亮度照 22 分鐘一輪的鐘走——白天 12 分鐘、黃昏 2 分鐘、夜 6 分鐘、拂曉 2 分鐘，一直輪下去；
// 開局在白天剩 3 分鐘的地方（開局到全黑之後那一段跟 R1027 的黃昏一模一樣）。看得到的距離、火光、照明彈、電腦都照 R1027 跟著亮度（dusk1027.ts 的 light27 叫這裡）。
// 這個檔只 import world.ts（dusk1027.ts 要用 light28，反過來 import 會繞一圈；轉的長度跟 R1027 的 FADE27 一樣，守衛對著）。只用整數、不抽亂數。
// 卡面：docs/tasks/R1028-日夜輪替.md（數字暫定：先內容與模式，平衡之後再量）
import { TICK_HZ, type World } from './world.ts';

export const CYCLE28 = 4;                         // rules.night 的值
const MIN = 60 * TICK_HZ;
export const DAY28 = 12 * MIN;                    // 白天（1940 年 8 月中倫敦日出到日落 14 小時 38 分，卡面出處 1）
export const FADE28 = 2 * MIN;                    // 黃昏、拂曉各轉多久（照 R1027）
export const NIGHT28 = 6 * MIN;                   // 夜（航海曙暮光結束到下一次開始 6 小時 31 分，卡面出處 1）
export const PERIOD28 = DAY28 + FADE28 + NIGHT28 + FADE28;   // 一輪 22 分鐘
export const OFFSET28 = DAY28 - 3 * MIN;          // 開局在白天剩 3 分鐘的地方

export type Phase28 = 'day' | 'dusk' | 'night' | 'dawn';

// 0＝全黑、100＝白天（第 tick 步）
export function light28(tick: number): number {
  const p = (tick + OFFSET28) % PERIOD28;
  if (p < DAY28) return 100;
  if (p < DAY28 + FADE28) return 100 - Math.floor(((p - DAY28) * 100) / FADE28);
  if (p < DAY28 + FADE28 + NIGHT28) return 0;
  return Math.floor(((p - DAY28 - FADE28 - NIGHT28) * 100) / FADE28);
}

// 現在是哪一段、還要幾步換下一段（日夜輪替的局才有）——頁面的倒數用
export function phase28(w: World): { phase: Phase28; ticks: number } | null {
  if (w.rules?.night !== CYCLE28) return null;
  const p = (w.tick + OFFSET28) % PERIOD28;
  if (p < DAY28) return { phase: 'day', ticks: DAY28 - p };
  if (p < DAY28 + FADE28) return { phase: 'dusk', ticks: DAY28 + FADE28 - p };
  if (p < DAY28 + FADE28 + NIGHT28) return { phase: 'night', ticks: DAY28 + FADE28 + NIGHT28 - p };
  return { phase: 'dawn', ticks: PERIOD28 - p };
}
