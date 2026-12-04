import { vehicleDurability } from './ui/vehicleDurability.ts';
import { hqDurability } from './ui/hqDurability.ts';
import { coverDurability } from './ui/coverDurability.ts';
import { bombardStatus } from './ui/bombardStatus.ts';
import { reloadStatus } from './ui/reloadStatus.ts';
import { unitSpec } from './ui/unitSpec.ts';
// 進入點：固定步長迴圈（模擬 20 步／秒，畫面每幀插值）、觸控與滑鼠輸入、HUD、守衛掛勾 window.__rts。
import * as THREE from 'three';
import { internationalItems } from './ui/internationalCatalog.ts'; import { support91Items } from './ui/support91.ts'; import { home17Items } from './ui/homeDefence1017.ts'; import { transport92Items, initTransport92 } from './ui/transport92.ts'; import { aa93Items, initAir93 } from './ui/air93.ts'; import { eng1002Items } from './ui/engineer1002.ts'; import { tech50Items, pick50, block50, hint50, bag1007Tap } from './ui/tech50.ts'; import { bag1007Items } from './ui/sandbag1007.ts'; import { hq1011Items, block1011 } from './ui/hq1011.ts'; import { mine1009Items, on1009 } from './ui/mines1009.ts';   // R091、R092、R093、R1002、R050、R1011、R1007、R1009
import { sovietItems } from './ui/sovietCatalog.ts';
import { createWorld, hashWorld, SUB, TICK_HZ, SHELL_HE, UK_TANK, UK_HOWITZER, UK_OBSERVER, UK_INFANTRY, UK_CREW, UK_ATGUN, UK_MORTAR, UK_LIGHT, UK_HEAVY, UK_ARMORED_CAR, UK_DESTROYER, UK_ASSAULT, UK_MG, UNIT_KINDS, cellOf, type World } from './sim/world.ts';
import { BUILD_KINDS, BUILD_KINDS_24, enemyPlan } from './sim/build.ts';
import { step, runLog, commandTick, type Command, type LoggedCommand } from './sim/step.ts';
import { createSandboxWorld, sandboxPlaceError, type SandboxCommand, type SandboxError } from './sim/sandbox.ts';
import { initSandbox, SANDBOX_WHY, sandboxPlacementFeedback, sandboxCapacity, type SandboxBar } from './ui/sandbox.ts';
import { SCRIPT, SCRIPT_SEED, SCRIPT_TICKS } from './sim/script.ts';
import { BattleView, setStreets, setSection89, setCrowd96, setView98 } from './render/battle.ts';
import { BattleAudio } from './render/audio.ts';
import { STYLE_A, msaaSetting, type Style } from './render/post.ts';
import { initFireDiscipline, toggleFireDiscipline } from './ui/fireDiscipline.ts';
import { initDesktopControls, isDesktopPointer } from './ui/desktopControls.ts';
import { pickUnitAt } from './ui/pick.ts';
import { initNet, netFeed, netReady, netLive, netVersus, netVersusNext } from './net/client.ts'; import { SIDE_PLAYER, SIDE_ENEMY, setViewSide } from './side.ts';   // R083 連線合作；R085「我方」可以換（連線對戰）
import { initHud, type Hud } from './ui/hud.ts';
import { PLATOON_UI_ITEM, countdown95, reason95, progMax95, initPlatoon95 } from './ui/platoon95.ts';   // R095 步兵排
import { routeBattleOrder, type AmmoMode } from './ui/smoke.ts'; import { clock27 } from './ui/dusk1027.ts'; import { clock29 } from './ui/weather1029.ts';   // R1027 黃昏與拂曉：狀態列倒數；R1029 天候的倒數
import { Gestures, inSelectionRect, type SelectionRect } from './ui/gestures.ts';
import { initMobileChrome, touchBoxArmed } from './ui/mobileChrome.ts';
import { initCommandMenu, bombardCommand, bombardTarget, type CommandMenu } from './ui/commandMenu.ts';
import { initBuildBar, type BuildBar } from './ui/build.ts';
import { Fling, Glide } from './ui/camera.ts';
import { applyMap, MAP_RYE, MAP_HILLS, MAP_HYTHE } from './sim/maps.ts';
import { MAP_LARGE } from './sim/largeMap.ts';
import { MAP_TOWN } from './sim/expandedMap.ts';
import { initMapPick, initTownPick, type MapPick } from './ui/mapPick.ts';
import { startZombies } from './sim/zombies.ts'; import { startLanding } from './sim/landing1015.ts';   // R1015 海岸防守
import { initZombiesPick, landingLine, type ZombiesPick } from './ui/zombiesMode.ts'; import { landingArgs18, goStage18, toggleStage18, survivors18 } from './ui/campaign1018.ts'; import { landCmd18 } from './sim/campaign1018.ts'; import { toggleEvac19 } from './ui/evac1019.ts'; import { togglePoints22, pointsMode22, pointsLine22 } from './ui/points1022.ts'; import { toggleConvoy24, convoyMode24, convoyLine24 } from './ui/convoy1024.ts'; import { toggleAssault30, assaultMode30, assaultLine30 } from './ui/assault1030.ts'; import { toggleHold31, holdMode31, holdLine31 } from './ui/hold1031.ts'; import { toggleRaid32, raidMode32, raidLine32 } from './ui/raid1032.ts'; import { watchOrder33 } from './ui/watch1033.ts'; import { toggleAmbush34, ambushMode34, ambushLine34 } from './ui/ambush1034.ts'; import { toggleHaul36, haulMode36, haulLine36 } from './ui/haul1036.ts';   // R1018 戰役；R1019 撤退；R1022 奪點戰；R1030 攻堅；R1031 堅守
import { BuildPlanner, BUILD_TIP, type PlanCmd } from './ui/buildPlanner.ts';
import { setDamageDetails, setBuildingDetails, setFacades, setMaterials, setWireDetail, setWalls, setHouseArt, setMoreArt, setWearArt } from './render/buildings.ts';
import { setVegetation } from './render/vegetation.ts';
import { initProduction, type ProdBar } from './ui/production.ts';
import { initHelp } from './ui/help.ts'; import { initCodex25 } from './ui/codex1025.ts';   // R1025 兵種圖鑑
import { initTutorial } from './ui/tutorial.ts';
import { initStartMenu } from './ui/startMenu.ts';
import { initSkirmish, restoreSetup } from './ui/skirmish.ts';
import { initReplay } from './ui/replay.ts';
import { initSaves } from './ui/saveGame.ts';
import { initMinimap, type Minimap } from './ui/minimap.ts';
import { counterbatteryHint } from './ui/counterbattery.ts';
import { newStats, statsStep, makeReport, slowmoFactor, SLOWMO_MS, type BattleStats } from './ui/report.ts';
import { initReportView, type ReportView } from './ui/reportView.ts';
import { updateMoveDestinations, drawMoveDestinations } from './ui/moveDestinations.ts';
import { showStartOrder, startOrderText } from './ui/startOrder.ts';
import { valves } from './valves.ts';
const q = restoreSetup(new URLSearchParams(location.search));   // R073：網址沒帶任何設定時，照上次存在本機的那一份
const V = valves(q);   // R060 逃生閥表：所有 ?noR<號> 都在 src/valves.ts
let seed = Number(q.get('seed') ?? SCRIPT_SEED) >>> 0;   // R046：遭遇戰設定可以改
const skirmish = V.r046 ? initSkirmish(q, V.r026) : undefined;   // R046 遭遇戰設定：兵力、補給速度、亂數村莊（src/ui/skirmish.ts）
const style: Style = { ...STYLE_A, pixelCss: Math.max(1, Math.min(4, Number(q.get('px') ?? STYLE_A.pixelCss) | 0)), msaa: msaaSetting(q.get('msaa'), V.r065) };
// 逃生閥：?fx=off 或 window.__noFx＝true 時不產生爆炸、煙（AGENTS.md：新效果都要關得掉）
const fxOn = q.get('fx') !== 'off' && !(window as unknown as { __noFx?: boolean }).__noFx;
// R037：eventT 讀取手指移動、放開時的事件時間戳，掉幀時仍能辨識滑動與雙擊。
const fling = new Fling(), glide = new Glide(), camStep = { x: 0, z: 0 };
let dragV = { vx: 0, vy: 0, t: 0 }, lastTap = { id: 0, t: -1e9 };
let stats: BattleStats, endT0 = -1, endFrom: { x: number; z: number; zoom: number } | null = null, reportShown = false, reportView: ReportView | undefined;
setWalls(V.r120);
setWireDetail(V.r121);
setVegetation(V.r116); // 只關模型與提示；新局地形仍由明確的 map 指令啟用
let minimap: Minimap | undefined;
let sandboxBar: SandboxBar | undefined, sandboxTool: number | null = UK_TANK, sandboxSide = SIDE_PLAYER, sandboxHint = '';
let lastRangeInfo = '';
let lastCoverInfo = ''; // R124：同 tick 傷害／換選／重播也重算
let lastVehicleInfo = ''; // R135：同 tick 受傷／換選／清空即時刷新
let lastBombardInfo = '';
let lastReloadInfo = ''; // R123：同 tick 換選與清理也重算
let lastVegetationInfo = '';
let lastCounterbatteryInfo = '';
let lastCounterbatteryWorld: World | undefined;
let commandMenu: CommandMenu | undefined;
let battleHint: string | undefined;
setMaterials(V.r105); // R105 材質視覺提示；只關畫面，模擬不變
setBuildingDetails(V.r134 && V.r131); setHouseArt(V.r086); setMoreArt(V.r087); setWearArt(V.r088); setSection89(V.r089); setCrowd96(V.r096); setView98(V.r098);   // R086 房屋細化（只在 R134 開著時有作用）；R087 三種新房型的模型（關掉時照看起來像的舊種類畫）
setDamageDetails(V.r138);
setFacades(V.r028);
setStreets(V.r027);
function startOrder() {
  // 開戰這一刻 eco／ai 指令還在佇列裡沒套用：看同一組開關（V.r019 指揮部、V.r018 電腦），不看世界
  showStartOrder(document.getElementById('hud') ?? document.body, watchOrder33(raidMode32(q, V.r1032, w) && V.r1033, startOrderText(w.map ?? 0, V.r019, V.r018 && !netVersusNext() ? AI_NAME[aiLevel] : undefined, !!w.zombies || (w.landing ? (w.landing.evac ? 'evac' : w.landing.air ? 'drop' : 'landing') : false) || (pointsMode22(q, V.r1022, w) && 'points') || (convoyMode24(q, V.r1024, w) && 'convoy') || (ambushMode34(q, V.r1034, w) && 'ambush') || (haulMode36(q, V.r1036, w) && 'haul') || (assaultMode30(q, V.r1030, w) && 'assault') || (holdMode31(q, V.r1031, w) && 'hold') || (raidMode32(q, V.r1032, w) && 'raid'), w.landing?.hd === 1, w.landing?.stage ?? 0)));   // R085 審查：對戰的局沒有電腦；R1018 戰役的第幾段；R1019 撤退
}
function startBanner() {
  const el = document.createElement('div');
  el.id = 'start-banner'; el.textContent = '開戰！';
  (document.getElementById('hud') ?? document.body).appendChild(el);
  setTimeout(() => el.remove(), 1300);   // 只是畫面上的字，跟模擬無關
}
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;
document.body.appendChild(renderer.domElement);
const canvas = renderer.domElement;
let w: World, view: BattleView, log: LoggedCommand[], pending: Command[];
const sandboxPlacementResults: (SandboxError | null)[] = [];
let hud: Hud | undefined, buildBar: BuildBar | undefined;
let acc = 0, paused = false, speed = 1, fireMode = false, lastT = performance.now();
let ammo: AmmoMode = 'he';
const selected = new Set<number>();
const SPEEDS = [1, 2, 4];

