// R1022 奪點戰的畫面（只讀世界）：每個據點地上一圈、圈心一根桿子，顏色照誰的（中立米色、我方藍、敵方紅、正在搶黃）。
// 只有顏色，不畫旗幟、徽章。沒有 w.points 的局什麼都不畫（三個網格藏著）。卡面：docs/tasks/R1022-奪點戰.md
import * as THREE from 'three';
import { POINTS22 as N3, R22 } from '../sim/points1022.ts';
import { SUB, center, type World } from '../sim/world.ts';
import { pointColor22 } from '../ui/points1022.ts';
import { SIDE_PLAYER } from '../side.ts';

export class Points22View {
  private rings: THREE.Mesh[] = [];
  private poles: THREE.Mesh[] = [];
  private tint: string[] = [];
  constructor(scene: THREE.Scene) {
    const r = R22 / SUB, ring = new THREE.RingGeometry(r - 0.12, r, 48).rotateX(-Math.PI / 2), pole = new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6).translate(0, 0.6, 0);
    for (let i = 0; i < N3; i++) {
      const a = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false }));
      const b = new THREE.Mesh(pole, new THREE.MeshBasicMaterial());
      a.visible = b.visible = false; a.renderOrder = 2;
      scene.add(a, b); this.rings.push(a); this.poles.push(b); this.tint.push('');
    }
  }
  paint(w: World): void {
    const pts = w.points?.pts ?? [];
    for (let i = 0; i < N3; i++) {
      const p = pts[i], a = this.rings[i], b = this.poles[i];
      a.visible = b.visible = !!p;
      if (!p) continue;
      const x = center(p.x) / SUB, z = center(p.z) / SUB;
      a.position.set(x, 0.05, z); b.position.set(x, 0, z);
      const c = pointColor22(w, i, SIDE_PLAYER);
      if (c !== this.tint[i]) { this.tint[i] = c; (a.material as THREE.MeshBasicMaterial).color.set(c); (b.material as THREE.MeshBasicMaterial).color.set(c); }
    }
  }
}
