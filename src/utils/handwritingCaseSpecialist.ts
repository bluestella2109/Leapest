/**
 * Dedicated Case Specialist for visually identical upper/lower English letter pairs
 * (c/C, o/O, s/S, v/V, w/W, x/X, z/Z, p/P, k/K, u/U, m/M, i/I, etc.).
 *
 * Uses TWO complementary geometric signals — ZERO dictionary replacement:
 *   1. Absolute 4-line placement (`normTop`, `normBot`, `upperInkRatio`, `descInkRatio`)
 *   2. Relative word x-height (comparing each character's actual pixel height against
 *      sibling lowercase characters in the same row/word)
 */
import type { CharacterCandidate } from './handwritingRecognizer';

export const SAME_SHAPE_CASE_PAIRS = new Set([
  'c', 'o', 'p', 's', 'u', 'v', 'w', 'x', 'z', 'k', 'm', 'y',
]);

const LOWER_X_HEIGHT_SET = new Set('acemnorsuvwxz'.split(''));
const LOWER_ASCENDER_SET = new Set('bdfhklt'.split(''));
const LOWER_DESCENDER_SET = new Set('gjpqy'.split(''));

export interface CaseCharSlotInput {
  char: string;
  minY: number;
  maxY: number;
  normTop?: number;
  normBot?: number;
  candidates: CharacterCandidate[];
}

export interface CaseCalibrationAdjustment {
  charIndex: number;
  previousChar: string;
  nextChar: string;
  reason: string;
  deltaApplied: number;
}

/**
 * Estimates a robust reference x-height for the current row/word from candidate heights.
 */
function estimateRowMedianXHeight(
  chars: CaseCharSlotInput[],
  fallbackXHeight: number
): number {
  const xHeights: number[] = [];
  for (const c of chars) {
    const h = Math.max(1, c.maxY - c.minY);
    const ch = c.char;
    // Use likely x-height lowercase letters as cleanest reference
    if (LOWER_X_HEIGHT_SET.has(ch) && (c.normTop ?? 0.35) >= 0.2) {
      xHeights.push(h);
    }
  }
  if (xHeights.length >= 2) {
    xHeights.sort((a, b) => a - b);
    return xHeights[Math.floor(xHeights.length / 2)];
  }
  return Math.max(12, fallbackXHeight);
}

/**
 * Calibrates top candidates between uppercase and lowercase counterparts of the same
 * letter using absolute 4-line zone placement + relative sibling x-height ratio.
 */
export function applyWordRelativeCaseCalibration(
  chars: CaseCharSlotInput[],
  rowMidY: number,
  rowBaseY: number
): CaseCalibrationAdjustment[] {
  if (chars.length === 0) return [];
  const nominalXHeight = Math.max(12, rowBaseY - rowMidY);
  const refXHeight = estimateRowMedianXHeight(chars, nominalXHeight);
  const adjustments: CaseCalibrationAdjustment[] = [];

  for (let i = 0; i < chars.length; i++) {
    const slot = chars[i];
    if (!slot.candidates || slot.candidates.length < 2) continue;
    if (!/[A-Za-z]/.test(slot.char)) continue;

    const top = slot.candidates[0];
    const lowerChar = top.char.toLowerCase();
    const upperChar = top.char.toUpperCase();
    if (lowerChar === upperChar) continue;

    const twinIdx = slot.candidates.findIndex(
      c => c.char === (top.char === lowerChar ? upperChar : lowerChar)
    );
    if (twinIdx < 0) continue;

    const twin = slot.candidates[twinIdx];
    // Only intervene when upper and lower twins are reasonably competitive
    if (top.score - twin.score > 0.14) continue;

    const h = Math.max(1, slot.maxY - slot.minY);
    const relH = h / refXHeight;
    const normTop = slot.normTop ?? 0.35;
    const normBot = slot.normBot ?? 0.75;
    const isSameShape = SAME_SHAPE_CASE_PAIRS.has(lowerChar);

    let upperBias = 0;
    let reason = '';

    // Signal A: Absolute 4-line top boundary (cap line ≈ 0.0, midline ≈ 0.35)
    if (normTop <= 0.15 && normBot >= 0.62 && normBot <= 0.86) {
      upperBias += isSameShape ? 0.065 : 0.038;
      reason = `4本線高さ(top=${normTop.toFixed(2)})→大文字`;
    } else if (normTop >= 0.26 && LOWER_X_HEIGHT_SET.has(lowerChar)) {
      upperBias -= isSameShape ? 0.065 : 0.038;
      reason = `4本線x-height(top=${normTop.toFixed(2)})→小文字`;
    }

    // Signal B: Descender cue (p/y vs P/Y)
    if (LOWER_DESCENDER_SET.has(lowerChar)) {
      if (normBot >= 0.88) {
        upperBias -= 0.075;
        reason = `ディセンダあり(bot=${normBot.toFixed(2)})→小文字`;
      } else if (normBot <= 0.8 && normTop <= 0.18) {
        upperBias += 0.065;
        reason = `ベースライン止め(bot=${normBot.toFixed(2)})→大文字`;
      }
    }

    // Signal C: Relative height compared to sibling lowercase letters in same word
    if (chars.length >= 2) {
      if (relH >= 1.48 && !LOWER_ASCENDER_SET.has(lowerChar) && !LOWER_DESCENDER_SET.has(lowerChar)) {
        upperBias += isSameShape ? 0.055 : 0.03;
        reason = reason || `相対高さ${relH.toFixed(2)}倍→大文字`;
      } else if (relH <= 1.18 && LOWER_X_HEIGHT_SET.has(lowerChar)) {
        upperBias -= isSameShape ? 0.05 : 0.028;
        reason = reason || `相対高さ${relH.toFixed(2)}倍→小文字`;
      }
    }

    if (Math.abs(upperBias) < 0.025) continue;

    const upperCand = top.char === upperChar ? top : twin;
    const lowerCand = top.char === lowerChar ? top : twin;
    if (upperBias > 0) {
      upperCand.score = Math.min(1, upperCand.score + upperBias);
      lowerCand.score = Math.max(0, lowerCand.score - upperBias * 0.6);
    } else {
      lowerCand.score = Math.min(1, lowerCand.score + Math.abs(upperBias));
      upperCand.score = Math.max(0, upperCand.score - Math.abs(upperBias) * 0.6);
    }

    const prevTop = slot.char;
    slot.candidates.sort((a, b) => b.score - a.score);
    const nextTop = slot.candidates[0].char;

    if (nextTop !== prevTop || Math.abs(upperBias) >= 0.04) {
      adjustments.push({
        charIndex: i,
        previousChar: prevTop,
        nextChar: nextTop,
        reason,
        deltaApplied: Math.round(upperBias * 1000) / 1000,
      });
    }
  }

  return adjustments;
}
