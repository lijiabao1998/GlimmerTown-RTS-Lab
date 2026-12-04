// R1025 兵種圖鑑（卡面 docs/tasks/R1025-兵種圖鑑.md）：資料蓋到每一種造得出的通用兵、數字讀模擬的表、紅線、出處卡面在、頁面（假的 DOM）、接線。
// 真的版面在 tests/codex1025-browser.mjs（直式手機、說明裡按「兵種圖鑑」），負面守衛在 tests/codex1025-negative.mjs。
// 用法：node tests/codex1025.mjs [群組]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODEX25, CODEX_INTRO25, codexStats25, codexHtml25, initCodex25 } from '../src/ui/codex1025.ts';
import { UNIT_KINDS, SUB, TICK_HZ, SOVIET_KINDS, INTERNATIONAL_KINDS } from '../src/sim/world.ts';
import { PRODUCIBLE } from '../src/sim/eco.ts';
import { ARMOR_MM, PEN_MM } from '../src/sim/ballistics.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(path.join(root, f), 'utf8');
const items = CODEX25.flatMap(g => g.items);
const one = v => String(Math.round(v * 10) / 10);

group('data', () => {
  const generic = PRODUCIBLE.filter(k => !SOVIET_KINDS.includes(k) && !INTERNATIONAL_KINDS.includes(k));
  const kinds = items.map(it => it.kind);
  assert.equal(new Set(kinds).size, kinds.length, `data: every kind is in the codex once (${kinds.join(',')})`);
  assert.deepEqual([...kinds].sort((a, b) => a - b), [...generic].sort((a, b) => a - b), 'data: the codex covers exactly the generic kinds the production bar builds');
  assert.equal(CODEX25.length, 4, 'data: four groups (infantry, guns, vehicles, home defence)');
  for (const g of CODEX25) assert(g.title && g.items.length, `data: group ${g.title} has entries`);
  const labels = [];
  const walk = d => { for (const f of fs.readdirSync(path.join(root, d), { withFileTypes: true })) f.isDirectory() ? walk(`${d}/${f.name}`) : f.name.endsWith('.ts') && labels.push(src(`${d}/${f.name}`)); };
  walk('src');
  for (const it of items) {
    assert(labels.some(t => t.includes(`label: '${it.name}'`)), `data: ${it.name} is the production bar's own label (kind ${it.kind})`);
    assert(it.model.length >= 8 && it.note.length >= 8 && it.src.length, `data: ${it.name} has a prototype, a note and sources`);
  }
});

group('numbers', () => {
  for (const it of items) {
    const k = UNIT_KINDS[it.kind], [line, extra, more] = codexStats25(it.kind);
    assert(line.startsWith(`血 ${k.hp} · 速度 ${one((k.speed * TICK_HZ) / SUB)} 格／秒 · `), `numbers: ${it.name} hp and speed come from UNIT_KINDS (${line})`);
    assert(line.endsWith(` · 視野 ${one(k.sight / SUB)} 格 · 補給 ${k.cost} · 造 ${one(k.buildTicks / TICK_HZ)} 秒`), `numbers: ${it.name} sight, cost and build time come from UNIT_KINDS (${line})`);
    const fire = k.aa ? `只打飛機（對空 ${one(k.aa / SUB)} 格）` : k.range ? `射程 ${one(k.range / SUB)} 格` : null;
    if (fire) assert(line.includes(` · ${fire} · `), `numbers: ${it.name} range comes from UNIT_KINDS (${line})`);
    const a = ARMOR_MM[it.kind], p = PEN_MM[it.kind];
    assert.equal(extra === undefined, !a && !p, `numbers: ${it.name} has an armour line only when the realistic rules give it armour or penetration`);
    if (a) assert(extra.includes(`裝甲 正面 ${a[0]}／側面 ${a[1]}／後面 ${a[2]} 公釐`), `numbers: ${it.name} armour comes from ARMOR_MM (${extra})`);
    if (p) assert(extra.includes(`穿深 ${p[0]} 公釐（100 公尺）`), `numbers: ${it.name} penetration comes from PEN_MM (${extra})`);
    assert.equal(more, undefined, `numbers: ${it.name} has at most two lines`);
  }
  assert(codexStats25(2)[0].includes(' · 沒有武器 · '), 'numbers: the observer says it has no weapon');
  assert(codexStats25(44)[0].includes(' · 不開火 · '), 'numbers: the truck says it does not fire');
  assert(codexStats25(46)[0].includes(' · 只打飛機（對空 8 格） · '), 'numbers: the AA gun only shoots at aircraft');
  assert.equal(codexStats25(7)[1], '裝甲 正面 78／側面 65／後面 55 公釐 · 穿深 53 公釐（100 公尺）（擬真規則）', 'numbers: the heavy tank line reads as the card says');
});

