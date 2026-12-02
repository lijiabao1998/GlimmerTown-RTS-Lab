// R1019 撤退在真的 Chrome（卡面驗收 8）：開始選單選海斯的「撤退」開打、網址 mode=evac 直開、放著不動打到戰報（撤退失敗）、
// 一份照簡單打法撤出的紀錄重播成 Node 的雜湊、戰報「撤退成功」、?noR1019=1 什麼都沒有、沒有頁面錯誤。
// R1019_SHOTS=<資料夾> 另外存截圖（小船靠岸接人、戰報）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, sleep, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld, cellOf, UNIT_KINDS, SIDE_PLAYER as ME, UK_INFANTRY, UK_MG, UK_OBSERVER } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { POINTS19, REACH19, CAP19 } from '../src/sim/evac1019.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1019-browser-')), shots = process.env.R1019_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR093=0&noR1015=0&noR1016=0&noR1017=0&noR1018=0&noR1019=0';
// Node 照頁面自己的紀錄跑到分出勝負
const finish = (seed, log) => { const w = runLog(createWorld(seed), log, 1); while (w.winner < 0 && w.tick < 40000) step(w, []); return w; };
// 卡面的簡單打法（同 tests/evac1019.mjs 的 bot），記成一份紀錄：生產步兵、徒步的往下一艘船的接運點走、車開到灘頭
const foot = k => [UK_INFANTRY, UK_MG, UK_OBSERVER].includes(k) || (UNIT_KINDS[k].men ?? 0) > 0;
function planLog(seed) {
  const w = createWorld(seed), log = [{ t: 'map', id: 5, vegetation: 1, sym: 1 }, { t: 'landing', evac: 1, hd: 1 }, ECO1014].map(cmd => ({ tick: 0, cmd }));
  step(w, log.map(c => c.cmd));
  while (w.winner < 0 && w.tick < 30000) {
    const out = [];
    if (w.tick % 20 === 0) {
      const e = w.landing.evac;
      if (w.eco.supply[ME] >= UNIT_KINDS[UK_INFANTRY].cost && w.eco.queue[ME].length < 2) out.push({ t: 'produce', side: ME, kind: UK_INFANTRY });
      const b = e.ships.find(b => b.t >= 0 && b.load.length < CAP19), [px, pz] = POINTS19[b ? b.at : e.called % 3];
      const ids = w.units.filter(u => u.alive && u.side === ME && !u.ride && foot(u.kind) && Math.max(Math.abs(cellOf(u.x) - px), Math.abs(cellOf(u.z) - pz)) > REACH19 - 1 && !(u.tx === px && u.tz === pz)).map(u => u.id);
      if (ids.length) out.push({ t: 'move', side: ME, ids, x: px, z: pz });
      if (w.tick === 20) out.push({ t: 'move', side: ME, ids: w.units.filter(u => u.alive && u.side === ME && !foot(u.kind) && UNIT_KINDS[u.kind].speed > 0).map(u => u.id), x: 16, z: 18 });
    }
    for (const cmd of out) log.push({ tick: w.tick, cmd });
    step(w, out);
  }
  return { log, end: w };
}
await runOrSkip('evac1019', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12675 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),text:e.textContent}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {open:!!m&&!m.hidden,ids:m?[...m.querySelectorAll('button')].map(b=>b.id):[],pressed:m?[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id):[]}})()`);
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); const o = document.getElementById('start-order')?.textContent ?? ''; __rts.pause(true); __rts.stepN(1); return o; })()");
      const landCmd = async () => (await E('__rts.log()')).find(c => c.tick === 0 && c.cmd.t === 'landing')?.cmd ?? null;
      const report = () => E(`({shown: __rts.report().shown, title: document.querySelector('#report h2')?.textContent ?? '', survival: document.querySelector('#report .survival')?.textContent ?? '', keys: [...document.querySelectorAll('#report .acts button')].map(b => b.id + ':' + b.textContent)})`);

      // 1. 開始選單：海斯多一顆「撤退」；選了開打（帶本土防衛），開局說明與狀態列
      await open(`${ALL}&seed=1944`, { menu: true });
      assert(!(await menu()).ids.includes('sm-mode-evac'), 'menu: Rye has no evacuation');
      await press('sm-map-hythe');
      const m = await menu();
      assert(m.ids.includes('sm-mode-landing') && m.ids.includes('sm-mode-campaign') && m.ids.includes('sm-mode-evac'), `menu: Hythe lists 海岸防守, 戰役 and 撤退 (${m.ids})`);
      assert.equal(await E(`document.getElementById('sm-mode-evac').textContent`), '撤退', 'menu: the key reads 撤退');
      await press('sm-mode-evac');
      assert((await menu()).pressed.includes('sm-mode-evac'), 'menu: 撤退 is the pressed mode');
      await press('sm-mode-campaign');
      assert((await menu()).pressed.includes('sm-mode-campaign'), 'menu: from 撤退 to 戰役');
      await press('sm-mode-evac');
      assert((await menu()).pressed.includes('sm-mode-evac'), 'menu: and back to 撤退');
      await press('sm-start'); await press('bb-start');
      const o1 = await E(`document.getElementById('start-order')?.textContent ?? ''`);
      assert.deepEqual(await landCmd(), { t: 'landing', evac: 1, hd: 1 }, 'menu: the battle log starts with landing evac (with the Home Guard)');
      assert.match(await hud(), /撤退 · 撤出 0／10 · 船 0／16 · 第 0 波$/, 'hud: the status line counts the men away, the boats and the wave');
      assert(o1.includes('撤退') && o1.includes('撤出 10 個') && !o1.includes('海岸防守'), `page: the start order explains the evacuation (${o1.slice(0, 160)})`);

      // 2. 網址直開；放著不動打到戰報：撤退失敗
      await open(`${ALL}&map=hythe&mode=evac&seed=1944`);
      await begin();
      assert.deepEqual(await landCmd(), { t: 'landing', evac: 1, hd: 1 }, 'url: mode=evac starts an evacuation');
      const [seed, log] = await E('[__rts.seed(), __rts.log()]'), end = finish(seed, log);
      await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
      assert.equal(await E('__rts.hash()'), hashWorld(end), `idle: the page reaches the same end as Node (tick ${end.tick})`);
      let rep = await report();
      assert(rep.shown && rep.title === '撤退失敗' && end.winner === 1, `report: left alone — 撤退失敗 (${JSON.stringify(rep)})`);
      assert.match(rep.survival, /^撤出 0／10 · 沉了 \d+ 艘（跟著沉的 0）· 留在岸上 \d+ · 擊倒 \d+ · 我方損失 \d+$/, `report: the line counts the men away and the boats (${rep.survival})`);
      assert.deepEqual(rep.keys, ['rp-look:看戰場', 'rp-again:再來一局'], 'report: a battle report\'s keys');
      if (shots) await shot(page, path.join(shots, 'r1019-report-failed.png'));

      // 3. 照簡單打法的紀錄：頁面重播成 Node 的雜湊；接著打到底，戰報「撤退成功」
      const plan = planLog(7);
      assert(plan.end.winner === 0 && plan.end.landing.evac.saved >= 10, `plan: fixture — the simple plan gets ${plan.end.landing.evac.saved} away in Node`);
      const mid = 4000;
      assert.equal(await E(`__rts.pause(true); __rts.playLog(7, ${JSON.stringify(plan.log)}, ${mid})`), hashWorld(runLog(createWorld(7), plan.log, mid)), 'plan: the page replays the plan to the Node hash');
      if (shots) {
        const at = await E('__rts.report().data.evac ?? null');
        await E(`__rts.focus(${POINTS19[1][0] + 3}, ${POINTS19[1][1] + 3}, 1.6); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1019-boats.png'));
        console.log(`shots: boats at tick ${mid} (${JSON.stringify(at)})`);
      }
      assert.equal(await E(`__rts.pause(true); __rts.playLog(7, ${JSON.stringify(plan.log)}, ${plan.end.tick})`), hashWorld(plan.end), 'plan: played to the end it matches Node');
      await sleep(2800); await frames();
      rep = await report();
      assert(rep.shown && rep.title === '撤退成功', `report: the plan — 撤退成功 (${JSON.stringify(rep)})`);
      assert(rep.survival.startsWith(`撤出 ${plan.end.landing.evac.saved}／10`), `report: it counts ${plan.end.landing.evac.saved} away (${rep.survival})`);
      if (shots) await shot(page, path.join(shots, 'r1019-report-success.png'));

      // 4. 閥：?noR1019=1 沒有撤退（網址的 mode=evac 照一般對戰、選單沒有「撤退」）；帶 evac 的紀錄照樣重播成 Node 的雜湊
      const off = ALL.replace('noR1019=0', 'noR1019=1');
      await open(`${off}&map=hythe&mode=evac&seed=1944`);
      await begin();
      assert.equal(await landCmd(), null, 'valve: ?noR1019=1 ignores mode=evac');
      assert(!(await hud()).includes('撤退'), 'valve: no evacuation in the status line');
      assert.equal(await E(`__rts.pause(true); __rts.playLog(7, ${JSON.stringify(plan.log)}, ${mid})`), hashWorld(runLog(createWorld(7), plan.log, mid)), 'valve: with ?noR1019=1 an evacuation log replays to the Node hash');
      await open(`${off}&seed=1944`, { menu: true });
      await press('sm-map-hythe');
      assert(!(await menu()).ids.includes('sm-mode-evac'), 'valve: ?noR1019=1 lists no 撤退');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`evac1019 browser: menu, url idle failed at ${end.tick}, plan saved ${plan.end.landing.evac.saved} at ${plan.end.tick}, valve, replay`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
