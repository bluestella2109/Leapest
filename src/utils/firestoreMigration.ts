import {
  FirebaseApp,
  deleteApp,
  getApps,
  initializeApp,
} from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  DocumentData,
  Firestore,
  QueryDocumentSnapshot,
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, activeProjectId, activeFirestoreDatabaseId } from '../firebase';
import {
  CompiledHandwritingModel,
  CompiledShapePrototype,
  OrderedNormStroke,
  RESAMPLE_N,
  setCustomHandwritingModel,
} from './handwritingRecognizer';
import {
  TrainingProgress,
  TrainingSample,
  loadCompiledModel,
  loadAllTrainingSamples,
  saveCompiledModel,
  saveTrainingSamplesBatch,
} from './handwritingTrainer';
import {
  HW_MODEL_CHARS_COLLECTION,
  HW_MODEL_META_COLLECTION,
  HW_MODEL_META_DOC_ID,
  HW_SAMPLES_COLLECTION,
  decodePrototypesFromShardJson,
  decodeStrokeModelsFromShardJson,
  markSyncedSampleIds,
  parseSampleFromFirestore,
  pushModelToFirestore,
  pushSamplesBatchToFirestore,
  sanitizeFirestoreId,
  setLastFirestorePulledAt,
  setLastFirestorePushedAt,
} from './handwritingFirestore';
import { PublishedWordTip, sortWordTips } from './wordTipsService';

export interface LegacyFirebaseSourceConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

export const PREVIOUS_FIREBASE_CONFIG: LegacyFirebaseSourceConfig = {
  projectId: 'gen-lang-client-0692604443',
  appId: '1:1035197102616:web:2f2f7c3388551f44a9216d',
  apiKey: 'AIzaSyBKJrNM1jVgDAUGz5H2WfXtq1S2WPD5Fqw',
  authDomain: 'gen-lang-client-0692604443.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-leapest-87d11d45-d18d-43fe-8ba5-9310352c4779',
  storageBucket: 'gen-lang-client-0692604443.firebasestorage.app',
  messagingSenderId: '1035197102616',
};

const LEGACY_APP_NAME = 'leapest-legacy-migration-source';
let activeSourceSignature = '';
let legacyAppRef: FirebaseApp | null = null;
let legacyAuthRef: Auth | null = null;
let legacyDbRef: Firestore | null = null;

function configSignature(cfg: LegacyFirebaseSourceConfig): string {
  return `${cfg.projectId}::${cfg.firestoreDatabaseId}::${cfg.apiKey}`;
}

async function ensureLegacyInstances(
  cfg: LegacyFirebaseSourceConfig = PREVIOUS_FIREBASE_CONFIG
): Promise<{ app: FirebaseApp; auth: Auth; db: Firestore }> {
  const sig = configSignature(cfg);
  if (legacyAppRef && legacyAuthRef && legacyDbRef && activeSourceSignature === sig) {
    return { app: legacyAppRef, auth: legacyAuthRef, db: legacyDbRef };
  }

  const existing = getApps().find(a => a.name === LEGACY_APP_NAME);
  if (existing) {
    try {
      await deleteApp(existing);
    } catch {
      // Ignore cleanup failures
    }
  }

  const app = initializeApp(
    {
      apiKey: cfg.apiKey,
      authDomain: cfg.authDomain,
      projectId: cfg.projectId,
      storageBucket: cfg.storageBucket,
      messagingSenderId: cfg.messagingSenderId,
      appId: cfg.appId,
    },
    LEGACY_APP_NAME
  );
  const lAuth = getAuth(app);
  const dbId = cfg.firestoreDatabaseId.trim() || '(default)';
  const lDb = dbId === '(default)' ? getFirestore(app) : getFirestore(app, dbId);

  legacyAppRef = app;
  legacyAuthRef = lAuth;
  legacyDbRef = lDb;
  activeSourceSignature = sig;
  return { app, auth: lAuth, db: lDb };
}

export function getCurrentDatabaseSummary(): { projectId: string; firestoreDatabaseId: string } {
  return {
    projectId: activeProjectId,
    firestoreDatabaseId: activeFirestoreDatabaseId || '(default)',
  };
}

export async function getLegacySourceUser(
  cfg: LegacyFirebaseSourceConfig = PREVIOUS_FIREBASE_CONFIG
): Promise<User | null> {
  const { auth: lAuth } = await ensureLegacyInstances(cfg);
  if (typeof (lAuth as { authStateReady?: () => Promise<void> }).authStateReady === 'function') {
    await (lAuth as { authStateReady: () => Promise<void> }).authStateReady();
  }
  return lAuth.currentUser;
}

