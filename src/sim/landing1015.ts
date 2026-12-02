// R1015 海岸防守：海斯（地圖 5）的左上角變成海，敵方坐登陸駁船一波波搶灘，玩家守海岸、運河與指揮部。
// 新開的局帶 landing 指令才有（第 0 步、地圖之後、eco 之前套，同喪屍防守）；沒有 w.landing 的世界一行都不會走到。
// 只用整數；亂數只抽 World.rng（每一波抽一次航道的偏移）。卡面：docs/tasks/R1015-海岸防守.md。數字都是暫定（業主 2026-12-02：先內容與模式，平衡之後再量）。
import { MAP_HYTHE } from './hytheMap.ts';
import { hqAlive } from './eco.ts';
import { randInt } from './rng.ts';
import { dist } from './math.ts';
import { VEG_NONE } from './vegetation.ts';
import type { AiCmd } from './ai.ts';
import { startAir16, launch16, air16Step, carrying16, air16Ok, type Air16 } from './airborne1016.ts';   // R1016 空降
import { startHome17, home17Ok, shielded17 } from './homeDefence1017.ts';   // R1017 本土防衛的兵器
import { carry18, start18, hold18, first18, last18, land18Ok, carryOk18 } from './campaign1018.ts';   // R1018 戰役
import { startEvac19, evacStep, evacWinner, evac19Ok, type Evac19 } from './evac1019.ts';   // R1019 撤退
import { home20 } from './parts1020.ts';   // R1020 歸建的乘員不算損失
import {
  SUB, TICK_HZ, SIDE_PLAYER, SIDE_ENEMY, UNIT_KINDS, UK_BARGE, UK_INFANTRY, UK_MG, UK_LIGHT, UK_TANK, UK_HEAVY, UK_MORTAR, UK_ASSAULT, UK_ARMORED_CAR,
  ORD_IDLE, ORD_MOVE, ORD_ATTACK, ORD_FIRE_AT, SEA15, center, cellIdx, cellOf, inGrid, sea15 as atSea, type World, type Unit,
} from './world.ts';
export { SEA15, sea15 } from './world.ts';   // 海是 x＋z < SEA15（24）：海灘是 24 ≤ x＋z < 34（hytheMap.ts 的 coast），三座圓形砲塔在 x＋z＝30；定義放在 world.ts（wireBlocks 要用）

export const SHORE15 = SEA15 - 1;           // 岸邊那一排海格（駁船靠岸停的地方）
export const OFFING15 = 7;                  // 駁船出現的那一排（x＋z＝7 附近、照航道在岸邊的位置等比例放）：每艘在海上都要開十幾格
export const FIRST15 = 90 * TICK_HZ;        // 第一波出發（開戰 90 秒）
export const PERIOD15 = 120 * TICK_HZ;      // 之後每 120 秒一波
export const RAMP15 = 2 * TICK_HZ;          // 靠岸後放下跳板、人下船要 2 秒
export const KEEP_MEDIUM15 = 2;             // 玩家開局留幾輛中坦克（重坦克一輛不留）
export const THINK15 = 20;                  // 上了岸的敵人每 20 步想一次（照編號錯開）
// 每一波載什麼（每艘一個）；第幾波＝陣列的第幾列。史實只取相對關係：先步兵、後車輛（卡面第 3 節）
const I = UK_INFANTRY, M = UK_MG, L = UK_LIGHT, T = UK_TANK, P = UK_MORTAR, A = UK_ASSAULT, C = UK_ARMORED_CAR;
export const WAVES15: readonly (readonly number[])[] = [
  [I, I, I],
  [I, I, I, M],
  [I, I, I, M, L],
  [I, I, I, M, L, T],
  [I, I, I, I, M, T, P],
  [I, I, I, I, M, L, T, A],
  [I, I, I, I, M, M, T, T, A],
  [I, I, I, I, M, M, T, T, A, C],
];

