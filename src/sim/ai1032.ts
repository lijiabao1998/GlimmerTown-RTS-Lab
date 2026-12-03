// R1032 突襲的電腦（第五版，新局預設）：有 w.raid 的局才走得到；沒有突襲的局這裡一行都不會走到，第五版照舊。
// 敵方：砲與守衛前面的戰術看不到（不跟著出擊）。玩家的人進了那門砲 ALERT32 格以內、看得到：守衛打最近的那個；
//   不然離崗位超過 POST32 格就走回去；在崗位上就停著（看得到、打得到的照樣自己開火）。砲不動。
// 玩家那一方（電腦對電腦時）：突擊隊前面的戰術看不到；還有砲：全隊去打離玩家指揮部最近、還在的那一門
//   （那門砲 ALERT32 格以內看得到的敵人先打，離自己最近的那個）；砲都沒了：每個人走回出發那一格。
// 整數、決定性、不抽 World.rng。卡面：docs/tasks/R1032-突襲.md
import { dist } from './math.ts';
import { hqAlive } from './eco.ts';
import type { AiCmd } from './ai.ts';
import type { Post32 } from './raid1032.ts';
import { away33 } from './ai1033.ts';   // R1033 警報
import { ORD_ATTACK, ORD_IDLE, ORD_MOVE, SIDE_PLAYER, SUB, cellOf, type AiState, type Unit, type World } from './world.ts';

export const ALERT32 = 6;   // 離砲幾格以內的敵人要打（八方向）
export const POST32 = 1;    // 離崗位超過幾格（八方向）就走回去

const near = (u: { x: number; z: number }, p: { x: number; z: number }): number => Math.max(Math.abs(cellOf(u.x) - p.x), Math.abs(cellOf(u.z) - p.z));
const ok = (u: Unit | undefined): u is Unit => !!u && u.alive && !u.ride && !u.towBy;

// 前面的戰術看不到的：玩家那一方是突擊隊，敵方是砲與守衛（死了的也在裡面，本來就不會被挑）
export const away32 = (w: World, st: AiState): Set<number> | null =>
  w.raid ? new Set([...(st.side === SIDE_PLAYER ? w.raid.team : [...w.raid.guns, ...w.raid.guards]).map(p => p.id), ...(st.side === SIDE_PLAYER ? [] : away33(w))]) : null;   // R1033：巡邏與援兵也不歸前面的戰術

function attack(override: Map<number, AiCmd | null>, side: number, u: Unit, t: Unit): void {
  override.set(u.id, u.order === ORD_ATTACK && u.target === t.id ? null : { t: 'attack', side, ids: [u.id], target: t.id });
}
function goBack(override: Map<number, AiCmd | null>, side: number, u: Unit, p: Post32, slack: number): void {
  if (near(u, p) > slack) {
    const going = u.order === ORD_MOVE && u.tx === p.x && u.tz === p.z && u.pathIdx < u.path.length;
    override.set(u.id, going ? null : { t: 'move', side, ids: [u.id], x: p.x, z: p.z });
  } else override.set(u.id, u.order === ORD_IDLE ? null : { t: 'stop', side, ids: [u.id] });
}
const closest = (u: Unit, list: Unit[]): Unit | undefined => list.slice().sort((a, b) => dist(u.x, u.z, a.x, a.z) - dist(u.x, u.z, b.x, b.z) || a.id - b.id)[0];

// aiThink2 合起來之前呼叫（跟 assault30 同一個位置）；seen＝這一方看得到的敵人
export function raid32(w: World, st: AiState, seen: Unit[], override: Map<number, AiCmd | null>): void {
  const s = w.raid;
  if (!s) return;
  const side = st.side;
  if (side !== SIDE_PLAYER) {
    for (const g of s.guards) {
      const u = w.units[g.id - 1], gun = s.guns[g.gun];
      if (!ok(u) || !gun) continue;
      const t = closest(u, seen.filter(e => near(e, gun) <= ALERT32));
      if (t) attack(override, side, u, t); else goBack(override, side, u, g, POST32);
    }
    return;
  }
  const hq = hqAlive(w, SIDE_PLAYER), guns = s.guns.map(p => w.units[p.id - 1]).filter(ok);
  const goal = hq ? guns.sort((a, b) => dist(a.x, a.z, hq.x * SUB, hq.z * SUB) - dist(b.x, b.z, hq.x * SUB, hq.z * SUB) || a.id - b.id)[0] : guns[0];
  const at = goal ? { x: cellOf(goal.x), z: cellOf(goal.z) } : null, foes = at ? seen.filter(e => near(e, at) <= ALERT32) : [];
  for (const p of s.team) {
    const u = w.units[p.id - 1];
    if (!ok(u)) continue;
    if (goal) attack(override, side, u, closest(u, foes) ?? goal); else goBack(override, side, u, p, 0);
  }
}
