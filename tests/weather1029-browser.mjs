// R1029 天候半路變（真的 Chrome，412×915 直式手機、觸控）：卡面驗收 6。
//   開始選單設定頁的「天候」有五顆（晴／霧／雨／晨霧／陣雨），跟「時間」五顆一起在四種畫面大小都是整顆 44 像素、不用捲；
//   按「晨霧」新開的局第 0 步的 rules 帶 weather＝3、設定那一行寫「晨霧」；開打時場景有霧氣、狀態列寫「霧散還有 5:00」、空中鍵寫「霧裡不飛」；
//   走到散一半霧氣變淡、寫「散盡還有」、照樣不飛；散完沒有霧氣、不寫倒數、提示列說霧散盡了、空中鍵不再寫霧裡不飛；
//   按「陣雨」的局有雨的霧氣、寫「雨停還有 6:00」；雨停了沒有霧氣、寫「地面乾還有」、提示列說雨停了；乾了不寫；
//   對照 ?noR1029=1&weather=3：只有三顆、rules 沒有 weather；沒有頁面錯誤。R1029_SHOTS=<資料夾> 另外存截圖。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { NO_FLY56 } from '../src/ui/weather056.ts';
import { MORNING_NOTE29, CLEAR_NOTE29, STOP_NOTE29 } from '../src/ui/weather1029.ts';
import { FOG_HOLD29, LIFT29, LIFTING29, RAIN_HOLD29, MUD_END29 } from '../src/sim/weather1029.ts';
import { WX_LOOK56, LIFT_FAR29 } from '../src/render/weather056.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1029-browser-')), shots = process.env.R1029_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ON = 'noR1026=0&noR1027=0&noR1028=0&noR056=0&noR1029=0&noR093=0';   // noR093=0：要看空中鍵（測試預設把空中支援關掉）
const CALM = `${ON}&noR018=1`;   // 開打的那幾局：沒有敵方電腦