// 一艘駁船：id＝單位編號；cargo＝載的單位種類（−1＝已經放下）；(sx, sz) 出現的格、(lx, lz) 靠岸的格；t：0 開往岸邊、1–RAMP15 放跳板、−1 放完退回外緣
export interface Boat15 { id: number; cargo: number; sx: number; sz: number; lx: number; lz: number; t: number }
export interface Landing15 { version: 1; from: number; cut: number; wave: number; next: number; boats: Boat15[]; sunk: number; landed: number; killed: number; lost: number; air?: Air16; hd?: 1; stage?: 1 | 2 | 3; carried?: number; evac?: Evac19 }   // R1019 evac：landing 指令帶 evac＝1 才有（evac1019.ts）。R1018 stage：戰役的第幾段、carried：開局帶了上一段的幾個兵（campaign1018.ts）。R1016 air：landing 指令帶 drop＝1 才有（airborne1016.ts）。from＝開局時有幾個單位（編號大於它的敵方才是上岸的）；cut＝開局拿掉的玩家單位（不算損失）

export function startLanding(w: World, drop?: number, hd?: number, stage?: number, carry?: readonly number[], evac?: number): void {
  if (w.tick !== 0 || w.landing || w.zombies || w.sandbox || w.eco || w.map !== MAP_HYTHE) return;
  // 敵方起手從對局拿掉（同喪屍：id 是 units[id-1] 的位址，留下不畫、不當目標的空槽）；電腦也拿掉
  for (const u of w.units) if (u.side === SIDE_ENEMY) { u.alive = false; u.hp = 0; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; }
  if (w.ai) { w.ai = w.ai.filter(a => a.side === SIDE_PLAYER); if (!w.ai.length) delete w.ai; }
  // 玩家是本土防衛：1940 年 9 月英國本土缺坦克（敦克爾克之後），開局只留兩輛中坦克、兩輛輕坦克、砲與觀測員；其餘的車拿掉（同上，留空槽）
  let medium = 0, cut = 0;
  for (const u of w.units) if (u.alive && u.side === SIDE_PLAYER && (u.kind === UK_HEAVY || (u.kind === UK_TANK && ++medium > KEEP_MEDIUM15))) { u.alive = false; u.hp = 0; u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; cut++; }
  const ev = evac === 1;   // R1019 撤退：不跟空降、戰役一起（帶了也不看）
  const st = !ev && (stage === 1 || stage === 2 || stage === 3) ? stage : 0, take = st >= 2 && carry && carryOk18(st, carry, hd) ? carry : undefined;   // R1018 戰役
  let carried: number | undefined;
  if (take) { const [c, n] = carry18(w, take); cut += c; carried = n; }   // R1018：開局的裝甲連換成上一段活下來的兵
  w.landing = { version: 1, from: w.units.length, cut, wave: 0, next: FIRST15, boats: [], sunk: 0, landed: 0, killed: 0, lost: 0 };
  if (ev) w.landing.evac = startEvac19(w);   // R1019 撤退：開局多一支撤退下來的縱隊
  if (drop === 1 && !ev) w.landing.air = startAir16();   // R1016 空降
  if (hd === 1) startHome17(w);   // R1017：運河的四座碉堡各一班本土防衛隊；生產多兩種兵（eco.ts）
  if (st) start18(w, st, carried);   // R1018：從這一段的第一波開始、開局就在岸上的敵人
  if (w.vegetation) for (let z = 0; z < SEA15; z++) for (let x = 0; x + z < SEA15; x++) if (inGrid(w, x, z)) w.vegetation.cells[cellIdx(w, x, z)] = VEG_NONE;   // 海上不長樹籬
}

// 這一局打第幾波到第幾波（不含）：沒有 stage＝整場 8 波；R1018 戰役＝那一段（戰報、狀態列用）
export const span15 = (s: { stage?: number }): [number, number] => [first18(s), last18(s, WAVES15.length)];

