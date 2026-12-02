// R1020 車輛部位損傷在真的 Chrome（卡面驗收 9）：網址帶擬真（穿甲＋士氣）開局，rules 指令帶 parts；?noR1020=1 不帶；
// 一份帶 parts 的電腦對電腦紀錄重播成 Node 的雜湊；選中壞了部位的車、選中棄車的乘員，提示列寫出來；?noR1020=1 照樣重播；沒有頁面錯誤。
// R1020_SHOTS=<資料夾> 另外存截圖（壞了部位的車、乘員）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, shot, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld, cellOf, UK_CREW, SIDE_PLAYER as ME } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { partsSpec20 } from '../src/ui/unitSpec.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1020-browser-')), shots = process.env.R1020_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR076=0&noR1020=0', SEED = 1944;
// 萊伊、擬真＋部位、兩邊都交給電腦：Node 先跑出我方第一台壞了部位的車、第一組棄車的乘員
const LOG = [{ t: 'rules', ap: 1, morale: 2, parts: 1 }, { t: 'ai', side: 1, level: 2 }, { t: 'ai', side: 0, level: 2 }].map(cmd => ({ tick: 0, cmd }));
function plan() {
  const w = createWorld(SEED); step(w, LOG.map(c => c.cmd));
  let dmg = null, crew = null;
  while (w.tick < 6000 && w.winner < 0 && !(dmg && crew)) {
    step(w, []);
    const d = w.units.find(u => u.alive && u.side === ME && u.pd), c = w.units.find(u => u.alive && u.side === ME && u.kind === UK_CREW);
    if (!dmg && d) dmg = { tick: w.tick, id: d.id, text: partsSpec20([d])[0] };
    if (!crew && c) crew = { tick: w.tick, id: c.id, text: partsSpec20([c])[0] };
  }
  return { dmg, crew };
}
const nodeAt = n => hashWorld(runLog(createWorld(SEED), LOG, n));

await runOrSkip('parts1020', async () => {
  try {
    const { dmg, crew } = plan();
    assert(dmg?.text && crew?.text, `fixture: seed ${SEED} breaks a part and bails a crew on our side in Node (${JSON.stringify({ dmg, crew })})`);
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12676 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const begin = () => E('(() => { __rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); })()');
      const rules = async () => (await E('__rts.log()')).find(c => c.tick === 0 && c.cmd.t === 'rules')?.cmd ?? null;
      const hint = () => E(`document.getElementById('hint')?.textContent ?? ''`);
      const replay = (n, q) => E(`__rts.pause(true); __rts.playLog(${SEED}, ${JSON.stringify(LOG)}, ${n})`).then(h => assert.equal(h, nodeAt(n), `replay: ${q} — the page replays the parts log to the Node hash at tick ${n}`));
      const pick = async id => { assert.deepEqual(await E(`__rts.select([${id}])`), [id], `fixture: unit ${id} can be selected`); await frames(); return hint(); };

      // 1. 擬真開局：rules 指令帶 parts
      await open(`${ALL}&ap=1&morale=1&seed=${SEED}`);
      await begin();
      assert.deepEqual(await rules(), { t: 'rules', ap: 1, morale: 2, parts: 1 }, 'page: a realism game sends parts');

      // 2. 帶 parts 的紀錄：選中壞了部位的車、選中乘員
      await replay(dmg.tick, 'damage');
      const h1 = await pick(dmg.id);
      assert(h1.includes(dmg.text), `page: the selected vehicle's hint carries "${dmg.text}" (${h1.slice(0, 200)})`);
      await replay(crew.tick, 'crew');
      const h2 = await pick(crew.id);
      assert(h2.includes(crew.text) && h2.includes('乘員 1') && h2.includes('點房子進駐'), `page: a selected crew counts its men and can garrison (${h2.slice(0, 220)})`);
      if (shots) {
        const at = runLog(createWorld(SEED), LOG, crew.tick).units[crew.id - 1];
        await E(`__rts.focus(${cellOf(at.x)}, ${cellOf(at.z)}, 1.6); 0`); await frames(); await frames();
        await shot(page, path.join(shots, 'r1020-crew.png'));
      }

      // 3. 閥：?noR1020=1 的擬真不帶 parts；帶 parts 的紀錄照樣重播
      const off = ALL.replace('noR1020=0', 'noR1020=1');
      await open(`${off}&ap=1&morale=1&seed=${SEED}`);
      await begin();
      assert.deepEqual(await rules(), { t: 'rules', ap: 1, morale: 2 }, 'valve: ?noR1020=1 starts realism without parts');
      await replay(crew.tick, 'valve');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`parts1020 browser: realism sends parts, damage at ${dmg.tick} (${dmg.text}), crew at ${crew.tick} (${crew.text}), valve, replay`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
