import { WordItem, getLeapPart } from '../types';
import { parseWordEntries, stripWordMarkup } from './wordFormat';
import { LEAP_LEXICON_BY_ID } from '../data/leapLexicon';
import { IRREGULAR_VERBS_LIST } from '../data/referenceData';
import { getCustomWordTip } from '../data/wordTips';

export interface VerbConjugationInfo {
  base: string;
  past: string;
  pp: string;
  ing: string;
  third: string;
  pattern?: string;
  note?: string;
}

let irregularVerbMap: Map<string, VerbConjugationInfo> | null = null;
const verbConjugationCache = new Map<string, VerbConjugationInfo | null>();

function getIrregularVerbMap(): Map<string, VerbConjugationInfo> {
  if (irregularVerbMap) return irregularVerbMap;
  const map = new Map<string, VerbConjugationInfo>();
  for (const v of IRREGULAR_VERBS_LIST) {
    map.set(v.base.toLowerCase(), {
      base: v.base,
      past: v.past,
      pp: v.pp,
      ing: v.ing,
      third: v.third,
      pattern: v.pattern,
      note: v.note,
    });
  }
  irregularVerbMap = map;
  return map;
}

export function getVerbConjugation(word: WordItem): VerbConjugationInfo | null {
  const cacheKey = `${word.word}\u0000${word.meaning}`;
  const cached = verbConjugationCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const isVerb = /\[(?:他|自|動)\]/.test(word.meaning) || /〈動〉/.test(word.meaning);
  if (!isVerb) {
    verbConjugationCache.set(cacheKey, null);
    return null;
  }

  const cleanWord = stripWordMarkup(word.word).toLowerCase().replace(/[^a-z ]/g, '').trim();
  const found = getIrregularVerbMap().get(cleanWord);
  if (found) {
    verbConjugationCache.set(cacheKey, found);
    return found;
  }

  if (cleanWord.split(' ').length > 1) {
    verbConjugationCache.set(cacheKey, null);
    return null;
  }

  const base = stripWordMarkup(word.word).trim();
  const lower = cleanWord;
  let past = '';
  let pp = '';
  let ing = '';
  let third = '';

  if (lower.endsWith('e')) {
    past = `${base}d`;
    pp = `${base}d`;
  } else if (/[^aeiou]y$/.test(lower)) {
    past = `${base.slice(0, -1)}ied`;
    pp = `${base.slice(0, -1)}ied`;
  } else if (/[^aeiou][aeiou][^aeiouwxy]$/.test(lower) && !lower.endsWith('ed')) {
    const lastChar = base[base.length - 1];
    past = `${base}${lastChar}ed`;
    pp = `${base}${lastChar}ed`;
  } else {
    past = `${base}ed`;
    pp = `${base}ed`;
  }

  if (lower.endsWith('ie')) {
    ing = `${base.slice(0, -2)}ying`;
  } else if (lower.endsWith('e') && !lower.endsWith('ee') && !lower.endsWith('oe') && !lower.endsWith('ye')) {
    ing = `${base.slice(0, -1)}ing`;
  } else if (/[^aeiou][aeiou][^aeiouwxy]$/.test(lower)) {
    const lastChar = base[base.length - 1];
    ing = `${base}${lastChar}ing`;
  } else {
    ing = `${base}ing`;
  }

  if (/(s|sh|ch|x|z|o)$/.test(lower)) {
    third = `${base}es`;
  } else if (/[^aeiou]y$/.test(lower)) {
    third = `${base.slice(0, -1)}ies`;
  } else {
    third = `${base}s`;
  }

  const result: VerbConjugationInfo = {
    base,
    past,
    pp,
    ing,
    third,
    pattern: isVerb ? '規則変化 (Regular)' : undefined,
  };
  verbConjugationCache.set(cacheKey, result);
  return result;
}

export interface WordDerivative {
  word: string;
  pos: string;
  meaning: string;
}

export interface WordIdiom {
  phrase: string;
  meaning: string;
}

export interface WordContrast {
  pair: string;
  note: string;
}

export interface WordAffixPart {
  kind: '接頭辞' | '語根' | '接尾辞' | '語構造';
  token: string;
  meaning: string;
}

export interface WordRelatedItem {
  id: number;
  word: string;
  meaning: string;
  relation: string;
}