// 畫面用（不改世界）：開局拿掉的單位（敵方起手全部；玩家的重坦克、第 KEEP_MEDIUM15 輛之後的中坦克）、退回外緣離開地圖的駁船——這些都不畫成殘骸
export function gone15(w: World, u: Unit): boolean {
  const s = w.landing;
  if (!s || u.alive) return false;
  if (u.kind === UK_BARGE) return u.hp > 0;
  if (s.evac && u.side === SIDE_PLAYER && (u.hp > 0 || atSea(w, cellOf(u.x), cellOf(u.z)))) return true;   // R1019：上了船的（撤出了或還在船上）、跟著船沉在海裡的
  if (u.id > s.from) return false;
  if (s.carried !== undefined) return u.side === SIDE_ENEMY || u.id <= s.from - s.carried;   // R1018：開局的裝甲連整個換成帶來的兵（帶來的倒了照樣畫殘骸）
  if (u.side === SIDE_ENEMY || u.kind === UK_HEAVY) return true;
  if (u.side !== SIDE_PLAYER || u.kind !== UK_TANK) return false;
  let rank = 0;
  for (const t of w.units) { if (t.id > u.id) break; if (t.side === SIDE_PLAYER && t.kind === UK_TANK) rank++; }
  return rank > KEEP_MEDIUM15;
}

// 航道：n 艘平均分在岸邊（x 從 2 到 SHORE15−2），每艘在自己那一段裡偏一格以內；整波共用一次亂數
export function lanes15(w: World, n: number): number[] {
  const lo = 2, span = SHORE15 - 3, gap = Math.max(1, Math.floor(span / n)), off = randInt(w, gap);
  return Array.from({ length: n }, (_, i) => lo + i * gap + ((off + i) % gap));
}

// 從 (x, z) 一格一格開到 (gx, gz)（先斜、再直）；只往岸邊走，所以 x＋z 只增不減，全程在海上
function sail(w: World, x: number, z: number, gx: number, gz: number): number[] {
  const out: number[] = [];
  while (x !== gx || z !== gz) { x += Math.sign(gx - x); z += Math.sign(gz - z); out.push(cellIdx(w, x, z)); }
  return out;
}

// 出發的格子：照航道在岸邊的位置等比例放在 x＋z＝OFFING15 那一排；同一波已經有船在那一格，就往外海退一排（同一格疊著出發會一路重疊）
export function starts15(at: readonly number[]): [number, number][] {
  const used = new Set<number>();
  return at.map(a => {
    const want = Math.floor((a * OFFING15) / SHORE15);
    let row = OFFING15;
    while (row > 0 && used.has(Math.min(want, row) * 64 + row)) row--;
    const sx = Math.min(want, row);
    used.add(sx * 64 + row);
    return [sx, row - sx];
  });
}

function launch(w: World, cargo: number, a: number, [sx, sz]: [number, number]): Boat15 {
  const lx = a, lz = SHORE15 - a, id = w.units.length + 1;
  w.units.push({ id, side: SIDE_ENEMY, kind: UK_BARGE, x: center(sx), z: center(sz), hp: UNIT_KINDS[UK_BARGE].hp, alive: true, order: ORD_MOVE, target: 0, tx: lx, tz: lz, path: sail(w, sx, sz, lx, lz), pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB });
  w.events.push({ e: 'spawn', unit: id, x: center(sx), z: center(sz) });
  return { id, cargo, sx, sz, lx, lz, t: 0 };
}

// 放人：第一格沙灘（靠岸那一格往內陸一格；x＋z＝SEA15）
function unload(w: World, b: Boat15): void {
  const x = b.lx, z = b.lz + 1, id = w.units.length + 1;
  w.units.push({ id, side: SIDE_ENEMY, kind: b.cargo, x: center(x), z: center(z), hp: UNIT_KINDS[b.cargo].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB });
  w.events.push({ e: 'spawn', unit: id, x: center(x), z: center(z) });
  w.landing!.landed++;
}

const ashore = (u: Unit): boolean => u.alive && u.side === SIDE_ENEMY && u.kind !== UK_BARGE;

