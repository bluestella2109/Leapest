import { GrammarSentenceItem } from '../types';
import { splitByBackslash, stripWordMarkup } from './wordFormat';
import { classifyGrammarTopic, GrammarTopicId } from './grammarInsights';
import { IRREGULAR_VERBS_LIST } from '../data/referenceData';

export type GrammarQuizMode =
  | 'scramble'
  | 'cloze_choice'
  | 'cloze_typing'
  | 'translation_mcq'
  | 'composition_typing'
  | 'mixed';

export type ConcreteGrammarQuizType = Exclude<GrammarQuizMode, 'mixed'>;

export interface ScrambleTile {
  uid: string;
  text: string;
}

export interface GrammarQuizQuestion {
  id: string;
  item: GrammarSentenceItem;
  type: ConcreteGrammarQuizType;
  /** Prompt Japanese meaning (paired primary segment) */
  promptJp: string;
  /** Raw English with `**...**` preserved for explanation feedback */
  targetRawEn: string;
  /** Clean plain English sentence without markup or brackets */
  targetPlainEn: string;
  /** Ending punctuation kept fixed outside scramble/blank tiles */
  endingPunctuation: string;
  /** For scramble mode */
  scrambleTiles?: ScrambleTile[];
  correctTokenOrder?: string[];
  /** For cloze_choice and cloze_typing */
  blankedSentence?: string;
  blankAnswer?: string;
  acceptedBlankAnswers?: string[];
  /** For cloze_choice and translation_mcq */
  options?: string[];
  correctOptionIndex?: number;
  /** Direction for translation_mcq */
  mcqDirection?: 'jp_to_en' | 'en_to_jp';
  /** Hint text for typing modes */
  hintText?: string;
  /** Whether the blank came explicitly from a `**...**` bold marker */
  isBoldMarkerTarget?: boolean;
}

const CONTRACTION_EQUIV: Array<[string, string]> = [
  ["isn't", 'is not'],
  ["aren't", 'are not'],
  ["wasn't", 'was not'],
  ["weren't", 'were not'],
  ["don't", 'do not'],
  ["doesn't", 'does not'],
  ["didn't", 'did not'],
  ["can't", 'cannot'],
  ["couldn't", 'could not'],
  ["won't", 'will not'],
  ["wouldn't", 'would not'],
  ["shouldn't", 'should not'],
  ["mustn't", 'must not'],
  ["haven't", 'have not'],
  ["hasn't", 'has not'],
  ["hadn't", 'had not'],
  ["i'm", 'i am'],
  ["you're", 'you are'],
  ["we're", 'we are'],
  ["they're", 'they are'],
  ["he's", 'he is'],
  ["she's", 'she is'],
  ["it's", 'it is'],
  ["there's", 'there is'],
  ["that's", 'that is'],
  ["i'll", 'i will'],
  ["you'll", 'you will'],
  ["we'll", 'we will'],
  ["they'll", 'they will'],
  ["he'll", 'he will'],
  ["she'll", 'she will'],
  ["i've", 'i have'],
  ["you've", 'you have'],
  ["we've", 'we have'],
  ["they've", 'they have'],
  ["i'd", 'i would'],
  ["you'd", 'you would'],
  ["we'd", 'we would'],
  ["let's", 'let us'],
];

const CONFUSION_GROUPS: string[][] = [
  // Tag questions & auxiliary verbs
  ["isn't it", 'is it', "doesn't it", 'does it', "aren't they", 'are they'],
  ["does he", "doesn't he", 'is he', "isn't he", 'did he'],
  ["aren't they", 'are they', "don't they", "isn't they", 'were they'],
  ['is', 'are', 'am', 'was', 'were', 'be', 'been'],
  ['is not', 'are not', 'was not', 'were not', 'does not', 'did not'],
  ["isn't", "aren't", "wasn't", "weren't", "doesn't", "didn't"],
  ['do', 'does', 'did', 'done', 'doing'],
  ['have', 'has', 'had', 'having'],
  ["didn't you", 'did you', "haven't you", "weren't you", "don't you"],
  ["don't be", "not be", "isn't", "aren't", "be not"],
  ["let's", "shall we", "don't", "why not"],

  // Exclamatives & question starters
  ['what a', 'how a', 'what', 'how', 'such a'],
  ['how', 'what', 'how a', 'what a', 'so'],
  ['how come', 'why', 'what for', 'how did'],

  // Modals & modal + have p.p.
  ['can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must'],
  ['cannot', 'must not', 'may not', 'should not', 'need not', "don't have to"],
  ["can't", "couldn't", "won't", "wouldn't", "shouldn't", "mustn't", "don't have to"],
  ["don't have to", 'must not', "can't", 'should not', 'need to'],
  ['must be', "can't be", 'may be', 'should be', 'used to be'],
  ["can't be", 'must be', 'may be', 'should be', "wouldn't be"],
  ['may be', 'must be', "can't be", 'should be'],
  ['must have', 'should have', 'may have', "can't have", 'could have'],
  ['may have', 'must have', 'should have', "can't have", 'would have'],
  ["can't have", 'must have', 'should have', 'may have', 'need not have'],
  ["cannot have", 'must have', 'should have', 'may have', 'would have'],
  ['should have', 'must have', 'may have', "can't have", 'would have'],
  ['ought to have', 'must have', 'may have', "can't have", 'used to'],
  ['ought to', 'used to', 'had better', 'have to'],
  ['had better', 'would rather', 'ought to', 'used to'],
  ['used to', 'was used to', 'would rather', 'had better', 'ought to'],
  ['would rather', 'had better', 'used to', 'ought to'],
  ['may well', 'may as well', 'might as well', 'had better'],
  ['may as well', 'may well', 'would rather', 'had better'],
  ['might as well', 'may well', 'had better', 'would rather'],
  ['only have to', 'have only to', 'must not', 'used to'],

  // Subjunctive & conditionals
  ['had i known', 'if i knew', 'did i know', 'should i know', 'were i to know'],
  ['were not for', 'had not been for', 'is not for', 'was not for'],
  ['had not been for', 'were not for', 'have not been for', 'if not for'],
  ['should need', 'need', 'needed', 'will need'],
  ['were to offer', 'offered', 'will offer', 'am to offer'],
  ['were', 'am', 'was', 'had been', 'would be'],
  ['would call', 'will call', 'called', 'would have called'],
  ['could fly', 'can fly', 'flew', 'could have flown'],
  ['could have bought', 'could buy', 'can buy', 'would buy'],
  ["wouldn't have made", "wouldn't make", "didn't make", "won't make"],
  ['would not have thrown', 'would not throw', 'did not throw', 'will not throw'],
  ['be given', 'is given', 'was given', 'gives'],
  ['resign', 'resigns', 'resigned', 'would resign'],

  // Relatives & interrogatives
  ['who', 'whom', 'whose', 'which', 'that', 'what'],
  ['whom', 'who', 'whose', 'which', 'that'],
  ['whose', 'who', 'whom', 'which', 'its', "who's"],
  ['which', 'that', 'what', 'who', 'where', 'when'],
  ['at which', 'where', 'which', 'in that', 'what'],
  ['where', 'which', 'when', 'that', 'there'],
  ['when', 'which', 'where', 'that', 'while'],
  ['why', 'which', 'how', 'what', 'because'],
  ['whoever', 'whichever', 'whatever', 'anyone', 'who'],
  ['whichever', 'whoever', 'whatever', 'which'],
  ['whatever', 'whichever', 'whoever', 'however', 'what'],
  ['whenever', 'wherever', 'however', 'whatever', 'when'],
  ['wherever', 'whenever', 'however', 'whatever', 'where'],
  ['however', 'whatever', 'whenever', 'wherever', 'although'],

  // Prepositions & Prepositional idioms (most specific first so by/until/during don't fall into generic in/on/at!)
  ['by', 'until', 'till', 'within', 'for', 'in'],
  ['until', 'by', 'till', 'for', 'during', 'since'],
  ['till', 'by', 'until', 'for', 'during'],
  ['for', 'during', 'while', 'since', 'by', 'in'],
  ['during', 'while', 'for', 'in', 'since'],
  ['between', 'among', 'behind', 'beside', 'around'],
  ['among', 'between', 'within', 'through', 'around'],
  ['above', 'over', 'on', 'below', 'under'],
  ['below', 'under', 'beneath', 'above', 'over'],
  ['across', 'through', 'along', 'over', 'around'],
  ['through', 'across', 'along', 'by', 'over'],
  ['along', 'across', 'through', 'beside', 'around'],
  ['beside', 'besides', 'between', 'behind', 'by'],
  ['behind', 'beside', 'between', 'among', 'beyond'],
  ['toward', 'towards', 'for', 'to', 'at'],
  ['into', 'in', 'onto', 'out of', 'to'],
  ['out of', 'into', 'from', 'off', 'without'],
  ['in', 'on', 'at', 'by', 'for', 'with', 'from', 'to', 'of', 'into'],
  ['on', 'in', 'at', 'by', 'for', 'over', 'to'],
  ['at', 'in', 'on', 'by', 'to', 'for'],
  ['in spite of', 'despite of', 'although', 'because of', 'instead of'],
  ['instead of', 'in spite of', 'because of', 'according to', 'by means of'],
  ['according to', 'depending on', 'instead of', 'in spite of', 'by means of'],
  ['by means of', 'instead of', 'in spite of', 'according to', 'for fear of'],
  ['covered with', 'covered by', 'covered in', 'covering with'],
  ['surprised at', 'surprised by', 'surprising at', 'surprised with'],
  ['known to', 'known for', 'known as', 'known by'],
  ['spoken to', 'spoken by', 'spoke to', 'speaking to'],
  ['made from', 'made of', 'made by', 'made into'],

  // Conjunctions & sentence connectors
  ['although', 'though', 'despite', 'in spite of', 'because', 'even if'],
  ['though', 'although', 'despite', 'in spite of', 'however'],
  ['even if', 'even though', 'despite', 'as if', 'unless'],
  ['unless', 'if', 'except', 'without', 'as long as'],
  ['while', 'during', 'for', 'when', 'although'],
  ['because', 'because of', 'since', 'although', 'for'],
  ['since', 'for', 'from', 'ago', 'until', 'before'],
  ['once', 'if', 'until', 'unless', 'while'],
  ['as soon as', 'no sooner', 'as long as', 'as far as', 'until'],
  ['no sooner', 'hardly', 'scarcely', 'as soon as', 'not only'],
  ['hardly', 'scarcely', 'no sooner', 'barely', 'almost', 'never'],
  ['in case', 'so that', 'unless', 'even if', 'as if'],
  ['as far as', 'as long as', 'as soon as', 'as well as'],
  ['as long as', 'as far as', 'as soon as', 'unless', 'even if'],
  ['not only', 'both', 'neither', 'either', 'as well as'],
  ['both', 'either', 'neither', 'all', 'not only'],
  ['either', 'neither', 'both', 'or', 'none'],
  ['neither', 'either', 'both', 'none', 'nor'],
  ['however', 'therefore', 'moreover', 'besides', 'otherwise', 'meanwhile'],
  ['fortunately', 'unfortunately', 'obviously', 'generally'],

  // Infinitives, Gerunds, Verbs & Structure traps
  ['looking forward to seeing', 'looking forward to see', 'looking forward seeing', 'looked forward to seeing'],
  ['used to eating', 'used to eat', 'use to eat', 'used to be eating'],
  ['worth reading', 'worth to read', 'worthy reading', 'worthwhile to read'],
  ['feel like studying', 'feel like to study', 'feel to study', 'like studying'],
  ['cannot help admiring', 'cannot help admire', 'cannot but admiring', 'cannot help to admire'],
  ['no use hiding', 'no use to hide', 'not use hiding', 'useless to hide'],
  ['no knowing', 'not knowing', 'no know', 'never knowing'],
  ['not to hear', 'to not hear', 'not hear', 'not hearing'],
  ['not to stay', 'to not stay', 'not stay', 'not staying'],
  ['in order to', 'so as to', 'for the purpose to', 'in order for'],
  ['so as to', 'in order that', 'so that to', 'such as to'],
  ['too shy to', 'so shy to', 'very shy to', 'shy enough to'],
  ['enough to', 'too to', 'so to', 'enough for'],
  ['large enough', 'enough large', 'too large', 'so large'],
  ['something wrong', 'wrong something', 'anything wrong', 'nothing wrong'],
  ['remember changing', 'remember to change', 'remember change', 'remember changed'],
  ['remember to change', 'remember changing', 'remember change', 'remembered changing'],
  ['discussed', 'discussed about', 'talked', 'explained'],
  ['explained', 'explained to', 'told', 'talked'],
  ['remained', 'became', 'looked', 'seemed', 'kept'],
  ['looks', 'is looking', 'watches', 'sees', 'is looked'],
  ['easily', 'easy', 'easier', 'easily enough'],
  ['easy', 'easily', 'easiness', 'easy to'],

  // Comparisons
  ['as old as', 'so old as', 'as older as', 'older as'],
  ['no more than', 'no less than', 'not more than', 'not less than'],
  ['no less than', 'no more than', 'not less than', 'not more than'],
  ['not more than', 'no more than', 'not less than', 'no less than'],
  ['not less than', 'no less than', 'not more than', 'no more than'],
  ['no more', 'no less', 'not more', 'not less'],
  ['no less', 'no more', 'not less', 'not more'],
  ['at most', 'at least', 'no more', 'more than'],
  ['at least', 'at most', 'less than', 'not less'],
  ['superior to', 'superior than', 'more superior to', 'inferior than'],
  ['more shy than', 'shyer than', 'less shy than', 'shy as'],
  ['not so much', 'no more than', 'not only', 'more than'],
  ['all the better', 'the better', 'much better', 'none the worse'],
  ['by far', 'far more', 'so far', 'the very'],
  ['second largest', 'two largest', 'second larger', 'most large'],
  ['than', 'as', 'to', 'from'],

  // Negation, Articles, Quantifiers, Pronouns, Adverbs
  ['not all', 'none of', 'neither of', 'no one of'],
  ['none', 'neither', 'not all', 'nothing', 'no one'],
  ['not always', 'never', 'seldom', 'always not'],
  ['anything but', 'nothing but', 'all but', 'none but'],
  ['nothing but', 'anything but', 'all but', 'everything but'],
  ['the last', 'the first', 'the only', 'the least'],
  ['cannot be too', 'cannot be so', 'can be too', 'must not be too'],
  ['never have i', 'never i have', 'i never have', 'hardly have i'],
  ['little did i', 'little i did', 'few did i', 'never i did'],
  ['so am i', 'so i am', 'neither am i', 'so do i'],
  ['so he is', 'so is he', 'neither is he', 'so he does'],
  ['neither have i', 'neither i have', 'so have i', 'either have i'],
  ['a few', 'few', 'a little', 'little'],
  ['few', 'a few', 'little', 'a little'],
  ['a little', 'little', 'a few', 'few'],
  ['little', 'a little', 'few', 'a few'],
  ['many', 'much', 'a lot', 'few'],
  ['much', 'many', 'very', 'more'],
  ['some', 'any', 'few', 'little', 'no'],
  ['any', 'some', 'every', 'each', 'no'],
  ['all', 'every', 'each', 'both', 'either', 'neither'],
  ['a', 'an', 'the'],
  ['such a', 'so a', 'what a', 'how a'],
  ['so glorious a', 'such glorious a', 'so a glorious', 'too glorious a'],
  ['another', 'the other', 'other', 'the others', 'others'],
  ['the other', 'another', 'the others', 'others', 'other'],
  ['the others', 'others', 'the other', 'another'],
  ['one', 'it', 'that', 'ones', 'another'],
  ['ones', 'one', 'those', 'them', 'others'],
  ['hers', 'her', 'she', "her's"],
  ['mine', 'my', 'me', "mine's"],
  ['herself', 'her', 'himself', 'themselves'],
  ['himself', 'him', 'herself', 'itself'],
  ['yourself', 'you', 'yours', 'yourselves'],
  ['ago', 'before', 'since', 'for', 'after'],
  ['before', 'ago', 'since', 'until', 'by'],
  ['always', 'usually', 'often', 'sometimes', 'seldom', 'rarely', 'never'],
  ['too', 'very', 'so', 'quite', 'rather', 'enough'],
  ['there', 'it', 'here', 'this', 'that'],
  ['this', 'that', 'these', 'those'],
];

