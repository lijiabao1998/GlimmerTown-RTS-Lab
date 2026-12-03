// R1028 日夜輪替（介面這一半）：「時間」第五顆「日夜」、狀態列一直有的倒數、開局那句說明。
// 模擬那一半在 src/sim/cycle1028.ts。這個檔只放字與表：src/ui/dusk1027.ts 的 time27、clock27、note27 叫這裡（反過來 import 會繞一圈）。
// 卡面：docs/tasks/R1028-日夜輪替.md
import { CYCLE28, DAY28, FADE28, NIGHT28, OFFSET28, type Phase28 } from '../sim/cycle1028.ts';
import { SIGHT26 } from '../sim/night1026.ts';
import { TICK_HZ } from '../sim/world.ts';

const MIN = 60 * TICK_HZ;
export { CYCLE28 };
export const CYCLE_SUB28 = '一直輪替';   // 「日夜」那顆鍵的說明
export const CYCLE_NAME28 = '日夜';      // 鍵名、首頁「遭遇戰設定」那一行

// 狀態列：每一段寫「下一件事還有多久」
export const WORD28: Record<Phase28, string> = { day: '天黑', dusk: '全黑', night: '天亮', dawn: '全亮' };

// 開局說明（接在 R1026、R1027 的時間說明那一棒：日夜輪替的局開局 10 秒內）
export const CYCLE_NOTE28 = `日夜輪替：${(DAY28 - OFFSET28) / MIN} 分鐘後開始天黑（再 ${FADE28 / MIN} 分鐘全黑），夜 ${NIGHT28 / MIN} 分鐘，天亮以後白天 ${DAY28 / MIN} 分鐘，一直輪下去；越黑看得越近（全黑剩白天的 ${SIGHT26}%），迫擊砲、榴彈砲的彈種多一格「照明」`;
