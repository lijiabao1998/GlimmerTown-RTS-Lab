// 一步＝1/20 秒。順序固定：套指令 → 全部單位移動 → 車輛推擠（R005）→ 全部單位開火 → 砲彈飛行與落地 → 判勝負。
import { isqrt, dist } from './math.ts';
import { fireDisciplineEligible } from './fireDiscipline.ts';
import { armorPct } from './armor.ts';
import { apHit } from './ballistics.ts';
import { move20, gunOut20, hit20, parts20Step, PART_TRACK } from './parts1020.ts';
import { heClass21, heSpec21 } from './he1021.ts';   // R1020 車輛部位損傷
import { ridgeBlocks, highSight } from './terrain.ts';
import { suppress, suppressBlast, suppressHouse, suppressZone, moraleStep, reloads, canFire, movePct, SUP_SMALL, SUP_DIRECT } from './morale.ts';
import { findPath } from './path.ts';
import { randSym } from './rng.ts';
import { smokeBlocks, advanceSmoke, spawnSmoke } from './smoke.ts';
import { updateCounterbattery } from './counterbattery.ts';
import { applyTrench, trenchCover, type TrenchCmd } from './trenches.ts';
import { applyBuild, type BuildCmd } from './build.ts';
import { aiThink, setAi, AI_THINK } from './ai.ts';
import { aiThink2, memoSpotted } from './ai2.ts';
import { applyMap, MAP_HILLS, MAP_HYTHE, applyMoreHouses } from './maps.ts';
import { applyRules, type RulesCmd } from './rules.ts';
import { vegetationAt, vegetationBlocks } from './vegetation.ts';
import { startEco, produce, ecoStep, hqAlive } from './eco.ts';
import { startBridgehead, stepBridgehead } from './bridgehead.ts';
import { start22, step22 } from './points1022.ts';   // R1022 奪點戰
import { start24, step24 } from './convoy1024.ts';   // R1024 護送；R1034 伏擊同一套
import { start36 } from './haul1036.ts';   // R1036 搶運
import { start30, step30 } from './assault1030.ts';   // R1030 攻堅
import { start32, step32 } from './raid1032.ts';   // R1032 突襲
import { start33, step33 } from './watch1033.ts';   // R1033 警報
import { SHELL_FLARE26, FLARE_ROUNDS26, flares26, flash26, lit26, sight27, spawnFlare26, step26, aiFlare26 } from './night1026.ts';   // R1026 夜戰
import { light27 } from './dusk1027.ts';   // R1027 黃昏與拂曉
import { weather56, sight56 } from './weather056.ts';   // R056 天候
import { FORMATION_PLA } from './platoon.ts';
import { aim91, shotDmg91 } from './support91.ts';   // R091
import { fireAt1002, reach1002, demo1002, burns1002, burnIn1002, aimFlame } from './engineer1002.ts';   // R1002
import { construct50 } from './tech50.ts';   // R050
import { construct1007, blast1007, cover1007 } from './sandbag1007.ts';   // R1007
import { fireAt1010, work1010, dry1010 } from './bridge1010.ts';   // R1010 炸橋與修橋
import { hitch92, carry92 } from './transport92.ts';   // R092
import { call93, air93Step, seen93, BOMB93, type AirCmd } from './air93.ts';   // R093
import { lay1009, mines1009Step, type MineCmd } from './mines1009.ts';   // R1009
import { applySandbox, type SandboxCommand, type SandboxError } from './sandbox.ts';
import { startZombies, zombiesStep, finishZombiesStep, zombieAim } from './zombies.ts';
import { startLanding, landingStep, finishLanding, landingWinner } from './landing1015.ts'; import { drop16 } from './airborne1016.ts';   // R1015 海岸防守
import {
  SUB, HALF, cellIdx, inGrid, gridLimit, cellOf, center, blocks, wireBlocks, bldAt, speedPct, stageOf,
  UNIT_KINDS, mgSecond, sea15, UK_BARGE, UK_OBSERVER, UK_HOWITZER, UK_ZOMBIE, BK_PILLBOX, SHELL_SMALL, ORD_IDLE, ORD_MOVE, ORD_ATTACK, ORD_FIRE_AT, SHELL_AP, SHELL_HE, SHELL_SMOKE, SHELL_MELEE, SIDE_PLAYER, SIDE_ENEMY,
  type World, type Unit, type Building, type Shell,
} from './world.ts';

export type Command =
  | SandboxCommand
  | { t: 'zombies' }
  | { t: 'landing'; drop?: number; hd?: number; stage?: number; carry?: number[]; evac?: number }   // R1016 drop＝1：第 3、5、7 波有空降；R1017 hd＝1：本土防衛的兵器。R1015 海岸防守：第 0 步、地圖之後、eco 之前套（同 zombies）
  | { t: 'bridgehead' }
  | { t: 'points' }   // R1022 奪點戰
  | { t: 'convoy' }   // R1024 護送
  | { t: 'ambush' }   // R1034 伏擊：護送倒過來（卡車是敵方的）
  | { t: 'haul' }   // R1036 搶運：雙方各有一支車隊
  | { t: 'assault' }   // R1030 攻堅
  | { t: 'raid'; watch?: number }   // R1032 突襲；R1033 watch＝1 多巡邏、警報、援兵
  | { t: 'hold' }   // R1031 堅守
  | { t: 'move'; side: number; ids: number[]; x: number; z: number }
  | { t: 'attack'; side: number; ids: number[]; target: number }
  | { t: 'fireAt'; side: number; ids: number[]; x: number; z: number; ammo?: 'smoke' | 'flare' }
  | { t: 'fireDiscipline'; side: number; ids: number[]; hold: boolean }
  | { t: 'stop'; side: number; ids: number[] }
  | TrenchCmd
  | BuildCmd   // R006：只在第 0 步有效，由 step() 先套（見 build.ts）
  | { t: 'ai'; side: number; level: number; v?: number }   // R018：讓電腦接手那一方（1 簡單、2 普通、3 困難）；R057 v＝2：第二版
  | { t: 'map'; id: number; vegetation?: number; sym?: number; more?: number }                   // R026：第 0 步換成手排地圖（比布陣先套）
  | { t: 'eco'; inf?: number; guns?: number; tanks?: number; armor2?: number; soviet?: number; international?: number; end?: number; mg?: number; pla?: number; sw?: number; tp?: number; air?: number; tech?: number; hq11?: number; bag?: number; mine?: number; br?: number }   // R1010 br＝1：萊伊、海斯的河車過不去、工兵炸橋修橋（要跟 sw＝2）。R019：第 0 步放雙方指揮部、開始補給（R021 inf＝1：各送一班步兵、可出步兵；R022 guns＝1：可出反戰車砲、迫擊砲；R023 tanks＝1：可出輕／重坦克；R044 armor2＝1：可出裝甲車、驅逐戰車、突擊砲）
  | { t: 'produce'; side: number; kind: number }   // R019：花補給排進生產佇列
  | { t: 'construct'; side: number; ids: number[]; kind: number; x: number; z: number }   // R050：叫工兵在 (x, z)（左上角）蓋一棟（tech50.ts）
  | MineCmd   // R1009：叫工兵布一格或一條雷帶（mines1009.ts）
  | AirCmd   // R093 空中支援：叫俯衝轟炸或偵察機（air93.ts）
  | RulesCmd;   // R046：第 0 步的遭遇戰設定（兵力、補給速度；地圖之後、喪屍與布陣之前套，見 rules.ts）

export interface LoggedCommand { tick: number; cmd: Command }
// 舊紀錄的 tick 語意不變；沙盒以獨立步序記錄暫停中的編輯。
export const commandTick = (w: World): number => w.sandbox?.frame ?? w.tick;

