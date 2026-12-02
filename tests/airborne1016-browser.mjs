// R1016 空降在真的 Chrome（卡面驗收 8）：開始選單的海岸防守帶 drop、狀態列的「擊落」、開局說明、開局的防空砲、?noR1016=1 照 R1015、
// 閥關著時帶 drop 的紀錄照樣重播成 Node 的雜湊、畫得出傘、落地的滑翔機、天上的運輸機、戰報的「擊落」「空降」、沒有頁面錯誤。
// R1016_SHOTS=<資料夾> 另外存兩張截圖（空降之前、傘與滑翔機）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { build } from 'vite';
import { withBrowser, touchTap, shot, sleep, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld, SUB, UK_AA } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';
import { FIRST15, PERIOD15 } from '../src/sim/landing1015.ts';
import { DROP16, GLIDER16, place93 } from '../src/sim/air93.ts';
import { ECO1014 } from '../tools/r1014-duel.mjs';

// PNG（8 位元 RGB／RGBA、不交錯）解碼：跟 tests/landing1015-browser.mjs 同一段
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
// 以 (sx, sy)（CSS 像素）為中心、半徑 r 的方框裡，有幾個像素合 test
const count = (img, sx, sy, r, test) => {
  const dpr = img.w / 412; let n = 0;
  for (let y = Math.round((sy - r) * dpr); y <= Math.round((sy + r) * dpr); y++) for (let x = Math.round((sx - r) * dpr); x <= Math.round((sx + r) * dpr); x++) {
    if (x < 0 || y < 0 || x >= img.w || y >= img.h) continue;
    const i = (y * img.w + x) * img.bpp; if (test(img.data[i], img.data[i + 1], img.data[i + 2])) n++;
  }
  return n;
};
const cream = (r, g, b) => r > 165 && g > 155 && b > 125 && r - b < 75;                                    // 傘布（0xd9d3c0，照了光）
const grey = (r, g, b) => Math.abs(r - g) < 20 && Math.abs(g - b) < 26 && r > 60 && r < 190;               // 敵方的野戰灰（0x77756c）
const launchTick = wave => FIRST15 + (wave - 1) * PERIOD15;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1016-browser-')), shots = process.env.R1016_SHOTS;
await runOrSkip('airborne1016', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12672 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const hud = () => E(`document.getElementById('count')?.textContent ?? ''`);

      // 1. 開始選單：海斯的海岸防守開打，紀錄第 0 步的 landing 帶 drop；狀態列多「擊落」；開局說明寫空降；開局有一門我方的防空砲
      await open('noR093=0&noR1015=0&noR1016=0&seed=1944', { menu: true });
      await press('sm-map-hythe'); await press('sm-mode-landing'); await press('sm-start'); await press('bb-start');
      const lg = await E('__rts.log()');
      assert(lg.some(c => c.tick === 0 && c.cmd.t === 'landing' && c.cmd.drop === 1), `menu: the battle log starts with landing drop 1 (${JSON.stringify(lg.filter(c => c.cmd.t === 'landing'))})`);
      assert.match(await hud(), /海岸防守 · 第 0／8 波 · 擊沉 0 · 擊落 0$/, 'hud: the status line adds 擊落 0');
      assert((await E(`document.getElementById('start-order')?.textContent ?? ''`)).includes('空降'), 'page: the start order tells of the airborne');
      await E('__rts.pause(true); __rts.stepN(2); 0');   // 防空砲在第 0 步、eco 之後才換上
      assert.equal((await E('__rts.units()')).filter(u => u.alive && u.side === 0 && u.kind === UK_AA).length, 1, 'page: one AA gun of ours at the start');

      // 2. 閥：?noR1016=1 的海岸防守照 R1015（不帶 drop、沒有「擊落」）
      await open('noR093=0&noR1015=0&noR1016=1&map=hythe&mode=landing&seed=1944');
      await E('__rts.pause(true); __rts.startBattle(); __rts.pause(true); 0');
      assert((await E('__rts.log()')).some(c => c.tick === 0 && c.cmd.t === 'landing' && c.cmd.drop === undefined), 'valve: ?noR1016=1 sends landing without drop');
      assert.match(await hud(), /海岸防守 · 第 0／8 波 · 擊沉 0$/, 'valve: ?noR1016=1 has no 擊落 on the status line');

      // 3. 閥關著重播一份帶 drop 的紀錄（第 5 波：滑翔機落地之後、傘還在落、運輸機正飛回去）：跟 Node 同一個雜湊；畫得出來
      const log = [{ t: 'map', id: 5, vegetation: 1, sym: 1 }, { t: 'landing', drop: 1 }, ECO1014].map(cmd => ({ tick: 0, cmd }));
      const node = runLog(createWorld(1944), log, launchTick(5) + 120);
      const before = node.tick;
      while (!(node.landing.air.parked.length && node.landing.air.chutes.length >= 2 && node.landing.air.chutes[0].t < 100)) step(node, []);
      const at = node.tick, a = node.landing.air, tr = node.sky.planes.find(p => p.kind === DROP16);
      assert(a.parked.length === 2 && tr && !node.sky.planes.some(p => p.kind === GLIDER16 && p.t >= 0 && p.t < p.T - 40), `replay: fixture — at ${at} a glider is down, sticks are falling, a transport is flying home`);
      await open('noR093=0&noR1015=0&noR1016=1&noR100=1&seed=1944');
      assert.equal(await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(log)}, ${before})`), hashWorld(runLog(createWorld(1944), log, before)), 'replay: fixture — before the drop it matches Node');
      const [gx, gz] = [a.parked[0] / SUB, a.parked[1] / SUB], c0 = a.chutes[0];
      await E(`__rts.focus(${(gx + c0.x / SUB) / 2}, ${(gz + c0.z / SUB) / 2}, 1.3); 0`); await frames(); await frames(); await frames();
      const shot0 = png(fs.readFileSync(await shot(page, path.join(shots ?? tmp, 'r1016-before.png'))));
      const canopyAt = async c => E(`__rts.screenOfPoint(${c.x / SUB}, ${(1.4 * c.t) / 120 + 0.25}, ${c.z / SUB})`);
      const gliderAt = await E(`__rts.screenOfPoint(${gx}, 0.08, ${gz})`);
      assert.equal(await E(`__rts.stepN(${at - before}); __rts.hash()`), hashWorld(node), 'replay: with ?noR1016=1 a drop log replays to the Node hash');
      await frames(); await frames(); await frames();
      const shot1 = png(fs.readFileSync(await shot(page, path.join(shots ?? tmp, 'r1016-airborne.png'))));
      const canopies = [];
      for (const c of a.chutes) { const [sx, sy] = await canopyAt(c); if (sx > 10 && sy > 10 && sx < 402 && sy < 905) canopies.push([count(shot0, sx, sy, 6, cream), count(shot1, sx, sy, 6, cream)]); }
      assert(canopies.length >= 2 && canopies.filter(([b, c]) => c >= b + 6).length >= Math.ceil(canopies.length / 2), `render: the falling canopies are drawn (${JSON.stringify(canopies)})`);
      const g = [count(shot0, gliderAt[0], gliderAt[1], 9, grey), count(shot1, gliderAt[0], gliderAt[1], 9, grey)];
      assert(g[1] >= g[0] + 25, `render: the glider lies in the field (${g})`);
      { const p = structuredClone(tr); place93(p); const [sx, sy] = await E(`__rts.screenOfPoint(${p.x / SUB}, 1.4, ${p.z / SUB})`);
        const t = [count(shot0, sx, sy, 9, grey), count(shot1, sx, sy, 9, grey)];
        if (sx > 10 && sy > 10 && sx < 402 && sy < 905) assert(t[1] >= t[0] + 15, `render: the transport flying home is drawn (${t})`); }

      // 4. 一路放著不守到結束：頁面跟 Node 同一個結局；戰報多「擊落」「空降」
      const end = node; while (end.winner < 0 && end.tick < 40000) step(end, []);
      assert.equal(end.winner, 1, 'report: fixture — left undefended the coast falls in Node');
      await E(`__rts.stepN(${end.tick} - __rts.tick())`); await sleep(2800); await frames();
      assert.equal(await E('__rts.hash()'), hashWorld(end), 'report: the page reaches the same end as Node');
      const survival = await E(`document.querySelector('#report .survival')?.textContent ?? ''`);
      assert.match(survival, new RegExp(`擊沉 ${end.landing.sunk} 艘（連人）· 擊落 ${end.landing.air.downed} 架 · 空降 ${end.landing.air.dropped} · 上岸 ${end.landing.landed}`), `report: the survival line counts planes shot down and the airborne (${survival})`);
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`airborne1016 browser: menu drop 1, valve, replay ${hashWorld(node)} at ${at}, canopies ${JSON.stringify(canopies)}, glider ${g}, report — ${survival}`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
