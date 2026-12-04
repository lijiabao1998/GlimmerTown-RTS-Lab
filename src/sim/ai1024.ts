// R1024 護送的電腦（第五版，新局預設）：有 w.convoy 的局才走得到；沒有護送的局這裡一行都不會走到，第五版照舊。
// 一組（簡單 1、普通 2、困難 3 個）跟著一個「焦點」：
//   敵方（攔截）：看得到的、還在路上的卡車裡離自己指揮部最近的那台；看不到就到下一台的進場點等（還有車要來時），不然到最早那台的進場點。
//   玩家那一方（電腦對電腦時護送）：最早進場、還在路上的那台；沒有車在路上就到下一台的進場點接。
//   R1034 伏擊：兩邊對調——卡車是敵方的，敵方護送、玩家那一方（電腦對電腦時）攔截（own24）。
//   R1036 搶運：兩支車隊，每一方兩組——第一組照 w.convoy（我方的車：我方護送、敵方攔截），第二組照 w.rival（敵方的車：敵方護送、我方攔截），從第一組以外的人裡挑（rival36）。
// 小隊＝離焦點最近的那幾個能打的單位（每次想都重挑；人到了焦點旁邊自然就是最近的）。焦點附近看得到敵人就打（攔截的先打卡車），不然走到焦點旁邊。
// 自己家被打時先回防（同 R1014、R1022）。卡車不在 PICK 裡，前面的戰術本來就不會叫它（tests/convoy1024.mjs 的 ai 群看著：電腦不改車的路）。
// 整數、決定性、不抽 World.rng。卡面：docs/tasks/R1024-護送.md。
import { dist } from './math.ts';
import { hqAlive } from './eco.ts';
import type { AiCmd } from './ai.ts';
import { PICK, FIGHT_CELLS, HOME_CELLS, away1014 } from './ai1014.ts';
import { away22 } from './ai1022.ts';
import { TRUCKS24, FIRST24, ON24, onRoad24, side24 } from './convoy1024.ts';
import { away32 } from './ai1032.ts';   // R1032 突襲：突擊隊、砲與守衛不跟著前面的戰術
import { away30 } from './ai1030.ts';   // R1030 攻堅：守軍不跟著前面的戰術
import { SUB, center, ORD_MOVE, ORD_ATTACK, UK_TRUCK, type World, type Unit, type AiState } from './world.ts';

export const START24 = FIRST24;          // 第一台進場才開始管
export const SQUAD24 = [0, 1, 2, 3];     // 難度 1／2／3：一組幾個
export const NEAR24 = 3;                 // 離焦點幾格內算到了

const ok = (u: Unit): boolean => PICK.includes(u.kind) && !u.ride && !u.towBy && !u.rout;
const moving = (u: Unit): boolean => u.pathIdx < u.path.length;

// 焦點那一格；null＝不歸這裡管（不是第五版、開局第一台進場之前、指揮部沒了、家裡被打、車都出完也都不在路上）
export function focus24(w: World, st: AiState, seen: Unit[], s = w.convoy): [number, number] | null {   // R1036 搶運：s＝w.rival 是第二組
  const hq = hqAlive(w, st.side);
  if (!st.five || !s || !hq || w.tick < START24) return null;
  const hx = center(hq.x), hz = center(hq.z);
  if (seen.some(t => dist(t.x, t.z, hx, hz) <= HOME_CELLS * SUB)) return null;
  const road = onRoad24(w, s), next = s.trucks.length < TRUCKS24 ? s.gates[s.trucks.length % 2] : null;
  const cell = (u: Unit): [number, number] => [Math.floor(u.x / SUB), Math.floor(u.z / SUB)];
  if (st.side === side24(s)) return road.length ? cell(road[0]) : next;   // 護送的那一方（R1034 伏擊是敵方；R1036 搶運看是哪一支車隊）
  const ids = new Set(seen.map(t => t.id)), spotted = road.filter(u => ids.has(u.id));
  if (spotted.length) return cell(spotted.slice().sort((a, b) => dist(a.x, a.z, hx, hz) - dist(b.x, b.z, hx, hz) || a.id - b.id)[0]);
  if (next) return next;
  const first = s.trucks.find(t => t.st === ON24);
  return first ? s.gates[first.gate] : null;
}

