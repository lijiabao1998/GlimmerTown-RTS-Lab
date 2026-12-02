// R1020 車輛部位損傷的畫面（只讀模擬，不改）：斷了履帶的車冒淡灰的煙、壞了引擎的冒黑煙（每台每 0.6 秒一團；引擎的飄得高一點、久一點）。
// 乘員用步兵的小人畫（section89.ts 的 CROWD89）；歸建的乘員不畫（battle.ts 的 visibleUnit 問 home20）。不加新的網格。
import type { Pool } from './fx.ts';
import { PART_TRACK, PART_ENGINE } from '../sim/parts1020.ts';
import type { Unit } from '../sim/world.ts';
import { SIDE_PLAYER } from '../side.ts';

const last = new Map<number, number>();   // 每台車上一團煙是第幾個 0.6 秒
export const SMOKE20 = 0.6;

export function partsFx20(puff: Pool | null, u: Unit, x: number, z: number, t: number): void {
  if (!puff || !u.alive || !u.pd || !(u.pd & (PART_TRACK | PART_ENGINE))) return;
  const slot = Math.floor(t / SMOKE20);
  if (last.get(u.id) === slot) return;
  last.set(u.id, slot);
  const eng = (u.pd & PART_ENGINE) !== 0;
  puff.spawn({ x: x - 0.15, y: 0.28, z: z + 0.1, vy: eng ? 0.4 : 0.16, t0: t, life: eng ? 2.4 : 1.4, s0: 0.07, s1: eng ? 0.38 : 0.22, c0: eng ? 0x35312c : 0x8c867b, c1: eng ? 0x67625b : 0xaaa498, fog: u.side !== SIDE_PLAYER });
}
