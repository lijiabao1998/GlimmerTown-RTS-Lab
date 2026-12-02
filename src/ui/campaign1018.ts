// R1018 戰役（頁面那一半）：段的名字、本機的進度（下一段打第幾段、帶什麼兵）、網址的 stage、戰報的「下一段」。
// 進度只是本機的方便：壞的、讀不懂的當沒有；模擬只看 landing 指令裡的 stage 與 carry（重播、存檔都不讀這裡）。卡面：docs/tasks/R1018-戰役.md。
import { STAGES18, CARRY18, carryKind18, STAGE_NAMES18, stageTitle18 } from '../sim/campaign1018.ts';
export { STAGE_NAMES18, stageTitle18 };   // 段名放在模擬那一份（saveGame.ts 的守衛只複製 src/sim 與它自己）
import { DROPS16 } from '../sim/airborne1016.ts';
import type { World } from '../sim/world.ts';
import { SIDE_PLAYER } from '../side.ts';   // R085：介面的「我方」從 side.ts 來（戰役只有單人）

export const KEY18 = 'rts.campaign.v1';
export interface Progress18 { v: 1; stage: number; carry: number[] }

// 讀進度：v＝1、stage 1–3、carry 是 40 個以內的真兵種（第 1 段不帶兵）；不然當沒有
export function parseProgress18(raw: string | null): Progress18 | null {
  try {
    const p = raw ? JSON.parse(raw) as Record<string, unknown> : null;
    if (!p || typeof p !== 'object' || p.v !== 1 || (p.stage !== 1 && p.stage !== 2 && p.stage !== 3) || !Array.isArray(p.carry) || p.carry.length > CARRY18 || (p.stage === 1 && p.carry.length) || !p.carry.every(k => carryKind18(k, 1))) return null;
    return { v: 1, stage: p.stage, carry: p.carry.slice() as number[] };
  } catch { return null; }
}
export function readProgress18(): Progress18 | null {
  try { return parseProgress18(localStorage.getItem(KEY18)); } catch { return null; }
}
export function writeProgress18(p: Progress18 | null): void {
  try { if (p) localStorage.setItem(KEY18, JSON.stringify(p)); else localStorage.removeItem(KEY18); } catch { /* 存不了就算了：只是方便 */ }
}

// 網址的 stage（1–3），閥關著或不是海岸防守就沒有
export const stageParam18 = (q: URLSearchParams, on: boolean): number => {
  const s = on && q.get('mode') === 'landing' ? Number(q.get('stage')) : 0;
  return s === 1 || s === 2 || s === 3 ? s : 0;
};
// 開局要送的：[stage, carry]——進度存的正好是這一段才帶兵（第 2、3 段）
export function landingArgs18(q: URLSearchParams, on: boolean): [number?, number[]?] {
  const st = stageParam18(q, on);
  if (!st) return [];
  const p = readProgress18();
  return st >= 2 && p?.stage === st ? [st, p.carry] : [st];
}

// 這一段守住時活著的我方兵（照編號、最多 40 個）：下一段帶過去
export const survivors18 = (w: World): number[] => w.units.filter(u => u.alive && u.side === SIDE_PLAYER && carryKind18(u.kind, w.landing?.hd)).slice(0, CARRY18).map(u => u.kind);

// 戰報按鈕：去第 n 段（carry＝帶過去的兵；從第 1 段開始就把進度清掉），改網址參數（頁面接著重開布陣）
export function goStage18(q: URLSearchParams, n: number, carry?: number[]): void {
  writeProgress18(n === 1 ? null : { v: 1, stage: n, carry: carry ?? [] });
  q.set('mode', 'landing'); q.set('stage', String(n));
}
// 戰役鍵：開著就關（留在海岸防守），關著就從進度那一段開始（沒有就第 1 段）
export function toggleStage18(q: URLSearchParams): void {
  if (stageParam18(q, true)) { q.delete('stage'); return; }
  q.set('mode', 'landing'); q.set('stage', String(readProgress18()?.stage ?? 1));
}

// 開局說明（startOrder.ts）：這一段打幾波、開局有什麼、哪一波有空降（drop＝帶空降的海岸防守）
export function stageGoal18(stage: number, drop: boolean): string {
  const [first, last] = STAGES18[stage - 1], n = last - first, a = Object.keys(DROPS16).map(Number).find(i => i >= first && i < last), air = drop && a !== undefined ? `（第 ${a - first + 1} 波另有空降）` : '';
  if (stage === 1) return `敵軍坐登陸駁船從左上的海上搶灘，這一段 ${n} 波${air}。守住指揮部、打退這 ${n} 波就守住灘頭；活下來的兵帶到下一段。`;
  if (stage === 2) return `前一晚落下的傘兵守著運河三座橋的內陸那一頭，等海上的援兵會合（第一波上岸之前不動）；這一段 ${n} 波${air}。清掉橋頭、守住指揮部就守住運河橋；活下來的兵帶到下一段。`;
  return `敵人在三座圓形砲塔旁的沙灘站穩了（步兵、機槍、一輛戰車、一門迫擊砲），等最後 ${n} 波上岸一起往運河推${air}。守住指揮部、全部打退就打完戰役。`;
}
