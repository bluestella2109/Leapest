import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { RankingUserItem, UserLearningProfile } from '../types';
import { getUserProfile, getTodayKey } from './history';

export const NICKNAME_SUGGESTIONS = [
  'LEAPマスター',
  '共通テスト満点志望',
  '東大現役合格めざす',
  '英検1級チャレンジャー',
  '速読リズム王',
  '毎朝の単語ルーティン',
  '医学部医学科志望',
  '難関大突破ゼミ生',
  '単語完全制覇',
  '1日100単語マラソン',
  '慶應SFC志望',
  '京大二次対策中',
  '高校英語リベンジャー',
];

export function generateRandomNickname(): string {
  const base = NICKNAME_SUGGESTIONS[Math.floor(Math.random() * NICKNAME_SUGGESTIONS.length)];
  const num = Math.floor(Math.random() * 90) + 10;
  return `${base}#${num}`.slice(0, 20);
}

export interface CloudLeaderboardDoc {
  ownerUid: string;
  nickname: string;
  totalStudySeconds: number;
  todayStudySeconds: number;
  wordsLearned: number;
  streakDays: number;
  quizBestScore: number;
  status: 'studying' | 'online' | 'offline';
  badge: string;
  lastStudyDate: string;
}

/**
 * Subscribe to the shared real-time Firestore leaderboard (bounded to top 50).
 */
