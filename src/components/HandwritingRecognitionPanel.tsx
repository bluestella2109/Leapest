import React, { useEffect, useState } from 'react';
import type { HandwritingStroke } from '../utils/handwritingStorage';
import type { RecognitionResult } from '../utils/handwritingRecognition';

interface Props {
  strokes: HandwritingStroke[];
  rowHeight: number;
  dictionary: string[];
  expected?: string;
  auto?: boolean;
  onAutoChange?: (value: boolean) => void;
}

export const HandwritingRecognitionPanel: React.FC<Props> = ({
  strokes, rowHeight, dictionary, expected, auto = false, onAutoChange,
}) => {
  const [requested, setRequested] = useState(false);
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<RecognitionResult | null>(null);
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [edited, setEdited] = useState('');
  const [checked, setChecked] = useState(false);
  const enabled = auto || requested;

  useEffect(() => {
    setResult(null);
    setChecked(false);
    if (!enabled || !strokes.length) {
      setStatus('idle');
      setEdited('');
      return;
    }
    setStatus('busy');
    let worker: Worker | undefined;
    const timer = window.setTimeout(() => {
      try {
        worker = new Worker(new URL('../utils/handwritingRecognition.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (event: MessageEvent<{ result?: RecognitionResult; error?: boolean }>) => {
          if (!event.data.result || event.data.error) { setStatus('error'); return; }
          setResult(event.data.result);
          setEdited(event.data.result.text);
          setStatus('done');
        };
        worker.onerror = () => setStatus('error');
        worker.postMessage({ strokes, rowHeight, dictionary });
      } catch {
        setStatus('error');
      }
    }, 650);
    return () => { window.clearTimeout(timer); worker?.terminate(); };
  }, [enabled, strokes, rowHeight, dictionary, run]);

  const normalizeAnswer = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
  return (
    <div className="rounded-xl border border-purple-200 dark:border-purple-800 p-3 text-xs text-[#3D2B5A] dark:text-purple-200 space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <strong>手書き読み取り</strong>
        {onAutoChange && (
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={auto} onChange={e => onAutoChange(e.target.checked)} />
            自動読み取り
          </label>
        )}
        {!auto && (
          <button type="button" className="underline" disabled={!strokes.length}
            onClick={() => {
              setRequested(true);
              setRun(n => n + 1);
            }}>
            読み取る
          </button>
        )}
      </div>
      {status === 'busy' && <p role="status">筆跡を読み取っています…</p>}
      {status === 'error' && <p role="alert">読み取れませんでした。もう一度書くか、読み取りを再実行してください。</p>}
      {status === 'done' && result && (
        <>
          <p role="status">{result.uncertain ? '判定が曖昧です。筆跡と候補を確認してください。' : '読み取り結果を確認してください。'}</p>
          <textarea aria-label="読み取り結果の確認と修正" value={edited}
            onChange={e => { setEdited(e.target.value); setChecked(false); }}
            className="w-full rounded border border-purple-300 bg-white dark:bg-[#23193A] p-2 text-base" rows={2} />
          {result.alternatives.length > 1 && (
            <div className="flex flex-wrap gap-1 items-center">
              <span>候補</span>
              {result.alternatives.map((candidate, i) => (
                <button type="button" key={i} className="rounded border border-purple-300 px-2 py-1"
                  onClick={() => { setEdited(candidate.text); setChecked(false); }}>{candidate.text}</button>
              ))}
            </div>
          )}
          {expected && (
            <div>
              <button type="button" className="underline" onClick={() => setChecked(true)}>答え合わせ</button>
              {checked && <p role="status">{normalizeAnswer(edited) === normalizeAnswer(expected)
                ? '確認した文字は出題語と一致します。' : '確認した文字は出題語と異なります。'}</p>}
            </div>
          )}
        </>
      )}
      <p className="opacity-75">英字を端末内で照合します。筆記体や重なった文字は誤認識する場合があります。</p>
    </div>
  );
};
