// R1034 伏擊在真的 Chrome（卡面驗收 7）：開始選單的「伏擊」開打（紀錄在 eco 之後送 ambush）、狀態列與開局說明、
// 網址 mode=ambush 直開、放著不動打到戰報、一份電腦對電腦的伏擊紀錄重播成 Node 的雜湊、狀態列照 Node、
// ?noR1034=1 什麼都沒有（帶 ambush 的紀錄照樣重播）、沒有頁面錯誤。R1034_SHOTS=<資料夾> 另外存截圖（卡車與進場點、戰報）。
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
import { ambushLine34 } from '../src/ui/ambush1034.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1034-browser-')), shots = process.env.R1034_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR1023=0&noR1024=0&noR1034=0&noR1014=0&noR1005=0';   // R1023 開著：戰報與說明蓋在側邊鍵上面；R1014、R1005 開著：敵方是新局預設的第五版電腦（護送卡車只歸第五版管）
const finish = (seed, log) => { const w = runLog(createWorld(seed), log, 1); while (w.winner < 0 && w.tick < 40000) step(w, []); return w; };
// 萊伊、伏擊、電腦對電腦：Node 先跑到送到或打掉一台、還有一台在路上的那一步
const LOG = [{ t: 'map', id: 1 }, ECO1014, { t: 'ambush' }, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }].map(cmd => ({ tick: 0, cmd }));
function plan(seed) {
  const w = createWorld(seed); step(w, LOG.map(c => c.cmd));
  const road = () => w.convoy.trucks.find(t => t.st === ON24);
  while (w.tick < 12000 && w.winner < 0 && !((w.convoy.delivered || w.convoy.lost) && road())) step(w, []);
  const u = road() && w.units[road().id - 1];
  return u ? { tick: w.tick, line: ambushLine34(w), truck: [Math.floor(u.x / 256), Math.floor(u.z / 256)], gates: w.convoy.gates } : null;
}

await runOrSkip('ambush1034', async () => {
  try {
    const p = plan(1944);
    assert(p, 'fixture: in Node an enemy truck gets home (or is shot down) on Rye while another is on the road');
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12700 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {open:!!m&&!m.hidden,ids:m?[...m.querySelectorAll('button')].map(b=>b.id):[],pressed:m?[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id):[]}})()`);
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); const o = document.getElementById('start-order')?.textContent ?? ''; __rts.pause(true); __rts.stepN(1); return o; })()");
      const opening = async () => (await E('__rts.log()')).filter(c => c.tick === 0).map(c => c.cmd.t);
      const report = () => E(`({shown: __rts.report().shown, title: document.querySelector('#report h2')?.textContent ?? '', survival: document.querySelector('#report .survival')?.textContent ?? ''})`);

      // 1. 開始選單：萊伊有「伏擊」；選了開打，紀錄在 eco 之後送 ambush（不送 convoy）；狀態列與開局說明
      await open(`${ALL}&seed=1944`, { menu: true });
      assert((await menu()).ids.includes('sm-mode-ambush'), 'menu: Rye lists 伏擊');
      assert.equal(await E(`document.getElementById('sm-mode-ambush').textContent`), '伏擊', 'menu: the key reads 伏擊');
      await press('sm-mode-ambush');
      assert((await menu()).pressed.includes('sm-mode-ambush'), 'menu: 伏擊 is the pressed mode');
      await press('sm-mode-convoy');
      assert((await menu()).pressed.includes('sm-mode-convoy'), 'menu: from 伏擊 to 護送');
      await press('sm-mode-ambush');
      assert((await menu()).pressed.includes('sm-mode-ambush'), 'menu: and back to 伏擊');
      await press('sm-map-hythe');
      assert((await menu()).ids.includes('sm-mode-ambush') && (await menu()).pressed.includes('sm-mode-ambush'), 'menu: Hythe keeps 伏擊');
      await press('sm-start'); await press('bb-start');
      const o1 = await E(`document.getElementById('start-order')?.textContent ?? ''`), t1 = await opening();
      assert(t1.includes('ambush') && t1.indexOf('eco') < t1.indexOf('ambush') && !t1.includes('convoy') && !t1.includes('bridgehead') && !t1.includes('points'), `menu: the battle log sends ambush after eco, no convoy, no bridgehead, no points (${t1})`);
      assert.match(await hud(), /伏擊 · 打掉 0／4 · 送到 0／5 · 下一台 \d+ 秒$/, 'hud: the status line counts the trucks and the next one');
      assert(o1.includes('伏擊') && o1.includes('8 台') && o1.includes('打掉 4 台就贏'), `page: the start order explains the ambush (${o1.slice(0, 200)})`);

      // 2. 網址直開（萊伊）；放著不動打到戰報
      await open(`${ALL}&mode=ambush&seed=1944`);
      await begin();
      assert((await opening()).includes('ambush'), 'url: mode=ambush starts an ambush game');
      assert.equal((await E('__rts.log()')).find(c => c.cmd.t === 'ai')?.cmd.v, 5, 'url: the enemy is the fifth computer');
      const [seed, log] = await E('[__rts.seed(), __rts.log()]'), end = finish(seed, log);
      await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
      assert.equal(await E('__rts.hash()'), hashWorld(end), `idle: the page reaches the same end as Node (tick ${end.tick})`);
      const rep = await report(), want = end.winner === 0 ? '伏擊成功' : '伏擊失敗';
      assert(rep.shown && rep.title === want, `report: left alone — ${want} (${JSON.stringify(rep)}; ${end.convoy.delivered}/${end.convoy.lost})`);
      assert.match(rep.survival, /^打掉 \d／4 · 送到 \d／5 · 路上 \d · 出車 \d／8$/, `report: the line gives shot down, delivered, on the road and sent (${rep.survival})`);
      if (shots) await shot(page, path.join(shots, 'r1034-report.png'));

      // 3. 電腦對電腦的伏擊紀錄：重播到送到（或打掉）一台、還有一台在路上的那一步，雜湊與狀態列照 Node
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'replay: the page replays the ambush log to the Node hash');
      await frames();
      assert((await hud()).endsWith(p.line), `replay: the status line matches Node (${p.line})`);
      if (shots) {
        await E(`__rts.focus(${p.truck[0]}, ${p.truck[1]}, 1); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1034-truck.png'));
        await E(`__rts.focus(${p.gates[0][0]}, ${p.gates[0][1]}, 1); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1034-gate0.png'));
      }

      // 4. 閥：?noR1034=1 沒有伏擊（網址的 mode=ambush 照一般對戰、選單沒有「伏擊」）；帶 ambush 的紀錄照樣重播成 Node 的雜湊
      const off = ALL.replace('noR1034=0', 'noR1034=1');
      await open(`${off}&mode=ambush&seed=1944`);
      await begin();
      assert(!(await opening()).includes('ambush'), 'valve: ?noR1034=1 ignores mode=ambush');
      assert(!(await hud()).includes('伏擊'), 'valve: no ambush in the status line');
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'valve: with ?noR1034=1 an ambush log replays to the Node hash');
      await open(`${off}&seed=1944`, { menu: true });
      assert(!(await menu()).ids.includes('sm-mode-ambush') && (await menu()).ids.includes('sm-mode-convoy'), 'valve: ?noR1034=1 lists no 伏擊 (護送 stays)');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`ambush1034 browser: menu, url idle ${rep.title} at ${end.tick} (${rep.survival}), replay at ${p.tick} (${p.line}), valve`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
