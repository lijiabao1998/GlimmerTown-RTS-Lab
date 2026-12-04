// 世界狀態：純資料，只用整數。模擬不 import three、不碰 DOM、不用現實時間（AGENTS.md 規則 2、3）。
import { Fnv, nextU32, randInt, type RngState } from './rng.ts';
import type { Bridgehead } from './bridgehead.ts';
import type { Points22 } from './points1022.ts';   // R1022 奪點戰
import type { Convoy24 } from './convoy1024.ts';   // R1024 護送
import type { Assault30 } from './assault1030.ts';   // R1030 攻堅（只用型別）
import type { Raid32 } from './raid1032.ts';   // R1032 突襲（只用型別）
import type { Landing15 } from './landing1015.ts';   // R1015：只用型別（landing1015.ts 從這裡拿常數，執行期不互相引用）
import type { Flare26 } from './night1026.ts';   // R1026 夜戰（只用型別）

export const N = 32;            // 舊的固定地圖邊長（格）；R042 起 src/ 只看 w.n，N／idx／inMap 只留給 32×32 的舊守衛
export const SUB = 256;         // 1 格＝256 個位置單位
export const HALF = SUB >> 1;
export const TICK_HZ = 20;      // 每秒 20 步

// 地形碼
export const TER_GRASS = 0;
export const TER_ROAD = 1;
export const TER_FIELD = 2;     // 農田（比草地慢）
export const TER_MUD = 3;       // R026 泥灘（潮間帶、河道）：走得過但很慢、不擋視線、不能蓋房子

// 雙方
export const SIDE_PLAYER = 0;
export const SIDE_ENEMY = 1;

// 建築種類（本線自己的編號，跟 GlimmerTown 系列的建築種類表無關）
export const BK_HOUSE = 0;
export const BK_COTTAGE = 1;
export const BK_BARN = 2;
export const BK_CHURCH = 3;
export const BK_SHOP = 4;
export const BK_HQ = 5;          // R019 指揮部（eco 指令放的；打成瓦礫那一方輸）
export const BK_PILLBOX = 6;     // R024 Type 22 碉堡（混凝土；裡面的人只吃四分之一傷害；直射只刮掉四分之一，怕榴彈砲）
export const BK_WALL_BRICK = 7; // R120：普通可破壞建築；沿用駐守、遮視線與倒塌規則
export const BK_WALL_STONE = 8;
export const BK_WALL_CONCRETE = 9;
export const BK_WIRE = 10; // R121：build指令種類，獨立障礙，不進建築／AI駐守清單
export const BK_OAST = 11;      // R087 啤酒花烘房（磚；八角烘爐＋圓錐頂＋白色風帽；只有 map 指令帶 more＝1 的新開的局才有）
export const BK_MILL = 12;      // R087 塔式風車（木；磚基座、白色木板塔身、四片風帆）
export const BK_WAREHOUSE = 13; // R087 河岸倉庫（木；一樓磚、上面塗焦油的木板、頂樓吊貨小屋）
export const BK_BARRACKS = 14, BK_DEPOT = 15, BK_SUPPLY = 16;   // R050 兵營、車廠、補給站（eco 帶 tech 的局，工兵在戰場上蓋；tech50.ts）
export const BK_SANDBAG = 17;   // R1007 沙包（eco 帶 bag 的局，工兵在戰場上堆；只住在 w.bags，不進 w.blds、不寫 occ；sandbag1007.ts）
export const isWallKind = (kind: number): boolean => kind === BK_WALL_BRICK || kind === BK_WALL_STONE || kind === BK_WALL_CONCRETE;

// R105 材質由種類推導，不往世界或指令加欄位；舊存檔保留已存的 hp／maxHp。
export const BM_WOOD = 0;
export const BM_BRICK = 1;
export const BM_STONE = 2;
export const BM_CONCRETE = 3;
export const BLD_MATERIAL_NAMES = ['木造', '磚造', '石造', '混凝土'] as const;
export function bldMaterial(kind: number): number {
  if (kind === BK_BARN) return BM_WOOD;
  if (kind === BK_MILL || kind === BK_WAREHOUSE) return BM_WOOD;   // R087（烘房照預設是磚）
  if (kind === BK_CHURCH || kind === BK_WALL_STONE) return BM_STONE;
  if (kind === BK_PILLBOX || kind === BK_WALL_CONCRETE) return BM_CONCRETE;
  if (kind === BK_BARRACKS || kind === BK_SUPPLY) return BM_WOOD;   // R050（車廠照預設是磚）
  return BM_BRICK;
}

// 單位種類
export const UK_TANK = 0;
export const UK_HOWITZER = 1;
export const UK_OBSERVER = 2;
export const UK_INFANTRY = 3;   // R021 步兵班（6 人，每 10 血一個人）
export const UK_ATGUN = 4;      // R022 反戰車砲（直射、要架好才能打、專打裝甲）
export const UK_MORTAR = 5;     // R022 迫擊砲（短程間接射擊、兩個砲手）
export const UK_LIGHT = 6;      // R023 輕坦克（快、看得遠、皮薄、主砲穿甲低）
export const UK_HEAVY = 7;      // R023 重坦克（慢、裝甲只吃七成傷害、火力稍強）
export const UK_ARMORED_CAR = 8; // R044 裝甲車（快、看得遠、皮薄、打裝甲很弱、便宜）
export const UK_DESTROYER = 9;   // R044 驅逐戰車（射程遠、打車痛、要停下來才能開火、開頂怕步兵）
export const UK_ASSAULT = 10;    // R044 突擊砲（打建築強、承傷七成五、慢、射程稍短）

export const UK_MG = 41;         // R080 機槍組（三個人一挺重機槍：射程遠、要架好才能打、專門壓制；編號接在 R142 的國際裝備後面）
export const UK_SNIPER = 42, UK_AT91 = 43;   // R091 狙擊手（遠射、一發打倒一個人）、反戰車小組（近距離打穿甲的空心裝藥）；eco 帶 sw 才能出
export const UK_TRUCK = 44, UK_HALFTRACK = 45;   // R092 卡車、半履帶車（載一個徒步單位或拖一門砲；沒有武裝）；eco 帶 tp 才能出
export const UK_AA = 46;   // R093 防空砲（只打飛機；eco 帶 air 才能出）
export const UK_ENGINEER = 47, UK_FLAME = 48;   // R1002 工兵（挨著建築放炸藥、剪鐵絲網）、火焰噴射器（燒得進房子和碉堡、不吃掩護）；eco 帶 sw＝2 才能出
export const UK_BARGE = 49;   // R1015 登陸駁船：只在海岸防守出現、不能生產；只走海（landing1015.ts）
export const UK_HG = 50, UK_CARRIER = 51;   // R1017 本土防衛隊、布倫機槍車：只在帶 hd 的海岸防守造得出（eco.ts）
export const UK_CREW = 52;   // R1020 乘員：棄車時從車裡爬出來的那一組（rules.parts）；不能生產（parts1020.ts）
export const UK_ZOMBIE = 11;   // R045：六隻一群，只在可選防守模式出現，不能生產

export interface UnitKind {
  name: string;
  hp: number;
  speed: number;        // 每 tick 走幾個位置單位（在路上；其他地形再乘地形倍率）
  range: number;        // 最大射程（位置單位）
  minRange: number;     // 最小射程（位置單位；直射是 0）
  reload: number;       // 裝填 tick 數
  indirect: boolean;    // 間接射擊（拋物線，不需要直線射界）
  dmgUnit: number;      // 命中單位的傷害
  dmgBld: number;       // 命中建築的傷害
  splash: number;       // 爆炸半徑（位置單位；0＝只打中一個東西）
  sight: number;        // 視野半徑（位置單位；算「有沒有友軍看得到」用）
  armor: number;        // 承受傷害的百分比（100＝全吃）
  radius: number;       // 碰撞半徑（位置單位；0＝不參與碰撞，例如步兵）（R005）
  cost: number;         // R019 生產要花多少補給
  buildTicks: number;   // R019 生產要幾步
  garrison: boolean;    // R021 能進駐房子（觀測員、步兵）
  armored: boolean;     // R021 有裝甲（坦克）：只吃穿甲率那一部分的傷害
  pierce: number;       // R021 打裝甲目標時剩幾 %（100＝全吃）
  men: number;          // R021 畫成幾個人（0＝一個模型）
  soft: number;         // R022 打非裝甲目標時剩幾 %（100＝全吃）
  setup: boolean;       // R022 要停下來（架好）才能開火（間接射擊的砲本來就是）
  sup?: number;         // R080 一次命中加多少壓制（沒有這一欄＝步槍的 SUP_SMALL；只有機槍組有）
  supArea?: number;     // R080 掃射區：落點這個半徑內的其他敵方單位各加一半（位置單位）
  openTop?: boolean;    // R044 開頂車廂（驅逐戰車）：步兵打它照「打非裝甲目標」算（只加不改：既有兵種沒有這一欄）
  team91?: number;      // R091 1＝狙擊手、2＝反戰車小組：待命時怎麼挑目標、一發打掉多少（support91.ts）
  hollow?: boolean;     // R091 空心裝藥：雖然有人數，打的是穿甲彈；打開頂車照打車算
  mgun?: boolean;       // R1017 審查：車上的是機槍（布倫機槍車）：沒有人數也打子彈（SHELL_SMALL），不是穿甲彈
  hold?: boolean;       // R091 有人數也收停火紀律（R143）
  carry?: boolean;      // R092 運輸車：能載一個徒步單位，或拖一門砲（transport92.ts）
  aa?: number;          // R093 對空射程（位置單位，只算水平距離；air93.ts）；既有兵種都沒有這一欄
  demo?: number;        // R1002 工兵：放一包炸藥要幾步（engineer1002.ts）；既有兵種都沒有這一欄
  flame?: boolean;      // R1002 火焰噴射器：燒得進目標躲著的那一棟、不吃掩護（engineer1002.ts）
}

