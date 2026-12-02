// R1018 戰役在真的 Chrome（卡面驗收 10）：開始選單選海斯的「戰役」從第 1 段開打、網址直開第 2 段、放著不守打到戰報、
// 戰報的「下一段」帶著活下來的兵開第 3 段、「重打這一段」「從第 1 段」、?noR1018=1 什麼都沒有、閥關著時帶 stage 的紀錄照樣重播成 Node 的雜湊、沒有頁面錯誤。
// R1018_SHOTS=<資料夾> 另外存截圖（第 2 段開局的橋頭、戰報）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, sleep, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld, SIDE_ENEMY } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { STAGES18 } from '../src/sim/campaign1018.ts';
import { survivors18, KEY18 } from '../src/ui/campaign1018.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1018-browser-')), shots = process.env.R1018_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ALL = 'noR093=0&noR1015=0&noR1016=0&noR1017=0&noR1018=0';
// Node 照頁面自己的紀錄跑到分出勝負
const finish = (seed, log) => { const w = runLog(createWorld(seed), log, 1); while (w.winner < 0 && w.tick < 40000) step(w, []); return w; };
await runOrSkip('campaign1018', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12674 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),text:e.textContent}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {open:!!m&&!m.hidden,ids:m?[...m.querySelectorAll('button')].map(b=>b.id):[],pressed:m?[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id):[]}})()`);
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);
      // 開打：開局說明幾秒後自己收掉，開打的同一步就讀（機器忙時晚一點讀就讀不到）
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); const o = document.getElementById('start-order')?.textContent ?? ''; __rts.pause(true); __rts.stepN(1); return o; })()");
      const landCmd = async () => (await E('__rts.log()')).find(c => c.tick === 0 && c.cmd.t === 'landing')?.cmd ?? null;
      const progress = () => E(`localStorage.getItem(${JSON.stringify(KEY18)})`).then(s => (s ? JSON.parse(s) : null));
      const report = () => E(`({shown: __rts.report().shown, title: document.querySelector('#report h2')?.textContent ?? '', survival: document.querySelector('#report .survival')?.textContent ?? '', keys: [...document.querySelectorAll('#report .acts button')].map(b => b.id + ':' + b.textContent)})`);
      // 放著不守：頁面一步一步走到 Node 算出來的那一步，等慢動作放完、戰報出來
      const playOut = async (label) => {
        const [seed, log] = await E('[__rts.seed(), __rts.log()]'), end = finish(seed, log);
        await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
        assert.equal(await E('__rts.hash()'), hashWorld(end), `${label}: the page reaches the same end as Node (tick ${end.tick})`);
        return end;
      };

      // 1. 開始選單：海斯多一顆「戰役」；選了從第 1 段開打（帶空降與本土防衛），開局說明與狀態列寫這一段
      await open(`${ALL}&seed=1944`, { menu: true });
      await E(`localStorage.removeItem(${JSON.stringify(KEY18)}); 0`);
      assert(!(await menu()).ids.includes('sm-mode-campaign'), 'menu: Rye has no campaign');
      await press('sm-map-hythe');
      const m = await menu();
      assert(m.ids.includes('sm-mode-landing') && m.ids.includes('sm-mode-campaign'), `menu: Hythe lists 海岸防守 and 戰役 (${m.ids})`);
      assert.equal(await E(`document.getElementById('sm-mode-campaign').textContent`), '戰役', 'menu: the key reads 戰役');
      await press('sm-mode-campaign');
      assert((await menu()).pressed.includes('sm-mode-campaign'), 'menu: 戰役 is the pressed mode');
      await press('sm-mode-landing');
      assert((await menu()).pressed.includes('sm-mode-landing') && (await E('__rts.report().data.landing?.stage ?? 0')) === 0, 'menu: back to 海岸防守 drops the stage');
      await press('sm-mode-campaign'); await press('sm-start'); await press('bb-start');
      const o1 = await E(`document.getElementById('start-order')?.textContent ?? ''`);
      assert.deepEqual(await landCmd(), { t: 'landing', stage: 1, drop: 1, hd: 1 }, 'menu: the battle log starts with landing stage 1 (with the airborne and the Home Guard)');
      assert.match(await hud(), /戰役 1／3 · 灘頭 · 第 0／3 波 · 擊沉 0 · 擊落 0$/, 'hud: the status line counts the stage\'s three waves');
      assert(o1.includes('戰役 1／3 · 灘頭') && o1.includes('這一段 3 波'), `page: the start order names stage 1 (${o1.slice(0, 120)})`);

      // 2. 網址直開第 2 段（沒有進度：不帶兵）：開局九個傘兵守著橋頭；放著不守打到守住，戰報的字與按鈕
      await open(`${ALL}&map=hythe&mode=landing&stage=2&seed=1944`);
      const o2 = await begin();
      assert.deepEqual(await landCmd(), { t: 'landing', stage: 2, drop: 1, hd: 1 }, 'url: stage 2 starts without a carry when nothing is stored');
      const foes = (await E('__rts.units()')).filter(u => u.alive && u.side === SIDE_ENEMY);
      assert.equal(foes.length, STAGES18[1][2].reduce((n, g) => n + g[2].length, 0), 'url: stage 2 opens with the paratroopers at the bridges');
      assert(o2.includes('傘兵守著運河三座橋'), `url: the start order tells of the bridges (${o2.slice(0, 120)})`);
      if (shots) { await E(`__rts.focus(${STAGES18[1][2][0][0]}, ${STAGES18[1][2][0][1]}, 1.4); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1018-stage2-bridge.png')); }
      const end2 = await playOut('stage 2');
      assert.equal(end2.winner, 0, 'stage 2: fixture — left alone the canal holds in Node (card: balance comes later)');
      let rep = await report();
      assert(rep.shown && rep.title === '守住運河橋', `report: 守住運河橋 (${JSON.stringify(rep)})`);
      assert.match(rep.survival, /^撐到第 2／2 波/, `report: the survival line counts the stage's waves (${rep.survival})`);
      assert.deepEqual(rep.keys, ['rp-look:看戰場', 'rp-next:下一段：停止線', 'rp-again:重打這一段'], 'report: a held stage offers the next one or a replay');
      if (shots) await shot(page, path.join(shots, 'r1018-report-held.png'));

      // 3. 「下一段」：存下進度、第 3 段帶著活下來的兵開局（開局的裝甲連換成這些）
      const kept = survivors18(end2);
      await press('rp-next');
      assert.deepEqual(await progress(), { v: 1, stage: 3, carry: kept }, `next: the progress holds stage 3 and the ${kept.length} survivors`);
      const o3 = await begin();
      assert.deepEqual(await landCmd(), { t: 'landing', stage: 3, carry: kept, drop: 1, hd: 1 }, 'next: the stage-3 log carries them');
      const land3 = await E('__rts.report().data.landing');
      assert(land3.stage === 3 && land3.wave === 0 && land3.waves === 3, `next: the page is on stage 3, wave 0 of 3 (${JSON.stringify(land3)})`);
      assert(o3.includes('戰役 3／3 · 停止線'), `next: the start order names stage 3 (${o3.slice(0, 120)})`);
      const end3 = await playOut('stage 3');
      rep = await report();
      if (end3.winner === 0) assert(rep.title === '戰役完成' && rep.keys.join() === 'rp-look:看戰場,rp-first:從第 1 段再打', `report: the last stage held — 戰役完成 (${JSON.stringify(rep)})`);
      else assert(rep.title === '停止線失守' && rep.keys.join() === 'rp-look:看戰場,rp-again:重打這一段,rp-first:從第 1 段重來', `report: the stop line falls — 重打 or 從第 1 段 (${JSON.stringify(rep)})`);
      if (shots) await shot(page, path.join(shots, `r1018-report-stage3-${end3.winner === 0 ? 'held' : 'lost'}.png`));

      // 4. 「重打這一段」帶的是同一批兵（進度不動）；「從第 1 段」清掉進度
      if (end3.winner !== 0) {
        await press('rp-again');
        await begin();
        assert.deepEqual(await landCmd(), { t: 'landing', stage: 3, carry: kept, drop: 1, hd: 1 }, 'again: 重打這一段 starts stage 3 with the same carry');
        assert.deepEqual(await progress(), { v: 1, stage: 3, carry: kept }, 'again: the progress is unchanged');
        await E(`__rts.stepN(${end3.tick} - __rts.tick())`); await sleep(2800); await frames();
        assert.equal(await E('__rts.hash()'), hashWorld(end3), 'again: the same carry, the same end');
      }
      await press('rp-first');
      await begin();
      assert.deepEqual([await progress(), await landCmd()], [null, { t: 'landing', stage: 1, drop: 1, hd: 1 }], 'first: 從第 1 段 clears the progress and starts stage 1');

      // 5. 閥：?noR1018=1 的海岸防守沒有戰役（網址的 stage 不算、選單沒有「戰役」）；一份帶 stage 的紀錄照樣重播成 Node 的雜湊
      await open(`${ALL.replace('noR1018=0', 'noR1018=1')}&map=hythe&mode=landing&stage=2&seed=1944`);
      await begin();
      assert.deepEqual(await landCmd(), { t: 'landing', drop: 1, hd: 1 }, 'valve: ?noR1018=1 ignores the stage in the URL');
      assert.match(await hud(), /^.*海岸防守 · 第 0／8 波/, 'valve: the status line is plain coastal defence');
      const lg = [{ t: 'map', id: 5, vegetation: 1, sym: 1 }, { t: 'landing', drop: 1, hd: 1, stage: 3, carry: kept }, ECO1014].map(cmd => ({ tick: 0, cmd })), T = 4000;
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(lg)}, ${T})`), hashWorld(runLog(createWorld(1944), lg, T)), 'valve: with ?noR1018=1 a campaign log replays to the Node hash');
      await open(`${ALL.replace('noR1018=0', 'noR1018=1')}&seed=1944`, { menu: true });
      await press('sm-map-hythe');
      assert(!(await menu()).ids.includes('sm-mode-campaign'), 'valve: ?noR1018=1 lists no 戰役');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`campaign1018 browser: menu stage 1, url stage 2 held at ${end2.tick}, ${kept.length} carried, stage 3 ${end3.winner === 0 ? 'held' : 'lost'} at ${end3.tick}, valve, replay`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
