import { GrammarSentenceItem } from '../types';
import { splitByBackslash, stripWordMarkup } from './wordFormat';

export type GrammarTopicId =
  | 'ch01_sentence_types'
  | 'ch02_sentence_structure'
  | 'ch03_tenses_basic'
  | 'ch04_perfect'
  | 'ch05_modals'
  | 'ch06_passive'
  | 'ch07_infinitives'
  | 'ch08_gerunds'
  | 'ch09_participles'
  | 'ch10_relatives'
  | 'ch11_comparison'
  | 'ch12_subjunctive'
  | 'ch13_tense_speech'
  | 'ch14_negation'
  | 'ch15_emphasis_inversion'
  | 'ch16_inanimate_nominal'
  | 'ch17_conjunctions'
  | 'ch18_prepositions'
  | 'ch19_interrogatives'
  | 'ch20_nouns'
  | 'ch21_articles'
  | 'ch22_pronouns'
  | 'ch23_adjectives'
  | 'ch24_adverbs';

export type GrammarPatternId =
  | 'bold_marked'
  | 'dialogue'
  | 'rewrite'
  | 'paired_slash'
  | 'to_infinitive'
  | 'ing_form'
  | 'passive_voice'
  | 'perfect_form'
  | 'relative_clause'
  | 'comparison_pattern'
  | 'subjunctive_if'
  | 'negative_pattern';

export interface GrammarTopicMeta {
  id: GrammarTopicId;
  chapterNumber: number;
  label: string;
  shortLabel: string;
  start: number;
  end: number;
  rangeText: string;
}

export const GRAMMAR_TOPICS: GrammarTopicMeta[] = [
  { id: 'ch01_sentence_types', chapterNumber: 1, label: '第1章 文の種類', shortLabel: '1章 文の種類', start: 1, end: 20, rangeText: '1〜20' },
  { id: 'ch02_sentence_structure', chapterNumber: 2, label: '第2章 文の構造', shortLabel: '2章 文の構造', start: 21, end: 42, rangeText: '21〜42' },
  { id: 'ch03_tenses_basic', chapterNumber: 3, label: '第3章 時制(1)―現在・過去・未来', shortLabel: '3章 時制(1)', start: 43, end: 63, rangeText: '43〜63' },
  { id: 'ch04_perfect', chapterNumber: 4, label: '第4章 時制(2)―完了形', shortLabel: '4章 時制(2)完了形', start: 64, end: 77, rangeText: '64〜77' },
  { id: 'ch05_modals', chapterNumber: 5, label: '第5章 助動詞', shortLabel: '5章 助動詞', start: 78, end: 119, rangeText: '78〜119' },
  { id: 'ch06_passive', chapterNumber: 6, label: '第6章 動詞の態', shortLabel: '6章 動詞の態', start: 120, end: 137, rangeText: '120〜137' },
  { id: 'ch07_infinitives', chapterNumber: 7, label: '第7章 不定詞', shortLabel: '7章 不定詞', start: 138, end: 180, rangeText: '138〜180' },
  { id: 'ch08_gerunds', chapterNumber: 8, label: '第8章 動名詞', shortLabel: '8章 動名詞', start: 181, end: 208, rangeText: '181〜208' },
  { id: 'ch09_participles', chapterNumber: 9, label: '第9章 分詞', shortLabel: '9章 分詞', start: 209, end: 233, rangeText: '209〜233' },
  { id: 'ch10_relatives', chapterNumber: 10, label: '第10章 関係詞', shortLabel: '10章 関係詞', start: 234, end: 275, rangeText: '234〜275' },
  { id: 'ch11_comparison', chapterNumber: 11, label: '第11章 比較', shortLabel: '11章 比較', start: 276, end: 317, rangeText: '276〜317' },
  { id: 'ch12_subjunctive', chapterNumber: 12, label: '第12章 仮定法', shortLabel: '12章 仮定法', start: 318, end: 334, rangeText: '318〜334' },
  { id: 'ch13_tense_speech', chapterNumber: 13, label: '第13章 時制の一致と話法', shortLabel: '13章 時制一致・話法', start: 335, end: 343, rangeText: '335〜343' },
  { id: 'ch14_negation', chapterNumber: 14, label: '第14章 否定', shortLabel: '14章 否定', start: 344, end: 361, rangeText: '344〜361' },
  { id: 'ch15_emphasis_inversion', chapterNumber: 15, label: '第15章 強調・倒置・省略・挿入・同格', shortLabel: '15章 強調・倒置等', start: 362, end: 381, rangeText: '362〜381' },
  { id: 'ch16_inanimate_nominal', chapterNumber: 16, label: '第16章 無生物主語・名詞を中心とした表現（名詞構文）', shortLabel: '16章 無生物主語・名詞構文', start: 382, end: 391, rangeText: '382〜391' },
  { id: 'ch17_conjunctions', chapterNumber: 17, label: '第17章 接続詞', shortLabel: '17章 接続詞', start: 392, end: 432, rangeText: '392〜432' },
  { id: 'ch18_prepositions', chapterNumber: 18, label: '第18章 前置詞', shortLabel: '18章 前置詞', start: 433, end: 467, rangeText: '433〜467' },
  { id: 'ch19_interrogatives', chapterNumber: 19, label: '第19章 疑問詞', shortLabel: '19章 疑問詞', start: 468, end: 486, rangeText: '468〜486' },
  { id: 'ch20_nouns', chapterNumber: 20, label: '第20章 名詞', shortLabel: '20章 名詞', start: 487, end: 497, rangeText: '487〜497' },
  { id: 'ch21_articles', chapterNumber: 21, label: '第21章 冠詞', shortLabel: '21章 冠詞', start: 498, end: 513, rangeText: '498〜513' },
  { id: 'ch22_pronouns', chapterNumber: 22, label: '第22章 代名詞', shortLabel: '22章 代名詞', start: 514, end: 545, rangeText: '514〜545' },
  { id: 'ch23_adjectives', chapterNumber: 23, label: '第23章 形容詞', shortLabel: '23章 形容詞', start: 546, end: 560, rangeText: '546〜560' },
  { id: 'ch24_adverbs', chapterNumber: 24, label: '第24章 副詞', shortLabel: '24章 副詞', start: 561, end: 572, rangeText: '561〜572' },
];