// 數字都是暫定，玩家看得到的數字由業主定（AGENTS.md 規則 6）。
export const UNIT_KINDS: UnitKind[] = [
  { name: 'tank', hp: 100, speed: 20, range: 9 * SUB, minRange: 0, reload: 60, indirect: false, dmgUnit: 34, dmgBld: 25, splash: 0, sight: 10 * SUB, armor: 100, radius: 80, cost: 40, buildTicks: 300, garrison: false, armored: true, pierce: 100, men: 0, soft: 100, setup: false },
  { name: 'howitzer', hp: 60, speed: 10, range: 28 * SUB, minRange: 6 * SUB, reload: 140, indirect: true, dmgUnit: 70, dmgBld: 60, splash: 384, sight: 6 * SUB, armor: 100, radius: 72, cost: 50, buildTicks: 400, garrison: false, armored: false, pierce: 100, men: 0, soft: 100, setup: false },
  { name: 'observer', hp: 30, speed: 16, range: 0, minRange: 0, reload: 0, indirect: false, dmgUnit: 0, dmgBld: 0, splash: 0, sight: 14 * SUB, armor: 100, radius: 0, cost: 15, buildTicks: 120, garrison: true, armored: false, pierce: 100, men: 0, soft: 100, setup: false },
  { name: 'infantry', hp: 60, speed: 12, range: 6 * SUB, minRange: 0, reload: 24, indirect: false, dmgUnit: 12, dmgBld: 2, splash: 0, sight: 7 * SUB, armor: 100, radius: 0, cost: 25, buildTicks: 120, garrison: true, armored: false, pierce: 10, men: 6, soft: 100, setup: false },
  { name: 'atgun', hp: 50, speed: 8, range: 10 * SUB, minRange: 0, reload: 70, indirect: false, dmgUnit: 48, dmgBld: 15, splash: 0, sight: 7 * SUB, armor: 100, radius: 64, cost: 35, buildTicks: 260, garrison: false, armored: false, pierce: 100, men: 0, soft: 30, setup: true },
  { name: 'mortar', hp: 40, speed: 12, range: 12 * SUB, minRange: 2 * SUB, reload: 60, indirect: true, dmgUnit: 30, dmgBld: 12, splash: 256, sight: 6 * SUB, armor: 100, radius: 0, cost: 30, buildTicks: 200, garrison: false, armored: false, pierce: 50, men: 0, soft: 100, setup: false },
  { name: 'light', hp: 70, speed: 26, range: 8 * SUB, minRange: 0, reload: 45, indirect: false, dmgUnit: 24, dmgBld: 15, splash: 0, sight: 12 * SUB, armor: 100, radius: 72, cost: 30, buildTicks: 220, garrison: false, armored: true, pierce: 70, men: 0, soft: 100, setup: false },
  { name: 'heavy', hp: 160, speed: 13, range: 9 * SUB, minRange: 0, reload: 70, indirect: false, dmgUnit: 40, dmgBld: 30, splash: 0, sight: 9 * SUB, armor: 70, radius: 88, cost: 65, buildTicks: 480, garrison: false, armored: true, pierce: 100, men: 0, soft: 100, setup: false },
  // R044 只往後加（id 8–10）；倍數與理由見 docs/tasks/R044-更多坦克.md
  { name: 'armoredcar', hp: 55, speed: 32, range: 7 * SUB, minRange: 0, reload: 30, indirect: false, dmgUnit: 14, dmgBld: 6, splash: 0, sight: 13 * SUB, armor: 100, radius: 64, cost: 25, buildTicks: 160, garrison: false, armored: true, pierce: 35, men: 0, soft: 100, setup: false },
  { name: 'destroyer', hp: 85, speed: 17, range: 12 * SUB, minRange: 0, reload: 75, indirect: false, dmgUnit: 78, dmgBld: 18, splash: 0, sight: 12 * SUB, armor: 100, radius: 80, cost: 40, buildTicks: 360, garrison: false, armored: true, pierce: 100, men: 0, soft: 40, setup: true, openTop: true },
  { name: 'assault', hp: 130, speed: 14, range: 8 * SUB, minRange: 0, reload: 80, indirect: false, dmgUnit: 40, dmgBld: 60, splash: 0, sight: 8 * SUB, armor: 75, radius: 84, cost: 55, buildTicks: 420, garrison: false, armored: true, pierce: 75, men: 0, soft: 100, setup: false },
  { name: 'zombie', hp: 60, speed: 9, range: SUB, minRange: 0, reload: 20, indirect: false, dmgUnit: 20, dmgBld: 45, splash: 0, sight: 7 * SUB, armor: 20, radius: 0, cost: 0, buildTicks: 0, garrison: false, armored: false, pierce: 10, men: 6, soft: 100, setup: false },
];

// R140 append-only IDs: legacy saves and command logs keep their original meanings.
export const SOVIET_FIRST = 12;
export const SOVIET_KINDS = Array.from({ length: 11 }, (_, i) => SOVIET_FIRST + i);
const soviet = (base: number, changes: Partial<UnitKind>): UnitKind => ({ ...UNIT_KINDS[base], ...changes });
UNIT_KINDS.push(
  soviet(UK_LIGHT, { name: 'BT-7', hp: 60, speed: 34, range: 7 * SUB, sight: 13 * SUB, cost: 28, buildTicks: 180, pierce: 55 }),
  soviet(UK_LIGHT, { name: 'T-70', hp: 80, speed: 25, range: 7 * SUB, reload: 38, dmgUnit: 22, cost: 32, buildTicks: 220, pierce: 65 }),
  soviet(UK_TANK, { name: 'T-34/76', hp: 110, speed: 23, armor: 90, cost: 48, buildTicks: 340 }),
  soviet(UK_TANK, { name: 'T-34/85', hp: 115, speed: 21, range: 10 * SUB, reload: 68, dmgUnit: 46, armor: 90, cost: 60, buildTicks: 420 }),
  soviet(UK_HEAVY, { name: 'KV-1', hp: 185, speed: 11, reload: 80, dmgUnit: 38, armor: 65, cost: 78, buildTicks: 560 }),
  soviet(UK_HEAVY, { name: 'IS-2', hp: 175, speed: 12, range: 10 * SUB, reload: 115, dmgUnit: 82, dmgBld: 68, cost: 95, buildTicks: 680 }),
  soviet(UK_DESTROYER, { name: 'SU-76M', hp: 65, speed: 20, range: 10 * SUB, reload: 65, dmgUnit: 42, dmgBld: 36, soft: 90, cost: 38, buildTicks: 280, pierce: 80 }),
  soviet(UK_DESTROYER, { name: 'SU-85', hp: 95, speed: 19, range: 12 * SUB, reload: 72, dmgUnit: 68, cost: 55, buildTicks: 400, openTop: false }),
  soviet(UK_ASSAULT, { name: 'SU-152', hp: 145, speed: 10, range: 9 * SUB, reload: 130, dmgUnit: 70, dmgBld: 110, cost: 85, buildTicks: 620, setup: true }),
  soviet(UK_ATGUN, { name: 'ZiS-3', hp: 45, speed: 10, range: 10 * SUB, reload: 55, dmgUnit: 35, dmgBld: 24, soft: 70, pierce: 85, cost: 32, buildTicks: 230 }),
  soviet(UK_HOWITZER, { name: 'M-30', hp: 55, speed: 8, range: 24 * SUB, minRange: 5 * SUB, reload: 120, dmgUnit: 58, dmgBld: 72, splash: 352, cost: 58, buildTicks: 440 }),
);

