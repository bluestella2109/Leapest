import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Trophy,
  Crown,
  Clock,
  CheckCircle2,
  User,
  Settings,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Sparkles,
  X,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { WordItem, ThemeMode } from '../types';
import { getUserProfile, getStoredSessions } from '../utils/history';
import { getMasteredWords } from '../utils/wordbook';
import { RpgFrameCorners } from './RpgDecorations';

const USERNAME_STORAGE_KEY = 'leapest_ranking_username_v1';
const GAS_URL_STORAGE_KEY = 'leapest_gas_webapp_url_v1';

interface LeaderboardEntry {
  username: string;
  weeklyStudySeconds: number;
  masteredCount: number;
  updatedAt: string;
}

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  words: WordItem[];
  theme: ThemeMode;
}

// Helper to get current week's Monday 00:00 to Sunday 23:59 timestamp range
function getCurrentWeekRange() {
  const now = new Date();
  const day = now.getDay(); // 0 (Sun) - 6 (Sat)
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  mon.setHours(0, 0, 0, 0);

  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  sun.setHours(23, 59, 59, 999);

  return { start: mon.getTime(), end: sun.getTime() };
}

function formatDurationHm(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}時間 ${m}分`;
  return `${m}分`;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  onClose,
  words,
  theme,
}) => {
  const [username, setUsername] = useState<string>(() => {
    try {
      return localStorage.getItem(USERNAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [usernameDraft, setUsernameDraft] = useState<string>(username);
  const [isEditingUsername, setIsEditingUsername] = useState<boolean>(!username);

  const [gasUrl, setGasUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(GAS_URL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [gasUrlDraft, setGasUrlDraft] = useState<string>(gasUrl);
  const [isConfigOpen, setIsConfigOpen] = useState<boolean>(false);
  const [showGasCodeModal, setShowGasCodeModal] = useState<boolean>(false);

  const [rankings, setRankings] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Calculate current user's weekly study time and mastered word count
  const myStats = useMemo(() => {
    const history = getStoredSessions();
    const { start, end } = getCurrentWeekRange();
    const weeklySec = history
      .filter(h => h.timestamp >= start && h.timestamp <= end)
      .reduce((acc, h) => acc + (h.durationSeconds || 0), 0);

    const masteredSet = getMasteredWords();
    const masteredCount = Math.min(words.length || 2300, masteredSet.size);

    return {
      weeklyStudySeconds: weeklySec,
      masteredCount,
    };
  }, [words.length]);

  const handleSaveUsername = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = usernameDraft.trim();
    if (!trimmed) return;
    try {
      localStorage.setItem(USERNAME_STORAGE_KEY, trimmed);
    } catch {}
    setUsername(trimmed);
    setIsEditingUsername(false);
  };

  const handleSaveGasUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = gasUrlDraft.trim();
    try {
      localStorage.setItem(GAS_URL_STORAGE_KEY, trimmed);
    } catch {}
    setGasUrl(trimmed);
    setIsConfigOpen(false);
    fetchRankings(trimmed);
  };

  // Fetch or Sync Rankings
  const fetchRankings = useCallback(async (targetGasUrl?: string) => {
    const url = targetGasUrl !== undefined ? targetGasUrl : gasUrl;
    if (!url) {
      // Fallback local mock leaderboard if GAS URL not set
      const currentName = username || '冒険者';
      const mockList: LeaderboardEntry[] = [
        { username: currentName, weeklyStudySeconds: myStats.weeklyStudySeconds, masteredCount: myStats.masteredCount, updatedAt: new Date().toISOString() },
        { username: 'アリストテレス', weeklyStudySeconds: 14400, masteredCount: 1850, updatedAt: new Date().toISOString() },
        { username: 'プラトン', weeklyStudySeconds: 12600, masteredCount: 1620, updatedAt: new Date().toISOString() },
        { username: 'ソクラテス', weeklyStudySeconds: 10800, masteredCount: 1400, updatedAt: new Date().toISOString() },
        { username: 'キケロ', weeklyStudySeconds: 7200, masteredCount: 980, updatedAt: new Date().toISOString() },
      ];
      mockList.sort((a, b) => b.weeklyStudySeconds - a.weeklyStudySeconds || b.masteredCount - a.masteredCount);
      setRankings(mockList);
      return;
    }

    setIsLoading(true);
    setSyncStatus('スプレッドシートからデータを取得中...');
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setRankings(data);
        setSyncStatus('ランキングを更新しました');
      } else if (data.rankings && Array.isArray(data.rankings)) {
        setRankings(data.rankings);
        setSyncStatus('ランキングを更新しました');
      } else {
        throw new Error('Invalid data format');
      }
    } catch (err) {
      console.warn('Failed to fetch from GAS:', err);
      setSyncStatus('データ取得に失敗しました。URLまたはGASのデプロイを確認してください。');
      // Fallback
      setRankings([
        { username: username || '冒険者', weeklyStudySeconds: myStats.weeklyStudySeconds, masteredCount: myStats.masteredCount, updatedAt: new Date().toISOString() },
      ]);
    } finally {
      setIsLoading(false);
      setTimeout(() => setSyncStatus(null), 3000);
    }
  }, [gasUrl, username, myStats]);

  // Push my score to GAS Web App
  const syncMyScore = useCallback(async () => {
    if (!username || !gasUrl) return;
    setIsLoading(true);
    setSyncStatus('スプレッドシートへ送信中...');
    try {
      const payload = {
        username,
        weeklyStudySeconds: myStats.weeklyStudySeconds,
        masteredCount: myStats.masteredCount,
        updatedAt: new Date().toISOString(),
      };
      await fetch(gasUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setSyncStatus('スコアをリアルタイム送信しました！');
      await fetchRankings();
    } catch (err) {
      console.warn('Failed to sync score:', err);
      setSyncStatus('送信に失敗しました（CORSまたはネットワークエラー）');
    } finally {
      setIsLoading(false);
      setTimeout(() => setSyncStatus(null), 3000);
    }
  }, [gasUrl, username, myStats, fetchRankings]);

  useEffect(() => {
    if (isOpen) {
      fetchRankings();
      if (username && gasUrl) {
        syncMyScore();
      }
    }
  }, [isOpen, fetchRankings, syncMyScore, username, gasUrl]);

  if (!isOpen) return null;

  const gasCodeSnippet = `// === Google Apps Script (GAS) コード ===
