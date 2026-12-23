import {
  CompiledHandwritingModel,
  CompiledShapePrototype,
  ExtractedCharFeatures,
  OrderedNormStroke,
  RulingRowGeometry,
  extractFeaturesFromStrokes,
  extractLabeledCharSamplesFromWord,
  setCustomHandwritingModel,
} from './handwritingRecognizer';
import { HandwritingStroke } from './handwritingStorage';
import {
  SampleSource,
  TrainingProgress,
  TrainingSample,
  compileAndActivateModel,
  loadAllTrainingSamples,
  loadCompiledModel,
  saveCompiledModel,
  saveTrainingSamplesBatch,
} from './handwritingTrainer';

/**
 * Dedicated GAS Web App URL for handwriting alphabet data (separate from Leap words & ranking).
 * Admins can configure it directly in the admin panel without Google OAuth login.
 */
export const DEFAULT_HW_GAS_URL =
  'https://script.google.com/macros/s/AKfycbxzC2TA8ng1_nqhArAcZOCabOOFH5hD3Fva_qE9Qmu2GzklZJNOYkAF-9ZNhoukqufM/exec';

/**
 * Published Google Sheets CSV URL used by learner devices for ultra-lightweight reads
 * (checks the ~260-byte Meta tab first, then fetches only ModelPrototypes & ModelStrokes).
 */
export const DEFAULT_HW_CSV_PUB_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQwSzEjbI_eFhKk7K8ysn0cLyZAbosjYw54b1ueB3JWl4HmgUwmbL9O4k_dd6uIEf832FT2ds60hWQx/pub?output=csv';

const DEFAULT_HW_CSV_PUB_BASE =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQwSzEjbI_eFhKk7K8ysn0cLyZAbosjYw54b1ueB3JWl4HmgUwmbL9O4k_dd6uIEf832FT2ds60hWQx';

export const DEFAULT_HW_CSV_GIDS = {
  meta: '965141997',
  prototypes: '977892903',
  strokes: '758982361',
  samples: '2086946467',
} as const;

export const HW_SHEET_TABS = {
  meta: 'Meta',
  prototypes: 'ModelPrototypes',
  strokes: 'ModelStrokes',
  samples: 'Samples',
} as const;

const HW_GAS_URL_STORAGE_KEY = 'leapest_hw_gas_webapp_url_v1';
const HW_SHEET_INFO_STORAGE_KEY = 'leapest_hw_gas_sheet_info_v1';
const HW_LAST_PULL_KEY = 'leapest_hw_sheet_last_pull_v1';
const HW_LAST_PUSH_KEY = 'leapest_hw_sheet_last_push_v1';
const HW_AUTO_PULL_KEY = 'leapest_hw_sheet_auto_pull_v1';
const HW_AUTO_PUSH_KEY = 'leapest_hw_gas_auto_push_v1';

const MAX_CELL_CHARS = 48500; // Safe margin below Google Sheets 50,000-char cell limit
const PROTO_CHUNK_SIZE = 120;
const STROKE_CHUNK_SIZE = 25;
const SAMPLE_CHUNK_SIZE = 150;
const SAMPLE_PULL_PAGE_SIZE = 400;
const CHUNK_DELAY_MS = 280;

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

export interface GasSheetInfo {
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetUrl: string;
  meta: SheetRemoteMeta;
}

export interface PullSyncResult {
  updated: boolean;
  skippedReason?: string;
  spreadsheetTitle?: string;
  sheetUrl?: string;
  remoteUpdatedAt: number;
  sampleCount: number;
  prototypeCount: number;
  strokeExemplarCount: number;
  model: CompiledHandwritingModel | null;
}

export interface PushFullResult {
  sentAt: number;
  verified: boolean;
  sampleCount: number;
  prototypeCount: number;
  strokeExemplarCount: number;
  remoteInfo: GasSheetInfo | null;
}

export function isValidGasWebAppUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec(?:\?.*)?$/.test(trimmed);
}

export function normalizeGasUrl(url: string): string {
  const trimmed = url.trim();
  const idx = trimmed.indexOf('?');
  return idx >= 0 ? trimmed.slice(0, idx) : trimmed;
}

export function getStoredHwGasUrl(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = (localStorage.getItem(HW_GAS_URL_STORAGE_KEY) || '').trim();
      if (saved && isValidGasWebAppUrl(saved)) {
        return normalizeGasUrl(saved);
      }
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_HW_GAS_URL;
}

