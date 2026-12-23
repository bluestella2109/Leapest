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
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, activeProjectId, activeFirestoreDatabaseId } from '../firebase';
import { PublishedWordTip, sortWordTips } from './wordTipsService';

export interface MigrationProgress {
  phase: string;
  current: number;
  total: number;
  percent: number;
}

function sanitizeFirestoreId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[\/\\\s#?\[\]*]/g, '_')
    .slice(0, 128);
  return cleaned || `doc_${Date.now()}`;
}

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
  adminsCount: number;
  hasSystemConfig: boolean;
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

  return {
    sourceEmail: lAuth.currentUser.email,
    wordTipsCount,
    adminsCount,
    hasSystemConfig,
    warnings,
  };
}

export interface MigrationOptions {
  sourceConfig?: LegacyFirebaseSourceConfig;
  includeWordTips?: boolean;
  includeAdmins?: boolean;
  includeConfigs?: boolean;
  onProgress?: (p: MigrationProgress) => void;
}

export interface MigrationResult {
  wordTipsMigrated: number;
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
  const includeAdmins = options.includeAdmins !== false;
  const includeConfigs = options.includeConfigs !== false;
  const onProgress = options.onProgress;

  const warnings: string[] = [];
  let wordTipsMigrated = 0;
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

  // 2. Admins (admins/{uid})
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

  // 3. System Config
  if (includeConfigs) {
    onProgress?.({ phase: 'システム設定を移行中...', current: 85, total: 100, percent: 85 });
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
  }

  onProgress?.({ phase: '移行完了', current: 100, total: 100, percent: 100 });

  return {
    wordTipsMigrated,
    adminsMigrated,
    configsMigrated,
    warnings,
  };
}