export const FIRE_AT_ROUNDS = 4;      // 對空地射擊打幾發就停（對建築：打到變瓦礫為止）
const AP_HIT_RADIUS = 180;            // 穿甲彈落點離目標多近算命中（位置單位）
const FORMATION: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1], [-1, -1], [2, 0], [0, 2]];
// 多選移動時第 k 台的偏移。表偏向 +x、+z：右下那一方（往左上打）的隊員排到目標後面、左上那一方的排到前面。
// R084 左右對稱：左上那一方用鏡像的表（雙方都排到目標靠自己家那一邊）
export function formationAt(w: World, side: number, k: number): [number, number] {
  const T = w.eco?.pla ? FORMATION_PLA : FORMATION, [ox, oz] = T[k % T.length];   // R095：有排的局 25 格（前 9 格一樣）
  return w.sym && side === SIDE_ENEMY ? [0 - ox, 0 - oz] : [ox, oz];
}

const unitById = (w: World, id: number): Unit | null => (id >= 1 && id <= w.units.length ? w.units[id - 1] : null);

// 指令只認：屬於下指令那一方、還活著的單位；座標夾進地圖；攻擊目標要是活著的敵人
export function applyCommand(w: World, cmd: Command): SandboxError | null | void {
  if ((cmd.t === 'assault' || cmd.t === 'hold' || cmd.t === 'bridgehead' || cmd.t === 'points' || cmd.t === 'convoy') && w.raid) return;   // R1032：突襲先到的局不挖陣地、不建橋頭、不放據點、不出車
  if (cmd.t === 'raid' && cmd.watch === 1) { if (!w.raid) { start32(w); start33(w); } return; }   // R1033：同一個指令開的突襲才帶警報
  if (cmd.t === 'raid') { start32(w); return; }   // R1032
  if ((cmd.t === 'bridgehead' || cmd.t === 'points' || cmd.t === 'convoy') && w.assault) return;   // R1030：攻堅先到的局不建橋頭、不放據點、不出車
  if (cmd.t === 'assault') { start30(w); return; }   // R1030
  if (cmd.t === 'hold') { start30(w, true); return; }   // R1031 堅守：同一套陣地圍著玩家的指揮部
  if ((cmd.t === 'bridgehead' || cmd.t === 'points') && w.convoy) return;   // R1024：護送先到的局不建橋頭、不放據點
  if (cmd.t === 'convoy') { start24(w); return; }   // R1024
  if (cmd.t === 'ambush') { if (!w.raid && !w.assault) start24(w, true); return; }   // R1034 伏擊：同護送的時機與互斥（突襲、攻堅、堅守先到的局不出車；護送、橋頭、據點由 start24 自己擋）
  if (cmd.t === 'haul') { start36(w); return; }   // R1036 搶運：同護送、伏擊的時機與互斥（haul1036.ts 自己擋）
  if (cmd.t === 'bridgehead') { startBridgehead(w); return; }
  if (cmd.t === 'points') { start22(w); return; }   // R1022
  if (cmd.t === 'sandboxPlace' || cmd.t === 'sandboxRun' || cmd.t === 'sandboxReset') return applySandbox(w, cmd);
  if (w.sandbox && cmd.t !== 'move' && cmd.t !== 'attack' && cmd.t !== 'fireAt' && cmd.t !== 'stop' && cmd.t !== 'fireDiscipline') return;
  if (cmd.t === 'zombies') return; // 地圖後、eco 前在 step() 開頭套。
  if (cmd.t === 'landing') return;   // R1015：同 zombies，在 step() 開頭套
  if (w.zombies && 'side' in cmd && cmd.side === SIDE_ENEMY) return;
  if (cmd.t === 'build' || cmd.t === 'trench' || cmd.t === 'map' || cmd.t === 'rules') return;   // 布陣、地圖（R026）、規則（R046）指令只在 step() 開頭套
  if (cmd.t === 'ai') { setAi(w, cmd.side | 0, cmd.level | 0, cmd.v); return; }
  if (cmd.t === 'eco') { startEco(w, cmd.inf ? 1 : 0, cmd.guns ? 1 : 0, cmd.tanks ? 1 : 0, cmd.armor2 ? 1 : 0, cmd.soviet ? 1 : 0, cmd.international ? 1 : 0, cmd.end ? 1 : 0, cmd.mg === 2 ? 2 : cmd.mg ? 1 : 0, cmd.pla === 1 ? 1 : 0, cmd.sw === 2 ? 2 : cmd.sw === 1 ? 1 : 0, cmd.tp === 2 ? 2 : cmd.tp === 1 ? 1 : 0, cmd.air === 1 ? 1 : 0, cmd.tech === 1 ? 1 : 0, cmd.hq11 === 1 ? 1 : 0, cmd.bag === 1 ? 1 : 0, cmd.mine === 1 ? 1 : 0, cmd.br === 1 ? 1 : 0); return; }
  if (cmd.t === 'produce') { produce(w, cmd.side | 0, cmd.kind | 0); return; }
  if (cmd.t === 'construct' && construct1007(w, cmd)) return;   // R1007：kind 17＝沙包（sandbag1007.ts）；其他種類照舊給 construct50
  if (cmd.t === 'construct') { construct50(w, cmd.side | 0, cmd.kind | 0, cmd.x | 0, cmd.z | 0, Array.isArray(cmd.ids) ? cmd.ids : []); return; }   // R050：工兵蓋兵營、車廠、補給站
  if (cmd.t === 'mine') { lay1009(w, cmd); return; }   // R1009：工兵布雷（放得下才接）
  if (cmd.t === 'air') { call93(w, cmd.side | 0, cmd.kind | 0, cmd.x | 0, cmd.z | 0, spotted); return; }   // R093
  const seen = new Set<number>(), us: Unit[] = [];
  for (const id of cmd.ids) {
    const u = unitById(w, id | 0);
    if (u && u.alive && u.side === cmd.side && !u.ride && !seen.has(u.id) && !u.rout) { seen.add(u.id); us.push(u); }   // R052：潰退中的不收指令（rout 只在士氣規則開著時才會有）
  }
  us.sort((a, b) => a.id - b.id);
  const cx = (v: number) => Math.max(0, Math.min(w.n - 1, v | 0));
  us.forEach((u, k) => {
    const ux = cellOf(u.x), uz = cellOf(u.z);
    if (cmd.t === 'fireDiscipline') {
      if (fireDisciplineEligible(u, w) && typeof cmd.hold === 'boolean') { if (cmd.hold) u.holdFire = 1; else delete u.holdFire; }
      return;
    }
    if (cmd.t === 'stop') { delete u.fireAmmo; u.order = ORD_IDLE; u.path = []; u.pathIdx = 0; return; }
    if (cmd.t === 'move') {
      delete u.fireAmmo;
      let gx = cx(cmd.x), gz = cx(cmd.z);
      // 觀測員照舊不排隊形；R021 步兵點到房子時直接進去、點地面照隊形
      const garr = UNIT_KINDS[u.kind].garrison, intoBld = garr && blocks(w, gx, gz);
      const [ox, oz] = u.kind === UK_OBSERVER || intoBld ? [0, 0] : formationAt(w, u.side, k);
      if (inGrid(w, gx + ox, gz + oz) && !blocks(w, gx + ox, gz + oz) && !wireBlocks(w, gx + ox, gz + oz, u.kind)) { gx += ox; gz += oz; }
      u.order = ORD_MOVE; u.tx = gx; u.tz = gz; u.target = 0;
      u.path = findPath(w, ux, uz, gx, gz, garr ? (bldAt(w, gx, gz)?.id ?? 0) : 0, garr ? (bldAt(w, ux, uz)?.id ?? 0) : 0, u.kind); u.pathIdx = 0;
      if (!u.path.length) u.order = ORD_IDLE;
      return;
    }
    if (UNIT_KINDS[u.kind].range === 0) return; // unarmed (observer); old command format stays intact
    if (cmd.t === 'attack') {
      const t = unitById(w, cmd.target | 0);
      if (!t || !t.alive || t.ride || t.side === u.side || tooClose(u, t.x, t.z)) return;
      delete u.fireAmmo;
      u.order = ORD_ATTACK; u.target = t.id; u.tx = t.x; u.tz = t.z;
      u.path = inRange(u, t.x, t.z) ? [] : findPath(w, ux, uz, cellOf(t.x), cellOf(t.z), 0, 0, u.kind); u.pathIdx = 0;
      return;
    }
    // fireAt：對還站著的建築＝打到變瓦礫；對空地或瓦礫＝打 FIRE_AT_ROUNDS 發（只有間接射擊的砲接，坦克打空地沒有用）
    const flare = cmd.ammo === 'flare' && flares26(w, u.kind);   // R1026 照明彈：夜裡、榴彈砲或迫擊砲才收
    if (cmd.ammo !== undefined && cmd.ammo !== 'smoke' && !flare) return;
    const smoke = cmd.ammo === 'smoke';
    if (smoke && u.kind !== UK_HOWITZER) return;
    if (w.br && UNIT_KINDS[u.kind].demo && fireAt1010(w, u, cx(cmd.x), cx(cmd.z))) return;   // R1010 工兵：點橋格＝炸（完好、木橋）或修（斷橋）；接不接都在 bridge1010.ts 決定
    if (UNIT_KINDS[u.kind].demo) { fireAt1002(w, u, cx(cmd.x), cx(cmd.z)); return; }   // R1002 工兵：打還站著的建築或還沒壞的網，走到挨著才炸（engineer1002.ts）
    const gx = cx(cmd.x), gz = cx(cmd.z), standing = blocks(w, gx, gz);
    if (!standing && !UNIT_KINDS[u.kind].indirect) return;
    if (tooClose(u, center(gx), center(gz))) return;                // 榴彈砲：最小射程內不接
    if (smoke || flare) {
      u.fireAmmo = flare ? SHELL_FLARE26 : SHELL_SMOKE;
      // 換彈種也換射擊解；保留遞增 epoch，舊高爆在飛也不能替後來的任務校準。
      const r = u.ranging;
      if (r) { r.epoch++; r.seen = 0; r.x = u.x; r.z = u.z; r.ax = -1; r.az = -1; r.target = 0; }
    } else delete u.fireAmmo;
    u.order = ORD_FIRE_AT; u.tx = gx; u.tz = gz;
    u.target = flare ? FLARE_ROUNDS26 : smoke || !standing ? FIRE_AT_ROUNDS : 0;
    u.path = inRange(u, center(gx), center(gz)) && (UNIT_KINDS[u.kind].indirect || !ridge(w, u.x, u.z, center(gx), center(gz))) ? [] : findPath(w, ux, uz, gx, gz, 0, 0, u.kind); u.pathIdx = 0;   // R055：直射的在射程內但被稜線擋住，也要往前開
  });
  if (w.eco?.tp && cmd.t !== 'fireDiscipline') hitch92(w, cmd.t === 'move', us, cmd.t === 'stop');   // R092 上車、掛砲、解掛（指令逐單位算完之後）
}

