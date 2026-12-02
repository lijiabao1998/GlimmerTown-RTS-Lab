// R1014 驗收 2：照 R149 的單人量法（tests/bridgehead-solo.mjs --survey 那一組），對方換成第五版。卡面 docs/tasks/R1014-電腦搶橋.md。
// 每局看到「進圈、同圈、奪回」三件事就停（不用跑到分出勝負），16 局在 CI 上約二十秒。
import assert from 'node:assert/strict';
import { createWorld, UK_LIGHT, UK_OBSERVER } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { BRIDGE_X, BRIDGE_Z, bridgePresence } from '../src/sim/bridgehead.ts';
import { BUILD_KINDS_24, enemyPlan } from '../src/sim/build.ts';
import { applyMap, applyMoreHouses, MAP_HYTHE } from '../src/sim/maps.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const V = Number(process.argv[2] ?? 5);   // 給 ai1014-negative 與對照用：node tests/ai1014-survey.mjs 4 量第四版（R149 量到 0、0、0）

// 驗收 2：照 R149 的單人量法（海斯、種子 1–8、玩家派輕坦克和兩個觀測員去守橋），普通、困難各 8 局：進圈 ≥ 12、同圈 ≥ 8、奪回 ≥ 8（R149 量到第四版 0、0、0）
const tot = { entered: 0, contested: 0, retaken: 0 }, per = [];
let arrived = 0;
const firstOwner = [];
for (const level of [2, 3]) for (let seed = 1; seed <= 8; seed++) {
  const preview = createWorld(seed);
  applyMap(preview, MAP_HYTHE, 1);
  applyMoreHouses(preview);
  const w = createWorld(seed);
  step(w, [{ t: 'map', id: MAP_HYTHE, sym: 1, vegetation: 1, more: 1 }, ...enemyPlan(preview, BUILD_KINDS_24), ECO1014, { t: 'bridgehead' }, { t: 'ai', side: 1, level, v: V }]);
  const ids = w.units.filter(u => u.side === 0 && u.kind === UK_OBSERVER).map(u => u.id).concat(w.units.find(u => u.side === 0 && u.kind === UK_LIGHT).id);
  step(w, [{ t: 'move', side: 0, ids, x: BRIDGE_X, z: BRIDGE_Z }]);
  let mine = false;
  const f = { entered: false, contested: false, retaken: false };
  let first = -1;
  while (w.winner < 0 && w.tick < 24000 && !(f.entered && f.contested && f.retaken)) {   // 三件都看到了就不用跑完
    step(w, []);
    const pres = bridgePresence(w);
    if (pres & 1) mine = true;
    if (first === -1) first = w.bridgehead.owner;
    if (pres & 2) f.entered = true;
    if (pres === 3) f.contested = true;
    if (w.bridgehead.owner === 1) f.retaken = true;   // 電腦佔下（玩家第 1 步就派人去，每局都先到——下面那句守著——所以這就是奪回）
  }
  if (mine) arrived++;
  firstOwner.push(first);
  for (const k of Object.keys(tot)) if (f[k]) tot[k]++;
  per.push(`${level}/${seed}:${+f.entered}${+f.contested}${+f.retaken}@${w.tick}`);
}
assert.equal(arrived, 16, 'survey: fixture — the player reaches the bridge in every battle');
assert.equal(firstOwner.filter(o => o === 0).length, 16, 'survey: fixture — the player takes it first in every battle');
console.log(`  survey: ${JSON.stringify(tot)} of 16 — ${per.join(' ')}`);
assert(tot.entered >= 12, `survey: the computer enters the circle in at least 12 of 16 (${tot.entered})`);
assert(tot.contested >= 8, `survey: both sides in the circle at once in at least 8 of 16 (${tot.contested})`);
assert(tot.retaken >= 8, `survey: the computer takes or retakes the bridge in at least 8 of 16 (${tot.retaken})`);
console.log('OK R1014 survey');