export interface WordInsights {
  topic: string;
  levelLabel: string;
  memoryTip: string;
  grammarNote: string;
  examTip: string;
  keyCollocation: string | null;
  derivatives: WordDerivative[];
  idioms: WordIdiom[];
  contrasts: WordContrast[];
  affixes: WordAffixPart[];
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
    pattern: /主張|説明|議論|話|意見|賛成|反対|謝|忠告|助言|文句|苦情|勧|提案|祝|称賛|約束|伝え|質問|返事|発言|言語|語|断言|反論|証言/,
  },
  {
    topic: '医療・健康・身体',
    pattern: /薬|医|病|患者|治療|手術|健康|身体|体|痛|けが|傷|呼吸|喉|熱|体力|疲労|睡眠|ストレス|栄養|脳|血|心臓|症状|診断/,
  },
  {
    topic: 'ビジネス・経済・お金',
    pattern: /経済|会社|ビジネス|仕事|費|価格|金|予算|勘定|請求|貿易|富|稼|銀行|投資|企業|契約|利益|損|給料|賃金|商|税|産業|工場|市場/,
  },
  {
    topic: '政治・法律・社会',
    pattern: /政府|政治|法律|規則|社会|国|州|首都|選挙|投票|裁判|権利|義務|税関|人口|住民|市民|公共|国際|戦争|平和|犯罪|証拠|立法|陪審|訴|施行|非難/,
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

// Ordered longest-first inside greedy prefix matching
const PREFIXES: Array<{ prefix: string; meaning: string; minRest?: number }> = [
  { prefix: 'counter', meaning: '「対抗・反対に」' },
  { prefix: 'contra', meaning: '「反対に・逆らって」' },
  { prefix: 'trans', meaning: '「横切って・向こうへ・越えて」' },
  { prefix: 'inter', meaning: '「互いに・間に」' },
  { prefix: 'super', meaning: '「上に・超えて」' },
  { prefix: 'under', meaning: '「下に・不足して」' },
  { prefix: 'multi', meaning: '「多くの」' },
  { prefix: 'micro', meaning: '「微小な」' },
  { prefix: 'macro', meaning: '「巨大な・全体の」' },
  { prefix: 'over', meaning: '「上に・越えて・過度に」' },
  { prefix: 'anti', meaning: '「反対・対抗」' },
  { prefix: 'auto', meaning: '「自分で・自動」' },
  { prefix: 'tele', meaning: '「遠くへ・遠隔」' },
  { prefix: 'fore', meaning: '「前に・あらかじめ」' },
  { prefix: 'post', meaning: '「後ろに・〜の後に」' },
  { prefix: 'semi', meaning: '「半分」' },
  { prefix: 'mono', meaning: '「ひとつ・単一」' },
  { prefix: 'poly', meaning: '「多くの」' },
  { prefix: 'bene', meaning: '「良い・善」' },
  { prefix: 'mult', meaning: '「多くの」' },
  { prefix: 'cont', meaning: '「共に・対抗して」' },
  { prefix: 'comp', meaning: '「共に・完全に」' },
  { prefix: 'comm', meaning: '「共に」' },
  { prefix: 'conc', meaning: '「共に・完全に」' },
  { prefix: 'cons', meaning: '「共に・しっかり」' },
  { prefix: 'coll', meaning: '「共に」' },
  { prefix: 'corr', meaning: '「共に・互い」' },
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
  { prefix: 'subs', meaning: '「下に・密かに」' },
  { prefix: 'susp', meaning: '「下から・見上げて」' },
  { prefix: 'dest', meaning: '「完全に・下へ」' },
  { prefix: 'disc', meaning: '「離れて・否定」' },
  { prefix: 'dist', meaning: '「離れて・あちこちに」' },
  { prefix: 'expl', meaning: '「外へ（広げる）」' },
  { prefix: 'expr', meaning: '「外へ（押し出す）」' },
  { prefix: 'appl', meaning: '「〜の方へ」' },
  { prefix: 'appr', meaning: '「〜の方へ」' },
  { prefix: 'attr', meaning: '「〜の方へ」' },
  { prefix: 'sym', meaning: '「共に・同じ」' },
  { prefix: 'syn', meaning: '「共に・統合」' },
  { prefix: 'bio', meaning: '「生命」' },
  { prefix: 'geo', meaning: '「地球・土地」' },
  { prefix: 'eco', meaning: '「環境・家」' },
  { prefix: 'con', meaning: '「共に・強調」' },
  { prefix: 'com', meaning: '「共に」' },
  { prefix: 'col', meaning: '「共に」' },
  { prefix: 'cor', meaning: '「共に」' },
  { prefix: 'dis', meaning: '「離れて・逆・否定」' },
  { prefix: 'dif', meaning: '「離れて・別々に」' },
  { prefix: 'pre', meaning: '「前に・あらかじめ」' },
  { prefix: 'pro', meaning: '「前へ・賛成・公に」' },
  { prefix: 'sub', meaning: '「下に・副次的に」' },
  { prefix: 'suf', meaning: '「下に」' },
  { prefix: 'sug', meaning: '「下から」' },
  { prefix: 'sup', meaning: '「下から・上に」' },
  { prefix: 'sur', meaning: '「上に・越えて」' },
  { prefix: 'mis', meaning: '「誤って」' },
  { prefix: 'mal', meaning: '「悪い・不十分な」' },
  { prefix: 'out', meaning: '「外へ・より優れて」' },
  { prefix: 'per', meaning: '「通り抜けて・完全に」' },
  { prefix: 'adv', meaning: '「〜の方へ」' },
  { prefix: 'app', meaning: '「〜の方へ」' },
  { prefix: 'acc', meaning: '「〜の方へ」' },
  { prefix: 'aff', meaning: '「〜の方へ」' },
  { prefix: 'all', meaning: '「〜の方へ」', minRest: 4 },
  { prefix: 'ann', meaning: '「〜の方へ」', minRest: 4 },
  { prefix: 'opp', meaning: '「向かって・反対に」' },
  { prefix: 'occ', meaning: '「向かって・強く」' },
  { prefix: 'off', meaning: '「向かって・離れて」', minRest: 3 },
  { prefix: 'dec', meaning: '「下に・離れて」' },
  { prefix: 'dep', meaning: '「下に・離れて」' },
  { prefix: 'dev', meaning: '「離れて・展開する」' },
  { prefix: 'inv', meaning: '「中に・向かって」' },
  { prefix: 'imp', meaning: '「中に・上に・否定」' },
  { prefix: 'inc', meaning: '「中に・否定」' },
  { prefix: 'inf', meaning: '「中に・否定」' },
  { prefix: 'ill', meaning: '「中に・否定」', minRest: 4 },
  { prefix: 'irr', meaning: '「否定・逆」', minRest: 4 },
  { prefix: 'enc', meaning: '「〜の中に・〜にする」' },
  { prefix: 'enf', meaning: '「〜にする・強める」' },
  { prefix: 'emb', meaning: '「〜の中へ・〜にする」' },
  { prefix: 'emp', meaning: '「〜の中に・〜にする」' },
  { prefix: 're', meaning: '「再び・後ろへ・元へ」', minRest: 3 },
  { prefix: 'de', meaning: '「下に・離れて・完全に」', minRest: 3 },
  { prefix: 'ex', meaning: '「外へ・完全に」', minRest: 3 },
  { prefix: 'ef', meaning: '「外へ」', minRest: 3 },
  { prefix: 'un', meaning: '「否定・逆」', minRest: 3 },
  { prefix: 'in', meaning: '「中に・否定」', minRest: 3 },
  { prefix: 'im', meaning: '「中に・否定」', minRest: 3 },
  { prefix: 'en', meaning: '「〜にする・中へ」', minRest: 3 },
  { prefix: 'em', meaning: '「〜にする」', minRest: 3 },
  { prefix: 'ab', meaning: '「離れて」', minRest: 3 },
  { prefix: 'ad', meaning: '「〜の方へ」', minRest: 3 },
  { prefix: 'as', meaning: '「〜の方へ（ad-の変形）」', minRest: 4 },
  { prefix: 'at', meaning: '「〜の方へ（ad-の変形）」', minRest: 4 },
  { prefix: 'ob', meaning: '「向かって・妨げて」', minRest: 3 },
  { prefix: 'se', meaning: '「離れて・分けて」', minRest: 4 },
];

const ROOTS: Array<{ root: string; meaning: string }> = [
  { root: 'legisl', meaning: '法・法律 (leg/legisl)' },
  { root: 'spect', meaning: '見る (spect)' },
  { root: 'spic', meaning: '見る (spic)' },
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
  { root: 'duct', meaning: '導く (duct)' },
  { root: 'duc', meaning: '導く (duc)' },
  { root: 'fer', meaning: '運ぶ・生む (fer)' },
  { root: 'miss', meaning: '送る・逃す (miss)' },
  { root: 'mit', meaning: '送る (mit)' },
  { root: 'pos', meaning: '置く (pos)' },
  { root: 'pon', meaning: '置く (pon)' },
  { root: 'cept', meaning: 'つかむ (cept)' },
  { root: 'ceiv', meaning: '受け取る (ceiv)' },
  { root: 'capt', meaning: 'つかむ (capt)' },
  { root: 'cap', meaning: '頭・つかむ (cap)' },
  { root: 'ject', meaning: '投げる (ject)' },
  { root: 'vert', meaning: '向ける・回る (vert)' },
  { root: 'vers', meaning: '向ける・回る (vers)' },
  { root: 'pend', meaning: 'ぶら下がる・量る (pend)' },
  { root: 'pens', meaning: '量る・費やす (pens)' },
  { root: 'vent', meaning: '来る (vent)' },
  { root: 'ven', meaning: '来る (ven)' },
  { root: 'tend', meaning: '伸ばす・向かう (tend)' },
  { root: 'tens', meaning: '伸ばす (tens)' },
  { root: 'tent', meaning: '伸ばす・保つ (tent)' },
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
  { root: 'gram', meaning: '書かれたもの (gram)' },
  { root: 'log', meaning: '言葉・学問 (log)' },
  { root: 'mem', meaning: '記憶 (mem)' },
  { root: 'mov', meaning: '動く (mov)' },
  { root: 'mot', meaning: '動く (mot)' },
  { root: 'mob', meaning: '動く (mob)' },
  { root: 'nat', meaning: '生まれる (nat)' },
  { root: 'nov', meaning: '新しい (nov)' },
  { root: 'pass', meaning: '通る・感じる (pass)' },
  { root: 'path', meaning: '感情・苦しみ (path)' },
  { root: 'pat', meaning: '耐える・感じる (pat)' },
  { root: 'plic', meaning: '折り重ねる (plic)' },
  { root: 'ply', meaning: '折り重ねる・満たす (ply)' },
  { root: 'pop', meaning: '人々 (pop)' },
  { root: 'put', meaning: '考える・見積もる (put)' },
  { root: 'quir', meaning: '求める・問う (quir)' },
  { root: 'quest', meaning: '求める (quest)' },
  { root: 'quis', meaning: '求める (quis)' },
  { root: 'rupt', meaning: '壊す・裂ける (rupt)' },
  { root: 'sci', meaning: '知る (sci)' },
  { root: 'sequ', meaning: '続く (sequ)' },
  { root: 'secut', meaning: '続く (secut)' },
  { root: 'serv', meaning: '仕える・保つ (serv)' },
  { root: 'sign', meaning: '印 (sign)' },
  { root: 'sist', meaning: '立つ (sist)' },
  { root: 'stitut', meaning: '立てる・据える (stitut)' },
  { root: 'stat', meaning: '立つ・状態 (stat)' },
  { root: 'spir', meaning: '息をする (spir)' },
  { root: 'tain', meaning: '保つ (tain)' },
  { root: 'ten', meaning: '保つ (ten)' },
  { root: 'tin', meaning: '保つ (tin)' },
  { root: 'term', meaning: '境界・言葉 (term)' },
  { root: 'val', meaning: '価値・強い (val)' },
  { root: 'vail', meaning: '力・価値 (vail)' },
  { root: 'var', meaning: '変わる (var)' },
  { root: 'voc', meaning: '声・呼ぶ (voc)' },
  { root: 'vok', meaning: '呼ぶ (vok)' },
  { root: 'vol', meaning: '意志・望む (vol)' },
  { root: 'grat', meaning: '感謝・喜び (grat)' },
  { root: 'gree', meaning: '喜ぶ・一致 (gree)' },
  { root: 'cour', meaning: '心 (cour)' },
  { root: 'cord', meaning: '心 (cord)' },
  { root: 'med', meaning: '真ん中・癒す (med)' },
  { root: 'cert', meaning: '確かな (cert)' },
  { root: 'equ', meaning: '等しい (equ)' },
  { root: 'loc', meaning: '場所 (loc)' },
  { root: 'part', meaning: '分ける・部分 (part)' },
  { root: 'test', meaning: '証人・試す (test)' },
  { root: 'jur', meaning: '法・誓う (jur)' },
  { root: 'jud', meaning: '判断する (jud)' },
  { root: 'forc', meaning: '力・強い (forc)' },
  { root: 'fort', meaning: '強い (fort)' },
  { root: 'sert', meaning: 'つなぐ・並べる (sert)' },
  { root: 'fend', meaning: '打つ・防ぐ (fend)' },
  { root: 'fens', meaning: '打つ・防ぐ (fens)' },
  { root: 'spond', meaning: '約束する・答える (spond)' },
  { root: 'spons', meaning: '答える・約束 (spons)' },
  { root: 'sumpt', meaning: '取る・使う (sumpt)' },
  { root: 'tribut', meaning: '与える・割り当てる (tribut)' },
  { root: 'clud', meaning: '閉じる (clud)' },
  { root: 'clus', meaning: '閉じる (clus)' },
  { root: 'clos', meaning: '閉じる (clos)' },
  { root: 'pel', meaning: '押す・駆り立てる (pel)' },
  { root: 'puls', meaning: '押す (puls)' },
  { root: 'cur', meaning: '走る・気にかける (cur)' },
  { root: 'curs', meaning: '走る (curs)' },
  { root: 'clar', meaning: '明るい・明確 (clar)' },
  { root: 'magn', meaning: '大きい (magn)' },
  { root: 'min', meaning: '小さい・少ない (min)' },
  { root: 'norm', meaning: '基準・規範 (norm)' },
  { root: 'prim', meaning: '第一の・最初の (prim)' },
  { root: 'cit', meaning: '呼び起こす (cit)' },
  { root: 'demn', meaning: '罰・損害 (demn)' },
  { root: 'fut', meaning: '打ち払う・反論 (fut)' },
  { root: 'articul', meaning: 'つなぎ目・関節 (articul)' },
  { root: 'illustr', meaning: '光を当てる・明るく (illustr)' },
  { root: 'legit', meaning: '法にかなう (legit)' },
  { root: 'migr', meaning: '移動する (migr)' },
  { root: 'mir', meaning: '驚く・見る (mir)' },
  { root: 'mort', meaning: '死 (mort)' },
  { root: 'mut', meaning: '変わる (mut)' },
  { root: 'nounc', meaning: '知らせる (nounc)' },
  { root: 'nunc', meaning: '知らせる (nunc)' },
  { root: 'oper', meaning: '働く・行う (oper)' },
  { root: 'ord', meaning: '順序・整える (ord)' },
  { root: 'orig', meaning: '始まり (orig)' },
  { root: 'phon', meaning: '音・声 (phon)' },
  { root: 'phot', meaning: '光 (phot)' },
  { root: 'phys', meaning: '自然・身体 (phys)' },
  { root: 'plen', meaning: '満ちた (plen)' },
  { root: 'plet', meaning: '満たす (plet)' },
  { root: 'pot', meaning: '力・できる (pot)' },
  { root: 'prehend', meaning: 'つかむ (prehend)' },
  { root: 'prehens', meaning: 'つかむ (prehens)' },
  { root: 'prob', meaning: '試す・正しい (prob)' },
  { root: 'prov', meaning: '試す・証明 (prov)' },
  { root: 'psych', meaning: '心・精神 (psych)' },
  { root: 'publ', meaning: '公の・人々 (publ)' },
  { root: 'ratio', meaning: '割合・計算 (ratio)' },
  { root: 'rect', meaning: 'まっすぐな・正す (rect)' },
  { root: 'reg', meaning: '支配・真っ直ぐ (reg)' },
  { root: 'rog', meaning: '問う・求める (rog)' },
  { root: 'rot', meaning: '回る (rot)' },
  { root: 'sat', meaning: '十分な・満たす (sat)' },
  { root: 'scend', meaning: '登る (scend)' },
  { root: 'sect', meaning: '切る (sect)' },
  { root: 'simil', meaning: '似た (simil)' },
  { root: 'simul', meaning: '同じ・まねる (simul)' },
  { root: 'solv', meaning: '解く・緩める (solv)' },
  { root: 'solut', meaning: '解く (solut)' },
  { root: 'son', meaning: '音 (son)' },
  { root: 'soph', meaning: '知恵 (soph)' },
  { root: 'stric', meaning: '締める・縛る (stric)' },
  { root: 'string', meaning: '締める (string)' },
  { root: 'suad', meaning: '勧める (suad)' },
  { root: 'suas', meaning: '勧める (suas)' },
  { root: 'tact', meaning: '触れる (tact)' },
  { root: 'tang', meaning: '触れる (tang)' },
  { root: 'techn', meaning: '技術・技 (techn)' },
  { root: 'temp', meaning: '時・適度 (temp)' },
  { root: 'terr', meaning: '土地・恐れ (terr)' },
  { root: 'therm', meaning: '熱 (therm)' },
  { root: 'tort', meaning: 'ねじる (tort)' },
  { root: 'turb', meaning: '乱す (turb)' },
  { root: 'urb', meaning: '都市 (urb)' },
  { root: 'vac', meaning: '空の (vac)' },
  { root: 'vad', meaning: '行く (vad)' },
  { root: 'vas', meaning: '行く (vas)' },
  { root: 'vict', meaning: '勝つ (vict)' },
  { root: 'vinc', meaning: '勝つ (vinc)' },
  { root: 'volv', meaning: '回る・転がる (volv)' },
  { root: 'volut', meaning: '回る (volut)' },
];

const SUFFIXES: Array<{ suffix: string; meaning: string; minRest?: number }> = [
  { suffix: 'ization', meaning: '「〜化」（名詞）' },
  { suffix: 'ification', meaning: '「〜にすること」（名詞）' },
  { suffix: 'ation', meaning: '「〜すること・状態」（名詞）' },
  { suffix: 'ition', meaning: '「〜すること・状態」（名詞）' },
  { suffix: 'tion', meaning: '「〜すること・もの」（名詞）' },
  { suffix: 'sion', meaning: '「〜すること・状態」（名詞）' },
  { suffix: 'ment', meaning: '「状態・結果・手段」（名詞）' },
  { suffix: 'ance', meaning: '「状態・性質」（名詞）' },
  { suffix: 'ence', meaning: '「状態・性質」（名詞）' },
  { suffix: 'ancy', meaning: '「状態・性質」（名詞）' },
  { suffix: 'ency', meaning: '「状態・性質」（名詞）' },
  { suffix: 'ship', meaning: '「関係・地位・状態」（名詞）' },
  { suffix: 'hood', meaning: '「状態・時期」（名詞）' },
  { suffix: 'ness', meaning: '「性質・状態」（名詞）' },
  { suffix: 'able', meaning: '「〜できる・〜に値する」（形容詞）' },
  { suffix: 'ible', meaning: '「〜できる」（形容詞）' },
  { suffix: 'ious', meaning: '「〜に満ちた・特徴の」（形容詞）' },
  { suffix: 'eous', meaning: '「〜の性質の」（形容詞）' },
  { suffix: 'ative', meaning: '「〜する性質の」（形容詞）' },
  { suffix: 'ical', meaning: '「〜に関する・〜的な」（形容詞）' },
  { suffix: 'less', meaning: '「〜がない」（形容詞）' },
  { suffix: 'ary', meaning: '「〜に関する / 場所・人」（形容詞/名詞）', minRest: 3 },
  { suffix: 'ory', meaning: '「〜に関する / 場所」（形容詞/名詞）', minRest: 3 },
  { suffix: 'ity', meaning: '「性質・度合い」（名詞）', minRest: 3 },
  { suffix: 'ous', meaning: '「〜に満ちた」（形容詞）', minRest: 3 },
  { suffix: 'ive', meaning: '「〜する傾向の」（形容詞）', minRest: 3 },
  { suffix: 'ful', meaning: '「〜に満ちた」（形容詞）', minRest: 3 },
  { suffix: 'ish', meaning: '「〜のような・やや〜」（形容詞）', minRest: 3 },
  { suffix: 'ism', meaning: '「主義・思想・状態」（名詞）', minRest: 3 },
  { suffix: 'ist', meaning: '「〜する人・専門家」（名詞）', minRest: 3 },
  { suffix: 'ant', meaning: '「〜する人・性質」（名詞/形容詞）', minRest: 3 },
  { suffix: 'ent', meaning: '「〜する人・性質」（名詞/形容詞）', minRest: 3 },
  { suffix: 'ize', meaning: '「〜化する」（動詞）', minRest: 3 },
  { suffix: 'ise', meaning: '「〜化する」（動詞）', minRest: 3 },
  { suffix: 'ify', meaning: '「〜にする」（動詞）', minRest: 3 },
  { suffix: 'ate', meaning: '「〜にする・〜させる」（動詞/形容詞）', minRest: 3 },
  { suffix: 'ic', meaning: '「〜に関する・〜的な」（形容詞）', minRest: 3 },
  { suffix: 'al', meaning: '「〜の / 〜すること」（形容詞/名詞）', minRest: 3 },
  { suffix: 'ly', meaning: '「〜のように / 〜な」（副詞/形容詞）', minRest: 4 },
  { suffix: 'er', meaning: '「〜する人・もの」（名詞）', minRest: 3 },
  { suffix: 'or', meaning: '「〜する人・もの」（名詞）', minRest: 3 },
  { suffix: 'ty', meaning: '「状態・性質」（名詞）', minRest: 3 },
];

// Additional high-frequency confusable/contrast dictionary keyed by lowercased headword
const EXTRA_CONTRASTS: Record<string, Array<[string, string]>> = {
  assert: [
    ['assert vs claim vs argue', 'assert は根拠や自信を持って「断言する」、claim は事実か未検証のまま「主張する」、argue は理由を挙げて「論じる」。'],
  ],
  defy: [
    ['defy vs deny', 'defy は「（権威・法に）公然と逆らう」、deny は「（事実・要求を）否定する・拒む」。綴り・意味ともに頻出対比！'],
  ],
  condemn: [
    ['condemn vs commend', 'condemn は「厳しく非難する・有罪宣告する」、commend は「称賛する・推薦する」。接頭辞は同じでも真逆の意味！'],
  ],
  cite: [
    ['cite vs site vs sight', 'cite「引用する」 / site「場所・敷地・サイト」 / sight「視力・光景」。同音異義語として頻出。'],
  ],
  illustrate: [
    ['illustrate vs demonstrate', 'illustrate は「例や図で分かりやすく示す」、demonstrate は「実演・実験や証拠で論理的に証明する」。'],
  ],
  refute: [
    ['refute vs reject vs deny', 'refute は「誤りを証明して論駁する」、reject は「提案などを却下・拒絶する」、deny は「事実関係を否定する」。'],
  ],
  sue: [
    ['sue vs accuse vs charge', 'sue A for B（民事訴訟を起こす） / accuse A of B（個人や検察が罪を責める） / charge A with B（公的に起訴・告発する）。'],
  ],
  articulate: [
    ['articulate vs fluent', 'articulate は「論理・考えを明瞭に言語化できる」、fluent は「外国語などが淀みなく流暢である」。'],
  ],
  legislation: [
    ['legislation vs law vs regulation', 'legislation は「制定された法律全体・立法（不可算）」、law は「個別の法（可算）または法秩序」、regulation は「規則・規制」。'],
  ],
  testimony: [
    ['testimony vs evidence vs witness', 'testimony は「法廷等での証言・証言書」、evidence は「客観的証拠（不可算）」、witness は「目撃者・証人」。'],
  ],
  jury: [
    ['jury vs judge', 'jury は市民から選ばれる「陪審（団）」（集合名詞）、judge は専門職としての「裁判官」。'],
  ],
  legitimate: [
    ['legitimate vs legal vs valid', 'legitimate は「筋が通った・正統な・合法の」、legal は「法律上の」、valid は「（切符・論理などが）有効な」。'],
  ],
  enforce: [
    ['enforce vs force vs compel', 'enforce は「法律・規則を施行・徹底する」、force / compel は「（人）に〜を強いる（+ A to do）」。'],
  ],
  adapt: [
    ['adapt vs adopt', 'adapt（a→合わせる）は「順応させる・適合させる」、adopt（o→選ぶ）は「採用する・養子にする」。'],
  ],
  affect: [
    ['affect (動) vs effect (名/動)', 'affect は他動詞「〜に影響を与える」、effect は主に名詞「効果・影響」（他動詞では「〜をもたらす」）。'],
  ],
  ensure: [
    ['ensure vs insure vs assure', 'ensure「〜を確実にする（+ that）」 / insure「保険をかける」 / assure A of B「AにBを保証・確信させる」。'],
  ],
  rise: [
    ['rise (自) vs raise (他)', 'rise - rose - risen は自動詞「上がる・昇る」、raise - raised - raised は他動詞「〜を上げる・育てる・提起する」。'],
  ],
  arise: [
    ['arise (自) vs arouse (他)', 'arise - arose - arisen「（問題などが）生じる」、arouse - aroused - aroused「（感情・関心を）引き起こす」。'],
  ],
  lie: [
    ['lie (自) vs lay (他)', 'lie - lay - lain「横たわる・ある」、lie - lied - lied「うそをつく」、lay - laid - laid「〜を横たえる・置く（他）」。'],
  ],
  beside: [
    ['beside vs besides', 'beside（前置詞）「〜のそばに」 / besides（前置詞・副詞）「〜に加えて・そのうえ」。'],
  ],
  personal: [
    ['personal vs personnel', 'personal [形]「個人の・私的な」 / personnel [名]「職員・人事部（複数扱い）」。'],
  ],
  principal: [
    ['principal vs principle', 'principal「主要な・校長（pal=親しい人）」 / principle「原理・原則・主義（rule と同じ -le）」。'],
  ],
  economical: [
    ['economic vs economical', 'economic「経済（学）の」 / economical「経済的な・節約になる（燃費が良い等）」。'],
  ],
  historic: [
    ['historic vs historical', 'historic「歴史上重要な・画期的な」 / historical「歴史上の・歴史に関する（出来事・資料）」。'],
  ],
  sensible: [
    ['sensible vs sensitive', 'sensible「分別のある・賢明な（senseがある）」 / sensitive「敏感な・繊細な・傷つきやすい」。'],
  ],
  considerable: [
    ['considerable vs considerate', 'considerable「かなりの・相当な」 / considerate「思いやりのある（of / toward）」。'],
  ],
  respectable: [
    ['respectable vs respectful vs respective', 'respectable「立派な・きちんとした」 / respectful「敬意を払う」 / respective「それぞれの」。'],
  ],
  acquire: [
    ['acquire vs inquire vs require', 'acquire「習得・獲得する」 / inquire「尋ねる・調査する」 / require「必要とする・要求する」。'],
  ],
  borrow: [
    ['borrow vs lend', 'borrow「（無料で）借りる（from）」 / lend「（無料で）貸す（to）」。有料なら rent / hire。'],
  ],
  rob: [
    ['rob A of B vs steal B from A', 'rob は「人・場所」を目的語（rob A of B）、steal は「盗む物」を目的語（steal B from A）に取る。'],
  ],
  infer: [
    ['infer vs imply', 'infer は聞き手・読み手が「推論・推測する」、imply は話し手・書き手が「暗にほのめかす」。'],
  ],
  preserve: [
    ['preserve vs conserve vs reserve', 'preserve「元の状態で保存・維持する」 / conserve「資源を節約・保護する」 / reserve「予約する・取っておく」。'],
  ],
  confirm: [
    ['confirm vs conform', 'confirm「〜を確認する・裏付ける」 / conform (to)「（規則・習慣に）従う・順応する」。'],
  ],
  precede: [
    ['precede vs proceed vs succeed', 'precede「〜に先行する」 / proceed「進む・続行する」 / succeed「成功する・（in/toで）後を継ぐ」。'],
  ],
  emigrate: [
    ['emigrate vs immigrate vs migrate', 'emigrate（e=外へ）「移住して出る（from）」 / immigrate（im=中へ）「移住して入る（into）」 / migrate「渡り・移動する」。'],
  ],
};

function cleanDerivedMeaning(raw: string): string {
  return raw
    .replace(/（([^）]+)）する人・もの/g, '$1する人・もの')
    .replace(/（([^）]+)）すること/g, '$1すること')
    .replace(/（([^）]+)）さ/g, '$1さ')
    .replace(/（([^）]+)）ではない/g, '$1でない')
    .replace(/するする/g, 'する');
}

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

function analyzeAffixes(word: WordItem): WordAffixPart[] {
  const rawClean = stripWordMarkup(word.word).trim();
  const lower = rawClean.toLowerCase();
  const parts: WordAffixPart[] = [];

  // Multi-word idiom / phrase
  if (rawClean.includes(' ') || /～|〜/.test(rawClean)) {
    const tokens = rawClean.replace(/[～〜]/g, '〜').split(/\s+/).filter(Boolean);
    if (tokens.length >= 2) {
      parts.push({
        kind: '語構造',
        token: tokens.join(' + '),
        meaning: '複数の語が結びついた熟語・定型フレーズ。前置詞や語順のまとまりごと覚えます。',
      });
      return parts;
    }
  }

  const matchedPrefix = PREFIXES.find(p => {
    const minRest = p.minRest ?? 3;
    return lower.startsWith(p.prefix) && lower.length >= p.prefix.length + minRest;
  });

  // Check root after prefix (or anywhere if no prefix) to avoid accidental hits inside prefix
  const searchSliceStart = matchedPrefix ? matchedPrefix.prefix.length : 0;
  const searchRegion = lower.slice(searchSliceStart);
  const matchedRoot =
    ROOTS.find(r => searchRegion.includes(r.root)) ||
    ROOTS.find(r => lower.includes(r.root) && (!matchedPrefix || !matchedPrefix.prefix.includes(r.root)));

  const matchedSuffix = SUFFIXES.find(s => {
    const minRest = s.minRest ?? 3;
    return lower.endsWith(s.suffix) && lower.length >= s.suffix.length + minRest;
  });

  if (matchedPrefix) {
    parts.push({
      kind: '接頭辞',
      token: `${matchedPrefix.prefix}-`,
      meaning: matchedPrefix.meaning,
    });
  }

  if (matchedRoot) {
    parts.push({
      kind: '語根',
      token: `-${matchedRoot.root}-`,
      meaning: matchedRoot.meaning,
    });
  }

  if (matchedSuffix) {
    parts.push({
      kind: '接尾辞',
      token: `-${matchedSuffix.suffix}`,
      meaning: matchedSuffix.meaning,
    });
  }

  if (parts.length === 0) {
    const posTag = word.meaning.match(/\[(名|他|自|動|形|副|前|接|助|熟)\]/)?.[1];
    const posLabel =
      posTag === '他' ? '他動詞'
      : posTag === '自' ? '自動詞'
      : posTag === '名' ? '名詞'
      : posTag === '形' ? '形容詞'
      : posTag === '副' ? '副詞'
      : posTag === '熟' ? '熟語'
      : '基礎語';
    parts.push({
      kind: '語構造',
      token: rawClean,
      meaning: `${posLabel}の単一語幹（ゲルマン語系・基本語彙など）。接辞に分解せず、つづり・音節とコアイメージを直接結びつけて定着させます。`,
    });
  }

  return parts;
}

function buildDerivatives(word: WordItem, entries: ReturnType<typeof parseWordEntries>, affixes: WordAffixPart[]): WordDerivative[] {
  const staticEntry = LEAP_LEXICON_BY_ID[word.id];
  if (staticEntry?.d && staticEntry.d.length > 0) {
    return staticEntry.d.map(([w, pos, m]) => ({
      word: w,
      pos,
      meaning: cleanDerivedMeaning(m),
    }));
  }

  // Authentic grammatical / family fallback when no distinct derived headword exists in static map
  const cleanWord = stripWordMarkup(word.word).replace(/[～〜]/g, '').trim();
  const lower = cleanWord.toLowerCase();
  const firstMeaning = stripWordMarkup(entries[0]?.meaningText || word.meaning)
    .replace(/（[^）]*）/g, '')
    .split(/[，,、；;]/)[0]
    .trim()
    .slice(0, 18);

  if (cleanWord.includes(' ')) {
    const head = cleanWord.split(/\s+/)[0];
    return [
      {
        word: cleanWord,
        pos: '熟語形',
        meaning: `核となる語「${head}」の働きと前置詞の結合で「${firstMeaning}」を表す句`,
      },
    ];
  }

  const results: WordDerivative[] = [];
  const hasAdj = word.meaning.includes('[形]');
  const hasNoun = word.meaning.includes('[名]');
  const hasVerb = word.meaning.includes('[他]') || word.meaning.includes('[自]') || word.meaning.includes('[動]');
  const hasAdv = word.meaning.includes('[副]');

  if (hasVerb) {
    const edForm = lower.endsWith('e') ? `${cleanWord}d` : /[^aeiou]y$/.test(lower) ? `${cleanWord.slice(0, -1)}ied` : `${cleanWord}ed`;
    const ingForm = lower.endsWith('ie') ? `${cleanWord.slice(0, -2)}ying` : lower.endsWith('e') && !lower.endsWith('ee') ? `${cleanWord.slice(0, -1)}ing` : `${cleanWord}ing`;
    results.push({
      word: ingForm,
      pos: '動名/分詞',
      meaning: `「${firstMeaning}」の進行形・動名詞・現在分詞用法`,
    });
    results.push({
      word: edForm,
      pos: '過去/分詞',
      meaning: `過去形・過去分詞（受動「〜された」・完了用法。※不規則変化動詞は活用要確認）`,
    });
  }

  if (hasNoun) {
    const plural = /(s|sh|ch|x|z)$/.test(lower)
      ? `${cleanWord}es`
      : /[^aeiou]y$/.test(lower)
        ? `${cleanWord.slice(0, -1)}ies`
        : `${cleanWord}s`;
    const isUncountable = word.meaning.includes('〈不可算〉') && !word.meaning.includes('〈可算〉');
    results.push({
      word: isUncountable ? `${cleanWord}（複数形なし）` : plural,
      pos: isUncountable ? '不可算名' : '複数形',
      meaning: isUncountable
        ? `不可算名詞のため原則 a/an や -s を付けず「${firstMeaning}」を表す`
        : `可算名詞「${firstMeaning}」の複数形（many / several 等と共起）`,
    });
  }

  if (hasAdj) {
    results.push({
      word: `more / most ${cleanWord}`,
      pos: '比較/最上',
      meaning: `「より${firstMeaning} / 最も${firstMeaning}」（短音節語は -er / -est も確認）`,
    });
  }

  if (hasAdv) {
    results.push({
      word: `${cleanWord} + 動詞/形容詞`,
      pos: '副詞修飾',
      meaning: `文全体や動詞・形容詞を修飾し「${firstMeaning}」を表す`,
    });
  }

  if (results.length === 0) {
    const rootPart = affixes.find(a => a.kind === '語根');
    results.push({
      word: cleanWord,
      pos: '基本形',
      meaning: rootPart
        ? `語根 ${rootPart.token}（${rootPart.meaning}）を軸に「${firstMeaning}」の意味で用いられる`
        : `単独の重要語として「${firstMeaning}」の文脈でそのまま活用する`,
    });
  }

  return results.slice(0, 3);
}

function buildIdioms(word: WordItem, entries: ReturnType<typeof parseWordEntries>): WordIdiom[] {
  const staticEntry = LEAP_LEXICON_BY_ID[word.id];
  const idioms: WordIdiom[] = (staticEntry?.i || []).map(([phrase, meaning]) => ({
    phrase,
    meaning,
  }));

  if (idioms.length > 0) return idioms;

  const cleanWord = stripWordMarkup(word.word).replace(/[～〜]/g, '').trim();
  const firstMeaning = stripWordMarkup(entries[0]?.meaningText || word.meaning)
    .replace(/（[^）]*）/g, '')
    .split(/[，,、；;]/)[0]
    .trim()
    .slice(0, 22);

  // Extract inline collocations from entries first
  for (const e of entries) {
    if (e.exampleEn) {
      const exClean = stripWordMarkup(e.exampleEn).replace(/[①②③④⑤⑥⑦⑧⑨⑩]/g, '').trim();
      const jpClean = e.exampleJp ? stripWordMarkup(e.exampleJp).replace(/[①②③④⑤⑥⑦⑧⑨⑩]/g, '').trim() : firstMeaning;
      if (exClean && exClean.split(/\s+/).length <= 8) {
        idioms.push({ phrase: exClean, meaning: jpClean });
      }
    }
    if (idioms.length >= 2) break;
  }

  if (idioms.length > 0) return idioms;

  // Accurate syntactic collocation frames for Part 4 / +alpha words without CSV examples
  if (word.meaning.includes('[他]')) {
    idioms.push({
      phrase: `${cleanWord} + 目的語(O)`,
      meaning: `「Oを${firstMeaning}」— 前置詞を挟まず直接目的語を取る他動詞パターン`,
    });
    idioms.push({
      phrase: `be + ${cleanWord}ed / 過去分詞`,
      meaning: `受動態「〜される」（長文では過去分詞の後置修飾でも頻出）`,
    });
  } else if (word.meaning.includes('[自]')) {
    idioms.push({
      phrase: `${cleanWord} + 前置詞 + 名詞`,
      meaning: `「〜${firstMeaning}」— 自動詞のため対象を続ける際は前置詞とセットで使用`,
    });
  } else if (word.meaning.includes('[名]')) {
    idioms.push({
      phrase: `(the / a) ${cleanWord} of ~`,
      meaning: `「〜の${firstMeaning}」— of 以下で具体内容・対象を限定する頻出名詞句`,
    });
    if (word.meaning.includes('〈可算〉')) {
      idioms.push({
        phrase: `many / various ${cleanWord}s`,
        meaning: `複数形で一般的な「${firstMeaning}」を指す表現`,
      });
    }
  } else if (word.meaning.includes('[形]')) {
    idioms.push({
      phrase: `${cleanWord} + 名詞`,
      meaning: `「${firstMeaning}〜」— 後ろの名詞を直接修飾する限定用法`,
    });
    idioms.push({
      phrase: `be / become + ${cleanWord}`,
      meaning: `「〜である / 〜になる」— 主語や目的語の状態を説明する叙述用法`,
    });
  } else if (word.meaning.includes('[副]')) {
    idioms.push({
      phrase: `${cleanWord} + 動詞 / 形容詞`,
      meaning: `「${firstMeaning}（〜する / 〜な）」— 修飾語として強調・程度・様態を添える`,
    });
  } else {
    idioms.push({
      phrase: `${cleanWord} ...`,
      meaning: `重要表現「${firstMeaning}」— 前後の文脈・接続関係とセットで運用`,
    });
  }

  return idioms.slice(0, 3);
}

function buildContrasts(word: WordItem, entries: ReturnType<typeof parseWordEntries>): WordContrast[] {
  const lower = stripWordMarkup(word.word).toLowerCase().replace(/[～〜]/g, '').trim();
  const staticEntry = LEAP_LEXICON_BY_ID[word.id];
  const contrasts: WordContrast[] = [];
  const seen = new Set<string>();

  const add = (pair: string, note: string) => {
    const k = pair.toLowerCase();
    if (!pair || seen.has(k)) return;
    seen.add(k);
    contrasts.push({ pair, note });
  };

  if (staticEntry?.c) {
    for (const [pair, note] of staticEntry.c) add(pair, note);
  }
  if (EXTRA_CONTRASTS[lower]) {
    for (const [pair, note] of EXTRA_CONTRASTS[lower]) add(pair, note);
  }

  if (contrasts.length > 0) return contrasts.slice(0, 3);

  const cleanWord = stripWordMarkup(word.word).replace(/[～〜]/g, '').trim();
  const firstMeaning = stripWordMarkup(entries[0]?.meaningText || word.meaning)
    .replace(/（[^）]*）/g, '')
    .split(/[，,、；;]/)[0]
    .trim()
    .slice(0, 18);

  const synMatch = word.meaning.match(/（[≒=]([^）]+)）/);
  if (synMatch) {
    add(
      `${cleanWord} ≒ ${synMatch[1].trim()}`,
      `類義語との言い換え表現。長文の言い換え選択肢（パラフレーズ）で頻出する対比ペア。`
    );
  }

  if (word.meaning.includes('[他]') && word.meaning.includes('[自]')) {
    add(
      `[他] ${cleanWord} + O ⇔ [自] ${cleanWord} (+ 前置詞)`,
      `目的語を直後に取るか前置詞を伴うかで意味（「${firstMeaning}」など）が切り替わる点に注意。`
    );
  } else if (word.meaning.includes('[他]')) {
    add(
      `${cleanWord} + O（直接）⇔ ×前置詞の重複`,
      `他動詞のため目的語の前に余分な前置詞（about / to / with 等）を入れないのが文法問題の鉄則。`
    );
  } else if (word.meaning.includes('[自]')) {
    add(
      `${cleanWord} + 前置詞 ⇔ 他動詞との区別`,
      `自動詞のため「〜を」と訳しても直後に名詞を置けず、対応する前置詞を補う点がポイント。`
    );
  } else if (word.meaning.includes('〈不可算〉') && !word.meaning.includes('〈可算〉')) {
    add(
      `${cleanWord}（不可算）⇔ 可算名詞（a / -s 可）`,
      `集合的・抽象的な概念を表すため不定冠詞 a/an や複数形 -s を付けない点が誤文訂正で狙われます。`
    );
  } else if (entries.length >= 2) {
    const m1 = stripWordMarkup(entries[0].meaningText).split(/[，,、]/)[0].trim().slice(0, 14);
    const m2 = stripWordMarkup(entries[1].meaningText).split(/[，,、]/)[0].trim().slice(0, 14);
    add(
      `基本義「${m1}」 ⇔ 派生義「${m2}」`,
      `同じ「${cleanWord}」でも文脈や品詞タグ（${entries[0].posTag || ''} / ${entries[1].posTag || ''}）によって意味を訳し分ける多義語対比。`
    );
  } else {
    add(
      `${cleanWord}（${firstMeaning}）⇔ 文脈上の反意・対照語`,
      `長文読解では逆接（but / however / whereas）の前後に置かれる反対概念と対比させて意味を推測できます。`
    );
  }

  return contrasts.slice(0, 2);
}

function splitSyllableHint(rawWord: string): string {
  const clean = stripWordMarkup(rawWord).trim();
  if (!/^[a-zA-Z]{5,}$/.test(clean)) return clean;
  // Rough readable syllable-like split at VC/CV or V/CV boundaries for rhythm memory
  const parts = clean
    .replace(/([aeiouy])([^aeiouy]{2})([aeiouy])/gi, '$1$2-$3')
    .replace(/([aeiouy])([^aeiouy][aeiouy])/gi, '$1-$2')
    .split('-')
    .filter(Boolean);
  return parts.length >= 2 ? parts.join(' · ') : clean;
}

function shortMeaningText(raw: string): string {
  return stripWordMarkup(raw)
    .replace(/\[[^\]]*\]/g, '')
    .replace(/〈[^〉]*〉/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/^[①②③④⑤⑥⑦⑧⑨⑩\s]+/, '')
    .split(/[，,、；;\\]/)[0]
    .trim()
    .slice(0, 22);
}