function tooClose(u: Unit, x: number, z: number): boolean {
  return dist(u.x, u.z, x, z) < UNIT_KINDS[u.kind].minRange;
}

// R1002：射擊指令「到了沒」——工兵是挨著目標（engineer1002.ts），其他照射程
const fireReach = (w: World, u: Unit): boolean => (UNIT_KINDS[u.kind].demo ? reach1002(w, u) : inRange(u, center(u.tx), center(u.tz)));

function inRange(u: Unit, x: number, z: number): boolean {
  const k = UNIT_KINDS[u.kind], d = dist(u.x, u.z, x, z);
  return d <= k.range && d >= k.minRange;
}

// 兩格之間的直線（Bresenham）。一律從格索引小的那一端畫，需要時再反轉：A→B 與 B→A 經過同一組格，視線才對稱
// n＝地圖邊長（格索引＝z*n+x）；src/ 一律傳 w.n，預設 32 只給舊守衛的四參數呼叫（R042）
export function lineCells(x0: number, z0: number, x1: number, z1: number, n = 32): number[] {
  const flip = z0 * n + x0 > z1 * n + x1;
  if (flip) { const tx = x0, tz = z0; x0 = x1; z0 = z1; x1 = tx; z1 = tz; }
  const dx = Math.abs(x1 - x0), dz = -Math.abs(z1 - z0), sx = x0 < x1 ? 1 : -1, sz = z0 < z1 ? 1 : -1;
  const out = [z0 * n + x0];
  let x = x0, z = z0, err = dx + dz;
  while (x !== x1 || z !== z1) {
    const e2 = 2 * err;
    if (e2 >= dz) { err += dz; x += sx; }
    if (e2 <= dx) { err += dx; z += sz; }
    out.push(z * n + x);
  }
  if (flip) out.reverse();
  return out;
}

// 從 (ax,az) 到 (bx,bz)（位置單位），回傳第一個擋住的建築格（不含起點格）；沒有擋就回傳 -1
// R055：(ax,az) 到 (bx,bz)（位置單位）的直射射線有沒有被稜線擋住；沒有高度表的世界永遠是 false
export const ridge = (w: World, ax: number, az: number, bx: number, bz: number): boolean => !!w.height && ridgeBlocks(w, lineCells(cellOf(ax), cellOf(az), cellOf(bx), cellOf(bz), w.n));
export function firstBlock(w: World, ax: number, az: number, bx: number, bz: number, ignoreBuilding = 0): number {
  return firstBlockCells(w, lineCells(cellOf(ax), cellOf(az), cellOf(bx), cellOf(bz), w.n), ignoreBuilding);
}

// LOS 與實體彈道共用原建築掃描；spotted 已有射線時不再配置第二份格陣列。
function firstBlockCells(w: World, cells: readonly number[], ignoreBuilding = 0): number {
  for (let i = 1; i < cells.length; i++) { const c = cells[i]; if (w.occ[c] && w.occ[c] !== ignoreBuilding && w.blds[w.occ[c] - 1].hp > 0) return c; }
  return -1;
}

// 每 tick 查當前世界，不保留快取。阻擋建築本身可見，後方不可見；瓦礫不擋。
export function spotted(w: World, side: number, x: number, z: number, ignoreSmokeId = 0): boolean {
  if (!inGrid(w, cellOf(x), cellOf(z))) return false;
  if (w.sky && seen93(w, side, x, z)) return true;   // R093 偵察機盤旋：半徑 6 格；看不進還站著的房子、小樹林、煙裡
  const wx = weather56(w);   // R056 天候：霧最多 3 格、雨八成（跟夜裡那一行兩個都過才看得到；先查便宜的這一行）
  const light = light27(w); let lit: boolean | undefined;   // R1026 夜戰：沒照亮的地方只看得到三分之一（亮不亮用到才算，一次 spotted 最多算一次）；R1027 黃昏、拂曉照亮度插
  for (const u of w.units) {
    if (!u.alive || u.ride || u.side !== side || dist(u.x, u.z, x, z) > UNIT_KINDS[u.kind].sight + highSight(w, u.x, u.z, x, z)) continue;   // R055：站得比那一格高，多看一兩格（沒有高度表＝0）
    if (wx && dist(u.x, u.z, x, z) > sight56(UNIT_KINDS[u.kind].sight + highSight(w, u.x, u.z, x, z), wx, w.tick)) continue;   // R056；R1029 霧在散照步數
    if (light < 100 && dist(u.x, u.z, x, z) > sight27(UNIT_KINDS[u.kind].sight + highSight(w, u.x, u.z, x, z), light) && !(lit ??= lit26(w, side, x, z))) continue;   // R1026：暗的地方只看三分之一；R1027 照亮度
    if (smokeBlocks(w, u.x, u.z, x, z, ignoreSmokeId)) continue;
    const cells = lineCells(cellOf(u.x), cellOf(u.z), cellOf(x), cellOf(z), w.n);
    if (w.vegetation && vegetationBlocks(w, cells)) continue;
    if (w.height && ridgeBlocks(w, cells)) continue;   // R055：稜線擋住
    const home = UNIT_KINDS[u.kind].garrison ? bldAt(w, cellOf(u.x), cellOf(u.z)) : null;
    const block = firstBlockCells(w, cells, home?.id ?? 0);
    if (block < 0 || block === cellIdx(w, cellOf(x), cellOf(z))) return true;
  }
  return false;
}

