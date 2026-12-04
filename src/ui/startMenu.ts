// R069 開始選單：開頁先停在選單；右上「選單」鍵叫出同一份（開戰後是暫停選單）。
// 地圖、模式、重新開始、說明、教學都按原本那幾顆鍵（同一段程式，結果跟按舊鍵一樣）；這裡只顯示狀態、轉送動作，不碰世界。
// 電腦難度、暫停、音效由 main.ts 接線傳進來（音效要真的手指點才開得了，不能用程式按舊鍵）。
// R046 遭遇戰設定：多一顆「遭遇戰設定」鍵與設定頁（兵力、補給速度、種子）、地圖多一顆「村莊」；host.skirmish 沒有（?noR046=1）時跟 R069 一模一樣。
import { FORCE_TEXT, FORCE_SUB, SUPPLY_TEXT, SUPPLY_SUB, DEFAULT_SEED, setupSummary, parseSeed, randomSeed, type Skirmish } from './skirmish.ts';
import { netAvailable, netVersusAvailable, openNetPanel } from '../net/client.ts';   // R083 連線合作；R085 連線對戰
import { NIGHT_ROW26, DAY_SUB26, NIGHT_SUB26, nightSummary26 } from './night1026.ts'; import { DUSK_SUB27, DAWN_SUB27, NIGHT_SUB27 } from './dusk1027.ts'; import { CYCLE_SUB28, CYCLE_NAME28 } from './cycle1028.ts';   // R1026 夜戰；R1027 黃昏與拂曉
import { WX_ROW56, CLEAR_SUB56, FOG_SUB56, RAIN_SUB56, wxSummary56 } from './weather056.ts';   // R056 天候
import { MORNING_NAME29, MORNING_SUB29, SHOWER_NAME29, SHOWER_SUB29 } from './weather1029.ts';   // R1029 天候半路變
import { MANY_NAME35, MANY_SUB35 } from './weather1035.ts';   // R1035 天候多變
export type MapChoice = 'rye' | 'village' | 'hills' | 'hythe' | 'large' | 'town';
export type ModeChoice = 'battle' | 'zombies' | 'sandbox' | 'landing' | 'campaign' | 'evac' | 'points' | 'convoy' | 'assault' | 'hold' | 'raid' | 'ambush' | 'haul';   // R1036 haul＝搶運（每張圖都有）   // R1034 ambush＝伏擊（每張圖都有）   // R1032 raid＝突襲（每張圖都有）   // R1031 hold＝堅守（每張圖都有）   // R1030 assault＝攻堅（每張圖都有）   // R1024 convoy＝護送（每張圖都有）   // R1022 points＝奪點戰（五張圖都有）   // R1019 evac＝撤退（只有海斯）   // R1018 campaign＝海岸防守的戰役   // R1015 landing＝海岸防守（只有海斯）
export type MenuKind = 'start' | 'pause';
export interface MenuView {
  kind: MenuKind;
  map: MapChoice; mode: ModeChoice; ai: number;
  maps: MapChoice[]; modes: ModeChoice[];
  aiOn: boolean; rye: boolean; tutorial: boolean; audio: boolean | null;   // audio：null＝沒有音效鍵
  resume: boolean;   // 從「選單」鍵打開（布陣中）：主鍵是「繼續」與「重新開始」，不是「開始」
  setup?: { force: number; supply: number; seed: number; reset?: boolean; ap?: boolean; morale?: boolean; help?: boolean; merged?: boolean; night?: number; dusk?: boolean; cycle?: boolean; weather?: number; change?: boolean; many?: boolean };   // weather（R056）：有這一欄才有「天候」那一列，0 晴、1 霧、2 雨   // night：0 白天、1 夜晚（R1026）、2 黃昏、3 拂曉（R1027；dusk 有才有那兩顆）   // night（R1026）：有這一欄才有「時間」那一列   // merged（R076）：兩條規則收成「擬真／經典」一個選擇   // ap（R051）、morale（R052）：有哪一欄，「擬真規則」那一列就有哪一顆   // R046：有才顯示「遭遇戰設定」；reset（R073）：設定頁有「恢復預設」
  page?: 'setup';                                              // R046：現在看的是設定頁
  replays?: boolean;                                           // R047：有重播面板可開
  saved?: string;                                              // R074：有可以接的存檔（這行字是鍵下面的小字）
  net?: boolean;                                               // R083：有「連線合作」
  vs?: boolean;                                                // R085：有「連線對戰」
}
export interface MenuItem { id: string; label: string; sub?: string; pressed?: boolean; input?: boolean }   // input：可以打字的一格（R046 種子）
export interface MenuLayout { title: string; sub: string; rows: { id: string; title: string; items: MenuItem[]; note?: string }[]; main: MenuItem[]; extra: MenuItem[] }

const MAP_TEXT: Record<MapChoice, [string, string]> = { rye: ['萊伊', '32×32'], village: ['村莊', '32×32'], hills: ['丘陵', '32×32'], hythe: ['海斯', '128×128'], large: ['鄉間', '64×64'], town: ['河鎮', '96×96'] };
const MODE_TEXT: Record<ModeChoice, string> = { battle: '一般對戰', zombies: '喪屍防守', sandbox: '沙盒', landing: '海岸防守', campaign: '戰役', evac: '撤退', points: '奪點', convoy: '護送', assault: '攻堅', hold: '堅守', raid: '突襲', ambush: '伏擊', haul: '搶運' };
export const AI_TEXT = ['', '簡單', '普通', '困難'];