function buildMemoryTip(
  word: WordItem,
  entries: ReturnType<typeof parseWordEntries>,
  cleanExample: string | null,
  affixes: WordAffixPart[]
): string {
  const custom = getCustomWordTip(word.word);
  if (custom?.tip) return custom.tip;

  const parts: string[] = [];
  const cleanHead = stripWordMarkup(word.word).trim();
  const firstMeaning = shortMeaningText(entries[0]?.meaningText || word.meaning);

  const realAffixes = affixes.filter(a => a.kind !== '語構造');
  if (realAffixes.length >= 2) {
    parts.push(`パーツ分解：${realAffixes.map(a => `${a.token}(${a.meaning})`).join(' ＋ ')} → 「${firstMeaning}」。`);
  } else if (realAffixes.length === 1) {
    const a = realAffixes[0];
    parts.push(`${a.kind}「${a.token}（${a.meaning}）」が手がかり。${cleanHead} は「${firstMeaning}」と関連づけて押さえよう。`);
  } else {
    const rhythm = splitSyllableHint(cleanHead);
    if (rhythm !== cleanHead) {
      parts.push(`音のかたまり「${rhythm}」と声に出しながら、「${firstMeaning}」の具体的な場面を1つ思い浮かべて結びつけよう。`);
    } else {
      parts.push(`「${cleanHead}」は「${firstMeaning}」を直結イメージにして、短文ごと口に出して定着させよう。`);
    }
  }

  if (entries.length >= 2) {
    const second = shortMeaningText(entries[1].meaningText);
    if (second && second !== firstMeaning) {
      parts.push(`意味の広がり：①「${firstMeaning}」→ ②「${second}」。`);
    }
  } else if (cleanExample) {
    const snippet = cleanExample.split(/[.?!]/)[0].trim().slice(0, 44);
    parts.push(`塊フレーズ：「${snippet}」を丸ごと記憶。`);
  }

  return parts.join(' ');
}