function moveUnit(w: World, u: Unit): void {
  if (u.order === ORD_ATTACK) {
    const t = unitById(w, u.target);
    if (!t || !t.alive || t.ride || tooClose(u, t.x, t.z)) { u.order = ORD_IDLE; u.path = []; u.pathIdx = 0; return; }   // 目標死了或鑽進最小射程：放棄，回到自己找目標
    // 舊指令可盲射最後座標；失去視野後不追蹤敵人的新位置。
    if (spotted(w, u.side, t.x, t.z)) { u.tx = t.x; u.tz = t.z; }
    if (inRange(u, u.tx, u.tz) && (UNIT_KINDS[u.kind].indirect || !ridge(w, u.x, u.z, u.tx, u.tz))) { u.path = []; u.pathIdx = 0; return; }   // R055：直射的被稜線擋住就繼續往前開，開到看得到
    if (u.pathIdx >= u.path.length || (w.tick + u.id) % 40 === 0) { u.path = findPath(w, cellOf(u.x), cellOf(u.z), cellOf(u.tx), cellOf(u.tz), 0, 0, u.kind); u.pathIdx = 0; }
  }
  if (u.order === ORD_FIRE_AT && fireReach(w, u) && (UNIT_KINDS[u.kind].indirect || !ridge(w, u.x, u.z, center(u.tx), center(u.tz)))) { u.path = []; u.pathIdx = 0; }
  if (u.order === ORD_FIRE_AT && u.pathIdx >= u.path.length && (w.tick + u.id) % 20 === 0 && !UNIT_KINDS[u.kind].indirect && fireReach(w, u) && ridge(w, u.x, u.z, center(u.tx), center(u.tz))) { u.path = findPath(w, cellOf(u.x), cellOf(u.z), u.tx, u.tz, 0, 0, u.kind); u.pathIdx = 0; }   // R055：直射的對房子砲擊被擠回稜線後面、路又走完了：每秒重新算一次路往前開（攻擊指令本來就會重算）
  if (u.pathIdx >= u.path.length) {
    if (u.order === ORD_MOVE) u.order = ORD_IDLE;
    else if (u.order === ORD_FIRE_AT && !fireReach(w, u)) u.order = ORD_IDLE;   // 走到底還打不到：放棄
    return;
  }
  const mv = move20(u, w.rules?.morale ? movePct(u) : 100);   // R052：釘住（0）這一步不動、受壓（50）半速；R1020：履帶斷著不動、引擎壞了再減半（沒有 pd 照舊）
  if (!mv) return;
  const oldX = u.x, oldZ = u.z;
  const c = u.path[u.pathIdx], n = w.n, gx = center(c % n), gz = center((c - (c % n)) / n);
  const k = UNIT_KINDS[u.kind];
  const spd = Math.max(1, Math.floor((k.speed * speedPct(w, cellOf(u.x), cellOf(u.z)) * mv) / 10000));
  const dx = gx - u.x, dz = gz - u.z, d = isqrt(dx * dx + dz * dz);
  if (d <= spd) { u.x = gx; u.z = gz; u.pathIdx++; }
  else if (k.radius > 0) stepVehicle(w, u, u.x + Math.trunc((dx * spd) / d), u.z + Math.trunc((dz * spd) / d), spd);
  else { u.x += Math.trunc((dx * spd) / d); u.z += Math.trunc((dz * spd) / d); }
  if (k.armored && (u.x !== oldX || u.z !== oldZ)) { u.hullX = u.x - oldX; u.hullZ = u.z - oldZ; }
  if (u.pathIdx >= u.path.length && u.order === ORD_MOVE) u.order = ORD_IDLE;
}

const freeAt = (w: World, x: number, z: number, fx = x, fz = z, u?: Unit) => !blocks(w, cellOf(x), cellOf(z)) && (!w.br || dry1010(w, fx, fz, x, z)) && (!w.landing || !u || sea15(w, cellOf(x), cellOf(z)) === (u.kind === UK_BARGE));   // R1010：帶 br 的局水格也擋；fx、fz＝從哪裡來（斜著跨格時兩個正交鄰格也不能是水）；R1015：u＝誰在走，推擠、滑牆都不越過海岸線（陸上的不進海、駁船不上岸；沒有 landing 的局這一段不算）

// 車輛走一步（R005）：被推離格子中心之後，直線走向下一個路點可能擦進牆角。
// 會撞進還站著的建築就沿牆滑（只走 x 或只走 z）；兩軸都撞就先回到自己這一格的中心；已經在中心還過不去就重找路。
// 沒被推過的車永遠走在格子中心的連線上，不會走到這些分支。
function stepVehicle(w: World, u: Unit, nx: number, nz: number, spd: number): void {
  if (freeAt(w, nx, nz, u.x, u.z, u)) { u.x = nx; u.z = nz; return; }
  if (nx !== u.x && freeAt(w, nx, u.z, nx, u.z, u)) { u.x = nx; return; }
  if (nz !== u.z && freeAt(w, u.x, nz, u.x, nz, u)) { u.z = nz; return; }
  const cx = center(cellOf(u.x)), cz = center(cellOf(u.z));
  if (u.x !== cx || u.z !== cz) {
    u.x += Math.max(-spd, Math.min(spd, cx - u.x)); u.z += Math.max(-spd, Math.min(spd, cz - u.z));
    return;
  }
  const end = u.path[u.path.length - 1];
  u.path = findPath(w, cellOf(u.x), cellOf(u.z), end % w.n, (end - (end % w.n)) / w.n, 0, 0, u.kind); u.pathIdx = 0;
}

// 車輛碰撞（R005）：全部單位移動之後，中心距離小於兩者半徑和的車輛沿連線推開。
// - 先算完所有推擠量再一起套用：結果跟處理順序無關；距離為 0 時用兩者 id 決定方向。
// - 有一方在走：連線轉 26.6°，交會的車各自往同一側讓開（繞過去，不是對頂）。
// - 架好的榴彈砲（間接射擊、沒有在走的路）不被會動的車推，推擠全部算在另一方：R102 的試射校準才不會被推掉。兩門都架好就照常互推。
// - 每個單位每一步最多被推「這一步車速的一半」：正在走的車永遠比推擠快，窄巷對向也擠得過去，不會卡死。
// - 不推進還站著的建築、不推出地圖；某一軸會撞就只推另一軸。半徑 0（步兵）與殘骸不參與。
const SPLIT: [number, number][] = [[256, 0], [181, 181], [0, 256], [-181, 181], [-256, 0], [-181, -181], [0, -256], [181, -181]];
const moving = (u: Unit) => u.pathIdx < u.path.length;
const anchored = (u: Unit) => ((UNIT_KINDS[u.kind].indirect || UNIT_KINDS[u.kind].setup) && !moving(u)) || (!!u.pd && (u.pd & PART_TRACK) !== 0);   // R1020：斷了履帶的車推不動

function separate(w: World): void {
  const vs = w.units.filter(u => u.alive && UNIT_KINDS[u.kind].radius > 0 && !u.towBy);
  if (vs.length < 2) return;
  const px: number[] = vs.map(() => 0), pz: number[] = vs.map(() => 0);
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
    const a = vs[i], b = vs[j], minD = UNIT_KINDS[a.kind].radius + UNIT_KINDS[b.kind].radius;
    let dx = b.x - a.x, dz = b.z - a.z;
    if (dx >= minD || dx <= -minD || dz >= minD || dz <= -minD) continue;
    const d = isqrt(dx * dx + dz * dz);
    if (d >= minD) continue;
    if (d === 0) [dx, dz] = SPLIT[(a.id * 3 + b.id) % SPLIT.length];
    else if (moving(a) || moving(b)) { const rx = 2 * dx - dz, rz = 2 * dz + dx; dx = rx; dz = rz; }
    const len = isqrt(dx * dx + dz * dz), over = minD - d;
    const fa = anchored(a) && !anchored(b), fb = anchored(b) && !anchored(a);
    const sa = fa ? 0 : fb ? over : over >> 1, sb = over - sa;
    px[i] -= Math.trunc((dx * sa) / len); pz[i] -= Math.trunc((dz * sa) / len);
    px[j] += Math.trunc((dx * sb) / len); pz[j] += Math.trunc((dz * sb) / len);
  }
  const top = gridLimit(w), lim = (v: number) => Math.max(0, Math.min(top, v));
  vs.forEach((u, i) => {
    let qx = px[i], qz = pz[i];
    if (!qx && !qz) return;
    const spd = Math.max(1, Math.floor((UNIT_KINDS[u.kind].speed * speedPct(w, cellOf(u.x), cellOf(u.z))) / 100)), cap = Math.max(1, spd >> 1);
    const q = isqrt(qx * qx + qz * qz);
    if (q > cap) { qx = Math.trunc((qx * cap) / q); qz = Math.trunc((qz * cap) / q); }
    const nx = lim(u.x + qx), nz = lim(u.z + qz);
    if (freeAt(w, nx, nz, u.x, u.z, u)) { u.x = nx; u.z = nz; }
    else if (freeAt(w, nx, u.z, nx, u.z, u)) u.x = nx;
    else if (freeAt(w, u.x, nz, u.x, nz, u)) u.z = nz;
  });
}

