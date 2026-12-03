// R1030 攻堅（頁面那一半）：開始選單的「攻堅」鍵、狀態列、開局說明、戰報的字。
// 模擬只看 assault 指令（重播、存檔都不讀網址）。卡面：docs/tasks/R1030-攻堅.md。
import { ALL30, MINE30, TIME30, TRENCH30, WIRE30, left30 } from '../sim/assault1030.ts';
import { TICK_HZ, type World } from '../sim/world.ts';

// 攻堅鍵：開著就回一般對戰，關著就進攻堅
export function toggleAssault30(q: URLSearchParams): void {
  if (q.get('mode') === 'assault') q.delete('mode'); else q.set('mode', 'assault');
  q.delete('stage');
}

// 這一局是不是攻堅（布陣時世界還沒有 w.assault，看網址）：閥開著、網址 mode=assault、不是沙盒喪屍海岸防守
export const assaultMode30 = (q: URLSearchParams, on: boolean, w: World): boolean => on && q.get('mode') === 'assault' && !w.sandbox && !w.zombies && !w.landing;

const mmss = (ticks: number): string => { const s = Math.max(0, Math.ceil(ticks / TICK_HZ)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// 狀態列：還有多久、守軍還剩幾個
export const assaultLine30 = (w: World): string => `攻堅 · 還有 ${mmss(w.assault!.until - w.tick)} · 守軍 ${left30(w)}／${w.assault!.guards.length}`;

// 開局說明（startOrder.ts）
export const assaultGoal30 = (): string =>
  `敵方指揮部外面挖好了陣地：${TRENCH30} 格一圈戰壕（裡面最多 ${ALL30} 個守軍，機槍有沙包）、${WIRE30} 格一圈鐵絲網（徒步的過不去，路是缺口）、${MINE30} 格一圈雷（看不到，工兵戳得到）。${TIME30 / TICK_HZ / 60} 分鐘內打掉敵方指揮部就贏，時間到就輸。敵方被圍著，補給只有一半。`;

// 戰報（reportView.ts）：標題與那一行
export const assaultTitle30 = (win: boolean): string => (win ? '攻下陣地' : '攻勢失敗');
export interface AssaultReport30 { used: number; guards: number; all: number; mines: number; laid: number; hold?: 1 }   // hold：R1031 堅守   // 戰報那一份由 report.ts 自己算（那裡只 import 型別）
export const assaultSummary30 = (r: AssaultReport30): string =>
  `用了 ${mmss(r.used)} · 守軍剩 ${r.guards}／${r.all} · 雷剩 ${r.mines}／${r.laid}`;
