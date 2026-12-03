// R056 天候（介面這一半）：設定頁「天候：晴／霧／雨」、開新局的 rules 指令帶 weather、網址 weather=1、2、開局那句說明、空中鍵的「霧裡不飛」。
// 模擬那一半在 src/sim/weather056.ts。這個檔只 import 模擬的檔（night1026.ts、tech50.ts、air93.ts 都會用到這裡，反過來不 import 它們）。卡面：docs/tasks/R056-天候.md
import type { RulesCmd } from '../sim/rules.ts';
import { FOG56, RAIN56, FOG_SIGHT56, RAIN_SIGHT56, RAIN_MUD56 } from '../sim/weather056.ts';
import { SUB, TICK_HZ, type World } from '../sim/world.ts';

// 網址、本機記的、按鍵給的「天候」：1 霧、2 雨；別的＝晴（0）
export const wx56 = (v: unknown): number => (v === 1 || v === '1' ? FOG56 : v === 2 || v === '2' ? RAIN56 : 0);

// 開新局：選了霧、雨就帶 weather（沒有別的規則時自己成一條 rules 指令）；閥關著原樣
export const withWeather56 = (cmd: RulesCmd | undefined, weather: number, on: boolean): RulesCmd | undefined =>
  on && weather ? { ...(cmd ?? { t: 'rules' }), weather } : cmd;

// 設定頁那一列與首頁「遭遇戰設定」那一行
export const WX_ROW56 = '天候';
export const CLEAR_SUB56 = '照舊';
export const FOG_SUB56 = `只看 ${FOG_SIGHT56 / SUB} 格`;
export const RAIN_SUB56 = '路外變慢';
export const WX_NAME56: Record<number, string> = { [FOG56]: '霧', [RAIN56]: '雨' };
export const wxSummary56 = (weather: number): string => (WX_NAME56[weather] ? ` · ${WX_NAME56[weather]}` : '');

// 空中鍵（ui/air93.ts 的 why93）：霧裡寫這句
export const NO_FLY56 = '霧裡不飛';

// 開局說明（提示列最後一棒，接在 R1026、R1027 的時間說明後面）：沒有時間的局開局 10 秒內說；有時間的局等時間那句說完（第 10–20 秒）再說
export const FOG_NOTE56 = `起霧：每個人最多只看得到 ${FOG_SIGHT56 / SUB} 格（照明彈照著也一樣），飛機不飛`;
export const RAIN_NOTE56 = `下雨：路以外的地面踩成泥，走得慢（速度剩 ${RAIN_MUD56}%），看得到的距離剩 ${RAIN_SIGHT56}%`;
export const NOTE_TICKS56 = 10 * TICK_HZ;
export function note56(w: World): string | undefined {
  const t0 = w.rules?.night ? NOTE_TICKS56 : 0, wx = w.rules?.weather;
  if (w.tick < t0 || w.tick >= t0 + NOTE_TICKS56) return undefined;
  return wx === FOG56 ? FOG_NOTE56 : wx === RAIN56 ? RAIN_NOTE56 : undefined;
}
