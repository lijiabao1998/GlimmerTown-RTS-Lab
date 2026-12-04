// R1036 搶運在真的 Chrome（卡面驗收 7）：開始選單的「搶運」開打（紀錄在 eco 之後送 haul）、狀態列與開局說明、
// 網址 mode=haul 直開、放著不動打到戰報、一份電腦對電腦的搶運紀錄重播成 Node 的雜湊、狀態列照 Node、
// ?noR1036=1 什麼都沒有（帶 haul 的紀錄照樣重播）、沒有頁面錯誤。R1036_SHOTS=<資料夾> 另外存截圖（兩邊的卡車、戰報）。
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
import { haulLine36 } from '../src/ui/haul1036.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1036-browser-')), shots = process.env.R1036_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR1023=0&noR1024=0&noR1034=0&noR1036=0&noR1014=0&noR1005=0';   // R1023 開著：戰報與說明蓋在側邊鍵上面；R1014、R1005 開著：敵方是新局預設的第五版電腦（兩支車隊只歸第五版管）
const finish = (seed, log) => { const w = runLog(createWorld(seed), log, 1); while (w.winner < 0 && w.tick < 40000) step(w, []); return w; };
// 萊伊、搶運、電腦對電腦：Node 先跑到有一台送到或打掉、兩邊都還有車在路上的那一步
const LOG = [{ t: 'map', id: 1 }, ECO1014, { t: 'haul' }, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }].map(cmd => ({ tick: 0, cmd }));
function plan(seed) {
  const w = createWorld(seed); step(w, LOG.map(c => c.cmd));
  const road = s => s.trucks.find(t => t.st === ON24), done = s => s.delivered + s.lost;
  while (w.tick < 12000 && w.winner < 0 && !(done(w.convoy) + done(w.rival) && road(w.convoy) && road(w.rival))) step(w, []);
  const at = s => { const u = road(s) && w.units[road(s).id - 1]; return u ? [Math.floor(u.x / 256), Math.floor(u.z / 256)] : null; };
  return at(w.convoy) && at(w.rival) ? { tick: w.tick, line: haulLine36(w), mine: at(w.convoy), theirs: at(w.rival) } : null;
}