// 選單內容：純資料，不碰 DOM（tests/start-menu.mjs 直接驗）
// R075 擬真規則的說明（設定頁「擬真規則」那一列下面）：這條規則是什麼、畫面上怎麼看、該怎麼打
export const AP_NOTE = '穿甲：砲彈的穿深要比被打那一面的裝甲厚才有傷害，否則彈開（「叮」一聲、不扣血）。打側面與後面、靠近一點打；選中自己的車，下面那行字有厚度與穿深。';
export const MORALE_NOTE = '士氣：步兵與砲組被火力壓住，頭上會出現小方塊——黃色受壓（動作變慢）、橘色釘住（趴下不能動）、紅色垮掉（不開火，會往後跑）。砲彈落在附近就算，停火幾秒恢復。先壓住再衝；碉堡與戰壕最穩。';
export const mixedNote = (ap: boolean): string => `目前只開了${ap ? '穿甲' : '士氣'}（網址或以前存的設定）；按上面任一個就會換掉。`;   // R076
export const rulesNote = (ap: boolean, morale: boolean): string => [ap ? AP_NOTE : '', morale ? MORALE_NOTE : ''].filter(Boolean).join('\n');
export function menuLayout(v: MenuView): MenuLayout {
  const extra: MenuItem[] = [];
  if (v.kind === 'start' && v.tutorial) extra.push({ id: 'sm-tutorial', label: '新手教學' });
  extra.push({ id: 'sm-help', label: '怎麼玩' });
  if (v.kind === 'start' && v.replays) extra.push({ id: 'sm-replays', label: '重播' });
  if (v.kind === 'start' && v.net) extra.push({ id: 'sm-net', label: '連線合作' });
  if (v.kind === 'start' && v.net && v.vs) extra.push({ id: 'sm-vs', label: '連線對戰' });   // R085   // R083：開戰後的暫停選單沒有   // R047：開戰後的暫停選單沒有（看重播會丟掉正在打的這一局）
  if (v.audio !== null) extra.push({ id: 'sm-audio', label: v.audio ? '音效：開' : '音效：關', pressed: v.audio });
  if (v.kind === 'pause') {
    return { title: '暫停', sub: '戰鬥已暫停', rows: [], extra,
      main: [{ id: 'sm-resume', label: '繼續' }, { id: 'sm-restart', label: '重新開始' }, { id: 'sm-main', label: '回主選單' }] };
  }
  if (v.page === 'setup' && v.setup) {   // R046 設定頁：每改一項，後面的戰場當場重開
    const s = v.setup, seg = (id: string, text: string[], sub: string[], now: number) => [1, 2, 3].map(n => ({ id: `${id}-${n}`, label: text[n], sub: sub[n], pressed: now === n }));
    return { title: '遭遇戰設定', sub: '雙方一樣。改了會回到布陣第 0 步', extra: s.reset ? [{ id: 'sm-setup-reset', label: '恢復預設' }] : [], main: [{ id: 'sm-setup-done', label: '完成' }], rows: [
      { id: 'sm-forces', title: '兵力', items: seg('sm-force', FORCE_TEXT, FORCE_SUB, s.force) },
      { id: 'sm-supplies', title: '補給速度', items: seg('sm-supply', SUPPLY_TEXT, SUPPLY_SUB, s.supply) },
      ...(s.merged ? [{ id: 'sm-rules', title: '規則', items: [   // R076：一個選擇。只開了一條（舊網址、以前存的設定）時兩個都不亮
        { id: 'sm-real', label: '擬真', sub: '穿不透會彈開、被壓住會趴下會退', pressed: !!s.ap && !!s.morale },
        { id: 'sm-classic', label: '經典', sub: '打中就有傷害、只看血量', pressed: !s.ap && !s.morale },
      ], ...(s.help ? { note: (s.ap !== s.morale ? `${mixedNote(!!s.ap)}\n` : '') + rulesNote(true, true) } : {}) }]
      : s.ap === undefined && s.morale === undefined ? [] : [{ id: 'sm-rules', title: '擬真規則', items: [
        ...(s.ap === undefined ? [] : [{ id: 'sm-ap', label: '穿甲與裝甲厚度', sub: s.ap ? '開：穿不透就彈開' : '關：打中就有傷害', pressed: s.ap }]),   // R051
        ...(s.morale === undefined ? [] : [{ id: 'sm-morale', label: '士氣與壓制', sub: s.morale ? '開：被壓住會趴下、會退' : '關：只看血量', pressed: s.morale }]),   // R052
      ], ...(s.help ? { note: rulesNote(s.ap !== undefined, s.morale !== undefined) } : {}) }]),   // R075：這一列下面的說明
      ...(s.night === undefined ? [] : [{ id: 'sm-times', title: NIGHT_ROW26, items: [   // R1026 夜戰
        { id: 'sm-day', label: '白天', sub: DAY_SUB26, pressed: !s.night },
        ...(s.dusk ? [{ id: 'sm-dusk', label: '黃昏', sub: DUSK_SUB27, pressed: s.night === 2 }, { id: 'sm-dawn', label: '拂曉', sub: DAWN_SUB27, pressed: s.night === 3 }] : []),   // R1027 黃昏與拂曉
        { id: 'sm-night', label: '夜晚', sub: s.dusk ? NIGHT_SUB27 : NIGHT_SUB26, pressed: s.night === 1 },   // R1027：四顆並排時用短的
        ...(s.cycle ? [{ id: 'sm-cycle', label: CYCLE_NAME28, sub: CYCLE_SUB28, pressed: s.night === 4 }] : []),   // R1028 日夜輪替
      ] }]),
      ...(s.weather === undefined ? [] : [{ id: 'sm-wx', title: WX_ROW56, items: [   // R056 天候
        { id: 'sm-clear', label: '晴', sub: CLEAR_SUB56, pressed: !s.weather },
        { id: 'sm-fog', label: '霧', sub: FOG_SUB56, pressed: s.weather === 1 },
        { id: 'sm-rain', label: '雨', sub: RAIN_SUB56, pressed: s.weather === 2 },
        ...(s.change ? [{ id: 'sm-morning', label: MORNING_NAME29, sub: MORNING_SUB29, pressed: s.weather === 3 }, { id: 'sm-shower', label: SHOWER_NAME29, sub: SHOWER_SUB29, pressed: s.weather === 4 }] : []),   // R1029 天候半路變
        ...(s.many ? [{ id: 'sm-many', label: MANY_NAME35, sub: MANY_SUB35, pressed: s.weather === 6 }] : []),   // R1035 天候多變
      ] }]),
      { id: 'sm-seeds', title: '種子（同一個種子＝同一張圖、同一局）', items: [{ id: 'sm-seed', label: String(s.seed), input: true }, { id: 'sm-seed-roll', label: '隨機' }] },
    ] };
  }
  const rows: MenuLayout['rows'] = [];
  if (v.mode !== 'sandbox' && v.maps.length > 1) {
    rows.push({ id: 'sm-maps', title: '地圖', items: v.maps.map(m => ({
      id: `sm-map-${m}`, label: m === 'rye' && !v.rye ? '村莊' : MAP_TEXT[m][0], sub: MAP_TEXT[m][1], pressed: v.map === m })) });
  }
  if (v.modes.length > 1) rows.push({ id: 'sm-modes', title: '模式', items: v.modes.map(m => ({ id: `sm-mode-${m}`, label: MODE_TEXT[m], pressed: v.mode === m })) });
  if (v.aiOn && v.mode === 'battle') rows.push({ id: 'sm-ais', title: '電腦難度', items: [1, 2, 3].map(n => ({ id: `sm-ai-${n}`, label: AI_TEXT[n], pressed: v.ai === n })) });
  if (v.setup && v.mode !== 'sandbox') rows.push({ id: 'sm-setups', title: '', items: [{ id: 'sm-setup', label: '遭遇戰設定', sub: setupSummary(v.setup.force, v.setup.supply, v.setup.seed, v.setup.ap, v.setup.morale, v.setup.merged) + nightSummary26(v.setup.night ?? 0) + wxSummary56(v.setup.weather ?? 0) }] });   // R1026：夜晚多寫「 · 夜晚」；R056「 · 霧」「 · 雨」
  const saved: MenuItem[] = v.saved ? [{ id: 'sm-continue', label: '繼續上一局', sub: v.saved }] : [];   // R074：有存檔才有這顆鍵
  const main: MenuItem[] = v.resume ? [{ id: 'sm-resume', label: '繼續' }, ...saved, { id: 'sm-restart', label: '重新開始' }]   // 布陣中從「選單」鍵叫出來的：「繼續」是回到這一局的布陣，「繼續上一局」是存檔的那一局
    : [...saved, { id: 'sm-start', label: '開始' }];   // 開頁的那一張：有存檔時「繼續上一局」是主鍵
  return { title: '微光小鎮·二戰 RTS', sub: v.resume ? '換地圖或模式會回到布陣第 0 步' : '選地圖與模式，按「開始」布陣', rows, main, extra };
}

