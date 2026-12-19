export interface SyntaxRelationItem {
  phrase: string;
  meaning: string;
  nuance?: string;
}

export interface SyntaxAntonymPair {
  a: SyntaxRelationItem[];
  b: SyntaxRelationItem[];
}

/**
 * Curated synonym / paraphrase clusters for all 208 English syntax constructions.
 * Grouped by true grammatical equivalence so students master exam paraphrasing.
 */
export const SYNTAX_SYNONYM_CLUSTERS: SyntaxRelationItem[][] = [
  // 1. Complete negation / emphasis
  [
    { phrase: 'not possibly', meaning: 'どうしても～ない', nuance: 'can / could + not の強意で「どう見ても不可能」' },
    { phrase: 'not ~ in the least', meaning: 'まったく～ない', nuance: '程度をゼロにする強い完全否定' },
    { phrase: 'not ~ at all', meaning: '少しも～ない', nuance: '最定番の完全否定（in the least と同義）' },
    { phrase: 'by no means', meaning: '決して～ない', nuance: '文語・論理的な完全否定表現' },
  ],
  // 2. Partial negation
  [
    { phrase: 'not always', meaning: '必ずしも～（とは限ら）ない', nuance: '頻度・真理についての部分否定' },
    { phrase: 'not necessarily', meaning: '必ずしも～（とは限ら）ない', nuance: '因果・必然性についての部分否定（論説文頻出）' },
    { phrase: 'not all ~', meaning: 'すべての～が～であるわけではない', nuance: '主語・名詞の「全数」を部分否定' },
    { phrase: 'not both ~', meaning: '両方とも～というわけではない', nuance: '片方だけが当てはまるケースを含む部分否定' },
  ],
  // 3. Preference: would rather / might as well / had better / may want to
  [
    { phrase: 'would rather ~ than ~', meaning: '～するよりむしろ～したい', nuance: 'Aを好みBを拒む個人的な希望（動詞の原形を続ける）' },
    { phrase: 'prefer to do rather than do', meaning: '～するよりむしろ～することを好む', nuance: 'to不定詞＋rather than＋原形（または動名詞）の言い換え' },
    { phrase: 'might as well ~ as ~', meaning: '～するくらいなら～する方がましだ', nuance: 'Bがあまりに嫌・無意味なので消去法でAを選ぶ皮肉・妥協表現' },
  ],
  [
    { phrase: 'may as well do', meaning: '～する方がよい / ～するのも悪くない', nuance: '消極的なおすすめ「せっかくなら～してもよいだろう」' },
    { phrase: 'might as well do', meaning: '～してもよいだろう（～する方がよい）', nuance: 'may as well よりさらに控えめな提案' },
    { phrase: 'had better do', meaning: '～した方がよい（しないとまずい）', nuance: '「しないと悪い結果になる」という強い忠告・警告' },
    { phrase: 'may want to do', meaning: '～するとよいでしょう', nuance: '丁寧で角が立たないアドバイス（会話・ビジネス頻出）' },
  ],
  // 4. Possibility & likelihood
  [
    { phrase: 'the chances are that ~', meaning: 'おそらく～だろう', nuance: '確率に言及する口語・論説の両用表現' },
    { phrase: 'be likely to do / it is likely that ~', meaning: '～する可能性が高い / おそらく～だろう', nuance: 'the chances are that ~ とそのまま書き換え可' },
    { phrase: 'in all likelihood / probably', meaning: '十中八九～ / たぶん', nuance: '副詞1〜3語への言い換え' },
  ],
  // 5. Non-restrictive relative clause & result
  [
    { phrase: ' ~, when ~', meaning: '～そしてその時～', nuance: '先行詞の「時」を受け、and then と同義' },
    { phrase: 'and then ~', meaning: 'そしてその時～', nuance: '非制限用法 , when ~ の等位接続詞への書き換え' },
    { phrase: ' ~, where ~', meaning: '～そしてそこで～（関係副詞の非制限用法）', nuance: '先行詞の「場所」を受け、and there と同義' },
    { phrase: 'and there ~', meaning: 'そしてそこで～', nuance: '非制限用法 , where ~ の等位接続詞への書き換え' },
    { phrase: ' ~, which ~', meaning: '～そしてそれは～（関係代名詞の非制限用法）', nuance: '前の語句や文全体を受け、and it / and this と同義' },
  ],
  [
    { phrase: ' ~, so that', meaning: '～それで～，～その結果～', nuance: 'コンマ付きの so that は「結果」（コンマなし・助動詞付きは「目的」）' },
    { phrase: 'and as a result / therefore ~', meaning: 'そしてその結果～', nuance: '結果を表すコンマ＋so that の言い換え' },
  ],
  // 6. Purpose clauses & infinitives
  [
    { phrase: 'so that S will (can; may) ~', meaning: 'Sが～するために（目的）', nuance: '節を導く最も標準的な目的表現' },
    { phrase: 'in order that S may (can; will)', meaning: '～するために（目的）', nuance: 'so that よりやや改まった接続詞表現' },
    { phrase: 'so as to do', meaning: '～するために（目的）', nuance: '主語が同じなら句（to不定詞）に短縮可能（否定は so as not to）' },
    { phrase: 'with a view to ~ing', meaning: '～するために，～する目的で', nuance: '後ろは原形ではなく名詞または動名詞（toは前置詞）' },
    { phrase: 'in order to do', meaning: '～するために', nuance: '文頭にも置きやすい目的の不定詞表現' },
  ],
  // 7. Negative purpose
  [
    { phrase: 'lest S (should) ~', meaning: '～しないように', nuance: 'lest自体に否定が含まれるため節内に not を入れない' },
    { phrase: 'for fear (that) S (should) ~', meaning: '～するといけないので，～しないように', nuance: '懸念を表す言い換え' },
    { phrase: 'so that S will not ~ / in order not to do', meaning: '～しないように', nuance: '現代英語で最も平易な言い換え' },
  ],
  // 8. Formal subject "It" & Raising
  [
    { phrase: 'it is ~ that ~', meaning: '～することは～である（形式主語の It）', nuance: '重い that 節を後ろに回す基本骨格' },
    { phrase: 'it is ~ for O to do', meaning: 'Oが～するのは～（意味上の主語＋不定詞）', nuance: '動詞句の名詞的用法を形式主語 It で受ける形' },
    { phrase: 'it is wh- ~', meaning: '～かは～だ（疑問詞を導く形式主語の It）', nuance: 'who / what / whether 節などを後ろに回す形式主語' },
    { phrase: 'it doesn\'t matter whether ~', meaning: '～かどうかは問題（重要）ではない', nuance: 'whether節を形式主語 It で受ける定番構文' },
  ],
  [
    { phrase: 'it appears (to ~) that ~', meaning: '（～には）～のように見（思）える', nuance: '客観的な見え方を述べる構文（S appears to do に書き換え可）' },
    { phrase: 'it seems that ~', meaning: '～のように見える（思える）', nuance: '話し手の推量を表す最も頻出の構文（S seems to do と同義）' },
    { phrase: 'S seems (appears) to do', meaning: 'Sは～するようだ', nuance: 'It seems that 構文の単文言い換え（時制ズレは to have 過去分詞）' },
  ],
  [
    { phrase: 'it is said that ~', meaning: '～と言われている', nuance: '世間の噂・一般論を表す受動態構文' },
    { phrase: 'be said to have + 過去分詞', meaning: '（かつて）～だったと言われている', nuance: 'It is said that S + 過去形 の単文書き換え（時制のズレに注意）' },
    { phrase: 'people say that ~ / they say that ~', meaning: '人々は～と言う', nuance: '能動態への言い換え' },
  ],
  [
    { phrase: 'it goes without saying that ~', meaning: '～は言うまでもない', nuance: 'that節を伴う強調構文（needless to say that と同義）' },
    { phrase: 'needless to say', meaning: '言うまでもなく', nuance: '主に文頭で独立句として挿入される' },
    { phrase: 'of course / obviously', meaning: 'もちろん / 言うまでもなく', nuance: '副詞1〜2語での簡潔な表現' },
  ],
  [
    { phrase: 'it follows that ~', meaning: '（当然）～ということになる', nuance: '論理的帰結を述べる構文' },
    { phrase: 'therefore / consequently ~', meaning: 'したがって～', nuance: '接続副詞への言い換え' },
  ],
  [
    { phrase: 'it occurs (to 人) that ~', meaning: '（人に）～が思い浮かぶ', nuance: '考え・アイデアがふと頭に浮かぶ構文' },
    { phrase: 'hit on (upon) ~ / strike 人 that ~', meaning: '～を思いつく / ～が（人に）浮かぶ', nuance: '別の動詞を使った同義表現' },
  ],
  [
    { phrase: 'it won\'t be long before ~', meaning: 'すぐに～だろう', nuance: '否定＋before「～する前に長くはかからない」→「やがて」' },
    { phrase: 'soon / before long', meaning: 'まもなく / すぐに', nuance: '副詞句へのシンプルな書き換え' },
  ],
  [
    { phrase: 'it is (about) time (that) ~', meaning: 'そろそろ～してもよい頃だ', nuance: 'that節内の動詞は仮定法過去（過去形）を使う点が最大重要ポイント' },
    { phrase: 'S should do by now', meaning: 'もう今頃は～すべきだ', nuance: '平叙の助動詞を使った言い換え' },
  ],
  // 9. Cost & Time
  [
    { phrase: 'it costs S ~ (金額) to do', meaning: 'S（人）が～するのに（金額）かかる', nuance: '金銭・犠牲の消費に用いる（人が主語にはならない）' },
    { phrase: 'it takes 時間 for 人 to do', meaning: '～（人）が～するのに～（時間）かかる', nuance: '時間・労力に用いる（人を取るときは takes 人 時間 / takes 時間 for 人）' },
    { phrase: 'spend 時間 / お金 ~ing', meaning: '～するのに時間／お金を費やす', nuance: '人が主語の構文への書き換え' },
  ],
  // 10. Subjunctive & Conditional inversions / expressions
  [
    { phrase: 'if S were to do', meaning: 'もし～することがあれば（あっても）', nuance: '未来における非現実・あり得ない仮定（仮定法未来）' },
    { phrase: 'if S should ~', meaning: '万一～なら（でも）', nuance: '可能性は低いが万が一起こり得る仮定（主節は命令・直説法も可）' },
  ],
  [
    { phrase: 'were it not (had it not been) for ~', meaning: 'もし～がなければ（なかったら）', nuance: 'If を省略して倒置した文語的な仮定法表現' },
    { phrase: 'If it were not (had not been) for ~', meaning: 'もし～がないなら（なかったら）', nuance: 'If を残した標準の仮定法表現' },
    { phrase: 'but for ~', meaning: '～がなければ（～がなかったら），～を除いて', nuance: '前置詞句2語で仮定法の節を言い換える定番' },
    { phrase: 'without ~', meaning: '～がなければ（なかったら）', nuance: '最も短く書き換えられる前置詞1語（主節に助動詞過去形を伴う）' },
  ],
  [
    { phrase: 'S wish ~', meaning: '～であれば（あったら）よいのに', nuance: '実現困難な願望（従属節は仮定法過去・過去完了）' },
    { phrase: 'If only ~', meaning: '～でありさえすればよい（よかった）のに', nuance: 'I wish の感情をさらに強めた感嘆的な仮定法' },
  ],
  [
    { phrase: 'If S had 過去分詞, S would have 過去分詞', meaning: 'もし～だったら，～だっただろうに（仮定法過去完了）', nuance: '過去の事実に反する仮定（倒置形 Had S + 過去分詞 も同義）' },
    { phrase: 'Had S 過去分詞, S would have 過去分詞', meaning: '（倒置形）もし～だったら～だっただろうに', nuance: 'if の省略による倒置書き換え' },
  ],
  // 11. Concession / Wh-ever / Inversion
  [
    { phrase: 'whatever (may) ~', meaning: 'たとえ何が（を）～しようと', nuance: '複合関係代名詞による譲歩（1語で言える）' },
    { phrase: 'no matter what (may) ~', meaning: 'たとえ何が（を）～しようと', nuance: 'whatever ~ の譲歩節としての完全言い換え（名詞節には使えない）' },
    { phrase: 'no matter how (S) may ~', meaning: 'どんなに～であろうと', nuance: 'however + 形容詞/副詞 + S may ~ と同義の譲歩表現' },
    { phrase: 'however 形容詞/副詞 S (may) ~', meaning: 'どんなに～であろうと', nuance: 'no matter how の複合関係副詞形' },
    { phrase: '形容詞 + as S is', meaning: '～けれども（譲歩の倒置）', nuance: 'Though S is 形容詞 の語順を反転させて文語的に強調' },
    { phrase: 'be S ~ (or ~)', meaning: 'Sが～であろうと（～であろうと）', nuance: 'Whether S is A or B の仮定法現在・倒置形' },
    { phrase: 'even if (though) ~', meaning: 'たとえ～であっても', nuance: '標準的な譲歩の接続詞（仮定と事実の両方に使われる）' },
  ],
  // 12. Provided / Condition / Time / Reason
  [
    { phrase: 'provided (providing) (that)', meaning: 'もし～なら（～という条件で）', nuance: 'if よりも「～であることを条件として」という制約を明示' },
    { phrase: 'on condition that ~ / as long as ~', meaning: '～という条件で / ～する限り', nuance: '条件を強める同義の接続表現' },
    { phrase: 'as(so)long as ~', meaning: '～する限り，～でさえあれば', nuance: '期間（～の間ずっと）と条件（～しさえすれば）の両方' },
  ],
  [
    { phrase: 'now (that)', meaning: '今や～なので，～であるからには', nuance: '現状の変化を踏まえた理由表現' },
    { phrase: 'since ~ / because ~', meaning: '～なので', nuance: '理由を表す基本接続詞' },
    { phrase: 'in that ~', meaning: '～という点において，～だから', nuance: '論説文で理由・根拠の視点をピンポイントに示す' },
    { phrase: 'in the sense that ~', meaning: '～するという点で（意味において）', nuance: '限定された解釈・視点からの説明' },
  ],
  [
    { phrase: ' (just) in case ( ~)', meaning: '～の場合に備えて，（通例文末で）万一のために', nuance: '将来の備え（イギリス英語では should を使うこともある）' },
    { phrase: 'for fear that ~ / in preparation for ~', meaning: '～を恐れて / ～に備えて', nuance: '予防・準備の観点での言い換え' },
  ],
  [
    { phrase: 'if ~ at all', meaning: 'いやしくも（仮にも）～したなら', nuance: '条件を強め「やるなら徹底的に」と続ける' },
    { phrase: 'if ever', meaning: '（たとえ）あるとしても～', nuance: '前の seldom / rarely / little など準否定語のダメ押し' },
    { phrase: 'if any', meaning: 'たとえあるにせよ，もしあれば', nuance: '数・量の少なさ（little / few）を補強する挿入句' },
  ],
  // 13. Emotion / Sentence adverbs / Participle phrases
  [
    { phrase: 'to one\'s + 感情を表す名詞', meaning: '～したことには（感情）', nuance: '前置詞句を文頭に置いて文全体を修飾（例: to my surprise）' },
    { phrase: 'what surprised (名詞) was that ~ / ~, which made 人 感情', meaning: '驚いたことに～', nuance: '節を使った言い換え' },
  ],
  [
    { phrase: 'to tell (you) the truth', meaning: '実を言うと', nuance: '不定詞の独立句（本音を打ち明ける前置き）' },
    { phrase: 'to be honest (with you)', meaning: '正直に言えば，正直なところ', nuance: 'honestly speaking / in truth と同義' },
    { phrase: 'to be frank (with ~)', meaning: '（～に）率直に言って', nuance: 'frankly speaking と同義（少し厳しい本音を言う前に多い）' },
  ],
  [
    { phrase: 'generally speaking', meaning: '一般的に言って', nuance: 'in general / broadly speaking と同義の懸垂分詞構文' },
    { phrase: 'roughly speaking', meaning: '大ざっぱに言って', nuance: '概算・大枠を述べるときの分詞構文' },
    { phrase: 'strictly speaking', meaning: '厳密に言うと', nuance: '定義や事実の正確さにこだわるときの前置き' },
    { phrase: 'speaking (talking) of ~', meaning: '～と言えば', nuance: '話題転換の定型分詞構文（about は使わない）' },
    { phrase: 'judging from (by) ~', meaning: '～から判断すると', nuance: '主語が一般の人でも使える独立分詞構文' },
  ],
  [
    { phrase: 'what is worse', meaning: 'さらに悪いことには', nuance: '悪条件を追加する節' },
    { phrase: 'to make matters worse', meaning: 'さらに悪いことには', nuance: 'what is worse の不定詞形（matters は複数形に注意）' },
  ],
  [
    { phrase: 'to begin (start) with', meaning: 'まず第一に', nuance: 'first / first of all と同義の不定詞独立句' },
    { phrase: 'first of all / in the first place', meaning: 'まず第一に / そもそも', nuance: '議論の順序や根本理由を挙げる言い換え' },
  ],
  // 14. Too ~ to / Enough to / So ~ that / Such ~ that
  [
    { phrase: 'too ~ (for A) to do', meaning: '（Aが）～するには～すぎる（結果できない）', nuance: '否定の副詞を使わずに否定の意味を表す重要構文' },
    { phrase: 'so ~ that S cannot (could not) do', meaning: 'とても～なので～できない', nuance: 'too ~ to do の that 節への定番書き換え（目的語の位置に注意）' },
  ],
  [
    { phrase: ' ~ enough to do', meaning: '～するのに十分～，～できるくらい～', nuance: '形容詞・副詞は必ず enough の「前」に置く（enough + 名詞 と区別）' },
    { phrase: 'so ~ that S can (could) do', meaning: 'とても～なので～できる', nuance: '~ enough to do の that 節への定番書き換え' },
  ],
  [
    { phrase: 'so ~ that ~', meaning: '大変～なので～，～であるほど～', nuance: 'so の直後は形容詞または副詞単独' },
    { phrase: 'such (a(an) ) 形容詞 + 名詞 + that ~', meaning: '大変～なので～，～するくらい～', nuance: 'such の後ろには最終的に「名詞句」が来る点で見分ける' },
  ],
  // 15. Correlative conjunctions & addition / contrast
  [
    { phrase: 'A as well as B', meaning: 'BだけでなくAも', nuance: '力点は後ろの B ではなく「前の A」にあり、動詞は A に一致' },
    { phrase: 'not only A but (also) B', meaning: 'AだけでなくBも～', nuance: '力点は「後ろの B」にあり、B as well as A と順序が逆になる' },
    { phrase: 'both A and B', meaning: 'AもBも，AとBの両方', nuance: '2者を同等に並べる（動詞は常に複数扱い）' },
  ],
  [
    { phrase: 'not A but B', meaning: 'AではなくBである', nuance: 'Aを明確に否定しBを肯定する対比' },
    { phrase: 'not so much A as B', meaning: 'AというよりむしろB', nuance: 'Aを完全否定するのではなく「AよりBの性質が強い」という比較応用' },
    { phrase: 'B rather than A', meaning: 'AというよりむしろB', nuance: 'not so much A as B と全く同じ意味で語順だけ逆になる頻出書き換え' },
  ],
  [
    { phrase: 'not to speak of ~', meaning: '～は言うまでもなく', nuance: '否定節の後ろにも置かれやすい書き言葉表現' },
    { phrase: 'not to mention ~', meaning: '～は言うまでもなく', nuance: '肯定・否定問わず使える口語〜標準表現（let alone と同義）' },
    { phrase: 'to say nothing of ~ / let alone ~', meaning: '～は言うまでもなく', nuance: '類似の慣用不定詞表現' },
  ],
  [
    { phrase: 'either A or B', meaning: 'AかBのどちらか，AまたはB', nuance: '2択（動詞は近い方の B に一致）' },
    { phrase: 'neither A nor B', meaning: 'AもBも～ない', nuance: '2者とも否定（not ~ either A or B と同義）' },
  ],
  // 16. Immediate time ("as soon as")
  [
    { phrase: 'on ~ing', meaning: '～するとすぐに', nuance: '前置詞 on ＋ 動名詞で瞬時の連続動作を表す' },
    { phrase: 'upon(on) + 名詞', meaning: '～すると（すぐ）', nuance: '前置詞＋動作名詞（on request / upon arrival など）' },
    { phrase: 'the moment (instant; minute second) ~', meaning: '～するとすぐに，～した瞬間に', nuance: '時を表す名詞がそのまま接続詞化した構文（that は不要）' },
    { phrase: 'no sooner ~ than ~', meaning: '～するとすぐ～する', nuance: '主節に過去完了（had + 過去分詞）をとり、文頭なら倒置＋than' },
    { phrase: 'hardly ~ when (before) ~', meaning: '～するとすぐ～する', nuance: 'scarcely と同様、後ろの接続詞は than ではなく when / before' },
    { phrase: 'as soon as ~', meaning: '～するとすぐに', nuance: '最も基本的な接続詞表現' },
  ],
  // 17. Compulsion / Inevitability ("cannot help")
  [
    { phrase: 'cannot (can\'t) help ~ing', meaning: '～せずにはいられない', nuance: 'help = 「避ける・我慢する」＋ 動名詞' },
    { phrase: 'cannot help but do', meaning: '～しないわけにはいかない，どうしても～してしまう', nuance: 'but の後ろは動詞の原形（to不定詞にはしない）' },
    { phrase: 'cannot but do / have no choice but to do', meaning: '～せざるを得ない', nuance: 'cannot but 原形 / have no choice but to 原形 の語法に注意' },
  ],
  // 18. Obligation / Expectation / Advice / Plan
  [
    { phrase: 'be supposed to do', meaning: '～することになっている，～するものと考えられている', nuance: '規則・予定・世間の通念による予定（was supposed to は「はずだったのに」）' },
    { phrase: 'be to do', meaning: '～することになっている（予定・義務・運命・可能・意図）', nuance: '文脈で5用法（予・義・可・運・意）を見分ける重要助動詞的表現' },
    { phrase: 'be expected to do / be scheduled to do', meaning: '～することになっている / ～する予定だ', nuance: 'be supposed to do の具体的な言い換え' },
  ],
  // 19. Past modals & regret / unfulfilled past
  [
    { phrase: 'should have + 過去分詞', meaning: 'すべきだったのに（しなかった）', nuance: '過去への後悔・非難を表す最重要助動詞表現' },
    { phrase: 'ought to have + 過去分詞', meaning: 'すべきだったのに / ～したはずだ', nuance: 'should have + pp とほぼ同義（当然そうしたはずだという推測にも使う）' },
    { phrase: 'intended to have + 過去分詞', meaning: '～するつもりだったのに（できなかった）', nuance: '完了不定詞による「過去の未実現願望」（had intended to do と同義）' },
  ],
  [
    { phrase: 'must have + 過去分詞', meaning: '～したに違いない', nuance: '過去に対する強い確信（反対は cannot have + 過去分詞）' },
    { phrase: 'may have + 過去分詞', meaning: '～したかもしれない', nuance: '過去の不確かな推量（might have + pp なら確信度さらに低い／仮定法も）' },
  ],
  // 20. Comparison structures
  [
    { phrase: '比較級 + than any other ~', meaning: '他のどの～よりも～', nuance: '比較級を使って最上級と同じ意味を表す（後ろは原則単数名詞）' },
    { phrase: 'nothing is as (so) ~ as A', meaning: 'Aほど～なものはない（最上級相当）', nuance: '否定語＋原級比較（nothing is 比較級 than A と同義）' },
    { phrase: 'as ~ as any', meaning: '何（誰）にも劣らず～', nuance: '否定語を伴わず最上級級の意味を表す原級構文' },
  ],
  [
    { phrase: 'as ~ as one can', meaning: 'できるだけ～', nuance: '従属節が one can / could の形（時制を主節に合わせる）' },
    { phrase: 'as ~ as possible', meaning: 'できるだけ～', nuance: 'as ~ as one can の短縮定番表現（ASAP の語源）' },
  ],
  [
    { phrase: 'no less than ~', meaning: '～も（予想以上に多い強調）', nuance: '「～を下回らないほど多い」＝ 話し手の「多い！」という驚き（＝as much/many as）' },
    { phrase: 'not less than ~', meaning: '少なくとも～（数量の下限）', nuance: '「～より少なくはない」＝ 客観的な最低ライン（＝at least）' },
  ],
  [
    { phrase: 'A is no less ~ than B is ( ~)', meaning: 'Bが～であるのと同様にAは～である（肯定のクジラ構文）', nuance: 'A・Bどちらも同じくらい肯定的に成り立つ比較' },
    { phrase: 'A is just as ~ as B is', meaning: 'AはBと同じくらい～だ', nuance: 'クジラ構文（肯定型）の平易な言い換え' },
  ],
  [
    { phrase: 'A is not any more ~ than B is ~', meaning: 'Bが～でないのと同様にAは～ない（否定のクジラ構文）', nuance: 'no more ~ than ... の分解形。「Bが～であるはずがないのと同じくらいAも～でない」' },
    { phrase: 'A is no more ~ than B is', meaning: 'Bが～でないのと同様にAは～ない', nuance: 'A is not any more ~ than B is の短縮形（イコール比較）' },
  ],
  [
    { phrase: 'the 比較級 ~, the 比較級 ~', meaning: '～すればするほどますます～', nuance: '比例相関構文（前が従属条件、後ろが帰結主節）' },
    { phrase: '比較級 and 比較級', meaning: 'ますます～', nuance: '時間の経過とともに程度が一方向に増していく変化（more and more ～ など）' },
  ],
  [
    { phrase: 'X times as ~ as ~', meaning: '～のX倍～', nuance: '倍数の原級表現（half / twice / three times などを前に置く）' },
    { phrase: 'X times 比較級 than ~', meaning: '～のX倍～', nuance: '3倍以上の倍数表現では as ~ as との書き換えが可能' },
  ],
  // 21. Habit & past state
  [
    { phrase: 'used to do', meaning: 'いつも～したものだ，以前は～だった', nuance: '過去の規則的習慣 AND 過去の状態（今の対比を含む）' },
    { phrase: 'would (often) do', meaning: '（よく）～したものだ', nuance: '過去の不規則な習慣のみ（「以前は状態だった」には使えない）' },
    { phrase: 'be in the habit of ~ing', meaning: '～する習慣になっている', nuance: '現在または過去の具体的な習癖（bad habit などに多い）' },
    { phrase: 'make it a rule to do', meaning: '～することにしている', nuance: '自分で決めた意識的な日課・ルール（仮目的語 it を取る）' },
  ],
  // 22. Infinitive & Gerund idioms
  [
    { phrase: 'fail to do', meaning: '～できない，～しない', nuance: '「失敗する」ではなく単に「～しない（し損ねる）」の丁寧表現' },
    { phrase: 'never fail to do', meaning: '必ず～する', nuance: '二重否定的に「絶対に～し損ねない」→「必ず～する」' },
  ],
  [
    { phrase: 'never without ~ing', meaning: '～すれば必ず～する', nuance: '二重否定（never ＋ without）による「100％起こる連動」' },
    { phrase: 'whenever ~, ...', meaning: '～するときはいつでも…', nuance: '肯定文での書き換え' },
    { phrase: 'every time', meaning: '～するたびに（接続詞的用法）', nuance: '名詞句がそのまま接続詞として働く（each time と同義）' },
  ],
  [
    { phrase: 'remember to do', meaning: '忘れずに～する，これから～することを覚えておく', nuance: 'to不定詞＝これから（未来志向）' },
    { phrase: 'make sure to do / don\'t forget to do', meaning: '忘れずに～する', nuance: 'remember to do の言い換え' },
  ],
  [
    { phrase: 'only to do', meaning: '（その結果（結局））～するだけだ', nuance: '前向きな努力の結果、残念な結末（miss / fail / find）に終わる結果用法' },
    { phrase: 'grow up to do', meaning: '成長して～になる', nuance: '無意志動詞（grow up / live / awake）＋ to不定詞で「時間の経過による結果」' },
  ],
  [
    { phrase: 'there is no ~ing', meaning: '～することができない', nuance: 'It is impossible to do の慣用的な書き換え（no telling / accounting / knowing 等）' },
    { phrase: 'it is impossible to do', meaning: '～することは不可能だ', nuance: 'there is no ~ing の標準書き換え' },
  ],
  [
    { phrase: 'it is no use (good) ~ing', meaning: '～しても無駄だ', nuance: 'It is of no use to do と同じ（後ろは動名詞にするのが鉄則）' },
    { phrase: 'it is pointless (useless) to do', meaning: '～しても無意味だ', nuance: 'to不定詞を用いた同義表現' },
  ],
  [
    { phrase: 'have only to do', meaning: '～しさえすればよい', nuance: 'only to do と語順逆。All you have to do is (to) do と同義' },
    { phrase: 'all S has to do is (to) do', meaning: 'Sは～しさえすればよい', nuance: '名詞節を主語にした書き換え' },
  ],
  [
    { phrase: 'cannot do too ~', meaning: 'いくら～してもしすぎることはない', nuance: '直訳「～しすぎることができない」→「どんなに～しても十分すぎるほどだ」' },
    { phrase: 'it is impossible to be too ~', meaning: 'いくら～してもしすぎることはない', nuance: '形式主語を使った言い換え' },
  ],
  // 23. Suggestions & Questions
  [
    { phrase: 'What do you say to ~ing?', meaning: '～するのはどうか（提案）', nuance: 'toは前置詞のため後ろは必ず名詞または動名詞' },
    { phrase: 'How about ~?', meaning: '～はどうか（提案・意見尋ね）', nuance: 'What about ~? / Why don\'t we ~? と同義の名詞・動名詞受け表現' },
  ],
  [
    { phrase: 'What ~ for?', meaning: '何のために～？（目的・理由を問う）', nuance: 'Why ~? とほぼ同じだが、具体的な「用途・目的」を尋ねるニュアンス' },
    { phrase: 'Why ~? / For what purpose ~?', meaning: 'なぜ～？ / 何の目的で～？', nuance: 'What ... for? の言い換え' },
  ],
  [
    { phrase: 'What is S like?', meaning: 'Sはどのようなものか（性質・様子）', nuance: 'How is S? と似るが、人物の性格や事柄の特徴・体験内容を詳しく聞く表現' },
    { phrase: 'What if ~?', meaning: 'もし～したらどうなるだろうか', nuance: 'What will happen if ~? の省略形（提案・不安の両方）' },
  ],
  // 24. Causative & Perception & Enable
  [
    { phrase: 'have + O + 原形', meaning: 'Oに～してもらう（させる）', nuance: '立場や依頼・プロへの注文など「当然やってもらう」使役動詞' },
    { phrase: 'get O to do', meaning: 'Oに～してもらう（説得してさせる）', nuance: 'haveと違い「to不定詞」が必須！少し苦労・説得して～してもらう含み' },
    { phrase: 'let O do', meaning: 'Oに～させる（許可・容認）', nuance: '本人が望むことを「許してあげて～させる」' },
    { phrase: 'enable O to do', meaning: 'Oが～できるようにする（可能にする）', nuance: '無生物主語構文の代表（Oが人、後ろは to do）' },
    { phrase: 'cause O to do', meaning: 'Oに～させる（引き起こす）', nuance: '主にマイナスの出来事や自然現象などの原因を表すことが多い' },
    { phrase: 'help O (to) do', meaning: 'Oが～するのを助ける', nuance: '目的語の後ろは原形不定詞でも to不定詞でもどちらも可' },
  ],
  [
    { phrase: 'see O ~ing', meaning: 'Oが～しているのを見る（知覚動詞）', nuance: '進行中の動作の一場面を目撃（原形なら一部始終、過去分詞なら受動）' },
    { phrase: 'watch + O + ~ing', meaning: 'Oが～しているのを見る（注意深く見守る）', nuance: '動きのあるものをじっと見る知覚動詞＋現在分詞' },
  ],
  // 25. Apposition / Emphasis / Prepositional idioms
  [
    { phrase: ' ~ (名詞) + that ~', meaning: '～という～（同格の that）', nuance: 'news / fact / rumor / hope 等を説明する完全文の that 節（which 置換不可）' },
    { phrase: ' ~ of ~', meaning: '～という～（同格の of）', nuance: 'hope / idea / news / city などを前置詞 of＋動名詞／名詞で具体化' },
  ],
  [
    { phrase: 'It was not until ~ that ~', meaning: '～して初めて～する（Not until の強調）', nuance: 'it is not until ~ that ~ と同じで時制は文脈に合わせる' },
    { phrase: 'it is not until ~ that ~', meaning: '～して初めて～する', nuance: '直訳「～になって初めて…だった」＝ 強調構文の超頻出パターン' },
    { phrase: 'Not until ~ did S V', meaning: '（倒置形）～して初めてSはVした', nuance: 'Not until ~ を文頭に置くと主節で疑問文語順（倒置）が起きる' },
  ],
  [
    { phrase: 'Who is it that ~?', meaning: '～するのはいったい誰か（疑問詞の強調構文）', nuance: '疑問詞＋it is that の語順がひっくり返った強調構文' },
    { phrase: 'do + 動詞', meaning: '（強調のdo）本当に～する', nuance: '肯定文の一般動詞・命令文の前に do/does/did を置いて念押し' },
  ],
  // 26. Specific prepositions & idiomatic patterns
  [
    { phrase: 'by ~', meaning: '～までには（完了の期限）', nuance: '動作の完了期限（例: by seven / by the time）' },
    { phrase: 'by the time', meaning: '～までには（接続詞句・時制注意）', nuance: '「～する時までには」時を表す副詞節なので未来でも現在形を使う' },
  ],
  [
    { phrase: 'in ~', meaning: '～後に，～のうちに，～の間に（期間）', nuance: '現在を基準にした「これから〜経つと（〜後に）」' },
    { phrase: 'within ~ / after ~', meaning: '～以内に / （過去のある時から）～後に', nuance: 'within は期間内、in は「今から〜後」' },
  ],
  [
    { phrase: 'be of use', meaning: '役に立つ，有用な（of + 抽象名詞）', nuance: 'be useful と完全に同義。great で強調可（very ではない）' },
    { phrase: 'be useful / be helpful', meaning: '役に立つ，有用な', nuance: '形容詞1語での言い換え' },
  ],
  [
    { phrase: 'A is to B what C is to D', meaning: 'AとBの関係はCとDの関係に等しい', nuance: '類比・比喩の公式（what = as で言い換えられることもある）' },
    { phrase: 'just as C is to D, so A is to B', meaning: 'CがDにとってそうであるように、AもBにとってそうだ', nuance: 'as ~ so ... への公式書き換え' },
  ],
  [
    { phrase: 'be on the verge (point) of ~ing', meaning: '今にも～しそうである', nuance: '寸前の緊張感（be about to do と同義）' },
    { phrase: 'be about to do', meaning: 'まさに～しようとしている', nuance: 'on the point of ~ing の不定詞版' },
  ],
  [
    { phrase: 'have yet to do', meaning: 'まだ～し（てい）ない', nuance: 'haven\'t done yet より改まった言い回し（未達成の事実）' },
    { phrase: 'haven\'t + 過去分詞 + yet', meaning: 'まだ～していない', nuance: '現在完了否定との言い換え' },
  ],
  [
    { phrase: 'the first time ~', meaning: '初めて～する時（名詞句の接続詞的用法）', nuance: '前に前置詞 when や for は不要でそのまま S + V を続ける' },
    { phrase: 'the time ( ~) when ~', meaning: '～する時 / ～する時代', nuance: '時を表す名詞＋関係副詞 when（前置詞なしの接続表現の母体）' },
  ],
  [
    { phrase: 'the reason is that ~', meaning: 'その理由は～だからだ', nuance: 'that を使うのが正式（because を使うと「理由は〜だからだから」と重複するため入試で誤文訂正の的）' },
    { phrase: 'That (This) is why ~', meaning: 'そういう（こういう）わけで～（結果）', nuance: 'why の後ろは「結果」、because の後ろは「原因」' },
  ],
  [
    { phrase: 'the same as ~', meaning: '～と同じ（ような）～', nuance: '関係代名詞・擬似関係代名詞 as を使う定番表現' },
    { phrase: 'just like ~ / identical to ~', meaning: 'ちょうど～のような / ～と同一の', nuance: '比喩・同一性の類義表現' },
  ],
  [
    { phrase: 'that (those) of ~', meaning: '～のそれ（比較対象の名詞反復を避ける代名詞）', nuance: '単数・不可算名詞なら that、複数名詞なら those に切り替える' },
    { phrase: 'the one(s) of ~', meaning: '～のもの（複数なら ones）', nuance: '修飾語を伴う可算名詞の言い換え' },
  ],
  [
    { phrase: 'whether to do', meaning: '～すべきかどうか', nuance: '疑問詞＋to不定詞の一種（whether S should do と同義）' },
    { phrase: 'what to do', meaning: '何を～すべきか', nuance: 'what S should do の句短縮' },
    { phrase: 'where to do', meaning: 'どこで（に）～すべきか', nuance: 'where S should do の句短縮' },
  ],
  [
    { phrase: 'one, the other', meaning: '一方は～，もう一方（残り1つ）は～', nuance: 'ちょうど「2つ」あるものについて述べる場合の鉄板ペア' },
    { phrase: 'one ~, another ~', meaning: '1つは～，（別の）1つは～', nuance: '3つ以上、または数に限りがない集合から2例を挙げる場合' },
  ],
  [
    { phrase: 'manage to do', meaning: '何とか（どうにか）～する', nuance: 'succeed in ~ing と同義（実際に「成功してやり遂げた」を含意）' },
    { phrase: 'succeed in ~ing', meaning: '～することに成功する', nuance: 'manage to do の前置詞＋動名詞言い換え' },
  ],
  [
    { phrase: 'happen to do', meaning: 'たまたま（偶然）～する', nuance: 'by chance / It happens that ~ と同義' },
    { phrase: 'by chance / come across ~', meaning: '偶然に / 偶然出くわす', nuance: '副詞・動詞での類義表現' },
  ],
  [
    { phrase: 'be worth ~ing', meaning: '～する価値がある', nuance: '能動形の動名詞で「～される価値がある」という受動の意味を表す' },
    { phrase: 'it is worth while to do (~ing)', meaning: '～する価値がある', nuance: '形式主語を使った書き換え（worthy of + 名詞 / worthy to be pp とも比較）' },
  ],
  [
    { phrase: 'be busy ~ing(with ~)', meaning: '～するのに（～に）忙しい', nuance: 'in ~ing の in が落ちた慣用動名詞構文（名詞なら with）' },
    { phrase: 'need (want) ~ing', meaning: '～される必要がある', nuance: '無生物主語を取り「動名詞で受動」を表す（＝need to be + 過去分詞）' },
  ],
  [
    { phrase: 'go so far as to do', meaning: '～しさえする', nuance: '極端な行動・程度にまで及ぶ（go to the extent of ~ing）' },
    { phrase: 'even do / go to the extent of ~ing', meaning: '～さえする', nuance: '誇張・極端さの言い換え' },
  ],
  [
    { phrase: 'the last ( ~) to do', meaning: '決して～しない～，～しそうにない～', nuance: '「～する順番が一番最後の人」→「最も～しそうにない人」という最高レベルの否定' },
    { phrase: 'never do / the most unlikely person to do', meaning: '決して～しない人', nuance: '意味上の言い換え' },
  ],
  [
    { phrase: 'beyond description', meaning: '言葉で言い表せないほど', nuance: 'beyond（～を超えて）＋ 抽象名詞で「～できないほど」' },
    { phrase: 'indescribable / too wonderful for words', meaning: '言葉に尽くせない', nuance: '形容詞1語または too ~ for words の言い換え' },
  ],
  [
    { phrase: 'most (one ; all ; some) of wh-', meaning: '～のほとんど（1つ，すべて，いくつか）', nuance: 'コンマ＋数量表現＋of which / whom（前に接続詞 and は入れない）' },
    { phrase: 'and most (some) of them', meaning: 'そしてそれらのほとんど（いくつか）は', nuance: 'コンマ後の関係詞節を等位接続詞＋代名詞にした形' },
  ],
  [
    { phrase: 'when (while) ~', meaning: '～時（間）（副詞節におけるS+beの省略）', nuance: '主節と主語が一致し動詞がbe動詞のとき、S+beを丸ごと省略できる' },
    { phrase: 'in ~ing', meaning: '～する時に，～するにあたって', nuance: '動作の最中や注意点を示す前置詞 in ＋ 動名詞' },
  ],
  [
    { phrase: 'insist that ~', meaning: '～すべきだと主張する / ～だと言い張る', nuance: '要求・主張（「〜せよ」なら that 節内が仮定法現在・原形）と事実主張（直説法）を見分ける' },
    { phrase: 'demand (suggest / propose) that S (should) 原形', meaning: '～するよう要求（提案）する', nuance: '同じ仮定法現在を取る「提案・要求・忠告」系動詞グループ' },
  ],
  [
    { phrase: 'be being + 過去分詞', meaning: '～されている（進行形の受動態）', nuance: '現在まさに進行中の受け身動作（be being pp）' },
    { phrase: 'will be ~ing', meaning: '～しているだろう（未来進行形）', nuance: '未来のある時点で進行中、または自然の成り行きとしての予定' },
    { phrase: 'will have + 過去分詞', meaning: '～してしまっているだろう（未来完了形）', nuance: '未来のある基準点までの「完了・経験・継続」（by ~ と共起しやすい）' },
  ],
  [
    { phrase: 'having + 過去分詞', meaning: '～したので（完了分詞構文）', nuance: '主節より「1つ前の時制」であることを明示する分詞構文' },
    { phrase: 'not ~ing', meaning: '～しない（しなかった）ので（否定形分詞構文）', nuance: 'not / never を分詞の「直前」に置くのが絶対ルール' },
    { phrase: 'weather permitting', meaning: '天気が許せば（独立分詞構文）', nuance: '主節と主語が異なるため分詞の直前に意味上の主語 weather を残す' },
  ],
  [
    { phrase: '動詞 + 過去分詞', meaning: '～されて～する（主格補語としての過去分詞）', nuance: 'sit / stand / lie + 過去分詞で「どんな状態で〜するか」を表す疑似補語構文' },
    { phrase: 'with + O + 前置詞句', meaning: '～して（Oを～の状態で）（付帯状況の with）', nuance: 'O と前置詞句（または分詞）の間に「Oは～である」のネクサス関係がある' },
  ],
  [
    { phrase: 'take it for granted that ~', meaning: '～は当然だと思う', nuance: '仮目的語 it を取る最頻出構文（for granted を後ろに固定）' },
    { phrase: 'not ~ either', meaning: '～も（また）～ない', nuance: '否定文での「～もまた」（肯定文の too の裏返し）' },
  ],
  [
    { phrase: 'feel like ~ing', meaning: '～したい気がする', nuance: 'want to do の口語的言い換え（like は前置詞なので動名詞）' },
    { phrase: 'want to do / would like to do', meaning: '～したい', nuance: '不定詞を使った基本的な同義表現' },
  ],
  [
    { phrase: 'when it comes to ~', meaning: '～のことになると', nuance: 'talking of ~ と似るが「～という話題・スキルにかけては」と強調する（toは前置詞→動名詞/名詞）' },
    { phrase: 'as for ~ / regarding ~', meaning: '～に関しては', nuance: '話題を焦点化する前置詞表現' },
  ],
  [
    { phrase: 'those who ~', meaning: '～する人々', nuance: 'people who ~ の定型文語表現（単数なら anyone who / the one who）' },
    { phrase: 'the + 形容詞', meaning: '（形容詞）の人たち（複数扱い）', nuance: 'the sick / the old / the rich などで総称の人々を表す（複数動詞を取る）' },
  ],
  [
    { phrase: 'look in the eye (face)', meaning: '～の目（顔）をまっすぐ見る，～を直視する', nuance: 'look ＋ 人 ＋ in the 体の部分（所有格ではなく the を使う動詞型）' },
    { phrase: 'hold A by the B', meaning: 'AのBをつかむ', nuance: '身体の一部を表すときは my/his ではなく定冠詞 the を置く共通ルール' },
  ],
  [
    { phrase: 'live a life', meaning: '生活をする（同族目的語）', nuance: '自動詞 live の後ろに形容詞付きの名詞 life を置き、様態を描写（= live comfortably）' },
    { phrase: 'what + 名詞', meaning: '～するすべての～ / わずかばかりの～', nuance: '制限的関係形容詞 what（= all the + 名詞 + that ~）' },
  ],
  [
    { phrase: 'as ~as + 数詞', meaning: '（～と同じほど）も～', nuance: '数量の大きさを強調（as many/much/often as + 数字）' },
    { phrase: 'what with A and (what with) B', meaning: 'AやらBやらで（複数の理由）', nuance: '2つ以上の細かい理由が重なって困るニュアンスが多い' },
  ],
  [
    { phrase: 'none the 比較級 because ~', meaning: '～にもかかわらず，それでもなお（少しも〜ないわけではない）', nuance: '直訳「〜だからといって少しもより少なくはない」→「〜でも変わらず…」' },
    { phrase: 'even though ~, still ~', meaning: 'たとえ～でもやはり～だ', nuance: '逆接を平易に言った表現' },
  ],
  [
    { phrase: 'over ~', meaning: '～をめぐって，～を食べ（飲み）ながら', nuance: 'テーブル上の食べ物越しに向き合う／議題を挟んで話し合うイメージ' },
    { phrase: 'on ~', meaning: '～に（特定の日の朝・晩・曜日・日付に用いる）', nuance: 'on Sunday morning のように特定の限定がつくと in から on に変わる' },
  ],
  [
    { phrase: 'on earth', meaning: '（疑問詞を強調して）一体全体', nuance: '疑問詞の直後に置いて驚き・怒りを強調（in the world と同義）' },
    { phrase: 'as ~ as ever', meaning: '相変わらず～', nuance: '昔と同じように今も変わらない状態' },
  ],
  [
    { phrase: 'may well do', meaning: '～するのも当然だ（もっともだ）／ たぶん～だろう', nuance: 'well = 十分に → 「そう信じる十分な理由がある＝無理もない」' },
    { phrase: 'it is natural that S (should) do', meaning: 'Sが～するのも当然だ', nuance: 'may well do の形式主語への言い換え' },
  ],
  [
    { phrase: 'try ~ing', meaning: '試しに～してみる', nuance: '動名詞＝実際にやってみて様子を見る（= do ~ as an experiment）' },
    { phrase: 'have a go at ~ing / experiment with ~ing', meaning: '試しに～してみる', nuance: '実験的・お試しニュアンスの言い換え' },
  ],
  [
    { phrase: 'regret ~ing', meaning: '（過去に）～したことを後悔する', nuance: 'regret having + 過去分詞 と同義（動名詞＝過去志向）' },
    { phrase: 'be sorry that S did / wish S had not done', meaning: '～したことを残念に・後悔している', nuance: '後悔を節や仮定法過去完了で言い換える形' },
  ],
  [
    { phrase: 'regret to do', meaning: '残念ながら（今から）～する', nuance: 'tell / inform / say を伴って「お気の毒ですが～とお伝えします」' },
    { phrase: 'be sorry to do', meaning: '残念ながら～する（～してすみません）', nuance: '丁寧な断りや悲報の前置きの同義表現' },
  ],
  [
    { phrase: 'forget to do', meaning: '（これから）～することを忘れる', nuance: 'まだやっていない予定・義務をうっかり忘れてやり損ねる' },
    { phrase: 'fail to do / omit to do', meaning: '～し忘れる・～し損ねる', nuance: '未実行の言い換え' },
  ],
  [
    { phrase: 'forget ~ing', meaning: '（過去に）～したことを忘れる', nuance: 'すでに体験した記憶が抜け落ちる（never forget ~ing ＝ 決して忘れない）' },
    { phrase: 'forget having + 過去分詞', meaning: '過去に～したことを忘れる', nuance: '過去経験であることを完了動名詞で明示した同義表現' },
  ],
  [
    { phrase: ' ~ where ~', meaning: '～する（ところの）～（関係副詞の制限用法）', nuance: 'コンマなしで先行詞の場所を具体的に限定（in which / at which と同義）' },
    { phrase: 'the place in which ~', meaning: '～するその場所', nuance: '前置詞＋関係代名詞への書き換え' },
  ],
  [
    { phrase: 'as (so) far as ~', meaning: '～まで，～する限りでは（範囲・距離・知識の限界）', nuance: '程度・距離・知識の範囲（as far as I know ＝ 私の知る限りでは）' },
    { phrase: 'to the extent that ~ / up to ~', meaning: '～する範囲までは / ～の程度まで', nuance: '空間的・抽象的な「範囲の限界」の言い換え' },
  ],
  [
    { phrase: 'as though (if) ~', meaning: 'まるで～かのように', nuance: '事実と異なる比喩なので後ろは仮定法過去／過去完了を使うのが鉄則' },
    { phrase: 'like ~ (口語)', meaning: 'まるで～のように', nuance: '会話では like で言い換えられる' },
  ],
  [
    { phrase: 'need not have + 過去分詞', meaning: '～する必要がなかったのに（実際はやってしまった）', nuance: '「無用なことをした」という過去の後悔（didn\'t need to do との違いに注意）' },
    { phrase: 'it was unnecessary to have done', meaning: '～する必要はなかった', nuance: '同じニュアンスの説明的言い換え' },
  ],
  [
    { phrase: 'it is not too much to say (that)', meaning: '～と言っても過言ではない', nuance: '「言っても言いすぎではない」→「まさにその通りだ」の強調構文' },
    { phrase: 'it is no exaggeration to say that ~ / one may safely say that ~', meaning: '～と言っても過言ではない / 間違いなく言える', nuance: 'exaggeration（誇張）を使った入試定番の言い換え' },
  ],
];

