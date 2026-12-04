// R010 戰報：從世界與模擬事件算出一局的戰果。純函式、不碰 DOM、不改世界（Node 守衛直接測）。
import { UK_BARGE, INTERNATIONAL_KINDS, INTERNATIONAL_GUNS, UK_TANK, UK_HOWITZER, UK_OBSERVER, UK_INFANTRY, UK_ATGUN, UK_MORTAR, UK_LIGHT, UK_HEAVY, UK_ARMORED_CAR, UK_DESTROYER, UK_ASSAULT, UK_MG, UK_SNIPER, UK_AT91, UK_TRUCK, UK_HALFTRACK, STAGE_ROOFLESS, stageOf, UK_AA, UK_ENGINEER, UK_FLAME, type World, type SimEvent } from '../sim/world.ts';
import { span15 } from '../sim/landing1015.ts';   // R1015；R1018 戰役的那一段（只 import 這一句：*-ui-classification 的突變照字串換這一行的路徑）
import { SIDE_PLAYER, SIDE_ENEMY } from '../side.ts';   // R085「我方」可以換（連線對戰）
import type { PointsReport22 } from './points1022.ts';   // R1022 奪點戰（只用型別）
import type { RaidReport32 } from './raid1032.ts';   // R1032 突襲（只用型別，同下一行）
import type { AssaultReport30 } from './assault1030.ts';   // R1030 攻堅（只用型別，同下一行）
import type { ConvoyReport24 } from './convoy1024.ts';   // R1024 護送（只用型別：*-ui-classification 的突變把 report.ts 載進 data: 網址，執行期多 import 一個檔就解不開）
import type { EvacReport19 } from './evac1019.ts';   // R1019 撤退（只用型別：執行期不多 import，*-ui-classification 的突變照樣跑）

const KINDS = [UK_TANK, UK_HOWITZER, UK_OBSERVER, UK_INFANTRY];   // R021 加步兵
export interface BattleStats { start: number[][]; fires: number[]; lastKill: { x: number; z: number; tick: number } | null; endTick: number; bounces?: number[]; dead?: number[] }   // bounces（R051）：雙方各有幾發穿甲彈被彈開；有發生才有這一欄。dead（R081）：雙方各陣亡幾個（數 kill 事件；有補給的新局才有）
export interface Report {
  zombies?: { wave: number; killed: number; lost: number };
  raid?: RaidReport32;   // R1032 突襲：打掉幾門砲、突擊隊剩幾個、用了多久
  convoy?: ConvoyReport24;   // R1024 護送：送到、被毀、還在路上、出了幾台
  rival?: ConvoyReport24;   // R1036 搶運：敵方那一支車隊（convoy 是我方的）
  assault?: AssaultReport30;   // R1030 攻堅：用了多久、守軍剩幾個、雷剩幾格
  points?: PointsReport22;   // R1022 奪點戰：雙方剩幾點、現在各佔幾個、各佔下過幾次（[我方、敵方]）
  evac?: EvacReport19;   // R1019 撤退：撤出幾個、沉了幾艘、跟著沉的、留在岸上的（車、砲、沒上船的兵）、擊倒、我方損失
  landing?: { wave: number; waves: number; sunk: number; landed: number; killed: number; lost: number; downed?: number; dropped?: number; stage?: number };   // R1018 戰役：stage＝第幾段（wave、waves 是這一段的）   // R1015 海岸防守；R1016 有空降才有 downed（擊落）、dropped（空降落地）
  winner: number; endTick: number; seconds: number;   // winner（R085）：照「我方」——0＝我方贏、1＝敵方贏、2＝同歸於盡、−1＝還沒分出來
  start: number[][]; left: number[][];          // [我方、敵方][坦克、榴彈砲、觀測員]（R085：照「我方」排，連線對戰的加入的人是第 1 方）
  kills: number; lost: number;                   // 擊毀敵方、我方損失（台）
  rubble: number; roofless: number;              // 轟塌（瓦礫）、打成空殼的建築
  fires: number[];                               // 雙方開火（發）：[我方、敵方]
  bounces?: number[];                            // R051：雙方被彈開的穿甲彈（發）；規則開著而且有發生才有
  built: number; builtStanding: number;          // 我方布陣蓋的、還站著的
  lastKill: { x: number; z: number; tick: number } | null;
}

