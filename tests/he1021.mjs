// R1021 彈種（卡面 docs/tasks/R1021-彈種.md）：驗收 1–5 與 7 的模擬部分、頁面的純函式與接線。頁面在 tests/he1021-browser.mjs，負面守衛在 tests/he1021-negative.mjs。
// 用法：node tests/he1021.mjs [群組]（負面守衛只跑一群）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createWorld, hashWorld, center, SUB, UNIT_KINDS, ORD_IDLE, SIDE_PLAYER as ME, SIDE_ENEMY as FOE,
  UK_TANK, UK_INFANTRY, UK_HALFTRACK, UK_HEAVY, UK_HOWITZER, UK_CREW, SHELL_AP, SHELL_HE, SHELL_SMALL,
} from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { applyRules } from '../src/sim/rules.ts';
import { encodeWorld, decodeWorld } from '../src/sim/worldCodec.ts';
import { isCommand } from '../src/sim/commandCheck.ts';
import { HE21, HE_CLASS21, PIERCE21 } from '../src/sim/he1021.ts';
import { rulesCommand, withParts20, withHe21 } from '../src/ui/skirmish.ts';
import { unitSpec, heSpec21 } from '../src/ui/unitSpec.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// 卡面的數字（照抄，不從程式拿）
const CLASS = [[0, 0, 0], [64, 10, 4], [128, 18, 10], [153, 22, 14], [230, 30, 24], [256, 36, 30], [358, 55, 50], [448, 80, 70]];
const KINDS = {
  1: [6, 8, 29], 2: [0, 4, 9, 12, 13, 23, 35, 37, 38], 3: [28, 36],
  4: [10, 14, 16, 18, 21, 24, 25, 26, 30, 31, 33, 34, 39, 40], 5: [15, 19, 32], 6: [17], 7: [20],
};
const NONE = [7, 43];   // 重坦克的 2 磅砲、反戰車小組
// 沒有 he 的局：R1020 分支頭（e2a4316）量的雜湊（scratch 的 pins.mjs；同一份在 R1020 與這張卡上跑出一樣的）
const PINS = {
  village: '8a2e4ec3 d37fdfd1 18d88302 91cad325 fcaa603c 966df18a 7b387466 c5cff3a6 7e868588 3a02a01b de1e4406 976ac181 e9cb8758 c1601676 041d4ca8 5d0a85fb 90dd81a3 bcd8cb8f 2640b2f9 8f788c5d 27f2917e 28ef3e77 dea9c35f 45740fc0 70b034ea f3c95f5b efb19663 91ec5304 45320e13 6efa27f8',
  hythe: '598d0841 2e198a96 0c59550a',
};
const only = process.argv[2];
let groups = 0;
const group = (name, fn) => { if (only && only !== name) return; fn(); groups++; console.log(`ok ${name}`); };
const src = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const run = (w, end, every) => { const h = []; while (w.tick < end && w.winner < 0) { step(w, []); if (w.tick % every === 0) h.push(hashWorld(w)); } return h.join(' '); };
const HYTHE = { t: 'map', id: 5, vegetation: 1, sym: 1 };
// 實驗場：萊伊的開局（我方 1–3 中戰車、4 榴彈砲；敵方 5–7 中戰車、8 榴彈砲），規則帶 he；只留指定的幾台，都不回手
function lab(keep = [1, 5], rules = { ap: 1, he: 1 }) {
  const w = createWorld(7);
  step(w, [{ t: 'rules', ...rules }]);
  for (const u of w.units) { if (!keep.includes(u.id)) { u.alive = false; u.hp = 0; } u.cooldown = 1e9; }
  w.events = [];
  return w;
}
const put = (u, x, z) => { u.x = center(x); u.z = center(z); u.path = []; u.pathIdx = 0; u.order = ORD_IDLE; u.target = 0; };
// 我方 1 號（改成 kind）在第 14 排打敵方 5 號（改成 tk）；回傳第一發砲彈
function shot(kind, tk, rules = { ap: 1, he: 1 }, how = 'attack', gap = 3) {
  const w = lab([1, 5], rules), s = w.units[0], t = w.units[4];
  s.kind = kind; t.kind = tk; t.hp = UNIT_KINDS[tk].hp; put(s, 10, 14); put(t, 10 + gap, 14); s.cooldown = 0;
  step(w, [how === 'attack' ? { t: 'attack', side: ME, ids: [s.id], target: t.id } : { t: 'fireAt', side: ME, ids: [s.id], x: 10 + gap, z: 14 }]);
  for (let i = 0; i < 40; i++) {
    if (w.shells.length) return w.shells[0];
    const hit = w.events.find(e => e.e === 'impact');   // 步槍子彈當步就落地，看落地的事件
    if (hit) return { kind: hit.kind, he: undefined };
    step(w, []);
  }
  return null;
}
// 在 (x, z) 種一發這一步就落地的高爆彈（射手 1 號）
function plant(w, cls, x, z, kind = SHELL_HE) {
  w.shells.push({ id: w.nextShell++, side: ME, kind, shooter: 1, sx: center(2), sz: center(z), ex: x, ez: z, t: 0, T: 1, target: 0, hitBld: 0, ...(cls ? { he: cls } : {}) });
}
const expect = (cls, kind, d) => {
  const [R, unit] = CLASS[cls], raw = Math.floor((unit * (R - d)) / R), pct = UNIT_KINDS[kind].armored ? 10 : 100;
  return d >= R ? 0 : Math.floor((Math.floor((raw * pct) / 100) * UNIT_KINDS[kind].armor) / 100);
};

