// R046 遭遇戰設定（介面這一半）：兵力、補給速度、亂數村莊的狀態；讀網址；產生第 0 步的 rules 指令。
// 模擬那一半在 src/sim/rules.ts。種子由 main.ts 自己拿著（重播、守衛都用它），這裡只管怎麼讀、怎麼抽。
// 亂數村莊＝萊伊那一格換成 createWorld 原本的村莊（地圖 0）；main.ts 的 reset() 看 village 決定地圖編號。
import { applyRules, type RulesCmd } from '../sim/rules.ts';
import { SCRIPT_SEED } from '../sim/script.ts';
import type { World } from '../sim/world.ts';
import { valves } from '../valves.ts';
import { MAP_HILLS } from '../sim/hillMap.ts';
import { MAP_HYTHE } from '../sim/hytheMap.ts';
import { applyMoreHouses } from '../sim/moreHouses.ts';
import { browserStore, type Store } from './replayStore.ts';
import { withNight26 } from './night1026.ts'; import { time27 } from './dusk1027.ts';   // R1026 夜戰；R1027 黃昏與拂曉
import { wx56, withWeather56 } from './weather056.ts';   // R056 天候

export const FORCE_TEXT = ['', '精簡', '標準', '加倍'];
export const FORCE_SUB = ['', '約一半', '照原樣', '兩倍'];
export const SUPPLY_TEXT = ['', '慢', '標準', '快'];
export const SUPPLY_SUB = ['', '每 2 秒 +1', '每秒 +1', '每秒 +2'];
export const SEED_MAX = 0xffffffff;

// 網址的 ?force=、?supply=：只認 1 與 3，其他（含沒給、亂寫）都是標準
export const level = (v: string | null | undefined): number => (v === '1' ? 1 : v === '3' ? 3 : 2);
// 種子輸入：只收 0–4294967295 的十進位整數；其他回傳 null（輸入框改回原值）
export function parseSeed(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,10}$/.test(t)) return null;
  const n = Number(t);
  return n <= SEED_MAX ? n : null;
}
// 兩項都是標準就不發指令（世界、紀錄都跟沒有這張卡時一樣）
export const rulesCommand = (force: number, supply: number, ap = false, morale = false, moraleVersion = 1): RulesCmd | undefined =>   // moraleVersion（R075）：新開的局送 2（士氣第二版）
  force === 2 && supply === 2 && !ap && !morale ? undefined : { t: 'rules', ...(force !== 2 ? { force } : {}), ...(supply !== 2 ? { income: supply } : {}), ...(ap ? { ap: 1 } : {}), ...(morale ? { morale: moraleVersion } : {}) };   // ap（R051）：穿甲與裝甲厚度；morale（R052）：士氣與壓制
// R1020 車輛部位損傷：開新局的 rules 指令，閥開著、穿甲與士氣都開著（擬真）就多帶 parts＝1；經典、只開一條的舊連結、閥關著原樣
export const withParts20 = (cmd: RulesCmd | undefined, on: boolean): RulesCmd | undefined => (on && cmd?.ap && cmd.morale ? { ...cmd, parts: 1 } : cmd);
// R1021 彈種：同一個條件（閥開著、擬真）多帶 he＝1；兩個閥各管各的
export const withHe21 = (cmd: RulesCmd | undefined, on: boolean): RulesCmd | undefined => (on && cmd?.ap && cmd.morale ? { ...cmd, he: 1 } : cmd);
// merged（R076）：設定頁是「擬真／經典」一個選擇的時候，兩條都開寫「擬真」、都不開寫「經典」；只開一條照舊寫那一條
export const setupSummary = (force: number, supply: number, seed: number, ap = false, morale = false, merged = false): string =>
  `兵力 ${FORCE_TEXT[force]} · 補給 ${SUPPLY_TEXT[supply]} · 種子 ${seed}${merged && ap === morale ? (ap ? ' · 擬真' : ' · 經典') : `${ap ? ' · 穿甲' : ''}${morale ? ' · 士氣' : ''}`}`;
// R076：新開的遭遇戰（網址沒帶設定、本機也沒有選過）預設是不是擬真。判準與量到的數字在 docs/tasks/R076-擬真成為預設選項.md：
// R076 當時六條裡「難度還分得出高下」沒過（電腦對電腦時簡單贏困難）。R078 修了難度之後重量：過四條，第 4 條（普通對簡單在擬真下比經典低 16 點）與第 5 條（萊伊普通對普通偏心差 20 點）沒過，
// 所以還是 false。數字在 docs/tasks/R078-難度校正.md；六條都過（或業主另有決定）才改成 true。
export const DEFAULT_REALISM = false;
export const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0];

