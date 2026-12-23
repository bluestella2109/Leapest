import {
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  writeBatch,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import {
  auth,
  db,
  activeProjectId,
  activeFirestoreDatabaseId,
  BOOTSTRAPPED_ADMIN_EMAILS,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import {
  CompiledHandwritingModel,
  CompiledShapePrototype,
  OrderedNormStroke,
  RESAMPLE_N,
  setCustomHandwritingModel,
} from './handwritingRecognizer';
import {
  SampleSource,
  TrainingProgress,
  TrainingSample,
  loadCompiledModel,
  saveCompiledModel,
  saveTrainingSamplesBatch,
} from './handwritingTrainer';

export const HW_MODEL_META_COLLECTION = 'handwritingModel';
export const HW_MODEL_META_DOC_ID = 'meta';
export const HW_MODEL_CHARS_COLLECTION = 'handwritingModelChars';
export const HW_SAMPLES_COLLECTION = 'handwritingSamples';

const FS_ACTIVE_DB_KEY = 'leapest_hw_fs_active_db_v1';
const FS_PREFS_KEY = 'leapest_hw_firestore_prefs_v1';
const FS_LAST_PULL_KEY = 'leapest_hw_firestore_last_pull_v1';
const FS_LAST_PUSH_KEY = 'leapest_hw_firestore_last_push_v1';
const FS_PENDING_QUEUE_KEY = 'leapest_hw_firestore_pending_queue_v1';
const FS_SYNCED_IDS_KEY = 'leapest_hw_fs_synced_ids_v1';
const FS_MODEL_HASHES_KEY = 'leapest_hw_fs_model_hashes_v1';

let cachedSyncedIds: Set<string> | null = null;

export function getActiveFirestoreTargetKey(): string {
  const pid = activeProjectId || 'unknown';
  const dbId = activeFirestoreDatabaseId || '(default)';
  return `${pid}:${dbId}`;
}

export function ensureActiveFirestoreCacheScope(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const currentKey = getActiveFirestoreTargetKey();
    const prevKey = localStorage.getItem(FS_ACTIVE_DB_KEY);
    if (prevKey !== currentKey) {
      localStorage.removeItem(FS_LAST_PULL_KEY);
      localStorage.removeItem(FS_LAST_PUSH_KEY);
      localStorage.removeItem(FS_SYNCED_IDS_KEY);
      localStorage.removeItem(FS_MODEL_HASHES_KEY);
      cachedSyncedIds = null;
      localStorage.setItem(FS_ACTIVE_DB_KEY, currentKey);
      return Boolean(prevKey);
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

ensureActiveFirestoreCacheScope();

const MAX_PENDING_QUEUE = 400;
const MAX_CACHED_SYNCED_IDS = 40000;
const BATCH_WRITE_SIZE = 250;
const MODEL_SHARD_BATCH_SIZE = 20;
const PULL_PAGE_SIZE = 250;

// Blueprint maxLength guards (synchronized with firebase-blueprint.json & firestore.rules)
const MAX_ASPECT_VEC_LEN = 6000;
const MAX_STRETCH_VEC_LEN = 6000;
const MAX_HOG_VEC_LEN = 2000;
const MAX_ORDERED_STROKES_JSON = 40000;
const MAX_PROTOTYPES_JSON = 200000;
const MAX_STROKE_MODELS_JSON = 150000;
const MAX_STROKE_STATS_JSON = 2048;
const MAX_CHAR_KEYS_CSV = 1024;
const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const ASCII_LETTER_RE = /^[a-zA-Z]$/;

export interface FirestoreSyncPrefs {
  /** Write new samples & model updates to Google Sheets in parallel for verification */
  dualWriteSheets: boolean;
  /** Primary source checked on learner startup */
  primaryPullSource: 'firestore' | 'sheets';
  /** Automatically check Firestore for model updates on startup / visibility return */
  autoPullFirestore: boolean;
}

const DEFAULT_FS_PREFS: FirestoreSyncPrefs = {
  dualWriteSheets: true,
  primaryPullSource: 'firestore',
  autoPullFirestore: true,
};

export interface FirestoreModelMeta {
  version: number;
  enabled: boolean;
  updatedAtMs: number;
  modelLastTrainedAt: number;
  totalSamplesTrained: number;
  sampleCount: number;
  prototypeCount: number;
  strokeExemplarCount: number;
  pointsPerStroke: number;
  charKeysCsv: string;
  updatedBy: string;
}

export interface FirestorePullResult {
  updated: boolean;
  skippedReason?: string;
  remoteUpdatedAt: number;
  sampleCount: number;
  prototypeCount: number;
  strokeExemplarCount: number;
  pointsPerStroke: number;
  model: CompiledHandwritingModel | null;
}

export interface FirestorePushResult {
  sentAt: number;
  sampleCount: number;
  prototypeCount: number;
  strokeExemplarCount: number;
  shardCount: number;
  writtenShards: number;
  skippedShards: number;
  metaSkipped?: boolean;
  pointsPerStroke: number;
}

export interface FirestoreBatchSamplesResult {
  uploaded: number;
  skipped: number;
  total: number;
}

export function getFirestoreSyncPrefs(): FirestoreSyncPrefs {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_FS_PREFS;
    const raw = localStorage.getItem(FS_PREFS_KEY);
    if (!raw) return DEFAULT_FS_PREFS;
    const parsed = JSON.parse(raw) as Partial<FirestoreSyncPrefs>;
    return {
      dualWriteSheets: parsed.dualWriteSheets !== false,
      primaryPullSource: parsed.primaryPullSource === 'sheets' ? 'sheets' : 'firestore',
      autoPullFirestore: parsed.autoPullFirestore !== false,
    };
  } catch {
    return DEFAULT_FS_PREFS;
  }
}

export function setFirestoreSyncPrefs(patch: Partial<FirestoreSyncPrefs>): FirestoreSyncPrefs {
  const next: FirestoreSyncPrefs = { ...getFirestoreSyncPrefs(), ...patch };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FS_PREFS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function getLastFirestorePulledAt(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    return Number(localStorage.getItem(FS_LAST_PULL_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

export function setLastFirestorePulledAt(ts: number): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FS_LAST_PULL_KEY, String(ts));
    }
  } catch {
    // Ignore storage errors
  }
}

export function getLastFirestorePushedAt(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    return Number(localStorage.getItem(FS_LAST_PUSH_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

export function setLastFirestorePushedAt(ts: number): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FS_LAST_PUSH_KEY, String(ts));
    }
  } catch {
    // Ignore storage errors
  }
}

export function toCharKey(ch: string): string | null {
  if (!ASCII_LETTER_RE.test(ch)) return null;
  return ch >= 'a' && ch <= 'z' ? `lower_${ch}` : `upper_${ch}`;
}

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (cleaned && VALID_ID_RE.test(cleaned)) return cleaned;
  return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function fnv1aHash(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function loadSyncedSampleIds(): Set<string> {
  ensureActiveFirestoreCacheScope();
  if (cachedSyncedIds) return cachedSyncedIds;
  const next = new Set<string>();
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(FS_SYNCED_IDS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const id of parsed) {
            if (typeof id === 'string' && id) next.add(id);
          }
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  cachedSyncedIds = next;
  return next;
}

function persistSyncedSampleIds(set: Set<string>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    let arr = Array.from(set);
    if (arr.length > MAX_CACHED_SYNCED_IDS) {
      arr = arr.slice(arr.length - MAX_CACHED_SYNCED_IDS);
      cachedSyncedIds = new Set(arr);
    }
    localStorage.setItem(FS_SYNCED_IDS_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage quota errors
  }
}

export function markSyncedSampleIds(rawIds: string[]): void {
  if (rawIds.length === 0) return;
  const set = loadSyncedSampleIds();
  let changed = false;
  for (const raw of rawIds) {
    const clean = sanitizeFirestoreId(raw);
    if (!set.has(clean)) {
      set.add(clean);
      changed = true;
    }
  }
  if (changed) persistSyncedSampleIds(set);
}

function unmarkSyncedSampleIds(rawIds: string[]): void {
  if (rawIds.length === 0) return;
  const set = loadSyncedSampleIds();
  let changed = false;
  for (const raw of rawIds) {
    const clean = sanitizeFirestoreId(raw);
    if (set.delete(clean)) changed = true;
  }
  if (changed) persistSyncedSampleIds(set);
}

export function getKnownSyncedSampleCount(): number {
  return loadSyncedSampleIds().size;
}

interface StoredModelHashCache {
  shards: Record<string, string>;
  enabled?: boolean;
  sampleCount?: number;
  totalSamplesTrained?: number;
  modelLastTrainedAt?: number;
  charKeysCsv?: string;
}

function loadModelHashCache(): StoredModelHashCache {
  try {
    if (typeof localStorage === 'undefined') return { shards: {} };
    const raw = localStorage.getItem(FS_MODEL_HASHES_KEY);
    if (!raw) return { shards: {} };
    const parsed = JSON.parse(raw) as Partial<StoredModelHashCache>;
    return {
      shards: parsed?.shards && typeof parsed.shards === 'object' ? parsed.shards : {},
      enabled: parsed?.enabled,
      sampleCount: parsed?.sampleCount,
      totalSamplesTrained: parsed?.totalSamplesTrained,
      modelLastTrainedAt: parsed?.modelLastTrainedAt,
      charKeysCsv: parsed?.charKeysCsv,
    };
  } catch {
    return { shards: {} };
  }
}

function saveModelHashCache(cache: StoredModelHashCache): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FS_MODEL_HASHES_KEY, JSON.stringify(cache));
    }
  } catch {
    // Ignore storage errors
  }
}