// 每一步（玩家指令與 eco 之後、單位移動之前）：出新的一波、駁船靠岸放人退回、上了岸的敵人想下一步。
// sees＝某一方看不看得到那一點（step.ts 的 spotted，不偷看迷霧）；回傳上了岸的敵人的指令，由 step.ts 照玩家指令那樣套用
export function landingStep(w: World, sees: (side: number, x: number, z: number) => boolean): AiCmd[] {
  const s = w.landing;
  if (!s || w.winner >= 0) return [];
  if (s.evac) return evacStep(w, sees, WAVES15);   // R1019 撤退：海上不來駁船，敵人從內陸與兩翼來、小船接人
  if (s.wave < last18(s, WAVES15.length) && w.tick >= s.next) {   // R1018：戰役只打這一段的幾波
    const cargo = WAVES15[s.wave], at = lanes15(w, cargo.length);
    s.wave++; s.next = w.tick + PERIOD15;
    const from = starts15(at);
    cargo.forEach((k, i) => s.boats.push(launch(w, k, at[i], from[i])));
    if (s.air) launch16(w, s.wave - 1);   // R1016：第 3、5、7 波多一批運輸機與滑翔機
  }
  const keep: Boat15[] = [];
  for (const b of s.boats) {
    const u = w.units[b.id - 1];
    if (!u.alive) { if (b.t >= 0) s.sunk++; continue; }   // 打沉了：還沒放人的連人一起沒了
    if (b.t === 0 && u.pathIdx >= u.path.length) b.t = 1;
    else if (b.t > 0 && ++b.t > RAMP15) { unload(w, b); b.t = -1; b.cargo = -1; u.order = ORD_MOVE; u.tx = b.sx; u.tz = b.sz; u.path = sail(w, b.lx, b.lz, b.sx, b.sz); u.pathIdx = 0; }
    else if (b.t < 0 && u.pathIdx >= u.path.length) { u.alive = false; u.order = ORD_IDLE; continue; }   // 退回外緣、離開地圖：不算被打掉（不發 kill 事件）
    keep.push(b);
  }
  s.boats = keep;
  if (s.air) air16Step(w);   // R1016：開局的防空砲、被打下來的貨、傘落地
  // 一整波上岸之前先守著灘頭（打看得到的、不往內陸走）；這一波的船都放完人（或被打沉）才一起往指揮部推。
  // 每個人每 THINK15 步想一次，照編號錯開步數：一整波同一步開始找路（128 格的圖上一條路要幾毫秒）會卡住那一步
  const hold = hold18(s) || s.boats.some(b => b.t >= 0) || (!!s.air && carrying16(s.air));   // R1018：戰役這一段的第一波出發之前，開局就在岸上的也守著   // R1016：天上還載著人、還有傘在落也算
  const hq = hqAlive(w, SIDE_PLAYER), out: AiCmd[] = [];
  let foes: Unit[] | null = null;
  for (const u of w.units) {
    if (!ashore(u) || (u.id + w.tick) % THINK15) continue;
    const k = UNIT_KINDS[u.kind];
    if (u.order === ORD_ATTACK) { const t = w.units[u.target - 1]; if (t?.alive && !t.ride && sees(SIDE_ENEMY, t.x, t.z) && !shielded17(w, u, t)) continue; }   // R1017：打不動的碉堡不耗
    foes ??= w.units.filter(t => t.alive && t.side === SIDE_PLAYER && !t.ride);
    let best: Unit | null = null, bd = k.sight + 1;
    for (const t of foes) { if (shielded17(w, u, t)) continue; const d = dist(u.x, u.z, t.x, t.z); if (d < bd && sees(SIDE_ENEMY, t.x, t.z)) { best = t; bd = d; } }
    if (best) { if (u.order !== ORD_ATTACK || u.target !== best.id) out.push({ t: 'attack', side: SIDE_ENEMY, ids: [u.id], target: best.id }); continue; }
    if (hold || !hq || (u.order === ORD_FIRE_AT && u.tx === hq.x && u.tz === hq.z)) { if (hold && u.order === ORD_ATTACK && w.units[u.target - 1] && shielded17(w, u, w.units[u.target - 1])) out.push({ t: 'stop', side: SIDE_ENEMY, ids: [u.id] }); continue; }   // R1017 審查：守著的時候也放掉打不動的碉堡（不然一整波上岸之前一直耗著）
    out.push({ t: 'fireAt', side: SIDE_ENEMY, ids: [u.id], x: hq.x, z: hq.z });   // 打指揮部：走到打得到的地方、打到變瓦礫（同玩家點房子射擊）
  }
  return out;
}

