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
  app.use(express.json({ limit: '12mb' }));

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
      const rawInkOnly =
        typeof req.body?.inkOnlyBase64 === 'string' ? req.body.inkOnlyBase64.trim() : '';
      const rawRowImages: string[] = Array.isArray(req.body?.rowImagesBase64)
        ? req.body.rowImagesBase64
            .slice(0, 4)
            .filter((item: unknown): item is string => typeof item === 'string')
            .map((s: string) => s.trim())
            .filter((s: string) => s.length > 0 && s.length <= MAX_BASE64_LENGTH)
        : [];
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'image/png';
      const mode = req.body?.mode === 'single_char' ? 'single_char' : 'text';
      const allowPunctuation = req.body?.allowPunctuation !== false;
      const useDictionary = req.body?.useDictionary !== false;
      const rulingHint =
        typeof req.body?.rulingHint === 'string' ? req.body.rulingHint.trim().slice(0, 280) : '';
      const requestedThinking = req.body?.thinkingLevel;
      const safeThinkingLevel: 'minimal' | 'medium' | 'high' =
        requestedThinking === 'medium' || requestedThinking === 'high' ? requestedThinking : 'minimal';

      if (!rawBase64 || rawBase64.length > MAX_BASE64_LENGTH) {
        res.status(400).json({ error: '有効な手書き画像データがありません。' });
        return;
      }
      if (rawInkOnly && rawInkOnly.length > MAX_BASE64_LENGTH) {
        res.status(400).json({ error: '補助画像サイズが大きすぎます。' });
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
              'The image shows exactly ONE handwritten English alphabet letter (a-z or A-Z) written on standard 4-line English notebook ruling.',
              'If a second image is attached, it is the ink-only view (ruling lines removed) of the EXACT same letter so you can inspect faint strokes, dots, and crossbars clearly.',
              'The 4 horizontal lines are: 1st gray solid = ascender top line, 2nd blue dashed = x-height midline, 3rd red/pink solid = baseline, 4th gray dashed = descender bottom line.',
              'Strictly use the letter position relative to all 4 lines to decide uppercase vs lowercase and confusable letters:',
              'uppercase (A-Z) and lowercase ascenders (b,d,f,h,k,l,t) span Line 1 to Line 3;',
              'x-height lowercase (a,c,e,m,n,o,r,s,u,v,w,x,z) sit between Line 2 and Line 3;',
              'descender lowercase (g,j,p,q,y) drop below Line 3 toward Line 4.',
              'Be especially accurate on c/C, k/K, o/O, p/P, s/S, u/U, v/V, w/W, x/X, z/Z, a/o, b/d, p/q, i/l/I.',
              'Return the single most likely character in `text`, confidence (0..1), and up to 3 alternative candidates.',
            ].join(' ')
          : [
              'You are a high-precision English handwriting OCR engine.',
              'The first image shows handwritten English word(s), idiom(s), or sentence(s) written on standard 4-line English notebook ruling.',
              'Additional attached images may include (a) an ink-only view (ruling lines removed) for cleaner stroke contours, and (b) zoomed single-row crops for multi-line handwriting.',
              'The 4 horizontal lines are: 1st gray solid = top/ascender line, 2nd blue dashed = x-height midline, 3rd red/pink solid = baseline, 4th gray dashed = descender bottom line.',
              'Scan the full image and all strokes carefully across the 4 lines to distinguish uppercase vs lowercase (c/C, o/O, p/P, s/S, v/V, w/W, x/X, z/Z) and descenders (g,j,p,q,y).',
              !allowPunctuation
                ? "CRITICAL: This is an English vocabulary word (letters a-z / A-Z only). NEVER read punctuation symbols such as apostrophes (') or hyphens (-); any small upper dot or horizontal bar is part of a letter such as i, j, t, f, or T."
                : '',
              useDictionary
                ? 'Use English spelling and dictionary context gently to disambiguate messy or ambiguous handwritten letters (such as a/o, n/m, rn/m, cl/d, e/c, i/l), while remaining faithful to the visual strokes and 4-line case.'
                : 'CRITICAL: Transcribe ONLY the exact characters literally drawn in the image. NEVER replace, guess, or autocorrect what was written into an existing English dictionary word or vocabulary entry, even if it looks misspelled or nonsensical.',
              'Return the best transcription in `text`, confidence (0..1), and up to 3 plausible alternatives.',
            ]
              .filter(Boolean)
              .join(' ');

      const viewLabels: string[] = ['Image 1: 4-line ruled view'];
      const inputItems: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [
        {
          type: 'image',
          mime_type: mimeType,
          data: rawBase64,
        },
      ];

      if (rawInkOnly) {
        viewLabels.push(`Image ${inputItems.length + 1}: ink-only view (no ruling lines)`);
        inputItems.push({
          type: 'image',
          mime_type: mimeType,
          data: rawInkOnly,
        });
      }

      if (rawRowImages.length > 0) {
        rawRowImages.forEach((rowB64, idx) => {
          viewLabels.push(`Image ${inputItems.length + 1}: zoomed crop of row ${idx + 1}`);
          inputItems.push({
            type: 'image',
            mime_type: mimeType,
            data: rowB64,
          });
        });
      }

      const viewDesc = viewLabels.length > 1 ? ` Attached views: ${viewLabels.join('; ')}.` : '';
      const promptText =
        mode === 'single_char'
          ? `Identify the single handwritten English letter using the 4 ruling lines and all attached views.${viewDesc}${rulingHint ? ` Additional measured geometry: ${rulingHint}` : ''}`
          : useDictionary
          ? `Visually scan all attached views across the 4 ruling lines and transcribe the handwritten English text, using English dictionary context gently to resolve ambiguous letters while respecting the actual drawn strokes.${viewDesc}${!allowPunctuation ? " Do NOT output punctuation like ' or - (upper dots belong to i/j and crossbars belong to t/f/T)." : ''}${rulingHint ? ` Measured scan: ${rulingHint}` : ''}`
          : `Visually scan all attached views across the 4 ruling lines and transcribe the exact letters literally drawn without replacing with any dictionary word.${viewDesc}${!allowPunctuation ? " Do NOT output punctuation like ' or - (upper dots belong to i/j and crossbars belong to t/f/T)." : ''}${rulingHint ? ` Measured scan: ${rulingHint}` : ''}`;

      inputItems.push({
        type: 'text',
        text: promptText,
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        generation_config: { thinking_level: safeThinkingLevel },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: OCR_RESPONSE_SCHEMA,
        },
        input: inputItems,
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
        thinkingLevelUsed: safeThinkingLevel,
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Leapest server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