// R142 append-only international arsenal. Optional unlock preserves existing logs.
export const AMERICAN_KINDS = [23, 24, 25, 26, 27, 28];
export const GERMAN_KINDS = [29, 30, 31, 32, 33, 34];
export const JAPANESE_KINDS = [35, 36, 37, 38, 39, 40];
export const INTERNATIONAL_KINDS = [...AMERICAN_KINDS, ...GERMAN_KINDS, ...JAPANESE_KINDS];
export const INTERNATIONAL_GUNS = [28, 34, 40];
UNIT_KINDS.push(
  soviet(UK_LIGHT, { name: 'M3 Stuart', hp: 75, speed: 29, reload: 36, dmgUnit: 22, cost: 33, buildTicks: 220 }),
  soviet(UK_TANK, { name: 'M4 Sherman', hp: 120, speed: 21, reload: 55, dmgBld: 32, cost: 52, buildTicks: 360 }),
  soviet(UK_TANK, { name: 'M4A3(76)', hp: 125, speed: 20, range: 11 * SUB, reload: 72, dmgUnit: 50, dmgBld: 23, cost: 67, buildTicks: 450 }),
  soviet(UK_DESTROYER, { name: 'M18 Hellcat', hp: 65, speed: 35, range: 12 * SUB, reload: 68, dmgUnit: 66, cost: 60, buildTicks: 390 }),
  soviet(UK_HOWITZER, { name: 'M7 Priest', hp: 85, speed: 18, range: 23 * SUB, minRange: 5 * SUB, reload: 125, dmgUnit: 60, dmgBld: 65, armored: true, openTop: true, cost: 75, buildTicks: 520 }),
  soviet(UK_ATGUN, { name: 'M1 57mm', hp: 45, speed: 10, reload: 52, dmgUnit: 39, cost: 31, buildTicks: 230 }),
  soviet(UK_LIGHT, { name: 'Panzer II', hp: 65, speed: 28, range: 7 * SUB, reload: 22, dmgUnit: 16, pierce: 45, cost: 27, buildTicks: 190 }),
  soviet(UK_TANK, { name: 'Panzer IV', hp: 110, speed: 19, range: 11 * SUB, reload: 70, dmgUnit: 48, cost: 57, buildTicks: 400 }),
  soviet(UK_TANK, { name: 'Panther', hp: 145, speed: 19, armor: 80, range: 12 * SUB, reload: 82, dmgUnit: 65, cost: 88, buildTicks: 580 }),
  soviet(UK_HEAVY, { name: 'Tiger I', hp: 195, speed: 10, armor: 65, range: 11 * SUB, reload: 100, dmgUnit: 72, cost: 110, buildTicks: 740 }),
  soviet(UK_ASSAULT, { name: 'StuG III', hp: 105, speed: 17, range: 10 * SUB, reload: 78, dmgUnit: 50, dmgBld: 52, setup: true, cost: 53, buildTicks: 390 }),
  soviet(UK_ATGUN, { name: 'PaK 40', hp: 48, speed: 7, range: 13 * SUB, reload: 82, dmgUnit: 72, cost: 48, buildTicks: 340 }),
  soviet(UK_LIGHT, { name: '九五式 Ha-Go', hp: 50, speed: 28, range: 7 * SUB, reload: 40, dmgUnit: 21, pierce: 60, cost: 23, buildTicks: 170 }),
  soviet(UK_TANK, { name: '九七式 Chi-Ha', hp: 80, speed: 22, range: 7 * SUB, reload: 50, dmgUnit: 30, dmgBld: 36, pierce: 55, cost: 34, buildTicks: 250 }),
  soviet(UK_TANK, { name: '新砲塔 Chi-Ha', hp: 85, speed: 22, range: 9 * SUB, reload: 48, dmgUnit: 31, dmgBld: 20, pierce: 90, cost: 40, buildTicks: 300 }),
  soviet(UK_TANK, { name: '一式 Chi-He', hp: 105, speed: 21, range: 9 * SUB, reload: 50, dmgUnit: 33, dmgBld: 22, cost: 46, buildTicks: 340 }),
  soviet(UK_DESTROYER, { name: '一式 Ho-Ni I', hp: 70, speed: 19, range: 11 * SUB, reload: 85, dmgUnit: 58, dmgBld: 40, soft: 65, cost: 44, buildTicks: 350 }),
  soviet(UK_ATGUN, { name: '九〇式 75mm', hp: 42, speed: 9, range: 11 * SUB, reload: 70, dmgUnit: 42, dmgBld: 35, soft: 90, cost: 35, buildTicks: 270 }),
);

// R080 機槍組（只往後加，id 41）。數字的相對關係與出處在 docs/tasks/R080-機槍組.md；都是暫定
UNIT_KINDS.push({ name: '機槍組', hp: 40, speed: 12, range: 12 * SUB, minRange: 0, reload: 12, indirect: false, dmgUnit: 6, dmgBld: 1, splash: 0, sight: 7 * SUB, armor: 100, radius: 0, cost: 30, buildTicks: 180, garrison: false, armored: false, pierce: 10, men: 3, soft: 100, setup: true, sup: 30, supArea: 384 });

// R091 狙擊手（42）、反戰車小組（43），只往後加。數字、出處與「誰剋誰」在 docs/tasks/R091-狙擊手與反戰車小組.md；都是暫定
UNIT_KINDS.push({ name: '狙擊手', hp: 20, speed: 12, range: 11 * SUB, minRange: 0, reload: 60, indirect: false, dmgUnit: 10, dmgBld: 1, splash: 0, sight: 11 * SUB, armor: 100, radius: 0, cost: 30, buildTicks: 240, garrison: true, armored: false, pierce: 10, men: 2, soft: 100, setup: true, team91: 1, hold: true },
  { name: '反戰車小組', hp: 30, speed: 12, range: 3 * SUB, minRange: 0, reload: 100, indirect: false, dmgUnit: 60, dmgBld: 20, splash: 0, sight: 7 * SUB, armor: 100, radius: 0, cost: 25, buildTicks: 200, garrison: false, armored: false, pierce: 100, men: 2, soft: 25, setup: true, team91: 2, hollow: true, hold: true });

// R092 卡車（44）、半履帶車（45），只往後加。數字與出處在 docs/tasks/R092-運輸.md；都是暫定。半履帶車照 Sd.Kfz. 251 那一級，但不開頂（擋得住子彈、擋不住砲）
UNIT_KINDS.push({ name: '卡車', hp: 40, speed: 30, range: 0, minRange: 0, reload: 0, indirect: false, dmgUnit: 0, dmgBld: 0, splash: 0, sight: 6 * SUB, armor: 100, radius: 72, cost: 20, buildTicks: 140, garrison: false, armored: false, pierce: 100, men: 0, soft: 100, setup: false, carry: true },
  { name: '半履帶車', hp: 70, speed: 22, range: 0, minRange: 0, reload: 0, indirect: false, dmgUnit: 0, dmgBld: 0, splash: 0, sight: 7 * SUB, armor: 100, radius: 76, cost: 35, buildTicks: 240, garrison: false, armored: true, pierce: 100, men: 0, soft: 100, setup: false, carry: true });
// R093 防空砲（46），只往後加。照 Bofors 40 mm 那一級：不打地面（range 0）、對空 8 格、每 10 步一發、要架好、能被卡車和半履帶車拖。數字與出處在 docs/tasks/R093-空中支援與防空.md；都是暫定
UNIT_KINDS.push({ name: '防空砲', hp: 45, speed: 7, range: 0, minRange: 0, reload: 10, indirect: false, dmgUnit: 0, dmgBld: 0, splash: 0, sight: 7 * SUB, armor: 100, radius: 64, cost: 35, buildTicks: 260, garrison: false, armored: false, pierce: 100, men: 0, soft: 100, setup: true, aa: 8 * SUB });
// R1002 工兵（47）、火焰噴射器（48），只往後加。數字、出處與「誰剋誰」在 docs/tasks/R1002-工兵與火焰噴射器.md；都是暫定
UNIT_KINDS.push({ name: '工兵', hp: 40, speed: 12, range: 5 * SUB, minRange: 0, reload: 30, indirect: false, dmgUnit: 8, dmgBld: 2, splash: 0, sight: 7 * SUB, armor: 100, radius: 0, cost: 30, buildTicks: 220, garrison: false, armored: false, pierce: 10, men: 4, soft: 100, setup: false, demo: 120 },
  { name: '火焰噴射器', hp: 20, speed: 12, range: 2 * SUB, minRange: 0, reload: 40, indirect: false, dmgUnit: 24, dmgBld: 3, splash: 0, sight: 7 * SUB, armor: 100, radius: 0, cost: 30, buildTicks: 220, garrison: false, armored: false, pierce: 15, men: 2, soft: 100, setup: false, hold: true, flame: true });