function buildGrammarNote(
  word: WordItem,
  entries: ReturnType<typeof parseWordEntries>,
  cleanExample: string | null,
  derivatives: WordDerivative[]
): string {
  const custom = getCustomWordTip(word.word);
  if (custom?.grammar) return custom.grammar;

  const cleanHead = stripWordMarkup(word.word).trim();
  const firstMeaning = shortMeaningText(entries[0]?.meaningText || word.meaning);
  const raw = `${word.meaning} ${word.example || ''}`;
  const notes: string[] = [];

  const errMatch = raw.match(/\[×([^\]]+)\]/);
  if (errMatch) {
    notes.push(`誤用注意：×「${errMatch[1].trim()}」は避けましょう。`);
  }

  const prepMatch = word.meaning.match(/（((?:with|to|for|from|on|in|of|at|about|against|into|between|over|by|upon)[^）]*)）/);
  if (prepMatch) {
    notes.push(`「${cleanHead}」は「${prepMatch[1].trim()}」と組む語法が定番。`);
  } else if (raw.includes('[他]') && raw.includes('[自]')) {
    notes.push(`「${cleanHead}」は他・自の両用。直後に目的語が来るかで「${firstMeaning}」等の意味が切り替わります。`);
  } else if (raw.includes('[他]')) {
    notes.push(
      cleanExample
        ? `「${cleanHead}」は他動詞。前置詞なしで目的語を続けます（例：${cleanExample.split(/[.?!]/)[0].trim().slice(0, 38)}）。`
        : `「${cleanHead}」は他動詞。「${firstMeaning}」の対象を前置詞なしで直接後ろに置きます。`
    );
  } else if (raw.includes('[自]')) {
    notes.push(
      cleanExample
        ? `「${cleanHead}」は自動詞。例文「${cleanExample.split(/[.?!]/)[0].trim().slice(0, 38)}」の後ろの前置詞ごと暗記。`
        : `「${cleanHead}」は自動詞のため「${firstMeaning}」の対象を続けるときは対応する前置詞を挟みます。`
    );
  }

  if (raw.includes('〈不可算〉')) {
    notes.push(`「${cleanHead}」は不可算名詞（a や複数 -s 不可）。`);
  } else if (raw.includes('〈可算〉')) {
    notes.push(`「${cleanHead}」は可算名詞（単数は a/the、複数は -s）。`);
  }

  if (word.meaning.includes('thatSV') || word.meaning.includes('that SV')) {
    notes.push(`「${cleanHead} that S+V」の節を取る重要構文。`);
  }
  if (word.meaning.includes('todo') || word.meaning.includes('to do')) {
    notes.push(`後ろに to不定詞を従えるパターンが頻出。`);
  }

  const synMatch = raw.match(/（[≒=]([^）]+)）/);
  if (synMatch) {
    notes.push(`言い換え候補：${synMatch[1].trim()}。`);
  }

  if (notes.length === 0) {
    if (cleanExample) {
      const snippet = cleanExample.split(/[.?!]/)[0].trim().slice(0, 42);
      notes.push(`「${cleanHead}（${firstMeaning}）」は例文「${snippet}」の語順・品詞の働きごと押さえよう。`);
    } else if (derivatives.length > 0) {
      notes.push(`派生語「${derivatives[0].word}（${derivatives[0].pos}）」と品詞・語尾の違いを並べると使い方が明確になります。`);
    } else {
      const posLabel = word.meaning.match(/\[(名|他|自|動|形|副|前|接)\]/)?.[1];
      notes.push(`「${cleanHead}」${posLabel ? `（${posLabel}）` : ''}は「${firstMeaning}」の働きを文中の位置（主語・動詞・修飾）で確認しよう。`);
    }
  }

  return notes.slice(0, 2).join(' ');
}

