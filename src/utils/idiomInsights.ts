import { WordItem, getIdiomPart } from '../types';
import { stripWordMarkup } from './wordFormat';
import { EXTRA_SYNONYM_CLUSTERS, EXTRA_ANTONYM_PAIRS } from '../data/idiomRelations';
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

// Curated synonym clusters (paraphrases & equivalent expressions)
export const SYNONYM_CLUSTERS: Array<Array<[string, string]>> = [
  [['once in a while', '時々'], ['from time to time', '時々'], ['at times', '時々・たまには'], ['(every) now and then (again)', '時々'], ['occasionally', '時々（1語言い換え）']],
  [['lose oneself in ~', '～に没頭する'], ['be absorbed in ~', '～に夢中になる'], ['be engrossed in ~', '～に没頭している'], ['be buried in ~', '～に没頭している'], ['devote oneself to ~', '～に専念する']],
  [['be incapable of …ing', '～することができない'], ['be unable to do', '～することができない'], ['cannot afford to do', '～する余裕がない']],
  [['be capable of ~', '～する能力がある'], ['be able to do', '～できる']],
  [['at one\'s wit\'s end', '途方に暮れて'], ['at a loss', '途方に暮れて'], ['not know what to do', 'どうしてよいかわからない']],
  [['be cut out for (to be) ~', '～に向いている'], ['be suitable for ~', '～に適している'], ['be fit for ~', '～に適している'], ['be suited to ~', '～に向いている']],
  [['make a contribution to ~', '～に貢献する'], ['contribute to ~', '～に貢献する・一因となる'], ['play an important role in ~', '～で重要な役割を果たす']],
  [['turn to ~', '～に頼る'], ['fall back on (upon) ~', '（困った時に）～に頼る'], ['rely on ~', '～に頼る'], ['depend on ~', '～に依存する'], ['count on ~', '～を当てにする']],
  [['get ready for ~', '～の準備をする'], ['prepare for ~', '～に備える・準備する'], ['make preparations for ~', '～の準備をする']],
  [['on the go', '活動中で'], ['on the move', '移動中で・せわしなく動いて'], ['busy', '忙しくて（1語言い換え）']],
  [['in progress', '進行中で'], ['under way', '進行中で'], ['going on', '続いている']],
  [['get in contact with ~', '～に連絡を取る'], ['keep in touch with ~', '～と連絡を取り合う'], ['get in touch with ~', '～と連絡を取る'], ['contact ~', '～に連絡する（1語）']],
  [['lose sight of ~', '～を見失う'], ['overlook ~', '～を見落とす'], ['fail to see ~', '～が見えない・気づかない']],
  [['in no time', 'すぐに・まもなく'], ['right now (away; off)', '今すぐ・ただちに'], ['at once', 'すぐに'], ['soon', 'まもなく（1語）']],
  [['act on (upon) ~', '～に基づいて行動する'], ['follow ~', '～に従う'], ['base one\'s action on ~', '～に行動を基づける']],
  [['pick out ~', '～を選ぶ'], ['single out ~', '～を特に選び出す'], ['choose ~', '～を選ぶ'], ['select ~', '～を選出する']],
  [['be similar to ~', '～と似ている'], ['resemble ~', '～に似ている（他動詞・to不要）'], ['be alike', '似ている']],
  [['be afraid to do', '怖くて～できない'], ['be scared to do', '怖くて～できない'], ['fear to do', '～するのを恐れる']],
  [['see A as B', 'AをBとみなす'], ['view A as B', 'AをBとみなす'], ['take A as B', 'AをBと受け取る'], ['look on (upon) A as B', 'AをBとみなす'], ['regard A as B', 'AをBとみなす'], ['think of A as B', 'AをBと思う']],
  [['at first glance', '一見したところ'], ['on the face of it', '一見したところでは'], ['at first sight', '一目で']],
  [['be anxious to do', '～することを切望する'], ['be anxious for ~', '～を切望している'], ['yearn (long) for ~', '～を熱望する'], ['be eager to do', '～したがっている']],
  [['make haste', '急ぐ・慌てる'], ['in a hurry', '急いで'], ['hurry up', '急ぐ']],
  [['at (one\'s) ease', '気楽に・安心して'], ['take it easy', '気楽にやる'], ['relaxed', 'くつろいで']],
  [['(just) around (round) the corner', '間近に来て'], ['at hand', 'すぐ近くに'], ['approaching', '近づいている']],
  [['come into effect', '（法律などが）発効する'], ['go into effect', '発効する・実施される'], ['take effect', '効力を発する'], ['come into force', '施行される']],
  [['at present', '現在は'], ['for the present', '差し当たり'], ['for the time being', '差し当たり・しばらく'], ['currently', '現在（1語）']],
  [['participate in ~', '～に参加する'], ['take part in ~', '～に参加する'], ['join in ~', '～に加わる']],
  [['such as ~', 'たとえば～'], ['for example', 'たとえば'], ['for instance', 'たとえば'], ['like ~', '～のような']],
  [['be content with ~', '～に満足している'], ['be satisfied with ~', '～に満足している'], ['be pleased with ~', '～に喜んでいる']],
  [['all of a sudden', '突然'], ['all at once', '突然'], ['suddenly', '突然（1語）'], ['out of the blue', '出し抜けに']],
  [['go by', '経過する・通り過ぎる'], ['pass by', '通り過ぎる'], ['elapse', '（時が）過ぎる']],
  [['be of no use', 'まったく役に立たない'], ['useless', '役に立たない（1語）'], ['in vain', '無駄に']],
  [['be of use', '役に立つ'], ['useful', '役に立つ（1語）'], ['come in handy', '役に立つ']],
  [['by all means', '何としても・ぜひとも'], ['at all costs', 'どんな犠牲を払っても'], ['certainly', 'ぜひ（応答）']],
  [['keep (bear) ~ in mind', '～を心に留めておく'], ['have ~ in mind', '～を思っている・意図している'], ['remember ~', '～を覚えている']],
  [['go on (with ~)', '～を続ける'], ['carry on (~)', '継続する'], ['get on with ~', '～をどんどん進める'], ['continue ~', '～を続ける']],
  [['keep an eye (one\'s eye(s)) on ~', '～から目を離さない'], ['watch out (for ~)', '～に気をつける'], ['look out (for ~)', '～に用心する']],
  [['account for ~', '～を占める・理由を説明する'], ['explain ~', '～を説明する'], ['make up ~', '～を構成する・占める']],
  [['in detail', '詳細に'], ['thoroughly', '徹底的に']],
  [['out of date', '時代遅れの'], ['old-fashioned', '流行遅れの'], ['obsolete', '廃れた']],
  [['a host of ~', 'たくさんの～'], ['plenty of ~', '多くの・十分な～'], ['scores of ~', '多数の～'], ['a number of ~', '多数の～'], ['quite a few', 'かなり多くの']],
  [['in particular', '特に'], ['especially', '特に（1語）'], ['above all', 'とりわけ']],
  [['for a while', 'しばらくの間'], ['for some time', 'しばらくの間']],
  [['hang on (to ~)', '～を手放さない'], ['hold on to ~', '～を手放さないでいる'], ['cling to ~', '～にしがみつく']],
  [['put ~ to use', '～を利用する'], ['make use of ~', '～を活用する'], ['utilize ~', '～を利用する']],
  [['take up ~', '～を始める・占める'], ['start ~', '～を始める'], ['occupy ~', '～を占める']],
  [['put out ~', '～を消す・出版する'], ['extinguish ~', '火を消す'], ['publish ~', '出版する']],
  [['adapt A to (for) B', 'AをBに適応させる'], ['adjust A to B', 'AをBに調整する']],
  [['at will', '意のままに'], ['as one pleases', '好きなように']],
  [['of one\'s own accord', '自発的に'], ['on one\'s own', '独力で'], ['voluntarily', '自発的に（1語）']],
  [['be bored with (of)', '～にうんざりしている'], ['be fed up with ~', '～にうんざりしている'], ['be tired of ~', '～に飽き飽きしている']],
  [['be liable to do', '～しやすい傾向にある'], ['tend to do', '～する傾向がある'], ['be likely to do', '～しそうである'], ['be apt to do', '～しがちである']],
  [['be compelled to do', '～せざるを得ない'], ['feel obliged to do', '～せざるを得ないと感じる'], ['be forced to do', '～させられる'], ['cannot help ~ing', '～せざるを得ない']],
  [['be of interest', '興味深い'], ['interesting', '興味深い（1語）']],
  [['concentrate (A) on B', 'Bに集中する'], ['focus (A) on B', 'Bに焦点を当てる']],
  [['limit A to B', 'AをBに制限する'], ['confine A to B', 'AをB内にとどめる'], ['restrict A to B', 'AをBに限定する']],
  [['lead to ~', '～を引き起こす'], ['result in ~', '～という結果になる'], ['bring about ~', '～を引き起こす'], ['cause ~', '～の原因となる']],
  [['go wrong (with ~)', 'うまくいかない'], ['fail', '失敗する']],
  [['that is (to say)', 'つまり'], ['in other words', '言い換えれば'], ['namely', 'すなわち']],
  [['call off ~', '～を中止する'], ['cancel ~', '～を取り消す（1語）']],
  [['on and on', 'どんどん・引き続き'], ['continuously', '絶え間なく'], ['without stopping', '止まらずに']],
  [['(at) first hand', 'じかに・直接'], ['directly', '直接に（1語）']],
  [['drive at ~', '～を意図する'], ['aim at ~', '～を目指す'], ['mean ~', '～を意図する']],
  [['be accustomed to ~ (･･･ing)', '～に慣れている'], ['be used to ~ (~ing)', '～に慣れている']],
  [['be grateful (to A) for B', 'BについてAに感謝している'], ['be thankful to A for B', '感謝している'], ['appreciate ~', '～に感謝する']],
  [['more often than not', 'たいてい・しばしば'], ['as often as not', 'たいてい・しばしば'], ['usually', '普段は']],
  [['in the company of ~', '～と一緒に'], ['together with ~', '～と共に'], ['accompanied by ~', '～を伴って']],
  [['be concerned about (for) ~', '～について懸念している'], ['be worried about ~', '～を心配している']],
  [['because of ~', '～のために'], ['due to ~', '～が原因で'], ['owing to ~', '～のおかげで'], ['on account of ~', '～の理由で']],
  [['part with ~', '～を手放す'], ['let go of ~', '～を手放す・あきらめる'], ['give up ~', '～をあきらめる']],
  [['for good (ever)', '永久に'], ['permanently', '永久に（1語）'], ['forever', '永遠に']],
  [['except for ~', '～を除けば'], ['apart from ~', '～は別として'], ['aside from ~', '～は別にして'], ['other than ~', '～以外に']],
  [['think over ~', '～をよく考える'], ['consider carefully', '熟考する']],
  [['turn into ~', '～に変わる'], ['transform A into B', 'AをBへ変化させる'], ['change into ~', '～に変わる']],
  [['short of ~', '～が不足している'], ['lacking in ~', '～を欠いている'], ['in need of ~', '～を必要としている']],
  [['make certain (that ~)', '確かめる・確実にする'], ['make sure (that ~)', '確認する'], ['confirm ~', '～を確認する']],
  [['be full of ~', '～に満ちている'], ['be filled with ~', '～で満たされている']],
  [['be faced with (by) ~', '～に直面している'], ['confront ~', '～に直面する']],
  [['deal with ~', '～を処理する・対処する'], ['cope with ~', '～に対処する'], ['handle ~', '～を扱う']],
  [['get through', '～を切り抜ける'], ['overcome ~', '～を乗り越える'], ['survive ~', '～を生き抜く']],
  [['in terms of', '～の点から'], ['with (in) regard to ~', '～に関して'], ['as for ~', '～に関して'], ['regarding ~', '～に関して（1語）']],
  [['end up ~ (~ing)', '結局～になる'], ['turn out to be ~', '結局～だとわかる']],
  [['beyond question', '疑いの余地がない'], ['without doubt', '疑いなく'], ['undoubtedly', '間違いなく']],
  [['take care of ~', '～の世話をする'], ['look after ~', '～の世話をする'], ['care for ~', '～の世話をする']],
  [['in the end', '結局は'], ['eventually', '結局（1語）'], ['at last', 'ついに']],
  [['in a sense (way)', 'ある意味で'], ['in some ways', 'ある意味で'], ['to some extent', 'ある程度']],
  [['come into being (existence)', '生まれる・出現する'], ['emerge', '現れる'], ['appear', '出現する']],
  [['be sure (certain) to do', '必ず～する'], ['without fail', '必ず・間違いなく'], ['be bound to do', 'きっと～する']],
  [['take in ~', '～を理解する・取り入れる'], ['make sense of ~', '～を理解する'], ['catch on (to ~)', '～をつかむ'], ['absorb ~', '～を吸収する']],
  [['be all ears', '一心に耳を傾けている'], ['listen attentively', '注意深く聞く']],
  [['as soon as ~', '～するやいなや'], ['the moment ~', '～するとすぐに'], ['no sooner ... than', '～するやいなや']],
  [['pay attention to ~', '～に注意を払う'], ['take notice of ~', '～に気づく'], ['focus on ~', '～に集中する']],
  [['be free from ~', '～がない・免れている'], ['be free of ~', '～を含まない・免除されている']],
  [['tell A from B', 'AとBを区別する'], ['distinguish A from B', 'AとBを区別する'], ['tell the difference between A and B', '違いを見分ける']],
  [['come to terms with ~', '～と折り合いをつける'], ['accept ~', '～を受け入れる'], ['reach an agreement', '合意に達する']],
  [['carry out ~', '～を実行する'], ['put ~ into practice', '～を実行に移す'], ['conduct ~', '～を実施する']],
  [['get rid of ~', '～を取り除く'], ['remove ~', '～を取り除く'], ['eliminate ~', '～を排除する'], ['do away with ~', '～を廃止する']],
  [['allow for ~', '～を考慮に入れる'], ['take ~ into account', '～を考慮に入れる'], ['take ~ into consideration', '～を考慮する']],
  [['be composed of ~', '～から成り立っている'], ['consist of ~', '～から成る（受動態不可）'], ['be made up of ~', '～で構成されている']],
  [['in honor of ~', '～に敬意を表して'], ['in memory of ~', '～を記念して']],
  [['refer to ~', '～に言及する・参照する'], ['mention ~', '～に言及する'], ['look up ~', '（辞書で）調べる']],
  [['amount to ~', '（総計）～に達する'], ['add up to ~', '合計で～になる'], ['be equivalent to ~', '～に相当する']],
  [['in the way (in one\'s way)', '邪魔になって'], ['blocking the path', '道を塞いで']],
  [['be associated with ~', '～と関係がある'], ['be connected with (to) ~', '～と関係がある'], ['be related to ~', '～に関連している']],
  [['as it were', 'いわば'], ['so to speak', 'いわば']],
  [['in spite of ~', '～にもかかわらず'], ['despite ~', '～にもかかわらず（of不要）'], ['regardless of ~', '～に関わらず']],
  [['on (the (an)) average', '平均して'], ['as a (general) rule', '概して・普通は'], ['on the whole', '概して'], ['all in all', '概して・全体として'], ['in general', '一般に'], ['for the most part', 'たいてい']],
  [['far from ~', '決して～ではない'], ['not ~ at all', '少しも～ない'], ['by no means', '決して～ない']],
  [['abide by ~', '～を忠実に守る'], ['adhere to ~', '～を固守する'], ['keep to ~', '～を守る'], ['obey ~', '～に従う']],
  [['put down', '～を書き留める'], ['write down ~', '～を書き留める'], ['take down ~', '～をメモする']],
  [['as a matter of course', '当然のことながら'], ['naturally', '当然']],
  [['commit (make) an error', '過ちを犯す'], ['make a mistake', '間違える']],
  [['dependent on (upon) ~', '～に依存している'], ['rely on ~', '～に頼る']],
  [['be based on (upon) ~', '～に基づいている'], ['be founded on ~', '～に基盤を置く']],
  [['become aware of ~', '～に気づく'], ['be conscious of ~', '～を意識している'], ['realize ~', '～に気づく']],
  [['in charge of ~', '～を担当して'], ['be responsible for ~', '～に責任がある']],
  [['be good at ~', '～が得意である'], ['excel at ~', '～に優れている']],
  [['come about', '起こる・生じる'], ['take place', '行われる'], ['happen', '起こる'], ['occur', '生じる']],
  [['in the first place', 'まず第一に'], ['first of all', '第一に・まず']],
  [['pride oneself on ~', '～を誇りに思う'], ['take pride in ~', '～に誇りを持つ'], ['be proud of ~', '～を誇りに思う']],
  [['fill out ~', '～に記入する'], ['fill in ~', '（英）記入する'], ['complete ~', '書き終える']],
  [['object to ~', '～に反対する'], ['be opposed to ~', '～に反対している']],
  [['come to an end', '終わる'], ['end', '終わる']],
  [['by chance', 'たまたま・偶然'], ['by accident', '偶然に'], ['accidentally', '偶然に（1語）']],
  [['all the time', 'いつも'], ['always', '常に']],
  [['be certain (sure) of (about) ~', '～を確信している'], ['be convinced of ~', '～を確信している']],
  [['yield to ~', '～に屈服する'], ['give in (to ~)', '～に屈する'], ['give way (to ~)', '～に屈服する'], ['surrender to ~', '～に降伏する']],
  [['on purpose', '故意に'], ['intentionally', '故意に（1語）'], ['deliberately', 'わざと']],
  [['in favor of ~', '～に賛成して'], ['supportive of ~', '～を支持して']],
  [['get the better of ~', '～に打ち勝つ'], ['defeat ~', '～を打ち負かす'], ['overcome ~', '～に勝つ']],
  [['make up one\'s mind (to do)', '決心する'], ['decide to do', '～することに決める'], ['determine to do', '決意する']],
  [['for the time being', '差し当たり'], ['for now', '今のところ']],
  [['agree with ~', '～に賛成する'], ['approve of ~', '～をよいと認める']],
  [['on (in) one\'s behalf', '～に代わって'], ['instead of ~', '～の代わりに']],
  [['stand out', '目立つ・際立つ'], ['be conspicuous', '目立つ']],
  [['what is more', 'そのうえ・さらに'], ['in addition', '加えて'], ['furthermore', 'さらに']],
  [['to say nothing of ~', '～は言うまでもない'], ['let alone ~', '～は言うまでもなく'], ['not to mention ~', '～は言うまでもなく']],
  [['at any rate', 'とにかく'], ['in any case', 'いずれにせよ'], ['anyway', 'とにかく']],
  [['show up', '現れる'], ['turn up', '現れる'], ['appear', '現れる']],
  [['on time', '時間通りに'], ['punctually', '時間厳守で']],
  [['in time (for ~)', '～に間に合って'], ['early enough for ~', '～に間に合うほど早く']],
  [['call at ~', '（場所）に立ち寄る'], ['drop in at ~', '（場所）にふらりと寄る']],
  [['more or less', '多少・およそ'], ['approximately', 'およそ'], ['roughly', 'おおよそ']],
  [['by far', 'ずばぬけて・ずっと'], ['much / far', '（比較級を強調）ずっと']],
  [['look up to ~', '～を尊敬する'], ['respect ~', '～を尊敬する'], ['admire ~', '～を称賛する']],
  [['speak well of ~', '～のことをよく言う'], ['praise ~', '～をほめる']],
  [['let down ~', '～をがっかりさせる'], ['disappoint ~', '～を失望させる']],
  [['one of these days', 'そのうち・近いうちに'], ['someday', 'いつか'], ['sooner or later', '遅かれ早かれ']],
  [['with ease', '容易に・楽々と'], ['easily', '簡単に']],
  [['attribute A to B', 'AをBのせいにする・起因すると考える'], ['owe A to B', 'AはBのおかげである'], ['ascribe A to B', 'AをBに帰す']],
  [['be worthy of ~', '～に値する'], ['deserve ~', '～に値する（他動詞）']],
  [['be essential to ~', '～にとって不可欠である'], ['be vital to ~', '～に不可欠だ'], ['be indispensable to ~', '～に不可欠だ']],
  [['go over ~', '～を見直す・調べる'], ['review ~', '～を見直す'], ['examine ~', '～を調べる']],
  [['second to none', '右に出るものはいない'], ['unrivaled', '比類のない']],
  [['at a loss', '途方に暮れて'], ['confused', '困惑して'], ['puzzled', '戸惑って']],
  [['under construction', '工事中の'], ['being built', '建設されている']],
  [['under repair', '修理中の'], ['being repaired', '修理されている']],
  [['make a reservation', '予約する'], ['book ~', '予約する（他動詞）']],
  [['send for ~', '～を呼びにやる'], ['summon ~', '～を呼び出す']],
  [['rain cats and dogs', '土砂降りに降る'], ['pour down', '土砂降りになる']],
  [['leave ~ alone', '～を放っておく'], ['let ~ be', '～をそのままにしておく']],
  [['go ahead', 'どうぞ・進んで行う'], ['proceed', '進める']],
  [['break out', '（戦争・火事が）突然起こる'], ['erupt', '勃発する']],
  [['break up (~)', '解散する・ばらばらにする'], ['split up', '分裂する・別れる']],
  [['calm down (~)', '静まる・静める'], ['settle down', '落ち着く']],
  [['inform A of (about) B', 'AにBを知らせる'], ['notify A of B', 'AにBを通知する']],
  [['accuse A of B', 'AをBの罪で非難する'], ['blame A for B', 'BのことでAを非難する（前置詞違い注意）']],
  [['cure A of B', 'AのBを治す'], ['heal ~', '～を癒す']],
  [['relieve A of B', 'AからBを取り除く'], ['free A from B', 'AをBから解放する']],
  [['remind A of B', 'AにBを思い出させる'], ['make A remember B', 'AにBを思い出させる']],
  [['mistake A for B', 'AをBと間違える'], ['confuse A with B', 'AとBを混同する']],
  [['prefer A to B', 'BよりAを好む'], ['like A better than B', 'BよりAの方が好きだ']],
  [['prior to ~', '～より前に'], ['before ~', '～の前に']],
  [['in comparison with (to) ~', '～と比較すると'], ['compared with (to) ~', '～と比べて']],
  [['on (in) one\'s behalf', '～に代わって'], ['for the sake of ~', '～のために']],
];

