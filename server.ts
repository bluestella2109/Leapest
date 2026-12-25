import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_LENGTH = 2_000_000;
const BASE64_PATTERN = /^[A-Za-z0-9+/=\s]+$/;

const HANDWRITING_RECOGNITION_SCHEMA = {
  type: 'object',
  properties: {
    recognizedWord: {
      type: 'string',
      description:
        'Exact literal letters visibly written (no aggressive spellcheck or dictionary autocorrection), or empty string.',
    },
    confidence: {
      type: 'number',
      description: '0 to 1 visual legibility confidence.',
    },
    candidates: {
      type: 'array',
      description: 'Up to 3 distinct alternative readings or closer dictionary words.',
      items: { type: 'string' },
    },
  },
  required: ['recognizedWord', 'confidence', 'candidates'],
};

const HANDWRITING_SYSTEM_INSTRUCTION =
  'Literal English handwriting OCR. Transcribe the exact letters visibly written in dark ink on white. ' +
  'Do NOT aggressively autocorrect misspellings or force-fit dictionary words; preserve what is actually written. ' +
  'Use only weak dictionary context when a stroke is genuinely ambiguous. ' +
  'Output JSON only: recognizedWord (literal reading, lowercase unless clearly capitalized; "" if illegible), ' +
  'confidence (0..1), candidates (max 3 distinct alternatives).';

let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return geminiClient;
}

// Pre-initialize SDK instance at boot when key is already available
getGeminiClient();

