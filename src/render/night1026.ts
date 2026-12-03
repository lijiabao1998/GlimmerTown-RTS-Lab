// R1026 夜戰的畫面（只讀世界）：w.rules.night 的局天變暗、偏藍——天光、太陽（當月光）、背景色換成夜裡的；
// 照明彈畫成一顆亮點加一圈淡光，再配一盞點光源照亮地面：從 3 格高慢慢降到 1 格多，最後 3 秒變暗。
// 點光源只在第一次碰到夜戰時加進場景，固定 LIGHTS26 盞（盞數一變，每一種材質都要重編著色器）；用不到的亮度 0。
// 沒有 night 的局什麼都不改（也不加燈）。卡面：docs/tasks/R1026-夜戰.md
import * as THREE from 'three';
import { FLARE26, FLARE_CAP26, FLARE_R26 } from '../sim/night1026.ts';
import { SUB, TICK_HZ, type World } from '../sim/world.ts';

// 夜裡的光：天光偏藍、壓到三成；太陽當月光，淡藍、兩成；背景是深藍灰
export const NIGHT_LOOK26 = { sky: 0x6f86c8, ground: 0x1a1922, hemi: 0.42, moon: 0x9fb2e6, sun: 0.45, bg: 0x10161f } as const;
export const LIGHTS26 = 4;                                                         // 最多幾盞點光源（最新的幾發照明彈才有）
export const FLARE_LOOK26 = { color: 0xfff0c8, power: 14, top: 3.2, drop: 2, fade: 3 } as const;   // 亮度（燭光）、起始高度與降多少（格）、最後幾秒變暗

type DayLook = { sky: number; ground: number; hemi: number; sun: number; sunColor: number; bg: number };

export class Night26View {
  night = false;
  readonly lights: THREE.PointLight[] = [];
  readonly dots: THREE.Mesh[] = [];
  private hemi: THREE.HemisphereLight | null = null;
  private sun: THREE.DirectionalLight | null = null;
  private day: DayLook | null = null;
  private readonly scene: THREE.Scene;
  constructor(scene: THREE.Scene) { this.scene = scene; }

  // 白天的光記下來（第一次換夜晚之前；之後換回白天照記下來的還原）
  private remember(): void {
    if (this.day) return;
    for (const o of this.scene.children) {
      if (o instanceof THREE.HemisphereLight) this.hemi ??= o;
      else if (o instanceof THREE.DirectionalLight) this.sun ??= o;
    }
    const bg = this.scene.background instanceof THREE.Color ? this.scene.background.getHex() : 0x3c4a3a;
    this.day = { sky: this.hemi?.color.getHex() ?? 0, ground: this.hemi?.groundColor.getHex() ?? 0, hemi: this.hemi?.intensity ?? 0, sun: this.sun?.intensity ?? 0, sunColor: this.sun?.color.getHex() ?? 0, bg };
  }

  private look(night: boolean): void {
    this.remember();
    const d = this.day!, n = NIGHT_LOOK26;
    if (this.hemi) { this.hemi.color.setHex(night ? n.sky : d.sky); this.hemi.groundColor.setHex(night ? n.ground : d.ground); this.hemi.intensity = night ? n.hemi : d.hemi; }
    if (this.sun) { this.sun.color.setHex(night ? n.moon : d.sunColor); this.sun.intensity = night ? n.sun : d.sun; }
    if (this.scene.background instanceof THREE.Color) this.scene.background.setHex(night ? n.bg : d.bg);
    else this.scene.background = new THREE.Color(night ? n.bg : d.bg);
  }

  // 燈與亮點：第一次碰到夜戰才做（亮點 FLARE_CAP26 個、燈 LIGHTS26 盞），之後一直留在場景裡
  private build(): void {
    const core = new THREE.SphereGeometry(0.09, 10, 6), halo = new THREE.SphereGeometry(0.34, 12, 8);
    for (let i = 0; i < FLARE_CAP26; i++) {
      const m = new THREE.Mesh(core, new THREE.MeshBasicMaterial({ color: 0xfffbe8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const h = new THREE.Mesh(halo, new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.add(h); m.visible = false; m.renderOrder = 3; h.renderOrder = 3;   // 不寫深度：描邊只看深度跳變，亮點不會被描黑邊
      this.scene.add(m); this.dots.push(m);
    }
    for (let i = 0; i < LIGHTS26; i++) {
      const l = new THREE.PointLight(FLARE_LOOK26.color, 0, (2 * FLARE_R26) / SUB, 2);
      l.castShadow = false; this.scene.add(l); this.lights.push(l);
    }
  }

  paint(w: World): void {
    const night = w.rules?.night === 1;
    if (night !== this.night) { this.night = night; this.look(night); }
    if (night && !this.dots.length) this.build();
    const list = night && w.flares ? w.flares.filter(f => f.until > w.tick) : [];
    const life = FLARE26 / TICK_HZ;
    for (let i = 0; i < this.dots.length; i++) {
      const f = list[list.length - 1 - i], m = this.dots[i], l = i < this.lights.length ? this.lights[i] : null;   // 從最新的那一發排起
      if (!f) { m.visible = false; if (l) l.intensity = 0; continue; }
      const age = (w.tick - (f.until - FLARE26)) / TICK_HZ, left = (f.until - w.tick) / TICK_HZ;
      const fade = Math.min(1, left / FLARE_LOOK26.fade), flicker = 0.9 + 0.1 * Math.sin(f.id * 7.3 + age * 23);
      const y = FLARE_LOOK26.top - FLARE_LOOK26.drop * Math.min(1, age / life);
      m.visible = true; m.position.set(f.x / SUB, y, f.z / SUB); m.scale.setScalar(0.6 + 0.4 * fade);
      (m.material as THREE.MeshBasicMaterial).opacity = fade;
      if (l) { l.position.set(f.x / SUB, y, f.z / SUB); l.intensity = FLARE_LOOK26.power * fade * flicker; }
    }
  }
}
