// R1035 天候多變（真的 Chrome，412×915 直式手機、觸控）：卡面驗收 7。
//   開始選單設定頁的「天候」有六顆（晴／霧／雨／晨霧／陣雨／多變），跟「時間」五顆一起在四種畫面大小都是整顆 44 像素、不用捲；
//   按「多變」新開的局第 0 步的 rules 帶 weather＝6、設定那一行寫「多變」；開打是晴、狀態列寫「下雨還有 4:00」、提示列說一輪怎麼走；
//   走到雨、霧、霧散一半、下一輪：霧氣、狀態列、提示列、空中鍵各自對得上，頁面的雜湊照 Node；
//   對照 ?noR1035=1&weather=6：只有五顆、rules 沒有 weather；帶 weather＝6 的紀錄照樣重播成 Node 的雜湊；沒有頁面錯誤。R1035_SHOTS=<資料夾> 另外存截圖。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld } from '../src/sim/world.ts';
import { runLog } from '../src/sim/step.ts';
import { NO_FLY56 } from '../src/ui/weather056.ts';
import { MANY_NOTE35, RAIN_NOTE35, FOG_NOTE35, CLEAR_NOTE35 } from '../src/ui/weather1035.ts';
import { LIFT29, LIFTING29 } from '../src/sim/weather1029.ts';
import { CYCLE35, RAIN_FROM35, FOG_FROM35, LIFT_FROM35 } from '../src/sim/weather1035.ts';
import { WX_LOOK56, LIFT_FAR29 } from '../src/render/weather056.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1035-browser-')), shots = process.env.R1035_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ON = 'noR1026=0&noR1027=0&noR1028=0&noR056=0&noR1029=0&noR1035=0&noR093=0';   // noR093=0：要看空中鍵（測試預設把空中支援關掉）
const CALM = `${ON}&noR018=1`;   // 開打的那一局：沒有敵方電腦（敵人原地還擊），玩家不動，打得過一整輪

