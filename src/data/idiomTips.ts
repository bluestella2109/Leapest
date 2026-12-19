import { IDIOM_TIPS_PART1, type CustomIdiomTip } from './idiomTipsPart1';
import { IDIOM_TIPS_PART2 } from './idiomTipsPart2';
import { IDIOM_TIPS_PART3 } from './idiomTipsPart3';
import { IDIOM_TIPS_PART4 } from './idiomTipsPart4';

export type { CustomIdiomTip };

export const IDIOM_TIPS: Record<number, CustomIdiomTip> = {
  ...IDIOM_TIPS_PART1,
  ...IDIOM_TIPS_PART2,
  ...IDIOM_TIPS_PART3,
  ...IDIOM_TIPS_PART4,
};

export function getCustomIdiomTip(id: number): CustomIdiomTip | null {
  return IDIOM_TIPS[id] || null;
}
