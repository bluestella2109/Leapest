import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import {
  db,
  auth,
  OperationType,
  handleFirestoreError,
  clearWorkspaceAccessToken,
} from '../firebase';
import {
  CompiledHandwritingModel,
  CompiledShapePrototype,
  OrderedNormStroke,
  setCustomHandwritingModel,
} from './handwritingRecognizer';
import {
  SampleSource,
  TrainingProgress,
  TrainingSample,
  loadAllTrainingSamples,
  loadCompiledModel,
  saveCompiledModel,
  saveTrainingSamplesBatch,
  compileAndActivateModel,
} from './handwritingTrainer';

export const DEFAULT_HANDWRITING_SHEET_TITLE = 'Leapest 手書きアルファベット学習データ';
export const HANDWRITING_CONFIG_COLLECTION = 'handwritingConfig';
export const HANDWRITING_CONFIG_DOC_ID = 'active';

export const HW_SHEET_TABS = {
  meta: 'Meta',
  samples: 'Samples',
  prototypes: 'ModelPrototypes',
  strokes: 'ModelStrokes',
} as const;

const LOCAL_CONFIG_CACHE_KEY = 'leapest_hw_sheet_config_v1';
const LOCAL_LAST_PULL_KEY = 'leapest_hw_sheet_last_pull_v1';
const LOCAL_AUTO_PULL_KEY = 'leapest_hw_sheet_auto_pull_v1';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3/files';
const MAX_CELL_CHARS = 48500; // Safe margin below Google Sheets 50,000-char cell limit
const SAMPLE_WRITE_CHUNK_ROWS = 300;
const PROTO_WRITE_CHUNK_ROWS = 200;

export interface HandwritingSheetConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  isPublicReadable: boolean;
  sampleCount: number;
  prototypeCount: number;
  strokeExemplarCount: number;
  syncRevision: number;
  lastSyncedAt: number;
  updatedBy?: string;
}

export interface SheetMetadataInfo {
  spreadsheetId: string;
  title: string;
  sheets: Array<{ sheetId: number; title: string; rowCount: number; columnCount: number }>;
}

export interface SheetRemoteMeta {
  version: number;
  updatedAt: number;
  updatedAtIso: string;
  sampleCount: number;
  manualCount: number;
  syntheticCount: number;
  importedCount: number;
  modelEnabled: boolean;
  modelLastTrainedAt: number;
  totalSamplesTrained: number;
  prototypeCount: number;
  strokeExemplarCount: number;
}

export interface PullSyncResult {
  updated: boolean;
  skippedReason?: string;
  spreadsheetId: string;
  remoteUpdatedAt: number;
  sampleCount: number;
  prototypeCount: number;
  strokeExemplarCount: number;
  model: CompiledHandwritingModel | null;
}

export class WorkspaceAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'WorkspaceAuthError';
    this.status = status;
  }
}

export function buildSpreadsheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`;
}

export function parseSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,128})/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9_-]{10,128}$/.test(trimmed)) return trimmed;
  return null;
}

export function getCachedHandwritingSheetConfig(): HandwritingSheetConfig | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LOCAL_CONFIG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HandwritingSheetConfig>;
    if (!parsed.spreadsheetId || typeof parsed.spreadsheetId !== 'string') return null;
    return {
      spreadsheetId: parsed.spreadsheetId,
      spreadsheetTitle: parsed.spreadsheetTitle || DEFAULT_HANDWRITING_SHEET_TITLE,
      isPublicReadable: Boolean(parsed.isPublicReadable),
      sampleCount: Number(parsed.sampleCount) || 0,
      prototypeCount: Number(parsed.prototypeCount) || 0,
      strokeExemplarCount: Number(parsed.strokeExemplarCount) || 0,
      syncRevision: Number(parsed.syncRevision) || 0,
      lastSyncedAt: Number(parsed.lastSyncedAt) || 0,
      updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : undefined,
    };
  } catch {
    return null;
  }
}

function setCachedHandwritingSheetConfig(config: HandwritingSheetConfig | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (config) {
      localStorage.setItem(LOCAL_CONFIG_CACHE_KEY, JSON.stringify(config));
    } else {
      localStorage.removeItem(LOCAL_CONFIG_CACHE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getLastPulledSheetTimestamp(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(LOCAL_LAST_PULL_KEY);
    return raw ? Number(raw) || 0 : 0;
  } catch {
    return 0;
  }
}

function setLastPulledSheetTimestamp(ts: number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LOCAL_LAST_PULL_KEY, String(ts));
  } catch {
    // Ignore storage errors
  }
}

export function isAutoPullFromSheetEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const raw = localStorage.getItem(LOCAL_AUTO_PULL_KEY);
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setAutoPullFromSheetEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LOCAL_AUTO_PULL_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

function encodeVec(vec: number[] | undefined): string {
  if (!vec || vec.length === 0) return '';
  const parts = new Array<string>(vec.length);
  for (let i = 0; i < vec.length; i++) {
    const v = vec[i];
    if (!Number.isFinite(v) || v === 0) {
      parts[i] = '0';
    } else {
      const r = Math.round(v * 1000) / 1000;
      parts[i] = r === 0 ? '0' : String(r);
    }
  }
  return parts.join(',');
}

function decodeVec(raw: string | undefined): number[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(n => Number(n) || 0);
    } catch {
      return [];
    }
  }
  return trimmed.split(',').map(token => {
    const n = Number(token);
    return Number.isFinite(n) ? n : 0;
  });
}

function roundStrokes(strokes: OrderedNormStroke[]): OrderedNormStroke[] {
  return strokes.map(s => ({
    isDot: Boolean(s.isDot),
    pts: (s.pts || []).map(pt => [
      Math.round(pt[0] * 1000) / 1000,
      Math.round(pt[1] * 1000) / 1000,
    ]),
  }));
}

function safeCell(value: string): string {
  if (value.length <= MAX_CELL_CHARS) return value;
  throw new Error(
    `セルの文字数がGoogle スプレッドシートの上限（50,000文字）を超えました（${value.length.toLocaleString()}文字）`
  );
}

function escapeSheetTitleForRange(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function googleApiFetch(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceAuthError(
      'Googleアカウントの認証期限が切れました。もう一度「Googleでログイン」してください。',
      401
    );
  }
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      const apiMsg = errBody?.error?.message;
      if (apiMsg) detail = `${apiMsg} (HTTP ${res.status})`;
    } catch {
      // Ignore parse error
    }
    throw new Error(`Google API エラー: ${detail}`);
  }
  return res;
}

/**
 * Fetches actual spreadsheet metadata & tab titles (never hardcodes "Sheet1").
 */
export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SheetMetadataInfo> {
  const fields = encodeURIComponent(
    'spreadsheetId,properties.title,sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))'
  );
  const res = await googleApiFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=${fields}`,
    accessToken
  );
  const data = await res.json();
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || DEFAULT_HANDWRITING_SHEET_TITLE,
    sheets: Array.isArray(data.sheets)
      ? data.sheets.map((s: any) => ({
          sheetId: Number(s.properties?.sheetId) || 0,
          title: String(s.properties?.title || ''),
          rowCount: Number(s.properties?.gridProperties?.rowCount) || 1000,
          columnCount: Number(s.properties?.gridProperties?.columnCount) || 26,
        }))
      : [],
  };
}

