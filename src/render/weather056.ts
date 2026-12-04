// R056 天候的畫面（只讀世界）：霧、雨的局在場景加一層霧氣（three 的線性霧，離鏡頭越遠越淡進霧色）；霧濃、雨淡。
// 鏡頭是固定距離的正交鏡頭（battle.ts 的 layout：D＝60），畫面中間的地面離鏡頭 60：霧的 far 取得讓畫面中間淡進四成多、雨兩成多，上緣多一點、下緣少一點。
// 霧色照亮度（sim/dusk1027.ts 的 light27）在白天的霧色與 R1026 夜裡的背景色之間插——夜裡起霧是暗的。沒有 weather 的局不加霧氣（換回來拿掉）。
// R1029 天候半路變：照 weather56()（現在的天候）畫——晨霧散的時候 far 照步數從 130 拉到 LIFT_FAR29（每 1% 換一次），散盡、雨停就拿掉。
// 只做到「看得出來今天起霧、下雨」；雨絲、水窪、地面變濕留給 R1001 天候畫面。卡面：docs/tasks/R056-天候.md
import * as THREE from 'three';
import type { World } from '../sim/world.ts';
import { FOG56, RAIN56, weather56 } from '../sim/weather056.ts';
import { LIFTING29, LIFT29, lifted29 } from '../sim/weather1029.ts';   // R1029
import { LIFTING35, lifted35 } from '../sim/weather1035.ts';   // R1035 多變：每一輪的霧照樣散
import { light27 } from '../sim/dusk1027.ts';
import { NIGHT_LOOK26 } from './night1026.ts';

// color：白天的霧色；far：線性霧的遠端（near＝0）。three 的線性霧是 smoothstep(near, far, 深度)：深度 60 在 far 130 是 0.45、在 far 185 是 0.25
export const WX_LOOK56: Record<number, { color: number; far: number }> = {
  [FOG56]: { color: 0xc9cdd1, far: 130 },
  [RAIN56]: { color: 0x8d97a1, far: 185 },
};

// R1029 霧在散：far 從霧的 130 照散了幾成拉到這裡（深度 60 時 smoothstep 只剩 0.03，幾乎看不出來），散盡再拿掉
export const LIFT_FAR29 = 600;
export const far29 = (tick: number): number => {
  const pct = Math.floor((Math.max(0, lifted29(tick)) * 100) / LIFT29), from = WX_LOOK56[FOG56].far;
  return from + Math.floor(((LIFT_FAR29 - from) * pct) / 100);
};

// R1035 多變的霧在散：同一個拉法，照一輪裡散了幾步
export const far35 = (tick: number): number => {
  const pct = Math.floor((Math.max(0, lifted35(tick)) * 100) / LIFT29), from = WX_LOOK56[FOG56].far;
  return from + Math.floor(((LIFT_FAR29 - from) * pct) / 100);
};

export class Weather56View {
  wx = 0;            // 現在畫的是哪一種（0＝沒有霧氣）
  private light = -1;
  private far = -1;   // R1029：霧在散時的 far（沒在散是 0）
  readonly fog = new THREE.Fog(0xffffff, 0, 1);
  private readonly scene: THREE.Scene;
  private readonly night = new THREE.Color(NIGHT_LOOK26.bg);
  constructor(scene: THREE.Scene) { this.scene = scene; }

  paint(w: World): void {
    const v = weather56(w), wx = v === FOG56 || v === RAIN56 || v === LIFTING29 ? v : v === LIFTING35 ? LIFTING29 : 0, light = wx ? light27(w) : 100, far = wx === LIFTING29 ? (v === LIFTING35 ? far35(w.tick) : far29(w.tick)) : 0;   // R1029：現在的天候；R1035 多變的霧在散照 R1029 畫
    if (wx === this.wx && light === this.light && far === this.far) return;   // 亮度每 1.2 秒才變一級；R056 的霧、雨整局不變；R1029 散的時候 far 每 1% 變一次
    this.wx = wx; this.light = light; this.far = far;
    if (!wx) { if (this.scene.fog === this.fog) this.scene.fog = null; return; }
    const k = WX_LOOK56[wx === LIFTING29 ? FOG56 : wx];   // R1029：在散的霧照霧的顏色
    this.fog.color.setHex(k.color).lerp(this.night, 1 - light / 100);
    this.fog.near = 0; this.fog.far = far || k.far;
    this.scene.fog = this.fog;
  }
}