// ---- R006 布陣：開頁先停在第 0 步，玩家在我方半場蓋房子，按「開戰」才開打。逃生閥 ?noR006=1＝直接開打（R102 的流程）----
let phase: 'build' | 'battle' = 'battle';
// R117：預設靜音。只有原生音效鍵會建立／解鎖 context；模擬與重播不碰它。
const battleAudio = fxOn && V.r117 ? new BattleAudio(() => hud?.update()) : undefined;
let audioPageActive = true, audioHelpActive = false;
function syncBattleAudio() {
  battleAudio?.setActive(phase === 'battle' && !paused && !reportShown && !audioHelpActive && !document.hidden && audioPageActive);
}
let large = V.r043 && q.get('map') === '64';
let expanded = V.r130 && q.get('map') === '96';
document.body.classList.toggle('r130', V.r130); document.body.classList.toggle('r1023', V.r1023);   // R1023：戰報、說明開著時藏起左邊三顆鍵（index.html 的 body.r1023）
document.body.classList.toggle('r043', V.r043);   // 說明面板的大地圖那一句只在開著時出現（index.html 的 body.r043）
let mapPick: MapPick | undefined;
let townPick: MapPick | undefined;
let zombiesPick: ZombiesPick | undefined;
document.body.classList.toggle('r045', V.r045);
const BUILD_KINDS_NOW = V.r024 ? BUILD_KINDS_24 : BUILD_KINDS;
// R062 布陣計畫（src/ui/buildPlanner.ts）：計畫、選中的種類、建材、提示
const planner = new BuildPlanner({
  world: () => w, view: () => view, building: () => phase === 'build', simT: () => simT(), ui: () => ui(), hud: () => hud?.update(), size: () => [innerWidth, innerHeight],
}, { trenches: V.r118, walls: V.r120, wire: V.r121, materials: V.r105, kinds: BUILD_KINDS_NOW });
document.body.classList.toggle('r044', V.r044);   // R044 生產列排版、說明的剋制那一句只在開著時套（index.html 的 body.r044）
const ecoCmd = (): Command => sw1002({ t: 'eco', ...(V.r050 && V.r1002 && V.r1011 ? { hq11: 1 } : {}), ...(V.r050 && V.r1002 && V.r1007 ? { bag: 1 } : {}), ...(V.r1010 && V.r1002 && V.r091 ? { br: 1 } : {}), ...(on1009(V) ? { mine: 1 } : {}), ...(V.r021 ? { inf: 1 } : {}), ...(V.r022 ? { guns: 1 } : {}), ...(V.r023 ? { tanks: 1 } : {}), ...(V.r044 ? { armor2: 1 } : {}), ...(V.r140 ? { soviet: 1 } : {}), ...(V.r142 ? { international: 1 } : {}), ...(V.r093 ? { air: 1 } : {}), ...(V.r077 ? { end: 1 } : {}), ...(V.r092 ? { tp: V.r030 ? 2 : 1 } : {}), ...(V.r091 ? { sw: 1 } : {}), ...(V.r095 ? { pla: 1 } : {}), ...(V.r080 ? { mg: V.r081 ? 2 : 1 } : {}) }); const sw1002 = (c: Command): Command => (V.r1002 && V.r091 ? { ...c, sw: 2 } as Command : c);   // R1004：sw＝2 是「R091 加 R1002」，R091 的閥關著時不送   // R1002：閥開著送 sw＝2（R091 那一段是守衛的錨點，所以在外面蓋過去；R091 開著時 sw 照原位置）
let prodBar: ProdBar | undefined;
// R018 電腦難度：?ai=1|2|3
let aiLevel = Math.max(1, Math.min(3, Number(q.get('ai') ?? 2) | 0 || 2));   // R069：開始選單可以改
const AI_NAME = ['', '簡單', '普通', '困難'];

