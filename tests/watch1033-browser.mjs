// R1033 警報在真的 Chrome（卡面驗收 6）：開始選單的「突襲」開打，紀錄的 raid 帶 watch: 1；狀態列「沒被發現」與開局說明；
// 網址 mode=raid 直開、放著不動打到戰報（警報那一段）；一份電腦對電腦的警報紀錄重播三次（警報前、警報後、援兵到了），雜湊與狀態列照 Node；
// ?noR1033=1 新局的 raid 不帶 watch、帶 watch 的紀錄照樣重播成 Node 的雜湊；沒有頁面錯誤。R1033_SHOTS=<資料夾> 另外存截圖（巡邏、警報、戰報）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, sleep, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { HELP33 } from '../src/sim/watch1033.ts';
import { raidLine32 } from '../src/ui/raid1032.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1033-browser-')), shots = process.env.R1033_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR1023=0&noR1032=0&noR1033=0&noR1014=0&noR1005=0';   // R1023 開著：戰報與說明蓋在側邊鍵上面；R1014、R1005 開著：敵方是新局預設的第五版電腦（巡邏與援兵只歸第五版管）
const finish = (seed, log) => { const w = runLog(createWorld(seed), log, 1); while (w.winner < 0 && w.tick < 40000) step(w, []); return w; };
// 萊伊、帶警報的突襲、電腦對電腦：Node 先找警報那一步，挑三個重播點
const LOG = [{ t: 'map', id: 1 }, ECO1014, { t: 'raid', watch: 1 }, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }].map(cmd => ({ tick: 0, cmd }));
function plan(seed) {
  const w = createWorld(seed); step(w, LOG.map(c => c.cmd));
  const v = w.raid.watch, out = { patrol: v.patrols[0], gun: w.raid.guns[0] };
  while (w.tick < 18000 && w.winner < 0 && v.at < 0) step(w, []);
  if (v.at < 0) return null;
  const at = v.at, points = [Math.max(1, at - 100), at + 100, at + HELP33 + 40];
  out.at = at; out.ax = v.ax; out.az = v.az;
  out.lines = points.map(t => { const r = runLog(createWorld(seed), LOG, t); return { tick: t, line: raidLine32(r), hash: hashWorld(r), over: r.winner >= 0 }; });
  return out.lines.every(l => !l.over) ? out : null;
}

await runOrSkip('watch1033', async () => {
  try {
    const p = plan(1944);
    assert(p, 'fixture: in Node the alarm goes up on Rye and the help arrives while the raid still runs');
    assert(p.lines[0].line.includes('沒被發現') && p.lines[1].line.includes('警報！援兵') && p.lines[2].line.includes('援兵到了'), `fixture: the three replay points read 沒被發現, 警報, 援兵到了 (${p.lines.map(l => l.line).join(' | ')})`);
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12690 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); const o = document.getElementById('start-order')?.textContent ?? ''; __rts.pause(true); __rts.stepN(1); return o; })()");
      const raidCmd = async () => (await E('__rts.log()')).find(c => c.tick === 0 && c.cmd.t === 'raid')?.cmd;
      const report = () => E(`({shown: __rts.report().shown, title: document.querySelector('#report h2')?.textContent ?? '', survival: document.querySelector('#report .survival')?.textContent ?? ''})`);
      const replay = async t => E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${t})`);

      // 1. 開始選單：選「突襲」開打，紀錄的 raid 帶 watch: 1；狀態列「沒被發現」；開局說明多巡邏與援兵那一句
      await open(`${ALL}&seed=1944`, { menu: true });
      await press('sm-mode-raid'); await press('sm-start'); await press('bb-start');
      const o1 = await E(`document.getElementById('start-order')?.textContent ?? ''`);
      assert.deepEqual(await raidCmd(), { t: 'raid', watch: 1 }, 'menu: the battle log sends raid with watch 1');
      assert.match(await hud(), /突襲 · 砲 3／3 · 突擊隊 6／6 · 沒被發現 · 還有 \d+:\d\d$/, 'hud: the status line says not seen yet');
      assert(o1.includes('3 門砲') && o1.includes('巡邏') && o1.includes('60 秒') && o1.includes('輕坦克'), `page: the start order adds the patrols and the help (${o1.slice(0, 200)})`);

      // 2. 網址直開（萊伊）；放著不動打到戰報
      await open(`${ALL}&mode=raid&seed=1944`);
      await begin();
      assert.deepEqual(await raidCmd(), { t: 'raid', watch: 1 }, 'url: mode=raid starts a raid with watch');
      assert.equal((await E('__rts.log()')).find(c => c.cmd.t === 'ai')?.cmd.v, 5, 'url: the enemy is the fifth computer');
      if (shots) { await sleep(3200); await E(`__rts.focus(${p.patrol.x}, ${p.patrol.z}, 1.2); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1033-patrol.png')); }   // 等開局說明收起來
      const [seed, log] = await E('[__rts.seed(), __rts.log()]'), end = finish(seed, log);
      await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
      assert.equal(await E('__rts.hash()'), hashWorld(end), `idle: the page reaches the same end as Node (tick ${end.tick})`);
      const rep = await report();
      assert(rep.shown && rep.title === (end.winner === 0 ? '突襲成功' : '突襲失敗'), `report: left alone (${JSON.stringify(rep)})`);
      assert.match(rep.survival, /^炸掉砲 \d／\d · 突擊隊剩 \d／6 · 用了 \d+:\d\d · (沒拉警報|警報 \d+:\d\d)$/, `report: the line ends with the alarm (${rep.survival})`);
      assert.equal(rep.survival.endsWith('沒拉警報'), end.raid.watch.at < 0, `report: the alarm part matches Node (${end.raid.watch.at})`);
      if (shots) await shot(page, path.join(shots, 'r1033-report.png'));

      // 3. 電腦對電腦的警報紀錄：警報前、警報後、援兵到了，雜湊與狀態列照 Node
      for (const [i, l] of p.lines.entries()) {
        assert.equal(await replay(l.tick), l.hash, `replay: the page replays the watch log to the Node hash at tick ${l.tick}`);
        await frames();
        assert((await hud()).endsWith(l.line), `replay: the status line matches Node at tick ${l.tick} (${l.line})`);
        if (shots && i === 1) { await E(`__rts.focus(${p.ax}, ${p.az}, 1.2); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1033-alarm.png')); }
      }

      // 4. 閥：?noR1033=1 新局的 raid 不帶 watch（照 R1032）；帶 watch 的紀錄照樣重播成 Node 的雜湊
      const off = ALL.replace('noR1033=0', 'noR1033=1');
      await open(`${off}&mode=raid&seed=1944`);
      await begin();
      assert.deepEqual(await raidCmd(), { t: 'raid' }, 'valve: ?noR1033=1 starts the R1032 raid');
      assert(!(await hud()).includes('沒被發現'), 'valve: no watch in the status line');
      assert.equal(await replay(p.lines[2].tick), p.lines[2].hash, 'valve: with ?noR1033=1 a watch log replays to the Node hash');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`watch1033 browser: menu, url idle ${rep.title} at ${end.tick} (${rep.survival}), replay ${p.lines.map(l => `${l.tick} ${l.line.split(' · ').slice(-2, -1)}`).join(', ')}, valve`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
