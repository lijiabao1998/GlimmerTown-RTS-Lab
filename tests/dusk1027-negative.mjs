// R1027 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/dusk1027.mjs 的那一群）。卡面驗收 7。
// 本機接著跑：R1027_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1027-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const D = 'src/sim/dusk1027.ts', N = 'src/sim/night1026.ts', S = 'src/sim/step.ts', R = 'src/sim/rules.ts', UD = 'src/ui/dusk1027.ts', UN = 'src/ui/night1026.ts', K = 'src/ui/skirmish.ts', SM = 'src/ui/startMenu.ts', V = 'src/render/night1026.ts', M = 'src/main.ts';
const cases = [
  // 夜晚的局逐位照舊
  ['night_lit', D, [['if (n !== DUSK27 && n !== DAWN27) return 0;', 'if (n !== DUSK27 && n !== DAWN27) return 1;']], 'same', /^same: a Rye night duel \(night=1\) hashes as at R1026/],
  // 開關
  ['no_dawn', R, [['cmd.night === 1 || cmd.night === 2 || cmd.night === 3 || cmd.night === 4 ? cmd.night : 0;', 'cmd.night === 1 || cmd.night === 2 || cmd.night === 4 ? cmd.night : 0;']], 'flag', /^flag: rules night=3 sets w\.rules\.night/],
  // 亮度曲線
  ['start_long', D, [['export const START27 = 3 * 60 * TICK_HZ;', 'export const START27 = 4 * 60 * TICK_HZ;']], 'light', /^light: the card numbers/],
  ['fade_long', D, [['export const FADE27 = 2 * 60 * TICK_HZ;', 'export const FADE27 = 3 * 60 * TICK_HZ;']], 'light', /^light: the card numbers/],
  ['ai_card', D, [['export const AI_LIGHT27 = 50;', 'export const AI_LIGHT27 = 60;']], 'light', /^light: the card numbers/],
  ['no_fade', D, [['Math.floor(((w.tick - START27) * 100) / FADE27)', '100']], 'light', /^light: dusk stays light for 3 minutes/],
  ['dawn_flip', D, [['return n === DAWN27 ? p : 100 - p;', 'return 100 - p;']], 'light', /^light: dawn is the other way round/],
  ['night_light', D, [['if (n !== DUSK27 && n !== DAWN27) return 0;', 'if (n !== DUSK27 && n !== DAWN27) return 100;']], 'light', /^light: night is dark all game/],
  ['day_dark', D, [['if (!n) return 100;', 'if (!n) return 0;']], 'light', /^light: no night is day all game/],
  ['no_wait', D, [["  if (w.tick < START27) return { phase: 'wait', ticks: START27 - w.tick };\n", '']], 'light', /^light: the countdown/],
  // 視野
  ['sight_flat', N, [['(r * (SIGHT26 * 100 + (100 - SIGHT26) * light)) / 10000', '(r * (SIGHT26 * 100)) / 10000']], 'sight', /^sight: half light is/],
  ['sight_min', N, [['Math.max(SIGHT_MIN26, Math.floor((r * (SIGHT26 * 100', 'Math.max(0, Math.floor((r * (SIGHT26 * 100']], 'sight', /^sight: grows with light, at least 2 cells/],
  ['spot_night', S, [['highSight(w, u.x, u.z, x, z), light) && !(lit ??=', 'highSight(w, u.x, u.z, x, z), 0) && !(lit ??=']], 'sight', /^sight: at dusk/],
  ['spot_old', S, [['const light = light27(w); let lit', 'const light = w.rules?.night === 1 ? 0 : 100; let lit']], 'sight', /^sight: at dusk/],
  // 火光、電腦
  ['flash_always', N, [['{ if (night26(w) && light27(w) < 100) u.fl', '{ if (night26(w)) u.fl']], 'flash', /^flash: firing marks the cell only once it is getting dark/],
  ['ai_any_light', N, [['  if (light27(w) > AI_LIGHT27) return null;', '']], 'ai', /^ai: at dusk the fifth AI fires flares from light 50 on/],
  ['ai_strict', N, [['if (light27(w) > AI_LIGHT27) return null;', 'if (light27(w) >= AI_LIGHT27) return null;']], 'ai', /^ai: at dusk the fifth AI fires flares from light 50 on/],
  // 存檔
  ['save_no_dusk', N, [['rules!.night !== 2 && ', '']], 'save', /^save: dusk reads/],
  ['save_no_dawn', N, [['&& rules!.night !== 3 && rules!.night !== 4) return false;', '&& rules!.night !== 4) return false;']], 'save', /^save: a dawn save reads back to the same hash/],
  // 頁面
  ['time_no_valve', UD, [["dusk && (v === 2 || v === '2') ? DUSK27", "(v === 2 || v === '2') ? DUSK27"]], 'page', /^page: night=2, 3 count only where/],
  ['clock_swap', UD, [["${dusk ? '天黑' : '天亮'}還有", "${dusk ? '天亮' : '天黑'}還有"]], 'page', /^page: the dusk countdown/],
  ['clock_floor', UD, [['Math.ceil(ticks / TICK_HZ)', 'Math.floor(ticks / TICK_HZ)']], 'page', /^page: the dusk countdown/],
  ['clock_done', UD, [["return dusk ? '夜' : '白天';", 'return undefined;']], 'page', /^page: the dusk countdown/],
  ['note_long', UD, [['export const NOTE_TICKS27 = 10 * TICK_HZ;', 'export const NOTE_TICKS27 = 20 * TICK_HZ;']], 'page', /^page: and goes after 10 seconds/],
  ['note_swap', UD, [['w.rules?.night === DUSK27 ? DUSK_NOTE27 : w.rules?.night === DAWN27 ? DAWN_NOTE27', 'w.rules?.night === DUSK27 ? DAWN_NOTE27 : w.rules?.night === DAWN27 ? DUSK_NOTE27']], 'page', /^page: the hint line says how dusk and dawn go/],
  ['note_unchained', UN, [['NIGHT_NOTE26 : note27(w))', 'NIGHT_NOTE26 : undefined)']], 'page', /^page: the hint line says how dusk and dawn go/],
  ['summary_night', UN, [["TIME_NAME27[night] ?? '夜晚'", "'夜晚'"]], 'page', /^page: the summary/],
  ['menu_two', SM, [["...(s.dusk ? [{ id: 'sm-dusk'", "...(false ? [{ id: 'sm-dusk'"]], 'page', /^page: the 時間 row has four keys/],
  ['menu_pressed', SM, [['pressed: s.night === 3 }] : [])', 'pressed: s.night === 2 }] : [])']], 'page', /^page: the 時間 row has four keys, 黃昏 pressed/],   // 黃昏時拂曉也亮著：第一句就紅
  ['menu_flag', SM, [['...(sk.canDusk ? { dusk: true } : {})', '...({})']], 'wiring', /^wiring: the setup page gets the two keys/],
  ['menu_click', SM, [["id === 'sm-dusk' ? 2 : id === 'sm-dawn' ? 3 : 0", "id === 'sm-dusk' ? 3 : id === 'sm-dawn' ? 2 : 0"]], 'wiring', /^wiring: the four keys set the time/],
  ['skirmish_none', K, [['canDusk = canNight && valves(q).r1027', 'canDusk = false']], 'page', /^page: \?night=2 opens on dusk/],
  ['skirmish_valve', K, [['canDusk = canNight && valves(q).r1027', 'canDusk = canNight']], 'page', /^page: valve off ignores night=2/],
  ['kept_wiped', K, [['let keptNight = stored && (canNight ? time27(stored, canDusk, canCycle) : 0) !== stored ? stored : 0;', 'let keptNight = 0;']], 'page', /^page: valve off keeps the remembered dusk/],
  ['kept_forever', K, [['{ night = time27(p.night, canDusk, canCycle); keptNight = 0; }', '{ night = time27(p.night, canDusk, canCycle); }']], 'page', /^page: until the player picks another time there/],
  ['restore_one', K, [["q.set('night', String(s.night))", "q.set('night', '1')"]], 'page', /^page: and restored into the address/],
  ['load_drop', K, [['r.night === 1 || r.night === 2 || r.night === 3 || r.night === 4 ? { night: r.night }', 'r.night === 1 || r.night === 4 ? { night: r.night }']], 'page', /^page: dawn is remembered/],
  ['adopt_one', K, [['night = canNight ? time27(w.rules?.night, canDusk, canCycle) : 0;', 'night = canNight && w.rules?.night === 1 ? 1 : 0;']], 'page', /^page: a loaded dawn game sets 拂曉/],
  // 畫面
  ['look_binary', V, [['const dark = 100 - light27(w), night = dark > 0;', 'const dark = light27(w) < 100 ? 100 : 0, night = dark > 0;']], 'look', /^look: half way it is half dark/],
  ['look_num_snap', V, [['(t <= 0 ? a : t >= 1 ? b : a + (b - a) * t)', '(t < 0.5 ? a : b)']], 'look', /^look: half way it is half dark/],
  ['look_hex_snap', V, [['(t <= 0 ? a : t >= 1 ? b : A.setHex(a).lerp(B.setHex(b), t).getHex())', '(t < 0.5 ? a : b)']], 'look', /^look: the background is in between/],
  ['look_late_lights', V, [['if (w.rules?.night && !this.dots.length) this.build();', 'if (night && !this.dots.length) this.build();']], 'look', /^look: the lights go in at the start/],
  // 接線
  ['main_clock', M, [['clock: V.r1027 && w.rules?.night ? clock27(w) : undefined,', 'clock: undefined,']], 'wiring', /^wiring: the HUD gets the countdown/],
  ['hud_clock', 'src/ui/hud.ts', [["${s.clock ? `　${whole27(s.clock)}` : ''}", '']], 'wiring', /^wiring: the status line shows it/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1027 = /(^|&)noR1027=/.test(full1026) ? full1026 :', 'const full1027 = full1026; const unused1027 = /(^|&)noR1027=/.test(full1026) ? full1026 :']], 'wiring', /^wiring: the cdp valve chain adds noR1027=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/dusk1027.mjs'), path.join(temp, 'tests/dusk1027.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1027_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1027_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/dusk1027.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED dusk1027/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`dusk1027: ${cases.length} negative controls OK`);