function reset(s = seed, build = V.r006, ai = V.r018, eco = V.r019, map = V.r026 || large || expanded, vegetation = true, sandbox = false) {
  if (V.r109) clearGestureInput();
  battleAudio?.reset();
  w = sandbox ? createSandboxWorld(s) : createWorld(s); setViewSide();   // R085：每開一局「我方」先回到第 0 方（連線對戰的加入的人開戰時才換）
  // 預覽與紀錄共用設定；五項舊功能全部關閉的腳本仍明確傳 vegetation=false。
  // R043：一般開局（map＝true）才看地圖鍵選的大地圖；腳本、重播傳 map＝false，不受影響
  const mapId = map ? (expanded ? MAP_TOWN : large ? MAP_LARGE : skirmish?.village ? 0 : skirmish?.hythe ? MAP_HYTHE : skirmish?.hills ? MAP_HILLS : MAP_RYE) : 0;   // R046：村莊＝地圖 0（createWorld 的亂數村莊）
  if (map || vegetation) applyMap(w, mapId, vegetation ? 1 : undefined);
  const rules = !sandbox && (map || vegetation) ? skirmish?.start(w) : undefined;   // R046：一般開局才套（布陣時就看得到）；腳本、重播、沙盒不套
  const zombies = !sandbox && (map || vegetation) && V.r045 && q.get('mode') === 'zombies';
  if (zombies) startZombies(w); else if (!sandbox && (map || vegetation) && V.r1015 && V.r1019 && q.get('mode') === 'evac') startLanding(w, 0, V.r1017 ? 1 : 0, 0, undefined, 1); else if (!sandbox && (map || vegetation) && V.r1015 && q.get('mode') === 'landing') startLanding(w, V.r1016 && V.r093 ? 1 : 0, V.r1017 ? 1 : 0, ...landingArgs18(q, V.r1018));   // R1018 網址的 stage、本機進度裡帶的兵；R1015 海岸防守（只收海斯；別的圖什麼都不做）；R1016 閥開著、有空中支援（R093）才帶空降
  makeView();
  if (w.n > 32) view.target.set(w.n - 9, 0, w.n - 9);   // R043／R130／R090：大地圖開局鏡頭對準我方裝甲連（右下角落；64→55、96→87、128→119，跟 replay.ts 一樣 n−9）
  log = []; pending = []; acc = 0; selected.clear(); fireMode = false; ammo = 'he';
  stats = newStats(w); endT0 = -1; endFrom = null; reportShown = false; reportView?.hide();
  planner.clear(); phase = build ? 'build' : 'battle';
  battleHint = undefined; sandboxHint = ''; lastTap = { id: 0, t: -1e9 };
  if (sandbox) paused = true;
  if (map || vegetation) issue({ t: 'map', id: mapId, ...(vegetation ? { vegetation: 1 } : {}), ...(V.r084 ? { sym: 1 } : {}) });   // R084 左右對稱：新開的局
  if (rules) issue(rules);
  if (zombies) issue({ t: 'zombies' }); else if (w.landing?.evac) issue({ t: 'landing', evac: 1, ...(w.landing.hd ? { hd: 1 } : {}) }); else if (w.landing) issue({ t: 'landing', ...landCmd18(w), ...(w.landing.air ? { drop: 1 } : {}), ...(w.landing.hd ? { hd: 1 } : {}) });   // R1015；R1016 空降
  if (build) { paused = true; planner.refreshPreview(); }
  else {   // 沒有布陣：開頁就開打，第 0 步放指揮部、電腦接手
    if (eco) issue(V.r050 && V.r1002 ? { ...ecoCmd(), tech: 1 } as Command : ecoCmd());   // R050
    if (ai && !w.zombies && !w.landing) issue({ t: 'ai', side: SIDE_ENEMY, level: aiLevel, ...(V.r057 ? { v: V.r078 ? 3 : 2 } : {}), ...(V.r1005 && V.r057 && V.r078 ? { v: 4 } : {}), ...(V.r1014 && V.r1005 && V.r057 && V.r078 ? { v: 5 } : {}) });
  }
  ui();
  syncBattleAudio();
}
// R060 建畫面只寫這一處（開局、守衛的 runScript 都走這裡）：設定全部來自閥表
function makeView() {
  view?.dispose();
  view = new BattleView(w, {
    fx: fxOn, fog: !w.sandbox && V.r100, observerDetails: V.r101, r004: V.r004, r008: V.r008, r009: V.r009, r011: V.r011, r014: V.r014,
    r016: V.r016, r107: V.r107, r113: V.r113, r118: V.r118, r104: V.r104, r123: V.r123, rubbleMarks: V.r139, multiRange: V.r122,
  });
}
function ui() { hud?.update(); buildBar?.update(); prodBar?.update(); sandboxBar?.update(); mapPick?.update(); townPick?.update(); zombiesPick?.update(); }

function sandboxAction(cmd: SandboxCommand) {
  if (!w.sandbox || audioHelpActive) return;
  issue(cmd);
  // 運行中放兵排入下一個 20Hz step；暫停編輯、暫停及重置可即時處理，但不跑戰鬥。
  if (paused || cmd.t !== 'sandboxPlace') {
    const starting = cmd.t === 'sandboxRun' && cmd.running;
    if (starting) { paused = false; syncBattleAudio(); }
    tick(); acc = 0; paused = !w.sandbox.running;
    if (starting) battleAudio?.enqueueInteraction(w, w.events, view);
    syncBattleAudio(); ui();
  }
}
function setPaused(value: boolean) {
  if (w.sandbox) { if (w.sandbox.running === value) sandboxAction({ t: 'sandboxRun', running: !value }); }
  else paused = value;
  syncBattleAudio(); ui();
}
function sandboxPlaceAt(cx: number, cy: number) {
  const p = view.groundAt(cx, cy, innerWidth, innerHeight);
  if (!p || sandboxTool === null) return;
  const cmd = { t: 'sandboxPlace' as const, side: sandboxSide, kind: sandboxTool, x: Math.floor(p.x), z: Math.floor(p.z) };
  const err = sandboxPlaceError(w, cmd);
  const why = SANDBOX_WHY;
  sandboxHint = err ? why[err] : '放置指令待處理。';
  if (!err) sandboxAction(cmd);
  sandboxBar?.update();
}

// 開戰：我方布陣＋敵方布陣都寫進指令紀錄（第 0 步），馬上走第一步讓房子落地（中間不畫任何一幀，不會閃）
function startBattle() {
  if (phase !== 'build') return;
  for (const c of planner.plan) issue(c);
  for (const c of w.zombies || w.landing ? [] : enemyPlan(planner.previewWorld(), BUILD_KINDS_NOW)) issue(c);
  if (V.r019) issue(V.r050 && V.r1002 ? { ...ecoCmd(), tech: 1 } as Command : ecoCmd());   // R050：建造與科技（要有工兵）
  if (V.r019 && ambushMode34(q, V.r1034, w)) issue({ t: 'ambush' }); else if (V.r019 && haulMode36(q, V.r1036, w)) issue({ t: 'haul' }); else if (V.r019 && V.r1033 && raidMode32(q, V.r1032, w)) issue({ t: 'raid', watch: 1 }); else if (V.r019 && raidMode32(q, V.r1032, w)) issue({ t: 'raid' }); else if (V.r019 && holdMode31(q, V.r1031, w)) issue({ t: 'hold' }); else if (V.r019 && assaultMode30(q, V.r1030, w)) issue({ t: 'assault' }); else if (V.r019 && convoyMode24(q, V.r1024, w)) issue({ t: 'convoy' }); else if (V.r019 && pointsMode22(q, V.r1022, w)) issue({ t: 'points' }); else if (V.r149 && V.r019 && !w.landing && w.map === MAP_HYTHE && (netVersusNext() || (V.r1014 && V.r1005 && V.r057 && V.r078 && V.r018))) issue({ t: 'bridgehead' });   // R1014：電腦會搶橋（送 v＝5 的條件）之後，單人與合作也開
  if (V.r018 && !w.zombies && !w.landing) issue({ t: 'ai', side: SIDE_ENEMY, level: aiLevel, ...(V.r057 ? { v: V.r078 ? 3 : 2 } : {}), ...(V.r1005 && V.r057 && V.r078 ? { v: 4 } : {}), ...(V.r1014 && V.r1005 && V.r057 && V.r078 ? { v: 5 } : {}) });
  phase = 'battle'; planner.clear();
  if (V.r016) { if (V.r041) startOrder(); else startBanner(); }
  view.setWorld(w, -1);
  tick();
  paused = false;
  syncBattleAudio();
  ui();
}

function issue(cmd: Command) { if (cmd.t === 'map' && w.more && !w.tick) cmd = { ...cmd, more: 1 };   // R087：開局已經多放了房子（skirmish.start），第 0 步的 map 指令就帶 more＝1（紀錄、連線送出去的跟世界一樣）
  if (!netLive()) log.push({ tick: w.sandbox ? commandTick(w) : w.tick, cmd });   // R083：連線的局由 netFeed 照實際執行的那一步記
  pending.push(cmd);
}

const simT = (alpha = 0) => (w.tick + alpha) / TICK_HZ;
function tick() {
  view.snapshot();
  const now = replay?.feed(w, pending) ?? netFeed(w, pending) ?? pending; pending = [];   // R047：正在重播就餵紀錄裡這一步的指令（玩家這時下的不進世界）；不是重播時 feed 只負責在分出勝負那一刻存檔
  const priorWinner = w.winner, priorMap = w.map;
  sandboxPlacementResults.length = 0;
  step(w, now, sandboxPlacementResults);
  if (V.r147 && now.length && !replay?.playing()) updateMoveDestinations(w, now);
  if (w.sandbox) {
    if (now.some(c => c.t === 'sandboxReset')) {
      const priorView = view;
      priorView.dispose(); view = priorView.recreate(w);
      selected.clear(); fireMode = false; ammo = 'he'; battleHint = undefined; sandboxHint = '已重置；沙盒暫停。';
      stats = newStats(w); minimap?.dirty(); battleAudio?.reset();
    } else if (sandboxPlacementResults.length) sandboxHint = sandboxPlacementFeedback(sandboxPlacementResults);
    if (!w.sandbox.running || now.some(c => c.t === 'sandboxPlace' || c.t === 'sandboxReset')) view.snapshot(); // 新 ID 不從 (0,0) 插值；運行時仍保留既有移動插值。
    sandboxBar?.update();
  }
  if (V.r109 && priorWinner < 0 && w.winner >= 0) clearGestureInput();
  view.onEvents(w.events, simT());
  if (minimap && (priorMap !== w.map || w.events.some(e => e.e === 'stage' || e.e === 'build' || e.e === 'trench' || (e.e === 'impact' && e.kind === SHELL_HE)))) minimap.dirty();   // R015 地形變了才重畫底圖
  statsStep(stats, w, w.events, V.r081);
}

