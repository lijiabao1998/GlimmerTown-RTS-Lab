// R1024 護送在真的 Chrome（卡面驗收 7）：開始選單的「護送」開打（rules 之外多送 convoy、在 eco 之後）、狀態列與開局說明、
// 網址 mode=convoy 直開、放著不動打到戰報、一份電腦對電腦的護送紀錄重播成 Node 的雜湊、狀態列照 Node、
// ?noR1024=1 什麼都沒有（帶 convoy 的紀錄照樣重播）、沒有頁面錯誤。R1024_SHOTS=<資料夾> 另外存截圖（進場點與卡車、戰報）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, sleep, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { ON24 } from '../src/sim/convoy1024.ts';
import { convoyLine24 } from '../src/ui/convoy1024.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1024-browser-')), shots = process.env.R1024_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR1023=0&noR1024=0';   // R1023 開著：戰報與說明蓋在側邊鍵上面（截圖才看得清）
const finish = (seed, log) => { const w = runLog(createWorld(seed), log, 1); while (w.winner < 0 && w.tick < 40000) step(w, []); return w; };
// 萊伊、護送、電腦對電腦：Node 先跑到送到一台、還有一台在路上的那一步
const LOG = [{ t: 'map', id: 1 }, ECO1014, { t: 'convoy' }, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }].map(cmd => ({ tick: 0, cmd }));
function plan(seed) {
  const w = createWorld(seed); step(w, LOG.map(c => c.cmd));
  const road = () => w.convoy.trucks.find(t => t.st === ON24);
  while (w.tick < 12000 && w.winner < 0 && !(w.convoy.delivered && road())) step(w, []);
  const u = road() && w.units[road().id - 1];
  return u ? { tick: w.tick, line: convoyLine24(w), truck: [Math.floor(u.x / 256), Math.floor(u.z / 256)], gates: w.convoy.gates } : null;
}

await runOrSkip('convoy1024', async () => {
  try {
    const p = plan(1944);
    assert(p, 'fixture: in Node a truck gets home on Rye while another is on the road');
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12680 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {open:!!m&&!m.hidden,ids:m?[...m.querySelectorAll('button')].map(b=>b.id):[],pressed:m?[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id):[]}})()`);
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); const o = document.getElementById('start-order')?.textContent ?? ''; __rts.pause(true); __rts.stepN(1); return o; })()");
      const opening = async () => (await E('__rts.log()')).filter(c => c.tick === 0).map(c => c.cmd.t);
      const report = () => E(`({shown: __rts.report().shown, title: document.querySelector('#report h2')?.textContent ?? '', survival: document.querySelector('#report .survival')?.textContent ?? ''})`);

      // 1. 開始選單：萊伊有「護送」；選了開打，紀錄在 eco 之後送 convoy；狀態列與開局說明
      await open(`${ALL}&seed=1944`, { menu: true });
      assert((await menu()).ids.includes('sm-mode-convoy'), 'menu: Rye lists 護送');
      assert.equal(await E(`document.getElementById('sm-mode-convoy').textContent`), '護送', 'menu: the key reads 護送');
      await press('sm-mode-convoy');
      assert((await menu()).pressed.includes('sm-mode-convoy'), 'menu: 護送 is the pressed mode');
      await press('sm-mode-zombies');
      assert((await menu()).pressed.includes('sm-mode-zombies'), 'menu: from 護送 to 喪屍防守');
      await press('sm-mode-convoy');
      assert((await menu()).pressed.includes('sm-mode-convoy'), 'menu: and back to 護送');
      await press('sm-map-hythe');
      assert((await menu()).ids.includes('sm-mode-convoy') && (await menu()).pressed.includes('sm-mode-convoy'), 'menu: Hythe keeps 護送');
      await press('sm-start'); await press('bb-start');
      const o1 = await E(`document.getElementById('start-order')?.textContent ?? ''`), t1 = await opening();
      assert(t1.includes('convoy') && t1.indexOf('eco') < t1.indexOf('convoy') && !t1.includes('bridgehead') && !t1.includes('points'), `menu: the battle log sends convoy after eco, no bridgehead, no points (${t1})`);
      assert.match(await hud(), /護送 · 送到 0／5 · 被毀 0／4 · 下一台 \d+ 秒$/, 'hud: the status line counts the trucks and the next one');
      assert(o1.includes('護送') && o1.includes('8 台'), `page: the start order explains the convoy (${o1.slice(0, 160)})`);

      // 2. 網址直開（萊伊）；放著不動打到戰報
      await open(`${ALL}&mode=convoy&seed=1944`);
      await begin();
      assert((await opening()).includes('convoy'), 'url: mode=convoy starts a convoy game');
      const [seed, log] = await E('[__rts.seed(), __rts.log()]'), end = finish(seed, log);
      await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
      assert.equal(await E('__rts.hash()'), hashWorld(end), `idle: the page reaches the same end as Node (tick ${end.tick})`);
      const rep = await report(), want = end.winner === 0 ? '護送成功' : '護送失敗';
      assert(rep.shown && rep.title === want, `report: left alone — ${want} (${JSON.stringify(rep)}; ${end.convoy.delivered}/${end.convoy.lost})`);
      assert.match(rep.survival, /^送到 \d／5 · 被毀 \d／4 · 路上 \d · 出車 \d／8$/, `report: the line gives delivered, lost, on the road and sent (${rep.survival})`);
      if (shots) await shot(page, path.join(shots, 'r1024-report.png'));

      // 3. 電腦對電腦的護送紀錄：重播到送到一台、還有一台在路上的那一步，雜湊與狀態列照 Node
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'replay: the page replays the convoy log to the Node hash');
      await frames();
      assert((await hud()).endsWith(p.line), `replay: the status line matches Node (${p.line})`);
      if (shots) {
        await E(`__rts.focus(${p.truck[0]}, ${p.truck[1]}, 1); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1024-truck.png'));
        for (const i of [0, 1]) { await E(`__rts.focus(${p.gates[i][0]}, ${p.gates[i][1]}, 1); 0`); await frames(); await frames(); await shot(page, path.join(shots, `r1024-gate${i}.png`)); }
      }

      // 4. 閥：?noR1024=1 沒有護送（網址的 mode=convoy 照一般對戰、選單沒有「護送」）；帶 convoy 的紀錄照樣重播成 Node 的雜湊
      const off = ALL.replace('noR1024=0', 'noR1024=1');
      await open(`${off}&mode=convoy&seed=1944`);
      await begin();
      assert(!(await opening()).includes('convoy'), 'valve: ?noR1024=1 ignores mode=convoy');
      assert(!(await hud()).includes('護送'), 'valve: no convoy in the status line');
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'valve: with ?noR1024=1 a convoy log replays to the Node hash');
      await open(`${off}&seed=1944`, { menu: true });
      assert(!(await menu()).ids.includes('sm-mode-convoy'), 'valve: ?noR1024=1 lists no 護送');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`convoy1024 browser: menu, url idle ${rep.title} at ${end.tick} (${end.convoy.delivered}/${end.convoy.lost}), replay at ${p.tick} (${p.line}), valve`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
