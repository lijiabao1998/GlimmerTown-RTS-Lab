// R1025 兵種圖鑑：說明（？）的下面多一顆「兵種圖鑑」，打開是每一種兵的數字、原型、史實與出處（只動畫面，不碰世界）。
// 數字直接讀模擬用的表（world.ts 的 UNIT_KINDS、ballistics.ts 的 ARMOR_MM、PEN_MM），不另外抄一份。
// 紅線（ROADMAP「先內容與模式」、R093 卡面）：畫面上的字只寫通用的說法，不寫型號、國名、部隊番號；真名與網址寫在卡面的出處表。
// 「出處」寫的是哪幾張卡面（docs/tasks/R…），那些卡面的出處表才是書名與網址。卡面：docs/tasks/R1025-兵種圖鑑.md
import { ARMOR_MM, PEN_MM } from '../sim/ballistics.ts';
import { SUB, TICK_HZ, UNIT_KINDS } from '../sim/world.ts';

export interface Codex25 { kind: number; name: string; model: string; note: string; src: string[] }
export interface CodexGroup25 { title: string; items: Codex25[] }

// 名字照生產列的字；原型是 1940 年的同級裝備（通用說法）；note 寫史實或「時代錯置」；src 是卡號
export const CODEX25: CodexGroup25[] = [
  { title: '步兵與支援', items: [
    { kind: 3, name: '步兵', model: '1940 年的步槍班：十人上下，一挺輕機槍加步槍兵；遊戲裡一班算 6 個人。', note: '班裡帶一支反戰車槍：100 碼約穿 23 公釐，打得穿薄車的側面，打不動坦克的正面。', src: ['R021', 'R089', 'R051', 'R091'] },
    { kind: 41, name: '機槍組', model: '三個人、一挺架在三腳架上的重機槍，架好才能開火。', note: '步槍有效 400–500 公尺；架起來的重機槍打得到 2,000 公尺以外，每分鐘兩百五十發以上。這張卡面寫明數字沒有出處表。', src: ['R080'] },
    { kind: 42, name: '狙擊手', model: '兩人一組：射手拿配三倍鏡的步槍，另一個觀察。', note: '有效射程 600–800 碼，步槍班只有 300–500 碼。', src: ['R091'] },
    { kind: 43, name: '反戰車組', model: '兩個人操作的肩射反戰車武器，架好才能開火。', note: '時代錯置：1940 年還沒有這種武器，遊戲照樣給。真的那一級垂直穿 75–100 公釐，有效距離約 100 公尺。', src: ['R091'] },
    { kind: 47, name: '工兵', model: '四個人，貼著房子、碉堡放炸藥，剪鐵絲網。', note: '長條的爆破筒是 1912 年工兵做出來的；1940 年春天就有工兵用炸藥攻下要塞的戰例。', src: ['R1002'] },
    { kind: 48, name: '火焰噴射', model: '兩個人，一具揹在背上的火焰噴射器。', note: '全重約 36 公斤，有效約 25 公尺；一罐燃料只夠連續噴 10 秒上下（遊戲裡燃料不限）。', src: ['R1002'] },
    { kind: 2, name: '觀測員', model: '沒有武器、看得最遠，替榴彈砲指目標。', note: '遊戲自己的設計，數字沒有照哪一種真實編制算。', src: ['R101'] },
  ] },
  { title: '砲', items: [
    { kind: 1, name: '榴彈砲', model: '野戰砲兵的榴彈砲：射程遠，要有人看得到目標才打得準。', note: '數字是遊戲自己的，沒有照哪一門真砲算；把人壓住的規則參考了野戰砲兵每小時 8–32 發的戰史研究。', src: ['R001', 'R052'] },
    { kind: 4, name: '反戰車砲', model: '1940 年的輕型反戰車砲（口徑 40 公釐上下），兩輪砲架、人推得動。', note: '打不穿重坦克的正面：那年 5 月，這一級的砲在法國北部就打不穿步兵坦克。', src: ['R022', 'R051'] },
    { kind: 5, name: '迫擊砲', model: '步兵自己帶的曲射小砲。', note: '卡面沒有照哪一種口徑，數字是遊戲自己的。', src: ['R022'] },
    { kind: 46, name: '防空砲', model: '40 公釐速射防空砲那一級：自己推得很慢，掛在卡車或半履帶車後面拖快得多。', note: '理論每分鐘約 120 發、實際 80–100 發，一發約 0.9 公斤；1940 年 7 月本土的輕型防空砲一共只有 549 門。', src: ['R093'] },
  ] },
  { title: '車', items: [
    { kind: 0, name: '坦克', model: '1940 年夏天的巡航／中型坦克。不是哪一輛真車，是雙方同級車的折衷。', note: '砲的穿深也是兩門同級砲的平均。', src: ['R023', 'R051'] },
    { kind: 6, name: '輕坦克', model: '輕戰車：快、看得遠、皮薄，一門 20 公釐機砲。', note: '真車公路約 56 公里／時；裝甲照雙方同級車的折衷。', src: ['R023', 'R051', 'R092'] },
    { kind: 7, name: '重坦克', model: '步兵坦克：慢、極硬，一門 40 公釐的砲。', note: '真車約 26 公里／時；1940 年 5 月在法國北部，37 公釐的反戰車砲打不穿它的正面。它的砲沒有配發高爆彈。', src: ['R023', 'R051', 'R1021'] },
    { kind: 8, name: '裝甲車', model: '四輪的偵察裝甲車：快、看得遠、鐵板薄，一門 20 公釐機砲。', note: '真車約 80 公里／時。', src: ['R044', 'R051', 'R092'] },
    { kind: 9, name: '驅逐戰車', model: '輕戰車的底盤上架一門 47 公釐反戰車砲，戰鬥室開頂。', note: '時代錯置：1940 年守方沒有這一種，遊戲裡雙方都能造。要停下來才能開火。', src: ['R044', 'R051'] },
    { kind: 10, name: '突擊砲', model: '沒有砲塔、車身低矮、正面厚，一門打步兵和碉堡的短管 75 公釐砲。', note: '時代錯置：1940 年守方沒有這一種。彈種規則開著時，它打房子和步兵用 75 公釐的高爆彈，比坦克的砲痛。', src: ['R044', 'R051', 'R1021'] },
    { kind: 44, name: '卡車', model: '三噸卡車那一級：載一班步兵，或拖一門砲。', note: '真車公路 65–85 公里／時；沒有裝甲，一打就爛。', src: ['R092'] },
    { kind: 45, name: '半履帶', model: '半履帶的裝甲運兵車：駕駛兩人，後面載十個人。', note: '時代錯置：1940 年守方沒有半履帶車。真車開頂，遊戲裡當成有頂。', src: ['R092'] },
  ] },
  { title: '本土防衛（只在海岸防守）', items: [
    { kind: 50, name: '本土防衛隊', model: '1940 年 5 月成立、7 月改名的本土防衛隊：一百多萬臨時拉起來的志願兵。', note: '舊步槍，沒有反戰車槍；遊戲裡一組 4 個人。這張卡面沒有出處表。', src: ['R1017'] },
    { kind: 51, name: '布倫機槍車', model: '履帶小車：1940 年正規軍最多的裝甲車輛，一挺輕機槍、三個人。', note: '真車約 48 公里／時，鐵板 7–10 公釐。', src: ['R1017', 'R092'] },
  ] },
];