export function setStoredHwGasUrl(url: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const cleaned = normalizeGasUrl(url);
    if (!cleaned) {
      localStorage.removeItem(HW_GAS_URL_STORAGE_KEY);
      localStorage.removeItem(HW_SHEET_INFO_STORAGE_KEY);
    } else if (isValidGasWebAppUrl(cleaned)) {
      localStorage.setItem(HW_GAS_URL_STORAGE_KEY, cleaned);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getCachedGasSheetInfo(): GasSheetInfo | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(HW_SHEET_INFO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GasSheetInfo;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function setCachedGasSheetInfo(info: GasSheetInfo | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (info) {
      localStorage.setItem(HW_SHEET_INFO_STORAGE_KEY, JSON.stringify(info));
    } else {
      localStorage.removeItem(HW_SHEET_INFO_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getLastPulledSheetTimestamp(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    return Number(localStorage.getItem(HW_LAST_PULL_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function setLastPulledSheetTimestamp(ts: number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(HW_LAST_PULL_KEY, String(ts));
  } catch {
    // Ignore storage errors
  }
}

export function getLastPushedSheetTimestamp(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    return Number(localStorage.getItem(HW_LAST_PUSH_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function setLastPushedSheetTimestamp(ts: number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(HW_LAST_PUSH_KEY, String(ts));
  } catch {
    // Ignore storage errors
  }
}

export function isAutoPullFromSheetEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem(HW_AUTO_PULL_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setAutoPullFromSheetEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(HW_AUTO_PULL_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function isAutoPushToGasEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem(HW_AUTO_PUSH_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setAutoPushToGasEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(HW_AUTO_PUSH_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function buildLearnerShareLink(gasUrl: string): string {
  const clean = normalizeGasUrl(gasUrl);
  if (typeof window === 'undefined' || !clean) return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('hwGas', clean);
  return url.toString();
}

export function applyHwGasUrlFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const paramUrl = params.get('hwGas');
    if (paramUrl && isValidGasWebAppUrl(paramUrl)) {
      const clean = normalizeGasUrl(paramUrl);
      setStoredHwGasUrl(clean);
      // Remove query param cleanly so URL stays tidy
      params.delete('hwGas');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
      return clean;
    }
  } catch {
    // Ignore URL errors
  }
  return null;
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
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
  const trimmed = String(raw).trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(n => Number(n) || 0);
    } catch {
      return [];
    }
  }
  return trimmed.split(',').map(tok => {
    const n = Number(tok);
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
    `セルの文字数が上限（50,000文字）を超えました（${value.length.toLocaleString()}文字）`
  );
}

function buildPrototypeRows(model: CompiledHandwritingModel | null): string[][] {
  const rows: string[][] = [];
  if (!model?.prototypesByChar) return rows;
  const chars = Object.keys(model.prototypesByChar).sort();
  for (const ch of chars) {
    const list = model.prototypesByChar[ch] || [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      rows.push([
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
    }
  }
  return rows;
}

function buildStrokeRows(model: CompiledHandwritingModel | null): {
  rows: string[][];
  exemplarCount: number;
} {
  const rows: string[][] = [];
  let exemplarCount = 0;
  if (!model) return { rows, exemplarCount };
  const chars = Array.from(
    new Set([
      ...Object.keys(model.strokeModelsByChar || {}),
      ...Object.keys(model.strokeCountStatsByChar || {}),
    ])
  ).sort();
  for (const ch of chars) {
    const rawExemplars = model.strokeModelsByChar?.[ch] || [];
    const stats = model.strokeCountStatsByChar?.[ch] || {};
    const rounded = rawExemplars.map(ex => roundStrokes(ex));
    let packed = JSON.stringify(rounded);
    while (packed.length > MAX_CELL_CHARS && rounded.length > 0) {
      rounded.pop();
      packed = JSON.stringify(rounded);
    }
    exemplarCount += rounded.length;
    rows.push([ch, JSON.stringify(stats), String(rounded.length), safeCell(packed)]);
  }
  return { rows, exemplarCount };
}

function buildSampleRow(s: TrainingSample): string[] {
  const strokesStr =
    s.orderedStrokes && s.orderedStrokes.length > 0
      ? safeCell(JSON.stringify(roundStrokes(s.orderedStrokes)))
      : '';
  return [
    s.id,
    s.label,
    s.source,
    String(s.createdAt || Date.now()),
    String(s.aspectRatio ?? 1),
    String(s.holes ?? 0),
    s.strokeCount != null ? String(s.strokeCount) : '',
    s.hasUpperDot ? '1' : '0',
    s.hasCrossbar ? '1' : '0',
    safeCell(encodeVec(s.aspectVec)),
    safeCell(encodeVec(s.stretchVec)),
    safeCell(encodeVec(s.hogVec)),
    strokesStr,
  ];
}

function buildMetaPayload(params: {
  updatedAt: number;
  samples?: TrainingSample[];
  sampleCountOverride?: number;
  model: CompiledHandwritingModel | null;
  prototypeCount: number;
  strokeExemplarCount: number;
}): SheetRemoteMeta {
  let manualCount = 0;
  let syntheticCount = 0;
  let importedCount = 0;
  if (params.samples) {
    for (const s of params.samples) {
      if (s.source === 'manual') manualCount++;
      else if (s.source === 'synthetic') syntheticCount++;
      else importedCount++;
    }
  }
  const sampleCount = params.samples ? params.samples.length : params.sampleCountOverride ?? 0;
  return {
    version: 1,
    updatedAt: params.updatedAt,
    updatedAtIso: new Date(params.updatedAt).toISOString(),
    sampleCount,
    manualCount,
    syntheticCount,
    importedCount,
    modelEnabled: params.model?.enabled ?? false,
    modelLastTrainedAt: params.model?.lastTrainedAt ?? params.updatedAt,
    totalSamplesTrained: params.model?.totalSamplesTrained ?? sampleCount,
    prototypeCount: params.prototypeCount,
    strokeExemplarCount: params.strokeExemplarCount,
  };
}

function normalizeMeta(raw: any): SheetRemoteMeta {
  return {
    version: Number(raw?.version) || 1,
    updatedAt: Number(raw?.updatedAt) || 0,
    updatedAtIso: String(raw?.updatedAtIso || ''),
    sampleCount: Number(raw?.sampleCount) || 0,
    manualCount: Number(raw?.manualCount) || 0,
    syntheticCount: Number(raw?.syntheticCount) || 0,
    importedCount: Number(raw?.importedCount) || 0,
    modelEnabled: raw?.modelEnabled !== false && raw?.modelEnabled !== '0' && raw?.modelEnabled !== 0,
    modelLastTrainedAt: Number(raw?.modelLastTrainedAt) || 0,
    totalSamplesTrained: Number(raw?.totalSamplesTrained) || 0,
    prototypeCount: Number(raw?.prototypeCount) || 0,
    strokeExemplarCount: Number(raw?.strokeExemplarCount) || 0,
  };
}

/**
 * Posts JSON to the GAS Web App using text/plain + no-cors (matches rankingService.ts)
 * so browser CORS preflight never blocks writes.
 */
async function postToGas(gasUrl: string, payload: Record<string, unknown>): Promise<void> {
  const cleanUrl = normalizeGasUrl(gasUrl);
  if (!isValidGasWebAppUrl(cleanUrl)) {
    throw new Error('有効なGASウェブアプリURL（https://script.google.com/macros/s/.../exec）を設定してください');
  }
  await fetch(cleanUrl, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
}

async function getFromGas(gasUrl: string, query: Record<string, string | number>): Promise<any> {
  const cleanUrl = normalizeGasUrl(gasUrl);
  if (!isValidGasWebAppUrl(cleanUrl)) {
    throw new Error('有効なGASウェブアプリURLを設定してください');
  }
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    params.set(k, String(v));
  }
  params.set('_ts', String(Date.now()));
  const res = await fetch(`${cleanUrl}?${params.toString()}`, {
    method: 'GET',
    cache: 'no-cache',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`GAS読み取りエラー: HTTP ${res.status}`);
  }
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      'GASの応答がJSON形式ではありません。「デプロイ > ウェブアプリ（アクセスできるユーザー: 全員）」で公開されているか確認してください。'
    );
  }
}

/**
 * Reads live metadata and spreadsheet link from GAS Web App.
 */
export async function fetchGasSheetInfo(gasUrl?: string): Promise<GasSheetInfo> {
  const url = gasUrl ? normalizeGasUrl(gasUrl) : getStoredHwGasUrl();
  if (!url) throw new Error('GASウェブアプリURLが未設定です');
  const data = await getFromGas(url, { action: 'meta' });
  if (data?.error) {
    throw new Error(`GASエラー: ${data.error}`);
  }
  const info: GasSheetInfo = {
    spreadsheetId: String(data?.spreadsheetId || ''),
    spreadsheetTitle: String(data?.spreadsheetTitle || 'Leapest 手書きアルファベット学習データ'),
    sheetUrl: String(data?.sheetUrl || ''),
    meta: normalizeMeta(data?.meta || data),
  };
  setCachedGasSheetInfo(info);
  return info;
}

/**
 * Writes the full handwriting dataset (Samples + ModelPrototypes + ModelStrokes + Meta)
 * to the dedicated Google Spreadsheet via GAS Web App in safe sequential batches,
 * then verifies receipt via GET ?action=meta.
 */
export async function pushFullDatasetToGas(params: {
  gasUrl?: string;
  samples: TrainingSample[];
  model: CompiledHandwritingModel | null;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<PushFullResult> {
  const url = params.gasUrl ? normalizeGasUrl(params.gasUrl) : getStoredHwGasUrl();
  if (!url || !isValidGasWebAppUrl(url)) {
    throw new Error('有効なGASウェブアプリURLを設定してください');
  }
  const { samples, model, onProgress } = params;
  const now = Date.now();

  const protoRows = buildPrototypeRows(model);
  const { rows: strokeRows, exemplarCount: strokeExemplarCount } = buildStrokeRows(model);
  const sampleRows = samples.map(buildSampleRow);

  onProgress?.({ phase: 'スプレッドシートのシートを初期化中...', current: 2, total: 100, percent: 2 });
  await postToGas(url, { action: 'begin_sync' });
  await delay(650);

  // 1. Prototypes
  const protoTotal = Math.max(1, protoRows.length);
  for (let i = 0; i < protoRows.length; i += PROTO_CHUNK_SIZE) {
    const chunk = protoRows.slice(i, i + PROTO_CHUNK_SIZE);
    await postToGas(url, { action: 'append_prototypes', rows: chunk });
    const done = Math.min(protoRows.length, i + chunk.length);
    onProgress?.({
      phase: `形状プロトタイプ送信中 (${done.toLocaleString()} / ${protoRows.length.toLocaleString()}行)`,
      current: done,
      total: protoRows.length,
      percent: 5 + Math.round((done / protoTotal) * 20),
    });
    await delay(CHUNK_DELAY_MS);
  }

  // 2. Stroke models
  const strokeTotal = Math.max(1, strokeRows.length);
  for (let i = 0; i < strokeRows.length; i += STROKE_CHUNK_SIZE) {
    const chunk = strokeRows.slice(i, i + STROKE_CHUNK_SIZE);
    await postToGas(url, { action: 'append_strokes', rows: chunk });
    const done = Math.min(strokeRows.length, i + chunk.length);
    onProgress?.({
      phase: `書き順・方向モデル送信中 (${done.toLocaleString()} / ${strokeRows.length.toLocaleString()}行)`,
      current: done,
      total: strokeRows.length,
      percent: 25 + Math.round((done / strokeTotal) * 8),
    });
    await delay(CHUNK_DELAY_MS);
  }

  // 3. Samples
  const sampleTotal = Math.max(1, sampleRows.length);
  for (let i = 0; i < sampleRows.length; i += SAMPLE_CHUNK_SIZE) {
    const chunk = sampleRows.slice(i, i + SAMPLE_CHUNK_SIZE);
    await postToGas(url, { action: 'append_samples', rows: chunk });
    const done = Math.min(sampleRows.length, i + chunk.length);
    onProgress?.({
      phase: `手書きサンプル送信中 (${done.toLocaleString()} / ${sampleRows.length.toLocaleString()}件)`,
      current: done,
      total: sampleRows.length,
      percent: 33 + Math.round((done / sampleTotal) * 57),
    });
    await delay(CHUNK_DELAY_MS);
  }

  // 4. Commit Meta LAST so learners only observe the update once all chunks land
  const meta = buildMetaPayload({
    updatedAt: now,
    samples,
    model,
    prototypeCount: protoRows.length,
    strokeExemplarCount,
  });
  onProgress?.({ phase: '更新時刻と件数を確定中...', current: 93, total: 100, percent: 93 });
  await postToGas(url, { action: 'finish_sync', meta });
  setLastPushedSheetTimestamp(now);

  // Verify via GET ?action=meta
  await delay(900);
  onProgress?.({ phase: '反映結果を確認中...', current: 97, total: 100, percent: 97 });
  let remoteInfo: GasSheetInfo | null = null;
  let verified = false;
  try {
    remoteInfo = await fetchGasSheetInfo(url);
    verified = remoteInfo.meta.updatedAt >= now;
    if (remoteInfo.meta.updatedAt > 0) {
      setLastPulledSheetTimestamp(remoteInfo.meta.updatedAt);
    }
  } catch {
    verified = false;
  }

  onProgress?.({ phase: '完了', current: 100, total: 100, percent: 100 });
  return {
    sentAt: now,
    verified,
    sampleCount: samples.length,
    prototypeCount: protoRows.length,
    strokeExemplarCount,
    remoteInfo,
  };
}

/**
 * Fast real-time update of only the compiled model tabs (ModelPrototypes, ModelStrokes, Meta)
 * via GAS — typically finishes in 1–2 seconds!
 */
export async function pushModelOnlyToGas(params: {
  gasUrl?: string;
  model: CompiledHandwritingModel;
  totalSampleCount: number;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<PushFullResult> {
  const url = params.gasUrl ? normalizeGasUrl(params.gasUrl) : getStoredHwGasUrl();
  if (!url || !isValidGasWebAppUrl(url)) {
    throw new Error('有効なGASウェブアプリURLを設定してください');
  }
  const { model, totalSampleCount, onProgress } = params;
  const now = Date.now();
  const protoRows = buildPrototypeRows(model);
  const { rows: strokeRows, exemplarCount: strokeExemplarCount } = buildStrokeRows(model);

  onProgress?.({ phase: '圧縮モデルをGASへ送信準備中...', current: 10, total: 100, percent: 10 });
  await postToGas(url, { action: 'begin_model_sync' });
  await delay(500);

  const protoTotal = Math.max(1, protoRows.length);
  for (let i = 0; i < protoRows.length; i += PROTO_CHUNK_SIZE) {
    const chunk = protoRows.slice(i, i + PROTO_CHUNK_SIZE);
    await postToGas(url, { action: 'append_prototypes', rows: chunk });
    const done = Math.min(protoRows.length, i + chunk.length);
    onProgress?.({
      phase: `形状プロトタイプ反映中 (${done}/${protoRows.length})`,
      current: done,
      total: protoRows.length,
      percent: 15 + Math.round((done / protoTotal) * 55),
    });
    await delay(CHUNK_DELAY_MS);
  }

  for (let i = 0; i < strokeRows.length; i += STROKE_CHUNK_SIZE) {
    const chunk = strokeRows.slice(i, i + STROKE_CHUNK_SIZE);
    await postToGas(url, { action: 'append_strokes', rows: chunk });
    await delay(CHUNK_DELAY_MS);
  }

  const meta = buildMetaPayload({
    updatedAt: now,
    sampleCountOverride: totalSampleCount,
    model,
    prototypeCount: protoRows.length,
    strokeExemplarCount,
  });
  await postToGas(url, { action: 'finish_model_sync', meta });
  setLastPushedSheetTimestamp(now);

  await delay(800);
  let remoteInfo: GasSheetInfo | null = null;
  let verified = false;
  try {
    remoteInfo = await fetchGasSheetInfo(url);
    verified = remoteInfo.meta.updatedAt >= now;
    if (remoteInfo.meta.updatedAt > 0) {
      setLastPulledSheetTimestamp(remoteInfo.meta.updatedAt);
    }
  } catch {
    verified = false;
  }

  onProgress?.({ phase: 'モデル反映完了', current: 100, total: 100, percent: 100 });
  return {
    sentAt: now,
    verified,
    sampleCount: totalSampleCount,
    prototypeCount: protoRows.length,
    strokeExemplarCount,
    remoteInfo,
  };
}

/**
 * Real-time incremental GAS write when a single manual sample is saved.
 */
export async function syncSampleAddedToGas(sample: TrainingSample): Promise<boolean> {
  if (!isAutoPushToGasEnabled()) return false;
  const url = getStoredHwGasUrl();
  if (!url) return false;
  try {
    await postToGas(url, {
      action: 'upsert_sample',
      row: buildSampleRow(sample),
      updatedAt: Date.now(),
    });
    setLastPushedSheetTimestamp(Date.now());
    return true;
  } catch (err) {
    console.warn('GAS upsert_sample failed:', err);
    return false;
  }
}

/**
 * Real-time incremental GAS delete when one or multiple samples are removed.
 */
export async function syncSamplesDeletedToGas(ids: string[]): Promise<boolean> {
  if (!isAutoPushToGasEnabled() || ids.length === 0) return false;
  const url = getStoredHwGasUrl();
  if (!url) return false;
  try {
    // Chunk IDs safely
    for (let i = 0; i < ids.length; i += 200) {
      await postToGas(url, {
        action: 'delete_samples',
        ids: ids.slice(i, i + 200),
        updatedAt: Date.now(),
      });
      if (i + 200 < ids.length) await delay(CHUNK_DELAY_MS);
    }
    setLastPushedSheetTimestamp(Date.now());
    return true;
  } catch (err) {
    console.warn('GAS delete_samples failed:', err);
    return false;
  }
}

/**
 * Non-blocking real-time model push triggered after recompiling or toggling the model.
 */
export async function autoPushModelToGas(
  model: CompiledHandwritingModel,
  totalSampleCount: number
): Promise<boolean> {
  if (!isAutoPushToGasEnabled()) return false;
  const url = getStoredHwGasUrl();
  if (!url) return false;
  try {
    await pushModelOnlyToGas({ gasUrl: url, model, totalSampleCount });
    return true;
  } catch (err) {
    console.warn('GAS auto model push failed:', err);
    return false;
  }
}

/**
 * Clears all handwriting tabs via GAS (only called after explicit confirmation modal).
 */
export async function resetHandwritingSheetViaGas(gasUrl?: string): Promise<void> {
  const url = gasUrl ? normalizeGasUrl(gasUrl) : getStoredHwGasUrl();
  if (!url) throw new Error('GASウェブアプリURLが未設定です');
  await postToGas(url, { action: 'reset_all', updatedAt: Date.now() });
  setLastPushedSheetTimestamp(Date.now());
}

function parseModelFromGasResponse(
  meta: SheetRemoteMeta,
  protoRows: string[][],
  strokeRows: string[][]
): { model: CompiledHandwritingModel; prototypeCount: number; strokeExemplarCount: number } {
  const prototypesByChar: Record<string, CompiledShapePrototype[]> = {};
  let prototypeCount = 0;

  for (const r of protoRows) {
    const ch = String(r[0] ?? '').trim();
    if (!ch || ch === 'char' || ch.length !== 1) continue;
    const aspectVec = decodeVec(r[8]);
    const stretchVec = decodeVec(r[9]);
    const hogVec = decodeVec(r[10]);
    if (aspectVec.length === 0) continue;

    if (!prototypesByChar[ch]) prototypesByChar[ch] = [];
    prototypesByChar[ch].push({
      weight: Number(r[2]) || 1,
      aspectRatio: Number(r[3]) || 1,
      holes: Number(r[4]) || 0,
      hasAscender: r[5] === '1' || r[5] === 'true' || r[5] === (1 as any),
      hasDescender: r[6] === '1' || r[6] === 'true' || r[6] === (1 as any),
      isLower: r[7] === '1' || r[7] === 'true' || r[7] === (1 as any),
      aspectVec,
      stretchVec,
      hogVec,
    });
    prototypeCount++;
  }

  const strokeModelsByChar: Record<string, OrderedNormStroke[][]> = {};
  const strokeCountStatsByChar: Record<string, Record<number, number>> = {};
  let strokeExemplarCount = 0;

  for (const r of strokeRows) {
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

function parseSamplesFromGasRows(rows: string[][]): TrainingSample[] {
  const out: TrainingSample[] = [];
  for (const r of rows) {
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

let activePullPromise: Promise<PullSyncResult> | null = null;

/**
 * Fetches aggregated handwriting model (and optionally paginated raw samples) from GAS `doGet`,
 * stores it in IndexedDB, and hot-reloads the recognizer immediately on learner devices.
 */
export async function pullHandwritingDataFromGas(options?: {
  gasUrl?: string;
  force?: boolean;
  includeSamples?: boolean;
  minUpdatedAt?: number;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<PullSyncResult> {
  const url = options?.gasUrl ? normalizeGasUrl(options.gasUrl) : getStoredHwGasUrl();
  if (!url) {
    throw new Error('GASウェブアプリURLが未設定です');
  }
  const force = Boolean(options?.force);
  const includeSamples = Boolean(options?.includeSamples);
  const minUpdatedAt = options?.minUpdatedAt ?? 0;
  const onProgress = options?.onProgress;

  const run = async (): Promise<PullSyncResult> => {
    onProgress?.({ phase: 'GASから更新状況を確認中...', current: 8, total: 100, percent: 8 });
    const info = await fetchGasSheetInfo(url);
    const localPulledAt = Math.max(getLastPulledSheetTimestamp(), minUpdatedAt);

    if (!force && !includeSamples && info.meta.updatedAt > 0 && info.meta.updatedAt <= localPulledAt) {
      return {
        updated: false,
        skippedReason: 'すでに最新のデータです',
        spreadsheetTitle: info.spreadsheetTitle,
        sheetUrl: info.sheetUrl,
        remoteUpdatedAt: info.meta.updatedAt,
        sampleCount: info.meta.sampleCount,
        prototypeCount: info.meta.prototypeCount,
        strokeExemplarCount: info.meta.strokeExemplarCount,
        model: await loadCompiledModel(),
      };
    }

    onProgress?.({ phase: '学習済みモデルを受信中...', current: 25, total: 100, percent: 25 });
    const modelData = await getFromGas(url, { action: 'model' });
    if (modelData?.error) {
      throw new Error(`GASモデル取得エラー: ${modelData.error}`);
    }
    const remoteMeta = normalizeMeta(modelData?.meta || info.meta);
    const protoRows: string[][] = Array.isArray(modelData?.prototypes) ? modelData.prototypes : [];
    const strokeRows: string[][] = Array.isArray(modelData?.strokes) ? modelData.strokes : [];

    const { model, prototypeCount, strokeExemplarCount } = parseModelFromGasResponse(
      remoteMeta,
      protoRows,
      strokeRows
    );

    let pulledSampleCount = remoteMeta.sampleCount;
    if (includeSamples) {
      let offset = 0;
      let hasMore = true;
      const allSamples: TrainingSample[] = [];
      while (hasMore) {
        onProgress?.({
          phase: `手書きサンプルを受信中 (${allSamples.length.toLocaleString()}件)...`,
          current: allSamples.length,
          total: Math.max(1, remoteMeta.sampleCount),
          percent: Math.min(85, 40 + Math.round((allSamples.length / Math.max(1, remoteMeta.sampleCount)) * 45)),
        });
        const page = await getFromGas(url, {
          action: 'samples',
          offset,
          limit: SAMPLE_PULL_PAGE_SIZE,
        });
        if (page?.error) throw new Error(`GASサンプル取得エラー: ${page.error}`);
        const pageRows: string[][] = Array.isArray(page?.rows) ? page.rows : [];
        allSamples.push(...parseSamplesFromGasRows(pageRows));
        offset += pageRows.length;
        hasMore = Boolean(page?.hasMore) && pageRows.length > 0;
      }
      pulledSampleCount = allSamples.length;
      if (allSamples.length > 0) {
        onProgress?.({
          phase: `サンプル（${allSamples.length.toLocaleString()}件）を保存中...`,
          current: 90,
          total: 100,
          percent: 90,
        });
        const CHUNK = 1500;
        for (let i = 0; i < allSamples.length; i += CHUNK) {
          await saveTrainingSamplesBatch(allSamples.slice(i, i + CHUNK));
        }
      }
    }

    let finalModel: CompiledHandwritingModel | null = model;
    if (prototypeCount > 0) {
      await saveCompiledModel(model);
      setCustomHandwritingModel(model, 'sheets');
    } else if (includeSamples) {
      const localSamples = await loadAllTrainingSamples();
      if (localSamples.length > 0) {
        finalModel = await compileAndActivateModel(localSamples, onProgress, true);
      }
    } else {
      throw new Error('スプレッドシートに学習済みモデルデータが見つかりません。先に書き起こしを実行してください。');
    }

    if (remoteMeta.updatedAt > 0) {
      setLastPulledSheetTimestamp(remoteMeta.updatedAt);
    }

    onProgress?.({ phase: '受信・反映完了', current: 100, total: 100, percent: 100 });
    return {
      updated: true,
      spreadsheetTitle: info.spreadsheetTitle,
      sheetUrl: info.sheetUrl,
      remoteUpdatedAt: remoteMeta.updatedAt || Date.now(),
      sampleCount: pulledSampleCount,
      prototypeCount,
      strokeExemplarCount,
      model: finalModel,
    };
  };

  if (force || includeSamples) return run();
  if (activePullPromise) return activePullPromise;
  activePullPromise = run().finally(() => {
    activePullPromise = null;
  });
  return activePullPromise;
}

/** RFC-4180 CSV parser supporting quoted JSON cells and escaped double quotes (""). */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function buildPublishedTabCsvUrl(gid: string): string {
  return `${DEFAULT_HW_CSV_PUB_BASE}/pub?gid=${encodeURIComponent(gid)}&single=true&output=csv&_ts=${Date.now()}`;
}

async function fetchCsvText(url: string): Promise<string> {
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${url.includes('_ts=') ? '' : `${sep}_ts=${Date.now()}`}`, {
    method: 'GET',
    cache: 'no-cache',
    headers: { Accept: 'text/csv, text/plain, */*' },
  });
  if (!res.ok) {
    throw new Error(`公開CSV取得エラー: HTTP ${res.status}`);
  }
  return res.text();
}

function parseMetaFromCsv(csvText: string): SheetRemoteMeta {
  const rows = parseCsvRows(csvText);
  const raw: Record<string, string> = {};
  for (const r of rows) {
    const k = String(r[0] ?? '').trim();
    if (!k || k === 'key') continue;
    raw[k] = String(r[1] ?? '');
  }
  return normalizeMeta(raw);
}

/**
 * Fetches lightweight Meta + compiled model (ModelPrototypes + ModelStrokes) directly
 * from the published Google Sheets CSV URL (zero GAS execution quota on learner devices!).
 */
export async function pullHandwritingDataFromPublishedCsv(options?: {
  force?: boolean;
  includeSamples?: boolean;
  minUpdatedAt?: number;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<PullSyncResult> {
  const force = Boolean(options?.force);
  const includeSamples = Boolean(options?.includeSamples);
  const minUpdatedAt = options?.minUpdatedAt ?? 0;
  const onProgress = options?.onProgress;

  onProgress?.({ phase: '公開CSVで更新状況を確認中...', current: 10, total: 100, percent: 10 });
  const metaCsv = await fetchCsvText(DEFAULT_HW_CSV_PUB_URL);
  const remoteMeta = parseMetaFromCsv(metaCsv);
  const localPulledAt = Math.max(getLastPulledSheetTimestamp(), minUpdatedAt);

  if (!force && !includeSamples && remoteMeta.updatedAt > 0 && remoteMeta.updatedAt <= localPulledAt) {
    return {
      updated: false,
      skippedReason: 'すでに最新のデータです',
      remoteUpdatedAt: remoteMeta.updatedAt,
      sampleCount: remoteMeta.sampleCount,
      prototypeCount: remoteMeta.prototypeCount,
      strokeExemplarCount: remoteMeta.strokeExemplarCount,
      model: await loadCompiledModel(),
    };
  }

  onProgress?.({ phase: '公開CSVから学習済みモデルを取得中...', current: 30, total: 100, percent: 30 });
  const [protoCsv, strokeCsv] = await Promise.all([
    fetchCsvText(buildPublishedTabCsvUrl(DEFAULT_HW_CSV_GIDS.prototypes)),
    fetchCsvText(buildPublishedTabCsvUrl(DEFAULT_HW_CSV_GIDS.strokes)),
  ]);

  const protoRows = parseCsvRows(protoCsv).slice(1);
  const strokeRows = parseCsvRows(strokeCsv).slice(1);
  const { model, prototypeCount, strokeExemplarCount } = parseModelFromGasResponse(
    remoteMeta,
    protoRows,
    strokeRows
  );

  let pulledSampleCount = remoteMeta.sampleCount;
  if (includeSamples) {
    onProgress?.({ phase: '公開CSVから手書きサンプルを取得中...', current: 60, total: 100, percent: 60 });
    const samplesCsv = await fetchCsvText(buildPublishedTabCsvUrl(DEFAULT_HW_CSV_GIDS.samples));
    const parsedSamples = parseSamplesFromGasRows(parseCsvRows(samplesCsv).slice(1));
    pulledSampleCount = parsedSamples.length;
    if (parsedSamples.length > 0) {
      onProgress?.({
        phase: `サンプル（${parsedSamples.length.toLocaleString()}件）を保存中...`,
        current: 85,
        total: 100,
        percent: 85,
      });
      const CHUNK = 1500;
      for (let i = 0; i < parsedSamples.length; i += CHUNK) {
        await saveTrainingSamplesBatch(parsedSamples.slice(i, i + CHUNK));
      }
    }
  }

  let finalModel: CompiledHandwritingModel | null = model;
  if (prototypeCount > 0) {
    await saveCompiledModel(model);
    setCustomHandwritingModel(model, 'sheets');
  } else if (includeSamples) {
    const localSamples = await loadAllTrainingSamples();
    if (localSamples.length > 0) {
      finalModel = await compileAndActivateModel(localSamples, onProgress, true);
    }
  } else {
    throw new Error('公開CSVに学習済みモデルデータ（ModelPrototypes）が見つかりません。');
  }

  if (remoteMeta.updatedAt > 0) {
    setLastPulledSheetTimestamp(remoteMeta.updatedAt);
  }

  onProgress?.({ phase: '受信・反映完了', current: 100, total: 100, percent: 100 });
  return {
    updated: true,
    remoteUpdatedAt: remoteMeta.updatedAt || Date.now(),
    sampleCount: pulledSampleCount,
    prototypeCount,
    strokeExemplarCount,
    model: finalModel,
  };
}

/**
 * Convenience learner-device sync helper.
 * Reads from the published Google Sheets CSV URL first (minimal bandwidth & zero GAS quota),
 * falling back to GAS doGet only if published CSV fails.
 */
export async function syncHandwritingModelFromGas(
  force = false,
  minUpdatedAt = 0
): Promise<PullSyncResult | null> {
  try {
    return await pullHandwritingDataFromPublishedCsv({
      force,
      includeSamples: false,
      minUpdatedAt,
    });
  } catch (csvErr) {
    const url = getStoredHwGasUrl();
    if (!url) throw csvErr;
    return pullHandwritingDataFromGas({
      gasUrl: url,
      force,
      includeSamples: false,
      minUpdatedAt,
    });
  }
}

const LEARNER_AUTO_CONTRIBUTE_KEY = 'leapest_hw_learner_auto_contribute_v1';
const LEARNER_QUEUE_KEY = 'leapest_hw_learner_pending_queue_v1';
const LEARNER_SENT_COUNT_KEY = 'leapest_hw_learner_sent_count_v1';
const MAX_LEARNER_QUEUE = 400;
const LEARNER_FLUSH_BATCH = 35;

let learnerFlushInFlight: Promise<{ sent: number; remaining: number }> | null = null;

function roundLearnerVec(vec: ArrayLike<number>): number[] {
  return Array.from(vec, v => Math.round(v * 1000) / 1000);
}

function makeLearnerSampleId(label: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `l_${label}_${Date.now().toString(36)}_${rand}`;
}

export function isLearnerAutoContributeEnabled(): boolean {
  try {
    const raw = localStorage.getItem(LEARNER_AUTO_CONTRIBUTE_KEY);
    if (raw === null) return false;
    return raw === '1';
  } catch {
    return false;
  }
}

export function setLearnerAutoContributeEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(LEARNER_AUTO_CONTRIBUTE_KEY, enabled ? '1' : '0');
  } catch {}
}

export function getLearnerContributedCount(): number {
  try {
    return Math.max(0, Number(localStorage.getItem(LEARNER_SENT_COUNT_KEY)) || 0);
  } catch {
    return 0;
  }
}

function addLearnerContributedCount(delta: number): number {
  const next = getLearnerContributedCount() + Math.max(0, delta);
  try {
    localStorage.setItem(LEARNER_SENT_COUNT_KEY, String(next));
  } catch {}
  return next;
}

function loadLearnerPendingQueue(): TrainingSample[] {
  try {
    const raw = localStorage.getItem(LEARNER_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TrainingSample[]) : [];
  } catch {
    return [];
  }
}

function saveLearnerPendingQueue(queue: TrainingSample[]): void {
  try {
    const trimmed = queue.length > MAX_LEARNER_QUEUE ? queue.slice(-MAX_LEARNER_QUEUE) : queue;
    localStorage.setItem(LEARNER_QUEUE_KEY, JSON.stringify(trimmed));
  } catch {}
}

export function getLearnerPendingQueueCount(): number {
  return loadLearnerPendingQueue().length;
}

export function buildLearnerSampleFromFeatures(
  label: string,
  feats: ExtractedCharFeatures
): TrainingSample {
  return {
    id: makeLearnerSampleId(label),
    label,
    source: 'manual',
    createdAt: Date.now(),
    aspectVec: roundLearnerVec(feats.aspectVec),
    stretchVec: roundLearnerVec(feats.stretchVec),
    hogVec: roundLearnerVec(feats.hogVec),
    aspectRatio: Math.round(feats.aspectRatio * 1000) / 1000,
    holes: feats.holes,
    orderedStrokes: feats.orderedStrokes,
    strokeCount: feats.strokeCount,
    hasUpperDot: feats.hasUpperDot,
    hasCrossbar: feats.hasCrossbar,
  };
}

/**
 * Flushes pending learner handwriting samples to the dedicated spreadsheet via GAS `append_samples`.
 * Safe for concurrent learners thanks to GAS LockService, and never overwrites Meta counts.
 */
export async function flushLearnerSampleQueue(): Promise<{ sent: number; remaining: number }> {
  if (learnerFlushInFlight) return learnerFlushInFlight;

  const url = getStoredHwGasUrl();
  if (!url) {
    return { sent: 0, remaining: getLearnerPendingQueueCount() };
  }

  learnerFlushInFlight = (async () => {
    let totalSent = 0;
    try {
      while (true) {
        const current = loadLearnerPendingQueue();
        if (current.length === 0) break;

        const batch = current.slice(0, LEARNER_FLUSH_BATCH);
        const rows = batch.map(s => buildSampleRow(s));

        await postToGas(url, {
          action: 'append_samples',
          rows,
          updatedAt: Date.now(),
        });

        const sentIds = new Set(batch.map(s => s.id));
        const latestQueue = loadLearnerPendingQueue();
        const remainingQueue = latestQueue.filter(s => !sentIds.has(s.id));
        saveLearnerPendingQueue(remainingQueue);

        totalSent += batch.length;
        addLearnerContributedCount(batch.length);

        if (remainingQueue.length === 0) break;
        await delay(300);
      }
    } catch (err) {
      console.warn('Learner GAS append_samples failed (kept in queue):', err);
    }
    return { sent: totalSent, remaining: getLearnerPendingQueueCount() };
  })();

  try {
    return await learnerFlushInFlight;
  } finally {
    learnerFlushInFlight = null;
  }
}

export async function enqueueAndFlushLearnerSamples(
  samples: TrainingSample[]
): Promise<{ sent: number; remaining: number; totalContributed: number }> {
  if (samples.length === 0) {
    return {
      sent: 0,
      remaining: getLearnerPendingQueueCount(),
      totalContributed: getLearnerContributedCount(),
    };
  }
  const current = loadLearnerPendingQueue();
  saveLearnerPendingQueue([...current, ...samples]);
  const res = await flushLearnerSampleQueue();
  return {
    ...res,
    totalContributed: getLearnerContributedCount(),
  };
}

export async function submitLearnerSingleCharSample(
  label: string,
  strokes: HandwritingStroke[]
): Promise<{
  ok: boolean;
  sent: number;
  remaining: number;
  totalContributed: number;
  firestoreSent?: number;
  firestoreRemaining?: number;
  sheetsEnabled?: boolean;
}> {
  const feats = extractFeaturesFromStrokes(strokes);
  if (!feats || !label || label.length !== 1) {
    return {
      ok: false,
      sent: 0,
      remaining: getLearnerPendingQueueCount(),
      totalContributed: getLearnerContributedCount(),
    };
  }
  const sample = buildLearnerSampleFromFeatures(label, feats);
  const sheetsRes = await enqueueAndFlushLearnerSamples([sample]);
  return {
    ok: true,
    sent: sheetsRes.sent,
    remaining: sheetsRes.remaining,
    totalContributed: sheetsRes.totalContributed,
    firestoreSent: 0,
    firestoreRemaining: 0,
    sheetsEnabled: true,
  };
}

export interface SubmitLearnerWordResult {
  matched: boolean;
  expectedCount: number;
  clusterCount: number;
  extractedCount: number;
  sent: number;
  remaining: number;
  totalContributed: number;
  firestoreSent?: number;
  firestoreRemaining?: number;
  sheetsEnabled?: boolean;
}

export async function submitLearnerWordSamples(
  strokes: HandwritingStroke[],
  rows: RulingRowGeometry[],
  expectedWord: string
): Promise<SubmitLearnerWordResult> {
  const extracted = extractLabeledCharSamplesFromWord(strokes, rows, expectedWord);
  if (!extracted.matched || extracted.items.length === 0) {
    return {
      matched: false,
      expectedCount: extracted.expectedCount,
      clusterCount: extracted.clusterCount,
      extractedCount: 0,
      sent: 0,
      remaining: getLearnerPendingQueueCount(),
      totalContributed: getLearnerContributedCount(),
    };
  }
  const samples = extracted.items.map(item =>
    buildLearnerSampleFromFeatures(item.label, item.features)
  );
  const sheetsRes = await enqueueAndFlushLearnerSamples(samples);
  return {
    matched: true,
    expectedCount: extracted.expectedCount,
    clusterCount: extracted.clusterCount,
    extractedCount: samples.length,
    sent: sheetsRes.sent,
    remaining: sheetsRes.remaining,
    totalContributed: sheetsRes.totalContributed,
    firestoreSent: 0,
    firestoreRemaining: 0,
    sheetsEnabled: true,
  };
}

/**
 * Active-learning 1-tap correction save: saves the corrected character strokes locally
 * and pushes strictly to Google Sheets (NEVER writes automatically to Firestore).
 */
export async function addActiveLearningCorrectionSample(
  label: string,
  strokes: HandwritingStroke[]
): Promise<{
  ok: boolean;
  sheetSynced: boolean;
  sample: TrainingSample | null;
  error?: string;
}> {
  const cleanLabel = label.trim().slice(0, 1);
  if (!cleanLabel || !/[A-Za-z]/.test(cleanLabel)) {
    return { ok: false, sheetSynced: false, sample: null, error: '有効な英字1文字を指定してください' };
  }
  const feats = extractFeaturesFromStrokes(strokes);
  if (!feats) {
    return { ok: false, sheetSynced: false, sample: null, error: 'ストローク特徴を抽出できませんでした' };
  }
  const round = (vec: ArrayLike<number>, digits = 3): number[] => {
    const f = Math.pow(10, digits);
    const out = new Array<number>(vec.length);
    for (let i = 0; i < vec.length; i++) out[i] = Math.round(vec[i] * f) / f;
    return out;
  };
  const sample: TrainingSample = {
    id: `corr_${cleanLabel}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    label: cleanLabel,
    source: 'manual',
    createdAt: Date.now(),
    aspectVec: round(feats.aspectVec),
    stretchVec: round(feats.stretchVec),
    hogVec: round(feats.hogVec),
    aspectRatio: Math.round(feats.aspectRatio * 1000) / 1000,
    holes: feats.holes,
    orderedStrokes: feats.orderedStrokes,
    strokeCount: feats.strokeCount,
    hasUpperDot: feats.hasUpperDot,
    hasCrossbar: feats.hasCrossbar,
  };

  try {
    await saveTrainingSamplesBatch([sample]);
  } catch (err) {
    console.warn('Local correction save failed:', err);
  }

  let sheetSynced = false;
  if (getStoredHwGasUrl()) {
    sheetSynced = await syncSampleAddedToGas(sample);
  }
  if (!sheetSynced) {
    await enqueueAndFlushLearnerSamples([sample]).catch(() => {});
  }

  return { ok: true, sheetSynced, sample };
}

export interface MigrateSheetsToFirestoreResult {
  pulledSamples: number;
  uploadedSamples: number;
  skippedSamples: number;
  prototypeCount: number;
  writtenModelShards: number;
  skippedModelShards: number;
  sourceUsed: 'gas' | 'csv';
}

/**
 * Admin-only explicit migration: pulls Meta + Model + Samples from Google Sheets
 * (via GAS first, falling back to published CSV), then uploads to Firebase Firestore.
 * Never invoked automatically.
 */
export async function migrateSheetsToFirestore(options?: {
  gasUrl?: string;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<MigrateSheetsToFirestoreResult> {
  const onProgress = options?.onProgress;
  const fsMod = await import('./handwritingFirestore');

  const isAdmin = await fsMod.isCurrentUserFirestoreAdmin();
  if (!isAdmin) {
    throw new Error('スプレッドシート → Firebase の移行には管理者アカウントでのログインが必要です。');
  }

  const gasUrl = options?.gasUrl ? normalizeGasUrl(options.gasUrl) : getStoredHwGasUrl();
  let sourceUsed: 'gas' | 'csv' = 'gas';
  let pulledSamples = 0;

  onProgress?.({ phase: 'スプレッドシートから全データを受信中...', current: 5, total: 100, percent: 5 });
  try {
    if (!gasUrl) throw new Error('GAS URL未設定');
    const gasRes = await pullHandwritingDataFromGas({
      gasUrl,
      force: true,
      includeSamples: true,
      onProgress: p =>
        onProgress?.({
          phase: `[1/3 シート読込] ${p.phase}`,
          current: p.current,
          total: p.total,
          percent: Math.round(p.percent * 0.4),
        }),
    });
    pulledSamples = gasRes.sampleCount;
  } catch (gasErr) {
    console.warn('GAS pull failed during migration, falling back to published CSV:', gasErr);
    sourceUsed = 'csv';
    const csvRes = await pullHandwritingDataFromPublishedCsv({
      force: true,
      includeSamples: true,
      onProgress: p =>
        onProgress?.({
          phase: `[1/3 CSV読込] ${p.phase}`,
          current: p.current,
          total: p.total,
          percent: Math.round(p.percent * 0.4),
        }),
    });
    pulledSamples = csvRes.sampleCount;
  }

  const [allSamples, localModel] = await Promise.all([
    loadAllTrainingSamples(),
    loadCompiledModel(),
  ]);

  let uploadedSamples = 0;
  let skippedSamples = 0;
  if (allSamples.length > 0) {
    onProgress?.({
      phase: `[2/3 Firestore送信] サンプル ${allSamples.length.toLocaleString()}件を移行中...`,
      current: 0,
      total: allSamples.length,
      percent: 42,
    });
    const batchRes = await fsMod.pushSamplesBatchToFirestore(allSamples, p =>
      onProgress?.({
        phase: `[2/3 Firestore送信] ${p.phase}`,
        current: p.current,
        total: p.total,
        percent: 42 + Math.round(p.percent * 0.4),
      })
    );
    uploadedSamples = batchRes.uploaded;
    skippedSamples = batchRes.skipped;
  }

  let prototypeCount = 0;
  let writtenModelShards = 0;
  let skippedModelShards = 0;
  if (localModel) {
    onProgress?.({
      phase: '[3/3 Firestore公開] 認識モデルを移行中...',
      current: 0,
      total: 100,
      percent: 85,
    });
    const mRes = await fsMod.pushModelToFirestore({
      model: localModel,
      sampleCount: Math.max(allSamples.length, pulledSamples),
      onProgress: p =>
        onProgress?.({
          phase: `[3/3 Firestore公開] ${p.phase}`,
          current: p.current,
          total: p.total,
          percent: 85 + Math.round(p.percent * 0.15),
        }),
    });
    prototypeCount = mRes.prototypeCount;
    writtenModelShards = mRes.writtenShards;
    skippedModelShards = mRes.skippedShards;
  }

  onProgress?.({ phase: '移行完了', current: 100, total: 100, percent: 100 });
  return {
    pulledSamples,
    uploadedSamples,
    skippedSamples,
    prototypeCount,
    writtenModelShards,
    skippedModelShards,
    sourceUsed,
  };
}

/**
 * Starts real-time polling + visibility-change sync on learner devices.
 * Checks published CSV Meta (falling back to GAS Meta) on startup, tab return, and every 60 seconds while visible.
 * Also retries any queued learner handwriting samples to Google Sheets in the background.
 */
export function startHandwritingGasAutoSync(
  onUpdated?: (res: PullSyncResult) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  applyHwGasUrlFromLocation();

  const checkNow = () => {
    if (getLearnerPendingQueueCount() > 0 && getStoredHwGasUrl()) {
      flushLearnerSampleQueue().catch(() => {});
    }
    if (!isAutoPullFromSheetEnabled()) return;
    if (!DEFAULT_HW_CSV_PUB_URL && !getStoredHwGasUrl()) return;
    syncHandwritingModelFromGas(false)
      .then(res => {
        if (res?.updated) onUpdated?.(res);
      })
      .catch(() => {
        // Keep existing cached IndexedDB model active if offline
      });
  };

  checkNow();

  const intervalId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      checkNow();
    }
  }, 60_000);

  const onVis = () => {
    if (document.visibilityState === 'visible') {
      checkNow();
    }
  };
  document.addEventListener('visibilitychange', onVis);

  return () => {
    window.clearInterval(intervalId);
    document.removeEventListener('visibilitychange', onVis);
  };
}

/**
 * Dedicated Google Apps Script (GAS) source code to paste into a brand-new spreadsheet
 * SEPARATE from Leap words & ranking.
 */
export function getHandwritingGasScriptTemplate(): string {
  return `// === Leapest 手書きアルファベット学習データ専用 Google Apps Script (GAS) ===
// ※ Leap words や 週間ランキングとは「別」の新規スプレッドシートに貼り付けてください。
// 公開設定: デプロイ > 新しいデプロイ > 種類: ウェブアプリ
//   - 次のユーザーとして実行: 自分
//   - アクセスできるユーザー: 全員

var TAB_META = "Meta";
var TAB_PROTOS = "ModelPrototypes";
var TAB_STROKES = "ModelStrokes";
var TAB_SAMPLES = "Samples";

var PROTO_HEADERS = [
  "char", "protoIndex", "weight", "aspectRatio", "holes",
  "hasAscender", "hasDescender", "isLower", "aspectVec", "stretchVec", "hogVec"
];

var STROKE_HEADERS = [
  "char", "strokeCountStats", "exemplarCount", "exemplarsJson"
];

var SAMPLE_HEADERS = [
  "id", "label", "source", "createdAt", "aspectRatio", "holes",
  "strokeCount", "hasUpperDot", "hasCrossbar", "aspectVec", "stretchVec", "hogVec", "orderedStrokes"
];

function ensureSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight("bold")
      .setBackground("#5B3CA6")
      .setFontColor("#FFFFFF");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function ensureAllTabs_(ss) {
  var meta = ensureSheet_(ss, TAB_META, ["key", "value"]);
  var protos = ensureSheet_(ss, TAB_PROTOS, PROTO_HEADERS);
  var strokes = ensureSheet_(ss, TAB_STROKES, STROKE_HEADERS);
  var samples = ensureSheet_(ss, TAB_SAMPLES, SAMPLE_HEADERS);
  return { meta: meta, protos: protos, strokes: strokes, samples: samples };
}

function clearAndInit_(sheet, headers) {
  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length)
    .setFontWeight("bold")
    .setBackground("#5B3CA6")
    .setFontColor("#FFFFFF");
  sheet.setFrozenRows(1);
}

function readMetaMap_(sheet) {
  var lastRow = sheet.getLastRow();
  var out = {};
  if (lastRow <= 1) return out;
  var vals = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (var i = 0; i < vals.length; i++) {
    var k = String(vals[i][0] || "").trim();
    if (k) out[k] = String(vals[i][1] === undefined || vals[i][1] === null ? "" : vals[i][1]);
  }
  return out;
}

function writeMetaMap_(sheet, map) {
  var keys = [
    "version", "updatedAt", "updatedAtIso", "sampleCount",
    "manualCount", "syntheticCount", "importedCount",
    "modelEnabled", "modelLastTrainedAt", "totalSamplesTrained",
    "prototypeCount", "strokeExemplarCount"
  ];
  var rows = [["key", "value"]];
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    rows.push([k, map[k] !== undefined ? String(map[k]) : ""]);
  }
  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, 2).setValues(rows);
  sheet.getRange(1, 1, 1, 2)
    .setFontWeight("bold")
    .setBackground("#5B3CA6")
    .setFontColor("#FFFFFF");
  sheet.setFrozenRows(1);
}

function parseMetaObj_(raw) {
  return {
    version: Number(raw.version) || 1,
    updatedAt: Number(raw.updatedAt) || 0,
    updatedAtIso: String(raw.updatedAtIso || ""),
    sampleCount: Number(raw.sampleCount) || 0,
    manualCount: Number(raw.manualCount) || 0,
    syntheticCount: Number(raw.syntheticCount) || 0,
    importedCount: Number(raw.importedCount) || 0,
    modelEnabled: raw.modelEnabled !== "0" && raw.modelEnabled !== false && raw.modelEnabled !== 0,
    modelLastTrainedAt: Number(raw.modelLastTrainedAt) || 0,
    totalSamplesTrained: Number(raw.totalSamplesTrained) || 0,
    prototypeCount: Number(raw.prototypeCount) || 0,
    strokeExemplarCount: Number(raw.strokeExemplarCount) || 0
  };
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tabs = ensureAllTabs_(ss);
    var action = String((e && e.parameter && e.parameter.action) || "meta");
    var metaObj = parseMetaObj_(readMetaMap_(tabs.meta));

    if (action === "meta" || action === "status") {
      return jsonResponse_({
        status: "ok",
        spreadsheetId: ss.getId(),
        spreadsheetTitle: ss.getName(),
        sheetUrl: ss.getUrl(),
        meta: metaObj
      });
    }

    if (action === "model") {
      var pLast = tabs.protos.getLastRow();
      var sLast = tabs.strokes.getLastRow();
      var protoRows = pLast > 1 ? tabs.protos.getRange(2, 1, pLast - 1, PROTO_HEADERS.length).getValues() : [];
      var strokeRows = sLast > 1 ? tabs.strokes.getRange(2, 1, sLast - 1, STROKE_HEADERS.length).getValues() : [];
      return jsonResponse_({
        status: "ok",
        meta: metaObj,
        prototypes: protoRows,
        strokes: strokeRows
      });
    }

    if (action === "samples") {
      var offset = Math.max(0, Number(e.parameter.offset) || 0);
      var limit = Math.min(800, Math.max(1, Number(e.parameter.limit) || 400));
      var totalRows = Math.max(0, tabs.samples.getLastRow() - 1);
      var rows = [];
      if (offset < totalRows) {
        var count = Math.min(limit, totalRows - offset);
        rows = tabs.samples.getRange(2 + offset, 1, count, SAMPLE_HEADERS.length).getValues();
      }
      return jsonResponse_({
        status: "ok",
        total: totalRows,
        offset: offset,
        limit: limit,
        hasMore: offset + rows.length < totalRows,
        rows: rows
      });
    }

    return jsonResponse_({ error: "unknown action: " + action });
  } catch (err) {
    return jsonResponse_({ error: String(err) });
  }
}

function appendRows_(sheet, rows) {
  if (!rows || rows.length === 0) return;
  var startRow = Math.max(2, sheet.getLastRow() + 1);
  sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tabs = ensureAllTabs_(ss);
    var data = JSON.parse(e.postData.contents);
    var action = String(data.action || "");

    if (action === "begin_sync") {
      clearAndInit_(tabs.protos, PROTO_HEADERS);
      clearAndInit_(tabs.strokes, STROKE_HEADERS);
      clearAndInit_(tabs.samples, SAMPLE_HEADERS);
      return jsonResponse_({ status: "ok", action: action });
    }

    if (action === "begin_model_sync") {
      clearAndInit_(tabs.protos, PROTO_HEADERS);
      clearAndInit_(tabs.strokes, STROKE_HEADERS);
      return jsonResponse_({ status: "ok", action: action });
    }

    if (action === "append_prototypes") {
      appendRows_(tabs.protos, data.rows || []);
      return jsonResponse_({ status: "ok", count: (data.rows || []).length });
    }

    if (action === "append_strokes") {
      appendRows_(tabs.strokes, data.rows || []);
      return jsonResponse_({ status: "ok", count: (data.rows || []).length });
    }

    if (action === "append_samples") {
      appendRows_(tabs.samples, data.rows || []);
      return jsonResponse_({ status: "ok", count: (data.rows || []).length });
    }

    if (action === "finish_sync" || action === "finish_model_sync") {
      var m = data.meta || {};
      var now = Number(m.updatedAt) || Date.now();
      writeMetaMap_(tabs.meta, {
        version: m.version || 1,
        updatedAt: now,
        updatedAtIso: new Date(now).toISOString(),
        sampleCount: Math.max(0, tabs.samples.getLastRow() - 1),
        manualCount: m.manualCount !== undefined ? m.manualCount : readMetaMap_(tabs.meta).manualCount || 0,
        syntheticCount: m.syntheticCount !== undefined ? m.syntheticCount : readMetaMap_(tabs.meta).syntheticCount || 0,
        importedCount: m.importedCount !== undefined ? m.importedCount : readMetaMap_(tabs.meta).importedCount || 0,
        modelEnabled: m.modelEnabled === false ? "0" : "1",
        modelLastTrainedAt: m.modelLastTrainedAt || now,
        totalSamplesTrained: m.totalSamplesTrained || Math.max(0, tabs.samples.getLastRow() - 1),
        prototypeCount: Math.max(0, tabs.protos.getLastRow() - 1),
        strokeExemplarCount: m.strokeExemplarCount !== undefined ? m.strokeExemplarCount : 0
      });
      return jsonResponse_({ status: "ok", action: action, updatedAt: now });
    }

    if (action === "upsert_sample") {
      var row = data.row;
      if (!row || !row[0]) return jsonResponse_({ error: "invalid row" });
      var targetId = String(row[0]);
      var lastRow = tabs.samples.getLastRow();
      var found = -1;
      if (lastRow > 1) {
        var ids = tabs.samples.getRange(2, 1, lastRow - 1, 1).getValues();
        for (var i = 0; i < ids.length; i++) {
          if (String(ids[i][0]) === targetId) {
            found = i + 2;
            break;
          }
        }
      }
      if (found > 0) {
        tabs.samples.getRange(found, 1, 1, row.length).setValues([row]);
      } else {
        tabs.samples.getRange(Math.max(2, lastRow + 1), 1, 1, row.length).setValues([row]);
      }
      var curMeta = readMetaMap_(tabs.meta);
      var ts = Number(data.updatedAt) || Date.now();
      curMeta.updatedAt = ts;
      curMeta.updatedAtIso = new Date(ts).toISOString();
      curMeta.sampleCount = Math.max(0, tabs.samples.getLastRow() - 1);
      writeMetaMap_(tabs.meta, curMeta);
      return jsonResponse_({ status: "ok", id: targetId });
    }

    if (action === "delete_samples") {
      var idList = data.ids || [];
      if (idList.length > 0 && tabs.samples.getLastRow() > 1) {
        var delSet = {};
        for (var j = 0; j < idList.length; j++) delSet[String(idList[j])] = true;
        var sLastRow = tabs.samples.getLastRow();
        var sValues = tabs.samples.getRange(2, 1, sLastRow - 1, SAMPLE_HEADERS.length).getValues();
        var kept = [];
        for (var k = 0; k < sValues.length; k++) {
          if (!delSet[String(sValues[k][0])]) kept.push(sValues[k]);
        }
        clearAndInit_(tabs.samples, SAMPLE_HEADERS);
        if (kept.length > 0) {
          tabs.samples.getRange(2, 1, kept.length, SAMPLE_HEADERS.length).setValues(kept);
        }
      }
      var dMeta = readMetaMap_(tabs.meta);
      var dTs = Number(data.updatedAt) || Date.now();
      dMeta.updatedAt = dTs;
      dMeta.updatedAtIso = new Date(dTs).toISOString();
      dMeta.sampleCount = Math.max(0, tabs.samples.getLastRow() - 1);
      writeMetaMap_(tabs.meta, dMeta);
      return jsonResponse_({ status: "ok" });
    }

    if (action === "reset_all") {
      clearAndInit_(tabs.protos, PROTO_HEADERS);
      clearAndInit_(tabs.strokes, STROKE_HEADERS);
      clearAndInit_(tabs.samples, SAMPLE_HEADERS);
      var rTs = Number(data.updatedAt) || Date.now();
      writeMetaMap_(tabs.meta, {
        version: 1,
        updatedAt: rTs,
        updatedAtIso: new Date(rTs).toISOString(),
        sampleCount: 0,
        manualCount: 0,
        syntheticCount: 0,
        importedCount: 0,
        modelEnabled: "0",
        modelLastTrainedAt: rTs,
        totalSamplesTrained: 0,
        prototypeCount: 0,
        strokeExemplarCount: 0
      });
      return jsonResponse_({ status: "ok" });
    }

    return jsonResponse_({ error: "unknown action: " + action });
  } catch (err) {
    return jsonResponse_({ error: String(err) });
  } finally {
    lock.releaseLock();
  }
}`;
}