// 1. Googleスプレッドシートを開き、拡張機能 > Apps Script を開く
// 2. 下記のコードを貼り付けて、「デプロイ > 新しいデプロイ」で種類を「ウェブアプリ」に設定
// 3. アクセスできるユーザーを「全員 (Anyone)」にしてデプロイし、URLをコピーしてください。

function doGet(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var rows = sheet.getDataRange().getValues();
  var rankings = [];
  
  // ヘッダー行をスキップして読み込み (2行目以降)
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (r[0]) {
      rankings.push({
        username: String(r[0]),
        weeklyStudySeconds: Number(r[1]) || 0,
        masteredCount: Number(r[2]) || 0,
        updatedAt: String(r[3] || '')
      });
    }
  }
  
  // 週間学習時間順、次に習得語数順でソート
  rankings.sort(function(a, b) {
    if (b.weeklyStudySeconds !== a.weeklyStudySeconds) {
      return b.weeklyStudySeconds - a.weeklyStudySeconds;
    }
    return b.masteredCount - a.masteredCount;
  });
  
  return ContentService.createTextOutput(JSON.stringify(rankings))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    // ヘッダーがなければ作成
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["ユーザー名", "週間学習秒数", "習得語数", "更新日時"]);
    }
    
    var data = JSON.parse(e.postData.contents);
    var username = data.username;
    var weeklySec = data.weeklyStudySeconds;
    var mastered = data.masteredCount;
    var updatedAt = data.updatedAt;
    
    var rows = sheet.getDataRange().getValues();
    var foundRow = -1;
    
    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][0]) === String(username)) {
        foundRow = i + 1;
        break;
      }
    }
    
    if (foundRow > 0) {
      sheet.getRange(foundRow, 2, 1, 3).setValues([[weeklySec, mastered, updatedAt]]);
    } else {
      sheet.appendRow([username, weeklySec, mastered, updatedAt]);
    }
    
    return ContentService.createTextOutput(JSON.stringify({status: "success"}))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}`;

  const copyGasCodeToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(gasCodeSnippet);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {}
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 dark:bg-black/85 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="週間学習ランキング"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="relative w-full max-w-2xl max-h-[90vh] bg-white dark:bg-[#161024] border-2 border-[#C9A45C]/70 dark:border-[#C9A45C]/40 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-card-enter"
      >
        <RpgFrameCorners />

        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-purple-200/80 dark:border-purple-900/50 bg-[#FAF7FF] dark:bg-[#1C142C]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-br from-[#C9A45C] to-amber-600 text-white shadow-sm">
              <Trophy className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#241738] dark:text-white">
                週間学習ランキング (月〜日)
              </h2>
              <p className="text-[11px] font-mono text-[#8C6D32] dark:text-[#E4C988]">
                Googleスプレッドシート連携
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsConfigOpen(prev => !prev)}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:border-[#C9A45C] transition cursor-pointer"
              title="GAS連携設定"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/50 text-[#5D4B7A] dark:text-purple-200 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Username Registration Banner */}
          <div className="rounded-2xl border border-purple-200 dark:border-purple-800/80 bg-purple-50/70 dark:bg-[#1E1533] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-[#241738] dark:text-white">
                <User className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>プレイヤー名: </span>
                <span className="font-mono text-purple-700 dark:text-purple-300">
                  {username || '未登録'}
                </span>
              </div>
              {!isEditingUsername && (
                <button
                  type="button"
                  onClick={() => setIsEditingUsername(true)}
                  className="text-xs font-bold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                >
                  名前を変更
                </button>
              )}
            </div>

            {isEditingUsername && (
              <form onSubmit={handleSaveUsername} className="flex gap-2">
                <input
                  type="text"
                  maxLength={20}
                  value={usernameDraft}
                  onChange={e => setUsernameDraft(e.target.value)}
                  placeholder="ユーザー名を入力 (例: アテネの賢者)"
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#130E20] border border-purple-300 dark:border-purple-700 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                  autoFocus
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  登録
                </button>
              </form>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-purple-200/60 dark:border-purple-900/50 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-[#4B386B] dark:text-purple-200">
                <Clock className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>今週の学習時間: <strong>{formatDurationHm(myStats.weeklyStudySeconds)}</strong></span>
              </div>
              <div className="flex items-center gap-1.5 font-medium text-[#4B386B] dark:text-purple-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>習得済み語数: <strong>{myStats.masteredCount} / {words.length || 2300}語</strong></span>
              </div>
            </div>
          </div>

          {/* Collapsible GAS Setup Panel */}
          {isConfigOpen && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-3 animate-card-enter">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Google Apps Script (GAS) Web App 連携設定</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGasCodeModal(true)}
                  className="text-xs font-bold text-amber-800 dark:text-amber-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>GASコードを見る・コピーする</span>
                </button>
              </div>

              <form onSubmit={handleSaveGasUrl} className="space-y-2">
                <label className="text-[11px] font-medium text-amber-900/80 dark:text-amber-200/80 block">
                  デプロイしたウェブアプリのURL (https://script.google.com/macros/s/.../exec)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={gasUrlDraft}
                    onChange={e => setGasUrlDraft(e.target.value)}
                    placeholder="https://script.google.com/macros/s/..."
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#130E20] border border-amber-300 dark:border-amber-700 text-xs text-[#241738] dark:text-white outline-none focus:border-amber-500 font-mono"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer shadow-xs"
                  >
                    保存
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* GAS Code view modal or expandable box */}
          {showGasCodeModal && (
            <div className="rounded-2xl border border-[#C9A45C] bg-[#161024] p-4 space-y-3 text-purple-100 animate-card-enter">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-[#E4C988]">Google Apps Script (GAS) 埋め込み用ソースコード</div>
                <button
                  type="button"
                  onClick={copyGasCodeToClipboard}
                  className="px-3 py-1.5 rounded-lg bg-[#C9A45C] hover:bg-amber-500 text-[#161024] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'コピー完了！' : 'コードをコピー'}</span>
                </button>
              </div>
              <pre className="p-3 rounded-xl bg-[#0F0A18] text-[10px] font-mono text-purple-200 overflow-x-auto max-h-48 border border-purple-900">
                {gasCodeSnippet}
              </pre>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowGasCodeModal(false)}
                  className="px-3 py-1.5 rounded-xl border border-purple-700 text-xs font-semibold text-purple-200 cursor-pointer"
                >
                  閉じる
                </button>
              </div>
            </div>
          )}

          {/* Action Sync Button & Status */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-[#5D4B7A] dark:text-purple-300/80">
              <Sparkles className="w-3.5 h-3.5 text-purple-500" />
              <span>月曜〜日曜の週間学習時間と習得語数で競い合おう！</span>
            </div>

            <div className="flex items-center gap-2">
              {gasUrl && username && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={syncMyScore}
                  className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>スコアを送信</span>
                </button>
              )}
              <button
                type="button"
                disabled={isLoading}
                onClick={() => fetchRankings()}
                className="px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1E1533] text-xs font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>更新</span>
              </button>
            </div>
          </div>

          {syncStatus && (
            <div className="px-3 py-2 rounded-xl bg-purple-100 dark:bg-purple-950/60 border border-purple-300 dark:border-purple-700 text-xs font-bold text-purple-800 dark:text-purple-200 text-center animate-fade-in">
              {syncStatus}
            </div>
          )}

          {/* Rankings Table */}
          <div className="border border-purple-200 dark:border-purple-800/80 rounded-2xl overflow-hidden bg-white/95 dark:bg-[#1B142B]/95 shadow-sm">
            <div className="grid grid-cols-12 px-4 py-2.5 bg-purple-100/70 dark:bg-[#23193A] text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300 uppercase">
              <div className="col-span-2 text-center">順位</div>
              <div className="col-span-4">ユーザー名</div>
              <div className="col-span-3 text-right">週間学習時間</div>
              <div className="col-span-3 text-right">習得語数</div>
            </div>

            <div className="divide-y divide-purple-100 dark:divide-purple-900/50 max-h-72 overflow-y-auto">
              {rankings.length === 0 ? (
                <div className="text-center py-8 text-xs text-[#5D4B7A] dark:text-purple-300/70">
                  ランキングデータがありません
                </div>
              ) : (
                rankings.map((r, idx) => {
                  const isMe = r.username === username;
                  const rankNum = idx + 1;
                  return (
                    <div
                      key={`${r.username}-${idx}`}
                      className={`grid grid-cols-12 px-4 py-3 items-center text-xs transition ${
                        isMe
                          ? 'bg-purple-100/80 dark:bg-purple-900/40 font-bold'
                          : 'hover:bg-purple-50/50 dark:hover:bg-[#23193A]/50'
                      }`}
                    >
                      <div className="col-span-2 text-center font-mono font-bold flex items-center justify-center gap-1">
                        {rankNum === 1 ? (
                          <span className="w-6 h-6 rounded-full bg-amber-400 text-white flex items-center justify-center shadow-xs">🥇</span>
                        ) : rankNum === 2 ? (
                          <span className="w-6 h-6 rounded-full bg-slate-300 text-slate-800 flex items-center justify-center shadow-xs">🥈</span>
                        ) : rankNum === 3 ? (
                          <span className="w-6 h-6 rounded-full bg-amber-700 text-white flex items-center justify-center shadow-xs">🥉</span>
                        ) : (
                          <span className="text-[#5D4B7A] dark:text-purple-400">{rankNum}</span>
                        )}
                      </div>
                      <div className="col-span-4 font-bold text-[#241738] dark:text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{r.username}</span>
                        {isMe && (
                          <span className="px-1.5 py-0.5 rounded-md bg-purple-600 text-white text-[9px]">あなた</span>
                        )}
                      </div>
                      <div className="col-span-3 text-right font-mono text-purple-700 dark:text-purple-300 font-semibold">
                        {formatDurationHm(r.weeklyStudySeconds)}
                      </div>
                      <div className="col-span-3 text-right font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                        {r.masteredCount} 語
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