// ---- 輸入：單指點＝選取／下指令；單指拖＝平移；雙指＝縮放；滾輪＝縮放；右鍵＝下指令 ----
const pointers = new Map<number, { x: number; y: number; sx: number; sy: number }>();
let dragged = false, pinchD = 0;
const pickUnit = (cx: number, cy: number, t?: number) => pickUnitAt(w, view, cx, cy, innerWidth, innerHeight, V.r081 && t !== undefined ? (t - lastTap.t >= 350 ? { selected } : { keep: lastTap.id }) : undefined);   // R070 內容搬到 src/ui/pick.ts（R124／R123 的守衛會注入這個名字）；R081：只有 tap() 給 t（換選疊著的），下指令、長按不給

// R110：暫停時沒有下一個模擬秒，清提示必須同步刷新 HUD。
function clearBattleHint() {
  if (battleHint === undefined) return;
  battleHint = undefined;
  hud?.update();
}

function order(cx: number, cy: number) {
  if (w.sandbox && sandboxTool !== null) { sandboxPlaceAt(cx, cy); return; }
  if (V.r109) clearBattleHint();
  if (phase === 'build') { planner.placeAt(cx, cy); return; }
  const route = routeBattleOrder(w, selected, fireMode, ammo, {
    unit: pickUnit(cx, cy),
    building: view.buildingAt(cx, cy, innerWidth, innerHeight),
    ground: view.groundAt(cx, cy, innerWidth, innerHeight),
  });
  if (!route) { hud?.update(); return; }   // R1004：放不下的理由（建造）馬上出來，暫停中也是
  for (const cmd of route.commands) issue(cmd);
  view.setMarker(route.marker.x, route.marker.z, simT(), route.marker.hostile);
}

function tap(cx: number, cy: number, additive: boolean, t = performance.now()) {
  if (w.sandbox && sandboxTool !== null) { sandboxPlaceAt(cx, cy); return; }
  if (V.r109) clearBattleHint();
  const hit = pickUnit(cx, cy, t), u = hit ? w.units[hit - 1] : null;
  if (u && u.side === SIDE_PLAYER && !(typeof bag1007Tap === 'function' && bag1007Tap(w, selected, additive))) {   // R1007 審查：沙包選好、選著工兵時點到自己的人＝在那一格堆（下面的 order），不換選取
    // 雙擊：鏡頭跟過去。兩次放手的間隔用事件時間量（R037）；滑過去的動畫照樣用現在的時間起算
    if (V.r012 && lastTap.id === u.id && t - lastTap.t < 350) glide.start(view.target.x, view.target.z, u.x / SUB, u.z / SUB, performance.now() / 1000);
    lastTap = { id: u.id, t };
    if (!additive) selected.clear();
    if (additive && selected.has(u.id)) selected.delete(u.id); else selected.add(u.id);
    hud?.update();
    return;
  }
  if (phase === 'build') { planner.placeAt(cx, cy); return; }
  order(cx, cy);
}

// R109 只加快捷手勢；矩形用和點選相同的畫面座標（包含進駐屋頂高度）。
function selectInBox(rect: SelectionRect) {
  for (const u of w.units) {
    if (!u.alive || u.side !== SIDE_PLAYER) continue;
    const [x, y] = view.screenOf(u.x / SUB, view.unitHeight(u) + 0.15, u.z / SUB, innerWidth, innerHeight);
    if (inSelectionRect(rect, x, y)) selected.add(u.id);
  }
  battleHint = undefined; hud?.update();
}
const selectionBox = V.r109 ? document.createElement('div') : null;
if (selectionBox) { selectionBox.id = 'selection-box'; selectionBox.hidden = true; document.body.appendChild(selectionBox); }
const gestures = V.r109 ? new Gestures({
  touchBox: () => typeof touchBoxArmed === 'function' && touchBoxArmed(),
  enabled: () => phase === 'battle' && (!w.sandbox || sandboxTool === null) && w.winner < 0 && !help.visible() && !reportView?.visible(),
  box: rect => {
    if (!selectionBox) return;
    selectionBox.hidden = !rect;
    if (rect) {
      fling.stop(); glide.stop();
      selectionBox.style.left = `${rect.left}px`; selectionBox.style.top = `${rect.top}px`;
      selectionBox.style.width = `${rect.right - rect.left}px`; selectionBox.style.height = `${rect.bottom - rect.top}px`;
    }
  },
  select: selectInBox,
  hold: (cx, cy) => {
    fling.stop(); glide.stop();
    const target = bombardTarget(w, {
      unit: pickUnit(cx, cy), building: view.buildingAt(cx, cy, innerWidth, innerHeight),
      ground: view.groundAt(cx, cy, innerWidth, innerHeight),
    });
    battleHint = target ? '選擇這一格的高爆砲擊或煙幕；放手不會下指令。' : '這裡不在地圖內，請長按地圖上的目標。';
    hud?.update(); prodBar?.update();
    if (target) commandMenu?.open(target, cx, cy);
  },
  dismiss: () => { if (commandMenu?.isOpen()) { commandMenu.close(); battleHint = undefined; hud?.update(); } },
}) : null;
function clearGestureInput() {
  gestures?.cancel(); pointers.clear(); dragged = true; pinchD = 0;
  fling.stop(); glide.stop(); dragV = { vx: 0, vy: 0, t: 0 }; clearBattleHint();
}
if (V.r109) {
  commandMenu = initCommandMenu({
    choose: (chosen, target) => {
      if (phase !== 'battle' || w.winner >= 0 || help.visible() || reportView?.visible()) {
        battleHint = '目前不能下砲擊指令。'; hud?.update(); return;
      }
      const cmd = bombardCommand(w, selected, target, chosen);
      if (cmd) {
        issue(cmd); view.setMarker(target.x + 0.5, target.z + 0.5, simT(), true);
        battleHint = chosen === 'smoke' ? '已下煙幕指令；其他單位保持原指令。' : '已下高爆砲擊指令；其他單位保持原指令。';
      } else battleHint = chosen === 'smoke' ? '煙幕只供存活的我方榴彈砲；請先選取榴彈砲。' : '高爆砲擊需先選取存活的我方榴彈砲或迫擊砲。';
      hud?.update();
    },
    cancel: () => { battleHint = undefined; hud?.update(); },
  }, () => V.r137 ? { world: w, selected } : undefined);
  // HUD／小地圖仍照原本操作；它們不能留下地圖上的長按計時或框。
  document.addEventListener('pointerdown', e => {
    if (e.target !== canvas && (!commandMenu?.contains(e.target) || pointers.size > 0)) clearGestureInput();
  }, true);
  addEventListener('blur', clearGestureInput);
  addEventListener('resize', clearGestureInput);
}

// R037：慣性的 80 毫秒、雙擊的 350 毫秒用這個時間量。沒有時間戳的假事件（Node 守衛用的）退回處理當下的時間，不碰 V.r037。
const eventT = (e: Event) => e.timeStamp > 0 && V.r037 ? e.timeStamp : performance.now();
canvas.addEventListener('pointerdown', e => {
  const dismissOnly = !!commandMenu?.isOpen();
  if (dismissOnly) { commandMenu?.close(); battleHint = undefined; hud?.update(); }
  canvas.setPointerCapture(e.pointerId);
  gestures?.down(e, dismissOnly);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
  fling.stop(); dragV = { vx: 0, vy: 0, t: eventT(e) };   // R012：按下去慣性立刻停
  if (pointers.size === 1) dragged = false;
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); dragged = true; }
});
canvas.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (gestures?.move(e)) return;
  if (pointers.size === 1) {
    if (!dragged && Math.hypot(p.x - p.sx, p.y - p.sy) > 8) dragged = true;
    if (dragged) {
      view.pan(dx, dy, innerHeight); glide.stop();
      // R012：拖曳速度（CSS 像素／秒），平滑一下，放手時當慣性的初速
      const now = eventT(e), dts = Math.max(1, now - dragV.t) / 1000, k = Math.min(1, dts / 0.05);
      dragV = { vx: dragV.vx + (dx / dts - dragV.vx) * k, vy: dragV.vy + (dy / dts - dragV.vy) * k, t: now };
    }
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchD > 0) { if (V.r012) view.zoomAt(d / pinchD, (a.x + b.x) / 2, (a.y + b.y) / 2, innerWidth, innerHeight); else view.zoomBy(d / pinchD); }
    pinchD = d;
  }
});
const up = (e: PointerEvent) => {
  const p = pointers.get(e.pointerId), t = eventT(e);
  pointers.delete(e.pointerId);
  if (gestures?.up(e)) { dragV = { vx: 0, vy: 0, t: 0 }; return; }
  // R012：單指拖曳放手（最後一次移動在 80 毫秒內）＝帶著速度滑出去
  if (V.r012 && p && dragged && !pointers.size && t - dragV.t < 80) fling.start(dragV.vx, dragV.vy);
  if (!p || dragged || pointers.size) return;
  if (e.button === 2) order(e.clientX, e.clientY); else tap(e.clientX, e.clientY, e.shiftKey, t);
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', e => { if (V.r109) clearGestureInput(); else { pointers.delete(e.pointerId); dragged = true; } });
// 正常 pointerup 後瀏覽器會自動失去 capture，不能把剛開的選單關掉。
canvas.addEventListener('lostpointercapture', e => { if (V.r109 && pointers.has(e.pointerId)) clearGestureInput(); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); const f = e.deltaY < 0 ? 1.12 : 1 / 1.12; if (V.r012) view.zoomAt(f, e.clientX, e.clientY, innerWidth, innerHeight); else view.zoomBy(f); }, { passive: false });
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (V.r109) clearGestureInput(); selected.clear(); fireMode = false; ammo = 'he'; hud?.update(); }
  if (e.key === ' ') { e.preventDefault(); if (!e.repeat && phase === 'battle') setPaused(!paused); }   // 布陣中不能用空白鍵開打（要按「開戰」）
});

