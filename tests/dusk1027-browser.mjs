// R1027 黃昏與拂曉（真的 Chrome，412×915 直式手機、觸控）：卡面驗收 6。
//   開始選單設定頁的「時間」有四顆（白天／黃昏／拂曉／夜晚），四種畫面大小都是整顆 44 像素、不用捲；按「黃昏」新開的局第 0 步的 rules 帶 night＝2，
//   設定那一行寫「黃昏」；開打時畫面照白天、狀態列寫「天黑還有 3:00」；走到一半狀態列寫「全黑還有」、畫面暗一半；走完畫面是夜裡的光、狀態列寫「夜」；
//   彈種鍵黃昏的局一開始就有照明；按「拂曉」的局開局是夜裡的光、狀態列寫「天亮還有」；對照 ?noR1027=1&night=2：只有白天／夜晚、rules 沒有 night；沒有頁面錯誤。
//   R1027_SHOTS=<資料夾> 另外存截圖。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { START27, FADE27 } from '../src/sim/dusk1027.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1027-browser-')), shots = process.env.R1027_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });

await runOrSkip('dusk1027', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12683 }, async ({ open, page }) => {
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
      const ammo = () => E(`document.getElementById('b-ammo').textContent`);
      const go = async ticks => { for (let left = ticks; left > 0; left -= 400) await E(`__rts.stepN(${Math.min(400, left)})`); await frames(); await frames(); };
      const battle = async () => { await press('sm-start'); await E("(() => { __rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); return 0; })()"); await frames(); await frames(); };

      // 1. 設定頁「時間」四顆，四種大小都放得下；預設白天
      await open('noR1026=0&noR1027=0', { menu: true });
      await press('sm-setup');
      let m = await menu();
      assert(['sm-day', 'sm-dusk', 'sm-dawn', 'sm-night'].every(id => m.ids.includes(id)) && m.pressed.includes('sm-day'), `setup: a 時間 row with four keys, 白天 pressed (${JSON.stringify(m)})`);
      const order = m.ids.filter(id => ['sm-day', 'sm-dusk', 'sm-dawn', 'sm-night'].includes(id));
      assert.deepEqual(order, ['sm-day', 'sm-dusk', 'sm-dawn', 'sm-night'], 'setup: 白天, 黃昏, 拂曉, 夜晚 in that order');
      for (const [w, h, mob] of [[412, 915, true], [360, 780, true], [860, 412, true], [1280, 800, false]]) {
        await size(w, h, mob);
        const off = await offenders();
        if (shots && off.length) await shot(page, path.join(shots, `r1027-layout-${w}x${h}.png`));
        assert.deepEqual(off, [], `layout: every key of the setup page is a whole reachable 44px target without scrolling at ${w}×${h} (${JSON.stringify(off)})`);
      }
      await size(412, 915, true);
      // 2. 按「黃昏」：新開的局帶 night＝2
      await press('sm-dusk');
      m = await menu();
      assert(m.pressed.includes('sm-dusk') && !m.pressed.includes('sm-day'), 'setup: 黃昏 is pressed');
      assert.equal((await rules())[0]?.night, 2, 'setup: the new game carries night=2 in its tick-0 rules');
      if (shots) await shot(page, path.join(shots, 'r1027-setup.png'));
      await press('sm-setup-done');
      m = await menu();
      assert(m.setup.includes('黃昏'), `setup: the summary says 黃昏 (${m.setup})`);
      await battle();
      let v = await night();
      assert(v.rules === 2 && v.level === 0 && !v.dark, `dusk: the battle starts in daylight (${JSON.stringify(v)})`);
      assert.match(await count(), /天黑還有 (3:00|2:59)$/, 'dusk: the status line counts down to dark');
      assert.equal(await ammo(), '高爆', 'dusk: ammo starts on 高爆');
      for (const want of ['煙幕', '照明', '高爆']) { await press('b-ammo'); assert.equal(await ammo(), want, `dusk: the ammo key has 照明 from the start (${want})`); }
      if (shots) await shot(page, path.join(shots, 'r1027-dusk-0.png'));
      // 3. 走到一半：暗一半、寫全黑還有
      await go(START27 + FADE27 / 2 - 1);
      v = await night();
      assert(v.dark && v.level >= 45 && v.level <= 55, `dusk: half way through it is half dark (${JSON.stringify(v)})`);
      assert.match(await count(), /全黑還有 1:0\d$/, `dusk: the status line counts down to full dark (${await count()})`);
      if (shots) await shot(page, path.join(shots, 'r1027-dusk-half.png'));
      // 4. 走完：夜裡的光、寫「夜」
      await go(FADE27 / 2 + 20);
      v = await night();
      assert(v.dark && v.level === 100, `dusk: then it is night (${JSON.stringify(v)})`);
      assert.match(await count(), /　夜$/, `dusk: the status line says 夜 (${await count()})`);
      if (shots) await shot(page, path.join(shots, 'r1027-dusk-night.png'));
      // 5. 拂曉：開局是夜裡的光
      await open('noR1026=0&noR1027=0', { menu: true });
      await press('sm-setup'); await press('sm-dawn'); await press('sm-setup-done');
      m = await menu();
      assert(m.setup.includes('拂曉'), `dawn: the summary says 拂曉 (${m.setup})`);
      await battle();
      v = await night();
      assert(v.rules === 3 && v.level === 100 && v.dark, `dawn: the battle starts dark (${JSON.stringify(v)})`);
      assert.match(await count(), /天亮還有 (3:00|2:59)$/, 'dawn: the status line counts down to daylight');
      await go(START27 + FADE27 + 20);
      v = await night();
      assert(!v.dark && v.level === 0, `dawn: then it is day (${JSON.stringify(v)})`);
      assert.match(await count(), /　白天$/, `dawn: the status line says 白天 (${await count()})`);
      // 6. 對照：?noR1027=1&night=2
      await open('noR1026=0&noR1027=1&night=2', { menu: true });
      await press('sm-setup');
      m = await menu();
      assert(m.ids.includes('sm-day') && m.ids.includes('sm-night') && !m.ids.includes('sm-dusk') && !m.ids.includes('sm-dawn') && m.pressed.includes('sm-day'), `control: with ?noR1027=1 only 白天 and 夜晚 (${m.ids.join(',')})`);
      assert(!(await rules()).some(r => r.night), 'control: with ?noR1027=1 the address night=2 is ignored');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log('dusk1027 browser: four 時間 keys fit 4 sizes, dusk carries night=2, counts down, darkens by half then fully, dawn starts dark and ends in day, control has two keys');
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
