// R1036 搶運（頁面那一半）：開始選單的「搶運」鍵、狀態列、開局說明、戰報的字。小地圖與戰場上的兩個進場點照 R1024 畫（同一個 w.convoy；敵方的車隊從同樣兩個角進場）。
// 模擬只看 haul 指令（重播、存檔都不讀網址）；卡車、進場點、台數、間隔照 R1024 護送，兩邊各一支。卡面：docs/tasks/R1036-搶運.md。
import { EVERY24, FIRST24, GOAL24, LOSE24, SUPPLY24, TRUCKS24 } from '../sim/convoy1024.ts';
import { TICK_HZ, type World } from '../sim/world.ts';
import type { ConvoyReport24 } from './convoy1024.ts';

// 搶運鍵：開著就回一般對戰，關著就進搶運
export function toggleHaul36(q: URLSearchParams): void {
  if (q.get('mode') === 'haul') q.delete('mode'); else q.set('mode', 'haul');
  q.delete('stage');
}

// 這一局是不是搶運（布陣時世界還沒有 w.rival，看網址）：閥開著、網址 mode=haul、不是沙盒喪屍海岸防守
export const haulMode36 = (q: URLSearchParams, on: boolean, w: World): boolean => on && q.get('mode') === 'haul' && !w.sandbox && !w.zombies && !w.landing;

// 狀態列：雙方各送到幾台、被毀幾台，下一台還有幾秒（兩邊同一刻出車；都出了就不寫）
export const haulLine36 = (w: World): string => {
  const c = w.convoy!, r = w.rival!, left = c.trucks.length < TRUCKS24 ? ` · 下一台 ${Math.max(0, Math.ceil((c.next - w.tick) / TICK_HZ))} 秒` : '';
  return `搶運 · 我方送到 ${c.delivered}／${GOAL24} 被毀 ${c.lost}／${LOSE24} · 敵方送到 ${r.delivered}／${GOAL24} 被毀 ${r.lost}／${LOSE24}${left}`;
};

// 開局說明（startOrder.ts）
export const haulGoal36 = (): string =>
  `雙方各有 ${TRUCKS24} 台補給卡車，從地圖另外兩個角（小地圖上的方塊）輪流開進來、開回自己的指揮部：開戰 ${FIRST24 / TICK_HZ} 秒兩邊各來第一台、從不同的角，之後每 ${EVERY24 / TICK_HZ} 秒各一台。先送到 ${GOAL24} 台、或先打掉對方 ${LOSE24} 台的贏；每送到一台多 ${SUPPLY24} 補給。派人跟著自己的車，也派人去攔對方的。`;

// 戰報（reportView.ts）：標題與兩行（資料照 R1024 的 ConvoyReport24，report.ts 算；rival 是敵方的那一支）
export const haulTitle36 = (win: boolean): string => (win ? '搶運成功' : '搶運失敗');
const one = (r: ConvoyReport24): string => `送到 ${r.delivered}／${GOAL24} · 被毀 ${r.lost}／${LOSE24} · 路上 ${r.road} · 出車 ${r.sent}／${TRUCKS24}`;
export const haulSummary36 = (mine: ConvoyReport24, rival: ConvoyReport24): string => `我方：${one(mine)}<br>敵方：${one(rival)}`;
