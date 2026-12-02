// R1018 戰役：海岸防守的 landing 指令帶 stage＝1–3 才有（w.landing.stage）。每一段只打 WAVES15 的幾列；第 2、3 段開局就有敵人在岸上，
// 而且可以帶上一段活下來的兵（carry：開局的裝甲連換成這些）。只用整數、不抽亂數。卡面：docs/tasks/R1018-戰役.md（數字暫定：先內容與模式）。
import { HYTHE_BRIDGES, MARTELLO } from './hytheMap.ts';
import { spread16, AROUND16 } from './airborne1016.ts';
import { KINDS17 } from './homeDefence1017.ts';
import {
  SUB, SIDE_PLAYER, SIDE_ENEMY, UNIT_KINDS, UK_INFANTRY, UK_MG, UK_ATGUN, UK_TANK, UK_MORTAR, UK_ZOMBIE, UK_BARGE, ORD_IDLE,
  center, cellOf, cellIdx, blocks, inGrid, sea15, type World, type Unit,
} from './world.ts';

export const CARRY18 = 40;    // 最多帶幾個上一段活下來的兵
export const BRIDGE18 = 7;    // 第 2 段：橋往內陸幾格（R1016 的空降場 5 格再往內 2 格：碉堡的 5 格射程外）
export const BEACH18 = 1;     // 第 3 段：圓形砲塔往內陸幾格（還在沙灘上：x＋z＝32）
export const CORNER18 = 3;    // 帶來的兵不站右下角這幾格見方（指揮部放在那裡，eco.ts 的 hqSpot）
const I = UK_INFANTRY, M = UK_MG, G = UK_ATGUN, T = UK_TANK, P = UK_MORTAR;
const bridge = (b: number, kinds: readonly number[]) => [HYTHE_BRIDGES[b][0] + BRIDGE18, HYTHE_BRIDGES[b][1] + BRIDGE18, kinds] as const;
const beach = (m: number, kinds: readonly number[]) => [MARTELLO[m][0] + BEACH18, MARTELLO[m][1] + BEACH18, kinds] as const;
// 每一段：[第一波, 最後一波（不含）, 開局就在岸上的敵人（每一群：中心格 x, z, 種類；同一群沿著跟海岸平行的線排開）]——WAVES15 的列，0 起算
export const STAGES18: readonly (readonly [number, number, readonly (readonly [number, number, readonly number[]])[]])[] = [
  [0, 3, []],                                                                          // 1 灘頭：第 1–3 波
  [3, 5, [bridge(2, [I, I, M, G]), bridge(1, [I, I]), bridge(3, [I, I, M])]],          // 2 運河橋：第 4–5 波；前一晚落下的傘兵守著三座橋的內陸那一頭
  [5, 8, [beach(0, [I, I, M]), beach(1, [I, T, P]), beach(2, [I, I, M])]],             // 3 停止線：第 6–8 波；三座圓形砲塔旁的沙灘已經站穩
];

// 段名（畫面上的字；中性的說法）；狀態列、存檔標題用「戰役 2／3 · 運河橋」
export const STAGE_NAMES18: readonly string[] = ['灘頭', '運河橋', '停止線'];
export const stageTitle18 = (stage: number): string => `戰役 ${stage}／${STAGES18.length} · ${STAGE_NAMES18[stage - 1]}`;

// 第幾波到第幾波（沒有 stage＝整場：0 到 waves）
export const first18 = (s: { stage?: number }): number => (s.stage ? STAGES18[s.stage - 1][0] : 0);
export const last18 = (s: { stage?: number }, waves: number): number => (s.stage ? STAGES18[s.stage - 1][1] : waves);
// 開局的敵人守著：這一段的第一波還沒出發（出發之後的守著照 R1015：船還在海上）
export const hold18 = (s: { stage?: number; wave: number }): boolean => !!s.stage && s.wave === STAGES18[s.stage - 1][0];

// 帶得了的兵：真的兵種（不收喪屍、駁船），50、51 要帶 hd；只有第 2、3 段、最多 CARRY18 個
export const carryKind18 = (k: unknown, hd: unknown): boolean => typeof k === 'number' && Number.isInteger(k) && k >= 0 && k < UNIT_KINDS.length && k !== UK_ZOMBIE && k !== UK_BARGE && (hd === 1 || !KINDS17.includes(k));
export const carryOk18 = (stage: unknown, carry: unknown, hd: unknown): boolean =>
  carry === undefined || ((stage === 2 || stage === 3) && Array.isArray(carry) && carry.length <= CARRY18 && carry.every(k => carryKind18(k, hd)));
// 連線檢查（commandCheck.ts 的 landing）
export const stageCmdOk18 = (c: Record<string, unknown>): boolean => (c.stage === undefined || c.stage === 1 || c.stage === 2 || c.stage === 3) && carryOk18(c.stage, c.carry, c.hd);

