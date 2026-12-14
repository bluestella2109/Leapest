import { WordItem, getLeapPart } from '../types';
import { parseWordEntries, stripWordMarkup } from './wordFormat';

export interface WordInsights {
  topic: string;
  levelLabel: string;
  memoryTip: string;
  grammarNote: string;
  keyCollocation: string | null;
}

const USER_WORD_NOTES_KEY = 'leapest_user_word_notes_v1';

export function getUserWordNotes(): Record<number, string> {
  try {
    const raw = localStorage.getItem(USER_WORD_NOTES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

export function saveUserWordNote(id: number, note: string): Record<number, string> {
  const current = getUserWordNotes();
  const next = { ...current };
  if (note.trim()) {
    next[id] = note.trim();
  } else {
    delete next[id];
  }
  try {
    localStorage.setItem(USER_WORD_NOTES_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

const TOPIC_RULES: Array<{ topic: string; pattern: RegExp }> = [
  {
    topic: 'コミュニケーション・主張',
    pattern: /主張|説明|議論|話|意見|賛成|反対|謝|忠告|助言|文句|苦情|勧|提案|祝|称賛|約束|伝え|質問|返事|発言|言語|語/,
  },
  {
    topic: '医療・健康・身体',
    pattern: /薬|医|病|患者|治療|手術|健康|身体|体|痛|けが|傷|呼吸|喉|熱|体力|疲労|睡眠|ストレス|栄養|脳|血|心臓/,
  },
  {
    topic: 'ビジネス・経済・お金',
    pattern: /経済|会社|ビジネス|仕事|費|価格|金|予算|勘定|請求|貿易|富|稼|銀行|投資|企業|契約|利益|損|給料|賃金|商|税|産業|工場|市場/,
  },
  {
    topic: '政治・法律・社会',
    pattern: /政府|政治|法律|規則|社会|国|州|首都|選挙|投票|裁判|権利|義務|税関|人口|住民|市民|公共|国際|戦争|平和|犯罪|証拠/,
  },
  {
    topic: '科学・テクノロジー・研究',
    pattern: /科学|技術|研究|発明|発見|開発|人工|電気|機械|実験|宇宙|コンピュータ|インターネット|ソフト|データ|化学|物理|エネルギー/,
  },
  {
    topic: '教育・学習・思考',
    pattern: /教育|学校|大学|卒業|学年|科目|知識|試験|成績|学ぶ|練習|才能|能力|スキル|理解|思考|判断|記憶|忘|分析|論理/,
  },
  {
    topic: '感情・心理・人間関係',
    pattern: /感情|嬉|悲|怒|驚|愛|恋|怖|恐|不安|心配|期待|感動|涙|信頼|友情|家族|仲間|隣|客|忍耐|態度|性格/,
  },
  {
    topic: '自然・環境・地理',
    pattern: /自然|環境|動物|植物|気候|天気|雨|雪|風|海|山|川|森|地球|資源|絶滅|保護|農業|作物|土地/,
  },
  {
    topic: '文化・生活・芸術',
    pattern: /文化|伝統|習慣|流行|芸術|音楽|映画|本|小説|絵|博物館|料理|食事|服|制服|スポーツ|旅行|乗客|店/,
  },
];

const PREFIXES: Array<{ prefix: string; meaning: string }> = [
  { prefix: 'trans', meaning: '「横切って・向こうへ」' },
  { prefix: 'inter', meaning: '「互いに・間に」' },
  { prefix: 'under', meaning: '「下に・不足して」' },
  { prefix: 'over', meaning: '「上に・越えて・過度に」' },
  { prefix: 'super', meaning: '「上に・超えて」' },
  { prefix: 'anti', meaning: '「反対・対抗」' },
  { prefix: 'auto', meaning: '「自分で・自動」' },
  { prefix: 'tele', meaning: '「遠くへ」' },
  { prefix: 'fore', meaning: '「前に・あらかじめ」' },
  { prefix: 'post', meaning: '「後ろに・〜の後に」' },
  { prefix: 'semi', meaning: '「半分」' },
  { prefix: 'mult', meaning: '「多くの」' },
  { prefix: 'mono', meaning: '「ひとつ」' },
  { prefix: 'cont', meaning: '「共に・対抗して」' },
  { prefix: 'comp', meaning: '「共に・完全に」' },
  { prefix: 'comm', meaning: '「共に」' },
  { prefix: 'conc', meaning: '「共に・完全に」' },
  { prefix: 'cons', meaning: '「共に・しっかり」' },
  { prefix: 'prec', meaning: '「あらかじめ・前に」' },
  { prefix: 'pred', meaning: '「前に・あらかじめ」' },
  { prefix: 'prev', meaning: '「前に」' },
  { prefix: 'prod', meaning: '「前へ」' },
  { prefix: 'prog', meaning: '「前へ」' },
  { prefix: 'prom', meaning: '「前へ」' },
  { prefix: 'prop', meaning: '「前へ」' },
  { prefix: 'prov', meaning: '「前もって」' },
  { prefix: 'surv', meaning: '「越えて・上から」' },
  { prefix: 'supp', meaning: '「下から（支える）」' },
  { prefix: 'subs', meaning: '「下に」' },
  { prefix: 'susp', meaning: '「下から」' },
  { prefix: 'dest', meaning: '「完全に・下へ」' },
  { prefix: 'disc', meaning: '「離れて・否定」' },
  { prefix: 'dist', meaning: '「離れて・あちこちに」' },
  { prefix: 'expl', meaning: '「外へ（広げる）」' },
  { prefix: 'expr', meaning: '「外へ（押し出す）」' },
  { prefix: 'enc', meaning: '「〜の中に・〜にする」' },
  { prefix: 'opp', meaning: '「向かって・反対に」' },
  { prefix: 'con', meaning: '「共に・強調」' },
  { prefix: 'com', meaning: '「共に」' },
  { prefix: 'dis', meaning: '「離れて・逆」' },
  { prefix: 'pre', meaning: '「前に・あらかじめ」' },
  { prefix: 'pro', meaning: '「前へ・賛成」' },
  { prefix: 'sub', meaning: '「下に・副次的に」' },
  { prefix: 'mis', meaning: '「誤って」' },
  { prefix: 'out', meaning: '「外へ・より優れて」' },
  { prefix: 'per', meaning: '「通り抜けて・完全に」' },
  { prefix: 'adv', meaning: '「〜の方へ」' },
  { prefix: 'app', meaning: '「〜の方へ」' },
  { prefix: 'acc', meaning: '「〜の方へ」' },
  { prefix: 'att', meaning: '「〜の方へ」' },
  { prefix: 'ass', meaning: '「〜の方へ」' },
  { prefix: 'dec', meaning: '「下に・離れて」' },
  { prefix: 'dep', meaning: '「下に・離れて」' },
  { prefix: 'dev', meaning: '「離れて・展開する」' },
  { prefix: 'inv', meaning: '「中に・向かって」' },
  { prefix: 'imp', meaning: '「中に・上に」' },
  { prefix: 'inc', meaning: '「中に・否定」' },
  { prefix: 'inf', meaning: '「中に」' },
  { prefix: 're', meaning: '「再び・後ろへ・元へ」' },
  { prefix: 'de', meaning: '「下に・離れて」' },
  { prefix: 'ex', meaning: '「外へ」' },
  { prefix: 'un', meaning: '「否定・逆」' },
  { prefix: 'en', meaning: '「〜にする」' },
  { prefix: 'ab', meaning: '「離れて」' },
  { prefix: 'ad', meaning: '「〜の方へ」' },
];

const ROOTS: Array<{ root: string; meaning: string }> = [
  { root: 'spect', meaning: '見る (spect)' },
  { root: 'vis', meaning: '見る (vis/vid)' },
  { root: 'vid', meaning: '見る (vid)' },
  { root: 'scrib', meaning: '書く (scrib)' },
  { root: 'script', meaning: '書く (script)' },
  { root: 'struct', meaning: '組み立てる (struct)' },
  { root: 'tract', meaning: '引く (tract)' },
  { root: 'press', meaning: '押す (press)' },
  { root: 'gress', meaning: '進む (gress)' },
  { root: 'grad', meaning: '歩む・段階 (grad)' },
  { root: 'port', meaning: '運ぶ (port)' },
  { root: 'dict', meaning: '言う (dict)' },
  { root: 'duc', meaning: '導く (duc)' },
  { root: 'duct', meaning: '導く (duct)' },
  { root: 'fer', meaning: '運ぶ・生む (fer)' },
  { root: 'mit', meaning: '送る (mit)' },
  { root: 'miss', meaning: '送る・逃す (miss)' },
  { root: 'pos', meaning: '置く (pos)' },
  { root: 'pon', meaning: '置く (pon)' },
  { root: 'cept', meaning: 'つかむ (cept)' },
  { root: 'ceiv', meaning: '受け取る (ceiv)' },
  { root: 'cap', meaning: '頭・つかむ (cap)' },
  { root: 'ject', meaning: '投げる (ject)' },
  { root: 'vert', meaning: '向ける・回る (vert)' },
  { root: 'vers', meaning: '向ける・回る (vers)' },
  { root: 'pend', meaning: 'ぶら下がる・量る (pend)' },
  { root: 'ven', meaning: '来る (ven/vent)' },
  { root: 'tend', meaning: '伸ばす・向かう (tend)' },
  { root: 'sens', meaning: '感じる (sens)' },
  { root: 'sent', meaning: '感じる・思う (sent)' },
  { root: 'cred', meaning: '信じる (cred)' },
  { root: 'viv', meaning: '生きる (viv)' },
  { root: 'vit', meaning: '生命 (vit)' },
  { root: 'form', meaning: '形・形作る (form)' },
  { root: 'fact', meaning: '作る・行う (fact)' },
  { root: 'fect', meaning: '作る・作用する (fect)' },
  { root: 'fic', meaning: '作る (fic)' },
  { root: 'fin', meaning: '終わり・境界 (fin)' },
  { root: 'flu', meaning: '流れる (flu)' },
  { root: 'gen', meaning: '生む・種族 (gen)' },
  { root: 'graph', meaning: '書く・描く (graph)' },
  { root: 'log', meaning: '言葉・学問 (log)' },
  { root: 'mem', meaning: '記憶 (mem)' },
  { root: 'mov', meaning: '動く (mov)' },
  { root: 'mot', meaning: '動く (mot)' },
  { root: 'nat', meaning: '生まれる (nat)' },
  { root: 'nov', meaning: '新しい (nov)' },
  { root: 'pat', meaning: '耐える・感じる (pat)' },
  { root: 'pass', meaning: '通る・感じる (pass)' },
  { root: 'plic', meaning: '折り重ねる (plic)' },
  { root: 'pop', meaning: '人々 (pop)' },
  { root: 'put', meaning: '考える・見積もる (put)' },
  { root: 'quir', meaning: '求める・問う (quir)' },
  { root: 'quest', meaning: '求める (quest)' },
  { root: 'rupt', meaning: '壊す・裂ける (rupt)' },
  { root: 'sci', meaning: '知る (sci)' },
  { root: 'sequ', meaning: '続く (sequ)' },
  { root: 'serv', meaning: '仕える・保つ (serv)' },
  { root: 'sign', meaning: '印 (sign)' },
  { root: 'sist', meaning: '立つ (sist)' },
  { root: 'stat', meaning: '立つ・状態 (stat)' },
  { root: 'spir', meaning: '息をする (spir)' },
  { root: 'tain', meaning: '保つ (tain)' },
  { root: 'ten', meaning: '保つ (ten)' },
  { root: 'term', meaning: '境界・言葉 (term)' },
  { root: 'val', meaning: '価値・強い (val)' },
  { root: 'var', meaning: '変わる (var)' },
  { root: 'voc', meaning: '声・呼ぶ (voc)' },
  { root: 'vol', meaning: '意志・望む (vol)' },
  { root: 'grat', meaning: '感謝・喜び (grat)' },
  { root: 'gree', meaning: '喜ぶ・一致 (gree)' },
  { root: 'cour', meaning: '心 (cour/cor)' },
  { root: 'med', meaning: '真ん中・癒す (med)' },
  { root: 'cert', meaning: '確かな (cert)' },
  { root: 'equ', meaning: '等しい (equ)' },
  { root: 'loc', meaning: '場所 (loc)' },
  { root: 'part', meaning: '分ける・部分 (part)' },
];

const SUFFIXES: Array<{ suffix: string; meaning: string }> = [
  { suffix: 'ization', meaning: '「〜化」（名詞）' },
  { suffix: 'tion', meaning: '「〜すること」（名詞）' },
  { suffix: 'sion', meaning: '「〜すること」（名詞）' },
  { suffix: 'ment', meaning: '「状態・結果」（名詞）' },
  { suffix: 'ance', meaning: '「状態・性質」（名詞）' },
  { suffix: 'ence', meaning: '「状態・性質」（名詞）' },
  { suffix: 'ity', meaning: '「性質・度合い」（名詞）' },
  { suffix: 'ness', meaning: '「性質・状態」（名詞）' },
  { suffix: 'able', meaning: '「〜できる」（形容詞）' },
  { suffix: 'ible', meaning: '「〜できる」（形容詞）' },
  { suffix: 'ous', meaning: '「〜に満ちた」（形容詞）' },
  { suffix: 'ive', meaning: '「〜する傾向の」（形容詞）' },
  { suffix: 'ful', meaning: '「〜に満ちた」（形容詞）' },
  { suffix: 'less', meaning: '「〜がない」（形容詞）' },
  { suffix: 'ize', meaning: '「〜化する」（動詞）' },
  { suffix: 'ify', meaning: '「〜にする」（動詞）' },
  { suffix: 'ate', meaning: '「〜にする・〜させる」' },
  { suffix: 'ly', meaning: '「〜のように」（副詞）' },
];

function detectTopic(word: WordItem): string {
  const combined = `${word.meaning} ${word.exampleJp || ''}`;
  for (const rule of TOPIC_RULES) {
    if (rule.pattern.test(combined)) {
      return rule.topic;
    }
  }
  if (/\[他\]|\[自\]/.test(word.meaning)) return '基本動作・状態動詞';
  if (/\[形\]|\[副\]/.test(word.meaning)) return '描写・性質・程度';
  if (/\[名\]/.test(word.meaning)) return '概念・生活語彙';
  return '重要基礎・頻出語';
}

function buildMemoryTip(word: WordItem, entries: ReturnType<typeof parseWordEntries>, cleanExample: string | null): string {
  const lower = stripWordMarkup(word.word).toLowerCase().trim();
  const matchedPrefix = PREFIXES.find(p => lower.startsWith(p.prefix) && lower.length > p.prefix.length + 2);
  const matchedRoot = ROOTS.find(r => lower.includes(r.root));
  const matchedSuffix = SUFFIXES.find(s => lower.endsWith(s.suffix) && lower.length > s.suffix.length + 2);

  const parts: string[] = [];

  // Morphology breakdown if found
  const morphParts: string[] = [];
  if (matchedPrefix) morphParts.push(`接頭辞 ${matchedPrefix.prefix}-(${matchedPrefix.meaning})`);
  if (matchedRoot) morphParts.push(`語根 ${matchedRoot.meaning}`);
  if (matchedSuffix) morphParts.push(`接尾辞 -${matchedSuffix.suffix}(${matchedSuffix.meaning})`);

  if (morphParts.length >= 2) {
    parts.push(`語源分解: ${morphParts.join(' ＋ ')} の組み合わせで意味をイメージできます。`);
  } else if (matchedPrefix) {
    parts.push(`接頭辞 ${matchedPrefix.prefix}- は${matchedPrefix.meaning}を表し、方向やニュアンスをつかむ鍵になります。`);
  } else if (matchedRoot) {
    parts.push(`語根「${matchedRoot.meaning}」を意識すると派生語もまとめて覚えやすくなります。`);
  } else if (matchedSuffix) {
    parts.push(`語尾 -${matchedSuffix.suffix} は${matchedSuffix.meaning}を示す目印です。`);
  }

  // Multi-sense core connection
  if (entries.length >= 2) {
    const first = stripWordMarkup(entries[0].meaningText).slice(0, 18);
    const second = stripWordMarkup(entries[1].meaningText).slice(0, 18);
    parts.push(`「${first}」のコアイメージから「${second}」へ意味が広がる多義語です。`);
  } else if (cleanExample && parts.length === 0) {
    parts.push(`フレーズ「${cleanExample}」を声に出してリズムごと定着させるのが効果的です。`);
  }

  if (parts.length === 0) {
    parts.push(`つづり「${stripWordMarkup(word.word)}」の発音と日本語訳を3秒以内に結びつける反復が効果的です。`);
  }

  return parts.join(' ');
}

function buildGrammarNote(word: WordItem): string {
  const raw = `${word.meaning} ${word.example || ''}`;
  const notes: string[] = [];

  const errMatch = raw.match(/\[×([^\]]+)\]/);
  if (errMatch) {
    notes.push(`誤用注意: 「${errMatch[1].trim()}」の形にしないよう頻出ポイントです。`);
  }

  if (raw.includes('〈不可算〉')) {
    notes.push('不可算名詞のため複数形 -s や不定冠詞 a/an は付きません。');
  } else if (raw.includes('〈可算〉')) {
    notes.push('可算名詞のため単数では a/the を補い、複数は -s を付けます。');
  }

  if (raw.includes('[他]') && raw.includes('[自]')) {
    notes.push('他動詞・自動詞の両方で使われ、後ろの目的語や前置詞の有無で意味を見分けます。');
  } else if (raw.includes('[他]')) {
    notes.push('他動詞のため直後に前置詞をはさまず直接目的語を取ります。');
  } else if (raw.includes('[自]')) {
    notes.push('自動詞として使われるため、対象を続ける際は決まった前置詞とセットで覚えます。');
  }

  const prepMatch = word.meaning.match(/（((?:with|to|for|from|on|in|of|at|about|against|into)[^）]*)）/);
  if (prepMatch) {
    notes.push(`頻出前置詞パターン: ${prepMatch[1]} とセットで出題されやすい表現です。`);
  }

  if (word.meaning.includes('thatSV') || word.meaning.includes('that SV')) {
    notes.push('that節（that S+V）を目的語に取れる重要構文タイプです。');
  }
  if (word.meaning.includes('todo') || word.meaning.includes('to do')) {
    notes.push('to不定詞を伴う語法が受験や長文で狙われます。');
  }

  const synMatch = raw.match(/（[≒=]([^）]+)）/);
  if (synMatch) {
    notes.push(`言い換え表現: ${synMatch[1].trim()} と合わせて押さえると実戦的です。`);
  }

  if (notes.length === 0) {
    const part = getLeapPart(word.id);
    if (part) {
      notes.push(`${part.shortName}（${part.description || '重要語彙'}）の必修語。品詞と例文内の語順セットで確認しましょう。`);
    } else {
      notes.push('品詞の働きと例文内のコロケーションをセットで確認しましょう。');
    }
  }

  return notes.slice(0, 2).join(' ');
}

const cache = new Map<string, WordInsights>();

export function getWordInsights(word: WordItem): WordInsights {
  const key = `${word.id}:${word.word}:${word.meaning}:${word.example || ''}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const entries = parseWordEntries(word);
  const firstExRaw = entries.find(e => e.exampleEn)?.exampleEn || null;
  const keyCollocation = firstExRaw ? stripWordMarkup(firstExRaw) : null;

  const part = getLeapPart(word.id);
  const levelLabel = part ? `${part.shortName} · ${part.description || '必修'}` : '必修語彙';

  const result: WordInsights = {
    topic: detectTopic(word),
    levelLabel,
    memoryTip: buildMemoryTip(word, entries, keyCollocation),
    grammarNote: buildGrammarNote(word),
    keyCollocation,
  };

  cache.set(key, result);
  return result;
}
