// R1019 撤退（頁面那一半）：網址的 mode=evac、開始選單與布陣的「撤退」鍵、狀態列、開局說明、戰報的字。
// 模擬只看 landing 指令裡的 evac（重播、存檔都不讀網址）。卡面：docs/tasks/R1019-撤退.md。
import { GOAL19, SHIPS19, SHIP_FIRST19, SHIP_EVERY19, type Evac19 } from '../sim/evac1019.ts';
import { TICK_HZ } from '../sim/world.ts';

// 網址的 mode=evac（閥關著就當沒有）
export const evacParam19 = (q: URLSearchParams, on: boolean): boolean => on && q.get('mode') === 'evac';
// 撤退鍵：開著就回一般對戰，關著就進撤退（戰役的段一起拿掉）
export function toggleEvac19(q: URLSearchParams): void {
  if (q.get('mode') === 'evac') q.delete('mode'); else q.set('mode', 'evac');
  q.delete('stage');
}

// 狀態列：撤出幾個（要幾個）、叫了幾艘船（共幾艘）、敵人第幾波
export const evacLine19 = (e: Evac19): string => `撤退 · 撤出 ${e.saved}／${GOAL19} · 船 ${e.called}／${SHIPS19} · 第 ${e.wave} 波`;

// 開局說明（startOrder.ts）
const at = (t: number): string => { const s = Math.floor(t / TICK_HZ); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const evacGoal19 = (): string =>
  `敵軍從內陸與兩翼一波波壓過來。${at(SHIP_FIRST19)} 起每 ${SHIP_EVERY19 / TICK_HZ} 秒來一艘小船（一共 ${SHIPS19} 艘），輪流停在左上海灘的三個接運點（三座圓形砲塔前面），接走站在旁邊的徒步兵（一艘 4 個；車與砲帶不走）。撤出 ${GOAL19} 個就算撤退成功；指揮部倒了也還能撤。`;

// 戰報（reportView.ts）：標題與那一行
export const evacTitle19 = (win: boolean): string => (win ? '撤退成功' : '撤退失敗');
export interface EvacReport19 { saved: number; sunk: number; drowned: number; ashore: number; killed: number; lost: number }
export const evacSummary19 = (r: EvacReport19): string =>
  `撤出 ${r.saved}／${GOAL19} · 沉了 ${r.sunk} 艘（跟著沉的 ${r.drowned}）· 留在岸上 ${r.ashore} · 擊倒 ${r.killed} · 我方損失 ${r.lost}`;
