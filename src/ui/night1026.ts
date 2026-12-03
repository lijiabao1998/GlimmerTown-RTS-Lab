// R1026 夜戰（介面這一半）：設定頁「時間：白天／夜晚」、開新局的 rules 指令帶 night、彈種鍵夜裡多一格「照明」、點地面打照明彈。
// 模擬那一半在 src/sim/night1026.ts。卡面：docs/tasks/R1026-夜戰.md
import type { RulesCmd } from '../sim/rules.ts';
import { flares26, FLARE26, FLARE_R26, SIGHT26 } from '../sim/night1026.ts';
import { SUB, TICK_HZ, type World } from '../sim/world.ts';
import { SIDE_PLAYER } from '../side.ts';
import type { AmmoMode, OrderHit, OrderRoute } from './smoke.ts';
import { note27, TIME_NAME27 } from './dusk1027.ts';   // R1027 黃昏與拂曉

// 開新局：設定頁選了夜晚就帶 night＝1（R1027：黃昏 2、拂曉 3；沒有別的規則時自己成一條 rules 指令）；閥關著原樣
export const withNight26 = (cmd: RulesCmd | undefined, night: number, on: boolean): RulesCmd | undefined =>
  on && night ? { ...(cmd ?? { t: 'rules' }), night } : cmd;

// 設定頁那一列與首頁「遭遇戰設定」那一行
export const NIGHT_ROW26 = '時間';
export const DAY_SUB26 = '看得遠';
export const NIGHT_SUB26 = `視野剩三分之一，開火與照明彈會照亮`;
export const nightSummary26 = (night: number): string => (night ? ` · ${TIME_NAME27[night] ?? '夜晚'}` : '');   // R1027：黃昏、拂曉

// 彈種鍵：高爆 → 煙幕 →（夜裡）照明 → 高爆
export const nextAmmo26 = (a: AmmoMode, night: boolean): AmmoMode => (a === 'he' ? 'smoke' : a === 'smoke' && night ? 'flare' : 'he');
export const AMMO_TEXT26: Record<AmmoMode, string> = { he: '高爆', smoke: '煙幕', flare: '照明' };
export const ammoLabel26 = (a: AmmoMode, night: boolean): string => `彈種：${AMMO_TEXT26[a]}；點按切換${AMMO_TEXT26[nextAmmo26(a, night)]}`;

// 砲擊模式、彈種是照明：選取裡的迫擊砲、榴彈砲對點到的那一格（點到單位就是它站的那一格）打一發；不是照明就交給下一段
export function flareRoute26(w: World, selected: Iterable<number>, fireMode: boolean, ammo: AmmoMode, hit: OrderHit): OrderRoute | null | undefined {
  if (!fireMode || ammo !== 'flare') return undefined;
  const ids = [...selected].filter(id => { const u = w.units[id - 1]; return u?.alive && u.side === SIDE_PLAYER && flares26(w, u.kind); });
  const t = hit.unit ? w.units[hit.unit - 1] : null;
  const cell = t ? [Math.floor(t.x / SUB), Math.floor(t.z / SUB)] : hit.building ?? (hit.ground ? [Math.floor(hit.ground.x), Math.floor(hit.ground.z)] : null);
  if (!ids.length || !cell || cell[0] < 0 || cell[1] < 0 || cell[0] >= w.n || cell[1] >= w.n) return null;
  return { commands: [{ t: 'fireAt', side: SIDE_PLAYER, ids, x: cell[0], z: cell[1], ammo: 'flare' }], marker: { x: cell[0] + 0.5, z: cell[1] + 0.5, hostile: true } };
}

// 開局說明（提示列最後一棒：tech50 的 hint50 → 地雷 → 炸橋 → 這裡）：夜戰開局 10 秒內、別的提示都沒話說的時候
export const NIGHT_NOTE26 = `夜戰：看得到的距離剩白天的 ${SIGHT26}%；開火的那一格 3 秒內照白天的距離被看見；迫擊砲、榴彈砲按「砲擊」、彈種換「照明」點地面，${FLARE_R26 / SUB} 格內亮 ${FLARE26 / TICK_HZ} 秒`;
export const NOTE_TICKS26 = 10 * TICK_HZ;
export const note26 = (w: World): string | undefined => (w.rules?.night === 1 && w.tick < NOTE_TICKS26 ? NIGHT_NOTE26 : note27(w));   // R1027：黃昏、拂曉的局說自己的
