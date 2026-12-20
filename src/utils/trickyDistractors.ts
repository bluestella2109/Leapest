import { QuizDifficulty, WordItem } from '../types';
import { parseWordEntries, stripWordMarkup } from './wordFormat';
import { CONFUSABLE_GROUPS } from '../data/referenceData';
import { LEAP_LEXICON_BY_ID } from '../data/leapLexicon';
import {
  CORE_IDIOM_SYNONYM_CLUSTERS,
  CORE_IDIOM_ANTONYM_PAIRS,
  EXTRA_SYNONYM_CLUSTERS,
  EXTRA_ANTONYM_PAIRS,
} from '../data/idiomRelations';
import { SYNTAX_SYNONYM_CLUSTERS, SYNTAX_ANTONYM_PAIRS } from '../data/syntaxRelations';

export type WordDistractorMode =
  | 'en_to_jp'
  | 'jp_to_en'
  | 'example_fill'
  | 'listening'
  | 'survival';

type PosCategory =
  | 'verb'
  | 'noun'
  | 'adj'
  | 'adv'
  | 'prep'
  | 'conj'
  | 'aux'
  | 'pron'
  | 'idiom'
  | 'other';

interface IndexedWord {
  item: WordItem;
  cleanWord: string;
  lowerWord: string;
  firstWord: string;
  wordCount: number;
  length: number;
  pos: PosCategory;
  posDetail: string; // e.g. '他' vs '自'
  enToJpLabel: string;
  jpToEnLabel: string;
  meaningCore: string;
  glossSegments: Set<string>;
  bigrams: Set<string>;
  jpTokens: Set<string>;
  confusables: Set<string>;
  derivatives: Set<string>;
  isPhraseOrSyntax: boolean;
  phraseNormKeys: string[];
  phraseLeadWords: Set<string>;
  phrasePreps: Set<string>;
  phraseFrameTags: Set<string>;
}

interface WordDistractorIndex {
  isPhraseDeck: boolean;
  byId: Map<number, IndexedWord>;
  byLower: Map<string, IndexedWord[]>;
  byPhraseKey: Map<string, IndexedWord[]>;
  byPos: Map<PosCategory, IndexedWord[]>;
  byFirstChar: Map<string, IndexedWord[]>;
  all: IndexedWord[];
}

/**
 * Curated high-frequency school / entrance-exam confusable sets (spelling lookalikes,
 * homophones, minimal pairs, and semantic/usage traps).
 */
