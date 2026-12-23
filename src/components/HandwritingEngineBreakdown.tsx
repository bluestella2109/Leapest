import React from 'react';
import { Brain, Cpu, ScanLine, Sparkles } from 'lucide-react';
import { HandwritingRecognitionResult } from '../utils/handwritingRecognizer';
import { AiOcrResult } from '../utils/handwritingAiOcr';

interface HandwritingEngineBreakdownProps {
  recognition: HandwritingRecognitionResult;
  aiOcr?: AiOcrResult | null;
  aiOcrError?: string | null;
  /** Optional override display text from hybrid verdict */
  strokeTextOverride?: string;
  deepTextOverride?: string;
  /** Use slightly tighter vertical spacing for inline quiz/notebook cards */
  compact?: boolean;
}

export const HandwritingEngineBreakdown: React.FC<HandwritingEngineBreakdownProps> = ({
  recognition,
  aiOcr,
  aiOcrError,
  strokeTextOverride,
  deepTextOverride,
  compact = false,
}) => {
  const summary = recognition.engineSummary;
  if (!summary) return null;

  const deepReady = Boolean(summary.deepTrained && summary.deepScore !== undefined);
  const wStroke = deepReady ? 0.6 : 0.75;
  const wDeep = deepReady ? 0.2 : 0;
  const wScan = deepReady ? 0.2 : 0.25;

  const strokeVal = Math.max(0, Math.min(1, summary.strokeScore ?? 0));
  const deepVal = Math.max(0, Math.min(1, summary.deepScore ?? 0));
  const scanVal = Math.max(
    0,
    Math.min(1, summary.scanScore ?? recognition.wholeShape?.score ?? 0)
  );

  const contribStroke = strokeVal * wStroke * 100;
  const contribDeep = deepVal * wDeep * 100;
  const contribScan = scanVal * wScan * 100;
  const totalPct = Math.round(
    (summary.finalScore !== undefined
      ? summary.finalScore * 100
      : contribStroke + contribDeep + contribScan)
  );

  const strokeDisplay = strokeTextOverride ?? (summary.strokeText || recognition.text || '—');
  const deepDisplay = deepReady
    ? deepTextOverride ?? (summary.deepText || '—')
    : '学習待機（2文字以上で自動起動）';
  const scanDisplay =
    recognition.wholeShape?.matchedText ||
    recognition.wholeShape?.envelopeCode ||
    recognition.chars[0]?.rulingLabel ||
    recognition.text ||
    '—';

  const rows = [
    {
      id: 'stroke',
      label: '① 学習データ',
      weightPct: Math.round(wStroke * 100),
      text: strokeDisplay,
      rawPct: Math.round(strokeVal * 100),
      contribPct: Math.round(contribStroke * 10) / 10,
      active: true,
      barCls: 'bg-purple-600 dark:bg-purple-400',
      textCls: 'text-[#3D2B5A] dark:text-purple-100',
      Icon: Cpu,
    },
    {
      id: 'deep',
      label: '② ディープラーニング',
      weightPct: Math.round(wDeep * 100),
      text: deepDisplay,
      rawPct: deepReady ? Math.round(deepVal * 100) : 0,
      contribPct: deepReady ? Math.round(contribDeep * 10) / 10 : 0,
      active: deepReady,
      barCls: 'bg-sky-600 dark:bg-sky-400',
      textCls: 'text-sky-900 dark:text-sky-200',
      Icon: Brain,
    },
    {
      id: 'scan',
      label: '③ スキャン（4本線・全体）',
      weightPct: Math.round(wScan * 100),
      text: scanDisplay,
      rawPct: Math.round(scanVal * 100),
      contribPct: Math.round(contribScan * 10) / 10,
      active: true,
      barCls: 'bg-emerald-600 dark:bg-emerald-400',
      textCls: 'text-emerald-900 dark:text-emerald-200',
      Icon: ScanLine,
    },
  ];

  return (
    <div
      className={`border-t border-purple-200/70 dark:border-purple-800/50 ${
        compact ? 'pt-2 space-y-2' : 'pt-2.5 space-y-2.5'
      }`}
    >
      {/* Stacked Weighted Composition Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-[#4B3869] dark:text-purple-200">
            判定スコア内訳
            <span className="ml-1.5 font-normal text-[#6E5B8C] dark:text-purple-300/80">
              {deepReady ? '学習60% · DL20% · スキャン20%' : '学習75% · スキャン25%'}
            </span>
          </span>
          <span className="font-mono font-extrabold text-[#241738] dark:text-white tabular-nums">
            総合 {totalPct}%
          </span>
        </div>

        {/* Visual stacked bar showing weighted contribution toward 100% */}
        <div
          className="h-2.5 w-full rounded-md bg-purple-100 dark:bg-[#171026] overflow-hidden flex"
          role="img"
          aria-label={`総合 ${totalPct}%（学習 ${Math.round(contribStroke)}%・DL ${Math.round(contribDeep)}%・スキャン ${Math.round(contribScan)}%）`}
        >
          <div
            className="h-full bg-purple-600 dark:bg-purple-400 transition-[width] duration-200"
            style={{ width: `${Math.min(100, contribStroke)}%` }}
            title={`① 学習データ寄与: +${contribStroke.toFixed(1)}%`}
          />
          {deepReady && (
            <div
              className="h-full bg-sky-600 dark:bg-sky-400 transition-[width] duration-200 border-l border-white/40 dark:border-black/30"
              style={{ width: `${Math.min(100, contribDeep)}%` }}
              title={`② DL寄与: +${contribDeep.toFixed(1)}%`}
            />
          )}
          <div
            className="h-full bg-emerald-600 dark:bg-emerald-400 transition-[width] duration-200 border-l border-white/40 dark:border-black/30"
            style={{ width: `${Math.min(100, contribScan)}%` }}
            title={`③ スキャン寄与: +${contribScan.toFixed(1)}%`}
          />
        </div>
      </div>

      {/* Individual Engine Meter Rows */}
      <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
        {rows.map(row => {
          const IconComp = row.Icon;
          return (
            <div key={row.id} className="space-y-0.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className={`flex items-center gap-1.5 min-w-0 font-bold ${row.textCls}`}>
                  <IconComp className="w-3.5 h-3.5 shrink-0 opacity-85" />
                  <span className="truncate">{row.label}</span>
                  <span className="text-[10px] font-medium opacity-75 shrink-0 tabular-nums">
                    重み{row.weightPct}%
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                  <span
                    className={`max-w-[96px] truncate font-extrabold ${
                      row.active ? row.textCls : 'text-[#7A6699] dark:text-purple-300/60 font-sans font-medium text-[10px]'
                    }`}
                  >
                    {row.text}
                  </span>
                  <span className="text-[11px] font-extrabold text-[#241738] dark:text-purple-100 w-9 text-right">
                    {row.active ? `${row.rawPct}%` : '—'}
                  </span>
                  <span className="text-[10px] text-[#6E5B8C] dark:text-purple-300/80 w-12 text-right">
                    {row.active ? `+${row.contribPct.toFixed(0)}pt` : '—'}
                  </span>
                </div>
              </div>
              <div className="h-1.5 w-full rounded-full bg-purple-100/90 dark:bg-[#171026] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ${row.barCls}`}
                  style={{ width: `${row.active ? row.rawPct : 0}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Deskew & Deep Validation Readout */}
      {(recognition.deskewMeta?.applied ||
        (summary.deepTrained &&
          (summary.deepValAccuracy !== undefined || summary.deepPairSpecialists))) && (
        <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[#5D4B7A] dark:text-purple-200/85 border-t border-purple-100/70 dark:border-purple-900/40">
          {recognition.deskewMeta?.applied && (
            <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 font-mono tabular-nums text-amber-800 dark:text-amber-200">
              傾き補正: ベース{recognition.deskewMeta.baselineAngleDeg >= 0 ? '+' : ''}
              {recognition.deskewMeta.baselineAngleDeg.toFixed(1)}° / 斜体
              {recognition.deskewMeta.slantAngleDeg >= 0 ? '+' : ''}
              {recognition.deskewMeta.slantAngleDeg.toFixed(1)}°
            </span>
          )}
          {summary.deepTrained && summary.deepValAccuracy !== undefined && (
            <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 font-mono tabular-nums text-sky-800 dark:text-sky-200">
              DL検証: {Math.round(summary.deepValAccuracy * 100)}%
            </span>
          )}
          {summary.deepTrained &&
            summary.deepPairSpecialists !== undefined &&
            summary.deepPairSpecialists > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800/60 font-mono tabular-nums text-purple-800 dark:text-purple-200">
                専門ペア: {summary.deepPairSpecialists}組
              </span>
            )}
          {summary.deepTrained && summary.deepUsedRawSamples && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200 font-bold">
              生データ学習
            </span>
          )}
        </div>
      )}

      {/* Optional AI-OCR & Error Line */}
      {(aiOcr || aiOcrError) && (
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] border-t border-purple-100/80 dark:border-purple-900/40">
          {aiOcr && (
            <div className="flex items-center gap-1.5 text-indigo-800 dark:text-indigo-200 font-bold">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>AI-OCR精密判定:</span>
              <span className="font-mono font-extrabold">{aiOcr.text || '—'}</span>
              <span className="font-mono text-[10px] opacity-80 tabular-nums">
                ({Math.round(aiOcr.confidence * 100)}%)
              </span>
              {aiOcr.thinkingLevelUsed === 'medium' && (
                <span className="px-1 py-0.2 rounded bg-indigo-100 dark:bg-indigo-900/60 text-[9px] font-bold">
                  精査
                </span>
              )}
            </div>
          )}
          {aiOcrError && (
            <div className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
              {aiOcrError}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