function buildExamTip(
  word: WordItem,
  entries: ReturnType<typeof parseWordEntries>,
  contrasts: WordContrast[],
  derivatives: WordDerivative[],
  cleanExample: string | null
): string {
  const custom = getCustomWordTip(word.word);
  if (custom?.point) return custom.point;

  const cleanHead = stripWordMarkup(word.word).trim();
  const lower = cleanHead.toLowerCase().replace(/[^a-z ]/g, '').trim();
  const firstMeaning = shortMeaningText(entries[0]?.meaningText || word.meaning);
  const pairLabel = EXTRA_CONTRASTS[lower]?.[0]?.[0] || contrasts[0]?.pair;
  if (EXTRA_CONTRASTS[lower] && pairLabel) {
    return `頻出の識別トラップ：「${pairLabel}」。4択・空所問題で即答できるよう意味・語法の差を言い切ろう。`;
  }

  const errMatch = `${word.meaning} ${word.example || ''}`.match(/\[×([^\]]+)\]/);
  if (errMatch) {
    return `正誤問題のポイント：×「${errMatch[1].trim()}」の誤答パターンを引っかけてくるため要注意！`;
  }

  if (entries.length >= 2) {
    const alt = shortMeaningText(entries[1].meaningText);
    if (alt && alt !== firstMeaning) {
      const alt2 = entries[2] ? shortMeaningText(entries[2].meaningText) : '';
      return `長文では第1義「${firstMeaning}」だけでなく、第2義「${alt}」${alt2 ? `／第3義「${alt2}」` : ''}で問われることが多い多義語！文脈で訳を切り替えよう。`;
    }
  }

  if (word.meaning.includes('〈不可算〉') && !word.meaning.includes('〈可算〉')) {
    return `「${cleanHead}」は不可算なので a ${cleanHead} や ${cleanHead}s の形はNG。much / some / a piece of との相性をチェック。`;
  }

  const prepMatch = word.meaning.match(/（((?:with|to|for|from|on|in|of|at|about|against|into)[^）]*)）/);
  if (prepMatch) {
    return `空所補充・整序で「${cleanHead}」の相方（${prepMatch[1].trim()}）の抜けや前置詞入れ替えが狙われます。`;
  }

  if (word.meaning.includes('[他]') && !word.meaning.includes('[自]')) {
    return `「${cleanHead}（${firstMeaning}）」は他動詞。日本語訳につられて余計な前置詞（about / to / with 等）を足さないのが鉄則。`;
  }
  if (word.meaning.includes('[自]') && !word.meaning.includes('[他]')) {
    return `「${cleanHead}（${firstMeaning}）」は自動詞。直後に名詞が続くときは決まった前置詞が必要で、原則受動態にできません。`;
  }

  if (derivatives.length > 0) {
    const d = derivatives[0];
    return `品詞問題のヒント：「${cleanHead}（${firstMeaning}）」と派生語「${d.word}（${d.pos}：${shortMeaningText(d.meaning)}）」の使い分けを確認しよう。`;
  }

  if (cleanExample) {
    const snippet = cleanExample.split(/[.?!]/)[0].trim().slice(0, 40);
    return `実戦での目印：「${snippet}」のようなコロケーションで覚えておくと、長文・リスニングで「${firstMeaning}」が瞬時に浮かびます。`;
  }

  return `言い換え・和訳では「${cleanHead}」を「${firstMeaning}」の自然な日本語・同義語に瞬時に変換できるよう反復しよう。`;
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

  const affixes = analyzeAffixes(word);
  const derivatives = buildDerivatives(word, entries, affixes);
  const idioms = buildIdioms(word, entries);
  const contrasts = buildContrasts(word, entries);

  const result: WordInsights = {
    topic: detectTopic(word),
    levelLabel,
    memoryTip: buildMemoryTip(word, entries, keyCollocation, affixes),
    grammarNote: buildGrammarNote(word, entries, keyCollocation, derivatives),
    examTip: buildExamTip(word, entries, contrasts, derivatives, keyCollocation),
    keyCollocation,
    derivatives,
    idioms,
    contrasts,
    affixes,
  };

  cache.set(key, result);
  return result;
}

