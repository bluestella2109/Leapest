import { WordItem, getSyntaxPart } from '../types';
import { stripWordMarkup } from './wordFormat';
import { SYNTAX_SYNONYM_CLUSTERS, SYNTAX_ANTONYM_PAIRS, type SyntaxRelationItem } from '../data/syntaxRelations';
import { getCustomSyntaxTip } from '../data/syntaxTips';

export type SyntaxRelation = SyntaxRelationItem;

export interface SyntaxInsights {
  topic: string;
  levelLabel: string;
  patternLabel: string;
  memoryTip: string;
  grammarNote: string;
  examTip: string;
  synonyms: SyntaxRelation[];
  antonyms: SyntaxRelation[];
}

export interface SyntaxRelatedInDeck {
  id: number;
  word: string;
  meaning: string;
  relation: string;
}

export type SyntaxFilterBucket = 'all' | 'modal_subj' | 'inf_part' | 'comp_neg' | 'clause_rel';

export const SYNTAX_FILTER_BUCKETS: Array<{ id: SyntaxFilterBucket; label: string; shortLabel: string }> = [
  { id: 'all', label: 'すべての型', shortLabel: '全型' },
  { id: 'modal_subj', label: '仮定法・助動詞・時制', shortLabel: '仮定・助動詞' },
  { id: 'inf_part', label: '不定詞・動名詞・分詞', shortLabel: '準動詞' },
  { id: 'comp_neg', label: '比較・否定・強調', shortLabel: '比較・強調' },
  { id: 'clause_rel', label: '関係詞・接続詞・前置詞', shortLabel: '節・関係詞' },
];

const SYNTAX_NOTES_KEY = 'leapest_syntax_user_notes_v1';

