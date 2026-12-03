// R1024 護送的畫面（只讀世界）：兩個進場點地上各畫一個方框，下一台從哪一個進來就是黃色、另一個米色。
// 只有顏色，不畫旗幟、徽章。沒有 w.convoy 的局什麼都不畫（兩個網格藏著）。卡車本來就畫。卡面：docs/tasks/R1024-護送.md
import * as THREE from 'three';
import { TRUCKS24 } from '../sim/convoy1024.ts';
import { SUB, center, type World } from '../sim/world.ts';

const GATE = '#e2d6ac', NEXT = '#ffd36a';
export class Convoy24View {
  private marks: THREE.Mesh[] = [];
  private tint: string[] = ['', ''];
  constructor(scene: THREE.Scene) {
    const ring = new THREE.RingGeometry(0.62, 0.8, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2);   // 四個角的「圈」＝方框
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }));
      m.visible = false; m.renderOrder = 2;
      scene.add(m); this.marks.push(m);
    }
  }
  paint(w: World): void {
    const s = w.convoy;
    for (let i = 0; i < 2; i++) {
      const m = this.marks[i], g = s?.gates[i];
      m.visible = !!g;
      if (!s || !g) continue;
      m.position.set(center(g[0]) / SUB, 0.05, center(g[1]) / SUB);
      const c = s.trucks.length < TRUCKS24 && s.trucks.length % 2 === i ? NEXT : GATE;
      if (c !== this.tint[i]) { this.tint[i] = c; (m.material as THREE.MeshBasicMaterial).color.set(c); }
    }
  }
}