const CURATED_CONFUSABLE_SETS: string[][] = [
  ['adapt', 'adopt', 'adept'],
  ['affect', 'effect', 'effort', 'afford'],
  ['complement', 'compliment', 'implement', 'supplement'],
  ['principal', 'principle'],
  ['stationary', 'stationery'],
  ['conscience', 'conscious', 'unconscious'],
  ['economic', 'economical'],
  ['historic', 'historical'],
  ['considerable', 'considerate'],
  ['sensible', 'sensitive'],
  ['industrial', 'industrious'],
  ['respectable', 'respectful', 'respective'],
  ['rise', 'raise', 'arise', 'arouse'],
  ['lie', 'lay'],
  ['defy', 'deny', 'rely', 'reply'],
  ['condemn', 'commend', 'command', 'demand', 'recommend'],
  ['cite', 'site', 'sight'],
  ['precede', 'proceed', 'succeed', 'exceed'],
  ['migrate', 'emigrate', 'immigrate'],
  ['acquire', 'inquire', 'require', 'desire', 'inspire'],
  ['preserve', 'conserve', 'reserve', 'deserve', 'observe', 'serve'],
  ['ensure', 'insure', 'assure', 'secure', 'endure'],
  ['say', 'tell', 'speak', 'talk'],
  ['see', 'look', 'watch', 'stare', 'glare', 'gaze'],
  ['hear', 'listen'],
  ['borrow', 'lend', 'rent', 'owe'],
  ['rob', 'steal'],
  ['prevent', 'avoid', 'protect', 'invent'],
  ['convince', 'persuade', 'convey'],
  ['remember', 'remind', 'recall'],
  ['expect', 'hope', 'wish', 'except', 'accept', 'aspect', 'inspect', 'respect', 'suspect'],
  ['fit', 'suit', 'match'],
  ['cost', 'spend', 'take', 'waste', 'save'],
  ['bring', 'take', 'fetch', 'carry'],
  ['reach', 'arrive', 'achieve'],
  ['discover', 'invent', 'recover', 'uncover', 'deliver'],
  ['customer', 'client', 'guest', 'passenger'],
  ['habit', 'custom', 'costume'],
  ['error', 'mistake', 'fault'],
  ['price', 'fee', 'fare', 'cost', 'wage', 'salary'],
  ['abandon', 'abundant'],
  ['aboard', 'abroad', 'broad', 'board'],
  ['absorb', 'abstain', 'abstract'],
  ['access', 'assess', 'excess', 'process', 'success'],
  ['accident', 'incident', 'evident', 'resident', 'president'],
  ['accurate', 'adequate', 'acute'],
  ['accuse', 'excuse', 'abuse', 'amuse'],
  ['across', 'cross'],
  ['actual', 'mutual', 'factual', 'neutral'],
  ['addition', 'edition'],
  ['admire', 'admit', 'commit', 'submit', 'permit', 'emit', 'omit', 'transmit'],
  ['advantage', 'adventure', 'advance'],
  ['adverse', 'averse', 'diverse', 'reverse'],
  ['advise', 'advice', 'devise', 'revise'],
  ['alter', 'altar', 'utter'],
  ['altogether', 'together'],
  ['angel', 'angle', 'ankle'],
  ['announce', 'pronounce', 'renounce'],
  ['annual', 'manual'],
  ['apart', 'part', 'depart'],
  ['appeal', 'appear'],
  ['apply', 'imply', 'reply', 'supply', 'comply', 'multiply'],
  ['appoint', 'disappoint'],
  ['appreciate', 'estimate', 'evaluate'],
  ['appropriate', 'approximate'],
  ['argue', 'agree', 'urge'],
  ['arrest', 'assist', 'resist', 'insist', 'consist', 'persist', 'exist'],
  ['artificial', 'official', 'superficial', 'beneficial', 'essential', 'potential'],
  ['ashamed', 'afraid'],
  ['aside', 'beside', 'besides'],
  ['assign', 'design', 'resign', 'sign'],
  ['assume', 'consume', 'presume', 'resume'],
  ['attach', 'attack', 'attract'],
  ['attain', 'contain', 'maintain', 'obtain', 'retain', 'sustain'],
  ['attend', 'intend', 'pretend', 'extend', 'tend'],
  ['attitude', 'altitude', 'aptitude', 'gratitude'],
  ['attract', 'abstract', 'contract', 'distract', 'extract', 'subtract'],
  ['attribute', 'contribute', 'distribute'],
  ['available', 'valuable', 'invaluable'],
  ['award', 'reward', 'forward', 'toward'],
  ['bare', 'rare', 'dare', 'spare', 'stare'],
  ['base', 'basis', 'basic'],
  ['bath', 'bathe'],
  ['beat', 'bet', 'bite'],
  ['behave', 'believe', 'relieve'],
  ['bind', 'blind'],
  ['birth', 'breath', 'breathe'],
  ['boast', 'coast', 'toast'],
  ['border', 'order'],
  ['brake', 'break'],
  ['brief', 'chief', 'belief', 'relief', 'grief'],
  ['broadcast', 'forecast'],
  ['bury', 'busy', 'vary'],
  ['cancel', 'cancer', 'conceal', 'reveal'],
  ['capable', 'capital', 'capture'],
  ['career', 'carrier', 'barrier'],
  ['casual', 'causal', 'usual'],
  ['caution', 'auction'],
  ['cease', 'seize', 'ease'],
  ['certain', 'curtain'],
  ['challenge', 'change', 'charge', 'exchange'],
  ['character', 'characteristic'],
  ['chemical', 'mechanical'],
  ['clarify', 'classify', 'justify', 'modify', 'notify', 'qualify', 'satisfy', 'simplify', 'specify', 'verify'],
  ['climate', 'weather'],
  ['cloth', 'clothe', 'clothes'],
  ['coarse', 'course', 'cause', 'source'],
  ['collapse', 'collect', 'collide'],
  ['collect', 'select', 'elect', 'neglect', 'protect', 'detect', 'reflect'],
  ['college', 'colleague', 'cottage'],
  ['combine', 'confine', 'define', 'refine'],
  ['comedy', 'tragedy', 'remedy'],
  ['comfort', 'confirm', 'conform', 'inform', 'perform', 'reform', 'transform'],
  ['commerce', 'commercial'],
  ['common', 'ordinary', 'average'],
  ['companion', 'company', 'campaign'],
  ['compare', 'compete', 'complete', 'complain', 'compel'],
  ['compensate', 'concentrate'],
  ['competent', 'competitive', 'component'],
  ['complain', 'explain'],
  ['complex', 'complicated', 'complete'],
  ['compose', 'expose', 'impose', 'oppose', 'propose', 'suppose', 'purpose'],
  ['comprehensive', 'comprehensible'],
  ['compromise', 'promise'],
  ['conceal', 'reveal'],
  ['conceive', 'deceive', 'perceive', 'receive'],
  ['concept', 'context', 'content', 'contest', 'consent'],
  ['conclude', 'exclude', 'include'],
  ['conduct', 'deduct', 'induce', 'produce', 'reduce', 'introduce'],
  ['confer', 'defer', 'infer', 'offer', 'prefer', 'refer', 'suffer', 'transfer'],
  ['confess', 'profess'],
  ['confident', 'confidential'],
  ['conflict', 'afflict', 'inflict'],
  ['confront', 'comfort'],
  ['confuse', 'refuse'],
  ['connect', 'correct', 'direct'],
  ['consequence', 'sequence', 'subsequent'],
  ['constant', 'instant', 'distant'],
  ['construct', 'instruct', 'destroy', 'structure'],
  ['consult', 'insult', 'result'],
  ['contact', 'contract', 'contrast'],
  ['continue', 'contain'],
  ['contrary', 'contrast'],
  ['convert', 'divert', 'invert'],
  ['cooperate', 'operate', 'corporate'],
  ['correspond', 'respond'],
  ['council', 'counsel'],
  ['count', 'account', 'amount', 'discount'],
  ['crash', 'crush', 'clash'],
  ['create', 'creature', 'credit'],
  ['credible', 'incredible', 'credit'],
  ['crime', 'crisis', 'critic', 'critical'],
  ['crucial', 'social', 'special'],
  ['curious', 'serious', 'furious', 'various'],
  ['current', 'currency', 'career'],
  ['dairy', 'daily', 'diary'],
  ['damage', 'danger', 'injure', 'hurt', 'destroy', 'ruin'],
  ['debate', 'decay', 'delay', 'decline'],
  ['debt', 'doubt'],
  ['decide', 'divide', 'provide'],
  ['declare', 'decline', 'define'],
  ['decline', 'incline', 'decrease', 'increase'],
  ['decorate', 'dedicate', 'delicate', 'indicate'],
  ['defeat', 'defect', 'defend'],
  ['defect', 'detect', 'infect', 'perfect'],
  ['defend', 'depend', 'offend', 'spend', 'tend'],
  ['definite', 'infinite'],
  ['deliver', 'derive', 'deprive'],
  ['demonstrate', 'illustrate', 'frustrate'],
  ['depart', 'department'],
  ['depict', 'predict', 'contradict'],
  ['depress', 'express', 'impress', 'oppress', 'suppress', 'compress'],
  ['deprive', 'derive', 'survive', 'arrive'],
  ['describe', 'prescribe', 'subscribe'],
  ['desert', 'dessert'],
  ['despair', 'repair', 'prepare'],
  ['despite', 'spite'],
  ['detail', 'retail'],
  ['determine', 'dominate', 'eliminate'],
  ['develop', 'envelop', 'envelope'],
  ['device', 'devise'],
  ['different', 'difficult', 'indifferent'],
  ['digest', 'suggest'],
  ['dignity', 'identity'],
  ['diligent', 'intelligent', 'negligent'],
  ['disappoint', 'appoint'],
  ['discipline', 'principle'],
  ['discourage', 'encourage'],
  ['discuss', 'disgust', 'dismiss'],
  ['disease', 'illness', 'sickness'],
  ['distant', 'distinct', 'extinct', 'instinct'],
  ['distinguish', 'extinguish'],
  ['disturb', 'distribute'],
  ['domestic', 'abroad', 'foreign', 'native'],
  ['dominate', 'donate'],
  ['dread', 'spread', 'thread'],
  ['drown', 'drawn', 'frown'],
  ['earn', 'learn', 'yearn'],
  ['efficient', 'effective', 'sufficient'],
  ['elder', 'elderly', 'older'],
  ['element', 'elementary'],
  ['eliminate', 'illuminate', 'imitate', 'estimate'],
  ['embarrass', 'embrace', 'emerge'],
  ['emerge', 'merge', 'submerge', 'immerse'],
  ['emotion', 'motion', 'notion'],
  ['employ', 'enjoy', 'deploy'],
  ['enormous', 'numerous'],
  ['enterprise', 'interpret', 'interrupt'],
  ['entertain', 'maintain'],
  ['entire', 'retire'],
  ['equal', 'equip'],
  ['era', 'area', 'error'],
  ['estate', 'state', 'status', 'statue'],
  ['estimate', 'hesitate', 'imitate', 'intimate'],
  ['evaluate', 'evaporate', 'elevate'],
  ['evident', 'obvious', 'apparent'],
  ['evolve', 'involve', 'revolve', 'solve', 'resolve', 'dissolve'],
  ['examine', 'example', 'exact'],
  ['execute', 'exhaust', 'exhibit'],
  ['exercise', 'practice'],
  ['exhibit', 'prohibit', 'inhibit'],
  ['exist', 'exit'],
  ['expand', 'expend', 'extend', 'extent', 'intent'],
  ['expel', 'compel', 'repel'],
  ['experience', 'experiment', 'expert'],
  ['expire', 'inspire', 'aspire'],
  ['explicit', 'implicit'],
  ['explode', 'explore', 'exploit'],
  ['export', 'import', 'report', 'support', 'transport'],
  ['extensive', 'expensive', 'intensive'],
  ['external', 'internal', 'eternal'],
  ['fabric', 'factor', 'factory'],
  ['facility', 'faculty', 'ability'],
  ['fade', 'grade', 'shade', 'trade'],
  ['fail', 'fall', 'feel', 'fill'],
  ['faint', 'paint'],
  ['fair', 'fear', 'fare'],
  ['faith', 'fate', 'fact'],
  ['false', 'fault', 'default'],
  ['familiar', 'similar', 'peculiar', 'particular', 'popular'],
  ['farther', 'further'],
  ['fashion', 'passion', 'compassion'],
  ['fatal', 'vital', 'total', 'moral', 'mortal'],
  ['favor', 'flavor', 'fever'],
  ['feature', 'future', 'creature', 'nature', 'lecture', 'structure', 'posture', 'gesture'],
  ['female', 'male'],
  ['fertile', 'fragile', 'hostile'],
  ['fiction', 'friction', 'fraction'],
  ['fierce', 'pierce'],
  ['figure', 'finger'],
  ['final', 'finance', 'fine'],
  ['flat', 'float', 'flood'],
  ['flee', 'fly', 'free'],
  ['flesh', 'fresh', 'flash'],
  ['flour', 'flower', 'floor'],
  ['fluent', 'frequent'],
  ['follow', 'fellow', 'hollow', 'shallow'],
  ['forbid', 'forgive', 'forget'],
  ['force', 'enforce', 'reinforce'],
  ['form', 'firm', 'farm'],
  ['formal', 'former', 'normal'],
  ['former', 'latter', 'later'],
  ['fortune', 'future'],
  ['found', 'founded', 'fund', 'refund'],
  ['fright', 'flight', 'slight', 'bright'],
  ['frown', 'drown'],
  ['fulfill', 'fill'],
  ['furnish', 'punish', 'finish', 'vanish', 'polish', 'publish', 'abolish', 'establish'],
  ['garage', 'garbage'],
  ['gaze', 'glare', 'stare', 'glance', 'glimpse'],
  ['general', 'generous', 'genius', 'genuine'],
  ['global', 'local'],
  ['goal', 'goat'],
  ['gradual', 'graduate'],
  ['grain', 'brain'],
  ['grant', 'giant'],
  ['grasp', 'grab', 'grip', 'gasp'],
  ['grass', 'glass'],
  ['grateful', 'graceful'],
  ['grief', 'brief'],
  ['guarantee', 'guard', 'guide'],
  ['guess', 'guest', 'ghost'],
  ['guilt', 'built', 'build'],
  ['hard', 'hardly'],
  ['haste', 'taste', 'waste'],
  ['heal', 'health', 'wealth'],
  ['heaven', 'heavy'],
  ['height', 'weight'],
  ['heir', 'hair', 'air'],
  ['hesitate', 'estimate'],
  ['highlight', 'spotlight'],
  ['holiday', 'holy'],
  ['honest', 'harvest', 'modest'],
  ['honor', 'horror', 'humor', 'odor'],
  ['horizon', 'horizontal'],
  ['hospital', 'hostile'],
  ['human', 'humane', 'humble', 'humor'],
  ['ideal', 'idea', 'idle', 'idol'],
  ['identify', 'identity'],
  ['ignore', 'ignorant'],
  ['illness', 'witness'],
  ['imagine', 'imitate'],
  ['immediate', 'intermediate'],
  ['immense', 'intense'],
  ['immune', 'common'],
  ['impact', 'compact'],
  ['impair', 'repair'],
  ['impatient', 'patient'],
  ['incentive', 'intensive', 'sensitive'],
  ['incline', 'decline', 'recline'],
  ['include', 'exclude'],
  ['income', 'outcome'],
  ['increase', 'decrease'],
  ['incur', 'occur', 'recur'],
  ['independent', 'dependent'],
  ['induce', 'reduce'],
  ['industry', 'injury'],
  ['inevitable', 'available'],
  ['infant', 'instant'],
  ['infer', 'imply', 'refer'],
  ['infinite', 'definite'],
  ['ingenious', 'genius', 'genuine'],
  ['inhabit', 'habit', 'prohibit', 'exhibit'],
  ['inherit', 'spirit', 'merit'],
  ['initial', 'official'],
  ['inland', 'island'],
  ['innocent', 'ignorant'],
  ['input', 'output'],
  ['insert', 'assert', 'desert'],
  ['instance', 'instant', 'substance'],
  ['instead', 'indeed'],
  ['intellectual', 'intelligent'],
  ['interact', 'react'],
  ['interior', 'exterior', 'inferior', 'superior'],
  ['interpret', 'interrupt'],
  ['interval', 'interview'],
  ['intimate', 'imitate'],
  ['invade', 'evade'],
  ['invest', 'investigate'],
  ['invisible', 'visible'],
  ['irony', 'ivory'],
  ['isolate', 'violate'],
  ['issue', 'tissue'],
  ['jealous', 'zealous', 'generous'],
  ['journal', 'journey'],
  ['junior', 'senior'],
  ['justice', 'justify'],
  ['label', 'labor'],
  ['ladder', 'letter', 'latter', 'later', 'matter'],
  ['language', 'luggage', 'baggage'],
  ['later', 'latter'],
  ['launch', 'lunch'],
  ['layer', 'lawyer'],
  ['leaf', 'leave'],
  ['least', 'last'],
  ['legal', 'illegal', 'loyal', 'royal'],
  ['legend', 'region', 'religion'],
  ['leisure', 'pleasure', 'measure', 'treasure'],
  ['lessen', 'lesson'],
  ['liberal', 'literal', 'literary', 'literate'],
  ['liberty', 'library'],
  ['liquid', 'solid'],
  ['live', 'alive'],
  ['loan', 'alone', 'lonely'],
  ['locate', 'allocate'],
  ['logic', 'magic', 'tragic'],
  ['loose', 'lose', 'loss'],
  ['lower', 'loyal'],
  ['luxury', 'liberty'],
  ['machine', 'medicine'],
  ['major', 'mayor', 'minor'],
  ['manner', 'matter'],
  ['margin', 'origin'],
  ['material', 'mental'],
  ['mature', 'nature'],
  ['medal', 'metal', 'model', 'mental'],
  ['media', 'medium'],
  ['memory', 'memorize'],
  ['mention', 'pension', 'tension'],
  ['merchant', 'purchase'],
  ['metal', 'medal'],
  ['method', 'myth'],
  ['minimum', 'maximum'],
  ['minister', 'administer', 'monitor'],
  ['mirror', 'minor', 'error'],
  ['moderate', 'modest', 'modern'],
  ['moment', 'movement'],
  ['moral', 'mortal'],
  ['motive', 'native'],
  ['museum', 'music'],
  ['narrow', 'arrow'],
  ['natural', 'artificial'],
  ['negative', 'positive'],
  ['nerve', 'serve', 'curve'],
  ['noble', 'mobile', 'novel'],
  ['notice', 'note', 'notion'],
  ['nuclear', 'clear'],
  ['obey', 'object', 'observe'],
  ['object', 'subject', 'project', 'reject'],
  ['oblige', 'obligation'],
  ['obvious', 'previous'],
  ['occasion', 'occupy', 'occur'],
  ['odd', 'add'],
  ['odor', 'order'],
  ['official', 'artificial'],
  ['opinion', 'option'],
  ['opponent', 'component'],
  ['oppose', 'agree'],
  ['optimistic', 'pessimistic'],
  ['oral', 'moral'],
  ['organ', 'origin', 'organize'],
  ['outline', 'online'],
  ['outstanding', 'understanding'],
  ['overcome', 'overlook', 'overtake', 'overwhelm'],
  ['own', 'owe'],
  ['package', 'passage'],
  ['pale', 'pal'],
  ['panel', 'planet'],
  ['parcel', 'partial'],
  ['participate', 'anticipate'],
  ['passive', 'active', 'massive'],
  ['patience', 'patient'],
  ['patrol', 'control'],
  ['pattern', 'patent', 'parent'],
  ['peasant', 'pleasant', 'present'],
  ['penalty', 'plenty'],
  ['people', 'pupil', 'purple'],
  ['percent', 'present', 'recent'],
  ['permanent', 'temporary', 'prominent'],
  ['personal', 'personnel'],
  ['persuade', 'pursue'],
  ['phase', 'phrase', 'praise'],
  ['philosophy', 'psychology'],
  ['physical', 'mental', 'spiritual'],
  ['piece', 'peace'],
  ['plain', 'explain'],
  ['poison', 'prison'],
  ['police', 'policy', 'politics', 'polite'],
  ['pollute', 'pollution', 'solution'],
  ['popular', 'population'],
  ['portion', 'position'],
  ['portray', 'betray'],
  ['possess', 'process'],
  ['postpone', 'propose'],
  ['poverty', 'property', 'prosperity'],
  ['practice', 'practical'],
  ['precious', 'previous'],
  ['precise', 'concise'],
  ['prejudice', 'justice'],
  ['presence', 'present', 'absence'],
  ['pretty', 'petty'],
  ['price', 'prize', 'praise'],
  ['primary', 'private'],
  ['prior', 'minor', 'major'],
  ['private', 'public'],
  ['problem', 'program'],
  ['profession', 'professor'],
  ['profit', 'benefit', 'prohibit'],
  ['progress', 'congress'],
  ['project', 'protect'],
  ['promise', 'compromise'],
  ['promote', 'remote'],
  ['proof', 'prove'],
  ['proper', 'prosper', 'property'],
  ['prospect', 'suspect'],
  ['provide', 'province'],
  ['pull', 'push'],
  ['quality', 'quantity'],
  ['quiet', 'quite', 'quit'],
  ['raise', 'rise'],
  ['rapid', 'rigid', 'vivid'],
  ['rational', 'ratio', 'national'],
  ['react', 'interact'],
  ['ready', 'already', 'steady'],
  ['realize', 'recognize'],
  ['recent', 'ancient'],
  ['recipe', 'receipt'],
  ['recite', 'cite', 'excite'],
  ['recommend', 'command'],
  ['record', 'reward'],
  ['recover', 'discover'],
  ['reduce', 'produce'],
  ['reflect', 'reject'],
  ['refresh', 'fresh'],
  ['refuse', 'accept'],
  ['regard', 'guard', 'reward'],
  ['region', 'religion'],
  ['regret', 'forget'],
  ['regular', 'regulate'],
  ['reinforce', 'enforce'],
  ['relate', 'relax', 'relay'],
  ['release', 'cease'],
  ['relevant', 'relative'],
  ['remain', 'retain'],
  ['remark', 'mark'],
  ['remedy', 'memory'],
  ['remember', 'forget'],
  ['remote', 'promote', 'remove'],
  ['repair', 'prepare'],
  ['replace', 'place'],
  ['require', 'acquire', 'inquire'],
  ['research', 'search'],
  ['resemble', 'assemble'],
  ['resent', 'recent'],
  ['resign', 'design', 'assign'],
  ['resolve', 'solve'],
  ['resource', 'source'],
  ['respond', 'correspond'],
  ['restore', 'store'],
  ['restrict', 'strict'],
  ['result', 'consult', 'insult'],
  ['retire', 'entire'],
  ['retreat', 'treat'],
  ['reveal', 'conceal'],
  ['revenge', 'average'],
  ['revenue', 'avenue'],
  ['review', 'view'],
  ['revise', 'advise'],
  ['revive', 'survive'],
  ['reward', 'award'],
  ['rival', 'arrival', 'survival'],
  ['role', 'rule'],
  ['route', 'routine'],
  ['royal', 'loyal'],
  ['rural', 'urban'],
  ['salary', 'wage'],
  ['sample', 'simple'],
  ['satisfy', 'specify'],
  ['scarcely', 'scared', 'sacred'],
  ['scene', 'scenery'],
  ['schedule', 'scheme'],
  ['scholar', 'school'],
  ['science', 'conscience'],
  ['scold', 'cold', 'gold'],
  ['score', 'store'],
  ['scratch', 'stretch'],
  ['screen', 'scream'],
  ['script', 'describe'],
  ['sculpt', 'sculpture'],
  ['search', 'research'],
  ['season', 'reason'],
  ['seat', 'sit'],
  ['second', 'secondhand'],
  ['secret', 'sacred', 'scared'],
  ['section', 'sector', 'select'],
  ['secure', 'sure', 'cure'],
  ['seek', 'seem', 'seen'],
  ['seize', 'size'],
  ['seldom', 'random'],
  ['select', 'elect', 'collect'],
  ['senior', 'junior'],
  ['sense', 'tense'],
  ['sentence', 'sequence'],
  ['separate', 'desperate'],
  ['series', 'serious'],
  ['servant', 'service'],
  ['session', 'section'],
  ['settle', 'subtle'],
  ['severe', 'several'],
  ['shade', 'shadow'],
  ['shake', 'shock'],
  ['shallow', 'narrow', 'hollow'],
  ['shame', 'blame'],
  ['shape', 'share', 'sharp'],
  ['shelf', 'shell', 'shield'],
  ['shelter', 'shield'],
  ['shift', 'lift', 'drift'],
  ['shine', 'sign'],
  ['shortage', 'shrink'],
  ['shoulder', 'soldier'],
  ['shout', 'shut', 'shoot'],
  ['shy', 'sly'],
  ['sick', 'seek'],
  ['side', 'sight', 'site'],
  ['sigh', 'sign', 'sight'],
  ['sight', 'site', 'cite'],
  ['signal', 'single', 'signature'],
  ['significant', 'magnificent'],
  ['silent', 'quiet'],
  ['similar', 'familiar'],
  ['simple', 'single'],
  ['since', 'sense'],
  ['sincere', 'severe'],
  ['single', 'signal'],
  ['sink', 'think'],
  ['situation', 'station'],
  ['skill', 'talent', 'ability'],
  ['skin', 'thin'],
  ['skip', 'slip'],
  ['slave', 'save', 'brave'],
  ['sleep', 'slip'],
  ['slice', 'slide'],
  ['slight', 'slim'],
  ['slip', 'slope'],
  ['slow', 'low'],
  ['smart', 'start'],
  ['smell', 'smile'],
  ['smoke', 'spoke'],
  ['smooth', 'soothe'],
  ['snake', 'snack', 'shake'],
  ['snow', 'slow'],
  ['soak', 'soap'],
  ['social', 'society', 'crucial'],
  ['soft', 'sort'],
  ['soil', 'spoil', 'oil'],
  ['soldier', 'shoulder'],
  ['sole', 'soul'],
  ['solid', 'liquid'],
  ['solve', 'resolve', 'involve'],
  ['some', 'same'],
  ['somewhat', 'somewhere', 'somehow'],
  ['soon', 'moon', 'noon'],
  ['sore', 'sour', 'sure'],
  ['sorrow', 'borrow'],
  ['sorry', 'worry'],
  ['sort', 'short'],
  ['soul', 'sole', 'soil'],
  ['sound', 'found', 'wound'],
  ['source', 'resource', 'course'],
  ['south', 'mouth'],
  ['space', 'spare', 'place'],
  ['spare', 'share', 'stare'],
  ['spark', 'speak'],
  ['special', 'specific', 'species'],
  ['species', 'spaces'],
  ['specific', 'pacific'],
  ['speech', 'speed'],
  ['spell', 'spill', 'split'],
  ['spend', 'expand'],
  ['sphere', 'atmosphere'],
  ['spill', 'spoil', 'split'],
  ['spin', 'skin', 'thin'],
  ['spirit', 'spite', 'split'],
  ['spite', 'despite'],
  ['split', 'spoil', 'spill'],
  ['spoil', 'soil'],
  ['sponsor', 'respond'],
  ['spot', 'shot', 'plot'],
  ['spread', 'spend', 'bread'],
  ['spring', 'string'],
  ['square', 'spare'],
  ['squeeze', 'freeze'],
  ['stable', 'capable'],
  ['stack', 'stick', 'stock'],
  ['staff', 'stuff'],
  ['stage', 'state'],
  ['stain', 'strain', 'sustain'],
  ['stair', 'stare'],
  ['stake', 'steak', 'stick'],
  ['stamp', 'step'],
  ['standard', 'stand'],
  ['stare', 'glare', 'gaze', 'glance'],
  ['start', 'smart', 'state'],
  ['starve', 'serve'],
  ['state', 'status', 'statue', 'estate'],
  ['statement', 'state'],
  ['statue', 'status', 'nature'],
  ['stay', 'stray'],
  ['steady', 'ready'],
  ['steal', 'rob', 'steel', 'still'],
  ['steam', 'stream', 'scream'],
  ['steel', 'steal', 'still'],
  ['steep', 'step', 'deep'],
  ['stem', 'step'],
  ['stick', 'strike', 'strict', 'stock'],
  ['stiff', 'staff', 'stuff'],
  ['still', 'steal', 'steel'],
  ['stimulate', 'simulate'],
  ['stir', 'star'],
  ['stock', 'shock', 'stuck'],
  ['stomach', 'stone'],
  ['stone', 'store'],
  ['stop', 'step', 'spot'],
  ['store', 'story', 'restore'],
  ['storm', 'stream'],
  ['straight', 'strange', 'strength', 'strict', 'strike', 'string', 'stretch'],
  ['strain', 'drain', 'train', 'restrain'],
  ['strange', 'strong', 'straight'],
  ['strategy', 'tragedy'],
  ['straw', 'draw', 'raw'],
  ['stream', 'steam', 'dream', 'scream'],
  ['street', 'sweet', 'sheet'],
  ['strength', 'length', 'stress'],
  ['stress', 'stretch'],
  ['stretch', 'scratch', 'sketch'],
  ['strict', 'restrict', 'district'],
  ['strike', 'stick', 'stroke'],
  ['string', 'spring', 'strong'],
  ['strip', 'stripe', 'trip'],
  ['strive', 'survive', 'thrive'],
  ['stroke', 'strike', 'broke'],
  ['strong', 'strange'],
  ['structure', 'feature', 'culture'],
  ['struggle', 'juggle'],
  ['stuff', 'staff', 'stiff'],
  ['stumble', 'humble', 'tumble'],
  ['stupid', 'solid'],
  ['style', 'still'],
  ['subject', 'object'],
  ['submit', 'admit', 'commit', 'emit', 'omit', 'permit'],
  ['subscribe', 'describe', 'prescribe'],
  ['substance', 'instance'],
  ['substitute', 'constitute', 'institute'],
  ['subtle', 'settle'],
  ['subtract', 'attract', 'contract', 'distract', 'extract'],
  ['suburb', 'disturb'],
  ['succeed', 'exceed', 'precede', 'proceed', 'fail'],
  ['sudden', 'burden'],
  ['suffer', 'offer', 'prefer', 'refer', 'differ'],
  ['sufficient', 'efficient', 'deficient'],
  ['suggest', 'digest'],
  ['suit', 'fit', 'match', 'suite'],
  ['sum', 'summary'],
  ['summary', 'summer'],
  ['super', 'superior'],
  ['superficial', 'artificial', 'beneficial', 'official'],
  ['superior', 'inferior'],
  ['supervise', 'advise', 'revise'],
  ['supplement', 'complement', 'implement'],
  ['supply', 'apply', 'imply', 'reply'],
  ['support', 'export', 'import', 'report', 'transport'],
  ['suppose', 'oppose', 'propose', 'expose', 'impose', 'compose'],
  ['suppress', 'depress', 'express', 'impress'],
  ['supreme', 'extreme'],
  ['sure', 'pure', 'cure', 'secure'],
  ['surface', 'face'],
  ['surgery', 'urgent'],
  ['surplus', 'surface'],
  ['surprise', 'suppose'],
  ['surrender', 'surround'],
  ['surround', 'around'],
  ['survey', 'survive'],
  ['survive', 'revive', 'arrive', 'strive'],
  ['suspect', 'aspect', 'expect', 'inspect', 'respect'],
  ['suspend', 'depend', 'spend'],
  ['sustain', 'attain', 'contain', 'maintain', 'obtain', 'retain'],
  ['swallow', 'follow', 'shallow'],
  ['swear', 'wear', 'sweat'],
  ['sweat', 'sweet'],
  ['sweep', 'sleep', 'weep'],
  ['sweet', 'sweat', 'street'],
  ['swell', 'smell', 'spell'],
  ['swift', 'shift', 'lift'],
  ['swing', 'bring', 'ring', 'sing', 'wing'],
  ['switch', 'pitch', 'which'],
  ['symbol', 'symptom'],
  ['sympathy', 'empathy', 'apathy'],
  ['system', 'symptom'],
  ['tackle', 'tickle'],
  ['tag', 'tap', 'bag'],
  ['tail', 'tale', 'tall', 'tell'],
  ['talent', 'skill'],
  ['tale', 'tail', 'tall'],
  ['talk', 'take', 'walk'],
  ['tall', 'tell', 'tail'],
  ['tame', 'fame', 'same'],
  ['tap', 'tip', 'top'],
  ['target', 'market'],
  ['task', 'mask', 'ask'],
  ['taste', 'waste', 'haste'],
  ['tax', 'wax', 'max'],
  ['tea', 'tear'],
  ['teach', 'reach', 'preach'],
  ['team', 'term', 'steam'],
  ['tear', 'fear', 'wear', 'bear'],
  ['technique', 'technology'],
  ['teen', 'ten', 'keen'],
  ['tell', 'say', 'speak', 'talk'],
  ['temper', 'temperature', 'temporary'],
  ['temple', 'example', 'sample'],
  ['temporary', 'permanent', 'contemporary'],
  ['tempt', 'attempt', 'contempt'],
  ['tend', 'attend', 'extend', 'intend', 'pretend'],
  ['tender', 'gender', 'render'],
  ['tense', 'sense', 'intense', 'expense'],
  ['tension', 'attention', 'intention', 'mention'],
  ['term', 'team', 'firm', 'form'],
  ['terrible', 'terrific'],
  ['territory', 'theory'],
  ['terror', 'error', 'horror'],
  ['text', 'next', 'context'],
  ['thank', 'think', 'frank'],
  ['theft', 'left', 'gift'],
  ['theme', 'theory', 'there'],
  ['theory', 'therapy', 'territory'],
  ['there', 'their', 'they\'re', 'where'],
  ['thick', 'thin', 'stick', 'trick'],
  ['thief', 'chief', 'brief'],
  ['thin', 'thick', 'thing', 'think'],
  ['thing', 'think', 'thin'],
  ['thirst', 'first', 'burst'],
  ['thorough', 'through', 'though', 'thought', 'tough', 'enough', 'rough'],
  ['though', 'through', 'thought', 'tough'],
  ['thread', 'threat', 'spread', 'dread'],
  ['threat', 'treat', 'thread'],
  ['thrill', 'drill', 'chill'],
  ['thrive', 'strive', 'drive'],
  ['throat', 'throw', 'threat'],
  ['through', 'thorough', 'though', 'thought'],
  ['throw', 'flow', 'grow', 'show'],
  ['thus', 'this', 'plus'],
  ['tick', 'kick', 'pick', 'stick'],
  ['ticket', 'pocket', 'market'],
  ['tide', 'tie', 'wide', 'side'],
  ['tidy', 'tiny'],
  ['tie', 'die', 'lie', 'pie'],
  ['tight', 'light', 'right', 'slight'],
  ['till', 'tell', 'until'],
  ['timber', 'temper'],
  ['tiny', 'tidy'],
  ['tip', 'top', 'tap', 'trip'],
  ['tire', 'fire', 'hire', 'wire'],
  ['tissue', 'issue'],
  ['title', 'entitle', 'little'],
  ['toast', 'boast', 'coast'],
  ['today', 'tonight'],
  ['toe', 'top'],
  ['together', 'altogether', 'gather'],
  ['tolerate', 'celebrate', 'operate'],
  ['tone', 'tune', 'zone', 'stone'],
  ['tongue', 'lung'],
  ['tool', 'cool', 'fool', 'pool'],
  ['tooth', 'truth'],
  ['topic', 'logic', 'magic'],
  ['torture', 'feature', 'future'],
  ['toss', 'loss', 'cross'],
  ['total', 'fatal', 'vital'],
  ['touch', 'tough', 'teach'],
  ['tough', 'rough', 'though', 'thought', 'enough'],
  ['tour', 'pour', 'four'],
  ['toward', 'forward', 'backward'],
  ['tower', 'power', 'lower'],
  ['town', 'down', 'own'],
  ['toy', 'boy', 'joy'],
  ['trace', 'track', 'trade', 'face', 'place'],
  ['track', 'crack', 'lack', 'pack', 'trick'],
  ['trade', 'grade', 'shade', 'fade'],
  ['tradition', 'condition', 'addition'],
  ['traffic', 'tragic', 'graphic'],
  ['tragedy', 'comedy', 'strategy'],
  ['trail', 'train', 'trial'],
  ['train', 'brain', 'grain', 'pain', 'plain', 'rain', 'strain'],
  ['transfer', 'transform', 'translate', 'transmit', 'transport'],
  ['trap', 'trip', 'wrap'],
  ['trash', 'crash', 'flash'],
  ['travel', 'trouble'],
  ['treasure', 'leisure', 'measure', 'pleasure'],
  ['treat', 'threat', 'retreat', 'great'],
  ['trend', 'friend', 'tend'],
  ['trial', 'trail', 'triangle'],
  ['tribe', 'describe'],
  ['trick', 'stick', 'thick', 'track'],
  ['trim', 'dim', 'slim'],
  ['trip', 'grip', 'slip', 'strip', 'tip', 'trap'],
  ['triumph', 'trump'],
  ['trouble', 'double', 'couple', 'travel'],
  ['truck', 'track', 'trick', 'stuck'],
  ['true', 'trust', 'truth'],
  ['trust', 'burst', 'crust', 'dust', 'just', 'must'],
  ['truth', 'trust', 'tooth'],
  ['try', 'cry', 'dry', 'fly', 'fry'],
  ['tube', 'tune', 'tone'],
  ['tumble', 'humble', 'stumble'],
  ['tune', 'tone', 'turn'],
  ['tunnel', 'channel'],
  ['turn', 'burn', 'return', 'tune'],
  ['twice', 'ice', 'price', 'rice', 'slice'],
  ['twin', 'win', 'thin'],
  ['twist', 'wrist', 'exist'],
  ['type', 'typical', 'tape'],
  ['ugly', 'only'],
  ['unable', 'enable', 'capable'],
  ['unaware', 'aware'],
  ['uncertain', 'certain'],
  ['uncle', 'ankle'],
  ['undergo', 'understand', 'undertake'],
  ['undergraduate', 'graduate'],
  ['underline', 'undermine', 'understand'],
  ['undermine', 'determine'],
  ['understand', 'outstanding', 'undertake', 'undergo'],
  ['undertake', 'undergo', 'overtake'],
  ['unfair', 'fair'],
  ['unfortunate', 'fortunate'],
  ['uniform', 'inform', 'reform'],
  ['unique', 'unite', 'unit'],
  ['unit', 'unite', 'unique'],
  ['unite', 'unit', 'untie'],
  ['universal', 'university'],
  ['unless', 'until', 'less'],
  ['unlike', 'alike', 'likely', 'unlikely'],
  ['until', 'unless', 'till'],
  ['unusual', 'usual'],
  ['update', 'upgrade', 'upset'],
  ['upper', 'supper'],
  ['upset', 'set', 'setup'],
  ['urban', 'rural', 'suburb'],
  ['urge', 'argue', 'emerge', 'urgent'],
  ['urgent', 'emergency', 'current'],
  ['use', 'used', 'useful', 'useless'],
  ['usual', 'casual', 'unusual', 'visual'],
  ['utter', 'alter', 'letter'],
  ['vacant', 'vacation', 'vague'],
  ['vacation', 'vocation', 'location'],
  ['vague', 'value', 'vacant'],
  ['vain', 'gain', 'main', 'pain', 'plain', 'rain', 'train'],
  ['valid', 'invalid', 'vivid'],
  ['valley', 'alley'],
  ['valuable', 'available', 'invaluable', 'valueless'],
  ['value', 'evaluate', 'vague'],
  ['vanish', 'finish', 'furnish', 'punish'],
  ['various', 'curious', 'serious', 'obvious', 'previous'],
  ['vary', 'very', 'bury', 'carry', 'marry'],
  ['vast', 'cast', 'fast', 'last', 'past'],
  ['vehicle', 'bicycle'],
  ['venture', 'adventure', 'century'],
  ['verb', 'herb'],
  ['verify', 'clarify', 'specify', 'terrify'],
  ['version', 'vision', 'division'],
  ['vertical', 'virtual', 'visual'],
  ['very', 'vary', 'every'],
  ['vessel', 'muscle'],
  ['vet', 'wet', 'yet', 'pet'],
  ['via', 'view'],
  ['victim', 'victory'],
  ['view', 'review', 'interview'],
  ['vigor', 'figure'],
  ['village', 'villa'],
  ['violate', 'isolate', 'violent'],
  ['violent', 'violet', 'silent'],
  ['virtual', 'vertical', 'visual', 'virtue'],
  ['virtue', 'virtual', 'value'],
  ['visible', 'invisible', 'vision', 'visual'],
  ['vision', 'version', 'visual'],
  ['visit', 'vision'],
  ['visual', 'usual', 'virtual', 'vital'],
  ['vital', 'fatal', 'total', 'mortal'],
  ['vivid', 'valid', 'rapid', 'rigid'],
  ['vocabulary', 'voluntary'],
  ['vocal', 'local', 'vocation'],
  ['vocation', 'vacation', 'location'],
  ['voice', 'choice', 'noise'],
  ['void', 'avoid'],
  ['volume', 'column'],
  ['voluntary', 'volunteer'],
  ['vote', 'devote', 'note', 'quote'],
  ['voyage', 'journey'],
  ['wage', 'salary', 'cage', 'page', 'stage'],
  ['waist', 'waste', 'wait'],
  ['wait', 'await', 'weight'],
  ['wake', 'walk', 'weak', 'bake', 'make', 'shake', 'take'],
  ['walk', 'wake', 'work', 'talk'],
  ['wander', 'wonder'],
  ['want', 'went', 'won\'t'],
  ['war', 'wear', 'warm', 'warn'],
  ['warm', 'harm', 'warn', 'worm'],
  ['warn', 'warm', 'worn'],
  ['wash', 'wish', 'watch'],
  ['waste', 'taste', 'waist', 'haste'],
  ['watch', 'catch', 'match', 'patch', 'wash'],
  ['water', 'waiter', 'weather'],
  ['wave', 'brave', 'cave', 'grave', 'save'],
  ['way', 'away', 'day', 'may', 'pay', 'say', 'stay'],
  ['weak', 'wake', 'week', 'peak', 'speak'],
  ['wealth', 'health', 'worth'],
  ['weapon', 'reason', 'season'],
  ['wear', 'bear', 'fear', 'hear', 'near', 'tear', 'year', 'swear', 'where'],
  ['weather', 'whether', 'feather', 'leather', 'gather', 'rather'],
  ['weave', 'wave', 'leave'],
  ['web', 'wet'],
  ['wed', 'bed', 'fed', 'led', 'red'],
  ['week', 'weak', 'seek'],
  ['weep', 'keep', 'deep', 'sleep', 'sweep'],
  ['weigh', 'weight', 'height', 'wait'],
  ['weird', 'word', 'wired'],
  ['welcome', 'outcome', 'income', 'overcome'],
  ['welfare', 'farewell'],
  ['well', 'bell', 'cell', 'fell', 'hell', 'sell', 'tell', 'will'],
  ['west', 'best', 'chest', 'guest', 'lest', 'nest', 'rest', 'test'],
  ['wet', 'bet', 'get', 'jet', 'let', 'met', 'net', 'pet', 'set', 'yet'],
  ['whale', 'whole', 'while', 'pale', 'sale', 'scale', 'tale'],
  ['what', 'that', 'chat', 'flat'],
  ['wheat', 'heat', 'meat', 'neat', 'seat', 'treat'],
  ['wheel', 'feel', 'heel', 'peel', 'steel'],
  ['when', 'then', 'men', 'pen', 'ten'],
  ['where', 'there', 'here', 'wear', 'were'],
  ['whether', 'weather', 'either', 'neither', 'rather'],
  ['which', 'rich', 'switch', 'while'],
  ['while', 'whale', 'white', 'whole', 'file', 'mile', 'pile', 'smile'],
  ['whisper', 'whistle'],
  ['white', 'quite', 'while', 'write'],
  ['who', 'whom', 'whose'],
  ['whole', 'hole', 'pole', 'role', 'sole', 'whale', 'while'],
  ['wide', 'bride', 'hide', 'pride', 'ride', 'side', 'slide', 'tide'],
  ['widow', 'window'],
  ['wife', 'knife', 'life'],
  ['wild', 'child', 'mild'],
  ['will', 'bill', 'fill', 'hill', 'kill', 'mill', 'pill', 'skill', 'still', 'well'],
  ['win', 'bin', 'fin', 'pin', 'sin', 'skin', 'spin', 'thin', 'tin', 'twin', 'lose'],
  ['wind', 'bind', 'blind', 'find', 'kind', 'mind', 'grind', 'wing'],
  ['window', 'widow', 'pillow'],
  ['wine', 'fine', 'line', 'mine', 'nine', 'pine', 'shine', 'vine', 'win'],
  ['wing', 'bring', 'king', 'ring', 'sing', 'spring', 'string', 'swing', 'thing', 'wind'],
  ['wink', 'ink', 'link', 'pink', 'sink', 'think'],
  ['winter', 'winner'],
  ['wipe', 'pipe', 'ripe', 'type'],
  ['wire', 'fire', 'hire', 'tire'],
  ['wisdom', 'freedom', 'kingdom'],
  ['wise', 'rise', 'size'],
  ['wish', 'wash', 'dish', 'fish', 'hope', 'expect'],
  ['wit', 'bit', 'fit', 'hit', 'kit', 'pit', 'sit'],
  ['with', 'within', 'without'],
  ['withdraw', 'draw'],
  ['within', 'without', 'with'],
  ['witness', 'illness', 'fitness'],
  ['wolf', 'golf'],
  ['wonder', 'wander'],
  ['wood', 'food', 'good', 'hood', 'mood', 'flood', 'stood'],
  ['wool', 'cool', 'fool', 'pool', 'tool'],
  ['word', 'work', 'world', 'lord', 'sword', 'weird'],
  ['work', 'walk', 'word', 'world', 'worth'],
  ['world', 'word', 'work'],
  ['worm', 'warm', 'form'],
  ['worry', 'sorry', 'carry', 'hurry', 'marry'],
  ['worse', 'worst', 'worth', 'horse'],
  ['worship', 'worth', 'ship'],
  ['worth', 'earth', 'birth', 'north', 'wealth', 'work', 'worse'],
  ['wound', 'bound', 'found', 'ground', 'pound', 'round', 'sound'],
  ['wrap', 'trap', 'snap'],
  ['wreck', 'check', 'neck'],
  ['wrist', 'twist', 'exist', 'list'],
  ['write', 'right', 'bright', 'white'],
  ['wrong', 'long', 'song', 'strong'],
  ['yard', 'card', 'hard'],
  ['year', 'bear', 'dear', 'ear', 'fear', 'gear', 'hear', 'near', 'pear', 'rear', 'tear', 'wear'],
  ['yearn', 'earn', 'learn'],
  ['yell', 'bell', 'cell', 'fell', 'sell', 'tell', 'well'],
  ['yet', 'bet', 'get', 'jet', 'let', 'met', 'net', 'pet', 'set', 'wet'],
  ['yield', 'field', 'shield'],
  ['young', 'youth', 'elderly'],
  ['youth', 'young', 'truth', 'south', 'mouth'],
  ['zone', 'bone', 'none', 'one', 'phone', 'stone', 'tone'],
  ['demand', 'command', 'recommend', 'condemn', 'depend', 'defend'],
  ['modify', 'verify', 'clarify', 'classify', 'justify', 'qualify', 'notify', 'satisfy'],
  ['comply', 'imply', 'supply', 'apply', 'reply'],
  ['expand', 'extend', 'expend', 'expect', 'expose', 'export'],
  ['reward', 'award', 'regard', 'forward', 'toward'],
  ['false', 'fault', 'fame', 'fail', 'fair'],
];

