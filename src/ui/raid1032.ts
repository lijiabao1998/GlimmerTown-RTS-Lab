// R1032 突襲（頁面那一半）：開始選單的「突襲」鍵、狀態列、開局說明、戰報的字。
// 模擬只看 raid 指令（重播、存檔都不讀網址）。卡面：docs/tasks/R1032-突襲.md。
import { GUNS32, HOME32, TIME32, gunsLeft32, home32, teamLeft32 } from '../sim/raid1032.ts';
import { TICK_HZ, UNIT_KINDS, UK_HOWITZER, SUB, type World } from '../sim/world.ts';
import { watchPart33, watchSummary33 } from './watch1033.ts';   // R1033 警報

// 突襲鍵：開著就回一般對戰，關著就進突襲
export function toggleRaid32(q: URLSearchParams): void {
  if (q.get('mode') === 'raid') q.delete('mode'); else q.set('mode', 'raid');
  q.delete('stage');
}

// 這一局是不是突襲（布陣時世界還沒有 w.raid，看網址）：閥開著、網址 mode=raid、不是沙盒喪屍海岸防守
export const raidMode32 = (q: URLSearchParams, on: boolean, w: World): boolean => on && q.get('mode') === 'raid' && !w.sandbox && !w.zombies && !w.landing;

const mmss = (ticks: number): string => { const s = Math.max(0, Math.ceil(ticks / TICK_HZ)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// 狀態列：還有砲時數砲與突擊隊；砲都沒了數回來幾個
export function raidLine32(w: World): string {
  const s = w.raid!, left = gunsLeft32(w), team = teamLeft32(w), time = mmss(s.until - w.tick);
  const watch = watchPart33(w), clock = `${watch ? ` · ${watch}` : ''} · 還有 ${time}`;   // R1033 警報：「還有」前面多一段（沒有 watch 照舊）
  return left ? `突襲 · 砲 ${left}／${s.guns.length} · 突擊隊 ${team}／${s.team.length}${clock}` : `突襲 · 撤回 ${home32(w)}／${team}${clock}`;
}

// 開局說明（startOrder.ts）
export const raidGoal32 = (): string =>
  `不能造兵、沒有補給。敵方指揮部前面有 ${GUNS32} 門砲（地上紅圈；打掉了變灰），每門旁邊一挺機槍、一班步兵守著。帶突擊隊（步兵三班、機槍組、狙擊手、工兵）摸過去打掉，再全員撤回我方指揮部旁邊（${HOME32} 格內）就贏；突擊隊全倒或 ${TIME32 / TICK_HZ / 60} 分鐘到就輸。砲打不到身邊 ${UNIT_KINDS[UK_HOWITZER].minRange / SUB} 格以內，散開走。`;

// 戰報（reportView.ts）：標題與那一行
export const raidTitle32 = (win: boolean): string => (win ? '突襲成功' : '突襲失敗');
export interface RaidReport32 { used: number; down: number; guns: number; left: number; team: number; alarm?: number }   // R1033 alarm：警報在第幾步（沒拉 -1；沒有 watch 沒這一欄）   // 戰報那一份由 report.ts 自己算（那裡只 import 型別）
export const raidSummary32 = (r: RaidReport32): string =>
  `炸掉砲 ${r.down}／${r.guns} · 突擊隊剩 ${r.left}／${r.team} · 用了 ${mmss(r.used)}${watchSummary33(r.alarm)}`;
