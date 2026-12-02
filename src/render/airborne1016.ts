// R1016 空降的畫面（只讀世界）：還在落的傘（一個八角的低圓頂加一個小人，高度照模擬的步數每幀內插）、落在田裡的滑翔機（借 R093 的飛機網格放大 1.3 倍）。
// 只上陣營顏色，沒有任何徽記。分出勝負後不畫還在落的傘。天上的運輸機與滑翔機由 air93.ts 的 Air93View 畫。卡面：docs/tasks/R1016-空降.md
import * as THREE from 'three';
import { Geo } from './geo.ts';
import { planeGeo } from './air93.ts';
import { SUB, center, type World } from '../sim/world.ts';
import { DESC16 } from '../sim/airborne1016.ts';

const DROP_Y = 1.4;       // 傘從多高開始落（跟運輸機一樣高；air93.ts 的 pose）
const CHUTES = 32, PARKED = 8;
const CANOPY = new THREE.Color(0xd9d3c0), MAN = new THREE.Color(0x77756c), GLIDER = new THREE.Color(0x77756c);   // 傘布的米白；人與滑翔機用敵方的野戰灰（battle.ts 的 SIDE_COL）

// 18 個三角形：圓頂八片（半徑 0.2、在人頭上 0.2 到 0.3）、人一個盒子（0.05 見方、0.09 高，不畫底面）
function chuteGeo(): THREE.BufferGeometry {
  const g = new Geo(), r = 0.2, y0 = 0.2, top: [number, number, number] = [0, 0.3, 0];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, b = ((i + 1) * Math.PI) / 4;
    g.face3([Math.cos(a) * r, y0, Math.sin(a) * r], [Math.cos(b) * r, y0, Math.sin(b) * r], top, [Math.cos(a + Math.PI / 8), 0.6, Math.sin(a + Math.PI / 8)], CANOPY);
  }
  g.box(-0.025, 0, -0.025, 0.025, 0.09, 0.025, MAN);
  return g.geometry();
}

export class Air16View {
  private chutes: THREE.InstancedMesh;
  private parked: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  constructor(scene: THREE.Scene, ramp: THREE.Texture) {
    const mat = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, side: THREE.DoubleSide });
    this.chutes = new THREE.InstancedMesh(chuteGeo(), mat, CHUTES);
    this.parked = new THREE.InstancedMesh(planeGeo(), mat, PARKED);
    for (const m of [this.chutes, this.parked]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = true; scene.add(m); }
    this.parked.setColorAt(0, GLIDER);
    this.dummy.rotation.order = 'YZX';
  }

  // alpha：這一步到下一步之間（battle.ts 的內插），暫停、加速、重播都照模擬的步數
  paint(w: World, alpha: number): void {
    const a = w.landing?.air;
    let n = 0, m = 0;
    if (a) {
      const d = this.dummy;
      for (const c of w.winner < 0 ? a.chutes : []) {   // 分出勝負之後傘就停了（landing1015.ts 不再走），不畫停在半空的傘
        if (n >= CHUTES) break;
        const y = (DROP_Y * Math.max(0, c.t - alpha)) / DESC16, sway = Math.sin(c.t * 0.15 + c.x) * 0.08;   // 落到地面之前輕輕擺（只是畫面）
        d.position.set(c.x / SUB, y, c.z / SUB); d.rotation.set(0, 0, sway); d.scale.set(1, 1, 1); d.updateMatrix();
        this.chutes.setMatrixAt(n++, d.matrix);
      }
      const s = center(0) / SUB;   // 從敵方那一角滑進來（airborne1016.ts 的 fly）：機頭朝飛來的方向
      for (let i = 0; i + 1 < a.parked.length && m < PARKED; i += 2) {
        const x = a.parked[i] / SUB, z = a.parked[i + 1] / SUB;
        d.position.set(x, 0.06, z); d.rotation.set(0, Math.atan2(-(z - s), x - s), 0); d.scale.set(1.3, 1.3, 1.3); d.updateMatrix();
        this.parked.setMatrixAt(m, d.matrix); this.parked.setColorAt(m++, GLIDER);
      }
    }
    this.chutes.count = n; this.parked.count = m;
    this.chutes.instanceMatrix.needsUpdate = true; this.parked.instanceMatrix.needsUpdate = true;
    if (this.parked.instanceColor) this.parked.instanceColor.needsUpdate = true;
  }
}