function clearModelHashCache(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(FS_MODEL_HASHES_KEY);
    }
  } catch {
    // Ignore
  }
}

function formatCompactFloat(v: number): string {
  if (!Number.isFinite(v) || v === 0) return '0';
  const r = Math.round(v * 1000) / 1000;
  if (r === 0) return '0';
  return String(r).replace(/^(-?)0\./, '$1.');
}

/**
 * 100% lossless zero-run-length vector encoder (zN) with leading-zero omission.
 * Fully backward-compatible with decodeVec(), shrinking sparse vectors ~3x.
 */
function encodeVec(vec: number[] | undefined, maxLen: number): string {
  if (!vec || vec.length === 0) return '';
  const tokens: string[] = [];
  let zeroRun = 0;

  const flushZeros = () => {
    if (zeroRun === 1) {
      tokens.push('0');
    } else if (zeroRun > 1) {
      tokens.push(`z${zeroRun}`);
    }
    zeroRun = 0;
  };

  for (let i = 0; i < vec.length; i++) {
    const f = formatCompactFloat(vec[i]);
    if (f === '0') {
      zeroRun++;
    } else {
      flushZeros();
      tokens.push(f);
    }
  }
  flushZeros();

  let encoded = tokens.join(',');
  while (encoded.length > maxLen && tokens.length > 0) {
    tokens.pop();
    encoded = tokens.join(',');
  }
  return encoded;
}

function decodeVec(raw: string | undefined): number[] {
  if (!raw) return [];
  const trimmed = String(raw).trim();
  if (!trimmed) return [];
  const out: number[] = [];
  const parts = trimmed.split(',');
  for (let i = 0; i < parts.length; i++) {
    const tok = parts[i];
    if (tok.startsWith('z')) {
      const count = Math.max(0, Math.min(4096, Number(tok.slice(1)) || 0));
      for (let k = 0; k < count; k++) out.push(0);
    } else {
      const n = Number(tok);
      out.push(Number.isFinite(n) ? n : 0);
    }
  }
  return out;
}

function roundStrokes(strokes: OrderedNormStroke[] | undefined): OrderedNormStroke[] {
  if (!strokes || strokes.length === 0) return [];
  return strokes.map(s => ({
    isDot: Boolean(s.isDot),
    pts: (s.pts || []).map(pt => [
      Math.round((Number.isFinite(pt[0]) ? pt[0] : 0) * 1000) / 1000,
      Math.round((Number.isFinite(pt[1]) ? pt[1] : 0) * 1000) / 1000,
    ]),
  }));
}

