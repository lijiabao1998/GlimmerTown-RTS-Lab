// R1025 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/codex1025.mjs 的那一群）。
// 版面本身的反證在 tests/codex1025-browser.mjs 的對照（?noR1025=1 時說明裡沒有這顆鍵）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1025-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const C = 'src/ui/codex1025.ts', CARD = 'docs/tasks/R1025-兵種圖鑑.md';
const cases = [
  // 資料
  ['kind_other', C, [["{ kind: 51, name: '布倫機槍車'", "{ kind: 52, name: '布倫機槍車'"]], 'data', /^data: the codex covers exactly the generic kinds/],
  ['kind_twice', C, [["{ kind: 51, name: '布倫機槍車'", "{ kind: 50, name: '布倫機槍車'"]], 'data', /^data: every kind is in the codex once/],
  ['name_off', C, [["name: '布倫機槍車'", "name: '機槍車'"]], 'data', /^data: 機槍車 is the production bar's own label/],
  ['src_empty', C, [["src: ['R1017', 'R092']", 'src: []']], 'data', /^data: 布倫機槍車 has a prototype, a note and sources/],
  // 數字
  ['hp', C, [['`血 ${k.hp} · ', '`血 ${k.hp + 1} · ']], 'numbers', /^numbers: 步兵 hp and speed come from UNIT_KINDS/],
  ['speed_ticks', C, [['one((k.speed * TICK_HZ) / SUB)', 'one(k.speed / SUB)']], 'numbers', /^numbers: 步兵 hp and speed come from UNIT_KINDS/],
  ['sight', C, [['視野 ${one(k.sight / SUB)} 格', '視野 ${one(k.sight / SUB / 2)} 格']], 'numbers', /^numbers: 步兵 sight, cost and build time/],
  ['cost', C, [['補給 ${k.cost} ·', '補給 ${k.cost * 2} ·']], 'numbers', /^numbers: 步兵 sight, cost and build time/],
  ['build', C, [['造 ${one(k.buildTicks / TICK_HZ)} 秒', '造 ${one(k.buildTicks / 40)} 秒']], 'numbers', /^numbers: 步兵 sight, cost and build time/],
  ['range', C, [['`射程 ${one(k.range / SUB)} 格`', '`射程 ${one(k.range / SUB / 2)} 格`']], 'numbers', /^numbers: 步兵 range comes from UNIT_KINDS/],
  ['aa_gone', C, [['fire = k.aa ? `只打飛機（對空 ${one(k.aa / SUB)} 格）` :', 'fire = false ? \'\' :']], 'numbers', /^numbers: 防空砲 range comes from UNIT_KINDS/],
  ['observer', C, [[": kind === 2 ? '沒有武器' : '不開火'", ": '不開火'"]], 'numbers', /^numbers: the observer says it has no weapon/],
  ['armour_gone', C, [['a ? `裝甲 正面', 'false ? `裝甲 正面']], 'numbers', /^numbers: 坦克 armour comes from ARMOR_MM/],
  ['armour_side', C, [['側面 ${a[1]}', '側面 ${a[2]}']], 'numbers', /^numbers: 坦克 armour comes from ARMOR_MM/],
  ['pen_gone', C, [['p ? `穿深 ${p[0]}', 'false ? `穿深 ${p[0]}']], 'numbers', /^numbers: 步兵 penetration comes from PEN_MM/],
  ['extra_always', C, [['if (a || p) out.push(', 'out.push(']], 'numbers', /^numbers: 觀測員 has an armour line only when/],
  // 紅線
  ['latin', C, [['遊戲裡雙方都能造。要停下來才能開火。', '遊戲裡雙方都能造（Panzerjäger I）。要停下來才能開火。']], 'redline', /^redline: no model names or other Latin letters/],
  ['nation', C, [['一百多萬臨時拉起來的志願兵', '一百多萬英國臨時拉起來的志願兵']], 'redline', /^redline: the codex never writes 英/],
  ['src_word', C, [["src: ['R101']", "src: ['卡101']"]], 'redline', /^redline: a source is a card number/],
  // 出處
  ['src_missing', C, [["src: ['R101']", "src: ['R9999']"]], 'sources', /^sources: card R9999 for 觀測員 exists/],
  ['card_row', CARD, [['| 51 | 布倫機槍車 |', '| 51 | 機槍車 |']], 'sources', /^sources: the card's table has a row for 51 布倫機槍車/],
  // 頁面的字
  ['section', C, [['<section class="cx" data-kind', '<section class="cx2" data-kind']], 'html', /^html: one section per entry/],
  ['src_first', C, [["出處：卡面 ${it.src.join('、')}", '出處：卡面 ${it.src[0]}']], 'html', /^html: 步兵 lists its source cards/],
  ['num_lines', C, [['codexStats25(it.kind).map(', 'codexStats25(it.kind).slice(0, 1).map(']], 'html', /^html: every numbers line is on the page/],
  // 頁面
  ['body_class', C, [["document.body.classList.add('r1025');", '']], 'page', /^page: body gets the r1025 class/],
  ['style_gone', C, [['document.head.appendChild(style);', '']], 'page', /^page: the codex styles go into the head/],
  ['hud_low', C, [['#help:not([hidden])) #hud { z-index: 21; }', '#help:not([hidden])) #hud { z-index: 6; }']], 'page', /^page: with the help panel open the HUD layer rises/],
  ['hud_any', C, [['body.r1025:has(#help:not([hidden])) #hud', 'body.r1025 #hud']], 'page', /^page: with the help panel open the HUD layer rises/],
  ['view_place', C, [['copy.after(view);', 'acts.after(view);']], 'page', /^page: the codex page sits right after the help text/],
  ['key_place', C, [['acts.insertBefore(key, ok);', 'acts.appendChild(key);']], 'page', /^page: the 兵種圖鑑 key sits left of 知道了/],
  ['first_show', C, [['  show(false);\n  key.addEventListener', '  key.addEventListener']], 'page', /^page: the key reads 兵種圖鑑/],
  ['no_stop', C, [['e.stopPropagation(); show(', 'show(']], 'page', /^page: the key stops the click/],
  ['label', C, [["on ? '回說明' : '兵種圖鑑'", "on ? '兵種圖鑑' : '兵種圖鑑'"]], 'page', /^page: the key reads 回說明/],
  ['copy_stays', C, [['view.hidden = !on; copy.hidden = on;', 'view.hidden = !on;']], 'page', /^page: the help text is hidden/],
  ['aria', C, [["key.setAttribute('aria-pressed', String(on));", '']], 'page', /^page: aria-pressed follows the page/],
  ['scroll', C, [['(on ? view : copy).scrollTop = 0;', '']], 'page', /^page: the codex opens at the top/],
  ['reset_inverted', C, [['if (root.hidden) show(false);', 'if (!root.hidden) show(false);']], 'page', /^page: the codex page is shown/],
  ['reset_filter', C, [["attributeFilter: ['hidden']", "attributeFilter: ['class']"]], 'page', /^page: it watches the help panel opening and closing/],
  // 接線
  ['import_gone', 'src/main.ts', [["import { initCodex25 } from './ui/codex1025.ts';", '']], 'wiring', /^wiring: main\.ts imports the codex/],
  ['call_open', 'src/main.ts', [[' if (V.r1025) initCodex25();', ' initCodex25();']], 'wiring', /^wiring: main\.ts adds the codex right after the help panel/],
  ['valve_stuck', 'src/valves.ts', [["get r1025() { return on('1025'); }", 'get r1025() { return true; }']], 'wiring', /^wiring: the valve exists/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1025 = /(^|&)noR1025=/.test(full1024) ? full1024 :', 'const full1025 = full1024; const unused1025 = /(^|&)noR1025=/.test(full1024) ? full1024 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1025=1/],
];
try {
  for (const d of ['src', 'tools', 'docs/tasks']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/codex1025.mjs'), path.join(temp, 'tests/codex1025.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  for (const [name, file, edits, group, message] of cases) {
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/codex1025.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 60000 });
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED codex1025/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`codex1025: ${cases.length} negative controls OK`);