const JP_ANTONYM_PAIRS: Array<[string, string]> = [
  ['賛成', '反対'],
  ['増加', '減少'],
  ['増える', '減る'],
  ['増やす', '減らす'],
  ['上昇', '下降'],
  ['上がる', '下がる'],
  ['上げる', '下げる'],
  ['拡大', '縮小'],
  ['開始', '終了'],
  ['始める', '終わる'],
  ['許可', '禁止'],
  ['許す', '禁じる'],
  ['承認', '拒否'],
  ['受け入れる', '断る'],
  ['肯定', '否定'],
  ['借', '貸'],
  ['輸入', '輸出'],
  ['国内', '海外'],
  ['都市', '田舎'],
  ['人工', '自然'],
  ['精神', '身体'],
  ['肉体', '精神'],
  ['客観', '主観'],
  ['一時的', '永久'],
  ['能動', '受動'],
  ['積極', '消極'],
  ['楽観', '悲観'],
  ['成功', '失敗'],
  ['勝つ', '負ける'],
  ['利益', '損害'],
  ['長所', '短所'],
  ['利点', '欠点'],
  ['含', '除'],
  ['隠す', '明かす'],
  ['現れる', '消える'],
  ['覚え', '忘れ'],
  ['思い出', '忘れ'],
  ['買う', '売る'],
  ['押す', '引く'],
  ['開く', '閉じる'],
  ['入る', '出る'],
  ['集める', '散らす'],
  ['作る', '壊す'],
  ['建設', '破壊'],
  ['節約', '浪費'],
  ['安全', '危険'],
  ['勇気', '恐怖'],
  ['公的', '私的'],
  ['公式', '非公式'],
  ['共通', '固有'],
  ['複雑', '単純'],
  ['具体的', '抽象的'],
  ['伝統', '革新'],
  ['古代', '現代'],
  ['先輩', '後輩'],
  ['年上', '年下'],
  ['優れて', '劣って'],
  ['最大', '最小'],
  ['多数', '少数'],
  ['豊富', '不足'],
  ['必要', '不要'],
  ['可能', '不可能'],
  ['有罪', '無罪'],
  ['報酬', '罰'],
  ['称賛', '非難'],
  ['褒める', '叱る'],
  ['励ます', '落胆'],
  ['助ける', '妨げる'],
  ['守る', '攻撃'],
  ['解決', '悪化'],
  ['発見', '発明'],
  ['原因', '結果'],
  ['目的', '手段'],
  ['理論', '実践'],
  ['個別', '全体'],
  ['部分', '全体'],
  ['偶然', '必然'],
  ['自由', '制限'],
  ['平和', '戦争'],
  ['信頼', '疑'],
  ['謙虚', '傲慢'],
  ['勤勉', '怠惰'],
  ['貴重', '無価値'],
  ['正確', '曖昧'],
  ['明確', '曖昧'],
  ['適切', '不適切'],
  ['十分', '不十分'],
  ['安定', '不安定'],
];

