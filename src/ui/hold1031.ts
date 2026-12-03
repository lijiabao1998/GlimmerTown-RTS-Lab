// R1031 堅守（頁面那一半）：開始選單的「堅守」鍵、狀態列、開局說明、戰報的字。
// 模擬只看 hold 指令（重播、存檔都不讀網址）；陣地與守軍照 R1030 攻堅，只是圍著玩家的指揮部。卡面：docs/tasks/R1031-堅守.md。
import { ALL30, MINE30, TIME31, TRENCH30, WIRE30, left30 } from '../sim/assault1030.ts';
import { TICK_HZ, type World } from '../sim/world.ts';

// 堅守鍵：開著就回一般對戰，關著就進堅守
export function toggleHold31(q: URLSearchParams): void {
  if (q.get('mode') === 'hold') q.delete('mode'); else q.set('mode', 'hold');
  q.delete('stage');
}

// 這一局是不是堅守（布陣時世界還沒有 w.assault，看網址）：閥開著、網址 mode=hold、不是沙盒喪屍海岸防守
export const holdMode31 = (q: URLSearchParams, on: boolean, w: World): boolean => on && q.get('mode') === 'hold' && !w.sandbox && !w.zombies && !w.landing;

const mmss = (ticks: number): string => { const s = Math.max(0, Math.ceil(ticks / TICK_HZ)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// 狀態列：還要守多久、守軍還剩幾個
export const holdLine31 = (w: World): string => `堅守 · 還有 ${mmss(w.assault!.until - w.tick)} · 守軍 ${left30(w)}／${w.assault!.guards.length}`;

// 開局說明（startOrder.ts）
export const holdGoal31 = (): string =>
  `我方指揮部外面挖好了陣地：${TRENCH30} 格一圈戰壕（裡面最多 ${ALL30} 個守軍，機槍有沙包）、${WIRE30} 格一圈鐵絲網（徒步的過不去，路是缺口）、${MINE30} 格一圈雷（敵方看不到）。守住指揮部 ${TIME31 / TICK_HZ / 60} 分鐘就贏，指揮部被打掉就輸。我方被圍著，補給只有一半；敵方照常造兵來攻。`;

// 戰報（reportView.ts）：標題與那一行（資料照 R1030 的 AssaultReport30，report.ts 算）
export const holdTitle31 = (win: boolean): string => (win ? '守住陣地' : '陣地失守');
export const holdSummary31 = (r: { used: number; guards: number; all: number; mines: number; laid: number }): string =>
  `守了 ${mmss(r.used)} · 守軍剩 ${r.guards}／${r.all} · 雷剩 ${r.mines}／${r.laid}`;
