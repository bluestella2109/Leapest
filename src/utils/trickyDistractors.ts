import { QuizDifficulty, WordItem } from '../types';
import { parseWordEntries, stripWordMarkup } from './wordFormat';
import { CONFUSABLE_GROUPS } from '../data/referenceData';
import { LEAP_LEXICON_BY_ID } from '../data/leapLexicon';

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
}

interface WordDistractorIndex {
  byId: Map<number, IndexedWord>;
  byLower: Map<string, IndexedWord[]>;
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

  const byId = new Map<number, IndexedWord>();
  const byLower = new Map<string, IndexedWord[]>();
  const byPos = new Map<PosCategory, IndexedWord[]>();
  const byFirstChar = new Map<string, IndexedWord[]>();
  const all: IndexedWord[] = [];

  for (const item of allWords) {
    const cleanWord = stripWordMarkup(item.word).trim();
    const lowerWord = cleanWord.toLowerCase();
    const firstWord = lowerWord.split(/\s+/)[0] || lowerWord;
    const { pos, detail } = extractPosCategory(item.meaning || '', cleanWord);
    const meaningCore = extractMeaningCore(item.meaning || '');
    const { confusables: lexConf, derivatives } = parseLexiconTokensForId(item.id);
    const globalConf = GLOBAL_CONFUSABLE_LOOKUP.get(lowerWord) || GLOBAL_CONFUSABLE_LOOKUP.get(firstWord);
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
    };

    all.push(indexed);
    byId.set(item.id, indexed);

    const lowList = byLower.get(lowerWord) || [];
    lowList.push(indexed);
    byLower.set(lowerWord, lowList);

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