await runOrSkip('weather1029', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12686 }, async ({ open, page }) => {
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

      // 1. 設定頁「天候」五顆，跟「時間」五顆一起四種大小都放得下；預設晴
      await open(ON, { menu: true });
      await press('sm-setup');
      let m = await menu();
      const keys = ['sm-clear', 'sm-fog', 'sm-rain', 'sm-morning', 'sm-shower'];
      assert.deepEqual(m.ids.filter(id => keys.includes(id)), keys, `setup: 晴, 霧, 雨, 晨霧, 陣雨 in that order (${m.ids.join(',')})`);
      assert(m.pressed.includes('sm-clear') && m.ids.includes('sm-cycle'), `setup: 晴 pressed, the five 時間 keys are there too (${JSON.stringify(m)})`);
      for (const [w, h, mob] of [[412, 915, true], [360, 780, true], [860, 412, true], [1280, 800, false]]) {
        await size(w, h, mob);
        const off = await offenders();
        if (shots) await shot(page, path.join(shots, `r1029-layout-${w}x${h}.png`));
        assert.deepEqual(off, [], `layout: every key of the setup page is a whole reachable 44px target without scrolling at ${w}×${h} (${JSON.stringify(off)})`);
      }
      await size(412, 915, true);
      // 2. 按「晨霧」：新開的局帶 weather＝3，開打是霧。開打的局關掉敵方電腦（?noR018=1：敵人原地還擊）——玩家不動，電腦第 7,800 步以前就打下指揮部，空中鍵跟著收起來
      await open(CALM, { menu: true });
      await press('sm-setup');
      await press('sm-morning');
      m = await menu();
      assert(m.pressed.includes('sm-morning') && !m.pressed.includes('sm-clear'), 'setup: 晨霧 is pressed');
      assert.equal((await rules())[0]?.weather, 3, 'setup: the new game carries weather=3 in its tick-0 rules');
      await press('sm-setup-done');
      m = await menu();
      assert(m.setup.includes('晨霧'), `setup: the summary says 晨霧 (${m.setup})`);
      await battle();
      let v = await weather();
      assert(v.rules === 3 && v.wx === 1 && v.far === WX_LOOK56[1].far, `morning: the battle starts in the fog haze (${JSON.stringify(v)})`);
      assert.match(await count(), /霧散還有 (5:00|4:59)$/, `morning: the status line counts down to the lifting (${await count()})`);
      assert.equal(await hint(), MORNING_NOTE29, 'morning: the hint line says how the morning fog goes');
      let a = await air();
      assert(a && a.text === NO_FLY56 && a.disabled, `morning: the air key says 霧裡不飛 (${JSON.stringify(a)})`);
      if (shots) await shot(page, path.join(shots, 'r1029-morning-fog.png'));
      // 3. 散一半：霧氣變淡、寫「散盡還有」、照樣不飛
      await go(FOG_HOLD29 + LIFT29 / 2 - await tick());
      v = await weather();
      assert(v.wx === LIFTING29 && v.far > WX_LOOK56[1].far && v.far < LIFT_FAR29, `morning: half way the haze is thinner (${JSON.stringify(v)})`);
      assert.match(await count(), /散盡還有 1:(30|29)$/, `morning: the status line counts down to clear (${await count()})`);
      a = await air();
      assert(a && a.text === NO_FLY56, `morning: still no planes (${JSON.stringify(a)})`);
      if (shots) await shot(page, path.join(shots, 'r1029-morning-lifting.png'));
      // 4. 散盡：沒有霧氣、沒有倒數、提示列說散盡、飛機可以叫
      await go(FOG_HOLD29 + LIFT29 + 20 - await tick());
      v = await weather();
      assert(v.wx === 0, `morning: then the haze is gone (${JSON.stringify(v)})`);
      const c = await count();
      assert(!/散盡|霧散/.test(c), `morning: no weather countdown any more (${c})`);
      assert.equal(await hint(), CLEAR_NOTE29, 'morning: the hint line says the fog has lifted');
      a = await air();
      assert(a && a.text !== NO_FLY56, `morning: the air key no longer says 霧裡不飛 (${JSON.stringify(a)})`);
      if (shots) await shot(page, path.join(shots, 'r1029-morning-clear.png'));
      // 5. 陣雨：雨 → 停了地面還濕 → 乾了
      await open(CALM, { menu: true });
      await press('sm-setup'); await press('sm-shower');
      assert.equal((await rules())[0]?.weather, 4, 'shower: the new game carries weather=4');
      await press('sm-setup-done');
      m = await menu();
      assert(m.setup.includes('陣雨'), `shower: the summary says 陣雨 (${m.setup})`);
      await battle();
      v = await weather();
      assert(v.rules === 4 && v.wx === 2 && v.far === WX_LOOK56[2].far, `shower: the battle starts in the rain haze (${JSON.stringify(v)})`);
      assert.match(await count(), /雨停還有 (6:00|5:59)$/, `shower: the status line counts down to the rain stopping (${await count()})`);
      if (shots) await shot(page, path.join(shots, 'r1029-shower-rain.png'));
      await go(RAIN_HOLD29 + 20 - await tick());
      v = await weather();
      assert(v.wx === 0, `shower: once it stops the haze is gone (${JSON.stringify(v)})`);
      assert.match(await count(), /地面乾還有 3:\d\d$/, `shower: the status line counts down to dry ground (${await count()})`);
      assert.equal(await hint(), STOP_NOTE29, 'shower: the hint line says the rain stopped');
      await go(MUD_END29 + 20 - await tick());
      assert(!/地面乾|雨停/.test(await count()), `shower: and when it is dry there is no countdown (${await count()})`);
      // 6. 對照：?noR1029=1&weather=3
      await open('noR1026=0&noR1027=0&noR1028=0&noR056=0&noR1029=1&weather=3', { menu: true });
      await press('sm-setup');
      m = await menu();
      assert(!m.ids.includes('sm-morning') && !m.ids.includes('sm-shower') && m.ids.includes('sm-rain') && m.pressed.includes('sm-clear'), `control: with ?noR1029=1 three keys, 晴 pressed (${m.ids.join(',')})`);
      assert(!(await rules()).some(r => r.weather), 'control: with ?noR1029=1 the address weather=3 is ignored');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log('weather1029 browser: five 天候 keys fit 4 sizes with the five 時間 keys, 晨霧 carries weather=3 and lifts (haze thins, countdown, planes after), 陣雨 stops and dries, control has three keys');
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