const sameCol = (kind: number, k: number) => kind === k || (INTERNATIONAL_KINDS.includes(kind) && k === (INTERNATIONAL_GUNS.includes(kind) ? UK_HOWITZER : UK_TANK)) || (kind >= 12 && (k === UK_TANK ? kind <= 20 : k === UK_HOWITZER && kind >= 21 && kind <= 22)) || (k === UK_HOWITZER && (kind === UK_ATGUN || kind === UK_MORTAR)) || (k === UK_TANK && (kind === UK_LIGHT || kind === UK_HEAVY || kind === UK_ARMORED_CAR || kind === UK_DESTROYER || kind === UK_ASSAULT)) || (k === UK_INFANTRY && kind === UK_MG) || (k === UK_INFANTRY && (kind === UK_SNIPER || kind === UK_AT91)) || (k === UK_INFANTRY && (kind === UK_ENGINEER || kind === UK_FLAME)) || (k === UK_TANK && (kind === UK_TRUCK || kind === UK_HALFTRACK)) || (k === UK_HOWITZER && kind === UK_AA);   // R022 反戰車砲、迫擊砲算在「砲」那一欄；R023 輕、重坦克（R044 裝甲車、驅逐戰車、突擊砲）算在「坦克」
const count = (w: World, side: number, alive: boolean) => KINDS.map(k => w.units.filter(u => u.side === side && sameCol(u.kind, k) && (!alive || u.alive)).length);

// ecoStart（R081 第二次審查）：重播在第一步之後重建統計，這時候也要從這一步開始數陣亡
export function newStats(w: World, ecoStart = false): BattleStats {
  return { start: [count(w, SIDE_PLAYER, false), count(w, SIDE_ENEMY, false)], fires: [0, 0], lastKill: null, endTick: -1, ...(ecoStart && w.tick === 1 && w.eco ? { dead: [0, 0] } : {}) };
}

// 每一步之後呼叫（events＝這一步的模擬事件）
// ecoStart（R081）：打完第一步、世界有補給時，把開局重算一次（第 0 步補給送的步兵班、機槍組才算得進去），
// 並且從這一步起數雙方的陣亡（R081 複查：有補給的局會造新的，「開局減還活著的」會少算、甚至是負的）
export function statsStep(st: BattleStats, w: World, events: SimEvent[], ecoStart = false): void {
  if (ecoStart && w.tick === 1 && w.eco) st.start = [count(w, SIDE_PLAYER, false), count(w, SIDE_ENEMY, false)];
  if (ecoStart && w.tick === 1 && w.raid) st.start = [count(w, SIDE_PLAYER, true), count(w, SIDE_ENEMY, true)];   // R1032 突襲：開局拿掉的兵（空槽）不算開局
  if (ecoStart && w.tick === 1 && w.eco) st.dead = [0, 0];
  for (const e of events) {
    if (e.e === 'fire') { const u = w.units[e.unit - 1]; if (u && (u.side === SIDE_PLAYER || u.side === SIDE_ENEMY)) st.fires[u.side]++; }
    else if (e.e === 'kill') {
      const u = w.units[e.unit - 1];
      if (u) st.lastKill = { x: u.x, z: u.z, tick: w.tick - 1 };
      if (u && st.dead && (u.side === SIDE_PLAYER || u.side === SIDE_ENEMY) && KINDS.some(k => sameCol(u.kind, k))) st.dead[u.side]++;
    }
    else if (e.e === 'impact' && e.bounce && (e.side === SIDE_PLAYER || e.side === SIDE_ENEMY)) (st.bounces ??= [0, 0])[e.side]++;
  }
  if (w.winner >= 0 && st.endTick < 0) st.endTick = w.tick;
}

