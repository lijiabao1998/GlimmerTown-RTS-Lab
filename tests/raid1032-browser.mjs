// R1032 突襲在真的 Chrome（卡面驗收 8）：開始選單的「突襲」開打（eco 之後送 raid）、狀態列與開局說明、
// 網址 mode=raid 直開、放著不動打到戰報、一份電腦對電腦的突襲紀錄重播成 Node 的雜湊、狀態列照 Node、
// ?noR1032=1 什麼都沒有（帶 raid 的紀錄照樣重播）、沒有頁面錯誤。R1032_SHOTS=<資料夾> 另外存截圖（出發、砲陣地、戰報）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, sleep, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { gunsLeft32 } from '../src/sim/raid1032.ts';
import { raidLine32 } from '../src/ui/raid1032.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1032-browser-')), shots = process.env.R1032_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR1023=0&noR1032=0&noR1014=0&noR1005=0';   // R1023 開著：戰報與說明蓋在側邊鍵上面（截圖才看得清）；R1014、R1005 開著：敵方是新局預設的第五版電腦（cdp 的預設網址關掉它們，電腦會退回第三版，砲與守衛不歸突襲管）
const finish = (seed, log) => { const w = runLog(createWorld(seed), log, 1); while (w.winner < 0 && w.tick < 40000) step(w, []); return w; };
// 萊伊、突襲、電腦對電腦：Node 先跑到第一門砲被打掉的那一步
const LOG = [{ t: 'map', id: 1 }, ECO1014, { t: 'raid' }, { t: 'ai', side: 1, level: 2, v: 5 }, { t: 'ai', side: 0, level: 2, v: 5 }].map(cmd => ({ tick: 0, cmd }));
function plan(seed) {
  const w = createWorld(seed); step(w, LOG.map(c => c.cmd));
  const all = w.raid.guns.length, gun = w.raid.guns[0];
  while (w.tick < 18000 && w.winner < 0 && gunsLeft32(w) >= all) step(w, []);
  return w.winner < 0 && gunsLeft32(w) < all ? { tick: w.tick, line: raidLine32(w), all, gun, home: w.raid.team[0] } : null;
}

await runOrSkip('raid1032', async () => {
  try {
    const p = plan(1944);
    assert(p, 'fixture: in Node the team takes out a gun on Rye while the clock still runs');
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12689 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {open:!!m&&!m.hidden,ids:m?[...m.querySelectorAll('button')].map(b=>b.id):[],pressed:m?[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id):[]}})()`);
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); const o = document.getElementById('start-order')?.textContent ?? ''; __rts.pause(true); __rts.stepN(1); return o; })()");
      const opening = async () => (await E('__rts.log()')).filter(c => c.tick === 0).map(c => c.cmd.t);
      const report = () => E(`({shown: __rts.report().shown, title: document.querySelector('#report h2')?.textContent ?? '', survival: document.querySelector('#report .survival')?.textContent ?? ''})`);

      // 1. 開始選單：萊伊有「突襲」；選了開打，紀錄在 eco 之後送 raid；狀態列與開局說明
      await open(`${ALL}&seed=1944`, { menu: true });
      assert((await menu()).ids.includes('sm-mode-raid'), 'menu: Rye lists 突襲');
      assert.equal(await E(`document.getElementById('sm-mode-raid').textContent`), '突襲', 'menu: the key reads 突襲');
      await press('sm-mode-raid');
      assert((await menu()).pressed.includes('sm-mode-raid'), 'menu: 突襲 is the pressed mode');
      await press('sm-mode-zombies');
      assert((await menu()).pressed.includes('sm-mode-zombies'), 'menu: from 突襲 to 喪屍防守');
      await press('sm-mode-raid');
      assert((await menu()).pressed.includes('sm-mode-raid'), 'menu: and back to 突襲');
      await press('sm-map-hythe');
      assert((await menu()).ids.includes('sm-mode-raid') && (await menu()).pressed.includes('sm-mode-raid'), 'menu: Hythe keeps 突襲');
      await press('sm-start'); await press('bb-start');
      const o1 = await E(`document.getElementById('start-order')?.textContent ?? ''`), t1 = await opening();
      assert(t1.includes('raid') && t1.indexOf('eco') < t1.indexOf('raid') && !t1.includes('hold') && !t1.includes('assault') && !t1.includes('convoy'), `menu: the battle log sends raid after eco, no hold, assault or convoy (${t1})`);
      assert.match(await hud(), /突襲 · 砲 \d／\d · 突擊隊 6／6 · 還有 \d+:\d\d$/, 'hud: the status line gives the guns, the team and the clock');
      assert(o1.includes('3 門砲') && o1.includes('不能造兵') && o1.includes('15 分鐘'), `page: the start order explains the raid (${o1.slice(0, 160)})`);

      // 2. 網址直開（萊伊）；放著不動打到戰報（突擊隊不動，時間到）
      await open(`${ALL}&mode=raid&seed=1944`);
      await begin();
      assert((await opening()).includes('raid'), 'url: mode=raid starts a raid');
      assert.equal((await E('__rts.log()')).find(c => c.cmd.t === 'ai')?.cmd.v, 5, 'url: the enemy is the fifth computer (the new-game default)');
      if (shots) { await E(`__rts.focus(${p.home.x}, ${p.home.z}, 1.2); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1032-start.png')); }
      const [seed, log] = await E('[__rts.seed(), __rts.log()]'), end = finish(seed, log);
      await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
      assert.equal(await E('__rts.hash()'), hashWorld(end), `idle: the page reaches the same end as Node (tick ${end.tick})`);
      const rep = await report(), want = end.winner === 0 ? '突襲成功' : '突襲失敗';
      assert(rep.shown && rep.title === want, `report: left alone — ${want} (${JSON.stringify(rep)})`);
      assert.match(rep.survival, /^炸掉砲 \d／\d · 突擊隊剩 \d／6 · 用了 \d+:\d\d$/, `report: the line gives guns downed, team left and time used (${rep.survival})`);
      if (shots) await shot(page, path.join(shots, 'r1032-report.png'));

      // 3. 電腦對電腦的突襲紀錄：重播到第一門砲被打掉的那一步，雜湊與狀態列照 Node
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'replay: the page replays the raid log to the Node hash');
      await frames();
      assert((await hud()).endsWith(p.line), `replay: the status line matches Node (${p.line})`);
      if (shots) { await E(`__rts.focus(${p.gun.x}, ${p.gun.z}, 1.2); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1032-guns.png')); }

      // 4. 閥：?noR1032=1 沒有突襲（網址的 mode=raid 照一般對戰、選單沒有「突襲」）；帶 raid 的紀錄照樣重播成 Node 的雜湊
      const off = ALL.replace('noR1032=0', 'noR1032=1');
      await open(`${off}&mode=raid&seed=1944`);
      await begin();
      assert(!(await opening()).includes('raid'), 'valve: ?noR1032=1 ignores mode=raid');
      assert(!(await hud()).includes('突襲'), 'valve: no raid in the status line');
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(LOG)}, ${p.tick})`), hashWorld(runLog(createWorld(1944), LOG, p.tick)), 'valve: with ?noR1032=1 a raid log replays to the Node hash');
      await open(`${off}&seed=1944`, { menu: true });
      assert(!(await menu()).ids.includes('sm-mode-raid'), 'valve: ?noR1032=1 lists no 突襲');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`raid1032 browser: menu, url idle ${rep.title} at ${end.tick} (${rep.survival}), replay at ${p.tick} (${p.line}), valve`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