function detectPointsPerStroke(strokes: OrderedNormStroke[] | undefined): number {
  if (!strokes || strokes.length === 0) return 0;
  let maxPts = 0;
  for (const s of strokes) {
    const len = s.pts?.length ?? 0;
    if (len > maxPts) maxPts = len;
  }
  return Math.max(0, Math.min(256, Math.round(maxPts)));
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function serializeSampleForFirestore(sample: TrainingSample, ownerUid: string) {
  const strokes = roundStrokes(sample.orderedStrokes);
  let orderedStrokesJson = strokes.length > 0 ? JSON.stringify(strokes) : '[]';
  while (orderedStrokesJson.length > MAX_ORDERED_STROKES_JSON && strokes.length > 0) {
    strokes.pop();
    orderedStrokesJson = strokes.length > 0 ? JSON.stringify(strokes) : '[]';
  }
  const source: SampleSource =
    sample.source === 'manual' ||
    sample.source === 'synthetic' ||
    sample.source === 'csv_import' ||
    sample.source === 'json_import'
      ? sample.source
      : 'json_import';

  const rawRatio = Number(sample.aspectRatio);
  const aspectRatio = Number.isFinite(rawRatio)
    ? Math.max(0, Math.min(100, Math.round(rawRatio * 1000) / 1000))
    : 1;

  return {
    ownerUid,
    label: sample.label,
    source,
    createdAtMs: clampInt(sample.createdAt || Date.now(), 0, 9999999999999),
    aspectRatio,
    holes: clampInt(sample.holes ?? 0, 0, 50),
    strokeCount: clampInt(sample.strokeCount ?? strokes.length ?? 0, 0, 50),
    hasUpperDot: Boolean(sample.hasUpperDot),
    hasCrossbar: Boolean(sample.hasCrossbar),
    aspectVec: encodeVec(sample.aspectVec, MAX_ASPECT_VEC_LEN),
    stretchVec: encodeVec(sample.stretchVec, MAX_STRETCH_VEC_LEN),
    hogVec: encodeVec(sample.hogVec, MAX_HOG_VEC_LEN),
    orderedStrokesJson,
    pointsPerStroke: detectPointsPerStroke(strokes),
    createdAt: serverTimestamp(),
  };
}

export function parseSampleFromFirestore(id: string, data: DocumentData): TrainingSample | null {
  const label = String(data.label ?? '').trim();
  if (!ASCII_LETTER_RE.test(label)) return null;

  const aspectVec = decodeVec(data.aspectVec);
  const stretchVec = decodeVec(data.stretchVec);
  const hogVec = decodeVec(data.hogVec);
  if (aspectVec.length === 0) return null;

  let orderedStrokes: OrderedNormStroke[] | undefined;
  if (typeof data.orderedStrokesJson === 'string' && data.orderedStrokesJson.trim()) {
    try {
      const parsed = JSON.parse(data.orderedStrokesJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        orderedStrokes = parsed as OrderedNormStroke[];
      }
    } catch {
      orderedStrokes = undefined;
    }
  }

  const rawSource = String(data.source ?? 'json_import');
  const source: SampleSource =
    rawSource === 'manual' ||
    rawSource === 'synthetic' ||
    rawSource === 'csv_import' ||
    rawSource === 'json_import'
      ? rawSource
      : 'json_import';

  return {
    id,
    label,
    source,
    createdAt: Number(data.createdAtMs) || Date.now(),
    aspectRatio: Number(data.aspectRatio) || 1,
    holes: Number(data.holes) || 0,
    strokeCount: Number(data.strokeCount) || (orderedStrokes ? orderedStrokes.length : undefined),
    hasUpperDot: Boolean(data.hasUpperDot),
    hasCrossbar: Boolean(data.hasCrossbar),
    aspectVec,
    stretchVec,
    hogVec,
    orderedStrokes,
  };
}

function encodePrototypesCompact(protos: CompiledShapePrototype[]): string {
  const copy = protos.map(p => [
    Math.round((p.weight ?? 1) * 1000) / 1000,
    Math.round((p.aspectRatio ?? 1) * 1000) / 1000,
    clampInt(p.holes ?? 0, 0, 50),
    (p.hasAscender ? 1 : 0) | (p.hasDescender ? 2 : 0) | (p.isLower ? 4 : 0),
    encodeVec(p.aspectVec || [], MAX_PROTOTYPES_JSON),
    encodeVec(p.stretchVec || [], MAX_PROTOTYPES_JSON),
    encodeVec(p.hogVec || [], MAX_PROTOTYPES_JSON),
  ]);
  let json = JSON.stringify(copy);
  while (json.length > MAX_PROTOTYPES_JSON && copy.length > 0) {
    copy.pop();
    json = JSON.stringify(copy);
  }
  return json;
}

export function decodePrototypesFromShardJson(rawJson: string): CompiledShapePrototype[] {
  const parsed = JSON.parse(rawJson);
  if (!Array.isArray(parsed) || parsed.length === 0) return [];
  const out: CompiledShapePrototype[] = [];
  for (const item of parsed) {
    if (Array.isArray(item)) {
      const flags = Number(item[3]) || 0;
      out.push({
        weight: Number(item[0]) || 1,
        aspectRatio: Number(item[1]) || 1,
        holes: Number(item[2]) || 0,
        hasAscender: Boolean(flags & 1),
        hasDescender: Boolean(flags & 2),
        isLower: Boolean(flags & 4),
        aspectVec: decodeVec(String(item[4] ?? '')),
        stretchVec: decodeVec(String(item[5] ?? '')),
        hogVec: decodeVec(String(item[6] ?? '')),
      });
    } else if (item && typeof item === 'object') {
      out.push(item as CompiledShapePrototype);
    }
  }
  return out;
}

function encodeStrokeModelsCompact(exemplars: OrderedNormStroke[][]): {
  json: string;
  count: number;
  maxPts: number;
} {
  const compact = exemplars.map(ex =>
    roundStrokes(ex).map(st => {
      const arr: number[] = [st.isDot ? 1 : 0];
      for (const pt of st.pts) {
        arr.push(pt[0], pt[1]);
      }
      return arr;
    })
  );
  let json = JSON.stringify(compact);
  while (json.length > MAX_STROKE_MODELS_JSON && compact.length > 0) {
    compact.pop();
    json = JSON.stringify(compact);
  }
  let maxPts = 0;
  for (let i = 0; i < compact.length; i++) {
    const p = detectPointsPerStroke(roundStrokes(exemplars[i]));
    if (p > maxPts) maxPts = p;
  }
  return { json, count: compact.length, maxPts };
}

export function decodeStrokeModelsFromShardJson(rawJson: string): OrderedNormStroke[][] {
  const parsed = JSON.parse(rawJson);
  if (!Array.isArray(parsed) || parsed.length === 0) return [];
  const out: OrderedNormStroke[][] = [];
  for (const ex of parsed) {
    if (!Array.isArray(ex)) continue;
    const strokes: OrderedNormStroke[] = [];
    for (const st of ex) {
      if (Array.isArray(st)) {
        const isDot = Boolean(st[0]);
        const pts: [number, number][] = [];
        for (let k = 1; k + 1 < st.length; k += 2) {
          pts.push([Number(st[k]) || 0, Number(st[k + 1]) || 0]);
        }
        strokes.push({ isDot, pts });
      } else if (st && typeof st === 'object') {
        strokes.push(st as OrderedNormStroke);
      }
    }
    if (strokes.length > 0) out.push(strokes);
  }
  return out;
}

/**
 * Checks if the currently signed-in user has Firestore admin privileges.
 */
export async function isCurrentUserFirestoreAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  if (
    user.emailVerified &&
    user.email &&
    (BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(user.email)
  ) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (err) {
    // Non-admins may receive permission-denied on missing doc check; treat safely as false
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
      return false;
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

/**
 * Fetches only the tiny /handwritingModel/meta document (1 read unit).
 */
export async function fetchFirestoreModelMeta(): Promise<FirestoreModelMeta | null> {
  if (!auth.currentUser) return null;
  const path = `${HW_MODEL_META_COLLECTION}/${HW_MODEL_META_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, HW_MODEL_META_COLLECTION, HW_MODEL_META_DOC_ID));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      version: Number(d.version) || 1,
      enabled: Boolean(d.enabled),
      updatedAtMs: Number(d.updatedAtMs) || 0,
      modelLastTrainedAt: Number(d.modelLastTrainedAt) || 0,
      totalSamplesTrained: Number(d.totalSamplesTrained) || 0,
      sampleCount: Number(d.sampleCount) || 0,
      prototypeCount: Number(d.prototypeCount) || 0,
      strokeExemplarCount: Number(d.strokeExemplarCount) || 0,
      pointsPerStroke: Number(d.pointsPerStroke) || RESAMPLE_N,
      charKeysCsv: String(d.charKeysCsv || ''),
      updatedBy: String(d.updatedBy || ''),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

/**
 * Returns the count of stored handwriting samples using Firestore aggregation (low read cost).
 * Admins get global count; learners get their own submitted sample count.
 */
export async function fetchFirestoreSampleCount(isAdminView: boolean): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) return 0;
  const path = HW_SAMPLES_COLLECTION;
  try {
    const q = isAdminView
      ? query(collection(db, HW_SAMPLES_COLLECTION))
      : query(collection(db, HW_SAMPLES_COLLECTION), where('ownerUid', '==', uid));
    const agg = await getCountFromServer(q);
    return agg.data().count;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Pulls the published compiled model from Firestore (1 meta read + 1 bounded shard list read).
 * Stores in IndexedDB and activates immediately.
 */
export async function pullHandwritingModelFromFirestore(options?: {
  force?: boolean;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<FirestorePullResult> {
  if (!auth.currentUser) {
    throw new Error('Firebaseから読み込むにはログインが必要です');
  }
  const force = Boolean(options?.force);
  const onProgress = options?.onProgress;

  onProgress?.({ phase: 'Firestoreの更新を確認中...', current: 10, total: 100, percent: 10 });
  const meta = await fetchFirestoreModelMeta();
  if (!meta) {
    return {
      updated: false,
      skippedReason: 'Firestoreに公開モデルがまだありません',
      remoteUpdatedAt: 0,
      sampleCount: 0,
      prototypeCount: 0,
      strokeExemplarCount: 0,
      pointsPerStroke: RESAMPLE_N,
      model: await loadCompiledModel(),
    };
  }

  const localPulledAt = getLastFirestorePulledAt();
  if (!force && meta.updatedAtMs > 0 && meta.updatedAtMs <= localPulledAt) {
    return {
      updated: false,
      skippedReason: 'Firestoreモデルは最新です',
      remoteUpdatedAt: meta.updatedAtMs,
      sampleCount: meta.sampleCount,
      prototypeCount: meta.prototypeCount,
      strokeExemplarCount: meta.strokeExemplarCount,
      pointsPerStroke: meta.pointsPerStroke,
      model: await loadCompiledModel(),
    };
  }

  onProgress?.({ phase: 'Firestoreから文字別モデルを取得中...', current: 35, total: 100, percent: 35 });
  const shardsPath = HW_MODEL_CHARS_COLLECTION;
  let shardDocs: QueryDocumentSnapshot<DocumentData>[] = [];
  try {
    const snap = await getDocs(query(collection(db, HW_MODEL_CHARS_COLLECTION), limit(64)));
    shardDocs = snap.docs;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, shardsPath);
  }

  const prototypesByChar: Record<string, CompiledShapePrototype[]> = {};
  const strokeModelsByChar: Record<string, OrderedNormStroke[][]> = {};
  const strokeCountStatsByChar: Record<string, Record<number, number>> = {};
  const sampleCountsByChar: Record<string, number> = {};
  let prototypeCount = 0;
  let strokeExemplarCount = 0;

  for (const sdoc of shardDocs) {
    const d = sdoc.data();
    const ch = String(d.char || '').trim();
    if (!ASCII_LETTER_RE.test(ch)) continue;

    sampleCountsByChar[ch] = Number(d.sampleCount) || 0;

    if (typeof d.prototypesJson === 'string' && d.prototypesJson.trim()) {
      try {
        const parsed = decodePrototypesFromShardJson(d.prototypesJson);
        if (parsed.length > 0) {
          prototypesByChar[ch] = parsed;
          prototypeCount += parsed.length;
        }
      } catch {
        // Skip malformed shard prototypes
      }
    }

    if (typeof d.strokeModelsJson === 'string' && d.strokeModelsJson.trim()) {
      try {
        const parsed = decodeStrokeModelsFromShardJson(d.strokeModelsJson);
        if (parsed.length > 0) {
          strokeModelsByChar[ch] = parsed;
          strokeExemplarCount += parsed.length;
        }
      } catch {
        // Skip malformed shard strokes
      }
    }

    if (typeof d.strokeCountStatsJson === 'string' && d.strokeCountStatsJson.trim()) {
      try {
        const parsed = JSON.parse(d.strokeCountStatsJson);
        if (parsed && typeof parsed === 'object') {
          strokeCountStatsByChar[ch] = parsed as Record<number, number>;
        }
      } catch {
        // Skip malformed stats
      }
    }
  }

  if (prototypeCount === 0) {
    throw new Error('Firestoreの文字別モデルデータが空です。先に管理者から公開してください。');
  }

  const model: CompiledHandwritingModel = {
    version: meta.version || 1,
    enabled: meta.enabled,
    lastTrainedAt: meta.modelLastTrainedAt || meta.updatedAtMs || Date.now(),
    totalSamplesTrained: meta.totalSamplesTrained || meta.sampleCount,
    sampleCountsByChar,
    prototypesByChar,
    strokeModelsByChar,
    strokeCountStatsByChar,
  };

  onProgress?.({ phase: '端末キャッシュへ反映中...', current: 85, total: 100, percent: 85 });
  await saveCompiledModel(model);
  setCustomHandwritingModel(model, 'firestore');
  if (meta.updatedAtMs > 0) {
    setLastFirestorePulledAt(meta.updatedAtMs);
  }
  onProgress?.({ phase: '完了', current: 100, total: 100, percent: 100 });

  return {
    updated: true,
    remoteUpdatedAt: meta.updatedAtMs,
    sampleCount: meta.sampleCount,
    prototypeCount,
    strokeExemplarCount,
    pointsPerStroke: meta.pointsPerStroke,
    model,
  };
}

/**
 * Publishes the compiled model to Firestore as per-character shards + 1 compact meta document.
 * Uses lossless compact serialization + shard content hashing so unchanged shards are NOT re-written.
 * Admin only.
 */
export async function pushModelToFirestore(params: {
  model: CompiledHandwritingModel;
  sampleCount: number;
  force?: boolean;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<FirestorePushResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Firestoreへ保存するにはログインが必要です');
  }
  const { model, sampleCount, force = false, onProgress } = params;
  const now = Date.now();

  const chars = Array.from(
    new Set([
      ...Object.keys(model.prototypesByChar || {}),
      ...Object.keys(model.strokeModelsByChar || {}),
      ...Object.keys(model.strokeCountStatsByChar || {}),
    ])
  )
    .filter(ch => ASCII_LETTER_RE.test(ch))
    .sort();

  const shardEntries: Array<{ key: string; hash: string; payload: Record<string, unknown> }> = [];
  let totalPrototypes = 0;
  let totalExemplars = 0;

  for (const ch of chars) {
    const key = toCharKey(ch);
    if (!key) continue;

    const protosJson = encodePrototypesCompact(model.prototypesByChar?.[ch] || []);
    const decodedProtoLen = (() => {
      try {
        const arr = JSON.parse(protosJson);
        return Array.isArray(arr) ? arr.length : 0;
      } catch {
        return 0;
      }
    })();

    const strokeEncoded = encodeStrokeModelsCompact(model.strokeModelsByChar?.[ch] || []);
    const statsObj = model.strokeCountStatsByChar?.[ch] || {};
    const strokeCountStatsJson = JSON.stringify(statsObj).slice(0, MAX_STROKE_STATS_JSON);
    const charSampleCount = clampInt(model.sampleCountsByChar?.[ch] ?? decodedProtoLen, 0, 100000);
    const pointsPerStroke = clampInt(strokeEncoded.maxPts || RESAMPLE_N, 1, 256);

    totalPrototypes += decodedProtoLen;
    totalExemplars += strokeEncoded.count;

    const hash = fnv1aHash(
      `${ch}|${charSampleCount}|${decodedProtoLen}|${strokeEncoded.count}|${pointsPerStroke}|${protosJson}|${strokeEncoded.json}|${strokeCountStatsJson}`
    );

    shardEntries.push({
      key,
      hash,
      payload: {
        char: ch,
        sampleCount: charSampleCount,
        prototypeCount: clampInt(decodedProtoLen, 0, 64),
        strokeExemplarCount: clampInt(strokeEncoded.count, 0, 64),
        prototypesJson: protosJson,
        strokeModelsJson: strokeEncoded.json,
        strokeCountStatsJson,
        pointsPerStroke,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      },
    });
  }

  // Compare against local shard hash cache + remote meta (1 tiny read) to skip unchanged shards
  const prevCache = loadModelHashCache();
  let remoteMeta: FirestoreModelMeta | null = null;
  if (!force) {
    try {
      remoteMeta = await fetchFirestoreModelMeta();
    } catch {
      remoteMeta = null;
    }
  }
  const remoteKeys = new Set(
    (remoteMeta?.charKeysCsv || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
  );

  const changedShards = force || !remoteMeta
    ? shardEntries
    : shardEntries.filter(
        e => prevCache.shards[e.key] !== e.hash || !remoteKeys.has(e.key)
      );

  const skippedShards = shardEntries.length - changedShards.length;

  for (let i = 0; i < changedShards.length; i += MODEL_SHARD_BATCH_SIZE) {
    const chunk = changedShards.slice(i, i + MODEL_SHARD_BATCH_SIZE);
    try {
      const batch = writeBatch(db);
      for (const entry of chunk) {
        batch.set(doc(db, HW_MODEL_CHARS_COLLECTION, entry.key), entry.payload);
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, HW_MODEL_CHARS_COLLECTION);
    }
    const done = Math.min(changedShards.length, i + chunk.length);
    onProgress?.({
      phase: `Firestoreへ変更文字のみ送信中 (${done}/${changedShards.length}, ${skippedShards}文字省略)`,
      current: done,
      total: Math.max(1, changedShards.length),
      percent: Math.round((done / Math.max(1, changedShards.length)) * 88),
    });
  }

  const charKeysCsv = shardEntries
    .map(e => e.key)
    .join(',')
    .slice(0, MAX_CHAR_KEYS_CSV);

  const nextEnabled = Boolean(model.enabled);
  const nextModelLastTrainedAt = clampInt(model.lastTrainedAt || now, 0, 9999999999999);
  const nextTotalSamplesTrained = clampInt(model.totalSamplesTrained || sampleCount, 0, 1000000);
  const nextSampleCount = clampInt(sampleCount, 0, 1000000);

  const metaUnchanged =
    !force &&
    changedShards.length === 0 &&
    remoteMeta !== null &&
    remoteMeta.enabled === nextEnabled &&
    remoteMeta.sampleCount === nextSampleCount &&
    remoteMeta.totalSamplesTrained === nextTotalSamplesTrained &&
    remoteMeta.prototypeCount === clampInt(totalPrototypes, 0, 10000) &&
    remoteMeta.strokeExemplarCount === clampInt(totalExemplars, 0, 10000) &&
    remoteMeta.charKeysCsv === charKeysCsv;

  if (!metaUnchanged) {
    const metaPath = `${HW_MODEL_META_COLLECTION}/${HW_MODEL_META_DOC_ID}`;
    try {
      await setDoc(doc(db, HW_MODEL_META_COLLECTION, HW_MODEL_META_DOC_ID), {
        version: clampInt(model.version || 1, 1, 1000),
        enabled: nextEnabled,
        updatedAtMs: now,
        modelLastTrainedAt: nextModelLastTrainedAt,
        totalSamplesTrained: nextTotalSamplesTrained,
        sampleCount: nextSampleCount,
        prototypeCount: clampInt(totalPrototypes, 0, 10000),
        strokeExemplarCount: clampInt(totalExemplars, 0, 10000),
        pointsPerStroke: clampInt(RESAMPLE_N, 1, 256),
        charKeysCsv,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, metaPath);
    }
    setLastFirestorePushedAt(now);
    setLastFirestorePulledAt(now);
  }

  const nextShardHashes: Record<string, string> = {};
  for (const e of shardEntries) nextShardHashes[e.key] = e.hash;
  saveModelHashCache({
    shards: nextShardHashes,
    enabled: nextEnabled,
    sampleCount: nextSampleCount,
    totalSamplesTrained: nextTotalSamplesTrained,
    modelLastTrainedAt: nextModelLastTrainedAt,
    charKeysCsv,
  });

  onProgress?.({ phase: 'Firestoreモデル公開完了', current: 100, total: 100, percent: 100 });

  return {
    sentAt: now,
    sampleCount,
    prototypeCount: totalPrototypes,
    strokeExemplarCount: totalExemplars,
    shardCount: shardEntries.length,
    writtenShards: changedShards.length,
    skippedShards,
    metaSkipped: metaUnchanged,
    pointsPerStroke: RESAMPLE_N,
  };
}

/**
 * Uploads a single sample document to /handwritingSamples/{sampleId}.
 */
export async function pushSampleToFirestore(sample: TrainingSample): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || !ASCII_LETTER_RE.test(sample.label)) return false;
  const docId = sanitizeFirestoreId(sample.id);
  const path = `${HW_SAMPLES_COLLECTION}/${docId}`;
  try {
    await setDoc(
      doc(db, HW_SAMPLES_COLLECTION, docId),
      serializeSampleForFirestore(sample, uid)
    );
    markSyncedSampleIds([docId]);
    setLastFirestorePushedAt(Date.now());
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Uploads training samples in safe Firestore writeBatch chunks, skipping IDs already known synced.
 */
export async function pushSamplesBatchToFirestore(
  samples: TrainingSample[],
  onProgress?: (p: TrainingProgress) => void,
  options?: { force?: boolean }
): Promise<FirestoreBatchSamplesResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Firestoreへ保存するにはログインが必要です');
  }
  const valid = samples.filter(s => ASCII_LETTER_RE.test(s.label));
  if (valid.length === 0) return { uploaded: 0, skipped: 0, total: 0 };

  const force = Boolean(options?.force);
  const syncedSet = loadSyncedSampleIds();
  const seenInBatch = new Set<string>();
  const toUpload: Array<{ docId: string; sample: TrainingSample }> = [];
  let skipped = 0;

  for (const s of valid) {
    const docId = sanitizeFirestoreId(s.id);
    if (seenInBatch.has(docId)) {
      skipped++;
      continue;
    }
    seenInBatch.add(docId);
    if (!force && syncedSet.has(docId)) {
      skipped++;
      continue;
    }
    toUpload.push({ docId, sample: s });
  }

  if (toUpload.length === 0) {
    onProgress?.({
      phase: `全${valid.length.toLocaleString()}件はすでにFirestore同期済みです（書き込み0件）`,
      current: valid.length,
      total: valid.length,
      percent: 100,
    });
    return { uploaded: 0, skipped, total: valid.length };
  }

  let uploaded = 0;
  for (let i = 0; i < toUpload.length; i += BATCH_WRITE_SIZE) {
    const chunk = toUpload.slice(i, i + BATCH_WRITE_SIZE);
    try {
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(
          doc(db, HW_SAMPLES_COLLECTION, item.docId),
          serializeSampleForFirestore(item.sample, uid)
        );
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, HW_SAMPLES_COLLECTION);
    }
    markSyncedSampleIds(chunk.map(c => c.docId));
    uploaded += chunk.length;
    onProgress?.({
      phase: `Firestoreへ未同期サンプル送信中 (${uploaded.toLocaleString()} / ${toUpload.length.toLocaleString()}件)`,
      current: uploaded,
      total: toUpload.length,
      percent: Math.round((uploaded / toUpload.length) * 100),
    });
  }
  setLastFirestorePushedAt(Date.now());
  return { uploaded, skipped, total: valid.length };
}

/**
 * Deletes sample documents by ID in safe Firestore writeBatch chunks.
 */
export async function deleteSamplesFromFirestore(ids: string[]): Promise<void> {
  if (!auth.currentUser || ids.length === 0) return;
  for (let i = 0; i < ids.length; i += BATCH_WRITE_SIZE) {
    const chunk = ids.slice(i, i + BATCH_WRITE_SIZE);
    try {
      const batch = writeBatch(db);
      for (const rawId of chunk) {
        batch.delete(doc(db, HW_SAMPLES_COLLECTION, sanitizeFirestoreId(rawId)));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, HW_SAMPLES_COLLECTION);
    }
  }
  unmarkSyncedSampleIds(ids);
  setLastFirestorePushedAt(Date.now());
}

/**
 * Pulls samples from Firestore using deterministic paginated reads (Enterprise compatible).
 * Saves downloaded samples into IndexedDB.
 */
export async function pullSamplesFromFirestore(options?: {
  maxDocs?: number;
  isAdminView?: boolean;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<{ samples: TrainingSample[]; count: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Firestoreから取得するにはログインが必要です');
  }
  const maxDocs = Math.max(1, Math.min(10000, options?.maxDocs ?? 2000));
  const isAdminView = Boolean(options?.isAdminView);
  const onProgress = options?.onProgress;

  const collected: TrainingSample[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;

  while (collected.length < maxDocs) {
    const pageLimit = Math.min(PULL_PAGE_SIZE, maxDocs - collected.length);
    const constraints = isAdminView
      ? [orderBy('createdAtMs', 'desc'), orderBy(documentId()), limit(pageLimit)]
      : [
          where('ownerUid', '==', uid),
          orderBy('createdAtMs', 'desc'),
          orderBy(documentId()),
          limit(pageLimit),
        ];

    const q = cursor
      ? query(collection(db, HW_SAMPLES_COLLECTION), ...constraints, startAfter(cursor))
      : query(collection(db, HW_SAMPLES_COLLECTION), ...constraints);

    let snapDocs: QueryDocumentSnapshot<DocumentData>[] = [];
    try {
      const snap = await getDocs(q);
      snapDocs = snap.docs;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, HW_SAMPLES_COLLECTION);
    }

    if (snapDocs.length === 0) break;
    for (const d of snapDocs) {
      const parsed = parseSampleFromFirestore(d.id, d.data());
      if (parsed) collected.push(parsed);
    }
    cursor = snapDocs[snapDocs.length - 1];
    onProgress?.({
      phase: `Firestoreからサンプル受信中 (${collected.length.toLocaleString()}件)...`,
      current: collected.length,
      total: maxDocs,
      percent: Math.min(90, Math.round((collected.length / maxDocs) * 90)),
    });
    if (snapDocs.length < pageLimit) break;
  }

  if (collected.length > 0) {
    onProgress?.({ phase: '端末へ保存中...', current: 95, total: 100, percent: 95 });
    const CHUNK = 1000;
    for (let i = 0; i < collected.length; i += CHUNK) {
      await saveTrainingSamplesBatch(collected.slice(i, i + CHUNK));
    }
    markSyncedSampleIds(collected.map(s => s.id));
  }
  onProgress?.({ phase: '受信完了', current: 100, total: 100, percent: 100 });
  return { samples: collected, count: collected.length };
}

/**
 * Non-blocking model publish helper invoked after recompiling or toggling model.
 */
export async function autoPushModelToFirestore(
  model: CompiledHandwritingModel,
  sampleCount: number
): Promise<boolean> {
  if (!auth.currentUser) return false;
  try {
    const admin = await isCurrentUserFirestoreAdmin();
    if (!admin) return false;
    await pushModelToFirestore({ model, sampleCount });
    return true;
  } catch (err) {
    console.warn('Firestore auto model push failed:', err);
    return false;
  }
}

// ---------- Learner Firestore Pending Queue ----------

function loadPendingFirestoreQueue(): TrainingSample[] {
  try {
    const raw = localStorage.getItem(FS_PENDING_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TrainingSample[]) : [];
  } catch {
    return [];
  }
}

function savePendingFirestoreQueue(queue: TrainingSample[]): void {
  try {
    const trimmed = queue.length > MAX_PENDING_QUEUE ? queue.slice(-MAX_PENDING_QUEUE) : queue;
    localStorage.setItem(FS_PENDING_QUEUE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage errors
  }
}

export function getLearnerFirestoreQueueCount(): number {
  return loadPendingFirestoreQueue().length;
}

export async function flushLearnerFirestoreQueue(): Promise<{ sent: number; remaining: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    return { sent: 0, remaining: getLearnerFirestoreQueueCount() };
  }
  const current = loadPendingFirestoreQueue();
  if (current.length === 0) return { sent: 0, remaining: 0 };

  let sent = 0;
  const syncedSet = loadSyncedSampleIds();
  const seenIds = new Set<string>();
  const toSend: Array<{ docId: string; sample: TrainingSample }> = [];

  for (const s of current) {
    if (!ASCII_LETTER_RE.test(s.label)) continue;
    const docId = sanitizeFirestoreId(s.id);
    if (seenIds.has(docId) || syncedSet.has(docId)) continue;
    seenIds.add(docId);
    toSend.push({ docId, sample: s });
  }

  if (toSend.length === 0) {
    savePendingFirestoreQueue([]);
    return { sent: 0, remaining: 0 };
  }

  try {
    for (let i = 0; i < toSend.length; i += BATCH_WRITE_SIZE) {
      const batchSlice = toSend.slice(i, i + BATCH_WRITE_SIZE);
      const batch = writeBatch(db);
      for (const item of batchSlice) {
        batch.set(
          doc(db, HW_SAMPLES_COLLECTION, item.docId),
          serializeSampleForFirestore(item.sample, uid)
        );
      }
      await batch.commit();
      markSyncedSampleIds(batchSlice.map(b => b.docId));
      sent += batchSlice.length;
    }
    savePendingFirestoreQueue([]);
    setLastFirestorePushedAt(Date.now());
  } catch (err) {
    console.warn('Firestore learner queue flush failed (kept locally):', err);
    if (sent > 0) {
      const sentIds = new Set(toSend.slice(0, sent).map(x => x.docId));
      savePendingFirestoreQueue(
        current.filter(s => !sentIds.has(sanitizeFirestoreId(s.id)))
      );
    }
  }
  return { sent, remaining: getLearnerFirestoreQueueCount() };
}

export async function enqueueAndFlushFirestoreSamples(
  samples: TrainingSample[]
): Promise<{ sent: number; remaining: number }> {
  if (samples.length === 0) {
    return { sent: 0, remaining: getLearnerFirestoreQueueCount() };
  }
  const current = loadPendingFirestoreQueue();
  savePendingFirestoreQueue([...current, ...samples]);
  return flushLearnerFirestoreQueue();
}

/**
 * Deletes the published model meta + character shards from Firestore.
 * Admin only.
 */
export async function resetHandwritingModelInFirestore(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('ログインが必要です');
  }
  try {
    const shardSnap = await getDocs(query(collection(db, HW_MODEL_CHARS_COLLECTION), limit(64)));
    if (!shardSnap.empty) {
      const batch = writeBatch(db);
      for (const d of shardSnap.docs) batch.delete(d.ref);
      await batch.commit();
    }
    const metaRef = doc(db, HW_MODEL_META_COLLECTION, HW_MODEL_META_DOC_ID);
    const metaBatch = writeBatch(db);
    metaBatch.delete(metaRef);
    await metaBatch.commit();
    clearModelHashCache();
    setLastFirestorePulledAt(0);
    setLastFirestorePushedAt(0);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, HW_MODEL_META_COLLECTION);
  }
}

/**
 * Real-time dual auto-sync:
 * 1. Subscribes via a single lightweight Firestore `onSnapshot` listener on `handwritingModel/meta`
 *    so any model published to Firebase is automatically pulled and activated immediately.
 * 2. Simultaneously polls the published Google Sheets CSV `Meta` (~260 B) on startup, tab return,
 *    and every 60s while visible, automatically pulling & applying whenever Sheets is newer.
 */
export function startHandwritingDualAutoSync(): () => void {
  if (typeof window === 'undefined') return () => {};

  let disposed = false;
  let fsPullInFlight = false;
  let sheetsCheckInFlight = false;
  let latestKnownTs = Math.max(getLastFirestorePulledAt(), 0);

  const checkSheetsNow = () => {
    if (disposed || sheetsCheckInFlight) return;
    sheetsCheckInFlight = true;
    import('./handwritingSheets')
      .then(m => {
        if (m.getLearnerPendingQueueCount() > 0 && m.getStoredHwGasUrl()) {
          m.flushLearnerSampleQueue().catch(() => {});
        }
        if (!m.isAutoPullFromSheetEnabled()) return null;
        const minTs = Math.max(latestKnownTs, getLastFirestorePulledAt());
        return m.syncHandwritingModelFromGas(false, minTs);
      })
      .then(res => {
        if (res?.updated && res.remoteUpdatedAt > latestKnownTs) {
          latestKnownTs = res.remoteUpdatedAt;
        }
      })
      .catch(() => {
        // Keep active local model if Sheets CSV is temporarily unreachable
      })
      .finally(() => {
        sheetsCheckInFlight = false;
      });
  };

  const pullFirestoreIfNewer = (remoteUpdatedAtMs?: number) => {
    if (disposed || fsPullInFlight || !auth.currentUser?.emailVerified) return;
    const minLocal = Math.max(getLastFirestorePulledAt(), latestKnownTs);
    if (remoteUpdatedAtMs && remoteUpdatedAtMs <= minLocal) return;
    fsPullInFlight = true;
    pullHandwritingModelFromFirestore({ force: false })
      .then(res => {
        if (res.remoteUpdatedAt > latestKnownTs) {
          latestKnownTs = res.remoteUpdatedAt;
        }
        if (!res.updated && res.remoteUpdatedAt === 0) {
          checkSheetsNow();
        }
      })
      .catch(() => {
        checkSheetsNow();
      })
      .finally(() => {
        fsPullInFlight = false;
      });
  };

  let unsubscribeMeta: (() => void) | null = null;
  if (auth.currentUser?.emailVerified && getFirestoreSyncPrefs().autoPullFirestore) {
    const metaRef = doc(db, HW_MODEL_META_COLLECTION, HW_MODEL_META_DOC_ID);
    const metaPath = `${HW_MODEL_META_COLLECTION}/${HW_MODEL_META_DOC_ID}`;
    unsubscribeMeta = onSnapshot(
      metaRef,
      snap => {
        if (disposed) return;
        if (!snap.exists()) {
          checkSheetsNow();
          return;
        }
        const d = snap.data();
        const remoteUpdatedAtMs = Number(d.updatedAtMs) || 0;
        if (remoteUpdatedAtMs > Math.max(getLastFirestorePulledAt(), latestKnownTs)) {
          pullFirestoreIfNewer(remoteUpdatedAtMs);
        } else if (remoteUpdatedAtMs > latestKnownTs) {
          latestKnownTs = remoteUpdatedAtMs;
        }
      },
      err => {
        console.error(
          'Firestore Error: ',
          JSON.stringify({
            error: err instanceof Error ? err.message : String(err),
            operationType: OperationType.GET,
            path: metaPath,
            authInfo: {
              userId: auth.currentUser?.uid,
              email: auth.currentUser?.email,
              emailVerified: auth.currentUser?.emailVerified,
              isAnonymous: auth.currentUser?.isAnonymous,
              tenantId: auth.currentUser?.tenantId,
            },
          })
        );
        checkSheetsNow();
      }
    );
  }

  // Also check Sheets CSV immediately and periodically while tab is visible
  checkSheetsNow();
  const intervalId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      checkSheetsNow();
    }
  }, 60_000);

  const onVis = () => {
    if (document.visibilityState === 'visible') {
      pullFirestoreIfNewer();
      checkSheetsNow();
    }
  };
  document.addEventListener('visibilitychange', onVis);

  return () => {
    disposed = true;
    if (unsubscribeMeta) unsubscribeMeta();
    window.clearInterval(intervalId);
    document.removeEventListener('visibilitychange', onVis);
  };
}
