export interface CustomSyntaxTip {
  tip: string;
  point: string;
  grammarNote?: string;
  patternLabel?: string;
}

/**
 * Individually tailored study & exam tips for all 209 English syntax constructions.
 */
export const SYNTAX_TIPS: Record<number, CustomSyntaxTip> = {
  1: {
    tip: 'possibly は否定語（not / never）の後ろで「どう考えても〜ない」と不可能を極限まで強める副詞。',
    point: '肯定文なら「もしかしたら」、否定文（can not possibly）では「絶対に〜ない」と訳し分けるのが鉄則。',
    patternLabel: '否定強調構文',
  },
  2: {
    tip: 'rather＝「むしろ・進んで」。would rather A than B で「BするくらいならむしろAしたい」と2択を比べる形。',
    point: 'would rather の後ろと than の後ろは両方「動詞の原形（to不要）」！主語が違う節を続ける時は仮定法過去になる点も頻出。',
    patternLabel: '比較・選択構文',
  },
  3: {
    tip: 'chance はここでは「可能性・見込み」。「確率が〜の方にある＝おそらく〜だろう」という自然なイメージ。',
    point: 'The chances are (that) ~ は複数形が基本。be likely to do や probably と同じレベルで長文の予測表現に出る。',
    patternLabel: '推量・確率構文',
  },
  4: {
    tip: 'コンマ＋when の非制限用法。「〜、そしてその時〜」と前から順に訳し下げるのがコツ。',
    point: 'that への書き換えは不可！等位接続詞を使った「and then ~」への言い換えがテストの定番。',
    patternLabel: '関係詞（非制限用法）',
  },
  5: {
    tip: '頭でっかちな主語（that 節）を避け、仮の主語 It を先に置いて「それは大切だ→中身はthat以下」と伝える英語の黄金語順。',
    point: '強調構文「It is ... that ~」との見分け方が最重要！that 以下が完全な文なら形式主語、名詞が1つ抜けていれば強調構文。',
    patternLabel: '形式主語構文',
  },
  6: {
    tip: 'were to do＝「もし万一〜なんてことになったら」。現実離れした極端な仮定（太陽が西から昇る等）でもよく使う。',
    point: '仮定法未来の形なので、主節の助動詞は would / could / might ＋原形にするのが原則。',
    patternLabel: '仮定法（未来）',
  },
  7: {
    tip: 'If it were not for / If it had not been for から If を消して倒置した文語形。「〜がなければ（なかったら）」。',
    point: '現在の仮定なら Were it not for ~（主節 would do）、過去の仮定なら Had it not been for ~（主節 would have pp）と時制を揃える！',
    patternLabel: '仮定法（倒置・省略）',
  },
  8: {
    tip: '「to ＝ 〜に向かって（到達点）」。相手の感情のラインに達するイメージで「（誰々が）〜したことには」。',
    point: '「one\'s ＋ 感情の名詞（surprise / joy / disappointment など）」が型。much や greatly を置いて to my great surprise のように強めることも。',
    patternLabel: '感情の独立前置詞句',
  },
  9: {
    tip: 'Whether S be A or B から whether が落ちて be 動詞の原形（仮定法現在）が前に出た硬めの譲歩表現。',
    point: '主語が it / he でも is ではなく「Be it ~」の原形になる点を見抜けるかが勝負！',
    patternLabel: '譲歩・倒置構文',
  },
  10: {
    tip: '「not ＋ always（いつも）」で「いつも〜というわけではない＝たまには違うこともある」という部分否定。',
    point: '「絶対に〜ない」と完全否定で訳すのが最大のひっかけ！他にも not all / not every / not both も同じ部分否定仲間。',
    patternLabel: '部分否定構文',
  },
  11: {
    tip: 'コンマの後ろの so that は結果を表す接続詞。「〜した、それで／その結果〜」。',
    point: 'コンマなしで助動詞 can/may/will を伴う so that（〜するために＝目的）との見分けが超頻出！',
    patternLabel: '結果・接続詞構文',
  },
  12: {
    tip: 'whatever ＝ no matter what。「何が〜しようとも」とすべての可能性をひとまとめに受け入れる譲歩の表現。',
    point: '名詞節「〜するものは何でも」と副詞節「たとえ何が〜しようと」の2用法がある（no matter what は副詞節のみ）。',
    patternLabel: '複合関係詞（譲歩）',
  },
  13: {
    tip: 'too＝「度を超えている」、to do＝「〜する方向へ」。度がすぎて到達できない→「〜すぎて…できない」。',
    point: 'so ~ that ... cannot の書き換えでは、主語と意味上の目的語が一致する場合、後ろの目的語 it を書かない（例: too heavy to carry *it ✕）！',
    patternLabel: '不定詞（結果・否定）',
  },
  14: {
    tip: '外見・様子から「どうやら〜のように見受けられる」と客観的な印象を伝える形式主語の構文。',
    point: '「to 人」が間に入る語順に注意（× It appears me that）。単文書き換えでは S appears to do。',
    patternLabel: '形式主語・推量構文',
  },
  15: {
    tip: 'as well as ＝「〜と同様に・〜だけでなく」。主役は前に置く「A」の方である点に意識を置く。',
    point: 'A as well as B が主語のとき、動詞の単複は「A」に合わせる！not only A but also B は逆に「B」に合わせる点が最重要対比。',
    patternLabel: '相関・並列構文',
  },
  16: {
    tip: 'cost は「お金・労力・命」を犠牲にする動詞。人が主語ではなく、仮主語 It やモノが主語になる。',
    point: 'it takes 時間 for 人 to do と違い、cost は通常「It costs 人 金額 to do」と直後に人（目的語）を取る！',
    patternLabel: '形式主語・費用構文',
  },
  17: {
    tip: '「習慣（habit）という枠の中にいる（in）」。現在・過去の癖をそのまま表せる便利な名詞熟語。',
    point: '前置詞 of の後ろなので必ず「動名詞 ~ing」！make it a rule to do（意識的なルール）との意味ニュアンス差もチェック。',
    patternLabel: '動名詞慣用構文',
  },
  18: {
    tip: 'both は「2つともセット」。AとBをがっちり両手で抱えて対等に並べる相関接続詞。',
    point: 'Both A and B が主語に来たら、たとえ単数名詞2つでも動詞は「必ず複数形」！否定の neither A nor B と対で覚える。',
    patternLabel: '相関・並列構文',
  },
  19: {
    tip: 'to不定詞は「これから（未来）」への矢印。だから「これから忘れずに〜する」という意味になる。',
    point: 'remember ~ing（過去に〜したことを覚えている）との使い分けが大学入試の超ド定番！',
    patternLabel: '不定詞・動名詞の識別',
  },
  20: {
    tip: 'A だけでなく B も、と後ろの B にフォーカスを当てて強調する定番の並列構文。',
    point: '主語になると動詞は近い「B」に一致。さらに Not only が文頭に出ると「Not only did he ...」と倒置する点も超頻出！',
    patternLabel: '相関・並列構文',
  },
  21: {
    tip: '独立不定詞の代表。「あなたに真実を言うため（に言うと）＝実を言うと」。本音を打ち明ける合図。',
    point: 'you は省略可能で「To tell the truth, ...」の形が非常に多い。tell の後ろに say や speak を使わない。',
    patternLabel: '独立不定詞構文',
  },
  22: {
    tip: 'help＝「避ける・我慢する」、but＝「〜以外」。「〜する以外は抑えようがない＝〜せずにはいられない」。',
    point: 'cannot help ~ing（動名詞）と cannot help but 原形（動詞の原形）で後ろの形が完全に変わる！but の後ろに to を入れないよう注意。',
    patternLabel: '慣用・必然構文',
  },
  23: {
    tip: 'no matter how ＋ 形容詞／副詞 ＋ S ＋ V の語順。「どんなに〜であろうと」と程度を丸ごと譲歩する。',
    point: 'how の直後に「形容詞・副詞」をセットで引き連れて前に出すのが語順問題の急所（× no matter how it may seem hard）。',
    patternLabel: '譲歩構文',
  },
  24: {
    tip: 'wish は実現できない・難しい願望。「〜ならいいのになあ」というため息混じりの仮定法トリガー。',
    point: '主節と同じ時点の願いなら「仮定法過去」、主節より前の後悔なら「仮定法過去完了（had + pp）」を使う。hope（直説法）と混同注意！',
    patternLabel: '仮定法（願望）',
  },
  25: {
    tip: '「X times（X倍）」＋「as ~ as ...（〜と同じくらい）」で、「〜のX倍…だ」と基準を倍掛けする。',
    point: '2倍は twice、半分は half、3倍以上は three times ~。倍率語は必ず最初の as の「直前」に置く！',
    patternLabel: '比較（倍数表現）',
  },
  26: {
    tip: '「〜すればするほど、ますます…」。前の変化に連動して後ろが比例して変化する天秤のイメージ。',
    point: 'the 比較級に引きずられて後ろの形容詞・副詞や目的語まで前に引っ張り出される語順（The more books you read, ...）を整序問題で狙われる。',
    patternLabel: '比較（比例相関）',
  },
  27: {
    tip: 'suppose（周囲が期待・想定する）の受動態。「周囲の想定上〜することになっている」。',
    point: '過去形（was supposed to do）は「〜するはずだったのに（実際はしなかった）」というニュアンスが出やすい。否定は「〜してはいけない」。',
    patternLabel: '義務・予定構文',
  },
  28: {
    tip: '不定詞の結果用法。前向きに頑張った「結果、ただ〜しただけに終わった（残念）」という落胆の流れ。',
    point: '動詞は miss / find / fail / learn などが来やすい。only と不定詞の順番が逆の「have only to do（〜しさえすればよい）」と混同注意！',
    patternLabel: '不定詞（結果用法）',
  },
  29: {
    tip: 'intended to ＋ have pp（完了不定詞）で「〜するつもりだったのに（実際はできなかった）」という過去の未実現を表す。',
    point: 'meant / hoped / expected / planned ＋ to have pp でも同じ「過去に叶わなかった意図」になる！',
    patternLabel: '完了不定詞（未実現）',
  },
  30: {
    tip: '独立不定詞の定番。「正直に言うならば」と話し手の態度を文頭に置いて文全体を修飾する。',
    point: 'to be frank (with you) や honestly speaking と同義。英作文やリスニングでも頻繁に使われる。',
    patternLabel: '独立不定詞構文',
  },
  31: {
    tip: 'over＝「上から覆う・テーブルや問題を挟んで向かい合う」。そこから「〜を食べながら」「〜をめぐって」。',
    point: 'over dinner / over a cup of coffee（食事・お茶をしながら）や discuss/argue over ~（〜をめぐって）の2本柱で押さえる。',
    patternLabel: '前置詞・重要表現',
  },
  32: {
    tip: '「この地球上で一体誰が〜？」という直訳から転じて、疑問詞の直後に置いて「一体全体」と強調する表現。',
    point: 'what / who / where / how などの疑問詞のすぐ後ろに置く（in the world / ever でも言い換え可）。',
    patternLabel: '疑問詞強調表現',
  },
  33: {
    tip: 'neither＝「どちらも〜ない」。not either が合体した相関接続詞で A も B も両方まとめて否定する。',
    point: '主語になる場合、動詞の単複・人称は「近い方の B」に一致する（例: Neither you nor I am wrong）！',
    patternLabel: '相関・否定構文',
  },
  34: {
    tip: 'lest＝「〜しないように、〜するといけないので」。ネガティブな目的を避ける改まった接続詞。',
    point: 'lest の後ろの節には「(should)＋動詞の原形」を使い、節の中に否定語 not を絶対に入れない！',
    patternLabel: '目的（否定）・仮定法現在',
  },
  35: {
    tip: '「一般の人が話すなら＝一般的に言って」。主節の主語と一致しなくても許される慣用の独立分詞構文。',
    point: 'strictly / roughly / frankly speaking も同じ型。speaking を spoken にしないよう注意。',
    patternLabel: '独立分詞構文',
  },
  36: {
    tip: '直訳「〜より少なくはない」→「なんと〜も！」。話し手の「予想以上に多い！」という驚きがこもる。',
    point: 'not less than ~（少なくとも〜＝客観的下限）と1語（no vs not）違いで真逆のニュアンスになる超頻出ひっかけ！',
    patternLabel: '比較（数量強調）',
  },
  37: {
    tip: '関係代名詞 what＋is worse で「さらに悪いことには」。文全体のマイナス情報を継ぎ足す挿入句。',
    point: '過去の流れの中でも what was worse（あるいは常に現在形 what is worse）を使うことがある。to make matters worse と同意。',
    patternLabel: '関係代名詞慣用表現',
  },
  38: {
    tip: '直訳「〜したいと思うかもしれない」→ 角を立てずに「〜するといいですよ」と優しく勧める英語らしい提案表現。',
    point: 'should や had better よりずっと柔らかく丁寧な忠告として会話問題・英作文で頻出。',
    patternLabel: '助動詞（提案・忠告）',
  },
  39: {
    tip: '主節の主語が I でも「天気が許せば」と分詞自身の主語 weather を前に置いた独立分詞構文。',
    point: 'permit（自動詞：許す）なので受動態 permitted ではなく能動の permitting を使う点に注意！',
    patternLabel: '独立分詞構文',
  },
  40: {
    tip: 'would often＋原形で「（思い返せば）よく〜したものだ」と過去の不規則・習慣的な行動を懐かしく語る表現。',
    point: 'used to do は「過去の状態（昔はそこに公園があった）」にも使えるが、would do は「動作の習慣」専用！',
    patternLabel: '助動詞（過去の習慣）',
  },
  41: {
    tip: '「何のために（目的）〜しているのか？」を問う表現で、Why の具体的な動機・用途を聞くイメージ。',
    point: 'for は文末に残すのが普通（What ... for?）。「何に似ているか」の What is S like? と型で整理。',
    patternLabel: '疑問詞＋前置詞構文',
  },
  42: {
    tip: '不定詞の副詞的用法「〜するために」の「目的」を明確に打ち出す表現（so as not to で「〜しないために」）。',
    point: '目的が明確になるため文中でも誤解されない。ただし通常、文頭には in order to ~ の方を用いることが多い。',
    patternLabel: '不定詞（目的強調）',
  },
  43: {
    tip: '動名詞（~ing）は「実際にやってみること」。つまり「試しに〜してみる」という実験のニュアンス。',
    point: 'try to do（〜しようと努力・挑戦する）との使い分けは入試で最優先の対比問題！',
    patternLabel: '不定詞・動名詞の識別',
  },
  44: {
    tip: '「〜した方がよい（しないとまずいことになる）」。かなり強めの忠告・警告を含む表現。',
    point: '否定の位置に要注意！× had not better / ○「had better not ＋ 原形」。短縮形は \'d better。',
    patternLabel: '助動詞（忠告・警告）',
  },
  45: {
    tip: '「of ＋ 抽象名詞 ＝ 形容詞」。be of use で be useful と全く同じ意味になる魔法の公式。',
    point: '強調するとき、形容詞なら very useful だが、名詞句なので「of great (much) use」と形容詞で飾るのが最大ポイント！',
    patternLabel: 'of ＋ 抽象名詞構文',
  },
  46: {
    tip: 'enable＝en（〜にする）＋ able（できる）。無生物主語（モノ・事）が「Oが〜できるようにする」の名構文。',
    point: '第5文型「enable O to do」で、後ろは原形不定詞ではなく必ず「to 不定詞」！',
    patternLabel: '第5文型・無生物主語',
  },
  47: {
    tip: 'never（決してない）＋ fail（し損ねる）。二重否定のように「絶対に〜し損ねない→必ず〜する」。',
    point: '命令文なら「Don\'t fail to do（必ず〜しなさい）」になる。fail to do（〜できない・しない）とセットで覚える。',
    patternLabel: '二重否定・必然表現',
  },
  48: {
    tip: '分詞構文の基本形 ~ing に対して、主節より「1つ前の過去」であることを示す完了分詞構文。',
    point: '否定語 not / never をつける場合は、必ず「Not having ＋ 過去分詞」と先頭に置く！',
    patternLabel: '完了分詞構文',
  },
  49: {
    tip: 'follow＝「続いて起こる・論理的に導かれる」。だから It follows that ~ で「当然〜ということになる」。',
    point: 'Just because A, it doesn\'t follow that B（AだからといってBとは限らない）というセット表現も長文・空所補充で超頻出！',
    patternLabel: '形式主語・論理帰結',
  },
  50: {
    tip: '疑問文や否定文で使う助動詞 do を肯定文・命令文の動詞の前に無理やり差し込んで「本当に・どうか〜」と強調！',
    point: 'do/does/did を入れたら、後ろの本動詞は必ず「原形」に戻る点と、be動詞命令文（Do be quiet!）にも使える点を押さえる。',
    patternLabel: '強調の do 構文',
  },
  51: {
    tip: 'watch は知覚動詞。「Oがまさに〜している最中（~ing）」をじっと観察するイメージ。',
    point: 'Oの後ろが「原形（一部始終）」「~ing（進行中）」「過去分詞（受動：される）」の3パターンを関係で見分ける！',
    patternLabel: '知覚動詞構文',
  },
  52: {
    tip: '「他のどの〜（単数）よりも〜だ」とグループ全体と比較して実質「一番（最上級）」を表す鉄板構文。',
    point: 'any other の後ろは原則「単数名詞」！また同じグループ内から比べるので必ず other を落とさないこと。',
    patternLabel: '比較（最上級相当）',
  },
  53: {
    tip: '比較文で前に出た名詞の繰り返しを避けるため、単数/不可算なら that、複数名詞なら those で受ける代名詞。',
    point: 'population（単数）→ that of Japan、climate（単数）→ that of ...、cars（複数）→ those of ... と単複の一致が毎回狙われる！',
    patternLabel: '指示代名詞（反復回避）',
  },
  54: {
    tip: 'コンマなしで「so that S can / will / may ~」。目的「Sが〜するために」を表す最も標準的な接続詞構文。',
    point: '主節が過去形なら従属節の助動詞も could / would / might に時制の一致をさせるのが原則！',
    patternLabel: '目的・接続詞構文',
  },
  55: {
    tip: '直訳「もう〜してよい時間だ（実際はまだしていない）」→「そろそろ〜する頃だ・すべきだ」。',
    point: '現実とは違うため、後ろの that 節の動詞には「仮定法過去（過去形）」を使うのが入試最大のひっかけ！（should＋原形も可）',
    patternLabel: '仮定法過去（慣用）',
  },
  56: {
    tip: 'by ＝「〜の期限までに（完了のデッドライン）」。その時点より前ならいつでもOKという締め切りを表す。',
    point: 'until / till（その時点まで状態がずっと継続する）との使い分けが全試験で最頻出！',
    patternLabel: '前置詞（期限・完了）',
  },
  57: {
    tip: 'yet＝「まだ（残っている）」。「これから〜する状態を手元に持っている＝まだ〜していない」。',
    point: '肯定形の語順なのに「否定」の意味になる点が盲点！書き換えは haven\'t ＋ 過去分詞 ＋ yet。',
    patternLabel: '完了・未達成構文',
  },
  58: {
    tip: 'beyond（範囲を超えて）＋ description（言葉の描写）。言葉を追い越してしまうくらい美しい・壮絶だ。',
    point: '無冠詞の抽象名詞を後ろに置く（× beyond a description）。beyond words / indescribable と同意。',
    patternLabel: '前置詞＋抽象名詞',
  },
  59: {
    tip: '「人ができるのと同程度に〜」＝「できるだけ〜」。between の1つ目の as の後ろには形容詞・副詞の原級を挟む。',
    point: '主節が過去形（came / tried）なら、後ろも「one could」に時制を揃える！短くすると as ~ as possible。',
    patternLabel: '比較（原級慣用）',
  },
  60: {
    tip: 'never（決してない）＋ without ~ing（〜なしには）。二重否定で「〜すれば必ず…する」を表す。',
    point: 'whenever S V / every time S V への肯定文書き換えが定番！without の後ろなので動名詞 ~ing（または名詞）。',
    patternLabel: '二重否定・条件連動',
  },
  61: {
    tip: 'must（99%の確信）＋ have 過去分詞（過去を表す）。「（昔）〜したに違いない」という強い推量。',
    point: '否定推量は mustn\'t have pp ではなく「cannot have 過去分詞（〜したはずがない）」に切り替わる点が大重要！',
    patternLabel: '助動詞＋完了形（過去推量）',
  },
  62: {
    tip: 'every time は名詞のカタマリがそのまま「〜するたびに（whenever）」という接続詞の働きをする便利表現。',
    point: 'when や that を後ろにつけない（× every time when ...）！文法的には each time も全く同じ。',
    patternLabel: '名詞の接続詞的用法',
  },
  63: {
    tip: 'so と同じ「大変〜なので…」構文だが、such は形容詞的働きなので後ろに「名詞のカタマリ」を従える。',
    point: '語順のワナ！「such a(an) ＋ 形容詞 ＋ 名詞」 vs 「so ＋ 形容詞 ＋ a(an) ＋ 名詞」の語順差は毎回出題される！',
    patternLabel: '結果・程度構文',
  },
  64: {
    tip: 'not ＋ necessarily（必然的に）。「必ずしも〜であるとは限らない」という論理・論説文の最頻出部分否定。',
    point: '文中の位置は通常 be動詞の後ろ・一般動詞の前。「決して〜ない（never）」と誤訳させない問題が定番。',
    patternLabel: '部分否定構文',
  },
  65: {
    tip: 'matter（動詞：重要である、問題になる）。形式主語 It を立てて「〜かどうかは関係ない・どうでもよい」。',
    point: '後ろは whether ~ or ...（または wh- 疑問詞節）が定番。「No matter whether ~」とは区別して、主節動詞として使う。',
    patternLabel: '形式主語構文',
  },
  66: {
    tip: 'fail to do ＝「（試みた・期待されたのに）〜できない、〜しない」。単に「失敗する」と訳すと硬すぎることがある。',
    point: '否定の副詞を使わずとも実質的な否定になる点と、fail in ~ing（〜に失敗する）との前置詞・不定詞差に注意。',
    patternLabel: '準否定・不定詞構文',
  },
  67: {
    tip: '直訳「それは言うことなしに行く（通る）」→「〜は言うまでもない（もちろんだ）」。',
    point: '語順そのままで完成問題が出やすい（without saying のあと that 節、または needless to say で単文短縮）。',
    patternLabel: '形式主語慣用構文',
  },
  68: {
    tip: 'help＝「避ける・我慢する」＋ ~ing（すること）。「〜することを我慢できない→思わず〜してしまう」。',
    point: 'cannot help but 原形 / cannot but 原形 と3兄弟で「原形 vs 動名詞」の区別が毎回試される！',
    patternLabel: '動名詞慣用構文',
  },
  69: {
    tip: '知覚動詞 see。「Oが〜している最中（~ing）」の躍動感ある一場面を目撃する構文。',
    point: '受動態に書き換えると「O was seen ~ing」になり、原形の場合は「seen to do」と to が復活するルールも大切！',
    patternLabel: '知覚動詞構文',
  },
  70: {
    tip: '動名詞（~ing）は「もう起きた過去」。「（過去に）〜してしまったことを後悔する」。',
    point: 'regret to do（これから残念ながら〜する：訃報や謝罪）との意味の違いは最頻出！',
    patternLabel: '不定詞・動名詞の識別',
  },
  71: {
    tip: '「理由は〜という『こと』だ」なので、イコールでつなぐ接続詞は that を使う（The reason why ... is that ~）。',
    point: '日本語の「理由は〜だからだ」につられて「is because ~」にすると「理由重複」で文法問題の誤文になる（会話では使われることも）。',
    patternLabel: '理由表現の構文',
  },
  72: {
    tip: 'the same A as B で「Bと同じようなA（同種類）」。that と違って「別の個体だが同種」も表せる。',
    point: 'the same A that B（まさにその同一物）と、the same ... as ~ のペアで「as」を選ぶのが定番問題！',
    patternLabel: '擬似関係代名詞・比較',
  },
  73: {
    tip: 'provide（提供する・前提条件を用意する）から分詞が接続詞化。「もし〜ならば・〜という条件で」。',
    point: 'providing (that) も同義。条件の副詞節なので、未来の事柄でも節内は「現在形」を使う！',
    patternLabel: '分詞由来接続詞（条件）',
  },
  74: {
    tip: '「〜する時までには」。後ろに S＋V の節をそのまま従えて「完了の期限」を表す接続詞フレーズ。',
    point: '未来の予定（彼が来るまでには）であっても、時を表す副詞節の中なので「comes（現在形）」にするのが超重要！',
    patternLabel: '時を表す接続詞句',
  },
  75: {
    tip: 'not A but B ＝「AではなくB」。Aをバッサリ否定してBを際立たせる明確な対比構造。',
    point: 'AとBは文法的に対等な形（名詞と名詞、前置詞句と前置詞句など）を並べるのが鉄則！主語の時は B に動詞を合わせる。',
    patternLabel: '相関・対比構文',
  },
  76: {
    tip: 'at all＝「少しでも・いやしくも」。肯定条件節の中で使って「もしほんの少しでも〜するなら（しっかりやれ）」と強める。',
    point: '疑問・否定の「少しも〜ない」だけでなく、if 節では「かりにも〜するなら」という意味になる！',
    patternLabel: '条件強調表現',
  },
  77: {
    tip: '直訳「〜だからといって少しもより少なく（愛・魅力が）ない」→「〜にもかかわらず、それでもやはり…」。',
    point: 'none the less (less が代表) ＋ for ~ / because ~ の形。逆接表現として長文で「にもかかわらず」と即訳できるようになるのが鍵。',
    patternLabel: '比較由来・逆接構文',
  },
  78: {
    tip: 'insist（〜であるべきだと強く主張する）の that 節。要求の内容を表す時は仮定法現在（動詞の原形）を取る。',
    point: '「事実だと言い張る」時は普通の時制（直説法）、「〜すべきだと主張する」時は「(should)＋原形」の識別が大学入試の超定番！',
    patternLabel: '仮定法現在・主張動詞',
  },
  79: {
    tip: '先行詞（場所を表す名詞）の後ろに置き、コンマなしで「〜するところの（場所）」と限定する関係副詞。',
    point: '関係代名詞 which との違い！where の後ろは「主語・目的語が揃った完全な文」、which の後ろは「不完全な文」で一発判定！',
    patternLabel: '関係副詞（制限用法）',
  },
  80: {
    tip: 'even if ＝「たとえ〜（という仮定）であっても」。even though ＝「たとえ〜（という事実）だとしても」。',
    point: '未来の仮定（明日雨が降ったら）を述べるとき、even if 節の中は「未来でも現在形」を使う！',
    patternLabel: '譲歩・接続詞構文',
  },
  81: {
    tip: '使役動詞 have。「お金を払ってプロに頼む」「立場上当然やってもらう」ような『Oに〜してもらう』の感覚。',
    point: 'have O 原形（能動）と have O 過去分詞（自分のモノを〜される／してもらう）の使い分けは毎回問われる！',
    patternLabel: '使役動詞構文',
  },
  82: {
    tip: 'A か B のどちらか2択。or の前に either を置くことで「ここから2択が始まるぞ」と読み手に予告する。',
    point: '主語になると、動詞は「B（後ろの名詞）」に単複を合わせる！否定は neither A nor B。',
    patternLabel: '相関・選択構文',
  },
  83: {
    tip: 'be動詞＋to不定詞の硬い助動詞的表現。文脈に応じて「予定・義務・運命・可能・意図」の5役をこなす。',
    point: 'We are to meet at five.（予定）、You are to obey.（義務）など、主語と意味からどの助動詞（should / will / can）相当か見抜く！',
    patternLabel: 'be ＋ to 不定詞構文',
  },
  84: {
    tip: 'frank ＝「率直な、隠さず言う」。ちょっと言いにくい厳しい本音を言う前に置く独立不定詞フレーズ。',
    point: 'to be frank (with you) のほか frankly speaking でも言い換え可能。to tell the truth とセットで押さえる。',
    patternLabel: '独立不定詞構文',
  },
  85: {
    tip: 'there is no ＋ 動名詞 ＝「〜する手立てがない＝〜することはできない」。特に telling / knowing / accounting と相性抜群。',
    point: '意味は「It is impossible to do」だが、こちらの形は後ろが必ず「~ing（動名詞）」になる点に要注意！',
    patternLabel: '動名詞慣用構文',
  },
  86: {
    tip: 'on（接触：動作の終了と次がピタッと接する）＋ ~ing。瞬間的に「〜するとすぐに」を表す。',
    point: 'as soon as ~ の1〜2語短縮！名詞（upon his arrival）を置く形（No.156）もまったく同じ仕組み。',
    patternLabel: '前置詞＋動名詞（時）',
  },
  87: {
    tip: 'get＝「努力や説得の末に手に入れる・状況を作る」。少し働きかけて「Oに〜してもらう／させる」。',
    point: '使役の have / make / let は後ろが「原形」だが、「get」だけは必ず「to不定詞（get O to do）」を取る点が最大のテスト狙い目！',
    patternLabel: '準使役動詞構文',
  },
  88: {
    tip: 'occur ＝「（考え・アイデアが）ポンと頭の中に湧き起こる」。主語が人でなく It になる無生物・形式主語構文。',
    point: 'occur の前置詞は必ず「to 人」！It occurred to me that ~ の語順と occurred の r 重ねスペルも注意。',
    patternLabel: '形式主語・発想構文',
  },
  89: {
    tip: 'roughly＝「ざっくり・おおよそ」。厳密ではないが概算や大枠を提示するときの独立分詞構文。',
    point: 'strictly speaking（厳密に言うと）とちょうど正反対のペアでセット暗記がおすすめ！',
    patternLabel: '独立分詞構文',
  },
  90: {
    tip: '直前に出たキーワードを拾って「〜と言えば、」と話題をスライドさせる会話・エッセイの独立分詞構文。',
    point: '× speaking about ~ / ○「speaking of ~」または「talking of ~」！前置詞 of をうっかり about にしない！',
    patternLabel: '独立分詞構文（話題転換）',
  },
  91: {
    tip: 'in the least ＝「最小限の度合いにおいてすら（ない）」。not ~ at all よりさらに改まった完全否定強調。',
    point: '必ず否定文（not）と一緒に使い、通常文末に置く（×肯定文で「少なくとも」の意味には使わない）。',
    patternLabel: '完全否定強調表現',
  },
  92: {
    tip: 'the first time ＋ S ＋ V は「初めて〜した時」を表す名詞句の接続詞化。前に when や for を置かない。',
    point: '「the first time that I saw you」ではなく、そのまま節をつなぐ「the first time I saw you」で接続詞として動く点を知っておく！',
    patternLabel: '名詞の接続詞的用法',
  },
  93: {
    tip: '「過去にする義務があった（should）のにしなかった」→ 過去に対する後悔や相手への非難を表す。',
    point: 'ought to have ＋ 過去分詞 と同義！否定「shouldn\'t have pp（〜すべきじゃなかったのにやってしまった）」も重要。',
    patternLabel: '助動詞＋完了形（後悔）',
  },
  94: {
    tip: '「（雨などが降る）ケースの中に備えて」＝「〜するといけないから、〜の場合に備えて」。',
    point: '基本は未来の出来事でも「in case it rains」と現在形にする（should を入れることも）。in case of ＋ 名詞 と区別！',
    patternLabel: '条件・備えの接続詞',
  },
  95: {
    tip: 'fact / news / rumor / hope / idea などの抽象名詞の中身を「〜という（内容）」と後ろから完全文で説明する同格の that。',
    point: '関係代名詞 that との決定的違い：同格 that の後ろは「主語・目的語が一切欠けていない完全な文」で、which に書き換え不可！',
    patternLabel: '同格の that 構文',
  },
  96: {
    tip: '「（仮主語 It）〜をやってみても無駄（no use / no good）だ」。諦め・忠告を伝える超定番動名詞構文。',
    point: '後ろは「to do」より圧倒的に「動名詞（~ing）」を使うのが鉄則（It is of no use to do との混同注意）。',
    patternLabel: '形式主語・動名詞構文',
  },
  97: {
    tip: '無意志動詞（grow up / awake / live）＋ to不定詞で「成長して（その結果）〜になる」という時間の推移・結果。',
    point: '「〜になるために成長した」という目的で訳さないように！不定詞の結果用法3パターン（grow up / awake / live to be）の1つ。',
    patternLabel: '不定詞（結果用法）',
  },
  98: {
    tip: 'ought to は「当然〜すべき / 当然〜のはず」。完了形がつくことで「（過去に）〜すべきだったのに / 〜したはずだ（が違った）」。',
    point: '否定は ought not to have pp の位置に not が入る。should have pp とほぼ同じ枠組みで頻出！',
    patternLabel: '助動詞＋完了形',
  },
  99: {
    tip: '「〜したまさにその瞬間（the moment）」が接続詞となり、「〜するとすぐに」を表すスピード表現。',
    point: '前置詞 at も接続詞 when も不要で「The moment S V, ...」と即つなぐ！as soon as の1ランク上の言い換え。',
    patternLabel: '名詞の接続詞的用法',
  },
  100: {
    tip: '「Sはどんなもの（に似ているか）？」＝ Sの性質・人柄・特徴・体験の内容を尋ねる定番疑問文。',
    point: 'How is S?（体調・調子はどう？）と違い、What is S like?（どんな人？／どんな感じ？）には「like」が必須！',
    patternLabel: '疑問文・性質質問構文',
  },
  101: {
    tip: '「AはB以上に〜でない＝Bが〜でないのと同様、Aも〜でない（否定のクジラ構文）」。常識レベルのBを引き合いに出す。',
    point: 'Bが明らかに当てはまらない（馬は魚ではない）ことから、「Aも同様にあり得ない（クジラも魚ではない）」と比喩的に否定する！',
    patternLabel: '比較（クジラ構文・否定）',
  },
  102: {
    tip: '「Aと同じくらい〜なものは何一つない」＝ 結局「Aが一番〜だ（最上級）」。否定＋原級比較による強調。',
    point: 'as の前は否定文なので「so ~ as」も使える。後半の A は「最も〜なもの」になる。',
    patternLabel: '比較（最上級相当）',
  },
  103: {
    tip: '「〜することに対して君はどう言う？」→「〜するのはどう？（提案・お誘い）」。相手を立てた柔らかい誘い方。',
    point: 'say to の「to」は前置詞！だから後ろは原形ではなく「必ず ~ing（動名詞）または名詞」にするのが絶対狙われる！',
    patternLabel: '提案・前置詞 to ＋動名詞',
  },
  104: {
    tip: '無生物主語（原因）が「Oに〜させる／〜を引き起こす」。少し好ましくない事態や客観的な因果で多用される。',
    point: 'enable O to do と同じく「cause O to do」と後ろに必ず「to 不定詞」を取る第5文型動詞！',
    patternLabel: '第5文型・無生物主語',
  },
  105: {
    tip: 'far＝距離・範囲の到達点。「視界が届く範囲まで」「私の知る限りでは」と限界線を引くイメージ。',
    point: '期間・条件を表す「as long as（〜する限りずっと／もし〜なら）」との混同が全受験生を悩ませる最大トラップ！far＝範囲、long＝時間・条件。',
    patternLabel: '接続詞・程度制限',
  },
  106: {
    tip: '直訳「〜する前に長くはないだろう」→ 時間の引き算で「まもなく（すぐに）〜するだろう」。',
    point: '時制の一致に超注意！主節は未来（will / won\'t be）でも、before の中は時を表す副詞節なので「現在形（you hear）」！',
    patternLabel: '時制・否定＋before 構文',
  },
  107: {
    tip: 'possible を後ろに置いた「可能な限り〜」。前の as ~ as one can をギュッと2語で短縮した超実用的フレーズ。',
    point: '「many books」のように名詞を巻き込むときは「as ＋ 形容詞＋名詞 ＋ as possible」の語順を守る！',
    patternLabel: '比較（原級慣用）',
  },
  108: {
    tip: 'it（仮目的語）＝ to do を指し、rule（自分ルール）を作る＝「日課として〜することにしている」。',
    point: '5文型「make it a rule to do」の語順を崩さず覚える！habit（自然についた癖）に対し rule は意識的なマイルール。',
    patternLabel: '仮目的語 it 構文',
  },
  109: {
    tip: 'grant（当然のものと認める・与える）＋ it（仮目的語）＋ for granted。「〜を当然のこととして受け取る」。',
    point: '仮目的語 it と前置詞句 for granted の組み合わせが固定！後ろの that 節の前に置いた「it」を絶対に落とさない。',
    patternLabel: '仮目的語 it 構文',
  },
  110: {
    tip: '「〜したいような気持ち（気分）がする」。feel ＋ like（前置詞：〜のように）＋ 動名詞。',
    point: '後ろは必ず「~ing（動名詞）または名詞」！would like to do（不定詞）との形の混同がひっかけポイント。',
    patternLabel: '動名詞慣用構文',
  },
  111: {
    tip: '「話が〜の分野（テーマ）に来ると＝〜のことになると」。特定の話題・能力をピンポイントで取り上げる定番句。',
    point: 'この to も前置詞！「when it comes to ＋ 名詞 / 動名詞 (~ing)」であり、原形を置いたら即アウトの鉄板入試問題！',
    patternLabel: '前置詞 to ＋動名詞',
  },
  112: {
    tip: '「たとえ何が〜しようと（no matter ＝ 問題にならない）」で、譲歩の副詞節を作る。',
    point: 'whatever ~ の「譲歩（副詞節）」とまったく同じ。ただし名詞節「〜するものは何でも」には絶対使えない点に注意！',
    patternLabel: '譲歩構文',
  },
  113: {
    tip: '時間・労力がかかる時の鉄板構文「It takes 人 時間 to do」または「It takes 時間 for 人 to do」。',
    point: 'cost（お金）は「for 人」を通常とらないのに対し、take（時間）は時間が先に来た時「for 人」で意味上の主語を補う点が見分け方！',
    patternLabel: '形式主語・時間表現',
  },
  114: {
    tip: '場所を表す先行詞のあとにコンマを打って「そしてそこで〜」と情報を付け足す関係副詞の非制限用法。',
    point: '制限用法（No.79）と違いコンマが必須。「and there」に書き換えられ、that にすることは絶対できない！',
    patternLabel: '関係副詞（非制限用法）',
  },
  115: {
    tip: '「他のどんな人（もの）と同じくらい〜」＝「誰にも劣らず〜だ」。否定語なしで最上級クラスの褒め言葉を作る。',
    point: 'any の後ろに other や名詞をつけない「as ~ as any」というそのままの形が慣用として確立している！',
    patternLabel: '比較（最上級相当）',
  },
  116: {
    tip: '「〜という意味・観点から言うと」。評価や論拠の限定された切り口を示す、大学入試の読解・英作文で超頻出の表現。',
    point: 'sense の後ろの that は後ろが完全な文になる「同格の that」（in that ~ と意味が近く書き換えしやすい）。',
    patternLabel: '同格 that・視点表現',
  },
  117: {
    tip: '「〜するほど遠くまで行く」→「〜までしでかす／〜しさえする」。普通ならあり得ない極端な行為まで踏み込む強調。',
    point: '「far as to 原形」まで含めて一連で覚える。go to the extent of ~ing に書き換え可能。',
    patternLabel: '程度・強調不定詞',
  },
  118: {
    tip: '直訳「AというほどBだとは言わないが＝AというよりはむしろBだ」。Aを丸ごと否定するより「B寄りの評価」を下す比較。',
    point: '「B rather than A」とA・Bの順序が逆転する！また「more B than A」も同じ意味で書き換えの超定番。',
    patternLabel: '比較（対比・選択）',
  },
  119: {
    tip: '「まるで〜かのように」。実際にはそうではない比喩なので、後ろに「仮定法過去／過去完了」が来るのが基本。',
    point: '主節が過去形でも、as if 節の動作が主節と「同時」なら仮定法過去（were / 過去形）、「より前」なら過去完了（had pp）！',
    patternLabel: '仮定法・比喩接続詞',
  },
  120: {
    tip: 'verge（崖っぷち・瀬戸際）／ point（まさにその一点）の上にいる ＝「今にも〜しそうである」。',
    point: '前置詞 of の後ろは必ず「~ing（動名詞）または名詞」！be about to do（原形）への書き換えとセットで出題される。',
    patternLabel: '直前・切迫表現',
  },
  121: {
    tip: 'may（してもよい）＋ as well（同じくらい良く）＝「（悪くないから）〜する方がよい（してもよかろう）」。',
    point: 'may well do（〜するのも当然だ）に as が1語加わるだけで意味が完全に「提案」に変わる超頻出トラップ！',
    patternLabel: '助動詞慣用（提案）',
  },
  122: {
    tip: '「It is said that S V（過去）」を S を主語に立てて単文化した構文。過去の内容なので「to have ＋ 過去分詞」にする！',
    point: '現在のことなら「is said to 原形」、主節より前の過去のことなら「is said to have ＋ 過去分詞」と完了不定詞を使い分ける。',
    patternLabel: '完了不定詞・受動構文',
  },
  123: {
    tip: 'should＝「万が一〜なんてことになったら」。起きる確率は低いけれどゼロではない未来への仮定（仮定法未来）。',
    point: 'もし仮に実現したら…と想定できるので、主節には would / will のほかに「命令文（電話してね 等）」も置ける点が特徴！',
    patternLabel: '仮定法（未来・万一）',
  },
  124: {
    tip: 'view（視野・見通し）の先に目標を見据えて＝「〜する目的で、〜するために」。少し硬めで洗練された目的表現。',
    point: '最後の「to」は不定詞ではなく前置詞！後ろには必ず「~ing（動名詞）または名詞」を置くのが試験で99％狙われる点！',
    patternLabel: '目的（前置詞 to ＋動名詞）',
  },
  125: {
    tip: 'those ＋ who ~ ＝「〜する人々（不特定多数の人々）」。people who ~ より少し格調高い書き言葉の定番。',
    point: 'those なので動詞は必ず「複数形」！単数（〜する人）の場合は those ではなく anyone who / the one who を使う。',
    patternLabel: '指示代名詞＋関係詞',
  },
  126: {
    tip: '「not（打ち消し）＋ less than（〜より少なく）」＝ 少なくとも〜（下限：最低これだけはある）。',
    point: 'no less than ~（なんと〜も！＝驚き）とは正反対！not＝客観的な下限（at least）と区別すれば迷わない。',
    patternLabel: '比較（数量の下限）',
  },
  127: {
    tip: '特定の話者をぼかして「世間では〜と言われている」と客観性・噂を伝える形式主語 It の受動態構文。',
    point: 'S is said to do / to have pp への書き換えや、It is believed / reported / thought that ~ への応用も同じルール。',
    patternLabel: '形式主語・受動態構文',
  },
  128: {
    tip: '「今はもう〜なので（現状の変化を受けて）、〜であるからには」。状況が整ったので次のアクションへ移るときに多用。',
    point: 'that は省略可能。単なる過去原因の because と違い、「今やこうなった以上は」という現在〜未来の決断・結論につながる！',
    patternLabel: '理由・接続詞構文',
  },
  129: {
    tip: 'look ＋ 人 ＋ in ＋ the 体の部分。「（人の）目／顔をまっすぐ見る」。体の一部に前置詞 in と定冠詞 the を置く構文。',
    point: '英語では身体の一部を指すとき my / his のような所有格ではなく、前置詞＋「the」を使う（hold A by the arm 等と同じ原則）！',
    patternLabel: '動詞＋人＋前置詞＋the 部位',
  },
  130: {
    tip: 'the time ＋ when 節で「〜する時・時代」。文が長いときに先行詞と関係副詞節を離して balance を取ることもある。',
    point: '例のように「The time will come when ...」と主語と関係副詞節が離れて置かれる倒置的語順も長文では普通に登場する！',
    patternLabel: '関係副詞（分離修飾）',
  },
  131: {
    tip: '「Bが〜であるのと全く劣らずAも〜である（肯定のクジラ構文）」。A・Bどちらも立派にそうであるという同等強調。',
    point: '否定型「not any more ... than」と真逆で、こちらは「どちらも肯定」！クジラも馬もどちらも哺乳類だ、の文でセット記憶。',
    patternLabel: '比較（クジラ構文・肯定）',
  },
  132: {
    tip: 'to不定詞は「これから」。「これからお伝えせねばならず心苦しい（＝残念ながら〜する）」と手紙やアナウンスで頻出。',
    point: 'tell / say / inform が後に来るパターンが9割！regret ~ing（過去を後悔）との区別はテスト必出。',
    patternLabel: '不定詞・動名詞の識別',
  },
  133: {
    tip: 'need not ＋ have pp。「〜する必要はなかったのに（実際はもうやってしまった）」という無駄足・過剰対応の表現。',
    point: 'didn\'t need to do（必要なかったのでしなかった）との意味の違いを問うのが入試の最難関トラップの1つ！',
    patternLabel: '助動詞＋完了形',
  },
  134: {
    tip: '強調構文「It is A that ~」の A が疑問詞 Who/What に変わり、疑問文として先頭へ飛び出した形。',
    point: '「Who is it that ...?」は間接疑問ではなく強調構文（直訳：〜したのは一体誰なのか）。語順を「Who it is that」と間違えない！',
    patternLabel: '疑問詞の強調構文',
  },
  135: {
    tip: '使役動詞 let ＝「Oが望むことを許して〜させてあげる」。相手の希望を尊重して制限を外すイメージ。',
    point: '後ろは原形不定詞！なお受け身（Oが〜されるのを許す）にしたいときは let 自身は受動態にせず「let O be ＋ 過去分詞」を使う。',
    patternLabel: '使役動詞構文',
  },
  136: {
    tip: '直訳「数字と同じほど頻繁に／多く」＝「（数字）も！」。数の多さ・頻度の高さに対する驚きの強調。',
    point: 'as many as / as much as / as often as の形で数字を強調する。数えられる名詞には many、量には much！',
    patternLabel: '比較（数値強調）',
  },
  137: {
    tip: '3つ以上（または不特定多数）の中から「1つは〜、また別の1つは〜」と順に例を挙げる表現。',
    point: '対象が全部で「2つだけ」のときは another ではなく「the other（残りの1つ）」になる点（No.173）との使い分けが超重要！',
    patternLabel: '不定代名詞対比構文',
  },
  138: {
    tip: '「どんなに〜であっても『すぎる（やり過ぎ）』ということはない」＝「いくら〜してもしすぎることはない」。',
    point: '肯定的な「どれほど〜してもし尽くせない」を逆説的に表すため、not や never を絶対に落とさない！',
    patternLabel: '助動詞＋否定慣用構文',
  },
  139: {
    tip: '独立不定詞の代表。「まず第一に／手始めに」。話や主張の1番目のポイントを立ち上げるサイン。',
    point: 'first of all と同義で、to start with とも言える。似た不定詞句に to conclude / to sum up 等もある。',
    patternLabel: '独立不定詞構文',
  },
  140: {
    tip: '無生物が主語に立つとき、need / want / require ＋ ~ing で「〜される必要がある」という『受動の意味』を能動形で表す！',
    point: '書き換えが超頻出！「needs washing ＝ needs to be washed（to不定詞なら必ず受動態）」に直す問題が毎回出る。',
    patternLabel: '動名詞（受動の意味）',
  },
  141: {
    tip: '直訳「Aするより早くなくBした」→「AするとすぐBした」。時間差ゼロの瞬時の連続動作を描く文語構文。',
    point: '①前半は過去完了形 ②接続詞は必ず「than」（whenは不可） ③No sooner が文頭なら「had S ＋ pp」と倒置する3点セットが急所！',
    patternLabel: '倒置・即時完了構文',
  },
  142: {
    tip: '「What will happen if ~?」から will happen をバッサリ省いた口語・会話の鉄板。「もし〜したらどうなる（どうしよう）？」。',
    point: '実現性のある未来を想像するなら直説法（現在形）、あり得ない仮定を想像するなら仮定法過去も使える！',
    patternLabel: '疑問・省略構文',
  },
  143: {
    tip: '「the ＋ 形容詞（単数形）」で、その性質を持つ「〜な人々全体」を表す集合名詞のマジック。',
    point: '語尾に s がついていなくても「必ず複数扱い（動詞も are / were / have）」になる！例外的に「抽象概念（単数）」になるケースも少しある。',
    patternLabel: '冠詞＋形容詞（総称）',
  },
  144: {
    tip: '「〜という『点』において、〜という点から見て」。論説文で理由や分析の根拠をピンポイントに絞る超重要接続詞。',
    point: '前置詞＋that 節は本来NGだが、in that / except that は例外的に「接続詞」として that 節を直接取れる重要語！',
    patternLabel: '接続詞（理由・観点限定）',
  },
  145: {
    tip: '「all（すべて）」を not で打ち消す＝「全員が全員〜というわけではない（例外もある）」。部分否定の代表。',
    point: '全員が〜ない（全否定）と言いたい時は「None of the ...」や「No applicant ...」を使う！not all は必ず部分否定。',
    patternLabel: '部分否定構文',
  },
  146: {
    tip: '「疑問詞＋to不定詞」の発展で「〜すべきかどうか」。選択肢がある迷い・判断を表す名詞句。',
    point: 'if to do という言い方は絶対に存在しない！必ず「whether to do」を使う（or not を末尾に足せる点も確認）。',
    patternLabel: 'whether ＋ to 不定詞',
  },
  147: {
    tip: 'happen to do ＝「たまたま（偶然）〜する」。「起こる」ではなく不定詞とセットで偶然性を表す重要表現。',
    point: 'It happens that S V への書き換えも同義。丁寧な疑問（Do you happen to know ...? ＝ もしやご存知ですか？）にも使われる。',
    patternLabel: '不定詞慣用構文',
  },
  148: {
    tip: 'It is A that ~ の強調構文に not until ~（〜までない）が挟まった形。「〜して初めて…する（するまで…しなかった）」。',
    point: '「〜するまで…しなかった」と直訳せず、前から「〜して初めて…」と訳すのが読解・和訳の黄金テクニック！',
    patternLabel: '強調構文（not until）',
  },
  149: {
    tip: '動詞 live の意味をそのまま名詞化した同族目的語 a ... life を取り、間の形容詞で「どんな人生か」を描写する。',
    point: '形容詞（comfortable / happy 等）なしで単に live a life とは言わない！＝ live comfortably（副詞）の言い換えになる。',
    patternLabel: '同族目的語構文',
  },
  150: {
    tip: 'seldom / rarely（めったにない）の後ろに挿入して「たとえあるとしても（〜ない）」と控えめな逃げ道を作る表現。',
    point: '頻度・回数の「if ever」 vs 数・量の「if any」（little/few の後ろ）と対にして覚えると混同しない！',
    patternLabel: '挿入句（準否定補強）',
  },
  151: {
    tip: '「AとBの比は、CとDの比と同じ」。数学の比 A:B = C:D をそのまま言葉にした入試最難関クラスの類比構文。',
    point: 'AとB、CとDのペアがどの順序で対になっているか（精神 vs 身体、読書 vs 食物）を見失わずに訳す練習が不可欠！',
    patternLabel: '類比・比較構文',
  },
  152: {
    tip: '後ろに仮定法（couldn\'t / wouldn\'t）が来たら「もし〜がなかったら」。直説法なら「〜を除いて」。文脈で即切り替える2役。',
    point: '仮定法では「without ~」「Were it not for ~」と4パターン相互に書き換えできるようにする！',
    patternLabel: '仮定法（前置詞代用）',
  },
  153: {
    tip: '否定文で「〜もまた（〜ない）」を添える副詞。肯定文の too の代わりに、文末にコンマ付きで置くのがルール。',
    point: '肯定の too を否定文に絶対に入れない！文頭・短応答で言う時は「Neither / Nor ＋ V ＋ S」もセット。',
    patternLabel: '否定の一致表現',
  },
  154: {
    tip: '「where ＋ to do ＝ どこで（どこへ）〜すべきか」。where S should do のリズムを短縮した疑問詞＋不定詞。',
    point: 'where が副詞なので後ろの不定詞に余分な前置詞（× where to work at）はつけない！',
    patternLabel: '疑問詞＋to 不定詞',
  },
  155: {
    tip: 'sit / stand / lie（座る・立つ・横たわる）などの自動詞の後ろに過去分詞を置いて「〜されながら（状態で）…する」と補語のように添える。',
    point: '主語 S と 過去分詞 の間に「Sが〜される（受け身）」の関係が成り立つので、現在分詞(~ing)か過去分詞(pp)かを見分ける！',
    patternLabel: '疑似補語（分詞）構文',
  },
  156: {
    tip: 'on / upon（接触・即時）＋ 行為を表す名詞（request / arrival / hearing 等）で「〜するとすぐ」。',
    point: '動名詞 ~ing と同じ仕組みで、名詞を置くだけで「as soon as 節」と同じ内容を一瞬で表現できるビジネス・長文定番。',
    patternLabel: '前置詞＋名詞（即時）',
  },
  157: {
    tip: 'will be ~ing（未来進行形）。未来のある時点でまさに動いている動作、または「角の立たない自然な予定」を表す。',
    point: '「（単なる成り行きとして）明日〜しているでしょう」という押し付けがましさのない丁寧な未来表現としてもよく使われる！',
    patternLabel: '時制（未来進行形）',
  },
  158: {
    tip: 'hardly / scarcely（ほとんど〜ない間に）＋ when / before 〜＝「〜するとすぐに…」。no sooner ~ than の兄弟構文。',
    point: '最大トラップは接続詞！no sooner は「than」、hardly / scarcely は「when または before」とセットを絶対に混ぜない！',
    patternLabel: '倒置・即時完了構文',
  },
  159: {
    tip: 'long＝時間・条件の「長さ・条件」。「〜する間はずっと（期間）」「〜しさえすれば（条件）」を表す。',
    point: 'as far as ~（範囲・知識の限界：私の知る限り）との混同に注意！「条件・期間なら long」と軸で覚える。',
    patternLabel: '接続詞（期間・条件）',
  },
  160: {
    tip: '本来は「busy (in) ~ing」から前置詞 in が脱落して定着した形。名詞を続けるときは前置詞「with」が復活する！',
    point: '動詞なら「busy ~ing（to do ではない）」、名詞なら「busy with 名詞」と後ろの品詞によってスイッチを切り替える！',
    patternLabel: '動名詞慣用構文',
  },
  161: {
    tip: '「もし〜でさえあればなあ！」と強く後悔・羨望する感嘆の仮定法（I wish ~ の感情をさらに倍増させた形）。',
    point: '後ろは仮定法過去（現在への悔み）か仮定法過去完了（過去への悔み）が必ず続く！only の位置（If のすぐ後）も確認。',
    patternLabel: '仮定法（強い願望）',
  },
  162: {
    tip: '抽象名詞（hope / idea / possibility 等）の具体的な内容を前置詞 of ＋ 動名詞（名詞）で後ろから説明する同格の of。',
    point: '動名詞の意味上の主語を入れたい時は「of ＋ 所有格（または目的格）＋ ~ing」（例: of his recovering）にする！',
    patternLabel: '同格の of 構文',
  },
  163: {
    tip: '「もし〜がないなら（なかったら）」。現在の反実仮定には were it not / without、過去には had it not been / without を使う。',
    point: '主語が it（単数）でも「was」ではなく必ず「were」を使う点が仮定法の基本確認ポイント！',
    patternLabel: '仮定法（慣用条件節）',
  },
  164: {
    tip: 'to不定詞は「これからの予定・義務」。「（これから）〜するのを忘れる」ので、Don\'t forget to ~ で「忘れずに〜してね」。',
    point: '過去の経験を忘れる「forget ~ing」との対比が定番（remember とまったく同じルール）。',
    patternLabel: '不定詞・動名詞の識別',
  },
  165: {
    tip: 'strict（厳しい・正確な）の副詞＋speaking。「厳密に言うと、文字通り正確に定義するなら」。',
    point: 'roughly speaking（大ざっぱに言うと）と対比で使い、定義に例外や補足をつけたいときの談話標識。',
    patternLabel: '独立分詞構文',
  },
  166: {
    tip: '「何を〜すべきか（what S should do の句短縮）」。what 自体が後ろの他動詞（do / say / buy）の目的語の役目を持つ。',
    point: 'what の役割がかぶるため、後ろに目的語 it を重複させない（× what to do it）！how to do it と対比する重要問題。',
    patternLabel: '疑問詞＋to 不定詞',
  },
  167: {
    tip: 'help だけは特別！使役動詞ではないのに後ろの目的格に続けて「原形」と「to不定詞」の両方を受け入れられる万能動詞。',
    point: 'help O (to) do ＝「Oが〜するのを手伝う・助ける」。どちらが入っても正解になるが、受動態では to が必要。',
    patternLabel: 'help ＋ O ＋ (to) 原形',
  },
  168: {
    tip: '「〜はどう？（軽い提案や相手の感想・意見尋ね）」。What about ~? ともほぼ同義で日常会話・リスニングの鉄板。',
    point: 'about は前置詞なので、動詞を置く場合は必ず「動名詞（~ing）」にする！',
    patternLabel: '提案・前置詞＋動名詞',
  },
  169: {
    tip: '「進行形（be ＋ ~ing）」と「受動態（be ＋ 過去分詞）」が合体して「be ＋ being ＋ 過去分詞（今まさに〜されている最中）」。',
    point: 'being が抜けると単なる状態（建てられている）になり、今まさに工事中・議論中というライブ感が消える。',
    patternLabel: '時制（進行形の受動態）',
  },
  170: {
    tip: '「ただ〜することだけを持っている」→「〜しさえすればよい」。All you have to do is (to) do の簡潔版。',
    point: '「only to do（結果：結局〜するだけだ）」と語順（have only vs only to）を取り違えないよう音でリズムを覚える！',
    patternLabel: '不定詞慣用構文',
  },
  171: {
    tip: '付帯状況の with。「with（一緒に）＋ O（名詞）＋ C（前置詞句／分詞／形容詞）」で「OをCの状態にしたまま」。',
    point: 'ポケットに手・腕組み・目を閉じて等の描写に超頻出！OとCの関係が能動なら~ing、受動なら過去分詞、場所なら前置詞句。',
    patternLabel: '付帯状況の with',
  },
  172: {
    tip: '文の強調したい名詞・形容詞・副詞をいきなり先頭に引きずり出し、後ろに「as S V」を続ける「譲歩（〜けれども）」の文語倒置！',
    point: '名詞を前に出すときは「無冠詞の単数（Child as he is / Hero though he was）」にする点が大学入試最頻出ポイント！',
    patternLabel: '譲歩の倒置構文',
  },
  173: {
    tip: '2つあるものの片方を one、もう一方の「確実に決まる残り1つ」を定冠詞 the をつけて the other と呼ぶペア。',
    point: '「the」が落ちたら意味が変わる！対象が「2つ限定」なら one ... the other、「3つ以上」なら one ... another。',
    patternLabel: '不定代名詞対比構文',
  },
  174: {
    tip: '過去の事実に反する後悔・想像「もしあの時〜していたら、〜だっただろうに」（仮定法過去完了の基本公式）。',
    point: '条件節は「had ＋ 過去分詞」、帰結節は「助動詞過去形 ＋ have ＋ 過去分詞」の左右バランスを絶対に崩さない！',
    patternLabel: '仮定法過去完了',
  },
  175: {
    tip: '「〜する順番が一番最後の人（まず最後まで順番が回ってこない）」→「決して〜しそうにない人」。皮肉・婉曲の最高峰否定！',
    point: '「最後の」と直訳したら誤訳！「最も〜しない人・物」という否定構文だと一発で見抜く。',
    patternLabel: '最上級由来・否定表現',
  },
  176: {
    tip: '動名詞 ~ing は「過去の事実」。「過去に〜した（という経験）を忘れる」。否定と合わせて「決して忘れない」で超頻出！',
    point: '「これから〜することを忘れる（forget to do）」との区別。思い出す・忘れるは「to＝未来、ing＝過去」！',
    patternLabel: '不定詞・動名詞の識別',
  },
  177: {
    tip: '時間の前につける前置詞 in は「今から〜の時間が経過した後に（〜後に）」。現在を基準にした経過時間のサイン。',
    point: 'after＋期間（過去の時点から〜後に）や within（〜以内のうちに）との区別！未来の「3分後に戻る」は必ず in a few minutes。',
    patternLabel: '前置詞（経過時間）',
  },
  178: {
    tip: '「〜を話題にするまでもなく（〜は言うまでもなく）」。not to mention / to say nothing of と並ぶ文語不定詞句。',
    point: '通常、前の節の内容に追加する形でコンマ後に置く。語順と前置詞 of を丸ごと暗記！',
    patternLabel: '独立不定詞構文',
  },
  179: {
    tip: 'A や B の「あれやこれやの雑多な理由が重なって（困った・大変だった）」。ネガティブ〜困惑の理由を並べる慣用。',
    point: '2つ目の what with は省略可能だが、前置詞 with の後ろなので A も B も「名詞（句）」が来る点に注意！',
    patternLabel: '複数理由・慣用表現',
  },
  180: {
    tip: '少なさ（little / few）を表す語句の後ろに挿入して「たとえいくらかあるとしても（ごくわずかだ）」と念押し。',
    point: '回数・頻度の「if ever」と数・量の「if any」を、直前の名詞・動詞のタイプで即見分ける！',
    patternLabel: '挿入句（数量限定）',
  },
  181: {
    tip: 'may（〜してもよい）＋ well（十分に）。「そうするだけの十分な理由がある＝〜するのも当然だ（無理もない）」。',
    point: '「probably（たぶん〜だろう）」の意味も持つが、「may as well（〜した方がよい）」と混乱しないよう well の意味で整理！',
    patternLabel: '助動詞慣用（当然）',
  },
  182: {
    tip: '前の文をコンマで区切り、先行詞の一部（ほとんど／いくつか／すべて）を「of whom / of which」で説明する非制限用法。',
    point: '最重要引っかけ！「and some of them」にするか、「コンマ＋some of which」にするか（接続詞 and があるかないかで代名詞と関係詞を切り替える）！',
    patternLabel: '関係詞（数量＋of wh-）',
  },
  183: {
    tip: 'who / what / why / how / where などの疑問詞節を真主語にして後ろに回し、頭を形式主語 It で支える構文。',
    point: 'It is unknown / unclear / not known＋「疑問詞 ＋ S ＋ V（間接疑問語順！）」にする点がテストの急所。',
    patternLabel: '形式主語（疑問詞節）',
  },
  184: {
    tip: '形容詞 worth の後ろにそのまま「〜ing（動名詞）」を取り、能動の形で「〜される価値がある」を表す重要慣用。',
    point: 'worth の後ろに「to 不定詞」は来ない！（be worthy to be pp / It is worthwhile to do と混同しないのが鉄則）',
    patternLabel: '動名詞（受動の意味）',
  },
  185: {
    tip: '同じ比較級を and で2回連ねて「だんだん・ますます〜」。階段を一段ずつ上る・下るような変化の強調。',
    point: '長い形容詞・副詞（more beautiful 等）のときは「more and more ＋ 原級」になり、語を繰り返さない！',
    patternLabel: '比較（漸増表現）',
  },
  186: {
    tip: '「（一般の人が）〜から判断すると」。前置詞 from または by を伴い、前置きとして使える独立分詞構文。',
    point: '主節と主語がズレてもOK。ただし judged from ではなく必ず現在分詞「Judging from (by) ~」を使う！',
    patternLabel: '独立分詞構文',
  },
  187: {
    tip: 'コンマ＋which の非制限用法。前の名詞だけでなく「前文の内容全体（彼は来ると言ったこと）」をまるごと受けられる！',
    point: 'コンマの後ろで「, that ~」は絶対不可！また前文全体を受ける時は単数扱い（which was a lie）。',
    patternLabel: '関係代名詞（非制限用法）',
  },
  188: {
    tip: '「以前はよく〜したものだ（でも今は違う）」。現在との対比（昔は〜だったが今は違う）を強く含んだ過去の習慣・状態。',
    point: '「be used to ~ing（慣れている）」との区別、および「would (often) do」と違い過去の状態（There used to be ~）にも使える点が最重要！',
    patternLabel: '助動詞的表現（過去）',
  },
  189: {
    tip: '直訳「かつて（昔）と同じくらい〜」＝「相変わらず〜だ」。時の経過に対して変わらない性質・状態を指す。',
    point: 'ever は「今までずっと」のニュアンス。as busy as ever / as cheerful as ever などの決まり文句で覚える。',
    patternLabel: '比較（原級慣用）',
  },
  190: {
    tip: '分詞構文を否定したいときは、not / never を分詞の「直前」にポンと置くだけという超シンプルルール。',
    point: '× Knowing not what to say / ○「Not knowing what to say」。意味上の時制と主語一致を崩さず否定できる！',
    patternLabel: '否定の分詞構文',
  },
  191: {
    tip: '動詞＋人＋前置詞（by / on / in 等）＋ the ＋ 身体部位。「AのB（腕・肩など）をつかむ／叩く／見る」。',
    point: '「つかむ（hold / catch / take）」は前置詞「by」、部位の前は所有格（his / my）ではなく「定冠詞 the」を使う！',
    patternLabel: '動詞＋人＋前置詞＋the 部位',
  },
  192: {
    tip: 'may（かもしれない）＋ have 過去分詞（過去）＝「（過去に）〜したかもしれない」。半信半疑の過去推量。',
    point: 'might have pp にすると可能性がさらに低くなるほか、「あの時〜できたかもしれないのに（実際はしなかった）」の仮定法の意味も持つ！',
    patternLabel: '助動詞＋完了形（推量）',
  },
  193: {
    tip: 'will have ＋ 過去分詞（未来完了形）。未来のある時点（by next June 等）をゴールとして「その頃には〜し終えている」。',
    point: '完了期限を表す「by ~」とセットで出題されることが極めて多い！持続・経験・完了の3用法がある。',
    patternLabel: '時制（未来完了形）',
  },
  194: {
    tip: '話し手の感覚から「〜のように見える（思われる）」を伝える超基本の形式主語構文。',
    point: '「S seems to do」への単文書き換え（過去のことを言うなら to have pp）と、seems like ~ への応用もセットで完璧にする！',
    patternLabel: '形式主語・推量構文',
  },
  195: {
    tip: '「It is ＋ 性質形容詞 ＋ for O ＋ to do」。Oが〜することは（Oにとって）…だ、という英語の基礎骨格。',
    point: '形容詞が人柄・性格を表す語（kind / wise / foolish / careless 等）のときだけ「for O」ではなく「of O」に変わる点が超鉄板問題！',
    patternLabel: '形式主語・意味上の主語',
  },
  196: {
    tip: 'so that S may (can / will) ~ をやや改まった文体にした目的節「〜するために」。会話では so that、論文では in order that。',
    point: '主節が過去形なら後ろの助動詞も might / could / would に合わせる！節が煩わしい時は in order to do に短縮できる。',
    patternLabel: '目的・接続詞構文',
  },
  197: {
    tip: '「さらに事態を悪化させるために（＝さらに悪いことには）」。悪いニュースに次の災難を畳み掛ける独立不定詞。',
    point: 'matters は必ず複数形！what is worse と全く同じ意味で、文頭や節の間にコンマ付きで挿入される。',
    patternLabel: '独立不定詞構文',
  },
  198: {
    tip: 'manage to do ＝「困難・制約がありつつも、何とか頑張ってやり遂げる」。単なる「管理する」ではなく「成功した！」が含意される。',
    point: 'try to do（できたかどうか不明）とは決定的に違う！＝ succeed in ~ing（〜することに成功した）と覚えておく。',
    patternLabel: '不定詞慣用動詞',
  },
  199: {
    tip: '「そういうわけで〜（That\'s why ＋ 結果）」。直前の文が「原因」、why 節の中身が「その結果」という順接リレー。',
    point: 'That\'s because ~（後ろが原因）と因果の向きが180度逆！長文の内容一致や接続問題で最も引っかかりやすい対比！',
    patternLabel: '因果・関係副詞構文',
  },
  200: {
    tip: '「〜は言うまでもなく（名前を挙げるまでもなく当然）」。肯定・否定の両方で文尾に添えて対比・強調できる便利表現。',
    point: 'mention の後ろに「about」を入れない（他動詞なので直接名詞を置く）！let alone / to say nothing of と同義。',
    patternLabel: '独立不定詞構文',
  },
  201: {
    tip: '「〜するのに十分〜（できるくらい〜）」。形容詞・副詞を修飾するときは enough を必ず「形容詞の後ろ」に置く！',
    point: '「enough ＋ 名詞」と「形容詞/副詞 ＋ enough」の語順差（× enough old / ○ old enough）が整序・選択の最頻出！',
    patternLabel: '程度・結果不定詞',
  },
  202: {
    tip: 'what ＋ 名詞（制限的関係形容詞）。「持っているすべての〜（しかし量はあまり多くない）」という含みを持つ文語表現。',
    point: '「all the ＋ 名詞 ＋ that ~」または「the little / few ＋ 名詞 ＋ that ~」と同義。疑問形容詞「何の本？」と見分け必須！',
    patternLabel: '関係形容詞 what',
  },
  203: {
    tip: 'It goes without saying that ~ から It goes without と that を削ぎ落とし「言うまでもなく、」と文頭でキレよく切り出す独立句。',
    point: '文頭に単独で置いてコンマで区切るのが普通（× needless to say that ~ とは普通しない）。',
    patternLabel: '独立慣用句',
  },
  204: {
    tip: 'when / while / if / though の従属節の中で「主語が主節と一致 ＋ 動詞が be動詞」のとき、S ＋ be が丸ごと省略される！',
    point: 'While (I was) in London や When (it is) seen from above などの省略を見抜くのが、長文の分詞・前置詞句理解の特効薬！',
    patternLabel: '副詞節の S＋be 省略',
  },
  205: {
    tip: '直訳「〜と言うことは言い過ぎではない」→「〜と言っても過言ではない」。主張を堂々と強調するエッセイ頻出フレーズ。',
    point: '「it is no exaggeration to say that ~」と並んで英作文の決めゼリフとしても非常に使い勝手がよい。',
    patternLabel: '強調・慣用不定詞',
  },
  206: {
    tip: 'might as well A as B ＝「BするくらいならAする方がましだ」。Bを「そんなのあり得ない」と引き合いに出してAを選ぶ比較。',
    point: '「may (might) as well do（〜する方がよい）」に「as B」が続いた特別版！AとBには必ず同じ動詞の原形系を揃える。',
    patternLabel: '助動詞＋比較慣用構文',
  },
  207: {
    tip: 'in（動作の最中・過程において）＋ ~ing。つまり「〜する時には・〜するにあたって」と作業中のポイントを強調する。',
    point: 'on ~ing（〜するとすぐに：瞬間）と by ~ing（〜することによって：手段）と3点セット「in / on / by ＋ ~ing」で完璧に区別する！',
    patternLabel: '前置詞＋動名詞',
  },
  208: {
    tip: '原因となる形容詞・副詞を so で強め、「その結果〜（that 以下）」へつなぐ最も汎用性の高い因果・程度構文。',
    point: '後ろが形容詞・副詞単体なら「so」、名詞句を伴うなら「such」を使う点（No.63）と並べて確認しよう！',
    patternLabel: '程度・結果構文',
  },
  209: {
    tip: '曜日・特定の日・さらに「〜の朝／午後／夜」のように特定の限定修飾がついた時に in から切り替わるピンポイントの前置詞 on。',
    point: '普通の「午後に」は in the afternoon だが、「日曜日の午後に」など特定の日が乗ると「on Sunday afternoon / on a rainy morning」に変わる超定番ルール！',
    patternLabel: '前置詞（特定日の時）',
  },
};

export function getCustomSyntaxTip(id: number): CustomSyntaxTip | null {
  return SYNTAX_TIPS[id] || null;
}
