// R1029 天候半路變（介面這一半）：設定頁「天候」多兩顆（晨霧／陣雨）的字、狀態列的天候倒數、提示列的開局說明與換段那一刻的話。
// 模擬那一半在 src/sim/weather1029.ts。這個檔只 import 模擬的檔：src/ui/weather056.ts 的 wx56、note56 叫這裡（反過來會繞一圈）。卡面：docs/tasks/R1029-天候半路變.md
import { MORNING29, SHOWER29, FOG_HOLD29, LIFT29, CLEAR_CELLS29, RAIN_HOLD29, DRY29, left29 } from '../sim/weather1029.ts';
import { FOG_SIGHT56, RAIN_SIGHT56, RAIN_MUD56 } from '../sim/weather056.ts';
import { SUB, TICK_HZ, type World } from '../sim/world.ts';
import { CHANGING35, MANY_NOTE35, note35 } from './weather1035.ts';   // R1035 天候多變（那個檔只 import 模擬的檔）
export { MORNING29, SHOWER29 };

const MIN = 60 * TICK_HZ;

// 設定頁那兩顆、首頁「遭遇戰設定」那一行的名字
export const MORNING_NAME29 = '晨霧', SHOWER_NAME29 = '陣雨';
export const MORNING_SUB29 = `${FOG_HOLD29 / MIN} 分後散`;
export const SHOWER_SUB29 = `${RAIN_HOLD29 / MIN} 分後停`;

// 狀態列：時間在倒數（R1027 轉之前與轉的時候、R1028 一直）照時間的；不然天候還在變就寫天候的倒數；都沒有照時間的（「夜」「白天」或沒有）
export const WORD29 = { fog: '霧散', lift: '散盡', rain: '雨停', wet: '地面乾', clear: '下雨' } as const;   // clear：R1035 多變的晴（下一段是雨）
const mmss = (ticks: number): string => { const s = Math.ceil(ticks / TICK_HZ); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function clock29(w: World, time: string | undefined, on: boolean): string | undefined {
  const l = on ? left29(w) : null;
  if (!l || (time && time.includes('還有'))) return time;   // 時間的倒數都寫「…還有 m:ss」
  return `${WORD29[l.phase]}還有 ${mmss(l.ticks)}`;
}

// 開局說明（ui/weather056.ts 的 note56 那一棒，跟霧、雨的同一個時刻說）
export const MORNING_NOTE29 = `晨霧：開頭 ${FOG_HOLD29 / MIN} 分鐘每個人最多只看得到 ${FOG_SIGHT56 / SUB} 格、飛機不飛；之後 ${LIFT29 / MIN} 分鐘裡慢慢散開，散盡了飛機才飛`;
export const SHOWER_NOTE29 = `陣雨：下 ${RAIN_HOLD29 / MIN} 分鐘（看得到的距離剩 ${RAIN_SIGHT56}%，路以外踩成泥、速度剩 ${RAIN_MUD56}%）；停了以後地面還要 ${DRY29 / MIN} 分鐘才乾`;
export const start29 = (wx: number | undefined): string | undefined => (wx === MORNING29 ? MORNING_NOTE29 : wx === SHOWER29 ? SHOWER_NOTE29 : wx === CHANGING35 ? MANY_NOTE35 : undefined);   // R1035 多變

// 換段那一刻各說 10 秒：霧開始散、散盡、雨停、地面乾
export const LIFT_NOTE29 = `霧開始散了：看得到的距離一點一點變遠（${LIFT29 / MIN} 分鐘後到 ${CLEAR_CELLS29} 格就散盡）`;
export const CLEAR_NOTE29 = '霧散盡了：看得跟晴天一樣遠，飛機可以叫了';
export const STOP_NOTE29 = `雨停了：看得跟晴天一樣遠；路以外還是泥，${DRY29 / MIN} 分鐘後才乾`;
export const DRY_NOTE29 = '地面乾了：路以外走得跟晴天一樣快';
export const NOTE_TICKS29 = 10 * TICK_HZ;
const at = (t: number, from: number): boolean => t >= from && t < from + NOTE_TICKS29;
export function note29(w: World): string | undefined {
  const v = w.rules?.weather, t = w.tick;
  if (v === MORNING29) return at(t, FOG_HOLD29) ? LIFT_NOTE29 : at(t, FOG_HOLD29 + LIFT29) ? CLEAR_NOTE29 : undefined;
  if (v === SHOWER29) return at(t, RAIN_HOLD29) ? STOP_NOTE29 : at(t, RAIN_HOLD29 + DRY29) ? DRY_NOTE29 : undefined;
  if (v === CHANGING35) return note35(w);   // R1035 多變：每一輪五個時刻
  return undefined;
}