/**
 * Creates a brand-new dedicated Google Spreadsheet separate from Leap words,
 * pre-configured with Meta, Samples, ModelPrototypes, and ModelStrokes tabs.
 */
export async function createHandwritingSpreadsheet(
  accessToken: string,
  title = DEFAULT_HANDWRITING_SHEET_TITLE
): Promise<SheetMetadataInfo> {
  const trimmedTitle = title.trim().slice(0, 120) || DEFAULT_HANDWRITING_SHEET_TITLE;
  const body = {
    properties: {
      title: trimmedTitle,
      locale: 'ja_JP',
    },
    sheets: [
      {
        properties: {
          title: HW_SHEET_TABS.meta,
          index: 0,
          gridProperties: { rowCount: 40, columnCount: 4, frozenRowCount: 1 },
        },
      },
      {
        properties: {
          title: HW_SHEET_TABS.prototypes,
          index: 1,
          gridProperties: { rowCount: 800, columnCount: 12, frozenRowCount: 1 },
        },
      },
      {
        properties: {
          title: HW_SHEET_TABS.strokes,
          index: 2,
          gridProperties: { rowCount: 100, columnCount: 6, frozenRowCount: 1 },
        },
      },
      {
        properties: {
          title: HW_SHEET_TABS.samples,
          index: 3,
          gridProperties: { rowCount: 7500, columnCount: 14, frozenRowCount: 1 },
        },
      },
    ],
  };

  const res = await googleApiFetch(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const data = await res.json();

  const meta: SheetMetadataInfo = {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || trimmedTitle,
    sheets: Array.isArray(data.sheets)
      ? data.sheets.map((s: any) => ({
          sheetId: Number(s.properties?.sheetId) || 0,
          title: String(s.properties?.title || ''),
          rowCount: Number(s.properties?.gridProperties?.rowCount) || 1000,
          columnCount: Number(s.properties?.gridProperties?.columnCount) || 26,
        }))
      : [],
  };

  // Style header rows cleanly (non-fatal if formatting fails)
  try {
    const requests = meta.sheets.map(sh => ({
      repeatCell: {
        range: {
          sheetId: sh.sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.36, green: 0.24, blue: 0.65 },
            textFormat: {
              bold: true,
              foregroundColor: { red: 1, green: 1, blue: 1 },
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    }));
    await googleApiFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(meta.spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      }
    );
  } catch {
    // Header formatting is cosmetic
  }

  return meta;
}

/**
 * Ensures required tabs exist on an existing spreadsheet without assuming "Sheet1".
 */
async function ensureRequiredTabs(
  spreadsheetId: string,
  accessToken: string,
  requiredRows: { samples: number; prototypes: number; strokes: number }
): Promise<SheetMetadataInfo> {
  const meta = await fetchSpreadsheetMetadata(spreadsheetId, accessToken);
  const existingTitles = new Set(meta.sheets.map(s => s.title));
  const requests: any[] = [];

  const specs = [
    { title: HW_SHEET_TABS.meta, rows: 40, cols: 4 },
    { title: HW_SHEET_TABS.prototypes, rows: Math.max(800, requiredRows.prototypes + 100), cols: 12 },
    { title: HW_SHEET_TABS.strokes, rows: Math.max(100, requiredRows.strokes + 40), cols: 6 },
    { title: HW_SHEET_TABS.samples, rows: Math.max(1000, requiredRows.samples + 200), cols: 14 },
  ];

  for (const spec of specs) {
    if (!existingTitles.has(spec.title)) {
      requests.push({
        addSheet: {
          properties: {
            title: spec.title,
            gridProperties: {
              rowCount: spec.rows,
              columnCount: spec.cols,
              frozenRowCount: 1,
            },
          },
        },
      });
    } else {
      const found = meta.sheets.find(s => s.title === spec.title);
      if (found && (found.rowCount < spec.rows || found.columnCount < spec.cols)) {
        requests.push({
          updateSheetProperties: {
            properties: {
              sheetId: found.sheetId,
              gridProperties: {
                rowCount: Math.max(found.rowCount, spec.rows),
                columnCount: Math.max(found.columnCount, spec.cols),
              },
            },
            fields: 'gridProperties(rowCount,columnCount)',
          },
        });
      }
    }
  }

  if (requests.length > 0) {
    await googleApiFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      }
    );
    return fetchSpreadsheetMetadata(spreadsheetId, accessToken);
  }

  return meta;
}

