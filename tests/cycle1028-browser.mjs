// R1028 日夜輪替（真的 Chrome，412×915 直式手機、觸控）：卡面驗收 6。
//   開始選單設定頁的「時間」有五顆（白天／黃昏／拂曉／夜晚／日夜），跟「天候」三顆一起在四種畫面大小都是整顆 44 像素、不用捲；
//   按「日夜」新開的局第 0 步的 rules 帶 night＝4、設定那一行寫「日夜」；開打時畫面照白天、狀態列寫「天黑還有 3:00」；
//   走到夜裡畫面是夜裡的光、狀態列寫「天亮還有」；走到拂曉一半暗一半、寫「全亮還有」；走過拂曉又是白天、寫「天黑還有 12:00」上下；
//   對照 ?noR1028=1&night=4：只有四顆、rules 沒有 night；沒有頁面錯誤。R1028_SHOTS=<資料夾> 另外存截圖。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { DAY28, FADE28, NIGHT28, OFFSET28 } from '../src/sim/cycle1028.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1028-browser-')), shots = process.env.R1028_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ON = 'noR1026=0&noR1027=0&noR1028=0&noR056=0';
const DARK = DAY28 - OFFSET28 + FADE28, DAWN = DARK + NIGHT28;   // 第一次全黑、第一次開始天亮

await runOrSkip('cycle1028', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12685 }, async ({ open, page }) => {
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
      const night = () => E('__rts.night()');
      const count = () => E(`(document.getElementById('count')?.textContent ?? '').replace(/\\u2060/g, '').replace(/\\u00a0/g, ' ')`);   // 狀態列的倒數字間有不換行的連接符、不換行空白
      const go = async ticks => { for (let left = ticks; left > 0; left -= 400) await E(`__rts.stepN(${Math.min(400, left)})`); await frames(); await frames(); };
      const tick = () => E('__rts.tick()');
      const battle = async () => { await press('sm-start'); await E("(() => { __rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); return 0; })()"); await frames(); await frames(); };

      // 1. 設定頁「時間」五顆，跟「天候」一起四種大小都放得下；預設白天
      await open(ON, { menu: true });
      await press('sm-setup');
      let m = await menu();
      const keys = ['sm-day', 'sm-dusk', 'sm-dawn', 'sm-night', 'sm-cycle'];
      assert.deepEqual(m.ids.filter(id => keys.includes(id)), keys, `setup: 白天, 黃昏, 拂曉, 夜晚, 日夜 in that order (${m.ids.join(',')})`);
      assert(m.pressed.includes('sm-day') && m.ids.includes('sm-fog'), `setup: 白天 pressed, the 天候 row is there too (${JSON.stringify(m)})`);
      for (const [w, h, mob] of [[412, 915, true], [360, 780, true], [860, 412, true], [1280, 800, false]]) {
        await size(w, h, mob);
        const off = await offenders();
        if (shots) await shot(page, path.join(shots, `r1028-layout-${w}x${h}.png`));
        assert.deepEqual(off, [], `layout: every key of the setup page is a whole reachable 44px target without scrolling at ${w}×${h} (${JSON.stringify(off)})`);
      }
      await size(412, 915, true);
      // 2. 按「日夜」：新開的局帶 night＝4
      await press('sm-cycle');
      m = await menu();
      assert(m.pressed.includes('sm-cycle') && !m.pressed.includes('sm-day'), 'setup: 日夜 is pressed');
      assert.equal((await rules())[0]?.night, 4, 'setup: the new game carries night=4 in its tick-0 rules');
      await press('sm-setup-done');
      m = await menu();
      assert(m.setup.includes('日夜'), `setup: the summary says 日夜 (${m.setup})`);
      await battle();
      let v = await night();
      assert(v.rules === 4 && v.level === 0 && !v.dark, `cycle: the battle starts in daylight (${JSON.stringify(v)})`);
      assert.match(await count(), /天黑還有 (3:00|2:59)$/, `cycle: the status line counts down to dark (${await count()})`);
      if (shots) await shot(page, path.join(shots, 'r1028-day.png'));
      // 3. 走到夜裡：夜裡的光、寫「天亮還有」
      await go(DARK + 1200 - await tick());
      v = await night();
      assert(v.dark && v.level === 100, `cycle: then it is night (${JSON.stringify(v)})`);
      assert.match(await count(), /天亮還有 [45]:\d\d$/, `cycle: the status line counts down to dawn (${await count()})`);
      if (shots) await shot(page, path.join(shots, 'r1028-night.png'));
      // 4. 拂曉一半：暗一半、寫「全亮還有」
      await go(DAWN + FADE28 / 2 - await tick());
      v = await night();
      assert(v.dark && v.level >= 45 && v.level <= 55, `cycle: half way through the dawn it is half dark (${JSON.stringify(v)})`);
      assert.match(await count(), /全亮還有 (1:00|0:59)$/, `cycle: the status line counts down to full day (${await count()})`);
      if (shots) await shot(page, path.join(shots, 'r1028-dawn.png'));
      // 5. 又是白天：寫「天黑還有」快 12 分鐘
      await go(DAWN + FADE28 + 20 - await tick());
      v = await night();
      assert(!v.dark && v.level === 0, `cycle: and then it is day again (${JSON.stringify(v)})`);
      assert.match(await count(), /天黑還有 11:\d\d$/, `cycle: the status line counts down to the next dark (${await count()})`);
      // 6. 對照：?noR1028=1&night=4
      await open('noR1026=0&noR1027=0&noR1028=1&noR056=0&night=4', { menu: true });
      await press('sm-setup');
      m = await menu();
      assert(!m.ids.includes('sm-cycle') && m.ids.includes('sm-dusk') && m.pressed.includes('sm-day'), `control: with ?noR1028=1 four keys, 白天 pressed (${m.ids.join(',')})`);
      assert(!(await rules()).some(r => r.night), 'control: with ?noR1028=1 the address night=4 is ignored');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log('cycle1028 browser: five 時間 keys fit 4 sizes with the 天候 row, 日夜 carries night=4, counts down day → night → dawn → day, control has four keys');
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
