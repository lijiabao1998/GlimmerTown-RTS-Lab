// R1027 黃昏與拂曉：時間會走（rules.night＝2 黃昏、3 拂曉；1 是 R1026 的夜晚，一局從頭黑到尾）。
// 亮度 light27（0＝全黑、100＝白天，整數）：黃昏開局是白天，START27 之後 FADE27 步裡一步一步暗到全黑；拂曉反過來。
// 看得到的距離跟著亮度在白天與 R1026 的夜裡之間插（night1026.ts 的 sight27）；照明彈、火光、電腦打照明彈看亮度。只用整數、不抽亂數。
// 這個檔只 import world.ts（night1026.ts 要用 light27，反過來 import 會繞一圈）。卡面：docs/tasks/R1027-黃昏與拂曉.md（數字暫定：先內容與模式，平衡之後再量）。
import { TICK_HZ, type World } from './world.ts';
import { CYCLE28, light28 } from './cycle1028.ts';   // R1028 日夜輪替

export const NIGHT27 = 1, DUSK27 = 2, DAWN27 = 3;   // rules.night 的三種值
export const START27 = 3 * 60 * TICK_HZ;            // 開局幾步之後開始轉（3 分鐘）
export const FADE27 = 2 * 60 * TICK_HZ;             // 轉多久（2 分鐘；1940 年 8 月中倫敦從日落到航海曙暮光結束約 1 小時 25 分、到全黑 2 小時 23 分，卡面出處 1、2）
export const AI_LIGHT27 = 50;                       // 第五版電腦亮度到這裡（含）以下才打照明彈

// 0＝全黑、100＝白天。沒有 night＝100；夜晚＝0；黃昏、拂曉照開局到現在的步數
export function light27(w: World): number {
  const n = w.rules?.night;
  if (!n) return 100;
  if (n === CYCLE28) return light28(w.tick);   // R1028 日夜輪替
  if (n !== DUSK27 && n !== DAWN27) return 0;
  const p = w.tick <= START27 ? 0 : w.tick >= START27 + FADE27 ? 100 : Math.floor(((w.tick - START27) * 100) / FADE27);
  return n === DAWN27 ? p : 100 - p;
}

// 還要幾步才轉（黃昏、拂曉才有）：wait＝還沒開始轉、fade＝在轉、done＝轉完了——頁面的倒數用
export function left27(w: World): { phase: 'wait' | 'fade' | 'done'; ticks: number } | null {
  const n = w.rules?.night;
  if (n !== DUSK27 && n !== DAWN27) return null;
  if (w.tick < START27) return { phase: 'wait', ticks: START27 - w.tick };
  if (w.tick < START27 + FADE27) return { phase: 'fade', ticks: START27 + FADE27 - w.tick };
  return { phase: 'done', ticks: 0 };
}