// 一行數字：血、速度（格／秒，路上）、射程、視野、補給、造幾秒；有裝甲、穿深的另起一行（擬真規則才用）
const one = (v: number): string => (Math.round(v * 10) / 10).toString();
export function codexStats25(kind: number): string[] {
  const k = UNIT_KINDS[kind], fire = k.aa ? `只打飛機（對空 ${one(k.aa / SUB)} 格）` : k.range ? `射程 ${one(k.range / SUB)} 格` : kind === 2 ? '沒有武器' : '不開火';
  const out = [`血 ${k.hp} · 速度 ${one((k.speed * TICK_HZ) / SUB)} 格／秒 · ${fire} · 視野 ${one(k.sight / SUB)} 格 · 補給 ${k.cost} · 造 ${one(k.buildTicks / TICK_HZ)} 秒`];
  const a = ARMOR_MM[kind], p = PEN_MM[kind];
  if (a || p) out.push([a ? `裝甲 正面 ${a[0]}／側面 ${a[1]}／後面 ${a[2]} 公釐` : '', p ? `穿深 ${p[0]} 公釐（100 公尺）` : ''].filter(Boolean).join(' · ') + '（擬真規則）');
  return out;
}

export const CODEX_INTRO25 = '數字是遊戲裡用的。「原型」是 1940 年的同級裝備，只寫通用的說法；型號與書名、網址寫在「出處」那幾張卡面（docs/tasks）。標了「時代錯置」的，1940 年還沒有，遊戲照樣給。';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export function codexHtml25(): string {
  return `<h2>兵種圖鑑</h2><p class="cx-intro">${esc(CODEX_INTRO25)}</p>${CODEX25.map(g => `<h3>${esc(g.title)}</h3>${g.items.map(it =>
    `<section class="cx" data-kind="${it.kind}"><p><b>${esc(it.name)}</b>　${esc(it.model)}</p>${codexStats25(it.kind).map(l => `<p class="num">${esc(l)}</p>`).join('')}<p>${esc(it.note)}</p><p class="src">出處：卡面 ${it.src.join('、')}</p></section>`).join('')}`).join('')}`;
}

