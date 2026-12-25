import { pipeline, env, RawImage } from '@huggingface/transformers';
import { HW_MODEL_META, HwModelTier } from './handwritingTypes';

env.allowLocalModels = false;
env.useBrowserCache = true;

type LoadProgressPayload = {
  type: 'progress';
  tier: HwModelTier;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  phaseLabel: string;
};

type ReadyPayload = {
  type: 'ready';
  tier: HwModelTier;
  device: 'webgpu' | 'wasm';
};

type ErrorPayload = {
  type: 'error';
  requestId?: number;
  tier?: HwModelTier;
  message: string;
};

type RecognizeResultPayload = {
  type: 'recognize_result';
  requestId: number;
  tier: HwModelTier;
  device: 'webgpu' | 'wasm';
  texts: string[];
};

type WorkerOutMessage =
  | LoadProgressPayload
  | ReadyPayload
  | ErrorPayload
  | RecognizeResultPayload;

type WorkerInMessage =
  | { type: 'load'; tier: HwModelTier }
  | { type: 'recognize'; requestId: number; tier: HwModelTier; imageDataUrls: string[] }
  | { type: 'dispose' };

const post = (msg: WorkerOutMessage) => {
  self.postMessage(msg);
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let activePipeline: any = null;
let activeTier: HwModelTier | null = null;
let activeDevice: 'webgpu' | 'wasm' = 'wasm';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let loadingPromise: Promise<any> | null = null;

async function detectWebGpu(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav?.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function createTrocrPipeline(tier: HwModelTier) {
  const meta = HW_MODEL_META[tier];
  const fileProgress = new Map<string, { loaded: number; total: number }>();

  const emitProgress = (label: string) => {
    let loaded = 0;
    let total = 0;
    for (const v of fileProgress.values()) {
      loaded += v.loaded;
      total += v.total;
    }
    const denom = total > 0 ? total : meta.approxMb * 1024 * 1024;
    const pct = Math.max(0, Math.min(99, Math.round((loaded / Math.max(1, denom)) * 100)));
    post({
      type: 'progress',
      tier,
      progress: pct,
      loadedBytes: loaded,
      totalBytes: denom,
      phaseLabel: label,
    });
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const progressCallback = (info: any) => {
    if (!info || typeof info !== 'object') return;
    if (info.status === 'progress' && info.file) {
      fileProgress.set(String(info.file), {
        loaded: Number(info.loaded) || 0,
        total: Number(info.total) || 0,
      });
      emitProgress('モデルを取得中...');
    } else if (info.status === 'done' && info.file) {
      const prev = fileProgress.get(String(info.file));
      if (prev && prev.total > 0) {
        fileProgress.set(String(info.file), { loaded: prev.total, total: prev.total });
      }
      emitProgress('モデルを準備中...');
    } else if (info.status === 'ready') {
      post({
        type: 'progress',
        tier,
        progress: 99,
        loadedBytes: meta.approxMb * 1024 * 1024,
        totalBytes: meta.approxMb * 1024 * 1024,
        phaseLabel: '推論エンジンを初期化中...',
      });
    }
  };

  const canUseWebGpu = await detectWebGpu();
  const candidates: Array<{ device: 'webgpu' | 'wasm'; dtype?: 'q8' | 'fp32' }> = canUseWebGpu
    ? [
        { device: 'webgpu', dtype: 'q8' },
        { device: 'webgpu' },
        { device: 'wasm', dtype: 'q8' },
        { device: 'wasm' },
      ]
    : [
        { device: 'wasm', dtype: 'q8' },
        { device: 'wasm' },
      ];

  let lastErr: unknown = null;
  for (const cfg of candidates) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const opts: Record<string, any> = {
        device: cfg.device,
        progress_callback: progressCallback,
      };
      if (cfg.dtype) opts.dtype = cfg.dtype;
      const pipe = await pipeline('image-to-text', meta.modelId, opts);
      activePipeline = pipe;
      activeTier = tier;
      activeDevice = cfg.device;
      post({ type: 'ready', tier, device: cfg.device });
      return pipe;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('TrOCRモデルの読み込みに失敗しました');
}

async function ensureLoaded(tier: HwModelTier) {
  if (activePipeline && activeTier === tier) return activePipeline;
  if (loadingPromise && activeTier === tier) return loadingPromise;

  if (activePipeline && activeTier !== tier) {
    try {
      if (typeof activePipeline.dispose === 'function') {
        await activePipeline.dispose();
      }
    } catch {
      // Ignore dispose errors
    }
    activePipeline = null;
  }

  activeTier = tier;
  loadingPromise = createTrocrPipeline(tier).finally(() => {
    loadingPromise = null;
  });
  return loadingPromise;
}

self.addEventListener('message', async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'dispose') {
    try {
      if (activePipeline && typeof activePipeline.dispose === 'function') {
        await activePipeline.dispose();
      }
    } catch {
      // Ignore dispose errors
    }
    activePipeline = null;
    activeTier = null;
    return;
  }

  if (msg.type === 'load') {
    try {
      await ensureLoaded(msg.tier);
    } catch (err) {
      activeTier = null;
      post({
        type: 'error',
        tier: msg.tier,
        message: err instanceof Error ? err.message : 'モデルの読み込みに失敗しました',
      });
    }
    return;
  }

  if (msg.type === 'recognize') {
    try {
      const pipe = await ensureLoaded(msg.tier);
      const texts: string[] = [];
      for (const dataUrl of msg.imageDataUrls) {
        const rawImage = await RawImage.fromURL(dataUrl);
        const out = await pipe(rawImage, { max_new_tokens: 48 });
        const generated = Array.isArray(out) && out[0]?.generated_text ? String(out[0].generated_text) : '';
        texts.push(generated.trim());
      }
      post({
        type: 'recognize_result',
        requestId: msg.requestId,
        tier: msg.tier,
        device: activeDevice,
        texts,
      });
    } catch (err) {
      post({
        type: 'error',
        requestId: msg.requestId,
        tier: msg.tier,
        message: err instanceof Error ? err.message : '推論中にエラーが発生しました',
      });
    }
  }
});