function stripCoreStem(lowerWord: string): string {
  let s = lowerWord.replace(/[^a-z]/g, '');
  if (s.length < 5) return s;
  for (const p of PREFIXES) {
    if (s.startsWith(p.prefix) && s.length - p.prefix.length >= 4) {
      s = s.slice(p.prefix.length);
      break;
    }
  }
  for (const suf of SUFFIXES) {
    if (s.endsWith(suf.suffix) && s.length - suf.suffix.length >= 3) {
      s = s.slice(0, -suf.suffix.length);
      break;
    }
  }
  return s;
}

function extractJapaneseKeywords(meaning: string): string[] {
  const plain = stripWordMarkup(meaning)
    .replace(/\[[^\]]+\]/g, ' ')
    .replace(/〈[^〉]+〉/g, ' ')
    .replace(/（[^）]*）/g, ' ')
    .replace(/[①②③④⑤⑥⑦⑧⑨⑩]/g, ' ');
  const matches = plain.match(/[\u4E00-\u9FFF]{2,}/g) || [];
  return Array.from(new Set(matches));
}

export function findRelatedWordsInDeck(
  target: WordItem,
  allWords: WordItem[],
  limit = 6
): WordRelatedItem[] {
  if (!target || allWords.length === 0) return [];

  const targetPlain = stripWordMarkup(target.word).toLowerCase().replace(/[^a-z ]/g, '').trim();
  if (!targetPlain) return [];

  const targetAffixes = analyzeAffixes(target);
  const targetRoots = targetAffixes
    .filter(a => a.kind === '語根')
    .map(a => a.token.replace(/-/g, '').toLowerCase())
    .filter(r => r.length >= 3);
  const targetStem = !targetPlain.includes(' ') ? stripCoreStem(targetPlain) : '';
  const targetPrefixKey = !targetPlain.includes(' ') && targetPlain.length >= 6 ? targetPlain.slice(0, 5) : '';
  const targetJpKeys = extractJapaneseKeywords(target.meaning);
  const targetPos = target.meaning.match(/\[(名|他|自|動|形|副|前|接)\]/)?.[1] || '';

  const staticEntry = LEAP_LEXICON_BY_ID[target.id];
  const explicitDerivativeTokens = new Set<string>();
  if (staticEntry?.d) {
    for (const [dw] of staticEntry.d) {
      for (const tok of dw.toLowerCase().split(/[^a-z]+/)) {
        if (tok.length >= 3 && tok !== targetPlain) explicitDerivativeTokens.add(tok);
      }
    }
  }
  const explicitContrastTokens = new Set<string>();
  if (staticEntry?.c) {
    for (const [pair] of staticEntry.c) {
      for (const tok of pair.toLowerCase().split(/[^a-z]+/)) {
        if (tok.length >= 3 && tok !== targetPlain && tok !== 'vs') explicitContrastTokens.add(tok);
      }
    }
  }
  if (EXTRA_CONTRASTS[targetPlain]) {
    for (const [pair] of EXTRA_CONTRASTS[targetPlain]) {
      for (const tok of pair.toLowerCase().split(/[^a-z]+/)) {
        if (tok.length >= 3 && tok !== targetPlain && tok !== 'vs') explicitContrastTokens.add(tok);
      }
    }
  }
  const synTokens = new Set<string>();
  const synMatches = target.meaning.match(/（[≒=]([^）]+)）/g) || [];
  for (const sm of synMatches) {
    for (const tok of sm.toLowerCase().split(/[^a-z]+/)) {
      if (tok.length >= 3 && tok !== targetPlain) synTokens.add(tok);
    }
  }

  const scored: Array<{ score: number; item: WordItem; relation: string }> = [];

  for (const cand of allWords) {
    if (cand.id === target.id) continue;
    const candPlain = stripWordMarkup(cand.word).toLowerCase().replace(/[^a-z ]/g, '').trim();
    if (!candPlain) continue;

    let bestScore = 0;
    let relation = '';

    if (explicitContrastTokens.has(candPlain)) {
      bestScore = 105;
      relation = '混同注意・対比';
    } else if (explicitDerivativeTokens.has(candPlain)) {
      bestScore = 100;
      relation = '派生語';
    } else if (synTokens.has(candPlain)) {
      bestScore = 95;
      relation = '類義・言い換え';
    } else {
      // Shared root check
      if (targetRoots.length > 0 && !candPlain.includes(' ')) {
        const matchedRoot = targetRoots.find(r => r.length >= 4 && candPlain.includes(r));
        if (matchedRoot) {
          bestScore = 82;
          relation = `同語根 (-${matchedRoot}-)`;
        }
      }

      // Shared morphological stem
      if (bestScore === 0 && targetStem.length >= 4 && !candPlain.includes(' ')) {
        const candStem = stripCoreStem(candPlain);
        if (candStem === targetStem) {
          bestScore = 78;
          relation = '同じ語族・派生';
        } else if (targetPrefixKey && candPlain.startsWith(targetPrefixKey)) {
          bestScore = 72;
          relation = '関連つづり';
        }
      }

      // Shared Japanese core keyword
      if (bestScore === 0 && targetJpKeys.length > 0) {
        const candJpKeys = extractJapaneseKeywords(cand.meaning);
        const sharedKey = targetJpKeys.find(k => candJpKeys.includes(k));
        if (sharedKey) {
          const candPos = cand.meaning.match(/\[(名|他|自|動|形|副|前|接)\]/)?.[1] || '';
          const bonus = candPos && candPos === targetPos ? 8 : 0;
          bestScore = 58 + bonus;
          relation = `意味関連（${sharedKey}）`;
        }
      }
    }

    if (bestScore >= 58) {
      scored.push({ score: bestScore, item: cand, relation });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.id - b.item.id);
  return scored.slice(0, limit).map(({ item, relation }) => ({
    id: item.id,
    word: stripWordMarkup(item.word),
    meaning: stripWordMarkup(item.meaning).replace(/\s+/g, ' ').trim(),
    relation,
  }));
}

const GRAMMAR_WORD_STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should',
  'can', 'could', 'may', 'might', 'must', 'to', 'of', 'in', 'on', 'at', 'for',
  'with', 'by', 'from', 'as', 'into', 'about', 'that', 'this', 'these', 'those',
  'it', 'its', 'i', 'you', 'he', 'she', 'we', 'they', 'my', 'your', 'his', 'her',
  'our', 'their', 'me', 'him', 'us', 'them', 'and', 'or', 'but', 'so', 'if',
  'when', 'not', 'no', 'there', 'here', 'very', 'more', 'most', 'just', 'only',
  'all', 'one', 'two', 'three', 'what', 'who', 'which', 'where', 'why', 'how',
  'yes', 'too', 'much', 'many', 'some', 'any', 'than', 'up', 'out', 'off',
]);

