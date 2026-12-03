// R1033 警報的電腦（第五版，新局預設）：有 w.raid.watch 的局才走得到；接在 raid32 後面（同一個 override，後寫的蓋前面的）。
// 巡邏：沒拉警報照步數在兩個巡邏點之間走；看得到人就打最近的。警報後看得到人打最近的，看不到回到自己那一段第一門砲旁邊。
// 守衛：警報後管的範圍從 ALERT32（6 格）變 ALERT33（10 格）；沒人可打照 raid32 走回崗位。
// 援兵：看得到人打最近的；看不到，出來後頭 SEARCH33 步走到警報那一格，之後往突擊隊出發的地方追（第一個還活著的隊員出發那一格）。
// 整數、決定性、不抽 World.rng。卡面：docs/tasks/R1033-警報.md
import { dist } from './math.ts';
import type { AiCmd } from './ai.ts';
import { HELP33, leg33 } from './watch1033.ts';
import { ORD_ATTACK, ORD_MOVE, SIDE_PLAYER, TICK_HZ, cellOf, type AiState, type Unit, type World } from './world.ts';

export const ALERT33 = 10;   // 警報後守衛管幾格（八方向）
export const SEARCH33 = 60 * TICK_HZ;   // 援兵出來後先在警報那一格附近搜多久，之後往突擊隊出發的地方追

const near = (u: { x: number; z: number }, x: number, z: number): number => Math.max(Math.abs(cellOf(u.x) - x), Math.abs(cellOf(u.z) - z));
const ok = (u: Unit | undefined): u is Unit => !!u && u.alive && !u.ride && !u.towBy;
const closest = (u: Unit, list: Unit[]): Unit | undefined => list.slice().sort((a, b) => dist(u.x, u.z, a.x, a.z) - dist(u.x, u.z, b.x, b.z) || a.id - b.id)[0];

function attack(override: Map<number, AiCmd | null>, side: number, u: Unit, t: Unit): void {
  override.set(u.id, u.order === ORD_ATTACK && u.target === t.id ? null : { t: 'attack', side, ids: [u.id], target: t.id });
}
// 走到那一格（已經在走就不重下；到了就不動）
function walk(override: Map<number, AiCmd | null>, side: number, u: Unit, x: number, z: number): void {
  if (!near(u, x, z)) { override.set(u.id, null); return; }
  const going = u.order === ORD_MOVE && u.tx === x && u.tz === z && u.pathIdx < u.path.length;
  override.set(u.id, going ? null : { t: 'move', side, ids: [u.id], x, z });
}

// 前面的戰術看不到的（加在 away32 後面）：巡邏與援兵
export const away33 = (w: World): number[] => (w.raid?.watch ? [...w.raid.watch.patrols, ...w.raid.watch.help].map(p => p.id) : []);

export function watch33(w: World, st: AiState, seen: Unit[], override: Map<number, AiCmd | null>): void {
  const s = w.raid, v = s?.watch;
  if (!s || !v || st.side === SIDE_PLAYER) return;
  const side = st.side, up = v.at >= 0;
  v.patrols.forEach(p => {
    const u = w.units[p.id - 1];
    if (!ok(u)) return;
    const t = closest(u, seen);
    if (t) { attack(override, side, u, t); return; }
    if (!up) { const [x, z] = leg33(w, p); walk(override, side, u, x, z); return; }
    walk(override, side, u, p.a[0], p.a[1]);   // 回到自己那一段的第一個巡邏點（第一門砲前面）
  });
  if (!up) return;
  for (const g of s.guards) {
    const u = w.units[g.id - 1], gun = s.guns[g.gun];
    if (!ok(u) || !gun) continue;
    const t = closest(u, seen.filter(e => near(e, gun.x, gun.z) <= ALERT33));
    if (t) attack(override, side, u, t);   // 沒人可打照 raid32 下的
  }
  const home = s.team.find(p => ok(w.units[p.id - 1]));
  for (const h of v.help) {
    const u = w.units[h.id - 1];
    if (!ok(u)) continue;
    const t = closest(u, seen);
    if (t) { attack(override, side, u, t); continue; }
    if (w.tick < v.at + HELP33 + SEARCH33) walk(override, side, u, v.ax, v.az);
    else if (home) walk(override, side, u, home.x, home.z);
  }
}