// 每一步最後：數戰果（擊倒＝上了岸又倒下的；損失＝玩家倒下的）
export function finishLanding(w: World): void {
  const s = w.landing;
  if (!s) return;
  let killed = 0, lost = 0;
  for (const u of w.units) if (!u.alive) { if (u.side === SIDE_PLAYER) { if ((!s.evac || (u.hp <= 0 && u.kind !== UK_BARGE)) && !home20(u)) lost++; } else if (u.id > s.from && u.kind !== UK_BARGE) killed++; }
  s.killed = killed; s.lost = lost - s.cut;
}

// 存檔（worldCodec.ts 的 decodeWorld）：沒有 landing 就沒有駁船；有的話只在海斯、不跟喪屍一起，欄位都是範圍內的整數，每一艘船指到一個駁船單位
export function landOk(r: Record<string, unknown>): boolean {
  const units = r.units as Record<string, unknown>[], l = r.landing as Record<string, unknown> | undefined;
  if (!home17Ok(r)) return false;   // R1017：沒有 hd 就沒有 50、51
  if (l === undefined) return !units.some(u => u.kind === UK_BARGE);
  const int = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
  if (typeof l !== 'object' || l === null || Array.isArray(l) || r.map !== MAP_HYTHE || r.zombies !== undefined || l.version !== 1) return false;
  if (!int(l.from, 0, units.length) || !int(l.wave, 0, WAVES15.length) || !['cut', 'next', 'sunk', 'landed', 'killed', 'lost'].every(k => int(l[k], 0, 0x7fffffff)) || !Array.isArray(l.boats)) return false;
  if (l.air !== undefined && !air16Ok(l.air, r)) return false;   // R1016
  if (!land18Ok(l)) return false;   // R1018
  if (l.evac !== undefined && !evac19Ok(l.evac, r, l)) return false;   // R1019
  const kinds = new Set(WAVES15.flat()), ids = new Set<number>();
  return (l.boats as unknown[]).every(x => {
    const b = x as Record<string, unknown>;
    if (typeof b !== 'object' || b === null || !int(b.id, 1, units.length) || ids.has(b.id as number) || units[(b.id as number) - 1].kind !== UK_BARGE) return false;
    ids.add(b.id as number);
    return (b.cargo === -1 || kinds.has(b.cargo as number)) && int(b.t, -1, RAMP15) && (b.t === -1) === (b.cargo === -1) && ['sx', 'sz', 'lx', 'lz'].every(k => int(b[k], 0, SEA15));
  });
}

// 勝負：指揮部倒了（或根本沒有指揮部、玩家也全倒）→ 敵方；8 波都出發、海上沒有還載著人的船、岸上的敵人全倒 → 玩家；不然 −1
export function landingWinner(w: World): number {
  const s = w.landing!, id = w.eco?.hq[SIDE_PLAYER] ?? 0;
  if (s.evac) return evacWinner(w);   // R1019 撤退：指揮部倒了不算輸，看撤出幾個
  if (id ? !hqAlive(w, SIDE_PLAYER) : !w.units.some(u => u.alive && u.side === SIDE_PLAYER)) return SIDE_ENEMY;
  if (s.wave >= last18(s, WAVES15.length) && !s.boats.some(b => b.t >= 0) && !w.units.some(ashore) && !(s.air && carrying16(s.air))) return SIDE_PLAYER;
  return -1;
}