export function subscribeToCloudLeaderboard(
  onUpdate: (entries: CloudLeaderboardDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'leaderboard';
  const q = query(collection(db, path), orderBy('totalStudySeconds', 'desc'), limit(50));

  return onSnapshot(
    q,
    snapshot => {
      const todayKey = getTodayKey();
      const rows: CloudLeaderboardDoc[] = [];
      snapshot.forEach(docSnap => {
        const d = docSnap.data();
        if (typeof d.nickname === 'string' && typeof d.totalStudySeconds === 'number') {
          rows.push({
            ownerUid: String(d.ownerUid || docSnap.id),
            nickname: d.nickname,
            totalStudySeconds: Math.max(0, Math.round(d.totalStudySeconds)),
            todayStudySeconds:
              d.lastStudyDate === todayKey ? Math.max(0, Math.round(d.todayStudySeconds || 0)) : 0,
            wordsLearned: Math.max(0, Math.round(d.wordsLearned || 0)),
            streakDays: Math.max(0, Math.round(d.streakDays || 0)),
            quizBestScore: Math.max(0, Math.round(d.quizBestScore || 0)),
            status:
              d.status === 'studying' || d.status === 'online' || d.status === 'offline'
                ? d.status
                : 'online',
            badge: typeof d.badge === 'string' ? d.badge : '',
            lastStudyDate: typeof d.lastStudyDate === 'string' ? d.lastStudyDate : todayKey,
          });
        }
      });
      onUpdate(rows);
    },
    error => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

/**
 * Sync current user's study profile to Firestore `leaderboard/{uid}` so all users see live updates.
 */
export async function syncUserRankingToFirestore(
  user: User | null,
  profile: UserLearningProfile,
  status: 'studying' | 'online' | 'offline' = 'online',
  sessionBonusSeconds: number = 0
): Promise<void> {
  if (!user || !user.emailVerified) return;

  const uid = user.uid;
  const docRef = doc(db, 'leaderboard', uid);
  const todayKey = getTodayKey();

  const safeNickname = (profile.nickname.trim() || user.displayName?.trim() || 'LEAP学習者').slice(0, 20);
  const totalSec = Math.min(100000000, Math.max(0, Math.round(profile.totalStudySeconds + sessionBonusSeconds)));
  const todaySec = Math.min(
    864000,
    Math.max(
      0,
      Math.round((profile.lastStudyDate === todayKey ? profile.todayStudySeconds : 0) + sessionBonusSeconds)
    )
  );
  const words = Math.min(1000000, Math.max(0, Math.round(profile.totalWordsLearned)));
  const streak = Math.min(3650, Math.max(0, Math.round(profile.streakDays)));
  const quizBest = Math.min(1000000, Math.max(0, Math.round(profile.quizBestScore || 0)));
  const badge = (streak > 0 ? `連続${streak}日` : quizBest > 0 ? `最高${quizBest}pt` : '学習中').slice(0, 40);

  try {
    const existing = await getDoc(docRef);
    if (!existing.exists()) {
      await setDoc(docRef, {
        ownerUid: uid,
        nickname: safeNickname,
        totalStudySeconds: totalSec,
        todayStudySeconds: todaySec,
        wordsLearned: words,
        streakDays: streak,
        quizBestScore: quizBest,
        status,
        badge,
        lastStudyDate: todayKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        nickname: safeNickname,
        totalStudySeconds: totalSec,
        todayStudySeconds: todaySec,
        wordsLearned: words,
        streakDays: streak,
        quizBestScore: quizBest,
        status,
        badge,
        lastStudyDate: todayKey,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
  }
}

/**
 * Admin: Delete a ranking entry from Firestore
 */
export async function adminDeleteLeaderboardEntry(entryId: string): Promise<void> {
  const path = `leaderboard/${entryId}`;
  try {
    await deleteDoc(doc(db, 'leaderboard', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Admin: Reset a ranking entry's scores in Firestore
 */
export async function adminResetLeaderboardEntry(entryId: string): Promise<void> {
  const path = `leaderboard/${entryId}`;
  try {
    await updateDoc(doc(db, 'leaderboard', entryId), {
      totalStudySeconds: 0,
      todayStudySeconds: 0,
      wordsLearned: 0,
      streakDays: 0,
      quizBestScore: 0,
      status: 'offline',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Build sorted leaderboard list combining live Firestore cloud docs + local user entry
 */
export function buildMergedLeaderboard(
  cloudEntries: CloudLeaderboardDoc[],
  mode: 'total' | 'today' | 'quiz' = 'total',
  currentSessionElapsed: number = 0,
  currentUserUid?: string | null
): RankingUserItem[] {
  const profile = getUserProfile();
  const todayKey = getTodayKey();
  const localUid = currentUserUid || profile.userId;

  const userTotal = Math.round(profile.totalStudySeconds + currentSessionElapsed);
  const userToday = Math.round(
    (profile.lastStudyDate === todayKey ? profile.todayStudySeconds : 0) + currentSessionElapsed
  );

  const itemsMap = new Map<string, RankingUserItem>();

  for (const entry of cloudEntries) {
    const isMe = Boolean(currentUserUid && entry.ownerUid === currentUserUid);
    itemsMap.set(entry.ownerUid, {
      userId: entry.ownerUid,
      ownerUid: entry.ownerUid,
      nickname: entry.nickname,
      rank: 1,
      totalStudySeconds: isMe ? Math.max(entry.totalStudySeconds, userTotal) : entry.totalStudySeconds,
      todayStudySeconds: isMe ? Math.max(entry.todayStudySeconds, userToday) : entry.todayStudySeconds,
      wordsLearned: isMe ? Math.max(entry.wordsLearned, profile.totalWordsLearned) : entry.wordsLearned,
      streakDays: entry.streakDays,
      quizBestScore: isMe ? Math.max(entry.quizBestScore, profile.quizBestScore || 0) : entry.quizBestScore,
      isCurrentUser: isMe,
      isLiveCloud: true,
      status: isMe && currentSessionElapsed > 0 ? 'studying' : entry.status,
      badge: entry.badge,
      avatarSeed: 0,
    });
  }

  // Ensure current user is always visible even before cloud sync
  if (!itemsMap.has(localUid)) {
    itemsMap.set(localUid, {
      userId: localUid,
      ownerUid: currentUserUid || undefined,
      nickname: profile.nickname.trim() || 'あなた (ローカル)',
      rank: 1,
      totalStudySeconds: userTotal,
      todayStudySeconds: userToday,
      wordsLearned: profile.totalWordsLearned,
      streakDays: profile.streakDays,
      quizBestScore: profile.quizBestScore || 0,
      isCurrentUser: true,
      isLiveCloud: Boolean(currentUserUid),
      status: currentSessionElapsed > 0 ? 'studying' : 'online',
      badge: profile.streakDays > 0 ? `連続${profile.streakDays}日` : '挑戦中',
      avatarSeed: 0,
    });
  }

  const allItems = Array.from(itemsMap.values());

  allItems.sort((a, b) => {
    const valA =
      mode === 'total'
        ? a.totalStudySeconds
        : mode === 'today'
        ? a.todayStudySeconds
        : a.quizBestScore || 0;
    const valB =
      mode === 'total'
        ? b.totalStudySeconds
        : mode === 'today'
        ? b.todayStudySeconds
        : b.quizBestScore || 0;
    return valB - valA;
  });

  return allItems.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

export function getUserRankingSummaryFromList(
  list: RankingUserItem[],
  mode: 'total' | 'today' | 'quiz' = 'total'
): {
  rank: number;
  totalParticipants: number;
  gapToNextSeconds: number | null;
  nextPeerNickname: string | null;
  userTimeSeconds: number;
} {
  const userIndex = list.findIndex(item => item.isCurrentUser);
  if (userIndex === -1) {
    return {
      rank: list.length || 1,
      totalParticipants: list.length || 1,
      gapToNextSeconds: null,
      nextPeerNickname: null,
      userTimeSeconds: 0,
    };
  }

  const userItem = list[userIndex];
  const getVal = (item: RankingUserItem) =>
    mode === 'total'
      ? item.totalStudySeconds
      : mode === 'today'
      ? item.todayStudySeconds
      : item.quizBestScore || 0;

  const userVal = getVal(userItem);
  let gap: number | null = null;
  let nextNick: string | null = null;

  if (userIndex > 0) {
    const ahead = list[userIndex - 1];
    gap = Math.max(1, getVal(ahead) - userVal + 1);
    nextNick = ahead.nickname;
  }

  return {
    rank: userItem.rank,
    totalParticipants: list.length,
    gapToNextSeconds: gap,
    nextPeerNickname: nextNick,
    userTimeSeconds: userVal,
  };
}
