import { WordItem, getIdiomPart } from '../types';
import { stripWordMarkup } from './wordFormat';
import {
  CORE_IDIOM_SYNONYM_CLUSTERS as SYNONYM_CLUSTERS,
  CORE_IDIOM_ANTONYM_PAIRS as ANTONYM_PAIRS,
  EXTRA_SYNONYM_CLUSTERS,
  EXTRA_ANTONYM_PAIRS,
} from '../data/idiomRelations';
import { getCustomIdiomTip } from '../data/idiomTips';

export interface IdiomRelation {
  phrase: string;
  meaning: string;
  nuance?: string;
}

export interface IdiomInsights {
  topic: string;
  levelLabel: string;
  patternLabel: string;
  corePreposition: string | null;
  prepositionNote: string | null;
  memoryTip: string;
  grammarNote: string;
  examTip: string;
  synonyms: IdiomRelation[];
  antonyms: IdiomRelation[];
}

export interface IdiomRelatedInDeck {
  id: number;
  word: string;
  meaning: string;
  relation: string;
}

const IDIOM_NOTES_KEY = 'leapest_idiom_user_notes_v1';

export function getUserIdiomNotes(): Record<number, string> {
  try {
    const raw = localStorage.getItem(IDIOM_NOTES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return {};
}

export function saveUserIdiomNote(id: number, note: string): Record<number, string> {
  const current = getUserIdiomNotes();
  const trimmed = note.trim();
  if (trimmed) current[id] = trimmed;
  else delete current[id];
  try {
    localStorage.setItem(IDIOM_NOTES_KEY, JSON.stringify(current));
  } catch {}
  return current;
}

// Core synonym clusters and antonym pairs are imported from ../data/idiomRelations.ts

const PREPOSITION_CORE_IMAGES: Record<string, string> = {
  for: '「for ＝ 方向・目的・対象」。気持ちや準備が向かう先（〜に向かって・〜のために）をイメージすると整理しやすい。',
  of: '「of ＝ 分離・所属・内容」。全体から切り出された一部や、性質・関わりを表すのが核心イメージ。',
  in: '「in ＝ 空間・枠の中」。状態・時間・分野という“入れ物”の中に入っている感覚で捉えると定着しやすい。',
  on: '「on ＝ 接触・継続・基盤」。何かにピタッと触れて支えられている（依存・根拠・進行中）イメージ。',
  to: '「to ＝ 到達点・矢印」。AからBへ矢印が向かって着地する感覚（結果・反応・対象・比較）。',
  with: '「with ＝ 同伴・一体・対象」。一緒にあること、また感情や態度を向ける相手を表す。',
  from: '「from ＝ 起点・分離・区別」。ある場所や基準から離れる・取り除く・見分けるイメージ。',
  at: '「at ＝ 1点」。時間・場所・状態・視線を一点にグッと集中させる感覚。',
  by: '「by ＝ そば・手段・基準」。すぐ脇にあることから「手段・経由・程度」へと広がる。',
  out: '「out ＝ 外へ・尽くす」。枠の中から外へ出る、完全に終わる・消える・際立つイメージ。',
  up: '「up ＝ 上へ・完了」。上向きの方向から「すっかり〜し切る（完了）・浮上・接近」へ展開。',
  down: '「down ＝ 下へ・減少・固定」。下向きの動きから「紙に書き留める・静める・裏切る」を表す。',
  off: '「off ＝ 分離・遮断」。くっついていたものから離れる（中止・回避・出発・消灯）。',
  over: '「over ＝ 覆う・越える」。弧を描いて上から全体を見渡す・乗り越える（見直し・熟考・引き継ぎ）。',
  into: '「into ＝ 中へ入る変化」。状態や形が別のものへと変身・突入していくイメージ。',
  through: '「through ＝ 貫通」。困難や期間のトンネルを最初から最後まで通り抜ける感覚。',
  under: '「under ＝ 下・影響下」。何かの管理・進行・状況の下に置かれている（工事中・修理中など）。',
  beyond: '「beyond ＝ 超えて」。境界線の向こう側で「〜の範囲外・言葉では表せない」。',
  against: '「against ＝ 対抗・接触」。向かって押しかえす力から「反対・備え」を表す。',
};

const ALL_SYNONYM_CLUSTERS: Array<Array<[string, string]>> = [
  ...SYNONYM_CLUSTERS,
  ...EXTRA_SYNONYM_CLUSTERS,
];

const ALL_ANTONYM_PAIRS: Array<[string, string, string, string, string?]> = [
  ...ANTONYM_PAIRS,
  ...EXTRA_ANTONYM_PAIRS,
];

const normPhraseCache = new Map<string, string>();
const NORM_CACHE_MAX = 4000;

function normalizePhraseKey(raw: string): string {
  const cached = normPhraseCache.get(raw);
  if (cached !== undefined) return cached;
  const result = stripWordMarkup(raw)
    .toLowerCase()
    .replace(/[（(][^）)]*[）)]/g, ' ')
    .replace(/\.{3}\s*ing|…\s*ing/g, ' ing')
    .replace(/[~〜…・＝=?!.,;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (normPhraseCache.size >= NORM_CACHE_MAX) {
    const oldestKey = normPhraseCache.keys().next().value;
    if (oldestKey !== undefined) normPhraseCache.delete(oldestKey);
  }
  normPhraseCache.set(raw, result);
  return result;
}

function detectCorePreposition(phrase: string): string | null {
  const low = ` ${stripWordMarkup(phrase).toLowerCase()} `;
  const ordered = [
    'beyond',
    'through',
    'against',
    'under',
    'into',
    'from',
    'with',
    'over',
    'off',
    'out',
    'for',
    'to',
    'on',
    'in',
    'at',
    'by',
    'of',
    'up',
    'down',
  ];
  for (const prep of ordered) {
    if (low.includes(` ${prep} `)) return prep;
  }
  return null;
}

function classifyIdiomPattern(phrase: string): string {
  const clean = stripWordMarkup(phrase).trim();
  const low = clean.toLowerCase();
  if (/^a\s+is\s+|^(?:be|am|is|are)\s+/i.test(low)) return 'be動詞＋形容詞/前置詞句';
  if (/\b[a-z]+\s+a\s+(?:[a-z]+\s+)+b\b/i.test(low) || /\b[a-z]+\s+~\s+(?:to|from|for|with|on|of|in|as)\b/i.test(low)) {
    return '動詞＋A＋前置詞＋B 型';
  }
  if (/^(?:in|on|at|by|for|under|beyond|with|out of|from|prior to|apart from|aside from|except for|because of|in spite of|according to|next to|up to|far from)\b/i.test(low)) {
    return '前置詞句・副詞句';
  }
  if (/^(?:what|how|as|that|what is|to say|no longer|more or less|all|once|first|by the way)\b/i.test(low)) {
    return '談話標識・重要構文';
  }
  if (/\bto\s+do\b|\.\.\.ing|…ing/i.test(low)) return '不定詞・動名詞パターン';
  return '動詞句・群動詞';
}

function classifyIdiomTopic(phrase: string, meaning: string): string {
  const m = meaning;
  if (/遅れ|時間|時々|すぐ|まもなく|現在|昔|将来|間近|しばらく|永久|毎日|いつも|近いうち|先立って|経過|さかのぼる/.test(m)) {
    return '時間・頻度・期限';
  }
  if (/没頭|夢中|途方|満足|うんざり|退屈|誇り|感謝|心配|懸念|怖|切望|熱望|敏感|意識|気楽|忍耐|期待|裏切|がっかり|怒り|静め/.test(m)) {
    return '感情・心理・態度';
  }
  if (/連絡|一緒|助け|世話|案内|結婚|尊敬|ほめ|非難|反対|賛成|許|頼|巻き込|争|反目|代わって|面会/.test(m)) {
    return '人間関係・評価・意思表示';
  }
  if (/貢献|引き起こ|結果|原因|起因|おかげ|せい|犠牲|作用|影響|発効|実施|占め|役に立|無駄|成功|実現|達する/.test(m)) {
    return '因果・効果・達成';
  }
  if (/多く|多数|十分|不足|平均|比例|せいぜい|ずばぬけ|右に出る|比較|対照|程度|多少|およそ|一部|全体|1度/.test(m)) {
    return '数量・程度・比較';
  }
  if (/言い換え|つまり|いわば|ところで|まず第一|たとえば|に関して|一般|概して|特に|言うまでも|控えめ|一方|にもかかわらず|除けば|別として/.test(m)) {
    return '論理・接続・談話標識';
  }
  if (/変わ|変化|進行|続け|継続|終わ|始ま|現れ|消え|壊れ|崩壊|生まれる|修理|工事|準備|取り組|実行|見直|書/.test(m)) {
    return '変化・進行・行動';
  }
  if (/考え|理解|気づ|認識|区別|間違|みな|覚え|思い出|意図|決心|疑い|確信|本当|なじみ|知って|説明|言及|行間/.test(m)) {
    return '思考・認識・判断';
  }
  return '重要慣用・入試頻出表現';
}

let synonymIndexByNorm: Map<string, Array<Array<[string, string]>>> | null = null;
let synonymIndexByRaw: Map<string, Array<Array<[string, string]>>> | null = null;
let antonymIndexByNorm: Map<string, Array<{ targetNorm: string; relation: IdiomRelation }>> | null = null;
let antonymIndexByRaw: Map<string, Array<{ targetNorm: string; relation: IdiomRelation }>> | null = null;

function ensureRelationIndexes(): void {
  if (synonymIndexByNorm && antonymIndexByNorm) return;

  const synNorm = new Map<string, Array<Array<[string, string]>>>();
  const synRaw = new Map<string, Array<Array<[string, string]>>>();
  for (const cluster of ALL_SYNONYM_CLUSTERS) {
    const seenNormInCluster = new Set<string>();
    const seenRawInCluster = new Set<string>();
    for (const [p] of cluster) {
      const np = normalizePhraseKey(p);
      if (np && !seenNormInCluster.has(np)) {
        seenNormInCluster.add(np);
        let arr = synNorm.get(np);
        if (!arr) {
          arr = [];
          synNorm.set(np, arr);
        }
        arr.push(cluster);
      }
      const rl = p.toLowerCase().trim();
      if (rl && !seenRawInCluster.has(rl)) {
        seenRawInCluster.add(rl);
        let arr = synRaw.get(rl);
        if (!arr) {
          arr = [];
          synRaw.set(rl, arr);
        }
        arr.push(cluster);
      }
    }
  }
  synonymIndexByNorm = synNorm;
  synonymIndexByRaw = synRaw;

  const antNorm = new Map<string, Array<{ targetNorm: string; relation: IdiomRelation }>>();
  const antRaw = new Map<string, Array<{ targetNorm: string; relation: IdiomRelation }>>();
  const pushAnt = (
    map: Map<string, Array<{ targetNorm: string; relation: IdiomRelation }>>,
    key: string,
    targetNorm: string,
    relation: IdiomRelation
  ) => {
    if (!key) return;
    let arr = map.get(key);
    if (!arr) {
      arr = [];
      map.set(key, arr);
    }
    arr.push({ targetNorm, relation });
  };

  for (const [pA, mA, pB, mB, nuance] of ALL_ANTONYM_PAIRS) {
    const nA = normalizePhraseKey(pA);
    const nB = normalizePhraseKey(pB);
    const rA = pA.toLowerCase().trim();
    const rB = pB.toLowerCase().trim();
    const relB: IdiomRelation = { phrase: pB, meaning: mB, nuance: nuance || undefined };
    const relA: IdiomRelation = { phrase: pA, meaning: mA, nuance: nuance || undefined };
    pushAnt(antNorm, nA, nB, relB);
    if (rA !== nA) pushAnt(antRaw, rA, nB, relB);
    pushAnt(antNorm, nB, nA, relA);
    if (rB !== nB) pushAnt(antRaw, rB, nA, relA);
  }
  antonymIndexByNorm = antNorm;
  antonymIndexByRaw = antRaw;
}

function findCuratedSynonyms(target: WordItem): IdiomRelation[] {
  ensureRelationIndexes();
  const normTarget = normalizePhraseKey(target.word);
  const rawLow = stripWordMarkup(target.word).toLowerCase().trim();
  const seen = new Set<string>([normTarget]);
  const out: IdiomRelation[] = [];

  const matchedClusters = new Set<Array<[string, string]>>();
  const byNorm = synonymIndexByNorm!.get(normTarget);
  const byRaw = rawLow !== normTarget ? synonymIndexByRaw!.get(rawLow) : undefined;
  const candidateLists: Array<Array<[string, string]>> = [];
  if (byNorm) candidateLists.push(...byNorm);
  if (byRaw) candidateLists.push(...byRaw);

  for (const cluster of candidateLists) {
    if (matchedClusters.has(cluster)) continue;
    matchedClusters.add(cluster);
    for (const [p, m] of cluster) {
      const np = normalizePhraseKey(p);
      if (!np || seen.has(np)) continue;
      seen.add(np);
      out.push({ phrase: p, meaning: m });
    }
  }
  return out;
}

function findCuratedAntonyms(target: WordItem): IdiomRelation[] {
  ensureRelationIndexes();
  const normTarget = normalizePhraseKey(target.word);
  const rawLow = stripWordMarkup(target.word).toLowerCase().trim();
  const seen = new Set<string>([normTarget]);
  const out: IdiomRelation[] = [];

  const byNorm = antonymIndexByNorm!.get(normTarget);
  const byRaw = rawLow !== normTarget ? antonymIndexByRaw!.get(rawLow) : undefined;
  if (byNorm) {
    for (const entry of byNorm) {
      if (!seen.has(entry.targetNorm)) {
        seen.add(entry.targetNorm);
        out.push(entry.relation);
      }
    }
  }
  if (byRaw) {
    for (const entry of byRaw) {
      if (!seen.has(entry.targetNorm)) {
        seen.add(entry.targetNorm);
        out.push(entry.relation);
      }
    }
  }
  return out;
}

function buildFallbackSynonyms(target: WordItem): IdiomRelation[] {
  const m = stripWordMarkup(target.meaning);
  const head = m.split(/[，、]/)[0]?.replace(/～/g, '').trim() || '';
  const list: IdiomRelation[] = [];
  if (head.length >= 2) {
    list.push({
      phrase: `（同義の表現）${head}`,
      meaning: `文脈では「${m}」の1語言い換えや類義語とセットで覚えると長文・リスニングで即反応できます。`,
    });
  }
  return list;
}

function buildExamTip(phrase: string, meaning: string, prep: string | null): string {
  const low = stripWordMarkup(phrase).toLowerCase();
  if (low.includes('…ing') || low.includes('...ing')) {
    return '後ろには動詞の原形ではなく「動名詞 (~ing)」が来ます。空所補充問題で to不定詞と入れ替えたひっかけに注意！';
  }
  if (low.includes('to ~') && /\b(?:contribute|look forward|accustomed|object|lead|equivalent|superior|essential|prior|sensitive|similar|exposed|attributed|owe|adhere|yield)\b/.test(low)) {
    return 'この「to」は不定詞ではなく前置詞の to です。後ろに動詞を置く場合は必ず動名詞 (~ing) にすること！';
  }
  if (/\ba\b/.test(low) && /\bb\b/.test(low) && prep) {
    return `「動詞 + A + ${prep} + B」の語順と前置詞 ${prep} の組み合わせが頻出。A と B が入れ替わる受動態にも注意しましょう。`;
  }
  if (low.includes("one's") || low.includes('oneself')) {
    return "「one's / oneself」は主語の人称・数に合わせて（my / your / his / her / himself など）必ず変化させて使います。";
  }
  if (low.startsWith('be ')) {
    return '主語によって be動詞（am / is / are / was / were）を変化させ、名詞修飾ではそのまま後置修飾でも使われます。';
  }
  if (prep) {
    return `空所補充・整序問題では前置詞「${prep}」の抜けや入れ替え（of / for / to / with など）が定番のひっかけです。`;
  }
  return `「${meaning.split(/[，、]/)[0]}」の意味を和訳問題で問われたら、直訳ではなく自然な日本語で言い換えられるようにしましょう。`;
}

const idiomInsightsCache = new Map<string, IdiomInsights>();

export function getIdiomInsights(item: WordItem): IdiomInsights {
  const key = `${item.id}:${item.word}:${item.meaning}:${item.example || ''}`;
  const cached = idiomInsightsCache.get(key);
  if (cached) return cached;

  const partDef = getIdiomPart(item.id);
  const cleanPhrase = stripWordMarkup(item.word);
  const cleanMeaning = stripWordMarkup(item.meaning);
  const corePrep = detectCorePreposition(cleanPhrase);
  const patternLabel = classifyIdiomPattern(cleanPhrase);
  const topic = classifyIdiomTopic(cleanPhrase, cleanMeaning);
  const curatedSyns = findCuratedSynonyms(item);
  const curatedAnts = findCuratedAntonyms(item);

  const prepNote = corePrep ? PREPOSITION_CORE_IMAGES[corePrep] || null : null;
  const customTip = getCustomIdiomTip(item.id);

  const memoryTip = customTip
    ? customTip.tip
    : corePrep && prepNote
    ? `核心は前置詞「${corePrep}」。${prepNote}`
    : `「${cleanPhrase}」は例文ごとのリズム（塊＝チャンク）で丸ごと音読し、主語や時制を変えたミニ文を1つ作ると一気に定着します。`;

  const exampleSnippet = stripWordMarkup(item.example || '')
    .split(/[.?!]/)[0]
    ?.trim();

  const grammarNote =
    patternLabel === '動詞＋A＋前置詞＋B 型'
      ? `「${cleanPhrase}」は目的語を2つ取る型。Aに「人・対象」、Bに「内容・基準」が入り、受動態「A be 過去分詞 ${corePrep || ''} B」への言い換えが頻出です。`
      : patternLabel === 'be動詞＋形容詞/前置詞句'
      ? `「${cleanPhrase}」は形容詞の塊として働きます。主語に合わせて be 動詞を変え、get / become / seem に置き換えると変化・印象が出せます。`
      : patternLabel === '前置詞句・副詞句'
      ? `「${cleanPhrase}」は文頭（コンマ付き）または文末で、時・程度・論理関係を示すサインとして働きます。冠詞や前置詞の抜けに注意。`
      : patternLabel === '談話標識・重要構文'
      ? `「${cleanPhrase}」は長文で主張の切り替え・要約・強調を示す重要な合図です。直後の文の方向を予測しながら読みましょう。`
      : `「${cleanPhrase}」は1つのまとまった動詞句として働きます。${
          corePrep ? `後ろの前置詞・副詞「${corePrep}」をセットで保持し、` : ''
        }${exampleSnippet ? `例文の形「${exampleSnippet.slice(0, 48)}${exampleSnippet.length > 48 ? '…' : ''}」ごと音読すると語順が固定されます。` : '代名詞（it / them）を目的語に取る場合の語順に注意しましょう。'}`;

  const result: IdiomInsights = {
    topic,
    levelLabel: partDef ? `${partDef.name} · ${partDef.description || ''}`.trim() : '英熟語コア',
    patternLabel,
    corePreposition: corePrep,
    prepositionNote: prepNote,
    memoryTip,
    grammarNote,
    examTip: customTip ? customTip.point : buildExamTip(cleanPhrase, cleanMeaning, corePrep),
    synonyms: curatedSyns.length > 0 ? curatedSyns : buildFallbackSynonyms(item),
    antonyms: curatedAnts,
  };
  idiomInsightsCache.set(key, result);
  return result;
}

interface DeckIdiomMeta {
  item: WordItem;
  norm: string;
  words: string[];
  prep: string | null;
}

const RELATED_STOP_WORDS = new Set(['the', 'one', 'ones', 'with', 'for', 'from', 'into', 'about']);
const deckMetaCache = new WeakMap<WordItem[], { metas: DeckIdiomMeta[]; normToId: Map<string, number> }>();

function getDeckIndex(deck: WordItem[]) {
  const existing = deckMetaCache.get(deck);
  if (existing) return existing;

  const normToId = new Map<string, number>();
  const metas: DeckIdiomMeta[] = new Array(deck.length);
  for (let i = 0; i < deck.length; i++) {
    const item = deck[i];
    const norm = normalizePhraseKey(item.word);
    if (norm && !normToId.has(norm)) normToId.set(norm, item.id);
    const words = stripWordMarkup(item.word)
      .toLowerCase()
      .replace(/[^a-z\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 3 && !RELATED_STOP_WORDS.has(w));
    metas[i] = {
      item,
      norm,
      words,
      prep: detectCorePreposition(item.word),
    };
  }
  const built = { metas, normToId };
  deckMetaCache.set(deck, built);
  return built;
}

/**
 * Finds clickable related idioms inside the current idiom deck
 * (prioritizing curated synonyms, antonyms, shared verb heads, and shared key prepositions).
 */
export function findRelatedIdiomsInDeck(
  target: WordItem,
  deck: WordItem[],
  limit = 6
): IdiomRelatedInDeck[] {
  const insights = getIdiomInsights(target);
  const synNorms = new Set(insights.synonyms.map(s => normalizePhraseKey(s.phrase)));
  const antNorms = new Set(insights.antonyms.map(a => normalizePhraseKey(a.phrase)));

  const targetWords = stripWordMarkup(target.word)
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !RELATED_STOP_WORDS.has(w));
  const targetWordSet = new Set(targetWords);
  const targetHead = targetWords[0] || '';
  const targetPrep = insights.corePreposition;

  const { metas } = getDeckIndex(deck);
  const scored: Array<{ item: WordItem; score: number; relation: string }> = [];

  for (let i = 0; i < metas.length; i++) {
    const meta = metas[i];
    const cand = meta.item;
    if (cand.id === target.id) continue;
    if (synNorms.has(meta.norm)) {
      scored.push({ item: cand, score: 120, relation: '言い換え・類義' });
      continue;
    }
    if (antNorms.has(meta.norm)) {
      scored.push({ item: cand, score: 115, relation: '反対の意味・対比' });
      continue;
    }
    const candWords = meta.words;
    if (targetHead && targetHead !== 'be' && candWords[0] === targetHead) {
      scored.push({ item: cand, score: 75, relation: `同じ動詞 (${targetHead})` });
      continue;
    }
    let firstShared: string | null = null;
    for (let j = 0; j < candWords.length; j++) {
      const cw = candWords[j];
      if (targetWordSet.has(cw) && cw !== 'not' && cw !== 'get' && cw !== 'make' && cw !== 'take') {
        firstShared = cw;
        break;
      }
    }
    if (firstShared) {
      scored.push({ item: cand, score: 60, relation: `共通語 (${firstShared})` });
      continue;
    }
    if (targetPrep && Math.abs(cand.id - target.id) <= 80 && meta.prep === targetPrep) {
      scored.push({ item: cand, score: 25, relation: `同じ前置詞 (${targetPrep})` });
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

/**
 * Finds the matching deck item id (if any) for a synonym or antonym phrase so UI chips can jump directly to it.
 */
export function findIdiomIdByPhrase(phrase: string, deck: WordItem[]): number | null {
  const norm = normalizePhraseKey(phrase);
  if (!norm) return null;
  const { normToId } = getDeckIndex(deck);
  return normToId.get(norm) ?? null;
}

/**
 * Exposes pattern bucket for WordbookScreen idiom filtering.
 */
export function getIdiomFilterBucket(phrase: string): 'be' | 'verb' | 'prep' | 'other' {
  const p = classifyIdiomPattern(phrase);
  if (p.startsWith('be動詞')) return 'be';
  if (p.startsWith('動詞')) return 'verb';
  if (p.startsWith('前置詞')) return 'prep';
  return 'other';
}
