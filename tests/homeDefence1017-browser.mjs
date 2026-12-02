// R1017 本土防衛的兵器在真的 Chrome（卡面驗收 8）：開始選單的海岸防守帶 hd、開局說明、開局四座碉堡的本土防衛隊、生產列的「本土防衛」一組、
// ?noR1017=1 照 R1016、閥關著時帶 hd 的紀錄照樣重播成 Node 的雜湊、畫得出碉堡頂上的人與布倫機槍車、沒有頁面錯誤。
// R1017_SHOTS=<資料夾> 另外存截圖（碉堡、布倫機槍車）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { build } from 'vite';
import { withBrowser, touchTap, shot, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld, SUB, UK_HG, UK_CARRIER } from '../src/sim/world.ts';
import { runLog } from '../src/sim/step.ts';
import { HYTHE_PILLBOXES } from '../src/sim/hytheMap.ts';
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
// 兩張同鏡位的圖，以 (sx, sy)（CSS 像素）為中心、半徑 r 的方框裡，有幾個像素明顯不一樣
const differ = (a, b, sx, sy, r) => {
  const dpr = a.w / 412; let n = 0;
  for (let y = Math.round((sy - r) * dpr); y <= Math.round((sy + r) * dpr); y++) for (let x = Math.round((sx - r) * dpr); x <= Math.round((sx + r) * dpr); x++) {
    if (x < 0 || y < 0 || x >= a.w || y >= a.h) continue;
    const i = (y * a.w + x) * a.bpp; if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 60) n++;
  }
  return n;
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1017-browser-')), shots = process.env.R1017_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
await runOrSkip('homeDefence1017', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12673 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const rect = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const r = await rect(id); assert(r && r.hit && r.w >= 44 && r.h >= 44, `fixture: ${id} is a reachable 44px target (${JSON.stringify(r)})`); await touchTap(page, r.x, r.y); await frames(); };
      const pick = group => E(`(()=>{const c=document.querySelector('#pb-catalog');if(!c)return [];const has=[...c.options].some(o=>o.value===${JSON.stringify(group)});if(has){c.value=${JSON.stringify(group)};c.dispatchEvent(new Event('change'));}return [...c.options].map(o=>o.value)})()`);
      const visible = () => E(`[...document.querySelectorAll('#prodbar button')].filter(b=>!b.hidden&&b.offsetParent!==null&&b.id.startsWith('pb-k')).map(b=>b.id)`);

      // 1. 開始選單：海斯的海岸防守開打，紀錄第 0 步的 landing 帶 hd；開局說明寫本土防衛隊；四座碉堡各一班
      await open('noR093=0&noR1015=0&noR1016=0&noR1017=0&seed=1944', { menu: true });
      await press('sm-map-hythe'); await press('sm-mode-landing'); await press('sm-start'); await press('bb-start');
      const lg = await E('__rts.log()');
      assert(lg.some(c => c.tick === 0 && c.cmd.t === 'landing' && c.cmd.drop === 1 && c.cmd.hd === 1), `menu: the battle log starts with landing drop 1 hd 1 (${JSON.stringify(lg.filter(c => c.cmd.t === 'landing'))})`);
      assert((await E(`document.getElementById('start-order')?.textContent ?? ''`)).includes('運河的四座碉堡由本土防衛隊守著'), 'page: the start order tells of the Home Guard in the pillboxes');
      await E('__rts.pause(true); __rts.stepN(1); 0');
      const hg = (await E('__rts.units()')).filter(u => u.alive && u.side === 0 && u.kind === UK_HG);
      assert.deepEqual(hg.map(u => [Math.floor(u.x / SUB), Math.floor(u.z / SUB)]), HYTHE_PILLBOXES.map(p => [...p]), 'page: one Home Guard section in each canal pillbox');

      // 2. 生產列：「本土防衛」一組只有兩項、按得到；一按就扣錢排進佇列
      assert((await pick('本土防衛')).includes('本土防衛'), 'catalog: the group menu offers 本土防衛'); await frames();
      assert.deepEqual(await visible(), ['pb-k50', 'pb-k51'], 'catalog: the group shows the Home Guard and the carrier');
      const keys = await E(`['pb-k50','pb-k51'].map(id=>{const b=document.getElementById(id),r=b.getBoundingClientRect();return {w:r.width,h:r.height,ri:r.right,bo:r.bottom,dis:b.disabled||b.getAttribute('aria-disabled')==='true',clip:b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1,hit:b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),text:b.textContent}})`);
      assert(keys.every(k => k.w >= 44 && k.h >= 44 && !k.clip && k.hit && k.ri <= 412 && k.bo <= 915 && !k.dis), `catalog: both keys are whole, enabled, reachable 44px targets (${JSON.stringify(keys)})`);
      assert(keys[0].text.includes('本土防衛隊') && keys[1].text.includes('布倫機槍車'), `catalog: the keys read 本土防衛隊 and 布倫機槍車 (${keys.map(k => k.text).join(' / ')})`);
      const s0 = (await E('__rts.eco()')).supply[0];
      await E("document.getElementById('pb-k51').click(); document.getElementById('pb-k50').click(); __rts.stepN(1); 0");   // 指令下一步才進模擬
      const e1 = await E('__rts.eco()'), income = (await E('__rts.tick()')) % 20 === 0 ? 1 : 0;
      assert.deepEqual([s0 - e1.supply[0] + income, e1.queue[0].slice(-2)], [30, [UK_CARRIER, UK_HG]], 'catalog: the taps cost 18 and 12 supply and queue both');
      for (let k = 0; k < 8; k++) await E('__rts.stepN(30)');
      const [seed, tick, hash, log] = await E('[__rts.seed(), __rts.tick(), __rts.hash(), __rts.log()]');
      assert.equal(hashWorld(runLog(createWorld(seed), log, tick)), hash, `replay: the page at tick ${tick} equals the Node replay of its own log`);
      const made = (await E('__rts.units()')).filter(u => u.alive && u.side === 0 && (u.kind === UK_HG || u.kind === UK_CARRIER)).length;
      assert.equal(made, 6, 'catalog: by tick 240 the carrier and a fifth Home Guard section are out');

      // 3. 閥：?noR1017=1 的海岸防守照 R1016（不帶 hd、沒有「本土防衛」一組、碉堡裡沒人）
      await open('noR093=0&noR1015=0&noR1016=0&noR1017=1&map=hythe&mode=landing&seed=1944');
      await E('__rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); 0');
      assert((await E('__rts.log()')).some(c => c.tick === 0 && c.cmd.t === 'landing' && c.cmd.drop === 1 && c.cmd.hd === undefined), 'valve: ?noR1017=1 sends landing without hd');
      assert(!(await pick('本土防衛')).includes('本土防衛'), 'valve: ?noR1017=1 has no 本土防衛 group');
      assert(!(await E('__rts.units()')).some(u => u.kind === UK_HG), 'valve: ?noR1017=1 has nobody in the pillboxes');

      // 4. 閥關著重播一份帶 hd、造了布倫機槍車的紀錄：跟 Node 同一個雜湊；畫得出碉堡頂上的人、布倫機槍車（跟同一步、同鏡位、不帶 hd 的局比）
      const opening = hd => [{ t: 'map', id: 5, vegetation: 1, sym: 1 }, { t: 'landing', drop: 1, ...(hd ? { hd: 1 } : {}) }, ECO1014].map(cmd => ({ tick: 0, cmd }));
      const made1 = [...opening(true), ...[UK_CARRIER, UK_HG].map(kind => ({ tick: 1, cmd: { t: 'produce', side: 0, kind } }))], without = opening(false), T = 360;
      const cid = runLog(createWorld(1944), made1, 199).units.find(u => u.kind === UK_CARRIER).id;
      const withHd = [...made1, { tick: 200, cmd: { t: 'move', side: 0, ids: [cid], x: 112, z: 116 } }];   // 布倫機槍車開到旁邊一塊空地（集結點上跟開局的步兵班疊在一起，會被那群人蓋住）
      const node = runLog(createWorld(1944), withHd, T), carrier = node.units[cid - 1], fifth = node.units.find(u => u.alive && u.kind === UK_HG && u.id > node.landing.from + 4);
      assert(carrier.alive && fifth && carrier.x === 112.5 * SUB && carrier.z === 116.5 * SUB && !node.units.some(u => u.alive && u !== carrier && Math.abs(u.x - carrier.x) <= 3 * SUB && Math.abs(u.z - carrier.z) <= 3 * SUB), 'replay: fixture — by tick 360 the carrier stands alone on (112, 116) and a fifth Home Guard section is out');
      const [px, pz] = HYTHE_PILLBOXES[2];
      const look = async (lg, x, z, zoom, name, y = 0.3) => {
        await open('noR093=0&noR1015=0&noR1016=0&noR1017=1&noR100=1&noR089=0&seed=1944');   // R089 的班組畫法（玩家看到的）：本土防衛隊是四個人
        const h = await E(`__rts.pause(true); __rts.playLog(1944, ${JSON.stringify(lg)}, ${T})`);
        await E(`__rts.focus(${x}, ${z}, ${zoom}); 0`); await frames(); await frames(); await frames();
        const img = png(fs.readFileSync(await shot(page, path.join(shots ?? tmp, `${name}.png`))));
        return { h, img, men: await E('__rts.men()'), at: await E(`__rts.screenOfPoint(${x}, ${y}, ${z})`) };
      };
      const a = await look(withHd, px + 0.5, pz + 0.5, 1.6, 'r1017-pillbox'), b = await look(without, px + 0.5, pz + 0.5, 1.6, 'r1017-pillbox-off');
      assert.equal(a.h, hashWorld(node), 'replay: with ?noR1017=1 a hd log replays to the Node hash');
      const pillDiff = differ(a.img, b.img, a.at[0], a.at[1] - 6, 10);   // 碉堡裡的人畫成碉堡頂上我方顏色的駐軍標記（同步兵進房子）
      assert(pillDiff >= 20, `render: the pillbox wears its garrison marker (${pillDiff} px differ from the same view without hd)`);
      const g1 = await look(withHd, fifth.x / SUB, fifth.z / SUB, 1.6, 'r1017-section'), g0 = await look(without, fifth.x / SUB, fifth.z / SUB, 1.6, 'r1017-section-off');
      assert(g1.men.sec.live - g0.men.sec.live >= 4, `render: a Home Guard section in the open is drawn as four men (${g1.men.sec.live} figures vs ${g0.men.sec.live} without it)`);
      const cx = carrier.x / SUB, cz = carrier.z / SUB;
      const c1 = await look(withHd, cx, cz, 1.6, 'r1017-carrier', 0.1), c0 = await look(without, cx, cz, 1.6, 'r1017-carrier-off', 0.1);   // 低的履帶小車：量貼地那一點
      const carDiff = differ(c1.img, c0.img, c1.at[0], c1.at[1], 9);
      assert(carDiff >= 25, `render: the carrier is drawn (${carDiff} px differ from the same view without it)`);
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`homeDefence1017 browser: menu hd 1, catalog ${keys.map(k => k.text).join(' / ')}, valve, replay ${a.h}, pillbox ${pillDiff} px, men ${g1.men.sec.live}/${g0.men.sec.live}, carrier ${carDiff} px`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
