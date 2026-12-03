// R056 天候（真的 Chrome，412×915 直式手機、觸控）：卡面驗收 6。
//   開始選單設定頁的「天候」有三顆（晴／霧／雨），跟 R1027 的「時間」四顆一起在四種畫面大小都是整顆 44 像素、不用捲；按「霧」新開的局第 0 步的 rules 帶 weather＝1，
//   設定那一行寫「霧」；開打時場景有霧氣、提示列說起霧、空中鍵寫「霧裡不飛」；按「雨」的局場景有比霧淡的霧氣、提示列說下雨；黃昏加霧兩個都帶；
//   對照 ?noR056=1&weather=1：沒有那一列、rules 沒有 weather、場景沒有霧氣；沒有頁面錯誤。
//   R056_SHOTS=<資料夾> 另外存截圖。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { FOG_NOTE56, RAIN_NOTE56, NO_FLY56 } from '../src/ui/weather056.ts';
import { WX_LOOK56 } from '../src/render/weather056.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r056-browser-')), shots = process.env.R056_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ON = 'noR1026=0&noR1027=0&noR056=0&noR093=0';   // noR093=0：測試預設把空中支援關掉（tools/cdp.mjs 的 full93），這裡要看空中鍵

await runOrSkip('weather056', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12684 }, async ({ open, page }) => {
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
      const battle = async () => { await press('sm-start'); await E("(() => { __rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); return 0; })()"); await frames(); await frames(); };

      // 1. 設定頁「天候」三顆，跟「時間」一起四種大小都放得下；預設晴
      await open(ON, { menu: true });
      await press('sm-setup');
      let m = await menu();
      const keys = ['sm-clear', 'sm-fog', 'sm-rain'];
      assert(keys.every(id => m.ids.includes(id)) && m.pressed.includes('sm-clear') && m.ids.includes('sm-dusk'), `setup: a 天候 row with three keys next to the four 時間 keys, 晴 pressed (${JSON.stringify(m)})`);
      assert.deepEqual(m.ids.filter(id => keys.includes(id)), keys, 'setup: 晴, 霧, 雨 in that order');
      for (const [w, h, mob] of [[412, 915, true], [360, 780, true], [860, 412, true], [1280, 800, false]]) {
        await size(w, h, mob);
        const off = await offenders();
        if (shots) await shot(page, path.join(shots, `r056-layout-${w}x${h}.png`));
        assert.deepEqual(off, [], `layout: every key of the setup page is a whole reachable 44px target without scrolling at ${w}×${h} (${JSON.stringify(off)})`);
      }
      await size(412, 915, true);
      // 2. 按「霧」：新開的局帶 weather＝1
      await press('sm-fog');
      m = await menu();
      assert(m.pressed.includes('sm-fog') && !m.pressed.includes('sm-clear'), 'setup: 霧 is pressed');
      assert.equal((await rules())[0]?.weather, 1, 'setup: the new game carries weather=1 in its tick-0 rules');
      if (shots) await shot(page, path.join(shots, 'r056-setup.png'));
      await press('sm-setup-done');
      m = await menu();
      assert(m.setup.includes('霧'), `setup: the summary says 霧 (${m.setup})`);
      await battle();
      let v = await weather();
      assert(v.rules === 1 && v.wx === 1 && v.far === WX_LOOK56[1].far && v.color === WX_LOOK56[1].color, `fog: the scene has the fog haze (${JSON.stringify(v)})`);
      assert.equal(await hint(), FOG_NOTE56, 'fog: the hint line says it is foggy');
      const a = await air();
      assert(a && a.text === NO_FLY56 && a.disabled, `fog: the air key says 霧裡不飛 (${JSON.stringify(a)})`);
      if (shots) await shot(page, path.join(shots, 'r056-fog.png'));
      // 3. 雨
      await open(ON, { menu: true });
      await press('sm-setup'); await press('sm-rain'); await press('sm-setup-done');
      m = await menu();
      assert(m.setup.includes('雨'), `rain: the summary says 雨 (${m.setup})`);
      await battle();
      v = await weather();
      assert(v.rules === 2 && v.wx === 2 && v.far === WX_LOOK56[2].far, `rain: the scene has the lighter haze (${JSON.stringify(v)})`);
      assert.equal(await hint(), RAIN_NOTE56, 'rain: the hint line says it is raining');
      const b = await air();
      assert(!b || b.text !== NO_FLY56, `rain: the planes still fly (${JSON.stringify(b)})`);
      if (shots) await shot(page, path.join(shots, 'r056-rain.png'));
      // 4. 黃昏加霧：兩個都帶
      await open(ON, { menu: true });
      await press('sm-setup'); await press('sm-dusk'); await press('sm-fog');
      const r = (await rules())[0];
      assert(r?.night === 2 && r?.weather === 1, `both: dusk and fog ride together (${JSON.stringify(r)})`);
      await press('sm-setup-done');
      m = await menu();
      assert(/黃昏 · 霧/.test(m.setup), `both: the summary says 黃昏 · 霧 (${m.setup})`);
      // 5. 對照：?noR056=1&weather=1
      await open('noR1026=0&noR1027=0&noR056=1&weather=1', { menu: true });
      await press('sm-setup');
      m = await menu();
      assert(!m.ids.some(id => keys.includes(id)) && m.ids.includes('sm-dusk'), `control: with ?noR056=1 no 天候 row (${m.ids.join(',')})`);
      assert(!(await rules()).some(x => x.weather), 'control: with ?noR056=1 the address weather=1 is ignored');
      await press('sm-setup-done'); await battle();
      v = await weather();
      assert(v.rules === 0 && v.wx === 0, `control: and the scene has no haze (${JSON.stringify(v)})`);
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log('weather056 browser: three 天候 keys fit 4 sizes with the 時間 row, fog carries weather=1 with haze, hint and grounded planes, rain carries weather=2 with lighter haze, dusk+fog ride together, control has no row');
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
