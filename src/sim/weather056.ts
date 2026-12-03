// R056 天候（rules 指令帶 weather＝1 霧、2 雨才有：w.rules.weather）。整局不變；跟 night（R1026、R1027）可以一起帶。
// 霧：每個看的人看得到的距離最多 FOG_SIGHT56（照亮的地方也一樣）；叫不了飛機（air93.ts 的 call93）。
// 雨：看得到的距離剩 RAIN_SIGHT56%；路與瓦礫以外的地面速度倍率再乘 RAIN_MUD56%（world.ts 的 speedPct；常數放在那裡，這裡轉出）。
// 只用整數、不抽亂數。這個檔只 import world.ts。卡面：docs/tasks/R056-天候.md（數字暫定：先內容與模式，平衡之後再量）。
import { SUB, type World } from './world.ts';
export { RAIN_MUD56 } from './world.ts';

export const FOG56 = 1, RAIN56 = 2;          // rules.weather 的兩種值
export const FOG_SIGHT56 = 3 * SUB;          // 霧裡最多看 3 格（300 公尺；卡面出處 1、2）
export const RAIN_SIGHT56 = 80;              // 雨裡看得到白天的八成（卡面出處 4）

export const weather56 = (w: World): number => w.rules?.weather ?? 0;
export const fog56 = (w: World): boolean => w.rules?.weather === FOG56;

// 天候下看得到的距離（r＝白天的、含站高）：霧取小、雨打八成、晴照舊。spotted() 另一行獨立檢查，跟夜裡那一行兩個都過才看得到
export const sight56 = (r: number, weather: number): number =>
  weather === FOG56 ? Math.min(r, FOG_SIGHT56) : weather === RAIN56 ? Math.floor((r * RAIN_SIGHT56) / 100) : r;

// 存檔讀回：weather 只有 1、2
export function ok56(r: Record<string, unknown>): boolean {
  const rules = r.rules as { weather?: unknown } | undefined;
  return rules?.weather === undefined || rules.weather === FOG56 || rules.weather === RAIN56;
}