// 從現在的狀態到目標，下一步要按哪一顆舊鍵（每按一次就重開布陣、重讀狀態，最多三步）：
// 地圖鍵在萊伊與鄉間之間切換（河鎮時按它回萊伊）；河鎮鍵在河鎮與萊伊之間切換
export function mapStep(from: MapChoice, to: MapChoice): 'map-pick' | 'town-pick' | null {
  if (from === to) return null;
  return to === 'town' || from === 'town' ? 'town-pick' : 'map-pick';
}
// 模式：要沙盒按「沙盒模式」；離開沙盒按沙盒面板的「一般模式」（之後可能回到喪屍，所以重讀再決定）；一般↔喪屍按喪屍鍵
export function modeStep(from: ModeChoice, to: ModeChoice): 'sb-enter' | 'sb-exit' | 'zombies-pick' | 'landing-pick' | 'campaign-pick' | 'evac-pick' | 'points-pick' | 'convoy-pick' | 'assault-pick' | 'hold-pick' | 'raid-pick' | 'ambush-pick' | 'haul-pick' | null {
  if (from === to) return null;
  if (to === 'sandbox') return 'sb-enter';
  if (from !== 'sandbox' && (to === 'ambush' || from === 'ambush')) return 'ambush-pick';   // R1034：伏擊鍵同攻堅
  if (from !== 'sandbox' && (to === 'haul' || from === 'haul')) return 'haul-pick';   // R1036：搶運鍵同伏擊
  if (from !== 'sandbox' && (to === 'raid' || from === 'raid')) return 'raid-pick';   // R1032：突襲鍵同攻堅
  if (from !== 'sandbox' && (to === 'hold' || from === 'hold')) return 'hold-pick';   // R1031：堅守鍵同攻堅
  if (from !== 'sandbox' && (to === 'assault' || from === 'assault')) return 'assault-pick';   // R1030：攻堅鍵從哪裡都直接進攻堅（網址的 mode 只有一個）；出來先回一般對戰（再照下面走）
  if (from !== 'sandbox' && (to === 'points' || from === 'points')) return 'points-pick';   // R1022：奪點鍵從哪裡都直接進奪點；出來先回一般對戰（再照下面走）
  if (from !== 'sandbox' && (to === 'convoy' || from === 'convoy')) return 'convoy-pick';   // R1024：護送鍵同奪點鍵（從奪點過來先照上一行出奪點）
  if (from !== 'sandbox' && (to === 'evac' || from === 'evac')) return 'evac-pick';   // R1019：撤退鍵從哪裡都直接進撤退；出來先回一般對戰（再照下面走）
  if (from !== 'sandbox' && (to === 'campaign' || from === 'campaign')) return (to === 'campaign' ? from === 'landing' : to === 'landing') ? 'campaign-pick' : 'landing-pick';   // R1018：先進海岸防守再按戰役鍵；出來到海岸防守按戰役鍵，到別的按海岸鍵（連戰役一起關）
  return from === 'sandbox' ? 'sb-exit' : from === 'landing' || to === 'landing' ? 'landing-pick' : 'zombies-pick';   // R1015：海岸防守進出都按海岸鍵
}