reset();

// R009 選取資訊：正在做什麼；R135有精確車輛摘要時不再混用平均血量
const ORD_NAME = ['待命', '移動', '攻擊', '砲擊'];
function selInfo(sel: typeof w.units, showAverage = true): string {
  const hp = showAverage ? `血量 ${Math.round((100 * sel.reduce((p, u) => p + u.hp / UNIT_KINDS[u.kind].hp, 0)) / sel.length)}%｜` : '';
  const n = [0, 0, 0, 0];
  for (const u of sel) n[u.order] = (n[u.order] ?? 0) + 1;
  return `${hp}${n.map((k, i) => (k ? `${ORD_NAME[i]} ${k}` : '')).filter(Boolean).join('、')}${V.r075 ? unitSpec(w, selected, phase === 'battle', '｜') : ''}${!V.r075 && w.height ? unitSpec(w, selected, phase === 'battle', '｜', false) : ''}`;   // R075：厚度、穿深、士氣
}

// ---- HUD ----
hud = initHud({
  state: () => {
    const mine = w.units.filter(u => u.side === SIDE_PLAYER && u.alive), theirs = w.units.filter(u => u.side === SIDE_ENEMY && u.alive && view.visibleUnit(u));
    const sel = [...selected].map(id => w.units[id - 1]).filter(u => u.alive);
    const vehicleInfo = vehicleDurability(w, selected, phase === 'battle' && V.r135);
    return {
      tick: w.tick, paused, speed, fireMode, ammo, night: V.r1026 && !!w.rules?.night, clock: (t => (w.rules?.weather ? clock29(w, t, V.r1029) : t))(V.r1027 && w.rules?.night ? clock27(w) : undefined), howitzers: sel.filter(u => u.kind === UK_HOWITZER).length, winner: w.winner === SIDE_ENEMY ? 1 : w.winner === SIDE_PLAYER ? 0 : w.winner, report: V.r010,
      build: phase === 'build', hint: phase === 'build' ? planner.buildHint || BUILD_TIP : (typeof hint50 === 'function' ? hint50(w) : undefined) ?? battleHint,   /* R050：typeof——paused-hint 等守衛把這一段放進 vm 跑，vm 裡沒有 hint50 */
      mine: mine.length, theirs: theirs.length, ai: V.r018 && w.ai?.length ? AI_NAME[aiLevel] : undefined,
      mode: w.convoy?.ambush ? ambushLine34(w) : w.rival ? haulLine36(w) : w.zombies ? `喪屍 · 第 ${w.zombies.wave} 波 · 擊倒 ${w.zombies.killed}` : w.landing ? landingLine(w.landing) : w.raid ? raidLine32(w) : w.assault?.hold ? holdLine31(w) : w.assault ? assaultLine30(w) : w.convoy ? convoyLine24(w) : w.points ? pointsLine22(w, SIDE_PLAYER) : undefined,   // R1015；R1022 奪點戰
      observers: sel.filter(u => u.kind === UK_OBSERVER).length, tanks: sel.filter(u => UNIT_KINDS[u.kind].armored && !UNIT_KINDS[u.kind].carry).length, trucks: sel.filter(u => UNIT_KINDS[u.kind].carry && !UNIT_KINDS[u.kind].armored).length, halftracks: sel.filter(u => UNIT_KINDS[u.kind].carry && UNIT_KINDS[u.kind].armored).length, loaded: sel.filter(u => UNIT_KINDS[u.kind].carry && w.units.some(r => r.alive && (r.ride === u.id || r.towBy === u.id))).length, infantry: sel.filter(u => u.kind === UK_INFANTRY).length, crew: sel.filter(u => u.kind === UK_CREW).length, mg: sel.filter(u => !!UNIT_KINDS[u.kind].sup).length, sniper: sel.filter(u => UNIT_KINDS[u.kind].team91 === 1).length, at91: sel.filter(u => UNIT_KINDS[u.kind].team91 === 2).length, eng: sel.filter(u => !!UNIT_KINDS[u.kind].demo).length, flame: sel.filter(u => !!UNIT_KINDS[u.kind].flame).length, guns: sel.filter(u => u.kind === UK_HOWITZER || u.kind === UK_ATGUN || u.kind === UK_MORTAR || !!UNIT_KINDS[u.kind].aa).length,
      info: V.r009 && sel.length ? selInfo(sel, !vehicleInfo) : undefined,
      vehicleInfo,
      rangeInfo: phase === 'battle' ? view.rangeInfo : undefined,
      coverEnabled: phase === 'battle' && V.r124,
      coverInfo: coverDurability(w, selected, phase === 'battle' && V.r124),
      bombardInfo: bombardStatus(w, selected, phase === 'battle' && V.r145),
      reloadInfo: reloadStatus(w, selected, phase === 'battle' && V.r123),
      counterbatteryInfo: counterbatteryHint(w, phase === 'battle' && V.r015 && V.r115),
      vegetationInfo: view.vegetationInfo,
      audio: battleAudio?.status(),
    };
  },
  togglePause: () => { if (phase === 'battle') setPaused(!paused); },
  toggleAudio: battleAudio ? () => { syncBattleAudio(); battleAudio.toggleFromGesture(); } : undefined,
  cycleSpeed: () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; },
  toggleFire: () => { fireMode = !fireMode; },
  toggleAmmo: () => { ammo = ammo === 'he' ? 'smoke' : ammo === 'smoke' && V.r1026 && w.rules?.night ? 'flare' : 'he'; if (ammo !== 'he') fireMode = true; },   // R1026：夜裡多一格照明（同 ui/night1026.ts 的 nextAmmo26）；R1027 黃昏、拂曉的局一直有
  selectAll: () => { selected.clear(); for (const u of w.units) if (u.side === SIDE_PLAYER && u.alive) selected.add(u.id); },
  restart: () => w.sandbox ? sandboxAction({ t: 'sandboxReset' }) : reset(),
  help: () => help.open(),
});
reportView = initReportView({ again: () => reset(), ...(V.r1018 ? { stage: (n: number) => { goStage18(q, n, n > 1 ? survivors18(w) : undefined); reset(); } } : {}) });   // R1018 戰役：下一段、從第 1 段
const platoon95 = initPlatoon95(() => ({ world: w, selected, active: phase === 'battle' && w.winner < 0 }), ids => { selected.clear(); for (const id of ids) selected.add(id); hud?.update(); }, { show: !(V.r070 && isDesktopPointer()) }); const fireDisciplineFrame = V.r143 ? initFireDiscipline(() => ({ world: w, selected, pending, active: phase === 'battle' && w.winner < 0 }), issue, { show: !(V.r070 && isDesktopPointer()) }) : undefined; const transport92 = initTransport92(() => ({ world: w, selected, active: phase === 'battle' && w.winner < 0 }), ids => { for (const id of ids) selected.add(id); hud?.update(); }, () => hud?.update(), { show: V.r092 && !(V.r070 && isDesktopPointer()) }); initAir93(() => ({ world: w, active: phase === 'battle' && w.winner < 0 }), { show: V.r093 });   // R093 空中鍵；R092 搭車鍵、車上的人不能選
if (V.r901) initMobileChrome(canvas);
prodBar = initProduction([{ kind: UK_TANK, label: '坦克', cost: UNIT_KINDS[UK_TANK].cost }, { kind: UK_HOWITZER, label: '榴彈砲', cost: UNIT_KINDS[UK_HOWITZER].cost }, { kind: UK_OBSERVER, label: '觀測員', cost: UNIT_KINDS[UK_OBSERVER].cost }, ...(V.r021 ? [{ kind: UK_INFANTRY, label: '步兵', cost: UNIT_KINDS[UK_INFANTRY].cost }, ...(V.r095 ? [PLATOON_UI_ITEM] : [])] : []), ...(V.r080 ? [{ kind: UK_MG, label: '機槍組', cost: UNIT_KINDS[UK_MG].cost }] : []),
  ...(V.r022 ? [{ kind: UK_ATGUN, label: '反戰車砲', cost: UNIT_KINDS[UK_ATGUN].cost }, { kind: UK_MORTAR, label: '迫擊砲', cost: UNIT_KINDS[UK_MORTAR].cost }] : []),
  ...(V.r023 ? [{ kind: UK_LIGHT, label: '輕坦克', cost: UNIT_KINDS[UK_LIGHT].cost }, { kind: UK_HEAVY, label: '重坦克', cost: UNIT_KINDS[UK_HEAVY].cost }] : []),
  ...(V.r044 ? [{ kind: UK_ARMORED_CAR, label: '裝甲車', cost: UNIT_KINDS[UK_ARMORED_CAR].cost }, { kind: UK_DESTROYER, label: '驅逐戰車', cost: UNIT_KINDS[UK_DESTROYER].cost }, { kind: UK_ASSAULT, label: '突擊砲', cost: UNIT_KINDS[UK_ASSAULT].cost }] : []), ...(V.r140 ? sovietItems() : []), ...(V.r142 ? internationalItems() : []), ...(V.r091 ? support91Items() : []), ...(V.r1017 ? home17Items() : []), ...(V.r1002 ? eng1002Items() : []), ...(V.r092 ? transport92Items() : []), ...(V.r093 ? aa93Items() : []), ...(V.r050 && V.r1002 ? tech50Items() : []), ...(V.r050 && V.r1002 && V.r1011 ? hq1011Items() : []), ...(V.r050 && V.r1002 && V.r1007 ? bag1007Items() : []), ...(on1009(V) ? mine1009Items() : [])], {
  state: () => {
    const e = w.eco, q0 = e?.queue[SIDE_PLAYER] ?? [];
    return { hq: phase === 'battle' ? hqDurability(w, V.r127) : '', context: w, visible: !!e && phase === 'battle' && w.winner < 0, supply: e?.supply[SIDE_PLAYER] ?? 0, queue: q0, prog: e?.prog[SIDE_PLAYER] ?? 0, progMax: progMax95(q0), queueMax: 5, countdown: phase === 'battle' ? countdown95(w, V.r125) : '' };
  },
  produce: kind => { if (pick50(kind)) hud?.update(); else issue({ t: 'produce', side: SIDE_PLAYER, kind }); }, after: () => { platoon95.frame(); transport92.frame(); },   // R095：全排鍵與「步兵排」那一顆（沙盒裡的守衛不跑生產列）
  hq: V.r127,
  countdown: V.r125,
  blockReason: V.r126 ? kind => block50(w, kind) ?? block1011(w, kind) ?? reason95(w, kind, phase === 'battle') : undefined,
});
// R013 說明面板：開著的時候暫停，關掉回到原來的暫停狀態
let pausedBeforeHelp = false;
// R015 小地圖：點哪裡鏡頭滑過去（有 R012 就平滑）
if (V.r015) minimap = initMinimap({
  counterbattery: V.r115,
  vegetation: V.r116,
  trenches: V.r118,
  world: () => view.world,
  visible: u => view.visibleUnit(u),
  view: () => { const out: [number, number][] = []; for (const [cx, cy] of [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]]) { const p = view.groundAt(cx, cy, innerWidth, innerHeight); if (p) out.push([p.x, p.z]); } return out; },
  tap: (x, z) => { fling.stop(); if (V.r012) glide.start(view.target.x, view.target.z, x, z, performance.now() / 1000); else { view.target.x = x; view.target.z = z; } },
});
const help = initHelp({ open: () => { if (V.r109) clearGestureInput(); audioHelpActive = true; pausedBeforeHelp = paused; paused = true; syncBattleAudio(); hud?.update(); }, close: () => { audioHelpActive = false; paused = pausedBeforeHelp; syncBattleAudio(); hud?.update(); } }, V.r109); if (V.r1025) initCodex25();   // R1025：說明裡多一頁兵種圖鑑
buildBar = initBuildBar(planner.barItems(), planner.barActions(() => startBattle()), planner.barTrenches(), planner.barWalls());