/**
 * Checks whether the spreadsheet already has "anyone with link can view" permission.
 */
export async function checkSpreadsheetPublicReader(
  spreadsheetId: string,
  accessToken: string
): Promise<boolean> {
  try {
    const res = await googleApiFetch(
      `${DRIVE_API_BASE}/${encodeURIComponent(spreadsheetId)}/permissions?fields=permissions(id,type,role)`,
      accessToken
    );
    const data = await res.json();
    if (!Array.isArray(data.permissions)) return false;
    return data.permissions.some(
      (p: any) => p.type === 'anyone' && (p.role === 'reader' || p.role === 'commenter' || p.role === 'writer')
    );
  } catch (err) {
    if (err instanceof WorkspaceAuthError) throw err;
    return false;
  }
}

/**
 * Grants "anyone with the link can view" read-only permission via Drive API v3
 * so learners' devices can fetch the aggregated handwriting data without signing in.
 */
export async function setSpreadsheetPublicReader(
  spreadsheetId: string,
  accessToken: string
): Promise<void> {
  await googleApiFetch(
    `${DRIVE_API_BASE}/${encodeURIComponent(spreadsheetId)}/permissions`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );
}

/**
 * Writes the full handwriting dataset (Meta, ModelPrototypes, ModelStrokes, Samples)
 * into the dedicated Google Spreadsheet using chunked batch updates.
 */
