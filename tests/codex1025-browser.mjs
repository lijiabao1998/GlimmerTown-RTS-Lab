// R1025 兵種圖鑑（真的 Chrome，412×915 直式手機、觸控）：卡面驗收 6。
//   開打後按「？」：說明下面「兵種圖鑑」在「知道了」左邊、點得到、44 像素以上、一排排得下；
//   按了換成圖鑑：21 段、面板在畫面裡、捲得到最後一段（布倫機槍車）、畫面上沒有拉丁字母（卡號除外）；再按回說明；
//   開著圖鑑按「知道了」、再按「？」：回到說明那一頁；對照：?noR1025=1 說明裡沒有這顆鍵；沒有頁面錯誤。
//   R1025_SHOTS=<資料夾> 另外存截圖。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1025-browser-')), shots = process.env.R1025_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ON = 'noR1025=0', OFF = 'noR1025=1';

await runOrSkip('codex1025', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12681 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const center = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden||!e.offsetParent)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const c = await center(id); assert(c && c.hit, `fixture: ${id} can be tapped (${JSON.stringify(c)})`); await touchTap(page, c.x, c.y); await frames(); };
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); return 0; })()");
      const state = () => E(`(()=>{const h=document.getElementById('help'),v=h.querySelector('.codex25'),c=h.querySelector('.help-copy:not(.codex25)'),k=document.getElementById('codex-open'),ok=document.getElementById('help-ok'),a=h.querySelector('.acts');
        const r=e=>{const q=e.getBoundingClientRect();return {x:Math.round(q.x),y:Math.round(q.y),w:Math.round(q.width),h:Math.round(q.height),r:Math.round(q.right),b:Math.round(q.bottom)}};
        return {open:!h.hidden,codex:!!v&&!v.hidden,copy:!c.hidden,label:k?k.textContent:null,key:k&&r(k),ok:r(ok),sections:v?v.querySelectorAll('.cx').length:0,vw:innerWidth,vh:innerHeight,panel:r(h.querySelector('.panel')),spill:a.scrollWidth-a.clientWidth}})()`);

      // 面板上（框內）每一個 fixed 的元素，中心點到的若不是說明自己就算蓋住（開始選單的鍵、R901 三顆鍵……）
      const covered = () => E(`(()=>{const h=document.getElementById('help'),p=h.querySelector('.panel').getBoundingClientRect(),out=[];for(const e of document.querySelectorAll('body *')){if(h.contains(e)||e.contains(h))continue;const cs=getComputedStyle(e);if(cs.position!=='fixed'||cs.visibility==='hidden'||cs.display==='none')continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;const x=r.x+r.width/2,y=r.y+r.height/2;if(x<=p.left||x>=p.right||y<=p.top||y>=p.bottom)continue;const t=document.elementFromPoint(x,y);if(t&&!h.contains(t))out.push(e.id||e.tagName)}return out.join(',')})()`);

      // 0. 開戰前（開始選單那幾顆鍵還在）按「？」開圖鑑：面板上沒有別的鍵蓋著
      await open(ON); await frames();
      await press('b-help');
      await press('codex-open');
      assert.equal(await covered(), '', 'menu: before the battle no start-menu key sits on top of the codex');
      if (shots) await shot(page, path.join(shots, 'r1025-menu-codex.png'));
      await press('help-ok');

      // 1. 開打、按「？」：鍵在「知道了」左邊、點得到、夠大、一排排得下
      await open(ON);
      await begin(); await frames();
      await press('b-help');
      let s = await state();
      assert(s.open && s.copy && !s.codex && s.label === '兵種圖鑑', `help: the help panel opens on the help text with a 兵種圖鑑 key (${JSON.stringify(s)})`);
      assert(s.key.h >= 44 && s.key.w >= 44, `help: the key is at least 44 px (${JSON.stringify(s.key)})`);
      assert(s.key.r <= s.ok.x && Math.abs(s.key.y - s.ok.y) <= 2, `help: the key sits left of 知道了 on the same row (${JSON.stringify([s.key, s.ok])})`);
      assert(s.spill <= 0 && s.ok.r <= s.vw, `help: both keys fit the row (spill ${s.spill}, 知道了 right ${s.ok.r} of ${s.vw})`);
      if (shots) await shot(page, path.join(shots, 'r1025-help.png'));

      // 2. 按「兵種圖鑑」：21 段、在畫面裡、捲得到最後一段、沒有拉丁字母
      await press('codex-open');
      s = await state();
      assert(s.codex && !s.copy && s.label === '回說明', `codex: the key swaps in the codex (${JSON.stringify(s)})`);
      assert.equal(s.sections, 21, 'codex: 21 entries');
      assert(s.panel.x >= 0 && s.panel.y >= 0 && s.panel.r <= s.vw && s.panel.b <= s.vh, `codex: the panel stays on screen (${JSON.stringify(s.panel)})`);
      const text = await E(`document.querySelector('#help .codex25').innerText`);
      const latin = text.replace(/docs\/tasks/g, '').replace(/R\d{3,4}/g, '').match(/[A-Za-z]+/g);
      assert.equal(latin, null, `codex: no Latin letters on screen apart from card numbers (${latin?.slice(0, 5)})`);
      assert(text.includes('血 160') && text.includes('裝甲 正面 78／側面 65／後面 55 公釐'), 'codex: the heavy tank shows its numbers');
      if (shots) await shot(page, path.join(shots, 'r1025-codex-top.png'));
      const last = await E(`(()=>{const v=document.querySelector('#help .codex25');const before=v.scrollHeight>v.clientHeight;v.scrollTop=v.scrollHeight;const box=v.getBoundingClientRect(),e=v.querySelector('.cx[data-kind="51"]').getBoundingClientRect();return {before,top:Math.round(e.top),bottom:Math.round(e.bottom),boxTop:Math.round(box.top),boxBottom:Math.round(box.bottom)}})()`);
      await frames();
      assert(last.before && last.top >= last.boxTop && last.bottom <= last.boxBottom + 1, `codex: the page scrolls down to the last entry (${JSON.stringify(last)})`);
      if (shots) await shot(page, path.join(shots, 'r1025-codex-end.png'));

      // 3. 回說明
      await press('codex-open');
      s = await state();
      assert(s.copy && !s.codex && s.label === '兵種圖鑑', `back: 回說明 brings the help text back (${JSON.stringify(s)})`);

      // 4. 開著圖鑑按「知道了」，再按「？」：回到說明那一頁
      await press('codex-open');
      await press('help-ok');
      assert(!(await state()).open, 'close: 知道了 closes the panel with the codex open');
      await press('b-help');
      s = await state();
      assert(s.open && s.copy && !s.codex && s.label === '兵種圖鑑', `close: reopened, the panel shows the help text again (${JSON.stringify(s)})`);
      await press('help-ok');

      // 5. 對照：?noR1025=1 沒有這顆鍵
      await open(OFF);
      await begin(); await frames();
      await press('b-help');
      const off = await E(`({key: !!document.getElementById('codex-open'), view: !!document.querySelector('#help .codex25'), body: document.body.classList.contains('r1025')})`);
      assert(!off.key && !off.view && !off.body, `control: with ?noR1025=1 the help panel has no codex (${JSON.stringify(off)})`);
      await press('help-ok');
      await open(OFF); await frames();
      await press('b-help');
      const under = await covered();
      assert(under.includes('sb-enter'), `control: with ?noR1025=1 the start-menu keys sit on top of the help panel (the guard sees the old overlap: ${under})`);
      if (shots) await shot(page, path.join(shots, 'r1025-control.png'));
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`codex1025 browser: menu not covered (control: ${under}), key ${s.key.w}×${s.key.h} left of 知道了, 21 entries, scrolls to the end, back, reopen on help, control has no key`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