// R1015 登陸駁船（49），只往後加。照徵來的內河駁船：靠拖船拖、很慢（約每秒 0.6 格）、沒有武裝、鋼殼但不算裝甲（步槍、機槍打得動）；不能生產（cost 0）。數字暫定，卡面 docs/tasks/R1015-海岸防守.md
UNIT_KINDS.push({ name: '登陸駁船', hp: 120, speed: 8, range: 0, minRange: 0, reload: 0, indirect: false, dmgUnit: 0, dmgBld: 0, splash: 0, sight: 5 * SUB, armor: 100, radius: 80, cost: 0, buildTicks: 0, garrison: false, armored: false, pierce: 100, men: 0, soft: 100, setup: false });
// R1017 本土防衛的兵器（50、51），只往後加；只在帶 hd 的海岸防守造得出（eco.ts）。數字暫定，相對關係與出處在 docs/tasks/R1017-本土防衛的兵器.md
//   本土防衛隊：四個人、舊步槍（打得慢、射程短、沒有反戰車槍）、便宜、造得快、熟地形（看得比步兵班遠一格）；能進房子
//   布倫機槍車（履帶小車）：薄鐵板、開頂、快；一挺輕機槍打得快、每發輕
UNIT_KINDS.push({ name: '本土防衛隊', hp: 40, speed: 11, range: 5 * SUB, minRange: 0, reload: 30, indirect: false, dmgUnit: 9, dmgBld: 2, splash: 0, sight: 8 * SUB, armor: 100, radius: 0, cost: 12, buildTicks: 90, garrison: true, armored: false, pierce: 10, men: 4, soft: 100, setup: false },
  { name: '布倫機槍車', hp: 45, speed: 30, range: 7 * SUB, minRange: 0, reload: 14, indirect: false, dmgUnit: 7, dmgBld: 1, splash: 0, sight: 11 * SUB, armor: 100, radius: 60, cost: 18, buildTicks: 130, garrison: false, armored: true, pierce: 10, men: 0, soft: 100, setup: false, openTop: true, mgun: true });
// R1020 乘員（52），只往後加；只在 rules.parts 的棄車時出現、不能生產。最多五個人、每人 10 血；手槍與衝鋒槍：射程 4 格、每發輕、打不動裝甲（pierce 0）；跑得比步兵班快一點；能進房子。數字暫定，見 docs/tasks/R1020-車輛部位損傷.md
UNIT_KINDS.push({ name: '乘員', hp: 50, speed: 14, range: 4 * SUB, minRange: 0, reload: 30, indirect: false, dmgUnit: 4, dmgBld: 1, splash: 0, sight: 7 * SUB, armor: 100, radius: 0, cost: 0, buildTicks: 0, garrison: true, armored: false, pierce: 0, men: 5, soft: 100, setup: false });

export const ORD_IDLE = 0;
export const ORD_MOVE = 1;
export const ORD_ATTACK = 2;    // 攻擊一個單位
export const ORD_FIRE_AT = 3;   // 射擊一格（建築或地面）

export interface Building {
  id: number;           // 從 1 起；跟 occ 裡的值相同
  kind: number;
  x: number; z: number; // 左上角格
  w: number; d: number; // 佔地（格）
  floors: number;
  hp: number;
  maxHp: number;
  builtBy?: number;     // R006：玩家／敵方在第 0 步蓋的才有（0／1）；地圖生成的沒有這個欄位
  hqLv?: number;        // R1011：指揮部升到第幾級（1 沙包加固、2 電話交換台；只在 eco 帶 hq11 的局、只在登記的指揮部上）
  hqUp?: number;        // R1011：正在做的那一級還要幾步（做的時候這一方生產暫停）
}

export interface Ranging {
  x: number; z: number; ax: number; az: number; target: number; epoch: number; seen: number;
}

export interface Unit {
  id: number;           // 從 1 起，永不重用
  side: number;
  kind: number;
  x: number; z: number; // 位置（位置單位）
  hp: number;
  alive: boolean;
  order: number;
  target: number;       // ORD_ATTACK 的單位 id；沒有是 0
  tx: number; tz: number; // ORD_MOVE／ORD_FIRE_AT 的目標格
  path: number[];       // 路徑（格索引），從下一格到終點
  pathIdx: number;
  cooldown: number;
  ranging?: Ranging; // optional so earlier saved worlds can still advance
  hullX?: number; hullZ?: number; // R104 車體整數方向；舊世界缺欄位時保留原傷害
  holdFire?: 1; // R143 player vehicle/artillery fire discipline; absence preserves old worlds
  fireAmmo?: number;    // R107：只有明確煙幕任務才保存；舊世界沒有此欄位
  sup?: number;         // R052 壓制值 1–100（rules.morale 開著、被打過才有；0 就沒有這一欄）
  rout?: 1;             // R052 潰退中：照自己的路往後退，不收指令
  pl?: number;          // R095 排號（同一排的三班都是第一班的 id；只有 eco.pla 的局、只有步兵班）
  ride?: number;        // R092 坐在哪一台車上（車的 id；看不見、打不到、不開火、不看）
  pd?: number;          // R1020 壞了的部位（位元：1 履帶、2 主砲、4 引擎；rules.parts 開著、被打壞過才有）
  fl?: number;          // R1026 夜戰：開火的砲口火光亮到哪一步（rules.night 開著、剛開過火才有；night1026.ts）
  fix?: number;         // R1020 履帶還要幾步修好（履帶斷著才有）
  towBy?: number;       // R092 被哪一台車拖著（車的 id；跟車在同一點、不開火）
  aimX: number; aimZ: number; // 最後一次開火的方向（位置單位的向量；渲染轉砲塔用）
}

// R052 壓制值的三個門檻（暫定）與狀態：0 正常、1 受壓、2 釘住、3 潰退。規則與數字在 morale.ts；放這裡是因為畫面與介面也要讀
export const SUP_SHAKEN = 30, SUP_PINNED = 60, SUP_BROKEN = 90;
export const MORALE_OK = 0, MORALE_SHAKEN = 1, MORALE_PINNED = 2, MORALE_BROKEN = 3;
export const moraleState = (u: Unit): number => { const s = u.sup ?? 0; return s >= SUP_BROKEN ? MORALE_BROKEN : s >= SUP_PINNED ? MORALE_PINNED : s >= SUP_SHAKEN ? MORALE_SHAKEN : MORALE_OK; };

export const SHELL_AP = 0;      // 穿甲彈（直射）
export const SHELL_HE = 1;      // 高爆彈（榴彈砲）
export const SHELL_SMALL = 2;   // R021 步槍子彈（只打一個目標、幾乎不傷房子）
export const SHELL_SMOKE = 3;   // R107 煙幕彈：只遮視線，不傷害或挖坑
export const SHELL_MELEE = 4;   // R045 近身：當步結算，沒有飛行或曳光

export interface Shell {
  id: number;
  side: number;
  kind: number;
  shooter: number;
  sx: number; sz: number;   // 起點
  ex: number; ez: number;   // 落點
  t: number; T: number;     // 已飛 tick／總飛行 tick
  target: number;           // 穿甲彈瞄準的單位 id（0＝沒有）
  rangingEpoch?: number; // identifies the exact stationary firing solution
  he?: number;              // R1021 直射的高爆彈：口徑的級（he1021.ts；只在 rules.he 開著、kind 是 SHELL_HE）
  fl?: number;              // R1026 照明彈（煙幕彈那一類、不傷人；只在 rules.night 開著、射手是榴彈砲或迫擊砲）
  hitBld: number;           // 穿甲彈會打中的建築 id（0＝沒有）
}

// 給渲染看的事件：每一步開頭清空，不進雜湊
export type SimEvent =
  | { e: 'fire'; unit: number; x: number; z: number }
  | { e: 'impact'; kind: number; x: number; z: number; bld: number; r?: number; bounce?: 1; side?: number }   // R022 r：爆炸半徑（只有迫擊砲這種小號的才帶；畫面用）
  | { e: 'point'; i: number; side: number }   // R1022 奪點戰：第 i 個據點被 side 佔下
  | { e: 'deliver'; unit: number }   // R1024 護送：這台卡車送到了
  | { e: 'kill'; unit: number }
  | { e: 'stage'; bld: number; stage: number }
  | { e: 'build'; bld: number }
  | { e: 'trench' }
  | { e: 'wire' }   // R121 鐵絲網；R1007 沙包也借它（畫面只重建城鎮網格）：以後讓聲音聽 wire 的話，堆沙包也會響
  | { e: 'spawn'; unit: number; x: number; z: number } // R045：新群的畫面從實際出生位置開始
  | { e: 'hq11'; bld: number }   // R1011：指揮部升好一級（畫面重建城鎮網格）
  | { e: 'bridge'; span: number }                      // R1010：那一座橋斷了或修好了（畫面重建城鎮網格、小地圖重畫）
  | { e: 'morale'; unit: number; state: number }        // R052：壓制狀態變了（0 正常、1 受壓、2 釘住、3 潰退）
  | { e: 'part'; unit: number; part: number }           // R1020：那一台車壞了一個部位（1 履帶、2 主砲、4 引擎）
  | { e: 'bail'; unit: number; crew: number }           // R1020：那一台車的乘員棄車（crew＝新那一組乘員的 id；同一步先有那台車的 kill）
  | { e: 'home'; unit: number };                       // R1020：那一組乘員走回指揮部歸建（離開戰場、不算倒下）