// 找目標：攻擊指令 → 那個單位；射擊指令 → 那一格；其他時候自己找最近、射得到的敵人
export function pickAim(w: World, u: Unit): { x: number; z: number; unit: Unit | null; bld: Building | null } | null {
  const k = UNIT_KINDS[u.kind];
  if (u.order === ORD_ATTACK) {
    const t = unitById(w, u.target);
    return t && t.alive ? { x: u.tx, z: u.tz, unit: t, bld: null } : null;
  }
  if (k.flame && u.order === ORD_FIRE_AT) { const t = burnIn1002(w, u); if (t) return { x: t.x, z: t.z, unit: t, bld: null }; }   // R1002 火焰噴射器：點房子＝燒裡面射程內的敵人（沒有就照舊打房子）
  if (u.order === ORD_FIRE_AT) {
    if (u.target > 0) return { x: center(u.tx), z: center(u.tz), unit: null, bld: null };   // 對地面：還有發數
    if (u.fireAmmo === SHELL_SMOKE || u.fireAmmo === SHELL_FLARE26) { u.order = ORD_IDLE; delete u.fireAmmo; return null; }
    const b = bldAt(w, u.tx, u.tz);
    if (!b || b.hp <= 0) { u.order = ORD_IDLE; return null; }         // 建築已經是瓦礫，或對地面打完了：停火
    return { x: center(u.tx), z: center(u.tz), unit: null, bld: b };
  }
  if (k.flame) return aimFlame(w, u);   // R1002 火焰噴射器：燒得進目標躲著的那一棟；不挑封閉車身的車（engineer1002.ts）
  if (k.team91) return aim91(w, u, homeOf(w, u));   // R091 狙擊手、反戰車小組：照類別挑（support91.ts）；攻擊、射擊指令照上面
  // R096：射程內的敵人照（距離、id）由小到大排，從最近的試起，第一個全部過關的就是目標。
  // 下面四個檢查都只讀世界，所以跟以前「全部過關的裡面挑（距離、id）最小的」是同一個；最貴的「看不看得到」放最後、只對排在前面的做
  const cand = AIM_CAND; cand.length = 0;
  for (const t of w.units) {
    if (!t.alive || t.ride || t.side === u.side) continue;
    const d = dist(u.x, u.z, t.x, t.z);
    if (d > k.range || d < k.minRange) continue;
    cand.push(d * AIM_ID + t.id);   // 距離是整數（≤ 射程 7,168）、id < 2^32：一個數就排得出（距離、id），乘起來 < 2^53 還是精確的
  }
  cand.sort((a, b) => a - b);
  for (const c of cand) {
    const t = w.units[(c % AIM_ID) - 1];
    if (k.sup && UNIT_KINDS[t.kind].armored && !UNIT_KINDS[t.kind].openTop) continue;   // R080：機槍組待命時不自己去打封閉車身的裝甲（打不動）
    if (!k.indirect && ridge(w, u.x, u.z, t.x, t.z)) continue;   // R055：直射的不挑被稜線擋住的目標
    if (!k.indirect && firstBlock(w, u.x, u.z, t.x, t.z, homeOf(w, u)) >= 0) continue;
    if (!spotted(w, u.side, t.x, t.z)) continue;
    return { x: t.x, z: t.z, unit: t, bld: null };
  }
  return null;
}
const AIM_ID = 4294967296, AIM_CAND: number[] = [];   // R096：AIM_ID＝2^32（模擬裡不准用次方）；找目標重複用的陣列（模擬是單執行緒，pickAim 不會重入）

// The solution is invalidated every tick, including during reload or movement.
function syncRanging(w: World, u: Unit, aim: { x: number; z: number; unit: Unit | null } | null): void {
  const r = u.ranging;
  const target = aim?.unit?.id ?? 0;
  const movedTarget = r?.target ? unitById(w, r.target) : null;
  if (r && (r.x !== u.x || r.z !== u.z || (movedTarget && (!movedTarget.alive || movedTarget.x !== r.ax || movedTarget.z !== r.az)))) {
    if (r) { r.seen = 0; r.epoch++; r.x = u.x; r.z = u.z; r.ax = -1; r.az = -1; r.target = 0; }
  }
  if (!aim) return;
  if (!r || r.x !== u.x || r.z !== u.z || r.ax !== aim.x || r.az !== aim.z || r.target !== target) {
    u.ranging = { x: u.x, z: u.z, ax: aim.x, az: aim.z, target, epoch: (r?.epoch ?? 0) + 1, seen: 0 };
  }
}

function zombieVision(w: World, u: Unit, target: Unit): boolean {
  if (dist(u.x, u.z, target.x, target.z) > UNIT_KINDS[UK_ZOMBIE].sight || !spotted(w, SIDE_PLAYER, u.x, u.z) || smokeBlocks(w, u.x, u.z, target.x, target.z)) return false;
  const ray = lineCells(cellOf(u.x), cellOf(u.z), cellOf(target.x), cellOf(target.z), w.n);
  if (w.vegetation && vegetationBlocks(w, ray)) return false;
  if (w.height && ridgeBlocks(w, ray)) return false;   // R055：喪屍看人也被稜線擋住
  const block = firstBlockCells(w, ray);
  return block < 0 || block === cellIdx(w, cellOf(target.x), cellOf(target.z));
}

