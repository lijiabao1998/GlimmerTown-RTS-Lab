// R1017 本土防衛的兵器：生產列 R142 分組選單裡的「本土防衛」一組。那一組有沒有看這一頁的閥（main.ts），能不能按看世界的 landing.hd（productionBlockReason）。
import { UK_HG, UK_CARRIER, UNIT_KINDS } from '../sim/world.ts';
export const home17Items = () => [
  { kind: UK_HG, label: '本土防衛隊', cost: UNIT_KINDS[UK_HG].cost, group: '本土防衛', role: '本土防衛隊 · 四個人、舊步槍，便宜、造得快、看得遠一格；可進房子與碉堡／射程短、打不動車' },
  { kind: UK_CARRIER, label: '布倫機槍車', cost: UNIT_KINDS[UK_CARRIER].cost, group: '本土防衛', role: '布倫機槍車 · 快、薄鐵板、開頂，一挺輕機槍壓步兵／怕步兵近打、迫擊砲，打車沒用' },
];