// R018 電腦對手的記憶：只有開了電腦的那一方才有（沒有電腦的世界雜湊不變）
// R019 補給與生產：只有送過 eco 指令的世界才有（沒有的世界雜湊不變）
export interface EcoState { supply: number[]; hq: number[]; queue: number[][]; prog: number[]; inf?: number; guns?: number; tanks?: number; armor2?: number; soviet?: number; international?: number; pop?: number; end?: number; mg?: number; pla?: number; sw?: number; tp?: number; air?: number; tech?: number; hq11?: number; bag?: number }   // R1011 hq11＝指揮部升級；R1007 bag＝沙包（要跟 tech 一起）；R093 air＝空中支援與防空；R091 sw＝步兵支援（狙擊手、反戰車小組）；R044 armor2；R095 pla＝步兵排：可出裝甲車、驅逐戰車、突擊砲；R043 pop：大地圖的人口上限（沒有＝16）
export interface EcoState { mine?: number }   // R1009 mine＝1：地雷與排雷（要 sw＝2；同名 interface 合併，上一行不動）
export interface Mine1009 { side: number; kind: number; x: number; z: number; left: number; seen: number }   // R1009 一格雷：kind 1 反戰車、2 反人員；left 0＝布好了；seen 1＝對方知道（mines1009.ts）

export interface AiState { side: number; level: number; next: number; ox: number; oz: number; seen: number; wp: number; armor?: number; v?: 2 | 3; four?: 1; five?: 1; air?: number; gather?: number; go?: number; size?: number }   // R057 v＝2：第二版（ai2.ts）；gather＝在基地集結從哪一步開始、go＝上一波哪一步出發、size＝那一波幾台   // R044 armor：最後一次看到敵方裝甲的步數（只有 eco 帶 armor2 才記）

export interface SmokeCloud { id: number; side: number; x: number; z: number; born: number; expires: number }

// R115：只保存量化聲源；side 是收到情報的一方，cell 是粗區內 4×4 個 2×2 子區的索引。
export interface CounterbatteryReport { side: number; zone: number; cell: number; shots: number; last: number }

export interface TrenchSegment { side: number; kind: number; x: number; z: number; rot: number }
// R1010 一座橋：cells＝格索引（由小到大）；state 0 原橋、1 斷、2 木橋；hp＝還剩多少（斷了是 0）；left＝斷橋還差多少工作量（0＝還沒人付錢開工）
export interface Span1010 { cells: number[]; state: number; hp: number; left: number }

export interface World extends RngState {
  bridgehead?: Bridgehead;
  points?: Points22;   // R1022 奪點戰（points 指令才有）
  convoy?: Convoy24;   // R1024 護送（convoy 指令才有）
  rival?: Convoy24;   // R1036 搶運：敵方的車隊（haul 指令才有；那一局的 w.convoy 是我方的）
  assault?: Assault30;   // R1030 攻堅（assault 指令才有）
  raid?: Raid32;   // R1032 突襲（raid 指令才有）
  seed: number;
  tick: number;
  n: number;
  ter: Uint8Array;
  occ: Int32Array;        // 每格的建築 id（0＝空）
  crater: Uint8Array;     // 每格的彈坑深度 0–3
  blds: Building[];
  units: Unit[];
  shells: Shell[];
  nextShell: number;
  winner: number;         // -1＝還在打；0／1＝勝方；2＝同歸於盡
  events: SimEvent[];
  ai?: AiState[];         // R018：哪一方由電腦指揮（ai 指令設定）
  eco?: EcoState;         // R019：補給、指揮部、生產佇列
  vegetation?: { version: number; cells: Uint8Array }; // R116：明確啟用才保存，0 空／1 樹籬／2 小樹林
  wires?: { version: 1; segments: Building[] }; // R121：沿用耐久資料，不佔blds/occ、不冒充房屋
  trenches?: { version: 1; segments: TrenchSegment[] }; // R118：只有成功布陣才保存
  sym?: 1;               // R084 左右對稱：新開的局的 map 指令帶 sym＝1 才有（編隊、指揮部、出生格、集結點、尋路平手時左上那一方照鏡像做）
  more?: 1;              // R087 更多房屋：新開的局的 map 指令帶 more＝1 才有（第 0 步套完地圖之後多放幾棟房子，見 moreHouses.ts）
  height?: Uint8Array;    // R055 每格的高度（0–3 階）；只有帶高度的地圖（丘陵）才有，規則在 terrain.ts
  map?: number;           // R026：套過哪一張手排地圖（map 指令；沒有＝亂數村莊）
  rules?: { force?: number; income?: number; ap?: number; morale?: number; parts?: number; he?: number; night?: number; weather?: number };   // R046 遭遇戰設定（rules 指令；只存不是標準值的欄位，全是標準就沒有這一欄）
  smoke?: { windX: number; windZ: number; clouds: SmokeCloud[] }; // R107 首次落地才初始化，風向整局保留
  flares?: Flare26[];   // R1026 夜戰：還亮著的照明彈（第一發落地才有）
  counterbattery?: CounterbatteryReport[]; // R115 首次真實間接開火才初始化，舊世界可缺省
  sandbox?: { version: 1; running: boolean; frame: number }; // R128：frame 是指令步序，tick 仍只計戰鬥時間
  zombies?: { version: 1; wave: number; next: number; pending: number; spawned: number; killed: number; lost: number };
  bags?: { version: 1; segments: (Building & { left: number })[] };   // R1007 沙包（1×1；left＝還差多少工作量，0＝蓋好）；第一次堆才建，打散的留在清單裡等重用（sandbag1007.ts）
  tech?: { version: 1; sites: { id: number; left: number }[] };   // R050 還在蓋的工地（建築編號、還差多少工作量）；第一次蓋才建（tech50.ts）
  br?: { version: 1; wet: Uint8Array; spans: Span1010[] };   // R1010 炸橋與修橋：只有 eco 帶 br 的萊伊、海斯才有（wet＝河道遮罩 n×n，1＝河道含橋下；bridge1010.ts）
  sky?: { version: 1; next: number; ready: number[]; planes: Plane93[] };   // R093 第一次叫飛機才建，之後不刪；ready 照 side*2+kind-1 排（air93.ts）
  mines?: { version: 1; cells: Mine1009[] };   // R1009 第一次布雷才建，之後不刪；順序就是觸雷、雜湊的順序（mines1009.ts）
  landing?: Landing15;   // R1015 海岸防守：新開的局帶 landing 指令才有（landing1015.ts）
}

// R093 一架飛機（不是單位）：kind 1 俯衝轟炸、2 偵察；t 從 −延遲 數起，位置照 air93.ts 的 place93 算
export interface Plane93 { id: number; side: number; kind: number; x: number; z: number; sx: number; sz: number; tx: number; tz: number; t: number; T: number; hp: number }

// 舊守衛專用（32×32）：src/ 不再用，改用下面看世界的 cellIdx／inGrid／gridLimit（R042，tests/map-size.mjs 掃描）
export const idx = (x: number, z: number) => z * N + x;
export const inMap = (x: number, z: number) => x >= 0 && z >= 0 && x < N && z < N;
// R042 地圖大小是世界自己的欄位 w.n：格索引、在不在圖內、位置座標的上限
export const cellIdx = (w: World, x: number, z: number) => z * w.n + x;
export const inGrid = (w: World, x: number, z: number) => x >= 0 && z >= 0 && x < w.n && z < w.n;
export const gridLimit = (w: World) => w.n * SUB - 1;
export const cellOf = (p: number) => Math.floor(p / SUB);
export const center = (c: number) => c * SUB + HALF;

// 損壞三段：門檻沿用 3D-lab 三百年示範（src/render/scene.ts:216-217：dmg≥0.3 沒屋頂、dmg≥1 瓦礫），改成整數比較
export const STAGE_INTACT = 0;
export const STAGE_ROOFLESS = 1;
export const STAGE_RUBBLE = 2;
export function stageOf(b: Building): number {
  if (b.hp <= 0) return STAGE_RUBBLE;
  if (b.hp * 10 <= b.maxHp * 7) return STAGE_ROOFLESS;
  return STAGE_INTACT;
}

export function bldAt(w: World, x: number, z: number): Building | null {
  if (!inGrid(w, x, z)) return null;
  const id = w.occ[cellIdx(w, x, z)];
  return id ? w.blds[id - 1] : null;
}

// 擋路、擋射線：還沒倒成瓦礫的建築
export function blocks(w: World, x: number, z: number): boolean {
  const b = bldAt(w, x, z);
  return !!b && b.hp > 0;
}