group('redline', () => {
  const text = [CODEX_INTRO25, ...CODEX25.flatMap(g => [g.title, ...g.items.flatMap(it => [it.name, it.model, it.note])]), ...items.flatMap(it => codexStats25(it.kind))].join('\n');
  const ascii = text.replace(/docs\/tasks/g, '').match(/[A-Za-z]+[A-Za-z0-9.\- ]*/g);
  assert.equal(ascii, null, `redline: no model names or other Latin letters on screen (${ascii?.slice(0, 5).join(' | ')})`);
  const banned = ['德', '英', '納粹', '蘇', '美軍', '日軍', '黨衛', '國防軍', '元首', '卐', '萬字', '師團', '裝甲師'];
  for (const b of banned) assert(!text.includes(b), `redline: the codex never writes ${b}`);
  for (const it of items) for (const s of it.src) assert(/^R\d{3,4}$/.test(s), `redline: a source is a card number (${s})`);
});

group('sources', () => {
  const cards = fs.readdirSync(path.join(root, 'docs/tasks'));
  for (const it of items) for (const s of it.src) assert(cards.some(f => f.startsWith(`${s}-`) && f.endsWith('.md')), `sources: card ${s} for ${it.name} exists in docs/tasks`);
  const card = src('docs/tasks/R1025-兵種圖鑑.md');
  for (const it of items) assert(new RegExp(`^\\| ${it.kind} \\| ${it.name} \\|`, 'm').test(card), `sources: the card's table has a row for ${it.kind} ${it.name}`);
});

group('html', () => {
  const html = codexHtml25();
  const kinds = [...html.matchAll(/<section class="cx" data-kind="(\d+)">/g)].map(m => +m[1]);
  assert.deepEqual(kinds, items.map(it => it.kind), 'html: one section per entry, in order');
  assert.equal(html.match(/<h3>/g)?.length, CODEX25.length, 'html: one heading per group');
  assert(html.startsWith('<h2>兵種圖鑑</h2>'), 'html: the page has its title');
  for (const it of items) assert(html.includes(`<p class="src">出處：卡面 ${it.src.join('、')}</p>`), `html: ${it.name} lists its source cards`);
  assert.equal((html.match(/<p class="num">/g) ?? []).length, items.reduce((n, it) => n + codexStats25(it.kind).length, 0), 'html: every numbers line is on the page');
});

