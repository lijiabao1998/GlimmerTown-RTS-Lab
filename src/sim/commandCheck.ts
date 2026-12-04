// R047 指令檢查：外面來的指令紀錄（匯入的重播）進 step() 之前先過這一關。純函式、整數、不碰世界。
// step() 假設指令的形狀是對的（例如 move 一定有 ids 陣列）；形狀不對的東西在這裡擋掉，不讓它走到 step()。
// 只檢查形狀與範圍，不檢查「這一步下這個指令有沒有用」：那是 step() 自己的事（沒用的指令本來就會被略過）。
import type { Command, LoggedCommand } from './step.ts';
import { stageCmdOk18 } from './campaign1018.ts';   // R1018 戰役
import { evacCmdOk19 } from './evac1019.ts';   // R1019 撤退

export const MAX_IDS = 256;           // 一條指令最多點幾個單位（每方人口上限 40、沙盒 32；留很大的餘裕）
export const MAX_LOG = 200000;        // 一份紀錄最多幾筆
export const MAX_TICK = 20 * 60 * 60 * 12;   // 一局最長 12 小時（每秒 20 步）
const LIMIT = 0x7fffffff;

const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= -LIMIT && v <= LIMIT;
const optInt = (v: unknown): boolean => v === undefined || int(v);
const side = (v: unknown): boolean => v === 0 || v === 1;
const ids = (v: unknown): boolean => Array.isArray(v) && v.length <= MAX_IDS && v.every(int);

export function isCommand(x: unknown): x is Command {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
  const c = x as Record<string, unknown>;
  if (c.t === 'landing' && !evacCmdOk19(c)) return false;   // R1019：evac 只收整數、evac＝1 不跟 drop、stage、carry 一起
  if (c.t === 'landing' && !stageCmdOk18(c)) return false;   // R1018：stage 只收 1–3、carry 只收第 2、3 段的真兵種（下面那一句 R1016、R1017 的守衛錨著）
  switch (c.t) {
    case 'move': return side(c.side) && ids(c.ids) && int(c.x) && int(c.z);
    case 'attack': return side(c.side) && ids(c.ids) && int(c.target);
    case 'fireAt': return side(c.side) && ids(c.ids) && int(c.x) && int(c.z) && (c.ammo === undefined || c.ammo === 'smoke' || c.ammo === 'flare');   // R1026 照明彈（收不收由 step.ts 看 night 與兵種）
    case 'fireDiscipline': return side(c.side) && ids(c.ids) && typeof c.hold === 'boolean';
    case 'stop': return side(c.side) && ids(c.ids);
    case 'build': case 'trench': return side(c.side) && int(c.kind) && int(c.x) && int(c.z) && optInt(c.rot);
    case 'ai': return side(c.side) && int(c.level) && optInt(c.v);
    case 'map': return int(c.id) && optInt(c.vegetation) && optInt(c.more) && optInt(c.sym);   // R087 more 排在 sym 前面（R084 的守衛錨著這一行的結尾）
    case 'eco': return optInt(c.hq11) && optInt(c.bag) && optInt(c.mine) && optInt(c.br) && optInt(c.tech) && optInt(c.inf) && optInt(c.guns) && optInt(c.tanks) && optInt(c.armor2) && optInt(c.soviet) && optInt(c.international) && optInt(c.end) && optInt(c.mg) && optInt(c.air) && optInt(c.tp) && optInt(c.sw) && optInt(c.pla);   // R1011 hq11 排在最前面（R095 的守衛錨著這一行的結尾）
    case 'produce': return side(c.side) && int(c.kind);
    case 'rules': return optInt(c.he) && optInt(c.force) && optInt(c.income) && optInt(c.ap) && optInt(c.morale) && optInt(c.parts);   // R1020 parts
    case 'bridgehead': case 'points': case 'convoy': case 'ambush': case 'haul': case 'assault': case 'hold': case 'raid': case 'zombies': case 'sandboxReset': return true;   // R1022 points
    case 'landing': return optInt(c.drop) && optInt(c.hd);   // R1015 landing；R1016 drop；R1017 hd
    case 'sandboxRun': return typeof c.running === 'boolean';
    case 'sandboxPlace': return side(c.side) && int(c.kind) && int(c.x) && int(c.z);
    case 'construct': return side(c.side) && ids(c.ids) && int(c.kind) && int(c.x) && int(c.z);   // R050
    case 'mine': return side(c.side) && ids(c.ids) && int(c.kind) && int(c.x) && int(c.z) && optInt(c.rot) && optInt(c.len);   // R1009
    case 'air': return side(c.side) && int(c.kind) && int(c.x) && int(c.z);   // R093
    default: return false;
  }
}

// 一份紀錄：每筆 { tick, cmd }，tick 是不往回走的非負整數。合格回傳 null，不合格回傳原因（給人看的一句話）
export function checkLog(log: unknown): string | null {
  if (!Array.isArray(log)) return '指令紀錄不是陣列';
  if (log.length > MAX_LOG) return `指令紀錄超過 ${MAX_LOG} 筆`;
  let last = 0;
  for (let i = 0; i < log.length; i++) {
    const e = log[i] as Partial<LoggedCommand> | null;
    if (typeof e !== 'object' || e === null) return `第 ${i + 1} 筆不是指令`;
    if (!int(e.tick) || e.tick < 0 || e.tick > MAX_TICK) return `第 ${i + 1} 筆的步數不對`;
    if (e.tick < last) return `第 ${i + 1} 筆的步數往回走`;
    if (!isCommand(e.cmd)) return `第 ${i + 1} 筆的指令格式不對`;
    last = e.tick;
  }
  return null;
}