// 小隊：離焦點最近的 want 個（平手照 id）
function squad24(w: World, st: AiState, mine: Unit[], f: [number, number]): Unit[] {
  const fx = center(f[0]), fz = center(f[1]);
  return mine.filter(ok).sort((a, b) => dist(a.x, a.z, fx, fz) - dist(b.x, b.z, fx, fz) || a.id - b.id).slice(0, SQUAD24[st.level] ?? 0);
}

// 前面的戰術看不到的：小隊
export function away24(w: World, st: AiState, seen: Unit[]): Set<number> | null {
  const f = focus24(w, st, seen), mine = w.units.filter(u => u.alive && u.side === st.side), a = f ? squad24(w, st, mine, f) : [];
  const g = w.rival ? focus24(w, st, seen, w.rival) : null, b = g ? squad24(w, st, mine.filter(u => !a.includes(u)), g) : [];   // R1036 搶運：第二組
  return f || g ? new Set([...a, ...b].map(u => u.id)) : null;
}

// 第五版：前面的戰術看不到哪些單位（護送、奪點、橋頭三種不並存；都沒有時照 R1014）。ai.ts、ai2.ts 都叫這一個
export const awayFive24 = (w: World, st: AiState, seen: Unit[]): Set<number> | null =>
  w.raid ? away32(w, st) : w.assault ? away30(w, st) : w.convoy ? away24(w, st, seen) : w.points ? away22(w, st, seen) : away1014(w, st, seen);   // R1030：攻堅跟護送、奪點、橋頭也不並存

// aiThink2 合起來之前呼叫（跟 points22 同一個位置）；mine＝這一方所有活著的單位
export function convoy24(w: World, st: AiState, mine: Unit[], seen: Unit[], override: Map<number, AiCmd | null>, s = w.convoy): void {   // R1036：s＝w.rival 由 rival36 叫
  const f = focus24(w, st, seen, s);
  if (!f || !s) return;
  const side = st.side, fx = center(f[0]), fz = center(f[1]);
  const near = seen.filter(t => dist(t.x, t.z, fx, fz) <= FIGHT_CELLS * SUB), truck = (t: Unit) => (side !== side24(s) && t.kind === UK_TRUCK ? 0 : 1);
  const go: number[] = [];
  for (const u of squad24(w, st, mine, f)) {
    const t = near.slice().sort((a, b) => truck(a) - truck(b) || dist(u.x, u.z, a.x, a.z) - dist(u.x, u.z, b.x, b.z) || a.id - b.id)[0];
    if (t) override.set(u.id, u.order === ORD_ATTACK && u.target === t.id ? null : { t: 'attack', side, ids: [u.id], target: t.id });
    else if (dist(u.x, u.z, fx, fz) <= NEAR24 * SUB) override.set(u.id, null);
    else if (u.order === ORD_MOVE && moving(u) && Math.max(Math.abs(u.tx - f[0]), Math.abs(u.tz - f[1])) <= 2) override.set(u.id, null);
    else go.push(u.id);
  }
  if (go.length) { const cmd: AiCmd = { t: 'move', side, ids: go, x: f[0], z: f[1] }; for (const id of go) override.set(id, cmd); }
}

// R1036 搶運：第二組管 w.rival（敵方的車隊：敵方護送、我方攔截），從第一組（w.convoy 那一組，跟 convoy24 挑的一樣）以外的人裡挑
export function rival36(w: World, st: AiState, mine: Unit[], seen: Unit[], override: Map<number, AiCmd | null>): void {
  if (!w.rival) return;
  const f = focus24(w, st, seen), first = f ? squad24(w, st, mine, f) : [];
  convoy24(w, st, mine.filter(u => !first.includes(u)), seen, override, w.rival);
}