// 說明在 #hud 裡（fixed、自成一層、沒有 z-index），開始選單那幾顆鍵（沙盒模式、地圖、喪屍、河鎮，z-index 6–20）畫在說明上面、蓋住圖鑑的標題；
// 說明開著時把整個 #hud 抬到 21（開始選單 40、重播 41、載入 100 照舊在上面）
const CSS = `
body.r1025:has(#help:not([hidden])) #hud { z-index: 21; }
body.r1025 #help .acts { gap: 10px; }
#help #codex-open { background: #3d5236; border-color: #b4d69a; }
#help .codex25 .cx { margin: 4px 0 8px; padding-top: 6px; border-top: 1px solid #3a4a5c; }
#help .codex25 .cx b { color: #f2d58a; }
#help .codex25 .num { color: #c8d8ee; font-size: 13px; }
#help .codex25 .src, #help .codex25 .cx-intro { color: #9fb0c2; font-size: 12px; }
`;

// 說明面板（R013）裡多一頁：「兵種圖鑑」鍵在「知道了」左邊，按了換成圖鑑、鍵變「回說明」；面板關掉再開回到說明那一頁
export function initCodex25(): void {
  const root = document.getElementById('help'), copy = root?.querySelector<HTMLElement>('.help-copy'), acts = root?.querySelector('.acts'), ok = root?.querySelector('#help-ok');
  if (!root || !copy || !acts || !ok) return;
  document.body.classList.add('r1025');
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const view = document.createElement('div'); view.className = 'help-copy codex25'; view.hidden = true; view.innerHTML = codexHtml25();
  copy.after(view);
  const key = document.createElement('button'); key.id = 'codex-open';
  acts.insertBefore(key, ok);
  const show = (on: boolean) => {
    view.hidden = !on; copy.hidden = on;
    key.textContent = on ? '回說明' : '兵種圖鑑'; key.setAttribute('aria-pressed', String(on));
    (on ? view : copy).scrollTop = 0;
  };
  show(false);
  key.addEventListener('click', e => { e.stopPropagation(); show(!!view.hidden); });
  new MutationObserver(() => { if (root.hidden) show(false); }).observe(root, { attributes: true, attributeFilter: ['hidden'] });
}
