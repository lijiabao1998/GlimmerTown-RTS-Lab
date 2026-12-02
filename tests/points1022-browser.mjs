// R1022 奪點戰在真的 Chrome（卡面驗收 7）：開始選單的「奪點」開打（rules 之外多送 points、在 eco 之後）、狀態列與開局說明、
// 網址 mode=points 直開、放著不動打到戰報（奪點失利）、一份電腦對電腦的奪點紀錄重播成 Node 的雜湊、狀態列照 Node 的點數、
// ?noR1022=1 什麼都沒有（帶 points 的紀錄照樣重播）、沒有頁面錯誤。R1022_SHOTS=<資料夾> 另外存截圖（據點的圈、戰報）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, sleep, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld, SIDE_PLAYER as ME } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { pointsLine22 } from '../src/ui/points1022.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1022-browser-')), shots = process.env.R1022_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR1022=0';
const finish = (seed, log) => { const w = runLog(createWorld(seed), log, 1); while (w.winner < 0 && w.tick < 40000) step(w, []); return w; };
// 萊伊、奪點、電腦對電腦：Node 先跑到雙方都佔下過據點的那一步
const LOG = [{ t: 'map', id: 1 }, ECO1014, { t: 'points' }, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }].map(cmd => ({ tick: 0, cmd }));
function plan(seed) {
  const w = createWorld(seed); step(w, LOG.map(c => c.cmd));
  while (w.tick < 12000 && w.winner < 0 && !(w.points.caps[0] && w.points.caps[1])) step(w, []);
  return w.points.caps[0] && w.points.caps[1] ? { tick: w.tick, line: pointsLine22(w, ME), pts: w.points.pts.map(p => [p.x, p.z]) } : null;
}

await runOrSkip('points1022', async () => {
  try {
    const p = plan(1944);
    assert(p, 'fixture: in Node both computers take a point on Rye');
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12678 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {open:!!m&&!m.hidden,ids:m?[...m.querySelectorAll('button')].map(b=>b.id):[],pressed:m?[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id):[]}})()`);
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); const o = document.getElementById('start-order')?.textContent ?? ''; __rts.pause(true); __rts.stepN(1); return o; })()");
      const opening = async () => (await E('__rts.log()')).filter(c => c.tick === 0).map(c => c.cmd.t);
      const report = () => E(`({shown: __rts.report().shown, title: document.querySelector('#report h2')?.textContent ?? '', survival: document.querySelector('#report .survival')?.textContent ?? ''})`);

      // 1. 開始選單：萊伊有「奪點」；選了開打，紀錄在 eco 之後送 points；狀態列與開局說明
      await open(`${ALL}&seed=1944`, { menu: true });
      assert((await menu()).ids.includes('sm-mode-points'), 'menu: Rye lists 奪點');
      assert.equal(await E(`document.getElementById('sm-mode-points').textContent`), '奪點', 'menu: the key reads 奪點');
      await press('sm-mode-points');
      assert((await menu()).pressed.includes('sm-mode-points'), 'menu: 奪點 is the pressed mode');
      await press('sm-mode-zombies');
      assert((await menu()).pressed.includes('sm-mode-zombies'), 'menu: from 奪點 to 喪屍防守');
      await press('sm-mode-points');
      assert((await menu()).pressed.includes('sm-mode-points'), 'menu: and back to 奪點');
      await press('sm-map-hythe');
      assert((await menu()).ids.includes('sm-mode-points') && (await menu()).pressed.includes('sm-mode-points'), 'menu: Hythe keeps 奪點');
      await press('sm-start'); await press('bb-start');
      const o1 = await E(`document.getElementById('start-order')?.textContent ?? ''`), t1 = await opening();
      assert(t1.includes('points') && t1.indexOf('eco') < t1.indexOf('points') && !t1.includes('bridgehead'), `menu: the battle log sends points after eco and no bridgehead (${t1})`);
      assert.match(await hud(), /奪點 · 我方 500 · 敵方 500 · 據點 0／0$/, 'hud: the status line shows the score and the points held');
      assert(o1.includes('奪點') && o1.includes('500'), `page: the start order explains the points game (${o1.slice(0, 160)})`);

      // 2. 網址直開（萊伊）；放著不動打到戰報：奪點失利
      await open(`${ALL}&mode=points&seed=1944`);
      await begin();
      assert((await opening()).includes('points'), 'url: mode=points starts a points game');
      const [seed, log] = await E('[__rts.seed(), __rts.log()]'), end = finish(seed, log);
      await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
      assert.equal(await E('__rts.hash()'), hashWorld(end), `idle: the page reaches the same end as Node (tick ${end.tick})`);
      const rep = await report();
      assert(rep.shown && rep.title === '奪點失利' && end.winner === 1, `report: left alone — 奪點失利 (${JSON.stringify(rep)})`);
      assert.match(rep.survival, /^剩下 \d+／\d+ 點 · 據點 \d／\d · 佔下 \d+／\d+ 次$/, `report: the line gives the score, the points and the captures (${rep.survival})`);
      if (shots) await shot(page, path.join(shots, 'r1022-report.png'));

      // 3. 電腦對電腦的奪點紀錄：重播到雙方都佔下過的那一步，雜湊與狀態列照 Node
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'replay: the page replays the points log to the Node hash');
      await frames();
      assert((await hud()).endsWith(p.line), `replay: the status line matches Node (${p.line})`);
      if (shots) for (const i of [0, 2]) { await E(`__rts.focus(${p.pts[i][0]}, ${p.pts[i][1]}, 1); 0`); await frames(); await frames(); await shot(page, path.join(shots, `r1022-point${i}.png`)); }

      // 4. 閥：?noR1022=1 沒有奪點（網址的 mode=points 照一般對戰、選單沒有「奪點」）；帶 points 的紀錄照樣重播成 Node 的雜湊
      const off = ALL.replace('noR1022=0', 'noR1022=1');
      await open(`${off}&mode=points&seed=1944`);
      await begin();
      assert(!(await opening()).includes('points'), 'valve: ?noR1022=1 ignores mode=points');
      assert(!(await hud()).includes('奪點'), 'valve: no points in the status line');
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'valve: with ?noR1022=1 a points log replays to the Node hash');
      await open(`${off}&seed=1944`, { menu: true });
      assert(!(await menu()).ids.includes('sm-mode-points'), 'valve: ?noR1022=1 lists no 奪點');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`points1022 browser: menu, url idle lost at ${end.tick}, replay at ${p.tick} (${p.line}), valve`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
