// R1014 電腦第五版：搶西海斯橋頭據點（R149 的 w.bridgehead）。ai 指令帶 v＝5 才有（setAi 存成 v: 3, four: 1, five: 1）；
// 沒有據點的局這裡一行都不會走到，第五版＝第四版。卡面：docs/tasks/R1014-電腦搶橋.md。
// 整數、決定性、不抽 World.rng。敵人只用這一方看得到的（seen）；據點的狀態是地圖上的公開資訊（R149 的小地圖、狀態列雙方都看得到）。
import { dist } from './math.ts';
import { hqAlive } from './eco.ts';
import type { AiCmd } from './ai.ts';
import { BRIDGE_X, BRIDGE_Z, CAPTURE_RADIUS } from './bridgehead.ts';
import { UK_LIGHT, UK_ARMORED_CAR, UK_TANK, UK_INFANTRY, UK_MG, SUB, TICK_HZ, center, waterAt, ORD_MOVE, ORD_ATTACK, type World, type Unit, type AiState } from './world.ts';

// 量過（海斯、困難、種子 21–40 對調，對第四版）：開局就派 3 個 0 勝 27 敗、派 1 個 4 勝 18 敗——這張圖的勝負多半在開局那一場消耗戰，
// 從主力抽走的人要十幾分鐘才賺得回來（據點每 10 秒 +1，平常每秒 +1）。所以開局那一仗不分兵；平常只留一個守，有人來搶才補到 SQUAD。
export const START_TICKS = 180 * TICK_HZ;   // 開局 3 分鐘後才搶
export const HOLD = [0, 0, 1, 1];    // 難度 1／2／3：沒人來搶時守橋留幾個（簡單不搶；遊戲設計，暫定）
export const SQUAD = [0, 0, 2, 3];   // 有人來搶（對方佔著、正在佔、或橋心幾格內看得到敵人）時補到幾個
export const THREAT_CELLS = 10;      // 橋心幾格內看得到敵人算有人來搶
export const FIGHT_CELLS = 6;        // 圈裡的小隊打橋心幾格內看得到的敵人
export const HOME_CELLS = 10;        // 自己指揮部幾格內看得到敵人：這一次放掉小隊（家裡先顧）
// 挑得到的種類：直射、守得住一個點的——輕坦克、裝甲車、中坦克、步兵班，加上機槍組（要架設，但守橋本來就停著不動；便宜，常是那一個守橋的人）。
// 不挑：重坦克、突擊砲（主力最貴的）、反戰車小組（照 R1005 只打裝甲，叫它打步兵會走出圈）、驅逐戰車與各種砲（要架設、打不了近身的步兵）、觀測員、工兵、運輸車。
// R1014 審查：原本也挑反戰車小組、註解寫「跑得快、不用架設」，跟挑的不合；拿掉機槍組量過，困難種子 21–40 從 13 勝 10 敗掉到 10 勝 11 敗
export const PICK = [UK_LIGHT, UK_ARMORED_CAR, UK_TANK, UK_INFANTRY, UK_MG];

const BX = center(BRIDGE_X), BZ = center(BRIDGE_Z), R = CAPTURE_RADIUS * SUB, R2 = R * R;
// 在據點圈裡（跟 bridgehead.ts 的 bridgePresence 同一個判斷）
export const inCircle = (u: Unit): boolean => { const dx = u.x - BX, dz = u.z - BZ; return dx * dx + dz * dz <= R2; };
const moving = (u: Unit): boolean => u.pathIdx < u.path.length;
// 正拿著「走到橋上」的移動指令（目的地那一格在圈裡、路還沒走完；多個一起下時隊形會偏一兩格）
const headed = (u: Unit): boolean => { const dx = u.tx - BRIDGE_X, dz = u.tz - BRIDGE_Z; return u.order === ORD_MOVE && moving(u) && dx * dx + dz * dz <= CAPTURE_RADIUS * CAPTURE_RADIUS; };
const ok = (u: Unit): boolean => PICK.includes(u.kind) && !u.ride && !u.towBy && !u.rout;