export function getUserSyntaxNotes(): Record<number, string> {
  try {
    const raw = localStorage.getItem(SYNTAX_NOTES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return {};
}

export function saveUserSyntaxNote(id: number, note: string): Record<number, string> {
  const current = getUserSyntaxNotes();
  const trimmed = note.trim();
  if (trimmed) current[id] = trimmed;
  else delete current[id];
  try {
    localStorage.setItem(SYNTAX_NOTES_KEY, JSON.stringify(current));
  } catch {}
  return current;
}

const rawKeyCache = new Map<string, string>();
const normKeyCache = new Map<string, string>();
const CACHE_MAX = 2000;

function normalizeRawSyntaxKey(raw: string): string {
  const cached = rawKeyCache.get(raw);
  if (cached !== undefined) return cached;
  const result = stripWordMarkup(raw)
    .toLowerCase()
    .replace(/\s*,\s*/g, ', ')
    .replace(/[~〜]/g, '~')
    .replace(/\s+/g, ' ')
    .trim();
  if (rawKeyCache.size >= CACHE_MAX) {
    const oldest = rawKeyCache.keys().next().value;
    if (oldest !== undefined) rawKeyCache.delete(oldest);
  }
  rawKeyCache.set(raw, result);
  return result;
}

function normalizeSyntaxKey(raw: string): string {
  const cached = normKeyCache.get(raw);
  if (cached !== undefined) return cached;
  // Preserve comma distinction (, when vs when) and ~ing vs to do
  const result = stripWordMarkup(raw)
    .toLowerCase()
    .replace(/,/g, ' __comma__ ')
    .replace(/[（(][^）)]*[）)]/g, ' ')
    .replace(/\.{3}\s*ing|…\s*ing|[~〜]\s*ing/g, ' ~ing')
    .replace(/[~〜…・＝=?!.;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (normKeyCache.size >= CACHE_MAX) {
    const oldest = normKeyCache.keys().next().value;
    if (oldest !== undefined) normKeyCache.delete(oldest);
  }
  normKeyCache.set(raw, result);
  return result;
}

type IndexedSynItem = { item: SyntaxRelation; rawKey: string; normKey: string };
let synByRaw: Map<string, IndexedSynItem[][]> | null = null;
let synByNorm: Map<string, IndexedSynItem[][]> | null = null;
let antByRaw: Map<string, Array<{ targetRaw: string; targetNorm: string; relation: SyntaxRelation }>> | null = null;
let antByNorm: Map<string, Array<{ targetRaw: string; targetNorm: string; relation: SyntaxRelation }>> | null = null;

function ensureSyntaxIndexes(): void {
  if (synByRaw && synByNorm && antByRaw && antByNorm) return;

  const sRaw = new Map<string, IndexedSynItem[][]>();
  const sNorm = new Map<string, IndexedSynItem[][]>();

  for (const cluster of SYNTAX_SYNONYM_CLUSTERS) {
    const indexedCluster: IndexedSynItem[] = cluster.map(item => ({
      item,
      rawKey: normalizeRawSyntaxKey(item.phrase),
      normKey: normalizeSyntaxKey(item.phrase),
    }));
    const seenR = new Set<string>();
    const seenN = new Set<string>();
    for (const entry of indexedCluster) {
      if (entry.rawKey && !seenR.has(entry.rawKey)) {
        seenR.add(entry.rawKey);
        const list = sRaw.get(entry.rawKey) || [];
        list.push(indexedCluster);
        sRaw.set(entry.rawKey, list);
      }
      if (entry.normKey && !seenN.has(entry.normKey)) {
        seenN.add(entry.normKey);
        const list = sNorm.get(entry.normKey) || [];
        list.push(indexedCluster);
        sNorm.set(entry.normKey, list);
      }
    }
  }

  const aRaw = new Map<string, Array<{ targetRaw: string; targetNorm: string; relation: SyntaxRelation }>>();
  const aNorm = new Map<string, Array<{ targetRaw: string; targetNorm: string; relation: SyntaxRelation }>>();

  const pushAnt = (
    map: Map<string, Array<{ targetRaw: string; targetNorm: string; relation: SyntaxRelation }>>,
    key: string,
    targetRaw: string,
    targetNorm: string,
    relation: SyntaxRelation
  ) => {
    if (!key) return;
    const arr = map.get(key) || [];
    arr.push({ targetRaw, targetNorm, relation });
    map.set(key, arr);
  };

  for (const pair of SYNTAX_ANTONYM_PAIRS) {
    for (const itemA of pair.a) {
      const rA = normalizeRawSyntaxKey(itemA.phrase);
      const nA = normalizeSyntaxKey(itemA.phrase);
      for (const itemB of pair.b) {
        const rB = normalizeRawSyntaxKey(itemB.phrase);
        const nB = normalizeSyntaxKey(itemB.phrase);
        pushAnt(aRaw, rA, rB, nB, itemB);
        pushAnt(aNorm, nA, rB, nB, itemB);
        pushAnt(aRaw, rB, rA, nA, itemA);
        pushAnt(aNorm, nB, rA, nA, itemA);
      }
    }
  }

  synByRaw = sRaw;
  synByNorm = sNorm;
  antByRaw = aRaw;
  antByNorm = aNorm;
}

function findCuratedSyntaxSynonyms(target: WordItem): SyntaxRelation[] {
  ensureSyntaxIndexes();
  const rTarget = normalizeRawSyntaxKey(target.word);
  const nTarget = normalizeSyntaxKey(target.word);

  const exactMatches = synByRaw!.get(rTarget);
  const candidateClusters = exactMatches && exactMatches.length > 0 ? exactMatches : synByNorm!.get(nTarget) || [];

  const seenRaw = new Set<string>([rTarget]);
  const out: SyntaxRelation[] = [];
  const usedClusters = new Set<IndexedSynItem[]>();

  for (const cluster of candidateClusters) {
    if (usedClusters.has(cluster)) continue;
    usedClusters.add(cluster);
    for (const entry of cluster) {
      if (!entry.rawKey || seenRaw.has(entry.rawKey)) continue;
      seenRaw.add(entry.rawKey);
      out.push(entry.item);
    }
  }
  return out;
}

function findCuratedSyntaxAntonyms(target: WordItem): SyntaxRelation[] {
  ensureSyntaxIndexes();
  const rTarget = normalizeRawSyntaxKey(target.word);
  const nTarget = normalizeSyntaxKey(target.word);

  const exactMatches = antByRaw!.get(rTarget);
  const entries = exactMatches && exactMatches.length > 0 ? exactMatches : antByNorm!.get(nTarget) || [];

  const seenRaw = new Set<string>([rTarget]);
  const out: SyntaxRelation[] = [];
  for (const entry of entries) {
    if (seenRaw.has(entry.targetRaw)) continue;
    seenRaw.add(entry.targetRaw);
    out.push(entry.relation);
  }
  return out;
}

function classifySyntaxTopic(phrase: string, meaning: string): string {
  const low = stripWordMarkup(phrase).toLowerCase();
  const m = meaning;
  if (/仮定法|if s were|if s should|were it not|had it not been|if it were not|s wish|if only|if s had|as though/.test(low + ' ' + m)) {
    return '仮定法・反実仮想';
  }
  if (/比較級|as ~ as|no less|not less|no more|not any more|not so much|would rather|might as well|x times|nothing is as/.test(low)) {
    return '比較・同等・比例';
  }
  if (/^(?:it is|it was|it seems|it appears|it follows|it occurs|it goes|it takes|it costs|it doesn't matter|it won't be long)/.test(low) || /形式主語|強調構文|who is it that/.test(low + ' ' + m)) {
    return 'It 構文・形式主語・強調';
  }
  if (/not possibly|not always|not necessarily|not all|not ~ in the least|not ~ either|neither a nor b|never without|never fail|the last/.test(low)) {
    return '否定・部分否定・準否定';
  }
  if (/should have|ought to have|must have|may have|need not have|had better|may well|may as well|may want|would \(often\)|used to do|be to do|be supposed to/.test(low)) {
    return '助動詞・完了・義務・習慣';
  }
  if (/so ~ that|such |too ~|enough to|so that|in order that|lest |so as to|with a view to/.test(low)) {
    return '目的・結果・程度';
  }
  if (/,\s*when|,\s*where|,\s*which|where ~|of wh-|those who|that \(those\) of|同格/.test(low + ' ' + m)) {
    return '関係詞・代名詞・同格';
  }
  if (/分詞構文|having \+|weather permitting|speaking|judging|not ~ing|動詞 \+ 過去分詞|with \+ o/.test(low + ' ' + m)) {
    return '分詞・分詞構文・付帯状況';
  }
  if (/~ing|to do|to tell|to be |to begin|to make matters|not to |forget|regret|remember|try ~ing|manage|fail|happen|help o|let o|get o|have \+ o|cause o|enable o|see o|watch/.test(low)) {
    return '不定詞・動名詞・動詞型';
  }
  return '接続詞・前置詞・重要慣用';
}

function classifySyntaxPattern(phrase: string, customLabel?: string): string {
  if (customLabel) return customLabel;
  const low = stripWordMarkup(phrase).toLowerCase();
  if (/^it\s/.test(low)) return '形式主語 / 強調 it 構文';
  if (/比較級|as ~ ?as|no less|not less|not any more|x times|would rather|might as well/.test(low)) return '比較相関パターン';
  if (/if |were it not|wish|lest|as though|should have|ought to|must have|may have|need not have/.test(low)) return '仮定法・助動詞パターン';
  if (/to do|to tell|to be |to begin|to make|~ing|having \+|speaking|permitting|judging/.test(low)) return '準動詞（不定詞/動名詞/分詞）';
  if (/where|when|which|wh-|that ~/.test(low)) return '節接続・関係詞パターン';
  return '相関・重要慣用構文';
}

export function getSyntaxFilterBucket(item: WordItem): Exclude<SyntaxFilterBucket, 'all'> {
  const topic = classifySyntaxTopic(item.word, item.meaning);
  if (/仮定法|助動詞/.test(topic)) return 'modal_subj';
  if (/不定詞・動名詞|分詞/.test(topic)) return 'inf_part';
  if (/比較|否定|It 構文/.test(topic)) return 'comp_neg';
  return 'clause_rel';
}

const syntaxInsightsCache = new Map<string, SyntaxInsights>();

export function getSyntaxInsights(item: WordItem): SyntaxInsights {
  const key = `${item.id}:${item.word}:${item.meaning}:${item.example || ''}`;
  const cached = syntaxInsightsCache.get(key);
  if (cached) return cached;

  const partDef = getSyntaxPart(item.id);
  const cleanPhrase = stripWordMarkup(item.word);
  const cleanMeaning = stripWordMarkup(item.meaning);
  const customTip = getCustomSyntaxTip(item.id);
  const topic = classifySyntaxTopic(cleanPhrase, cleanMeaning);
  const patternLabel = classifySyntaxPattern(cleanPhrase, customTip?.patternLabel);

  const synonyms = findCuratedSyntaxSynonyms(item);
  const antonyms = findCuratedSyntaxAntonyms(item);

  const memoryTip =
    customTip?.tip ||
    `「${cleanPhrase}」は枠組み（S・V・O や接続詞の対）ごと音読し、どの部分が書き換わるスロットかを意識すると入試の整序・英作文で即再現できます。`;

  const examTip =
    customTip?.point ||
    `「${cleanMeaning.split(/[，、]/)[0]}」を表す際、前後の時制の一致・前置詞の選択・動名詞/不定詞の区別に注意しましょう。`;

  const grammarNote =
    customTip?.grammarNote ||
    `「${cleanPhrase}」は「${topic}」に分類される入試頻出の骨格表現です。例文全体のチャンクで語順を固定し、似た構文や対義構文との書き換えも同時に押さえましょう。`;

  const result: SyntaxInsights = {
    topic,
    levelLabel: partDef ? `${partDef.name} · ${partDef.description || ''}`.trim() : '英語構文コア',
    patternLabel,
    memoryTip,
    grammarNote,
    examTip,
    synonyms,
    antonyms,
  };

  if (syntaxInsightsCache.size >= 1000) {
    const oldest = syntaxInsightsCache.keys().next().value;
    if (oldest !== undefined) syntaxInsightsCache.delete(oldest);
  }
  syntaxInsightsCache.set(key, result);
  return result;
}

interface DeckSyntaxMeta {
  item: WordItem;
  rawKey: string;
  normKey: string;
  topic: string;
}

const deckMetaCache = new WeakMap<WordItem[], { metas: DeckSyntaxMeta[]; rawToId: Map<string, number>; normToId: Map<string, number> }>();

function getSyntaxDeckIndex(deck: WordItem[]) {
  const existing = deckMetaCache.get(deck);
  if (existing) return existing;

  const rawToId = new Map<string, number>();
  const normToId = new Map<string, number>();
  const metas: DeckSyntaxMeta[] = new Array(deck.length);

  for (let i = 0; i < deck.length; i++) {
    const item = deck[i];
    const rawKey = normalizeRawSyntaxKey(item.word);
    const normKey = normalizeSyntaxKey(item.word);
    if (rawKey && !rawToId.has(rawKey)) rawToId.set(rawKey, item.id);
    if (normKey && !normToId.has(normKey)) normToId.set(normKey, item.id);
    metas[i] = {
      item,
      rawKey,
      normKey,
      topic: classifySyntaxTopic(item.word, item.meaning),
    };
  }

  const built = { metas, rawToId, normToId };
  deckMetaCache.set(deck, built);
  return built;
}

export function findRelatedSyntaxInDeck(
  target: WordItem,
  deck: WordItem[],
  limit = 6
): SyntaxRelatedInDeck[] {
  const insights = getSyntaxInsights(target);
  const synRaws = new Set(insights.synonyms.map(s => normalizeRawSyntaxKey(s.phrase)));
  const antRaws = new Set(insights.antonyms.map(a => normalizeRawSyntaxKey(a.phrase)));
  const targetTopic = insights.topic;

  const { metas } = getSyntaxDeckIndex(deck);
  const scored: Array<{ item: WordItem; score: number; relation: string }> = [];

  for (let i = 0; i < metas.length; i++) {
    const meta = metas[i];
    const cand = meta.item;
    if (cand.id === target.id) continue;

    if (synRaws.has(meta.rawKey)) {
      scored.push({ item: cand, score: 130, relation: '似た構文・言い換え' });
      continue;
    }
    if (antRaws.has(meta.rawKey)) {
      scored.push({ item: cand, score: 120, relation: '対義・対比構文' });
      continue;
    }
    if (meta.topic === targetTopic) {
      scored.push({ item: cand, score: 65, relation: `同テーマ (${targetTopic})` });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.id - b.item.id);
  return scored.slice(0, limit).map(s => ({
    id: s.item.id,
    word: stripWordMarkup(s.item.word),
    meaning: stripWordMarkup(s.item.meaning),
    relation: s.relation,
  }));
}

export function findSyntaxIdByPhrase(phrase: string, deck: WordItem[]): number | null {
  const rawKey = normalizeRawSyntaxKey(phrase);
  if (!rawKey) return null;
  const { rawToId, normToId } = getSyntaxDeckIndex(deck);
  const exact = rawToId.get(rawKey);
  if (exact !== undefined) return exact;
  const normKey = normalizeSyntaxKey(phrase);
  return normToId.get(normKey) ?? null;
}