// 假的 DOM：只有 initCodex25 用到的那幾樣
class El {
  constructor(tag, props = {}) { Object.assign(this, { tagName: tag.toUpperCase(), children: [], parent: null, hidden: false, id: '', className: '', textContent: '', innerHTML: '', attrs: {}, listeners: {}, scrollTop: 7 }, props); }
  append(c) { c.parent = this; this.children.push(c); return c; }
  appendChild(c) { return this.append(c); }
  after(n) { const p = this.parent, i = p.children.indexOf(this); n.parent = p; p.children.splice(i + 1, 0, n); }
  insertBefore(n, ref) { const i = this.children.indexOf(ref); assert(i >= 0, 'fixture: insertBefore a child'); n.parent = this; this.children.splice(i, 0, n); }
  querySelector(s) { for (const c of this.children) { if (s[0] === '#' ? c.id === s.slice(1) : c.className.split(' ').includes(s.slice(1))) return c; const d = c.querySelector(s); if (d) return d; } return null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  addEventListener(t, f) { (this.listeners[t] ??= []).push(f); }
  click() { let stopped = false; for (const f of this.listeners.click ?? []) f({ stopPropagation() { stopped = true; } }); return stopped; }
}
const fakePage = (withHelp = true) => {
  const body = new El('body'), head = new El('head'), observers = [];
  body.classList = new Set();
  const help = new El('div', { id: 'help', hidden: true }), panel = help.append(new El('div', { className: 'panel' }));
  const copy = panel.append(new El('div', { className: 'help-copy' })), acts = panel.append(new El('div', { className: 'acts' })), ok = acts.append(new El('button', { id: 'help-ok' }));
  if (withHelp) body.append(help);
  globalThis.document = { body, head, createElement: t => new El(t), getElementById: id => (id === 'help' && withHelp ? help : null) };
  globalThis.MutationObserver = class { constructor(cb) { this.cb = cb; } observe(t, o) { observers.push({ t, o, cb: this.cb }); } };
  const fire = () => { for (const o of observers) o.cb([]); };
  return { body, head, help, copy, acts, ok, observers, fire };
};

group('page', () => {
  const p = fakePage();
  initCodex25();
  assert(p.body.classList.has('r1025'), 'page: body gets the r1025 class');
  assert(p.head.children.length === 1 && p.head.children[0].textContent.includes('#codex-open'), 'page: the codex styles go into the head');
  assert(/^body\.r1025:has\(#help:not\(\[hidden\]\)\) #hud \{ z-index: 21; \}$/m.test(p.head.children[0].textContent), 'page: with the help panel open the HUD layer rises above the start-menu keys');
  const view = p.copy.parent.children[1];
  assert(view && view.className === 'help-copy codex25' && view.innerHTML === codexHtml25(), 'page: the codex page sits right after the help text, same scrolling box');
  const key = p.acts.children[0];
  assert(key && key.id === 'codex-open' && p.acts.children[1] === p.ok, 'page: the 兵種圖鑑 key sits left of 知道了');
  const at = (codex, label) => {
    assert.equal(view.hidden, !codex, `page: the codex page is ${codex ? 'shown' : 'hidden'}`);
    assert.equal(p.copy.hidden, codex, `page: the help text is ${codex ? 'hidden' : 'shown'}`);
    assert.equal(key.textContent, label, `page: the key reads ${label}`);
    assert.equal(key.attrs['aria-pressed'], String(codex), 'page: aria-pressed follows the page');
  };
  at(false, '兵種圖鑑');
  assert(key.click(), 'page: the key stops the click (the panel behind does not see it)');
  at(true, '回說明');
  assert.equal(view.scrollTop, 0, 'page: the codex opens at the top');
  key.click(); at(false, '兵種圖鑑');
  assert.equal(p.copy.scrollTop, 0, 'page: the help text comes back at the top');
  key.click(); at(true, '回說明');
  assert(p.observers.length === 1 && p.observers[0].t === p.help && p.observers[0].o.attributeFilter?.includes('hidden'), 'page: it watches the help panel opening and closing');
  p.help.hidden = false; p.fire(); at(true, '回說明');
  p.help.hidden = true; p.fire(); at(false, '兵種圖鑑');
  const q = fakePage(false);
  initCodex25();
  assert(!q.body.classList.has('r1025') && q.head.children.length === 0, 'page: no help panel, nothing happens');
  delete globalThis.document; delete globalThis.MutationObserver;
});

group('wiring', () => {
  const main = src('src/main.ts');
  assert(main.includes("import { initCodex25 } from './ui/codex1025.ts';"), 'wiring: main.ts imports the codex');
  assert(/V\.r109\); if \(V\.r1025\) initCodex25\(\);/.test(main), 'wiring: main.ts adds the codex right after the help panel, behind the valve');
  assert(src('src/valves.ts').includes("get r1025() { return on('1025'); }"), 'wiring: the valve exists and ?noR1025=1 turns it off');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1025 = /(^|&)noR1025=/.test(full1024) ? full1024 : `${full1024 ? full1024 + '&' : ''}noR1025=1`;") && /const full1026 = [^\n]*full1025/.test(cdp) && /const full1027 = [^\n]*full1026/.test(cdp) && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1025=1 unless a guard says otherwise');
});

assert(groups > 0, `no group named ${only}`);
console.log(`codex1025: ${groups} group(s) OK`);
