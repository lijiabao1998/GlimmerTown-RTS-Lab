// R056 天候的畫面（只讀世界）：霧、雨的局在場景加一層霧氣（three 的線性霧，離鏡頭越遠越淡進霧色）；霧濃、雨淡。
// 鏡頭是固定距離的正交鏡頭（battle.ts 的 layout：D＝60），畫面中間的地面離鏡頭 60：霧的 far 取得讓畫面中間淡進四成多、雨兩成多，上緣多一點、下緣少一點。
// 霧色照亮度（sim/dusk1027.ts 的 light27）在白天的霧色與 R1026 夜裡的背景色之間插——夜裡起霧是暗的。沒有 weather 的局不加霧氣（換回來拿掉）。
// 只做到「看得出來今天起霧、下雨」；雨絲、水窪、地面變濕留給 R1001 天候畫面。卡面：docs/tasks/R056-天候.md
import * as THREE from 'three';
import type { World } from '../sim/world.ts';
import { FOG56, RAIN56 } from '../sim/weather056.ts';
import { light27 } from '../sim/dusk1027.ts';
import { NIGHT_LOOK26 } from './night1026.ts';

// color：白天的霧色；far：線性霧的遠端（near＝0）。three 的線性霧是 smoothstep(near, far, 深度)：深度 60 在 far 130 是 0.45、在 far 185 是 0.25
export const WX_LOOK56: Record<number, { color: number; far: number }> = {
  [FOG56]: { color: 0xc9cdd1, far: 130 },
  [RAIN56]: { color: 0x8d97a1, far: 185 },
};

export class Weather56View {
  wx = 0;            // 現在畫的是哪一種（0＝沒有霧氣）
  private light = -1;
  readonly fog = new THREE.Fog(0xffffff, 0, 1);
  private readonly scene: THREE.Scene;
  private readonly night = new THREE.Color(NIGHT_LOOK26.bg);
  constructor(scene: THREE.Scene) { this.scene = scene; }

  paint(w: World): void {
    const v = w.rules?.weather, wx = v === FOG56 || v === RAIN56 ? v : 0, light = wx ? light27(w) : 100;
    if (wx === this.wx && light === this.light) return;   // 亮度每 1.2 秒才變一級；天候整局不變
    this.wx = wx; this.light = light;
    if (!wx) { if (this.scene.fog === this.fog) this.scene.fog = null; return; }
    const k = WX_LOOK56[wx];
    this.fog.color.setHex(k.color).lerp(this.night, 1 - light / 100);
    this.fog.near = 0; this.fog.far = k.far;
    this.scene.fog = this.fog;
  }
}
