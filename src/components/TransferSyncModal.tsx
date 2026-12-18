import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  X,
  QrCode,
  Send,
  Download,
  Copy,
  Check,
  Camera,
  Image as ImageIcon,
  FileUp,
  FileDown,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ArrowRightLeft,
} from 'lucide-react';
import {
  LeapestBackupPayload,
  TransferSummary,
  createCompactTransferCode,
  downloadBackupFile,
  inspectTransferInput,
  applyBackupPayload,
} from '../utils/backup';

interface TransferSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'send' | 'receive';
  initialTransferInput?: string | null;
}

const MAX_QR_ALPHA_CHARS = 3800;
const MAX_QR_BYTE_CHARS = 2400;

export const TransferSyncModal: React.FC<TransferSyncModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'send',
  initialTransferInput = null,
}) => {
  const [activeTab, setActiveTab] = useState<'send' | 'receive'>(initialTab);
  const [transferCode, setTransferCode] = useState('');
  const [summary, setSummary] = useState<TransferSummary | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrTooLarge, setQrTooLarge] = useState(false);

  // Receive state
  const [receiveInput, setReceiveInput] = useState('');
  const [pendingImport, setPendingImport] = useState<{
    payload: LeapestBackupPayload;
    summary: TransferSummary;
  } | null>(null);
  const [receiveError, setReceiveError] = useState<string | null>(null);
  const [restoreSuccess, setRestoreSuccess] = useState<string | null>(null);

  // Camera QR scanner state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  const parseAndPreview = useCallback(async (raw: string) => {
    setReceiveError(null);
    const res = await inspectTransferInput(raw);
    if (res.ok && res.payload && res.summary) {
      setPendingImport({ payload: res.payload, summary: res.summary });
    } else {
      setPendingImport(null);
      setReceiveError(res.error || 'データの読み取りに失敗しました。');
    }
  }, []);

  // Generate QR + transfer code when modal opens on send tab
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    setActiveTab(initialTransferInput ? 'receive' : initialTab);
    setRestoreSuccess(null);
    setReceiveError(null);
    setPendingImport(null);

    if (initialTransferInput) {
      setReceiveInput(initialTransferInput);
      void parseAndPreview(initialTransferInput);
    }

    let cancelled = false;
    const generate = async () => {
      if (!transferCode) setIsGenerating(true);
      try {
        const res = await createCompactTransferCode();
        if (cancelled) return;
        const limit = res.code.startsWith('LEAPEST2:') ? MAX_QR_ALPHA_CHARS : MAX_QR_BYTE_CHARS;
        setTransferCode(res.code);
        setSummary(res.summary);
        setQrTooLarge(res.code.length > limit);
      } finally {
        if (!cancelled) setIsGenerating(false);
      }
    };
    void generate();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, initialTab, initialTransferInput, parseAndPreview, stopCamera]);

  // Draw QR canvas fast using QRCode.create (fixed mask skips 8-pass penalty search) + row-run fillRect
  useEffect(() => {
    if (!isOpen || activeTab !== 'send' || !transferCode || qrTooLarge) return;
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    try {
      const qr = QRCode.create(transferCode, {
        errorCorrectionLevel: 'L',
        maskPattern: 2,
      });
      const modules = qr.modules;
      const size = modules.size;
      const data = modules.data;
      const quiet = 2;
      const totalMods = size + quiet * 2;
      const scale = Math.max(1, Math.floor(236 / totalMods));
      const pxSize = totalMods * scale;

      canvas.width = pxSize;
      canvas.height = pxSize;
      canvas.style.width = '224px';
      canvas.style.height = '224px';
      canvas.style.imageRendering = 'pixelated';

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, pxSize, pxSize);
      ctx.fillStyle = '#1D1230';

      for (let r = 0; r < size; r++) {
        const rowOffset = r * size;
        const py = (r + quiet) * scale;
        let c = 0;
        while (c < size) {
          if (data[rowOffset + c]) {
            const start = c;
            while (c < size && data[rowOffset + c]) c++;
            ctx.fillRect((start + quiet) * scale, py, (c - start) * scale, scale);
          } else {
            c++;
          }
        }
      }
    } catch (err) {
      console.warn('QR render error:', err);
      setQrTooLarge(true);
    }
  }, [isOpen, activeTab, transferCode, qrTooLarge]);

  const startCameraScanner = async () => {
    setCameraError(null);
    setReceiveError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('このブラウザではカメラ読み取りが利用できません。下の「画像から読み取る」またはコード貼り付けをご利用ください。');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraActive(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });

      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = scanCanvasRef.current;
        if (!video || !canvas || !streamRef.current) return;

        if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'attemptBoth',
            });
            if (decoded && decoded.data) {
              stopCamera();
              setReceiveInput(decoded.data);
              void parseAndPreview(decoded.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setCameraError('カメラへのアクセスが許可されませんでした。QR画像ファイルまたは引き継ぎコードをご利用ください。');
      stopCamera();
    }
  };

  const handleDecodeQrImage = async (file: File) => {
    setReceiveError(null);
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = url;
      });

      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (decoded && decoded.data) {
        setReceiveInput(decoded.data);
        await parseAndPreview(decoded.data);
      } else {
        setReceiveError('画像からQRコードを検出できませんでした。コードが大きく写った画像をお試しください。');
      }
    } catch {
      setReceiveError('QR画像の読み込みに失敗しました。');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleCopyCode = async () => {
    if (!transferCode) return;
    try {
      await navigator.clipboard.writeText(transferCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {}
  };

  const handleConfirmApply = (mode: 'replace' | 'merge') => {
    if (!pendingImport) return;
    const res = applyBackupPayload(pendingImport.payload, mode);
    setRestoreSuccess(
      `${res.count}項目の学習データを${mode === 'merge' ? '統合' : '復元'}しました。画面を更新します...`
    );
    setTimeout(() => {
      window.location.reload();
    }, 900);
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-2.5 sm:p-4 bg-[#241738]/65 dark:bg-black/80 backdrop-blur-md animate-backdrop-fade"
      role="dialog"
      aria-modal="true"
      aria-label="QR・コードで学習データを引き継ぐ"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] bg-[#FAF7FF] dark:bg-[#161024] border border-purple-200 dark:border-purple-800/60 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-modal-enter"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-purple-200/80 dark:border-purple-900/50 bg-purple-50/75 dark:bg-[#23193A]/75">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#241738] dark:text-white">
                端末間のデータ引き継ぎ（ログイン不要）
              </h2>
              <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75">
                スマホ・iPad・PC間で必要な時だけQRコードや引き継ぎコードで同期できます
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer"
            aria-label="閉じる"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="shrink-0 px-4 sm:px-6 pt-3.5 pb-1">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-purple-100/80 dark:bg-[#211738] border border-purple-200/70 dark:border-purple-800/50">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setActiveTab('send');
              }}
              className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'send'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-[#4B386B] dark:text-purple-200 hover:bg-white/60 dark:hover:bg-[#2A1D45]'
              }`}
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>この端末から送る</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('receive')}
              className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'receive'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-[#4B386B] dark:text-purple-200 hover:bg-white/60 dark:hover:bg-[#2A1D45]'
              }`}
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>他の端末から受け取る</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
          {activeTab === 'send' ? (
            <>
              {/* Current stats summary */}
              {summary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="rounded-xl bg-white dark:bg-[#1E1533] border border-purple-200/80 dark:border-purple-800/50 p-2.5">
                    <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300">暗記済み単語</div>
                    <div className="text-base font-black font-mono text-emerald-700 dark:text-emerald-400">
                      {summary.masteredCount}語
                    </div>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-[#1E1533] border border-purple-200/80 dark:border-purple-800/50 p-2.5">
                    <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300">論表例文</div>
                    <div className="text-base font-black font-mono text-purple-700 dark:text-purple-300">
                      {summary.grammarMasteredCount}文
                    </div>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-[#1E1533] border border-purple-200/80 dark:border-purple-800/50 p-2.5">
                    <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300">マイリスト</div>
                    <div className="text-base font-black font-mono text-[#241738] dark:text-white">
                      {summary.customListCount}件
                    </div>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-[#1E1533] border border-purple-200/80 dark:border-purple-800/50 p-2.5">
                    <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300">累計XP</div>
                    <div className="text-base font-black font-mono text-[#8C6D32] dark:text-[#E4C988]">
                      {summary.xp.toLocaleString()}
                    </div>
                  </div>
                </div>
              )}

              {/* QR Display Card */}
              <div className="rounded-2xl border border-purple-200/90 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5">
                <div className="shrink-0 flex flex-col items-center justify-center">
                  {isGenerating ? (
                    <div className="w-56 h-56 rounded-2xl bg-purple-50 dark:bg-[#161024] border border-purple-200 dark:border-purple-800 flex items-center justify-center text-xs font-bold text-purple-700 dark:text-purple-300">
                      <RefreshCw className="w-5 h-5 animate-spin mr-2" />
                      生成中...
                    </div>
                  ) : qrTooLarge ? (
                    <div className="w-56 h-56 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 p-4 flex flex-col items-center justify-center text-center gap-2">
                      <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                      <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        記録量が大きいため、右の「引き継ぎコードコピー」またはJSONファイル保存をご利用ください。
                      </div>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-2xl bg-white border-2 border-purple-200 shadow-sm">
                      <canvas ref={qrCanvasRef} className="block" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 w-full space-y-3">
                  <div>
                    <div className="text-xs font-extrabold text-[#241738] dark:text-white">
                      1. カメラまたは引き継ぎコードで読み取り
                    </div>
                    <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 mt-1 leading-relaxed">
                      受け取る側の端末で Leapest を開き、「受け取る」タブのカメラやコード入力からこのデータを読み込みます。
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300">
                      <span>引き継ぎコード（圧縮済み）</span>
                      <span className="font-mono tabular-nums">{transferCode.length}文字</span>
                    </div>
                    <div className="flex items-stretch gap-2">
                      <input
                        type="text"
                        readOnly
                        value={transferCode}
                        onFocus={e => e.currentTarget.select()}
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-purple-50 dark:bg-[#140E22] border border-purple-200 dark:border-purple-800 text-[11px] font-mono text-[#241738] dark:text-purple-100 outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
                      >
                        {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{copied ? 'コピー済み' : 'コピー'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-purple-100 dark:border-purple-900/50 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#6D5B8A] dark:text-purple-300/75">
                      AirDropやLINEで送る場合はファイル保存が確実です
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadBackupFile()}
                      className="px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-[#251B3D] hover:bg-purple-100 dark:hover:bg-purple-900/50 text-xs font-bold text-purple-800 dark:text-purple-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>JSONファイル保存</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Receive Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => (isCameraActive ? stopCamera() : void startCameraScanner())}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 border transition cursor-pointer whitespace-nowrap ${
                    isCameraActive
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-purple-600 hover:bg-purple-500 text-white border-purple-600'
                  }`}
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>{isCameraActive ? 'カメラを停止' : 'カメラでQR読取'}</span>
                </button>

                <label className="py-2.5 px-3 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1E1533] hover:border-purple-500 text-xs font-extrabold text-purple-800 dark:text-purple-100 flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap">
                  <ImageIcon className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>QR画像から読取</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) void handleDecodeQrImage(file);
                      e.target.value = '';
                    }}
                  />
                </label>

                <label className="py-2.5 px-3 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1E1533] hover:border-purple-500 text-xs font-extrabold text-purple-800 dark:text-purple-100 flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap">
                  <FileUp className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>JSONファイル読込</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async e => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const txt = await file.text();
                      setReceiveInput(txt);
                      await parseAndPreview(txt);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {cameraError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs font-bold text-amber-800 dark:text-amber-200">
                  {cameraError}
                </div>
              )}

              {isCameraActive && (
                <div className="rounded-2xl overflow-hidden border-2 border-purple-500 bg-black relative">
                  <video ref={videoRef} playsInline muted className="w-full max-h-64 object-cover" />
                  <canvas ref={scanCanvasRef} className="hidden" />
                  <div className="absolute bottom-2 inset-x-0 flex justify-center pointer-events-none">
                    <span className="px-3 py-1 rounded-lg bg-black/75 text-white text-[11px] font-bold">
                      相手の端末に表示したQRコードを枠内に映してください
                    </span>
                  </div>
                </div>
              )}

              {/* Paste Transfer Code */}
              <div className="rounded-2xl border border-purple-200/90 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-[#241738] dark:text-white">
                    引き継ぎコード（LEAPEST2:...）またはJSONを貼り付け
                  </label>
                  <button
                    type="button"
                    onClick={() => void parseAndPreview(receiveInput)}
                    disabled={!receiveInput.trim()}
                    className="px-3 py-1.5 rounded-lg bg-purple-600 disabled:opacity-45 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer transition whitespace-nowrap"
                  >
                    内容を確認する
                  </button>
                </div>
                <textarea
                  value={receiveInput}
                  onChange={e => setReceiveInput(e.target.value)}
                  rows={3}
                  placeholder="ここにコピーした引き継ぎコードを貼り付けて「内容を確認する」を押してください"
                  className="w-full px-3 py-2 rounded-xl bg-purple-50 dark:bg-[#140E22] border border-purple-200 dark:border-purple-800 text-xs font-mono text-[#241738] dark:text-purple-100 outline-none focus:border-purple-500"
                />
              </div>

              {receiveError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{receiveError}</span>
                </div>
              )}

              {restoreSuccess && (
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{restoreSuccess}</span>
                </div>
              )}

              {/* Decoded Preview & Apply Options */}
              {pendingImport && !restoreSuccess && (
                <div className="rounded-2xl border-2 border-emerald-400 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>引き継ぎデータの読み取りに成功しました</span>
                    </div>
                    {pendingImport.summary.exportedAt && (
                      <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                        {new Date(pendingImport.summary.exportedAt).toLocaleString('ja-JP')}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    <div className="rounded-xl bg-white dark:bg-[#161024] p-2 border border-emerald-200 dark:border-emerald-800/60">
                      <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300">暗記済み単語</div>
                      <div className="text-sm font-black font-mono text-emerald-700 dark:text-emerald-400">
                        {pendingImport.summary.masteredCount}語
                      </div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-[#161024] p-2 border border-emerald-200 dark:border-emerald-800/60">
                      <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300">論表例文</div>
                      <div className="text-sm font-black font-mono text-purple-700 dark:text-purple-300">
                        {pendingImport.summary.grammarMasteredCount}文
                      </div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-[#161024] p-2 border border-emerald-200 dark:border-emerald-800/60">
                      <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300">マイリスト</div>
                      <div className="text-sm font-black font-mono text-[#241738] dark:text-white">
                        {pendingImport.summary.customListCount}件
                      </div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-[#161024] p-2 border border-emerald-200 dark:border-emerald-800/60">
                      <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300">累計XP</div>
                      <div className="text-sm font-black font-mono text-[#8C6D32] dark:text-[#E4C988]">
                        {pendingImport.summary.xp.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleConfirmApply('merge')}
                      className="px-3.5 py-2 rounded-xl border border-emerald-600 dark:border-emerald-500 bg-white dark:bg-[#161024] text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>この端末の記録と統合する</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmApply('replace')}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer transition whitespace-nowrap"
                    >
                      上書きして復元する
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
