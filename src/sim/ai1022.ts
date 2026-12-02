// R1022 奪點戰的電腦（第五版，新局預設）：有 w.points 的局才走得到；沒有據點的局這裡一行都不會走到，第五版照舊。
// 照 R1014 搶橋那一套推廣到三個據點：開局 1 分鐘後，照離自己指揮部由近到遠，不是自己的（或有人來搶的）據點派一組，佔下來留守。
// 整數、決定性、不抽 World.rng。敵人只用這一方看得到的（seen）；據點的狀態是公開資訊（小地圖、狀態列雙方都看得到）。
import { dist } from './math.ts';
import { hqAlive } from './eco.ts';
import type { AiCmd } from './ai.ts';
import { PICK, FIGHT_CELLS, HOME_CELLS, THREAT_CELLS } from './ai1014.ts';
import { R22, type Point22 } from './points1022.ts';
import { SUB, TICK_HZ, center, ORD_MOVE, ORD_ATTACK, type World, type Unit, type AiState } from './world.ts';

export const START22 = 60 * TICK_HZ;   // 開局 1 分鐘後才搶（遊戲設計，暫定）
export const HOLD22 = [0, 0, 1, 1];    // 難度 1／2／3：自己的據點沒人來搶時留幾個
export const SQUAD22 = [0, 1, 2, 3];   // 不是自己的、或有人來搶時派到幾個

const px = (p: Point22) => center(p.x), pz = (p: Point22) => center(p.z);
const inside = (u: Unit, p: Point22): boolean => { const dx = u.x - px(p), dz = u.z - pz(p); return dx * dx + dz * dz <= R22 * R22; };
const moving = (u: Unit): boolean => u.pathIdx < u.path.length;
const headed = (u: Unit, p: Point22): boolean => { const dx = u.tx - p.x, dz = u.tz - p.z; return u.order === ORD_MOVE && moving(u) && dx * dx + dz * dz <= 16; };
const ok = (u: Unit): boolean => PICK.includes(u.kind) && !u.ride && !u.towBy && !u.rout;

// 每個據點這一次要幾個（照據點的順序：離自己的指揮部由近到遠）；null＝不歸這裡管（開局 1 分鐘內、指揮部沒了、家裡被打）
export function want22(w: World, st: AiState, seen: Unit[]): [Point22, number][] | null {
  const s = w.points, hq = hqAlive(w, st.side), foe = 1 - st.side;
  if (!st.five || !s || !hq || w.tick < START22) return null;
  const hx = center(hq.x), hz = center(hq.z);
  if (seen.some(t => dist(t.x, t.z, hx, hz) <= HOME_CELLS * SUB)) return null;
  const order = s.pts.slice().sort((a, b) => dist(px(a), pz(a), hx, hz) - dist(px(b), pz(b), hx, hz) || s.pts.indexOf(a) - s.pts.indexOf(b));
  return order.map(p => {
    const threat = p.owner !== st.side || p.claimant === foe || seen.some(t => dist(t.x, t.z, px(p), pz(p)) <= THREAT_CELLS * SUB);
    return [p, (threat ? SQUAD22 : HOLD22)[st.level] ?? 0];
  });
}

// 每個據點的小隊：在圈裡或正走向它的，最多 want 個（圈裡站著的先、再來正走過去的、最後是路過的，平手照 id）；一個單位只歸一個據點
function squads(w: World, st: AiState, mine: Unit[], plan: [Point22, number][]): Unit[][] {
  const taken = new Set<number>();
  return plan.map(([p, want]) => {
    const rank = (u: Unit) => (inside(u, p) && u.order !== ORD_MOVE ? 0 : headed(u, p) ? 1 : 2);
    const sq = mine.filter(u => ok(u) && !taken.has(u.id) && (inside(u, p) || headed(u, p))).sort((a, b) => rank(a) - rank(b) || a.id - b.id).slice(0, want);
    for (const u of sq) taken.add(u.id);
    return sq;
  });
}

// 第一、二版的戰術都看不到的單位＝這一次各據點小隊現有的人；不歸這裡管的時候回傳 null
export function away22(w: World, st: AiState, seen: Unit[]): Set<number> | null {
  const plan = want22(w, st, seen);
  if (!plan) return null;
  return new Set(squads(w, st, w.units.filter(u => u.alive && u.side === st.side), plan).flat().map(u => u.id));
}

// aiThink2 合起來之前呼叫（跟 bridge1014 同一個位置）；mine＝這一方所有活著的單位
export function points22(w: World, st: AiState, mine: Unit[], seen: Unit[], override: Map<number, AiCmd | null>): void {
  const plan = want22(w, st, seen);
  if (!plan) return;
  const side = st.side, seenIds = new Set(seen.map(t => t.id)), sq = squads(w, st, mine, plan);
  const used = new Set(sq.flat().map(u => u.id)), busy = (u: Unit) => u.order === ORD_ATTACK && seenIds.has(u.target);
  plan.forEach(([p, want], i) => {   // 補人：照離據點的距離挑最近的、手上沒有在打看得到的敵人的（平手照 id）
    if (sq[i].length >= want) return;
    const extra = mine.filter(u => ok(u) && !used.has(u.id) && !busy(u)).sort((a, b) => dist(a.x, a.z, px(p), pz(p)) - dist(b.x, b.z, px(p), pz(p)) || a.id - b.id).slice(0, want - sq[i].length);
    for (const u of extra) { used.add(u.id); sq[i].push(u); }
  });
  plan.forEach(([p], i) => {
    const near = seen.filter(t => dist(t.x, t.z, px(p), pz(p)) <= FIGHT_CELLS * SUB), go: number[] = [];
    for (const u of sq[i]) {
      if (inside(u, p)) {
        const t = near.slice().sort((a, b) => dist(u.x, u.z, a.x, a.z) - dist(u.x, u.z, b.x, b.z) || a.id - b.id)[0];
        if (t) override.set(u.id, u.order === ORD_ATTACK && u.target === t.id ? null : { t: 'attack', side, ids: [u.id], target: t.id });
        else if (moving(u) && !headed(u, p)) override.set(u.id, { t: 'stop', side, ids: [u.id] });
        else override.set(u.id, null);
      } else if (headed(u, p)) override.set(u.id, null);
      else go.push(u.id);
    }
    if (go.length) { const cmd: AiCmd = { t: 'move', side, ids: go, x: p.x, z: p.z }; for (const id of go) override.set(id, cmd); }
  });
}