const kill = (u: Unit): void => { u.alive = false; u.hp = 0; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; };
function spawn(w: World, side: number, kind: number, x: number, z: number): void {
  const id = w.units.length + 1;
  w.units.push({ id, side, kind, x: center(x), z: center(z), hp: UNIT_KINDS[kind].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB });
  w.events.push({ e: 'spawn', unit: id, x: center(x), z: center(z) });
}

// startLanding（landing1015.ts）做完 R1015 的拿掉之後、建 w.landing 之前叫：還站著的開局裝甲連也拿掉，換成 carry 的兵；回傳 [拿掉幾個（算進 cut）, 放了幾個]。
// 前幾個站在裝甲連原本那幾格（照編號），多的從 (n−9, n−9) 一圈一圈往外找：不站海、房子、開局單位站過的格、右下角指揮部那一塊
export function carry18(w: World, kinds: readonly number[]): [number, number] {
  const spots: [number, number][] = [], used = new Set<number>(), n = w.n;
  for (const u of w.units) used.add(cellIdx(w, cellOf(u.x), cellOf(u.z)));
  let cut = 0;
  for (const u of w.units) if (u.alive && u.side === SIDE_PLAYER) { spots.push([cellOf(u.x), cellOf(u.z)]); kill(u); cut++; }
  const ax = n - 9, az = n - 9;
  for (let r = 1; spots.length < kinds.length && r < n; r++) {
    for (let z = az - r; z <= az + r; z++) for (let x = ax - r; x <= ax + r; x++) {
      if (spots.length >= kinds.length || Math.max(Math.abs(x - ax), Math.abs(z - az)) !== r) continue;
      if (!inGrid(w, x, z) || blocks(w, x, z) || sea15(w, x, z) || used.has(cellIdx(w, x, z)) || (x >= n - CORNER18 && z >= n - CORNER18)) continue;
      used.add(cellIdx(w, x, z)); spots.push([x, z]);
    }
  }
  const placed = Math.min(kinds.length, spots.length);   // 128 格的海斯一定放得下（守衛釘著 40 個）
  for (let i = 0; i < placed; i++) spawn(w, SIDE_PLAYER, kinds[i], spots[i][0], spots[i][1]);
  return [cut, placed];
}

// startLanding 建好 w.landing（與空降、本土防衛隊）之後叫：記下第幾段、從那一段的第一波開始、放開局就在岸上的敵人
export function start18(w: World, stage: number, carried?: number): void {
  const s = w.landing!, [first, , foes] = STAGES18[stage - 1];
  s.stage = stage as 1 | 2 | 3; s.wave = first;
  if (carried !== undefined) s.carried = carried;
  const used = new Set(w.units.filter(u => u.alive).map(u => cellIdx(w, cellOf(u.x), cellOf(u.z))));
  for (const [cx, cz, kinds] of foes) kinds.forEach((k, i) => {
    const o = spread16(i, kinds.length), x0 = cx + o, z0 = cz - o;
    const at = AROUND16.find(([dx, dz]) => inGrid(w, x0 + dx, z0 + dz) && !blocks(w, x0 + dx, z0 + dz) && !sea15(w, x0 + dx, z0 + dz) && !used.has(cellIdx(w, x0 + dx, z0 + dz)));
    if (!at) return;   // 旁邊八格都擋著：這一個不放（海斯上不會發生，守衛釘著每一個都放得下）
    used.add(cellIdx(w, x0 + at[0], z0 + at[1]));
    spawn(w, SIDE_ENEMY, k, x0 + at[0], z0 + at[1]);
  });
}

// 頁面送指令（main.ts）：照世界寫回 stage 與 carry（帶來的兵就是開局編號 from−carried+1 到 from 那幾個）
export function landCmd18(w: World): { stage?: number; carry?: number[] } {
  const s = w.landing;
  if (!s?.stage) return {};
  return { stage: s.stage, ...(s.carried !== undefined ? { carry: w.units.slice(s.from - s.carried, s.from).map(u => u.kind) } : {}) };
}

// 存檔（landing1015.ts 的 landOk）：stage 只能 1–3；carried 只在第 2、3 段、不比 from 多；波數在那一段的範圍裡
export function land18Ok(l: Record<string, unknown>): boolean {
  const st = l.stage, c = l.carried;
  if (st === undefined) return c === undefined;
  if (st !== 1 && st !== 2 && st !== 3) return false;
  const [first, last] = STAGES18[st - 1], wave = l.wave as number;
  return wave >= first && wave <= last && (c === undefined || ((st === 2 || st === 3) && Number.isInteger(c) && (c as number) >= 0 && (c as number) <= CARRY18 && (c as number) <= (l.from as number)));
}