// 這一次小隊要幾個；0＝不歸這裡管：簡單不搶、開局 3 分鐘內、沒有據點、指揮部沒了、橋斷了；家裡被打（指揮部幾格內看得到敵人）這一次放掉，照第四版用所有人
export function want1014(w: World, st: AiState, seen: Unit[]): number {
  const p = w.bridgehead, hq = hqAlive(w, st.side), foe = 1 - st.side;
  if (!st.five || !p || !hq || w.tick < START_TICKS || waterAt(w, BRIDGE_X, BRIDGE_Z)) return 0;
  const hx = center(hq.x), hz = center(hq.z);
  if (seen.some(t => dist(t.x, t.z, hx, hz) <= HOME_CELLS * SUB)) return 0;
  const threat = p.owner === foe || p.claimant === foe || seen.some(t => dist(t.x, t.z, BX, BZ) <= THREAT_CELLS * SUB);
  return (threat ? SQUAD : HOLD)[st.level] ?? 0;
}

// 小隊現有的人：在圈裡或正走向橋的，最多 want 個。在圈裡站著或在打的先、再來正走向橋的、最後是拿著別的移動指令路過圈裡的，平手照 id。
// 小隊滿了，路過的就不算（大部隊從橋上過，不扣下來）；不夠時路過的也算（它就在橋上，比誰都近）
export function held1014(mine: Unit[], want: number): Unit[] {
  const rank = (u: Unit) => (inCircle(u) && u.order !== ORD_MOVE ? 0 : headed(u) ? 1 : 2);
  return mine.filter(u => ok(u) && (inCircle(u) || headed(u))).sort((a, b) => rank(a) - rank(b) || a.id - b.id).slice(0, want);
}

// 第一版（aiThink）與第二版（aiThink2）的戰術都看不到的單位＝這一次小隊現有的人；不歸這裡管的時候回傳 null（照第四版用所有人）。
// 量過：只在 bridge1014 改寫小隊的指令、其他段落照樣看得到它時，守橋的車被分波次當成「前面還有一組人」（新出的一台一台送上去），
// 又常是坦克組裡離目標最近、帶頭的那台（整組被拉向橋邊）
export function away1014(w: World, st: AiState, seen: Unit[]): Set<number> | null {
  const want = want1014(w, st, seen);
  return want ? new Set(held1014(w.units.filter(u => u.alive && u.side === st.side), want).map(u => u.id)) : null;
}

// aiThink2 合起來之前呼叫（在 R1005 的 act1005 前面）；mine＝這一方所有活著的單位（補人要從大部隊挑）
export function bridge1014(w: World, st: AiState, mine: Unit[], seen: Unit[], override: Map<number, AiCmd | null>): void {
  const want = want1014(w, st, seen);
  if (!want) return;
  const side = st.side, seenIds = new Set(seen.map(t => t.id)), squad = held1014(mine, want);
  if (squad.length < want) {   // 補人：手上沒有在打看得到的敵人的，照離橋的距離挑最近的（平手照 id）
    const busy = (u: Unit) => u.order === ORD_ATTACK && seenIds.has(u.target);
    const extra = mine.filter(u => ok(u) && !squad.includes(u) && !busy(u))
      .sort((a, b) => dist(a.x, a.z, BX, BZ) - dist(b.x, b.z, BX, BZ) || a.id - b.id).slice(0, want - squad.length);
    squad.push(...extra);
  }
  const near = seen.filter(t => dist(t.x, t.z, BX, BZ) <= FIGHT_CELLS * SUB), go: number[] = [];
  for (const u of squad) {
    if (inCircle(u)) {
      const t = near.slice().sort((a, b) => dist(u.x, u.z, a.x, a.z) - dist(u.x, u.z, b.x, b.z) || a.id - b.id)[0];
      if (t) override.set(u.id, u.order === ORD_ATTACK && u.target === t.id ? null : { t: 'attack', side, ids: [u.id], target: t.id });
      else if (moving(u) && !headed(u)) override.set(u.id, { t: 'stop', side, ids: [u.id] });   // 被別的指令帶著要離開：停在圈裡
      else override.set(u.id, null);   // 守著（不讓第一、二版把它叫回大部隊）
    } else if (headed(u)) override.set(u.id, null);
    else go.push(u.id);
  }
  if (go.length) { const cmd: AiCmd = { t: 'move', side, ids: go, x: BRIDGE_X, z: BRIDGE_Z }; for (const id of go) override.set(id, cmd); }
}