// ---- R073 記住上次的設定：存本機，下次開頁（網址沒帶任何設定時）照舊 ----
export const SETUP_KEY = 'gtrts.v1.setup';
export const DEFAULT_SEED = SCRIPT_SEED;
export const SETUP_PARAMS = ['seed', 'map', 'mode', 'ai', 'force', 'supply', 'ap', 'morale', 'night', 'weather'];   // night（R1026）、weather（R056）   // 網址帶了其中任何一項＝整份照網址，不用存下來的
export type SetupMap = 'rye' | 'village' | '64' | '96' | 'hills' | 'hythe';   // hills：R055 丘陵；hythe：R090 海斯（128×128）
export interface SavedSetup { v: 1; map: SetupMap; mode: 'battle' | 'zombies' | 'landing'; ai: number; force: number; supply: number; seed: number; ap?: 1; morale?: 1; rules?: 1; night?: number; weather?: number }   // ap（R051）、morale（R052）：開著才有這一欄；rules（R076）：擬真／經典是玩家自己選過的（沒有這一欄、兩條又都沒開＝當時只是預設值）
const aiLevel = (v: unknown): number => (v === 1 || v === 3 ? v : 2);
const three = (v: unknown): number => (v === 1 || v === 3 ? v : 2);

// 讀本機那一份：讀不到、不是第 1 版、壞掉 → null；個別欄位亂填 → 那一欄用預設值。不丟例外
export function loadSetup(store: Store | null): SavedSetup | null {
  try {
    const raw = store?.getItem(SETUP_KEY);
    if (!raw) return null;
    const x: unknown = JSON.parse(raw);
    if (typeof x !== 'object' || x === null || Array.isArray(x)) return null;
    const r = x as Record<string, unknown>;
    if (r.v !== 1) return null;
    const seed = typeof r.seed === 'number' && Number.isInteger(r.seed) && r.seed >= 0 && r.seed <= SEED_MAX ? r.seed : DEFAULT_SEED;
    return { v: 1, map: r.map === 'village' || r.map === '64' || r.map === '96' || r.map === 'hills' || r.map === 'hythe' ? r.map : 'rye', mode: r.mode === 'zombies' ? 'zombies' : r.mode === 'landing' && r.map === 'hythe' ? 'landing' : 'battle', ai: aiLevel(r.ai), force: three(r.force), supply: three(r.supply), seed, ...(r.ap === 1 ? { ap: 1 as const } : {}), ...(r.morale === 1 ? { morale: 1 as const } : {}), ...(r.rules === 1 ? { rules: 1 as const } : {}), ...(r.night === 1 || r.night === 2 || r.night === 3 || r.night === 4 ? { night: r.night } : {}), ...(r.weather === 6 || r.weather === 1 || r.weather === 2 || r.weather === 3 || r.weather === 4 ? { weather: r.weather } : {}) };   // R1026 夜戰；R1027 黃昏 2、拂曉 3；R056 霧 1、雨 2
  } catch { return null; }
}
export function saveSetup(store: Store | null, setup: SavedSetup): void {
  try { store?.setItem(SETUP_KEY, JSON.stringify(setup)); } catch { /* 存不了（隱私模式、空間滿）就算了 */ }
}