function normalizeRecognitionResult(raw: unknown): {
  recognizedWord: string;
  confidence: number;
  candidates: string[];
} {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const recognizedWord = typeof obj.recognizedWord === 'string' ? obj.recognizedWord.trim() : '';

  let confidence = typeof obj.confidence === 'number' && Number.isFinite(obj.confidence) ? obj.confidence : 0;
  if (confidence > 1 && confidence <= 100) {
    confidence = confidence / 100;
  }
  confidence = Math.max(0, Math.min(1, Math.round(confidence * 100) / 100));

  const seen = new Set<string>();
  if (recognizedWord) seen.add(recognizedWord.toLowerCase());
  const candidates: string[] = [];
  if (Array.isArray(obj.candidates)) {
    for (const item of obj.candidates) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      candidates.push(trimmed);
      if (candidates.length >= 3) break;
    }
  }

  return { recognizedWord, confidence, candidates };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/handwriting/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, configured: Boolean(process.env.GEMINI_API_KEY?.trim()) });
  });

  app.post('/api/handwriting/recognize', async (req, res) => {
    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini APIキーが設定されていません。Settings > Secrets で確認してください。',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const cleanBase64 = rawImage.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const mimeTypeRaw = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'image/jpeg';
    const mimeType = ALLOWED_IMAGE_MIME_TYPES.has(mimeTypeRaw) ? mimeTypeRaw : 'image/jpeg';

    if (!cleanBase64 || cleanBase64.length > MAX_IMAGE_BASE64_LENGTH || !BASE64_PATTERN.test(cleanBase64)) {
      res.status(400).json({
        error: '有効な手書き画像データではありません。',
      });
      return;
    }

    // Validate optional compact personal few-shot handwriting examples (max 3, <= 120KB base64 each)
    const inputBlocks: Array<
      | { type: 'image'; mime_type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }
      | { type: 'text'; text: string }
    > = [];

    if (Array.isArray(body.examples)) {
      const safeExamples = body.examples.slice(0, 3);
      for (const ex of safeExamples) {
        if (!ex || typeof ex !== 'object') continue;
        const exObj = ex as Record<string, unknown>;
        const label = typeof exObj.label === 'string' ? exObj.label.trim().slice(0, 64) : '';
        const rawExImg = typeof exObj.imageBase64 === 'string' ? exObj.imageBase64.trim() : '';
        const cleanExImg = rawExImg.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
        const exMimeRaw =
          typeof exObj.mimeType === 'string' ? exObj.mimeType.trim().toLowerCase() : 'image/jpeg';
        const exMime = ALLOWED_IMAGE_MIME_TYPES.has(exMimeRaw) ? exMimeRaw : 'image/jpeg';
        if (!label || !cleanExImg || cleanExImg.length > 140_000 || !BASE64_PATTERN.test(cleanExImg)) {
          continue;
        }
        inputBlocks.push({
          type: 'image',
          mime_type: exMime as 'image/jpeg' | 'image/png' | 'image/webp',
          data: cleanExImg,
        });
        inputBlocks.push({
          type: 'text',
          text: `Ref:"${label}"`,
        });
      }
    }

    let quirksHint = '';
    if (Array.isArray(body.corrections)) {
      const hints: string[] = [];
      for (const item of body.corrections.slice(0, 10)) {
        if (!item || typeof item !== 'object') continue;
        const cObj = item as Record<string, unknown>;
        const from = typeof cObj.from === 'string' ? cObj.from.trim().slice(0, 64) : '';
        const to = typeof cObj.to === 'string' ? cObj.to.trim().slice(0, 64) : '';
        if (from && to && from.toLowerCase() !== to.toLowerCase()) {
          hints.push(`"${from}"->"${to}"`);
        }
      }
      if (hints.length > 0) {
        quirksHint = ` User quirks:${hints.join(',')}.`;
      }
    }

    inputBlocks.push({
      type: 'image',
      mime_type: mimeType as 'image/jpeg' | 'image/png' | 'image/webp',
      data: cleanBase64,
    });
    inputBlocks.push({
      type: 'text',
      text: `OCR JSON.${quirksHint}`,
    });

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: HANDWRITING_SYSTEM_INSTRUCTION,
        input: inputBlocks,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: HANDWRITING_RECOGNITION_SCHEMA,
        },
        store: false,
      });

      if (clientClosed || res.writableEnded) return;

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        res.status(502).json({
          error: '認識結果を取得できませんでした。もう一度お試しください。',
        });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(outputText);
      } catch {
        res.status(502).json({
          error: '認識結果の解析に失敗しました。もう一度お試しください。',
        });
        return;
      }

      res.json(normalizeRecognitionResult(parsed));
    } catch (err: unknown) {
      if (clientClosed || res.writableEnded) return;
      const errObj = err as { status?: number; code?: number; message?: string };
      const statusCode = Number(errObj?.status || errObj?.code || 500);
      const message = typeof errObj?.message === 'string' ? errObj.message : '認識処理でエラーが発生しました。';

      if (statusCode === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'APIの利用上限に達しました。しばらく待ってから再度お試しください。',
        });
        return;
      }
      if (
        statusCode === 401 ||
        statusCode === 403 ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('API_KEY_INVALID')
      ) {
        res.status(statusCode === 401 ? 401 : 403).json({
          error: 'Gemini APIキーが無効です。Settings > Secrets を確認してください。',
        });
        return;
      }
      console.error('Handwriting recognition error:', message);
      res.status(500).json({
        error: '文字認識に失敗しました。もう一度お試しください。',
      });
    }
  });

  if (!IS_PROD) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed?.code) {
          next();
          return;
        }
        const startMarker = 'const transport = normalizeModuleRunnerTransport(';
        const endMarker = 'let willUnload = false;';
        const sIdx = transformed.code.indexOf(startMarker);
        const eIdx = sIdx >= 0 ? transformed.code.indexOf(endMarker, sIdx) : -1;
        const safeCode =
          sIdx >= 0 && eIdx > sIdx
            ? `${transformed.code.slice(
                0,
                sIdx
              )}const transport = normalizeModuleRunnerTransport({\n  async connect() {},\n  async disconnect() {},\n  send() {},\n});\n${transformed.code.slice(eIdx)}`
            : transformed.code;
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(safeCode);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Leapest server listening on http://0.0.0.0:${PORT}`);
  });
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