// Global fast lookup built once from CURATED_CONFUSABLE_SETS + CONFUSABLE_GROUPS
const GLOBAL_CONFUSABLE_LOOKUP: Map<string, Set<string>> = (() => {
  const map = new Map<string, Set<string>>();
  const addGroup = (words: string[]) => {
    const clean = words.map(w => w.trim().toLowerCase()).filter(Boolean);
    for (let i = 0; i < clean.length; i++) {
      let set = map.get(clean[i]);
      if (!set) {
        set = new Set();
        map.set(clean[i], set);
      }
      for (let j = 0; j < clean.length; j++) {
        if (i !== j) set.add(clean[j]);
      }
    }
  };
  for (const grp of CONFUSABLE_GROUPS) {
    addGroup(grp.items.map(it => it.word));
  }
  for (const set of CURATED_CONFUSABLE_SETS) {
    addGroup(set);
  }
  return map;
})();

const INDEX_CACHE = new WeakMap<WordItem[], { length: number; index: WordDistractorIndex }>();

function isPhraseOrSyntaxRaw(cleanWord: string): boolean {
  if (!cleanWord) return false;
  if (cleanWord.includes(' ')) return true;
  return /[~～…+＋,/]|過去分詞|比較級|最上級|形容詞|名詞|動詞|金額|時間|人|前置詞句|数詞|wh-/i.test(
    cleanWord
  );
}

function normalizePhraseKeys(raw: string): string[] {
  const cleaned = stripWordMarkup(raw)
    .toLowerCase()
    .replace(/\[[^\]]*\]|【[^】]*】|《[^》]*》|〈[^〉]*〉/g, ' ')
    .replace(/〜|～|…+|\.{3}/g, '~')
    .replace(/（[^）]*）/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];
  const keys = new Set<string>();
  const finalize = (s: string) => {
    const k = s
      .replace(/[+=～〜]/g, m => (m === '+' || m === '=' ? ' ' : '~'))
      .replace(/[,:;!?]/g, ' ')
      .replace(/\s*~\s*/g, ' ~ ')
      .replace(/\s+/g, ' ')
      .trim();
    if (k.length >= 2) keys.add(k);
    const noTilde = k.replace(/~/g, ' ').replace(/\s+/g, ' ').trim();
    if (noTilde.length >= 3) keys.add(noTilde);
  };

  finalize(cleaned);
  finalize(cleaned.replace(/\([^)]*\)/g, ' '));
  finalize(cleaned.replace(/[()]/g, ' '));

  // Split slash alternatives like "a / b"
  if (cleaned.includes(' / ')) {
    for (const part of cleaned.split(' / ')) {
      finalize(part.replace(/\([^)]*\)/g, ' '));
      finalize(part.replace(/[()]/g, ' '));
    }
  }
  return Array.from(keys);
}

const CURATED_PHRASE_CONFUSABLE_GROUPS: string[][] = [
  ['be familiar with ~', 'be familiar to ~'],
  ['be anxious to do', 'be anxious about ~', 'be anxious for ~'],
  ['hear of ~', 'hear from ~', 'hear about ~'],
  ['deal with ~', 'deal in ~'],
  ['make a from b', 'make a of b', 'make a out of b', 'be made of ~', 'be made from ~', 'be made into ~', 'be made up of ~'],
  ['look after ~', 'look for ~', 'look into ~', 'look up ~', 'look up to ~', 'look down on ~', 'look forward to ~', 'look out for ~', 'look over ~'],
  ['put off ~', 'put on', 'put out ~', 'put up ~', 'put up with ~', 'put away ~', 'put down ~'],
  ['take after ~', 'take care of ~', 'take a for b', 'take in ~', 'take off', 'take on ~', 'take over ~', 'take to ~', 'take up ~', 'take part in ~', 'take place'],
  ['turn down ~', 'turn in ~', 'turn into ~', 'turn off ~', 'turn on ~', 'turn out ~', 'turn over ~', 'turn to ~', 'turn up'],
  ['give away ~', 'give in', 'give off ~', 'give out', 'give up ~', 'give way to ~'],
  ['get along with ~', 'get away with ~', 'get by', 'get over ~', 'get rid of ~', 'get through ~', 'get to ~', 'get used to ~'],
  ['call at ~', 'call for ~', 'call in ~', 'call off ~', 'call on ~', 'call up ~'],
  ['bring about ~', 'bring back ~', 'bring down ~', 'bring forward ~', 'bring out ~', 'bring up ~'],
  ['come about', 'come across ~', 'come by ~', 'come down with ~', 'come into ~', 'come out', 'come over', 'come to ~', 'come true', 'come up with ~'],
  ['break down', 'break in', 'break into ~', 'break off ~', 'break out', 'break through ~', 'break up'],
  ['run across ~', 'run after ~', 'run away', 'run for ~', 'run into ~', 'run out of ~', 'run over ~'],
  ['set about ~', 'set aside ~', 'set back ~', 'set off', 'set out', 'set up ~'],
  ['keep away from ~', 'keep back ~', 'keep in touch with ~', 'keep off ~', 'keep on ~', 'keep up with ~'],
  ['go ahead', 'go by', 'go for ~', 'go off', 'go on', 'go out', 'go over ~', 'go through ~', 'go without ~'],
  ['stand by ~', 'stand for ~', 'stand out', 'stand up', 'stand up for ~', 'stand up to ~'],
  ['in time', 'on time', 'at times', 'at a time', 'at the same time', 'behind the times', 'for the time being', 'from time to time', 'in no time', 'once upon a time'],
  ['in order', 'out of order', 'in order to do', 'in order that'],
  ['in fact', 'in short', 'in brief', 'in detail', 'in general', 'in particular', 'in practice', 'in principle', 'in private', 'in public', 'in reality', 'in theory', 'in turn', 'in vain'],
  ['by accident', 'by chance', 'by far', 'by hand', 'by means of ~', 'by no means', 'by the way', 'by and large'],
  ['on purpose', 'on average', 'on behalf of ~', 'on board', 'on business', 'on duty', 'on earth', 'on the contrary', 'on the other hand', 'on the whole', 'on the spot', 'on the verge of ~'],
  ['at all', 'at ease', 'at first', 'at hand', 'at last', 'at least', 'at length', 'at most', 'at once', 'at present', 'at random', 'at risk', 'at stake', 'at will'],
  ['consist of ~', 'consist in ~', 'consist with ~'],
  ['result in ~', 'result from ~'],
  ['agree with ~', 'agree to ~', 'agree on ~'],
  ['succeed in ~', 'succeed to ~'],
  ['apply to ~', 'apply for ~'],
  ['live on ~', 'live up to ~', 'live with ~'],
  ['be tired of ~', 'be tired from ~'],
  ['be known for ~', 'be known to ~', 'be known as ~'],
  ['compare a with b', 'compare a to b'],
  ['used to do', 'be used to ~', 'be accustomed to ~'],
  ['a number of ~', 'the number of ~'],
  ['quite a few', 'only a few', 'a few', 'very few', 'quite a little'],
  ['cannot help ~ing', 'cannot help but do'],
  ['may well do', 'may as well do', 'might as well do', 'might as well ~ as ~', 'would rather ~ than ~', 'had better do'],
  ['no more than ~', 'not more than ~', 'no less than ~', 'not less than ~'],
  ['not always', 'not necessarily', 'not all ~', 'not both ~', 'not ~ at all', 'not ~ in the least', 'by no means', 'not possibly'],
  ['should have + 過去分詞', 'must have + 過去分詞', 'may have + 過去分詞', 'ought to have + 過去分詞', 'need not have + 過去分詞', 'cannot have + 過去分詞', 'will have + 過去分詞'],
  ['so ~ that ~', 'so that s will (can; may) ~', '~, so that', 'too ~ (for a) to do', '~ enough to do', 'such 形容詞 + 名詞 + that ~'],
  ['as (so) far as ~', 'as(so)long as ~', 'as soon as ~', 'as well as ~', 'as ~ as possible', 'as ~ as one can', 'as ~ as any', 'as ~ as ever'],
  ['no sooner ~ than ~', 'hardly ~ when (before) ~', 'it is not until ~ that ~', 'it won\'t be long before ~'],
  ['not a but b', 'not only a but (also) b', 'not so much a as b', 'a as well as b', 'either a or b', 'neither a nor b', 'both a and b'],
  ['that (this) is why ~', 'that (this) is because ~'],
  ['try ~ing', 'try to do', 'remember ~ing', 'remember to do', 'forget ~ing', 'forget to do', 'regret ~ing', 'regret to do'],
  ['one ~, another ~', 'one, the other'],
  ['it is ~ that ~', 'it is ~ for o to do', 'it is ~ wh- ~', 'it is not until ~ that ~', 'it seems that ~', 'it appears (to ~) that ~', 'it is said that ~', 'it occurs (to 人) that ~', 'it follows that ~', 'it is (about) time (that) ~'],
  ['if s were to do', 'if s should ~', 'were it not for ~', 'if it were not for ~', 'if s had 過去分詞, s would have 過去分詞'],
  ['be on the verge (point) of ~ing', 'it is no use (good) ~ing', 'be worth ~ing', 'feel like ~ing', 'there is no ~ing', 'what do you say to ~ing?'],
  ['in spite of ~', 'because of ~', 'instead of ~', 'in case of ~', 'for fear of ~'],
  ['by ~', 'until (till) ~', 'in ~', 'on ~'],
  ['enable o to do', 'cause o to do', 'get o to do', 'have + o + 原形', 'let o do', 'help o (to) do'],
];

const PHRASE_SYNONYM_LOOKUP: Map<string, Set<string>> = (() => {
  const map = new Map<string, Set<string>>();
  const addCluster = (phrases: string[]) => {
    const keyLists = phrases.map(p => normalizePhraseKeys(p));
    const allKeys = new Set<string>();
    keyLists.forEach(list => list.forEach(k => allKeys.add(k)));
    allKeys.forEach(k => {
      let set = map.get(k);
      if (!set) {
        set = new Set();
        map.set(k, set);
      }
      allKeys.forEach(other => {
        if (other !== k) set!.add(other);
      });
    });
  };
  for (const cluster of CORE_IDIOM_SYNONYM_CLUSTERS) {
    addCluster(cluster.map(([p]) => p));
  }
  for (const cluster of EXTRA_SYNONYM_CLUSTERS) {
    addCluster(cluster.map(([p]) => p));
  }
  for (const cluster of SYNTAX_SYNONYM_CLUSTERS) {
    addCluster(cluster.map(item => item.phrase));
  }
  return map;
})();

const PHRASE_ANTONYM_LOOKUP: Map<string, Set<string>> = (() => {
  const map = new Map<string, Set<string>>();
  const linkSides = (sideA: string[], sideB: string[]) => {
    const keysA = new Set<string>();
    const keysB = new Set<string>();
    sideA.forEach(p => normalizePhraseKeys(p).forEach(k => keysA.add(k)));
    sideB.forEach(p => normalizePhraseKeys(p).forEach(k => keysB.add(k)));
    keysA.forEach(ka => {
      let set = map.get(ka);
      if (!set) {
        set = new Set();
        map.set(ka, set);
      }
      keysB.forEach(kb => {
        if (kb !== ka) set!.add(kb);
      });
    });
    keysB.forEach(kb => {
      let set = map.get(kb);
      if (!set) {
        set = new Set();
        map.set(kb, set);
      }
      keysA.forEach(ka => {
        if (ka !== kb) set!.add(ka);
      });
    });
  };
  for (const [p1, , p2] of CORE_IDIOM_ANTONYM_PAIRS) {
    linkSides([p1], [p2]);
  }
  for (const [p1, , p2] of EXTRA_ANTONYM_PAIRS) {
    linkSides([p1], [p2]);
  }
  for (const pair of SYNTAX_ANTONYM_PAIRS) {
    linkSides(
      pair.a.map(x => x.phrase),
      pair.b.map(x => x.phrase)
    );
  }
  return map;
})();

const CURATED_PHRASE_CONFUSABLE_LOOKUP: Map<string, Set<string>> = (() => {
  const map = new Map<string, Set<string>>();
  for (const group of CURATED_PHRASE_CONFUSABLE_GROUPS) {
    const allKeys = new Set<string>();
    group.forEach(p => normalizePhraseKeys(p).forEach(k => allKeys.add(k)));
    allKeys.forEach(k => {
      let set = map.get(k);
      if (!set) {
        set = new Set();
        map.set(k, set);
      }
      allKeys.forEach(other => {
        if (other !== k) set!.add(other);
      });
    });
  }
  return map;
})();

const PHRASE_PREPOSITION_SET = new Set([
  'of', 'for', 'to', 'with', 'from', 'in', 'on', 'at', 'into', 'by', 'about',
  'over', 'under', 'up', 'down', 'off', 'out', 'away', 'after', 'before',
  'through', 'against', 'across', 'upon', 'toward', 'towards', 'as', 'than', 'when',
  'that', 'nor', 'or', 'but', 'without', 'around', 'between', 'among',
]);

const PHRASE_STOP_TOKENS = new Set([
  'a', 'an', 'the', 'b', 'c', 'd', 's', 'o', 'x', 'do', 'doing', 'one', "one's",
  'oneself', 'sb', 'sth', 'be', 'is', 'are', 'was', 'were',
]);

function extractPhraseFeatures(cleanWord: string): {
  isPhraseOrSyntax: boolean;
  phraseNormKeys: string[];
  phraseLeadWords: Set<string>;
  phrasePreps: Set<string>;
  phraseFrameTags: Set<string>;
} {
  const isPhraseOrSyntax = isPhraseOrSyntaxRaw(cleanWord);
  const phraseNormKeys = isPhraseOrSyntax ? normalizePhraseKeys(cleanWord) : [];
  const phraseLeadWords = new Set<string>();
  const phrasePreps = new Set<string>();
  const phraseFrameTags = new Set<string>();

  if (!isPhraseOrSyntax) {
    return { isPhraseOrSyntax, phraseNormKeys, phraseLeadWords, phrasePreps, phraseFrameTags };
  }

  const low = cleanWord
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/（[^）]*）/g, ' ')
    .replace(/〜|～|…|\.{3}/g, ' ')
    .trim();

  const words = low.match(/[a-z']+/g) || [];
  for (const w of words) {
    if (PHRASE_PREPOSITION_SET.has(w)) {
      phrasePreps.add(w);
    } else if (w.length >= 2 && !PHRASE_STOP_TOKENS.has(w)) {
      phraseLeadWords.add(w);
    }
  }

  // Structural grammar tags so syntax/idioms of the same family attract each other
  if (/~ing|ing\b/.test(cleanWord.toLowerCase())) phraseFrameTags.add('gerund');
  if (/\bto do\b/.test(low)) phraseFrameTags.add('infinitive');
  if (/過去分詞/.test(cleanWord)) phraseFrameTags.add('past_participle');
  if (/比較級|最上級/.test(cleanWord)) phraseFrameTags.add('comparison');
  if (/^\s*it\b/i.test(low)) phraseFrameTags.add('it_frame');
  if (/^\s*be\b/i.test(low)) phraseFrameTags.add('be_adj_frame');
  if (/^\s*(?:not|no|neither|never|hardly|scarcely)\b/i.test(low)) phraseFrameTags.add('neg_frame');
  if (/\b(?:may|might|would|should|must|cannot|can't|ought|need|had better)\b/.test(low)) {
    phraseFrameTags.add('modal_frame');
  }
  if (/^\s*(?:in|on|at|by|for|from|of|to|with|under|out of)\b/.test(low)) {
    const firstPrep = low.match(/^\s*(out of|[a-z]+)/)?.[1];
    if (firstPrep) phraseFrameTags.add(`lead_prep_${firstPrep}`);
  }
  if (/\b(?:if|were|had)\b/.test(low) && /(?:were to|should|would|not.*for|過去分詞)/.test(cleanWord)) {
    phraseFrameTags.add('subjunctive');
  }
  if (/\b(?:as|so)\b.*\bas\b/.test(low)) phraseFrameTags.add('as_as');
  if (/\bthat\b/.test(low)) phraseFrameTags.add('that_clause');

  return { isPhraseOrSyntax, phraseNormKeys, phraseLeadWords, phrasePreps, phraseFrameTags };
}

function extractPosCategory(meaning: string, word: string): { pos: PosCategory; detail: string } {
  const match = meaning.match(/\[([^\]]+)\]/);
  const tag = match ? match[1].trim() : '';
  if (tag.includes('他')) return { pos: 'verb', detail: '他' };
  if (tag.includes('自')) return { pos: 'verb', detail: '自' };
  if (tag.includes('動')) return { pos: 'verb', detail: '動' };
  if (tag.includes('名')) return { pos: 'noun', detail: '名' };
  if (tag.includes('形')) return { pos: 'adj', detail: '形' };
  if (tag.includes('副')) return { pos: 'adv', detail: '副' };
  if (tag.includes('前')) return { pos: 'prep', detail: '前' };
  if (tag.includes('接')) return { pos: 'conj', detail: '接' };
  if (tag.includes('助')) return { pos: 'aux', detail: '助' };
  if (tag.includes('代')) return { pos: 'pron', detail: '代' };
  if (tag.includes('句') || tag.includes('熟') || word.trim().includes(' ')) {
    return { pos: 'idiom', detail: tag || '句' };
  }
  return { pos: 'other', detail: tag };
}

function getBigrams(str: string): Set<string> {
  const s = `^${str}$`;
  const out = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) {
    out.add(s.slice(i, i + 2));
  }
  return out;
}

