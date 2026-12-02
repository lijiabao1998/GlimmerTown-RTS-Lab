// R1015 海岸防守的畫面：海（地面貼圖的一格一格）；駁船的造型在 transportArt.ts（借坦克共用的車體網格）。
// 只讀世界、不改世界。海＝sim 的 sea15（x＋z < SEA15），岸邊那一排海格靠沙灘的兩個像素畫一道白浪。
import { SEA15 } from '../sim/world.ts';

// 一個像素的顏色：離岸越遠越深；一道道斜的浪紋；岸邊白浪
export function seaPx(x: number, z: number, px: number, py: number, PX: number, n: number): [number, number, number] {
  const far = Math.min(1, (SEA15 - 1 - x - z) / 14), streak = ((x * PX + px) + 2 * (z * PX + py)) % 9 === 0 && n > 0.45 ? 14 : 0;
  let r = 74 - 30 * far + n * 8 + streak, g = 104 - 34 * far + n * 10 + streak, b = 116 - 26 * far + n * 10 + streak;
  if (x + z === SEA15 - 1 && px + py >= 2 * PX - 4) { r = 196 + n * 20; g = 204 + n * 18; b = 202 + n * 16; }   // 白浪：靠沙灘那一角
  return [r, g, b];
}