function fireUnit(w: World, u: Unit): void {
  if (u.kind === UK_ZOMBIE) {
    if (u.cooldown > 0) u.cooldown--;
    const aim = zombieAim(w, u, (a, b) => zombieVision(w, a, b));
    if (!aim || u.cooldown > 0) return;
    u.cooldown = UNIT_KINDS[UK_ZOMBIE].reload; u.aimX = aim.x - u.x; u.aimZ = aim.z - u.z;
    w.events.push({ e: 'fire', unit: u.id, x: u.x, z: u.z });
    if (aim.unit) damageUnit(w, aim.unit, pierced(UNIT_KINDS[UK_ZOMBIE], aim.unit, UNIT_KINDS[UK_ZOMBIE].dmgUnit));
    else if (aim.bld && aim.wire) { aim.bld.hp = Math.max(0, aim.bld.hp - UNIT_KINDS[UK_ZOMBIE].dmgBld); w.events.push({ e: 'wire' }); }
    else if (aim.bld) damageBld(w, aim.bld, UNIT_KINDS[UK_ZOMBIE].dmgBld);
    w.events.push({ e: 'impact', kind: SHELL_MELEE, x: aim.x, z: aim.z, bld: aim.bld?.id ?? 0 });
    return;
  }
  if (UNIT_KINDS[u.kind].range === 0) return;   // 觀測員沒有武裝
  if (u.cooldown > 0 && (!w.rules?.morale || reloads(w, u))) u.cooldown--;   // R052：受壓每 2 步、釘住每 4 步才裝填一步
  const k = UNIT_KINDS[u.kind];
  if (w.rules?.morale && !canFire(u)) { if (k.indirect) syncRanging(w, u, null); return; }   // R052：潰退不開火
  if (gunOut20(u)) { if (k.indirect) syncRanging(w, u, null); return; }   // R1020：主砲壞了不開火
  if (u.holdFire === 1 && fireDisciplineEligible(u, w)) { if (k.indirect) syncRanging(w, u, null); return; }
  if (k.demo && u.order === ORD_FIRE_AT && w.br && work1010(w, u, (t, d) => damageUnit(w, t, d, false))) return;   // R1010 工兵：炸橋、修橋（目標不是橋就交給下一行）
  if (k.demo && u.order === ORD_FIRE_AT) { demo1002(w, u, damageBld); return; }   // R1002 工兵：挨著才倒數、倒數到 0 放一包炸藥（不走砲彈）
  if (u.order !== ORD_FIRE_AT) delete u.fireAmmo;
  const flare = u.fireAmmo === SHELL_FLARE26, smoke = u.fireAmmo === SHELL_SMOKE || flare;   // R1026：照明彈飛起來跟煙幕彈一樣（不校正、打一發就停）
  const aim = pickAim(w, u);
  if (k.indirect) syncRanging(w, u, smoke ? null : aim);
  if ((k.indirect || k.setup) && u.pathIdx < u.path.length) return;     // 榴彈砲、迫擊砲、反戰車砲（R022）移動中不能打
  if (!aim) return;
  const dx = aim.x - u.x, dz = aim.z - u.z, d = isqrt(dx * dx + dz * dz);
  if (d > k.range || d < k.minRange) return;
  if (!k.indirect && ridge(w, u.x, u.z, aim.x, aim.z)) return;   // R055：直射要看得到才打得到
  if (dx || dz) { u.aimX = dx; u.aimZ = dz; }
  if (u.cooldown > 0) return;
  u.cooldown = k.reload;
  if (u.order === ORD_FIRE_AT && !aim.bld) u.target--;
  w.events.push({ e: 'fire', unit: u.id, x: u.x, z: u.z }); flash26(w, u);   // R1026：夜裡開火，火光讓對方看得到這一格
  const sh: Shell = { id: w.nextShell++, side: u.side, kind: smoke ? SHELL_SMOKE : k.indirect ? SHELL_HE : k.mgun ? SHELL_SMALL : k.men && !k.hollow ? SHELL_SMALL : SHELL_AP, shooter: u.id, sx: u.x, sz: u.z, ex: aim.x, ez: aim.z, t: 0, T: 2, target: aim.unit ? aim.unit.id : 0, hitBld: 0 };
  const hc = sh.kind === SHELL_AP ? heClass21(w, u, aim.unit ?? null) : 0;
  if (flare) sh.fl = 1;   // R1026 照明彈
  if (hc) { sh.kind = SHELL_HE; sh.he = hc; }   // R1021：打沒有裝甲的、房子、地面換高爆彈（照樣直射：下面照舊算擋住的房子與飛行時間）
  if (!k.indirect) {
    const blockCell = firstBlock(w, u.x, u.z, aim.x, aim.z, homeOf(w, u));   // R021：從自己待的房子往外打
    if (blockCell >= 0 && !(k.flame && burns1002(w, blockCell, aim.unit))) { sh.hitBld = w.occ[blockCell]; sh.ex = center(blockCell % w.n); sh.ez = center((blockCell - (blockCell % w.n)) / w.n); sh.target = 0; }
    sh.T = sh.kind === SHELL_SMALL ? Math.max(1, Math.floor(dist(u.x, u.z, sh.ex, sh.ez) / (3 * SUB))) : Math.max(2, Math.floor(dist(u.x, u.z, sh.ex, sh.ez) / SUB));
  } else {
    let r = Math.floor(d / 12);
    if (!smoke) {
      for (let i = 0; i < (u.ranging?.seen ?? 0); i++) r = Math.max(1, Math.floor(r / 2));
      sh.rangingEpoch = u.ranging?.epoch;
    }
    if (!spotted(w, u.side, aim.x, aim.z)) r *= 2;               // 沒有友軍看得到：盲射，散布加倍
    sh.ex = Math.max(0, Math.min(gridLimit(w), aim.x + randSym(w, r)));
    sh.ez = Math.max(0, Math.min(gridLimit(w), aim.z + randSym(w, r)));
    sh.T = 20 + 2 * Math.floor(d / SUB);
  }
  w.shells.push(sh);
  if (smoke && u.target <= 0) { u.order = ORD_IDLE; delete u.fireAmmo; }
}

// R021：打裝甲目標時只剩穿甲率那一部分（坦克、榴彈砲的穿甲率是 100＝跟以前一樣）；R022：打非裝甲目標剩 soft（既有兵種是 100＝不變）
// R044：開頂的車（驅逐戰車）被步兵打時照「打非裝甲目標」算（既有兵種沒有 openTop＝不變）
function pierced(k: { pierce: number; soft: number; men: number; hollow?: boolean }, t: Unit, dmg: number): number { const tk = UNIT_KINDS[t.kind]; return Math.floor((dmg * (tk.armored && !(tk.openTop && k.men > 0 && !k.hollow) ? k.pierce : k.soft)) / 100); }
// R021：能進駐的單位待在還站著的房子裡時，射線不算自己這棟
function homeOf(w: World, u: Unit): number { if (!UNIT_KINDS[u.kind].garrison) return 0; const b = bldAt(w, cellOf(u.x), cellOf(u.z)); return b && b.hp > 0 ? b.id : 0; }

function damageUnit(w: World, u: Unit, dmg: number, allowGroundCover = true, burn = false): void {   // R1002 burn：火燒不吃任何掩護（呼叫時 allowGroundCover 也給 false）
  if (!u.alive || dmg <= 0) return;
  const x = cellOf(u.x), z = cellOf(u.z);
  const home = !burn && UNIT_KINDS[u.kind].garrison && blocks(w, x, z) ? bldAt(w, x, z) : null;
  // R106：只用命中前已有的彈坑；建築掩護更強，不疊乘。倒塌傷害不吃地形掩護。
  const terrain = !allowGroundCover ? 100 : vegetationAt(w, x, z) ? 50 : inGrid(w, x, z) && w.crater[cellIdx(w, x, z)] > 0 ? 75 : 100;
  const ground = Math.min(terrain, allowGroundCover ? trenchCover(w, x, z) : 100);
  const cover = cover1007(w, u, x, z, allowGroundCover, !home ? ground : Math.min(ground, home.kind === BK_PILLBOX ? 25 : 50));   // R024 碉堡裡只吃四分之一；R1007 站在堆好的沙包裡、沒有裝甲、不是卡車／半履帶車：min（原本, 50）
  u.hp -= Math.floor((dmg * UNIT_KINDS[u.kind].armor * cover) / 10000);
  if (u.hp <= 0) { u.hp = 0; u.alive = false; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; w.events.push({ e: 'kill', unit: u.id }); }
}

function damageBld(w: World, b: Building, dmg: number): void {
  if (b.hp <= 0 || dmg <= 0) return;
  const before = stageOf(b);
  b.hp = Math.max(0, b.hp - dmg);
  const after = stageOf(b);
  if (after !== before) w.events.push({ e: 'stage', bld: b.id, stage: after });
  if (b.hp === 0) for (const u of w.units) {
    if (u.alive && UNIT_KINDS[u.kind].garrison && bldAt(w, cellOf(u.x), cellOf(u.z))?.id === b.id) damageUnit(w, u, 20, false);
  }
}

