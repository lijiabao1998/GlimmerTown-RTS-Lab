// R010 戰報畫面（DOM）：只顯示傳進來的戰報、只呼叫傳進來的動作。
import type { Report } from './report.ts';
import { zombiesBest } from './zombiesMode.ts';
import { STAGE_NAMES18 } from './campaign1018.ts';   // R1018 戰役
import { evacTitle19, evacSummary19 } from './evac1019.ts';   // R1019 撤退
import { pointsTitle22, pointsSummary22 } from './points1022.ts';   // R1022 奪點戰
import { convoyTitle24, convoySummary24 } from './convoy1024.ts';   // R1024 護送
import { ambushTitle34, ambushSummary34 } from './ambush1034.ts';   // R1034 伏擊
import { haulTitle36, haulSummary36 } from './haul1036.ts';   // R1036 搶運
import { assaultTitle30, assaultSummary30 } from './assault1030.ts';   // R1030 攻堅
import { holdTitle31, holdSummary31 } from './hold1031.ts';   // R1031 堅守
import { raidTitle32, raidSummary32 } from './raid1032.ts';   // R1032 突襲

export interface ReportView { show: (r: Report) => void; hide: () => void; visible: () => boolean }

export function initReportView(actions: { again: () => void; stage?: (n: number) => void }): ReportView {   // R1018 stage：戰役去第 n 段（帶哪些兵由頁面數：main.ts）
  const root = document.createElement('div');
  root.id = 'report'; root.hidden = true;
  const reopen = document.createElement('button');
  reopen.id = 'report-open'; reopen.textContent = '戰報'; reopen.hidden = true;
  (document.getElementById('hud') ?? document.body).append(root, reopen);
  let last: Report | null = null;
  const row = (name: string, a: string | number, b: string | number) => `<tr><th>${name}</th><td>${a}</td><td>${b}</td></tr>`;
  const units = (c: number[]) => `坦克 ${c[0]}・砲 ${c[1]}・觀測 ${c[2]}${c[3] ? `・步兵 ${c[3]}` : ''}`;
  function show(r: Report) {
    last = r;
    const st = actions.stage && r.landing?.stage ? r.landing.stage : 0, name = STAGE_NAMES18[st - 1];   // R1018：戰役（閥關著時讀回來的戰役照海岸防守）
    const title = r.evac ? evacTitle19(r.winner === 0) : st ? (r.winner === 0 ? (st < 3 ? `守住${name}` : '戰役完成') : `${name}失守`) : r.zombies ? '防線失守' : r.landing ? (r.winner === 0 ? '守住海岸' : '海岸失守') : r.points ? pointsTitle22(r.winner === 0) : r.rival ? haulTitle36(r.winner === 0) : r.convoy?.ambush ? ambushTitle34(r.winner === 0) : r.convoy ? convoyTitle24(r.winner === 0) : r.raid ? raidTitle32(r.winner === 0) : r.assault?.hold ? holdTitle31(r.winner === 0) : r.assault ? assaultTitle30(r.winner === 0) : r.winner === 0 ? '勝利' : r.winner === 1 ? '戰敗' : '同歸於盡';
    const survival = r.raid ? `<p class="survival">${raidSummary32(r.raid)}</p>` : r.assault?.hold ? `<p class="survival">${holdSummary31(r.assault)}</p>` : r.assault ? `<p class="survival">${assaultSummary30(r.assault)}</p>` : r.rival && r.convoy ? `<p class="survival">${haulSummary36(r.convoy, r.rival)}</p>` : r.convoy?.ambush ? `<p class="survival">${ambushSummary34(r.convoy)}</p>` : r.convoy ? `<p class="survival">${convoySummary24(r.convoy)}</p>` : r.points ? `<p class="survival">${pointsSummary22(r.points)}</p>` : r.evac ? `<p class="survival">${evacSummary19(r.evac)}</p>` : r.zombies ? `<p class="survival">撐到第 ${r.zombies.wave} 波 · 擊倒 ${r.zombies.killed} 隻 · 我方損失 ${r.zombies.lost}<br>最佳：第 ${zombiesBest(r.zombies.wave, document.getElementById('replay-bar')?.hidden !== false)} 波</p>` : r.landing ? `<p class="survival">撐到第 ${r.landing.wave}／${r.landing.waves} 波 · 擊沉 ${r.landing.sunk} 艘（連人）${r.landing.downed === undefined ? '' : `· 擊落 ${r.landing.downed} 架 · 空降 ${r.landing.dropped} `}· 上岸 ${r.landing.landed} · 擊倒 ${r.landing.killed} · 我方損失 ${r.landing.lost}</p>` : '';   // R1015
    root.className = r.winner === 0 ? 'win' : r.winner === 1 ? 'lose' : 'draw';
    root.innerHTML = `
      <div class="panel">
        <h2>${title}</h2>
        ${survival}
        <p class="time">戰鬥 ${Math.floor(r.seconds / 60)}:${String(r.seconds % 60).padStart(2, '0')}${r.zombies || r.landing ? '' : `　擊毀 ${r.kills}　損失 ${r.lost}`}</p>
        <table ${r.zombies || r.landing ? 'hidden' : ''}>
          <tr><th></th><td>我方</td><td>敵方</td></tr>
          ${row('開局', units(r.start[0]), units(r.start[1]))}
          ${row('剩下', units(r.left[0]), units(r.left[1]))}
          ${row('開火', `${r.fires[0]} 發`, `${r.fires[1]} 發`)}
          ${r.bounces ? row('跳彈', `${r.bounces[0]} 發`, `${r.bounces[1]} 發`) : ''}
        </table>
        <p class="town">村子：轟塌 ${r.rubble} 棟、打成空殼 ${r.roofless} 棟${r.built ? `；你蓋的 ${r.built} 棟還站著 ${r.builtStanding} 棟` : ''}</p>
        <div class="acts"><button id="rp-look">看戰場</button>${!st ? '<button id="rp-again">再來一局</button>' : r.winner === 0 && st < 3 ? `<button id="rp-next">下一段：${STAGE_NAMES18[st]}</button><button id="rp-again">重打這一段</button>` : r.winner === 0 ? '<button id="rp-first">從第 1 段再打</button>' : `<button id="rp-again">重打這一段</button>${st > 1 ? '<button id="rp-first">從第 1 段重來</button>' : ''}`}</div>
      </div>`;
    root.hidden = false; reopen.hidden = true;
    (root.querySelector('#rp-again') as HTMLButtonElement | null)?.addEventListener('click', e => { e.stopPropagation(); actions.again(); });
    (root.querySelector('#rp-next') as HTMLButtonElement | null)?.addEventListener('click', e => { e.stopPropagation(); actions.stage?.(st + 1); });   // R1018
    (root.querySelector('#rp-first') as HTMLButtonElement | null)?.addEventListener('click', e => { e.stopPropagation(); actions.stage?.(1); });
    (root.querySelector('#rp-look') as HTMLButtonElement).addEventListener('click', e => { e.stopPropagation(); root.hidden = true; reopen.hidden = false; });
  }
  reopen.addEventListener('click', e => { e.stopPropagation(); if (last) show(last); });
  return { show, hide: () => { root.hidden = true; reopen.hidden = true; last = null; }, visible: () => !root.hidden };
}
