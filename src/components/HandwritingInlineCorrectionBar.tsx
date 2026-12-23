import React, { useMemo, useState, useEffect } from 'react';
import { Check, Loader2, Send, X } from 'lucide-react';
import { HandwritingStroke } from '../utils/handwritingStorage';
import {
  RecognizedCharBox,
  applyInstantCorrectionAdaptation,
} from '../utils/handwritingRecognizer';
import { addActiveLearningCorrectionSample } from '../utils/handwritingSheets';

interface HandwritingInlineCorrectionBarProps {
  chars: RecognizedCharBox[];
  strokes: HandwritingStroke[];
  /** Optional reset key (e.g. active word item ID) */
  resetKey?: string | number;
  /** Optional OCR outputs for rolling per-engine reliability tracking */
  tesseractText?: string | null;
  trOcrText?: string | null;
  aiOcrText?: string | null;
  onCorrected?: (info: { index: number; newChar: string; sheetSynced: boolean }) => void;
}

function extractStrokesForCharBox(
  rc: RecognizedCharBox,
  strokes: HandwritingStroke[]
): HandwritingStroke[] {
  const inkStrokes = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
  if (inkStrokes.length === 0) return [];

  if (rc.strokeIndices && rc.strokeIndices.length > 0) {
    const picked: HandwritingStroke[] = [];
    const seen = new Set<number>();
    for (const idx of rc.strokeIndices) {
      if (idx >= 0 && idx < inkStrokes.length && !seen.has(idx)) {
        seen.add(idx);
        picked.push(inkStrokes[idx]);
      }
    }
    if (picked.length > 0) return picked;
  }

  // Safe fallback: pick ink strokes whose bounding boxes overlap the character box
  const pad = 4;
  return inkStrokes.filter(s => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    return (
      cx >= rc.minX - pad &&
      cx <= rc.maxX + pad &&
      cy >= rc.minY - pad &&
      cy <= rc.maxY + pad
    );
  });
}