const IRREGULAR_BY_FORM: Map<string, typeof IRREGULAR_VERBS_LIST[number]> = (() => {
  const m = new Map<string, typeof IRREGULAR_VERBS_LIST[number]>();
  for (const v of IRREGULAR_VERBS_LIST) {
    const forms = [
      v.base,
      v.ing,
      v.third,
      ...v.past.split('/').map(s => s.trim()),
      ...v.pp.split('/').map(s => s.trim()),
    ];
    for (const f of forms) {
      const low = f.toLowerCase();
      if (low && !m.has(low)) {
        m.set(low, v);
      }
    }
  }
  return m;
})();

/**
 * Strips `[alt]` annotations and optional parenthetical notes like `(I'm going)` from raw English
 * so scramble & typing exercises have a single clean canonical sentence.
 */
export function stripBracketAlternatives(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/^[―\-–—]+\s*/, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.?!;:])/g, '$1')
    .trim();
}

/**
 * Picks the best primary English/Japanese variation pair from an item.
 * If a variation contains `**...**`, prioritizes the first non-reply variation with `**...**` for cloze focus.
 */
export function pickPrimaryPair(item: GrammarSentenceItem, preferBold = false): {
  rawEn: string;
  plainEn: string;
  jp: string;
} {
  const enParts = splitByBackslash(item.exampleEn);
  const jpParts = splitByBackslash(item.meaningJp);

  let chosenIdx = 0;
  if (preferBold) {
    const boldIdx = enParts.findIndex(p => p.includes('**') && !p.trim().startsWith('―'));
    if (boldIdx >= 0) {
      chosenIdx = boldIdx;
    } else {
      const anyBoldIdx = enParts.findIndex(p => p.includes('**'));
      if (anyBoldIdx >= 0) chosenIdx = anyBoldIdx;
    }
  }

  const rawEn = enParts[chosenIdx] || enParts[0] || item.exampleEn;
  const plainEn = stripBracketAlternatives(stripWordMarkup(rawEn));
  const rawJp = jpParts[chosenIdx] || jpParts[0] || item.meaningJp;
  const cleanJp = stripWordMarkup(rawJp).replace(/^[―\-–—]+\s*/, '').trim();

  return {
    rawEn: rawEn.replace(/^[―\-–—]+\s*/, '').trim(),
    plainEn: plainEn || stripWordMarkup(rawEn),
    jp: cleanJp || stripWordMarkup(item.meaningJp),
  };
}

export function normalizeGrammarInput(text: string): string {
  let s = text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[,.?!;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [contracted, expanded] of CONTRACTION_EQUIV) {
    const re = new RegExp(`\\b${contracted.replace("'", "\\'")}\\b`, 'g');
    s = s.replace(re, expanded);
  }
  return s.replace(/\s+/g, ' ').trim();
}

export function isGrammarTextEquivalent(userInput: string, expected: string, extraAccepted: string[] = []): boolean {
  const normUser = normalizeGrammarInput(userInput);
  if (!normUser) return false;
  if (normUser === normalizeGrammarInput(expected)) return true;
  return extraAccepted.some(alt => normalizeGrammarInput(alt) === normUser);
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function extractEndingPunctuation(sentence: string): { body: string; punct: string } {
  const match = sentence.match(/^(.+?)([.?!]+)$/);
  if (match) {
    return { body: match[1].trim(), punct: match[2] };
  }
  return { body: sentence.trim(), punct: '' };
}

function tokenizeSentenceForScramble(sentence: string): { tokens: string[]; punct: string } {
  const { body, punct } = extractEndingPunctuation(sentence);
  const rawTokens = body.split(/\s+/).filter(Boolean);
  return { tokens: rawTokens, punct };
}

function matchCasing(template: string, candidate: string): string {
  if (!template || !candidate) return candidate;
  const trimmed = candidate.trim();
  if (!trimmed) return trimmed;
  if (template[0] === template[0].toUpperCase() && template[0] !== template[0].toLowerCase()) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }
  return trimmed.toLowerCase();
}

/**
 * Chapter-aware regex extractors so even without `**...**` markup,
 * cloze questions blank out the actual grammar target of each chapter!
 */