function extractMeaningCore(meaning: string): string {
  return stripWordMarkup(meaning)
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫]/g, ' ')
    .replace(/（[^）]*）/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/〈[^〉]*〉/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractJpTokens(meaningCore: string): Set<string> {
  const out = new Set<string>();
  const matches = meaningCore.match(/[\u4E00-\u9FFF]{1,4}|[\u30A0-\u30FF]{2,6}/g);
  if (matches) {
    for (const m of matches) {
      if (m.length >= 2) {
        out.add(m);
        // Add 2-char kanji sub-bigrams for semantic thematic matching
        for (let i = 0; i <= m.length - 2; i++) {
          out.add(m.slice(i, i + 2));
        }
      } else {
        // Single kanji is often meaningful (車, 人, 心, 食, 言, 学, 時, 力, 物, 事)
        if (!['事', '物', '人', '的', '化', '性', '感', '所', '方', '間'].includes(m)) {
          out.add(m);
        }
      }
    }
  }
  return out;
}

function extractGlossSegments(meaning: string): Set<string> {
  const out = new Set<string>();
  const cleaned = stripWordMarkup(meaning)
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/〈[^〉]*〉/g, '');
  const parts = cleaned.split(/[，、,／①②③④⑤⑥⑦⑧⑨⑩⑪⑫\n]+/);
  for (const raw of parts) {
    const seg = raw.replace(/^～[をにがでのへと]?\s*/, '').trim();
    if (seg.length >= 2) {
      out.add(seg);
    }
  }
  return out;
}

