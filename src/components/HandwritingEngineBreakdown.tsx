import React, { useState, useEffect } from 'react';
import {
  Brain,
  ChevronDown,
  ChevronUp,
  Cpu,
  Layers,
  ScanLine,
  ScanText,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { HandwritingRecognitionResult } from '../utils/handwritingRecognizer';
import { AiOcrResult } from '../utils/handwritingAiOcr';
import { BuiltInOcrResult } from '../utils/handwritingTesseractOcr';
import type { TrOcrResult } from '../utils/handwritingTrOcr';
import { OpenSide } from '../utils/handwritingEvidence';

interface HandwritingEngineBreakdownProps {
  recognition: HandwritingRecognitionResult;
  aiOcr?: AiOcrResult | null;
  aiOcrError?: string | null;
  builtInOcr?: BuiltInOcrResult | null;
  builtInOcrError?: string | null;
  builtInOcrLoading?: boolean;
  builtInOcrStatus?: string | null;
  trOcr?: TrOcrResult | null;
  trOcrError?: string | null;
  trOcrLoading?: boolean;
  trOcrStatus?: string | null;
  /** Optional override display text from hybrid verdict */
  strokeTextOverride?: string;
  deepTextOverride?: string;
  /** Whether dictionary mode is currently enabled (defaults to true) */
  useDictionary?: boolean;
  /** Use slightly tighter vertical spacing for inline quiz/notebook cards */
  compact?: boolean;
}

function openSideLabel(side: OpenSide): string {
  switch (side) {
    case 'right':
      return '右開き';
    case 'left':
      return '左開き';
    case 'top':
      return '上開き';
    case 'bottom':
      return '下開き';
    case 'closed':
      return '閉構造';
    default:
      return '複合';
  }
}

function psmLabel(psm: BuiltInOcrResult['psmUsed']): string {
  if (psm === 'single_char') return '単文字';
  if (psm === 'single_block') return '複数行';
  return '1行';
}

export const HandwritingEngineBreakdown: React.FC<HandwritingEngineBreakdownProps> = ({
  recognition,
  aiOcr,
  aiOcrError,
  builtInOcr,
  builtInOcrError,
  builtInOcrLoading = false,
  builtInOcrStatus = null,
  trOcr = null,
  trOcrError = null,
  trOcrLoading = false,
  trOcrStatus = null,
  strokeTextOverride,
  deepTextOverride,
  useDictionary = true,
  compact = false,
}) => {
  const [showEvidence, setShowEvidence] = useState(!compact);
  const [selectedCharIdx, setSelectedCharIdx] = useState(0);

  useEffect(() => {
    if (selectedCharIdx >= recognition.chars.length) {
      setSelectedCharIdx(0);
    }
  }, [recognition.chars.length, selectedCharIdx]);

  const summary = recognition.engineSummary;
  if (!summary) return null;

  const deepReady = Boolean(summary.deepTrained && summary.deepScore !== undefined);
  const cnnReady = Boolean(summary.cnnTrained && summary.cnnScore !== undefined);
  const wStroke = deepReady ? 0.6 : 0.75;
  const wDeep = deepReady ? 0.2 : 0;
  const wScan = deepReady ? 0.2 : 0.25;

  const strokeVal = Math.max(0, Math.min(1, summary.strokeScore ?? 0));
  const deepVal = Math.max(0, Math.min(1, summary.deepScore ?? 0));
  const cnnVal = Math.max(0, Math.min(1, summary.cnnScore ?? 0));
  const scanVal = Math.max(
    0,
    Math.min(1, summary.scanScore ?? recognition.wholeShape?.score ?? 0)
  );
  const ocrVal = builtInOcr ? Math.max(0, Math.min(1, builtInOcr.confidence)) : 0;

  const contribStroke = strokeVal * wStroke * 100;
  const contribDeep = deepVal * wDeep * 100;
  const contribScan = scanVal * wScan * 100;
  const totalPct = Math.round(
    summary.finalScore !== undefined
      ? summary.finalScore * 100
      : contribStroke + contribDeep + contribScan
  );

  const strokeDisplay = strokeTextOverride ?? (summary.strokeText || recognition.text || '—');
  const deepDisplay = deepReady
    ? deepTextOverride ?? (summary.deepText || '—')
    : '学習待機（2文字以上で自動起動）';
  const cnnDisplay = cnnReady
    ? summary.cnnText || '—'
    : '学習待機（画データ蓄積で起動）';
  const scanDisplay =
    recognition.wholeShape?.matchedText ||
    recognition.wholeShape?.envelopeCode ||
    recognition.chars[0]?.rulingLabel ||
    recognition.text ||
    '—';
  const ocrDisplay = builtInOcrLoading
    ? builtInOcrStatus || '解析中...'
    : builtInOcr
    ? builtInOcr.text || '（読取なし）'
    : '待機（「内蔵OCR」ボタンで実行）';

  const dictFlag = builtInOcr
    ? builtInOcr.useDictionaryUsed === false
      ? '辞書OFF'
      : '辞書ON'
    : useDictionary
    ? '辞書ON'
    : '辞書OFF';
  const ocrTag = builtInOcr
    ? `${builtInOcr.qualityUsed === 'best' ? '高精度' : '標準'}·${dictFlag}·${
        builtInOcr.passes && builtInOcr.passes.length > 1
          ? `${builtInOcr.passes.length}票·`
          : ''
      }${builtInOcr.durationMs}ms`
    : `${dictFlag}·多重`;

  const rows = [
    {
      id: 'stroke',
      label: '① 学習データ・筆順',
      weightTag: `重み${Math.round(wStroke * 100)}%`,
      text: strokeDisplay,
      rawPct: Math.round(strokeVal * 100),
      contribLabel: `+${(Math.round(contribStroke * 10) / 10).toFixed(0)}pt`,
      active: true,
      barCls: 'bg-purple-600 dark:bg-purple-400',
      textCls: 'text-[#3D2B5A] dark:text-purple-100',
      Icon: Cpu,
    },
    {
      id: 'deep',
      label: '②a ディープMLP',
      weightTag: `重み${Math.round(wDeep * 100)}%`,
      text: deepDisplay,
      rawPct: deepReady ? Math.round(deepVal * 100) : 0,
      contribLabel: deepReady ? `+${(Math.round(contribDeep * 10) / 10).toFixed(0)}pt` : '—',
      active: deepReady,
      barCls: 'bg-sky-600 dark:bg-sky-400',
      textCls: 'text-sky-900 dark:text-sky-200',
      Icon: Brain,
    },
    {
      id: 'cnn',
      label: '②b 4ch 2D-CNN（時系列）',
      weightTag: cnnReady
        ? `${summary.cnnDynamicSpecialists ?? 0}専門`
        : '28×28·4ch',
      text: cnnDisplay,
      rawPct: cnnReady ? Math.round(cnnVal * 100) : 0,
      contribLabel: cnnReady ? '筆順融合' : '—',
      active: cnnReady,
      barCls: 'bg-violet-600 dark:bg-violet-400',
      textCls: 'text-violet-900 dark:text-violet-200',
      Icon: Layers,
    },
    {
      id: 'scan',
      label: '③ スキャン（4本線・大小）',
      weightTag: `重み${Math.round(wScan * 100)}%`,
      text: scanDisplay,
      rawPct: Math.round(scanVal * 100),
      contribLabel: `+${(Math.round(contribScan * 10) / 10).toFixed(0)}pt`,
      active: true,
      barCls: 'bg-emerald-600 dark:bg-emerald-400',
      textCls: 'text-emerald-900 dark:text-emerald-200',
      Icon: ScanLine,
    },
    {
      id: 'tesseract',
      label: '④a 内蔵OCR（Tesseract）',
      weightTag: ocrTag,
      text: ocrDisplay,
      rawPct: builtInOcr ? Math.round(ocrVal * 100) : 0,
      contribLabel: builtInOcr ? `${psmLabel(builtInOcr.psmUsed)}` : '—',
      active: Boolean(builtInOcr) && !builtInOcrLoading,
      barCls: 'bg-teal-600 dark:bg-teal-400',
      textCls: 'text-teal-900 dark:text-teal-200',
      Icon: ScanText,
    },
    {
      id: 'trocr',
      label: '④b TrOCR 手書き特化',
      weightTag: trOcr
        ? `${trOcr.deviceUsed === 'webgpu' ? 'WebGPU' : 'WASM'}·${trOcr.dtypeUsed.toUpperCase()}·${trOcr.durationMs}ms`
        : '端末内Transformer',
      text: trOcrLoading
        ? trOcrStatus || '読込中...'
        : trOcr
        ? trOcr.text || '（読取なし）'
        : '待機（「TrOCR」ボタンで実行）',
      rawPct: trOcr ? Math.round(Math.max(0, Math.min(1, trOcr.confidence)) * 100) : 0,
      contribLabel: trOcr
        ? trOcr.caseCorrections.length > 0
          ? `大小${trOcr.caseCorrections.length}`
          : `${trOcr.lineCount}行`
        : '—',
      active: Boolean(trOcr) && !trOcrLoading,
      barCls: 'bg-fuchsia-600 dark:bg-fuchsia-400',
      textCls: 'text-fuchsia-900 dark:text-fuchsia-200',
      Icon: Wand2,
    },
  ];

  const wordEv = recognition.evidenceSummary;
  const activeChar = recognition.chars[selectedCharIdx] || recognition.chars[0] || null;
  const activeEv = activeChar?.evidence;
  const activeTopCand = activeChar?.candidates?.[0];
  const cueCount =
    (wordEv ? wordEv.tags.length : 0) + (activeEv ? activeEv.tags.length : 0);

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
                    {row.weightTag}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                  <span
                    className={`max-w-[110px] truncate font-extrabold ${
                      row.active
                        ? row.textCls
                        : 'text-[#7A6699] dark:text-purple-300/60 font-sans font-medium text-[10px]'
                    }`}
                  >
                    {row.text}
                  </span>
                  <span className="text-[11px] font-extrabold text-[#241738] dark:text-purple-100 w-9 text-right">
                    {row.active ? `${row.rawPct}%` : '—'}
                  </span>
                  <span className="text-[10px] text-[#6E5B8C] dark:text-purple-300/80 w-12 text-right">
                    {row.contribLabel}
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

      {/* Deskew, Evidence, Beam Search, Case Specialist, CNN & Adaptive Weight Readout */}
      {(recognition.deskewMeta?.applied ||
        summary.evidenceScore !== undefined ||
        summary.beamPathCount !== undefined ||
        summary.caseAdjustedCount !== undefined ||
        summary.personalWeightApplied ||
        summary.cnnTrained ||
        (recognition.uncertainCharCount ?? 0) > 0 ||
        (summary.deepTrained &&
          (summary.deepValAccuracy !== undefined || summary.deepPairSpecialists))) && (
        <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[#5D4B7A] dark:text-purple-200/85 border-t border-purple-100/70 dark:border-purple-900/40">
          {summary.evidenceScore !== undefined && (
            <span className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 font-mono tabular-nums text-teal-800 dark:text-teal-200 font-bold">
              証拠整合: {Math.round(summary.evidenceScore * 100)}%
            </span>
          )}
          {summary.beamPathCount !== undefined && summary.beamPathCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 font-mono tabular-nums text-indigo-800 dark:text-indigo-200">
              区切り探索: {summary.beamPathCount}案{summary.beamUsedOverride ? '（分割採用）' : ''}
            </span>
          )}
          {summary.caseAdjustedCount !== undefined && summary.caseAdjustedCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-200 dark:border-fuchsia-800/60 font-mono tabular-nums text-fuchsia-800 dark:text-fuchsia-200">
              大小補正: {summary.caseAdjustedCount}文字
            </span>
          )}
          {summary.personalWeightApplied && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200 font-bold">
              個人適応重みON
            </span>
          )}
          {summary.cnnTrained && summary.cnnValAccuracy !== undefined && (
            <span className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800/60 font-mono tabular-nums text-violet-800 dark:text-violet-200">
              CNN検証: {Math.round(summary.cnnValAccuracy * 100)}%
              {(summary.cnnHardExamples ?? 0) > 0 ? ` · 修正${summary.cnnHardExamples}` : ''}
            </span>
          )}
          {(recognition.uncertainCharCount ?? 0) > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 font-bold">
              要確認: {recognition.uncertainCharCount}文字
            </span>
          )}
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
              MLP検証: {Math.round(summary.deepValAccuracy * 100)}%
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

      {/* Collapsible Multi-Angle Evidence Panel (判断材料) */}
      {(wordEv || recognition.chars.some(c => Boolean(c.evidence))) && (
        <div className="pt-1 border-t border-purple-100/80 dark:border-purple-900/40 space-y-1.5">
          <button
            type="button"
            onClick={() => setShowEvidence(v => !v)}
            className="w-full flex items-center justify-between gap-2 text-[11px] font-bold text-[#4B3869] dark:text-purple-200 hover:text-teal-700 dark:hover:text-teal-300 transition cursor-pointer"
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <Layers className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
              <span className="truncate">多角判定マテリアル（判断材料・16項目）</span>
              {cueCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-200 text-[9px] font-mono tabular-nums shrink-0">
                  {cueCount}特徴
                </span>
              )}
            </span>
            {showEvidence ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-75" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
            )}
          </button>

          {showEvidence && (
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-[#171026]/80 border border-purple-200/70 dark:border-purple-800/50 space-y-2.5 text-[10px]">
              {/* Word-level summary */}
              {wordEv && (
                <div className="space-y-1.5">
                  <div className="font-bold text-[#4B3869] dark:text-purple-200 flex items-center justify-between">
                    <span>全体バランス指標</span>
                    <span className="font-mono text-[#6E5B8C] dark:text-purple-300/80 tabular-nums">
                      {wordEv.charCount}文字 · 計{wordEv.totalStrokes}画
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 font-mono tabular-nums">
                    <div className="px-1.5 py-1 rounded bg-purple-50/80 dark:bg-[#23193A]">
                      <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">直線度</div>
                      <div className="font-bold text-[#241738] dark:text-white">{Math.round(wordEv.avgStraightness * 100)}%</div>
                    </div>
                    <div className="px-1.5 py-1 rounded bg-purple-50/80 dark:bg-[#23193A]">
                      <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">左右対称</div>
                      <div className="font-bold text-[#241738] dark:text-white">{Math.round(wordEv.avgSymmetryLR * 100)}%</div>
                    </div>
                    <div className="px-1.5 py-1 rounded bg-purple-50/80 dark:bg-[#23193A]">
                      <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">曲率</div>
                      <div className="font-bold text-[#241738] dark:text-white">{Math.round(wordEv.avgCurvature * 100)}%</div>
                    </div>
                    <div className="px-1.5 py-1 rounded bg-purple-50/80 dark:bg-[#23193A]">
                      <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">間隔安定</div>
                      <div className="font-bold text-[#241738] dark:text-white">{Math.round(wordEv.spacingUniformity * 100)}%</div>
                    </div>
                    <div className="px-1.5 py-1 rounded bg-purple-50/80 dark:bg-[#23193A]">
                      <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">高さ一貫</div>
                      <div className="font-bold text-[#241738] dark:text-white">{Math.round(wordEv.heightConsistency * 100)}%</div>
                    </div>
                    <div className="px-1.5 py-1 rounded bg-purple-50/80 dark:bg-[#23193A]">
                      <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">交差/角</div>
                      <div className="font-bold text-[#241738] dark:text-white">{wordEv.crossingTotal}/{wordEv.cornerTotal}</div>
                    </div>
                  </div>
                  {(wordEv.loopCharCount > 0 ||
                    wordEv.dotCharCount > 0 ||
                    wordEv.crossbarCharCount > 0 ||
                    wordEv.tags.length > 0) && (
                    <div className="flex flex-wrap gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 font-mono">
                        ループ:{wordEv.loopCharCount} / 上点:{wordEv.dotCharCount} / 横棒:{wordEv.crossbarCharCount}
                      </span>
                      {wordEv.tags.map((t, i) => (
                        <span
                          key={i}
                          className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800/60 text-teal-800 dark:text-teal-200 font-bold"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Per-character selector + detailed metrics */}
              {recognition.chars.length > 0 && (
                <div className="space-y-1.5 pt-1.5 border-t border-purple-100 dark:border-purple-900/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#4B3869] dark:text-purple-200">
                      文字別プロファイル（タップで切替）
                    </span>
                    {activeChar?.rulingLabel && (
                      <span className="text-[9px] text-emerald-700 dark:text-emerald-300 font-bold">
                        {activeChar.rulingLabel}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {recognition.chars.map((ch, idx) => {
                      const active = idx === selectedCharIdx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedCharIdx(idx)}
                          className={`px-2 py-0.5 rounded-md border font-mono text-[11px] font-extrabold transition cursor-pointer ${
                            active
                              ? 'bg-teal-600 text-white border-teal-600'
                              : 'bg-purple-50/70 dark:bg-[#23193A] border-purple-200 dark:border-purple-800 text-[#241738] dark:text-purple-100 hover:border-teal-400'
                          }`}
                        >
                          {ch.char}
                        </button>
                      );
                    })}
                  </div>

                  {activeEv && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono tabular-nums">
                        <div className="px-1.5 py-1 rounded bg-slate-50 dark:bg-[#201733] border border-purple-100/70 dark:border-purple-900/40">
                          <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">4本線位置(上/中/下)</div>
                          <div className="font-bold text-[#241738] dark:text-purple-100">
                            {Math.round(activeEv.upperInkRatio * 100)}/{Math.round(activeEv.midInkRatio * 100)}/{Math.round(activeEv.descInkRatio * 100)}%
                          </div>
                        </div>
                        <div className="px-1.5 py-1 rounded bg-slate-50 dark:bg-[#201733] border border-purple-100/70 dark:border-purple-900/40">
                          <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">Y範囲(normTop–Bot)</div>
                          <div className="font-bold text-[#241738] dark:text-purple-100">
                            {activeEv.normTop.toFixed(2)}–{activeEv.normBot.toFixed(2)}
                          </div>
                        </div>
                        <div className="px-1.5 py-1 rounded bg-slate-50 dark:bg-[#201733] border border-purple-100/70 dark:border-purple-900/40">
                          <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">縦横比 / 画数</div>
                          <div className="font-bold text-[#241738] dark:text-purple-100">
                            {activeEv.aspectRatio.toFixed(2)} / {activeEv.strokeCount}画
                          </div>
                        </div>
                        <div className="px-1.5 py-1 rounded bg-slate-50 dark:bg-[#201733] border border-purple-100/70 dark:border-purple-900/40">
                          <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">ループ / 上点 / 横棒</div>
                          <div className="font-bold text-[#241738] dark:text-purple-100">
                            {activeEv.holes} / {activeEv.hasUpperDot ? '有' : '無'} / {activeEv.hasCrossbar ? '有' : '無'}
                          </div>
                        </div>
                        <div className="px-1.5 py-1 rounded bg-slate-50 dark:bg-[#201733] border border-purple-100/70 dark:border-purple-900/40">
                          <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">対称(左右 / 上下)</div>
                          <div className="font-bold text-[#241738] dark:text-purple-100">
                            {Math.round(activeEv.symmetryLR * 100)}% / {Math.round(activeEv.symmetryTB * 100)}%
                          </div>
                        </div>
                        <div className="px-1.5 py-1 rounded bg-slate-50 dark:bg-[#201733] border border-purple-100/70 dark:border-purple-900/40">
                          <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">直線度 / 曲率</div>
                          <div className="font-bold text-[#241738] dark:text-purple-100">
                            {Math.round(activeEv.straightness * 100)}% / {Math.round(activeEv.curvature * 100)}%
                          </div>
                        </div>
                        <div className="px-1.5 py-1 rounded bg-slate-50 dark:bg-[#201733] border border-purple-100/70 dark:border-purple-900/40">
                          <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">重心(X,Y) / 偏り</div>
                          <div className="font-bold text-[#241738] dark:text-purple-100">
                            {activeEv.centerOfMassX.toFixed(2)},{activeEv.centerOfMassY.toFixed(2)} ({activeEv.horizontalBalance >= 0 ? '+' : ''}{activeEv.horizontalBalance.toFixed(2)})
                          </div>
                        </div>
                        <div className="px-1.5 py-1 rounded bg-slate-50 dark:bg-[#201733] border border-purple-100/70 dark:border-purple-900/40">
                          <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/70 font-sans">開口 / 交差 / 端 / 角</div>
                          <div className="font-bold text-[#241738] dark:text-purple-100">
                            {openSideLabel(activeEv.openSide)} · {activeEv.crossingCount}/{activeEv.endpointCount}/{activeEv.cornerCount}
                          </div>
                        </div>
                      </div>

                      {activeTopCand && (
                        <div className="flex flex-wrap items-center gap-1 font-mono text-[9.5px] text-[#4B3869] dark:text-purple-200">
                          <span className="font-sans font-bold text-[#6E5B8C] dark:text-purple-300">
                            第1候補「{activeTopCand.char}」内訳:
                          </span>
                          <span>形{Math.round(activeTopCand.shapeScore * 100)}</span>
                          <span>方向{Math.round(activeTopCand.directionScore * 100)}</span>
                          <span>書き順{Math.round(activeTopCand.orderScore * 100)}</span>
                          <span>画数{Math.round(activeTopCand.countScore * 100)}</span>
                          {activeTopCand.deepScore !== undefined && (
                            <span>MLP{Math.round(activeTopCand.deepScore * 100)}</span>
                          )}
                          {activeTopCand.cnnScore !== undefined && (
                            <span className="font-bold text-violet-700 dark:text-violet-300">
                              CNN{Math.round(activeTopCand.cnnScore * 100)}
                            </span>
                          )}
                          {activeTopCand.scanScore !== undefined && (
                            <span>スキャン{Math.round(activeTopCand.scanScore * 100)}</span>
                          )}
                          {activeTopCand.evidenceScore !== undefined && (
                            <span className="font-bold text-teal-700 dark:text-teal-300">
                              証拠{Math.round(activeTopCand.evidenceScore * 100)}
                            </span>
                          )}
                          {activeChar?.caseReason && (
                            <span className="font-sans px-1 rounded bg-fuchsia-100/80 dark:bg-fuchsia-900/50 text-fuchsia-800 dark:text-fuchsia-200">
                              {activeChar.caseReason}
                            </span>
                          )}
                        </div>
                      )}

                      {builtInOcr?.passes && builtInOcr.passes.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1 font-mono text-[9.5px] text-teal-800 dark:text-teal-200 pt-1 border-t border-purple-100/60 dark:border-purple-900/40">
                          <span className="font-sans font-bold">OCR多重投票:</span>
                          {builtInOcr.passes.map((p, pi) => (
                            <span
                              key={pi}
                              className="px-1 py-0.2 rounded bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/60"
                            >
                              {p.view === 'standard' ? '標準' : p.view === 'thick' ? '太線' : p.view === 'thin' ? '細線' : '余白'}:{p.text || '—'}({Math.round(p.confidence * 100)}%)
                            </span>
                          ))}
                          {builtInOcr.recheckedChars && builtInOcr.recheckedChars.length > 0 && (
                            <span className="px-1 py-0.2 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 font-sans">
                              単文字再照合: {builtInOcr.recheckedChars.map(r => `${r.localChar || '?'}→${r.ocrChar}`).join(', ')}
                            </span>
                          )}
                        </div>
                      )}

                      {(activeEv.tags.length > 0 || (activeTopCand?.evidenceTags && activeTopCand.evidenceTags.length > 0)) && (
                        <div className="flex flex-wrap gap-1">
                          {activeEv.tags.map((tag, i) => (
                            <span
                              key={`ev-${i}`}
                              className="px-1.5 py-0.5 rounded bg-purple-100/80 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200 font-bold"
                            >
                              {tag}
                            </span>
                          ))}
                          {activeTopCand?.evidenceTags?.map((tag, i) => (
                            <span
                              key={`ct-${i}`}
                              className="px-1.5 py-0.5 rounded bg-teal-100/80 dark:bg-teal-900/40 text-teal-800 dark:text-teal-200 font-bold"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Optional AI-OCR & Errors Line */}
      {(aiOcr || aiOcrError || builtInOcrError || trOcrError || (trOcr && trOcr.caseCorrections.length > 0)) && (
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] border-t border-purple-100/80 dark:border-purple-900/40">
          {aiOcr && (
            <div className="flex items-center gap-1.5 text-indigo-800 dark:text-indigo-200 font-bold">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>⑤ AI-OCR精密判定:</span>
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
          {trOcr && trOcr.caseCorrections.length > 0 && (
            <div className="text-[10.5px] font-bold text-fuchsia-700 dark:text-fuchsia-300 font-mono">
              TrOCR 4本線補正: {trOcr.caseCorrections.map(c => `${c.from}→${c.to}`).join(', ')}
            </div>
          )}
          {builtInOcrError && (
            <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
              内蔵OCR: {builtInOcrError}
            </div>
          )}
          {trOcrError && (
            <div className="text-[11px] font-bold text-fuchsia-700 dark:text-fuchsia-300">
              TrOCR: {trOcrError}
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

