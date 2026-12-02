// R1017 本土防衛的兵器：海岸防守的 landing 指令帶 hd＝1 才有（w.landing.hd）。玩家多兩種兵（50 本土防衛隊、51 布倫機槍車，生產在 eco.ts），
// 運河的四座碉堡（R090 的 HYTHE_PILLBOXES）開局各放一班本土防衛隊。只用整數、不抽亂數。卡面：docs/tasks/R1017-本土防衛的兵器.md（數字暫定：先內容與模式）。
import { HYTHE_PILLBOXES } from './hytheMap.ts';
import { SIDE_PLAYER, UNIT_KINDS, UK_HG, UK_CARRIER, ORD_IDLE, SUB, BK_PILLBOX, center, cellOf, bldAt, blocks, type World, type Unit } from './world.ts';

export const KINDS17: readonly number[] = [UK_HG, UK_CARRIER];

// startLanding（landing1015.ts）建好 w.landing 之後叫：每座碉堡那一格放一班本土防衛隊（人在碉堡裡，同步兵進房子）
export function startHome17(w: World): void {
  w.landing!.hd = 1;
  for (const [x, z] of HYTHE_PILLBOXES) {
    const id = w.units.length + 1;
    w.units.push({ id, side: SIDE_PLAYER, kind: UK_HG, x: center(x), z: center(z), hp: UNIT_KINDS[UK_HG].hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: SUB, aimZ: SUB });
    w.events.push({ e: 'spawn', unit: id, x: center(x), z: center(z) });
  }
}

// 上了岸的敵人 u 打不動躲在碉堡裡的 t：打碉堡裡的人，子彈打在碉堡上，碉堡只吃四分之一的對房傷害（step.ts），步槍、機槍算下來是 0——
// 兩邊會一直對峙（本土防衛隊射程短、打不到站在 6 格外的步兵班）。帶 hd 的局，這種的就不跟碉堡耗，繞過去往指揮部推（碉堡裡的人照樣打經過的）。
// 審查：照 step.ts damageUnit 的掩護算——能進駐的兵、站在還立著的碉堡裡（打成瓦礫的、站在上面的砲都不算）
export const shielded17 = (w: World, u: Unit, t: Unit): boolean => w.landing?.hd === 1 && UNIT_KINDS[u.kind].dmgBld >> 2 === 0 && UNIT_KINDS[t.kind].garrison && blocks(w, cellOf(t.x), cellOf(t.z)) && bldAt(w, cellOf(t.x), cellOf(t.z))?.kind === BK_PILLBOX;

// 存檔（landing1015.ts 的 landOk，有沒有 landing 都叫）：hd 只能是 1；沒有 hd 就不能有 50、51（單位與生產佇列）
export function home17Ok(r: Record<string, unknown>): boolean {
  const l = r.landing as { hd?: unknown } | undefined, hd = l?.hd;
  if (hd !== undefined && hd !== 1) return false;
  if (hd === 1) return true;
  const units = (Array.isArray(r.units) ? r.units : []) as Record<string, unknown>[], q = (r.eco as { queue?: unknown } | undefined)?.queue;
  if (units.some(u => KINDS17.includes(u?.kind as number))) return false;
  return !(Array.isArray(q) && q.some(s => Array.isArray(s) && s.some(k => KINDS17.includes(k as number))));
}
