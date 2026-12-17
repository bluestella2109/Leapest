import { GrammarSentenceItem } from '../types';
import { splitByBackslash, stripWordMarkup } from './wordFormat';

export type GrammarTopicId =
  | 'sentence_types'
  | 'sentence_patterns'
  | 'tenses'
  | 'perfect'
  | 'modals'
  | 'passive'
  | 'infinitives'
  | 'gerunds'
  | 'participles'
  | 'relatives'
  | 'comparison'
  | 'subjunctive'
  | 'speech_agreement'
  | 'negation'
  | 'emphasis_inversion'
  | 'inanimate_subject'
  | 'conjunctions'
  | 'prepositions'
  | 'nouns_articles'
  | 'pronouns_modifiers';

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
  label: string;
  shortLabel: string;
  rangeText: string;
}

export const GRAMMAR_TOPICS: GrammarTopicMeta[] = [
  { id: 'sentence_types', label: '文の種類（疑問・命令・感嘆）', shortLabel: '文の種類', rangeText: '1〜20, 468〜486' },
  { id: 'sentence_patterns', label: '基本5文型（SV〜SVOC）', shortLabel: '基本5文型', rangeText: '21〜42' },
  { id: 'tenses', label: '時制（現在・過去・未来・進行形）', shortLabel: '時制', rangeText: '43〜63, 567〜570' },
  { id: 'perfect', label: '完了形（現在・過去・未来完了）', shortLabel: '完了形', rangeText: '64〜77' },
  { id: 'modals', label: '助動詞', shortLabel: '助動詞', rangeText: '78〜119' },
  { id: 'passive', label: '受動態（受け身）', shortLabel: '受動態', rangeText: '120〜137' },
  { id: 'infinitives', label: '不定詞', shortLabel: '不定詞', rangeText: '138〜180, 571〜572' },
  { id: 'gerunds', label: '動名詞', shortLabel: '動名詞', rangeText: '181〜208' },
  { id: 'participles', label: '分詞・分詞構文', shortLabel: '分詞', rangeText: '209〜233' },
  { id: 'relatives', label: '関係詞（関係代名詞・副詞）', shortLabel: '関係詞', rangeText: '234〜275' },
  { id: 'comparison', label: '比較（原級・比較級・最上級）', shortLabel: '比較', rangeText: '276〜317' },
  { id: 'subjunctive', label: '仮定法', shortLabel: '仮定法', rangeText: '318〜334' },
  { id: 'speech_agreement', label: '時制の一致・話法', shortLabel: '話法・時制一致', rangeText: '335〜344' },
  { id: 'negation', label: '否定表現', shortLabel: '否定', rangeText: '345〜361' },
  { id: 'emphasis_inversion', label: '強調・倒置・省略・同格', shortLabel: '強調・倒置', rangeText: '362〜381' },
  { id: 'inanimate_subject', label: '無生物主語', shortLabel: '無生物主語', rangeText: '382〜391' },
  { id: 'conjunctions', label: '接続詞', shortLabel: '接続詞', rangeText: '392〜432, 566' },
  { id: 'prepositions', label: '前置詞', shortLabel: '前置詞', rangeText: '433〜467' },
  { id: 'nouns_articles', label: '名詞・冠詞', shortLabel: '名詞・冠詞', rangeText: '487〜513' },
  { id: 'pronouns_modifiers', label: '代名詞・形容詞・副詞', shortLabel: '代名詞・修飾語', rangeText: '514〜565' },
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
  let topicId: GrammarTopicId = 'sentence_types';

  if (id >= 1 && id <= 20) topicId = 'sentence_types';
  else if (id >= 21 && id <= 42) topicId = 'sentence_patterns';
  else if (id >= 43 && id <= 63) topicId = 'tenses';
  else if (id >= 64 && id <= 77) topicId = 'perfect';
  else if (id >= 78 && id <= 119) topicId = 'modals';
  else if (id >= 120 && id <= 137) topicId = 'passive';
  else if (id >= 138 && id <= 180) topicId = 'infinitives';
  else if (id >= 181 && id <= 208) topicId = 'gerunds';
  else if (id >= 209 && id <= 233) topicId = 'participles';
  else if (id >= 234 && id <= 275) topicId = 'relatives';
  else if (id >= 276 && id <= 317) topicId = 'comparison';
  else if (id >= 318 && id <= 334) topicId = 'subjunctive';
  else if (id >= 335 && id <= 344) topicId = 'speech_agreement';
  else if (id >= 345 && id <= 361) topicId = 'negation';
  else if (id >= 362 && id <= 381) topicId = 'emphasis_inversion';
  else if (id >= 382 && id <= 391) topicId = 'inanimate_subject';
  else if (id >= 392 && id <= 432) topicId = 'conjunctions';
  else if (id >= 433 && id <= 467) topicId = 'prepositions';
  else if (id >= 468 && id <= 486) topicId = 'sentence_types';
  else if (id >= 487 && id <= 513) topicId = 'nouns_articles';
  else if (id >= 514 && id <= 565) topicId = 'pronouns_modifiers';
  else if (id === 566) topicId = 'conjunctions';
  else if (id >= 567 && id <= 570) topicId = 'tenses';
  else if (id >= 571 && id <= 572) topicId = 'infinitives';
  else {
    // Fallback heuristic for any rows appended beyond 572 in Google Sheets
    const plain = stripWordMarkup(item.exampleEn).toLowerCase();
    if (/\b(if|wish|as if|had i|were)\b/.test(plain) && /\b(would|could|might)\b/.test(plain)) {
      topicId = 'subjunctive';
    } else if (/\b(who|whom|whose|which|where|when|whoever|whatever|whichever)\b/.test(plain) && !plain.endsWith('?')) {
      topicId = 'relatives';
    } else if (/\b(have|has|had)\s+[a-z]+(ed|en)\b/.test(plain)) {
      topicId = 'perfect';
    } else if (/\b(am|is|are|was|were|be|been)\s+[a-z]+(ed|en|t)\b/.test(plain)) {
      topicId = 'passive';
    } else if (/\bto\s+[a-z]+\b/.test(plain)) {
      topicId = 'infinitives';
    } else if (/\b[a-z]{3,}ing\b/.test(plain)) {
      topicId = 'gerunds';
    } else if (/\b(than|as\s+\w+\s+as|most\s+\w+|\w+est)\b/.test(plain)) {
      topicId = 'comparison';
    } else {
      topicId = 'conjunctions';
    }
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
    topic.id === 'infinitives' ||
    /\bto\s+(be|have|do|get|make|go|come|take|see|find|read|write|study|learn|work|buy|win|hear|solve|visit|push|sit|call|help|live|say|tell|ask|know|wait)\b/.test(lower) ||
    /\bin order to\b|\bso as to\b|\benough\b.*\bto\b|\btoo\b.*\bto\b/.test(lower)
  ) {
    patterns.add('to_infinitive');
  }

  if (
    topic.id === 'gerunds' ||
    topic.id === 'participles' ||
    /\b[a-z]{2,}ing\b/.test(lower)
  ) {
    patterns.add('ing_form');
  }

  if (
    topic.id === 'passive' ||
    /\b(is|are|am|was|were|be|been|being)\s+(widely\s+|usually\s+|well\s+|severely\s+)?(painted|spoken|killed|invited|found|given|said|covered|surprised|known|told|asked|rescued|scolded|built|made|written|born|used|published|held|updated)\b/.test(lower)
  ) {
    patterns.add('passive_voice');
  }

  if (
    topic.id === 'perfect' ||
    /\b(have|has|had|'ve|'d)\s+(just\s+|already\s+|never\s+|ever\s+|not\s+|been\s+)?[a-z]+(ed|en|t)\b/.test(lower) ||
    /\b(have|has|had)\s+(had|seen|lost|visited|lived|been|finished|known|bought|read)\b/.test(lower)
  ) {
    patterns.add('perfect_form');
  }

  if (
    topic.id === 'relatives' ||
    /\b(who|whom|whose|which|whoever|whichever|whatever|wherever|whenever|however)\b/.test(lower)
  ) {
    patterns.add('relative_clause');
  }

  if (
    topic.id === 'comparison' ||
    /\b(as\s+[a-z]+\s+as|than|the\s+most|the\s+[a-z]+est|no\s+more|no\s+less)\b/.test(lower)
  ) {
    patterns.add('comparison_pattern');
  }

  if (
    topic.id === 'subjunctive' ||
    /\b(if|wish|as if|would|could|might)\b/.test(lower)
  ) {
    if (topic.id === 'subjunctive' || /\bif\b|\bwish\b|\bas if\b/.test(lower)) {
      patterns.add('subjunctive_if');
    }
  }

  if (
    topic.id === 'negation' ||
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
  if (topic.id === 'sentence_types') {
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
    if (lower.startsWith("let's") || lower.startsWith("don't") || /^[A-Z][a-z]+\s/.test(plain) && !plain.includes('?') && (item.id >= 14 && item.id <= 18)) {
      return {
        formula: '動詞の原形〜 / Don’t + 動詞の原形〜 / Let’s + 動詞の原形〜',
        explanation: '動詞の原形で始める命令文・禁止文（Don’t + 原形）・勧誘（Let’s + 原形）です。be動詞の禁止は Don’t be 〜 の形になります。',
        keyPoints: ['be動詞でも命令・禁止は Don’t be 〜 と do を使う', 'Let’s ~. への返答は Sure. / Sounds good. / Sorry, I can’t.'],
      };
    }
    if (item.id >= 468 && item.id <= 486) {
      return {
        formula: '疑問詞 (Who / Whose / What / Which / When / Where / Why / How) + 疑問文',
        explanation: '疑問詞で始まる疑問文と、間接疑問文・慣用疑問表現（How come ~? など）です。Yes/No でなく問われた情報で答えます。',
        keyPoints: [
          '疑問詞自体が主語のとき（Who teaches ~?）は do/does を使わずそのまま動詞が続く',
          '間接疑問（Do you know what this is?）では「疑問詞 + S + V」の平叙文の語順になる',
        ],
      };
    }
    return {
      formula: 'be動詞 / 一般動詞の肯定文・否定文・疑問文',
      explanation:
        '英語の基本となる文構造です。be動詞（am/is/are/was/were）は直後に not を置き疑問文では主語の前に出しますが、一般動詞は do / does / did を使って否定・疑問を作ります。',
      keyPoints: [
        '主語が3人称単数現在のときは does / doesn’t（動詞は原形に戻す）',
        '否定疑問文（Didn’t you ~?）への Yes / No は「日本語訳」ではなく「事実が肯定なら Yes・否定なら No」',
      ],
    };
  }

  if (topic.id === 'sentence_patterns') {
    return {
      formula: '第1〜第5文型 (SV / SVC / SVO / SVOO / SVOC) · 自動詞と他動詞',
      explanation:
        '動詞の後ろに何を置くかで文の意味が決まります。SVC は「S = C」、SVOO は「人に物を〜する」、SVOC は「O = C（または O が C する）」という関係が成り立ちます。',
      keyPoints: [
        '自動詞（discuss などではない wait/listen/smile/arrive）と他動詞（discuss/explain の区別）に注意',
        'find / make / keep / call + O + C では O と C に「〜が…だ」のネクサス関係が成立する',
      ],
    };
  }

  if (topic.id === 'tenses') {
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

  if (topic.id === 'perfect') {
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

  if (topic.id === 'modals') {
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

  if (topic.id === 'passive') {
    return {
      formula: 'be動詞 + 過去分詞 (+ by 動作主)',
      explanation:
        '「〜される」という受け身を表します。能動態の目的語が主語になります。SVOO（第4文型）の文は、人も物も主語にして2通りの受動態が作れます。',
      keyPoints: [
        '「by」以外の前置詞を使う受動態（be covered with / be surprised at / be known to 等）に注意',
        '群動詞（speak to / look after 等）を受動態にするときは前置詞を落とさない',
      ],
    };
  }

  if (topic.id === 'infinitives') {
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

  if (topic.id === 'gerunds') {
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

  if (topic.id === 'participles') {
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

  if (topic.id === 'relatives') {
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

  if (topic.id === 'comparison') {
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

  if (topic.id === 'subjunctive') {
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

  if (topic.id === 'speech_agreement') {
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

  if (topic.id === 'negation') {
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

  if (topic.id === 'emphasis_inversion') {
    return {
      formula: '強調構文 (It is ~ that ...) / 否定語の文頭倒置 (Never have I ~) / 同格 that',
      explanation:
        '文の一部を強調したり（It is A that ~）、否定語（Never / Little / Hardly）を文頭に置いて「助動詞 + S + V」の倒置を起こしたりして、強いニュアンスを出します。',
      keyPoints: [
        '強調構文（It is ~ that ...）は It is と that を取り除いても元の文が成立する（形式主語との見分け方）',
        '否定語・only 副詞句が文頭に出ると疑問文と同じ語順（倒置）になる',
      ],
    };
  }

  if (topic.id === 'inanimate_subject') {
    return {
      formula: 'モノ・事柄（無生物主語）+ enable / prevent / make / remind / take + 人 ...',
      explanation:
        '英語は「原因となるモノ・出来事」を主語にする表現を好みます。日本語では「（主語）のおかげで〜できる／（主語）のせいで〜できない」のように副詞的に訳すと自然になります。',
      keyPoints: [
        'prevent A from V-ing（Aのせいで〜できない）、enable A to V（Aのおかげで〜できる）',
        'remind A of B（Aを見るとBを思い出す）',
      ],
    };
  }

  if (topic.id === 'conjunctions') {
    return {
      formula: '等位接続詞 (and / but / or / for) / 従属接続詞 (that / when / if / because / although / so ~ that)',
      explanation:
        '語と語、節と節をつなぎ、原因・理由、条件、逆接、結果・目的などの論理関係を示します。so ~ that / such ~ that や「命令文, and / or」などもこの単元の重要です。',
      keyPoints: [
        'although / though（接続詞: 後ろに S+V）と despite / in spite of（前置詞: 後ろに名詞句）の違い',
        '相関接続詞（both A and B / either A or B / neither A nor B / not only A but also B）',
      ],
    };
  }

  if (topic.id === 'prepositions') {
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

  if (topic.id === 'nouns_articles') {
    return {
      formula: '可算名詞・不可算名詞 (information / advice / furniture) / 冠詞 (a / an / the / 無冠詞)',
      explanation:
        '数えられる名詞と数えられない名詞の区別、集合名詞（family 等）の単数・複数扱い、そして定冠詞 the と不定冠詞 a/an の使い分けを押さえます。',
      keyPoints: [
        'information / advice / furniture / news / luggage は不可算名詞なので -s を付けない',
        'the + 形容詞（the young / the elderly）は「〜な人々」という複数扱いになる',
      ],
    };
  }

  return {
    formula: '代名詞 (one / it / that / another / the other) · 数量形容詞 (few / a few / little / a little)',
    explanation:
      '前の名詞を受ける代名詞の使い分け（同じモノ＝it vs 同種の不特定＝one vs 比較を受ける＝that）や、数・量のニュアンス（few/little の準否定 vs a few/a little の肯定）を整理します。',
    keyPoints: [
      '「2つ」なら one 〜, the other、「3つ以上/残りのすべて」なら the others / others',
      'a few / a little（少しある）と few / little（ほとんどない）の肯定・否定の差',
    ],
  };
}

export function getGrammarInsights(item: GrammarSentenceItem): GrammarInsightDetail {
  const topic = classifyGrammarTopic(item);
  const patterns = Array.from(detectGrammarPatterns(item));
  const focusTokens = extractFocusTokens(item);
  const { formula, explanation, keyPoints } = buildPatternAndExplanation(item, topic);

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
    keyPoints,
    focusTokens,
    variations,
  };
}