const CHAPTER_BLANK_PATTERNS: Record<GrammarTopicId, RegExp[]> = {
  ch01_sentence_types: [
    /,\s+(isn't it|does he|aren't they)\?/i,
    /^(Didn't you|Don't be|Let's|What a|How(?=\s+\w+)|Isn't|Doesn't)\b/,
    /^(Is|Can|Does|Who|What|When)\b/,
    /\b(is not|is|cannot|can|know)\b/i,
  ],
  ch02_sentence_structure: [
    /\b(discussed|explained|remained|became|looks|smiled|begins|started|bought|asked|made|keep|call|found|feel|give|got)\b/i,
    /\b(easily|easy|silent|clean|happy|interesting)\b/i,
    /\b(There)\b/,
  ],
  ch03_tenses_basic: [
    /\bif\s+\w+\s+(rains)\b/i,
    /\b(will be flying|will be leaving|was watching|were always quarreling|going to rain|going to see|making|looking)\b/i,
    /\b(rains|moves|goes|spent|will turn|begin|was|has)\b/i,
  ],
  ch04_perfect: [
    /\b(will have finished|will have lived|had already finished|had been raining|hadn't seen|has been absent|been traveling|have visited|have lived|has just left|had known|had bought)\b/i,
    /\b(since|until|for)\b/i,
    /\b(lost)\b/i,
  ],
  ch05_modals: [
    /\b(must have rained|may have left|can't have gone|cannot have gone|should have called|ought to have called|don't have to|had better|would rather|used to|ought to|may well|may as well|only have to)\b/i,
    /\b(must be|can't be|may be|wouldn't|should|must|might|could|would|shall|won't|can|may|will)\b/i,
  ],
  ch06_passive: [
    /\b(covered with|surprised at|known to|spoken to|is being cleaned|has already been decided|will be held|can be seen|said to be|is widely read|was painted|are spoken|were killed|weren't invited|was given|are called)\b/i,
    /\b(was \w+ \w+|published|found)\b/i,
  ],
  ch07_infinitives: [
    /\b(seems to have been|in order to|so as to|not to hear|not to stay|seems to be|needs to be|to write with|too shy to|enough to|to be|to read|to solve|to study|to win|to go|to see|to find|to tell|to sit|to buy|to come|to visit)\b/i,
    /\b(?:made|let|have|saw|heard)\s+\w+\s+(cross|say|clean|use|carry)\b/i,
    /\b(to \w+)\b/i,
  ],
  ch08_gerunds: [
    /(?:looking forward to|used to)\s+(seeing|eating)\b/i,
    /(?:cannot help|no use|feel like|avoid|enjoyed|finished|before|of|for)\s+(admiring|hiding|studying|calling|talking|reading|going|being|not coming)\b/i,
    /\b(being treated|having been|Remember\s+to\s+change|remember\s+changing|worth reading|no knowing|On seeing|prevented us from going|making|mending|Recycling|getting up|buying|to buy)\b/i,
    /\b(\w+ing)\b/i,
  ],
  ch09_participles: [
    /\b(Not knowing|Having had|Speaking of|being sick)\b/i,
    /\b(Smiling|Raising|Seeing|Feeling|Written)\b/,
    /\b(surrounded|understood|repaired|stolen|barking|waving|painted|lost|crying|running|closed|standing|called|rolled)\b/i,
    /\b(\w+ing|\w+ed)\b/i,
  ],
  ch10_relatives: [
    /\b(at which|whoever|whichever|whatever|whenever|wherever|however)\b/i,
    /\b(whose|whom|which|who|where|when|why|how|what)\b/i,
    /\b(that|as)\b/i,
  ],
  ch11_comparison: [
    /\b(no more than|no less than|not more than|not less than|no more|no less|at most|at least|not so much|all the better|by far|superior to|more shy than|second largest|as old as|as fast as|the taller|The higher|higher and higher|much better)\b/i,
    /\b(most interesting|most popular|more popular|more precious|fastest|heavier|earlier|deepest|smallest|cleverer|less|than|as)\b/i,
  ],
  ch12_subjunctive: [
    /\b(were not for|had not been for|were to offer|should need|had been|had prepared|had seen|Had I known|wouldn't have made|would not have thrown|could have bought)\b/i,
    /\b(be given|resign)\b/i,
    /\b(would call|could fly|knew|were|went)\b/i,
  ],
  ch13_tense_speech: [
    /\b(would leave|who she was|had been|not to shut|to shut|has been|was)\b/i,
    /\b(if|liked|is)\b/i,
  ],
  ch14_negation: [
    /\b(anything but|nothing but|cannot be too|Not all|not always|the last|neither|hardly|scarcely|rarely|seldom|without|failed to|afraid not|either|never|none|no)\b/i,
  ],
  ch15_emphasis_inversion: [
    /\b(Never have I|Little did I|Neither have I|So am I|Tired as he was|if possible|if any|after all|as far as|on earth|at all)\b/i,
    /\b(very|does|that)\b/i,
  ],
  ch16_inanimate_nominal: [
    /\b(enabled us to|prevented you from|reminds me of|make you feel|take you|happy to hear|invention)\b/i,
    /\b(says|good|sleep)\b/i,
  ],
  ch17_conjunctions: [
    /\b(no sooner|not only|as soon as|as far as|as long as|in case|even if|although|though|unless|because|neither|either|both|while|until|till|since|once|when|such|nor|for|but|or|and|so|if)\b/i,
  ],
  ch18_prepositions: [
    /\b(in spite of|instead of|by means of|according to|out of|between|among|behind|beside|during|across|through|against|around|above|below|toward|towards|within|until|till|along|into|near|from|with|for|by|on|at|in|to)\b/i,
  ],
  ch19_interrogatives: [
    /\b(who that tall man is|where I left|what this is|How did you like|How come|What do you think)\b/i,
    /\b(Whose|Which|Where|When|Why|Who|What|How|like)\b/i,
  ],
  ch20_nouns: [
    /\b(made from|slices of|information and advice|difficulties|furniture|glasses|of Tom's|little|much|are|is)\b/i,
  ],
  ch21_articles: [
    /\b(so glorious a|such a|The young|by the liter|by the hand|not a)\b/i,
    /\b(Dinner|captain|the|a)\b/i,
  ],
  ch22_pronouns: [
    /\b(the others|the other|another|So he is|herself|himself|yourself|anything|something|neither|either|ones|one|none|both|each|mine|hers|others|that|all|some|any|little|much|so|not|It)\b/i,
  ],
  ch23_adjectives: [
    /\b(something wrong|Hundreds of|a few|few|a little|little|full of|new gold|present|many|much|early)\b/i,
  ],
  ch24_adverbs: [
    /\b(large enough|something wrong|Fortunately|However|usually|always|often|never|before|since|soon|ago)\b/i,
  ],
};

function findFirstSpanMatch(sentence: string, regexes: RegExp[]): { start: number; end: number; matchText: string } | null {
  for (const re of regexes) {
    const m = re.exec(sentence);
    if (!m) continue;
    // Prefer capture group 1 if the regex has a capture group so surrounding context stays outside the blank!
    if (m[1]) {
      const subOffset = m[0].indexOf(m[1]);
      if (subOffset >= 0) {
        return {
          start: m.index + subOffset,
          end: m.index + subOffset + m[1].length,
          matchText: m[1],
        };
      }
    }
    return {
      start: m.index,
      end: m.index + m[0].length,
      matchText: m[0],
    };
  }
  return null;
}

/**
 * Generates tricky inflection/grammar/syntax distractors tailored dynamically
 * to English verb forms, gerunds, infinitives, participles, voice, tense, and syntax.
 */
function generateDynamicGrammarDistractors(
  target: string,
  blankedSentence: string,
  topicId?: GrammarTopicId
): string[] {
  const out: string[] = [];
  const lower = target.trim().toLowerCase();
  const isPluralOrBasePronounAfter = /\b(people|students|they|we|you)\s+\(\s*______\s*\)/i.test(blankedSentence);
  const blankIdx = blankedSentence.indexOf('( ______ )');
  const beforeBlank = blankIdx >= 0 ? blankedSentence.slice(0, blankIdx).trim().toLowerCase() : '';
  const afterBlank = blankIdx >= 0 ? blankedSentence.slice(blankIdx + '( ______ )'.length).trim().toLowerCase() : '';

  const pushUnique = (cand: string) => {
    const cleaned = cand.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    const cased = matchCasing(target, cleaned);
    if (normalizeGrammarInput(cased) === normalizeGrammarInput(target)) return;
    if (out.some(existing => normalizeGrammarInput(existing) === normalizeGrammarInput(cased))) return;
    out.push(cased);
  };

  // 1. Subjunctive / conditional multi-word phrases
  if (/^(had i known|if i knew)$/i.test(lower)) {
    ['If I knew', 'Did I know', 'Should I know', 'Have I known'].forEach(pushUnique);
  } else if (/^(must|may|can't|cannot|should|would|could|ought to)\s+have\s+([a-z]+)$/i.test(lower)) {
    const m = lower.match(/^([a-z']+(?:\s+to)?)\s+have\s+([a-z]+)$/i);
    if (m) {
      const aux = m[1];
      const pp = m[2];
      const irr = IRREGULAR_BY_FORM.get(pp);
      const baseV = irr ? irr.base : pp.replace(/(ed|en)$/, '');
      if (aux !== 'must') pushUnique(`must have ${pp}`);
      if (aux !== 'should') pushUnique(`should have ${pp}`);
      if (aux !== 'may') pushUnique(`may have ${pp}`);
      if (aux !== "can't" && aux !== 'cannot') pushUnique(`can't have ${pp}`);
      pushUnique(`${aux} ${baseV}`);
    }
  } else if (/^(will|would|had|has|have)\s+(?:already\s+|just\s+)?been\s+([a-z]+ing)$/i.test(lower)) {
    const m = lower.match(/^([a-z]+)\s+(?:already\s+|just\s+)?been\s+([a-z]+ing)$/i);
    if (m) {
      pushUnique(`${m[1]} be ${m[2]}`);
      pushUnique(`${m[1]} ${m[2]}`);
      pushUnique(`is ${m[2]}`);
      pushUnique(`was ${m[2]}`);
    }
  } else if (/^(is|are|was|were)\s+(?:widely\s+|usually\s+|being\s+)?([a-z]+)$/i.test(lower)) {
    const m = lower.match(/^(is|are|was|were)\s+(?:widely\s+|usually\s+|being\s+)?([a-z]+)$/i);
    if (m) {
      const beV = m[1];
      const pp = m[2];
      const irr = IRREGULAR_BY_FORM.get(pp);
      const baseV = irr ? irr.base : pp.replace(/ed$/, '');
      const ingV = irr ? irr.ing : `${baseV}ing`;
      const pastV = irr ? irr.past.split('/')[0].trim() : pp;
      pushUnique(`${beV} ${ingV}`);
      pushUnique(`${beV} being ${pp}`);
      pushUnique(pastV);
      pushUnique(`has ${pp}`);
    }
  } else if (/^not\s+to\s+([a-z]+)$/i.test(lower)) {
    const v = lower.replace(/^not\s+to\s+/i, '');
    pushUnique(`to not ${v}`);
    pushUnique(`not ${v}ing`);
    pushUnique(`not ${v}`);
  } else if (/^to\s+([a-z]+)(?:\s+with)?$/i.test(lower)) {
    const vMatch = lower.match(/^to\s+([a-z]+)(\s+with)?$/i);
    if (vMatch) {
      const v = vMatch[1];
      const tail = vMatch[2] || '';
      const irr = IRREGULAR_BY_FORM.get(v);
      const ing = irr ? irr.ing : v.endsWith('e') && !v.endsWith('ee') ? `${v.slice(0, -1)}ing` : `${v}ing`;
      const pp = irr ? irr.pp.split('/')[0].trim() : v.endsWith('e') ? `${v}d` : `${v}ed`;
      pushUnique(`${ing}${tail}`);
      pushUnique(`${v}${tail}`);
      pushUnique(`${pp}${tail}`);
      if (tail) pushUnique(`to ${v}`);
    }
  }

  // 2. Single-word irregular or regular verb/participle/gerund morphology
  const isSingleAlpha = /^[a-zA-Z]+$/.test(lower);
  if (isSingleAlpha) {
    const irr = IRREGULAR_BY_FORM.get(lower);
    if (irr) {
      const forms = [
        irr.base,
        irr.ing,
        ...irr.past.split('/').map(s => s.trim()),
        ...irr.pp.split('/').map(s => s.trim()),
        `to ${irr.base}`,
      ];
      for (const f of forms) {
        if (f.toLowerCase() !== lower) pushUnique(f);
      }
      // Special Ch3 conditional `If it (rains)` -> `will rain` trap
      if (/\bif\s+\w+$/.test(beforeBlank) || /\bwhen\s+\w+$/.test(beforeBlank)) {
        pushUnique(`will ${irr.base}`);
      }
    }

    // Adjective/Adverb `easy` vs `easily` or `-ly`
    if (lower.endsWith('ily') || lower.endsWith('ly')) {
      const adjBase = lower.endsWith('ily') ? `${lower.slice(0, -3)}y` : lower.slice(0, -2);
      if (adjBase.length >= 3) {
        pushUnique(adjBase);
        pushUnique(`more ${lower}`);
        pushUnique(`${adjBase}er`);
      }
    }

    // Present participle `-ing`
    if (lower.endsWith('ing') && lower.length >= 5) {
      let stem = lower.slice(0, -3);
      if (stem.endsWith('y') && (stem === 'ly' || stem === 'dy' || stem === 'ty')) {
        stem = `${stem[0]}ie`;
      } else if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2] && !/[aeiou]/.test(stem[stem.length - 1])) {
        stem = stem.slice(0, -1);
      } else if (!irr && /(mak|tak|writ|smil|hid|hav|us|giv|com|liv|clos|rais|mov)$/.test(stem)) {
        stem = `${stem}e`;
      }
      pushUnique(`to ${stem}`);
      pushUnique(stem);
      const edForm = irr ? irr.pp.split('/')[0].trim() : stem.endsWith('e') ? `${stem}d` : stem.endsWith('y') && !/[aeiou]y$/.test(stem) ? `${stem.slice(0, -1)}ied` : `${stem}ed`;
      pushUnique(edForm);
      if (/\b(?:to)\s*$/.test(beforeBlank)) {
        // Already checked stem + ed + for doing
        pushUnique(`be ${edForm}`);
      }
    }

    // Past / Past Participle `-ed`
    if (lower.endsWith('ed') && lower.length >= 5 && !irr) {
      const baseGuess =
        lower.endsWith('ied')
          ? `${lower.slice(0, -3)}y`
          : /(smiled|painted|closed|repaired|rolled|surrounded|invited|decided|killed|covered|published|started|discussed|explained|remained|used)/.test(lower)
          ? lower.replace(/(?:ed|d)$/, e => (lower.endsWith('ied') ? e : lower.match(/^(smiled|closed|used|decided|invited)$/) ? 'e' : ''))
          : lower.slice(0, -2);
      const ingForm = baseGuess.endsWith('e') ? `${baseGuess.slice(0, -1)}ing` : `${baseGuess}ing`;
      pushUnique(ingForm);
      pushUnique(`to ${baseGuess}`);
      pushUnique(baseGuess);
      if (/\b(discussed|explained|married|entered|resembled)\b/.test(lower)) {
        if (lower === 'discussed') pushUnique('discussed about');
        if (lower === 'explained') pushUnique('explained me');
      }
    }

    // Bare infinitive or 3rd-person singular in Ch3/Ch7/Ch12
    if (
      topicId === 'ch03_tenses_basic' ||
      topicId === 'ch07_infinitives' ||
      topicId === 'ch12_subjunctive' ||
      topicId === 'ch02_sentence_structure'
    ) {
      if (/\bif\s+\w+$/.test(beforeBlank) || /\bwhen\s+\w+$/.test(beforeBlank)) {
        const bare = lower.endsWith('s') && !lower.endsWith('ss') ? lower.slice(0, -1) : lower;
        pushUnique(`will ${bare}`);
        pushUnique(`${bare}ing`);
        pushUnique(`${bare}ed`);
      } else if (/\b(?:made|let|have|saw|heard|help)\s+\w+$/.test(beforeBlank) || afterBlank.startsWith('my ') || afterBlank.startsWith('the ')) {
        const bare = lower.endsWith('s') && !lower.endsWith('ss') ? lower.slice(0, -1) : lower;
        pushUnique(`to ${bare}`);
        pushUnique(`${bare}ing`);
        if (!irr) pushUnique(`${bare}ed`);
      } else if (lower.endsWith('s') && !lower.endsWith('ss') && lower.length >= 4 && !irr) {
        const bare = lower.endsWith('es') && /(ch|sh|x|s|o)es$/.test(lower) ? lower.slice(0, -2) : lower.slice(0, -1);
        pushUnique(bare);
        pushUnique(`${bare}ing`);
        pushUnique(`will ${bare}`);
      }
    }

    // Comparative `-er` / Superlative `-est`
    if (lower.endsWith('er') && lower.length >= 5 && !['never', 'other', 'her', 'after', 'ever', 'water'].includes(lower)) {
      const root = lower.endsWith('ier') ? `${lower.slice(0, -3)}y` : lower.slice(0, -2);
      pushUnique(`more ${lower}`);
      pushUnique(`${root}est`);
      pushUnique(root);
    } else if (lower.endsWith('est') && lower.length >= 5) {
      const root = lower.endsWith('iest') ? `${lower.slice(0, -4)}y` : lower.slice(0, -3);
      pushUnique(`${root}er`);
      pushUnique(`most ${root}`);
      pushUnique(root);
    }
  }

  // Keep variable referenced cleanly in TS
  void isPluralOrBasePronounAfter;
  return out.slice(0, 5);
}

function pickConfusionDistractors(
  answer: string,
  poolSentences: string[],
  blankedSentence = '',
  topicId?: GrammarTopicId
): string[] {
  const lower = answer.toLowerCase().replace(/[,.?!]/g, '').trim();
  const distractors: string[] = [];

  const tryAdd = (rawCand: string) => {
    const cased = matchCasing(answer, rawCand);
    if (!cased) return;
    if (normalizeGrammarInput(cased) === normalizeGrammarInput(answer)) return;
    if (distractors.some(d => normalizeGrammarInput(d) === normalizeGrammarInput(cased))) return;
    distractors.push(cased);
  };

  // 1. Dynamic syntactic / inflectional traps (infinitive vs gerund vs p.p. vs bare infinitive vs tense)
  const dynamicTraps = generateDynamicGrammarDistractors(answer, blankedSentence, topicId);
  for (const trap of dynamicTraps) {
    tryAdd(trap);
    if (distractors.length >= 3) return distractors;
  }

  // 2. Curated CONFUSION_GROUPS exact match (sorted so shortest/exact groups hit first)
  for (const group of CONFUSION_GROUPS) {
    if (group.includes(lower)) {
      const candidates = shuffleArray(group.filter(w => w !== lower));
      for (const cand of candidates) {
        tryAdd(cand);
        if (distractors.length >= 3) return distractors;
      }
    }
  }

  // 3. Fallback: words of same POS-shape (e.g. ending in -ing / -ed / -ly / similar length) from sentence pool
  const wordCount = answer.trim().split(/\s+/).length;
  const fallbackCandidates = shuffleArray(
    Array.from(
      new Set(
        poolSentences
          .flatMap(s => s.split(/\s+/))
          .map(w => w.replace(/^[("']+|[)"',.?!;:]+$/g, '').trim())
          .filter(w => w.length >= 2 && w.toLowerCase() !== lower && /^[a-zA-Z'’-]+$/.test(w))
      )
    )
  );

  if (wordCount === 1) {
    const sameEndCandidates = fallbackCandidates.filter(c => {
      const cl = c.toLowerCase();
      if (lower.endsWith('ing')) return cl.endsWith('ing');
      if (lower.endsWith('ed')) return cl.endsWith('ed');
      if (lower.endsWith('ly')) return cl.endsWith('ly');
      return Math.abs(c.length - answer.length) <= 3;
    });

    for (const cand of [...sameEndCandidates, ...fallbackCandidates]) {
      if (Math.abs(cand.length - answer.length) <= 4) {
        tryAdd(cand);
        if (distractors.length >= 3) return distractors;
      }
    }
  }

  // 4. Generic safe grammar distractors
  const safePool = [
    'is', 'are', 'was', 'have', 'can', 'will', 'would', 'should',
    'to', 'for', 'in', 'with', 'by', 'until', 'that', 'which',
  ];
  for (const cand of shuffleArray(safePool)) {
    tryAdd(cand);
    if (distractors.length >= 3) break;
  }

  return distractors.slice(0, 3);
}

function buildClozeFromPair(
  rawEn: string,
  plainEn: string,
  poolPlainSentences: string[],
  item?: GrammarSentenceItem
): {
  blankedSentence: string;
  answer: string;
  acceptedAnswers: string[];
  options: string[];
  correctIndex: number;
  isBoldTarget: boolean;
} {
  const topicId = item ? classifyGrammarTopic(item).id : undefined;

  // 1. Prefer explicit `**...**` marker in rawEn
  const cleanRawNoBrackets = stripBracketAlternatives(rawEn);
  const boldMatch = cleanRawNoBrackets.match(/\*\*([^*]+)\*\*/);
  let target = '';
  let blanked = '';
  let isBoldTarget = false;

  if (boldMatch && boldMatch[1].trim()) {
    target = stripWordMarkup(boldMatch[1]).trim();
    isBoldTarget = true;
    let replacedFirst = false;
    blanked = stripWordMarkup(
      cleanRawNoBrackets.replace(/\*\*([^*]+)\*\*/g, (_, inner) => {
        if (!replacedFirst) {
          replacedFirst = true;
          return '( ______ )';
        }
        return inner;
      })
    );
  } else {
    // 2. Chapter-aware smart grammar span extraction
    const chapterRegexes = topicId ? CHAPTER_BLANK_PATTERNS[topicId] : [];
    const spanMatch =
      chapterRegexes.length > 0 ? findFirstSpanMatch(plainEn, chapterRegexes) : null;

    if (spanMatch && spanMatch.matchText.trim()) {
      target = spanMatch.matchText.trim();
      blanked = `${plainEn.slice(0, spanMatch.start)}( ______ )${plainEn.slice(spanMatch.end)}`;
    } else {
      // Fallback: meaningful verb / preposition / modal / conjunction token (skip trivial 'I'/'my' when alternatives exist)
      const words = plainEn.split(/\s+/).filter(Boolean);
      const secondaryPriority = new Set([
        'is', 'are', 'was', 'were', 'have', 'has', 'had', 'can', 'could', 'will', 'would',
        'should', 'must', 'may', 'might', 'who', 'which', 'whom', 'whose', 'where', 'when',
        'although', 'though', 'unless', 'because', 'since', 'while', 'during', 'until', 'by',
        'between', 'among', 'despite', 'neither', 'either', 'hardly', 'rarely', 'seldom',
      ]);
      let targetIdx = words.findIndex(w =>
        secondaryPriority.has(w.replace(/[,.?!;:]/g, '').toLowerCase())
      );

      if (targetIdx === -1) {
        let bestScore = -1;
        for (let i = 0; i < words.length; i++) {
          const cleanToken = words[i].replace(/[,.?!;:]/g, '');
          if (cleanToken.length >= 3 && i > 0) {
            const score = cleanToken.length;
            if (score > bestScore) {
              bestScore = score;
              targetIdx = i;
            }
          }
        }
      }

      if (targetIdx === -1) targetIdx = Math.max(0, words.length - 1);

      const rawToken = words[targetIdx] || '';
      const trailingPunct = rawToken.match(/([,.?!;:]+)$/)?.[1] || '';
      target = rawToken.replace(/[,.?!;:]+$/, '');
      blanked = words
        .map((w, idx) => (idx === targetIdx ? `( ______ )${trailingPunct}` : w))
        .join(' ');
    }
  }

  const distractors = pickConfusionDistractors(target, poolPlainSentences, blanked, topicId);
  const options = shuffleArray([target, ...distractors]);
  const correctIndex = options.indexOf(target);

  const acceptedAnswers = [target];
  const lower = target.toLowerCase();
  for (const [c, exp] of CONTRACTION_EQUIV) {
    if (lower === c) acceptedAnswers.push(exp);
    if (lower === exp) acceptedAnswers.push(c);
  }

  return {
    blankedSentence: blanked,
    answer: target,
    acceptedAnswers,
    options,
    correctIndex,
    isBoldTarget,
  };
}

/**
 * Generates 3 subtle grammatical-error / lookalike English trap sentences derived
 * directly from `plainEn` for `translation_mcq` (`jp_to_en`).
 */
function buildTrickyEnglishSentenceDistractors(
  plainEn: string,
  item: GrammarSentenceItem,
  sameChapterPool: GrammarSentenceItem[]
): string[] {
  const results: string[] = [];
  const normTarget = normalizeGrammarInput(plainEn);

  const addMutation = (candidate: string) => {
    const cleaned = candidate.replace(/\s+/g, ' ').replace(/\s+([,.?!;:])/g, '$1').trim();
    if (!cleaned || cleaned === plainEn) return;
    const normCand = normalizeGrammarInput(cleaned);
    if (!normCand || normCand === normTarget) return;
    if (results.some(r => normalizeGrammarInput(r) === normCand)) return;
    results.push(cleaned);
  };

  // Targeted trap mutations matching classic grammar pitfalls across all 24 chapters
  const mutations: Array<() => string | null> = [
    // Ch3/Ch17 time/condition will-trap & modal shift
    () => /\b(If|When|Before|Until|Unless)\s+([a-zA-Z']+)\s+(rain|snow|come|go|arrive|leave|begin|start|get|meet)s\b/i.test(plainEn)
      ? plainEn.replace(/\b(If|When|Before|Until|Unless)\s+([a-zA-Z']+)\s+([a-z]+)s\b/i, '$1 $2 will $3')
      : null,
    () => /\bIf\s+[a-zA-Z']+\s+[a-z]+s\b.*\bwe'll\b/i.test(plainEn)
      ? plainEn.replace(/\bwe'll\b/, "we'd")
      : null,
    () => /\bgo by (taxi|bus|train|car|bike|air|plane)\b/i.test(plainEn)
      ? plainEn.replace(/\bgo by (taxi|bus|train|car|bike|air|plane)\b/i, 'go on $1')
      : null,
    // Look forward to / be used to + V traps
    () => /\b(looking forward to|used to)\s+([a-z]+)ing\b/i.test(plainEn)
      ? plainEn.replace(/\b(looking forward to|used to)\s+([a-z]+)ing\b/i, '$1 $2')
      : null,
    () => /\b(looking forward to)\s+([a-z]+ing)\b/i.test(plainEn)
      ? plainEn.replace(/\blooking forward to\s+([a-z]+ing)\b/i, 'looking forward $1')
      : null,
    () => /\b(looking forward to)\s+([a-z]+)ing\b/i.test(plainEn)
      ? plainEn.replace(/\blooking forward to\s+([a-z]+)ing\b/i, 'looking forward for $1ing')
      : null,
    // Causative/perception bare infinitive -> to-infinitive or -ing trap
    () => /\b(made|let|have|saw|heard)\s+(me|him|her|us|them|someone|a dog)\s+(cross|say|clean|use|carry|swim)\b/i.test(plainEn)
      ? plainEn.replace(/\b(made|let|have|saw|heard)\s+(me|him|her|us|them|someone|a dog)\s+([a-z]+)\b/i, '$1 $2 to $3')
      : null,
    () => /\b(made|let|have|saw|heard)\s+(me|him|her|us|them|someone|a dog)\s+(cross|say|clean|use|carry|swim)\b/i.test(plainEn)
      ? plainEn.replace(/\b(made|let|have|saw|heard)\s+(me|him|her|us|them|someone|a dog)\s+([a-z]+)\b/i, '$1 $2 $3ing')
      : null,
    // not to V -> to not V trap
    () => /\bnot to ([a-z]+)\b/.test(plainEn) ? plainEn.replace(/\bnot to ([a-z]+)\b/, 'to not $1') : null,
    () => /\bto ([a-z]+)\b/.test(plainEn) ? plainEn.replace(/\bto ([a-z]+)\b/, (_, v) => {
      const irr = IRREGULAR_BY_FORM.get(v.toLowerCase());
      const ing = irr ? irr.ing : v.endsWith('e') && !v.endsWith('ee') ? `${v.slice(0, -1)}ing` : `${v}ing`;
      return ing;
    }) : null,
    // Transitive verb + wrong prep traps (discuss about, explain me)
    () => /\bdiscussed\b/i.test(plainEn) ? plainEn.replace(/\bdiscussed\b/i, 'discussed about') : null,
    () => /\bexplained the problem to the teacher\b/i.test(plainEn)
      ? plainEn.replace(/explained the problem to the teacher/i, 'explained the teacher the problem')
      : null,
    // Subjunctive past / past perfect traps
    () => /\bIf I were\b/.test(plainEn) ? plainEn.replace(/\bIf I were\b/, 'If I am') : null,
    () => /\bIf it were not for\b/.test(plainEn) ? plainEn.replace(/\bIf it were not for\b/, 'If it is not for') : null,
    () => /\bIf it had not been for\b/.test(plainEn) ? plainEn.replace(/\bIf it had not been for\b/, 'If it were not for') : null,
    () => /\bHad I known\b/.test(plainEn) ? plainEn.replace(/\bHad I known\b/, 'If I knew') : null,
    () => /\bwould call\b/.test(plainEn) ? plainEn.replace(/\bwould call\b/, 'will call') : null,
    () => /\bwouldn't have made\b/.test(plainEn) ? plainEn.replace(/\bwouldn't have made\b/, "wouldn't make") : null,
    () => /\bcould fly\b/.test(plainEn) ? plainEn.replace(/\bcould fly\b/, 'can fly') : null,
    () => /\bI wish I were\b/.test(plainEn) ? plainEn.replace(/\bI wish I were\b/, 'I hope I am') : null,
    () => /\bI wish I had\b/.test(plainEn) ? plainEn.replace(/\bI wish I had\b/, 'I wish I have') : null,
    () => /\bas if he were\b/.test(plainEn) ? plainEn.replace(/\bas if he were\b/, 'as if he is') : null,
    () => /\bas if he had seen\b/.test(plainEn) ? plainEn.replace(/\bas if he had seen\b/, 'as if he saw') : null,
    // Modals traps
    () => /\bmust have ([a-z]+)\b/.test(plainEn) ? plainEn.replace(/\bmust have ([a-z]+)\b/, 'should have $1') : null,
    () => /\bmay have ([a-z]+)\b/.test(plainEn) ? plainEn.replace(/\bmay have ([a-z]+)\b/, 'must have $1') : null,
    () => /\bcan't have ([a-z]+)\b|\bcannot have ([a-z]+)\b/.test(plainEn)
      ? plainEn.replace(/\b(?:can't|cannot) have ([a-z]+)\b/, 'must have $1')
      : null,
    () => /\bshould have ([a-z]+)\b|\bought to have ([a-z]+)\b/.test(plainEn)
      ? plainEn.replace(/\b(?:should|ought to) have ([a-z]+)\b/, 'must have $1')
      : null,
    () => /\bmust be\b/.test(plainEn) ? plainEn.replace(/\bmust be\b/, "can't be") : null,
    () => /\bcan't be\b|\bcannot be\b/.test(plainEn) ? plainEn.replace(/\b(?:can't|cannot) be\b/, 'must be') : null,
    () => /\bused to\b/.test(plainEn) ? plainEn.replace(/\bused to\b/, 'was used to') : null,
    () => /\bhad better\b/.test(plainEn) ? plainEn.replace(/\bhad better\b/, 'would rather') : null,
    // Passive / Participle traps
    () => /\bwas spoken to\b/.test(plainEn) ? plainEn.replace(/\bwas spoken to\b/, 'was spoken') : null,
    () => /\bwith his sleeves rolled up\b/.test(plainEn) ? plainEn.replace(/rolled up/, 'rolling up') : null,
    () => /\bwith the water running\b/.test(plainEn) ? plainEn.replace(/running/, 'run') : null,
    () => /\bsurprised at\b/.test(plainEn) ? plainEn.replace(/surprised at/, 'surprised by') : null,
    () => /\bcovered with\b/.test(plainEn) ? plainEn.replace(/covered with/, 'covered by') : null,
    () => /\bknown to\b/.test(plainEn) ? plainEn.replace(/known to/, 'known by') : null,
    () => /^(Smiling|Raising|Seeing|Feeling)\b/.test(plainEn) ? plainEn.replace(/^(Smiling|Raising|Seeing|Feeling)\b/, m => m.replace(/ing$/, 'ed')) : null,
    () => /^Written in\b/.test(plainEn) ? plainEn.replace(/^Written in\b/, 'Writing in') : null,
    // Relatives & Indirect questions
    () => /, which\b/.test(plainEn) ? plainEn.replace(/, which\b/, ', that') : null,
    () => /\bwhose\b/.test(plainEn) ? plainEn.replace(/\bwhose\b/, 'which') : null,
    () => /\bwhom\b/.test(plainEn) ? plainEn.replace(/\bwhom\b/, 'whose') : null,
    () => /\bwhat this is\b/.test(plainEn) ? plainEn.replace(/what this is/, 'what is this') : null,
    () => /\bwho that tall man is\b/.test(plainEn) ? plainEn.replace(/who that tall man is/, 'who is that tall man') : null,
    () => /\bwhere I left\b/.test(plainEn) ? plainEn.replace(/where I left/, 'where did I leave') : null,
    () => /\bwhat I said\b/.test(plainEn) ? plainEn.replace(/what I said/, 'what did I say') : null,
    // Comparisons & Quantifiers
    () => /\bno more than\b/.test(plainEn) ? plainEn.replace(/no more than/, 'no less than') : null,
    () => /\bno more than\b/.test(plainEn) ? plainEn.replace(/no more than/, 'not more than') : null,
    () => /\bno less than\b/.test(plainEn) ? plainEn.replace(/no less than/, 'no more than') : null,
    () => /\bnot more than\b/.test(plainEn) ? plainEn.replace(/not more than/, 'not less than') : null,
    () => /\bnot less than\b/.test(plainEn) ? plainEn.replace(/not less than/, 'no less than') : null,
    () => /\bsuperior to\b/.test(plainEn) ? plainEn.replace(/superior to/, 'superior than') : null,
    () => /\bthan\b/.test(plainEn) ? plainEn.replace(/\bthan\b/, 'as') : null,
    () => /\ba few\b/.test(plainEn) ? plainEn.replace(/\ba few\b/, 'few') : null,
    () => /\bfew\b/.test(plainEn) ? plainEn.replace(/\bfew\b/, 'a few') : null,
    () => /\ba little\b/.test(plainEn) ? plainEn.replace(/\ba little\b/, 'little') : null,
    () => /\blittle\b/i.test(plainEn) ? plainEn.replace(/\blittle\b/i, m => (m[0] === 'L' ? 'Few' : 'a little')) : null,
    // Prepositions & Conjunctions
    () => /\buntil\b|\btill\b/.test(plainEn) ? plainEn.replace(/\b(?:until|till)\b/, 'by') : null,
    () => /\bby (five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|then|now|that time|this time|next\s+\w+|\d+(?::\d+)?)\b/i.test(plainEn)
      ? plainEn.replace(/\bby (five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|then|now|that time|this time|next\s+\w+|\d+(?::\d+)?)\b/i, 'until $1')
      : null,
    () => /\bduring\b/.test(plainEn) ? plainEn.replace(/\bduring\b/, 'while') : null,
    () => /\bwhile\b/.test(plainEn) ? plainEn.replace(/\bwhile\b/, 'during') : null,
    () => /\bbetween\b/.test(plainEn) ? plainEn.replace(/\bbetween\b/, 'among') : null,
    () => /\bamong\b/.test(plainEn) ? plainEn.replace(/\bamong\b/, 'between') : null,
    () => /\bin spite of\b/.test(plainEn) ? plainEn.replace(/in spite of/, 'although') : null,
    () => /\bin spite of\b/.test(plainEn) ? plainEn.replace(/in spite of/, 'despite of') : null,
    () => /\bin spite of\b/.test(plainEn) ? plainEn.replace(/in spite of/, 'because of') : null,
    () => /\binstead of\b/.test(plainEn) ? plainEn.replace(/instead of/, 'in spite of') : null,
    () => /\binstead of\b/.test(plainEn) ? plainEn.replace(/instead of/, 'instead for') : null,
    () => /\bThough\b|\bAlthough\b/.test(plainEn) ? plainEn.replace(/\b(?:Though|Although)\b/, 'Despite') : null,
    () => /\bunless\b/.test(plainEn) ? plainEn.replace(/\bunless\b/, 'if') : null,
    () => /\bsuch nice weather\b/.test(plainEn) ? plainEn.replace(/such nice weather/, 'so nice weather') : null,
    () => /\bso glorious a\b/.test(plainEn) ? plainEn.replace(/so glorious a/, 'so a glorious') : null,
    // Negation, Articles, Pronouns, Adverbs
    () => /\bNot all\b/.test(plainEn) ? plainEn.replace(/Not all/, 'None of') : null,
    () => /\bNone of\b/.test(plainEn) ? plainEn.replace(/None of/, 'Not all of') : null,
    () => /\banything but\b/.test(plainEn) ? plainEn.replace(/anything but/, 'nothing but') : null,
    () => /\bnothing but\b/.test(plainEn) ? plainEn.replace(/nothing but/, 'anything but') : null,
    () => /\bthe others\b/.test(plainEn) ? plainEn.replace(/the others/, 'the other') : null,
    () => /\bthe other\b/.test(plainEn) ? plainEn.replace(/the other/, 'another') : null,
    () => /\banother\b/.test(plainEn) ? plainEn.replace(/another/, 'the other') : null,
    () => /\bago\b/.test(plainEn) ? plainEn.replace(/\bago\b/, 'before') : null,
    () => /\bbefore\b/.test(plainEn) ? plainEn.replace(/\bbefore\b/, 'ago') : null,
    // Tag question flip
    () => /, isn't it\?$/.test(plainEn) ? plainEn.replace(/, isn't it\?$/, ", doesn't it?") : null,
    () => /, isn't it\?$/.test(plainEn) ? plainEn.replace(/, isn't it\?$/, ', is it?') : null,
    () => /, does he\?$/.test(plainEn) ? plainEn.replace(/, does he\?$/, ', is he?') : null,
    // Auxiliary / verb tense & agreement universal fallbacks (guard against invalid `must had`, `'ll went`, `a students`)
    () => /\bhas\b/.test(plainEn) && !/\b(?:will|would|may|might|must|should|could|to)\s+has\b/i.test(plainEn)
      ? plainEn.replace(/\bhas\b/, 'had')
      : null,
    () => /(?<!\b(?:will|would|can|could|may|might|must|should|to|'ll|'d))\s+\bhave\b/.test(plainEn)
      ? plainEn.replace(/\bhave\b/, 'had')
      : null,
    () => /\bhad\b/.test(plainEn) ? plainEn.replace(/\bhad\b/, 'have') : null,
    () => /\bis\b/.test(plainEn) ? plainEn.replace(/\bis\b/, 'was') : null,
    () => /\bare\b/.test(plainEn) ? plainEn.replace(/\bare\b/, 'were') : null,
    () => /\bwas\b/.test(plainEn) ? plainEn.replace(/\bwas\b/, 'is') : null,
    () => /\bwere\b/.test(plainEn) ? plainEn.replace(/\bwere\b/, 'are') : null,
    () => /\bwill\b/.test(plainEn) ? plainEn.replace(/\bwill\b/, 'would') : null,
    () => /\bcan\b/.test(plainEn) ? plainEn.replace(/\bcan\b/, 'could') : null,
    () => /\bmay\b/.test(plainEn) ? plainEn.replace(/\bmay\b/, 'must') : null,
    () => /\bshould\b/.test(plainEn) ? plainEn.replace(/\bshould\b/, 'could') : null,
    () => /\bthis\b/i.test(plainEn) ? plainEn.replace(/\bthis\b/i, m => matchCasing(m, 'that')) : null,
    () => /\bthat\b/i.test(plainEn) ? plainEn.replace(/\bthat\b/i, m => matchCasing(m, 'which')) : null,
    () => /\ba\s+([a-z]+)/i.test(plainEn)
      ? plainEn.replace(/\b(a)\s+([a-z]+)/i, (_, art, w) => `${matchCasing(art, 'the')} ${w}`)
      : null,
    () => /\bthe\s+([a-z]+)/i.test(plainEn)
      ? plainEn.replace(/\b(the)\s+([a-z]+)/i, (full, art, w) => {
          const lower = w.toLowerCase();
          if (
            lower.endsWith('s') ||
            /^(?:children|people|men|women|teeth|feet|mice|geese|police|water|milk|money|advice|information|weather|bad|good|great|rain|snow|time|music|work|fun|english|japanese|french|poor|rich|elderly|british|united|pacific|sun|earth|moon)$/.test(lower)
          ) {
            return full;
          }
          return `${matchCasing(art, 'a')} ${w}`;
        })
      : null,
    () => /\bin\b/.test(plainEn) && !/\b(?:in spite of|instead of|in case|in order)\b/i.test(plainEn)
      ? plainEn.replace(/\bin\b/, 'at')
      : null,
    () => /\bat\b/.test(plainEn) ? plainEn.replace(/\bat\b/, 'on') : null,
    () => /\bon\b/.test(plainEn) ? plainEn.replace(/\bon\b/, 'in') : null,
    () => /\bfor\b/.test(plainEn) ? plainEn.replace(/\bfor\b/, 'to') : null,
    () => /\bof\b/.test(plainEn) && !/\b(?:in spite of|instead of|out of|by means of)\b/i.test(plainEn)
      ? plainEn.replace(/\bof\b/, 'for')
      : null,
    () => /\bmy\b/i.test(plainEn) ? plainEn.replace(/\bmy\b/i, m => matchCasing(m, 'your')) : null,
    () => /\bhis\b/i.test(plainEn) ? plainEn.replace(/\bhis\b/i, m => matchCasing(m, 'her')) : null,
    () => /\bher\b/i.test(plainEn) ? plainEn.replace(/\bher\b/i, m => matchCasing(m, 'his')) : null,
    () => /\bI'll\s+be\b/.test(plainEn) ? plainEn.replace(/\bI'll\s+be\b/, "I'm") : null,
    () => /\bI'll\s+be\b/.test(plainEn) ? plainEn.replace(/\bI'll\s+be\b/, 'I would be') : null,
    // Polarity / irregular verb shift for ultra-short sentences (skips tokens after modals/`'ll`/`to`/`didn't`)
    () => {
      const tokens = plainEn.split(/\s+/);
      for (let i = 0; i < tokens.length; i++) {
        const prev = (tokens[i - 1] || '').toLowerCase();
        if (/(?:'ll|'d|'ve|'m|'re|will|would|can|could|may|might|must|should|shall|to|do|does|did|don't|doesn't|didn't|is|are|was|were|have|has|had)$/.test(prev)) {
          continue;
        }
        const clean = tokens[i].replace(/[,.?!;:]+$/, '').toLowerCase();
        const punct = tokens[i].match(/[,.?!;:]+$/)?.[0] || '';
        const irr = IRREGULAR_BY_FORM.get(clean);
        if (irr && irr.base !== clean) {
          const copy = [...tokens];
          copy[i] = matchCasing(tokens[i], irr.base) + punct;
          return copy.join(' ');
        }
        if (clean.endsWith('ed') && clean.length >= 5) {
          const copy = [...tokens];
          const base = /^(smiled|admired|closed|used|decided|invited|liked|hoped|saved)$/.test(clean)
            ? clean.slice(0, -1)
            : clean.endsWith('ied')
            ? `${clean.slice(0, -3)}y`
            : clean.slice(0, -2);
          copy[i] = `didn't ${base}${punct}`;
          return copy.join(' ');
        }
      }
      return null;
    },
    () => {
      const tokens = plainEn.split(/\s+/);
      for (let i = 0; i < tokens.length; i++) {
        const prev = (tokens[i - 1] || '').toLowerCase();
        if (/(?:'ll|'d|'ve|will|would|can|could|may|might|must|should|shall|to|do|does|did|don't|doesn't|didn't|is|are|was|were|have|has|had)$/.test(prev)) {
          continue;
        }
        const clean = tokens[i].replace(/[,.?!;:]+$/, '').toLowerCase();
        const punct = tokens[i].match(/[,.?!;:]+$/)?.[0] || '';
        const irr = IRREGULAR_BY_FORM.get(clean);
        if (irr) {
          const alt = irr.past.split('/')[0].trim();
          if (alt !== clean) {
            const copy = [...tokens];
            copy[i] = matchCasing(tokens[i], alt) + punct;
            return copy.join(' ');
          }
          const copy = [...tokens];
          copy[i] = `has ${irr.pp.split('/')[0].trim()}${punct}`;
          return copy.join(' ');
        }
      }
      return null;
    },
    () => /\bdoesn't\b/.test(plainEn) ? plainEn.replace(/\bdoesn't\b/, "didn't") : null,
    () => /\bdidn't\b/.test(plainEn) ? plainEn.replace(/\bdidn't\b/, "doesn't") : null,
    () => /\bdon't\b/.test(plainEn) ? plainEn.replace(/\bdon't\b/, "didn't") : null,
  ];

  for (const fn of shuffleArray(mutations)) {
    const mutated = fn();
    if (mutated) {
      addMutation(mutated);
      if (results.length >= 3) return results;
    }
  }

  // Fallback: same-chapter sentences of closest character length
  const sortedSameChapter = shuffleArray(sameChapterPool.filter(s => s.id !== item.id)).sort(
    (a, b) =>
      Math.abs(pickPrimaryPair(a).plainEn.length - plainEn.length) -
      Math.abs(pickPrimaryPair(b).plainEn.length - plainEn.length)
  );
  for (const cand of sortedSameChapter) {
    const text = pickPrimaryPair(cand).plainEn;
    addMutation(text);
    if (results.length >= 3) break;
  }

  return results.slice(0, 3);
}

/**
 * Removes explanatory literal/meta hints like `［←...］`, `［...→］`, `［程度］` from
 * `translation_mcq` (`en_to_jp`) option labels so learners cannot guess by bracket formatting.
 */
function cleanGrammarJpForMcq(jp: string): string {
  return jp
    .replace(/［[^］]*→］/g, '')
    .replace(/［←[^］]*］/g, '')
    .replace(/［＝[^］]*］/g, '')
    .replace(/［=[^］]*］/g, '')
    .replace(
      /［(?:程度|結果|過去|現在完了|諺|比喩|条件|現在|未来|推量|仮定|理由|譲歩|様態|可能性|義務|許可)］/g,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

const JP_SENTENCE_LEXICAL_SWAPS: Array<[string, string]> = [
  ['背の高いほう', '背の低いほう'],
  ['最も', '2番目に'],
  ['一番', '2番目に'],
  ['明日', '昨日'],
  ['今日', '昨日'],
  ['今夜', '昨夜'],
  ['今週', '来週'],
  ['来月', '先月'],
  ['来年', '昨年'],
  ['いつも', 'ときどき'],
  ['毎日', 'たまに'],
  ['すでに', 'まだ'],
  ['1週間前', '1週間後'],
  ['高い', '低い'],
  ['大きい', '小さい'],
  ['広い', '狭い'],
  ['多い', '少ない'],
  ['早い', '遅い'],
  ['新しい', '古い'],
  ['よい', '悪い'],
  ['良い', '悪い'],
  ['好き', '嫌い'],
  ['じょうず', 'へた'],
  ['得意', '苦手'],
  ['忙しい', '暇'],
  ['難しい', '易しい'],
  ['強い', '弱い'],
  ['重い', '軽い'],
  ['近い', '遠い'],
  ['安全な', '危険な'],
  ['重要な', '些細な'],
  ['借りた', '貸した'],
  ['借りる', '貸す'],
  ['もらった', 'あげた'],
  ['もらう', 'あげる'],
  ['くれた', 'あげた'],
  ['教えた', '教わった'],
  ['始めた', '終えた'],
  ['買った', '売った'],
  ['忘れた', '思い出した'],
  ['見つけた', 'なくした'],
  ['開けた', '閉めた'],
  ['入った', '出た'],
  ['兄', '弟'],
  ['姉', '妹'],
  ['のために', 'のせいで'],
  ['てくださって', 'てあげて'],
  ['てくれて', 'てもらって'],
  ['てくれます', 'てあげます'],
  ['てくれた', 'てあげた'],
  ['ることができる', 'ることになっている'],
  ['したい', 'してほしい'],
  ['つもりです', 'はずです'],
];

/**
 * Generates 3 subtle, sentence-internal trap Japanese translations derived directly from `jp`
 * (negation partial/total, modal certainty/regret, tense/aspect, voice, comparison, conditionals,
 * politeness/mood polarity, and natural lexical/temporal nuance swaps) for `translation_mcq` (`en_to_jp`).
 */
function buildTrickyJapaneseMeaningDistractors(
  plainEn: string,
  jp: string,
  item: GrammarSentenceItem,
  sameChapterPool: GrammarSentenceItem[]
): string[] {
  const cleanJp = cleanGrammarJpForMcq(jp);
  const results: string[] = [];
  const normTarget = normalizeGrammarInput(cleanJp);

  const addMutation = (cand: string) => {
    const cleaned = cand.replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned === cleanJp) return;
    if (normalizeGrammarInput(cleaned) === normTarget) return;
    if (results.some(r => normalizeGrammarInput(r) === normalizeGrammarInput(cleaned))) return;
    results.push(cleaned);
  };

  // Ordered grammar-specific Japanese nuance traps on the clean target translation
  const jpTransforms: Array<() => string | null> = [
    // Negation: Partial vs Total
    () =>
      cleanJp.includes('全員') && cleanJp.includes('わけではない')
        ? cleanJp.replace(/全員.*わけではない/, '1人も出席していない')
        : null,
    () =>
      cleanJp.includes('1人も') && cleanJp.includes('ない')
        ? cleanJp.replace(/1人も/, '全員が').replace(/いない/, 'いるわけではない')
        : null,
    () =>
      cleanJp.includes('とは限りません')
        ? cleanJp.replace(/いつも/, '決して').replace(/とは限りません/, 'いません')
        : null,
    () =>
      cleanJp.includes('ほとんど') && cleanJp.includes('ない')
        ? cleanJp.replace(/ほとんど/, '少しは').replace(/ない/, 'ある')
        : null,
    () =>
      cleanJp.includes('少しは')
        ? cleanJp.replace(/少しは/, 'ほとんど').replace(/(ある|あった|残っている)/, 'ない')
        : null,
    () =>
      cleanJp.includes('決して') && cleanJp.includes('ない')
        ? cleanJp.replace(/決して/, 'たまにしか').replace(/(ない|ません)/, 'ます')
        : null,
    () =>
      cleanJp.includes('ただの') && cleanJp.includes('過ぎない')
        ? cleanJp.replace(/ただの/, '決して').replace(/に過ぎない/, 'ではない')
        : null,
    () =>
      cleanJp.includes('とんでもない')
        ? cleanJp.replace(/とんでもない（.*）/, 'にすぎない')
        : null,

    // Modals: Certainty / Possibility / Obligation / Regret
    () =>
      cleanJp.includes('にちがいない') || cleanJp.includes('にはちがいない')
        ? cleanJp.replace(/に?は?ちがいない/, 'かもしれない')
        : null,
    () =>
      cleanJp.includes('にちがいない') || cleanJp.includes('にはちがいない')
        ? cleanJp.replace(/に?は?ちがいない/, 'はずがない')
        : null,
    () =>
      cleanJp.includes('はずがない')
        ? cleanJp.replace(/はずがない/, 'かもしれない')
        : null,
    () =>
      cleanJp.includes('はずがない')
        ? cleanJp.replace(/はずがない/, 'にちがいない')
        : null,
    () =>
      cleanJp.includes('かもしれない')
        ? cleanJp.replace(/かもしれない/, 'にちがいない')
        : null,
    () =>
      cleanJp.includes('かもしれない')
        ? cleanJp.replace(/かもしれない/, 'はずがない')
        : null,
    () =>
      cleanJp.includes('ばよかったのに') || cleanJp.includes('ばよかった')
        ? cleanJp.replace(/(?:くれれば|おけば|れば)よかった(?:のに)?/, 'たにちがいない')
        : null,
    () =>
      cleanJp.includes('ばよかったのに') || cleanJp.includes('ばよかった')
        ? cleanJp.replace(/(?:くれれば|おけば|れば)よかった(?:のに)?/, 'たかもしれない')
        : null,
    () =>
      cleanJp.includes('なければなりません') ||
      cleanJp.includes('すべきです') ||
      cleanJp.includes('べきである')
        ? cleanJp.replace(
            /しなければなりません|おかなければなりません|するべきです|すべきです|すべきである/,
            'する必要はありません'
          )
        : null,
    () =>
      cleanJp.includes('必要はありません')
        ? cleanJp.replace(/その必要はありません|必要はありません/, 'してはいけません')
        : null,
    () =>
      cleanJp.includes('してはいけません')
        ? cleanJp.replace(/してはいけません/, 'しなくてもかまいません')
        : null,

    // Subjunctive / Conditionals (avoid double 'た'!)
    () =>
      cleanJp.includes('なかったのだが')
        ? cleanJp.replace(/なかったのだが/, 'なかったにちがいない')
        : cleanJp.includes('のだが')
        ? cleanJp.replace(/のだが/, 'たにちがいない')
        : null,
    () =>
      cleanJp.includes('なかったのだが')
        ? cleanJp.replace(/なかったのだが/, 'なかったかもしれない')
        : null,
    () =>
      cleanJp.includes('だろう') && cleanJp.includes('たら')
        ? cleanJp.replace(/していただろう|いただろう/, 'していたはずだ')
        : null,
    () =>
      /もし[^、]*[えけせてねへめれげぜでべ]ば、/.test(cleanJp)
        ? cleanJp
            .replace(/もし([^、]*?)れ?ば、/, 'たとえ$1ても、')
            .replace(/([降帰乗走知])ても/, '$1っても')
        : null,
    () =>
      cleanJp.includes('知っていたら')
        ? cleanJp.replace(/知っていたら/, '知らなかったら')
        : null,

    // Comparison & Quantity idioms
    () =>
      cleanJp.includes('たったの') && cleanJp.includes('しか')
        ? cleanJp.replace(/たったの/, '').replace(/しか返してくれなかった/, 'も返してくれた')
        : null,
    () =>
      cleanJp.includes('せいぜい') && cleanJp.includes('しか')
        ? cleanJp.replace(/せいぜい/, '少なくとも').replace(/しか/, 'は')
        : null,
    () =>
      cleanJp.includes('少なくとも')
        ? cleanJp.replace(/少なくとも/, 'せいぜい')
        : null,
    () =>
      cleanJp.includes('せいぜい')
        ? cleanJp.replace(/せいぜい/, 'たったの')
        : null,
    () =>
      cleanJp.includes('というよりもむしろ')
        ? cleanJp.replace(/というよりもむしろ/, 'と同様に')
        : null,
    () =>
      cleanJp.includes('ほど') && cleanJp.includes('ではない')
        ? cleanJp.replace(/ではない/, 'と同じくらいだ')
        : null,
    () =>
      cleanJp.includes('2番目に')
        ? cleanJp.replace(/2番目に/, '世界で一番')
        : null,
    () =>
      cleanJp.includes('すればするほど')
        ? cleanJp.replace(/すればするほど/, 'するけれども')
        : null,

    // Passive / Causative
    () =>
      cleanJp.includes('された') || cleanJp.includes('られた') || cleanJp.includes('れました')
        ? cleanJp.replace(/された/, 'した').replace(/られた/, 'た').replace(/れました/, 'ました')
        : null,
    () =>
      cleanJp.includes('させた')
        ? cleanJp.replace(/させた/, 'してもらった')
        : null,
    () =>
      cleanJp.includes('してもらった')
        ? cleanJp.replace(/してもらった/, 'させた')
        : null,
    () =>
      cleanJp.includes('盗まれた')
        ? cleanJp.replace(/盗まれた/, '盗んだ')
        : null,

    // Conjunction / Preposition Nuance
    () =>
      cleanJp.includes('にもかかわらず')
        ? cleanJp.replace(/にもかかわらず/, 'のせいで')
        : null,
    () =>
      cleanJp.includes('にもかかわらず')
        ? cleanJp.replace(/にもかかわらず/, 'のおかげで')
        : null,
    () =>
      cleanJp.includes('ない限り')
        ? cleanJp.replace(/ない限り/, 'すればすぐに')
        : null,
    () =>
      cleanJp.includes('まで（ずっと）')
        ? cleanJp.replace(/まで（ずっと）/, 'までには')
        : null,
    () =>
      cleanJp.includes('までには')
        ? cleanJp.replace(/までには/, 'までずっと')
        : null,
    () =>
      cleanJp.includes('（今から）')
        ? cleanJp.replace(/（今から）/, '（その時から）')
        : null,
    () =>
      cleanJp.includes('その時から')
        ? cleanJp.replace(/その時から/, '今から')
        : null,

    // Gerund vs Infinitive remember trap
    () =>
      cleanJp.includes('変更したことを覚えています')
        ? cleanJp.replace(/変更したことを覚えています/, '忘れずに変更するつもりです')
        : null,
    () =>
      cleanJp.includes('変更することを覚えておきなさい')
        ? cleanJp.replace(/変更することを覚えておきなさい/, '変更したことを覚えておきなさい')
        : null,

    // Natural Japanese nuance / clause / tense / polarity / mood traps
    () =>
      /やすい(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/やすい(?=[\u3002．.!！?？\s（]|$)/, 'にくい')
        : null,
    () =>
      /にくい(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/にくい(?=[\u3002．.!！?？\s（]|$)/, 'やすい')
        : null,
    () =>
      cleanJp.includes('ているので、')
        ? cleanJp.replace(/ているので、/, 'ているけれども、')
        : null,
    () =>
      cleanJp.includes('ていないので、')
        ? cleanJp.replace(/ていないので、/, 'ているので、')
        : null,
    () =>
      /(?:ていました|ていた)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:ていました|ていた)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'ていました' ? 'ています' : 'ている'
          )
        : null,
    () =>
      /(?:ていました|ていた)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:ていました|ていた)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'ていました' ? 'ていませんでした' : 'ていなかった'
          )
        : null,
    () =>
      /(?:ています|ている)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:ています|ている)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'ています' ? 'ていました' : 'ていた'
          )
        : null,
    () =>
      /(?:ています|ている)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:ています|ている)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'ています' ? 'ていません' : 'ていない'
          )
        : null,
    () =>
      /したことがあります/.test(cleanJp)
        ? cleanJp.replace(/したことがあります/, 'したことがありません')
        : null,
    () =>
      /ことがあります/.test(cleanJp)
        ? cleanJp.replace(/ことがあります/, 'ことになっています')
        : null,
    () =>
      /(?:でしょう|だろう)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:でしょう|だろう)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'でしょう' ? 'はずがありません' : 'はずがない'
          )
        : null,
    () =>
      /(?:でしょう|だろう)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:でしょう|だろう)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'でしょう' ? 'ませんでした' : 'なかった'
          )
        : null,
    () =>
      /ませんでした(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/ませんでした(?=[\u3002．.!！?？\s（]|$)/, 'ました')
        : null,
    () =>
      /ませんでした(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/ませんでした(?=[\u3002．.!！?？\s（]|$)/, 'ませんでしたか')
        : null,
    () =>
      /ません(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp) &&
      !cleanJp.includes('なければなりません')
        ? cleanJp.replace(/ません(?=[\u3002．.!！?？\s（]|$)/, 'ます')
        : null,
    () =>
      /ました(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/ました(?=[\u3002．.!！?？\s（]|$)/, 'ませんでした')
        : null,
    () =>
      /ました(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/ました(?=[\u3002．.!！?？\s（]|$)/, 'たはずです')
        : null,
    () =>
      /ました(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/ました(?=[\u3002．.!！?？\s（]|$)/, 'たかもしれません')
        : null,
    () =>
      /(?:ですね|ですよ)(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:ですね|ですよ)(?=[\u3002．.!！?？]|$)/, 'ではないですね')
        : null,
    () =>
      /(?:ですね|ですよ)(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:ですね|ですよ)(?=[\u3002．.!！?？]|$)/, 'でしたね')
        : null,
    () =>
      /(?:ですね|ですよ)(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:ですね|ですよ)(?=[\u3002．.!！?？]|$)/, 'でしょうか')
        : null,
    () =>
      /(?<!わけでは|にちがい|かもしれ|はずがな)[た|だ](?=[\u3002．.!！?？\s（]|$)/.test(cleanJp) &&
      !/(?:なかった|わけではない|にちがいない|かもしれない|はずがない)$/.test(cleanJp.replace(/[。．.!！?？\s]+$/, ''))
        ? cleanJp.replace(/([ただ])(?=[\u3002．.!！?？\s（]|$)/, '$1かもしれない')
        : null,
    () =>
      /(?<!わけでは|にちがい|かもしれ|はずがな)[た|だ](?=[\u3002．.!！?？\s（]|$)/.test(cleanJp) &&
      !/(?:なかった|わけではない|にちがいない|かもしれない|はずがない)$/.test(cleanJp.replace(/[。．.!！?？\s]+$/, ''))
        ? cleanJp.replace(/([ただ])(?=[\u3002．.!！?？\s（]|$)/, '$1にちがいない')
        : null,
    () =>
      /(?<!わけでは|にちがい|かもしれ|はずがな)[た|だ](?=[\u3002．.!！?？\s（]|$)/.test(cleanJp) &&
      !/(?:なかった|わけではない|にちがいない|かもしれない|はずがない)$/.test(cleanJp.replace(/[。．.!！?？\s]+$/, ''))
        ? cleanJp.replace(/([ただ])(?=[\u3002．.!！?？\s（]|$)/, '$1わけではない')
        : null,
    () =>
      /なかった(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/なかった(?=[\u3002．.!！?？\s（]|$)/, 'なかったにちがいない')
        : null,
    () =>
      /なかった(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/なかった(?=[\u3002．.!！?？\s（]|$)/, 'た')
        : null,
    () =>
      /(?:ません|(?<!わけでは|にちがい|かもしれ|はずがな|では)ない)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp) &&
      !/(?:わけではない|にちがいない|かもしれない|はずがない)$/.test(cleanJp.replace(/[。．.!！?？\s]+$/, ''))
        ? cleanJp.replace(/(?:ません|ない)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'ません' ? 'ます' : 'わけではない'
          )
        : null,
    () =>
      /(?:でした|だった)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:でした|だった)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'でした' ? 'ではありませんでした' : 'ではなかった'
          )
        : null,
    () =>
      /(?:でした|だった)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(?:でした|だった)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'でした' ? 'です' : 'だ'
          )
        : null,
    () =>
      /(?<![ん|た|だ])(?:あります|います)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(あります|います)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'あります' ? 'あるかもしれません' : 'いるかもしれません'
          )
        : null,
    () =>
      /(?<![ん|た|だ])(?:あります|います)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(あります|います)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'あります' ? 'ありました' : 'いました'
          )
        : null,
    () =>
      /(?<![ん|た|だ])(?:ます|です)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(ます|です)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'ます' ? 'ませんでした' : 'ではありません'
          )
        : null,
    () =>
      /(?<![ん|た|だ])(?:ます|です)(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/(ます|です)(?=[\u3002．.!！?？\s（]|$)/, m =>
            m === 'ます' ? 'ません' : 'でした'
          )
        : null,
    () =>
      /(?<![ん|た|だ])です(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/です(?=[\u3002．.!！?？\s（]|$)/, 'だったはずです')
        : null,
    () =>
      /(?<![ん|た|だ])だ(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/だ(?=[\u3002．.!！?？\s（]|$)/, 'ではない')
        : null,
    () =>
      /(?<![ん|た|だ])だ(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/だ(?=[\u3002．.!！?？\s（]|$)/, 'だったかもしれない')
        : null,
    () =>
      /(?<![ん|た|だ])だ(?=[\u3002．.!！?？\s（]|$)/.test(cleanJp)
        ? cleanJp.replace(/だ(?=[\u3002．.!！?？\s（]|$)/, 'だったにちがいない')
        : null,
    () =>
      /なさい(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/なさい(?=[\u3002．.!！?？]|$)/, 'てはいけません')
        : null,
    () =>
      /なさい(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/なさい(?=[\u3002．.!！?？]|$)/, 'なくてもかまいません')
        : null,
    () =>
      /てごらん(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/てごらん(?=[\u3002．.!！?？]|$)/, 'てはいけません')
        : null,
    () =>
      /てごらん(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/てごらん(?=[\u3002．.!！?？]|$)/, 'ていましたか')
        : null,
    () =>
      /てください(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/てください(?=[\u3002．.!！?？]|$)/, 'ないでください')
        : null,
    () =>
      /てください(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/てください(?=[\u3002．.!！?？]|$)/, 'てくれませんか')
        : null,
    () =>
      /ですか(?=[\u3002．?？\s]|$)/.test(cleanJp) && plainEn.includes('?')
        ? cleanJp.replace(/ですか(?=[\u3002．?？\s]|$)/, 'ではないのですか')
        : null,
    () =>
      /ですか(?=[\u3002．?？\s]|$)/.test(cleanJp) && plainEn.includes('?')
        ? cleanJp.replace(/ですか(?=[\u3002．?？\s]|$)/, 'でしたか')
        : null,
    () =>
      /ますか(?=[\u3002．?？\s]|$)/.test(cleanJp) && plainEn.includes('?')
        ? cleanJp.replace(/ますか(?=[\u3002．?？\s]|$)/, 'ませんでしたか')
        : null,
    () =>
      /ますか(?=[\u3002．?？\s]|$)/.test(cleanJp) && plainEn.includes('?')
        ? cleanJp.replace(/ますか(?=[\u3002．?？\s]|$)/, 'ませんか')
        : null,
    () =>
      /んだろう(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/んだろう/, 'んだったんだろう')
        : null,
    () =>
      /んだろう(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/んだろう/, 'かと思いましたか')
        : null,
    // Plain dictionary-form verb endings (e.g. ～する。/ ～る。/ ～う。)
    () =>
      /する(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/する(?=[\u3002．.!！?？]|$)/, 'しない')
        : null,
    () =>
      /する(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/する(?=[\u3002．.!！?？]|$)/, 'することになっている')
        : null,
    () =>
      /([うくぐすつぬぶむる])(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/([うくぐすつぬぶむる])(?=[\u3002．.!！?？]|$)/, '$1かもしれない')
        : null,
    () =>
      /([うくぐすつぬぶむる])(?=[\u3002．.!！?？]|$)/.test(cleanJp)
        ? cleanJp.replace(/([うくぐすつぬぶむる])(?=[\u3002．.!！?？]|$)/, '$1つもりだ')
        : null,
  ];

  // Sentence-internal lexical/temporal/role/relation swaps (always keep same topic!)
  for (const [a, b] of JP_SENTENCE_LEXICAL_SWAPS) {
    if (cleanJp.includes(a)) {
      jpTransforms.push(() => cleanJp.replace(a, b));
    } else if (cleanJp.includes(b)) {
      jpTransforms.push(() => cleanJp.replace(b, a));
    }
  }

  for (const fn of jpTransforms) {
    const mutated = fn();
    if (mutated) {
      addMutation(mutated);
      if (results.length >= 3) return results;
    }
  }

  // Last-resort same-chapter fallback (cleanly stripped of hint brackets too)
  const sortedSameChapter = shuffleArray(sameChapterPool.filter(s => s.id !== item.id)).sort(
    (a, b) =>
      Math.abs(pickPrimaryPair(a).jp.length - cleanJp.length) -
      Math.abs(pickPrimaryPair(b).jp.length - cleanJp.length)
  );
  for (const cand of sortedSameChapter) {
    addMutation(cleanGrammarJpForMcq(pickPrimaryPair(cand).jp));
    if (results.length >= 3) break;
  }

  return results.slice(0, 3);
}

