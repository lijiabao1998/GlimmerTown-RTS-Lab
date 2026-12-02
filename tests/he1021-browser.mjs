// R1021 彈種在真的 Chrome（卡面驗收 6）：網址帶擬真（穿甲＋士氣）開局，rules 指令帶 he（跟 parts 一起）；?noR1021=1 不帶；
// 一份帶 he 的電腦對電腦紀錄重播到一發戰車高爆彈還在飛的那一步，跟 Node 雜湊相同（雜湊收砲彈的級）；選中戰車，提示列寫高爆彈的口徑；
// ?noR1021=1 照樣重播；沒有頁面錯誤。R1021_SHOTS=<資料夾> 另外存截圖（戰車高爆彈落地）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, shot, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld, cellOf, SIDE_PLAYER as ME } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { heSpec21 } from '../src/ui/unitSpec.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1021-browser-')), shots = process.env.R1021_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR076=0&noR1020=0&noR1021=0', SEED = 1944;
// 萊伊、擬真＋部位＋高爆、兩邊都交給電腦：Node 先跑出我方第一發還在飛的戰車高爆彈
const LOG = [{ t: 'rules', ap: 1, morale: 2, parts: 1, he: 1 }, { t: 'ai', side: 1, level: 2 }, { t: 'ai', side: 0, level: 2 }].map(cmd => ({ tick: 0, cmd }));
function plan() {
  const w = createWorld(SEED); step(w, LOG.map(c => c.cmd));
  while (w.tick < 6000 && w.winner < 0) {
    step(w, []);
    const s = w.shells.find(s => s.he && s.side === ME && s.t + 1 < s.T);
    if (s) { const u = w.units[s.shooter - 1]; return { tick: w.tick, shooter: u.id, text: heSpec21([u])[0], x: cellOf(s.ex), z: cellOf(s.ez), land: w.tick + s.T - s.t }; }
  }
  return null;
}
const nodeAt = n => hashWorld(runLog(createWorld(SEED), LOG, n));

await runOrSkip('he1021', async () => {
  try {
    const p = plan();
    assert(p?.text, `fixture: seed ${SEED} — one of our tanks fires HE in Node (${JSON.stringify(p)})`);
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12677 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const begin = () => E('(() => { __rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); })()');
      const rules = async () => (await E('__rts.log()')).find(c => c.tick === 0 && c.cmd.t === 'rules')?.cmd ?? null;
      const hint = () => E(`document.getElementById('hint')?.textContent ?? ''`);
      const replay = (n, q) => E(`__rts.pause(true); __rts.playLog(${SEED}, ${JSON.stringify(LOG)}, ${n})`).then(h => assert.equal(h, nodeAt(n), `replay: ${q} — the page replays the HE log to the Node hash at tick ${n}`));

      // 1. 擬真開局：rules 指令帶 parts 與 he
      await open(`${ALL}&ap=1&morale=1&seed=${SEED}`);
      await begin();
      assert.deepEqual(await rules(), { t: 'rules', ap: 1, morale: 2, parts: 1, he: 1 }, 'page: a realism game sends parts and he');

      // 2. 帶 he 的紀錄：一發戰車高爆彈還在飛（雜湊收砲彈的級）；選中開火的那一台，提示列寫口徑
      await replay(p.tick, 'in flight');
      assert.deepEqual(await E(`__rts.select([${p.shooter}])`), [p.shooter], 'fixture: the tank can be selected');
      await frames();
      const h = await hint();
      assert(h.includes(p.text), `page: the selected tank's hint carries "${p.text}" (${h.slice(0, 220)})`);
      await replay(p.land, 'landed');
      if (shots) {
        await E(`__rts.focus(${p.x}, ${p.z}, 1.6); 0`); await frames(); await frames();
        await shot(page, path.join(shots, 'r1021-tank-he.png'));
      }

      // 3. 閥：?noR1021=1 的擬真不帶 he（parts 照帶）；帶 he 的紀錄照樣重播
      const off = ALL.replace('noR1021=0', 'noR1021=1');
      await open(`${off}&ap=1&morale=1&seed=${SEED}`);
      await begin();
      assert.deepEqual(await rules(), { t: 'rules', ap: 1, morale: 2, parts: 1 }, 'valve: ?noR1021=1 starts realism without he');
      await replay(p.tick, 'valve');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`he1021 browser: realism sends he, HE in flight at ${p.tick} from unit ${p.shooter} (${p.text}), lands ${p.land}, valve, replay`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
