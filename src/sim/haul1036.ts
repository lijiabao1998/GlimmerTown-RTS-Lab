// R1036 搶運：雙方各有一支車隊。w.convoy 是我方的（同 R1024 護送），w.rival 是敵方的（同 R1034 伏擊，ambush＝1）。
// 新局送 { t: 'haul' } 才有（第 0 步、eco 之後；跟護送、伏擊同樣的互斥，突襲、攻堅、堅守先到的局也不套）；沒有 w.rival 的世界這裡一行都不會走到。
// 兩支同一刻出車（開戰 60 秒、之後每 30 秒）；我方單數台從 (n−1, 0) 那一角，敵方倒過來從 (0, n−1) 那一角——w.rival.gates 照 [(0, n−1) 旁, (n−1, 0) 旁] 排，
// 出車照舊拿 gates[台數 % 2]，所以同一刻兩邊從不同的角進場。送到、被毀、勝負每一支照 convoy1024.ts 的 step24 算（step.ts 先算 w.convoy、再算 w.rival）。
// 整數、決定性、不抽 World.rng。卡面：docs/tasks/R1036-搶運.md。
import { FIRST24, gates24, ok24, start24, type Convoy24 } from './convoy1024.ts';
import type { World } from './world.ts';

export function start36(w: World): void {
  if (w.tick !== 0 || !w.eco || w.sandbox || w.zombies || w.landing || w.bridgehead || w.points || w.convoy || w.raid || w.assault) return;
  const mine = gates24(w), theirs = gates24(w, true);
  if (!mine || !theirs) return;   // 兩邊都找得到進場點與終點才開局
  start24(w);
  if (!w.convoy) return;
  w.rival = { gates: [theirs.gates[1], theirs.gates[0]], goal: theirs.goal, next: FIRST24, trucks: [], delivered: 0, lost: 0, ambush: 1 };
}

// 存檔檢查：沒有 w.rival 就照舊；有的話 w.convoy 要在、不是伏擊，w.rival 是 ambush＝1，照 ok24 驗（卡車是敵方的、送到加被毀對得上）
export function ok36(r: Record<string, unknown>): boolean {
  if (r.rival === undefined) return true;
  const c = r.convoy as Convoy24 | undefined, s = r.rival as Convoy24 | undefined;
  if (!c || typeof c !== 'object' || c.ambush !== undefined || !s || typeof s !== 'object' || s.ambush !== 1) return false;
  return ok24({ ...r, convoy: s });
}