export async function writeFullDatasetToSpreadsheet(params: {
  spreadsheetId: string;
  accessToken: string;
  samples: TrainingSample[];
  model: CompiledHandwritingModel | null;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<{
  title: string;
  updatedAt: number;
  sampleCount: number;
  prototypeCount: number;
  strokeExemplarCount: number;
}> {
  const { spreadsheetId, accessToken, samples, model, onProgress } = params;
  const now = Date.now();

  onProgress?.({ phase: 'スプレッドシートのシート構成を確認中...', current: 2, total: 100, percent: 2 });

  // Prepare rows first so we know exact dimensions
  let manualCount = 0;
  let syntheticCount = 0;
  let importedCount = 0;
  for (const s of samples) {
    if (s.source === 'manual') manualCount++;
    else if (s.source === 'synthetic') syntheticCount++;
    else importedCount++;
  }

  const protoRows: string[][] = [
    [
      'char',
      'protoIndex',
      'weight',
      'aspectRatio',
      'holes',
      'hasAscender',
      'hasDescender',
      'isLower',
      'aspectVec',
      'stretchVec',
      'hogVec',
    ],
  ];
  let prototypeCount = 0;
  if (model?.prototypesByChar) {
    const chars = Object.keys(model.prototypesByChar).sort();
    for (const ch of chars) {
      const list = model.prototypesByChar[ch] || [];
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        protoRows.push([
          ch,
          String(i),
          String(p.weight ?? 1),
          String(p.aspectRatio ?? 1),
          String(p.holes ?? 0),
          p.hasAscender ? '1' : '0',
          p.hasDescender ? '1' : '0',
          p.isLower ? '1' : '0',
          safeCell(encodeVec(p.aspectVec)),
          safeCell(encodeVec(p.stretchVec)),
          safeCell(encodeVec(p.hogVec)),
        ]);
        prototypeCount++;
      }
    }
  }

  const strokeRows: string[][] = [
    ['char', 'strokeCountStats', 'exemplarCount', 'exemplarsJson'],
  ];
  let strokeExemplarCount = 0;
  if (model) {
    const strokeChars = Array.from(
      new Set([
        ...Object.keys(model.strokeModelsByChar || {}),
        ...Object.keys(model.strokeCountStatsByChar || {}),
      ])
    ).sort();
    for (const ch of strokeChars) {
      const rawExemplars = model.strokeModelsByChar?.[ch] || [];
      const stats = model.strokeCountStatsByChar?.[ch] || {};
      const rounded = rawExemplars.map(ex => roundStrokes(ex));
      strokeExemplarCount += rounded.length;

      // Ensure cell stays safely below 50,000 characters
      let packed = JSON.stringify(rounded);
      while (packed.length > MAX_CELL_CHARS && rounded.length > 0) {
        rounded.pop();
        packed = JSON.stringify(rounded);
      }

      strokeRows.push([
        ch,
        JSON.stringify(stats),
        String(rounded.length),
        safeCell(packed),
      ]);
    }
  }

  const sampleRows: string[][] = [
    [
      'id',
      'label',
      'source',
      'createdAt',
      'aspectRatio',
      'holes',
      'strokeCount',
      'hasUpperDot',
      'hasCrossbar',
      'aspectVec',
      'stretchVec',
      'hogVec',
      'orderedStrokes',
    ],
  ];
  for (const s of samples) {
    const strokesStr =
      s.orderedStrokes && s.orderedStrokes.length > 0
        ? safeCell(JSON.stringify(roundStrokes(s.orderedStrokes)))
        : '';
    sampleRows.push([
      s.id,
      s.label,
      s.source,
      String(s.createdAt || now),
      String(s.aspectRatio ?? 1),
      String(s.holes ?? 0),
      s.strokeCount != null ? String(s.strokeCount) : '',
      s.hasUpperDot ? '1' : '0',
      s.hasCrossbar ? '1' : '0',
      safeCell(encodeVec(s.aspectVec)),
      safeCell(encodeVec(s.stretchVec)),
      safeCell(encodeVec(s.hogVec)),
      strokesStr,
    ]);
  }

  const meta = await ensureRequiredTabs(spreadsheetId, accessToken, {
    samples: sampleRows.length,
    prototypes: protoRows.length,
    strokes: strokeRows.length,
  });

  // Clear target tabs before writing clean snapshot
  onProgress?.({ phase: '既存シート内容をクリア中...', current: 8, total: 100, percent: 8 });
  await googleApiFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: [
          escapeSheetTitleForRange(HW_SHEET_TABS.meta),
          escapeSheetTitleForRange(HW_SHEET_TABS.prototypes),
          escapeSheetTitleForRange(HW_SHEET_TABS.strokes),
          escapeSheetTitleForRange(HW_SHEET_TABS.samples),
        ],
      }),
    }
  );

  // Helper to upload rows in chunks via values.update (RAW avoids formula mangling)
  const writeChunkedTab = async (
    tabName: string,
    rows: string[][],
    chunkSize: number,
    pctStart: number,
    pctEnd: number,
    label: string
  ) => {
    const total = Math.max(1, rows.length);
    for (let start = 0; start < rows.length; start += chunkSize) {
      const slice = rows.slice(start, start + chunkSize);
      const startRow = start + 1;
      const range = `${escapeSheetTitleForRange(tabName)}!A${startRow}`;
      await googleApiFetch(
        `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
        accessToken,
        {
          method: 'PUT',
          body: JSON.stringify({ majorDimension: 'ROWS', values: slice }),
        }
      );
      const done = Math.min(rows.length, start + slice.length);
      const pct = Math.round(pctStart + (done / total) * (pctEnd - pctStart));
      onProgress?.({
        phase: `${label} (${done.toLocaleString()} / ${rows.length.toLocaleString()}行)`,
        current: done,
        total: rows.length,
        percent: pct,
      });
    }
  };

  await writeChunkedTab(
    HW_SHEET_TABS.prototypes,
    protoRows,
    PROTO_WRITE_CHUNK_ROWS,
    10,
    25,
    '形状プロトタイプを書き起こし中'
  );

  await writeChunkedTab(
    HW_SHEET_TABS.strokes,
    strokeRows,
    100,
    25,
    30,
    '書き順・方向モデルを書き起こし中'
  );

  await writeChunkedTab(
    HW_SHEET_TABS.samples,
    sampleRows,
    SAMPLE_WRITE_CHUNK_ROWS,
    30,
    95,
    '手書きサンプルを書き起こし中'
  );

  // Write Meta LAST so learners only observe the new updatedAt once all tabs are complete!
  const metaRows: string[][] = [
    ['key', 'value'],
    ['version', '1'],
    ['updatedAt', String(now)],
    ['updatedAtIso', new Date(now).toISOString()],
    ['sampleCount', String(samples.length)],
    ['manualCount', String(manualCount)],
    ['syntheticCount', String(syntheticCount)],
    ['importedCount', String(importedCount)],
    ['modelEnabled', model?.enabled ? '1' : '0'],
    ['modelLastTrainedAt', String(model?.lastTrainedAt ?? now)],
    ['totalSamplesTrained', String(model?.totalSamplesTrained ?? samples.length)],
    ['prototypeCount', String(prototypeCount)],
    ['strokeExemplarCount', String(strokeExemplarCount)],
  ];

  await writeChunkedTab(HW_SHEET_TABS.meta, metaRows, 50, 95, 100, 'メタ情報を更新中');

  return {
    title: meta.title,
    updatedAt: now,
    sampleCount: samples.length,
    prototypeCount,
    strokeExemplarCount,
  };
}

/**
 * Fetches tab rows via the public Google Visualization JSON endpoint.
 * Works on ANY learner's device without Google sign-in once the sheet is shared as anyone-with-link reader.
 */
async function fetchPublicGvizRows(spreadsheetId: string, tabName: string): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(tabName)}&_ts=${Date.now()}`;
  const res = await fetch(url, {
    method: 'GET',
    cache: 'no-cache',
  });
  if (!res.ok) {
    throw new Error(`スプレッドシートの読み取りに失敗しました (HTTP ${res.status})`);
  }
  const text = await res.text();
  const startIdx = text.indexOf('{');
  const endIdx = text.lastIndexOf('}');
  if (startIdx < 0 || endIdx <= startIdx) {
    throw new Error(
      'スプレッドシートが閲覧共有されていないか、形式が無効です。管理画面で「閲覧共有」を設定してください。'
    );
  }
  const json = JSON.parse(text.slice(startIdx, endIdx + 1));
  if (json.status === 'error') {
    const msg = json.errors?.[0]?.detailed_message || json.errors?.[0]?.message || '取得エラー';
    throw new Error(`スプレッドシート取得エラー: ${msg}`);
  }
  const table = json.table;
  const cols: any[] = Array.isArray(table?.cols) ? table.cols : [];
  const header = cols.map(c => String(c?.label ?? ''));
  const rawRows: any[] = Array.isArray(table?.rows) ? table.rows : [];
  const rows: string[][] = [];
  if (header.some(h => h.length > 0)) {
    rows.push(header);
  }
  for (const r of rawRows) {
    const cells: any[] = Array.isArray(r?.c) ? r.c : [];
    rows.push(
      cells.map(cell => {
        if (!cell || cell.v === null || cell.v === undefined) return '';
        return typeof cell.v === 'string' ? cell.v : String(cell.v);
      })
    );
  }
  return rows;
}

/**
 * Fetches tab rows via authenticated Google Sheets API (for admin live reads or private sheets).
 */
async function fetchTabRowsViaApi(
  spreadsheetId: string,
  tabName: string,
  accessToken: string
): Promise<string[][]> {
  const range = escapeSheetTitleForRange(tabName);
  const res = await googleApiFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE`,
    accessToken
  );
  const data = await res.json();
  if (!Array.isArray(data.values)) return [];
  return data.values.map((row: any[]) => row.map(v => (v === null || v === undefined ? '' : String(v))));
}

async function fetchTabRows(
  spreadsheetId: string,
  tabName: string,
  accessToken?: string | null
): Promise<string[][]> {
  if (accessToken) {
    return fetchTabRowsViaApi(spreadsheetId, tabName, accessToken);
  }
  return fetchPublicGvizRows(spreadsheetId, tabName);
}

function parseMetaRows(rows: string[][]): SheetRemoteMeta {
  const kv = new Map<string, string>();
  for (const r of rows) {
    const k = (r[0] || '').trim();
    if (!k || k === 'key') continue;
    kv.set(k, String(r[1] ?? ''));
  }
  return {
    version: Number(kv.get('version')) || 1,
    updatedAt: Number(kv.get('updatedAt')) || 0,
    updatedAtIso: kv.get('updatedAtIso') || '',
    sampleCount: Number(kv.get('sampleCount')) || 0,
    manualCount: Number(kv.get('manualCount')) || 0,
    syntheticCount: Number(kv.get('syntheticCount')) || 0,
    importedCount: Number(kv.get('importedCount')) || 0,
    modelEnabled: kv.get('modelEnabled') !== '0',
    modelLastTrainedAt: Number(kv.get('modelLastTrainedAt')) || 0,
    totalSamplesTrained: Number(kv.get('totalSamplesTrained')) || 0,
    prototypeCount: Number(kv.get('prototypeCount')) || 0,
    strokeExemplarCount: Number(kv.get('strokeExemplarCount')) || 0,
  };
}

function parseModelFromSheetRows(
  meta: SheetRemoteMeta,
  protoRows: string[][],
  strokeRows: string[][]
): { model: CompiledHandwritingModel; prototypeCount: number; strokeExemplarCount: number } {
  const prototypesByChar: Record<string, CompiledShapePrototype[]> = {};
  let prototypeCount = 0;

  for (let i = 0; i < protoRows.length; i++) {
    const r = protoRows[i];
    const ch = String(r[0] ?? '').trim();
    if (!ch || ch === 'char' || ch.length !== 1) continue;
    const aspectVec = decodeVec(r[8]);
    const stretchVec = decodeVec(r[9]);
    const hogVec = decodeVec(r[10]);
    if (aspectVec.length === 0) continue;

    const proto: CompiledShapePrototype = {
      weight: Number(r[2]) || 1,
      aspectRatio: Number(r[3]) || 1,
      holes: Number(r[4]) || 0,
      hasAscender: r[5] === '1' || r[5] === 'true',
      hasDescender: r[6] === '1' || r[6] === 'true',
      isLower: r[7] === '1' || r[7] === 'true',
      aspectVec,
      stretchVec,
      hogVec,
    };
    if (!prototypesByChar[ch]) prototypesByChar[ch] = [];
    prototypesByChar[ch].push(proto);
    prototypeCount++;
  }

  const strokeModelsByChar: Record<string, OrderedNormStroke[][]> = {};
  const strokeCountStatsByChar: Record<string, Record<number, number>> = {};
  let strokeExemplarCount = 0;

  for (let i = 0; i < strokeRows.length; i++) {
    const r = strokeRows[i];
    const ch = String(r[0] ?? '').trim();
    if (!ch || ch === 'char' || ch.length !== 1) continue;

    const statsRaw = String(r[1] ?? '').trim();
    if (statsRaw) {
      try {
        const parsedStats = JSON.parse(statsRaw);
        if (parsedStats && typeof parsedStats === 'object') {
          strokeCountStatsByChar[ch] = parsedStats;
        }
      } catch {
        // Ignore malformed stats
      }
    }

    const exRaw = String(r[3] ?? '').trim();
    if (exRaw) {
      try {
        const parsedEx = JSON.parse(exRaw);
        if (Array.isArray(parsedEx) && parsedEx.length > 0) {
          strokeModelsByChar[ch] = parsedEx as OrderedNormStroke[][];
          strokeExemplarCount += parsedEx.length;
        }
      } catch {
        // Ignore malformed exemplars
      }
    }
  }

  const sampleCountsByChar: Record<string, number> = {};
  for (const [ch, list] of Object.entries(prototypesByChar)) {
    sampleCountsByChar[ch] = Math.max(1, list.length);
  }

  const model: CompiledHandwritingModel = {
    version: meta.version || 1,
    enabled: meta.modelEnabled,
    lastTrainedAt: meta.modelLastTrainedAt || meta.updatedAt || Date.now(),
    totalSamplesTrained: meta.totalSamplesTrained || meta.sampleCount,
    sampleCountsByChar,
    prototypesByChar,
    strokeModelsByChar,
    strokeCountStatsByChar,
  };

  return { model, prototypeCount, strokeExemplarCount };
}

function parseSamplesFromSheetRows(sampleRows: string[][]): TrainingSample[] {
  const out: TrainingSample[] = [];
  for (let i = 0; i < sampleRows.length; i++) {
    const r = sampleRows[i];
    const id = String(r[0] ?? '').trim();
    const label = String(r[1] ?? '').trim();
    if (!id || id === 'id' || label.length !== 1) continue;

    const rawSource = String(r[2] ?? '').trim();
    const source: SampleSource =
      rawSource === 'manual' ||
      rawSource === 'synthetic' ||
      rawSource === 'csv_import' ||
      rawSource === 'json_import'
        ? rawSource
        : 'json_import';

    const aspectVec = decodeVec(r[9]);
    const stretchVec = decodeVec(r[10]);
    const hogVec = decodeVec(r[11]);
    if (aspectVec.length === 0) continue;

    let orderedStrokes: OrderedNormStroke[] | undefined;
    const strokesRaw = String(r[12] ?? '').trim();
    if (strokesRaw) {
      try {
        const parsed = JSON.parse(strokesRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          orderedStrokes = parsed as OrderedNormStroke[];
        }
      } catch {
        orderedStrokes = undefined;
      }
    }

    out.push({
      id,
      label,
      source,
      createdAt: Number(r[3]) || Date.now(),
      aspectRatio: Number(r[4]) || 1,
      holes: Number(r[5]) || 0,
      strokeCount: r[6] !== '' && r[6] !== undefined ? Number(r[6]) : undefined,
      hasUpperDot: r[7] === '1' || r[7] === 'true',
      hasCrossbar: r[8] === '1' || r[8] === 'true',
      aspectVec,
      stretchVec,
      hogVec,
      orderedStrokes,
    });
  }
  return out;
}

export async function readRemoteSheetMeta(
  spreadsheetId: string,
  accessToken?: string | null
): Promise<SheetRemoteMeta> {
  const rows = await fetchTabRows(spreadsheetId, HW_SHEET_TABS.meta, accessToken);
  return parseMetaRows(rows);
}

let activePullPromise: Promise<PullSyncResult> | null = null;

/**
 * Fetches aggregated handwriting model (and optionally raw samples) from the dedicated
 * Google Spreadsheet, persists it in IndexedDB, and hot-reloads the recognizer immediately.
 */
export async function pullHandwritingDataFromSpreadsheet(options: {
  spreadsheetId: string;
  accessToken?: string | null;
  force?: boolean;
  includeSamples?: boolean;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<PullSyncResult> {
  const { spreadsheetId, accessToken, force = false, includeSamples = false, onProgress } = options;

  const run = async (): Promise<PullSyncResult> => {
    onProgress?.({ phase: 'スプレッドシートの更新状況を確認中...', current: 10, total: 100, percent: 10 });
    const meta = await readRemoteSheetMeta(spreadsheetId, accessToken);
    const localPulledAt = getLastPulledSheetTimestamp();

    if (!force && !includeSamples && meta.updatedAt > 0 && meta.updatedAt <= localPulledAt) {
      return {
        updated: false,
        skippedReason: 'すでに最新のスプレッドシートデータです',
        spreadsheetId,
        remoteUpdatedAt: meta.updatedAt,
        sampleCount: meta.sampleCount,
        prototypeCount: meta.prototypeCount,
        strokeExemplarCount: meta.strokeExemplarCount,
        model: await loadCompiledModel(),
      };
    }

    onProgress?.({ phase: '形状プロトタイプを取得中...', current: 30, total: 100, percent: 30 });
    const [protoRows, strokeRows] = await Promise.all([
      fetchTabRows(spreadsheetId, HW_SHEET_TABS.prototypes, accessToken),
      fetchTabRows(spreadsheetId, HW_SHEET_TABS.strokes, accessToken),
    ]);

    const { model, prototypeCount, strokeExemplarCount } = parseModelFromSheetRows(
      meta,
      protoRows,
      strokeRows
    );

    let pulledSampleCount = meta.sampleCount;
    if (includeSamples) {
      onProgress?.({ phase: '手書きサンプル全件を取得中...', current: 60, total: 100, percent: 60 });
      const sampleRows = await fetchTabRows(spreadsheetId, HW_SHEET_TABS.samples, accessToken);
      const parsedSamples = parseSamplesFromSheetRows(sampleRows);
      pulledSampleCount = parsedSamples.length;

      if (parsedSamples.length > 0) {
        onProgress?.({
          phase: `サンプル（${parsedSamples.length.toLocaleString()}件）を保存中...`,
          current: 82,
          total: 100,
          percent: 82,
        });
        const CHUNK = 1500;
        for (let i = 0; i < parsedSamples.length; i += CHUNK) {
          await saveTrainingSamplesBatch(parsedSamples.slice(i, i + CHUNK));
        }
      }
    }

    let finalModel: CompiledHandwritingModel | null = model;
    if (prototypeCount > 0) {
      onProgress?.({ phase: '認識モデルを端末へ反映中...', current: 95, total: 100, percent: 95 });
      await saveCompiledModel(model);
      setCustomHandwritingModel(model);
    } else if (includeSamples) {
      const localSamples = await loadAllTrainingSamples();
      if (localSamples.length > 0) {
        finalModel = await compileAndActivateModel(localSamples, onProgress, true);
      }
    } else {
      throw new Error('スプレッドシートに学習済みモデルデータ（ModelPrototypes）が見つかりません。');
    }

    if (meta.updatedAt > 0) {
      setLastPulledSheetTimestamp(meta.updatedAt);
    }

    onProgress?.({ phase: '同期完了', current: 100, total: 100, percent: 100 });
    return {
      updated: true,
      spreadsheetId,
      remoteUpdatedAt: meta.updatedAt || Date.now(),
      sampleCount: pulledSampleCount,
      prototypeCount,
      strokeExemplarCount,
      model: finalModel,
    };
  };

  if (force || includeSamples) {
    return run();
  }
  if (activePullPromise) return activePullPromise;
  activePullPromise = run().finally(() => {
    activePullPromise = null;
  });
  return activePullPromise;
}

/**
 * Loads the active shared handwriting spreadsheet pointer from Firestore (with local cache fallback).
 */
export async function loadRemoteHandwritingSheetConfig(): Promise<HandwritingSheetConfig | null> {
  const path = `${HANDWRITING_CONFIG_COLLECTION}/${HANDWRITING_CONFIG_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, HANDWRITING_CONFIG_COLLECTION, HANDWRITING_CONFIG_DOC_ID));
    if (!snap.exists()) {
      setCachedHandwritingSheetConfig(null);
      return null;
    }
    const data = snap.data();
    const cfg: HandwritingSheetConfig = {
      spreadsheetId: String(data.spreadsheetId || ''),
      spreadsheetTitle: String(data.spreadsheetTitle || DEFAULT_HANDWRITING_SHEET_TITLE),
      isPublicReadable: Boolean(data.isPublicReadable),
      sampleCount: Number(data.sampleCount) || 0,
      prototypeCount: Number(data.prototypeCount) || 0,
      strokeExemplarCount: Number(data.strokeExemplarCount) || 0,
      syncRevision: Number(data.syncRevision) || 0,
      lastSyncedAt: Number(data.lastSyncedAt) || 0,
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
    };
    setCachedHandwritingSheetConfig(cfg);
    return cfg;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
      return getCachedHandwritingSheetConfig();
    }
    console.warn('Failed to load handwriting config from Firestore:', path, msg);
    return getCachedHandwritingSheetConfig();
  }
}

