import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

export type WordTipCategory = 'word' | 'idiom' | 'syntax' | 'grammar' | 'other';

export interface PublishedWordTip {
  id: string;
  word: string;
  meaning: string;
  tip: string;
  exampleEn: string;
  exampleJp: string;
  category: WordTipCategory;
  pinned: boolean;
  publishedAtMs: number;
  updatedAtMs: number;
  authorUid: string;
  authorName: string;
}

export interface WordTipInput {
  word: string;
  meaning: string;
  tip: string;
  exampleEn?: string;
  exampleJp?: string;
  category: WordTipCategory;
  pinned?: boolean;
}

export const WORD_TIP_CATEGORY_LABELS: Record<WordTipCategory, string> = {
  word: '英単語',
  idiom: '英熟語',
  syntax: '構文',
  grammar: '文法・論表',
  other: 'その他',
};

const COLLECTION_NAME = 'publishedWordTips';
const LOCAL_CACHE_KEY = 'leapest_word_tips_cache_v1';

function readCachedTips(): PublishedWordTip[] {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedTips(tips: PublishedWordTip[]): void {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(tips.slice(0, 60)));
  } catch {
    // Ignore storage quota errors
  }
}

export function sortWordTips(tips: PublishedWordTip[]): PublishedWordTip[] {
  return [...tips].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.publishedAtMs - a.publishedAtMs;
  });
}

function makeTipId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `tip_${Date.now()}_${rand}`;
}

export function subscribePublishedWordTips(
  onData: (tips: PublishedWordTip[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  // Show cached tips immediately while live snapshot connects
  const cached = readCachedTips();
  if (cached.length > 0) {
    onData(sortWordTips(cached));
  }

  const q = query(
    collection(db, COLLECTION_NAME),
    orderBy('publishedAtMs', 'desc'),
    limit(60)
  );

  return onSnapshot(
    q,
    snap => {
      const items: PublishedWordTip[] = [];
      snap.forEach(docSnap => {
        const d = docSnap.data();
        if (typeof d.word !== 'string' || typeof d.tip !== 'string') return;
        items.push({
          id: docSnap.id,
          word: d.word,
          meaning: typeof d.meaning === 'string' ? d.meaning : '',
          tip: d.tip,
          exampleEn: typeof d.exampleEn === 'string' ? d.exampleEn : '',
          exampleJp: typeof d.exampleJp === 'string' ? d.exampleJp : '',
          category:
            d.category === 'word' ||
            d.category === 'idiom' ||
            d.category === 'syntax' ||
            d.category === 'grammar' ||
            d.category === 'other'
              ? d.category
              : 'word',
          pinned: Boolean(d.pinned),
          publishedAtMs: typeof d.publishedAtMs === 'number' ? d.publishedAtMs : 0,
          updatedAtMs: typeof d.updatedAtMs === 'number' ? d.updatedAtMs : 0,
          authorUid: typeof d.authorUid === 'string' ? d.authorUid : '',
          authorName: typeof d.authorName === 'string' ? d.authorName : '管理者',
        });
      });
      const sorted = sortWordTips(items);
      writeCachedTips(sorted);
      onData(sorted);
    },
    err => {
      console.warn('publishedWordTips subscription error:', err);
      onError?.(err);
    }
  );
}

export async function publishWordTip(input: WordTipInput): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('管理者アカウントでログインしてください');

  const word = input.word.trim().slice(0, 120);
  const meaning = input.meaning.trim().slice(0, 240);
  const tip = input.tip.trim().slice(0, 1200);
  const exampleEn = (input.exampleEn ?? '').trim().slice(0, 400);
  const exampleJp = (input.exampleJp ?? '').trim().slice(0, 400);
  if (!word || !meaning || !tip) {
    throw new Error('英単語・意味・覚え方をすべて入力してください');
  }

  const now = Date.now();
  const id = makeTipId();
  const authorName = (user.displayName || user.email?.split('@')[0] || '管理者').slice(0, 60);

  try {
    await setDoc(doc(db, COLLECTION_NAME, id), {
      word,
      meaning,
      tip,
      exampleEn,
      exampleJp,
      category: input.category,
      pinned: Boolean(input.pinned),
      publishedAtMs: now,
      updatedAtMs: now,
      authorUid: user.uid,
      authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COLLECTION_NAME}/${id}`);
  }
}

export async function updateWordTip(
  id: string,
  input: WordTipInput
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('管理者アカウントでログインしてください');

  const word = input.word.trim().slice(0, 120);
  const meaning = input.meaning.trim().slice(0, 240);
  const tip = input.tip.trim().slice(0, 1200);
  const exampleEn = (input.exampleEn ?? '').trim().slice(0, 400);
  const exampleJp = (input.exampleJp ?? '').trim().slice(0, 400);
  if (!word || !meaning || !tip) {
    throw new Error('英単語・意味・覚え方をすべて入力してください');
  }

  const authorName = (user.displayName || user.email?.split('@')[0] || '管理者').slice(0, 60);

  try {
    await updateDoc(doc(db, COLLECTION_NAME, id), {
      word,
      meaning,
      tip,
      exampleEn,
      exampleJp,
      category: input.category,
      pinned: Boolean(input.pinned),
      updatedAtMs: Date.now(),
      authorName,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION_NAME}/${id}`);
  }
}

export async function deleteWordTip(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTION_NAME}/${id}`);
  }
}