await runOrSkip('haul1036', async () => {
  try {
    const p = plan(1944);
    assert(p, 'fixture: in Node a truck gets home (or is shot down) on Rye while both sides still have one on the road');
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12702 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {open:!!m&&!m.hidden,ids:m?[...m.querySelectorAll('button')].map(b=>b.id):[],pressed:m?[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id):[]}})()`);
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); const o = document.getElementById('start-order')?.textContent ?? ''; __rts.pause(true); __rts.stepN(1); return o; })()");
      const opening = async () => (await E('__rts.log()')).filter(c => c.tick === 0).map(c => c.cmd.t);
      const report = () => E(`({shown: __rts.report().shown, title: document.querySelector('#report h2')?.textContent ?? '', survival: document.querySelector('#report .survival')?.textContent ?? ''})`);

      // 1. 開始選單：萊伊有「搶運」；選了開打，紀錄在 eco 之後送 haul（不送 convoy、ambush）；狀態列與開局說明
      await open(`${ALL}&seed=1944`, { menu: true });
      assert((await menu()).ids.includes('sm-mode-haul'), 'menu: Rye lists 搶運');
      assert.equal(await E(`document.getElementById('sm-mode-haul').textContent`), '搶運', 'menu: the key reads 搶運');
      await press('sm-mode-haul');
      assert((await menu()).pressed.includes('sm-mode-haul'), 'menu: 搶運 is the pressed mode');
      await press('sm-mode-ambush');
      assert((await menu()).pressed.includes('sm-mode-ambush'), 'menu: from 搶運 to 伏擊');
      await press('sm-mode-haul');
      assert((await menu()).pressed.includes('sm-mode-haul'), 'menu: and back to 搶運');
      await press('sm-map-hythe');
      assert((await menu()).ids.includes('sm-mode-haul') && (await menu()).pressed.includes('sm-mode-haul'), 'menu: Hythe keeps 搶運');
      await press('sm-start'); await press('bb-start');
      const o1 = await E(`document.getElementById('start-order')?.textContent ?? ''`), t1 = await opening();
      assert(t1.includes('haul') && t1.indexOf('eco') < t1.indexOf('haul') && !t1.includes('convoy') && !t1.includes('ambush') && !t1.includes('bridgehead') && !t1.includes('points'), `menu: the battle log sends haul after eco, no convoy, no ambush, no bridgehead, no points (${t1})`);
      assert.match(await hud(), /搶運 · 我方送到 0／5 被毀 0／4 · 敵方送到 0／5 被毀 0／4 · 下一台 \d+ 秒$/, 'hud: the status line counts both convoys and the next trucks');
      assert(o1.includes('搶運') && o1.includes('8 台') && o1.includes('不同的角') && o1.includes('打掉對方 4 台'), `page: the start order explains the haul (${o1.slice(0, 240)})`);

      // 2. 網址直開（萊伊）；放著不動打到戰報
      await open(`${ALL}&mode=haul&seed=1944`);
      await begin();
      assert((await opening()).includes('haul'), 'url: mode=haul starts a haul game');
      assert.equal((await E('__rts.log()')).find(c => c.cmd.t === 'ai')?.cmd.v, 5, 'url: the enemy is the fifth computer');
      const [seed, log] = await E('[__rts.seed(), __rts.log()]'), end = finish(seed, log);
      await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
      assert.equal(await E('__rts.hash()'), hashWorld(end), `idle: the page reaches the same end as Node (tick ${end.tick})`);
      const rep = await report(), want = end.winner === 0 ? '搶運成功' : '搶運失敗';
      assert(rep.shown && rep.title === want, `report: left alone — ${want} (${JSON.stringify(rep)}; ours ${end.convoy.delivered}/${end.convoy.lost}, theirs ${end.rival.delivered}/${end.rival.lost})`);
      assert.match(rep.survival, /^我方：送到 \d／5 · 被毀 \d／4 · 路上 \d · 出車 \d／8敵方：送到 \d／5 · 被毀 \d／4 · 路上 \d · 出車 \d／8$/, `report: two lines, ours and theirs (${rep.survival})`);
      if (shots) await shot(page, path.join(shots, 'r1036-report.png'));

      // 3. 電腦對電腦的搶運紀錄：重播到一台送到（或打掉）、兩邊都還有車在路上的那一步，雜湊與狀態列照 Node
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'replay: the page replays the haul log to the Node hash');
      await frames();
      assert((await hud()).endsWith(p.line), `replay: the status line matches Node (${p.line})`);
      if (shots) {
        await E(`__rts.focus(${p.mine[0]}, ${p.mine[1]}, 1); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1036-ours.png'));
        await E(`__rts.focus(${p.theirs[0]}, ${p.theirs[1]}, 1); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1036-theirs.png'));
      }

      // 4. 閥：?noR1036=1 沒有搶運（網址的 mode=haul 照一般對戰、選單沒有「搶運」）；帶 haul 的紀錄照樣重播成 Node 的雜湊
      const off = ALL.replace('noR1036=0', 'noR1036=1');
      await open(`${off}&mode=haul&seed=1944`);
      await begin();
      assert(!(await opening()).includes('haul'), 'valve: ?noR1036=1 ignores mode=haul');
      assert(!(await hud()).includes('搶運'), 'valve: no haul in the status line');
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'valve: with ?noR1036=1 a haul log replays to the Node hash');
      await open(`${off}&seed=1944`, { menu: true });
      assert(!(await menu()).ids.includes('sm-mode-haul') && (await menu()).ids.includes('sm-mode-ambush'), 'valve: ?noR1036=1 lists no 搶運 (伏擊 stays)');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`haul1036 browser: menu, url idle ${rep.title} at ${end.tick} (${rep.survival}), replay at ${p.tick} (${p.line}), valve`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