await runOrSkip('weather1035', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12701 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      let mobile = true;
      const size = async (w, h, m = true) => { mobile = m; await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: m }); await page.send('Emulation.setTouchEmulationEnabled', { enabled: m, maxTouchPoints: 5 }); await frames(); };
      const tap = async (x, y) => {
        if (mobile) await touchTap(page, x, y);
        else for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
        await frames();
      };
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden||!e.offsetParent)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await tap(r.x, r.y); };
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {ids:[...m.querySelectorAll('button')].map(b=>b.id),pressed:[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id),setup:document.getElementById('sm-setup')?.innerText??''}})()`);
      const offenders = () => E(`(()=>{const bs=[...document.querySelectorAll('#start-menu button')];return bs.map(b=>{const r=b.getBoundingClientRect();return {id:b.id,w:Math.round(r.width),h:Math.round(r.height),inside:r.left>=0&&r.top>=0&&r.right<=innerWidth+0.5&&r.bottom<=innerHeight+0.5,hit:b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}}).filter(b=>b.w<44||b.h<44||!b.inside||!b.hit)})()`);
      const rules = () => E(`__rts.log().filter(c=>c.tick===0&&c.cmd.t==='rules').map(c=>c.cmd)`);
      const weather = () => E('__rts.weather()');
      const hint = () => E(`document.getElementById('hint')?.textContent ?? ''`);
      const air = () => E(`(()=>{const b=document.getElementById('b-air');return b&&!b.closest('[hidden]')?{text:b.textContent,disabled:b.disabled}:null})()`);
      const count = () => E(`(document.getElementById('count')?.textContent ?? '').replace(/\\u2060/g, '').replace(/\\u00a0/g, ' ')`);   // 狀態列的倒數字間有不換行的連接符、不換行空白
      const go = async ticks => { for (let left = ticks; left > 0; left -= 400) await E(`__rts.stepN(${Math.min(400, left)})`); await frames(); await frames(); };
      const tick = () => E('__rts.tick()');
      const battle = async () => { await press('sm-start'); await E("(() => { __rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); return 0; })()"); await frames(); await frames(); };

      // 1. 設定頁「天候」六顆，跟「時間」五顆一起四種大小都放得下；預設晴
      await open(ON, { menu: true });
      await press('sm-setup');
      let m = await menu();
      const keys = ['sm-clear', 'sm-fog', 'sm-rain', 'sm-morning', 'sm-shower', 'sm-many'];
      assert.deepEqual(m.ids.filter(id => keys.includes(id)), keys, `setup: 晴, 霧, 雨, 晨霧, 陣雨, 多變 in that order (${m.ids.join(',')})`);
      assert(m.pressed.includes('sm-clear') && m.ids.includes('sm-cycle'), `setup: 晴 pressed, the five 時間 keys are there too (${JSON.stringify(m)})`);
      for (const [w, h, mob] of [[412, 915, true], [360, 780, true], [860, 412, true], [1280, 800, false]]) {
        await size(w, h, mob);
        const off = await offenders();
        if (shots) await shot(page, path.join(shots, `r1035-layout-${w}x${h}.png`));
        assert.deepEqual(off, [], `layout: every key of the setup page is a whole reachable 44px target without scrolling at ${w}×${h} (${JSON.stringify(off)})`);
      }
      await size(412, 915, true);
      // 2. 按「多變」：新開的局帶 weather＝6，開打是晴
      await open(CALM, { menu: true });
      await press('sm-setup');
      await press('sm-many');
      m = await menu();
      assert(m.pressed.includes('sm-many') && !m.pressed.includes('sm-clear'), 'setup: 多變 is pressed');
      assert.equal((await rules())[0]?.weather, 6, 'setup: the new game carries weather=6 in its tick-0 rules');
      await press('sm-setup-done');
      m = await menu();
      assert(m.setup.includes('多變'), `setup: the summary says 多變 (${m.setup})`);
      await battle();
      let v = await weather();
      assert(v.rules === 6 && v.wx === 0, `clear: the battle starts clear (${JSON.stringify(v)})`);
      assert.match(await count(), /下雨還有 (4:00|3:59)$/, `clear: the status line counts down to the rain (${await count()})`);
      assert.equal(await hint(), MANY_NOTE35, 'clear: the hint line says how the weather goes round');
      let a = await air();
      assert(a && a.text !== NO_FLY56, `clear: the planes fly (${JSON.stringify(a)})`);
      // 3. 雨：雨的霧氣、寫「雨停還有」、提示列說下雨了
      await go(RAIN_FROM35 + 20 - await tick());
      v = await weather();
      assert(v.wx === 2 && v.far === WX_LOOK56[2].far, `rain: the rain haze (${JSON.stringify(v)})`);
      assert.match(await count(), /雨停還有 4:5\d$/, `rain: the status line counts down to the rain stopping (${await count()})`);
      assert.equal(await hint(), RAIN_NOTE35, 'rain: the hint line says it is raining');
      if (shots) await shot(page, path.join(shots, 'r1035-rain.png'));
      // 4. 霧：霧氣、寫「霧散還有」、飛機不飛
      await go(FOG_FROM35 + 20 - await tick());
      v = await weather();
      assert(v.wx === 1 && v.far === WX_LOOK56[1].far, `fog: the fog haze (${JSON.stringify(v)})`);
      assert.match(await count(), /霧散還有 3:5\d$/, `fog: the status line counts down to the lifting (${await count()})`);
      assert.equal(await hint(), FOG_NOTE35, 'fog: the hint line says the ground dried and the fog came in');
      a = await air();
      assert(a && a.text === NO_FLY56 && a.disabled, `fog: the air key says 霧裡不飛 (${JSON.stringify(a)})`);
      if (shots) await shot(page, path.join(shots, 'r1035-fog.png'));
      // 5. 散一半：霧氣變淡、寫「散盡還有」、照樣不飛
      await go(LIFT_FROM35 + LIFT29 / 2 - await tick());
      v = await weather();
      assert(v.wx === LIFTING29 && v.far > WX_LOOK56[1].far && v.far < LIFT_FAR29, `lift: half way the haze is thinner (${JSON.stringify(v)})`);
      assert.match(await count(), /散盡還有 1:(30|29)$/, `lift: the status line counts down to clear (${await count()})`);
      a = await air();
      assert(a && a.text === NO_FLY56, `lift: still no planes (${JSON.stringify(a)})`);
      // 6. 下一輪：沒有霧氣、寫「下雨還有」、提示列說霧散盡了、飛機可以叫；雜湊照 Node
      await go(CYCLE35 + 20 - await tick());
      v = await weather();
      assert(v.wx === 0, `round 2: the haze is gone (${JSON.stringify(v)})`);
      assert.match(await count(), /下雨還有 3:5\d$/, `round 2: the status line counts down to the next rain (${await count()})`);
      assert.equal(await hint(), CLEAR_NOTE35, 'round 2: the hint line says the fog has lifted');
      a = await air();
      assert(a && a.text !== NO_FLY56, `round 2: the air key no longer says 霧裡不飛 (${JSON.stringify(a)})`);
      const [seed, log, at] = await E('[__rts.seed(), __rts.log(), __rts.tick()]');
      assert.equal(await E('__rts.hash()'), hashWorld(runLog(createWorld(seed), log, at)), `round 2: the page is at the Node hash (tick ${at})`);
      if (shots) await shot(page, path.join(shots, 'r1035-round2.png'));
      // 7. 對照：?noR1035=1&weather=6 只有五顆、網址的 weather=6 不看；帶 weather＝6 的紀錄照樣重播
      await open('noR1026=0&noR1027=0&noR1028=0&noR056=0&noR1029=0&noR1035=1&weather=6', { menu: true });
      await press('sm-setup');
      m = await menu();
      assert(!m.ids.includes('sm-many') && m.ids.includes('sm-shower') && m.pressed.includes('sm-clear'), `control: with ?noR1035=1 five keys, 晴 pressed (${m.ids.join(',')})`);
      assert(!(await rules()).some(r => r.weather), 'control: with ?noR1035=1 the address weather=6 is ignored');
      const t2 = FOG_FROM35 + 100;
      assert.equal(await E(`__rts.pause(true); __rts.playLog(${seed}, ${JSON.stringify(log)}, ${t2})`), hashWorld(runLog(createWorld(seed), log, t2)), 'control: with ?noR1035=1 a weather=6 log replays to the Node hash');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`weather1035 browser: six 天候 keys fit 4 sizes with the five 時間 keys, 多變 carries weather=6 and goes clear → rain → fog → lifting → clear at ${at} (Node hash), control has five keys and replays`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
