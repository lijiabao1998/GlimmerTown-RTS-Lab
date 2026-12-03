// R1024 護送（頁面那一半）：開始選單的「護送」鍵、狀態列、小地圖上的兩個進場點、開局說明、戰報的字。
// 模擬只看 convoy 指令（重播、存檔都不讀網址）。卡面：docs/tasks/R1024-護送.md。
import { EVERY24, FIRST24, GOAL24, LOSE24, SUPPLY24, TRUCKS24 } from '../sim/convoy1024.ts';
import { TICK_HZ, type World } from '../sim/world.ts';

// 護送鍵：開著就回一般對戰，關著就進護送
export function toggleConvoy24(q: URLSearchParams): void {
  if (q.get('mode') === 'convoy') q.delete('mode'); else q.set('mode', 'convoy');
  q.delete('stage');
}

// 這一局是不是護送（布陣時世界還沒有 w.convoy，看網址）：閥開著、網址 mode=convoy、不是沙盒喪屍海岸防守
export const convoyMode24 = (q: URLSearchParams, on: boolean, w: World): boolean => on && q.get('mode') === 'convoy' && !w.sandbox && !w.zombies && !w.landing;

// 狀態列：送到幾台、被毀幾台、下一台還有幾秒（都出了就不寫）
export const convoyLine24 = (w: World): string => {
  const s = w.convoy!, left = s.trucks.length < TRUCKS24 ? ` · 下一台 ${Math.max(0, Math.ceil((s.next - w.tick) / TICK_HZ))} 秒` : '';
  return `護送 · 送到 ${s.delivered}／${GOAL24} · 被毀 ${s.lost}／${LOSE24}${left}`;
};

// 開局說明（startOrder.ts）
export const convoyGoal24 = (): string =>
  `補給卡車從地圖另外兩個角（小地圖上的方塊）輪流開進來：開戰 ${FIRST24 / TICK_HZ} 秒第一台，之後每 ${EVERY24 / TICK_HZ} 秒一台，一共 ${TRUCKS24} 台，會自己開回我方指揮部。送到 ${GOAL24} 台就贏（每台 +${SUPPLY24} 補給），被毀 ${LOSE24} 台就輸；打掉敵方指揮部照樣直接贏。卡車沒有裝甲，派兵沿路護送。`;

// 戰報（reportView.ts）：標題與那一行
export const convoyTitle24 = (win: boolean): string => (win ? '護送成功' : '護送失敗');
export interface ConvoyReport24 { delivered: number; lost: number; road: number; sent: number; ambush?: 1 }   // R1034 ambush＝伏擊（卡車是敵方的）   // 戰報那一份由 report.ts 自己算（那裡只 import 型別）
export const convoySummary24 = (r: ConvoyReport24): string =>
  `送到 ${r.delivered}／${GOAL24} · 被毀 ${r.lost}／${LOSE24} · 路上 ${r.road} · 出車 ${r.sent}／${TRUCKS24}`;

// 小地圖：兩個進場點各一個小方塊；下一台從哪一個進來就畫成黃色
const GATE = '#e2d6ac', NEXT = '#ffd36a';
export function drawConvoy24(ctx: CanvasRenderingContext2D, w: World, project: (x: number, z: number) => [number, number]): void {
  const s = w.convoy;
  if (!s) return;
  s.gates.forEach(([gx, gz], i) => {
    const [x, y] = project(gx + 0.5, gz + 0.5), next = s.trucks.length < TRUCKS24 && s.trucks.length % 2 === i;
    ctx.save();
    ctx.fillStyle = next ? NEXT : GATE; ctx.strokeStyle = '#171d1b'; ctx.lineWidth = 3;
    ctx.strokeRect(x - 4, y - 4, 8, 8); ctx.fillRect(x - 4, y - 4, 8, 8);
    ctx.strokeStyle = '#fff5da'; ctx.lineWidth = 1; ctx.strokeRect(x - 4, y - 4, 8, 8);
    ctx.restore();
  });
}
