// R1018 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/campaign1018.mjs 的那一群）。卡面驗收 11。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1018-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const C = 'src/sim/campaign1018.ts', L = 'src/sim/landing1015.ts', S = 'src/sim/step.ts', W = 'src/sim/world.ts', U = 'src/ui/campaign1018.ts', M = 'src/main.ts';
const cases = [
  // 開關：stage 只收 1–3、step 有傳下去、連線與帶兵只收對的
  ['stage_ignored', L, [['if (st) start18(w, st, carried);', '']], 'flag', /^flag: stages 1, 2 and 3 are stored/],
  ['stage_loose', L, [['const st = !ev && (stage === 1 || stage === 2 || stage === 3) ? stage : 0', 'const st = !ev && (stage === 1 || stage == 2 || stage === 3) ? stage : 0']], 'flag', /^flag: stage "2" stores nothing/],
  ['stage_dropped', S, [['startLanding(w, c.drop, c.hd, c.stage, c.carry, c.evac);', 'startLanding(w, c.drop, c.hd, undefined, c.carry, c.evac);']], 'flag', /^flag: stages 1, 2 and 3 are stored/],
  ['carry_dropped', S, [['startLanding(w, c.drop, c.hd, c.stage, c.carry, c.evac);', 'startLanding(w, c.drop, c.hd, c.stage, undefined, c.evac);']], 'flag', /^flag: carry is taken on stage 2 only when sent/],
  ['hg_without_hd', C, [['(hd === 1 || !KINDS17.includes(k))', '(hd === 1 || true)']], 'flag', /^flag: a Home Guard carried without hd is refused/],
  ['zombie_carried', C, [['k !== UK_ZOMBIE && k !== UK_BARGE', 'k !== UK_BARGE']], 'flag', /^flag: a zombie is not a carried unit/],
  ['net_open', 'src/sim/commandCheck.ts', [["if (c.t === 'landing' && !stageCmdOk18(c)) return false;", '']], 'flag', /^flag: the net refuses stage 0/],
  ['net_carry_stage1', C, [['carry === undefined || ((stage === 2 || stage === 3) &&', 'carry === undefined || ((stage === 1 || stage === 2 || stage === 3) &&']], 'flag', /^flag: the net refuses carry on stage 1/],
  ['net_carry_41', C, [['carry.length <= CARRY18 &&', 'carry.length <= CARRY18 + 1 &&']], 'flag', /^flag: the net refuses 41 carried/],
  // 段的表
  ['bridge_far', C, [['export const BRIDGE18 = 7;', 'export const BRIDGE18 = 6;']], 'table', /^table: each stage plays the waves and starts with the foes on the card/],
  ['beach_far', C, [['export const BEACH18 = 1;', 'export const BEACH18 = 2;']], 'table', /^table: each stage plays the waves and starts with the foes on the card/],
  ['bridge_mix', C, [['bridge(2, [I, I, M, G])', 'bridge(2, [I, I, M, M])']], 'table', /^table: each stage plays the waves and starts with the foes on the card/],
  ['stage3_waves', C, [['[5, 8, [beach(0', '[6, 8, [beach(0']], 'table', /^table: each stage plays the waves and starts with the foes on the card/],
  ['stage_name', C, [["'停止線']", "'防線']"]], 'table', /^table: the three stages are/],
  ['carry_cap', C, [['export const CARRY18 = 40;', 'export const CARRY18 = 30;']], 'table', /^table: at most 40 carried/],
  // 開局
  ['start_wave', C, [['s.stage = stage as 1 | 2 | 3; s.wave = first;', 's.stage = stage as 1 | 2 | 3;']], 'start', /^start: stage 2 starts at wave 4/],
  ['foes_missing', C, [['for (const [cx, cz, kinds] of foes) kinds.forEach', 'for (const [cx, cz, kinds] of foes.slice(1)) kinds.forEach']], 'start', /^start: stage 2 starts with the card's foes/],
  ['foes_spread', C, [['x0 = cx + o, z0 = cz - o', 'x0 = cx + o, z0 = cz + o']], 'start', /^start: stage 2 — every one fresh and idle/],   // 排歪了就站進碉堡的射程：開局那一步就開火
  // 守著
  ['no_hold', L, [['const hold = hold18(s) || ', 'const hold = ']], 'hold', /^hold: before the stage's first wave sails, the paratroopers stay put/],
  ['hold_forever', C, [['!!s.stage && s.wave === STAGES18[s.stage - 1][0];', '!!s.stage;']], 'hold', /^hold: once the wave is ashore, they push for the HQ/],
  // 帶兵
  ['carry_order', C, [['spawn(w, SIDE_PLAYER, kinds[i], spots[i][0], spots[i][1]);', 'spawn(w, SIDE_PLAYER, kinds[placed - 1 - i], spots[i][0], spots[i][1]);']], 'carry', /^carry: the carried units are the carry, in order/],
  ['carry_keeps_company', C, [['spots.push([cellOf(u.x), cellOf(u.z)]); kill(u); cut++;', 'spots.push([cellOf(u.x), cellOf(u.z)]); cut++;']], 'carry', /^carry: the armoured company is gone/],
  ['carry_counted_lost', L, [['const [c, n] = carry18(w, take); cut += c; carried = n;', 'const [c, n] = carry18(w, take); carried = n;']], 'carry', /^carry: the removed company is not counted as lost/],
  ['carry_wrecks', L, [['if (s.carried !== undefined) return u.side === SIDE_ENEMY || u.id <= s.from - s.carried;', '']], 'carry', /^carry: the removed company is not drawn as wrecks/],
  ['carry_cmd_dropped', C, [['{ carry: w.units.slice(s.from - s.carried, s.from).map(u => u.kind) }', '{}']], 'carry', /^carry: the page reads the command back off the world/],
  // 勝負
  ['win_whole', L, [['if (s.wave >= last18(s, WAVES15.length) && !s.boats', 'if (s.wave >= WAVES15.length && !s.boats']], 'win', /^win: stage 1 held by a defence that keeps producing/],
  // 存檔
  ['save_unchecked', L, [['if (!land18Ok(l)) return false;', '']], 'save', /^save: refused — stage 0/],
  ['save_loose', C, [['if (st !== 1 && st !== 2 && st !== 3) return false;', 'if (st != 1 && st != 2 && st != 3) return false;']], 'save', /^save: refused — stage "2"/],
  ['save_carried_stage1', C, [['((st === 2 || st === 3) && Number.isInteger(c)', '(Number.isInteger(c)']], 'save', /^save: refused — carried on stage 1/],
  ['save_wave_early', C, [['return wave >= first && wave <= last &&', 'return wave <= last &&']], 'save', /^save: refused — a wave before the stage/],
  // 雜湊
  ['hash_no_stage', W, [['if (l.stage) f.int(0x5347).int(l.stage).int(l.carried ?? -1);', '']], 'hash', /^hash: the stage and the carried count are folded/],
  ['hash_no_carried', W, [['.int(l.stage).int(l.carried ?? -1);', '.int(l.stage);']], 'hash', /^hash: the stage and the carried count are folded/],
  // 頁面的純函式
  ['progress_stage1_carry', U, [['(p.stage === 1 && p.carry.length) || ', '']], 'page', /^page: progress — stage 1 with a carry reads as none/],
  ['args_any_stage', U, [['return st >= 2 && p?.stage === st ? [st, p.carry] : [st];', 'return st >= 2 && p ? [st, p.carry] : [st];']], 'page', /^page: the stored carry goes only to its own stage/],
  ['first_keeps_progress', U, [['writeProgress18(n === 1 ? null : { v: 1, stage: n, carry: carry ?? [] });', 'writeProgress18({ v: 1, stage: n, carry: carry ?? [] });']], 'page', /^page: 從第 1 段 clears the progress/],
  ['survivors_uncapped', U, [['.slice(0, CARRY18).map(u => u.kind)', '.map(u => u.kind)']], 'page', /^page: at most 40 survivors are handed on/],
  ['status_whole', 'src/ui/zombiesMode.ts', [['第 ${l.wave - span15(l)[0]}／${span15(l)[1] - span15(l)[0]} 波', '第 ${l.wave}／8 波']], 'page', /^page: the status line counts the stage's waves/],
  ['report_whole', 'src/ui/report.ts', [['waves: span15(w.landing)[1] - span15(w.landing)[0],', 'waves: 8,']], 'page', /^page: the report counts the stage's waves/],
  ['start_text_plain', 'src/ui/startOrder.ts', [[': stage ? stageGoal18(stage, zombies === \'drop\') : ', ': false ? stageGoal18(stage, zombies === \'drop\') : ']], 'page', /^page: the start order names the stage and its opening/],
  ['menu_skips_coast', 'src/ui/startMenu.ts', [["(to === 'campaign' ? from === 'landing' : to === 'landing') ? 'campaign-pick' : 'landing-pick'", "'campaign-pick'"]], 'page', /^page: the menu reaches the campaign through the coast key/],
  // 頁面的接線
  ['valve_ignored', M, [['...landingArgs18(q, V.r1018)', '...landingArgs18(q, true)']], 'wiring', /^wiring: the page starts the stage from the URL and the progress, only with the R1018 valve/],
  ['record_drops_stage', M, [["issue({ t: 'landing', ...landCmd18(w), ", "issue({ t: 'landing', "]], 'wiring', /^wiring: the record carries the stage and the carry/],
  ['key_always', M, [['...(V.r1015 && V.r1018 ? { campaign:', '...(V.r1015 ? { campaign:']], 'wiring', /^wiring: the coast key closes the campaign; the campaign key follows the valve/],
  ['valve_stuck', 'src/valves.ts', [["get r1018() { return on('1018'); }", 'get r1018() { return true; }']], 'wiring', /^wiring: \?noR1018=1 turns it off/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1018 = /(^|&)noR1018=/.test(full1017) ? full1017 :', 'const full1018 = full1017; const unused1018 = /(^|&)noR1018=/.test(full1017) ? full1017 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1018=1/],
  ['report_no_retry', 'src/ui/reportView.ts', [['<button id="rp-next">下一段：${STAGE_NAMES18[st]}</button><button id="rp-again">重打這一段</button>', '<button id="rp-next">下一段：${STAGE_NAMES18[st]}</button>']], 'wiring', /^wiring: the report offers 下一段, 重打這一段 and 從第 1 段/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/campaign1018.mjs'), path.join(temp, 'tests/campaign1018.mjs'));
  fs.copyFileSync(path.join(root, 'index.html'), path.join(temp, 'index.html'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1018_FROM;   // 本機接著跑：R1018_FROM=<突變名> 從那一個開始
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1018_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/campaign1018.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED campaign1018/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`campaign1018: ${cases.length} negative controls OK`);
