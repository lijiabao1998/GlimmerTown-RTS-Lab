// R1030 攻堅在真的 Chrome（卡面驗收 7）：開始選單的「攻堅」開打（rules 之外多送 assault、在 eco 之後）、狀態列與開局說明、
// 網址 mode=assault 直開、放著不動打到戰報、一份電腦對電腦的攻堅紀錄重播成 Node 的雜湊、狀態列照 Node、
// ?noR1030=1 什麼都沒有（帶 assault 的紀錄照樣重播）、沒有頁面錯誤。R1030_SHOTS=<資料夾> 另外存截圖（陣地、戰報）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, sleep, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { left30 } from '../src/sim/assault1030.ts';
import { assaultLine30 } from '../src/ui/assault1030.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1030-browser-')), shots = process.env.R1030_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR1023=0&noR1030=0';   // R1023 開著：戰報與說明蓋在側邊鍵上面（截圖才看得清）
const finish = (seed, log) => { const w = runLog(createWorld(seed), log, 1); while (w.winner < 0 && w.tick < 40000) step(w, []); return w; };
// 萊伊、攻堅、電腦對電腦：Node 先跑到守軍倒下第一個的那一步
const LOG = [{ t: 'map', id: 1 }, ECO1014, { t: 'assault' }, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }].map(cmd => ({ tick: 0, cmd }));
function plan(seed) {
  const w = createWorld(seed); step(w, LOG.map(c => c.cmd));
  const all = w.assault.guards.length;
  while (w.tick < 20000 && w.winner < 0 && left30(w) >= all) step(w, []);
  return w.winner < 0 && left30(w) < all ? { tick: w.tick, line: assaultLine30(w), all, trenches: w.trenches.segments.length, wires: w.buildings.filter(b => b.builtBy === 1 && b.hp > 0).length } : null;
}

await runOrSkip('assault1030', async () => {
  try {
    const p = plan(1944);
    assert(p, 'fixture: in Node the first guard falls on Rye while the clock still runs');
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12687 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {open:!!m&&!m.hidden,ids:m?[...m.querySelectorAll('button')].map(b=>b.id):[],pressed:m?[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id):[]}})()`);
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); const o = document.getElementById('start-order')?.textContent ?? ''; __rts.pause(true); __rts.stepN(1); return o; })()");
      const opening = async () => (await E('__rts.log()')).filter(c => c.tick === 0).map(c => c.cmd.t);
      const report = () => E(`({shown: __rts.report().shown, title: document.querySelector('#report h2')?.textContent ?? '', survival: document.querySelector('#report .survival')?.textContent ?? ''})`);

      // 1. 開始選單：萊伊有「攻堅」；選了開打，紀錄在 eco 之後送 assault；狀態列與開局說明
      await open(`${ALL}&seed=1944`, { menu: true });
      assert((await menu()).ids.includes('sm-mode-assault'), 'menu: Rye lists 攻堅');
      assert.equal(await E(`document.getElementById('sm-mode-assault').textContent`), '攻堅', 'menu: the key reads 攻堅');
      await press('sm-mode-assault');
      assert((await menu()).pressed.includes('sm-mode-assault'), 'menu: 攻堅 is the pressed mode');
      await press('sm-mode-convoy');
      assert((await menu()).pressed.includes('sm-mode-convoy'), 'menu: from 攻堅 to 護送');
      await press('sm-mode-assault');
      assert((await menu()).pressed.includes('sm-mode-assault'), 'menu: and back to 攻堅');
      await press('sm-map-hythe');
      assert((await menu()).ids.includes('sm-mode-assault') && (await menu()).pressed.includes('sm-mode-assault'), 'menu: Hythe keeps 攻堅');
      await press('sm-start'); await press('bb-start');
      const o1 = await E(`document.getElementById('start-order')?.textContent ?? ''`), t1 = await opening();
      assert(t1.includes('assault') && t1.indexOf('eco') < t1.indexOf('assault') && !t1.includes('convoy') && !t1.includes('points'), `menu: the battle log sends assault after eco, no convoy, no points (${t1})`);
      assert.match(await hud(), /攻堅 · 還有 \d+:\d\d · 守軍 \d／\d$/, 'hud: the status line gives the clock and the guards');
      assert(o1.includes('戰壕') && o1.includes('鐵絲網') && o1.includes('20 分鐘'), `page: the start order explains the assault (${o1.slice(0, 160)})`);

      // 2. 網址直開（萊伊）；放著不動打到戰報
      await open(`${ALL}&mode=assault&seed=1944`);
      await begin();
      assert((await opening()).includes('assault'), 'url: mode=assault starts an assault game');
      const [seed, log] = await E('[__rts.seed(), __rts.log()]'), end = finish(seed, log);
      await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
      assert.equal(await E('__rts.hash()'), hashWorld(end), `idle: the page reaches the same end as Node (tick ${end.tick})`);
      const rep = await report(), want = end.winner === 0 ? '攻下陣地' : '攻勢失敗';
      assert(rep.shown && rep.title === want, `report: left alone — ${want} (${JSON.stringify(rep)})`);
      assert.match(rep.survival, /^用了 \d+:\d\d · 守軍剩 \d／\d · 雷剩 \d+／\d+$/, `report: the line gives time used, guards and mines left (${rep.survival})`);
      if (shots) await shot(page, path.join(shots, 'r1030-report.png'));

      // 3. 電腦對電腦的攻堅紀錄：重播到第一個守軍倒下的那一步，雜湊與狀態列照 Node
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'replay: the page replays the assault log to the Node hash');
      await frames();
      assert((await hud()).endsWith(p.line), `replay: the status line matches Node (${p.line})`);
      if (shots) for (const [name, x, z, zoom] of [['works', 7, 7, 0.7], ['post', 9, 4, 1.2]]) { await E(`__rts.focus(${x}, ${z}, ${zoom}); 0`); await frames(); await frames(); await shot(page, path.join(shots, `r1030-${name}.png`)); }

      // 4. 閥：?noR1030=1 沒有攻堅（網址的 mode=assault 照一般對戰、選單沒有「攻堅」）；帶 assault 的紀錄照樣重播成 Node 的雜湊
      const off = ALL.replace('noR1030=0', 'noR1030=1');
      await open(`${off}&mode=assault&seed=1944`);
      await begin();
      assert(!(await opening()).includes('assault'), 'valve: ?noR1030=1 ignores mode=assault');
      assert(!(await hud()).includes('攻堅'), 'valve: no assault in the status line');
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'valve: with ?noR1030=1 an assault log replays to the Node hash');
      await open(`${off}&seed=1944`, { menu: true });
      assert(!(await menu()).ids.includes('sm-mode-assault'), 'valve: ?noR1030=1 lists no 攻堅');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`assault1030 browser: menu, url idle ${rep.title} at ${end.tick} (${rep.survival}), replay at ${p.tick} (${p.line}; ${p.trenches} trenches, ${p.wires} enemy works), valve`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