function land(w: World, s: Shell): void {
  if (s.kind === SHELL_SMOKE) { if (s.fl) spawnFlare26(w, s); else spawnSmoke(w, s); return; }   // R1026 照明彈落地是亮光、不是煙
  const k = s.he ? heSpec21(w, s) : s.shooter ? UNIT_KINDS[w.units[s.shooter - 1].kind] : BOMB93;   // R093 炸彈沒有射手
  if (k.flame && s.kind === SHELL_SMALL && !s.hitBld) { const t0 = unitById(w, s.target), t = t0 && t0.alive && !t0.ride && dist(t0.x, t0.z, s.ex, s.ez) <= AP_HIT_RADIUS ? t0 : null; if (t) { damageUnit(w, t, pierced(k, t, k.dmgUnit), false, true); if (w.rules?.morale) suppress(w, t, SUP_SMALL); } w.events.push({ e: 'impact', kind: s.kind, x: s.ex, z: s.ez, bld: 0 }); return; }   // R1002 火焰：燒到的不吃掩護（房子、碉堡、壕溝、樹林、彈坑都一樣）
  if (s.kind === SHELL_AP || s.kind === SHELL_SMALL) {
    let bounce = false;
    if (s.hitBld) { if (w.rules?.morale) suppressHouse(w, s.hitBld, s.kind === SHELL_SMALL ? k.sup ?? SUP_SMALL : SUP_DIRECT, k.sup && mgSecond(w) ? s.side : -1); const b = w.blds[s.hitBld - 1]; damageBld(w, b, b.kind === BK_PILLBOX ? k.dmgBld >> 2 : k.dmgBld); }   // R024 直射打碉堡只刮掉四分之一；R052 裡面的人被壓（先壓再算房子，倒了也算）
    else {
      const t0 = unitById(w, s.target), t = t0 && !t0.ride ? t0 : null;   // R092：目標中途上了車就當沒有目標（落在地上）
      // R051（rules 帶 ap 才走）：-1 這一發不歸厚度規則管、0 彈開、1 穿透。穿甲彈穿透吃完整傷害；步兵的槍穿透照下面原本的算法；彈開零傷害
      const ap = w.rules?.ap && t && t.alive && dist(t.x, t.z, s.ex, s.ez) <= AP_HIT_RADIUS ? apHit(w.units[s.shooter - 1].kind, s.sx, s.sz, t) : -1;
      const hp0 = t ? t.hp : 0;   // R1020：這一發有沒有傷到它
      if (ap === 0) bounce = s.kind === SHELL_AP;
      else if (ap === 1 && s.kind === SHELL_AP) damageUnit(w, t!, k.dmgUnit);
      else if (t && t.alive && dist(t.x, t.z, s.ex, s.ez) <= AP_HIT_RADIUS) damageUnit(w, t, pierced(k, t, s.kind === SHELL_AP ? Math.floor(k.dmgUnit * armorPct(t, s.sx, s.sz) / 100) : shotDmg91(k, t)));
      if (w.rules?.parts && s.kind === SHELL_AP && t && t.alive && t.hp < hp0) hit20(w, t, s.sx, s.sz);   // R1020：打穿了沒打死的那一發抽部位（彈開的沒傷到）
      if (w.rules?.morale && t && dist(t.x, t.z, s.ex, s.ez) <= AP_HIT_RADIUS) suppress(w, t, s.kind === SHELL_SMALL ? k.sup ?? SUP_SMALL : SUP_DIRECT);   // R052（死了、有裝甲的在 suppress 裡擋）
      if (w.rules?.morale && k.sup && k.supArea && s.kind === SHELL_SMALL) suppressZone(w, s.side, s.ex, s.ez, k.supArea, k.sup >> 1, t && dist(t.x, t.z, s.ex, s.ez) <= AP_HIT_RADIUS ? t : null);   // R080 機槍組的掃射區：落點附近的其他敵人各加一半
    }
    w.events.push(bounce ? { e: 'impact', kind: s.kind, x: s.ex, z: s.ez, bld: s.hitBld, bounce: 1, side: s.side } : { e: 'impact', kind: s.kind, x: s.ex, z: s.ez, bld: s.hitBld });
    return;
  }
  const gun = unitById(w, s.shooter), r = gun?.ranging;
  if (gun?.alive && r && s.rangingEpoch === r.epoch && gun.x === r.x && gun.z === r.z && spotted(w, s.side, s.ex, s.ez)) {
    const target = r.target ? unitById(w, r.target) : null;
    if (!r.target || (target?.alive && target.x === r.ax && target.z === r.az)) r.seen = Math.min(16, r.seen + 1);
  }
  const R = k.splash;
  for (const t of w.units) {
    if (!t.alive || t.ride) continue;   // R092：車上的人不吃濺射
    const d = dist(t.x, t.z, s.ex, s.ez);
    if (d < R) damageUnit(w, t, pierced(k, t, Math.floor((k.dmgUnit * (R - d)) / R)));
  }
  if (w.rules?.morale) suppressBlast(w, s.ex, s.ez, R, k.dmgUnit);   // R052：壓制半徑是殺傷半徑的兩倍
  const cx = cellOf(s.ex), cz = cellOf(s.ez), rc = Math.floor(R / SUB) + 1, hit = new Set<number>();
  for (let z = cz - rc; z <= cz + rc; z++) for (let x = cx - rc; x <= cx + rc; x++) {
    const b = bldAt(w, x, z);
    if (!b || hit.has(b.id) || dist(center(x), center(z), s.ex, s.ez) > R + HALF) continue;
    hit.add(b.id);
    damageBld(w, b, k.dmgBld);
  }
  // R121：同一高爆半徑／建築傷害，但獨立障礙不參加房屋駐守、倒塌傷人或AI候選。
  for (const b of w.wires?.segments ?? []) {
    if (b.hp <= 0) continue;
    let reached = false;
    for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) if (dist(center(x), center(z), s.ex, s.ez) <= R + HALF) reached = true;
    if (reached) { b.hp = Math.max(0, b.hp - k.dmgBld); w.events.push({ e: 'wire' }); }
  }
  if (w.bags) blast1007(w, s.ex, s.ez, R, k.dmgBld);   // R1007：同一個半徑判斷打沙包（人已經在上面算過，這一發的掩護照算）
  if (inGrid(w, cx, cz) && !blocks(w, cx, cz)) { const i = cellIdx(w, cx, cz); if (w.crater[i] < 3) w.crater[i]++; }
  w.events.push(R < UNIT_KINDS[UK_HOWITZER].splash ? { e: 'impact', kind: s.kind, x: s.ex, z: s.ez, bld: 0, r: R } : { e: 'impact', kind: s.kind, x: s.ex, z: s.ez, bld: 0 });
}

function updateShells(w: World): void {
  const keep = [];
  for (const s of w.shells) {
    s.t++;
    if (s.t >= s.T) land(w, s); else keep.push(s);
  }
  w.shells = keep;
}

export const END_WAIT_CELLS = 3;   // R077：落點離剩下那棟指揮部的佔地幾格以內的砲彈才等（暫定；遊戲裡最大的殺傷半徑 1.5 格的兩倍）
// (x, z) 離建築佔地的距離不超過 r（位置單位；用各軸的距離取大的，方形的範圍）
const nearBld = (b: { x: number; z: number; w: number; d: number }, x: number, z: number, r: number): boolean =>
  Math.max(b.x * SUB - x, x - (b.x + b.w) * SUB, 0) <= r && Math.max(b.z * SUB - z, z - (b.z + b.d) * SUB, 0) <= r;
function checkWinner(w: World): void {
  if (w.raid) return;   // R1032 突襲：勝負只看 step32（敵方指揮部倒了不算贏）
  if (w.zombies) {
    const hq = w.eco?.hq[SIDE_PLAYER] ?? 0;
    if (w.winner < 0 && (hq ? !hqAlive(w, SIDE_PLAYER) : !w.units.some(u => u.alive && u.side === SIDE_PLAYER))) w.winner = SIDE_ENEMY;
    return; // 沒有喪屍不算贏；指揮部失守立即結束。
  }
  if (w.landing) { if (w.winner < 0) w.winner = landingWinner(w); return; }   // R1015 海岸防守：指揮部倒了敵方勝；八波完、岸上清空玩家勝
  if (w.eco?.end) {   // R077 勝負判定第二版（eco 指令帶 end 才用）：指揮部倒了，只等還打得到另一棟指揮部的砲彈；不相干的砲彈不再拖著不宣布
    const a = hqAlive(w, SIDE_PLAYER), b = hqAlive(w, SIDE_ENEMY), left = a ?? b;
    if (w.winner >= 0 || (a && b)) return;
    if (left && w.shells.some(s => s.kind !== SHELL_SMOKE && (s.hitBld === left.id || nearBld(left, s.ex, s.ez, END_WAIT_CELLS * SUB)))) return;
    w.winner = !left ? 2 : a ? SIDE_PLAYER : SIDE_ENEMY;
    return;
  }
  if (w.winner >= 0 || w.shells.some(s => s.kind !== SHELL_SMOKE)) return; // 只等可能改變結局的砲彈；無傷害煙幕不拖延戰報
  if (w.eco) {   // R019：有指揮部時，指揮部塌了才輸（全軍覆沒但指揮部還在可以再出兵）
    const a = !!hqAlive(w, SIDE_PLAYER), b = !!hqAlive(w, SIDE_ENEMY);
    if (!a && !b) w.winner = 2; else if (!b) w.winner = SIDE_PLAYER; else if (!a) w.winner = SIDE_ENEMY;
    return;
  }
  let a = false, b = false;
  for (const u of w.units) if (u.alive) { if (u.side === SIDE_PLAYER) a = true; else if (u.side === SIDE_ENEMY) b = true; }
  if (!a && !b) w.winner = 2; else if (!b) w.winner = SIDE_PLAYER; else if (!a) w.winner = SIDE_ENEMY;
}