/**
 * Curated antonym / contrasting construction pairs for English syntax.
 * Helps learners spot subtle exam traps (e.g., to do vs ~ing, partial vs total negation,
 * no less than vs not less than, etc.).
 */
export const SYNTAX_ANTONYM_PAIRS: SyntaxAntonymPair[] = [
  // forget to do vs forget ~ing / remember to do vs regret to do vs regret ~ing / try to vs try ~ing
  {
    a: [{ phrase: 'remember to do', meaning: '（これから）忘れずに～する', nuance: '未来の動作を覚えておく' }],
    b: [
      { phrase: 'remember ~ing', meaning: '（過去）したことを覚えている', nuance: '過去経験の記憶' },
      { phrase: 'forget to do', meaning: '（これから）～することを忘れる', nuance: '実行し忘れる（Don\'t forget to ~ で忘れずに！）' },
    ],
  },
  {
    a: [{ phrase: 'forget to do', meaning: '（これから）～することを忘れる', nuance: '実行すべき未来の動作をし忘れる' }],
    b: [{ phrase: 'forget ~ing', meaning: '（過去に）～したことを忘れる', nuance: '一度体験した記憶を忘れる（never forget ~ing が定番）' }],
  },
  {
    a: [{ phrase: 'regret to do', meaning: '残念ながら（今から）～する', nuance: 'tell / say / inform と共に使い「お気の毒ですが…」の前置き' }],
    b: [{ phrase: 'regret ~ing', meaning: '（過去に）～したことを後悔する', nuance: 'もう起きてしまった過ちを悔やむ' }],
  },
  {
    a: [{ phrase: 'try ~ing', meaning: '試しに～してみる', nuance: '実際にちょっとやってみて結果を確かめる' }],
    b: [{ phrase: 'try to do', meaning: '（懸命に）～しようとする', nuance: '目標に向けて努力・挑戦する' }],
  },
  // Partial negation vs Complete negation
  {
    a: [
      { phrase: 'not always', meaning: '必ずしも～（とは限ら）ない', nuance: '部分否定（例はあるが例外もある）' },
      { phrase: 'not necessarily', meaning: '必ずしも～（とは限ら）ない', nuance: '部分否定（必然ではない）' },
      { phrase: 'not all ~', meaning: 'すべての～が～であるわけではない', nuance: '部分否定（一部は違う）' },
    ],
    b: [
      { phrase: 'not ~ in the least', meaning: 'まったく～ない', nuance: '完全否定（例外ゼロ）' },
      { phrase: 'not possibly', meaning: 'どうしても～ない', nuance: '完全否定（可能性ゼロ）' },
      { phrase: 'neither A nor B', meaning: 'AもBも～ない', nuance: '両方ゼロの完全否定' },
    ],
  },
  // both A and B vs neither A nor B / either A or B vs neither A nor B
  {
    a: [
      { phrase: 'both A and B', meaning: 'AもBも両方', nuance: '両方肯定（複数扱い）' },
      { phrase: 'either A or B', meaning: 'AかBのどちらか', nuance: '少なくとも一方肯定' },
    ],
    b: [{ phrase: 'neither A nor B', meaning: 'AもBも～ない', nuance: '両方否定' }],
  },
  // no less than vs not less than / no more than vs not more than
  {
    a: [{ phrase: 'no less than ~', meaning: '～も（予想以上に多い！）', nuance: '主観的驚き：少なくない→なんと～も！' }],
    b: [
      { phrase: 'not less than ~', meaning: '少なくとも～（下限）', nuance: '客観的数量：～以上（at least）' },
      { phrase: 'no more than ~', meaning: 'ほんの～しか（予想より少ない）', nuance: 'only と同じ少ない驚き' },
    ],
  },
  // クジラ構文: 肯定型 vs 否定型
  {
    a: [{ phrase: 'A is no less ~ than B is ( ~)', meaning: 'Bが～であるのと同様にAは～だ（両方肯定）', nuance: '両方とも間違いなく当てはまる比較' }],
    b: [{ phrase: 'A is not any more ~ than B is ~', meaning: 'Bが～でないのと同様にAは～ない（両方否定）', nuance: 'A is no more ~ than B is（両方ともあり得ない）' }],
  },
  // not A but B vs not only A but (also) B
  {
    a: [{ phrase: 'not A but B', meaning: 'AではなくB（Aは完全に否定）', nuance: '対立・否定して置き換え' }],
    b: [
      { phrase: 'not only A but (also) B', meaning: 'AだけでなくBも（両方肯定）', nuance: 'Aも認めつつBをさらに強調' },
      { phrase: 'A as well as B', meaning: 'BだけでなくAも（両方肯定）', nuance: 'AとBの両立' },
    ],
  },
  // may well vs may as well / had better
  {
    a: [{ phrase: 'may well do', meaning: '～するのも当然だ（十分な理由がある）', nuance: '推量・当然の納得' }],
    b: [{ phrase: 'may as well do', meaning: '～する方がよい（消極的提案）', nuance: 'as が1語入るだけで提案表現に変化する超重要見分け' }],
  },
  // should have pp vs need not have pp
  {
    a: [
      { phrase: 'should have + 過去分詞', meaning: '（実際しなかったが）～すべきだったのに', nuance: '未実行への後悔' },
      { phrase: 'ought to have + 過去分詞', meaning: '（実際しなかったが）～すべきだったのに', nuance: 'should have の硬め表現' },
    ],
    b: [{ phrase: 'need not have + 過去分詞', meaning: '（実際やったが）～する必要がなかったのに', nuance: '余計なことをしてしまった後悔' }],
  },
  // must have pp vs cannot have pp / may have pp
  {
    a: [{ phrase: 'must have + 過去分詞', meaning: '～したに違いない（高い確信）', nuance: '強い過去推量' }],
    b: [
      { phrase: 'may have + 過去分詞', meaning: '～したかもしれない（半信半疑）', nuance: '弱い過去推量' },
      { phrase: 'cannot have + 過去分詞', meaning: '～したはずがない', nuance: '強い否定の過去推量（must have pp の正反対）' },
    ],
  },
  // too ~ to do vs ~ enough to do
  {
    a: [{ phrase: 'too ~ (for A) to do', meaning: '（Aが）～するには～すぎる（できない）', nuance: '過剰のため否定結果' }],
    b: [{ phrase: ' ~ enough to do', meaning: '～するのに十分～（できる）', nuance: '十分なので肯定結果' }],
  },
  // used to do vs be used to ~ing / would (often) do
  {
    a: [{ phrase: 'used to do', meaning: '以前はよく～したものだ（今は違う）', nuance: '現在との断絶を含む過去の習慣・状態' }],
    b: [{ phrase: 'be used to ~ing / 名詞', meaning: '～することに慣れている', nuance: 'be + used の受動形容詞＋前置詞 to（動名詞を取る点に注意）' }],
  },
  // have yet to do vs already
  {
    a: [{ phrase: 'have yet to do', meaning: 'まだ～していない（未完了）', nuance: 'これからやる必要がある未達成' }],
    b: [{ phrase: 'will have + 過去分詞', meaning: '～してしまっているだろう（未来完了）', nuance: '基準時点での完了状態' }],
  },
  // what is worse / to make matters worse vs fortunately
  {
    a: [
      { phrase: 'what is worse', meaning: 'さらに悪いことには', nuance: 'ネガティブ情報の追い打ち' },
      { phrase: 'to make matters worse', meaning: 'さらに悪いことには', nuance: '不定詞によるネガティブ強調' },
    ],
    b: [{ phrase: 'what is better / fortunately', meaning: 'さらに良いことには / 幸いなことに', nuance: 'ポジティブな展開への接続' }],
  },
  // strictly speaking vs roughly speaking
  {
    a: [{ phrase: 'strictly speaking', meaning: '厳密に言うと', nuance: '正確さ・定義にこだわる限定' }],
    b: [{ phrase: 'roughly speaking', meaning: '大ざっぱに言うと', nuance: '概略・おおまかな見立て' }],
  },
  // fail to do vs manage to do
  {
    a: [{ phrase: 'fail to do', meaning: '～できない，～しない', nuance: '結果的に至らない・し損ねる' }],
    b: [{ phrase: 'manage to do', meaning: '何とか（どうにか）～する', nuance: '困難を乗り越えて結果的にやり遂げる' }],
  },
  // that is why vs that is because
  {
    a: [{ phrase: 'That (This) is why ~', meaning: 'そういうわけで～（後ろに「結果」）', nuance: '原因（前文）→ 結果（why節）' }],
    b: [{ phrase: 'That (This) is because ~', meaning: 'それは～だからだ（後ろに「原因・理由」）', nuance: '結果（前文）→ 原因（because節）' }],
  },
  // would rather vs would rather not / had better vs had better not
  {
    a: [{ phrase: 'would rather ~ than ~', meaning: '～するよりむしろ～したい', nuance: 'Aを積極的に選ぶ（否定は would rather not do）' }],
    b: [{ phrase: 'might as well ~ as ~', meaning: '～するくらいなら～する方がましだ', nuance: '仕方なくAを選ぶ消極的表現' }],
  },
  // in case / lest vs so that S can
  {
    a: [{ phrase: 'lest S (should) ~', meaning: '～しないように（負の目的）', nuance: '否定目的（悪い事態を避ける）' }],
    b: [
      { phrase: 'so that S will (can; may) ~', meaning: 'Sが～するために（正の目的）', nuance: '肯定目的' },
      { phrase: 'in order that S may (can; will)', meaning: '～するために（正の目的）', nuance: '肯定目的' },
    ],
  },
  // if S were to / should vs If S had pp
  {
    a: [
      { phrase: 'if S were to do', meaning: 'もし将来～することがあれば（仮定法未来）', nuance: '現在〜未来の非現実的な仮定' },
      { phrase: 'if S should ~', meaning: '万一（将来）～なら（仮定法未来）', nuance: '万が一の未来仮定' },
    ],
    b: [{ phrase: 'If S had 過去分詞, S would have 過去分詞', meaning: 'もし過去～だったら～だっただろうに（仮定法過去完了）', nuance: '過去にさかのぼる後悔・反実仮想' }],
  },
  // so ~ that vs ~ , so that
  {
    a: [{ phrase: 'so ~ that ~', meaning: '大変～なので～（程度と結果）', nuance: 'コンマなし：程度構文' }],
    b: [{ phrase: ' ~, so that', meaning: '～それで～，～その結果～', nuance: 'コンマあり：順接の結果節' }],
  },
  // It is not until ~ that ~ vs no sooner ~ than
  {
    a: [{ phrase: 'it is not until ~ that ~', meaning: '～して初めて～する（待ち・遅延の強調）', nuance: '基準時まで起こらず、その時になってようやく実現' }],
    b: [
      { phrase: 'no sooner ~ than ~', meaning: '～するとすぐ～する（即時連続）', nuance: '間髪入れず次の動作がすぐ起こる' },
      { phrase: 'hardly ~ when (before) ~', meaning: '～するとすぐ～する（即時連続）', nuance: '間髪入れない連続動作' },
    ],
  },
  // on ~ vs by ~ vs in ~
  {
    a: [{ phrase: 'by ~', meaning: '～までには（完了期限）', nuance: 'その時刻以前ならいつでもよい期限' }],
    b: [
      { phrase: 'until (till) ~', meaning: '～までずっと（状態継続）', nuance: 'その時刻まで途切れず続く動作・状態' },
      { phrase: 'in ~', meaning: '（今から）～後に', nuance: '現在からの経過時間' },
    ],
  },
  // not ~ either vs too
  {
    a: [{ phrase: 'not ~ either', meaning: '～もまた～ない（否定文）', nuance: '否定の一致（eitherを文末に置く）' }],
    b: [{ phrase: '～ too / so do S', meaning: '～もまた（肯定文）', nuance: '肯定の一致（否定文にはtooを使わない）' }],
  },
  // have + O + 原形 vs get O to do vs prevent O from ~ing
  {
    a: [
      { phrase: 'enable O to do', meaning: 'Oが～できるようにする', nuance: '可能化（プラス）' },
      { phrase: 'cause O to do', meaning: 'Oに～させる', nuance: '発動・誘発（プラス）' },
    ],
    b: [{ phrase: 'prevent (keep / stop) O from ~ing', meaning: 'Oが～するのを妨げる', nuance: '阻止・妨害（マイナス）' }],
  },
  // one, the other vs one, another
  {
    a: [{ phrase: 'one, the other', meaning: '一方は～，もう一方（残り1つ）は～', nuance: '合計2つ限定で残り全部を the other で特定' }],
    b: [{ phrase: 'one ~, another ~', meaning: '1つは～，（別の）1つは～', nuance: '合計3つ以上で不特定の別の1つを取り出す' }],
  },
  // as (so) far as ~ vs as(so)long as ~
  {
    a: [{ phrase: 'as (so) far as ~', meaning: '～する限りでは，～まで（範囲・距離・知識）', nuance: '限界・範囲（as far as I know 等）' }],
    b: [{ phrase: 'as(so)long as ~', meaning: '～する限り，～でさえあれば（時間・条件）', nuance: '期間の長さと「もし〜しさえすれば」の条件' }],
  },
  // be of use vs it is no use ~ing
  {
    a: [{ phrase: 'be of use', meaning: '役に立つ，有用な', nuance: '＝ be useful（価値あり）' }],
    b: [{ phrase: 'it is no use (good) ~ing', meaning: '～しても無駄だ', nuance: '役に立たない・無意味' }],
  },
  // need not have pp vs didn't need to do
  {
    a: [{ phrase: 'need not have + 過去分詞', meaning: '（実際はしたが）～する必要がなかったのに', nuance: '実際にしてしまった無駄' }],
    b: [{ phrase: 'did not need to do', meaning: '～する必要がなかった（のでしなかった場合も多い）', nuance: '過去の単なる不必要' }],
  },
  // restrictive ~ where ~ vs non-restrictive ~, where ~
  {
    a: [{ phrase: ' ~ where ~', meaning: '～する（ところの）～（制限用法）', nuance: 'コンマなしで先行詞をピンポイントで限定' }],
    b: [{ phrase: ' ~, where ~', meaning: '～そしてそこで～（非制限用法）', nuance: 'コンマありで補足情報を追加（= and there）' }],
  },
];
