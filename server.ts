import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BASE64_LENGTH = 6 * 1024 * 1024; // ~4.5 MB decoded image cap

let cachedAi: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

const OCR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    text: {
      type: 'string',
      description: 'The exact English handwritten character, word, phrase, or sentence read from the image.',
    },
    confidence: {
      type: 'number',
      description: 'Estimated confidence score from 0.0 to 1.0.',
    },
    candidates: {
      type: 'array',
      description: 'Up to 3 plausible alternative readings sorted by likelihood.',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          score: { type: 'number' },
        },
        required: ['text', 'score'],
      },
    },
    notes: {
      type: 'string',
      description: 'Very brief Japanese note on ambiguity or case distinction if any (max 40 chars).',
    },
  },
  required: ['text', 'confidence', 'candidates'],
} as const;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.post('/api/ocr-handwriting', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI-OCR用のAPIキーが未設定です。Settings > Secrets で確認してください。',
        });
        return;
      }

      const rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'image/png';
      const mode = req.body?.mode === 'single_char' ? 'single_char' : 'text';

      if (!rawBase64 || rawBase64.length > MAX_BASE64_LENGTH) {
        res.status(400).json({ error: '有効な手書き画像データがありません。' });
        return;
      }
      if (!ALLOWED_MIME.has(mimeType)) {
        res.status(400).json({ error: '未対応の画像形式です。' });
        return;
      }

      const systemInstruction =
        mode === 'single_char'
          ? [
              'You are a high-precision English handwriting OCR engine.',
              'The image shows exactly ONE handwritten English alphabet letter (a-z or A-Z) on a white background.',
              'Very light dashed horizontal lines (if present) indicate x-height midline (upper) and baseline (lower) to help distinguish uppercase vs lowercase (e.g., c/C, s/S, o/O, v/V, w/W, z/Z, p/P, k/K).',
              'Return the single most likely character in `text`, confidence (0..1), and up to 3 alternative candidates.',
              'Never invent extra characters. Be careful with confusable pairs (a/o, b/d, p/q, i/l/I, n/h, u/v, e/c).',
            ].join(' ')
          : [
              'You are a high-precision English handwriting OCR engine.',
              'The image shows handwritten English word(s), idiom(s), or sentence(s) on a white background.',
              'Very light dashed horizontal lines (if present) indicate x-height midline and baseline.',
              'Transcribe the exact letters written—do NOT auto-correct spelling mistakes the learner actually made, because this is used for vocabulary study feedback.',
              'Return exact reading in `text`, confidence (0..1), and up to 3 plausible alternative readings.',
            ].join(' ');

      const promptText =
        mode === 'single_char'
          ? 'Identify the single handwritten English letter in this image.'
          : 'Transcribe the exact handwritten English text in this image without autocorrecting spelling.';

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: OCR_RESPONSE_SCHEMA,
        },
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: rawBase64,
          },
          {
            type: 'text',
            text: promptText,
          },
        ],
      });

      const rawJson = (interaction.output_text || '').trim();
      if (!rawJson) {
        res.status(502).json({ error: 'AI-OCRから応答を取得できませんでした。' });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json({
        text: String(parsed?.text ?? '').trim(),
        confidence: Math.max(0, Math.min(1, Number(parsed?.confidence) || 0)),
        candidates: Array.isArray(parsed?.candidates)
          ? parsed.candidates.slice(0, 3).map((c: { text?: string; score?: number }) => ({
              text: String(c?.text ?? '').trim(),
              score: Math.max(0, Math.min(1, Number(c?.score) || 0)),
            }))
          : [],
        notes: typeof parsed?.notes === 'string' ? parsed.notes.slice(0, 80) : undefined,
      });
    } catch (err) {
      console.error('AI-OCR error:', err);
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const msg =
        status === 429
          ? 'AI-OCRのリクエスト上限に達しました。少し待ってからお試しください。'
          : status === 403 || status === 401
          ? 'AI-OCRの認証に失敗しました。Settings > Secrets のAPIキーを確認してください。'
          : err instanceof Error
          ? err.message
          : 'AI-OCR判定中にエラーが発生しました。';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Leapest server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
