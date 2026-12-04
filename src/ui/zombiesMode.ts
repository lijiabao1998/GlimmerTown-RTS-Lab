// R045：選模式只重開布陣；最佳紀錄是容錯的本機顯示資料，不進模擬。
// R1015：同一個模組再管海斯的「海岸」鍵（海岸防守）：給了 landing 才建這一顆；coast＝現在該不該出現（布陣中的海斯）
import { span15, type Landing15 } from '../sim/landing1015.ts';
import { stageTitle18 } from './campaign1018.ts';   // R1018 戰役
import { evacLine19 } from './evac1019.ts';   // R1019 撤退
export interface ZombiesPick { update: () => void }
export function initZombiesPick(a: { state: () => { show: boolean; active: boolean; coast?: boolean; landing?: boolean; stage?: number; evac?: boolean; points?: boolean; pts?: boolean; convoy?: boolean; cv?: boolean; assault?: boolean; as?: boolean; hold?: boolean; hd?: boolean; ambush?: boolean; ab?: boolean; haul?: boolean; hl?: boolean; raid?: boolean; rd?: boolean }; toggle: () => void; landing?: () => void; campaign?: () => void; evac?: () => void; points?: () => void; convoy?: () => void; assault?: () => void; hold?: () => void; raid?: () => void; ambush?: () => void; haul?: () => void }): ZombiesPick {   // R1019 evac：海岸鍵旁的「撤退」鍵   // R1018 campaign：海岸鍵旁的「戰役」鍵
  const btn = document.createElement('button'); btn.id = 'zombies-pick';
  btn.title = '切換喪屍防守／一般對戰；回到布陣第 0 步';
  btn.addEventListener('click', e => { e.stopPropagation(); a.toggle(); update(); });
  document.body.appendChild(btn);
  let coast: HTMLButtonElement | undefined;
  if (a.landing) {
    const go = a.landing;
    coast = document.createElement('button'); coast.id = 'landing-pick';
    coast.title = '切換海岸防守／一般對戰（只有海斯）；回到布陣第 0 步';
    coast.addEventListener('click', e => { e.stopPropagation(); go(); update(); });
    document.body.appendChild(coast);
  }
  let camp: HTMLButtonElement | undefined;
  if (a.campaign) {   // R1018：開始選單（R069）按這一顆進出戰役；選單關著（?noR069=1）時在海岸鍵旁邊
    const go = a.campaign;
    camp = document.createElement('button'); camp.id = 'campaign-pick';
    camp.title = '海岸防守分三段打（灘頭、運河橋、停止線），守住一段帶著活下來的兵接下一段；再按一下回到一般的海岸防守。回到布陣第 0 步';
    camp.addEventListener('click', e => { e.stopPropagation(); go(); update(); });
    document.body.appendChild(camp);
  }
  let ev: HTMLButtonElement | undefined;
  if (a.evac) {   // R1019：開始選單（R069）按這一顆進出撤退；選單關著（?noR069=1）時在戰役鍵旁邊
    const go = a.evac;
    ev = document.createElement('button'); ev.id = 'evac-pick';
    ev.title = '撤退：敵人從內陸與兩翼壓過來，小船輪流靠岸把徒步兵接走；再按一下回到一般對戰。回到布陣第 0 步';
    ev.addEventListener('click', e => { e.stopPropagation(); go(); update(); });
    document.body.appendChild(ev);
  }
  let pt: HTMLButtonElement | undefined;
  if (a.points) {   // R1022：開始選單（R069）按這一顆進出奪點戰；五張圖都有
    const go = a.points;
    pt = document.createElement('button'); pt.id = 'points-pick';
    pt.title = '奪點戰：地圖上三個據點，佔得多的一方慢慢扣光對方的點數就贏；再按一下回到一般對戰。回到布陣第 0 步';
    pt.addEventListener('click', e => { e.stopPropagation(); go(); update(); });
    document.body.appendChild(pt);
  }
  let cv: HTMLButtonElement | undefined;
  if (a.convoy) {   // R1024：開始選單（R069）按這一顆進出護送；每張圖都有
    const go = a.convoy;
    cv = document.createElement('button'); cv.id = 'convoy-pick';
    cv.title = '護送：補給卡車從地圖另外兩個角輪流開進來，護送它們開回指揮部；再按一下回到一般對戰。回到布陣第 0 步';
    cv.addEventListener('click', e => { e.stopPropagation(); go(); update(); });
    document.body.appendChild(cv);
  }
  let ab: HTMLButtonElement | undefined;
  let hl: HTMLButtonElement | undefined;
  if (a.ambush) {   // R1034：開始選單（R069）按這一顆進出伏擊；每張圖都有
    const go = a.ambush;
    ab = document.createElement('button'); ab.id = 'ambush-pick';
    ab.title = '伏擊：敵方的補給卡車從地圖另外兩個角輪流開回它的指揮部，在路上打掉它們；再按一下回到一般對戰。回到布陣第 0 步';
    ab.addEventListener('click', e => { e.stopPropagation(); go(); update(); });
    document.body.appendChild(ab);
  }
  if (a.haul) {   // R1036：開始選單（R069）按這一顆進出搶運；每張圖都有
    const go = a.haul;
    hl = document.createElement('button'); hl.id = 'haul-pick';
    hl.title = '搶運：雙方各有一支補給車隊從另外兩個角開回自己的指揮部，先送到 5 台或先打掉對方 4 台的贏；再按一下回到一般對戰。回到布陣第 0 步';
    hl.addEventListener('click', e => { e.stopPropagation(); go(); update(); });
    document.body.appendChild(hl);
  }
  let as: HTMLButtonElement | undefined;
  if (a.assault) {   // R1030：開始選單（R069）按這一顆進出攻堅；每張圖都有
    const go = a.assault;
    as = document.createElement('button'); as.id = 'assault-pick';
    as.title = '攻堅：敵方指揮部外面有一圈戰壕、鐵絲網、雷區與守軍，20 分鐘內打下來；再按一下回到一般對戰。回到布陣第 0 步';
    as.addEventListener('click', e => { e.stopPropagation(); go(); update(); });
    document.body.appendChild(as);
  }
  let hd: HTMLButtonElement | undefined;
  if (a.hold) {   // R1031：開始選單（R069）按這一顆進出堅守；每張圖都有
    const go = a.hold;
    hd = document.createElement('button'); hd.id = 'hold-pick';
    hd.title = '堅守：我方指揮部外面有一圈戰壕、鐵絲網、雷區與守軍，守住 15 分鐘；再按一下回到一般對戰。回到布陣第 0 步';
    hd.addEventListener('click', e => { e.stopPropagation(); go(); update(); });
    document.body.appendChild(hd);
  }
  let rd: HTMLButtonElement | undefined;
  if (a.raid) {   // R1032：開始選單（R069）按這一顆進出突襲；每張圖都有
    const go = a.raid;
    rd = document.createElement('button'); rd.id = 'raid-pick';
    rd.title = '突襲：不能造兵，帶突擊隊摸到敵方後面打掉三門砲、再全員撤回來，15 分鐘；再按一下回到一般對戰。回到布陣第 0 步';
    rd.addEventListener('click', e => { e.stopPropagation(); go(); update(); });
    document.body.appendChild(rd);
  }
  function update() {
    const s = a.state(); btn.hidden = !s.show; btn.textContent = s.active ? '喪屍：開' : '喪屍'; btn.setAttribute('aria-pressed', String(s.active));
    if (coast) { coast.hidden = !s.coast; coast.textContent = s.landing ? '海岸：開' : '海岸'; coast.setAttribute('aria-pressed', String(!!s.landing)); }
    if (ev) { ev.hidden = !s.coast; ev.textContent = s.evac ? '撤退：開' : '撤退'; ev.setAttribute('aria-pressed', String(!!s.evac)); }   // R1019
    if (rd) { rd.hidden = !s.raid; rd.textContent = s.rd ? '突襲：開' : '突襲'; rd.setAttribute('aria-pressed', String(!!s.rd)); }   // R1032
    if (hd) { hd.hidden = !s.hold; hd.textContent = s.hd ? '堅守：開' : '堅守'; hd.setAttribute('aria-pressed', String(!!s.hd)); }   // R1031
    if (as) { as.hidden = !s.assault; as.textContent = s.as ? '攻堅：開' : '攻堅'; as.setAttribute('aria-pressed', String(!!s.as)); }   // R1030
    if (ab) { ab.hidden = !s.ambush; ab.textContent = s.ab ? '伏擊：開' : '伏擊'; ab.setAttribute('aria-pressed', String(!!s.ab)); }   // R1034
    if (hl) { hl.hidden = !s.haul; hl.textContent = s.hl ? '搶運：開' : '搶運'; hl.setAttribute('aria-pressed', String(!!s.hl)); }   // R1036
    if (cv) { cv.hidden = !s.convoy; cv.textContent = s.cv ? '護送：開' : '護送'; cv.setAttribute('aria-pressed', String(!!s.cv)); }   // R1024
    if (pt) { pt.hidden = !s.points; pt.textContent = s.pts ? '奪點：開' : '奪點'; pt.setAttribute('aria-pressed', String(!!s.pts)); }   // R1022
    if (camp) { camp.hidden = !s.coast; camp.textContent = s.stage ? `戰役：第 ${s.stage} 段` : '戰役'; camp.setAttribute('aria-pressed', String(!!s.stage)); }   // R1018
  }
  update(); return { update };
}

// R1015 狀態列：第幾波（共幾波）、擊沉幾艘
export const landingLine = (l: Landing15): string => l.evac ? evacLine19(l.evac) : `${l.stage ? stageTitle18(l.stage) : '海岸防守'} · 第 ${l.wave - span15(l)[0]}／${span15(l)[1] - span15(l)[0]} 波 · 擊沉 ${l.sunk}${l.air ? ` · 擊落 ${l.air.downed}` : ''}`;   // R1018 戰役：這一段的第幾波   // R1016 有空降才有「擊落」

// save＝false（R047 看重播時）：只讀本機的最佳紀錄，不拿這一局去比、也不寫回去——看別人的重播不能改到自己的紀錄
export function zombiesBest(wave: number, save = true): number {
  let best = 0;
  try {
    const stored = Number(localStorage.getItem('gtrts.v1.zombies.best'));
    if (Number.isSafeInteger(stored) && stored >= 0) best = stored;
    if (!save) return best;
    best = Math.max(best, wave);
    localStorage.setItem('gtrts.v1.zombies.best', String(best));
  } catch { if (save) best = Math.max(best, wave); }
  return best;
}