export function step(w: World, cmds: Command[], placementResults?: (SandboxError | null)[]): void {
  w.events = [];
  if (w.sandbox) {
    for (const c of cmds) {
      const result = applyCommand(w, c);
      // Presentation feedback only: ordered results from the actual application,
      // never stored in World or folded into replay/hash state.
      if (c.t === 'sandboxPlace') placementResults?.push(typeof result === 'string' ? result : null);
    }
    w.sandbox.frame++;
    if (!w.sandbox.running) return; // 不碰移動／裝填／砲彈／煙幕／聲測或戰鬥 tick。
  } else {
  { const m = cmds.find(c => c.t === 'map'); if (m?.t === 'map' && m.id === MAP_HILLS) applyMap(w, MAP_HILLS, m.vegetation); }   // R055 丘陵：植被旗標照收；同一步只看第一個 map 指令（跟舊地圖一樣先到先套）。下一行的舊條件原樣不動（有守衛錨著它）；丘陵套好之後下一行再套一次不會動它
  for (const c of cmds) if (c.t === 'map') { if (c.id === MAP_HYTHE) applyMap(w, MAP_HYTHE, c.vegetation); break; }   // R090 海斯：同一步只看第一個 map 指令、植被旗標照收（下一行有守衛錨著，不動）
  for (const c of cmds) if (c.t === 'map') applyMap(w, c.id | 0, c.id === 0 || c.id === 1 || c.id === 2 || c.id === 3 ? c.vegetation : undefined);   // 地圖最先套；R130 id 3 也保留明確的植被旗標。
  for (const c of cmds) if (c.t === 'map') { if (c.more === 1 && w.tick === 0) applyMoreHouses(w); break; }   // R087 更多房屋：只在第 0 步、只看第一個 map 指令；套完地圖之後、sym 之前（頁面開局也是套地圖、多放房子，第 0 步才折 sym：世界的欄位順序一樣）
  for (const c of cmds) if (c.t === 'map') { if (c.sym === 1 && w.tick === 0) w.sym = 1; break; }   // R084 左右對稱：只在第 0 步、只看第一個 map 指令；要在 eco 之前（指揮部、出生格照它）、地圖之後（世界的欄位順序跟頁面上一樣：頁面開局先套地圖，第 0 步才折 sym）
  for (const c of cmds) if (c.t === 'rules') applyRules(w, c);   // R046：地圖之後、喪屍與布陣之前
  for (const c of cmds) if (c.t === 'zombies') startZombies(w);
  for (const c of cmds) if (c.t === 'landing') startLanding(w, c.drop, c.hd, c.stage, c.carry, c.evac);   // R1015 海岸防守
  if (w.landing) cmds = cmds.filter(c => !('side' in c) || c.side === SIDE_PLAYER);   // R1015：敵方沒有人指揮（上了岸的由 landing1015.ts 管）
  if (w.zombies) cmds = cmds.filter(c => !('side' in c) || c.side === SIDE_PLAYER); // 布陣也走同一個敵方命令禁令。
  for (const c of cmds) { if (c.t === 'build') applyBuild(w, c); else if (c.t === 'trench') applyTrench(w, c); }   // R118：布陣保留相對順序，全部先於移動與 HQ
  for (const c of cmds) if (c.t !== 'build' && c.t !== 'trench' && c.t !== 'map') applyCommand(w, c);
  }
  ecoStep(w);   // R019：補給與生產（電腦想之前，剛出生的單位這一步就能被指揮）
  if (w.zombies) zombiesStep(w, (a, b) => zombieVision(w, a, b));
  if (w.landing) for (const c of landingStep(w, (side, x, z) => spotted(w, side, x, z))) applyCommand(w, c);   // R1015：出一波、靠岸放人、上了岸的往指揮部打
  // R018：電腦在玩家指令之後、單位移動之前想（每隔 AI_THINK 步想一次），下的指令跟玩家的一樣套用
  if (w.ai) for (const st of w.ai) if (w.tick >= st.next) {
    const see = st.v ? memoSpotted(spotted) : spotted;   // R057：第二版先照第一版想一遍，再改寫（沒帶 v 的電腦完全照舊）；兩次想共用「看得到誰」
    const thought = aiThink(w, st, see);
    for (const c of st.v ? aiThink2(w, st, see, thought) : thought) applyCommand(w, c);   // R078：v＝3 也走 aiThink2（戰術同第二版，生產換成 ai3.ts）
    if (st.five && w.rules?.night) { const c = aiFlare26(w, st.side); if (c) applyCommand(w, c); }   // R1026：第五版電腦夜裡照亮自己前線的前面
    st.next = w.tick + AI_THINK[st.level];
  }
  if (w.rules?.parts) parts20Step(w);   // R1020：履帶修理倒數（移動之前）
  for (const u of w.units) if (u.alive) moveUnit(w, u);
  separate(w);
  if (w.mines) mines1009Step(w, (u, d) => damageUnit(w, u, d, false));   // R1009：戳到、工兵不走進知道的雷、觸雷（移動推擠之後、開火之前；carry92 照舊在後面放人、扣跳車的血）
  for (const u of w.units) if (u.alive && !u.ride && !u.towBy) fireUnit(w, u);
  updateShells(w);
  if (w.sky) air93Step(w, land, w.landing?.air && w.winner < 0 ? p => drop16(w, p) : undefined);   // R093：放在 carry92 之前，這一步炸死的，跳車照算；R1016 分出勝負就不再放人（同駁船）
  if (w.eco?.tp) carry92(w, (u, d) => damageUnit(w, u, d, false));   // R092 放下或跟著車（這一步該死的都死了）
  if (w.rules?.morale) moraleStep(w);   // R052：陣亡的震撼、壓制值照時間退
  if (w.zombies) finishZombiesStep(w);
  if (w.landing) finishLanding(w);   // R1015
  if (!w.sandbox) checkWinner(w);
  if (w.bridgehead) stepBridgehead(w);
  if (w.points) step22(w);   // R1022 奪點戰：佔、補給、扣點、扣光的輸
  if (w.convoy) step24(w);   // R1024 護送：算送到與被毀、出下一台、定勝負
  if (w.rival) step24(w, w.rival);   // R1036 搶運：敵方的車隊照同一套算（我方的先算）
  if (w.assault) step30(w);   // R1030 攻堅：時間到、敵方指揮部還在，敵方贏（R1031 堅守：玩家贏）
  if (w.raid?.watch) step33(w);   // R1033 警報：查有沒有被發現、到時派援兵
  if (w.raid) step32(w);   // R1032 突襲：突擊隊全倒、時間到敵方贏；砲打完、活著的全回來玩家贏
  w.tick++;
  advanceSmoke(w);
  if (w.rules?.night) step26(w);   // R1026：熄掉的照明彈、過了的火光拿掉
  updateCounterbattery(w);
}

// 從指令紀錄跑到第 ticks 步（重播與守衛用）。紀錄要照 tick 排好。
export function runLog(w: World, log: LoggedCommand[], ticks: number): World {
  let i = 0;
  while (commandTick(w) < ticks) {
    const now: Command[] = [];
    while (i < log.length && log[i].tick <= commandTick(w)) { if (log[i].tick === commandTick(w)) now.push(log[i].cmd); i++; }
    step(w, now);
  }
  return w;
}