export function makeReport(w: World, st: BattleStats): Report {
  const left = [count(w, SIDE_PLAYER, true), count(w, SIDE_ENEMY, true)];
  const sum = (a: number[]) => a.reduce((p, x) => p + x, 0);
  const endTick = st.endTick >= 0 ? st.endTick : w.tick;
  return {
    ...(w.zombies ? { zombies: { wave: w.zombies.wave, killed: w.zombies.killed, lost: w.zombies.lost } } : {}),
    ...(w.raid ? { raid: { used: endTick, down: w.raid.guns.filter(g => !w.units[g.id - 1]?.alive).length, guns: w.raid.guns.length, left: w.raid.team.filter(g => w.units[g.id - 1]?.alive).length, team: w.raid.team.length, ...(w.raid.watch ? { alarm: w.raid.watch.at } : {}) } } : {}),   // R1032
    ...(w.assault ? { assault: { used: endTick, guards: w.assault.guards.filter(g => w.units[g.id - 1]?.alive).length, all: w.assault.guards.length, mines: w.mines?.cells.filter(m => m.side === (w.assault!.hold ? 0 : 1)).length ?? 0, laid: w.assault.mines, ...(w.assault.hold ? { hold: 1 as const } : {}) } } : {}),   // R1030：守的一方攻堅是模擬的 1 號、R1031 堅守是 0 號（都只有單人；雷照 R1009 打掉、排掉就從清單拿掉）
    ...(w.rival ? { rival: { delivered: w.rival.delivered, lost: w.rival.lost, road: w.rival.trucks.length - w.rival.delivered - w.rival.lost, sent: w.rival.trucks.length } } : {}),   // R1036 搶運
    ...(w.convoy ? { convoy: { delivered: w.convoy.delivered, lost: w.convoy.lost, road: w.convoy.trucks.length - w.convoy.delivered - w.convoy.lost, sent: w.convoy.trucks.length, ...(w.convoy.ambush ? { ambush: 1 as const } : {}) } } : {}),   // R1024：每台車不是在路上就是送到或被毀（ok24 驗過）
    ...(w.points ? { points: { score: [w.points.score[SIDE_PLAYER], w.points.score[1 - SIDE_PLAYER]], held: [SIDE_PLAYER, 1 - SIDE_PLAYER].map(s => w.points!.pts.filter(p => p.owner === s).length), caps: [w.points.caps[SIDE_PLAYER], w.points.caps[1 - SIDE_PLAYER]] } } : {}),   // R1022
    ...(w.landing?.evac ? { evac: { saved: w.landing.evac.saved, sunk: w.landing.evac.sunk, drowned: w.landing.evac.drowned, ashore: w.units.filter(u => u.alive && u.side === SIDE_PLAYER && u.kind !== UK_BARGE).length, killed: w.landing.killed, lost: w.landing.lost } } : {}),   // R1019
    ...(w.landing ? { landing: { wave: w.landing.wave - span15(w.landing)[0], waves: span15(w.landing)[1] - span15(w.landing)[0], ...(w.landing.stage ? { stage: w.landing.stage } : {}), sunk: w.landing.sunk, landed: w.landing.landed, killed: w.landing.killed, lost: w.landing.lost, ...(w.landing.air ? { downed: w.landing.air.downed, dropped: w.landing.air.dropped } : {}) } } : {}),   // R1015；R1016
    winner: w.winner === SIDE_ENEMY ? 1 : w.winner === SIDE_PLAYER ? 0 : w.winner, endTick, seconds: Math.floor(endTick / 20),
    start: st.start.map(a => a.slice()), left,
    kills: st.dead ? st.dead[SIDE_ENEMY] : sum(st.start[1]) - sum(left[1]), lost: st.dead ? st.dead[SIDE_PLAYER] : sum(st.start[0]) - sum(left[0]),   // R085：開局、剩下照「我方」排（[0]＝我方）；陣亡照陣營記
    rubble: w.blds.filter(b => b.hp <= 0).length, roofless: w.blds.filter(b => stageOf(b) === STAGE_ROOFLESS).length,
    fires: [st.fires[SIDE_PLAYER], st.fires[SIDE_ENEMY]], ...(st.bounces ? { bounces: [st.bounces[SIDE_PLAYER], st.bounces[SIDE_ENEMY]] } : {}),   // R085：統計照陣營記，戰報照「我方」排
    built: w.blds.filter(b => b.builtBy === SIDE_PLAYER).length, builtStanding: w.blds.filter(b => b.builtBy === SIDE_PLAYER && b.hp > 0).length,
    lastKill: st.lastKill ? { ...st.lastKill } : null,
  };
}

// 結局慢動作：勝負出現後 SLOWMO_MS 毫秒內模擬以 SLOWMO 倍速推進
export const SLOWMO = 0.25, SLOWMO_MS = 2500;
export const slowmoFactor = (msSinceEnd: number): number => (msSinceEnd >= 0 && msSinceEnd < SLOWMO_MS ? SLOWMO : 1);