// R121：障礙通行和射線分開；舊世界沒有wires時不改行為。
export const onFoot = (kind: number): boolean => kind === UK_OBSERVER || kind === UK_INFANTRY || kind === UK_MORTAR || kind === UK_ZOMBIE || kind === UK_HG;   // R1017 本土防衛隊同步兵班
export function wireAt(w: World, x: number, z: number): Building | null {
  if (!Number.isInteger(x) || !Number.isInteger(z) || !inGrid(w, x, z)) return null;
  return w.wires?.segments.find(s => x >= s.x && z >= s.z && x < s.x + s.w && z < s.z + s.d) ?? null;
}
// R081：機槍組第二版（eco 的 mg ≥ 2）
export const mgSecond = (w: World): boolean => (w.eco?.mg ?? 0) >= 2;
export function wireBlocks(w: World, x: number, z: number, kind: number): boolean {
  if (w.landing && sea15(w, x, z) !== (kind === UK_BARGE)) return true;   // R1015：陸上的走不進海、駁船上不了岸
  if (w.br && (UNIT_KINDS[kind]?.radius ?? 0) > 0 && waterAt(w, x, z)) return true;   // R1010：帶 br 的局，車和砲過不了河（徒步照舊涉水）
  if (kind === UK_MG && mgSecond(w)) return (wireAt(w, x, z)?.hp ?? 0) > 0;   // R081：第二版的機槍組也是徒步，鐵絲網擋得住（下一行原樣不動，有守衛錨著）
  if ((kind === UK_SNIPER || kind === UK_AT91) && (w.eco?.sw ?? 0) >= 1) return (wireAt(w, x, z)?.hp ?? 0) > 0;   // R091：兩種都是徒步
  if ((kind === UK_ENGINEER || kind === UK_FLAME) && (w.eco?.sw ?? 0) >= 2) return (wireAt(w, x, z)?.hp ?? 0) > 0;   // R1002：兩種都是徒步
  return onFoot(kind) && (wireAt(w, x, z)?.hp ?? 0) > 0;
}

// R1015 海：帶 landing 的世界裡 x＋z 小於 SEA15 的格子（海斯左上角的三角形）；格座標的純函式，不改 w.ter。陸上的走不進去、駁船只走這裡（wireBlocks）
export const SEA15 = 24;
export const sea15 = (w: World, x: number, z: number): boolean => !!w.landing && Number.isInteger(x) && Number.isInteger(z) && inGrid(w, x, z) && x + z < SEA15;

// R1010 水格：河道遮罩是 1、而且 w.ter 是泥（完好的橋、木橋是路；斷橋是泥）。沒有 w.br 的世界永遠是 false
export const waterAt = (w: World, x: number, z: number): boolean => !!w.br && Number.isInteger(x) && Number.isInteger(z) && inGrid(w, x, z) && w.br.wet[z * w.n + x] === 1 && w.ter[z * w.n + x] === TER_MUD;

// R056 雨（rules.weather＝2）：路與瓦礫以外的地面（草地、田、泥灘、路外的彈坑）速度倍率再乘這麼多（%）。放在這裡：speedPct 在這個檔，weather056.ts 轉出
export const RAIN_MUD56 = 75;
// R1029 陣雨（rules.weather＝4）：開局 6 分鐘是雨（RAIN_HOLD29 步），停了以後路外的泥到第 MUD_END29 步（再 4 分鐘）才乾。放在這裡：speedPct 要用，weather1029.ts 轉出
export const RAIN_HOLD29 = 6 * 60 * TICK_HZ, MUD_END29 = 10 * 60 * TICK_HZ;
// R1035 天候多變（rules.weather＝6）：每 CYCLE35 步（20 分鐘）一輪；一輪裡第 RAIN_FROM35 步（4 分鐘）開始下雨，路外的泥到第 MUD_TO35 步（13 分鐘：雨停後 4 分鐘）才乾。放在這裡：speedPct 要用，weather1035.ts 轉出
export const CYCLE35 = 20 * 60 * TICK_HZ, RAIN_FROM35 = 4 * 60 * TICK_HZ, MUD_TO35 = 13 * 60 * TICK_HZ;
export const mud35 = (tick: number): boolean => { const c = tick % CYCLE35; return c >= RAIN_FROM35 && c < MUD_TO35; };

// 地形速度倍率（百分比）：路最快，瓦礫、彈坑最慢
export function speedPct(w: World, x: number, z: number): number {
  const i = cellIdx(w, x, z);
  let p = w.ter[i] === TER_ROAD ? 100 : w.ter[i] === TER_FIELD ? 70 : w.ter[i] === TER_MUD ? 40 : 85;
  if (w.occ[i]) p = 45;                      // 走得進來的建築格一定是瓦礫
  if (w.crater[i]) p = Math.min(p, 75 - w.crater[i] * 10);
  if (w.rules?.weather === 2 && w.ter[i] !== TER_ROAD && !w.occ[i]) p = Math.floor((p * RAIN_MUD56) / 100);   // R056 雨：路外踩成泥
  if (w.rules?.weather === 4 && w.tick < MUD_END29 && w.ter[i] !== TER_ROAD && !w.occ[i]) p = Math.floor((p * RAIN_MUD56) / 100);   // R1029 陣雨：雨停了路外還是泥，乾了才照舊
  if (w.rules?.weather === 6 && mud35(w.tick) && w.ter[i] !== TER_ROAD && !w.occ[i]) p = Math.floor((p * RAIN_MUD56) / 100);   // R1035 多變：每一輪的雨與雨停後那 4 分鐘路外是泥
  return p;
}

export function bldMaxHp(kind: number, w: number, d: number, floors: number): number {
  if (kind === BK_WIRE) return 60;
  if (kind === BK_HQ) return 1200;
  if (kind === BK_BARRACKS) return 500;   // R050
  if (kind === BK_DEPOT) return 600;
  if (kind === BK_SUPPLY) return 400;
  if (kind === BK_PILLBOX) return 400;
  if (kind === BK_WALL_BRICK) return 130;
  if (kind === BK_WALL_STONE) return 220;
  if (kind === BK_WALL_CONCRETE) return 360;
  const material = bldMaterial(kind);
  const base = material === BM_WOOD ? 30 : material === BM_STONE ? 120 : 50;
  const perCell = material === BM_WOOD ? 30 : material === BM_STONE ? 50 : 40;
  return base + perCell * floors * w * d;
}