export interface StartMenuHost {
  battle: () => boolean;                                                   // 開戰了沒
  state: () => { map: MapChoice; mode: ModeChoice; rye: boolean };
  aiOn: boolean;
  ai: (level?: number) => number;                                          // 讀／改電腦難度（開戰時送出的電腦指令用它）
  paused: (value?: boolean) => boolean;                                    // 讀／設暫停；開戰後打開選單時暫停，關掉時還原
  audio?: () => void;                                                      // 音效開關（要在真的點擊裡呼叫）
  skirmish?: Skirmish;                                                     // R046：兵力、補給速度、村莊（沒有＝?noR046=1）
  seed?: (value?: number) => number;                                       // R046：讀／改種子
  reset?: () => void;                                                      // R046：照現在的設定重開一局（回布陣第 0 步）
  replays?: () => void;                                                    // R047：打開重播面板
  saved?: () => string | null;                                             // R074：有可以接的存檔就回傳那行小字
  resume?: () => unknown;                                                  // R074：接回存檔的那一局
  saveNow?: () => unknown;                                                 // R074：現在存一次（回主選單之前）
}
export interface StartMenu { open: (kind?: MenuKind, resume?: boolean) => void; close: () => void; visible: () => boolean }

const CSS = `
body.r069 #sb-enter, body.r069 #map-pick, body.r069 #zombies-pick, body.r069 #town-pick, body.r069 #b-restart { display: none; }
body.r069 #landing-pick { display: none; } /* R1015 海岸鍵：上一行有守衛錨著（start-menu），另起一條 */
body.r069 #campaign-pick { display: none; } /* R1018 戰役鍵 */
body.r069 #evac-pick { display: none; } /* R1019 撤退鍵 */
body.r069 #points-pick { display: none; } /* R1022 奪點鍵 */
body.r069 #convoy-pick { display: none; } /* R1024 護送鍵 */
body.r069 #assault-pick { display: none; } /* R1030 攻堅鍵 */
body.r069 #hold-pick { display: none; } /* R1031 堅守鍵 */
body.r069 #raid-pick { display: none; } /* R1032 突襲鍵 */
body.r069 #ambush-pick { display: none; } /* R1034 伏擊鍵 */
body.r069 #haul-pick { display: none; } /* R1036 搶運鍵 */
#start-menu { position: fixed; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center; box-sizing: border-box;
  padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  background: rgba(14, 18, 12, 0.55); }
#start-menu[hidden] { display: none; }
#start-menu .sm-panel { box-sizing: border-box; width: min(440px, 100%); max-height: 100%; overflow-y: auto; padding: 18px 18px 16px; border: 1px solid #6c745f;
  border-radius: 8px; background: rgba(28, 34, 26, 0.95); color: #f3eedf; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45); }
#start-menu h1 { margin: 0; font-size: 24px; line-height: 1.25; letter-spacing: 1px; }
#start-menu .sm-sub { margin: 4px 0 14px; color: #c9cdb4; font-size: 13px; line-height: 1.4; }
#start-menu .sm-note { margin: 6px 2px 0; color: #c9cdb4; font-size: 12px; line-height: 1.45; white-space: pre-line; }
#start-menu .sm-row { margin: 0 0 12px; }
#start-menu .sm-row h2 { margin: 0 0 6px; color: #c9cdb4; font-size: 13px; font-weight: 600; }
#start-menu .sm-seg, #start-menu .sm-extra { display: flex; flex-wrap: wrap; gap: 6px; }
#start-menu button { box-sizing: border-box; min-width: 44px; min-height: 44px; margin: 0; padding: 6px 8px; border: 1px solid #6c745f; border-radius: 5px;
  background: #3c4535; color: #f3eedf; font: inherit; line-height: 1.2; cursor: pointer; touch-action: manipulation; }
#start-menu .sm-seg button, #start-menu .sm-extra button { flex: 1 1 0; }
#start-menu .sm-seg.sm-wide button { flex: 1 1 30%; }
#start-menu .sm-extra.sm-many button { flex: 1 1 auto; padding: 6px 4px; }
#start-menu .sm-seg button small { display: block; color: #d9dcc6; font-size: 11px; }
#start-menu button[aria-pressed="true"] { background: #2f5f9a; border-color: #9cc6ff; }
#start-menu .sm-main { display: flex; flex-direction: column; gap: 8px; margin: 4px 0 10px; }
/* R056：直式的矮螢幕（360×780）多了「天候」那一列放不下（恢復預設掉出畫面）：有那一列時收緊間距、時間鍵的小字不折行；沒有那一列的頁照舊 */
@media (orientation: portrait) and (max-height: 820px) {
  #start-menu .sm-panel:has(#sm-wx) { padding: 12px 14px 10px; }
  #start-menu .sm-panel:has(#sm-wx) .sm-sub { margin-bottom: 8px; }
  #start-menu .sm-panel:has(#sm-wx) .sm-row { margin-bottom: 8px; }
  #start-menu .sm-panel:has(#sm-wx) .sm-row h2 { margin-bottom: 4px; }
  #start-menu .sm-panel:has(#sm-wx) #sm-times button { padding: 6px 3px; }
  #start-menu .sm-panel:has(#sm-wx) #sm-times small { white-space: nowrap; }
}
/* R1035：「天候」六顆（多了「多變」）也排一行：六顆以上的列平常三顆一行，這一列折成兩行會把「恢復預設」擠出畫面（360×780、860×412、1280×800） */
#start-menu #sm-wx .sm-seg.sm-wide button { flex: 1 1 0; padding: 6px 2px; }
#start-menu .sm-main button { min-height: 48px; font-size: 17px; }
#start-menu .sm-main button.sm-primary { min-height: 54px; background: #9a4a2e; border-color: #e3a07c; font-size: 19px; font-weight: 700; }
#start-menu button:focus-visible, #start-menu input:focus-visible { outline: 2px solid #ffd36a; outline-offset: 2px; }
#start-menu input { box-sizing: border-box; flex: 2 1 0; min-width: 0; min-height: 44px; margin: 0; padding: 6px 10px; border: 1px solid #6c745f; border-radius: 5px;
  background: #1b2118; color: #f3eedf; font: inherit; font-size: 16px; font-variant-numeric: tabular-nums; -webkit-user-select: text; user-select: text; }
#start-menu #sm-setup small { font-size: 12px; }
#start-menu .sm-main button small { display: block; margin-top: 2px; font-size: 12px; font-weight: 400; color: #f6e3d6; }
@media (orientation: landscape) and (max-height: 520px) {
  #start-menu .sm-panel { width: min(760px, 100%); display: grid; grid-template-columns: 1.3fr 1fr; column-gap: 16px; align-items: start; padding: 12px 14px; }
  #start-menu .sm-head, #start-menu .sm-rows { grid-column: 1; }
  #start-menu .sm-side { grid-column: 2; grid-row: 1 / span 2; }
  #start-menu h1 { font-size: 20px; }
  #start-menu .sm-sub { margin-bottom: 8px; }
  #start-menu .sm-row { margin-bottom: 8px; }
  #start-menu .sm-note { display: none; }   /* R075：矮螢幕（橫放的手機）放不下說明，種子那一列會被擠出畫面 */
  /* R1026：有「時間」那一列時左欄放不下（860×412 多 89 像素），那一列搬到右欄「完成／恢復預設」下面；沒有那一列的頁照舊 */
  #start-menu .sm-panel:has(#sm-times) .sm-rows { display: contents; }
  #start-menu .sm-panel:has(#sm-times) .sm-row { grid-column: 1; }
  #start-menu .sm-panel:has(#sm-times) #sm-times { grid-column: 2; grid-row: 3 / span 2; }
  /* R056：「天候」那一列也搬到右欄，接在「時間」下面 */
  #start-menu .sm-panel:has(#sm-wx) .sm-rows { display: contents; }
  #start-menu .sm-panel:has(#sm-wx) .sm-row { grid-column: 1; }
  #start-menu .sm-panel:has(#sm-wx) #sm-wx { grid-column: 2; grid-row: 5 / span 2; }
}
`;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const button = (it: MenuItem, cls = '') => it.input
  ? `<input type="text" id="${it.id}" inputmode="numeric" maxlength="10" autocomplete="off" spellcheck="false" aria-label="種子" value="${esc(it.label)}">`
  : `<button type="button" id="${it.id}"${cls ? ` class="${cls}"` : ''}${it.pressed === undefined ? '' : ` aria-pressed="${it.pressed}"`}>${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</button>`;

