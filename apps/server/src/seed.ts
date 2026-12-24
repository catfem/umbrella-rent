import type { UmbrellaModel } from '@ckasa/core';
import type { Engine } from './engine/engine.ts';

// Replacement is what the umbrella costs the school to buy again, not a fine.
export const DEFAULT_MODELS: UmbrellaModel[] = [
  {
    id: 'basic', nameZh: '基本款', nameEn: 'Basic', color: '#C2A878',
    descZh: '23 吋直傘，輕巧耐用', descEn: '23-inch stick umbrella, light and tough',
    price: 0, lateFeePerDay: 3, replacementCost: 120, hasBeacon: false, isDefault: true, sort: 1, active: true,
  },
  {
    id: 'storm', nameZh: '抗風款', nameEn: 'Storm', color: '#A63D2F',
    descZh: '27 吋十六骨，風大也撐得住', descEn: '27 inches and 16 ribs, for windy days',
    price: 5, lateFeePerDay: 5, replacementCost: 250, hasBeacon: false, isDefault: false, sort: 2, active: true,
  },
  {
    id: 'finder', nameZh: '定位款', nameEn: 'Finder', color: '#1F6F78',
    descZh: '抗風款再加藍牙定位，忘在哪裡找得到', descEn: 'Storm plus a Bluetooth locator, so it can be found again',
    price: 10, lateFeePerDay: 5, replacementCost: 320, hasBeacon: true, isDefault: false, sort: 3, active: true,
  },
];

export function seedModels(e: Engine): void {
  if (e.ctx.db.get('SELECT 1 FROM models')) return;
  for (const m of DEFAULT_MODELS) e.fleet.saveModel(m, null);
}
