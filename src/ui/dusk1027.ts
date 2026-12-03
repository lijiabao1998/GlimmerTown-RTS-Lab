// R1027 黃昏與拂曉（介面這一半）：設定頁「時間」多兩顆（白天／黃昏／拂曉／夜晚）、網址 night=2、night=3、狀態列的倒數、開局那句說明。
// 模擬那一半在 src/sim/dusk1027.ts。這個檔不 import src/ui/night1026.ts（那邊要用這裡的 note27，反過來會繞一圈）。卡面：docs/tasks/R1027-黃昏與拂曉.md
import { DUSK27, DAWN27, START27, FADE27, left27 } from '../sim/dusk1027.ts';
import { SIGHT26 } from '../sim/night1026.ts';
import { TICK_HZ, type World } from '../sim/world.ts';
import { phase28 } from '../sim/cycle1028.ts'; import { CYCLE28, CYCLE_NAME28, CYCLE_NOTE28, WORD28 } from './cycle1028.ts';   // R1028 日夜輪替

// 網址、本機記的、按鍵給的「時間」：1 夜晚；2 黃昏、3 拂曉要這一頁有那兩顆（閥 r1027）；4 日夜要這一頁有那一顆（閥 r1028）；別的＝白天（0）
export const time27 = (v: unknown, dusk: boolean, cycle = false): number =>
  cycle && (v === 4 || v === '4') ? CYCLE28 : v === 1 || v === '1' || v === true ? 1 : dusk && (v === 2 || v === '2') ? DUSK27 : dusk && (v === 3 || v === '3') ? DAWN27 : 0;

// 設定頁那一列的兩顆新鍵、首頁「遭遇戰設定」那一行的名字
export const START_MIN27 = START27 / TICK_HZ / 60, FADE_MIN27 = FADE27 / TICK_HZ / 60;
export const DUSK_SUB27 = `${START_MIN27} 分後天黑`;
export const DAWN_SUB27 = `${START_MIN27} 分後天亮`;
export const NIGHT_SUB27 = '整局都黑';   // 四顆並排時「夜晚」的說明（R1026 那句長的在窄螢幕折成五行，設定頁就放不下）
export const TIME_NAME27: Record<number, string> = { 1: '夜晚', [DUSK27]: '黃昏', [DAWN27]: '拂曉', [CYCLE28]: CYCLE_NAME28 };   // R1028：日夜

// 狀態列：黃昏、拂曉的局寫還要多久天黑（天亮）、轉的時候寫還要多久全黑（全亮）、轉完寫「夜」（「白天」）；別的局沒有
const mmss = (ticks: number): string => { const s = Math.ceil(ticks / TICK_HZ); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function clock27(w: World): string | undefined {
  const l = left27(w);
  if (!l) { const c = phase28(w); return c ? `${WORD28[c.phase]}還有 ${mmss(c.ticks)}` : undefined; }   // R1028 日夜輪替：一直有倒數
  const dusk = w.rules?.night === DUSK27;
  if (l.phase === 'wait') return `${dusk ? '天黑' : '天亮'}還有 ${mmss(l.ticks)}`;
  if (l.phase === 'fade') return `${dusk ? '全黑' : '全亮'}還有 ${mmss(l.ticks)}`;
  return dusk ? '夜' : '白天';
}

// 開局說明（接在 R1026 的夜戰說明那一棒：黃昏、拂曉的局開局 10 秒內）
export const DUSK_NOTE27 = `黃昏：${START_MIN27} 分鐘後開始天黑，再 ${FADE_MIN27} 分鐘全黑；越黑看得越近（全黑剩白天的 ${SIGHT26}%），開火的那一格會亮；迫擊砲、榴彈砲的彈種多一格「照明」`;
export const DAWN_NOTE27 = `拂曉：天還黑（看得到的距離剩白天的 ${SIGHT26}%），${START_MIN27} 分鐘後開始天亮，再 ${FADE_MIN27} 分鐘全亮；迫擊砲、榴彈砲的彈種有「照明」`;
export const NOTE_TICKS27 = 10 * TICK_HZ;
export const note27 = (w: World): string | undefined =>
  w.tick >= NOTE_TICKS27 ? undefined : w.rules?.night === DUSK27 ? DUSK_NOTE27 : w.rules?.night === DAWN27 ? DAWN_NOTE27 : w.rules?.night === CYCLE28 ? CYCLE_NOTE28 : undefined;   // R1028
