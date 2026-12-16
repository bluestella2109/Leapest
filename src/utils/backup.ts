export interface LeapestBackupPayload {
  app: 'Leapest';
  version: 1;
  exportedAt: string;
  entries: Record<string, string>;
}

const EXCLUDED_CACHE_KEYS = new Set([
  'vocatimer_sheet_words_cache_v4',
  'vocatimer_sheet_raw_csv_v4',
  'vocatimer_sheet_last_sync_v4',
  'leapest_cached_rankings_v2',
]);

export function createBackupJson(): string {
  const entries: Record<string, string> = {};
  if (typeof localStorage !== 'undefined') {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (EXCLUDED_CACHE_KEYS.has(key)) continue;
      if (key.startsWith('vocatimer_') || key.startsWith('leapest_')) {
        const val = localStorage.getItem(key);
        if (val !== null) {
          entries[key] = val;
        }
      }
    }
  }
  const payload: LeapestBackupPayload = {
    app: 'Leapest',
    version: 1,
    exportedAt: new Date().toISOString(),
    entries,
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadBackupFile(): void {
  const json = createBackupJson();
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `leapest-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function restoreBackupFromJson(rawJson: string): { ok: boolean; count: number; error?: string } {
  try {
    const parsed = JSON.parse(rawJson) as Partial<LeapestBackupPayload>;
    if (!parsed || parsed.app !== 'Leapest' || !parsed.entries || typeof parsed.entries !== 'object') {
      return { ok: false, count: 0, error: 'Leapestのバックアップファイル形式ではありません。' };
    }
    let count = 0;
    for (const [key, val] of Object.entries(parsed.entries)) {
      if ((key.startsWith('vocatimer_') || key.startsWith('leapest_')) && typeof val === 'string') {
        localStorage.setItem(key, val);
        count++;
      }
    }
    return { ok: true, count };
  } catch {
    return { ok: false, count: 0, error: 'JSONファイルの読み込みに失敗しました。' };
  }
}
