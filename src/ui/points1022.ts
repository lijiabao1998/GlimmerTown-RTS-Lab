// R1022 奪點戰（頁面那一半）：開始選單的「奪點」鍵、狀態列、小地圖上的三個據點、開局說明、戰報的字。
// 模擬只看 points 指令（重播、存檔都不讀網址）。卡面：docs/tasks/R1022-奪點戰.md。
import { CAPTURE_TICKS, SUPPLY_TICKS } from '../sim/bridgehead.ts';
import { DRAIN22, SCORE22, held22, presence22, type Points22 } from '../sim/points1022.ts';
import { TICK_HZ, type World } from '../sim/world.ts';

// 奪點鍵：開著就回一般對戰，關著就進奪點
export function togglePoints22(q: URLSearchParams): void {
  if (q.get('mode') === 'points') q.delete('mode'); else q.set('mode', 'points');
  q.delete('stage');
}

// 這一局是不是奪點戰（布陣時世界還沒有 w.points，看網址）：閥開著、網址 mode=points、不是沙盒喪屍海岸防守
export const pointsMode22 = (q: URLSearchParams, on: boolean, w: World): boolean => on && q.get('mode') === 'points' && !w.sandbox && !w.zombies && !w.landing;

// 狀態列：雙方剩幾點、各佔幾個
export const pointsLine22 = (w: World, me: number): string => {
  const s = w.points!;
  return `奪點 · 我方 ${s.score[me]} · 敵方 ${s.score[1 - me]} · 據點 ${held22(w, me)}／${held22(w, 1 - me)}`;
};

// 開局說明（startOrder.ts）
export const pointsGoal22 = (): string =>
  `地圖上有三個據點（地上的圈）。圈裡只有我方的人 ${CAPTURE_TICKS / TICK_HZ} 秒就佔下來，有人駐守每 ${SUPPLY_TICKS / TICK_HZ} 秒 +1 補給。雙方各 ${SCORE22} 點，佔得少的一方每 ${DRAIN22 / TICK_HZ} 秒扣「兩邊據點數的差」點，扣到 0 就輸；打掉敵方指揮部照樣直接贏。`;

// 戰報（reportView.ts）：標題與那一行
export const pointsTitle22 = (win: boolean): string => (win ? '奪點勝利' : '奪點失利');
export interface PointsReport22 { score: number[]; held: number[]; caps: number[] }   // 都是 [我方、敵方]（report.ts 照「我方」排）
export const pointsSummary22 = (r: PointsReport22): string =>
  `剩下 ${r.score[0]}／${r.score[1]} 點 · 據點 ${r.held[0]}／${r.held[1]} · 佔下 ${r.caps[0]}／${r.caps[1]} 次`;

// 小地圖：每個據點一個圈，顏色照誰的；正在佔、正在搶的畫成黃色
const NEUTRAL = '#e2d6ac', FRIEND = '#8ec9ff', ENEMY = '#ff947d', CONTESTED = '#ffd36a';
export function pointColor22(w: World, i: number, me: number): string {
  const p = (w.points as Points22).pts[i];
  if (p.claimant >= 0 || presence22(w, p) === 3) return CONTESTED;
  return p.owner < 0 ? NEUTRAL : p.owner === me ? FRIEND : ENEMY;
}
export function drawPoints22(ctx: CanvasRenderingContext2D, w: World, me: number, project: (x: number, z: number) => [number, number]): void {
  if (!w.points) return;
  w.points.pts.forEach((p, i) => {
    const [x, y] = project(p.x + 0.5, p.z + 0.5);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fillStyle = pointColor22(w, i, me); ctx.strokeStyle = '#171d1b'; ctx.lineWidth = 3;
    ctx.stroke(); ctx.fill(); ctx.strokeStyle = '#fff5da'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  });
}