let cachedWordMapSource: WordItem[] | null = null;
let cachedWordMap: Map<string, WordItem> | null = null;

function getWordLookupMap(allWords: WordItem[]): Map<string, WordItem> {
  if (cachedWordMapSource === allWords && cachedWordMap) {
    return cachedWordMap;
  }
  const map = new Map<string, WordItem>();
  for (const w of allWords) {
    const key = stripWordMarkup(w.word).toLowerCase().trim();
    if (key && !key.includes(' ') && !map.has(key)) {
      map.set(key, w);
    }
  }
  cachedWordMapSource = allWords;
  cachedWordMap = map;
  return map;
}

function resolveWordLookup(token: string, lookup: Map<string, WordItem>): WordItem | null {
  const candidates: string[] = [token];
  if (token.endsWith('ies') && token.length > 4) candidates.push(`${token.slice(0, -3)}y`);
  if (token.endsWith('ied') && token.length > 4) candidates.push(`${token.slice(0, -3)}y`);
  if (token.endsWith('es') && token.length > 3) candidates.push(token.slice(0, -2));
  if (token.endsWith('s') && token.length > 3) candidates.push(token.slice(0, -1));
  if (token.endsWith('ed') && token.length > 3) {
    candidates.push(token.slice(0, -2), `${token.slice(0, -2)}e`);
  }
  if (token.endsWith('ing') && token.length > 4) {
    const base = token.slice(0, -3);
    candidates.push(base, `${base}e`);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      candidates.push(base.slice(0, -1));
    }
  }
  if (token.endsWith('ly') && token.length > 4) candidates.push(token.slice(0, -2));

  for (const c of candidates) {
    const found = lookup.get(c);
    if (found) return found;
  }
  return null;
}

