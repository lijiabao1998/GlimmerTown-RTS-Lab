// R1034 伏擊（頁面那一半）：開始選單的「伏擊」鍵、狀態列、開局說明、戰報的字。小地圖與戰場上的兩個進場點照 R1024 畫（同一個 w.convoy）。
// 模擬只看 ambush 指令（重播、存檔都不讀網址）；卡車、進場點、台數、間隔照 R1024 護送，只是卡車是敵方的、開回敵方指揮部。卡面：docs/tasks/R1034-伏擊.md。
import { EVERY24, FIRST24, GOAL24, LOSE24, SUPPLY24, TRUCKS24 } from '../sim/convoy1024.ts';
import { TICK_HZ, type World } from '../sim/world.ts';
import type { ConvoyReport24 } from './convoy1024.ts';

// 伏擊鍵：開著就回一般對戰，關著就進伏擊
export function toggleAmbush34(q: URLSearchParams): void {
  if (q.get('mode') === 'ambush') q.delete('mode'); else q.set('mode', 'ambush');
  q.delete('stage');
}

// 這一局是不是伏擊（布陣時世界還沒有 w.convoy，看網址）：閥開著、網址 mode=ambush、不是沙盒喪屍海岸防守
export const ambushMode34 = (q: URLSearchParams, on: boolean, w: World): boolean => on && q.get('mode') === 'ambush' && !w.sandbox && !w.zombies && !w.landing;

// 狀態列：打掉幾台、送到幾台、下一台還有幾秒（都出了就不寫）
export const ambushLine34 = (w: World): string => {
  const s = w.convoy!, left = s.trucks.length < TRUCKS24 ? ` · 下一台 ${Math.max(0, Math.ceil((s.next - w.tick) / TICK_HZ))} 秒` : '';
  return `伏擊 · 打掉 ${s.lost}／${LOSE24} · 送到 ${s.delivered}／${GOAL24}${left}`;
};

// 開局說明（startOrder.ts）
export const ambushGoal34 = (): string =>
  `敵方的補給卡車從地圖另外兩個角（小地圖上的方塊）輪流開進來：開戰 ${FIRST24 / TICK_HZ} 秒第一台，之後每 ${EVERY24 / TICK_HZ} 秒一台，一共 ${TRUCKS24} 台，會開回敵方指揮部。打掉 ${LOSE24} 台就贏，送到 ${GOAL24} 台就輸（每台敵方 +${SUPPLY24} 補給）；打掉敵方指揮部照樣直接贏。卡車在戰爭迷霧裡，敵方會派兵護送——守在進場點或半路上等它們。`;

// 戰報（reportView.ts）：標題與那一行（資料照 R1024 的 ConvoyReport24，report.ts 算）
export const ambushTitle34 = (win: boolean): string => (win ? '伏擊成功' : '伏擊失敗');
export const ambushSummary34 = (r: ConvoyReport24): string =>
  `打掉 ${r.lost}／${LOSE24} · 送到 ${r.delivered}／${GOAL24} · 路上 ${r.road} · 出車 ${r.sent}／${TRUCKS24}`;
