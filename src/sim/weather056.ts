// R056 天候（rules 指令帶 weather＝1 霧、2 雨才有：w.rules.weather）。整局不變；跟 night（R1026、R1027）可以一起帶。
// R1029 天候半路變：weather＝3 晨霧、4 陣雨照步數換成霧、霧在散、雨、晴（weather1029.ts）；weather56() 回的是「現在」的天候。
// 霧：每個看的人看得到的距離最多 FOG_SIGHT56（照亮的地方也一樣）；叫不了飛機（air93.ts 的 call93）。
// 雨：看得到的距離剩 RAIN_SIGHT56%；路與瓦礫以外的地面速度倍率再乘 RAIN_MUD56%（world.ts 的 speedPct；常數放在那裡，這裡轉出）。
// 只用整數、不抽亂數。這個檔只 import world.ts 與 weather1029.ts。卡面：docs/tasks/R056-天候.md（數字暫定：先內容與模式，平衡之後再量）。
import { SUB, type World } from './world.ts';
export { RAIN_MUD56 } from './world.ts';
import { now29, lifted29, fog29, LIFTING29, LIFT29, CLEAR_CELLS29, MORNING29, SHOWER29 } from './weather1029.ts';   // R1029

export const FOG56 = 1, RAIN56 = 2;          // rules.weather 的兩種值
export const FOG_SIGHT56 = 3 * SUB;          // 霧裡最多看 3 格（300 公尺；卡面出處 1、2）
export const RAIN_SIGHT56 = 80;              // 雨裡看得到白天的八成（卡面出處 4）

export const weather56 = (w: World): number => now29(w.rules?.weather ?? 0, w.tick);   // R1029：晨霧、陣雨照步數換（1、2 原樣）
export const fog56 = (w: World): boolean => w.rules?.weather === FOG56 || fog29(w);   // R1029：晨霧散盡才飛

// R1029 霧在散：上限從 3 格照步數一直長到 15 格（tick＝現在第幾步）
export const lift56 = (tick: number): number => FOG_SIGHT56 + Math.floor((lifted29(tick) * (CLEAR_CELLS29 * SUB - FOG_SIGHT56)) / LIFT29);

// 天候下看得到的距離（r＝白天的、含站高）：霧取小、雨打八成、晴照舊；R1029 霧在散取 lift56。spotted() 另一行獨立檢查，跟夜裡那一行兩個都過才看得到
export const sight56 = (r: number, weather: number, tick = 0): number =>
  weather === LIFTING29 ? Math.min(r, lift56(tick)) : weather === FOG56 ? Math.min(r, FOG_SIGHT56) : weather === RAIN56 ? Math.floor((r * RAIN_SIGHT56) / 100) : r;

// 存檔讀回：weather 只有 1、2；R1029 加 3、4
export function ok56(r: Record<string, unknown>): boolean {
  const rules = r.rules as { weather?: unknown } | undefined;
  return rules?.weather === undefined || rules.weather === FOG56 || rules.weather === RAIN56 || rules.weather === MORNING29 || rules.weather === SHOWER29;
}