export const HandwritingInlineCorrectionBar: React.FC<HandwritingInlineCorrectionBarProps> = ({
  chars,
  strokes,
  resetKey,
  tesseractText,
  trOcrText,
  aiOcrText,
  onCorrected,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [manualInput, setManualInput] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setSelectedIdx(null);
    setOverrides({});
    setManualInput('');
    setFeedback(null);
  }, [resetKey]);

  const selectedChar = selectedIdx !== null && selectedIdx < chars.length ? chars[selectedIdx] : null;
  const topCandidates = useMemo(() => {
    if (!selectedChar) return [];
    const seen = new Set<string>();
    const list: Array<{ char: string; score: number }> = [];
    for (const c of selectedChar.candidates || []) {
      if (!c.char || seen.has(c.char) || !/[A-Za-z]/.test(c.char)) continue;
      seen.add(c.char);
      list.push({ char: c.char, score: c.score });
      if (list.length >= 5) break;
    }
    return list;
  }, [selectedChar]);

  if (chars.length === 0) return null;

  const chosenLetter =
    selectedIdx !== null
      ? (manualInput.trim().slice(0, 1) || overrides[selectedIdx] || selectedChar?.char || '')
      : '';

  const handleSubmitCorrection = async (targetLetter: string) => {
    if (selectedIdx === null || !selectedChar || isSending) return;
    const clean = targetLetter.trim().slice(0, 1);
    if (!clean || !/[A-Za-z]/.test(clean)) {
      setFeedback({ type: 'err', text: '英字1文字を選択・入力してください' });
      return;
    }
    const charStrokes = extractStrokesForCharBox(selectedChar, strokes);
    if (charStrokes.length === 0) {
      setFeedback({ type: 'err', text: 'この文字の画データを取り出せませんでした' });
      return;
    }
    setIsSending(true);
    setFeedback(null);
    try {
      const res = await addActiveLearningCorrectionSample(clean, charStrokes);
      // Immediately adapt on-device 4ch CNN (x2.5 hard-example weight) + confusion matrix + engine reliability
      try {
        const nonSpaceLocalLen = chars.filter(c => c.char && c.char !== ' ').length;
        const localPos = chars
          .slice(0, selectedIdx)
          .filter(c => c.char && c.char !== ' ').length;
        const pickAlignedChar = (text?: string | null): string | undefined => {
          if (!text) return undefined;
          const stripped = text.replace(/\s+/g, '');
          if (stripped.length !== nonSpaceLocalLen) return undefined;
          return stripped[localPos] || undefined;
        };
        applyInstantCorrectionAdaptation({
          expectedChar: clean,
          predictedChar: selectedChar.char,
          strokes: charStrokes,
          enginePredictions: {
            stroke: selectedChar.strokeTopChar,
            deep: selectedChar.deepTopChar,
            cnn: selectedChar.cnnTopChar,
            tesseract: pickAlignedChar(tesseractText),
            trocr: pickAlignedChar(trOcrText),
            aiOcr: pickAlignedChar(aiOcrText),
          },
        });
      } catch {
        // Never block correction feedback on optional local retraining
      }
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error || 'シート送信に失敗しました' });
        return;
      }
      setOverrides(prev => ({ ...prev, [selectedIdx]: clean }));
      setFeedback({
        type: 'ok',
        text: res.sheetSynced
          ? `「${clean}」を正解として保存＆端末モデルへ即時反映しました`
          : `「${clean}」を即時反映し、シート送信待ちに追加しました`,
      });
      onCorrected?.({ index: selectedIdx, newChar: clean, sheetSynced: res.sheetSynced });
      setManualInput('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '送信中にエラーが発生しました',
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        {chars.map((rc, idx) => {
          const displayed = overrides[idx] || rc.char;
          const isCorrected = Boolean(overrides[idx]);
          const isActive = selectedIdx === idx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setSelectedIdx(prev => (prev === idx ? null : idx));
                setManualInput('');
                setFeedback(null);
              }}
              title={
                rc.isUncertain && rc.uncertaintyReason
                  ? `要確認: ${rc.uncertaintyReason}（タップして候補切替・即時学習）`
                  : 'タップして候補切替・正解としてスプレッドシートへ送信＆即時学習'
              }
              className={`relative px-1.5 py-0.5 rounded border font-mono text-[10px] text-center transition cursor-pointer ${
                isActive
                  ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                  : isCorrected
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                  : rc.isUncertain || rc.confidence < 0.65
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-600 ring-1 ring-amber-300/60 dark:ring-amber-700/60 text-amber-900 dark:text-amber-200'
                  : 'bg-white/85 dark:bg-[#19122B] border-purple-200/80 dark:border-purple-800/60 text-[#241738] dark:text-purple-100 hover:border-purple-400'
              }`}
            >
              {rc.isUncertain && !isCorrected && !isActive && (
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-500 ring-1 ring-white dark:ring-[#19122B]" />
              )}
              <span className="font-extrabold">{displayed}</span>
              <span className="opacity-75 ml-0.5 tabular-nums">
                {Math.round(rc.confidence * 100)}%
              </span>
            </button>
          );
        })}
      </div>

      {selectedChar && selectedIdx !== null && (
        <div className="rounded-xl border border-purple-300/80 dark:border-purple-700 bg-white/95 dark:bg-[#171128] p-2.5 space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#3D2B5A] dark:text-purple-100">
              {selectedIdx + 1}文字目の候補切替・正解学習
            </span>
            <button
              type="button"
              onClick={() => setSelectedIdx(null)}
              className="p-0.5 rounded text-[#6E5B8C] dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer"
              aria-label="候補パネルを閉じる"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {topCandidates.map((cand, ci) => {
              const active = chosenLetter === cand.char && !manualInput.trim();
              return (
                <button
                  key={`${cand.char}-${ci}`}
                  type="button"
                  disabled={isSending}
                  onClick={() => {
                    setOverrides(prev => ({ ...prev, [selectedIdx]: cand.char }));
                    setManualInput('');
                    setFeedback(null);
                  }}
                  className={`px-2 py-1 rounded-lg border font-mono text-[11px] font-bold flex items-center gap-1 cursor-pointer transition ${
                    active
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-purple-50/70 dark:bg-[#23193A] border-purple-200 dark:border-purple-800 text-[#241738] dark:text-purple-100 hover:border-purple-400'
                  }`}
                >
                  <span className="text-[9px] opacity-70">#{ci + 1}</span>
                  <span>{cand.char}</span>
                  <span className="text-[9px] opacity-75 tabular-nums">
                    {Math.round(cand.score * 100)}%
                  </span>
                </button>
              );
            })}
            <input
              type="text"
              inputMode="text"
              maxLength={1}
              value={manualInput}
              onChange={e => {
                const v = e.target.value.replace(/[^A-Za-z]/g, '').slice(0, 1);
                setManualInput(v);
                setFeedback(null);
              }}
              placeholder="他"
              aria-label="正解の英字1文字を手入力"
              className="w-9 h-7 text-center rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1E1535] font-mono text-xs font-extrabold text-[#241738] dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] text-[#6E5B8C] dark:text-purple-300/75">
              選択中: <strong className="font-mono text-[#241738] dark:text-white">{chosenLetter || '—'}</strong>
              （Googleスプレッドシートのみに保存）
            </span>
            <button
              type="button"
              disabled={isSending || !chosenLetter}
              onClick={() => void handleSubmitCorrection(chosenLetter)}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              {isSending ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Send className="w-3 h-3" />
              )}
              <span>正解としてシートへ送信</span>
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`text-[10px] font-bold flex items-center gap-1 ${
            feedback.type === 'ok'
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {feedback.type === 'ok' && <Check className="w-3 h-3 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
};