/**
 * Generates extra tricky dummy grammar words/forms for printable PDF cloze word banks
 * so students cannot solve the final blanks by elimination.
 */
export function pickGrammarWordBankExtras(
  usedEntries: Array<{ item: GrammarSentenceItem; answer: string; blanked: string }>,
  allPool: GrammarSentenceItem[],
  extraCount = 2
): string[] {
  if (usedEntries.length === 0 || extraCount <= 0) return [];
  const poolPlain = allPool.map(it => pickPrimaryPair(it).plainEn);
  const usedNorms = new Set(usedEntries.map(u => normalizeGrammarInput(u.answer)));
  const extras: string[] = [];

  for (const entry of usedEntries) {
    if (extras.length >= extraCount) break;
    const topicId = classifyGrammarTopic(entry.item).id;
    const candidates = pickConfusionDistractors(entry.answer, poolPlain, entry.blanked, topicId);
    for (const c of candidates) {
      if (extras.length >= extraCount) break;
      const norm = normalizeGrammarInput(c);
      if (c && norm && !usedNorms.has(norm)) {
        usedNorms.add(norm);
        extras.push(c);
        break;
      }
    }
  }

  return extras;
}

function buildMaskHint(answer: string): string {
  return answer
    .split(/\s+/)
    .map(w => {
      const clean = w.replace(/[,.?!;:]/g, '');
      if (clean.length <= 1) return w;
      return `${clean[0]}${'_'.repeat(Math.max(1, clean.length - 1))}`;
    })
    .join(' ');
}