export const GRAMMAR_PATTERNS: Array<{ id: GrammarPatternId; label: string }> = [
  { id: 'to_infinitive', label: 'to 不定詞' },
  { id: 'ing_form', label: '-ing 形 (動名詞・分詞・進行)' },
  { id: 'passive_voice', label: '受動態 (be + 過去分詞)' },
  { id: 'perfect_form', label: '完了形 (have / had)' },
  { id: 'relative_clause', label: '関係詞 (who / which / that 等)' },
  { id: 'comparison_pattern', label: '比較 (as / -er / more / most)' },
  { id: 'subjunctive_if', label: '仮定法・条件 (if / wish)' },
  { id: 'negative_pattern', label: '否定語・否定文' },
  { id: 'dialogue', label: '対話・Q&A' },
  { id: 'rewrite', label: '書き換え (→ / =)' },
  { id: 'paired_slash', label: 'ペア表現 (\\区切り)' },
  { id: 'bold_marked', label: '**太字**マーク付き' },
];

const TOPIC_MAP = new Map<GrammarTopicId, GrammarTopicMeta>(
  GRAMMAR_TOPICS.map(t => [t.id, t])
);

const USER_GRAMMAR_NOTES_KEY = 'leapest_user_grammar_notes_v1';

export function getUserGrammarNotes(): Record<number, string> {
  try {
    const raw = localStorage.getItem(USER_GRAMMAR_NOTES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

export function saveUserGrammarNote(id: number, note: string): Record<number, string> {
  const map = getUserGrammarNotes();
  const trimmed = note.trim();
  if (trimmed) {
    map[id] = trimmed;
  } else {
    delete map[id];
  }
  try {
    localStorage.setItem(USER_GRAMMAR_NOTES_KEY, JSON.stringify(map));
  } catch {}
  return map;
}

export function classifyGrammarTopic(item: GrammarSentenceItem): GrammarTopicMeta {
  const id = item.id;
  for (const topic of GRAMMAR_TOPICS) {
    if (id >= topic.start && id <= topic.end) {
      return topic;
    }
  }

  // Fallback heuristic for any rows appended beyond 572 in Google Sheets
  const plain = stripWordMarkup(item.exampleEn).toLowerCase();
  let topicId: GrammarTopicId = 'ch17_conjunctions';
  if (/\b(if|wish|as if|had i|were)\b/.test(plain) && /\b(would|could|might)\b/.test(plain)) {
    topicId = 'ch12_subjunctive';
  } else if (/\b(who|whom|whose|which|where|when|whoever|whatever|whichever)\b/.test(plain) && !plain.endsWith('?')) {
    topicId = 'ch10_relatives';
  } else if (/\b(have|has|had)\s+[a-z]+(ed|en)\b/.test(plain)) {
    topicId = 'ch04_perfect';
  } else if (/\b(am|is|are|was|were|be|been)\s+[a-z]+(ed|en|t)\b/.test(plain)) {
    topicId = 'ch06_passive';
  } else if (/\bto\s+[a-z]+\b/.test(plain)) {
    topicId = 'ch07_infinitives';
  } else if (/\b[a-z]{3,}ing\b/.test(plain)) {
    topicId = 'ch08_gerunds';
  } else if (/\b(than|as\s+\w+\s+as|most\s+\w+|\w+est)\b/.test(plain)) {
    topicId = 'ch11_comparison';
  }

  return TOPIC_MAP.get(topicId)!;
}

export function detectGrammarPatterns(item: GrammarSentenceItem): Set<GrammarPatternId> {
  const patterns = new Set<GrammarPatternId>();
  const rawEn = item.exampleEn;
  const plainEn = stripWordMarkup(rawEn);
  const lower = plainEn.toLowerCase();
  const topic = classifyGrammarTopic(item);

  if (rawEn.includes('**') || item.meaningJp.includes('**')) patterns.add('bold_marked');
  if (rawEn.includes('\\')) patterns.add('paired_slash');
  if (rawEn.includes('―')) patterns.add('dialogue');
  if (rawEn.includes('→') || rawEn.includes('(=') || rawEn.includes(' = ')) patterns.add('rewrite');

  if (
    topic.id === 'ch07_infinitives' ||
    /\bto\s+(be|have|do|get|make|go|come|take|see|find|read|write|study|learn|work|buy|win|hear|solve|visit|push|sit|call|help|live|say|tell|ask|know|wait)\b/.test(lower) ||
    /\bin order to\b|\bso as to\b|\benough\b.*\bto\b|\btoo\b.*\bto\b/.test(lower)
  ) {
    patterns.add('to_infinitive');
  }

  if (
    topic.id === 'ch08_gerunds' ||
    topic.id === 'ch09_participles' ||
    /\b[a-z]{2,}ing\b/.test(lower)
  ) {
    patterns.add('ing_form');
  }

  if (
    topic.id === 'ch06_passive' ||
    /\b(is|are|am|was|were|be|been|being)\s+(widely\s+|usually\s+|well\s+|severely\s+)?(painted|spoken|killed|invited|found|given|said|covered|surprised|known|told|asked|rescued|scolded|built|made|written|born|used|published|held|updated)\b/.test(lower)
  ) {
    patterns.add('passive_voice');
  }

  if (
    topic.id === 'ch04_perfect' ||
    /\b(have|has|had|'ve|'d)\s+(just\s+|already\s+|never\s+|ever\s+|not\s+|been\s+)?[a-z]+(ed|en|t)\b/.test(lower) ||
    /\b(have|has|had)\s+(had|seen|lost|visited|lived|been|finished|known|bought|read)\b/.test(lower)
  ) {
    patterns.add('perfect_form');
  }

  if (
    topic.id === 'ch10_relatives' ||
    /\b(who|whom|whose|which|whoever|whichever|whatever|wherever|whenever|however)\b/.test(lower)
  ) {
    patterns.add('relative_clause');
  }

  if (
    topic.id === 'ch11_comparison' ||
    /\b(as\s+[a-z]+\s+as|than|the\s+most|the\s+[a-z]+est|no\s+more|no\s+less)\b/.test(lower)
  ) {
    patterns.add('comparison_pattern');
  }

  if (
    topic.id === 'ch12_subjunctive' ||
    /\bif\b|\bwish\b|\bas if\b/.test(lower)
  ) {
    patterns.add('subjunctive_if');
  }

  if (
    topic.id === 'ch14_negation' ||
    /\b(not|n't|never|no|none|nothing|neither|nor|hardly|scarcely|rarely|seldom|without)\b/.test(lower)
  ) {
    patterns.add('negative_pattern');
  }

  return patterns;
}

export interface GrammarVariationPair {
  en: string;
  jp: string;
  tag: string;
}

export interface GrammarInsightDetail {
  topic: GrammarTopicMeta;
  patterns: GrammarPatternId[];
  patternFormula: string;
  explanation: string;
  memoryAnchor: string;
  examTrap: string;
  keyPoints: string[];
  focusTokens: string[];
  variations: GrammarVariationPair[];
}

function extractFocusTokens(item: GrammarSentenceItem): string[] {
  const matches: string[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(item.exampleEn)) !== null) {
    const val = m[1].trim();
    if (val && !matches.includes(val)) matches.push(val);
  }
  return matches;
}

function buildPatternAndExplanation(
  item: GrammarSentenceItem,
  topic: GrammarTopicMeta
): { formula: string; explanation: string; keyPoints: string[] } {
  const plain = stripWordMarkup(item.exampleEn);
  const lower = plain.toLowerCase();

  // Priority: if spreadsheet provides `syntax` / `note`, incorporate them first
  if (topic.id === 'ch01_sentence_types') {
    if (lower.includes("isn't it") || lower.includes('does he') || lower.includes("aren't they")) {
      return {
        formula: '肯定文, 否定の付加疑問？ / 否定文, 肯定の付加疑問？',
        explanation:
          '文末に短い疑問文（付加疑問）を添えて「〜ですよね」「〜ではないですよね」と確認や同意を求めます。答え方の Yes / No は「後ろの内容が肯定なら Yes、否定なら No」で決まります。',
        keyPoints: [
          '前の文が肯定なら「否定短縮形 + 主語」、否定なら「肯定 + 主語」をつける',
          '「いいえ〜です」と日本語で訳す否定疑問文・付加疑問も、英語の答えは事実が肯定なら Yes',
        ],
      };
    }
    if (plain.startsWith('How ') && plain.endsWith('!')) {
      return {
        formula: 'How + 形容詞 / 副詞 + (S + V)!',
        explanation: '「なんと〜なのだろう！」と感情を強調する感嘆文です。形容詞・副詞を強調するときは How、名詞句を強調するときは What を使います。',
        keyPoints: ['後ろに続くのが形容詞・副詞だけなら How、a/an + 形容詞 + 名詞なら What'],
      };
    }
    if (plain.startsWith('What ') && plain.endsWith('!')) {
      return {
        formula: 'What + (a/an) + 形容詞 + 名詞 + (S + V)!',
        explanation: '名詞のかたまりを強調する感嘆文です。可算単数名詞のときは冠詞 a / an を忘れないようにしましょう。',
        keyPoints: ['不可算名詞や複数名詞のときは a / an を付けない（例: What nice weather!）'],
      };
    }
    if (lower.startsWith("let's") || lower.startsWith("don't") || (/^[A-Z][a-z]+\s/.test(plain) && !plain.includes('?') && item.id >= 14 && item.id <= 18)) {
      return {
        formula: '動詞の原形〜 / Don’t + 動詞の原形〜 / Let’s + 動詞の原形〜',
        explanation: '動詞の原形で始める命令文・禁止文（Don’t + 原形）・勧誘（Let’s + 原形）です。be動詞の禁止は Don’t be 〜 の形になります。',
        keyPoints: ['be動詞でも命令・禁止は Don’t be 〜 と do を使う', 'Let’s ~. への返答は Sure. / Sounds good. / Sorry, I can’t.'],
      };
    }
    return {
      formula: 'be動詞 / 一般動詞の肯定文・否定文・疑問文',
      explanation:
        '英語の基本となる文の種類です。be動詞（am/is/are/was/were）は直後に not を置き疑問文では主語の前に出しますが、一般動詞は do / does / did を使って否定・疑問を作ります。',
      keyPoints: [
        '主語が3人称単数現在のときは does / doesn’t（動詞は原形に戻す）',
        '否定疑問文（Didn’t you ~?）への Yes / No は「日本語訳」ではなく「事実が肯定なら Yes・否定なら No」',
      ],
    };
  }

  if (topic.id === 'ch02_sentence_structure') {
    return {
      formula: '第1〜第5文型 (SV / SVC / SVO / SVOO / SVOC) · 自動詞と他動詞',
      explanation:
        '動詞の後ろに何を置くかで文の構造が決まります。SVC は「S = C」、SVOO は「人に物を〜する」、SVOC は「O = C（または O が C する）」という関係が成り立ちます。',
      keyPoints: [
        '自動詞（wait/listen/smile/arrive 等）と他動詞（discuss/explain/enter 等）の使い分けに注意',
        'find / make / keep / call + O + C では O と C に「〜が…だ」の関係が成立する',
      ],
    };
  }

  if (topic.id === 'ch03_tenses_basic') {
    return {
      formula: '現在形 / 過去形 / 未来表現 (will / be going to) / 進行形 (be + V-ing)',
      explanation:
        '出来事が「いつ」「どのような状態（習慣・進行中・予定）」にあるかを動詞の形で表します。時や条件を表す副詞節（when / if など）の中では、未来のことでも現在形を使う点が最重要ルールです。',
      keyPoints: [
        '習慣・不変の真理は現在形、確定した近い予定は現在進行形や現在形でも表せる',
        '「If it rains tomorrow, ...」のように時・条件の副詞節中では will を使わない',
      ],
    };
  }

  if (topic.id === 'ch04_perfect') {
    return {
      formula: 'have / had / will have + 過去分詞 (完了・結果・経験・継続)',
      explanation:
        'ある基準時（現在・過去・未来）まで動作や状態がつながっていることを表します。just / already / yet（完了）、ever / never / ~ times（経験）、since / for（継続）などの目印とセットで押さえましょう。',
      keyPoints: [
        '現在完了（have + p.p.）は「yesterday / ago」など過去の明確な一点を表す語とは一緒に使えない',
        '現在完了進行形（have been V-ing）は動作の継続を強調する',
      ],
    };
  }

  if (topic.id === 'ch05_modals') {
    return {
      formula: '助動詞 + 動詞の原形 / 助動詞 + have + 過去分詞 (過去への推量・後悔)',
      explanation:
        '話し手の推量（〜に違いない / 〜かもしれない）、能力、許可、義務・忠告を表します。「助動詞 + have + 過去分詞」になると、過去の出来事に対する推量や後悔（〜すべきだったのに）を表します。',
      keyPoints: [
        'must not（〜してはいけない）と don’t have to（〜する必要はない）の意味の違い',
        'should have p.p.（〜すべきだったのにしなかった）／ cannot have p.p.（〜だったはずがない）',
      ],
    };
  }

  if (topic.id === 'ch06_passive') {
    return {
      formula: 'be動詞 + 過去分詞 (+ by 動作主)',
      explanation:
        '「〜される」という受け身（態）を表します。能動態の目的語が主語になります。SVOO（第4文型）の文は、人も物も主語にして2通りの受動態が作れます。',
      keyPoints: [
        '「by」以外の前置詞を使う受動態（be covered with / be surprised at / be known to 等）に注意',
        '群動詞（speak to / look after 等）を受動態にするときは前置詞を落とさない',
      ],
    };
  }

  if (topic.id === 'ch07_infinitives') {
    return {
      formula: 'to + 動詞の原形 (名詞的・形容詞的・副詞的用法 / SVO + to不定詞)',
      explanation:
        '「〜すること（名詞）」「〜するための（形容詞）」「〜するために／〜して（副詞）」と幅広く働きます。形式主語・形式目的語 it（It is ~ for A to do / find it 形容詞 to do）や使役・知覚動詞の原形不定詞も頻出です。',
      keyPoints: [
        '不定詞の否定は直前に not / never を置く（not to do）',
        '名詞を後ろから修飾するとき前置詞が必要になる型（something to write with / a house to live in）に注意',
      ],
    };
  }

  if (topic.id === 'ch08_gerunds') {
    return {
      formula: '動詞の -ing 形（〜すること） / 前置詞 + V-ing / 意味上の主語（所有格・目的格 + V-ing）',
      explanation:
        '動詞を名詞として扱い、主語・補語・目的語や前置詞の目的語に置きます。enjoy / finish / avoid / give up / mind などは目的語に動名詞（V-ing）しか取れません。',
      keyPoints: [
        'remember / forget / try + V-ing（過去の〜したこと）vs + to do（これから〜すること）の違い',
        'look forward to V-ing / be used to V-ing の「to」は前置詞なので後ろは動名詞',
      ],
    };
  }

  if (topic.id === 'ch09_participles') {
    return {
      formula: '現在分詞 (V-ing: 〜している) / 過去分詞 (V-ed: 〜される) / 分詞構文',
      explanation:
        '動詞を形容詞や副詞のように使います。名詞を修飾するとき「能動（〜する）」なら現在分詞、「受動（〜される）」なら過去分詞を選びます。文頭の分詞構文は時・理由・条件・付帯状況を表します。',
      keyPoints: [
        'with + 名詞 + 分詞（付帯状況：「〜したままで / 〜しながら」）は語順と能動・受動の判別がカギ',
        '感情を表す動詞（excite / surprise / interest）は人が主語なら -ed、モノが主語なら -ing',
      ],
    };
  }

  if (topic.id === 'ch10_relatives') {
    return {
      formula: '先行詞 + 関係代名詞 (who / whom / whose / which / that) / 関係副詞 (where / when / why / how) / what',
      explanation:
        '2つの文をつなぎ、前の名詞（先行詞）を後ろの節で詳しく説明します。後ろの文で主語や目的語が欠けていれば関係代名詞、完全な文で場所・時・理由などを表せば関係副詞を使います。',
      keyPoints: [
        'what は先行詞を含み「〜すること［もの］」という意味の名詞節を作る',
        'カンマの付いた非制限用法（, which / , who）では that を使えず、「そしてそれは〜」と前から訳す',
      ],
    };
  }

  if (topic.id === 'ch11_comparison') {
    return {
      formula: 'as ~ as / 比較級 + than / the + 最上級 (+ in / of)',
      explanation:
        '2つ以上の人やモノの程度を比べます。倍数表現（twice as ~ as）、最上級の言い換え（Nothing is more ~ than ...）、重要構文（the 比較級 ~, the 比較級 ... / no more ~ than）を押さえましょう。',
      keyPoints: [
        '比較対象の格・形を揃える（The population of Tokyo is larger than that of Osaka.）',
        'more A than B（BというよりむしろA）、not so much A as B などの慣用比較に注意',
      ],
    };
  }

  if (topic.id === 'ch12_subjunctive') {
    return {
      formula: '仮定法過去 (If S + 過去形, S + would/could + V) · 仮定法過去完了 (If S + had p.p., S + would have p.p.)',
      explanation:
        '現在の事実に反する仮定には「過去形」（be動詞は原則 were）、過去の事実に反する仮定には「過去完了形」を使い、動詞の時制を1つ過去にずらして「現実離れした想像」を表します。',
      keyPoints: [
        'I wish / as if / It is time ~ の後ろでも時制を1つずらす仮定法を使う',
        'If を省略すると倒置が起きる（Had I known ~ / Were it not for ~）',
      ],
    };
  }

  if (topic.id === 'ch13_tense_speech') {
    return {
      formula: '主節が過去形 → 従属節も過去/過去完了 (時制の一致) / 直接話法 ↔ 間接話法',
      explanation:
        '伝える側の時制（said / knew）に合わせて中の時制や代名詞・時・場所の表現（here → there / tonight → that night）を調整します。命令文の間接話法は tell / ask + O + to不定詞に変わります。',
      keyPoints: [
        '不変の真理・現在の習慣は主節が過去でも現在形のまま（例: The earth goes around the sun.）',
        '疑問文を間接話法にするときは「疑問詞（または if/whether）+ S + V」の語順にする',
      ],
    };
  }

  if (topic.id === 'ch14_negation') {
    return {
      formula: '準否定 (hardly / rarely / seldom) / 部分否定 (not always・all・every) / 全体否定 (no・none・neither)',
      explanation:
        'not を含まない準否定語（ほとんど〜ない）や、all / always / both と not が結びつく「部分否定（すべてが〜というわけではない）」、慣用否定（cannot ~ without V-ing など）を整理します。',
      keyPoints: [
        'not all / not always / not necessarily は「部分否定」、全体否定は none / neither / never',
        'cannot be too ~（いくら〜してもしすぎることはない）や anything but（決して〜ない）は頻出熟語',
      ],
    };
  }

  if (topic.id === 'ch15_emphasis_inversion') {
    return {
      formula: '強調構文 (It is ~ that ...) / 否定語の文頭倒置 / 省略・挿入・同格 that',
      explanation:
        '文の一部を強調したり（It is A that ~）、否定語（Never / Little / Hardly）や副詞句を文頭に置いて倒置を起こしたり、対話の省略・挿入・同格で自然な表現を作ります。',
      keyPoints: [
        '強調構文（It is ~ that ...）は It is と that を取り除いても元の文が成立する',
        '否定語・only 副詞句が文頭に出ると疑問文と同じ語順（助動詞 + S + V）になる',
      ],
    };
  }

  if (topic.id === 'ch16_inanimate_nominal') {
    return {
      formula: '無生物主語 + enable / prevent / make / remind / take + 人 ... · 名詞構文',
      explanation:
        '英語は「原因となるモノ・出来事」を主語にしたり、動詞の内容を名詞で表す名詞構文を好みます。日本語では「（主語）のおかげで〜できる／（主語）のせいで〜できない」のように訳すと自然になります。',
      keyPoints: [
        'prevent A from V-ing（Aのせいで〜できない）、enable A to V（Aのおかげで〜できる）',
        'make a speech / take a look / give a sigh など動詞+名詞の自然な結びつきも頻出',
      ],
    };
  }

  if (topic.id === 'ch17_conjunctions') {
    return {
      formula: '等位接続詞 (and / but / or / for) / 従属接続詞 (that / when / if / because / although / so ~ that)',
      explanation:
        '語と語、節と節をつなぎ、原因・理由、条件、逆接、結果・目的などの論理関係を示します。so ~ that / such ~ that や「命令文, and / or」なども重要です。',
      keyPoints: [
        'although / though（接続詞: 後ろに S+V）と despite / in spite of（前置詞: 後ろに名詞句）の違い',
        '相関接続詞（both A and B / either A or B / neither A nor B / not only A but also B）',
      ],
    };
  }

  if (topic.id === 'ch18_prepositions') {
    return {
      formula: '場所・時間・手段・原因を表す前置詞 + 名詞 / 代名詞 / 動名詞',
      explanation:
        '名詞の前に置いて位置関係・時間幅（for vs during vs while、by vs until）・手段・原因などを表します。熟語として動詞や形容詞とセットで覚えることも大切です。',
      keyPoints: [
        'by（期限: 〜までに）vs until / till（継続: 〜までずっと）の使い分け',
        'for（数字を含む期間）vs during（特定の期間の名詞）vs while（接続詞 + S+V）',
      ],
    };
  }

  if (topic.id === 'ch19_interrogatives') {
    return {
      formula: '疑問詞 (Who / Whose / What / Which / When / Where / Why / How) + 疑問文 / 間接疑問',
      explanation:
        '具体的な情報（人・物・時・場所・理由・方法など）を尋ねる疑問詞の文と、疑問詞節が文の一部に組み込まれる間接疑問文（Do you know what this is?）を整理します。',
      keyPoints: [
        '疑問詞自体が主語のとき（Who teaches ~?）は do/does を使わずそのまま動詞が続く',
        '間接疑問（S + V + 疑問詞 + S + V）は平叙文の語順になる点に注意（think/believe 挿入時は疑問詞が文頭へ）',
      ],
    };
  }

  if (topic.id === 'ch20_nouns') {
    return {
      formula: '可算名詞・不可算名詞 (information / advice / furniture) / 集合名詞 / 所有格',
      explanation:
        '数えられる名詞（可算）と数えられない名詞（不可算）の区別、単複同形や常に複数形の名詞（glasses / scissors）、集合名詞の扱いを押さえます。',
      keyPoints: [
        'information / advice / furniture / news / luggage は不可算名詞なので a や -s を付けない',
        'a piece of advice / two cups of coffee のように単位を表す語で数を数える',
      ],
    };
  }

  if (topic.id === 'ch21_articles') {
    return {
      formula: '不定冠詞 (a / an) / 定冠詞 (the) / 無冠詞の慣用表現',
      explanation:
        '「1つの〜（聞き手が特定できない）」を表す a / an、「お互いに特定できるその〜」を表す the、そして施設の本来の目的や食事・スポーツ・交通手段で冠詞を付けない無冠詞表現を使い分けます。',
      keyPoints: [
        'go to school（勉強に行く）vs go to the school（用事があってその校舎に行く）の差',
        'the + 形容詞（the young / the elderly）は「〜な人々」という複数扱いになる',
      ],
    };
  }

  if (topic.id === 'ch22_pronouns') {
    return {
      formula: '人称代名詞 / it・one・that / another・the other / 不定代名詞 (some / any / all / both / none / neither)',
      explanation:
        '前の名詞を受ける代名詞の使い分け（同じモノ＝it vs 同種の不特定＝one vs 比較を受ける＝that）や、数・存在範囲を表す another / the other / others の整理がポイントです。',
      keyPoints: [
        '「2つ」なら one 〜, the other、「3つ以上/残りのすべて」なら the others / others',
        '再帰代名詞（myself 等）を使った重要熟語（enjoy oneself / by oneself / help oneself to）',
      ],
    };
  }

  if (topic.id === 'ch23_adjectives') {
    return {
      formula: '限定用法・叙述用法 / 数量形容詞 (many・much / few・a few / little・a little) / 語順',
      explanation:
        '名詞を修飾する形容詞の働きと、「数えられる・数えられない」に応じた数量表現（few / a few / little / a little）、叙述用法のみ（afraid / asleep / alive）の形容詞を整理します。',
      keyPoints: [
        'a few / a little（少しある）と few / little（ほとんどない）の肯定・否定の差',
        '-thing / -body / -one で終わる代名詞を修飾するときは後ろに置く（something cold）',
      ],
    };
  }

  return {
    formula: '時・場所・頻度・程度の副詞 / 語順と位置 (already / yet / still / enough / ago vs before)',
    explanation:
      '動詞・形容詞・他の副詞・文全体を修飾する副詞の働きと置く位置、意味の紛らわしい副詞ペア（already vs yet / ago vs before / very vs much / hard vs hardly）を整理します。',
    keyPoints: [
      'enough は形容詞・副詞を後ろから修飾する（old enough to ~）、名詞の前にも置ける',
      '頻度を表す副詞（always / usually / often 等）は「be動詞・助動詞の後ろ、一般動詞の前」',
    ],
  };
}

const CHAPTER_STUDY_HOOKS: Record<GrammarTopicId, { memoryAnchor: string; examTrap: string }> = {
  ch01_sentence_types: {
    memoryAnchor: '「疑問詞・命令・感嘆は先頭の合図」で種類を一瞬で見抜く。感嘆文は名詞があれば What、形容詞・副詞だけなら How とリズムで覚える。',
    examTrap: '否定疑問文・付加疑問の Yes/No を日本語の「はい/いいえ」で訳して逆に選ぶミスが頻出。',
  },
  ch02_sentence_structure: {
    memoryAnchor: '動詞の後ろを「O（〜を）/ C（SやOの＝）」で色分けし、自動詞・他動詞は前置詞の有無をセットで口に出す。',
    examTrap: 'discuss about / enter into / approach to のように他動詞に不要な前置詞を足す誤文・整序トラップに注意。',
  },
  ch03_tenses_basic: {
    memoryAnchor: '「現在＝普段・習慣、進行＝今その瞬間、未来＝気持ち(will)か計画(be going to)」と時間の広さでイメージする。',
    examTrap: '時・条件を表す副詞節（when / if / before / until）の中で未来のことにもうっかり will を入れてしまう失点が最頻出。',
  },
  ch04_perfect: {
    memoryAnchor: 'have + p.p. は「過去から現在への矢印（ずっと・すでに・〜したことがある）」を頭に描く。',
    examTrap: 'yesterday / three years ago / When ~? など過去の一点を指す語と現在完了を併用しない。',
  },
  ch05_modals: {
    memoryAnchor: '助動詞は話し手の「気持ちのフィルター（100%確信 must → 可能性 may/might）」。past形 + have p.p. で過去への後悔・推量。',
    examTrap: 'must not（禁止）と don’t have to（不要）、そして should have p.p.（〜すべきだったのに実際はしなかった）の訳し間違いに注意。',
  },
  ch06_passive: {
    memoryAnchor: '「主語がされる側」になったら be + 過去分詞。元の目的語が1つ減って後ろが空く感覚を掴む。',
    examTrap: 'be interested in / be covered with など by 以外の前置詞や、群動詞（look after 等）の前置詞脱落が狙われる。',
  },
  ch07_infinitives: {
    memoryAnchor: 'to + 原形は「これから〜する方向（矢印→）」。enjoy 等の過去・一般行為(-ing)と対比して覚える。',
    examTrap: '使役・知覚動詞（make/let/have/see + O + 原形）の受動態では消えていた to が復活する（be made to do）。',
  },
  ch08_gerunds: {
    memoryAnchor: 'V-ing の動名詞は「実際の行為を名詞の箱に入れたイメージ」。前置詞の直後は迷わず V-ing と決める。',
    examTrap: 'look forward to / be used to / object to の to を不定詞と勘違いして原形を選ぶ引っかけが定番。',
  },
  ch09_participles: {
    memoryAnchor: '「〜している(能動)＝V-ing」「〜された(受動)＝過去分詞」の1点チェック。感情動詞は「人＝-ed / モノ＝-ing」。',
    examTrap: '分詞構文の主語が主節と一致しているか、with + 名詞 + 分詞で名詞と分詞が能動/受動のどちらかに注意。',
  },
  ch10_relatives: {
    memoryAnchor: '関係詞は「先行詞を後ろの穴に差し込む接着剤」。後ろに欠け（S/O）があれば関係代名詞、完全文なら関係副詞。',
    examTrap: 'カンマ後の非制限用法で that を使えない点、前置詞 + which と where の切り替えが出題されやすい。',
  },
  ch11_comparison: {
    memoryAnchor: '比較のコツは「比べる2つのモノを天秤の左右に同じ形（名詞なら名詞、that of 等）で載せる」こと。',
    examTrap: 'no more A than B（Bでないのと同様Aでない＝鯨の公式）と not so much A as B（AというよりむしろB）の混同に注意。',
  },
  ch12_subjunctive: {
    memoryAnchor: '仮定法は「現実との距離を時制の1段階バック（現在→過去、過去→過去完了）で表すタイムマシン」。',
    examTrap: 'If 省略の倒置（Had I ~ / Were I ~）や、mixed仮定法（過去完了の条件→現在の結果 would + 原形）の見極めに注意。',
  },
  ch13_tense_speech: {
    memoryAnchor: '伝達動詞が過去（said）になったら「カッコの中も時計を1つ巻き戻す」感覚で時制を一致させる。',
    examTrap: '不変の真理・歴史上の事実は時制の一致を受けずそのままにする例外問題に注意。',
  },
  ch14_negation: {
    memoryAnchor: '「not + all/always/every ＝ 100%ではない（部分否定）」と「hardly/rarely/seldom ＝ 否定語扱い」をセットで記憶。',
    examTrap: 'cannot ~ without V-ing や nothing but / anything but の意味の取り違い（only vs never）が定番。',
  },
  ch15_emphasis_inversion: {
    memoryAnchor: '強調構文は「It is と that を手で隠して元の1文に戻れば合格」の1秒テストで確認する。',
    examTrap: 'Never / Little / Not only が文頭に出たときの倒置（助動詞 + S + V）で主語と動詞の順番を戻し忘れないこと。',
  },
  ch16_inanimate_nominal: {
    memoryAnchor: '無生物主語 S + enable/prevent/allow は「Sのおかげで〜できる／Sのせいで〜できない」と副詞的に読み下すと速読できる。',
    examTrap: 'prevent / keep / stop + O + from V-ing の from 抜けや、remind A of B と inform A of B の違いに注意。',
  },
  ch17_conjunctions: {
    memoryAnchor: '「接続詞＋S＋V」対「前置詞＋名詞句」の枠組みでペア整理（although ⇔ despite / because ⇔ because of）。',
    examTrap: 'both A and B / either A or B / not only A but also B の動詞の単複一致（or/not only系は後ろのBに合わせる）。',
  },
  ch18_prepositions: {
    memoryAnchor: '前置詞は「点の at / 面の on / 空間の in」や「締切の by / 継続の until」を図形・矢印で描いて覚える。',
    examTrap: 'during（名詞の前）と while（S+Vの前）、by（完了期限）と until（継続終了）の4択が頻出。',
  },
  ch19_interrogatives: {
    memoryAnchor: '疑問詞節が文の中に入ったら「疑問詞 + S + V」の平叙文の語順に戻る（間接疑問のリズム）。',
    examTrap: 'Do you think / believe + what ~? のように疑問詞を文頭に繰り出す連鎖疑問（What do you think he said?）の語順に注意。',
  },
  ch20_nouns: {
    memoryAnchor: '不可算名詞の代表「advice / information / furniture / luggage / news」は1つの塊として数えず a piece of で切る。',
    examTrap: '不可算名詞に a / -s を付けたり、few / many（可算用）と little / much（不可算用）を取り違える引っ掛けに注意。',
  },
  ch21_articles: {
    memoryAnchor: 'a ＝「まだ特定されない1つ」、the ＝「話者と聞き手の頭の中で同じ1つに決まるもの」、無冠詞 ＝「概念・目的そのもの」。',
    examTrap: 'by bus / play the piano / play soccer / in the morning 等、冠詞の有無が決まった熟語的用法を整理する。',
  },
  ch22_pronouns: {
    memoryAnchor: '「同じそのモノ＝it」「同じ種類のどれか＝one」「後ろから修飾を受ける名詞の代わり＝that / those」。',
    examTrap: '2つなら one ~, the other ...、不特定複数なら some ~, others ...、残り全部なら the others と定冠詞 the の有無に注意。',
  },
  ch23_adjectives: {
    memoryAnchor: '「a few / a little（少しある＝プラス）」 vs 「few / little（ほとんどない＝マイナス）」は「a がある＝温かいプラス感」で区別。',
    examTrap: 'something new の後置修飾や、alike / asleep / afraid など名詞の直前には置けない叙述専用形容詞に注意。',
  },
  ch24_adverbs: {
    memoryAnchor: '副詞の置き場所は「be動詞・助動詞の後、一般動詞の前」。enough だけは「形容詞・副詞＋enough＋to do」と後ろから飾る。',
    examTrap: 'hard（一生懸命に）と hardly（ほとんど〜ない）、late と lately、ago（過去形のみ）と before（完了形可）の識別が定番。',
  },
};

export function getGrammarInsights(item: GrammarSentenceItem): GrammarInsightDetail {
  const topic = classifyGrammarTopic(item);
  const patterns = Array.from(detectGrammarPatterns(item));
  const focusTokens = extractFocusTokens(item);
  const { formula, explanation, keyPoints } = buildPatternAndExplanation(item, topic);
  const hooks = CHAPTER_STUDY_HOOKS[topic.id];

  const enParts = splitByBackslash(item.exampleEn);
  const jpParts = splitByBackslash(item.meaningJp);

  const variations: GrammarVariationPair[] = enParts.map((en, idx) => {
    const jp = jpParts[idx] || '';
    let tag = `例文 ${idx + 1}`;
    if (enParts.length > 1) {
      if (en.trim().startsWith('→')) tag = '書き換え・応用';
      else if (en.trim().startsWith('―')) tag = `返答 ${idx}`;
      else if (idx === 0 && enParts.some(p => /\bnot\b|n't\b/i.test(p))) tag = '基本・肯定文';
      else if (/\bnot\b|n't\b/i.test(en)) tag = '否定文・別形';
      else if (en.trim().endsWith('?')) tag = '疑問文';
    }
    return {
      en: en.replace(/^[―→]+\s*/, '').trim(),
      jp: jp.replace(/^[―→]+\s*/, '').trim(),
      tag,
    };
  });

  return {
    topic,
    patterns,
    patternFormula: item.syntax || formula,
    explanation: item.note || explanation,
    memoryAnchor: hooks.memoryAnchor,
    examTrap: hooks.examTrap,
    keyPoints,
    focusTokens,
    variations,
  };
}

