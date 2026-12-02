// R075 看得懂：選中單位的規格與狀態（只讀，不改模擬）。開著穿甲規則寫厚度與穿深，開著士氣規則寫壓制狀態。
// 數字直接讀模擬用的表與函式（ballistics.ts、world.ts 的 moraleState），不另外抄一份。
import { ARMOR_MM, PEN_MM, penetration } from '../sim/ballistics.ts';
import { SUB, UNIT_KINDS, UK_ZOMBIE, UK_CREW, TICK_HZ, cellOf, moraleState, type World, type Unit } from '../sim/world.ts';
import { SIDE_PLAYER } from '../side.ts';   // R085「我方」可以換（連線對戰）
import { heightAt } from '../sim/terrain.ts';
import { PART_TRACK, PART_GUN, PART_ENGINE } from '../sim/parts1020.ts';   // R1020
import { HE21, HE_CLASS21, HE_CALIBER21 } from '../sim/he1021.ts';   // R1021

export const MORALE_NAME = ['穩定', '受壓', '釘住', '潰退'];

// 選中的我方單位（活著的）的一行字，前面接 lead；兩條擬真規則都沒開、沒選到東西、或沒有可寫的：空字串（連 lead 都沒有）
// R055：選中的單位站在多高（沒有高度表、或都在平地＝空字串）
function heightText(w: World, sel: Unit[]): string {
  if (!w.height) return '';
  const hs = sel.map(u => heightAt(w, cellOf(u.x), cellOf(u.z))), lo = Math.min(...hs), hi = Math.max(...hs);
  return hi > 0 ? (lo === hi ? `高度 ${hi}` : `高度 ${lo}–${hi}`) : '';
}

// R1020 車輛部位損傷：選中的車壞了哪裡、選中的乘員幾個人（rules.parts 開著才叫）
const clock = (ticks: number): string => { const s = Math.ceil(ticks / TICK_HZ); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const many = (n: number, total: number): string => (total > 1 ? ` ${n}` : '');

// sel＝選中的我方活著的單位；沒有壞的、也沒有乘員：空陣列
export function partsSpec20(sel: readonly Unit[]): string[] {
  const out: string[] = [], hurt = sel.filter(u => u.pd), crews = sel.filter(u => u.kind === UK_CREW);
  if (hurt.length) {
    const track = hurt.filter(u => u.pd! & PART_TRACK), gun = hurt.filter(u => u.pd! & PART_GUN).length, engine = hurt.filter(u => u.pd! & PART_ENGINE).length, all = sel.length;
    const left = Math.max(...track.map(u => u.fix ?? 0));
    const bits = [track.length ? `履帶斷了${many(track.length, all)}（還要 ${clock(left)}）` : '', gun ? `主砲壞了${many(gun, all)}` : '', engine ? `引擎壞了${many(engine, all)}` : ''].filter(Boolean);
    out.push(`受損：${bits.join('、')}`);
  }
  if (crews.length) {
    const men = crews.reduce((t, u) => t + Math.ceil((u.hp * UNIT_KINDS[UK_CREW].men) / UNIT_KINDS[UK_CREW].hp), 0);
    out.push(`${crews.length > 1 ? `乘員 ${crews.length} 組 ${men} 人` : `乘員 ${men} 人`}：只有手槍、打不動車，走回指揮部就歸建`);
  }
  return out;
}

// R1021 彈種：選中的砲車帶哪一級高爆彈（rules.he 開著才叫）；同一級寫半徑，混選照級數寫幾台；都沒有高爆彈：空陣列
export function heSpec21(sel: readonly Unit[]): string[] {
  const n = new Map<number, number>();
  for (const u of sel) { const c = HE21[u.kind]; if (c) n.set(c, (n.get(c) ?? 0) + 1); }
  if (!n.size) return [];
  const cs = [...n.keys()].sort((a, b) => b - a);
  if (cs.length === 1) return [`高爆 ${HE_CALIBER21[cs[0]]} 公釐（半徑 ${Math.round((HE_CLASS21[cs[0]][0] * 100) / SUB) / 100} 格）`];
  return [`高爆：${cs.map(c => `${HE_CALIBER21[c]} 公釐 ${n.get(c)}`).join('、')}`];
}

// full＝false（R055）：只寫高度（R075 的閥關著時，高度照樣要有）
export function unitSpec(w: World, selected: ReadonlySet<number>, enabled = true, lead = '', full = true): string {
  if (!enabled || (!w.rules?.ap && !w.rules?.morale && !w.rules?.parts && !w.rules?.he && !w.height)) return '';
  const sel = w.units.filter(u => selected.has(u.id) && u.alive && u.side === SIDE_PLAYER);
  if (!sel.length) return '';
  const high = heightText(w, sel);
  if (!full) return high ? lead + high : '';
  const parts: string[] = [];
  if (w.rules?.ap && sel.every(u => u.kind === sel[0].kind)) {   // 厚度與穿深只在選中同一種單位時寫（混選一行寫不下）
    const kind = sel[0].kind, k = UNIT_KINDS[kind], plate = ARMOR_MM[kind];
    if (plate && k.armored) parts.push(`裝甲 正 ${plate[0]}／側 ${plate[1]}／後 ${plate[2]} 公釐`);
    if (PEN_MM[kind] && !k.indirect) parts.push(`穿深 近 ${penetration(kind, SUB)}／遠 ${penetration(kind, k.range)} 公釐`);
  }
  if (w.rules?.morale) {
    const n = [0, 0, 0, 0];
    for (const u of sel) if (!UNIT_KINDS[u.kind].armored && u.kind !== UK_ZOMBIE) n[moraleState(u)]++;   // 會被壓制的：沒有裝甲的（跟 morale.ts 的 suppressible 同一個條件）
    if (n[0] + n[1] + n[2] + n[3]) parts.push(n[1] + n[2] + n[3] === 0 ? '士氣穩定' : `士氣：${n.map((c, i) => (c ? `${MORALE_NAME[i]} ${c}` : '')).filter(Boolean).join('、')}`);
  }
  if (w.rules?.parts) parts.push(...partsSpec20(sel));   // R1020 壞了哪裡、乘員幾個人
  if (w.rules?.he) parts.push(...heSpec21(sel));   // R1021 帶哪一種高爆彈
  if (high) parts.push(high);   // R055
  return parts.length ? lead + parts.join('；') : '';
}