  const index: WordDistractorIndex = { byId, byLower, byPos, byFirstChar, all };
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

function scoreCandidate(
  target: IndexedWord,
  cand: IndexedWord,
  mode: WordDistractorMode | 'pdf_en_to_jp' | 'pdf_jp_to_en',
  difficulty: QuizDifficulty
): number {
  const isMeaningChoice =
    mode === 'en_to_jp' || mode === 'listening' || mode === 'survival' || mode === 'pdf_en_to_jp';

  // Hard filter against synonyms that could be argued as also-correct
  if (isNearDuplicateMeaning(target, cand)) return -1000;

  let score = 0;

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
    const { confusables: lexConf, derivatives } = parseLexiconTokensForId(target.id);
    const globalConf = GLOBAL_CONFUSABLE_LOOKUP.get(lowerWord) || GLOBAL_CONFUSABLE_LOOKUP.get(firstWord);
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
    };
  }

  // Gather a focused + diverse candidate bucket cleanly (avoid scoring 2300x redundantly if pool is large,
  // while STILL checking every confusable, same-first-char, nearby ID, same-POS slice!)
  const candidateMap = new Map<number, IndexedWord>();
  const addCandidate = (w?: IndexedWord) => {
    if (w && w.item.id !== target.id && !candidateMap.has(w.item.id)) {
      candidateMap.set(w.item.id, w);
    }
  };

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

  // D. Sample from same POS bucket (to catch suffix/length twins and nearby theme words without O(N*M) scans)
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

  // E. If pool is still small or sparse (e.g., custom word list), include everything in pool
  if (pool.length <= 350 || candidateMap.size < neededCount * 10) {
    for (const w of index.all) addCandidate(w);
  }

  const scored: Array<{ cand: IndexedWord; score: number }> = [];
  candidateMap.forEach(cand => {
    scored.push({
      cand,
      score: scoreCandidate(targetIndexed!, cand, mode, difficulty),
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

  // Select top-ranked tricky distractors, ensuring label uniqueness & variety
  // Take top pool slice and pick cleanly so top traps dominate without identical monotony
  for (const entry of scored) {
    if (chosen.length >= neededCount) break;
    if (entry.score < -500) continue;
    const key = getKey(entry.cand);
    if (!key || usedIds.has(entry.cand.item.id) || usedLabels.has(key)) continue;
    usedIds.add(entry.cand.item.id);
    usedLabels.add(key);
    chosen.push(entry.cand.item);
  }

  // Fallback pass across full pool if custom list or strict uniqueness left fewer than neededCount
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
  ['するつもりだったのに', 'すべきだったのに'],
  ['することを忘れる', 'したことを忘れる'],
  ['することを覚えている', 'したことを覚えている'],
  ['することを後悔する', '残念ながら～する'],
  ['残念ながら～する', 'したことを後悔する'],
  ['試しに～してみる', '～しようとする'],
  ['しても無駄だ', 'する価値がある'],
  ['する価値がある', 'しても無駄だ'],
  ['にもかかわらず', 'だから'],
  ['すればするほど', 'たとえ～でも'],
  ['するだけでなく', 'ではなく'],
  ['の方がよい', 'よりむしろ'],
  ['言われている', 'に違いない'],
  ['して初めて', 'するとすぐに'],
  ['するまでには', 'するたびに'],
  ['必ずしも～', 'まったく～ない'],
];

const JP_WORD_NEAR_NUANCE_RULES: Array<(body: string) => string | null> = [
  // Syntax-specific tense / gerund-infinitive / modal nuance traps
  b => (/すべきだったのに/.test(b) ? b.replace(/すべきだったのに/, 'する必要がなかったのに') : null),
  b => (/する必要がなかったのに/.test(b) ? b.replace(/する必要がなかったのに/, 'すべきだったのに') : null),
  b => (/したに違いない/.test(b) ? b.replace(/したに違いない/, 'したはずがない') : null),
  b => (/したことを/.test(b) ? b.replace(/したことを/, 'することを') : null),
  b => (/することを/.test(b) ? b.replace(/することを/, 'したことを') : null),
  b => (/するだけでなく/.test(b) ? b.replace(/するだけでなく/, 'ではなく') : null),
  // Voice & causative nuance traps (～させる <-> ～される / ～する)
  b => (/～を([^，、。]+?)させる$/.test(b) ? b.replace(/～を([^，、。]+?)させる$/, '～に$1する') : null),
  b => (/～を([^，、。]+?)する$/.test(b) ? b.replace(/～を([^，、。]+?)する$/, '～に$1させる') : null),
  b => (/～を([^，、。]+?)する$/.test(b) ? b.replace(/～を([^，、。]+?)する$/, '～を$1せずに済ます') : null),
  b => (/～から([^，、。]+?)する$/.test(b) ? b.replace(/～から([^，、。]+?)する$/, '～へ$1する') : null),
  b => (/～へ([^，、。]+?)する$/.test(b) ? b.replace(/～へ([^，、。]+?)する$/, '～から$1する') : null),
  // Negative / Positive affix traps on clean adjectives/nouns
  b => (/^(不|無|非)([\u4E00-\u9FFF]{2,4}[なの]?)$/.test(b) ? b.replace(/^(?:不|無|非)/, '') : null),
  b => (/^([\u4E00-\u9FFF]{2,3})(な|の)$/.test(b) && !/^(?:不|無|非|未)/.test(b) ? `不${b}` : null),
  b => (/^([\u4E00-\u9FFF]{2,3})性$/.test(b) && !/^(?:不|無|非)/.test(b) ? `非${b}` : null),
  b => (/できる/.test(b) ? b.replace(/できる/, 'できない') : null),
  b => (/できない/.test(b) ? b.replace(/できない/, 'できる') : null),
  b => (/ない$/.test(b) && b.length >= 4 ? b.replace(/ない$/, 'やすい') : null),
];

function generateSyntheticWordMeaningTraps(target: WordItem, maxCount: number): string[] {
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
      return; // Never generate a trap that matches one of the word's actual senses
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

  // 2. Voice / causative / nuance traps
  if (traps.length < maxCount) {
    for (const rule of JP_WORD_NEAR_NUANCE_RULES) {
      if (traps.length >= maxCount) break;
      const cand = rule(body);
      if (cand) {
        tryPush(cand);
      }
    }
  }

  return traps.slice(0, maxCount);
}

/**
 * Builds ultra-tricky Japanese meaning choices for `en_to_jp`, `listening`, `survival`,
 * Mock Exam `en_to_jp`, and Printable PDF `mcq_en_to_jp` — blending top real lookalike/confusable
 * words with synthetic deceptive Japanese nuance/antonym/voice traps stored as label overrides.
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

  const optionLabelOverrides: Record<number, string> = {};
  const usedLabels = new Set<string>([formatWordMeaningOption(target).trim().toLowerCase()]);

  for (const d of realDistractors) {
    const cleanLabel = formatWordMeaningOption(d);
    optionLabelOverrides[d.id] = cleanLabel;
    usedLabels.add(cleanLabel.toLowerCase());
  }

  // Inject synthetic traps for 1-2 distractor slots (never when target isn't in options unless none-correct wants 1 subtle trap)
  const desiredSyntheticCount = isNoneCorrect
    ? 1
    : difficulty === 'hard'
    ? 2
    : difficulty === 'normal'
    ? 1
    : 1;

  const syntheticTraps = generateSyntheticWordMeaningTraps(target, desiredSyntheticCount + 1).filter(
    t => !usedLabels.has(t.toLowerCase())
  );

  // Replace the lowest-priority real distractor slots (from the end of realDistractors) so top confusables remain!
  let trapIdx = 0;
  for (
    let i = realDistractors.length - 1;
    i >= 0 && trapIdx < syntheticTraps.length && trapIdx < desiredSyntheticCount;
    i--
  ) {
    // Always leave at least 1 real lookalike word distractor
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