/**
 * Saves the active shared spreadsheet pointer to Firestore (admin-only per firestore.rules).
 */
export async function saveRemoteHandwritingSheetConfig(
  config: Omit<HandwritingSheetConfig, 'updatedBy'>
): Promise<HandwritingSheetConfig> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('スプレッドシート共有設定を保存するにはGoogleログインが必要です。');
  }
  const safeSpreadsheetId = config.spreadsheetId.trim().slice(0, 128);
  if (!/^[a-zA-Z0-9_-]{10,128}$/.test(safeSpreadsheetId)) {
    throw new Error('スプレッドシートIDの形式が正しくありません。');
  }
  const safeTitle = (config.spreadsheetTitle.trim() || DEFAULT_HANDWRITING_SHEET_TITLE).slice(0, 120);
  const clampInt = (n: number, max: number) => Math.max(0, Math.min(max, Math.floor(Number(n) || 0)));

  const payload = {
    spreadsheetId: safeSpreadsheetId,
    spreadsheetTitle: safeTitle,
    isPublicReadable: Boolean(config.isPublicReadable),
    sampleCount: clampInt(config.sampleCount, 1000000),
    prototypeCount: clampInt(config.prototypeCount, 10000),
    strokeExemplarCount: clampInt(config.strokeExemplarCount, 10000),
    syncRevision: clampInt(config.syncRevision, 1000000000),
    lastSyncedAt: clampInt(config.lastSyncedAt, 9999999999999),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  const path = `${HANDWRITING_CONFIG_COLLECTION}/${HANDWRITING_CONFIG_DOC_ID}`;
  try {
    await setDoc(doc(db, HANDWRITING_CONFIG_COLLECTION, HANDWRITING_CONFIG_DOC_ID), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  const saved: HandwritingSheetConfig = {
    spreadsheetId: payload.spreadsheetId,
    spreadsheetTitle: payload.spreadsheetTitle,
    isPublicReadable: payload.isPublicReadable,
    sampleCount: payload.sampleCount,
    prototypeCount: payload.prototypeCount,
    strokeExemplarCount: payload.strokeExemplarCount,
    syncRevision: payload.syncRevision,
    lastSyncedAt: payload.lastSyncedAt,
    updatedBy: uid,
  };
  setCachedHandwritingSheetConfig(saved);
  return saved;
}

export async function clearRemoteHandwritingSheetConfig(): Promise<void> {
  const path = `${HANDWRITING_CONFIG_COLLECTION}/${HANDWRITING_CONFIG_DOC_ID}`;
  try {
    await deleteDoc(doc(db, HANDWRITING_CONFIG_COLLECTION, HANDWRITING_CONFIG_DOC_ID));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  setCachedHandwritingSheetConfig(null);
}

/**
 * Real-time subscription on /handwritingConfig/active.
 * Whenever an administrator updates the spreadsheet and saves config, all connected
 * learner devices immediately detect the new revision and pull fresh model data.
 */
export function subscribeToSharedHandwritingSheet(
  onUpdate?: (config: HandwritingSheetConfig | null, pullResult?: PullSyncResult) => void
): () => void {
  const ref = doc(db, HANDWRITING_CONFIG_COLLECTION, HANDWRITING_CONFIG_DOC_ID);
  const unsubscribe = onSnapshot(
    ref,
    snap => {
      if (!snap.exists()) {
        setCachedHandwritingSheetConfig(null);
        onUpdate?.(null);
        return;
      }
      const data = snap.data();
      const cfg: HandwritingSheetConfig = {
        spreadsheetId: String(data.spreadsheetId || ''),
        spreadsheetTitle: String(data.spreadsheetTitle || DEFAULT_HANDWRITING_SHEET_TITLE),
        isPublicReadable: Boolean(data.isPublicReadable),
        sampleCount: Number(data.sampleCount) || 0,
        prototypeCount: Number(data.prototypeCount) || 0,
        strokeExemplarCount: Number(data.strokeExemplarCount) || 0,
        syncRevision: Number(data.syncRevision) || 0,
        lastSyncedAt: Number(data.lastSyncedAt) || 0,
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
      };
      setCachedHandwritingSheetConfig(cfg);
      onUpdate?.(cfg);

      // Automatically fetch updated model on learner devices when shared spreadsheet is public-readable
      if (
        cfg.spreadsheetId &&
        cfg.isPublicReadable &&
        isAutoPullFromSheetEnabled() &&
        cfg.lastSyncedAt > getLastPulledSheetTimestamp()
      ) {
        pullHandwritingDataFromSpreadsheet({
          spreadsheetId: cfg.spreadsheetId,
          force: false,
          includeSamples: false,
        })
          .then(res => {
            if (res.updated) onUpdate?.(cfg, res);
          })
          .catch(() => {
            // Silently keep existing IndexedDB model active if offline or permission changed
          });
      }
    },
    err => {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('Handwriting sheet subscription error:', msg);
    }
  );
  return unsubscribe;
}

/**
 * Convenience learner-device sync trigger (non-blocking pull from shared spreadsheet).
 */
export async function syncHandwritingModelFromSharedSheet(
  force = false
): Promise<PullSyncResult | null> {
  const cfg = (await loadRemoteHandwritingSheetConfig()) ?? getCachedHandwritingSheetConfig();
  if (!cfg?.spreadsheetId) return null;
  if (!cfg.isPublicReadable && !force) return null;
  return pullHandwritingDataFromSpreadsheet({
    spreadsheetId: cfg.spreadsheetId,
    force,
    includeSamples: false,
  });
}
