// R1033 警報（頁面那一半）：狀態列那一段、開局說明多的一句、戰報後面的警報時間（新局的 raid 帶不帶 watch 在 main.ts，看 V.r1033）。
// 模擬只看 raid 指令（重播、存檔都不讀網址）。卡面：docs/tasks/R1033-警報.md。
import { HELP33, LEG33 } from '../sim/watch1033.ts';
import { ALERT33 } from '../sim/ai1033.ts';
import { TICK_HZ, type World } from '../sim/world.ts';
import type { StartOrder } from './startOrder.ts';

const mmss = (ticks: number): string => { const s = Math.max(0, Math.ceil(ticks / TICK_HZ)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// 狀態列「還有」前面那一段（沒有 watch＝空字串）
export function watchPart33(w: World): string {
  const v = w.raid?.watch;
  if (!v) return '';
  if (v.at < 0) return '沒被發現';
  if (v.help.length) return '援兵到了';
  return w.tick < v.at + HELP33 ? `警報！援兵 ${mmss(v.at + HELP33 - w.tick)}` : '警報';
}

// 開局說明多的一句
export const watchGoal33 = (): string =>
  `敵方有巡邏在砲與砲之間來回走（每 ${LEG33 / TICK_HZ} 秒換一次方向）。被看見、或打傷了誰，就拉警報：砲旁的守衛會打 ${ALERT33} 格內的人，${HELP33 / TICK_HZ} 秒後敵方指揮部派一輛輕坦克、兩班步兵出來追。夜裡（遭遇戰設定）看得近，比較好摸進去。`;

// 戰報那一行後面（report.ts 算 alarm：警報在第幾步、沒拉是 -1；沒有 watch 就沒有這一欄）
export const watchSummary33 = (alarm: number | undefined): string => (alarm === undefined ? '' : alarm < 0 ? ' · 沒拉警報' : ` · 警報 ${mmss(alarm)}`);

// 開局說明（main.ts 包在 startOrderText 外面）：開的是帶 watch 的突襲就在目標後面多那一句
export const watchOrder33 = (on: boolean, o: StartOrder): StartOrder => (on ? { ...o, goal: `${o.goal}${watchGoal33()}` } : o);
