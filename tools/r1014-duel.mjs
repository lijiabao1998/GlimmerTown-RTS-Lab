// R1014 電腦第五版的量測（不進 CI）：海斯（地圖 5，對稱）帶西海斯橋頭據點，第五版對第四版。
// 用法：node tools/r1014-duel.mjs [--seeds 21-40] [--level 3] [--a 5] [--b 4] [--ticks 24000] [--rows]
//   每個種子跑兩局（a 在右下、a 在左上），數 a 贏幾局；另記雙方佔橋的步數、從橋拿到的補給（駐守滿 10 秒的次數）、雙方同圈的步數；
//   時間到還沒分勝負的，比誰手上的東西多（活著的單位的造價加上沒花的補給），記在 timeout_lead。
import { createWorld, UNIT_KINDS } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { bridgePresence, SUPPLY_TICKS } from '../src/sim/bridgehead.ts';
import { ECO } from './duel.mjs';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : process.argv[i + 1]; };
const [lo, hi] = String(arg('seeds', '21-40')).split('-').map(Number), lv = Number(arg('level', 3)), TICKS = Number(arg('ticks', 24000));
const va = Number(arg('a', 5)), vb = Number(arg('b', 4)), rows = process.argv.includes('--rows');
export const ECO1014 = { ...ECO, mg: 2, sw: 2, tp: 2, pla: 1, air: 1, tech: 1, end: 1, br: 1, bag: 1, mine: 1, hq11: 1 };   // 跟 R149 的單人量法同一組

export function battle(seed, aSide, opts = {}) {
  const w = createWorld(seed), bSide = 1 - aSide, vOf = s => (s === aSide ? opts.va ?? va : opts.vb ?? vb), level = opts.lv ?? lv;
  step(w, [{ t: 'map', id: 5, vegetation: 1, sym: 1 }, ECO1014, { t: 'bridgehead' }, { t: 'ai', side: 1, level, v: vOf(1) }, { t: 'ai', side: 0, level, v: vOf(0) }]);
  const own = [0, 0], solo = [0, 0], st = { contested: 0, entered: [-1, -1] };
  const t0 = performance.now();
  while (w.winner < 0 && w.tick < (opts.ticks ?? TICKS)) {
    step(w, []);
    const p = w.bridgehead, pres = bridgePresence(w);
    if (p.owner >= 0) own[p.owner]++;
    if (pres === 3) st.contested++;
    for (const s of [0, 1]) { if ((pres & (1 << s)) && st.entered[s] < 0) st.entered[s] = w.tick; if (p.owner === s && pres === 1 << s) solo[s]++; }
  }
  const pick = arr => [arr[aSide], arr[bSide]];
  const worth = s => w.units.reduce((t, u) => t + (u.alive && u.side === s ? UNIT_KINDS[u.kind].cost : 0), 0) + (w.eco?.supply[s] ?? 0);
  return { seed, aSide, winner: w.winner === aSide ? 'a' : w.winner === bSide ? 'b' : w.winner === 2 ? 'draw' : 'timeout', ticks: w.tick, ms: Math.round(performance.now() - t0),
    own: pick(own), supply: pick(solo).map(t => Math.floor(t / SUPPLY_TICKS)), entered: pick(st.entered), contested: st.contested, worth: pick([worth(0), worth(1)]) };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) {
  const out = [];
  for (let s = lo; s <= (hi ?? lo); s++) for (const aSide of [0, 1]) { const r = battle(s, aSide); out.push(r); if (rows) console.log(JSON.stringify(r)); }
  const n = k => out.filter(r => r.winner === k).length, decided = n('a') + n('b');
  const sum = (f, i) => out.reduce((t, r) => t + r[f][i], 0), tick = out.reduce((t, r) => t + r.ticks, 0);
  console.log(JSON.stringify({ map: 5, level: lv, a: va, b: vb, games: out.length, a_wins: n('a'), b_wins: n('b'), timeout: n('timeout'), draw: n('draw'), timeout_lead: [out.filter(r => r.winner === 'timeout' && r.worth[0] > r.worth[1]).length, out.filter(r => r.winner === 'timeout' && r.worth[1] > r.worth[0]).length], a_rate: decided ? +(n('a') / decided).toFixed(3) : null,
    own_share: [+(sum('own', 0) / tick).toFixed(3), +(sum('own', 1) / tick).toFixed(3)], bridge_supply: [sum('supply', 0), sum('supply', 1)],
    a_entered: out.filter(r => r.entered[0] >= 0).length, b_entered: out.filter(r => r.entered[1] >= 0).length, contested_ticks: out.reduce((t, r) => t + r.contested, 0),
    ms_mean: Math.round(out.reduce((t, r) => t + r.ms, 0) / out.length), ticks_mean: Math.round(tick / out.length) }));
}