export function formatMeaningTextForQuiz(rawText: string): string {
  return stripWordMarkup(rawText)
    .replace(/^[①②③④⑤⑥⑦⑧⑨⑩⑪⑫]\s*/, '')
    .replace(/（(?:to\s+do|doing|that節|wh-節|通例[^）]*|しばしば[^）]*|主に[^）]*|文頭で|現在進行形で|否定文で|疑問文で|命令文で|受身で|複数形で|単数形で|A\s+and\s+B[^）]*|for\s+one's[^）]*|as\s+～)）/gi, '')
    .replace(/\((?:to\s+do|doing|that節|wh-節|通例[^)]*|for\s+one's[^)]*|as\s+～)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatWordMeaningOption(item: WordItem): string {
  const entries = parseWordEntries(item);
  if (entries.length === 0) return formatMeaningTextForQuiz(item.meaning);
  const first = entries[0];
  const body = formatMeaningTextForQuiz(first.meaningText);
  return stripWordMarkup(`${first.posTag ? `${first.posTag} ` : ''}${body}`).trim();
}

function buildEnToJpLabel(item: WordItem): string {
  return formatWordMeaningOption(item);
}

function parseLexiconTokensForId(id: number): { confusables: Set<string>; derivatives: Set<string> } {
  const confusables = new Set<string>();
  const derivatives = new Set<string>();
  const lex = LEAP_LEXICON_BY_ID[id];
  if (!lex) return { confusables, derivatives };

  if (lex.c) {
    for (const [pairStr] of lex.c) {
      // Remove example error tokens marked with ×
      const clean = pairStr.replace(/×\s*[a-zA-Z]+(?:\s+[a-zA-Z]+)*/g, '');
      const tokens = clean.match(/[a-zA-Z]{2,}/g);
      if (tokens) {
        for (const t of tokens) {
          const low = t.toLowerCase();
          if (
            ![
              'to',
              'of',
              'in',
              'on',
              'at',
              'for',
              'with',
              'from',
              'by',
              'do',
              'doing',
              'ing',
              'the',
              'and',
              'or',
              'is',
              'are',
              'be',
              'that',
              'sv',
              'something',
              'someone',
            ].includes(low)
          ) {
            confusables.add(low);
          }
        }
      }
    }
  }

  if (lex.d) {
    for (const [dWord] of lex.d) {
      const low = dWord.trim().toLowerCase();
      if (low) derivatives.add(low);
    }
  }

  return { confusables, derivatives };
}

function getOrBuildIndex(allWords: WordItem[]): WordDistractorIndex {
  const cached = INDEX_CACHE.get(allWords);
  if (cached && cached.length === allWords.length) {
    return cached.index;
  }

  // Detect whether this pool is an Idiom or Syntax deck (so we never mix LEAP single-word IDs!)
  const sampleLimit = Math.min(allWords.length, 30);
  let phraseSampleCount = 0;
  for (let i = 0; i < sampleLimit; i++) {
    const cw = stripWordMarkup(allWords[i].word).trim();
    if (isPhraseOrSyntaxRaw(cw)) phraseSampleCount++;
  }
  const isPhraseDeck = sampleLimit > 0 && phraseSampleCount * 2 >= sampleLimit;

  const byId = new Map<number, IndexedWord>();
  const byLower = new Map<string, IndexedWord[]>();
  const byPhraseKey = new Map<string, IndexedWord[]>();
  const byPos = new Map<PosCategory, IndexedWord[]>();
  const byFirstChar = new Map<string, IndexedWord[]>();
  const all: IndexedWord[] = [];

  for (const item of allWords) {
    const cleanWord = stripWordMarkup(item.word).trim();
    const lowerWord = cleanWord.toLowerCase();
    const firstWord = lowerWord.split(/\s+/)[0] || lowerWord;
    const { pos, detail } = extractPosCategory(item.meaning || '', cleanWord);
    const meaningCore = extractMeaningCore(item.meaning || '');
    const phraseFeats = extractPhraseFeatures(cleanWord);
    const useLeapLexicon = !isPhraseDeck && !phraseFeats.isPhraseOrSyntax;
    const { confusables: lexConf, derivatives } = useLeapLexicon
      ? parseLexiconTokensForId(item.id)
      : { confusables: new Set<string>(), derivatives: new Set<string>() };
    const globalConf =
      !isPhraseDeck && !phraseFeats.isPhraseOrSyntax
        ? GLOBAL_CONFUSABLE_LOOKUP.get(lowerWord) || GLOBAL_CONFUSABLE_LOOKUP.get(firstWord)
        : undefined;
    const confusables = new Set<string>(lexConf);
    if (globalConf) {
      globalConf.forEach(w => confusables.add(w));
    }
    confusables.delete(lowerWord);

    const indexed: IndexedWord = {
      item,
      cleanWord,
      lowerWord,
      firstWord,
      wordCount: cleanWord.split(/\s+/).filter(Boolean).length,
      length: cleanWord.length,
      pos,
      posDetail: detail,
      enToJpLabel: buildEnToJpLabel(item),
      jpToEnLabel: lowerWord,
      meaningCore,
      glossSegments: extractGlossSegments(item.meaning || ''),
      bigrams: getBigrams(firstWord),
      jpTokens: extractJpTokens(meaningCore),
      confusables,
      derivatives,
      ...phraseFeats,
    };

    all.push(indexed);
    byId.set(item.id, indexed);

    const lowList = byLower.get(lowerWord) || [];
    lowList.push(indexed);
    byLower.set(lowerWord, lowList);

    for (const pk of indexed.phraseNormKeys) {
      const pkList = byPhraseKey.get(pk) || [];
      pkList.push(indexed);
      byPhraseKey.set(pk, pkList);
    }

    const posList = byPos.get(pos) || [];
    posList.push(indexed);
    byPos.set(pos, posList);

    const fc = lowerWord.charAt(0);
    if (fc) {
      const fcList = byFirstChar.get(fc) || [];
      fcList.push(indexed);
      byFirstChar.set(fc, fcList);
    }
  }

  // Symmetrize lexicon contrasts across indexed words (if A lists B, B also gets A)
  if (!isPhraseDeck) {
    for (const w of all) {
      w.confusables.forEach(cname => {
        const matches = byLower.get(cname);
        if (matches) {
          for (const m of matches) {
            if (m.item.id !== w.item.id) {
              m.confusables.add(w.lowerWord);
            }
          }
        }
      });
    }
  }

  const index: WordDistractorIndex = {
    isPhraseDeck,
    byId,
    byLower,
    byPhraseKey,
    byPos,
    byFirstChar,
    all,
  };
  INDEX_CACHE.set(allWords, { length: allWords.length, index });
  return index;
}

function diceSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  a.forEach(tok => {
    if (b.has(tok)) inter++;
  });
  return (2 * inter) / (a.size + b.size);
}

function boundedEditDistance(a: string, b: string, maxDist = 3): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const m = a.length;
  const n = b.length;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

function hasPrefixFlipAntonym(w1: string, w2: string): boolean {
  const prefixes = ['un', 'in', 'im', 'il', 'ir', 'dis', 'non', 'mis', 'de', 'ex'];
  for (const p of prefixes) {
    if (w1.startsWith(p) && w1.slice(p.length) === w2) return true;
    if (w2.startsWith(p) && w2.slice(p.length) === w1) return true;
  }
  const oppositePairs: Array<[string, string]> = [
    ['in', 'ex'],
    ['im', 'ex'],
    ['in', 'out'],
    ['en', 'dis'],
    ['over', 'under'],
    ['pre', 'post'],
    ['pro', 'anti'],
    ['pro', 're'],
    ['super', 'sub'],
    ['up', 'down'],
    ['with', 'for'],
  ];
  for (const [p1, p2] of oppositePairs) {
    if (w1.startsWith(p1) && w2.startsWith(p2) && w1.slice(p1.length) === w2.slice(p2.length) && w1.slice(p1.length).length >= 3) {
      return true;
    }
    if (w1.startsWith(p2) && w2.startsWith(p1) && w1.slice(p2.length) === w2.slice(p1.length) && w1.slice(p2.length).length >= 3) {
      return true;
    }
  }
  return false;
}

function hasJpAntonymMatch(m1: string, m2: string): boolean {
  for (const [a, b] of JP_ANTONYM_PAIRS) {
    if ((m1.includes(a) && m2.includes(b)) || (m1.includes(b) && m2.includes(a))) {
      return true;
    }
  }
  return false;
}

function getCoreMeaningComparable(core: string): string {
  // Primary segment before comma or slash to catch synonyms with identical glosses
  return core.split(/[，、,／]/)[0].trim();
}

function isNearDuplicateMeaning(a: IndexedWord, b: IndexedWord): boolean {
  const ca = getCoreMeaningComparable(a.meaningCore);
  const cb = getCoreMeaningComparable(b.meaningCore);
  if (!ca || !cb) return false;
  if (ca === cb) return true;
  if (a.enToJpLabel.toLowerCase() === b.enToJpLabel.toLowerCase()) return true;
  let sharedSeg = false;
  a.glossSegments.forEach(seg => {
    if (b.glossSegments.has(seg)) sharedSeg = true;
  });
  return sharedSeg;
}

function isCuratedSynonymPair(a: IndexedWord, b: IndexedWord): boolean {
  for (const ka of a.phraseNormKeys) {
    const synSet = PHRASE_SYNONYM_LOOKUP.get(ka);
    if (!synSet) continue;
    for (const kb of b.phraseNormKeys) {
      if (ka === kb || synSet.has(kb)) return true;
    }
  }
  return false;
}

function lookupPairRelationScore(
  a: IndexedWord,
  b: IndexedWord,
  lookup: Map<string, Set<string>>
): boolean {
  for (const ka of a.phraseNormKeys) {
    const relSet = lookup.get(ka);
    if (!relSet) continue;
    for (const kb of b.phraseNormKeys) {
      if (relSet.has(kb)) return true;
    }
  }
  return false;
}

function scoreCandidate(
  target: IndexedWord,
  cand: IndexedWord,
  mode: WordDistractorMode | 'pdf_en_to_jp' | 'pdf_jp_to_en',
  difficulty: QuizDifficulty,
  isPhraseDeck: boolean
): number {
  const isMeaningChoice =
    mode === 'en_to_jp' || mode === 'listening' || mode === 'survival' || mode === 'pdf_en_to_jp';

  // Hard filter against synonyms that could be argued as also-correct
  if (isNearDuplicateMeaning(target, cand)) return -1000;
  if ((isPhraseDeck || target.isPhraseOrSyntax || cand.isPhraseOrSyntax) && isCuratedSynonymPair(target, cand)) {
    return -1000;
  }

  let score = 0;
  const isPhraseMode = isPhraseDeck || target.isPhraseOrSyntax || cand.isPhraseOrSyntax;

  if (isPhraseMode) {
    // A. Curated antonym / contrast pairs (e.g., result in vs result from, no less than vs not less than)
    if (lookupPairRelationScore(target, cand, PHRASE_ANTONYM_LOOKUP)) {
      score += 185;
    }
    // B. Curated phrase/syntax confusable clusters (e.g., look after vs look for vs look into)
    if (lookupPairRelationScore(target, cand, CURATED_PHRASE_CONFUSABLE_LOOKUP)) {
      score += 170;
    }

    // C. Shared content verbs / nouns / adjectives (e.g., look, put, take, turn, matter, sooner, used, worth)
    let sharedLead = 0;
    target.phraseLeadWords.forEach(tok => {
      if (cand.phraseLeadWords.has(tok)) sharedLead++;
    });
    if (sharedLead > 0) {
      score += Math.min(150, sharedLead * 60);
      // Extra lethal trap bonus when sharing lead/anchor word while differing in preposition/particle!
      let samePrepCount = 0;
      target.phrasePreps.forEach(p => {
        if (cand.phrasePreps.has(p)) samePrepCount++;
      });
      if (
        (target.phrasePreps.size > 0 || cand.phrasePreps.size > 0) &&
        samePrepCount < Math.max(target.phrasePreps.size, cand.phrasePreps.size)
      ) {
        score += 48;
      }
    }

    // D. Shared grammatical / structural frame (both ~ing, both past participle, both It..., both neg...)
    let sharedFrames = 0;
    target.phraseFrameTags.forEach(tag => {
      if (cand.phraseFrameTags.has(tag)) sharedFrames++;
    });
    if (sharedFrames > 0) {
      score += Math.min(84, sharedFrames * 38);
    }

    // E. Shared prepositions/particles (e.g., at ease vs at stake, in detail vs in vain)
    if (sharedLead === 0 && target.phrasePreps.size > 0 && cand.phrasePreps.size > 0) {
      let sharedPreps = 0;
      target.phrasePreps.forEach(p => {
        if (cand.phrasePreps.has(p)) sharedPreps++;
      });
      if (sharedPreps > 0) {
        score += Math.min(36, sharedPreps * 18);
      }
    }

    // F. Full-phrase bigram similarity & first-word match
    if (target.firstWord === cand.firstWord) {
      score += isMeaningChoice ? 18 : 28;
    }
    if (Math.abs(target.length - cand.length) <= 4) {
      const phraseEd = boundedEditDistance(
        target.lowerWord.slice(0, 26),
        cand.lowerWord.slice(0, 26),
        4
      );
      if (phraseEd <= 2) score += 52;
      else if (phraseEd <= 4) score += 28;
    }

    // G. Japanese antonym & semantic keyword overlap
    if (hasJpAntonymMatch(target.meaningCore, cand.meaningCore)) {
      score += isMeaningChoice ? 115 : 85;
    }
    if (target.jpTokens.size > 0 && cand.jpTokens.size > 0) {
      let sharedJp = 0;
      target.jpTokens.forEach(tok => {
        if (cand.jpTokens.has(tok)) sharedJp++;
      });
      if (sharedJp > 0) {
        score += isMeaningChoice ? Math.min(78, sharedJp * 26) : Math.min(48, sharedJp * 18);
      }
    }

    // H. Similar word count & length so choices look visually balanced
    const wcDiff = Math.abs(target.wordCount - cand.wordCount);
    if (wcDiff === 0) score += 16;
    else if (wcDiff === 1) score += 8;
    else if (wcDiff >= 4) score -= 12;

    const lenDiff = Math.abs(target.length - cand.length);
    if (lenDiff <= 4) score += 10;
    else if (lenDiff >= 14) score -= 12;

    // Nearby topic IDs (syntax sections group grammar topics, idiom sections group themes)
    const idDiff = Math.abs(target.item.id - cand.item.id);
    if (idDiff > 0 && idDiff <= 15) score += 24;
    else if (idDiff <= 45) score += 10;

    if (difficulty === 'easy') {
      score = score * 0.78;
    }
    score += Math.random() * (difficulty === 'hard' ? 5 : 9);
    return score;
  }

  // 1. Part-of-speech consistency (CRITICAL so options cannot be eliminated by [名] vs [他]!)
  if (target.pos !== 'other' && cand.pos !== 'other') {
    if (cand.pos === target.pos) {
      score += 54;
      if (target.posDetail && cand.posDetail === target.posDetail) {
        score += 14; // e.g., both [他] or both [自]
      }
    } else if (
      (mode === 'example_fill' || mode === 'jp_to_en' || mode === 'pdf_jp_to_en') &&
      target.derivatives.has(cand.lowerWord)
    ) {
      // In fill-in-the-blank or jp->en, same-root different-POS derivative is a GREAT grammar trap!
      score += 46;
    } else {
      score -= isMeaningChoice ? 115 : 42;
    }
  }

  // 2. Curated confusable pair / LEAP contrast pair
  if (target.confusables.has(cand.lowerWord) || target.confusables.has(cand.firstWord)) {
    score += difficulty === 'hard' ? 118 : difficulty === 'normal' ? 95 : 58;
  }

  // 3. Direct opposite / antonym pair (Japanese semantic antonym OR morphological prefix flip)
  if (hasPrefixFlipAntonym(target.firstWord, cand.firstWord)) {
    score += 98;
  }
  if (hasJpAntonymMatch(target.meaningCore, cand.meaningCore)) {
    score += isMeaningChoice ? 102 : 78;
  }

  // 4. Orthographic / phonological lookalike (crucial for jp_to_en, example_fill, and hard en_to_jp)
  const ed = boundedEditDistance(target.firstWord, cand.firstWord, 3);
  if (ed === 1) score += isMeaningChoice ? 64 : 90;
  else if (ed === 2) score += isMeaningChoice ? 46 : 68;
  else if (ed === 3 && Math.min(target.firstWord.length, cand.firstWord.length) >= 6) {
    score += isMeaningChoice ? 26 : 42;
  }

  const dice = diceSimilarity(target.bigrams, cand.bigrams);
  score += Math.round(dice * (isMeaningChoice ? 34 : 52));

  // Same prefix (2 or 3 letters)
  if (target.firstWord.length >= 4 && cand.firstWord.length >= 4) {
    if (target.firstWord.slice(0, 3) === cand.firstWord.slice(0, 3)) {
      score += isMeaningChoice ? 22 : 34;
    } else if (target.firstWord.slice(0, 2) === cand.firstWord.slice(0, 2)) {
      score += isMeaningChoice ? 12 : 20;
    }
  }

  // Same suffix (-tion, -ment, -able, -ous, -ive, -ate, -ize, -ly, -ed, -ing)
  if (target.firstWord.length >= 5 && cand.firstWord.length >= 5) {
    if (target.firstWord.slice(-3) === cand.firstWord.slice(-3)) {
      score += isMeaningChoice ? 12 : 22;
    } else if (target.firstWord.slice(-2) === cand.firstWord.slice(-2)) {
      score += isMeaningChoice ? 6 : 12;
    }
  }

  // Similar word length (so choices look visually uniform)
  const lenDiff = Math.abs(target.length - cand.length);
  if (lenDiff <= 1) score += 10;
  else if (lenDiff <= 2) score += 6;
  else if (lenDiff >= 6) score -= 10;

  // Same word count (phrase vs single word)
  if (target.wordCount === cand.wordCount) {
    score += 10;
  } else {
    score -= 18;
  }

  // 5. Semantic / LEAP chapter proximity (LEAP orders words by theme/topic!)
  const idDiff = Math.abs(target.item.id - cand.item.id);
  if (idDiff > 0 && idDiff <= 25) {
    score += 24;
  } else if (idDiff <= 80) {
    score += 12;
  }

  // Shared Japanese semantic keywords (kanji / katakana overlap without identical meaning)
  if (target.jpTokens.size > 0 && cand.jpTokens.size > 0) {
    let sharedJp = 0;
    target.jpTokens.forEach(tok => {
      if (cand.jpTokens.has(tok)) sharedJp++;
    });
    if (sharedJp > 0) {
      score += isMeaningChoice ? Math.min(72, sharedJp * 24) : Math.min(48, sharedJp * 18);
    }
  }

  // For 'easy', tone down extreme lookalikes slightly while still keeping same POS & plausible range
  if (difficulty === 'easy') {
    score = score * 0.65;
  }

  // Tiny jitter so repeated attempts show fresh combinations among top traps
  score += Math.random() * (difficulty === 'hard' ? 6 : 11);

  return score;
}

/**
 * Selects `neededCount` confusing, deceptive distractor WordItems from `pool`
 * for vocabulary quizzes, mock exams, and printable PDF tests.
 */
export function pickTrickyWordDistractors(
  target: WordItem,
  pool: WordItem[],
  mode: WordDistractorMode | 'pdf_en_to_jp' | 'pdf_jp_to_en',
  neededCount: number,
  difficulty: QuizDifficulty = 'normal',
  getCustomDisplayKey?: (item: WordItem) => string
): WordItem[] {
  if (pool.length <= 1 || neededCount <= 0) return [];

  const index = getOrBuildIndex(pool);
  let targetIndexed = index.byId.get(target.id);
  if (!targetIndexed) {
    const cleanWord = stripWordMarkup(target.word).trim();
    const lowerWord = cleanWord.toLowerCase();
    const firstWord = lowerWord.split(/\s+/)[0] || lowerWord;
    const { pos, detail } = extractPosCategory(target.meaning || '', cleanWord);
    const meaningCore = extractMeaningCore(target.meaning || '');
    const phraseFeats = extractPhraseFeatures(cleanWord);
    const useLeapLexicon = !index.isPhraseDeck && !phraseFeats.isPhraseOrSyntax;
    const { confusables: lexConf, derivatives } = useLeapLexicon
      ? parseLexiconTokensForId(target.id)
      : { confusables: new Set<string>(), derivatives: new Set<string>() };
    const globalConf = useLeapLexicon
      ? GLOBAL_CONFUSABLE_LOOKUP.get(lowerWord) || GLOBAL_CONFUSABLE_LOOKUP.get(firstWord)
      : undefined;
    const confusables = new Set<string>(lexConf);
    if (globalConf) globalConf.forEach(w => confusables.add(w));
    targetIndexed = {
      item: target,
      cleanWord,
      lowerWord,
      firstWord,
      wordCount: cleanWord.split(/\s+/).filter(Boolean).length,
      length: cleanWord.length,
      pos,
      posDetail: detail,
      enToJpLabel: buildEnToJpLabel(target),
      jpToEnLabel: lowerWord,
      meaningCore,
      glossSegments: extractGlossSegments(target.meaning || ''),
      bigrams: getBigrams(firstWord),
      jpTokens: extractJpTokens(meaningCore),
      confusables,
      derivatives,
      ...phraseFeats,
    };
  }

  const candidateMap = new Map<number, IndexedWord>();
  const addCandidate = (w?: IndexedWord) => {
    if (w && w.item.id !== target.id && !candidateMap.has(w.item.id)) {
      candidateMap.set(w.item.id, w);
    }
  };

  if (index.isPhraseDeck || targetIndexed.isPhraseOrSyntax || pool.length <= 950) {
    // Idiom (875) & Syntax (209) decks are small enough to score exhaustively in <0.5ms,
    // ensuring lookalike phrases starting with different words (put off vs call off,
    // no sooner vs hardly) are never missed.
    for (const w of index.all) addCandidate(w);
  } else {
    // A. Direct confusables & derivatives
    targetIndexed.confusables.forEach(cname => {
      const matches = index.byLower.get(cname);
      if (matches) matches.forEach(addCandidate);
    });
    targetIndexed.derivatives.forEach(dname => {
      const matches = index.byLower.get(dname);
      if (matches) matches.forEach(addCandidate);
    });

    // B. Same first character words (high orthographic overlap)
    const fc = targetIndexed.lowerWord.charAt(0);
    if (fc) {
      const sameFirst = index.byFirstChar.get(fc) || [];
      for (const w of sameFirst) addCandidate(w);
    }

    // C. Nearby LEAP IDs (±60 words = same thematic section)
    for (let d = -60; d <= 60; d++) {
      if (d === 0) continue;
      const neighbor = index.byId.get(target.id + d);
      if (neighbor) addCandidate(neighbor);
    }

    // D. Sample from same POS bucket
    const samePos = index.byPos.get(targetIndexed.pos) || [];
    if (samePos.length <= 240) {
      for (const w of samePos) addCandidate(w);
    } else {
      const targetEnd2 = targetIndexed.firstWord.slice(-2);
      for (const w of samePos) {
        if (
          (targetIndexed.firstWord.length >= 3 && w.firstWord.slice(-2) === targetEnd2) ||
          Math.abs(w.length - targetIndexed.length) <= 2
        ) {
          addCandidate(w);
          if (candidateMap.size >= 380) break;
        }
      }
    }

    if (candidateMap.size < neededCount * 10) {
      for (const w of index.all) addCandidate(w);
    }
  }

  const scored: Array<{ cand: IndexedWord; score: number }> = [];
  candidateMap.forEach(cand => {
    scored.push({
      cand,
      score: scoreCandidate(targetIndexed!, cand, mode, difficulty, index.isPhraseDeck),
    });
  });

  scored.sort((a, b) => b.score - a.score);

  const isMeaningChoice =
    mode === 'en_to_jp' || mode === 'listening' || mode === 'survival' || mode === 'pdf_en_to_jp';

  const getKey = (cand: IndexedWord): string => {
    if (getCustomDisplayKey) return getCustomDisplayKey(cand.item).trim().toLowerCase();
    return isMeaningChoice ? cand.enToJpLabel.trim().toLowerCase() : cand.jpToEnLabel;
  };

  const targetKey = getCustomDisplayKey
    ? getCustomDisplayKey(target).trim().toLowerCase()
    : isMeaningChoice
    ? targetIndexed.enToJpLabel.trim().toLowerCase()
    : targetIndexed.jpToEnLabel;

  const chosen: WordItem[] = [];
  const usedIds = new Set<number>([target.id]);
  const usedLabels = new Set<string>([targetKey]);

  for (const entry of scored) {
    if (chosen.length >= neededCount) break;
    if (entry.score < -500) continue;
    const key = getKey(entry.cand);
    if (!key || usedIds.has(entry.cand.item.id) || usedLabels.has(key)) continue;
    usedIds.add(entry.cand.item.id);
    usedLabels.add(key);
    chosen.push(entry.cand.item);
  }

  if (chosen.length < neededCount) {
    for (const cand of index.all) {
      if (chosen.length >= neededCount) break;
      const key = getKey(cand);
      if (usedIds.has(cand.item.id) || (key && usedLabels.has(key))) continue;
      usedIds.add(cand.item.id);
      if (key) usedLabels.add(key);
      chosen.push(cand.item);
    }
  }

  if (chosen.length < neededCount) {
    for (const cand of index.all) {
      if (chosen.length >= neededCount) break;
      if (usedIds.has(cand.item.id)) continue;
      usedIds.add(cand.item.id);
      chosen.push(cand.item);
    }
  }

  return chosen.slice(0, neededCount);
}

/**
 * Picks confusing extra dummy words for PDF word banks so students cannot
 * answer the final blanks solely by process of elimination.
 */
export function pickTrickyWordBankExtras(
  usedWords: Array<{ word: WordItem; answerToken: string }>,
  allPool: WordItem[],
  extraCount = 2
): string[] {
  if (usedWords.length === 0 || allPool.length <= usedWords.length || extraCount <= 0) return [];

  const usedIds = new Set(usedWords.map(u => u.word.id));
  const usedTokens = new Set(usedWords.map(u => u.answerToken.trim().toLowerCase()));
  const extras: string[] = [];

  for (const entry of usedWords) {
    if (extras.length >= extraCount) break;
    const distractors = pickTrickyWordDistractors(
      entry.word,
      allPool,
      'example_fill',
      4,
      'hard'
    );
    for (const d of distractors) {
      if (extras.length >= extraCount) break;
      const clean = stripWordMarkup(d.word).trim();
      const lower = clean.toLowerCase();
      if (!usedIds.has(d.id) && clean && !usedTokens.has(lower)) {
        usedIds.add(d.id);
        usedTokens.add(lower);
        extras.push(clean);
        break;
      }
    }
  }

  return extras;
}

const JP_WORD_ANTONYM_SWAP_PAIRS: Array<[string, string]> = [
  ['可能性が高い', '可能性が低い'],
  ['しそうだ', 'しそうにない'],
  ['しやすい', 'しにくい'],
  ['に満ちた', 'が欠けた'],
  ['許可する', '禁止する'],
  ['許可', '禁止'],
  ['増加させる', '減少させる'],
  ['増加する', '減少する'],
  ['増加', '減少'],
  ['増やす', '減らす'],
  ['増える', '減る'],
  ['上昇する', '下降する'],
  ['上昇', '下降'],
  ['拡大する', '縮小する'],
  ['拡大', '縮小'],
  ['拡張する', '縮小する'],
  ['延長する', '短縮する'],
  ['開始する', '終了する'],
  ['開始', '終了'],
  ['始める', '終える'],
  ['承認する', '拒否する'],
  ['承認', '拒否'],
  ['受け入れる', '拒否する'],
  ['認める', '否定する'],
  ['肯定する', '否定する'],
  ['肯定', '否定'],
  ['賛成する', '反対する'],
  ['賛成', '反対'],
  ['輸入する', '輸出する'],
  ['輸入', '輸出'],
  ['借りる', '貸す'],
  ['得る', '失う'],
  ['獲得する', '喪失する'],
  ['獲得', '喪失'],
  ['含む', '除外する'],
  ['建設する', '破壊する'],
  ['建設', '破壊'],
  ['保護する', '破壊する'],
  ['節約する', '浪費する'],
  ['節約', '浪費'],
  ['雇う', '解雇する'],
  ['雇用', '解雇'],
  ['出席する', '欠席する'],
  ['成功する', '失敗する'],
  ['成功', '失敗'],
  ['勝つ', '負ける'],
  ['勝利', '敗北'],
  ['利益', '損失'],
  ['長所', '短所'],
  ['利点', '欠点'],
  ['原因', '結果'],
  ['目的', '手段'],
  ['需要', '供給'],
  ['権利', '義務'],
  ['報酬', '罰則'],
  ['称賛する', '非難する'],
  ['称賛', '非難'],
  ['褒める', '非難する'],
  ['励ます', '落胆させる'],
  ['助ける', '妨げる'],
  ['促進する', '抑制する'],
  ['促進', '抑制'],
  ['維持する', '放棄する'],
  ['信頼する', '疑う'],
  ['信頼', '疑惑'],
  ['尊敬する', '軽蔑する'],
  ['尊敬', '軽蔑'],
  ['現れる', '消える'],
  ['隠す', '明かす'],
  ['覚える', '忘れる'],
  ['思い出す', '忘れる'],
  ['思い出させる', '思い出す'],
  ['買う', '売る'],
  ['開く', '閉じる'],
  ['集める', '散らす'],
  ['強める', '弱める'],
  ['広げる', '狭める'],
  ['可能な', '不可能な'],
  ['必要な', '不要な'],
  ['十分な', '不十分な'],
  ['適切な', '不適切な'],
  ['正確な', '不正確な'],
  ['明確な', '曖昧な'],
  ['確実な', '不確実な'],
  ['有利な', '不利な'],
  ['有効な', '無効な'],
  ['安全な', '危険な'],
  ['豊富な', '乏しい'],
  ['複雑な', '単純な'],
  ['具体的な', '抽象的な'],
  ['伝統的な', '革新的な'],
  ['公的な', '私的な'],
  ['公式の', '非公式の'],
  ['共通の', '固有の'],
  ['主要な', '副次的な'],
  ['重要な', '些細な'],
  ['一時的な', '永続的な'],
  ['積極的な', '消極的な'],
  ['楽観的な', '悲観的な'],
  ['主観的な', '客観的な'],
  ['自発的な', '強制的'],
  ['直接の', '間接の'],
  ['精神的な', '物質的な'],
  ['人工的な', '自然な'],
  ['国内の', '国際的な'],
  ['都市の', '田舎の'],
  ['古代の', '現代の'],
  ['以前の', '以後の'],
  ['先輩', '後輩'],
  ['最大の', '最小の'],
  ['多数の', '少数の'],
  ['有罪の', '無罪の'],
  ['謙虚な', '傲慢な'],
  ['勤勉な', '怠惰な'],
  ['貴重な', '無価値な'],
  ['安定した', '不安定な'],
  ['高い', '低い'],
  ['大きい', '小さい'],
  ['広い', '狭い'],
  ['長い', '短い'],
  ['多い', '少ない'],
  ['早い', '遅い'],
  ['強い', '弱い'],
  ['良い', '悪い'],
  ['よい', '悪い'],
  ['明るい', '暗い'],
  ['熱い', '冷たい'],
  ['暑い', '寒い'],
  ['重い', '軽い'],
  ['古い', '新しい'],
  ['近い', '遠い'],
  ['誤った', '正しい'],
  ['偽の', '本物の'],
  ['記憶', '忘却'],
  ['観察', '推測'],
  ['発見', '発明'],
  ['補償', '保証'],
  ['延期する', '中止する'],
  ['要求する', '拒絶する'],
  ['説得する', '強要する'],
  ['依存する', '自立する'],
  ['競争する', '協力する'],
  ['生産する', '消費する'],
  ['成長する', '衰退する'],
  ['解決する', '悪化させる'],
  ['退屈している', '退屈させる'],
  ['興味がある', '興味を引く'],
  ['驚いている', '驚かせるような'],
  ['満足している', '満足させるような'],
  ['がっかりしている', 'がっかりさせる'],
  ['感動させる', '感動する'],
  ['満足させる', '満足する'],
  ['驚かせる', '驚く'],
  ['喜ばせる', '喜ぶ'],
  ['気づく', '見落とす'],
  ['無視する', '重視する'],
  ['避ける', '直面する'],
  ['耐える', '屈する'],
  ['貢献する', '悪影響を及ぼす'],
  ['一致する', '対立する'],
  ['主張する', '否定する'],
  ['推測する', '断定する'],
  ['予測する', '振り返る'],
  ['提案する', '反対する'],
  ['説明する', '誤解する'],
  ['修正する', '維持する'],
  ['従う', '逆らう'],
  ['提供する', '要求する'],
  // Syntax & grammar construction confusion traps
  ['すべきだったのに', 'する必要がなかったのに'],
  ['したに違いない', 'したかもしれない'],
  ['したに違いない', 'したはずがない'],
  ['するつもりだったのに', 'すべきだったのに'],
  ['することを忘れる', 'したことを忘れる'],
  ['することを覚えている', 'したことを覚えている'],
  ['することを後悔する', '残念ながら～する'],
  ['残念ながら～する', 'したことを後悔する'],
  ['試しに～してみる', '～しようとする'],
  ['しても無駄だ', 'する価値がある'],
  ['する価値がある', 'しても無駄だ'],
  ['にもかかわらず', 'だから'],
  ['にもかかわらず', 'のために'],
  ['すればするほど', 'たとえ～でも'],
  ['するだけでなく', 'ではなく'],
  ['だけでなく', 'ではなく'],
  ['の方よい', 'よりむしろ'],
  ['の方がよい', 'のも当然だ'],
  ['のも当然だ', 'の方がよい'],
  ['する方がましだ', 'するのも当然だ'],
  ['言われている', 'に違いない'],
  ['して初めて', 'するとすぐに'],
  ['するやいなや', 'して初めて'],
  ['するとすぐ', 'して初めて'],
  ['するまでには', 'するたびに'],
  ['までには', 'までずっと'],
  ['までずっと', 'までには'],
  ['必ずしも～', 'まったく～ない'],
  ['まったく～ない', '必ずしも～とは限らない'],
  ['決して～ない', '必ずしも～とは限らない'],
  ['少しも～ない', 'ある程度～だ'],
  ['以前はよく～したものだ', '～することに慣れている'],
  ['～することに慣れている', '以前はよく～したものだ'],
  ['なんと～も', '少なくとも～'],
  ['ほんの～しか', 'なんと～も'],
  ['せいぜい', '少なくとも'],
  ['少なくとも', 'せいぜい'],
  ['さらに悪いことには', 'さらに良いことには'],
  ['そういうわけで', 'それは～だからだ'],
  ['～だからだ', 'そういうわけで～'],
  ['厳密に言うと', '大ざっぱに言うと'],
  ['大ざっぱに言うと', '厳密に言うと'],
  ['何とか～する', '～できない'],
  ['～できない', '何とか～する'],
  ['～する限りでは', '～しさえすれば'],
  ['～しさえすれば', '～する限りでは'],
  ['～しないように', '～するために'],
  ['～するために', '～しないように'],
  ['～に加えて', '～を除いて'],
  ['～を除けば', '～に加えて'],
  ['～の代わりに', '～に加えて'],
  ['～と比較すると', '～とは対照的に'],
  ['～とは対照的に', '～と同様に'],
  ['～を引き起こす', '～から生じる'],
  ['～から生じる', '～を引き起こす'],
  ['～に遅れる', '～に間に合う'],
  ['～に間に合う', '～に遅れる'],
  ['時間通りに', '時間に余裕を持って'],
  ['～に頼る', '～から独立する'],
  ['～に慣れて', '～に不慣れで'],
  ['～を尊敬する', '～を見下す'],
  ['～を見失う', '～を見かける'],
  ['わざと', '偶然に'],
  ['故意に', 'うっかり'],
  ['公然と', 'ひそかに'],
  ['個人的に', '人前で'],
  ['理論上は', '実際は'],
  ['概して', '詳細に'],
  ['要するに', '詳しく言うと'],
  ['ほとんど～ない', 'かなり多くの～'],
  ['ほんの一握りの', 'たくさんの'],
  ['～に飽きる', '～に夢中になる'],
  ['～に関心がある', '～に無関心である'],
  ['～に責任がある', '～とは無関係である'],
  ['～のおかげである', '～のせいである'],
  ['～のせいにする', '～のおかげにする'],
  ['～に恵まれて', '～が不足して'],
  ['～と連絡を取る', '～と連絡が途絶える'],
  ['～に追いつく', '～に遅れをとる'],
  ['～を明るみに出す', '～を秘密にしておく'],
  ['～と調和して', '～と対立して'],
  ['～を提出する', '～を配布する'],
  ['～を引き受ける', '～を断る'],
  ['～と結婚する', '～と離婚する'],
  ['役に立つ', '役に立たない'],
  ['正常な状態で', '故障して'],
  ['時代遅れの', '最新の'],
  ['永久に', 'しばらくの間'],
  ['いつも', 'めったに～ない'],
  ['時々', 'いつも'],
];

const JP_WORD_NEAR_NUANCE_RULES: Array<(body: string) => string | null> = [
  // Syntax-specific tense / gerund-infinitive / modal nuance traps
  b => (/すべきだったのに/.test(b) ? b.replace(/すべきだったのに/, 'する必要がなかったのに') : null),
  b => (/する必要がなかったのに/.test(b) ? b.replace(/する必要がなかったのに/, 'すべきだったのに') : null),
  b => (/したに違いない/.test(b) ? b.replace(/したに違いない/, 'したはずがない') : null),
  b => (/したはずがない/.test(b) ? b.replace(/したはずがない/, 'したかもしれない') : null),
  b => (/したことを/.test(b) ? b.replace(/したことを/, 'することを') : null),
  b => (/することを/.test(b) ? b.replace(/することを/, 'したことを') : null),
  b => (/するだけでなく/.test(b) ? b.replace(/するだけでなく/, 'ではなく') : null),
  b => (/A([^，、。]+)B/.test(b) && !/B([^，、。]+)A/.test(b) ? b.replace(/A([^，、。]+)B/g, 'B$1A') : null),
  b => (/（実際しなかったが）/.test(b) ? b.replace(/（実際しなかったが）/, '（実際したが）') : null),
  b => (/（実際したが）/.test(b) ? b.replace(/（実際したが）/, '（実際しなかったが）') : null),
  // Voice & causative nuance traps (～させる <-> ～される / ～する)
  b => (/～を([^，、。]+?)させる$/.test(b) ? b.replace(/～を([^，、。]+?)させる$/, '～に$1する') : null),
  b => (/～を([^，、。]+?)する$/.test(b) ? b.replace(/～を([^，、。]+?)する$/, '～に$1させる') : null),
  b => (/～を([^，、。]+?)する$/.test(b) ? b.replace(/～を([^，、。]+?)する$/, '～を$1せずに済ます') : null),
  b => (/～から([^，、。]+?)する$/.test(b) ? b.replace(/～から([^，、。]+?)する$/, '～へ$1する') : null),
  b => (/～へ([^，、。]+?)する$/.test(b) ? b.replace(/～へ([^，、。]+?)する$/, '～から$1する') : null),
  b => (/～について/.test(b) ? b.replace(/～について/, '～にもかかわらず') : null),
  b => (/～に関して/.test(b) ? b.replace(/～に関して/, '～を除いて') : null),
  b => (/～によって/.test(b) ? b.replace(/～によって/, '～にもかかわらず') : null),
  b => (/～のために/.test(b) ? b.replace(/～のために/, '～にもかかわらず') : null),
  b => (/～として/.test(b) ? b.replace(/～として/, '～の代わりに') : null),
  b => (/～に加えて/.test(b) ? b.replace(/～に加えて/, '～とは無関係に') : null),
  b => (/～しながら/.test(b) ? b.replace(/～しながら/, '～せずに') : null),
  b => (/～した後で/.test(b) ? b.replace(/～した後で/, '～する前に') : null),
  b => (/～する前に/.test(b) ? b.replace(/～する前に/, '～した後で') : null),
  b => (/～するまで/.test(b) ? b.replace(/～するまで/, '～するとすぐ') : null),
  b => (/～するとすぐ/.test(b) ? b.replace(/～するとすぐ/, '～して初めて') : null),
  b => (/～であればあるほど/.test(b) ? b.replace(/～であればあるほど/, 'どれほど～であっても') : null),
  b => (/～かもしれない/.test(b) ? b.replace(/～かもしれない/, '～に違いない') : null),
  b => (/～に違いない/.test(b) ? b.replace(/～に違いない/, '～かもしれない') : null),
  b => (/～べきだ/.test(b) ? b.replace(/～べきだ/, '～する必要がない') : null),
  b => (/～ようだ/.test(b) ? b.replace(/～ようだ/, '～はずがない') : null),
  b => (/～やすい/.test(b) ? b.replace(/～やすい/, '～にくい') : null),
  b => (/～にくい/.test(b) ? b.replace(/～にくい/, '～やすい') : null),
  // Negative / Positive affix traps
  b => (/^(不|無|非)([\u4E00-\u9FFF]{2,4}[なの]?)$/.test(b) ? b.replace(/^(?:不|無|非)/, '') : null),
  b => (/^([\u4E00-\u9FFF]{2,3})(な|の)$/.test(b) && !/^(?:不|無|非|未)/.test(b) ? `不${b}` : null),
  b => (/^([\u4E00-\u9FFF]{2,3})性$/.test(b) && !/^(?:不|無|非)/.test(b) ? `非${b}` : null),
  b => (/できる/.test(b) ? b.replace(/できる/, 'できない') : null),
  b => (/できない/.test(b) ? b.replace(/できない/, 'できる') : null),
  b => (/ない$/.test(b) && b.length >= 4 && !/(?:～|とは限ら|てはいられ|ずに|わけでは|もはや)/.test(b) && !/～[^，、。]{0,3}ない$/.test(b) ? b.replace(/ない$/, 'やすい') : null),
  b => (/～ない$/.test(b) ? b.replace(/～ない$/, '～しないとは限らない') : null),
  // Grammatical Japanese clause-ending shifts (guaranteed grammatical for idioms & syntax)
  b => (/している$/.test(b) ? b.replace(/している$/, 'していない') : null),
  b => (/されている$/.test(b) ? b.replace(/されている$/, 'されていない') : null),
  b => (/ておく$/.test(b) ? b.replace(/ておく$/, '忘れる') : null),
  b => (/てしまう$/.test(b) ? b.replace(/てしまう$/, 'ずにいる') : null),
  b => (/がある$/.test(b) ? b.replace(/がある$/, 'がない') : null),
  b => (/がない$/.test(b) ? b.replace(/がない$/, 'がある') : null),
  b => (/になる$/.test(b) ? b.replace(/になる$/, 'でなくなる') : null),
  b => (/である$/.test(b) ? b.replace(/である$/, 'ではない') : null),
  b => (/する$/.test(b) && !/(?:しない|させる|される)$/.test(b) ? b.replace(/する$/, 'しなくなる') : null),
  b => (/する$/.test(b) && !/(?:しない|させる|される)$/.test(b) ? b.replace(/する$/, 'せずにいる') : null),
  b => (/～に([^，、。]+)$/.test(b) ? b.replace(/～に([^，、。]+)$/, '～から$1') : null),
  b => (/～を([^，、。]+)$/.test(b) && b.length >= 5 ? b.replace(/～を([^，、。]+)$/, '～に$1させる') : null),
  b => (/～と([^，、。]+)$/.test(b) ? b.replace(/～と([^，、。]+)$/, '～から$1') : null),
  b => (/中で$/.test(b) ? b.replace(/中で$/, 'を終えて') : null),
  b => (/^([^，、。]+)だ$/.test(b) && b.length >= 4 ? b.replace(/だ$/, 'ではない') : null),
];

function generateSyntheticWordMeaningTraps(
  target: WordItem,
  maxCount: number,
  isPhraseOrSyntax = false
): string[] {
  if (maxCount <= 0) return [];
  const baseFormatted = formatWordMeaningOption(target);
  if (!baseFormatted) return [];

  const posMatch = baseFormatted.match(/^(\[[^\]]+\]\s*)(.*)$/);
  const posPrefix = posMatch ? posMatch[1] : '';
  const body = posMatch ? posMatch[2] : baseFormatted;
  if (!body) return [];

  const fullTargetRaw = stripWordMarkup(target.meaning || '');
  const traps: string[] = [];
  const seen = new Set<string>([baseFormatted.toLowerCase()]);

  const tryPush = (mutatedBody: string | null, changedKeyword?: string) => {
    if (!mutatedBody || traps.length >= maxCount) return;
    const cleanBody = mutatedBody.trim();
    if (!cleanBody || cleanBody === body) return;
    if (changedKeyword && changedKeyword.length >= 2 && fullTargetRaw.includes(changedKeyword)) {
      return; // Never generate a trap that matches one of the item's actual senses
    }
    const fullTrap = `${posPrefix}${cleanBody}`.trim();
    const low = fullTrap.toLowerCase();
    if (seen.has(low)) return;
    seen.add(low);
    traps.push(fullTrap);
  };

  // 1. Bidirectional Japanese antonym / reverse-concept pairs
  for (const [a, b] of JP_WORD_ANTONYM_SWAP_PAIRS) {
    if (traps.length >= maxCount) break;
    if (body.includes(a)) {
      tryPush(body.replace(a, b), b);
    } else if (body.includes(b)) {
      tryPush(body.replace(b, a), a);
    }
  }

  // 2. Voice / causative / nuance / clause-ending traps
  if (traps.length < maxCount) {
    for (const rule of JP_WORD_NEAR_NUANCE_RULES) {
      if (traps.length >= maxCount) break;
      const cand = rule(body);
      if (cand) {
        tryPush(cand);
      }
    }
  }

  // 3. Guaranteed idiomatic nuance-contrast fallback for phrases/syntax that had no keyword hit
  if (isPhraseOrSyntax && traps.length < maxCount) {
    const firstClause = body.split(/[，、]/)[0].trim();
    if (firstClause && firstClause.length >= 3) {
      if (!/(?:ない|ず|ぬ|否|無|反|逆|除外)/.test(firstClause)) {
        tryPush(`${firstClause}（ただし例外的に）`.replace(/（ただし例外的に）$/, 'のではなく'));
        tryPush(`${firstClause}ことはない`);
      } else {
        tryPush(`${firstClause}こともよくある`);
      }
    }
  }

  return traps.slice(0, maxCount);
}

/**
 * Builds ultra-tricky Japanese meaning choices for `en_to_jp`, `listening`, `survival`,
 * Mock Exam `en_to_jp`, and Printable PDF `mcq_en_to_jp` — blending top real lookalike/confusable
 * items with synthetic deceptive Japanese nuance/antonym/voice traps stored as label overrides.
 */
export function buildTrickyWordMeaningSelection(
  target: WordItem,
  pool: WordItem[],
  neededDistractors: number,
  difficulty: QuizDifficulty = 'normal',
  isNoneCorrect = false
): {
  distractors: WordItem[];
  optionLabelOverrides: Record<number, string>;
} {
  const realDistractors = pickTrickyWordDistractors(
    target,
    pool,
    'en_to_jp',
    neededDistractors,
    difficulty,
    formatWordMeaningOption
  );

  const index = getOrBuildIndex(pool);
  const isPhrase = index.isPhraseDeck || isPhraseOrSyntaxRaw(stripWordMarkup(target.word));

  const optionLabelOverrides: Record<number, string> = {};
  const usedLabels = new Set<string>([formatWordMeaningOption(target).trim().toLowerCase()]);

  for (const d of realDistractors) {
    const cleanLabel = formatWordMeaningOption(d);
    optionLabelOverrides[d.id] = cleanLabel;
    usedLabels.add(cleanLabel.toLowerCase());
  }

  const desiredSyntheticCount = isNoneCorrect
    ? isPhrase
      ? 2
      : 1
    : isPhrase
    ? difficulty === 'easy'
      ? 1
      : 2
    : difficulty === 'hard'
    ? 2
    : 1;

  const syntheticTraps = generateSyntheticWordMeaningTraps(
    target,
    desiredSyntheticCount + 2,
    isPhrase
  ).filter(t => !usedLabels.has(t.toLowerCase()));

  let trapIdx = 0;
  for (
    let i = realDistractors.length - 1;
    i >= 0 && trapIdx < syntheticTraps.length && trapIdx < desiredSyntheticCount;
    i--
  ) {
    if (realDistractors.length > 1 && i === 0) break;
    const slotWord = realDistractors[i];
    const trap = syntheticTraps[trapIdx++];
    optionLabelOverrides[slotWord.id] = trap;
    usedLabels.add(trap.toLowerCase());
  }

  return {
    distractors: realDistractors,
    optionLabelOverrides,
  };
}

const ENGLISH_SYNTAX_AND_IDIOM_TRAPS: Array<[RegExp, string[]]> = [
  [/\bno sooner\b.*\bthan\b/i, ['no sooner ~ when ~', 'not sooner ~ than ~', 'hardly ~ than ~']],
  [/\bhardly\b.*\bwhen\b/i, ['hardly ~ than ~', 'scarcely ~ than ~', 'no sooner ~ when ~']],
  [/\bit is not until\b.*\bthat\b/i, ['it is not until ~ when ~', 'it is until ~ that ~', 'it was not until ~ which ~']],
  [/\bnot until\b/i, ['not until ~ when ~', 'until ~ that ~']],
  [/\bused to do\b/i, ['be used to do', 'used to ~ing', 'get used to do']],
  [/\bbe used to\b/i, ['be used to do', 'used to ~ing', 'be used for do']],
  [/\bbe accustomed to\b/i, ['be accustomed to do', 'be accustomed with ~', 'be accustomed for ~']],
  [/\bmay well do\b/i, ['may well to do', 'may as well do', 'might well to do']],
  [/\bmay as well do\b/i, ['may well do', 'may as well to do', 'had better to do']],
  [/\bmight as well\b.*\bas\b/i, ['might as well ~ than ~', 'may well ~ as ~', 'would rather ~ as ~']],
  [/\bwould rather\b.*\bthan\b/i, ['would rather ~ to ~', 'would rather to ~ than ~', 'had rather ~ as ~']],
  [/\bhad better do\b/i, ['had better to do', 'have better do', 'would better do']],
  [/\bshould have\s*\+?\s*過去分詞/i, ['should have + 原形', 'should to have + 過去分詞', 'need not have + 過去分詞']],
  [/\bought to have\s*\+?\s*過去分詞/i, ['ought have + 過去分詞', 'ought to have + 原形', 'need not have + 過去分詞']],
  [/\bneed not have\s*\+?\s*過去分詞/i, ['need not to have + 過去分詞', 'did not need to have + 過去分詞', 'should not have + 原形']],
  [/\bmust have\s*\+?\s*過去分詞/i, ['must have + 原形', 'must be + 過去分詞', 'cannot have + 過去分詞']],
  [/\bmay have\s*\+?\s*過去分詞/i, ['may have + 原形', 'may be + 過去分詞', 'must have + 過去分詞']],
  [/\bwill have\s*\+?\s*過去分詞/i, ['will have + 原形', 'would have + 過去分詞', 'will be + 過去分詞']],
  [/\bbe said to have\b/i, ['be said to + 原形', 'be said that have + 過去分詞', 'is said having + 過去分詞']],
  [/\bcannot.*help\s+~ing/i, ['cannot help to do', 'cannot help but ~ing', 'cannot help do']],
  [/\bcannot help but do\b/i, ['cannot help but ~ing', 'cannot help to do', 'cannot but ~ing']],
  [/\bwith a view to\b/i, ['with a view to do', 'with a view of ~ing', 'in a view to ~ing']],
  [/\bbe worth\s+~ing/i, ['be worth to do', 'be worthy ~ing', 'it is worth to do']],
  [/\bit is no use\b/i, ['it is no use to do', 'it is not use ~ing', 'there is no use to do']],
  [/\bthere is no ~ing\b/i, ['there is no to do', 'it is no ~ing', 'there has no ~ing']],
  [/\bfeel like ~ing\b/i, ['feel like to do', 'feel to ~ing', 'feel as ~ing']],
  [/\bwhat do you say to ~ing/i, ['what do you say to do?', 'how do you say to ~ing?', 'what do you think to ~ing?']],
  [/\bbe on the verge\b/i, ['be on the verge to do', 'be at the verge of ~ing', 'be in the verge of ~ing']],
  [/\bit is\s*\(about\)\s*time\b/i, ['it is time that S will ~', 'this is about time ~', 'it is high time to ~ing']],
  [/\bthe 比較級\b.*\bthe 比較級\b/i, ['more 比較級 ~, more 比較級 ~', 'the 最上級 ~, the 最上級 ~', 'as 比較級 ~, as 比較級 ~']],
  [/\bnot only a but\b/i, ['not only A and (also) B', 'not A but (also) B', 'not only A as well as B']],
  [/\bnot a but b\b/i, ['not A and B', 'not only A but B', 'not A or B']],
  [/\bnot so much a as b\b/i, ['not so much A than B', 'not as many A as B', 'not much A as B']],
  [/\bneither a nor b\b/i, ['neither A or B', 'either A nor B', 'neither A and B']],
  [/\beither a or b\b/i, ['either A nor B', 'neither A or B', 'both A or B']],
  [/\bboth a and b\b/i, ['both A as well as B', 'both A or B', 'either A and B']],
  [/\bno less than\b/i, ['not less than ~', 'no less as ~', 'no fewer as ~']],
  [/\bnot less than\b/i, ['no less than ~', 'not less as ~', 'no fewer than ~']],
  [/\bno more than\b/i, ['not more than ~', 'no more as ~', 'not any more ~']],
  [/\ba is to b what c is to d\b/i, ['A is to B that C is to D', 'A is for B what C is for D', 'A is to B which C is to D']],
  [/\bso ~ that ~\b/i, ['such ~ that ~', 'too ~ that ~', 'so ~ which ~']],
  [/\btoo ~ \(for a\) to do\b/i, ['too ~ (for A) ~ing', 'so ~ (for A) to do', 'too ~ that A can do']],
  [/\benough to do\b/i, ['enough ~ to do', '~ enough for do', 'so enough to do']],
  [/\blest s\b/i, ['lest S should not ~', 'lest S will not ~', 'in case S should not ~']],
  [/\bin order that\b/i, ['in order that S to do', 'in order for S may ~', 'so as that S may ~']],
  [/\bso that s\b/i, ['so that S to do', 'so as that S will ~', 'such that S will ~']],
  [/\bif s were to do\b/i, ['if S was to ~ing', 'if S will to do', 'were S to doing']],
  [/\bwere it not\b/i, ['if it was not for ~', 'were not it for ~', 'would it not be for ~']],
  [/\bif it were not\b/i, ['if it was not for ~', 'if there were not for ~', 'were it not of ~']],
  [/\bprevent.*from ~ing\b/i, ['prevent O to do', 'prevent O of ~ing', 'keep O to ~ing']],
  [/\bas\s*\(?\s*so\s*\)?\s*far as\b/i, ['as long as ~', 'so far to ~', 'as far than ~']],
  [/\bas\s*\(?\s*so\s*\)?\s*long as\b/i, ['as far as ~', 'so long than ~', 'as long that ~']],
  [/\bnever without ~ing\b/i, ['never without to do', 'never with ~ing', 'always without ~ing']],
  [/\bcannot do too ~\b/i, ['cannot do so ~', 'can do too ~', 'cannot be too ~ing']],
  [/\bthat\s*\(this\)\s*is why\b/i, ['that is because ~', 'that is the reason why ~ is', 'this is for why ~']],
  [/\bthat\s*\(this\)\s*is because\b/i, ['that is why ~', 'that is because of ~ing', 'this is the reason because ~']],
  [/\b~, which\b/i, ['~, that ~', '~, what ~']],
  [/\b~, where\b/i, ['~, which ~', '~, that ~']],
  [/\b~, when\b/i, ['~, what ~', '~, that ~']],
  [/\bdespite\b/i, ['despite of ~', 'despite for ~']],
  [/\bin spite of\b/i, ['despite of ~', 'in spite for ~', 'on spite of ~']],
  [/\bbecause of\b/i, ['because for ~', 'because from ~', 'due of ~']],
  [/\bdue to\b/i, ['due of ~', 'due for ~', 'owing of ~']],
  [/\bowing to\b/i, ['owing of ~', 'owing for ~', 'due of ~']],
  [/\bon account of\b/i, ['in account of ~', 'on account for ~', 'at account of ~']],
  [/\bconsist of\b/i, ['be consisted of ~', 'consist from ~', 'consist with ~']],
  [/\bresult in\b/i, ['result from ~', 'result to ~', 'result into ~']],
  [/\bresult from\b/i, ['result in ~', 'result of ~', 'result by ~']],
  [/\bprefer a to b\b/i, ['prefer A than B', 'prefer A over than B', 'like A to B']],
  [/\bprior to\b/i, ['prior than ~', 'prior before ~', 'previous than ~']],
  [/\bsuperior to\b/i, ['superior than ~', 'more superior to ~', 'superior over ~']],
  [/\binferior to\b/i, ['inferior than ~', 'more inferior to ~', 'inferior from ~']],
  [/\bprovide a with b\b/i, ['provide A for B', 'provide A to B', 'supply A to B']],
  [/\baccuse a of b\b/i, ['accuse A for B', 'blame A of B', 'accuse A with B']],
  [/\bblame a for b\b/i, ['blame A of B', 'accuse A for B', 'blame A with B']],
  [/\bremind a of b\b/i, ['remind A about to B', 'remember A of B', 'remind A to B']],
  [/\brob a of b\b/i, ['rob A from B', 'steal A of B', 'deprive A from B']],
  [/\bdeprive a of b\b/i, ['deprive A from B', 'deprive B of A', 'rob A from B']],
];

const ENGLISH_PREP_SWAP_MAP: Record<string, string[]> = {
  of: ['from', 'for', 'with', 'to'],
  for: ['to', 'of', 'at', 'with'],
  to: ['for', 'with', 'from', 'at'],
  with: ['to', 'by', 'for', 'from'],
  from: ['of', 'to', 'with', 'by'],
  in: ['on', 'at', 'into', 'by'],
  on: ['in', 'at', 'upon', 'off'],
  at: ['in', 'on', 'to', 'by'],
  by: ['with', 'in', 'at', 'for'],
  into: ['to', 'in', 'onto'],
  up: ['out', 'down', 'off'],
  off: ['out', 'on', 'away'],
  out: ['off', 'up', 'away'],
  over: ['through', 'across', 'about'],
  about: ['around', 'over', 'of'],
  after: ['for', 'into', 'over'],
  under: ['in', 'below', 'on'],
  against: ['for', 'toward', 'with'],
  between: ['among', 'through', 'with'],
};

const ENGLISH_VERB_SWAP_MAP: Record<string, string[]> = {
  make: ['take', 'do', 'get'],
  take: ['make', 'bring', 'get'],
  put: ['set', 'get', 'keep'],
  keep: ['hold', 'stay', 'leave'],
  look: ['see', 'watch', 'glance'],
  come: ['go', 'get', 'arrive'],
  go: ['come', 'run', 'turn'],
  give: ['hand', 'let', 'take'],
  turn: ['get', 'grow', 'switch'],
  call: ['send', 'bring', 'ring'],
  bring: ['take', 'carry', 'fetch'],
  get: ['take', 'make', 'become'],
  set: ['put', 'lay', 'place'],
  run: ['go', 'rush', 'turn'],
  hold: ['keep', 'catch', 'grab'],
  stand: ['stay', 'keep', 'sit'],
  break: ['split', 'crack', 'cut'],
  pay: ['spend', 'give', 'cost'],
  lose: ['miss', 'drop', 'lack'],
};

function generateSyntheticEnglishTraps(
  target: WordItem,
  forbiddenNormalizedKeys: Set<string>,
  maxCount: number
): string[] {
  if (maxCount <= 0) return [];
  const clean = stripWordMarkup(target.word).trim();
  if (!clean) return [];

  const traps: string[] = [];
  const seen = new Set<string>();
  normalizePhraseKeys(clean).forEach(k => seen.add(k));
  forbiddenNormalizedKeys.forEach(k => seen.add(k));

  const tryPush = (candidate: string) => {
    if (traps.length >= maxCount) return;
    const trimmed = candidate.replace(/\s+/g, ' ').trim();
    if (!trimmed || trimmed.toLowerCase() === clean.toLowerCase()) return;
    const candKeys = normalizePhraseKeys(trimmed);
    for (const ck of candKeys) {
      if (seen.has(ck)) return;
    }
    candKeys.forEach(ck => seen.add(ck));
    traps.push(trimmed);
  };

  // 1. High-precision curated syntax & idiom exam traps
  for (const [rx, candidates] of ENGLISH_SYNTAX_AND_IDIOM_TRAPS) {
    if (traps.length >= maxCount) break;
    if (rx.test(clean)) {
      for (const c of candidates) {
        tryPush(c);
      }
    }
  }

  // 2. Gerund <-> Infinitive minimal-pair flips
  if (traps.length < maxCount) {
    if (/~ing\b/i.test(clean)) {
      tryPush(clean.replace(/~ing/gi, 'to do'));
    } else if (/\bto do\b/i.test(clean)) {
      tryPush(clean.replace(/\bto do\b/i, '~ing'));
      tryPush(clean.replace(/\bto do\b/i, 'do'));
    } else if (/過去分詞/.test(clean)) {
      tryPush(clean.replace(/過去分詞/g, '原形'));
      tryPush(clean.replace(/過去分詞/g, '~ing'));
    }
  }

  // 3. Single-preposition / particle swap (e.g. be late for ~ -> be late to ~)
  const cleanTokensNoParens = clean.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const existingWordsInClean = new Set((clean.toLowerCase().match(/[a-z']+/g) || []));
  if (traps.length < maxCount) {
    const tokens = cleanTokensNoParens.split(/\s+/);
    for (let i = tokens.length - 1; i >= 0 && traps.length < maxCount; i--) {
      const bare = tokens[i].toLowerCase().replace(/[^a-z']/g, '');
      const alts = ENGLISH_PREP_SWAP_MAP[bare];
      if (!alts) continue;
      for (const alt of alts) {
        if (existingWordsInClean.has(alt)) continue;
        const replaced = [...tokens];
        replaced[i] = tokens[i].replace(new RegExp(bare, 'i'), alt);
        tryPush(replaced.join(' '));
        if (traps.length >= maxCount) break;
      }
    }
  }

  // 4. Head-verb / anchor-word swap (e.g. take care of -> make care of)
  if (traps.length < maxCount) {
    const tokens = cleanTokensNoParens.split(/\s+/);
    for (let i = 0; i < tokens.length && traps.length < maxCount; i++) {
      const bare = tokens[i].toLowerCase().replace(/[^a-z']/g, '');
      const alts = ENGLISH_VERB_SWAP_MAP[bare];
      if (!alts) continue;
      for (const alt of alts) {
        if (existingWordsInClean.has(alt)) continue;
        const replaced = [...tokens];
        replaced[i] = tokens[i].replace(new RegExp(bare, 'i'), alt);
        tryPush(replaced.join(' '));
        if (traps.length >= maxCount) break;
      }
    }
  }

  // 5. Fallback A/B swap or subtle structural perturbation if still short
  if (traps.length < maxCount) {
    if (/\bA\b.*\bB\b/.test(clean)) {
      tryPush(clean.replace(/\bA\b/, '__B__').replace(/\bB\b/, 'A').replace('__B__', 'B'));
    }
    if (/\bthe\b/i.test(clean)) {
      tryPush(clean.replace(/\bthe\b/i, 'a'));
    } else if (/\ba\b/i.test(clean)) {
      tryPush(clean.replace(/\ba\b/i, 'the'));
    }
  }

  return traps.slice(0, maxCount);
}

/**
 * Builds ultra-tricky English expression choices for `jp_to_en`, `example_fill`,
 * Mock Exam `jp_to_en`/`example_fill`, and Printable PDF `mcq_jp_to_en`.
 * For Idioms & Syntax, blends top confusable/antonym real deck items with synthetic
 * minimal-pair grammar/preposition/structure traps via `optionLabelOverrides`.
 */
export function buildTrickyWordEnglishSelection(
  target: WordItem,
  pool: WordItem[],
  mode: WordDistractorMode | 'pdf_jp_to_en',
  neededDistractors: number,
  difficulty: QuizDifficulty = 'normal',
  isNoneCorrect = false
): {
  distractors: WordItem[];
  optionLabelOverrides: Record<number, string>;
} {
  const getEngKey = (item: WordItem) => stripWordMarkup(item.word).trim().toLowerCase();
  const realDistractors = pickTrickyWordDistractors(
    target,
    pool,
    mode,
    neededDistractors,
    difficulty,
    getEngKey
  );

  const index = getOrBuildIndex(pool);
  const cleanTarget = stripWordMarkup(target.word).trim();
  const isPhrase = index.isPhraseDeck || isPhraseOrSyntaxRaw(cleanTarget);

  if (!isPhrase) {
    return { distractors: realDistractors, optionLabelOverrides: {} };
  }

  const optionLabelOverrides: Record<number, string> = {};
  const forbiddenKeys = new Set<string>();
  const targetKeys = normalizePhraseKeys(cleanTarget);
  targetKeys.forEach(k => {
    forbiddenKeys.add(k);
    const syns = PHRASE_SYNONYM_LOOKUP.get(k);
    if (syns) syns.forEach(sk => forbiddenKeys.add(sk));
  });

  // Also forbid any item in pool whose meaning matches target (so no accidental right synonym)
  const targetIndexed = index.byId.get(target.id);
  if (targetIndexed) {
    for (const w of index.all) {
      if (isNearDuplicateMeaning(targetIndexed, w) || isCuratedSynonymPair(targetIndexed, w)) {
        w.phraseNormKeys.forEach(k => forbiddenKeys.add(k));
        forbiddenKeys.add(w.lowerWord);
      }
    }
  }

  for (const d of realDistractors) {
    const cleanD = stripWordMarkup(d.word).trim();
    optionLabelOverrides[d.id] = cleanD;
    normalizePhraseKeys(cleanD).forEach(k => forbiddenKeys.add(k));
  }

  const desiredSyntheticCount = isNoneCorrect
    ? 2
    : difficulty === 'easy'
    ? 1
    : 2;

  const syntheticTraps = generateSyntheticEnglishTraps(
    target,
    forbiddenKeys,
    desiredSyntheticCount + 2
  );

  let trapIdx = 0;
  for (
    let i = realDistractors.length - 1;
    i >= 0 && trapIdx < syntheticTraps.length && trapIdx < desiredSyntheticCount;
    i--
  ) {
    // Always preserve at least 1 real confusable/antonym deck sibling!
    if (realDistractors.length > 1 && i === 0) break;
    const slotWord = realDistractors[i];
    optionLabelOverrides[slotWord.id] = syntheticTraps[trapIdx++];
  }

  return {
    distractors: realDistractors,
    optionLabelOverrides,
  };
}