export function initStartMenu(host: StartMenuHost): StartMenu {
  if (!document.getElementById('start-menu-style')) {
    const style = document.createElement('style');
    style.id = 'start-menu-style'; style.textContent = CSS;
    document.head.appendChild(style);
  }
  document.body.classList.add('r069');
  const root = document.createElement('div');
  root.id = 'start-menu'; root.hidden = true;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'sm-title');
  document.body.appendChild(root);
  const el = (id: string) => document.getElementById(id);
  let kind: MenuKind = 'start', resume = false, held = false, before = false, page: 'setup' | undefined, painting = false;
  const sk = host.skirmish;

  const view = (): MenuView => {
    const s = host.state(), audio = el('b-audio'), tut = el('tutorial-open');
    const maps: MapChoice[] = ['rye', ...(el('map-pick') ? ['large' as const] : []), ...(el('town-pick') ? ['town' as const] : [])];
    const modes: ModeChoice[] = ['battle', ...(el('zombies-pick') && !(sk?.hythe && s.map === 'rye') ? ['zombies' as const] : []), ...(el('landing-pick') && sk?.hythe && s.map === 'rye' ? ['landing' as const] : []), ...(el('campaign-pick') && sk?.hythe && s.map === 'rye' ? ['campaign' as const] : []), ...(el('evac-pick') && sk?.hythe && s.map === 'rye' ? ['evac' as const] : []), ...(el('points-pick') ? ['points' as const] : []), ...(el('convoy-pick') ? ['convoy' as const] : []), ...(el('ambush-pick') ? ['ambush' as const] : []), ...(el('haul-pick') ? ['haul' as const] : []), ...(el('assault-pick') ? ['assault' as const] : []), ...(el('hold-pick') ? ['hold' as const] : []), ...(el('raid-pick') ? ['raid' as const] : []), ...(el('sb-enter') ? ['sandbox' as const] : [])];
    if (sk && s.rye) maps.splice(1, 0, 'village');   // R046：萊伊之外另有亂數村莊
    if (sk?.canHills) maps.splice(maps.indexOf('village') + 1 || 1, 0, 'hills');   // R055：丘陵（有高度的地圖）排在 32×32 那幾張的最後
    if (sk?.canHythe) maps.push('hythe');   // R090：海斯（128×128）排在最後
    return { kind, map: sk?.village && s.map === 'rye' ? 'village' : sk?.hills && s.map === 'rye' ? 'hills' : sk?.hythe && s.map === 'rye' ? 'hythe' : s.map, mode: s.mode, ai: host.ai(), maps, modes, aiOn: host.aiOn, rye: s.rye,
      tutorial: !!tut && !tut.hidden, audio: audio && host.audio ? audio.getAttribute('aria-pressed') === 'true' : null, resume: kind === 'start' && resume,
      ...(sk && host.seed ? { setup: { force: sk.force, supply: sk.supply, seed: host.seed(), ...(sk.remembers ? { reset: true } : {}), ...(sk.canAp ? { ap: sk.ap } : {}), ...(sk.canMorale ? { morale: sk.morale } : {}), ...(sk.help ? { help: true } : {}), ...(sk.merged ? { merged: true } : {}), ...(sk.canNight ? { night: sk.night, ...(sk.canDusk ? { dusk: true } : {}), ...(sk.canCycle ? { cycle: true } : {}) } : {}), ...(sk.canWeather ? { weather: sk.weather } : {}), ...(sk.canChange ? { change: true } : {}), ...(sk.canMany ? { many: true } : {}) }, page } : {}), ...(host.replays ? { replays: true } : {}), ...(kind === 'start' && host.saved?.() ? { saved: host.saved()! } : {}), ...(netAvailable() ? { net: true, ...(netVersusAvailable() ? { vs: true } : {}) } : {}) };
  };
  function render() {
    const m = menuLayout(view()), focused = root.contains(document.activeElement) ? document.activeElement!.id : '';
    const html = `<div class="sm-panel">
      <div class="sm-head"><h1 id="sm-title">${esc(m.title)}</h1><p class="sm-sub">${esc(m.sub)}</p></div>
      <div class="sm-rows">${m.rows.map(r => `<div class="sm-row" id="${r.id}">${r.title ? `<h2>${esc(r.title)}</h2>` : ''}<div class="sm-seg${r.items.length > 5 ? ' sm-wide' : ''}">${r.items.map(it => button(it)).join('')}</div>${r.note ? `<p class="sm-note">${esc(r.note)}</p>` : ''}</div>`).join('')}</div>
      <div class="sm-side"><div class="sm-main">${m.main.map((it, i) => button(it, i === 0 ? 'sm-primary' : '')).join('')}</div>
      <div class="sm-extra${m.extra.length > 3 ? ' sm-many' : ''}">${m.extra.map(it => button(it)).join('')}</div></div>
    </div>`;
    painting = true;   // R046：重畫會拿掉種子框，有的瀏覽器在拿掉的當下發 change；那一下不能當成玩家改了種子
    try { root.innerHTML = html; } finally { painting = false; }
    if (focused) (root.querySelector(`#${focused}`) as HTMLElement | null)?.focus({ preventScroll: true });   // 重畫不丟焦點（鍵盤操作）
  }
  // 開戰中（或沒有布陣、重開就開打）選單開著時暫停；關掉時還原打開前的暫停狀態
  function hold() { if (!held && !root.hidden && host.battle()) { before = host.paused(); host.paused(true); held = true; } }
  function release() { if (held) { held = false; host.paused(before); } }
  const press = (id: string) => (el(id) as HTMLElement | null)?.click();

  function open(next: MenuKind = host.battle() ? 'pause' : 'start', fromBar = false) {
    kind = next; resume = fromBar || next === 'pause'; page = undefined; root.hidden = false; render(); hold();
    (root.querySelector('.sm-primary') as HTMLElement | null)?.focus({ preventScroll: true });
  }
  function close() { release(); root.hidden = true; root.innerHTML = ''; }
  const focus = (selector: string) => (root.querySelector(selector) as HTMLElement | null)?.focus({ preventScroll: true });
  // R046 種子輸入：打完按 Enter 或離開那一格才套用；不是 0–4294967295 的整數就改回原值
  function commitSeed() {
    const box = el('sm-seed') as HTMLInputElement | null, n = box ? parseSeed(box.value) : null;
    if (!box || !host.seed) return;
    if (n !== null && n !== host.seed()) { host.seed(n); host.reset?.(); hold(); }
    box.value = String(host.seed());   // 只改這一格，不重畫整頁：重畫會把輸入框拿掉，瀏覽器在拿掉的當下再發一次 change，變成畫到一半又畫一次
  }
  root.addEventListener('change', e => { if (!painting && (e.target as HTMLElement).id === 'sm-seed') commitSeed(); });
  function act(id: string, trusted: boolean) {
    commitSeed();   // R046：種子框裡打到一半就點別的鍵：先套用再做那顆鍵的事（有的手機點按鈕不會讓輸入框失焦，等不到 change）
    if (id === 'sm-start' || id === 'sm-resume') return close();
    if (id === 'sm-restart') { close(); return press('b-restart'); }
    if (id === 'sm-continue') { const again = resume; close(); if (host.resume?.() === false) open(again ? undefined : 'start', again); return; }   // R074：存檔在選單開著的時候不見了（別的分頁打完了）→ 選單再開一次，這次沒有這顆鍵
    if (id === 'sm-main') { host.saveNow?.(); close(); press('b-restart'); return open('start'); }   // R074：回主選單之前先存，等一下還接得回來
    if (id === 'sm-help') { close(); return press('b-help'); }
    if (id === 'sm-replays') { close(); return host.replays?.(); }
    if (id === 'sm-net') { close(); return openNetPanel(() => open('start')); }
    if (id === 'sm-vs') { close(); return openNetPanel(() => open('start'), true); }   // R085
    if (id === 'sm-tutorial') { close(); return press('tutorial-open'); }
    if (id === 'sm-audio') { if (trusted) host.audio?.(); return render(); }
    if (id === 'sm-setup' || id === 'sm-setup-done') { page = id === 'sm-setup' ? 'setup' : undefined; render(); return focus(page ? '.sm-primary' : '#sm-setup'); }
    // R046：村莊＝萊伊那一格換成亂數村莊（地圖 0）。先改設定，再照舊按舊鍵走到 32×32；一顆都不用按時（萊伊↔村莊）自己重開一局
    const village = id === 'sm-map-village', hills = id === 'sm-map-hills', hythe = id === 'sm-map-hythe';   // R055：丘陵跟村莊一樣，是 32×32 那一格的另一張圖；R090 海斯也掛在這一格
    let fresh = !!sk && id.startsWith('sm-map-') && (sk.village !== village || sk.hills !== hills || sk.hythe !== hythe);
    if (fresh) sk!.set({ village, hills, hythe });
    if (sk && id === 'sm-setup-reset') sk.set({ night: 0 });   // R1026：恢復預設也回到白天（下面兩行恢復預設被守衛逐字錨著）
    if (sk && id === 'sm-setup-reset') sk.set({ weather: 0 });   // R056：恢復預設也回到晴
    if (id.startsWith('sm-map-')) for (let i = 0, b; i < 3 && (b = mapStep(host.state().map, village || hills || hythe ? 'rye' : id.slice(7) as MapChoice)); i++) { press(b); fresh = false; }
    else if (id.startsWith('sm-mode-')) for (let i = 0, b; i < 3 && (b = modeStep(host.state().mode, id.slice(8) as ModeChoice)); i++) press(b);
    else if (id.startsWith('sm-ai-')) { host.ai(Number(id.slice(6))); sk?.set({ ai: Number(id.slice(6)) }); }   // R073：難度也記下來（換難度不會重開一局）
    else if (sk && id.startsWith('sm-force-')) { sk.set({ force: Number(id.slice(9)) }); fresh = true; }
    else if (sk && id.startsWith('sm-supply-')) { sk.set({ supply: Number(id.slice(10)) }); fresh = true; }
    else if (id === 'sm-seed-roll') { host.seed?.(randomSeed()); fresh = true; }
    else if (sk?.merged && id === 'sm-setup-reset') { sk.set({ force: 2, supply: 2 }); sk.choose(null); host.seed?.(DEFAULT_SEED); fresh = true; }   // R076：規則回到預設、當作沒選過
    else if (sk?.merged && (id === 'sm-real' || id === 'sm-classic')) { sk.choose(id === 'sm-real'); fresh = true; }   // R076 擬真／經典
    else if (sk && id === 'sm-setup-reset') { sk.set({ force: 2, supply: 2, ap: false, morale: false }); host.seed?.(DEFAULT_SEED); fresh = true; }
    else if (sk && (id === 'sm-day' || id === 'sm-night' || id === 'sm-dusk' || id === 'sm-dawn')) { sk.set({ night: id === 'sm-night' ? 1 : id === 'sm-dusk' ? 2 : id === 'sm-dawn' ? 3 : 0 }); fresh = true; }   // R1026 白天／夜晚；R1027 黃昏、拂曉
    else if (sk && id === 'sm-cycle') { sk.set({ night: 4 }); fresh = true; }   // R1028 日夜輪替
    else if (sk && (id === 'sm-clear' || id === 'sm-fog' || id === 'sm-rain')) { sk.set({ weather: id === 'sm-fog' ? 1 : id === 'sm-rain' ? 2 : 0 }); fresh = true; }   // R056 晴／霧／雨
    else if (sk && (id === 'sm-morning' || id === 'sm-shower')) { sk.set({ weather: id === 'sm-morning' ? 3 : 4 }); fresh = true; }   // R1029 晨霧／陣雨
    else if (sk && id === 'sm-many') { sk.set({ weather: 6 }); fresh = true; }   // R1035 多變
    else if (sk && id === 'sm-morale') { sk.set({ morale: !sk.morale }); fresh = true; }   // R052 擬真規則的開關
    else if (sk && id === 'sm-ap') { sk.set({ ap: !sk.ap }); fresh = true; }   // R051 擬真規則的開關   // R073 恢復預設：兵力、補給、種子
    if (fresh) host.reset?.();
    hold(); render();
    (root.querySelector(`#${id}`) as HTMLElement | null)?.focus({ preventScroll: true });
  }
  root.addEventListener('click', e => {
    e.stopPropagation();
    const b = (e.target as HTMLElement).closest('button');
    if (b && root.contains(b)) act(b.id, e.isTrusted);
  });
  for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'wheel', 'contextmenu'] as const) root.addEventListener(type, e => e.stopPropagation());
  // 選單開著時鍵盤不穿透到遊戲（空白鍵不會開打）；Esc 等於「繼續」
  addEventListener('keydown', e => {
    if (root.hidden) return;
    e.stopPropagation();
    if (e.key === 'Escape' && page) { e.preventDefault(); commitSeed(); page = undefined; render(); focus('#sm-setup'); return; }   // R046：設定頁按 Esc 回上一頁（種子框裡打到一半的先套用）
    if (e.key === 'Enter' && (document.activeElement as HTMLElement | null)?.id === 'sm-seed') { e.preventDefault(); commitSeed(); return; }
    if (e.key === 'Escape' && resume) { e.preventDefault(); close(); return; }
    // 焦點留在選單裡：Tab 在選單的鍵之間循環；焦點跑到外面時 Enter／空白鍵不按到後面的鍵，拉回選單
    const keys = [...root.querySelectorAll('button, input')] as HTMLElement[], at = keys.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Tab') { e.preventDefault(); keys[at < 0 ? 0 : (at + (e.shiftKey ? keys.length - 1 : 1)) % keys.length]?.focus({ preventScroll: true }); }
    else if (at < 0 && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); (root.querySelector('.sm-primary') as HTMLElement | null)?.focus({ preventScroll: true }); }
  }, true);
  addEventListener('keyup', e => { if (!root.hidden) e.stopPropagation(); }, true);
  const audio = el('b-audio');
  let audioOn = audio?.getAttribute('aria-pressed');
  if (audio) new MutationObserver(() => {   // 只在音效真的切換時重畫（狀態列每次更新都會重設這個屬性）
    const now = audio.getAttribute('aria-pressed');
    if (now !== audioOn) { audioOn = now; if (!root.hidden) render(); }
  }).observe(audio, { attributes: true, attributeFilter: ['aria-pressed'] });

  const toolbar = document.querySelector('#hud .btns');
  if (toolbar) {
    const menu = document.createElement('button');
    menu.id = 'b-menu'; menu.type = 'button'; menu.textContent = '選單'; menu.title = '開始選單／暫停選單';
    menu.addEventListener('click', e => { e.stopPropagation(); open(undefined, true); });
    // 「↺ 重新開始」收進選單，「選單」鍵佔它的位置：手機上那排還是八顆（R117 算好 412px 剛好放得下）
    const restart = el('b-restart');
    if (restart?.parentElement === toolbar) restart.before(menu); else toolbar.prepend(menu);
  }
  open('start');
  return { open, close, visible: () => !root.hidden };
}