export function generateGrammarQuizQuestions(
  sourceItems: GrammarSentenceItem[],
  allPoolItems: GrammarSentenceItem[],
  mode: GrammarQuizMode,
  count: number
): GrammarQuizQuestion[] {
  if (sourceItems.length === 0) return [];

  const pool = allPoolItems.length >= 4 ? allPoolItems : sourceItems;
  const poolPlainSentences = pool.map(it => pickPrimaryPair(it).plainEn);

  const orderedSource =
    mode === 'cloze_choice' || mode === 'cloze_typing'
      ? [
          ...shuffleArray(sourceItems.filter(it => it.exampleEn.includes('**'))),
          ...shuffleArray(sourceItems.filter(it => !it.exampleEn.includes('**'))),
        ]
      : shuffleArray(sourceItems);

  const selected = orderedSource.slice(0, Math.min(count, orderedSource.length));
  const mixedRotation: ConcreteGrammarQuizType[] = [
    'cloze_choice',
    'scramble',
    'cloze_typing',
    'translation_mcq',
  ];

  // Group pool by chapter for near-miss translation_mcq fallbacks when needed
  const poolByChapter = new Map<GrammarTopicId, GrammarSentenceItem[]>();
  for (const p of pool) {
    const ch = classifyGrammarTopic(p).id;
    const list = poolByChapter.get(ch) || [];
    list.push(p);
    poolByChapter.set(ch, list);
  }

  return selected.map((item, idx) => {
    const concreteType: ConcreteGrammarQuizType =
      mode === 'mixed' ? mixedRotation[idx % mixedRotation.length] : mode;

    const preferBold = concreteType === 'cloze_choice' || concreteType === 'cloze_typing';
    const pair = pickPrimaryPair(item, preferBold);
    const { punct } = extractEndingPunctuation(pair.plainEn);

    if (concreteType === 'scramble') {
      const { tokens, punct: endPunct } = tokenizeSentenceForScramble(pair.plainEn);
      if (tokens.length < 2) {
        const cloze = buildClozeFromPair(pair.rawEn, pair.plainEn, poolPlainSentences, item);
        return {
          id: `gq_${item.id}_${idx}`,
          item,
          type: 'cloze_choice',
          promptJp: pair.jp,
          targetRawEn: pair.rawEn,
          targetPlainEn: pair.plainEn,
          endingPunctuation: endPunct,
          blankedSentence: cloze.blankedSentence,
          blankAnswer: cloze.answer,
          acceptedBlankAnswers: cloze.acceptedAnswers,
          options: cloze.options,
          correctOptionIndex: cloze.correctIndex,
          isBoldMarkerTarget: cloze.isBoldTarget,
        };
      }

      const tiles: ScrambleTile[] = tokens.map((text, tIdx) => ({
        uid: `tile_${item.id}_${idx}_${tIdx}`,
        text,
      }));
      let scrambled = shuffleArray(tiles);
      if (
        scrambled.length > 1 &&
        scrambled.every((t, tIdx) => t.text === tokens[tIdx])
      ) {
        scrambled = [...scrambled.slice(1), scrambled[0]];
      }

      return {
        id: `gq_${item.id}_${idx}`,
        item,
        type: 'scramble',
        promptJp: pair.jp,
        targetRawEn: pair.rawEn,
        targetPlainEn: pair.plainEn,
        endingPunctuation: endPunct,
        scrambleTiles: scrambled,
        correctTokenOrder: tokens,
      };
    }

    if (concreteType === 'cloze_choice' || concreteType === 'cloze_typing') {
      const cloze = buildClozeFromPair(pair.rawEn, pair.plainEn, poolPlainSentences, item);
      return {
        id: `gq_${item.id}_${idx}`,
        item,
        type: concreteType,
        promptJp: pair.jp,
        targetRawEn: pair.rawEn,
        targetPlainEn: pair.plainEn,
        endingPunctuation: punct,
        blankedSentence: cloze.blankedSentence,
        blankAnswer: cloze.answer,
        acceptedBlankAnswers: cloze.acceptedAnswers,
        options: cloze.options,
        correctOptionIndex: cloze.correctIndex,
        hintText: `${buildMaskHint(cloze.answer)} (${cloze.answer.replace(/\s+/g, '').length}文字)`,
        isBoldMarkerTarget: cloze.isBoldTarget,
      };
    }

    if (concreteType === 'translation_mcq') {
      const mcqDirection: 'jp_to_en' | 'en_to_jp' = idx % 2 === 0 ? 'jp_to_en' : 'en_to_jp';
      const correctText =
        mcqDirection === 'jp_to_en' ? pair.plainEn : cleanGrammarJpForMcq(pair.jp);

      const topicId = classifyGrammarTopic(item).id;
      const chapterPool = (poolByChapter.get(topicId) || []).length >= 4
        ? poolByChapter.get(topicId)!
        : pool;

      const distractors =
        mcqDirection === 'jp_to_en'
          ? buildTrickyEnglishSentenceDistractors(pair.plainEn, item, chapterPool)
          : buildTrickyJapaneseMeaningDistractors(pair.plainEn, pair.jp, item, chapterPool);

      const options = shuffleArray([correctText, ...distractors]);
      return {
        id: `gq_${item.id}_${idx}`,
        item,
        type: 'translation_mcq',
        promptJp: pair.jp,
        targetRawEn: pair.rawEn,
        targetPlainEn: pair.plainEn,
        endingPunctuation: punct,
        mcqDirection,
        options,
        correctOptionIndex: options.indexOf(correctText),
      };
    }

    // composition_typing
    const tokens = pair.plainEn.split(/\s+/).filter(Boolean);
    return {
      id: `gq_${item.id}_${idx}`,
      item,
      type: 'composition_typing',
      promptJp: pair.jp,
      targetRawEn: pair.rawEn,
      targetPlainEn: pair.plainEn,
      endingPunctuation: punct,
      hintText: `${tokens.length}語: ${buildMaskHint(pair.plainEn)}`,
    };
  });
}
