// R1017 在獨立副本故意弄壞每一處；每一處都要先紅在指定的那一句（只跑 tests/homeDefence1017.mjs 的那一群）。卡面驗收 10。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = 'r1017-negative-';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), PART));
const H = 'src/sim/homeDefence1017.ts', L = 'src/sim/landing1015.ts', S = 'src/sim/step.ts', W = 'src/sim/world.ts', E = 'src/sim/eco.ts', M = 'src/main.ts';
const cases = [
  // 開關：只收 hd＝1、連線只收整數、step 有傳下去
  ['hd_ignored', L, [['if (hd === 1) startHome17(w);', '']], 'flag', /^flag: hd 1 is stored/],
  ['hd_any', L, [['if (hd === 1) startHome17(w);', 'if (hd) startHome17(w);']], 'flag', /^flag: hd 0, hd 2 or no hd store nothing/],
  ['hd_dropped', S, [['startLanding(w, c.drop, c.hd, c.stage, c.carry, c.evac);', 'startLanding(w, c.drop, undefined, c.stage, c.carry, c.evac);']], 'flag', /^flag: hd 1 is stored/],
  ['net_open', 'src/sim/commandCheck.ts', [["case 'landing': return optInt(c.drop) && optInt(c.hd);", "case 'landing': return optInt(c.drop);"]], 'flag', /^flag: the net refuses a hd that is not an integer/],
  ['produce_open', E, [['if ((kind === UK_HG || kind === UK_CARRIER) && w.landing?.hd !== 1) return;', '']], 'flag', /^flag: coastal defence without hd cannot produce/],
  ['reason_open', 'src/ui/productionBlockReason.ts', [["if ((kind === UK_HG || kind === UK_CARRIER) && w.landing?.hd !== 1) return '只在海岸防守';", '']], 'flag', /^flag: coastal defence without hd greys them out/],
  // 兵種表
  ['hg_hp', W, [["{ name: '本土防衛隊', hp: 40,", "{ name: '本土防衛隊', hp: 41,"]], 'table', /^table: 本土防衛隊 is the card's row/],
  ['hg_sight', W, [['sight: 8 * SUB, armor: 100, radius: 0, cost: 12,', 'sight: 7 * SUB, armor: 100, radius: 0, cost: 12,']], 'table', /^table: 本土防衛隊 is the card's row/],
  ['carrier_speed', W, [["{ name: '布倫機槍車', hp: 45, speed: 30,", "{ name: '布倫機槍車', hp: 45, speed: 32,"]], 'table', /^table: 布倫機槍車 is the card's row/],
  ['carrier_cost', W, [['cost: 18, buildTicks: 130,', 'cost: 17, buildTicks: 130,']], 'table', /^table: 布倫機槍車 is the card's row/],
  ['carrier_closed', W, [['setup: false, openTop: true, mgun: true });', 'setup: false, mgun: true });']], 'table', /^table: 布倫機槍車 is the card's row/],
  ['carrier_armour', 'src/sim/ballistics.ts', [['51: [10, 7, 7]', '51: [10, 8, 7]']], 'table', /^table: the carrier has 10\/7\/7 mm/],
  ['not_on_foot', W, [['|| kind === UK_ZOMBIE || kind === UK_HG;', '|| kind === UK_ZOMBIE;']], 'table', /^table: the Home Guard is stopped by wire like a section/],
  // 開局的四班
  ['no_garrison', H, [['for (const [x, z] of HYTHE_PILLBOXES) {', 'for (const [x, z] of HYTHE_PILLBOXES.slice(1)) {']], 'start', /^start: one Home Guard section in each of the four pillboxes/],
  ['garrison_beside', H, [['x: center(x), z: center(z), hp: UNIT_KINDS[UK_HG].hp,', 'x: center(x + 1), z: center(z), hp: UNIT_KINDS[UK_HG].hp,']], 'start', /^start: one Home Guard section in each of the four pillboxes/],
  ['garrison_hurt', H, [['hp: UNIT_KINDS[UK_HG].hp, alive: true,', 'hp: UNIT_KINDS[UK_HG].hp - 1, alive: true,']], 'start', /^start: each is the player's, at full strength/],
  ['no_spawn_event', H, [["w.events.push({ e: 'spawn', unit: id, x: center(x), z: center(z) });", '']], 'start', /^start: each comes with a spawn event/],
  // 生產
  ['not_producible', E, [['UK_FLAME, UK_HG, UK_CARRIER];', 'UK_FLAME, UK_HG];']], 'produce', /^produce: /],
  // 碉堡：打不動的不耗、打得動的照打、沒有 hd 照舊
  ['shield_off', H, [['=> w.landing?.hd === 1 && UNIT_KINDS[u.kind].dmgBld >> 2 === 0', '=> false && w.landing?.hd === 1 && UNIT_KINDS[u.kind].dmgBld >> 2 === 0']], 'fight', /^fight: with hd a landed section does not stop to fight/],
  ['shield_all', H, [['UNIT_KINDS[u.kind].dmgBld >> 2 === 0 && ', '']], 'fight', /^fight: a tank \(it can hurt a pillbox\) still goes for them/],
  ['shield_without_hd', H, [['=> w.landing?.hd === 1 && UNIT_KINDS', '=> !!w.landing && UNIT_KINDS']], 'same', /^same: without hd a landed section still goes for a section in a pillbox/],
  ['shield_keep_attack', L, [['&& !shielded17(w, u, t)) continue; }', ') continue; }']], 'fight', /^fight: once they are inside, a section already attacking them gives it up/],
  // 審查（獨立審查找到的四項）
  ['shield_rubble', H, [['&& blocks(w, cellOf(t.x), cellOf(t.z)) &&', '&&']], 'fight', /^fight: a section goes for the Home Guard on a knocked-down pillbox/],
  ['shield_any_kind', H, [['UNIT_KINDS[t.kind].garrison && blocks(', 'blocks(']], 'fight', /^fight: only a unit that can garrison is covered/],
  ['shield_hold_keeps', L, [["{ if (hold && u.order === ORD_ATTACK && w.units[u.target - 1] && shielded17(w, u, w.units[u.target - 1])) out.push({ t: 'stop', side: SIDE_ENEMY, ids: [u.id] }); continue; }", 'continue;']], 'fight', /^fight: while a wave is still coming down, a section attacking them also lets go/],
  ['carrier_shells', S, [['k.mgun ? SHELL_SMALL : k.men', 'k.men']], 'fight', /^fight: the carrier fires bullets, not shells \(ap 1/],
  ['carrier_no_mgun', W, [['openTop: true, mgun: true });', 'openTop: true });']], 'table', /^table: the carrier has a machine gun/],
  ['hg_invisible', 'src/render/battle.ts', [[' if (!this.sec89.has(u.kind) && u.kind === UK_HG) nm = this.squad21(u, x, z, simT, col, nm);', '']], 'wiring', /^wiring: with R089 off the Home Guard is still drawn as men/],
  ['hg_cannon_flash', 'src/render/battle.ts', [[' || u.kind === UK_HG || u.kind === UK_CARRIER) {', ') {']], 'wiring', /^wiring: the Home Guard and the carrier get the small-arms muzzle flash/],
  ['shield_pick', L, [['if (shielded17(w, u, t)) continue; ', '']], 'fight', /^fight: with hd a landed section does not stop to fight/],
  // 存檔與雜湊
  ['save_unchecked', L, [['if (!home17Ok(r)) return false;', '']], 'save', /^save: refused — /],
  ['save_hd_any', H, [['if (hd !== undefined && hd !== 1) return false;', '']], 'save', /^save: refused — hd 2 even with no Home Guard about/],
  ['save_units', H, [['if (units.some(u => KINDS17.includes(u?.kind as number))) return false;', '']], 'save', /^save: refused — Home Guard without hd/],
  ['save_queue', H, [['return !(Array.isArray(q) && q.some(', 'return true || !(Array.isArray(q) && q.some(']], 'save', /^save: refused — a Home Guard queued without hd/],
  ['hash_hd', W, [['if (l.hd) f.int(0x4844).int(l.hd);', '']], 'hash', /^hash: hd is folded into the hash/],
  // 頁面的接線
  ['valve_ignored', M, [['startLanding(w, V.r1016 && V.r093 ? 1 : 0, V.r1017 ? 1 : 0, ', 'startLanding(w, V.r1016 && V.r093 ? 1 : 0, 1, ']], 'wiring', /^wiring: the page sends hd only when the R1017 valve is on/],
  ['record_drops_hd', M, [[', ...(w.landing.air ? { drop: 1 } : {}), ...(w.landing.hd ? { hd: 1 } : {}) });', ', ...(w.landing.air ? { drop: 1 } : {}) });']], 'wiring', /^wiring: the record says hd/],
  ['items_always', M, [['...(V.r1017 ? home17Items() : [])', '...home17Items()']], 'wiring', /^wiring: the 本土防衛 group follows the valve/],
  ['valve_stuck', 'src/valves.ts', [["get r1017() { return on('1017'); }", 'get r1017() { return true; }']], 'wiring', /^wiring: \?noR1017=1 turns it off/],
  ['cdp_default', 'tools/cdp.mjs', [['const full1017 = /(^|&)noR1017=/.test(full1016) ? full1016 :', 'const full1017 = full1016; const unused1017 = /(^|&)noR1017=/.test(full1016) ? full1016 :']], 'wiring', /^wiring: tools\/cdp\.mjs opens pages with noR1017=1/],
  ['item_label', 'src/ui/homeDefence1017.ts', [["label: '本土防衛隊'", "label: '民兵'"]], 'wiring', /^wiring: the 本土防衛 group lists the two/],
  ['start_text', 'src/ui/startOrder.ts', [["(hd ? ' 運河的四座碉堡由本土防衛隊守著；", "(false ? ' 運河的四座碉堡由本土防衛隊守著；"]], 'wiring', /^wiring: the start text mentions the Home Guard only with hd/],
];
try {
  for (const d of ['src', 'tools']) fs.cpSync(path.join(root, d), path.join(temp, d), { recursive: true });
  fs.mkdirSync(path.join(temp, 'tests'));
  fs.copyFileSync(path.join(root, 'tests/homeDefence1017.mjs'), path.join(temp, 'tests/homeDefence1017.mjs'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  let on = !process.env.R1017_FROM;   // 本機接著跑：R1017_FROM=<突變名> 從那一個開始
  for (const [name, file, edits, group, message] of cases) {
    if (!(on ||= name === process.env.R1017_FROM)) continue;
    const target = path.join(temp, file), original = fs.readFileSync(target, 'utf8');
    let mutated = original;
    for (const [from, to] of edits) { assert.equal(mutated.split(from).length - 1, 1, `unique ${name} anchor: ${from}`); mutated = mutated.replace(from, to); }
    fs.writeFileSync(target, mutated);
    const r = spawnSync(process.execPath, ['--max-old-space-size=2048', 'tests/homeDefence1017.mjs', group], { cwd: temp, encoding: 'utf8', timeout: 300000 });   // 堆積上限：哪一個突變失控就紅在這裡（R1016 第一輪 CI 出過一次）
    fs.writeFileSync(target, original);
    assert(!r.error && r.status !== 0, `${name}: mutant must fail, ${r.error ?? r.status}`);
    const first = r.stderr.match(/AssertionError[^\r\n]*?: ([^\r\n]+)/)?.[1];
    assert.match(first ?? '', message, `${name}: first red must be the intended assertion; ${r.stderr.slice(0, 600)}`);
    console.log(`RED homeDefence1017/${name}: ${first.slice(0, 150)}`);
  }
} finally {
  const resolved = path.resolve(temp), parent = path.resolve(os.tmpdir()) + path.sep;
  assert(resolved.startsWith(parent) && path.basename(resolved).startsWith(PART));
  try { fs.unlinkSync(path.join(resolved, 'node_modules')); } catch {}
  fs.rmSync(resolved, { recursive: true, force: true });
}
console.log(`homeDefence1017: ${cases.length} negative controls OK`);