export function extractWordsFromSentence(
  rawSentence: string,
  allWords: WordItem[],
  limit = 8
): WordItem[] {
  if (!rawSentence || allWords.length === 0) return [];
  const lookup = getWordLookupMap(allWords);
  const clean = stripWordMarkup(rawSentence.replace(/\\/g, ' '));
  const tokens = clean.toLowerCase().match(/[a-z]{3,}/g) || [];
  const boldLower = new Set(
    Array.from(rawSentence.matchAll(/\*\*([^*]+)\*\*/g))
      .flatMap(m => m[1].toLowerCase().match(/[a-z]{3,}/g) || [])
  );

  const found: Array<{ word: WordItem; priority: number }> = [];
  const seenIds = new Set<number>();

  for (const tok of tokens) {
    if (GRAMMAR_WORD_STOPWORDS.has(tok)) continue;
    const matched = resolveWordLookup(tok, lookup);
    if (!matched || seenIds.has(matched.id)) continue;
    seenIds.add(matched.id);
    const isBoldMatch = boldLower.has(tok) ? 10 : 0;
    found.push({ word: matched, priority: isBoldMatch + Math.min(matched.id / 500, 5) });
  }

  found.sort((a, b) => b.priority - a.priority);
  return found.slice(0, limit).map(f => f.word);
}