// R117：背景／離頁即清尾音；BFCache只暫停，真正離開才關閉context。
if (battleAudio) {
  document.addEventListener('visibilitychange', syncBattleAudio);
  addEventListener('pagehide', e => { audioPageActive = false; syncBattleAudio(); if (!e.persisted) battleAudio.dispose(); });
  addEventListener('pageshow', () => { audioPageActive = true; syncBattleAudio(); });
}

if (V.r128) sandboxBar = initSandbox({
  state: () => ({ active: !!w.sandbox, running: !!w.sandbox?.running, count: w.units.length, tool: sandboxTool, side: sandboxSide, hint: sandboxHint, summary: sandboxCapacity(w, V.r136) }),
  enter: () => { sandboxTool = UK_TANK; speed = 1; reset(seed, false, false, false, false, false, true); sandboxSide = SIDE_PLAYER; },
  exit: () => { sandboxTool = null; sandboxSide = SIDE_PLAYER; speed = 1; paused = false; reset(); },
  run: () => setPaused(!paused), reset: () => sandboxAction({ t: 'sandboxReset' }),
  pick: kind => { clearGestureInput(); sandboxTool = kind; sandboxHint = ''; selected.clear(); fireMode = false; ammo = 'he'; ui(); },
  side: side => { sandboxSide = side; sandboxHint = ''; },
});
if (V.r043) mapPick = initMapPick({
  state: () => ({ show: phase === 'build' && !w.sandbox, large, rye: V.r026, expanded, hills: !!skirmish?.hills, hythe: !!skirmish?.hythe }),
  toggle: () => { if (expanded) { expanded = false; large = false; } else large = !large; reset(); },
});
if (V.r130) townPick = initTownPick({
  state: () => ({ show: phase === 'build' && !w.sandbox, expanded }),
  toggle: () => { expanded = !expanded; large = false; reset(); },
});
if (V.r045) zombiesPick = initZombiesPick({
  state: () => ({ show: phase === 'build' && !w.sandbox && w.map !== MAP_HYTHE, active: !!w.zombies, ...(V.r1015 ? { coast: phase === 'build' && !w.sandbox && w.map === MAP_HYTHE, landing: !!w.landing, evac: !!w.landing?.evac, stage: w.landing?.stage } : {}), ...(V.r1022 ? { points: phase === 'build' && !w.sandbox, pts: pointsMode22(q, V.r1022, w) } : {}), ...(V.r1024 ? { convoy: phase === 'build' && !w.sandbox, cv: convoyMode24(q, V.r1024, w) } : {}), ...(V.r1034 ? { ambush: phase === 'build' && !w.sandbox, ab: ambushMode34(q, V.r1034, w) } : {}), ...(V.r1036 ? { haul: phase === 'build' && !w.sandbox, hl: haulMode36(q, V.r1036, w) } : {}), ...(V.r1030 ? { assault: phase === 'build' && !w.sandbox, as: assaultMode30(q, V.r1030, w) } : {}), ...(V.r1031 ? { hold: phase === 'build' && !w.sandbox, hd: holdMode31(q, V.r1031, w) } : {}), ...(V.r1032 ? { raid: phase === 'build' && !w.sandbox, rd: raidMode32(q, V.r1032, w) } : {}) }),   // R1015：海斯多一顆「海岸」（海岸防守）   // R090：海斯沒有喪屍模式
  toggle: () => { if (w.zombies) q.delete('mode'); else q.set('mode', 'zombies'); reset(); }, ...(V.r1015 ? { landing: () => { if (w.landing) q.delete('mode'); else q.set('mode', 'landing'); q.delete('stage'); reset(); } } : {}), ...(V.r1015 && V.r1018 ? { campaign: () => { toggleStage18(q); reset(); } } : {}), ...(V.r1015 && V.r1019 ? { evac: () => { toggleEvac19(q); reset(); } } : {}), ...(V.r1022 ? { points: () => { togglePoints22(q); reset(); } } : {}), ...(V.r1024 ? { convoy: () => { toggleConvoy24(q); reset(); } } : {}), ...(V.r1034 ? { ambush: () => { toggleAmbush34(q); reset(); } } : {}), ...(V.r1036 ? { haul: () => { toggleHaul36(q); reset(); } } : {}), ...(V.r1030 ? { assault: () => { toggleAssault30(q); reset(); } } : {}), ...(V.r1031 ? { hold: () => { toggleHold31(q); reset(); } } : {}), ...(V.r1032 ? { raid: () => { toggleRaid32(q); reset(); } } : {}),   // R1018：海岸鍵連戰役一起關   // R1015：閥關著就沒有海岸鍵（開始選單也就不列海岸防守）
});

