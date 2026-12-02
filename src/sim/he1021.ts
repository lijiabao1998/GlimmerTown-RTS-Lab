// R1021 彈種（rules.he＝1 才有）：本來打穿甲彈的直射兵種，打沒有裝甲的單位、房子、地面時改打高爆彈——
// 落點一圈濺射（照榴彈砲那一條算），半徑與傷害照主砲口徑分級；打有裝甲的照舊穿甲彈。沒有 he 的世界逐位照舊。
// 卡面：docs/tasks/R1021-彈種.md
import { UNIT_KINDS, SUB, SHELL_HE, type World, type Unit, type UnitKind, type Shell } from './world.ts';

// 每一級高爆彈：半徑（SUB）、打人、打房子（暫定；榴彈砲是 384、70、60）
export const HE_CLASS21: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [SUB >> 2, 10, 4],            // 1：20 公釐機砲
  [SUB >> 1, 18, 10],           // 2：37–47 公釐
  [(SUB * 3) / 5 | 0, 22, 14],  // 3：57 公釐
  [(SUB * 9) / 10 | 0, 30, 24], // 4：75–76 公釐
  [SUB, 36, 30],                // 5：85–88 公釐
  [(SUB * 7) / 5 | 0, 55, 50],  // 6：122 公釐
  [(SUB * 7) / 4 | 0, 80, 70],  // 7：152 公釐
];
export const HE_CALIBER21 = ['', '20', '37–47', '57', '75–76', '85–88', '122', '152'];
// 兵種 → 級（照 ballistics.ts 穿深表那一型主砲；重坦克的 2 磅砲沒有配發高爆彈、反戰車小組是空心裝藥，不在表上）
export const HE21: Readonly<Record<number, number>> = {
  6: 1, 8: 1, 29: 1,                                                  // 輕坦克、裝甲車：2 公分；二號
  0: 2, 4: 2, 9: 2, 12: 2, 13: 2, 23: 2, 35: 2, 37: 2, 38: 2,         // 中坦克、反戰車砲、驅逐戰車、BT-7、T-70、斯圖亞特、九五式、新砲塔九七式、一式 Chi-He
  28: 3, 36: 3,                                                       // M1 57 公釐、九七式
  10: 4, 14: 4, 16: 4, 18: 4, 21: 4, 24: 4, 25: 4, 26: 4, 30: 4, 31: 4, 33: 4, 34: 4, 39: 4, 40: 4,   // 75–76 公釐
  15: 5, 19: 5, 32: 5,                                                // T-34/85、SU-85、虎式
  17: 6,                                                              // IS-2
  20: 7,                                                              // SU-152
};
export const PIERCE21 = 10;   // 濺到有裝甲的車只吃一成（打不穿）

// 這一發換不換高爆彈：規則開著、射手有高爆彈、打的不是有裝甲的單位（房子、地面、步兵、砲、乘員……）
export function heClass21(w: World, u: Unit, target: Unit | null): number {
  if (!w.rules?.he) return 0;
  const c = HE21[u.kind] ?? 0;
  return c && !(target && UNIT_KINDS[target.kind].armored) ? c : 0;
}

// land() 拿這一發高爆彈的數字：射手那一列換掉濺射、傷害與穿透（濺到有裝甲的只吃一成），其他照舊
export function heSpec21(w: World, s: Shell): UnitKind {
  const [splash, dmgUnit, dmgBld] = HE_CLASS21[s.he ?? 0];
  return { ...UNIT_KINDS[w.units[s.shooter - 1].kind], splash, dmgUnit, dmgBld, pierce: PIERCE21, soft: 100, men: 0, hollow: false };
}

// 存檔（worldCodec.ts）：rules.he 只有 1；砲彈的 he 只在規則開著、是高爆彈、級數 1–7
export function heOk21(r: Record<string, unknown>): boolean {
  const rules = r.rules as { he?: unknown } | undefined, on = rules?.he !== undefined;
  if (on && rules!.he !== 1) return false;
  return (r.shells as Record<string, unknown>[]).every(s => s.he === undefined || (on && s.kind === SHELL_HE && Number.isInteger(s.he) && (s.he as number) >= 1 && (s.he as number) < HE_CLASS21.length));
}
