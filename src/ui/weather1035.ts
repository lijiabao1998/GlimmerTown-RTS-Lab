// R1035 天候多變（介面這一半）：設定頁「天候」多一顆「多變」的字、開局說明、每一輪五個換段時刻的話。狀態列的倒數照 R1029 的 clock29（模擬的 left29 碰到 6 轉到 left35）。
// 模擬那一半在 src/sim/weather1035.ts。這個檔只 import 模擬的檔：src/ui/weather1029.ts 的 start29、note29 叫這裡（反過來會繞一圈）。卡面：docs/tasks/R1035-天候多變.md
import { CHANGING35, CYCLE35, RAIN_FROM35, RAIN_TO35, FOG_FROM35, LIFT_FROM35, at35 } from '../sim/weather1035.ts';
import { LIFT29, CLEAR_CELLS29 } from '../sim/weather1029.ts';
import { FOG_SIGHT56, RAIN_SIGHT56, RAIN_MUD56 } from '../sim/weather056.ts';
import { SUB, TICK_HZ, type World } from '../sim/world.ts';
export { CHANGING35 };

const MIN = 60 * TICK_HZ;
const RAIN = (RAIN_TO35 - RAIN_FROM35) / MIN, DRY = (FOG_FROM35 - RAIN_TO35) / MIN, FOG = (LIFT_FROM35 - FOG_FROM35) / MIN;

// 設定頁那一顆、首頁「遭遇戰設定」那一行的名字
export const MANY_NAME35 = '多變';
export const MANY_SUB35 = `${CYCLE35 / MIN} 分一輪`;

// 開局說明（ui/weather056.ts 的 note56 那一棒，經 ui/weather1029.ts 的 start29）
export const MANY_NOTE35 = `天候多變：晴 ${RAIN_FROM35 / MIN} 分鐘，下雨 ${RAIN} 分鐘（停了路外再泥 ${DRY} 分鐘），起霧 ${FOG} 分鐘、${LIFT29 / MIN} 分鐘裡散開；${CYCLE35 / MIN} 分鐘一輪，一直輪下去`;

// 每一輪換段那一刻各說 10 秒：下雨、雨停、地面乾且起霧、霧開始散、霧散盡（第一輪開局不算）
export const RAIN_NOTE35 = `下雨了：路以外踩成泥（速度剩 ${RAIN_MUD56}%），看得到的距離剩 ${RAIN_SIGHT56}%；${RAIN} 分鐘後停`;
export const STOP_NOTE35 = `雨停了：看得跟晴天一樣遠；路以外還是泥，${DRY} 分鐘後才乾`;
export const FOG_NOTE35 = `地面乾了，起霧了：每個人最多只看得到 ${FOG_SIGHT56 / SUB} 格、飛機不飛；${FOG} 分鐘後開始散`;
export const LIFT_NOTE35 = `霧開始散了：看得到的距離一點一點變遠（${LIFT29 / MIN} 分鐘後到 ${CLEAR_CELLS29} 格就散盡）`;
export const CLEAR_NOTE35 = `霧散盡了：看得跟晴天一樣遠，飛機可以叫了；${RAIN_FROM35 / MIN} 分鐘後又下雨`;
export const NOTE_TICKS35 = 10 * TICK_HZ;
export function note35(w: World): string | undefined {
  if (w.rules?.weather !== CHANGING35) return undefined;
  const c = at35(w.tick), at = (from: number): boolean => c >= from && c < from + NOTE_TICKS35;
  return at(RAIN_FROM35) ? RAIN_NOTE35 : at(RAIN_TO35) ? STOP_NOTE35 : at(FOG_FROM35) ? FOG_NOTE35 : at(LIFT_FROM35) ? LIFT_NOTE35 : w.tick >= CYCLE35 && at(0) ? CLEAR_NOTE35 : undefined;
}
