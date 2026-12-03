// R1030 攻堅的電腦（第五版，新局預設）：有 w.assault 的局、守的那一方（敵方）才走得到；沒有攻堅的局這裡一行都不會走到，第五版照舊。
// 守軍（開局放在戰壕裡的那幾個）：前面的戰術看不到它們（不跟著出擊、不被叫去集結）。
//   攻方的人進了戰壕那一圈以內（離指揮部佔地不到 TRENCH30 格）、看得到：打最近的那個（反擊）；
//   不然離崗位超過 POST30 格就走回去；在崗位上就停著——看得到、打得到的照樣自己開火（step.ts 的 fireUnit 每一步替每個單位挑目標）。
// 其他兵照第五版該怎麼打就怎麼打。玩家那一方（電腦對電腦時攻的那一方）照第五版，不歸這裡管。
// R1031 堅守：守方是玩家（def30），電腦對電腦時玩家那一方的守軍照一樣的守法；敵方那一方不歸這裡管。
// 整數、決定性、不抽 World.rng。卡面：docs/tasks/R1030-攻堅.md、docs/tasks/R1031-堅守.md。
import { dist } from './math.ts';
import { hqAlive } from './eco.ts';
import type { AiCmd } from './ai.ts';
import { TRENCH30, def30, ring30 } from './assault1030.ts';
import { ORD_ATTACK, ORD_IDLE, ORD_MOVE, cellOf, type AiState, type Unit, type World } from './world.ts';

export const POST30 = 1;   // 離崗位超過幾格（八方向）就走回去

// 前面的戰術看不到的：守軍（死了的也在裡面，本來就不會被挑）。不是攻堅、不是守方＝null（照第五版原本的）
export const away30 = (w: World, st: AiState): Set<number> | null => (w.assault && st.side === def30(w) ? new Set(w.assault.guards.map(g => g.id)) : null);

// aiThink2 合起來之前呼叫（跟 convoy24、points22 同一個位置）；seen＝這一方看得到的敵人
export function assault30(w: World, st: AiState, seen: Unit[], override: Map<number, AiCmd | null>): void {
  const s = w.assault, hq = hqAlive(w, st.side);
  if (!s || st.side !== def30(w) || !hq) return;
  const side = st.side, inside = seen.filter(t => ring30(hq, cellOf(t.x), cellOf(t.z)) < TRENCH30);
  for (const g of s.guards) {
    const u = w.units[g.id - 1];
    if (!u || !u.alive || u.ride || u.towBy) continue;
    const t = inside.slice().sort((a, b) => dist(u.x, u.z, a.x, a.z) - dist(u.x, u.z, b.x, b.z) || a.id - b.id)[0];
    if (t) { override.set(u.id, u.order === ORD_ATTACK && u.target === t.id ? null : { t: 'attack', side, ids: [u.id], target: t.id }); continue; }
    if (Math.max(Math.abs(cellOf(u.x) - g.x), Math.abs(cellOf(u.z) - g.z)) > POST30) {
      const going = u.order === ORD_MOVE && u.tx === g.x && u.tz === g.z && u.pathIdx < u.path.length;
      override.set(u.id, going ? null : { t: 'move', side, ids: [u.id], x: g.x, z: g.z });
      continue;
    }
    override.set(u.id, u.order === ORD_IDLE ? null : { t: 'stop', side, ids: [u.id] });
  }
}
