import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Mic, MicOff, CheckCircle2, RotateCcw, Loader2 } from 'lucide-react';
import {
  getSpeechRecognitionCtor,
  evaluatePronunciationMatch,
  getSpeechErrorMessageJp,
  SpeechEvaluationResult,
  SpeechRecognitionInstance,
} from '../utils/speechRecognition';

interface MicSpeechCheckButtonProps {
  targetText: string;
  onResult?: (result: SpeechEvaluationResult) => void;
  onInterimChange?: (transcript: string) => void;
  onListeningChange?: (listening: boolean) => void;
  onError?: (message: string) => void;
  size?: 'sm' | 'md' | 'bar';
  disabled?: boolean;
  label?: string;
  className?: string;
  showInlineStatus?: boolean;
}

export const MicSpeechCheckButton: React.FC<MicSpeechCheckButtonProps> = ({
  targetText,
  onResult,
  onInterimChange,
  onListeningChange,
  onError,
  size = 'bar',
  disabled = false,
  label = '発音チェック',
  className = '',
  showInlineStatus = false,
}) => {
  const [status, setStatus] = useState<'idle' | 'listening' | 'pass' | 'retry' | 'error'>('idle');
  const [interimText, setInterimText] = useState('');
  const [lastResult, setLastResult] = useState<SpeechEvaluationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const gotFinalRef = useRef(false);
  const latestInterimRef = useRef('');
  const clearTimerRef = useRef<number | null>(null);

  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore abort errors
      }
      recognitionRef.current = null;
    }
  }, []);

  useEffect(() => {
    // Reset status cleanly when target word/sentence changes
    stopRecognition();
    setStatus('idle');
    setInterimText('');
    setLastResult(null);
    setErrorMsg('');
    onListeningChange?.(false);
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    return () => {
      stopRecognition();
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
      }
    };
  }, [targetText, stopRecognition]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (disabled) return;

    if (status === 'listening') {
      recognitionRef.current?.stop();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      const msg = 'お使いのブラウザは音声認識（マイク）に対応していません。Chrome / Safari でお試しください。';
      setErrorMsg(msg);
      setStatus('error');
      onError?.(msg);
      return;
    }

    stopRecognition();
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }

    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    gotFinalRef.current = false;
    latestInterimRef.current = '';
    setInterimText('');
    setLastResult(null);
    setErrorMsg('');

    rec.onstart = () => {
      setStatus('listening');
      onListeningChange?.(true);
    };

    rec.onresult = ev => {
      let interim = '';
      const finalAlternatives: string[] = [];

      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          gotFinalRef.current = true;
          for (let j = 0; j < res.length; j++) {
            const t = res[j]?.transcript?.trim();
            if (t) finalAlternatives.push(t);
          }
        } else {
          const t = res[0]?.transcript?.trim();
          if (t) interim += (interim ? ' ' : '') + t;
        }
      }

      if (interim) {
        latestInterimRef.current = interim;
        setInterimText(interim);
        onInterimChange?.(interim);
      }

      if (finalAlternatives.length > 0) {
        const evaluated = evaluatePronunciationMatch(targetText, finalAlternatives);
        setLastResult(evaluated);
        setInterimText(evaluated.transcript);
        setStatus(evaluated.matched ? 'pass' : 'retry');
        onResult?.(evaluated);
        clearTimerRef.current = window.setTimeout(() => {
          setStatus(prev => (prev === 'pass' || prev === 'retry' ? 'idle' : prev));
        }, 4200);
      }
    };

    rec.onerror = ev => {
      onListeningChange?.(false);
      recognitionRef.current = null;
      const msg = getSpeechErrorMessageJp(ev.error);
      if (!msg) {
        setStatus('idle');
        return;
      }
      setErrorMsg(msg);
      setStatus('error');
      onError?.(msg);
    };

    rec.onend = () => {
      onListeningChange?.(false);
      recognitionRef.current = null;
      if (!gotFinalRef.current) {
        if (latestInterimRef.current) {
          const evaluated = evaluatePronunciationMatch(targetText, [latestInterimRef.current]);
          setLastResult(evaluated);
          setStatus(evaluated.matched ? 'pass' : 'retry');
          onResult?.(evaluated);
        } else {
          setStatus(prev => (prev === 'listening' ? 'idle' : prev));
        }
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      const msg = 'マイクの起動に失敗しました。少し待ってから再度お試しください。';
      setErrorMsg(msg);
      setStatus('error');
      onError?.(msg);
      onListeningChange?.(false);
      recognitionRef.current = null;
    }
  };

  const buttonDim =
    size === 'sm'
      ? 'w-7 h-7 rounded-lg'
      : size === 'md'
      ? 'w-9 h-9 rounded-xl'
      : 'w-[50px] h-[48px] rounded-2xl';

  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : size === 'md' ? 'w-4 h-4' : 'w-5 h-5';

  const toneClass =
    status === 'listening'
      ? 'bg-sky-500 border-sky-400 border-b-sky-600 text-white shadow-[0_0_0_4px_rgba(14,165,233,0.22)] animate-pulse'
      : status === 'pass'
      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 border-b-emerald-500 text-emerald-600 dark:text-emerald-300'
      : status === 'retry'
      ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 border-b-amber-500 text-amber-600 dark:text-amber-300'
      : status === 'error'
      ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 border-b-rose-400 text-rose-600 dark:text-rose-300'
      : 'bg-sky-50 dark:bg-sky-950/45 border-sky-200 border-b-sky-300 dark:border-sky-700/70 dark:border-b-sky-900 text-sky-600 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50';

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-label={status === 'listening' ? '音声認識を停止' : label}
        title={status === 'listening' ? '録音中（タップで判定）' : label}
        className={`quest-tile border-2 shrink-0 flex items-center justify-center transition cursor-pointer disabled:opacity-40 ${buttonDim} ${toneClass}`}
      >
        {status === 'listening' ? (
          <MicOff className={iconSize} />
        ) : status === 'pass' ? (
          <CheckCircle2 className={iconSize} />
        ) : status === 'retry' ? (
          <RotateCcw className={iconSize} />
        ) : (
          <Mic className={iconSize} />
        )}
      </button>

      {showInlineStatus && status !== 'idle' && (
        <div
          className={`text-[11px] font-bold px-2.5 py-1 rounded-xl border max-w-[260px] truncate ${
            status === 'listening'
              ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-300/80 dark:border-sky-700 text-sky-700 dark:text-sky-200'
              : status === 'pass'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300/80 dark:border-emerald-700 text-emerald-700 dark:text-emerald-200'
              : status === 'retry'
              ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300/80 dark:border-amber-700 text-amber-700 dark:text-amber-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300/80 dark:border-rose-700 text-rose-700 dark:text-rose-200'
          }`}
        >
          {status === 'listening' ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
              <span className="truncate">{interimText || '英語で発音してください…'}</span>
            </span>
          ) : status === 'error' ? (
            errorMsg
          ) : lastResult ? (
            <span>
              {lastResult.matched ? 'OK' : 'もう一度'} ({lastResult.score}%) 「{lastResult.transcript}」
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
};
