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

const FS_PREFS_KEY = 'leapest_hw_firestore_prefs_v1';
const FS_LAST_PULL_KEY = 'leapest_hw_firestore_last_pull_v1';
const FS_LAST_PUSH_KEY = 'leapest_hw_firestore_last_push_v1';
const FS_PENDING_QUEUE_KEY = 'leapest_hw_firestore_pending_queue_v1';

const MAX_PENDING_QUEUE = 400;
const BATCH_WRITE_SIZE = 100;
const MODEL_SHARD_BATCH_SIZE = 10;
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
  pointsPerStroke: number;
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

function setLastFirestorePulledAt(ts: number): void {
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

function setLastFirestorePushedAt(ts: number): void {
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

function encodeVec(vec: number[] | undefined, maxLen: number): string {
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
  const encoded = parts.join(',');
  return encoded.length <= maxLen ? encoded : encoded.slice(0, maxLen);
}

function decodeVec(raw: string | undefined): number[] {
  if (!raw) return [];
  const trimmed = String(raw).trim();
  if (!trimmed) return [];
  return trimmed.split(',').map(tok => {
    const n = Number(tok);
    return Number.isFinite(n) ? n : 0;
  });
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

function parseSampleFromFirestore(id: string, data: DocumentData): TrainingSample | null {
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

function roundPrototypeForShard(p: CompiledShapePrototype): CompiledShapePrototype {
  const roundArr = (arr: number[]) =>
    arr.map(v => (!Number.isFinite(v) || v === 0 ? 0 : Math.round(v * 1000) / 1000));
  return {
    weight: Math.round((p.weight ?? 1) * 1000) / 1000,
    aspectRatio: Math.round((p.aspectRatio ?? 1) * 1000) / 1000,
    holes: clampInt(p.holes ?? 0, 0, 50),
    hasAscender: Boolean(p.hasAscender),
    hasDescender: Boolean(p.hasDescender),
    isLower: Boolean(p.isLower),
    aspectVec: roundArr(p.aspectVec || []),
    stretchVec: roundArr(p.stretchVec || []),
    hogVec: roundArr(p.hogVec || []),
  };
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
        const parsed = JSON.parse(d.prototypesJson);
        if (Array.isArray(parsed) && parsed.length > 0) {
          prototypesByChar[ch] = parsed as CompiledShapePrototype[];
          prototypeCount += parsed.length;
        }
      } catch {
        // Skip malformed shard prototypes
      }
    }

    if (typeof d.strokeModelsJson === 'string' && d.strokeModelsJson.trim()) {
      try {
        const parsed = JSON.parse(d.strokeModelsJson);
        if (Array.isArray(parsed) && parsed.length > 0) {
          strokeModelsByChar[ch] = parsed as OrderedNormStroke[][];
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
 * Admin only.
 */
export async function pushModelToFirestore(params: {
  model: CompiledHandwritingModel;
  sampleCount: number;
  onProgress?: (p: TrainingProgress) => void;
}): Promise<FirestorePushResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Firestoreへ保存するにはログインが必要です');
  }
  const { model, sampleCount, onProgress } = params;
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

  const shardEntries: Array<{ key: string; payload: Record<string, unknown> }> = [];
  let totalPrototypes = 0;
  let totalExemplars = 0;

  for (const ch of chars) {
    const key = toCharKey(ch);
    if (!key) continue;

    const rawProtos = (model.prototypesByChar?.[ch] || []).map(roundPrototypeForShard);
    let protosJson = JSON.stringify(rawProtos);
    while (protosJson.length > MAX_PROTOTYPES_JSON && rawProtos.length > 0) {
      rawProtos.pop();
      protosJson = JSON.stringify(rawProtos);
    }

    const rawExemplars = (model.strokeModelsByChar?.[ch] || []).map(ex => roundStrokes(ex));
    let strokeModelsJson = JSON.stringify(rawExemplars);
    while (strokeModelsJson.length > MAX_STROKE_MODELS_JSON && rawExemplars.length > 0) {
      rawExemplars.pop();
      strokeModelsJson = JSON.stringify(rawExemplars);
    }

    const statsObj = model.strokeCountStatsByChar?.[ch] || {};
    const strokeCountStatsJson = JSON.stringify(statsObj).slice(0, MAX_STROKE_STATS_JSON);

    let maxPts = 0;
    for (const ex of rawExemplars) {
      const p = detectPointsPerStroke(ex);
      if (p > maxPts) maxPts = p;
    }

    totalPrototypes += rawProtos.length;
    totalExemplars += rawExemplars.length;

    shardEntries.push({
      key,
      payload: {
        char: ch,
        sampleCount: clampInt(model.sampleCountsByChar?.[ch] ?? rawProtos.length, 0, 100000),
        prototypeCount: clampInt(rawProtos.length, 0, 64),
        strokeExemplarCount: clampInt(rawExemplars.length, 0, 64),
        prototypesJson: protosJson,
        strokeModelsJson,
        strokeCountStatsJson,
        pointsPerStroke: clampInt(maxPts || RESAMPLE_N, 1, 256),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (let i = 0; i < shardEntries.length; i += MODEL_SHARD_BATCH_SIZE) {
    const chunk = shardEntries.slice(i, i + MODEL_SHARD_BATCH_SIZE);
    try {
      const batch = writeBatch(db);
      for (const entry of chunk) {
        batch.set(doc(db, HW_MODEL_CHARS_COLLECTION, entry.key), entry.payload);
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, HW_MODEL_CHARS_COLLECTION);
    }
    const done = Math.min(shardEntries.length, i + chunk.length);
    onProgress?.({
      phase: `Firestoreへ文字別モデル送信中 (${done}/${shardEntries.length})`,
      current: done,
      total: Math.max(1, shardEntries.length),
      percent: Math.round((done / Math.max(1, shardEntries.length)) * 88),
    });
  }

  // Write meta LAST so learners only see the new version after every shard commits
  const charKeysCsv = shardEntries
    .map(e => e.key)
    .join(',')
    .slice(0, MAX_CHAR_KEYS_CSV);

  const metaPath = `${HW_MODEL_META_COLLECTION}/${HW_MODEL_META_DOC_ID}`;
  try {
    await setDoc(doc(db, HW_MODEL_META_COLLECTION, HW_MODEL_META_DOC_ID), {
      version: clampInt(model.version || 1, 1, 1000),
      enabled: Boolean(model.enabled),
      updatedAtMs: now,
      modelLastTrainedAt: clampInt(model.lastTrainedAt || now, 0, 9999999999999),
      totalSamplesTrained: clampInt(model.totalSamplesTrained || sampleCount, 0, 1000000),
      sampleCount: clampInt(sampleCount, 0, 1000000),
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
  onProgress?.({ phase: 'Firestoreモデル公開完了', current: 100, total: 100, percent: 100 });

  return {
    sentAt: now,
    sampleCount,
    prototypeCount: totalPrototypes,
    strokeExemplarCount: totalExemplars,
    shardCount: shardEntries.length,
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
    setLastFirestorePushedAt(Date.now());
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Uploads training samples in safe Firestore writeBatch chunks.
 */
export async function pushSamplesBatchToFirestore(
  samples: TrainingSample[],
  onProgress?: (p: TrainingProgress) => void
): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Firestoreへ保存するにはログインが必要です');
  }
  const valid = samples.filter(s => ASCII_LETTER_RE.test(s.label));
  if (valid.length === 0) return 0;

  let uploaded = 0;
  for (let i = 0; i < valid.length; i += BATCH_WRITE_SIZE) {
    const chunk = valid.slice(i, i + BATCH_WRITE_SIZE);
    try {
      const batch = writeBatch(db);
      for (const s of chunk) {
        const docId = sanitizeFirestoreId(s.id);
        batch.set(
          doc(db, HW_SAMPLES_COLLECTION, docId),
          serializeSampleForFirestore(s, uid)
        );
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, HW_SAMPLES_COLLECTION);
    }
    uploaded += chunk.length;
    onProgress?.({
      phase: `Firestoreへサンプル送信中 (${uploaded.toLocaleString()} / ${valid.length.toLocaleString()}件)`,
      current: uploaded,
      total: valid.length,
      percent: Math.round((uploaded / valid.length) * 100),
    });
  }
  setLastFirestorePushedAt(Date.now());
  return uploaded;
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
  try {
    const valid = current.filter(s => ASCII_LETTER_RE.test(s.label));
    for (let i = 0; i < valid.length; i += 40) {
      const batchSlice = valid.slice(i, i + 40);
      const batch = writeBatch(db);
      for (const s of batchSlice) {
        batch.set(
          doc(db, HW_SAMPLES_COLLECTION, sanitizeFirestoreId(s.id)),
          serializeSampleForFirestore(s, uid)
        );
      }
      await batch.commit();
      sent += batchSlice.length;
    }
    savePendingFirestoreQueue([]);
    setLastFirestorePushedAt(Date.now());
  } catch (err) {
    console.warn('Firestore learner queue flush failed (kept locally):', err);
    if (sent > 0) {
      savePendingFirestoreQueue(current.slice(sent));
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

  if (auth.currentUser?.emailVerified && getLearnerFirestoreQueueCount() > 0) {
    flushLearnerFirestoreQueue().catch(() => {});
  }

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
      if (auth.currentUser?.emailVerified && getLearnerFirestoreQueueCount() > 0) {
        flushLearnerFirestoreQueue().catch(() => {});
      }
      checkSheetsNow();
    }
  }, 60_000);

  const onVis = () => {
    if (document.visibilityState === 'visible') {
      if (auth.currentUser?.emailVerified && getLearnerFirestoreQueueCount() > 0) {
        flushLearnerFirestoreQueue().catch(() => {});
      }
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