export async function signInLegacySourceWithGoogle(
  cfg: LegacyFirebaseSourceConfig = PREVIOUS_FIREBASE_CONFIG
): Promise<User> {
  const { auth: lAuth } = await ensureLegacyInstances(cfg);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(lAuth, provider);
  return result.user;
}

export async function signOutLegacySource(
  cfg: LegacyFirebaseSourceConfig = PREVIOUS_FIREBASE_CONFIG
): Promise<void> {
  const { auth: lAuth } = await ensureLegacyInstances(cfg);
  await signOut(lAuth);
}

export interface LegacyDatabaseScanResult {
  sourceEmail: string | null;
  wordTipsCount: number;
  hasHandwritingModel: boolean;
  modelShardCount: number;
  modelPrototypeCount: number;
  modelStrokeCount: number;
  modelPointsPerStroke: number;
  samplesCount: number;
  samplesAccessible: boolean;
  adminsCount: number;
  hasSystemConfig: boolean;
  hasHandwritingConfig: boolean;
  warnings: string[];
}

export async function scanLegacyDatabase(
  cfg: LegacyFirebaseSourceConfig = PREVIOUS_FIREBASE_CONFIG
): Promise<LegacyDatabaseScanResult> {
  const { auth: lAuth, db: lDb } = await ensureLegacyInstances(cfg);
  if (!lAuth.currentUser) {
    throw new Error('旧データベースを読み取るため、まず旧DBにGoogleログインしてください');
  }

  const warnings: string[] = [];

  let wordTipsCount = 0;
  try {
    const tipsSnap = await getDocs(query(collection(lDb, 'publishedWordTips'), limit(500)));
    wordTipsCount = tipsSnap.size;
  } catch (err) {
    warnings.push(
      `覚え方配信の読み取りに失敗: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  let hasHandwritingModel = false;
  let modelShardCount = 0;
  let modelPrototypeCount = 0;
  let modelStrokeCount = 0;
  let modelPointsPerStroke = RESAMPLE_N;

  try {
    const metaSnap = await getDoc(doc(lDb, HW_MODEL_META_COLLECTION, HW_MODEL_META_DOC_ID));
    if (metaSnap.exists()) {
      const md = metaSnap.data();
      hasHandwritingModel = true;
      modelPrototypeCount = Number(md.prototypeCount) || 0;
      modelStrokeCount = Number(md.strokeExemplarCount) || 0;
      modelPointsPerStroke = Number(md.pointsPerStroke) || RESAMPLE_N;
    }
    const shardsSnap = await getDocs(query(collection(lDb, HW_MODEL_CHARS_COLLECTION), limit(64)));
    modelShardCount = shardsSnap.size;
    if (modelShardCount > 0) hasHandwritingModel = true;
  } catch (err) {
    warnings.push(
      `手書き認識モデルの読み取りに失敗: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  let samplesCount = 0;
  let samplesAccessible = false;
  try {
    const agg = await getCountFromServer(collection(lDb, HW_SAMPLES_COLLECTION));
    samplesCount = agg.data().count;
    samplesAccessible = true;
  } catch {
    try {
      const uid = lAuth.currentUser.uid;
      const ownAgg = await getCountFromServer(
        query(collection(lDb, HW_SAMPLES_COLLECTION), limit(1))
      );
      samplesCount = ownAgg.data().count;
      samplesAccessible = true;
      if (!uid) samplesAccessible = false;
    } catch (err) {
      warnings.push(
        `手書きサンプル数の取得不可（管理者アカウントでログインすると全件取得できます）: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  let adminsCount = 0;
  try {
    const adminSnap = await getDocs(query(collection(lDb, 'admins'), limit(100)));
    adminsCount = adminSnap.size;
  } catch {
    // Non-admin or empty
  }

  let hasSystemConfig = false;
  try {
    const sysSnap = await getDoc(doc(lDb, 'systemConfig', 'global'));
    hasSystemConfig = sysSnap.exists();
  } catch {
    // Ignore
  }

  let hasHandwritingConfig = false;
  try {
    const cfgSnap = await getDoc(doc(lDb, 'handwritingConfig', 'active'));
    hasHandwritingConfig = cfgSnap.exists();
  } catch {
    // Ignore
  }

  return {
    sourceEmail: lAuth.currentUser.email,
    wordTipsCount,
    hasHandwritingModel,
    modelShardCount,
    modelPrototypeCount,
    modelStrokeCount,
    modelPointsPerStroke,
    samplesCount,
    samplesAccessible,
    adminsCount,
    hasSystemConfig,
    hasHandwritingConfig,
    warnings,
  };
}

export interface MigrationOptions {
  sourceConfig?: LegacyFirebaseSourceConfig;
  includeWordTips?: boolean;
  includeModel?: boolean;
  includeSamples?: boolean;
  includeAdmins?: boolean;
  includeConfigs?: boolean;
  maxSamples?: number;
  onProgress?: (p: TrainingProgress) => void;
}

export interface MigrationResult {
  wordTipsMigrated: number;
  modelShardsMigrated: number;
  modelMetaMigrated: boolean;
  samplesMigrated: number;
  adminsMigrated: number;
  configsMigrated: number;
  warnings: string[];
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  return String(val ?? fallback).slice(0, maxLen);
}

function clampInt(val: unknown, min: number, max: number, fallback = min): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export async function migrateLegacyToCurrentDatabase(
  options: MigrationOptions = {}
): Promise<MigrationResult> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('新データベースへ書き込むには、アプリ本体に認証済みアカウントでログインしてください');
  }
  const currentUid = currentUser.uid;
  const cfg = options.sourceConfig ?? PREVIOUS_FIREBASE_CONFIG;
  const { auth: lAuth, db: lDb } = await ensureLegacyInstances(cfg);
  if (!lAuth.currentUser) {
    throw new Error('先に旧データベースへGoogleログインしてください');
  }

  const includeWordTips = options.includeWordTips !== false;
  const includeModel = options.includeModel !== false;
  const includeSamples = options.includeSamples !== false;
  const includeAdmins = options.includeAdmins !== false;
  const includeConfigs = options.includeConfigs !== false;
  const maxSamples = Math.max(1, Math.min(15000, options.maxSamples ?? 10000));
  const onProgress = options.onProgress;

  const warnings: string[] = [];
  let wordTipsMigrated = 0;
  let modelShardsMigrated = 0;
  let modelMetaMigrated = false;
  let samplesMigrated = 0;
  let adminsMigrated = 0;
  let configsMigrated = 0;

  // 1. Word Tips (publishedWordTips)
  if (includeWordTips) {
    onProgress?.({ phase: '旧DBから「覚え方配信」を取得・移行中...', current: 5, total: 100, percent: 5 });
    try {
      const tipsSnap = await getDocs(query(collection(lDb, 'publishedWordTips'), limit(500)));
      const tipDocs = tipsSnap.docs;
      const migratedTips: PublishedWordTip[] = [];
      for (let i = 0; i < tipDocs.length; i += 100) {
        const chunk = tipDocs.slice(i, i + 100);
        const batch = writeBatch(db);
        for (const d of chunk) {
          const data = d.data();
          const docId = sanitizeFirestoreId(d.id);
          const word = clampString(data.word, 120).trim();
          const meaning = clampString(data.meaning, 240).trim();
          const tip = clampString(data.tip, 1200).trim();
          if (!word || !meaning || !tip) continue;

          const category =
            data.category === 'word' ||
            data.category === 'idiom' ||
            data.category === 'syntax' ||
            data.category === 'grammar' ||
            data.category === 'other'
              ? data.category
              : 'word';

          const payload = {
            word,
            meaning,
            tip,
            exampleEn: clampString(data.exampleEn, 400),
            exampleJp: clampString(data.exampleJp, 400),
            category,
            pinned: Boolean(data.pinned),
            publishedAtMs: clampInt(data.publishedAtMs, 0, 9999999999999, Date.now()),
            updatedAtMs: clampInt(data.updatedAtMs, 0, 9999999999999, Date.now()),
            authorUid: currentUid,
            authorName: clampString(data.authorName || '管理者', 60) || '管理者',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          batch.set(doc(db, 'publishedWordTips', docId), payload);
          migratedTips.push({
            id: docId,
            word: payload.word,
            meaning: payload.meaning,
            tip: payload.tip,
            exampleEn: payload.exampleEn,
            exampleJp: payload.exampleJp,
            category: payload.category,
            pinned: payload.pinned,
            publishedAtMs: payload.publishedAtMs,
            updatedAtMs: payload.updatedAtMs,
            authorUid: payload.authorUid,
            authorName: payload.authorName,
          });
          wordTipsMigrated++;
        }
        await batch.commit();
      }
      if (migratedTips.length > 0 && typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(
            'leapest_word_tips_cache_v1',
            JSON.stringify(sortWordTips(migratedTips).slice(0, 60))
          );
        } catch {
          // Ignore storage error
        }
      }
    } catch (err) {
      warnings.push(
        `覚え方配信の移行に失敗: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // 2. Handwriting Model (handwritingModelChars + handwritingModel/meta)
  if (includeModel) {
    onProgress?.({ phase: '旧DBから手書き認識モデルを取得・移行中...', current: 20, total: 100, percent: 20 });
    try {
      const metaSnap = await getDoc(doc(lDb, HW_MODEL_META_COLLECTION, HW_MODEL_META_DOC_ID));
      const shardsSnap = await getDocs(query(collection(lDb, HW_MODEL_CHARS_COLLECTION), limit(64)));

      const prototypesByChar: Record<string, CompiledShapePrototype[]> = {};
      const strokeModelsByChar: Record<string, OrderedNormStroke[][]> = {};
      const strokeCountStatsByChar: Record<string, Record<number, number>> = {};
      const sampleCountsByChar: Record<string, number> = {};
      const validShardKeys: string[] = [];

      const shardDocs = shardsSnap.docs;
      for (let i = 0; i < shardDocs.length; i += 20) {
        const chunk = shardDocs.slice(i, i + 20);
        const batch = writeBatch(db);
        for (const sdoc of chunk) {
          const d = sdoc.data();
          const ch = String(d.char || '').trim();
          if (!/^[a-zA-Z]$/.test(ch)) continue;
          const key = sdoc.id;
          if (!/^(lower_[a-z]|upper_[A-Z])$/.test(key)) continue;

          const prototypesJson = clampString(d.prototypesJson, 200000, '[]');
          const strokeModelsJson = clampString(d.strokeModelsJson, 150000, '[]');
          const strokeCountStatsJson = clampString(d.strokeCountStatsJson, 2048, '{}');

          batch.set(doc(db, HW_MODEL_CHARS_COLLECTION, key), {
            char: ch,
            sampleCount: clampInt(d.sampleCount, 0, 100000, 0),
            prototypeCount: clampInt(d.prototypeCount, 0, 64, 0),
            strokeExemplarCount: clampInt(d.strokeExemplarCount, 0, 64, 0),
            prototypesJson,
            strokeModelsJson,
            strokeCountStatsJson,
            pointsPerStroke: clampInt(d.pointsPerStroke, 1, 256, RESAMPLE_N),
            updatedBy: currentUid,
            updatedAt: serverTimestamp(),
          });
          validShardKeys.push(key);
          modelShardsMigrated++;

          sampleCountsByChar[ch] = Number(d.sampleCount) || 0;
          try {
            const protos = decodePrototypesFromShardJson(prototypesJson);
            if (protos.length > 0) prototypesByChar[ch] = protos;
          } catch {
            // Skip malformed
          }
          try {
            const strokes = decodeStrokeModelsFromShardJson(strokeModelsJson);
            if (strokes.length > 0) strokeModelsByChar[ch] = strokes;
          } catch {
            // Skip malformed
          }
          try {
            const stats = JSON.parse(strokeCountStatsJson);
            if (stats && typeof stats === 'object') {
              strokeCountStatsByChar[ch] = stats as Record<number, number>;
            }
          } catch {
            // Skip malformed
          }
        }
        await batch.commit();
      }

      if (metaSnap.exists()) {
        const md = metaSnap.data();
        const now = Date.now();
        const csvKeys =
          String(md.charKeysCsv || '').trim() || validShardKeys.sort().join(',').slice(0, 1024);

        await setDoc(doc(db, HW_MODEL_META_COLLECTION, HW_MODEL_META_DOC_ID), {
          version: clampInt(md.version, 1, 1000, 1),
          enabled: Boolean(md.enabled),
          updatedAtMs: now,
          modelLastTrainedAt: clampInt(md.modelLastTrainedAt, 0, 9999999999999, now),
          totalSamplesTrained: clampInt(md.totalSamplesTrained, 0, 1000000, 0),
          sampleCount: clampInt(md.sampleCount, 0, 1000000, 0),
          prototypeCount: clampInt(md.prototypeCount, 0, 10000, 0),
          strokeExemplarCount: clampInt(md.strokeExemplarCount, 0, 10000, 0),
          pointsPerStroke: clampInt(md.pointsPerStroke, 1, 256, RESAMPLE_N),
          charKeysCsv: csvKeys.slice(0, 1024),
          updatedBy: currentUid,
          updatedAt: serverTimestamp(),
        });
        modelMetaMigrated = true;

        if (Object.keys(prototypesByChar).length > 0) {
          const compiled: CompiledHandwritingModel = {
            version: Number(md.version) || 1,
            enabled: Boolean(md.enabled),
            lastTrainedAt: Number(md.modelLastTrainedAt) || now,
            totalSamplesTrained: Number(md.totalSamplesTrained) || Number(md.sampleCount) || 0,
            sampleCountsByChar,
            prototypesByChar,
            strokeModelsByChar,
            strokeCountStatsByChar,
          };
          await saveCompiledModel(compiled);
          setCustomHandwritingModel(compiled, 'firestore');
          setLastFirestorePulledAt(now);
          setLastFirestorePushedAt(now);
        }
      }
    } catch (err) {
      warnings.push(
        `手書きモデルの移行に失敗: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // 3. Handwriting Samples (handwritingSamples)
  if (includeSamples) {
    onProgress?.({ phase: '旧DBから手書きサンプルを移行中...', current: 35, total: 100, percent: 35 });
    try {
      let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
      let totalFetched = 0;

      while (totalFetched < maxSamples) {
        const pageLimit = Math.min(250, maxSamples - totalFetched);
        const constraints = [orderBy(documentId()), limit(pageLimit)];
        const q = cursor
          ? query(collection(lDb, HW_SAMPLES_COLLECTION), ...constraints, startAfter(cursor))
          : query(collection(lDb, HW_SAMPLES_COLLECTION), ...constraints);

        const snap = await getDocs(q);
        if (snap.empty) break;

        const docs = snap.docs;
        totalFetched += docs.length;
        cursor = docs[docs.length - 1];

        const parsedSamples: TrainingSample[] = [];
        const syncedIds: string[] = [];

        for (let i = 0; i < docs.length; i += 150) {
          const chunk = docs.slice(i, i + 150);
          const batch = writeBatch(db);
          let chunkWrites = 0;

          for (const d of chunk) {
            const raw = d.data();
            const docId = sanitizeFirestoreId(d.id);
            const label = String(raw.label ?? '').trim();
            if (!/^[a-zA-Z]$/.test(label)) continue;

            const source =
              raw.source === 'manual' ||
              raw.source === 'synthetic' ||
              raw.source === 'csv_import' ||
              raw.source === 'json_import'
                ? raw.source
                : 'json_import';

            const ratioNum = Number(raw.aspectRatio);
            const aspectRatio = Number.isFinite(ratioNum)
              ? Math.max(0, Math.min(100, ratioNum))
              : 1;

            const payload = {
              ownerUid: currentUid,
              label,
              source,
              createdAtMs: clampInt(raw.createdAtMs, 0, 9999999999999, Date.now()),
              aspectRatio,
              holes: clampInt(raw.holes, 0, 50, 0),
              strokeCount: clampInt(raw.strokeCount, 0, 50, 0),
              hasUpperDot: Boolean(raw.hasUpperDot),
              hasCrossbar: Boolean(raw.hasCrossbar),
              aspectVec: clampString(raw.aspectVec, 6000),
              stretchVec: clampString(raw.stretchVec, 6000),
              hogVec: clampString(raw.hogVec, 2000),
              orderedStrokesJson: clampString(raw.orderedStrokesJson, 40000, '[]'),
              pointsPerStroke: clampInt(raw.pointsPerStroke, 0, 256, 0),
              createdAt: serverTimestamp(),
            };

            batch.set(doc(db, HW_SAMPLES_COLLECTION, docId), payload);
            chunkWrites++;
            syncedIds.push(docId);

            const parsed = parseSampleFromFirestore(docId, payload);
            if (parsed) parsedSamples.push(parsed);
          }

          if (chunkWrites > 0) {
            await batch.commit();
            samplesMigrated += chunkWrites;
          }
        }

        if (parsedSamples.length > 0) {
          await saveTrainingSamplesBatch(parsedSamples);
        }
        if (syncedIds.length > 0) {
          markSyncedSampleIds(syncedIds);
        }

        onProgress?.({
          phase: `手書きサンプルを移行中 (${samplesMigrated.toLocaleString()}件)...`,
          current: Math.min(90, 35 + Math.round((totalFetched / Math.max(1, maxSamples)) * 55)),
          total: 100,
          percent: Math.min(90, 35 + Math.round((samplesMigrated / Math.max(100, totalFetched)) * 45)),
        });

        if (docs.length < pageLimit) break;
      }
      if (samplesMigrated > 0) {
        setLastFirestorePushedAt(Date.now());
      }
    } catch (err) {
      warnings.push(
        `手書きサンプルの移行に失敗: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // 4. Admins (admins/{uid})
  if (includeAdmins) {
    onProgress?.({ phase: '管理者情報を移行中...', current: 92, total: 100, percent: 92 });
    try {
      const adminSnap = await getDocs(query(collection(lDb, 'admins'), limit(100)));
      for (const d of adminSnap.docs) {
        const adminUid = sanitizeFirestoreId(d.id);
        try {
          await setDoc(doc(db, 'admins', adminUid), {
            grantedBy: currentUid,
            createdAt: serverTimestamp(),
          });
          adminsMigrated++;
        } catch {
          // Non-bootstrapped admin or existing doc cannot overwrite without update permission
        }
      }
    } catch {
      // Ignore if unreadable
    }
  }

  // 5. System & Handwriting Sheet Config
  if (includeConfigs) {
    onProgress?.({ phase: 'システム・スプレッドシート設定を移行中...', current: 96, total: 100, percent: 96 });
    try {
      const sysSnap = await getDoc(doc(lDb, 'systemConfig', 'global'));
      if (sysSnap.exists()) {
        const sd = sysSnap.data();
        const notice = clampString(sd.notice, 200);
        await setDoc(doc(db, 'systemConfig', 'global'), {
          notice,
          updatedBy: currentUid,
          updatedAt: serverTimestamp(),
        });
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem('vocatimer_system_notice_v1', notice.trim());
          } catch {
            // Ignore
          }
        }
        configsMigrated++;
      }
    } catch (err) {
      warnings.push(
        `システム設定の移行に失敗: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    try {
      const hwCfgSnap = await getDoc(doc(lDb, 'handwritingConfig', 'active'));
      if (hwCfgSnap.exists()) {
        const hd = hwCfgSnap.data();
        const spreadsheetId = clampString(hd.spreadsheetId, 128);
        if (spreadsheetId.length >= 10 && /^[a-zA-Z0-9_-]+$/.test(spreadsheetId)) {
          await setDoc(doc(db, 'handwritingConfig', 'active'), {
            spreadsheetId,
            spreadsheetTitle: clampString(hd.spreadsheetTitle || 'Leapest 手書きデータ', 120) || 'Leapest 手書きデータ',
            isPublicReadable: Boolean(hd.isPublicReadable),
            sampleCount: clampInt(hd.sampleCount, 0, 1000000, 0),
            prototypeCount: clampInt(hd.prototypeCount, 0, 10000, 0),
            strokeExemplarCount: clampInt(hd.strokeExemplarCount, 0, 10000, 0),
            syncRevision: clampInt(hd.syncRevision, 0, 1000000000, 0),
            lastSyncedAt: clampInt(hd.lastSyncedAt, 0, 9999999999999, Date.now()),
            updatedBy: currentUid,
            updatedAt: serverTimestamp(),
          });
          configsMigrated++;
        }
      }
    } catch (err) {
      warnings.push(
        `手書きシート設定の移行に失敗: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  onProgress?.({ phase: '移行完了', current: 100, total: 100, percent: 100 });

  return {
    wordTipsMigrated,
    modelShardsMigrated,
    modelMetaMigrated,
    samplesMigrated,
    adminsMigrated,
    configsMigrated,
    warnings,
  };
}

/**
 * Mirrors whatever is currently cached locally in IndexedDB / localStorage into the new Firestore DB.
 */
export async function reflectLocalDataToCurrentDatabase(
  onProgress?: (p: TrainingProgress) => void
): Promise<{ samplesUploaded: number; modelPublished: boolean }> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('新データベースへ反映するにはログインが必要です');
  }

  const samples = await loadAllTrainingSamples();
  let samplesUploaded = 0;
  if (samples.length > 0) {
    const res = await pushSamplesBatchToFirestore(samples, onProgress, { force: false });
    samplesUploaded = res.uploaded;
  }

  const model = await loadCompiledModel();
  let modelPublished = false;
  if (model && Object.keys(model.prototypesByChar || {}).length > 0) {
    await pushModelToFirestore({
      model,
      sampleCount: Math.max(samples.length, model.totalSamplesTrained || 0),
      force: true,
      onProgress,
    });
    modelPublished = true;
  }

  return { samplesUploaded, modelPublished };
}