const tutorial = initTutorial(document.getElementById('hud') ?? document.body, V.r902);
// R069 開始選單（src/ui/startMenu.ts）：地圖、模式、重來、說明、教學都按原本那幾顆鍵；這裡只接難度、暫停與音效
const replay = V.r047 ? initReplay({ world: () => w, log: () => log, hash: () => hashWorld(w), begin: s => { reset(s, false, false, false, false, false); paused = false; }, tick: () => tick(), remake: () => { view.dispose(); view = view.recreate(w); stats = newStats(w, V.r081); ui(); }, focus: (x, z) => view.target.set(x, 0, z), leave: () => reset() }) : undefined;   // R047 重播（src/ui/replay.ts）
if (V.r083) initNet({ world: () => w, log: () => log, hash: () => hashWorld(w), phase: () => phase, begin: s => { reset(s, false, false, false, false, false); paused = false; }, tick: () => tick(), remake: () => { view.dispose(); view = view.recreate(w); stats = newStats(w, V.r081); ui(); }, focus: () => { if (w.n > 32) view.target.set(w.n - 9, 0, w.n - 9); if (SIDE_PLAYER) view.target.set(w.n - view.target.x, 0, w.n - view.target.z); }, versus: V.r085 });   // R083：加入的人照重播那一條路建世界
const saves = V.r074 && V.r069 ? initSaves({ world: () => w, log: () => log, battle: () => phase === 'battle', replaying: () => !!replay?.playing() || netVersus(), cam: () => ({ x: view.target.x, z: view.target.z, zoom: view.zoom }), stats: () => stats, adopt: (world, lg, cam, st) => { reset(world.seed, false, false, false, false, false); w = world; log = lg; pending = lg.filter(c => c.tick === w.tick).map(c => c.cmd); seed = world.seed; aiLevel = world.ai?.find(a => a.side === SIDE_ENEMY)?.level ?? aiLevel; large = V.r043 && world.map === MAP_LARGE; expanded = V.r130 && world.map === MAP_TOWN; if (world.zombies) q.set('mode', 'zombies'); else if (world.landing) q.set('mode', 'landing'); else q.delete('mode'); skirmish?.adopt(world); view.dispose(); view = view.recreate(w); if (cam) { view.target.set(cam.x, 0, cam.z); view.zoom = cam.zoom; } stats = st ?? newStats(w); paused = true; ui(); syncBattleAudio(); } }) : undefined;   // R074 繼續上一局（src/ui/saveGame.ts）：adopt＝把遊戲換成存檔裡的那一局，停在暫停（紀錄裡步數等於現在這一步的指令還沒進世界，重新排進去）。沒有開始選單（noR069）就沒有地方按「繼續上一局」，所以也不存
if (V.r069) initStartMenu({ battle: () => phase === 'battle', aiOn: V.r018, ai: n => (aiLevel = n ?? aiLevel), paused: v => { if (v !== undefined) { paused = v; syncBattleAudio(); hud?.update(); } return paused; },
  state: () => ({ map: expanded ? 'town' : large ? 'large' : 'rye', mode: convoyMode24(q, V.r1024, w) ? 'convoy' : pointsMode22(q, V.r1022, w) ? 'points' : w.sandbox ? 'sandbox' : raidMode32(q, V.r1032, w) ? 'raid' : w.zombies ? 'zombies' : holdMode31(q, V.r1031, w) ? 'hold' : w.landing?.evac ? 'evac' : w.landing ? (w.landing.stage ? 'campaign' : 'landing') : 'battle', ...(ambushMode34(q, V.r1034, w) ? { mode: 'ambush' as const } : {}), ...(haulMode36(q, V.r1036, w) ? { mode: 'haul' as const } : {}), rye: V.r026, ...(assaultMode30(q, V.r1030, w) ? { mode: 'assault' as const } : {}) }),   // R1030 攻堅蓋過前面的 mode（assaultMode30 本來就不看沙盒喪屍海岸防守）
  audio: battleAudio ? () => { syncBattleAudio(); battleAudio?.toggleFromGesture(); hud?.update(); } : undefined, skirmish, seed: n => (seed = n ?? seed), reset: () => reset(), replays: replay?.open, saved: saves?.offer, resume: saves?.resume, saveNow: saves?.saveNow });   // 跟音效鍵同一動作；寫成 ?. 是因為 R117 守衛要求原句在 main.ts 只出現一次

if (V.r070 && isDesktopPointer()) initDesktopControls({ world: () => w, selected, view: () => view, fling, glide, hud: () => hud, blocked: () => help.visible() || !!reportView?.visible(), toggleFireMode: () => { fireMode = !fireMode; }, selectAll: () => { selected.clear(); for (const u of w.units) if (u.side === SIDE_PLAYER && u.alive) selected.add(u.id); }, selectPlatoon: () => { platoon95.selectPlatoon(); }, toggleHoldFire: () => { if (toggleFireDiscipline(() => ({ world: w, selected, pending, active: phase === 'battle' && w.winner < 0 }), issue)) fireDisciplineFrame?.(); }, help: () => help.open() });

// ---- 迴圈 ----
renderer.setAnimationLoop(() => {
  const t = performance.now(), dt = Math.min(0.25, (t - lastT) / 1000);
  lastT = t;
  // R010：勝負一出現，2.5 秒慢動作（0.25 倍）、鏡頭 1 秒內移到最後一擊並拉近；之後出戰報
  if (V.r010 && w.winner >= 0 && endT0 < 0) { endT0 = t; endFrom = { x: view.target.x, z: view.target.z, zoom: view.zoom }; }
  const since = endT0 < 0 ? -1 : t - endT0;
  if (!paused && phase === 'battle') acc += dt * speed * slowmoFactor(since);
  if (endFrom && stats.lastKill && since >= 0 && since <= 1200) {
    const k = Math.min(1, since / 1000), e = k * k * (3 - 2 * k);
    view.target.x = endFrom.x + (stats.lastKill.x / SUB - endFrom.x) * e;
    view.target.z = endFrom.z + (stats.lastKill.z / SUB - endFrom.z) * e;
    view.zoom = endFrom.zoom + (Math.max(endFrom.zoom, 1.6) - endFrom.zoom) * e;
  }
  if (V.r010 && !reportShown && since >= SLOWMO_MS) { if (V.r109) clearGestureInput(); reportShown = true; reportView?.show(makeReport(w, stats)); hud?.update(); }
  syncBattleAudio();
  let steps = 0;
  // 只在即時迴圈收新事件；所有同步stepN／playLog／SCRIPT都不會走這裡。
  while (acc >= 1 / TICK_HZ && steps < 8) { if (!netReady(w.tick)) break; acc -= 1 / TICK_HZ; tick(); battleAudio?.enqueue(w, w.events, view); steps++; }
  battleAudio?.flush();
  if (steps === 8) acc = 0; else if (netLive()) acc = Math.min(acc, 1 / TICK_HZ);   // 機器太慢：丟掉積欠的時間，不追；R083 審查：連線時等對方的時間不存起來（不然之後自己暫停也停不住）
  const alpha = Math.min(1, acc * TICK_HZ);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(innerWidth, innerHeight, true);
  if (fling.active) {   // R012 慣性：碰到地圖邊就停
    fling.step(dt, camStep);
    const bx = view.target.x, bz = view.target.z;
    view.pan(camStep.x, camStep.z, innerHeight);
    if ((view.target.x === bx && view.target.z === bz) || view.target.x <= 0 || view.target.z <= 0 || view.target.x >= view.world.n || view.target.z >= view.world.n) fling.stop();
  }
  if (glide.active) { glide.at(t / 1000, camStep); view.target.x = camStep.x; view.target.z = camStep.z; }
  view.update(alpha, simT(alpha), selected, phase === 'battle');
  const rangeInfo = view.rangeInfo;   // R113：校準／視線／選取在同一秒也會變，提示不等下一個整秒。
  if (rangeInfo !== lastRangeInfo) { lastRangeInfo = rangeInfo; hud?.update(); }
  const coverInfo = coverDurability(w, selected, phase === 'battle' && V.r124);
  if (coverInfo !== lastCoverInfo) { lastCoverInfo = coverInfo; hud?.update(); }
  const bombardInfo = bombardStatus(w, selected, phase === 'battle' && V.r145);
  if (bombardInfo !== lastBombardInfo) { lastBombardInfo = bombardInfo; hud?.bombardFrame(bombardInfo); }
  const reloadInfo = reloadStatus(w, selected, phase === 'battle' && V.r123);
  if (reloadInfo !== lastReloadInfo) { lastReloadInfo = reloadInfo; hud?.update(); }
  const vehicleInfo = vehicleDurability(w, selected, phase === 'battle' && V.r135);
  // 只更新R135前綴，不替其他提示補跑其自身的刷新路徑。
  if (vehicleInfo !== lastVehicleInfo) { lastVehicleInfo = vehicleInfo; hud?.vehicleFrame(vehicleInfo); }
  const vegetationInfo = view.vegetationInfo;
  if (vegetationInfo !== lastVegetationInfo) { lastVegetationInfo = vegetationInfo; hud?.update(); }
  // 暫停／重播也檢查當前世界；同 tick 換世界不能沿用上一局的提示。
  const counterbatteryInfo = counterbatteryHint(w, phase === 'battle' && V.r015 && V.r115);
  if (w !== lastCounterbatteryWorld || counterbatteryInfo !== lastCounterbatteryInfo) {
    lastCounterbatteryWorld = w; lastCounterbatteryInfo = counterbatteryInfo; hud?.update();
  }
  view.render(renderer, style, innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 2));
  if (V.r147) drawMoveDestinations(w, view);
  hud?.frame();
  tutorial.frame(t);
  fireDisciplineFrame?.();
  commandMenu?.frame(); // R137：只更新選單，不補跑其他 HUD 的刷新路徑。
  prodBar?.update();
  minimap?.frame(t);
});

