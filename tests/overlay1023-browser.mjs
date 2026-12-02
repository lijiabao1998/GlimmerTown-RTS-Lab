// R1023 戰報與說明蓋在最上面（真的 Chrome，412×915 直式手機、觸控）：卡面驗收 1–3。
//   開打後左邊「具／產／框」三顆鍵點得到；按「？」開說明：三顆鍵的位置點到的是說明，關掉又點得到鍵；
//   放著不動打到戰報（R1022 奪點戰的一局，最快打完）：三顆鍵的位置點到的是戰報，戰報第一行的第一個字也點得到；按「看戰場」鍵又回來；
//   對照：?noR1023=1 同一局，三顆鍵照舊蓋在說明與戰報上（證明這支守衛看得到這個問題）；沒有頁面錯誤。
//   R1023_SHOTS=<資料夾> 另外存截圖。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { withBrowser, touchTap, shot, sleep, ROOT } from '../tools/cdp.mjs';
import { runOrSkip } from '../tools/net-harness.mjs';
import { createWorld, hashWorld } from '../src/sim/world.ts';
import { runLog, step } from '../src/sim/step.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1023-browser-')), shots = process.env.R1023_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const ON = 'noR1022=0&noR1023=0', OFF = 'noR1022=0&noR1023=1', GAME = 'mode=points&seed=1944';
const KEYS = ['r901-top', 'r901-bar', 'r901-box'];
const finish = (seed, log) => { const w = runLog(createWorld(seed), log, 1); while (w.winner < 0 && w.tick < 40000) step(w, []); return w; };

await runOrSkip('overlay1023', async () => {
  try {
    await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp } });
    await withBrowser({ root: tmp, width: 412, height: 915, mobile: true, port: 12679 }, async ({ open, page }) => {
      const E = s => page.evaluate(s).catch(e => { throw new Error(`${e.message} ← ${String(s).slice(0, 120)}`); });
      const frames = () => E('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      // 每顆鍵的中心點到的是誰：key（鍵自己）、report、help，或別的元素
      const probe = () => E(`(()=>{const out=[];for(const id of ${JSON.stringify(KEYS)}){const b=document.getElementById(id);if(!b){out.push('missing');continue;}const r=b.getBoundingClientRect();const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        out.push(!e?'none':b.contains(e)?'key':document.getElementById('report')?.contains(e)?'report':document.getElementById('help')?.contains(e)?'help':(e.id||e.tagName));}return out.join(',')})()`);
      const all = v => KEYS.map(() => v).join(',');
      const center = id => E(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`);
      const press = async id => { const c = await center(id); assert(c && c.hit, `fixture: ${id} can be tapped (${JSON.stringify(c)})`); await touchTap(page, c.x, c.y); await frames(); };
      const begin = () => E("(() => { __rts.pause(true); __rts.startBattle(); __rts.pause(true); __rts.stepN(1); return 0; })()");
      // 戰報第一行（.survival）左邊第一個字：點到的是不是那一行
      const firstChar = () => E(`(()=>{const p=document.querySelector('#report .survival');if(!p)return null;const r=document.createRange();r.setStart(p.firstChild,0);r.setEnd(p.firstChild,1);const q=r.getBoundingClientRect();const e=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return {x:Math.round(q.x),ch:p.textContent[0],hit:p.contains(e)}})()`);
      const toReport = async () => {
        const [seed, log] = await E('[__rts.seed(), __rts.log()]'), end = finish(seed, log);
        await E(`__rts.stepN(${end.tick} - __rts.tick())`);
        for (let i = 0; i < 40 && !(await E('__rts.report()')).shown; i++) await sleep(200);
        await frames();
        assert.equal(await E('__rts.hash()'), hashWorld(end), `fixture: the page reaches the Node end (tick ${end.tick})`);
        assert((await E('__rts.report()')).shown, 'fixture: the report is up');
      };

      // 1. 開打：三顆鍵點得到
      await open(`${ON}&${GAME}`);
      await begin(); await frames();
      assert.equal(await probe(), all('key'), 'keys: in battle the three keys can be tapped');
      // 2. 說明：開著時三顆鍵的位置點到的是說明；關掉又點得到鍵
      await press('b-help');
      assert(await E(`!document.getElementById('help').hidden`), 'fixture: the help panel is open');
      assert.equal(await probe(), all('help'), 'help: with the help panel open the keys are under it');
      if (shots) await shot(page, path.join(shots, 'r1023-help.png'));
      await E(`document.getElementById('help-ok').click(); 0`); await frames();
      assert.equal(await probe(), all('key'), 'help: closed — the keys are back');
      // 3. 戰報：三顆鍵的位置點到的是戰報，第一行的第一個字點得到；「看戰場」之後鍵又回來
      await toReport();
      assert.equal(await probe(), all('report'), 'report: with the report up the keys are under it');
      const fc = await firstChar();
      assert(fc && fc.hit && fc.ch === '剩', `report: the first character of the first line shows (${JSON.stringify(fc)})`);
      if (shots) await shot(page, path.join(shots, 'r1023-report.png'));
      await press('rp-look');
      assert(!(await E('__rts.report()')).shown, 'fixture: 看戰場 closes the report');
      assert.equal(await probe(), all('key'), 'report: after 看戰場 the keys are back');

      // 4. 對照：?noR1023=1 三顆鍵照舊蓋在說明與戰報上
      await open(`${OFF}&${GAME}`);
      await begin(); await frames();
      await press('b-help');
      assert.equal(await probe(), all('key'), 'control: with ?noR1023=1 the keys sit on top of the help panel (the guard sees the old overlap)');
      await E(`document.getElementById('help-ok').click(); 0`); await frames();
      await toReport();
      assert.equal(await probe(), all('key'), 'control: with ?noR1023=1 the keys sit on top of the report');
      const old = await firstChar();
      assert(old && !old.hit, `control: with ?noR1023=1 the first character is covered (${JSON.stringify(old)})`);
      if (shots) await shot(page, path.join(shots, 'r1023-control.png'));
      assert.equal(page.errors.length, 0, `page: no page errors (${page.errors.join(' | ').slice(0, 300)})`);
      console.log(`overlay1023 browser: keys, help, report (first char at x=${fc.x}), 看戰場, control covered at x=${old.x}`);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
