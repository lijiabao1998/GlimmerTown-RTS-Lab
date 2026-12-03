// R1032 突襲的畫面（只讀世界）：每門砲開局的位置地上一圈（情報：還在是紅的、打掉了是灰的）。
// 砲本身照戰爭迷霧畫；這一圈不管迷霧。沒有 w.raid 的局什麼都不畫（三個網格藏著）。卡面：docs/tasks/R1032-突襲.md
import * as THREE from 'three';
import { GUNS32 } from '../sim/raid1032.ts';
import { center, SUB, type World } from '../sim/world.ts';

export const RAID_LIVE32 = '#d0403a', RAID_DOWN32 = '#8a8a8a';

export class Raid32View {
  private rings: THREE.Mesh[] = [];
  private tint: string[] = [];
  constructor(scene: THREE.Scene) {
    const ring = new THREE.RingGeometry(0.55, 0.7, 32).rotateX(-Math.PI / 2);
    for (let i = 0; i < GUNS32; i++) {
      const a = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }));
      a.visible = false; a.renderOrder = 2;
      scene.add(a); this.rings.push(a); this.tint.push('');
    }
  }
  paint(w: World): void {
    const guns = w.raid?.guns ?? [];
    for (let i = 0; i < GUNS32; i++) {
      const g = guns[i], a = this.rings[i];
      a.visible = !!g;
      if (!g) continue;
      a.position.set(center(g.x) / SUB, 0.05, center(g.z) / SUB);
      const c = w.units[g.id - 1]?.alive ? RAID_LIVE32 : RAID_DOWN32;
      if (c !== this.tint[i]) { this.tint[i] = c; (a.material as THREE.MeshBasicMaterial).color.set(c); }
    }
  }
}
