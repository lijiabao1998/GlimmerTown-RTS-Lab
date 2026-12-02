// R1014 電腦第五版在真的 Chrome：海斯的單人新局送 bridgehead 與 ai v＝5；?noR1014=1 不送 bridgehead、送 v＝4；閥關著時，帶 v＝5 的紀錄照樣重播成 Node 的雜湊。卡面驗收 5。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld, ORD_MOVE } from '../src/sim/world.ts';
import { runLog } from '../src/sim/step.ts';
import { BRIDGE_X, BRIDGE_Z } from '../src/sim/bridgehead.ts';
import { START_TICKS, inCircle } from '../src/sim/ai1014.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1014-browser-'));
await runOrSkip('ai1014', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12650 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const start = async q => { await open(q); await E('__rts.pause(true); __rts.startBattle(); __rts.pause(true); 0'); const lg = await E('__rts.log()'); return { ai: lg.find(c => c.cmd.t === 'ai')?.cmd, point: lg.some(c => c.cmd.t === 'bridgehead') }; };
      const on = await start('noR1014=0&noR1005=0&map=hythe&seed=1944');
      assert.deepEqual([on.ai?.v, on.point], [5, true], `page: a new single-player Hythe battle opens the bridgehead and hands the enemy to the fifth version (${JSON.stringify(on)})`);
      const off = await start('noR1014=1&noR1005=0&map=hythe&seed=1944');
      assert.deepEqual([off.ai?.v, off.point], [4, false], `valve: ?noR1014=1 hands it to the fourth version and keeps the bridgehead to versus (${JSON.stringify(off)})`);
      const v3 = await start('noR1014=0&noR1005=1&map=hythe&seed=1944');
      assert.deepEqual([v3.ai?.v, v3.point], [3, false], `valve: with the fourth version turned off (?noR1005=1) there is no fifth version either, so no bridgehead (${JSON.stringify(v3)})`);
      const rye = await start('noR1014=0&noR1005=0&seed=1944');
      assert.deepEqual([rye.ai?.v, rye.point], [5, false], `page: other maps get the fifth version but no bridgehead (${JSON.stringify(rye)})`);
      const dflt = await start('map=hythe&seed=1944');
      assert.equal(dflt.point, false, 'valve: tools/cdp.mjs opens pages with noR1014=1 unless a guard asks for R1014');
      // 閥關著時重播一份帶 v＝5 的紀錄（海斯帶據點，過了三分鐘、第五版已經派人去橋）：跟 Node 同一個雜湊
      const until = START_TICKS + 600, lg = [{ t: 'map', id: 5, vegetation: 1, sym: 1 }, ECO1014, { t: 'bridgehead' }, { t: 'ai', side: 1, level: 3, v: 5 }, { t: 'ai', side: 0, level: 3, v: 4 }].map(cmd => ({ tick: 0, cmd }));
      const node = runLog(createWorld(1944), lg, until);
      assert(node.units.some(u => u.alive && u.side === 1 && (inCircle(u) || (u.order === ORD_MOVE && u.tx === BRIDGE_X && u.tz === BRIDGE_Z))), 'replay: fixture — by then the fifth version has someone going to or on the bridge in Node');
      await open('noR1014=1&seed=1944');
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(lg)}, ${until})`), hashWorld(node), 'replay: with ?noR1014=1 a log with v 5 replays to the Node hash');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`ai1014 browser: Hythe v ${on.ai.v} + bridgehead, valve v ${off.ai.v} without, replay ${hashWorld(node)}`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