let memory: Store | null = null;   // 這一頁有沒有開記憶（restoreSetup 決定；initSkirmish 照它存）
let linked = false;                // 這一頁是不是用帶設定的網址開的（是的話，沒動過設定就不蓋掉原本記住的那一份）
let chose = false;                 // R076：擬真／經典是不是玩家選過的（本機記著的，或這一頁按過）
// main.ts 讀網址參數時先過這一關：開始選單、遭遇戰設定、這張卡的閥都開著才記；
// 網址沒帶任何設定項時，把存下來的那一份填進這次的參數（只改記憶體裡這一份，不動網址列）
// realism（R076）：沒有任何依據時用的預設（守衛可以傳進來試兩種）
export function restoreSetup(q: URLSearchParams, store: Store | null = browserStore(), realism = DEFAULT_REALISM): URLSearchParams {
  const V = valves(q);
  const fresh = realism && V.r069 && V.r046 && V.r076 && V.r051 && V.r052;   // 新預設是擬真，而且這一頁有設定頁、是一個選擇（玩家看得到、換得掉）
  chose = false;
  memory = V.r069 && V.r046 && V.r073 ? store : null;
  linked = SETUP_PARAMS.some(k => q.has(k) && !(k === 'ap' && !V.r051) && !(k === 'morale' && !V.r052) && !(k === 'night' && !V.r1026) && !(k === 'weather' && !V.r056));   // R051、R052 的閥關著時，網址上的 ap、morale 不算帶了設定
  if (fresh && !linked && !(memory && loadSetup(memory))) { q.set('ap', '1'); q.set('morale', '1'); }   // R076 沒有任何依據（網址沒帶設定、本機也沒存過）：新預設。網址帶了任何一項就整份照網址，跟以前一樣
  if (!memory || linked) return q;
  const s = loadSetup(memory);
  if (!s) return q;
  chose = s.rules === 1 || !!s.ap || !!s.morale;   // 選過，或 R076 之前就開了其中一條（那也是選過的）
  if (s.map !== 'rye') q.set('map', s.map);
  if (s.mode === 'zombies') q.set('mode', 'zombies');
  if (s.mode === 'landing' && V.r1015) q.set('mode', 'landing');   // R1015 海岸防守（只記在海斯）
  if (s.ai !== 2) q.set('ai', String(s.ai));
  if (s.force !== 2) q.set('force', String(s.force));
  if (s.supply !== 2) q.set('supply', String(s.supply));
  if (s.seed !== DEFAULT_SEED) q.set('seed', String(s.seed));
  if (s.ap) q.set('ap', '1');
  if (s.morale) q.set('morale', '1');
  if (s.night && V.r1026) q.set('night', String(s.night));   // R1026 夜戰（R1027：2、3 要這一頁有那兩顆，initSkirmish 再看）
  if (s.weather && V.r056) q.set('weather', String(s.weather));   // R056 天候
  if (fresh && !chose) { q.set('ap', '1'); q.set('morale', '1'); }   // R076 之前存的、兩條都沒開：那時候「關」只是預設值，不是選擇
  return q;
}

export interface Skirmish {
  readonly force: number; readonly supply: number;
  readonly village: boolean;    // 現在選的是不是亂數村莊（R026 閥關著時萊伊那一格本來就是村莊，這裡永遠是 false）
  readonly hills: boolean;      // R055：現在選的是不是丘陵（跟村莊一樣是 32×32 那一格的另一張圖）
  readonly canHills: boolean;   // R055：這一頁有丘陵可選（閥開著）
  readonly hythe: boolean;      // R090：現在選的是不是海斯（跟丘陵一樣當成萊伊那一格的另一張圖；128×128）
  readonly canHythe: boolean;   // R090：這一頁有海斯可選（閥開著）
  readonly remembers: boolean;  // R073：這一頁會把設定存到本機（設定頁才有「恢復預設」）
  readonly ap: boolean;         // R051：穿甲與裝甲厚度開著
  readonly canAp: boolean;      // R051：這一頁有這顆開關（閥開著）
  readonly morale: boolean;     // R052：士氣與壓制開著
  readonly help: boolean;       // R075：設定頁「擬真規則」那一列下面要不要有說明文字（閥）
  readonly merged: boolean;     // R076：設定頁是「擬真／經典」一個選擇（閥開著、兩條規則的閥也都開著）
  choose: (real: boolean | null) => void;   // R076：選擬真（true）、經典（false）；null＝回到預設、當作沒選過
  readonly canMorale: boolean;  // R052：這一頁有這顆開關（閥開著）
  readonly night: number;       // R1026：夜戰（1）；R1027：黃昏（2）、拂曉（3）；0＝白天
  readonly canNight: boolean;   // R1026：這一頁有「時間」那一列（閥開著）
  readonly canDusk: boolean;    // R1027：那一列多「黃昏」「拂曉」兩顆（閥開著）
  readonly canCycle: boolean;   // R1028：那一列多「日夜」一顆（閥開著）
  readonly weather: number;     // R056：霧（1）、雨（2）；0＝晴
  readonly canWeather: boolean; // R056：這一頁有「天候」那一列（閥開著）
  readonly canChange: boolean;  // R1029：那一列多「晨霧」「陣雨」兩顆（閥開著）
  readonly canMany: boolean;    // R1035：那一列再多「多變」一顆（閥開著）
  set: (patch: { force?: number; supply?: number; village?: boolean; hills?: boolean; hythe?: boolean; ai?: number; ap?: boolean; morale?: boolean; night?: number; weather?: number }) => void;
  start: (w: World) => RulesCmd | undefined;   // 新的一局：直接套到世界上（布陣時就看得到），回傳要記進紀錄的指令
  adopt: (w: World) => void;                   // R074：接回一局存檔——照那個世界把設定對齊（之後「重新開始」是同一種局），不動世界
}

