// R1028 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/cycle1028.mjs 的那一群）。卡面驗收 7。
// 本機接著跑：R1028_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1028-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const C = 'src/sim/cycle1028.ts', D = 'src/sim/dusk1027.ts', N = 'src/sim/night1026.ts', R = 'src/sim/rules.ts';
const UC = 'src/ui/cycle1028.ts', UD = 'src/ui/dusk1027.ts', K = 'src/ui/skirmish.ts', SM = 'src/ui/startMenu.ts', RN = 'src/render/night1026.ts', M = 'src/main.ts';
const cases = [
  // 別的局逐位照舊
  ['cycle_for_all', D, [['if (n === CYCLE28) return light28(w.tick);', 'if (n >= 2) return light28(w.tick);']], 'same', /^same: a hills dawn duel with the realism rules hashes as at R1027/],
  // 開關
  ['card_day', C, [['export const DAY28 = 12 * MIN;', 'export const DAY28 = 11 * MIN;']], 'flag', /^flag: the card numbers/],
  ['card_night', C, [['export const NIGHT28 = 6 * MIN;', 'export const NIGHT28 = 5 * MIN;']], 'flag', /^flag: the card numbers/],
  ['card_lead', C, [['export const OFFSET28 = DAY28 - 3 * MIN;', 'export const OFFSET28 = DAY28 - 2 * MIN;']], 'flag', /^flag: the card numbers/],
  ['card_fade', C, [['export const FADE28 = 2 * MIN;', 'export const FADE28 = 3 * MIN;']], 'flag', /^flag: the card numbers/],
  ['rules_no4', R, [['cmd.night === 3 || cmd.night === 4 ? cmd.night : 0;', 'cmd.night === 3 ? cmd.night : 0;']], 'flag', /^flag: rules night=4 sets w\.rules\.night/],
  ['rules_any', R, [['cmd.night === 3 || cmd.night === 4 ? cmd.night : 0;', 'cmd.night === 3 || cmd.night >= 4 ? cmd.night : 0;']], 'flag', /^flag: night 5 is not a time of day/],
  // 亮度
  ['light_skip', D, [['if (n === CYCLE28) return light28(w.tick);', 'if (n === CYCLE28) return 100;']], 'light', /^light: day, dusk, night, dawn, day, dusk again/],
  ['no_wrap', C, [['const p = (tick + OFFSET28) % PERIOD28;', 'const p = Math.min(tick + OFFSET28, PERIOD28 - 1);']], 'light', /^light: day, dusk, night, dawn, day, dusk again/],
  ['dawn_flat', C, [['  return Math.floor(((p - DAY28 - FADE28 - NIGHT28) * 100) / FADE28);', '  return 0;']], 'light', /^light: day, dusk, night, dawn, day, dusk again/],
  ['dusk_steps', C, [['if (p < DAY28 + FADE28) return 100 - Math.floor(((p - DAY28) * 100) / FADE28);', 'if (p < DAY28 + FADE28) return 100 - Math.floor(((p - DAY28) * 50) / FADE28) * 2;']], 'light', /^light: up to the dawn it is R1027's dusk/],
  ['phase_label', C, [["if (p < DAY28 + FADE28 + NIGHT28) return { phase: 'night',", "if (p < DAY28 + FADE28 + NIGHT28) return { phase: 'dusk',"]], 'light', /^light: the phases and what is left/],
  ['phase_any', C, [['  if (w.rules?.night !== CYCLE28) return null;\n', '']], 'light', /^light: only 日夜 has phases/],
  // 跟著亮度
  ['flash_day', N, [['if (night26(w) && light27(w) < 100) u.fl', 'if (night26(w)) u.fl']], 'follow', /^follow: muzzle flash is marked only when it is not full day/],
  ['ai_any', N, [['if (light27(w) > AI_LIGHT27) return null;', 'if (light27(w) > 100) return null;']], 'follow', /^follow: the fifth AI fires flares at night, not by day/],
  // 存檔
  ['save_no4', N, [['&& rules!.night !== 3 && rules!.night !== 4) return false;', '&& rules!.night !== 3) return false;']], 'save', /^save: a 日夜 save at tick \d+ .* reads back to the same hash/],
  ['save_any', N, [['&& rules!.night !== 3 && rules!.night !== 4) return false;', '&& rules!.night !== 3 && rules!.night < 4) return false;']], 'save', /^save: night is only 1–4/],
  // 頁面
  ['time_no4', UD, [["cycle && (v === 4 || v === '4') ? CYCLE28 :", "false ? CYCLE28 :"]], 'page', /^page: night=4 from the address, the store and the key/],
  ['time_novalve', UD, [["cycle && (v === 4 || v === '4') ? CYCLE28 :", "(v === 4 || v === '4') ? CYCLE28 :"]], 'page', /^page: night=4 from the address, the store and the key/],
  ['name_drop', UD, [[', [CYCLE28]: CYCLE_NAME28 };', ' };']], 'page', /^page: the key and the setup line/],
  ['clock_none', UD, [['  if (!l) { const c = phase28(w); return c ? `${WORD28[c.phase]}還有 ${mmss(c.ticks)}` : undefined; }', '  if (!l) return undefined;']], 'page', /^page: the countdown never stops/],
  ['word_swap', UC, [["night: '天亮'", "night: '天明'"]], 'page', /^page: the countdown never stops/],
  ['note_none', UD, [[': w.rules?.night === CYCLE28 ? CYCLE_NOTE28 : undefined;', ': undefined;']], 'page', /^page: the hint line explains the turn for 10 seconds/],
  ['note_numbers', UC, [['夜 ${NIGHT28 / MIN} 分鐘', '夜 ${NIGHT28 / MIN + 1} 分鐘']], 'page', /^page: the note gives 6 minutes/],
  ['menu_no_key', SM, [["...(s.cycle ? [{ id: 'sm-cycle'", "...(false ? [{ id: 'sm-cycle'"]], 'page', /^page: five keys, 日夜 last and pressed/],
  ['menu_pressed', SM, [['pressed: s.night === 4 }] : [])', 'pressed: false }] : [])']], 'page', /^page: five keys, 日夜 last and pressed/],
  ['menu_always', SM, [["...(s.cycle ? [{ id: 'sm-cycle'", "...(true ? [{ id: 'sm-cycle'"]], 'page', /^page: valve off has four/],
  ['sk_url', K, [["let night = canNight ? time27(q.get('night'), canDusk, canCycle) : 0;", "let night = canNight ? time27(q.get('night'), canDusk) : 0;"]], 'page', /^page: \?night=4 opens on 日夜/],
  ['sk_valve', K, [['canCycle = canDusk && valves(q).r1028', 'canCycle = canDusk']], 'page', /^page: valve off ignores night=4/],
  ['sk_set', K, [['{ night = time27(p.night, canDusk, canCycle); keptNight = 0; }', '{ night = time27(p.night, canDusk); keptNight = 0; }']], 'page', /^page: and the 日夜 key sets it back/],
  ['sk_load', K, [['r.night === 3 || r.night === 4 ? { night: r.night }', 'r.night === 3 ? { night: r.night }']], 'page', /^page: 日夜 is remembered/],
  ['sk_kept', K, [['let keptNight = stored && (canNight ? time27(stored, canDusk, canCycle) : 0) !== stored ? stored : 0;', 'let keptNight = 0;']], 'page', /^page: valve off keeps the remembered 日夜/],
  ['sk_adopt', K, [['night = canNight ? time27(w.rules?.night, canDusk, canCycle) : 0;', 'night = canNight ? time27(w.rules?.night, canDusk) : 0;']], 'page', /^page: a loaded 日夜 game sets 日夜/],
  // 畫面
  ['look_lights', RN, [['if (w.rules?.night && !this.dots.length) this.build();', 'if (w.rules?.night && w.rules.night < 4 && !this.dots.length) this.build();']], 'look', /^look: the lights go in at the start, off/],
  // 接線
  ['menu_flag', SM, [['...(sk.canCycle ? { cycle: true } : {})', '...({})']], 'wiring', /^wiring: the 日夜 key/],
  ['menu_click', SM, [["else if (sk && id === 'sm-cycle') { sk.set({ night: 4 });", "else if (sk && id === 'sm-cycle') { sk.set({ night: 1 });"]], 'wiring', /^wiring: the 日夜 key/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1028 = /(^|&)noR1028=/.test(full056) ? full056 :', 'const full1028 = full056; const unused1028 = /(^|&)noR1028=/.test(full056) ? full056 :']], 'wiring', /^wiring: the cdp valve chain adds noR1028=1/],
  ['hub_grew', M, [["import { vehicleDurability } from './ui/vehicleDurability.ts';", "import { vehicleDurability } from './ui/vehicleDurability.ts';\n// 多一行"]], 'wiring', /^wiring: neither hub grew/],
];

try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/cycle1028.mjs'), path.join(temp, 'tests/cycle1028.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1028_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1028_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/cycle1028.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED cycle1028/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`cycle1028: ${cases.length} negative controls OK`);