group('same', () => {
  const v = createWorld(1944); step(v, [{ t: 'rules', ap: 1, morale: 2, parts: 1 }, { t: 'ai', side: 1, level: 2 }, { t: 'ai', side: 0, level: 2 }]);
  assert.equal(run(v, 3000, 100), PINS.village, 'same: a realism-with-parts duel without he hashes as before (Rye)');
  const h = createWorld(4); step(h, [HYTHE, { t: 'rules', ap: 1, morale: 2, parts: 1 }, ECO1014, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
  assert.equal(run(h, 6000, 2000), PINS.hythe, 'same: a realism-with-parts duel without he hashes as before (Hythe, fifth AI)');
});

group('flag', () => {
  const on = he => { const w = createWorld(7); applyRules(w, { he }); return w.rules; };
  assert.deepEqual(on(1), { he: 1 }, 'flag: he 1 alone is a rule set');
  for (const r of [0, 2, -1, '1', true]) assert.equal(on(r), undefined, `flag: he ${JSON.stringify(r)} is not taken`);
  const w = createWorld(7); step(w, [{ t: 'rules', ap: 1, morale: 2, parts: 1, he: 1 }]);
  assert.deepEqual(w.rules, { ap: 1, morale: 2, parts: 1, he: 1 }, 'flag: the rules command carries he next to the others');
  const late = createWorld(7); step(late, []); step(late, [{ t: 'rules', he: 1 }]);
  assert.equal(late.rules, undefined, 'flag: he only on step 0');
  assert(isCommand({ t: 'rules', ap: 1, he: 1 }) && isCommand({ t: 'rules', he: 0 }), 'flag: the net check takes an integer he');
  for (const p of ['1', 1.5, null, true]) assert(!isCommand({ t: 'rules', he: p }), `flag: the net check refuses he ${JSON.stringify(p)}`);
  const a = createWorld(7), b = createWorld(7); step(a, [{ t: 'rules', ap: 1 }]); step(b, [{ t: 'rules', ap: 1, he: 1 }]);
  assert.notEqual(hashWorld(a), hashWorld(b), 'hash: rules.he is in the hash');
});

group('kinds', () => {
  assert.deepEqual(HE_CLASS21.map(r => [...r]), CLASS, 'kinds: the class table is the card\'s');
  assert.equal(PIERCE21, 10, 'kinds: armour in the blast takes a tenth');
  const want = {};
  for (const [c, ks] of Object.entries(KINDS)) for (const k of ks) want[k] = +c;
  assert.deepEqual({ ...HE21 }, want, 'kinds: every gun is in the class the card gives it');
  for (let kind = 0; kind < UNIT_KINDS.length; kind++) {
    const k = UNIT_KINDS[kind], ap = k.range > 0 && !k.indirect && !k.mgun && !(k.men && !k.hollow);
    assert.equal(HE21[kind] !== undefined, ap && !NONE.includes(kind), `kinds: ${k.name} ${ap && !NONE.includes(kind) ? 'carries' : 'carries no'} HE`);
  }
});

group('pick', () => {
  let s = shot(UK_TANK, UK_INFANTRY);
  assert(s && s.kind === SHELL_HE && s.he === 2, `pick: a medium tank fires HE (class 2) at infantry (${JSON.stringify(s)})`);
  s = shot(24, UK_CREW);
  assert(s && s.kind === SHELL_HE && s.he === 4, 'pick: a Sherman fires 75 mm HE at a crew');
  s = shot(UK_TANK, UK_HOWITZER);
  assert(s && s.kind === SHELL_HE && s.he === 2, 'pick: guns are soft — HE');
  s = shot(UK_TANK, UK_TANK);
  assert(s && s.kind === SHELL_AP && s.he === undefined, 'pick: a tank fires AP at a tank');
  s = shot(UK_TANK, UK_HALFTRACK);
  assert(s && s.kind === SHELL_AP && s.he === undefined, 'pick: an open-top half-track is armour — AP');
  s = shot(UK_TANK, UK_INFANTRY, { ap: 1, he: 1 }, 'fireAt');
  assert(s && s.kind === SHELL_HE && s.he === 2, 'pick: firing at the ground is HE');
  s = shot(UK_HEAVY, UK_INFANTRY);
  assert(s && s.kind === SHELL_AP && s.he === undefined, 'pick: the heavy tank\'s 2-pounder has no HE');
  s = shot(43, UK_INFANTRY);
  assert(s && s.kind === SHELL_AP && s.he === undefined, 'pick: the anti-tank team keeps its hollow charge');
  s = shot(UK_INFANTRY, UK_INFANTRY);
  assert(s && s.kind === SHELL_SMALL && s.he === undefined, 'pick: rifles stay rifles');
  s = shot(UK_TANK, UK_INFANTRY, { ap: 1 });
  assert(s && s.kind === SHELL_AP && s.he === undefined, 'pick: without he a tank fires AP at infantry');
  s = shot(UK_HOWITZER, UK_INFANTRY, { ap: 1, he: 1 }, 'attack', 10);   // 榴彈砲最近打 6 格
  assert(s && s.kind === SHELL_HE && s.he === undefined, 'pick: the howitzer\'s HE is its own (no class)');
});

group('splash', () => {
  const w = lab([1, 2, 5, 6]), [, b, e5, e6] = [w.units[0], w.units[1], w.units[4], w.units[5]];
  e5.kind = UK_INFANTRY; e5.hp = UNIT_KINDS[UK_INFANTRY].hp; e6.kind = UK_INFANTRY; e6.hp = UNIT_KINDS[UK_INFANTRY].hp;
  put(w.units[0], 2, 22); put(e5, 12, 22); put(e6, 12, 22); e6.x += 115; put(b, 12, 22); b.z += 100;
  const hp = [e5.hp, e6.hp, b.hp];
  plant(w, 4, e5.x, e5.z); step(w, []);
  assert.deepEqual([hp[0] - e5.hp, hp[1] - e6.hp, hp[2] - b.hp], [expect(4, UK_INFANTRY, 0), expect(4, UK_INFANTRY, 115), expect(4, UK_TANK, 100)], 'splash: 75 mm HE — full at the burst, falling off with distance, armour takes a tenth');
  const ev = w.events.find(e => e.e === 'impact');
  assert(ev && ev.kind === SHELL_HE && ev.r === CLASS[4][0], `splash: the impact event carries the small radius (${JSON.stringify(ev)})`);
  assert(w.crater[22 * w.n + 12] > 0, 'splash: it leaves a crater');
  const f = lab([1, 5]), t = f.units[4]; t.kind = UK_INFANTRY; t.hp = UNIT_KINDS[UK_INFANTRY].hp; put(f.units[0], 2, 22); put(t, 12, 22); t.x += CLASS[2][0];
  const h0 = t.hp; plant(f, 2, center(12), center(22)); step(f, []);
  assert.equal(t.hp, h0, 'splash: outside the radius nothing');
  const big = lab([1, 5]), bt = big.units[4]; bt.kind = UK_INFANTRY; bt.hp = UNIT_KINDS[UK_INFANTRY].hp; put(big.units[0], 2, 22); put(bt, 12, 22); bt.x += 300;
  const b0 = bt.hp; plant(big, 7, center(12), center(22)); step(big, []);
  assert.equal(b0 - bt.hp, expect(7, UK_INFANTRY, 300), 'splash: 152 mm reaches further than the howitzer');
  const m = lab([1, 5], { ap: 1, morale: 2, he: 1 }), mt = m.units[4]; mt.kind = UK_INFANTRY; mt.hp = UNIT_KINDS[UK_INFANTRY].hp; put(m.units[0], 2, 22); put(mt, 12, 22); mt.x += 200;
  plant(m, 4, center(12), center(22)); step(m, []);
  assert((mt.sup ?? 0) > 0, `splash: with morale the blast suppresses (${mt.sup})`);
});

group('house', () => {
  const w = lab([1, 5]), b = w.blds.find(b => b.hp > 0 && b.kind !== undefined && b.w >= 1);
  const x = b.x, z = b.z, hp0 = b.hp;
  put(w.units[0], 2, 22); plant(w, 4, center(x), center(z)); step(w, []);
  assert.equal(hp0 - b.hp, CLASS[4][2], `splash: a house in the burst takes the class's building damage (${hp0} → ${b.hp})`);
  // 射線被房子擋住：在擋住的那一格炸開
  const v = lab([1, 5]), s = v.units[0], t = v.units[4]; t.kind = UK_INFANTRY; t.hp = UNIT_KINDS[UK_INFANTRY].hp;
  const hb = v.blds.find(h => h.hp > 0 && h.x > 6 && h.x < v.n - 6);
  put(s, hb.x - 3, hb.z); put(t, hb.x + hb.w + 2, hb.z); s.cooldown = 0;
  step(v, [{ t: 'attack', side: ME, ids: [s.id], target: t.id }]);
  for (let i = 0; i < 40 && !v.shells.length; i++) step(v, []);
  const sh = v.shells[0];
  assert(sh && sh.kind === SHELL_HE && sh.hitBld === hb.id && sh.target === 0, `block: HE stopped by a house bursts on that house (${JSON.stringify(sh)})`);
});

group('save', () => {
  const w = lab([1, 5]), t = w.units[4]; t.kind = UK_INFANTRY; put(w.units[0], 2, 22); put(t, 12, 22);
  w.shells.push({ id: w.nextShell++, side: ME, kind: SHELL_HE, shooter: 1, sx: center(2), sz: center(22), ex: t.x, ez: t.z, t: 0, T: 6, target: 0, hitBld: 0, he: 4 });
  const back = decodeWorld(encodeWorld(w));
  assert(back && hashWorld(back) === hashWorld(w), 'save: a shell in flight reads back to the same hash');
  for (let i = 0; i < 10; i++) { step(w, []); step(back, []); }
  assert.equal(hashWorld(back), hashWorld(w), 'save: and lands the same');
  const bad = edit => { const o = JSON.parse(JSON.stringify(encodeWorld(w))); o.shells = [{ id: 99, side: 0, kind: SHELL_HE, shooter: 1, sx: 0, sz: 0, ex: 0, ez: 0, t: 0, T: 4, target: 0, hitBld: 0, he: 4 }]; edit(o); return decodeWorld(o); };
  assert(bad(() => {}), 'save: fixture — the edited save reads');
  assert(bad(o => { o.rules.he = 2; }) === null, 'save: he is only 1');
  assert(bad(o => { o.shells[0].he = 8; }) === null, 'save: classes are 1–7');
  assert(bad(o => { o.shells[0].he = 0; }) === null, 'save: no class 0');
  assert(bad(o => { o.shells[0].kind = SHELL_AP; }) === null, 'save: only HE shells carry a class');
  assert(bad(o => { delete o.rules.he; }) === null, 'save: no class without the rule');
  const a = structuredClone(w), b = structuredClone(w); a.shells = [{ ...a.shells[0] ?? {}, id: 1, side: 0, kind: SHELL_HE, shooter: 1, sx: 0, sz: 0, ex: 0, ez: 0, t: 0, T: 4, target: 0, hitBld: 0, he: 4 }]; b.shells = [{ ...a.shells[0], he: 5 }];
  assert.notEqual(hashWorld(a), hashWorld(b), 'hash: the shell\'s class is in the hash');
});

group('page', () => {
  const R = rulesCommand(2, 2, true, true, 2);
  assert.deepEqual(withHe21(withParts20(R, true), true), { t: 'rules', ap: 1, morale: 2, parts: 1, he: 1 }, 'page: realism with both valves sends parts and he');
  assert.deepEqual(withHe21(R, true), { t: 'rules', ap: 1, morale: 2, he: 1 }, 'page: the he valve alone sends he');
  assert.deepEqual(withHe21(R, false), { t: 'rules', ap: 1, morale: 2 }, 'page: without the valve no he');
  assert.equal(withHe21(rulesCommand(2, 2, false, false, 2), true), undefined, 'page: classic never sends he');
  assert.deepEqual(withHe21(rulesCommand(2, 2, true, false, 2), true), { t: 'rules', ap: 1 }, 'page: an old link with only armour on starts exactly that');
  assert.deepEqual(withHe21(rulesCommand(2, 2, false, true, 2), true), { t: 'rules', morale: 2 }, 'page: morale alone sends no he');
  const u = k => ({ kind: k });
  assert.deepEqual(heSpec21([u(24)]), ['高爆 75–76 公釐（半徑 0.9 格）'], 'page: one Sherman — 75 mm and its radius');
  assert.deepEqual([6, 0, 28, 15, 17, 20].map(k => heSpec21([u(k)])[0]), ['高爆 20 公釐（半徑 0.25 格）', '高爆 37–47 公釐（半徑 0.5 格）', '高爆 57 公釐（半徑 0.6 格）', '高爆 85–88 公釐（半徑 1 格）', '高爆 122 公釐（半徑 1.4 格）', '高爆 152 公釐（半徑 1.75 格）'], 'page: each class writes its calibre and radius');
  assert.deepEqual(heSpec21([u(24), u(6), u(24)]), ['高爆：75–76 公釐 2、20 公釐 1'], 'page: a mix counts each class, biggest first');
  assert.deepEqual(heSpec21([u(UK_HEAVY), u(UK_INFANTRY)]), [], 'page: nothing with HE, nothing written');
  const w = lab([1, 5]); w.units[0].kind = 24;
  assert(unitSpec(w, new Set([1])).includes('高爆 75–76 公釐（半徑 0.9 格）'), 'page: the unit line carries the HE');
  const o = lab([1, 5], { ap: 1 }); o.units[0].kind = 24; assert(!unitSpec(o, new Set([1])).includes('高爆'), 'page: without the rule no HE text');
  const h = lab([1, 5], { he: 1 }); h.units[0].kind = 24; assert(unitSpec(h, new Set([1])).includes('高爆 75–76 公釐'), 'page: he alone (no armour, no morale) still writes the line');
});

group('duel', () => {
  for (const seed of [1, 4]) {
    const w = createWorld(seed); step(w, [HYTHE, { t: 'rules', ap: 1, morale: 2, parts: 1, he: 1 }, ECO1014, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }]);
    const seen = new Set(); let he = 0;
    while (w.winner < 0 && w.tick < 24000) { step(w, []); for (const s of w.shells) if (!seen.has(s.id)) { seen.add(s.id); if (s.he) he++; } }
    assert(w.winner === 0 || w.winner === 1, `duel: seed ${seed} ends in a win (tick ${w.tick})`);
    assert(he > 0, `duel: seed ${seed} — tanks fire HE (${he})`);
  }
});

group('wiring', () => {
  const lines = f => src(f).split('\n').length - (src(f).endsWith('\n') ? 1 : 0);
  assert.deepEqual([lines('src/main.ts'), lines('src/render/battle.ts')], [670, 1194], 'wiring: neither hub grew (main.ts 670, battle.ts 1194)');
  assert(src('src/render/battle.ts').includes('const indirect = (s.kind === SHELL_HE && !s.he) || s.kind === SHELL_SMOKE;'), 'wiring: tank HE flies flat, not as a howitzer arc');
  assert(src('src/ui/unitSpec.ts').includes('if (w.rules?.he) parts.push(...heSpec21(sel));'), 'wiring: the unit line asks for the HE');
  assert(src('src/ui/skirmish.ts').includes('const cmd = withHe21(withParts20(rulesCommand(s.force, s.supply, s.ap, s.morale, valves(q).r075 ? 2 : 1), valves(q).r1020), valves(q).r1021);'), 'wiring: the setup sends he behind the valve');
  assert(/get r1021\(\) \{ return on\('1021'\); \}/.test(src('src/valves.ts')), 'wiring: the valve exists');
  const cdp = src('tools/cdp.mjs');
  assert(cdp.includes("const full1021 = /(^|&)noR1021=/.test(full1020) ? full1020 : `${full1020 ? full1020 + '&' : ''}noR1021=1`;") && /const full1022 = [^\n]*full1021/.test(cdp) && /const full1023 = [^\n]*full1022/.test(cdp) && /const full1024 = [^\n]*full1023/.test(cdp) && /const full1025 = [^\n]*full1024/.test(cdp) && /const full1026 = [^\n]*full1025/.test(cdp) && /const full1027 = [^\n]*full1026/.test(cdp) && /const full056 = [^\n]*full1027/.test(cdp) && /const full1028 = [^\n]*full056/.test(cdp) && /const full1029 = [^\n]*full1028/.test(cdp) && /const full1030 = [^\n]*full1029/.test(cdp) && /const full1031 = [^\n]*full1030/.test(cdp) && /const full1032 = [^\n]*full1031/.test(cdp) && /const full1033 = [^\n]*full1032/.test(cdp) && /const full1034 = [^\n]*full1033/.test(cdp) && /const full1035 = [^\n]*full1034/.test(cdp) && /const full1036 = [^\n]*full1035/.test(cdp) && /url87 = [^\n]*full1036/.test(cdp), 'wiring: tools/cdp.mjs opens pages with noR1021=1 unless a guard says otherwise');
});
assert(groups > 0, `no group named ${only}`);
console.log(`he1021: ${groups} group(s) OK`);
void FOE;
