// R045：選模式只重開布陣；最佳紀錄是容錯的本機顯示資料，不進模擬。
// R1015：同一個模組再管海斯的「海岸」鍵（海岸防守）：給了 landing 才建這一顆；coast＝現在該不該出現（布陣中的海斯）
import { WAVES15, type Landing15 } from '../sim/landing1015.ts';
export interface ZombiesPick { update: () => void }
export function initZombiesPick(a: { state: () => { show: boolean; active: boolean; coast?: boolean; landing?: boolean }; toggle: () => void; landing?: () => void }): ZombiesPick {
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
  function update() {
    const s = a.state(); btn.hidden = !s.show; btn.textContent = s.active ? '喪屍：開' : '喪屍'; btn.setAttribute('aria-pressed', String(s.active));
    if (coast) { coast.hidden = !s.coast; coast.textContent = s.landing ? '海岸：開' : '海岸'; coast.setAttribute('aria-pressed', String(!!s.landing)); }
  }
  update(); return { update };
}

// R1015 狀態列：第幾波（共幾波）、擊沉幾艘
export const landingLine = (l: Landing15): string => `海岸防守 · 第 ${l.wave}／${WAVES15.length} 波 · 擊沉 ${l.sunk}${l.air ? ` · 擊落 ${l.air.downed}` : ''}`;   // R1016 有空降才有「擊落」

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