// ---- 地圖：程序生成的二戰村莊街區 ----
// 十字路口在中間，一條小路往東北；房子沿路排、教堂靠路口；兩方出生角落留空。
export function createWorld(seed: number): World {
  const w: World = {
    seed: seed >>> 0, tick: 0, rng: seed >>> 0, n: N,
    ter: new Uint8Array(N * N), occ: new Int32Array(N * N), crater: new Uint8Array(N * N),
    blds: [], units: [], shells: [], nextShell: 1, winner: -1, events: [],
  };
  nextU32(w);   // 讓種子 0 也有像樣的開頭
  const n = w.n;   // 這支產生器只產 32×32 的村莊；預設大小只寫在上面那兩行

  // 道路：東西向大路（z=15,16）、南北向大路（x=15,16）、斜向小路
  const roadZ = 14 + randInt(w, 3), roadX = 14 + randInt(w, 3);
  for (let i = 0; i < n; i++) {
    w.ter[cellIdx(w, i, roadZ)] = TER_ROAD; w.ter[cellIdx(w, i, roadZ + 1)] = TER_ROAD;
    w.ter[cellIdx(w, roadX, i)] = TER_ROAD; w.ter[cellIdx(w, roadX + 1, i)] = TER_ROAD;
  }
  for (let x = roadX + 2, z = roadZ - 1; x < n && z >= 0; x += 1, z -= 1) {   // 小路：往右上斜出去
    w.ter[cellIdx(w, x, z)] = TER_ROAD;
    if (x + 1 < n) w.ter[cellIdx(w, x + 1, z)] = TER_ROAD;
  }
  // 農田：左下、右上兩塊
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const i = cellIdx(w, x, z);
    if (w.ter[i] !== TER_GRASS) continue;
    if ((x < 9 && z > 19 && z < 26) || (x > 22 && z > 8 && z < 13)) w.ter[i] = TER_FIELD;
  }

  const reserved = (x: number, z: number) => (x >= 22 && z >= 22) || (x <= 9 && z <= 9);   // 出生角落
  const free = (x: number, z: number, bw: number, bd: number) => {
    for (let dz = -1; dz <= bd; dz++) for (let dx = -1; dx <= bw; dx++) {
      const cx = x + dx, cz = z + dz, inner = dx >= 0 && dz >= 0 && dx < bw && dz < bd;
      if (!inGrid(w, cx, cz)) { if (inner) return false; continue; }
      if (inner && (w.ter[cellIdx(w, cx, cz)] === TER_ROAD || reserved(cx, cz))) return false;
      if (w.occ[cellIdx(w, cx, cz)]) return false;     // 建築之間至少隔一格（巷子）
    }
    return true;
  };
  const place = (kind: number, x: number, z: number, bw: number, bd: number, floors: number) => {
    const id = w.blds.length + 1, maxHp = bldMaxHp(kind, bw, bd, floors);
    w.blds.push({ id, kind, x, z, w: bw, d: bd, floors, hp: maxHp, maxHp });
    for (let dz = 0; dz < bd; dz++) for (let dx = 0; dx < bw; dx++) w.occ[cellIdx(w, x + dx, z + dz)] = id;
  };

  // 教堂：路口西北角
  if (free(roadX - 4, roadZ - 4, 3, 3)) place(BK_CHURCH, roadX - 4, roadZ - 4, 3, 3, 2);
  // 沿路的房子：從路邊往外一格開始試
  const tries: [number, number][] = [];
  for (let i = 1; i < n - 1; i++) {
    tries.push([i, roadZ - 2], [i, roadZ + 2], [roadX - 2, i], [roadX + 2, i]);
  }
  for (const [x, z] of tries) {
    if (randInt(w, 100) < 35) continue;
    const r = randInt(w, 10);
    const kind = r < 4 ? BK_HOUSE : r < 7 ? BK_COTTAGE : r < 9 ? BK_SHOP : BK_BARN;
    const bw = kind === BK_BARN ? 2 : 1 + randInt(w, 2), bd = kind === BK_BARN ? 2 : 1 + randInt(w, 2);
    const ox = x < roadX ? x - bw + 1 : x, oz = z < roadZ ? z - bd + 1 : z;    // 往遠離路的方向長
    const floors = kind === BK_COTTAGE || kind === BK_BARN ? 1 : 1 + randInt(w, 2);
    if (free(ox, oz, bw, bd)) place(kind, ox, oz, bw, bd, floors);
  }
  // 零散農舍
  for (let k = 0; k < 6; k++) {
    const x = 2 + randInt(w, n - 4), z = 2 + randInt(w, n - 4);
    if (free(x, z, 2, 2)) place(k % 2 ? BK_BARN : BK_COTTAGE, x, z, 2, 2, 1);
  }

  // 兵力：玩家在右下角（靠鏡頭），敵人在左上角
  const spawn = (side: number, kind: number, cx: number, cz: number) => {
    const k = UNIT_KINDS[kind];
    w.units.push({ id: w.units.length + 1, side, kind, x: center(cx), z: center(cz), hp: k.hp, alive: true, order: ORD_IDLE, target: 0, tx: 0, tz: 0, path: [], pathIdx: 0, cooldown: 0, aimX: side === SIDE_PLAYER ? -SUB : SUB, aimZ: side === SIDE_PLAYER ? -SUB : SUB, ...(k.armored ? { hullX: side === SIDE_PLAYER ? -SUB : SUB, hullZ: side === SIDE_PLAYER ? -SUB : SUB } : {}) });
  };
  spawn(SIDE_PLAYER, UK_TANK, 24, 26); spawn(SIDE_PLAYER, UK_TANK, 26, 24); spawn(SIDE_PLAYER, UK_TANK, 26, 27);
  spawn(SIDE_PLAYER, UK_HOWITZER, 29, 29);
  spawn(SIDE_ENEMY, UK_TANK, 7, 5); spawn(SIDE_ENEMY, UK_TANK, 5, 7); spawn(SIDE_ENEMY, UK_TANK, 5, 4);
  spawn(SIDE_ENEMY, UK_HOWITZER, 2, 2);
  // Append only: original command IDs 1–8 remain stable.
  spawn(SIDE_PLAYER, UK_OBSERVER, 24, 24);
  spawn(SIDE_ENEMY, UK_OBSERVER, 7, 7);
  return w;
}

