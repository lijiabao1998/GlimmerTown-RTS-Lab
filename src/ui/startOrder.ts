// R041 開戰命令條：取代 R016 的發光大字「開戰！」。一張小小的作戰命令：在哪裡、對手是誰、怎樣算贏。
// 只顯示文字、不吃點擊、不碰世界；約 2.8 秒自己收掉。?noR041=1 回到 R016 的大字。
import { stageTitle18, stageGoal18 } from './campaign1018.ts';   // R1018 戰役
import { evacGoal19 } from './evac1019.ts';   // R1019 撤退
import { pointsGoal22 } from './points1022.ts';   // R1022 奪點戰
import { convoyGoal24 } from './convoy1024.ts';   // R1024 護送
import { ambushGoal34 } from './ambush1034.ts';   // R1034 伏擊
import { haulGoal36 } from './haul1036.ts';   // R1036 搶運
import { assaultGoal30 } from './assault1030.ts';   // R1030 攻堅
import { holdGoal31 } from './hold1031.ts';   // R1031 堅守
import { raidGoal32 } from './raid1032.ts';   // R1032 突襲
export interface StartOrder { place: string; title: string; goal: string }

export const START_ORDER_MS = 2800;

// 文字只看開局設定：地圖、有沒有指揮部（R019）、電腦難度（R018）
export function startOrderText(map: number, eco: boolean, ai: string | undefined, zombies: boolean | 'landing' | 'drop' | 'evac' | 'points' | 'convoy' | 'assault' | 'hold' | 'raid' | 'ambush' | 'haul' = false, hd = false, stage = 0): StartOrder {   // R1036 'haul'＝搶運   // R1019 'evac'＝撤退   // R1018 stage：戰役的第幾段   // R1017 hd：本土防衛的兵器   // R1015：'landing'＝海岸防守；R1016 'drop'＝帶空降的海岸防守
  const where = map === 1 ? '萊伊（Rye），1940 年夏' : map === 2 ? '英格蘭東南鄉間（64×64），1940 年夏' : map === 3 ? '英格蘭河鎮與村落（96×96），1940 年夏' : map === 4 ? '英格蘭東南的丘陵，1940 年夏' : map === 5 ? '海斯（Hythe）與皇家軍事運河，1940 年 9 月' : '英格蘭東南的村莊，1940 年夏';
  return {
    place: zombies === 'ambush' ? `${where} · 伏擊${ai ? ` · 敵方由電腦指揮（${ai}）` : ''}` : zombies === 'haul' ? `${where} · 搶運${ai ? ` · 敵方由電腦指揮（${ai}）` : ''}` : zombies === 'raid' ? `${where} · 突襲${ai ? ` · 敵方由電腦指揮（${ai}）` : ''}` : zombies === 'hold' ? `${where} · 堅守${ai ? ` · 敵方由電腦指揮（${ai}）` : ''}` : zombies === 'assault' ? `${where} · 攻堅${ai ? ` · 敵方由電腦指揮（${ai}）` : ''}` : zombies === 'convoy' ? `${where} · 護送${ai ? ` · 敵方由電腦指揮（${ai}）` : ''}` : zombies === 'points' ? `${where} · 奪點${ai ? ` · 敵方由電腦指揮（${ai}）` : ''}` : zombies === 'evac' ? `${where} · 撤退` : stage ? `${where} · ${stageTitle18(stage)}` : zombies === 'landing' || zombies === 'drop' ? `${where} · 海岸防守` : zombies ? `${where} · 喪屍防守` : ai ? `${where} · 敵方由電腦指揮（${ai}）` : where,
    title: '作戰開始',
    goal: (zombies === 'points' ? pointsGoal22() : zombies === 'convoy' ? convoyGoal24() : zombies === 'ambush' ? ambushGoal34() : zombies === 'haul' ? haulGoal36() : zombies === 'assault' ? assaultGoal30() : zombies === 'raid' ? raidGoal32() : zombies === 'hold' ? holdGoal31() : zombies === 'evac' ? evacGoal19() : stage ? stageGoal18(stage, zombies === 'drop') : zombies === 'drop' ? '敵軍坐登陸駁船從左上的海上搶灘，一共 8 波；第 3、5、7 波另有運輸機在運河橋後面空降傘兵、滑翔機落在田裡。守住指揮部、打退 8 波就贏；船在海上打得沉，防空砲打得下運輸機。' : zombies === 'landing' ? '敵軍坐登陸駁船從左上的海上搶灘，一共 8 波。守住指揮部、打退 8 波就贏；船在海上就打得沉。' : zombies ? `喪屍從地圖邊緣湧來。${eco ? '守住指揮部' : '保住我方部隊'}，撐越多波越好。` : eco ? '守住我方指揮部，打掉敵方指揮部就贏。' : '擊毀全部敵軍就贏。') + (hd ? ' 運河的四座碉堡由本土防衛隊守著；生產列多「本土防衛」一組（本土防衛隊、布倫機槍車）。' : ''),   // R1017
  };
}

export function showStartOrder(parent: HTMLElement, o: StartOrder): HTMLElement {
  const el = document.createElement('div');
  el.id = 'start-order';
  el.setAttribute('role', 'status');
  for (const [cls, text] of [['so-place', o.place], ['so-title', o.title], ['so-goal', o.goal]]) {
    const p = document.createElement('p');
    p.className = cls; p.textContent = text;
    el.appendChild(p);
  }
  parent.appendChild(el);
  setTimeout(() => el.remove(), START_ORDER_MS + 100);   // 只是畫面上的字，跟模擬無關
  return el;
}
