// R1026 夜戰的畫面（只讀世界）：w.rules.night 的局天變暗、偏藍——天光、太陽（當月光）、背景色換成夜裡的；
// 照明彈畫成一顆亮點加一圈淡光，再配一盞點光源照亮地面：從 3 格高慢慢降到 1 格多，最後 3 秒變暗。
// 點光源只在第一次碰到夜戰時加進場景，固定 LIGHTS26 盞（盞數一變，每一種材質都要重編著色器）；用不到的亮度 0。
// 沒有 night 的局什麼都不改（也不加燈）。卡面：docs/tasks/R1026-夜戰.md
// R1027 黃昏、拂曉：天光、月光、背景照亮度（sim/dusk1027.ts 的 light27）在白天與夜裡之間插；燈與亮點開局就放好。卡面：docs/tasks/R1027-黃昏與拂曉.md
import * as THREE from 'three';
import { FLARE26, FLARE_CAP26, FLARE_R26 } from '../sim/night1026.ts';
import { SUB, TICK_HZ, type World } from '../sim/world.ts';
import { light27 } from '../sim/dusk1027.ts';   // R1027

// 夜裡的光：天光偏藍、壓到三成；太陽當月光，淡藍、兩成；背景是深藍灰
export const NIGHT_LOOK26 = { sky: 0x6f86c8, ground: 0x1a1922, hemi: 0.42, moon: 0x9fb2e6, sun: 0.45, bg: 0x10161f } as const;
export const LIGHTS26 = 4;                                                         // 最多幾盞點光源（最新的幾發照明彈才有）
export const FLARE_LOOK26 = { color: 0xfff0c8, power: 14, top: 3.2, drop: 2, fade: 3 } as const;   // 亮度（燭光）、起始高度與降多少（格）、最後幾秒變暗

type DayLook = { sky: number; ground: number; hemi: number; sun: number; sunColor: number; bg: number };
const A = new THREE.Color(), B = new THREE.Color();   // R1027：插顏色用

export class Night26View {
  night = false;
  dark = 0;   // R1027：現在畫到多暗（0＝白天、100＝夜裡；黃昏、拂曉一步一步變）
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

  // dark：0＝白天的光、100＝夜裡的光（R1026 只有這兩種）；中間照比例插（R1027 黃昏、拂曉）
  private look(dark: number): void {
    this.remember();
    const d = this.day!, n = NIGHT_LOOK26, t = dark / 100;
    const hex = (a: number, b: number): number => (t <= 0 ? a : t >= 1 ? b : A.setHex(a).lerp(B.setHex(b), t).getHex());
    const num = (a: number, b: number): number => (t <= 0 ? a : t >= 1 ? b : a + (b - a) * t);
    if (this.hemi) { this.hemi.color.setHex(hex(d.sky, n.sky)); this.hemi.groundColor.setHex(hex(d.ground, n.ground)); this.hemi.intensity = num(d.hemi, n.hemi); }
    if (this.sun) { this.sun.color.setHex(hex(d.sunColor, n.moon)); this.sun.intensity = num(d.sun, n.sun); }
    if (this.scene.background instanceof THREE.Color) this.scene.background.setHex(hex(d.bg, n.bg));
    else this.scene.background = new THREE.Color(hex(d.bg, n.bg));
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
    const dark = 100 - light27(w), night = dark > 0;   // R1026 夜晚一直是 100；R1027 黃昏、拂曉一步一步變（亮度每 1.2 秒變一級）
    if (dark !== this.dark) { this.dark = dark; this.night = night; this.look(dark); }
    if (w.rules?.night && !this.dots.length) this.build();   // R1027：黃昏的局天還亮著就先放好（之後不用重編著色器）
    const list = w.rules?.night && w.flares ? w.flares.filter(f => f.until > w.tick) : [];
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
