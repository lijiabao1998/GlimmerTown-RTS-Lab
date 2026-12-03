// R1026 夜戰（真的 Chrome，412×915 直式手機、觸控）：卡面驗收 6。
//   開始選單的設定頁多一列「時間」（白天／夜晚），四種畫面大小都是整顆 44 像素、不用捲；按「夜晚」新開的局第 0 步的 rules 帶 night＝1，
//   設定那一行寫「夜晚」；開打後畫面變暗（天光、月光、背景）；彈種鍵 高爆 → 煙幕 → 照明 → 高爆；
//   選榴彈砲、彈種換照明、點地面：送出 fireAt ammo＝flare，落地後世界有一發照明彈，畫面有亮點和一盞點光源；
//   回到「白天」新開一局：畫面照白天、燈全熄；對照 ?noR1026=1&night=1：沒有那一列、rules 沒有 night、彈種只在高爆和煙幕之間換；沒有頁面錯誤。
//   R1026_SHOTS=<資料夾> 另外存截圖。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { UK_HOWITZER, SUB } from '../src/sim/world.ts';
import { NIGHT_LOOK26 } from '../src/render/night1026.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1026-browser-')), shots = process.env.R1026_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });

await runOrSkip('night1026', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12682 }, async ({ open, page }) => {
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
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {ids:[...m.querySelectorAll('button')].map(b=>b.id),pressed:[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id),setup:document.getElementById('sm-setup')?.innerText??'',times:m.querySelector('[data-row="sm-times"], #sm-times')?.innerText??([...m.querySelectorAll('*')].find(e=>e.textContent==='時間')?.textContent??'')}})()`);
      const offenders = () => E(`(()=>{const bs=[...document.querySelectorAll('#start-menu button')];return bs.map(b=>{const r=b.getBoundingClientRect();return {id:b.id,w:Math.round(r.width),h:Math.round(r.height),inside:r.left>=0&&r.top>=0&&r.right<=innerWidth+0.5&&r.bottom<=innerHeight+0.5,hit:b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}}).filter(b=>b.w<44||b.h<44||!b.inside||!b.hit)})()`);
      const rules = () => E(`__rts.log().filter(c=>c.tick===0&&c.cmd.t==='rules').map(c=>c.cmd)`);
      const night = () => E('__rts.night()');
      const look = () => E(`(()=>{const v=__rts.night();return v})()`);
      const ammo = () => E(`(()=>{const b=document.getElementById('b-ammo');return {text:b.textContent,label:b.getAttribute('aria-label'),pressed:b.getAttribute('aria-pressed')}})()`);
      const cycle = async n => { const out = []; for (let i = 0; i < n; i++) { await press('b-ammo'); out.push((await ammo()).text); } return out; };

      // 1. 設定頁多一列「時間」，四種大小都放得下；預設白天
      await open('noR1026=0', { menu: true });
      await press('sm-setup');
      let m = await menu();
      assert(m.ids.includes('sm-day') && m.ids.includes('sm-night') && m.pressed.includes('sm-day') && !m.pressed.includes('sm-night'), `setup: a 時間 row with 白天 pressed (${JSON.stringify(m)})`);
      assert.deepEqual(await rules(), [], 'setup: a day game sends no night rule');
      for (const [w, h, mob] of [[412, 915, true], [360, 780, true], [860, 412, true], [1280, 800, false]]) {
        await size(w, h, mob);
        const off = await offenders();
        assert.deepEqual(off, [], `layout: every key of the setup page is a whole reachable 44px target without scrolling at ${w}×${h} (${JSON.stringify(off)})`);
      }
      await size(412, 915, true);
      // 2. 按「夜晚」：新開的局帶 night，設定那一行寫夜晚
      await press('sm-night');
      m = await menu();
      assert(m.pressed.includes('sm-night') && !m.pressed.includes('sm-day'), 'setup: 夜晚 is pressed');
      assert.equal((await rules())[0]?.night, 1, 'setup: the new game carries night=1 in its tick-0 rules');
      if (shots) await shot(page, path.join(shots, 'r1026-setup.png'));
      await press('sm-setup-done');
      m = await menu();
      assert(m.setup.includes('夜晚'), `setup: the summary says 夜晚 (${m.setup})`);
      await press('sm-start');
      await E("(() => { __rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); return 0; })()"); await frames();
      let v = await night();
      assert(v.rules === 1 && v.dark && v.dots === 0 && v.lights === 0, `night: the battle is dark with no flare yet (${JSON.stringify(v)})`);
      const bg = await E(`document.querySelector('canvas') ? 1 : 0`);
      assert.equal(bg, 1, 'fixture: the battle canvas exists');
      // 3. 彈種鍵：高爆 → 煙幕 → 照明 → 高爆
      assert.equal((await ammo()).text, '高爆', 'ammo: starts on 高爆');
      assert.deepEqual(await cycle(3), ['煙幕', '照明', '高爆'], 'ammo: at night the key cycles 高爆 → 煙幕 → 照明 → 高爆');
      // 4. 選榴彈砲、換照明、點地面
      const guns = await E(`__rts.units().filter(u => u.alive && u.side === 0 && u.kind === ${UK_HOWITZER})`);
      assert(guns.length > 0, 'fixture: the player has a howitzer');
      await E(`__rts.select(${JSON.stringify(guns.map(g => g.id))})`);
      assert.deepEqual(await cycle(2), ['煙幕', '照明'], 'ammo: switched to 照明');
      const fm = await night();
      assert(fm.ammo === 'flare' && fm.fireMode, `ammo: 照明 turns on fire mode (${JSON.stringify(fm)})`);
      const g = guns[0], n = await E('__rts.mapSize()');
      const cx = Math.max(0, Math.min(n - 1, Math.floor(g.x / SUB) + (g.x / SUB < n / 2 ? 10 : -10))), cz = Math.floor(g.z / SUB);
      await E(`__rts.focus(${cx + 0.5}, ${cz + 0.5}, 1)`); await frames();
      const [px, py] = await E(`__rts.screenOfCell(${cx}, ${cz})`);   // [x, y]（CSS 像素）
      await tap(px, py);
      const sent = (await E('__rts.log()')).filter(c => c.cmd.t === 'fireAt' && c.cmd.ammo === 'flare');
      assert(sent.length === 1 && sent[0].cmd.x === cx && sent[0].cmd.z === cz, `order: tapping the ground sends one flare fireAt at that cell (${JSON.stringify(sent)})`);
      for (let i = 0; i < 40 && !(await night()).flares.some(f => f.side === 0); i++) await E('__rts.stepN(10)');
      await frames();
      v = await night();
      const mine = v.flares.filter(f => f.side === 0);
      assert(mine.length >= 1 && Math.abs(Math.floor(mine[0].x / SUB) - cx) <= 3 && Math.abs(Math.floor(mine[0].z / SUB) - cz) <= 3, `flare: the shell lands near the cell and lights a flare (${JSON.stringify(v.flares)})`);
      assert(v.dots >= 1 && v.lights >= 1 && v.lights <= 4, `flare: the screen shows a bright dot and a point light (${JSON.stringify(v)})`);
      if (shots) { await E(`__rts.focus(${mine[0].x / SUB}, ${mine[0].z / SUB}, 1.6)`); await frames(); await shot(page, path.join(shots, 'r1026-flare.png')); }
      // 5. 回白天：新開一局畫面照白天、燈全熄
      await open('noR1026=0', { menu: true });
      await press('sm-setup'); await press('sm-day'); await press('sm-setup-done'); await press('sm-start');
      await E("(() => { __rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); return 0; })()"); await frames();
      v = await night();
      assert(v.rules === 0 && !v.dark && v.lights === 0 && v.dots === 0, `day: a day game is not dark (${JSON.stringify(v)})`);
      assert.deepEqual(await cycle(3), ['煙幕', '高爆', '煙幕'], 'day: the ammo key only has 高爆 and 煙幕');
      if (shots) await shot(page, path.join(shots, 'r1026-day.png'));
      // 6. 對照：?noR1026=1&night=1
      await open('noR1026=1&night=1', { menu: true });
      await press('sm-setup');
      m = await menu();
      assert(!m.ids.includes('sm-day') && !m.ids.includes('sm-night'), `control: with ?noR1026=1 there is no 時間 row (${m.ids.join(',')})`);
      assert(!(await rules()).some(r => r.night), 'control: with ?noR1026=1 the address night=1 is ignored');
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`night1026 browser: 時間 row fits 4 sizes, night rule sent, dark look ${NIGHT_LOOK26.bg.toString(16)}, ammo cycle, flare order → flare + light, day resets, control has no row`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