// Curated antonym pairs ([A phrase, A meaning, B phrase, B meaning, nuance?])
export const ANTONYM_PAIRS: Array<[string, string, string, string, string?]> = [
  ['be late for ~', '～に遅れる', 'in time (for ~)', '～に間に合って', 'on time は「時間ぴったりに」'],
  ['be late for ~', '～に遅れる', 'on time', '時間通りに', ''],
  ['be incapable of …ing', '～することができない', 'be capable of ~', '～する能力がある', 'in- 否定接頭辞の有無に注意'],
  ['lose sight of ~', '～を見失う', 'keep an eye (one\'s eye(s)) on ~', '～から目を離さない', ''],
  ['lose sight of ~', '～を見失う', 'come into view (sight)', '見えるようになる・目に入る', ''],
  ['be similar to ~', '～と似ている', 'be different from ~', '～と異なっている', '前置詞も to ↔ from で対比！'],
  ['be suitable for ~', '～に適した', 'be unsuitable for ~', '～に適していない', ''],
  ['be cut out for (to be) ~', '～に向いている', 'be unsuited for ~', '～に向いていない', ''],
  ['be superior to ~', '～より優れている', 'be inferior to ~', '～より劣っている', 'どちらも than ではなく to を使う！'],
  ['be good at ~', '～が得意である', 'be poor (bad) at ~', '～が苦手である', ''],
  ['be full of ~', '～に満ちている', 'be short of ~', '～が不足している', ''],
  ['be content with ~', '～に満足している', 'be dissatisfied with ~', '～に不満である', ''],
  ['be satisfied with ~', '～に満足している', 'be fed up with ~', '～にうんざりしている', ''],
  ['be sensitive to ~', '～に敏感である', 'be insensitive to ~', '～に鈍感である', ''],
  ['be guilty of ~', '～の罪で有罪である', 'be innocent of ~', '～について無罪である', ''],
  ['be familiar with ~', '～をよく知っている', 'be unfamiliar with ~', '～に不慣れである', ''],
  ['be conscious of ~', '～を意識している', 'be unconscious of ~', '～に気づいていない', ''],
  ['be aware of ~', '～に気づいている', 'be unaware of ~', '～に気づいていない', ''],
  ['be willing to do', '～するのをいとわない', 'be reluctant to do', '～するのを渋る', ''],
  ['in favor of ~', '～に賛成して', 'object to ~', '～に反対する', 'in favor of ⇔ against'],
  ['agree with ~', '～に賛成する', 'disagree with ~', '～に反対する', ''],
  ['approve of ~', '～をよいと認める', 'disapprove of ~', '～に不賛成である', ''],
  ['look up to ~', '～を尊敬する', 'look down on ~', '～を見下す', 'up to ↔ down on の方向対比！'],
  ['speak well of ~', '～のことをよく言う', 'speak ill of ~', '～の悪口を言う', 'well ↔ ill の1語対比！'],
  ['be of use', '役に立つ', 'be of no use', 'まったく役に立たない', ''],
  ['in order', '正常な状態で・整然と', 'out of order', '故障して・秩序が乱れて', 'in ↔ out of'],
  ['out of date', '時代遅れの', 'up to date', '最新の', 'out of ↔ up to'],
  ['in private', '個人的に', 'in public', '公衆の面前で', 'private ↔ public'],
  ['on purpose', '故意に', 'by chance', 'たまたま・偶然に', '故意 ↔ 偶然'],
  ['hold on to ~', '～を手放さないでいる', 'let go of ~', '～を手放す', ''],
  ['hold on to ~', '～を手放さないでいる', 'part with ~', '～を手放す', ''],
  ['put on', '（服を）身につける・体重を増やす', 'take off', '（服を）脱ぐ・離陸する', 'on ↔ off'],
  ['put out ~', '（火を）消す', 'set off (~)', '（火を）点火する', ''],
  ['turn up', '現れる', 'go off', '去る・消える', ''],
  ['show up', '現れる', 'disappear / vanish', '姿を消す', ''],
  ['go ahead', '進んで行う', 'hold back ~', '～を抑える・ためらう', ''],
  ['in progress', '進行中で', 'come to an end', '終わる', ''],
  ['succeed in ~', '～に成功する', 'fail in ~', '～に失敗する', ''],
  ['at (the) most', 'せいぜい・多くて', 'at (the) least', '少なくとも', 'most ↔ least の超頻出対比！'],
  ['dependent on (upon) ~', '～に依存している', 'independent of ~', '～から独立している', '前置詞も on ↔ of に注意！'],
  ['prior to ~', '～より前に', 'subsequent to ~', '～の後に・続いて', ''],
  ['at ease', '気楽に・安心して', 'ill at ease', '不安で・ぎこちなく', ''],
  ['at (one\'s) ease', '気楽に安心して', 'at one\'s wit\'s end', '途方に暮れて', ''],
  ['in the future', '将来（に）', 'in the past', '過去に', ''],
  ['for good (ever)', '永久に', 'for a while', 'しばらくの間', ''],
  ['for good (ever)', '永久に', 'for the time being', '差し当たり・しばらく', ''],
  ['in detail', '詳細に', 'in brief / in short', '簡潔に・要するに', ''],
  ['in general', '一般に', 'in particular', '特に', '一般 ↔ 特定！'],
  ['on the whole', '概して', 'in detail', '詳細に', ''],
  ['with ease', '容易に・楽々と', 'with difficulty', '苦労して・困難を伴って', ''],
  ['all the time', 'いつも', 'once in a while', '時々', ''],
  ['more often than not', 'たいてい', 'seldom / rarely', 'めったに～ない', ''],
  ['at all', '《否定》少しも～ない', 'completely / entirely', '完全に', ''],
  ['no longer', 'もはや～ない', 'still', 'まだ', ''],
  ['far from ~', '決して～ではない', 'near / close to ~', '～に近い', ''],
  ['in spite of ~', '～にもかかわらず', 'because of ~', '～のために', '逆接 ↔ 理由の超頻出対比！'],
  ['as a whole', '全体として', 'partly / in part', '部分的に', ''],
  ['stand out', '目立つ・際立つ', 'blend in', '溶け込む・目立たない', ''],
  ['let down ~', '～の期待を裏切る', 'live up to ~', '～（期待）に応える', ''],
  ['take care of ~', '～の世話をする', 'leave ~ alone', '～を放っておく', ''],
  ['get rid of ~', '～を取り除く', 'keep / hold on to ~', '～を保持する', ''],
  ['in the presence of ~', '～の面前で', 'in the absence of ~', '～の不在中に', 'presence ↔ absence'],
  ['get married (to ~)', '（～と）結婚する', 'get divorced (from ~)', '（～と）離婚する', 'to ↔ from に注意！'],
  ['bring ~ to light', '～を明るみに出す', 'cover up ~ / hide ~', '～を隠す', ''],
  ['go wrong (with ~)', 'うまくいかない', 'go well (with ~)', 'うまくいく', ''],
  ['come into being (existence)', '生まれる・出現する', 'die out / disappear', '消滅する', ''],
  ['make a contribution to ~', '～に貢献する', 'do harm to ~', '～に害を与える', ''],
  ['abide by ~', '～（規則）を忠実に守る', 'break / violate ~', '～（規則）を破る', ''],
  ['adhere to ~', '～を固守する', 'abandon ~', '～を放棄する', ''],
  ['yield to ~', '～に屈服する', 'resist ~', '～に抵抗する', ''],
  ['be liable to do', '～しやすい傾向にある', 'be unlikely to do', '～しそうにない', ''],
  ['be likely to do', '～しそうである', 'be unlikely to do', '～しそうにない', ''],
  ['be certain (sure) to do', '必ず～する', 'be unlikely to do', '～しそうにない', ''],
  ['be anxious to do', '～することを切望する', 'be unwilling to do', '～する気がない', ''],
  ['be free from ~', '～がない・免れている', 'be afflicted with ~', '～に悩まされている', ''],
  ['be essential to ~', '～にとって不可欠である', 'be dispensable / unnecessary', 'なくてもよい', ''],
  ['dispense with ~', '～なしで済ませる', 'depend on ~', '～に依存する・必要とする', ''],
  ['at risk', '危険にさらされた', 'out of danger / safe', '安全な', ''],
  ['in a hurry', '急いで', 'at leisure / unhurriedly', 'ゆっくりと', ''],
  ['right now (away; off)', '今すぐ', 'sooner or later / eventually', 'いつか・そのうち', ''],
  ['at random', '無作為に', 'systematically / on purpose', '体系的に・意図的に', ''],
  ['keep in touch with ~', '～と連絡を取り合う', 'lose touch with ~', '～と連絡が途絶える', 'keep ↔ lose の対比！'],
  ['calm down (~)', '静まる・静める', 'blow up (~)', '感情をぶつける・爆発する', ''],
  ['make haste', '急ぐ', 'take one\'s time', '急がずゆっくりやる', ''],
  ['on board', '搭乗して', 'off board / ashore', '降りて・陸に上がって', ''],
  ['sit up', '寝ないでいる', 'go to bed / lie down', '横になる・寝る', ''],
  ['a host of ~', 'たくさんの～', 'a handful of ~', 'ほんの一握りの～', ''],
  ['quite a few', 'かなり多くの', 'very few', 'ごく少数の', 'quite a ↔ very の超頻出ひっかけ！'],
  ['plenty of ~', '十分な～', 'short of ~', '～が不足している', ''],
  ['be responsible for ~', '～に責任がある', 'be free from responsibility', '責任がない', ''],
  ['catch up (with ~)', '（～に）追いつく', 'fall behind (~)', '（～に）遅れをとる', ''],
  ['keep off ~', '～に近寄らない', 'approach ~ / get close to ~', '～に近づく', ''],
  ['turn to ~', '～に頼る', 'turn away from ~', '～から背を向ける', ''],
  ['be worthy of ~', '～に値する', 'be unworthy of ~', '～に値しない', ''],
  ['be accustomed to ~ (･･･ing)', '～に慣れている', 'be unaccustomed to ~', '～に慣れていない', ''],
  ['be grateful (to A) for B', 'BについてAに感謝している', 'be ungrateful for ~', '～に感謝していない', ''],
  ['be concerned about (for) ~', '～を懸念している', 'be indifferent to ~', '～に無関心である', 'about ↔ to の対比！'],
  ['by the way', 'ところで（話題転換）', 'to get back to the point', '本題に戻ると', ''],
  ['in comparison with (to) ~', '～と比較すると', 'in contrast (to (with) ~)', '～とは対照的に', '比較（類似・差異） vs 対照（正反対）'],
  ['owe A to B', 'AはBのおかげである', 'blame A on B', 'AをBのせいにする', 'ポジティブ感謝 vs ネガティブ非難'],
  ['remember ~', '～を覚えている', 'lose sight of ~', '～を見失う', ''],
  ['hear from ~', '～から便りがある', 'hear of ~', '～のうわさを聞く', 'from＝直接連絡、of＝存在や噂（対比注意！）'],
  ['make A from B', 'B（原料・化学変化）からAを作る', 'make A (out) of B', 'B（材料・見た目変化なし）でAを作る', 'from ↔ of の入試超頻出対比！'],
  ['be familiar to ~', '（物事が人）になじみがある', 'be familiar with ~', '（人が物事）をよく知っている', '主語と前置詞 to ↔ with が逆！'],
  ['deal in ~', '～（商品）を扱う・商売する', 'deal with ~', '～（問題・人）に対処する', 'in ↔ with の超頻出対比！'],
  ['be anxious to do', '～することを切望する', 'be anxious about ~', '～を心配する', 'to do（切望） vs about（心配）！'],
  ['on the one hand ~', '一方では～', 'on the other hand ~', '他方では～', '対で使われる重要対比表現！'],
  ['bar A from B', 'AにBを禁止する', 'allow A to do', 'Aに～することを許可する', ''],
];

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