// 世界雜湊：所有跨 tick 的狀態都要折進來（events 只給渲染看，不算）
export function hashWorld(w: World): string {
  const f = new Fnv();
  if (w.sandbox) f.int(0x5342).int(w.sandbox.version).int(w.sandbox.running ? 1 : 0).int(w.sandbox.frame);
  if (w.zombies) { const z = w.zombies; f.int(0x5a4d).int(z.version).int(z.wave).int(z.next).int(z.pending).int(z.spawned).int(z.killed).int(z.lost); }
  f.int(w.seed).int(w.tick).int(w.rng).int(w.nextShell).int(w.winner);
  for (let i = 0; i < w.ter.length; i++) f.int(w.ter[i] | (w.crater[i] << 8)).int(w.occ[i]);
  f.int(w.blds.length);
  for (const b of w.blds) {
    f.int(b.id).int(b.kind).int(b.x).int(b.z).int(b.w).int(b.d).int(b.floors).int(b.hp).int(b.maxHp);
    if (b.builtBy !== undefined) f.int(b.builtBy);   // R006：只有布陣蓋的才折，沒布陣的世界雜湊不變
    if (b.hqLv !== undefined || b.hqUp !== undefined) f.int(0x4855).int(b.hqLv ?? 0).int(b.hqUp ?? 0);   // R1011：只在有時折
  }
  f.int(w.units.length);
  for (const u of w.units) {
    f.int(u.id).int(u.side).int(u.kind).int(u.x).int(u.z).int(u.hp).int(u.alive ? 1 : 0).int(u.order).int(u.target)
      .int(u.tx).int(u.tz).int(u.pathIdx).int(u.cooldown).int(u.aimX).int(u.aimZ).int(u.path.length);
    for (const c of u.path) f.int(c);
    if (u.hullX !== undefined && u.hullZ !== undefined) f.int(0x4134).int(u.hullX).int(u.hullZ);
    const r = u.ranging;
    f.int(r ? 1 : 0);
    if (r) f.int(r.x).int(r.z).int(r.ax).int(r.az).int(r.target).int(r.epoch).int(r.seen);
    if (u.holdFire === 1) f.int(0x4846).int(1);
    if (u.fireAmmo !== undefined) f.int(0x5341).int(u.fireAmmo);
    if (u.sup) f.int(0x5355).int(u.sup);          // R052：只在有時折
    if (u.rout === 1) f.int(0x524f).int(1);
    if (u.pl) f.int(0x504c).int(u.pl);           // R095：只在有時折
    if (u.ride) f.int(0x5244).int(u.ride); if (u.towBy) f.int(0x5457).int(u.towBy);   // R092：只在有時折
    if (u.pd) f.int(0x5044).int(u.pd).int(u.fix ?? 0);   // R1020：只在有時折
    if (u.fl) f.int(0x464c).int(u.fl);   // R1026：只在有時折
  }
  if (w.vegetation) {
    f.int(0x5647).int(w.vegetation.version).int(w.vegetation.cells.length);
    for (const c of w.vegetation.cells) f.int(c);
  }
  if (w.height) { f.int(0x4854).int(w.height.length); for (const h of w.height) f.int(h); }   // R055：有高度表才折
  if (w.trenches) {
    f.int(0x5452).int(w.trenches.version).int(w.trenches.segments.length);
    for (const s of w.trenches.segments) f.int(s.side).int(s.kind).int(s.x).int(s.z).int(s.rot);
  }
  if (w.wires) {
    f.int(0x5731).int(w.wires.version).int(w.wires.segments.length);
    for (const s of w.wires.segments) f.int(s.id).int(s.kind).int(s.x).int(s.z).int(s.w).int(s.d).int(s.floors).int(s.hp).int(s.maxHp).int(s.builtBy ?? -1);
  }
  if (w.bridgehead) {
    const p = w.bridgehead;
    f.int(0x42313439).int(p.owner).int(p.claimant).int(p.progress).int(p.supplyTicks);
  }
  if (w.points) {   // R1022 只在有時折
    const s = w.points;
    f.int(0x50543232).int(s.score[0]).int(s.score[1]).int(s.clock).int(s.caps[0]).int(s.caps[1]);
    for (const p of s.pts) f.int(p.x).int(p.z).int(p.owner).int(p.claimant).int(p.progress).int(p.supplyTicks);
  }
  if (w.convoy) {   // R1024 只在有時折
    const s = w.convoy;
    f.int(0x43563234).int(s.next).int(s.delivered).int(s.lost).int(s.goal[0]).int(s.goal[1]).int(s.gates[0][0]).int(s.gates[0][1]).int(s.gates[1][0]).int(s.gates[1][1]).int(s.trucks.length);
    for (const t of s.trucks) f.int(t.id).int(t.gate).int(t.st);
    if (s.ambush) f.int(0x414d4253).int(s.ambush);   // R1034 伏擊：只在有時折
  }
  if (w.rival) {   // R1036 搶運：敵方的車隊，只在有時折
    const r = w.rival;
    f.int(0x48554c36).int(r.next).int(r.delivered).int(r.lost).int(r.goal[0]).int(r.goal[1]).int(r.gates[0][0]).int(r.gates[0][1]).int(r.gates[1][0]).int(r.gates[1][1]).int(r.trucks.length);
    for (const t of r.trucks) f.int(t.id).int(t.gate).int(t.st);
  }
  if (w.assault) {   // R1030 只在有時折
    const s = w.assault;
    f.int(0x41533330).int(s.until).int(s.mines).int(s.guards.length);
    for (const g of s.guards) f.int(g.id).int(g.x).int(g.z);
    if (s.hold) f.int(0x484f4c44).int(s.hold);   // R1031 堅守：只在有時折
  }
  if (w.raid) {   // R1032 只在有時折
    const s = w.raid;
    f.int(0x52414944).int(s.until).int(s.team.length).int(s.guns.length).int(s.guards.length);
    for (const p of [...s.team, ...s.guns]) f.int(p.id).int(p.x).int(p.z);
    for (const g of s.guards) f.int(g.id).int(g.x).int(g.z).int(g.gun);
    if (s.watch) {   // R1033 警報：只在有時折
      const v = s.watch;
      f.int(0x57415443).int(v.at).int(v.ax).int(v.az).int(v.patrols.length).int(v.help.length);
      for (const p of v.patrols) f.int(p.id).int(p.x).int(p.z).int(p.a[0]).int(p.a[1]).int(p.b[0]).int(p.b[1]);
      for (const p of v.help) f.int(p.id).int(p.x).int(p.z);
    }
  }
  if (w.map) f.int(0x4d50).int(w.map);   // R026 只在有時折
  if (w.sym) f.int(0x5359).int(w.sym);   // R084 只在有時折
  if (w.more) f.int(0x4d48).int(w.more);   // R087 只在有時折
  if (w.rules) { f.int(0x5255); if (w.rules.force) f.int(0x5246).int(w.rules.force); if (w.rules.income) f.int(0x5249).int(w.rules.income); if (w.rules.ap) f.int(0x5241).int(w.rules.ap); if (w.rules.morale) f.int(0x524d).int(w.rules.morale); if (w.rules.parts) f.int(0x5250).int(w.rules.parts); if (w.rules.he) f.int(0x4845).int(w.rules.he); }   // R046：只在有時折，各欄位各自帶標記（之後加欄位不動舊雜湊）
  if (w.rules?.night) f.int(0x4e54).int(w.rules.night);   // R1026 夜戰：只在有時折
  if (w.rules?.weather) f.int(0x5758).int(w.rules.weather);   // R056 天候：只在有時折
  if (w.eco) { const e = w.eco; for (let s = 0; s < 2; s++) { f.int(e.supply[s]).int(e.hq[s]).int(e.prog[s]).int(e.queue[s].length); for (const k of e.queue[s]) f.int(k); } if (e.inf) f.int(e.inf); if (e.guns) f.int(0x4755).int(e.guns); if (e.tanks) f.int(0x544b).int(e.tanks); if (e.armor2) f.int(0x4132).int(e.armor2); if (e.soviet) f.int(0x5356).int(e.soviet); if (e.international) f.int(0x494e).int(e.international); if (e.pop) f.int(0x504f).int(e.pop); if (e.end) f.int(0x454e).int(e.end); if (e.mg) f.int(0x4d47).int(e.mg); if (e.pla) f.int(0x5041).int(e.pla); if (e.sw) f.int(0x5357).int(e.sw); if (e.tp) f.int(0x5450).int(e.tp); if (e.air) f.int(0x4152).int(e.air); if (e.tech) f.int(0x5445).int(e.tech); if (e.hq11) f.int(0x4851).int(e.hq11); if (e.bag) f.int(0x4247).int(e.bag); }   // R019（R021 步兵旗、R022 砲旗只在有時折；砲旗前面加標記，跟步兵旗分得開）
  if (w.ai) for (const a of w.ai) { f.int(a.side).int(a.level).int(a.next).int(a.ox).int(a.oz).int(a.seen).int(a.wp); if (a.armor !== undefined) f.int(0x4153).int(a.armor); if (a.v) f.int(0x4156).int(a.v); if (a.four) f.int(0x4146).int(a.four); if (a.five) f.int(0x4135).int(a.five); if (a.air !== undefined) f.int(0x4161).int(a.air); if (a.gather !== undefined) f.int(0x4147).int(a.gather); if (a.go !== undefined) f.int(0x4157).int(a.go); if (a.size !== undefined) f.int(0x415a).int(a.size); }   // R018：只有開了電腦才折（R044 裝甲記憶只在有時折）
  f.int(w.shells.length);
  for (const s of w.shells) { f.int(s.id).int(s.side).int(s.kind).int(s.shooter).int(s.sx).int(s.sz).int(s.ex).int(s.ez).int(s.t).int(s.T).int(s.target).int(s.hitBld).int(s.rangingEpoch ?? 0); if (s.he) f.int(0x6865).int(s.he); }   // R1021：沒有 he 的砲彈照舊
  for (const s of w.shells) if (s.fl) f.int(0x4652).int(s.id);   // R1026 照明彈：只在有時折
  if (w.smoke) {
    f.int(0x534d).int(w.smoke.windX).int(w.smoke.windZ).int(w.smoke.clouds.length);
    for (const c of w.smoke.clouds) f.int(c.id).int(c.side).int(c.x).int(c.z).int(c.born).int(c.expires);
  }
  if (w.flares) { f.int(0x464c52).int(w.flares.length); for (const l of w.flares) f.int(l.id).int(l.side).int(l.x).int(l.z).int(l.until); }   // R1026：第一發落地才有
  if (w.counterbattery?.length) {
    f.int(0x4342).int(w.counterbattery.length);
    for (const r of w.counterbattery) f.int(r.side).int(r.zone).int(r.cell).int(r.shots).int(r.last);
  }
  if (w.sky) { const a = w.sky; f.int(0x4149).int(a.version).int(a.next); for (const r of a.ready) f.int(r); f.int(a.planes.length); for (const p of a.planes) f.int(p.id).int(p.side).int(p.kind).int(p.x).int(p.z).int(p.sx).int(p.sz).int(p.tx).int(p.tz).int(p.t).int(p.T).int(p.hp); }   // R093：只在有時折
  if (w.tech) { f.int(0x5443).int(w.tech.version).int(w.tech.sites.length); for (const s of w.tech.sites) f.int(s.id).int(s.left); }   // R050
  if (w.bags) { f.int(0x5347).int(w.bags.version).int(w.bags.segments.length); for (const g of w.bags.segments) f.int(g.id).int(g.kind).int(g.x).int(g.z).int(g.w).int(g.d).int(g.floors).int(g.hp).int(g.maxHp).int(g.builtBy ?? -1).int(g.left); }   // R1007：只在有時折
  if (w.eco?.mine) f.int(0x4d49).int(w.eco.mine); if (w.mines) { f.int(0x4d4c).int(w.mines.version).int(w.mines.cells.length); for (const m of w.mines.cells) f.int(m.side).int(m.kind).int(m.x).int(m.z).int(m.left).int(m.seen); }   // R1009：只在有時折
  if (w.br) { const b = w.br; let wet = 0; for (const c of b.wet) wet += c; f.int(0x4252).int(b.version).int(b.spans.length).int(wet); for (let i = 0; i < b.wet.length; i++) if (b.wet[i]) f.int(i); for (const s of b.spans) { f.int(s.state).int(s.hp).int(s.left).int(s.cells.length); for (const c of s.cells) f.int(c); } }   // R1010：只在有時折
  if (w.landing) { const l = w.landing; f.int(0x4c44).int(l.version).int(l.from).int(l.cut).int(l.wave).int(l.next).int(l.sunk).int(l.landed).int(l.killed).int(l.lost).int(l.boats.length); for (const b of l.boats) f.int(b.id).int(b.cargo).int(b.sx).int(b.sz).int(b.lx).int(b.lz).int(b.t); if (l.air) { const a = l.air; f.int(0x4144).int(a.version).int(a.downed).int(a.dropped).int(a.lost).int(a.drops.length); for (const d of a.drops) f.int(d.id).int(d.cargo); f.int(a.chutes.length); for (const c of a.chutes) f.int(c.x).int(c.z).int(c.t).int(c.kind); f.int(a.parked.length); for (const v of a.parked) f.int(v); } if (l.hd) f.int(0x4844).int(l.hd); if (l.stage) f.int(0x5347).int(l.stage).int(l.carried ?? -1); if (l.evac) { const e = l.evac; f.int(0x4556).int(e.version).int(e.wave).int(e.next).int(e.called).int(e.due).int(e.saved).int(e.sunk).int(e.drowned).int(e.ships.length); for (const b of e.ships) { f.int(b.id).int(b.at).int(b.lx).int(b.lz).int(b.sx).int(b.sz).int(b.t).int(b.load.length); for (const id of b.load) f.int(id); } } }   // R1015：只在有時折；R1017 hd、R1018 stage、R1019 evac 也只在有時折
  return f.hex();
}
