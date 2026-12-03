// R1027 黃昏與拂曉改寫了其中幾行（亮度、時間改成數字），錨點跟著換，每個突變照舊弄壞同一件事。
// R1026 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/night1026.mjs 的那一群）。卡面驗收 7。
// 本機接著跑：R1026_FROM=<突變名> 從那一個開始
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1026-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const N = 'src/sim/night1026.ts', S = 'src/sim/step.ts', W = 'src/sim/world.ts', R = 'src/sim/rules.ts', UI = 'src/ui/night1026.ts', V = 'src/render/night1026.ts', M = 'src/main.ts', K = 'src/ui/skirmish.ts';
const cases = [
  // 沒有 night 的局照舊
  ['always_dark', S, [['const light = light27(w); let lit', 'const light = 0; let lit']], 'same', /^same: a Rye AI duel without night hashes as before/],
  // 開關、連線檢查、雜湊
  ['night_any', R, [["const night = cmd.night === 1 || cmd.night === 2 || cmd.night === 3 || cmd.night === 4 ? cmd.night : 0;", 'const night = cmd.night ? cmd.night : 0;']], 'flag', /^flag: night 5 is not night/],   // R1027：2、3 是黃昏、拂曉
  ['night_dropped', R, [['...(he ? { he } : {}), ...(night ? { night } : {}), ', '...(he ? { he } : {}), ']], 'flag', /^flag: rules night=1 sets w\.rules\.night/],
  ['net_closed', 'src/sim/commandCheck.ts', [["|| c.ammo === 'smoke' || c.ammo === 'flare');", "|| c.ammo === 'smoke');"]], 'flag', /^flag: the net check takes fireAt ammo flare/],
  ['hash_night', W, [['if (w.rules?.night) f.int(0x4e54).int(w.rules.night);', '']], 'flag', /^flag: the night rule is in the hash/],
  ['hash_flares', W, [['if (w.flares) { f.int(0x464c52).int(w.flares.length); for (const l of w.flares) f.int(l.id).int(l.side).int(l.x).int(l.z).int(l.until); }', '']], 'flag', /^hash: the flares are in the hash/],
  ['hash_until', W, [['.int(l.z).int(l.until); }', '.int(l.z); }']], 'flag', /^hash: the fields of each flare are in the hash/],
  ['hash_flash', W, [['if (u.fl) f.int(0x464c).int(u.fl);', '']], 'flag', /^hash: the flash is in the hash/],
  ['hash_shell', W, [['for (const s of w.shells) if (s.fl) f.int(0x4652).int(s.id);', '']], 'flare', /^hash: the flare mark on a shell is in the hash/],
  // 視野
  ['sight_half', N, [['export const SIGHT26 = 33;', 'export const SIGHT26 = 50;']], 'sight', /^sight: the card number/],
  ['sight_min', N, [['export const SIGHT_MIN26 = 2 * SUB;', 'export const SIGHT_MIN26 = 1 * SUB;']], 'sight', /^sight: at least 2 cells/],
  ['sight_uncapped', N, [['(dark ? Math.min(r, Math.max(SIGHT_MIN26,', '(dark ? (Math.max(SIGHT_MIN26,']], 'sight', /^sight: never farther than by day/],
  ['sight_off', S, [['if (light < 100 && dist(u.x, u.z, x, z) > sight27(', 'if (false && dist(u.x, u.z, x, z) > sight27(']], 'sight', /^sight: \d+ cells away is seen by day, not at night/],
  ['flare_ignored', N, [['if (w.flares) for (const f of w.flares) if (f.until > w.tick && dist(f.x, f.z, x, z) <= FLARE_R26) return true;', '']], 'sight', /^sight: inside a flare \(either side's\) the cell is seen at day range/],
  ['flare_wide', N, [['export const FLARE_R26 = 3 * SUB;', 'export const FLARE_R26 = 4 * SUB;']], 'sight', /^sight: just outside the 3-cell radius it is dark/],
  ['flare_burnt', N, [['for (const f of w.flares) if (f.until > w.tick && dist(', 'for (const f of w.flares) if (dist(']], 'sight', /^sight: a burnt-out flare lights nothing/],
  ['flash_ignored', N, [['if (u.fl !== undefined && u.fl > w.tick && u.alive && !u.ride && u.side !== side &&', 'if (false &&']], 'sight', /^sight: a unit that just fired shows its cell at day range/],
  ['flash_own', N, [['u.alive && !u.ride && u.side !== side && cellOf(u.x)', 'u.alive && !u.ride && cellOf(u.x)']], 'sight', /^sight: its own side gets nothing from its flash/],
  ['flash_forever', N, [['u.fl !== undefined && u.fl > w.tick && u.alive', 'u.fl !== undefined && u.alive']], 'sight', /^sight: when the flash is over it is dark again/],
  // 火光
  ['flash_long', N, [['export const FLASH26 = 3 * TICK_HZ;', 'export const FLASH26 = 4 * TICK_HZ;']], 'sight', /^sight: the flash lasts 3 seconds/],
  ['flash_none', S, [["w.events.push({ e: 'fire', unit: u.id, x: u.x, z: u.z }); flash26(w, u);", "w.events.push({ e: 'fire', unit: u.id, x: u.x, z: u.z });"]], 'flash', /^flash: firing at night marks the cell for 3 seconds/],
  ['flash_day', N, [['export function flash26(w: World, u: Unit): void { if (night26(w) && light27(w) < 100) u.fl', 'export function flash26(w: World, u: Unit): void { if (w) u.fl']], 'flash', /^flash: by day nobody is marked/],
  ['flash_kept', N, [['for (const u of w.units) if (u.fl !== undefined && u.fl <= w.tick) delete u.fl;', '']], 'flash', /^flash: the mark is taken off when it runs out/],
  // 照明彈
  ['flare_long', N, [['export const FLARE26 = 30 * TICK_HZ;', 'export const FLARE26 = 31 * TICK_HZ;']], 'flare', /^flare: the card numbers/],
  ['flare_two', N, [['export const FLARE_ROUNDS26 = 1;', 'export const FLARE_ROUNDS26 = 2;']], 'flare', /^flare: a howitzer takes one flare round at night/],
  ['no_mortar', N, [['night26(w) && (kind === UK_HOWITZER || kind === UK_MORTAR);', 'night26(w) && kind === UK_HOWITZER;']], 'flare', /^flare: a mortar takes one flare round at night/],
  ['shell_plain', S, [['  if (flare) sh.fl = 1;', '']], 'flare', /^flare: the shell flies as a smoke-class shell marked fl/],
  ['lands_smoke', S, [['{ if (s.fl) spawnFlare26(w, s); else spawnSmoke(w, s); return; }', '{ spawnSmoke(w, s); return; }']], 'flare', /^flare: a howitzer's flare lands and lights/],
  ['never_out', N, [['if (w.flares) w.flares = w.flares.filter(f => f.until > w.tick);', '']], 'flare', /^flare: after 30 seconds it is gone/],
  ['day_flare', N, [['export const flares26 = (w: World, kind: number): boolean => night26(w) && (', 'export const flares26 = (w: World, kind: number): boolean => !!w && (']], 'flare', /^flare: by day a flare order is ignored/],
  ['no_cap', N, [['while (list.length >= FLARE_CAP26) list.shift();', '']], 'flare', /^flare: at most eight, the oldest goes first/],
  // 電腦
  ['ai_off', S, [['if (st.five && w.rules?.night) { const c = aiFlare26(w, st.side); if (c) applyCommand(w, c); }', '']], 'ai', /^ai: both fifth AIs fire flares at night/],
  ['ai_all', S, [['if (st.five && w.rules?.night) { const c', 'if (w.rules?.night) { const c']], 'ai', /^ai: the older AIs do not fire flares/],
  ['ai_spam', N, [['if (w.flares?.some(f => f.side === side && f.until > w.tick) || w.shells.some(s => s.fl && s.side === side)) return null;', '']], 'ai', /^ai: not while its own flare burns/],
  ['ai_any_side', N, [['w.flares?.some(f => f.side === side && f.until > w.tick)', 'w.flares?.some(f => f.until > w.tick)']], 'ai', /^ai: the other side's flare does not count/],
  ['ai_after', N, [['if (!night26(w) || w.winner >= 0) return null;', 'if (!night26(w)) return null;']], 'ai', /^ai: not after the game is decided/],
  // 存檔
  ['save_any_night', N, [['if (on && rules!.night !== 1 && rules!.night !== 2 && rules!.night !== 3 && rules!.night !== 4) return false;', '']], 'save', /^save: night is only 1/],
  ['save_no_rule', N, [['if (!on || !Array.isArray(r.flares)', 'if (!Array.isArray(r.flares)']], 'save', /^save: no flares without night/],
  ['save_flash_rule', N, [['(!on || !Number.isInteger(u.fl)', '(!Number.isInteger(u.fl)']], 'save', /^save: no flashes without night/],
  ['save_round_rule', N, [['(!on || !(u.kind === UK_HOWITZER', '(!(u.kind === UK_HOWITZER']], 'save', /^save: no flare round without night/],
  ['save_long', N, [['(until as number) > tick + FLARE26 ||', '']], 'save', /^save: a flare burns at most 30 seconds/],
  ['save_burnt', N, [['if ((until as number) <= tick ||', 'if (']], 'save', /^save: a burnt-out flare is not kept/],
  ['save_dup', N, [['|| ids.has(id as number)) return false;', ') return false;']], 'save', /^save: each flare once/],
  ['save_off_map', N, [['(x as number) > limit ||', '']], 'save', /^save: flares are on the map/],
  ['save_side', N, [['if ((side !== 0 && side !== 1) ||', 'if (']], 'save', /^save: a flare has a side/],
  ['save_cap', N, [['r.flares.length > FLARE_CAP26) return false;', 'r.flares.length > 99) return false;']], 'save', /^save: at most eight flares/],
  ['save_flash', N, [['(u.fl as number) > tick + FLASH26)) return false;', 'false)) return false;']], 'save', /^save: a flash lasts at most 3 seconds/],
  ['save_tank', N, [['(!on || !(u.kind === UK_HOWITZER || u.kind === UK_MORTAR))) return false;', '(!on)) return false;']], 'save', /^save: only howitzers and mortars hold a flare round/],
  ['save_shell', N, [['(on && s.fl === 1 && s.kind === 3)', '(on && s.fl === 1)']], 'save', /^save: a flare shell is a smoke-class shell/],
  ['save_unchecked', 'src/sim/worldCodec.ts', [['  if (!ok26(r)) return null;', '']], 'save', /^save: night is only 1/],
  // 頁面
  ['page_day_rule', UI, [['on && night ? { ...(cmd ?? { t: \'rules\' }), night } : cmd;', 'on ? { ...(cmd ?? { t: \'rules\' }), night } : cmd;']], 'page', /^page: day sends no rules/],
  ['page_valve', UI, [['on && night ? {', 'night ? {']], 'page', /^page: valve off leaves the command as is/],
  ['page_cycle', UI, [["a === 'smoke' && night ? 'flare' : 'he'", "a === 'smoke' ? 'flare' : 'he'"]], 'page', /^page: by day 高爆 ↔ 煙幕/],
  ['page_note_long', UI, [['export const NOTE_TICKS26 = 10 * TICK_HZ;', 'export const NOTE_TICKS26 = 20 * TICK_HZ;']], 'page', /^page: and goes after 10 seconds/],
  ['page_note_day', UI, [['(w.rules?.night === 1 && w.tick < NOTE_TICKS26', '(w.tick < NOTE_TICKS26']], 'page', /^page: no note by day/],
  ['page_route_all', UI, [['return u?.alive && u.side === SIDE_PLAYER && flares26(w, u.kind);', 'return u?.alive && u.side === SIDE_PLAYER;']], 'page', /^page: a ground tap sends one flare order from the guns/],
  ['page_off_map', UI, [['cell[0] >= w.n || cell[1] >= w.n) return null;', 'cell[0] > w.n || cell[1] > w.n) return null;']], 'page', /^page: off the map, nothing|^page: by day/],
  ['page_no_row', 'src/ui/startMenu.ts', [["...(s.night === undefined ? [] : [{ id: 'sm-times'", "...(true ? [] : [{ id: 'sm-times'"]], 'page', /^page: the setup page has a 時間 row/],
  ['page_url', K, [["let night = canNight ? time27(q.get('night'), canDusk, canCycle) : 0;", 'let night = 0;']], 'page', /^page: \?night=1 opens on night/],
  ['page_forget', K, [['...(night || keptNight ? { night: night || keptNight } : {}), ', '']], 'page', /^page: night is remembered/],
  ['page_restore', K, [["  if (s.night && V.r1026) q.set('night', String(s.night));", '']], 'page', /^page: and restored into the address/],
  ['page_valve_url', K, [["const canNight = valves(q).r1026,", 'const canNight = true,']], 'page', /^page: valve off ignores night=1/],
  // 畫面
  ['look_always', V, [["const dark = 100 - light27(w), night = dark > 0;", "const dark = 100, night = true;"]], 'look', /^look: a day game changes nothing and adds nothing/],
  ['look_bright', V, [['hemi: 0.42,', 'hemi: 0.9,']], 'look', /^look: noticeably darker/],
  ['look_lights', V, [['export const LIGHTS26 = 4;', 'export const LIGHTS26 = 8;']], 'look', /^look: four point lights/],
  ['look_no_dot', V, [['m.visible = true; m.position.set', 'm.visible = false; m.position.set']], 'look', /^look: a dot per flare/],
  ['look_oldest', V, [['const f = list[list.length - 1 - i],', 'const f = list[i],']], 'look', /^look: the newest flare gets the first light/],
  ['look_still', V, [['const y = FLARE_LOOK26.top - FLARE_LOOK26.drop * Math.min(1, age / life);', 'const y = FLARE_LOOK26.top;']], 'look', /^look: the flare sinks/],
  ['look_no_fade', V, [['const fade = Math.min(1, left / FLARE_LOOK26.fade),', 'const fade = 1,']], 'look', /^look: it dims in the last seconds/],
  ['look_stays_dark', V, [['if (dark !== this.dark) { this.dark = dark; this.night = night; this.look(dark); }', 'if (dark > this.dark) { this.dark = dark; this.night = night; this.look(dark); }']], 'look', /^look: back to a day game restores the day light/],
  ['look_rebuild', V, [['if (w.rules?.night && !this.dots.length) this.build();', 'if (w.rules?.night) this.build();']], 'look', /^look: the newest four get a light/],
  // 接線
  ['main_cycle', M, [["ammo === 'smoke' && V.r1026 && w.rules?.night ? 'flare' : 'he'; if (ammo !== 'he') fireMode = true; },", "'he'; if (ammo !== 'he') fireMode = true; },"]], 'wiring', /^wiring: the ammo key cycles through flare at night/],
  ['main_hud', M, [['fireMode, ammo, night: V.r1026 && !!w.rules?.night, clock:', 'fireMode, ammo, clock:']], 'wiring', /^wiring: the HUD knows it is night/],
  ['battle_off', 'src/render/battle.ts', [[' this.nt26.paint(w);', '']], 'wiring', /^wiring: the battle view paints the night/],
  ['route_off', 'src/ui/smoke.ts', [['  const f26 = flareRoute26(w, selected, fireMode, ammo, hit); if (f26 !== undefined) return f26;', '']], 'wiring', /^wiring: the order route asks the flare route first/],
  ['note_off', 'src/ui/tech50.ts', [['return hint1010(w) ?? note26(w) ?? note56(w);', 'return hint1010(w) ?? note56(w);']], 'wiring', /^wiring: the hint line ends with the night note/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1026 = /(^|&)noR1026=/.test(full1025) ? full1025 :', 'const full1026 = full1025; const unused1026 = /(^|&)noR1026=/.test(full1025) ? full1025 :']], 'wiring', /^wiring: the cdp valve chain adds noR1026=1/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/night1026.mjs'), path.join(temp, 'tests/night1026.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1026_FROM;
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1026_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/night1026.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED night1026/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`night1026: ${cases.length} negative controls OK`);