// R040：在同一個同步步驟先收載入畫面、再公開 __rts，守衛從 __rts 起可以在沒有 DOM 的沙箱執行。
document.getElementById('loader')?.remove();

// ---- 守衛掛勾（tools/smoke.mjs 用）----
const rts = {
  ready: true,
  seed: () => w.seed,
  tick: () => w.tick,
  hash: () => hashWorld(w),
  pause: (p: boolean) => setPaused(p),
  stepN: (n: number) => {
    battleAudio?.silence();
    try { for (let i = 0; i < n; i++) tick(); return w.tick; }
    finally { battleAudio?.silence(); }
  },
  issue: (cmd: Command) => issue(cmd),
  log: () => JSON.parse(JSON.stringify(log)) as LoggedCommand[],
  selected: () => [...selected],
  // 用跟 Node 一樣的路徑重跑腳本戰鬥，回傳雜湊；畫面換成腳本跑完的世界
  runScript: (ticks = SCRIPT_TICKS) => {
    reset(SCRIPT_SEED, false, false, false, false, false);
    runLog(w, SCRIPT, ticks);
    makeView();
    return hashWorld(w);
  },
  screenOf: (id: number) => { const u = w.units[id - 1]; return view.screenOf(u.x / SUB, view.unitHeight(u) + 0.15, u.z / SUB, innerWidth, innerHeight); },
  screenOfCell: (x: number, z: number) => view.screenOf(x + 0.5, 0, z + 0.5, innerWidth, innerHeight),
  screenOfPoint: (x: number, y: number, z: number) => view.screenOf(x, y, z, innerWidth, innerHeight),
  blds: () => w.blds.map(b => ({ ...b })),
  focus: (x: number, z: number, zoom = 1) => { view.target.set(x, 0, z); view.zoom = zoom; },
  info: () => ({ ...view.pipe.sceneInfo, rt: view.pipe.size, msaa: view.pipe.samples, townTris: view.townTriangles, town: view.townRegion, fx: fxOn, px: style.pixelCss, r004: fxOn && V.r004, pools: view.pools }),
  armorArcs: () => view.armorArcCount,
  fxDigest: () => view.fxDigest(),
  bars: () => ({ ...view.bars, pips: view.barDbg.pips }),
  dashes: () => view.dashes,
  multiRange: () => ({ ...view.multi122.solution, shown: view.multi122.mesh.visible, triangles: view.multi122.mesh.visible ? 2 : 0 }),
  rangePreview: () => view.range113 ? { ...view.range113.solution, triangles: view.range113.mesh.geometry.drawRange.count / 3, shown: view.range113.mesh.visible } : null,
  holes: () => ({ count: view.holeCount, instances: view.holeInstances }),
  eco: () => (w.eco ? { supply: [...w.eco.supply], queue: w.eco.queue.map(q => [...q]), hq: [...w.eco.hq], guns: w.eco.guns ?? 0, tanks: w.eco.tanks ?? 0, armor2: w.eco.armor2 ?? 0 } : null),
  men: () => ({ alive: view.menDbg.alive, bodies: view.bodies.n, prone: view.menDbg.prone, crew: view.menDbg.crew, sec: { ...view.sec89.dbg } }),
  map: () => w.map ?? 0, night: () => ({ rules: w.rules?.night ?? 0, dark: view.nt26.night, level: view.nt26.dark, dots: view.nt26.dots.filter(d => d.visible).length, lights: view.nt26.lights.filter(l => l.intensity > 0).length, flares: (w.flares ?? []).map(f => ({ ...f })), ammo, fireMode }), weather: () => ({ rules: w.rules?.weather ?? 0, wx: view.wx56.wx, far: view.wx56.fog.far, color: view.wx56.fog.color.getHex() }),   // R1026 夜戰（守衛用）；R056 天候
  mapSize: () => w.n, seen: () => w.units.filter(u => u.alive && view.visibleUnit(u)).map(u => u.id),   // R043：地圖邊長（萊伊 32、鄉間大地圖 64）
  vegetation: () => ({ version: w.vegetation?.version ?? 0, cells: w.vegetation ? [...w.vegetation.cells] : [],
    shown: !!view.vegetation116.mesh, count: view.vegetation116.cells, triangles: view.vegetation116.triangles, builds: view.vegetation116.builds }),
  units: () => w.units.map(u => ({ id: u.id, side: u.side, kind: u.kind, x: u.x, z: u.z, alive: u.alive, hp: u.hp, sup: u.sup ?? 0, rout: u.rout ?? 0 })),   // hp、sup：R052 的守衛拿來對血條與壓制標記的數量；rout：R075 的守衛拿來算該趴下幾個人
  minimap: () => (minimap ? { shown: true, rect: (({ left, top, right, bottom }) => ({ left, top, right, bottom }))(minimap.el.getBoundingClientRect()) } : { shown: false }),
  miniPoint: (x: number, z: number) => minimap?.point(x, z) ?? null,
  rising: () => ({ rising: view.risingCount, ghosts: view.ghostCount, banner: !!document.getElementById('start-banner'), order: !!document.getElementById('start-order') }),
  cam: () => ({ x: view.target.x, z: view.target.z, zoom: view.zoom }),
  groundAt: (cx: number, cy: number) => { const p = view.groundAt(cx, cy, innerWidth, innerHeight); return p ? [p.x, p.z] : null; },
  select: (ids: number[]) => { selected.clear(); for (const id of ids) if (w.units[id - 1]?.alive && w.units[id - 1].side === SIDE_PLAYER) selected.add(id); hud?.update(); return [...selected]; },
  // 從第 0 步照腳本一步一步跑（指令照時間發、每一步都餵畫面）：車轍、揚塵這些「看著發生」的畫面才會出現。雜湊等於 runScript
  // 任意指令紀錄，從第 0 步一步一步跑（每一步都餵畫面與戰報統計）；回傳雜湊
  playLog: (s: number, lg: LoggedCommand[], ticks: number, sandbox = false) => {
    reset(s, false, false, false, false, false, sandbox);
    let i = 0;
    if (sandbox) {
      while (commandTick(w) < ticks) {
        while (i < lg.length && lg[i].tick <= commandTick(w)) { if (lg[i].tick === commandTick(w)) issue(lg[i].cmd); i++; }
        tick();
      }
    } else {
      while (w.tick < ticks) {
        while (i < lg.length && lg[i].tick <= w.tick) { if (lg[i].tick === w.tick) issue(lg[i].cmd); i++; }
        tick();
      }
    }
    if (w.sandbox) { paused = !w.sandbox.running; ui(); }
    return hashWorld(w);
  },
  winner: () => w.winner,
  paused: () => paused,
  report: () => ({ shown: !!reportView?.visible(), data: makeReport(w, stats) }),
  playScript: (ticks = SCRIPT_TICKS) => {
    reset(SCRIPT_SEED, false, false, false, false, false);
    let i = 0;
    while (w.tick < ticks) {
      while (i < SCRIPT.length && SCRIPT[i].tick <= w.tick) { if (SCRIPT[i].tick === w.tick) issue(SCRIPT[i].cmd); i++; }
      tick();
    }
    return hashWorld(w);
  },
  cellOf: (p: number) => cellOf(p),
  phase: () => phase,
  plan: () => JSON.parse(JSON.stringify(planner.plan)) as PlanCmd[],
  startBattle: () => startBattle(),
  sandbox: () => w.sandbox ? { ...w.sandbox, count: w.units.length } : null,
};
(window as unknown as { __rts: typeof rts }).__rts = rts;