// canVillage：R026 閥開著（萊伊在）才另外有「村莊」可選
export function initSkirmish(q: URLSearchParams, canVillage: boolean): Skirmish {
  const store = memory, canAp = valves(q).r051;
  const canHills = valves(q).r055 && canVillage, fallback: SetupMap = canVillage ? 'rye' : 'village';   // R055：丘陵跟村莊一樣，是萊伊那一格的另一張圖（R026 的閥關著就沒有）；不能選的時候開出來的是 fallback
  let keptHills = !canHills && loadSetup(store)?.map === 'hills';   // 這一頁不能選丘陵：本機記著的丘陵不洗掉，直到玩家在這一頁選了別的地圖
  const canHythe = valves(q).r090 && canVillage; let keptHythe = !canHythe && loadSetup(store)?.map === 'hythe';   // R090：海斯照丘陵的規矩
  const canMorale = valves(q).r052, keptMorale = !canMorale && loadSetup(store)?.morale === 1;   // R052：跟 ap 一樣，閥關著的這一頁不洗掉本機記著的那一項
  const keptAp = !canAp && loadSetup(store)?.ap === 1;   // R051 的閥關著的這一頁：本機原本記著的 ap 原樣留著，不因為這一頁看不到就洗掉
  let owned = !linked, pristine: string | null = null;   // 用連結開的頁：第一次只記下「連結給的那一份」，之後跟它不一樣了才開始存
  const merged = valves(q).r076 && canAp && canMorale;
  let chosen = merged ? chose : loadSetup(store)?.rules === 1;   // R076：存檔要不要帶「選過」的記號（閥關著的這一頁：原本有就留著，自己不加）
  const s = { force: level(q.get('force')), supply: level(q.get('supply')), village: canVillage && q.get('map') === 'village', hills: canHills && q.get('map') === 'hills', hythe: canHythe && q.get('map') === 'hythe', ai: Math.max(1, Math.min(3, Number(q.get('ai') ?? 2) | 0 || 2)), ap: canAp && q.get('ap') === '1', morale: canMorale && q.get('morale') === '1' };
  const canNight = valves(q).r1026, canDusk = canNight && valves(q).r1027, canCycle = canDusk && valves(q).r1028, stored = loadSetup(store)?.night ?? 0; let keptNight = stored && (canNight ? time27(stored, canDusk, canCycle) : 0) !== stored ? stored : 0; let night = canNight ? time27(q.get('night'), canDusk, canCycle) : 0;   // R1026 夜戰：跟 ap 一樣，閥關著的這一頁不洗掉本機記著的那一項   // 難度的讀法跟 main.ts 一樣
  const canWeather = valves(q).r056, canChange = canWeather && valves(q).r1029, canMany = canChange && valves(q).r1035, storedWx = loadSetup(store)?.weather ?? 0; let keptWx = storedWx && (canWeather ? wx56(storedWx, canChange, canMany) : 0) !== storedWx ? storedWx : 0; let weather = canWeather ? wx56(q.get('weather'), canChange, canMany) : 0;   // R056 天候：照 R1026 的規矩，閥關著的這一頁不洗掉本機記著的
  // R073：最近開的那一局是哪張圖、哪個模式、哪個種子（start() 從世界讀）；還沒開過局就還沒有東西可存
  let last: { map: SetupMap; mode: 'battle' | 'zombies' | 'landing'; seed: number } | null = null;
  const persist = () => {
    if (!store || !last) return;
    if (keptHills && last.map !== fallback) keptHills = false;   // 玩家在這一頁選了別的地圖：那才是新的選擇
    if (keptHythe && last.map !== fallback) keptHythe = false;
    const now: SavedSetup = { v: 1, ...last, ...(keptHills ? { map: 'hills' as const } : {}), ...(keptHythe ? { map: 'hythe' as const } : {}), ai: s.ai, force: s.force, supply: s.supply, ...(s.ap || keptAp ? { ap: 1 as const } : {}), ...(s.morale || keptMorale ? { morale: 1 as const } : {}), ...(night || keptNight ? { night: night || keptNight } : {}), ...(weather || keptWx ? { weather: weather || keptWx } : {}), ...(chosen ? { rules: 1 as const } : {}) }, text = JSON.stringify(now);
    if (!owned) { if (pristine === null) { pristine = text; return; } if (text === pristine) return; owned = true; }
    saveSetup(store, now);
  };
  return {
    get force() { return s.force; }, get supply() { return s.supply; }, get village() { return s.village; }, get hills() { return s.hills; }, canHills, get hythe() { return s.hythe; }, canHythe, remembers: !!store, get ap() { return s.ap; }, canAp, get morale() { return s.morale; }, get night() { return night; }, canNight, canDusk, canCycle, get weather() { return weather; }, canWeather, canChange, canMany, canMorale, help: valves(q).r075, merged,
    choose: real => {
      const on = real ?? (DEFAULT_REALISM && merged);
      s.ap = canAp && on; s.morale = canMorale && on; chosen = merged && real !== null;
      persist();
    },
    set: p => {
      if (p.force !== undefined) s.force = level(String(p.force));
      if (p.supply !== undefined) s.supply = level(String(p.supply));
      if (p.village !== undefined) { s.village = canVillage && p.village; if (s.village) { s.hills = false; s.hythe = false; } }
      if (p.hills !== undefined) { s.hills = canHills && p.hills; if (s.hills) { s.village = false; s.hythe = false; } }   // R055：村莊與丘陵是同一格的兩張圖，選一張
      if (p.hythe !== undefined) { s.hythe = canHythe && p.hythe; if (s.hythe) { s.village = false; s.hills = false; } }   // R090：海斯也是這一格的另一張圖
      if (p.ai !== undefined) s.ai = aiLevel(p.ai);
      if (p.ap !== undefined) s.ap = canAp && p.ap;
      if (p.morale !== undefined) s.morale = canMorale && p.morale;
      if (p.night !== undefined && canNight) { night = time27(p.night, canDusk, canCycle); keptNight = 0; }   // R1026；R1027 黃昏、拂曉（這一頁選過了，本機記著的那一項才換掉）
      if (p.weather !== undefined && canWeather) { weather = wx56(p.weather, canChange, canMany); keptWx = 0; }   // R056；R1029；R1035
      persist();
    },
    start: w => {
      if (!w.sandbox && w.tick === 0 && valves(q).r087) applyMoreHouses(w);   // R087 更多房屋：新開的局套完地圖就多放房子（規則之前，跟第 0 步的順序一樣；main.ts 的 issue() 看到世界有 more 就在 map 指令帶 more＝1）
      const cmd = withHe21(withParts20(rulesCommand(s.force, s.supply, s.ap, s.morale, valves(q).r075 ? 2 : 1), valves(q).r1020), valves(q).r1021);   // R1020：擬真（穿甲開著）的新局多帶 parts；R1021 再帶 he
      const out = withWeather56(withNight26(cmd, night, canNight), weather, canWeather);   // R1026：選了夜晚多帶 night（上一行被 he1021 的守衛逐字錨著）；R056 選了霧、雨多帶 weather
      if (out) applyRules(w, out);
      if (w.sandbox) return out;   // 沙盒不記（main.ts 本來就不會拿沙盒世界來，這裡再擋一次）
      // 地圖、種子從世界讀；模式跟 main.ts 的 reset() 用同一個條件（喪屍要等這裡回去之後才開始，世界上還看不到）
      last = { map: w.map === 2 ? '64' : w.map === 3 ? '96' : w.map === MAP_HYTHE ? 'hythe' : w.map === MAP_HILLS ? 'hills' : w.map === 1 ? 'rye' : 'village', mode: valves(q).r045 && q.get('mode') === 'zombies' && w.map !== MAP_HYTHE ? 'zombies' : valves(q).r1015 && q.get('mode') === 'landing' && w.map === MAP_HYTHE ? 'landing' : 'battle', seed: w.seed };
      persist();
      return out;
    },
    adopt: w => {
      night = canNight ? time27(w.rules?.night, canDusk, canCycle) : 0;   // R1026；R1027；R1028
      weather = canWeather ? wx56(w.rules?.weather, canChange, canMany) : 0;   // R056；R1029；R1035
      s.force = three(w.rules?.force); s.supply = three(w.rules?.income); s.ap = canAp && w.rules?.ap === 1; s.morale = canMorale && !!w.rules?.morale;
      s.village = canVillage && !w.map && w.n === 32; s.hills = canHills && w.map === MAP_HILLS; s.hythe = canHythe && w.map === MAP_HYTHE;
      s.ai = aiLevel(w.ai?.find(a => a.side === 1)?.level ?? s.ai);
      if (w.sandbox) return;
      last = { map: w.map === 2 ? '64' : w.map === 3 ? '96' : w.map === MAP_HYTHE ? 'hythe' : w.map === MAP_HILLS ? 'hills' : w.map === 1 ? 'rye' : 'village', mode: w.zombies ? 'zombies' : w.landing ? 'landing' : 'battle', seed: w.seed };
      persist();
    },
  };
}
