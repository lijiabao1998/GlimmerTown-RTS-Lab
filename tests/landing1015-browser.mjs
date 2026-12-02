// R1015 海岸防守在真的 Chrome（卡面驗收 7）：開始選單選海斯多一顆「海岸防守」、布陣的「海岸」鍵、網址直開、狀態列與戰報的字、
// 畫得出海和駁船、?noR1015=1 什麼都沒有、閥關著時帶 landing 的紀錄照樣重播成 Node 的雜湊、沒有頁面錯誤。
// R1015_SHOTS=<資料夾> 另外存兩張截圖（海與駁船、搶灘）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { build } from 'vite';
import { withBrowser, touchTap, shot, sleep, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld, UK_BARGE } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { FIRST15, WAVES15, sea15 } from '../src/sim/landing1015.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// PNG（8 位元 RGB／RGBA、不交錯）解碼：跟 tests/house-art-browser.mjs 同一段
function png(buf) {
  let p = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]; } else if (type === 'IDAT') idat.push(data); else if (type === 'IEND') break;
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      let v = line[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + x] = v & 255;
    }
  }
  return { w, h, bpp, data: out };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1015-browser-')), shots = process.env.R1015_SHOTS;
await runOrSkip('landing1015', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12670 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,l:r.left,t:r.top,r:r.right,b:r.bottom,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),text:e.textContent}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const menu = () => E(`(()=>{const m=document.getElementById('start-menu');return {open:!!m&&!m.hidden,ids:m?[...m.querySelectorAll('button')].map(b=>b.id):[],pressed:m?[...m.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.id):[]}})()`);
      const landing = () => E('__rts.report().data.landing ?? null');
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);

      // 1. 開始選單：選海斯才多一顆「海岸防守」（喪屍防守照舊不在海斯）；選了開打，紀錄裡有 landing、沒有電腦、沒有據點
      await open('noR1015=0&seed=1944', { menu: true });
      assert(!(await menu()).ids.includes('sm-mode-landing'), 'menu: Rye has no coast defence');
      await press('sm-map-hythe');
      let m = await menu();
      assert(m.ids.includes('sm-mode-landing') && !m.ids.includes('sm-mode-zombies'), `menu: Hythe lists 海岸防守 and not 喪屍防守 (${m.ids})`);
      assert.equal(await E(`document.getElementById('sm-mode-landing').textContent`), '海岸防守', 'menu: the key reads 海岸防守');
      await press('sm-mode-landing');
      m = await menu();
      assert(m.pressed.includes('sm-mode-landing') && (await landing())?.wave === 0 && await E('__rts.map()') === 5, `menu: picking it opens a coast defence on Hythe (${m.pressed})`);
      await press('sm-mode-battle');
      assert.equal(await landing(), null, 'menu: 一般對戰 turns it off again');
      await press('sm-mode-landing');
      await press('sm-start');
      await press('bb-start');
      const lg = await E('__rts.log()');
      assert(lg.some(c => c.tick === 0 && c.cmd.t === 'landing'), 'menu: the battle log starts with landing at tick 0');
      assert(!lg.some(c => c.cmd.t === 'ai' || c.cmd.t === 'bridgehead'), `menu: no computer opponent and no bridgehead (${lg.map(c => c.cmd.t)})`);
      assert.match(await hud(), /海岸防守 · 第 0／8 波 · 擊沉 0$/, 'hud: the status line reads 海岸防守 · 第 0／8 波 · 擊沉 0');
      assert((await E(`document.getElementById('start-order')?.textContent ?? ''`)).includes('海岸防守'), 'page: the start order names the coast defence');
      const units = await E('__rts.units()');
      assert(!units.some(u => u.alive && u.side === 1), 'page: no enemy unit on the map at the start');

      // 2. 布陣的「海岸」鍵（沒有開始選單的流程）：海斯才有、跟小地圖不重疊、按了開、再按關
      await open('noR1015=0&map=hythe&seed=1944');
      const key = await rect('landing-pick'), mini = await E('__rts.minimap().rect');
      assert(key && key.text === '海岸' && !(await rect('zombies-pick')), `build: Hythe shows 海岸 and no 喪屍 key (${JSON.stringify(key)})`);
      assert(!(key.l < mini.right && mini.left < key.r && key.t < mini.bottom && mini.top < key.b), 'build: the key does not cover the minimap');
      await press('landing-pick');
      assert((await landing())?.wave === 0 && (await rect('landing-pick')).text === '海岸：開', 'build: a tap turns the coast defence on');
      await press('landing-pick');
      assert.equal(await landing(), null, 'build: another tap turns it off');
      await open('noR1015=0&seed=1944');
      assert.equal(await rect('landing-pick'), null, 'build: Rye has no 海岸 key');

      // 3. 網址直開＋畫面：關掉霧（?noR100=1）看海和駁船；海是藍灰色，跟岸上的草不一樣
      await open('noR1015=0&noR100=1&map=hythe&mode=landing&seed=1944');
      await E('__rts.pause(true); __rts.startBattle(); __rts.pause(true); 0');
      await E(`__rts.stepN(${FIRST15 + 300})`);
      const fleet = (await E('__rts.units()')).filter(u => u.alive && u.kind === UK_BARGE);
      assert.equal(fleet.length, WAVES15[0].length, `render: fixture — the first wave is at sea (${fleet.length})`);
      const b0 = fleet[0], cx = Math.floor(b0.x / 256), cz = Math.floor(b0.z / 256);
      await E(`__rts.focus(${cx + 3}, ${cz + 3}, 1.4); 0`); await frames(); await frames();
      const seen = await E('__rts.seen()');
      assert(fleet.filter(u => seen.includes(u.id)).length >= 1, `render: at least the barge in view is drawn (${seen.length} seen)`);
      assert.match(await hud(), /海岸防守 · 第 1／8 波 · 擊沉 0$/, 'hud: the status line counts the first wave');
      const file = await shot(page, path.join(shots ?? tmp, 'r1015-sea.png')), img = png(fs.readFileSync(file));
      const px = async (x, z) => { const [sx, sy] = await E(`__rts.screenOfCell(${x}, ${z})`), dpr = img.w / 412, i = (Math.round(sy * dpr) * img.w + Math.round(sx * dpr)) * img.bpp; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
      const w0 = createWorld(1); w0.landing = { version: 1 }; w0.n = 128;
      let sea = null, land = null;
      for (let d = 0; d < 8 && (!sea || !land); d++) {
        const sx = cx + 3 - d, sz = cz + 3 - d;   // 往海裡走，找一格離駁船遠一點的海
        if (!sea && sx >= 0 && sz >= 0 && sea15(w0, sx, sz) && fleet.every(u => Math.abs(Math.floor(u.x / 256) - sx) + Math.abs(Math.floor(u.z / 256) - sz) > 2)) sea = await px(sx, sz);
      }
      for (let d = 0; d < 8 && !land; d++) { const lx = cx + 4 + d, lz = cz + 4 + d; if (!sea15(w0, lx, lz)) land = await px(lx, lz); }
      assert(sea && land, 'render: fixture — a sea cell and a beach cell are on screen');
      assert(sea[2] > sea[0] + 12 && sea[2] >= sea[1] - 4, `render: the sea is drawn blue-grey (rgb ${sea})`);
      assert(!(land[2] > land[0] + 12 && land[2] >= land[1] - 4), `render: the land beside it is not (rgb ${land})`);
      // 搶灘：第一波靠岸放人之後，岸上有敵人；存一張圖
      await E(`__rts.stepN(900)`);
      const ashore = (await E('__rts.units()')).filter(u => u.alive && u.side === 1 && u.kind !== UK_BARGE);
      assert(ashore.length >= 1, 'render: the first wave is ashore');
      if (shots) { await E(`__rts.focus(${Math.floor(ashore[0].x / 256)}, ${Math.floor(ashore[0].z / 256)}, 1.2); 0`); await frames(); await frames(); await shot(page, path.join(shots, 'r1015-ashore.png')); }

      // 4. 閥：?noR1015=1 網址的 mode=landing 不收、選單沒有、布陣沒有海岸鍵
      await open('noR1015=1&map=hythe&mode=landing&seed=1944');
      assert.equal(await landing(), null, 'valve: ?noR1015=1 ignores mode=landing');
      assert.equal(await E(`!!document.getElementById('landing-pick')`), false, 'valve: ?noR1015=1 has no 海岸 key');
      await open('noR1015=1&seed=1944', { menu: true });
      await press('sm-map-hythe');
      assert(!(await menu()).ids.includes('sm-mode-landing'), 'valve: ?noR1015=1 lists no 海岸防守 on Hythe');

      // 5. 閥關著時重播一份帶 landing 的紀錄（過了第二波靠岸）：跟 Node 同一個雜湊；戰報的字
      const until = FIRST15 + 2400 + 900, log = [{ t: 'map', id: 5, vegetation: 1, sym: 1 }, { t: 'landing' }, ECO1014].map(cmd => ({ tick: 0, cmd }));
      const node = runLog(createWorld(1944), log, until);
      assert(node.landing && node.landing.wave === 2 && node.landing.landed >= 4, 'replay: fixture — two waves have sailed and landed in Node');
      await open('noR1015=1&seed=1944');
      const mid = hashWorld(node);
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(log)}, ${until})`), mid, 'replay: with ?noR1015=1 a landing log replays to the Node hash');
      const end = node; while (end.winner < 0 && end.tick < 40000) step(end, []);
      assert.equal(end.winner, 1, 'report: fixture — left undefended the coast falls in Node');
      await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
      assert.equal(await E('__rts.hash()'), hashWorld(end), 'report: the page reaches the same end as Node');
      const rep = await E(`({shown: __rts.report().shown, title: document.querySelector('#report h2, #report h1')?.textContent ?? '', survival: document.querySelector('#report .survival')?.textContent ?? '', table: document.querySelector('#report table')?.hidden})`);
      assert(rep.shown && rep.title.includes('海岸失守') && rep.table === true, `report: 海岸失守 with no kill table (${JSON.stringify(rep)})`);
      assert.match(rep.survival, new RegExp(`撐到第 ${end.landing.wave}／8 波 · 擊沉 ${end.landing.sunk} 艘`), `report: the survival line counts waves and sunk barges (${rep.survival})`);
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`landing1015 browser: menu, key, URL, sea rgb ${sea} vs land ${land}, ${seen.length} seen, replay ${mid}, report "${rep.title}" — ${rep.survival}`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
