export interface CustomWordTip {
  tip: string;
  point?: string;
  grammar?: string;
}

/**
 * Hand-crafted, memorable coaching tips and exam points for high-frequency,
 * multi-meaning, and commonly confused LEAP vocabulary.
 */
export const WORD_TIPS: Record<string, CustomWordTip> = {
  agree: {
    tip: 'a-(〜に)＋gree(喜ぶ・快く思う)。相手の考えを「いいね！」と受け入れる絵で覚えよう。',
    point: '自動詞なので前置詞を必ず選ぶ：with（人・意見）、to（提案・計画）、on（条件・日程に合意）。',
    grammar: '進行形にしない状態動詞。同意を伝えるときは I agree (with you).（×I am agree! は超定番ミス）。',
  },
  oppose: {
    tip: 'op-(向かい合って)＋pose(置く)。真正面から立ちはだかって「反対する」。',
    point: '他動詞なので to 不要！oppose the plan（能動）↔ be opposed **to** the plan（受身＋to！）の切替が頻出。',
    grammar: '形容詞的 be opposed to の後ろは名詞・動名詞（×to build → ○to building）。',
  },
  advise: {
    tip: '語尾 -se は動詞（アズヴァイズ）、-ce は名詞（advice＝不可算）。「s＝する（動詞）、c＝こと（名詞）」で一発！',
    point: '動詞は advise 人 to do（×advise 人 doing）。名詞 advice は不可算なので ×an advice → ○a piece of advice！',
  },
  tip: {
    tip: 'コアは「先っぽのチョコンとした1点」。そこから「山の先端」「ちょっとした助言」「少額の心付け（チップ）」。',
    point: '長文では tips on ~（〜のコツ）の複数形や、on the tip of my tongue（喉まで出かかっている）が超頻出。',
  },
  discuss: {
    tip: 'dis-(ばらばらに)＋cuss(揺さぶる)。テーブルの真ん中で意見を叩き合わせる「話し合う」。',
    point: '入試最頻出の他動詞ひっかけ：×discuss **about** the issue → ○discuss the issue（about 絶対不要！）。',
  },
  blame: {
    tip: '「責任を押し付ける」。矢印の向きで **人** と **理由** の前置詞が入れ替わる重要語！',
    point: '2型を完全ロック：blame **A(人) for B(理由)** ↔ blame **B(問題) on A(人)**。accuse A **of** B とも区別！',
  },
  argue: {
    tip: 'もともとは「議論して明るく証明する」。①論証・主張する（他）と②言い争う（自）の2つの顔！',
    point: 'argue that SV（〜と主張する）vs argue with 人 about ~（口論する）。名詞形 argument のスペル（e なし！）も注意。',
  },
  claim: {
    tip: '「自分のものだ・本当だと声高に叫ぶ」がコア。そこから「主張する」「（権利・賠償を）要求する」「（事故が命を）奪う」。',
    point: '論説文では「claim ＝（客観証拠がまだない）主張」と読めるかが正誤問題の決め手！',
  },
  complain: {
    tip: 'com-(完全に)＋plain(嘆く・胸を打つ)。不満を外にぶちまける「文句を言う・病状を訴える」。',
    point: '自動詞なので ×complain the noise → ○complain **about** ~ / **of** ~（病気・痛みは of が定番）。',
  },
  offer: {
    tip: 'of-(前に)＋fer(運ぶ)。目の前にトレイをスッと差し出す「申し出る・提供する」。',
    point: '第4文型（offer 人 物）と offer **to do**（〜しようと申し出る）の2型が鉄板。suggest（×suggest 人 to do）と対比！',
  },
  suggest: {
    tip: 'sub-(下から)＋gest(運ぶ)。控えめにそっとテーブルの下から提案・示唆するイメージ。',
    point: '最強文法トラップ：×suggest him to go → ○suggest **that he (should) go** / suggest **~ing**！',
  },
  recommend: {
    tip: 're-(再び)＋commend(褒める・委ねる)。自信をもって「もう一度推す＝推薦する」。',
    point: 'suggest と同じで、後ろは **~ing** または **that S (should) 原形**！スペルは c1つ・m2つ（re-co-mm-end）。',
  },
  grateful: {
    tip: 'grat-(感謝・喜び＝grace / congratulations の仲間)＋-ful。「ありがたみでいっぱい」。',
    point: '前置詞は **to 人 for 理由**。I would be grateful if you could ~ は丁寧依頼メールの鉄板表現！',
  },
  apologize: {
    tip: 'apo-(離れて)＋log(言葉)。誤解を解く言葉を並べる「謝罪する」。名詞は apology。',
    point: '自動詞なので **apologize to 人 for 理由**！×apologize him → ○apologize **to** him。',
  },
  excuse: {
    tip: 'ex-(外へ)＋cuse(原因・非難)。非難から外してやる＝「許す・免除する」、自分の弁明＝「言い訳」。',
    point: '動詞はイクスキューズ（z音）、名詞はイクスキュース（s音）。excuse A from B（BからAを免除）も頻出。',
  },
  adapt: {
    tip: 'ad-(〜に)＋apt(ぴったり合う＝a の字が「合う」の目印！)。環境に合わせて自分を変える「適応させる」。',
    point: '超頻出スペル対比：adapt（a＝適応・脚色）vs adopt（o＝採用・養子にする）。adapt to ~ing の to は前置詞！',
  },
  adopt: {
    tip: 'ad-(〜に)＋opt(選ぶ＝option の opt！)。アイデアや子どもを「選び取る＝採用する・養子にする」。',
    point: 'adapt（適応）と1文字違いの入試常連。opt＝option（選択）と関連付ければ一生迷わない！',
  },
  affect: {
    tip: '**A**ffect は **A**ction（動詞）！対象に直接働きかけて「影響を及ぼす」。',
    point: '他動詞なので on 不要（×affect on me → ○affect me）。名詞 effect とセットで have an effect on ~！',
  },
  effect: {
    tip: '**E**ffect は名詞の「結果・効果」（come into effect＝発効する）。まれに動詞「もたらす」。',
    point: '前置詞の鉄板：have a great effect **on** ~。in effect（事実上）と take effect（効く）も混同注意。',
  },
  rise: {
    tip: '「自分がグッと上がる」自動詞（rise - rose - risen）。太陽・物価・気温が主語！',
    point: '最強ひっかけ：rise（自・目的語なし）vs raise（他・目的語あり）。×The sun raises → ○rises！',
  },
  raise: {
    tip: '「何かを持ち上げる」他動詞（raise - raised - raised）。手・声・資金・子どもを育てる！',
    point: 'raise money（資金集め）・raise a question（疑問を提起）・raise a child（育てる）が3大コロケーション。',
  },
  lie: {
    tip: '「横になる・ある」は lie - lay - lain（変化形に注意！）、「嘘をつく」は規則変化 lie - lied - lied。',
    point: '入試最頻出の混同トリオ：lie(横たわる) - **lay** - lain vs lay(置く・産む) - laid - laid！',
  },
  lay: {
    tip: '「（物・卵・基礎を）横に置く」他動詞。変化は lay - laid - laid！必ず直後に目的語がある。',
    point: 'lay out（設計する）・lay off（一時解雇する）・lay the foundation for（基礎を築く）で頻出。',
  },
  borrow: {
    tip: '自分が手元に引き寄せる「借りる」（←from 人）。図書館の本は borrow！',
    point: 'borrow 物 **from** 人 ↔ lend **人 物** / lend 物 **to** 人。お金の有料レンタルは rent！',
  },
  lend: {
    tip: '相手に手渡してあげる「貸す」（→to 人）。L の矢印が外へ出るイメージ。',
    point: 'lend me a hand（手を貸して）・lend A to B。過去形・過去分詞は **lent**。',
  },
  sensitive: {
    tip: 'sens-(感覚)＋-ive。「刺激をすぐ感じ取る＝敏感な・繊細な」。',
    point: 'スペル超注意：sensitive（敏感・to と組む）vs sensible（分別ある・良識的な）！',
  },
  sensible: {
    tip: 'sense（常識・分別）＋-ible。「ちゃんとした判断ができる＝思慮分別のある・現実的な」。',
    point: '×sensible to cold → ○sensitive to cold（敏感）。a sensible decision（賢明な判断）。',
  },
  economic: {
    tip: 'economy（経済）そのものに関わる＝「経済の・経済上の」。',
    point: '経済学の定番対比：economic（経済の：economic growth）vs economical（経済的な・節約になる：economical car）！',
  },
  economical: {
    tip: 'お金やエネルギーを無駄にしない＝「経済的な・節約になる・お得な」。',
    point: 'be economical with ~（〜を節約して使う）。economic（経済上の）と絶対に使い分ける！',
  },
  historic: {
    tip: '歴史に名を残すほど「歴史的に重要な・画期的な」（a historic moment）。',
    point: 'historic（重要な）vs historical（歴史に関する・史実上の：historical novel / research）！',
  },
  historical: {
    tip: '過去の歴史という分野・事実に「関連する」（historical facts / documents）。',
    point: 'historic は「後世に残る大事件」、historical は「歴史上の・歴史学の」で区別！',
  },
  industrial: {
    tip: 'industry（産業・工業）の形容詞＝「産業の・工業の」。',
    point: 'industrial（工業の：Industrial Revolution）vs industrious（勤勉な＝hardworking）！',
  },
  industrious: {
    tip: '働き蜂みたいに休まずコツコツ働く＝「勤勉な」。hardworking の硬め表現。',
    point: 'industrial（産業の）との1語識別は共通テスト・私大4択の超定番トラップ！',
  },
  respectable: {
    tip: '社会的に「尊敬されるに値する・ちゃんとした」（収入・人物・見た目）。',
    point: '3兄弟を完璧分離：respectable（立派な）vs respectful（礼儀正しい）vs respective（それぞれの）！',
  },
  respectful: {
    tip: '自分が相手に敬意（respect）をたっぷり（-ful）持っている＝「礼儀正しい・敬意ある」。',
    point: 'be respectful to / of ~（〜に敬意を払う）。respectable（立派な）と混同禁止！',
  },
  respective: {
    tip: '「それぞれの（各自に割り当てられた）」。後ろは必ず複数名詞！',
    point: 'return to their respective homes（各自の家に戻る）。副詞 respectively（それぞれ）も超頻出！',
  },
  successful: {
    tip: 'success（成功）でいっぱい＝「成功した」。反意語 unsuccessful。',
    point: 'successful（成功した）vs successive（連続した：for three successive days）！',
  },
  successive: {
    tip: 'succeed（引き継ぐ）から来た「次から次へと続く＝連続の」。',
    point: 'consecutive / in a row と同義。successful（成功した）とのひっかけに注意！',
  },
  confident: {
    tip: 'con-(完全に)＋fid(信じる＝fidelity)。自分を信じ切っている「自信がある」。',
    point: 'be confident **of** ~ / that SV。形容詞 confidential（秘密の・機密の）と混同しない！',
  },
  confidential: {
    tip: '信頼できる人（confide）の中だけに閉じ込める＝「極秘の・機密の」。',
    point: 'confidential information（機密情報）。confident（自信がある）との違いが一目瞭然！',
  },
  imaginative: {
    tip: '人が「豊かな想像力に富んでいる」（クリエイティブ）。',
    point: '3兄弟：imaginative（想像力豊かな）vs imaginary（架空の）vs imaginable（想像しうる）！',
  },
  imaginary: {
    tip: '頭の中だけに存在する「架空の・想像上の」（imaginary friend）。',
    point: 'real（実在する）の反対！imaginative（創造的）と絶対に区別。',
  },
  principal: {
    tip: '語尾 **pal**＝「校長（は友達 pal！）／主要な」。',
    point: '超頻出スペル：principal（校長・主要な）vs principle（原則・主義＝le でルール！）！',
  },
  principle: {
    tip: '語尾 **le**＝「ru**le**（原則・主義・原理）」。in principle（原則として）。',
    point: 'on principle（主義として）。principal（校長・主要な）との識別は鉄板問題！',
  },
  remind: {
    tip: 're-(再び)＋mind(心)。人の心に記憶をポンと呼び起こす「思い出させる」。',
    point: '2型を絶対固定：remind A **of** B（Bを思い出させる）vs remind A **to do**（忘れず〜するよう念を押す）！',
  },
  remember: {
    tip: 're-(再び)＋member(体の部品を戻す)。散らばった記憶を頭の中で再構築する「覚えている」。',
    point: '超定番の使い分け：remember **to do**（これから忘れず〜する）vs remember **~ing**（過去に〜したことを覚えている）！',
  },
  rob: {
    tip: '**人** から奪う rob！目的語は必ず被害者の「人・場所」。',
    point: '最強対比：rob **A(人) of B(物)** ↔ steal **B(物) from A(人)**！前置詞とABが丸ごと逆！',
  },
  steal: {
    tip: '**物** を盗む steal！目的語は必ず盗まれた「品物・お金・データ」。',
    point: '×He stole me of my wallet → ○He stole my wallet from me / He robbed me of my wallet！',
  },
  prevent: {
    tip: 'pre-(前に)＋vent(来る)。先回りして立ちふさがる「妨げる・予防する」。',
    point: '鉄板型：prevent A **from** ~ing（×to do）。stop / keep / hinder / prohibit も同じ仲間！',
  },
  avoid: {
    tip: 'a-(離れて)＋void(空)。トラブルの空間を避けて迂回する「避ける」。',
    point: '後ろは必ず **動名詞**（×avoid to make → ○avoid **making**）！MEGAFEAPS の代表格。',
  },
  assure: {
    tip: '人の不安を消して「確実に安心させる・請け合う」。目的語は必ず **人**！',
    point: '3兄弟整理：assure **人** of ~（保証・安心させる）vs ensure **事**（確実にする）vs insure（保険をかける）！',
  },
  ensure: {
    tip: '結果・安全・成功（物事）を「確かに実現させる・確実にする」。',
    point: 'ensure safety / ensure that SV（×ensure me that）。make sure that の1語硬め版！',
  },
  refuse: {
    tip: 're-(後ろへ)＋fuse(注ぐ)。差し出された提案や頼みを「ハッキリ断る」。',
    point: '後ろは **to do**（×refuse going）。deny（事実を否定する）とニュアンス対比！',
  },
  deny: {
    tip: '「それはやっていない・嘘だ」と事実や関与を「否定する・否認する」。',
    point: '後ろは **~ing**（×deny to steal → ○deny **stealing**）か that節！',
  },
  decline: {
    tip: 'de-(下へ)＋cline(傾く)。坂を下るように「①減少・衰退する ②丁寧に断る」。',
    point: '「decline an invitation（招待を丁寧に辞退）」のように refuse よりフォーマルな断り方！',
  },
  persuade: {
    tip: '行動を起こすところまで「説得し切る」（結果を含む！）。',
    point: 'persuade 人 **to do**（説得して〜させる）vs persuade 人 **into ~ing**／**out of ~ing**（思いとどまらせる）。',
  },
  convince: {
    tip: 'con-(完全に)＋vinc(打ち勝つ)。相手の疑いに勝って「確信・納得させる」。',
    point: '基本型：convince 人 **of** 名詞 / **that** SV。受身 be convinced of ~（確信している）が超頻出！',
  },
  expect: {
    tip: 'ex-(外へ)＋pect(見る＝spect)。外を見張って「来るはずだと予測・期待する」。',
    point: 'emotion の hope と違い「理性的な予想」。expect 人 to do / expect that SV（未来のことも予測）。',
  },
  attend: {
    tip: 'ad-(〜へ)＋tend(伸ばす)。心をそこへ向ける＝①出席する（他）②世話・対処する（to）。',
    point: '×attend to the meeting → ○attend the meeting（他動詞！）。attend **to** は「注意して聞く・世話する」。',
  },
  marry: {
    tip: '「〜と結婚する」の **他動詞**！日本語に引っ張られて with を付けない！',
    point: '×marry with her → ○marry her / get married **to** her！前置詞は with ではなく **to**。',
  },
  resemble: {
    tip: 're-(再び)＋semble(同じ＝similar)。見た目や性質がそっくり「似ている」。',
    point: '他動詞（to/with 絶対不要！）。しかも **進行形・受動態にしない** 状態動詞のダブルトラップ！',
  },
  lack: {
    tip: '動詞なら他動詞（lack money）、名詞なら of（lack of money）、形容詞 lacking なら in（lacking in money）！',
    point: '入試最頻出の3品詞変化：lack ~（直置き）vs a lack **of** ~ vs be lacking **in** ~！',
  },
  doubt: {
    tip: '「〜ではないだろう（疑わしい）」というネガ寄り！b は発音しない黙字。',
    point: 'I doubt if / whether SV（本当かどうか疑う）。否定・疑問なら I don\'t doubt **that** SV（間違いない）。',
  },
  suspect: {
    tip: '「〜ではないだろうか（そう思う）」という suspect！doubt と向きが逆になる！',
    point: 'I suspect **that** he is lying.（彼は嘘をついている気がする）。suspect 人 **of** 罪 も鉄板！',
  },
  allow: {
    tip: '許可を与える基本語。人を目的に取るなら allow 人 **to do**！',
    point: '注意：allow **~ing**（人がなしなら動名詞！：Smoking isn\'t allowed / allow parking）。',
  },
  forbid: {
    tip: 'for-(否定・遠ざける)＋bid(命じる)。「するな！」と厳しく禁止する（forbid-forbade-forbidden）。',
    point: 'allow の逆で forbid 人 **to do**！from ~ing を取る prohibit 人 **from ~ing** と混同注意。',
  },
  require: {
    tip: 're-(再び)＋quire(求める＝quest)。規則や状況が強く「必要とする・要求する」。',
    point: 'require 人 to do / require that S **(should) 原形**（仮定法現在！）。',
  },
  demand: {
    tip: 'de-(完全に)＋mand(命じる)。権利として強く「要求する・需要」。',
    point: 'demand that S **(should) 原形**。×demand him to do と言わず、that節で書くのが鉄則！',
  },
  provide: {
    tip: 'pro-(前もって)＋vid(見る＝video)。先を見越して準備し「供給・提供する」。',
    point: '2型入替：provide **人 with 物** ＝ provide **物 for/to 人**。provide for（備える・養う）も重要。',
  },
  supply: {
    tip: 'sub-(下から)＋ply(満たす)。足りない所を埋め合わせる「供給する」。',
    point: 'provide と同じく supply A with B ＝ supply B for/to A。supply and demand（需要と供給）。',
  },
  afford: {
    tip: '通例 **can / cannot** と組んで「（金銭・時間・気持ちの）余裕がある」。',
    point: '後ろは **to不定詞** または名詞（I can\'t afford to waste time.）。×afford ~ing。',
  },
  manage: {
    tip: 'hand（手）が語源。「うまく手綱をさばいて ①管理・経営する ②なんとか〜する」。',
    point: 'manage **to do**（苦労の末に成功した！＝succeeded in ~ing）。try to do（試みたが結果不明）と大違い！',
  },
  hesitate: {
    tip: '足がピタッと張り付いて「ためらう・躊躇する」。名詞は hesitation。',
    point: '後ろは **to do**。Don\'t hesitate to ask me.（遠慮なく聞いてね）は最強丁寧フレーズ！',
  },
  regret: {
    tip: '過去と未来で意味が変わる定番動詞！名詞では with regret（遺憾ながら）。',
    point: 'regret **~ing**（過去の事を後悔する）vs regret **to say / inform**（これから残念ながらお伝えする）！',
  },
  appreciate: {
    tip: 'ap-(〜に)＋prec(価値＝price)。「価値を正しく高く認める＝①感謝する ②鑑賞・理解する」。',
    point: '超頻出の罠：**人を目的にできない**！×appreciate you → ○appreciate **your help / ~ing**！',
  },
  recognize: {
    tip: 're-(再び)＋cogn(知る＝know)。記憶と一致して「①見分けがつく・誰か分かる ②公的に認める」。',
    point: 'recognize A **as** B（AをBと認める）。realize（ハッと悟る・実現する）と訳し分け！',
  },
  realize: {
    tip: 'real（現実）＋-ize（化する）。①（心の中で）現実として気づく・悟る ②夢を現実にする。',
    point: '長文で「目標・夢を実現する（＝achieve / fulfill）」の②訳が出たら確実に拾おう！',
  },
  distinguish: {
    tip: 'dis-(別々に)＋sting(印を付ける)。2つに別々の印を付けて「区別する・見分ける」。',
    point: 'distinguish **A from B** ＝ distinguish **between A and B**。tell A from B の硬め版！',
  },
  compare: {
    tip: 'com-(一緒に)＋pare(並べる)。2つを並べて比べる「比較」と、別物に重ねる「たとえ」。',
    point: '鉄板前置詞：compare A **with** B（同種を比較）vs compare A **to** B（人生を旅になど例え）！',
  },
  contrast: {
    tip: 'contra-(反対に)＋st(立つ)。真逆の2つを並べて違いを際立たせる「対照」。',
    point: 'in contrast **to / with** ~（〜とは対照的に）。compare（類似点も見る）より「正反対」が強い！',
  },
  attribute: {
    tip: 'at-(〜に)＋tribute(与える)。原因や手柄を誰かのせいに・おかげにする。',
    point: '動詞は第2音節強勢（アトリビュート）、名詞は第1音節（アトリビュート）。型は attribute A **to** B！',
  },
  contribute: {
    tip: 'con-(一緒に)＋tribute(与える)。力を出し合って「貢献する・寄付する・一因となる」。',
    point: 'to は前置詞！contribute **to ~ing**。悪い結果（事故など）に「一因となる」の訳も超重要。',
  },
  distribute: {
    tip: 'dis-(あちこちに)＋tribute(与える)。全員に広く行き渡るように「配布・流通させる」。',
    point: 'attribute（起因させる）・contribute（貢献）と **-tribute（与える）3兄弟** で一網打尽！',
  },
  devote: {
    tip: 'de-(下に・完全に)＋vote(誓う)。時間・人生・努力を神に誓うように「捧げる・専念する」。',
    point: '型は devote A(時間・自分) **to** B（to は前置詞→**~ing**！）。be devoted to（献身している）。',
  },
  consist: {
    tip: 'con-(一緒に)＋sist(立つ)。前置詞で意味が180度変わる超重要動詞！',
    point: 'consist **of**（〜から成る＝be composed of・**受動態不可！**）vs consist **in**（本質が〜にある＝lie in）！',
  },
  compose: {
    tip: 'com-(一緒に)＋pose(置く)。音・言葉・部品を並べて「構成する・作曲する・落ち着かせる」。',
    point: 'be composed **of**（〜から成る＝consist of の受身OK版！）。',
  },
  include: {
    tip: 'in-(中に)＋clud(閉じる)。グループ全体の一部を枠に入れる「含む」。',
    point: '前置詞化した **including ~**（〜を含めて）はコンマ付きで長文に頻出。',
  },
  involve: {
    tip: 'in-(中に)＋volv(巻く)。渦の中にグルッと巻き込む＝「巻き込む・伴う・必要とする」。',
    point: '後ろは **動名詞**（The job involves **traveling**.）。be involved in ~（関与している）。',
  },
  contain: {
    tip: 'con-(中に)＋tain(保つ)。容器の中身として「含んでいる・収容する・（感情）抑える」。',
    point: 'include（一部として含む）と違い、成分・中身が丸ごと入っている物理イメージ！',
  },
  endure: {
    tip: 'en-(中へ)＋dur(硬い＝durable)。歯を食いしばって硬く耐える「耐え忍ぶ・持ちこたえる」。',
    point: 'put up with / tolerate と類義。後ろは名詞・~ing・to do のどれでも可。',
  },
  preserve: {
    tip: 'pre-(前もって)＋serv(守る)。壊れる前にそのままの状態で「保存・保護する」。',
    point: '-serve 3兄弟で整理：**pre**serve（現状保存）・**re**serve（予約・取っておく）・**con**serve（節約・環境保全）！',
  },
  conserve: {
    tip: 'con-(完全に)＋serv(守る)。水・エネルギー・自然を無駄なく「保全・節約する」。',
    point: '名詞 conservation（環境保全・省エネ）。conservative（保守的な）と同族！',
  },
  observe: {
    tip: 'ob-(〜に向かって)＋serv(見守る)。じっと見つめて「①観察する ②規則を守る ③述べる」。',
    point: '②「observe the rules（規則を守る）」と③「observe that SV（〜と述べる）」が超頻出！',
  },
  deserve: {
    tip: 'de-(完全に)＋serv(仕える・尽くす)。尽くした分だけ「受けるに値する・当然だ」。',
    point: '他動詞なので前置詞 of 不要（be worthy **of** と混同注意！）。deserve praise / deserve to win。',
  },
  maintain: {
    tip: 'main(手＝manual)＋tain(保つ)。手で支えて「①維持する ②強く主張する ③扶養する」。',
    point: '論説文では②「maintain that SV（〜と主張する＝insist）」の訳が正誤の鍵になる！',
  },
  sustain: {
    tip: 'sus-(下から)＋tain(支える)。柱のように下から支え続ける「持続させる・被る」。',
    point: '形容詞 **sustainable**（持続可能な：sustainable energy）は現代長文の超重要キーワード！',
  },
  retain: {
    tip: 're-(後ろ・そのまま)＋tain(保つ)。手放さず自分のところに「保持する・記憶に留める」。',
    point: 'retain moisture（保湿する）・retain memory（記憶を保つ）。-tain（保つ）ファミリーの優等生！',
  },
  acquire: {
    tip: 'ac-(〜へ)＋quire(求める)。努力や経験でコツコツ「身につける・習得・買収する」。',
    point: 'acquire a language / skill（言語・技術を習得）。ビジネスでは「企業を買収する」。',
  },
  achieve: {
    tip: 'a-(〜へ)＋chieve(頭・ゴール＝chief)。ゴールに到達して「達成する」。',
    point: 'achieve a goal / success。名詞 achievement（業績・達成）。',
  },
  overcome: {
    tip: 'over-(越えて)＋come(来る)。高い壁を上から飛び越える「克服する・打ち勝つ」。',
    point: 'get over（No.460）の1語硬め表現。overcome fear / obstacles / difficulty。',
  },
  refer: {
    tip: 're-(戻して)＋fer(運ぶ)。本や相手に目を戻して「参照する・言及する・紹介する」。',
    point: 'to は前置詞！refer **to** A as B（AをBと呼ぶ）。変化時は r を重ねて **referred**！',
  },
  prefer: {
    tip: 'pre-(前に)＋fer(運ぶ)。Bより前にAを並べる＝「BよりAを好む」。',
    point: '比較は than ではなく **to**（prefer A to B）！変化時は **preferred**（r 重ねる）。',
  },
  rely: {
    tip: '柱の上（on）にグッと体重を預けて寄りかかる「頼る・信頼する」。',
    point: 'depend on / count on と完全同義。形容詞 reliable（信頼できる）も超頻出。',
  },
  depend: {
    tip: 'de-(下に)＋pend(ぶら下がる)。紐でぶら下がっている＝「①頼る ②〜次第だ」。',
    point: 'It depends (on ~).（状況次第だ）。反対は independent **of**（前置詞も on → of に変化！）。',
  },
  suffer: {
    tip: 'sub-(下で)＋fer(耐え運ぶ)。重荷を下で背負って「①苦しむ・患う(自＋from) ②損害を被る(他)」。',
    point: 'suffer **from** a headache（慢性・病気）vs suffer damage / defeat（損害・敗北を直接受ける）！',
  },
  recover: {
    tip: 're-(再び)＋cover(覆い・元通り)。元に戻す＝「回復する・取り戻す」。',
    point: 'recover **from** illness / shock（病気やショックから立ち直る）。get over と同義。',
  },
  abandon: {
    tip: 'a-(外へ)＋bandon(支配)。完全に手放して「見捨てる・放棄する」。',
    point: 'give up より深刻で「完全に打ち切る」響き。abandon hope / a plan / a pet。',
  },
  absorb: {
    tip: 'ab-(離れて)＋sorb(吸い込む)。スポンジが水や知識を「吸収する・夢中にさせる」。',
    point: '受身 be absorbed **in** ~（〜に没頭している）が長文・4択で超頻出！',
  },
  abstract: {
    tip: 'abs-(引き離す)＋tract(引く)。具体例から本質だけ抜き出した「抽象的な」。',
    point: '反対語は **concrete**（具体的な）！評論文で最重要の対比軸。',
  },
  abundant: {
    tip: 'ab-(外へ)＋und(波＝wave)。波が溢れ出るほど「豊富な・たくさんの」。',
    point: 'be abundant in ~（〜が豊富だ）。plenty of の硬め表現。名詞は abundance。',
  },
  access: {
    tip: 'ac-(〜へ)＋cess(行く)。道が通じて「近づくこと・利用権・入手」。',
    point: '動詞は他動詞（access the file）だが、名詞には必ず **to**（have access **to** ~）！',
  },
  accommodate: {
    tip: 'ac-(〜に)＋com-(完全に)＋mod(型)。人数の型にピッタリ合わせる「収容する・宿泊させる・順応する」。',
    point: 'スペル超注意：c が2つ・m が2つ（a-**cc**-o-**mm**-o-date）！',
  },
  account: {
    tip: '「数え上げること」がコア→「口座・報告・説明・重要性」。',
    point: '3大熟語：account **for**（占める・説明）、take ~ into **account**（考慮）、**on account of**（〜のため）！',
  },
  accurate: {
    tip: 'ac-(〜に)＋cur(注意・ケア＝care)。細部まで気を配った「正確な・的確な」。',
    point: 'exact（寸分違わない）より「測定・予測・情報が的を射ている」。名詞 accuracy。',
  },
  accuse: {
    tip: 'ac-(〜に)＋cus(原因・非難＝cause)。「罪をなすりつけて告発・非難する」。',
    point: '型は accuse **A of B**（×for B）。blame **A for B** と前置詞を入れ替えないこと！',
  },
  acknowledge: {
    tip: 'ac-(〜に)＋knowledge(知る)。「知っていた・事実だと正式に認める・感謝を示す」。',
    point: 'admit（渋々認める）よりニュートラル・丁寧。acknowledge that SV / ~ing。',
  },
  address: {
    tip: '「相手や問題に真正面から向き合う」→「①住所・演説 ②話しかける ③問題に取り組む」。',
    point: '長文での ③ **address the issue / problem（問題に対処する＝deal with）** が超頻出訳！',
  },
  adequate: {
    tip: 'ad-(〜に)＋equ(等しい＝equal)。基準と同じ高さに達している「十分な・適切な」。',
    point: 'enough のやや硬い言い換え。inadequate（不十分な）もセットで押さえよう！',
  },
  adjust: {
    tip: 'ad-(〜に)＋just(正しい)。ピントや環境を正しく合わせる「調整する・順応する」。',
    point: 'adjust **to** ~ing（to は前置詞！）。adapt to と同義。',
  },
  admire: {
    tip: 'ad-(〜に)＋mir(驚く＝miracle)。思わず見とれる「称賛する・感心する」。',
    point: 'admire **A for B**（BのことでAを称賛）。名詞 admiration（感嘆）。',
  },
  admit: {
    tip: 'ad-(中へ)＋mit(送る)。①入場を許す ②事実・罪を（渋々）認める。',
    point: '後ろは **~ing** または **to ~ing**（×admit to steal → ○admit stealing / to stealing）！',
  },
  advantage: {
    tip: 'adv-(前)＋ant(前)。一歩先に立っている「有利な点・長所・優位」。',
    point: 'take advantage **of** ~（利用する・悪用する）。have an advantage over ~（〜より優位）。',
  },
  alternative: {
    tip: 'alter-(他の＝other)。「Aの代わりになる別の選択肢・代替案」。',
    point: 'an alternative **to** ~（〜の代わり）。前置詞は to！',
  },
  ambiguous: {
    tip: 'ambi-(両方)＋ag(動かす)。どちらにも取れる＝「曖昧な・多義的な」。',
    point: 'vague（輪郭がぼんやり）と違い「意味が2つ以上に解釈できる」ときに使う！',
  },
  analyze: {
    tip: 'ana-(バラバラに)＋lyze(緩める)。複雑なものを要素に分解して「分析する」。',
    point: '名詞形は analysis（複数 analyses）。英綴りは analyse。',
  },
  ancient: {
    tip: 'ante-(前)。はるか前の時代の「古代の・大昔の」。',
    point: '現代 modern / contemporary との対比軸。歴史・文化長文の超基本語。',
  },
  anticipate: {
    tip: 'anti-(前に)＋cip(取る)。未来を先取りして「予期する・楽しみに待つ」。',
    point: '後ろは **~ing**（×anticipate to do → ○anticipate **doing**）！look forward to の1語版。',
  },
  anxious: {
    tip: '「心がギューッと引っ張られる」感覚がコア。前置詞・不定詞で意味が分裂！',
    point: 'be anxious **about**（心配）vs be anxious **to do / for**（切望）！入試の最定番識別。',
  },
  apparent: {
    tip: 'ap-(〜へ)＋par(現れる＝appear)。「①明らかな ②（見かけ上の）一見〜らしい」。',
    point: '長文の超注意：**apparently** は「どうやら〜らしい（見た目・伝聞）」と訳すことが多い！',
  },
  appeal: {
    tip: 'ap-(〜に)＋peal(呼ぶ)。相手の心に強く呼びかける「訴える・魅力的だ」。',
    point: 'appeal **to** 人（①魅力的だ ②訴える）。appeal to A **for** B（Bを求めてAに訴える）。',
  },
  approach: {
    tip: 'ap-(〜に)＋proach(近い)。物理的にも問題にも「近づく・取り組む（＋手法）」。',
    point: '超頻出トラップ：他動詞なので **to 不要**！（×approach to the house → ○approach the house）。名詞は to が必要！',
  },
  appropriate: {
    tip: 'ap-(〜に)＋propri(自分の＝proper)。その場にしっくり収まる「適切な・ふさわしい」。',
    point: 'appropriate **for**（〜に適した）。動詞（アプロプリエイト）なら「私物化する・割り当てる」。',
  },
  approve: {
    tip: 'ap-(〜に)＋prove(良いと証明する)。良いと認める「賛成する・承認する」。',
    point: '自動詞「賛成する」は **of** が必須（approve **of** the plan）！反対は disapprove of。',
  },
  artificial: {
    tip: 'art-(技術・人工)＋fic(作る)。人の技術で作った「人工の・不自然な」。',
    point: 'AI = Artificial Intelligence。反対語は natural / genuine。',
  },
  aspect: {
    tip: 'a-(〜へ)＋spect(見る)。ある角度から見た「側面・様相・外見」。',
    point: 'every aspect of life（生活のあらゆる面）。perspective（視点）と並べて確認。',
  },
  assess: {
    tip: 'as-(〜に)＋sess(座る＝裁判官が値踏みする)。「評価する・査定する」。',
    point: 'evaluate の硬め同義語。名詞 assessment（評価・アセスメント）。',
  },
  assign: {
    tip: 'as-(〜に)＋sign(印をつける)。名前を書いて「割り当てる・宿題などを課す」。',
    point: '名詞 **assignment**（宿題・任務）。assign A to B / assign 人 to do。',
  },
  assume: {
    tip: 'as-(〜へ)＋sume(取る)。証拠なしにいったん「思い込む・仮定する・（役職を）引き受ける」。',
    point: 'assume that SV（〜と仮定・思い込む）。名詞 **assumption**（前提・思い込み）は評論文頻出！',
  },
  attach: {
    tip: 'at-(〜に)＋tach(留める)。ファイルやラベルをピタッと「添付する・取り付ける」。',
    point: 'attach importance **to** ~（〜を重視する）。attachment（添付ファイル・愛着）。',
  },
  attempt: {
    tip: 'at-(〜へ)＋tempt(試す)。難しいことに「試みる・企てる（動詞・名詞）」。',
    point: '後ろは **to do**（attempt to do）。make an attempt to do でも超頻出。',
  },
  attitude: {
    tip: 'apt-(適性・姿勢)。心や体の構え方＝「態度・考え方」。',
    point: 'attitude **toward(s) / to** ~（〜に対する態度）。altitude（高度）とスペル混同注意！',
  },
  available: {
    tip: 'avail(役に立つ)＋-able。「①手に入る・利用可能 ②（人が）手が空いている」。',
    point: 'Are you available tomorrow?（明日空いてる？）。名詞の後ろから修飾（tickets available）が定番！',
  },
  aware: {
    tip: '「目が開いてハッと認識している」。always 前置詞 **of** とセット！',
    point: 'be aware **of** ~ / be aware **that** SV。名詞 **awareness**（意識・認識）。',
  },
  benefit: {
    tip: 'bene-(良い)＋fit(作る＝do)。良いことをもたらす「利益・恩恵・ためになる」。',
    point: 'benefit **from** ~（〜から恩恵を受ける）vs 他動詞 benefit 人（人のためになる）。',
  },
  brief: {
    tip: '「短くキュッとまとまった」。時間・文章が「短時間の・簡潔な」。',
    point: 'in brief（要するに）。反対は lengthy / detailed。',
  },
  calculate: {
    tip: 'ラテン語の「小石（calculus）＝そろばん玉」から「計算する・見積もる」。',
    point: 'be calculated to do（〜するように意図・設計されている）の意味にも注意！',
  },
  capacity: {
    tip: 'cap-(つかむ・入る)。器や頭に入る最大の「容量・収容力・能力」。',
    point: 'capacity vs ability：capacity は「受け入れる器・潜在力」、ability は「発揮するスキル」。',
  },
  circumstance: {
    tip: 'circum-(周り＝circle)＋st(立つ)。自分の周りに立っている「状況・環境・事情」。',
    point: '通例複数形 **circumstances**！under the circumstances（このような状況では）。',
  },
  collapse: {
    tip: 'col-(一緒に)＋lapse(滑り落ちる)。ドサーッと崩れる「崩壊する・倒れる・急落」。',
    point: '自動詞なので受動態にしない！物理的な建物にも経済・体調にも使える。',
  },
  combine: {
    tip: 'com-(一緒に)＋bi(2つ)。2つ以上のものを「結合させる・兼ね備える」。',
    point: 'combine A **with** B。separate（分離する）の反対。',
  },
  commit: {
    tip: 'com-(完全に)＋mit(送る)。良いことも悪いことも「心を完全に入れる＝①罪を犯す ②専念・約束する」。',
    point: 'commit a crime（罪を犯す）と **commit oneself to ~ing**（〜に専念する・to は前置詞！）の2極を押さえる！',
  },
  communicate: {
    tip: 'com-(共に)＋muni(共有)。情報や気持ちを分かち合う「伝達する・意思疎通する」。',
    point: 'communicate **with** 人（意思疎通）vs 他動詞 communicate 情報 to 人（情報を伝える）。',
  },
  compete: {
    tip: 'com-(共に)＋pete(求める)。同じ賞や市場を奪い合う「競争する」。',
    point: '前置詞セット：compete **with/against** 人 **for** 賞 **in** 競技！名詞 competition。',
  },
  comprehensive: {
    tip: 'com-(全部)＋prehend(つかむ)。全部ギュッと包み込んだ「包括的な・総合的な」。',
    point: '紛らわしい兄弟：**comprehensible**（理解しやすい）vs **comprehensive**（網羅的・包括的）！',
  },
  concentrate: {
    tip: 'con-(共に)＋center(中心)。エネルギーを1つの中心に集める「集中する・濃縮」。',
    point: 'focus と同じく前置詞は **on**（concentrate on ~ing）。名詞 concentration。',
  },
  concept: {
    tip: 'con-(一緒に)＋cept(つかむ)。頭の中でギュッとひとまとめにした「概念・考え方」。',
    point: 'notion（漠然とした観念）より体系的な「概念」。評論文の最重要抽象語。',
  },
  conclude: {
    tip: 'con-(完全に)＋clud(閉じる)。議論をパタンと閉じる「結論づける・終える」。',
    point: '名詞 **conclusion**（in conclusion / draw a conclusion）。',
  },
  conduct: {
    tip: 'con-(共に)＋duct(導く)。先頭に立って引っ張る「①実施する ②案内する ③指揮する ④振る舞い」。',
    point: '動詞はコンダクト（第2音節）、名詞（行為）はコンダクト（第1音節）。conduct a survey（調査実施）。',
  },
  confirm: {
    tip: 'con-(完全に)＋firm(固い)。ぐらつかず固める「確認する・裏付ける」。',
    point: 'confirm that SV / confirm a reservation。conform（規則に従う）と1文字違い注意！',
  },
  conflict: {
    tip: 'con-(互いに)＋flict(打つ)。ぶつかり合う「対立・紛争・矛盾」。',
    point: 'in conflict **with** ~（〜と対立・矛盾している）。',
  },
  confront: {
    tip: 'con-(共に)＋front(額・正面)。問題と額を突き合わせる「直面する・立ち向かう」。',
    point: '他動詞（with 不要）または受身 be confronted **with / by**（直面している）！',
  },
  confuse: {
    tip: 'con-(一緒に)＋fuse(注ぐ)。別々のものを1つに混ぜて「混乱させる・混同する」。',
    point: 'confuse A **with** B（AとBを混同）。人が主語は **confused**、物が主語は **confusing**！',
  },
  conscious: {
    tip: 'con-(共に)＋sci(知る＝science)。自分の中でハッキリ知っている「意識して・気づいている」。',
    point: 'be conscious **of** ~（be aware of と同義）。反対は unconscious（無意識の・気絶した）。',
  },
  consequence: {
    tip: 'con-(完全に)＋sequ(続く＝sequence)。後ろに続いて起きる「結果・重要性」。',
    point: 'as a consequence (of ~)（その結果）。in consequence / of little consequence（重要でない）。',
  },
  consider: {
    tip: '「星をじっくり眺める」が語源！①熟考する ②みなす（consider A B / as B）。',
    point: '後ろは **~ing**（×consider to go → ○consider **going**）！**considerable**（かなりの）と **considerate**（思いやりのある）も絶対区別！',
  },
  consistent: {
    tip: 'con-(共に)＋sist(立つ)。言動がブレずに一緒に立つ「一貫した・矛盾しない」。',
    point: 'be consistent **with** ~。反対は inconsistent（矛盾する）。',
  },
  constitute: {
    tip: 'con-(共に)＋stitute(立てる)。全体を作り上げる「構成する・〜に相当する」。',
    point: 'parts constitute a whole（部品が全体を構成する＝make up）。',
  },
  construct: {
    tip: 'con-(共に)＋struct(積む)。資材を積み上げて「建設する・組み立てる」。',
    point: '形容詞 constructive（建設的な：constructive criticism）。under construction（工事中）。',
  },
  consult: {
    tip: 'con-(共に)＋sult(座る)。専門家や辞書に知恵を仰ぐ「相談する・調べる」。',
    point: '超頻出の他動詞！×consult with a doctor もOKだが基本は **consult a doctor / dictionary**（with 不要！）。',
  },
  consume: {
    tip: 'con-(完全に)＋sume(取る)。最後まで取り込んで「消費する・食べ尽くす」。',
    point: 'consumer（消費者）vs producer（生産者）。time-consuming（時間のかかる）も超頻出！',
  },
  contact: {
    tip: 'con-(共に)＋tact(触れる＝intact)。ピタッと触れる「連絡する・接触」。',
    point: '他動詞なので ×contact **with** him → ○contact him！名詞なら make contact **with** him。',
  },
  contemporary: {
    tip: 'con-(同じ)＋tempor(時＝temp)＋-ary。同じ時代の「現代の・同時代の」。',
    point: 'ancient（古代）の反対。名詞なら「同時代の人」。',
  },
  convenient: {
    tip: 'con-(共に)＋ven(来る)＝集まりやすい「都合がよい・便利な」。',
    point: '最強文法トラップ：**人は主語にできない**！×I am convenient → ○It is convenient **for me**！',
  },
  convert: {
    tip: 'con-(完全に)＋vert(向ける・回転)。ガラリと別物へ「転換・変換・改宗させる」。',
    point: '変化の **into**（convert A into B）。renewable → convert solar energy into electricity。',
  },
  cope: {
    tip: '困難やストレスと取っ組み合って渡り合う「うまく対処する」。',
    point: '自動詞なので **with** が必須（cope **with** stress＝deal with）。',
  },
  correspond: {
    tip: 'co-(互いに)＋respond(返事)。互いに同じ形・手紙を返す「一致する・相当する・文通する」。',
    point: '前置詞 **with**（一致・文通）と **to**（相当・対応）。',
  },
  crucial: {
    tip: 'cruc-(十字路＝cross)。運命の分かれ道にある「極めて重要な・決定的な」。',
    point: 'essential / vital / critical の最上位クラス！前置詞は **to / for**。',
  },
  curious: {
    tip: 'cur-(気にかける＝care)。知りたくてウズウズする「好奇心の強い・奇妙な」。',
    point: 'be curious **about** ~ / **to do**。文脈で「奇妙な（a curious coincidence）」の訳も出る！',
  },
  debate: {
    tip: 'de-(完全に)＋bate(打ち合う)。意見を交わす「討論する・議論」。',
    point: 'discuss と同じく他動詞（about 不要）だが、自動詞 debate about/over もOK。',
  },
  decade: {
    tip: 'deca-(10＝decagon 十角形)。10年間のまとまり「10年」。',
    point: 'century（100年）・millennium（1000年）とセット。in recent decades（ここ数十年で）。',
  },
  defeat: {
    tip: 'de-(打消)＋feat(作る)。相手の作戦を台無しにする「打ち負かす・敗北」。',
    point: '目的語は **相手・チーム**（×win the opponent → ○defeat / beat the opponent！）。',
  },
  demonstrate: {
    tip: 'de-(完全に)＋monstr(見せる＝monster)。はっきり見せて「実証する・実演・デモする」。',
    point: 'show / prove の上位言い換え。科学・データ長文で超頻出！',
  },
  desperate: {
    tip: 'de-(無い)＋sper(希望＝despair)。もう希望が尽きた「必死の・絶望的な」。',
    point: 'be desperate **for** ~ / **to do**（必死で切望している）。名詞 desperation。',
  },
  despite: {
    tip: 'in spite of を1語に圧縮した前置詞！後ろは名詞・動名詞！',
    point: '最強ひっかけ：×despite **of** → ○despite ~（of 不要）！×despite it rained（SV不可→although）。',
  },
  detect: {
    tip: 'de-(剥がす)＋tect(覆い＝protect)。覆いを剥がして「探知する・見破る」。',
    point: 'detective（探偵）の元！センサーで異常や病気を検出する科学文で定番。',
  },
  determine: {
    tip: 'de-(完全に)＋termin(境界・終わり)。境界をビシッと決める「決定する・決心する」。',
    point: 'be determined **to do**（固く決意している）。decide より意思がずっと強い！',
  },
  disappoint: {
    tip: 'dis-(逆)＋appoint(期待通り据える)。期待を裏切って「がっかりさせる」。',
    point: '人が主語は **disappointed**（with/at/in）、物が主語は **disappointing**！',
  },
  discourage: {
    tip: 'dis-(奪う)＋courage(勇気)。やる気・勇気を奪って「落胆させる・思いとどまらせる」。',
    point: '型を絶対ロック：discourage A **from ~ing**（prevent と同じ！）。反対は encourage A to do！',
  },
  distinct: {
    tip: 'dis-(別々に)＋tinct(印)。くっきり分かれた「明確な・別個の」。',
    point: 'be distinct **from** ~（〜とは別個だ）。distinctive（特有の・際立った）とも区別！',
  },
  dominant: {
    tip: 'dom-(家・主人＝dominate)。一番上に立って仕切る「支配的な・優勢な」。',
    point: 'play a dominant role in ~（主導的役割を果たす）。反対は subordinate / recessive。',
  },
  elaborate: {
    tip: 'e-(外へ)＋labor(労働)。手間暇かけて仕上げた「精巧な・念入りな」、動詞で「詳しく述べる」。',
    point: '動詞は elaborate **on** ~（〜を詳しく説明する）で頻出！発音も形容詞と動詞で変化。',
  },
  eliminate: {
    tip: 'e-(外へ)＋limin(敷居＝limit)。敷居の外へ追い出す「排除・撤廃・脱落させる」。',
    point: 'get rid of / rule out の硬い1語言い換え。eliminate waste / poverty。',
  },
  emerge: {
    tip: 'e-(外へ)＋merge(沈む)。水面からスッと浮かび上がる「現れる・明らかになる」。',
    point: '自動詞なので受動態不可！emergence（出現・台頭）。emergency（緊急事態）と混同注意！',
  },
  emphasize: {
    tip: 'en-(中へ)＋phas(示す)。大事な所に太いマーカーを引く「強調する・重視する」。',
    point: '他動詞なので **on 不要**！（×emphasize on → ○emphasize ~）。名詞なら put emphasis **on** ~！',
  },
  enable: {
    tip: 'en-(〜にする)＋able(可能)。能力や条件を与えて「可能にする」。',
    point: '鉄板構文：**enable A to do**（Aが〜できるようにする）。allow / permit の仲間。',
  },
  encounter: {
    tip: 'en-(中で)＋counter(反対・向かい)。正面からバッタリ「偶然出会う・困難に直面する」。',
    point: '他動詞なので ×encounter with → ○encounter a problem！',
  },
  encourage: {
    tip: 'en-(与える)＋courage(勇気)。背中を押して「励ます・奨励する」。',
    point: '型は encourage A **to do**（反対は discourage A **from ~ing**）！',
  },
  engage: {
    tip: 'en-(中へ)＋gage(誓約)。活動や人の中に深く入る「従事する・引きつける・婚約する」。',
    point: 'be engaged **in**（従事）vs be engaged **to** 人（婚約）！engaging（魅力的な）。',
  },
  enhance: {
    tip: '価値・質・評価・魅力を一段高く引き上げる「高める・向上させる」。',
    point: 'improve / boost の評論文向け上品な言い換え。',
  },
  enormous: {
    tip: 'e-(外へ)＋norm(基準＝normal)。普通の基準からはみ出すほど「莫大な・巨大な」。',
    point: 'huge / tremendous と同義。数量・金額・問題など抽象的にもよく使う。',
  },
  essential: {
    tip: 'essence（本質）＋-ial。これがないと成立しない「不可欠な・本質的な」。',
    point: 'It is essential that S **(should) 原形**！前置詞は **to / for**。',
  },
  establish: {
    tip: 'e-＋stabl(安定＝stable)。ぐらつかない土台を作る「設立する・確立する」。',
    point: 'set up の1語言い換え。established（確立された・老舗の）。',
  },
  estimate: {
    tip: '価値や数量をおおまかに「見積もる・推定する」（計算ではなく予測）。',
    point: 'estimate ~ at 金額。動詞・名詞で発音が微妙に変化（名詞は -mit）。',
  },
  evaluate: {
    tip: 'e-(外へ)＋value(価値)。価値を外へ引き出して判定する「評価する」。',
    point: 'assess と同義。名詞 evaluation（評価）。',
  },
  evident: {
    tip: 'e-(外へ)＋vid(見る＝video)。誰の目にも見えて「明らかな」。',
    point: 'obvious / apparent と同義。名詞 **evidence**（証拠＝不可算！）は ×an evidence！',
  },
  evolve: {
    tip: 'e-(外へ)＋volv(巻く)。巻き物がほどけていくように「進化する・発展する」。',
    point: 'evolve **from** A **into** B（AからBへ進化）。名詞 evolution。',
  },
  exaggerate: {
    tip: 'ex-(外へ)＋agger(積み上げる)。実際以上に話を盛る「誇張する・大げさに言う」。',
    point: '反対は understate（控えめに言う）。スペルは **g が2つ**！',
  },
  exceed: {
    tip: 'ex-(外へ)＋ceed(行く)。制限ラインを飛び出す「超える・上回る」。',
    point: '他動詞（over 不要！）。形容詞 **excessive**（過度な）も合わせて暗記。',
  },
  exhaust: {
    tip: 'ex-(完全に)＋haust(汲み出す)。中身をゼロまで汲み尽くす「使い果たす・疲れ果てさせる」。',
    point: '人なら **exhausted**（くたくた）、活動なら **exhausting**（骨が折れる）。',
  },
  expand: {
    tip: 'ex-(外へ)＋pand(広げる)。風船のように四方へ「拡大・膨張する」。',
    point: 'extend（期間・距離を伸ばす）と区別！反対は contract / shrink（縮小）。',
  },
  expose: {
    tip: 'ex-(外へ)＋pose(置く)。守られた場所から外へ置く「さらす・暴露する」。',
    point: '受身 be exposed **to** ~（〜にさらされる）が科学・文化長文で超頻出！',
  },
  extend: {
    tip: 'ex-(外へ)＋tend(伸ばす)。線や期間を先へ「延長する・差し伸べる」。',
    point: 'extend the deadline（締切延長）。expand（体積・事業を膨らます）と対比！',
  },
  factor: {
    tip: 'fact(作る)。結果を形作る部品「要因・要素」。',
    point: 'a key / decisive factor **in** ~ing（〜の重要要因）。',
  },
  familiar: {
    tip: 'family（家族）と同じ語源！主語が **人** か **物** かで前置詞が反転！',
    point: '入試鉄板：**人** be familiar **with** 物 ↔ **物** be familiar **to** 人！',
  },
  flexible: {
    tip: 'flex(曲げる)＋-ible。折れずにしなやかに曲がる「柔軟な・融通の利く」。',
    point: '反対は rigid / inflexible（硬直した）。a flexible schedule。',
  },
  focus: {
    tip: '元は「炉・中心点」。光や注意を1点に集める「集中する・焦点」。',
    point: '自動詞 focus **on** ~。名詞は focus of attention / put focus on ~。',
  },
  forgive: {
    tip: 'for-(完全に)＋give(手放す)。怒りを手放して「許す」。',
    point: 'forgive **人 for 理由**（×forgive 理由 to 人）！forgive - forgave - forgiven。',
  },
  former: {
    tip: '「2つのうちの前者／かつての・元の」。',
    point: '絶対対比：the **former**（前者）↔ the **latter**（後者）！later（後で）とスペル区別。',
  },
  fundamental: {
    tip: 'fund-(底・基礎＝foundation)。建物の土台そのもの「根本的な・基本的な」。',
    point: 'basic の硬めの言い換え。fundamental rights（基本的人権）。',
  },
  generate: {
    tip: 'gen-(生み出す＝gene)。電気・熱・雇用・利益などを「生み出す・発生させる」。',
    point: 'produce / create の科学・経済版。名詞 generation（世代・発電）。',
  },
  genuine: {
    tip: 'gen-(生まれながらの)。偽りやメッキがない「本物の・心からの」。',
    point: 'authentic と同義。反対は fake / artificial。',
  },
  gradual: {
    tip: 'grad-(歩み＝grade)。階段を1段ずつ上るような「徐々 の・緩やかな」。',
    point: '副詞 **gradually**（by degrees と同義）。反対は sudden / abrupt / rapid。',
  },
  guarantee: {
    tip: '品質や成功を責任もって「保証する・請け合う」。',
    point: '動詞・名詞どちらも同じ形。×guarentee → 正しく **guar-an-tee**。',
  },
  identify: {
    tip: 'ident-(同一＝identical)＋-ify。一致するものを見つける「特定する・身元確認・同一視する」。',
    point: 'identify A **with** B（同一視）／identify **with** 人（人に共感する）。',
  },
  ignore: {
    tip: 'i-(否定)＋gnor(知る＝know)。知らないふりをして「無視する」。',
    point: '派生語に超注意：**ignorant**（無知な・of と組む）は「無視する人」ではない！',
  },
  illustrate: {
    tip: 'il-(中へ)＋lustr(光を当てる)。光を当てて分かりやすくする「説明する・例示する・挿絵を入れる」。',
    point: '長文の「具体例を使って示す」では demonstrate / exemplify と同義！',
  },
  impact: {
    tip: 'im-(中へ)＋pact(打つ)。ドンッとぶつかる「影響・衝撃」。',
    point: '前置詞は **on**（have a major impact **on** ~）。effect / influence と同型！',
  },
  imply: {
    tip: 'im-(中に)＋ply(折り畳む)。言葉のひだの中に隠す「ほのめかす・暗示する」。',
    point: 'infer（読み手が推測する）↔ imply（話し手がほのめかす）の方向対比は超頻出！',
  },
  infer: {
    tip: 'in-(中へ)＋fer(運ぶ)。データや行間から「推測する・結論を引き出す」。',
    point: 'infer A **from** B。話し手の imply ↔ 聞き手・読み手の **infer**！',
  },
  influence: {
    tip: 'in-(中に)＋flu(流れる＝fluid)。気づかぬうちに流れ込む「影響・影響を与える」。',
    point: '名詞は **on**（have influence **on** ~）、動詞は他動詞（on 不要！）。',
  },
  inevitable: {
    tip: 'in-(否定)＋e-(外へ)＋vit(避ける)。避けて通ることができない「不可避の・避けられない」。',
    point: 'unavoidable の上位言い換え。副詞 inevitably（必然的に）。',
  },
  inform: {
    tip: 'in-(中に)＋form(形)。頭の中に知識を形づくる「知らせる・通知する」。',
    point: '型は **inform A(人) of B(内容)**（×inform A B）。keep me informed（随時連絡して）。',
  },
  insist: {
    tip: 'in-(上に)＋sist(立つ)。同じ主張の上に踏ん張る「主張する・言い張る」。',
    point: '要求なら that S **(should) 原形**、事実の主張なら普通の時制！前置詞は **on**（insist on ~ing）。',
  },
  intend: {
    tip: 'in-(〜へ)＋tend(伸ばす)。目的の方へ気持ちを向ける「意図する・つもりだ」。',
    point: 'intend **to do**。be intended **for** 人（〜向けに作られている）が超頻出！',
  },
  interpret: {
    tip: 'inter-(間)＋pret(価値を伝える)。2つの言葉や意図の間をつなぐ「解釈する・通訳する」。',
    point: 'translate（文字通り翻訳）vs interpret（意味・真意を解釈／口頭通訳）。',
  },
  investigate: {
    tip: 'in-(中)＋vestig(足跡)。足跡をたどって真相を探る「調査する」。',
    point: '他動詞（×investigate into）！句動詞なら **look into**。',
  },
  isolate: {
    tip: 'isola（島＝island）から来た「島のように切り離す＝孤立させる・隔離する」。',
    point: 'be isolated **from** ~。isolated area（孤立・へんぴな地域）。',
  },
  justify: {
    tip: 'just(正しい)＋-ify(化する)。「それは正しかったと弁明・正当化する」。',
    point: 'justify one\'s action / decision。評論文で「自己正当化」を議論するときに定番。',
  },
  keen: {
    tip: '刃物のように「鋭い」から「熱心な・大好きな」。',
    point: 'be keen **on** ~ing（夢中だ）／be keen **to do**（〜したがっている）。',
  },
  literal: {
    tip: 'liter-(文字＝letter)。文字の通りの「文字通りの・比喩でない」。',
    point: '超重要3兄弟：literal（文字通りの）vs literary（文学の）vs literate（読み書きできる）！',
  },
  literary: {
    tip: '文学（literature）の形容詞＝「文学の・文学的な」。',
    point: 'literary works（文学作品）。literal（文字通り）と混同しないこと！',
  },
  literate: {
    tip: '文字の読み書きができる「リテラシーのある」。反対は illiterate（非識字の）。',
    point: 'computer-literate（PCを使いこなせる）など現代語でも大活躍！',
  },
  mature: {
    tip: '果実が十分に熟した「成熟した・大人の」。反対は immature（未熟な）。',
    point: 'ripe（果物）だけでなく人間・社会・市場の精神的・構造的成熟にも使う。',
  },
  measure: {
    tip: '「物差しで測る」→動詞「測定する・講じる」、名詞「尺度・対策（複数 measures）」。',
    point: '②の **take measures to do（対策を講じる）** は長文・英作文の超重要コロケーション！',
  },
  modify: {
    tip: 'mod-(型)＋-ify(化)。少しだけ型を変える「修正する・少し変更する・修飾する」。',
    point: 'radically change ではなく「微調整・改良」のニュアンス。',
  },
  neglect: {
    tip: 'neg-(否定)＋lect(集める＝collect)。すべきことを拾わず放置する「怠る・無視する・軽視する」。',
    point: 'neglect to do（うっかり／怠って〜しない）。形容詞 negligent（怠慢な）。',
  },
  notion: {
    tip: 'not-(知る＝note)。頭の中に浮かぶ「観念・漠然とした考え」。',
    point: 'idea のやや硬い言い換え。reject the notion that SV の形で評論文定番！',
  },
  object: {
    tip: 'ob-(向かって)＋ject(投げる)。名詞は「物体・目的・対象」、動詞は「反対する」。',
    point: '動詞（反対）は第2音節強勢＋前置詞 **to**（×object to go → ○object to **going**）！',
  },
  obtain: {
    tip: 'ob-(〜へ)＋tain(保つ)。努力や手続きで自分の手に「手に入れる・得る」。',
    point: 'get のフォーマルな言い換え。acquire（習得）より手続き・取得のイメージ。',
  },
  obvious: {
    tip: 'ob-(目の前に)＋vi(道＝via)。道の上に転がって誰の目にも「明らかな」。',
    point: 'evident / apparent と同義。文頭 **Obviously,**（明らかに）は筆者の断定サイン。',
  },
  occur: {
    tip: 'oc-(〜へ)＋cur(走る)。ふいに目の前に走り込んでくる「起こる・心に浮かぶ」。',
    point: '自動詞なので **受動態不可**！**It occurred to me that SV**（ふと思いついた）が超頻出！',
  },
  originate: {
    tip: 'origin（起源）＋-ate。「〜に起源を持つ・発祥する」。',
    point: 'originate **in / from** ~（be derived from と同義）。',
  },
  participate: {
    tip: 'part(部分)＋cip(取る)＝take part in の1語化！「参加する」。',
    point: '自動詞なので **in** が必須。参加者は participant（-ant）。',
  },
  perceive: {
    tip: 'per-(通り抜けて)＋ceive(つかむ)。五感や頭でグッとつかみ取る「知覚する・認識する」。',
    point: 'perceive A **as** B（AをBと捉える）。名詞 perception（知覚・認識）。',
  },
  permit: {
    tip: 'per-(通り抜けて)＋mit(送る)。ゲートを通してやる「許可する」（公式・規則）。',
    point: 'allow と同じく permit 人 **to do** / permit **~ing**。名詞は第1音節強勢（許可証）。',
  },
  perspective: {
    tip: 'per-(突き抜けて)＋spect(見る)。透視画法のように遠くまで見通す「視点・観点・遠近法」。',
    point: 'from a ~ perspective（〜の視点から）。point of view の硬い言い換え！',
  },
  phenomenon: {
    tip: 'ギリシャ語の「目に見えるもの」。自然や社会の「現象・すごい出来事」。',
    point: '超有名な不規則複数形：単数 **phenomenon** → 複数 **phenomena**！',
  },
  potential: {
    tip: 'pot-(力＝power)。まだ表に出ていない秘めた力「潜在的な・可能性」。',
    point: 'potential danger（潜在的危険）。名詞でも have great potential（大きな可能性がある）。',
  },
  precise: {
    tip: 'pre-(前もって)＋cise(切る＝cut)。余計な部分を切り落とした「正確な・精密な」。',
    point: 'exact と近い。副詞 **precisely**（まさにその通り・正確に）。',
  },
  predict: {
    tip: 'pre-(前に)＋dict(言う＝dictionary)。起こる前に言い当てる「予測・予言する」。',
    point: '名詞 prediction。unpredictable（予測不能な）も頻出！',
  },
  prejudice: {
    tip: 'pre-(前に)＋jud(判断＝judge)。調べる前に決めてしまう「偏見・先入観」。',
    point: 'prejudice **against** ~（〜に対する偏見）。bias と同義！',
  },
  priority: {
    tip: 'prior（より前の）＋-ity。一番前に並べるべき「優先事項・優先権」。',
    point: 'give priority **to** ~（〜を優先する）。take priority over ~（より優先される）。',
  },
  promote: {
    tip: 'pro-(前へ)＋mote(動かす)。前・上へと押し上げる「促進する・昇進させる・販促する」。',
    point: 'promote health / understanding（促進）。be promoted to manager（昇進）。',
  },
  proportion: {
    tip: 'pro-(前に)＋portion(部分)。全体の中での部分の大きさ「割合・比率・釣り合い」。',
    point: 'in proportion **to** ~（〜に比例して）。a large proportion of ~。',
  },
  prospect: {
    tip: 'pro-(前へ)＋spect(見る)。先の景色を見通す「見通し・見込み・展望」。',
    point: 'prospect **of** ~ing（〜する見込み）。long-term prospects（長期見通し）。',
  },
  pursue: {
    tip: 'pur-(前へ)＋sue(追う)。ゴールや夢を諦めず追いかける「追求する・追跡する」。',
    point: '名詞 **pursuit**（スペル u が1つ減る！in pursuit of）。',
  },
  qualify: {
    tip: 'qual-(性質・質)＋-ify。基準を満たす「資格がある・適格にする」。',
    point: 'be qualified **for**（〜の資格がある）／**to do**。名詞 qualification。',
  },
  rare: {
    tip: 'めったに起きない「まれな・珍しい」（ステーキはレア）。',
    point: '副詞 **rarely** は準否定語！文頭で倒置：Rarely do we see ~.。',
  },
  relevant: {
    tip: 're-(再び)＋lev(持ち上げる)。今の話題に直接関係して浮かび上がる「関連のある・適切な」。',
    point: '前置詞は **to**（be relevant **to** ~）。反対は irrelevant（無関係な）。',
  },
  reluctant: {
    tip: 're-(後ろへ)＋luct(格闘)。気が引けて後ずさりする「気の進まない・渋っている」。',
    point: 'be reluctant **to do**（反対は be willing to do）。',
  },
  reputation: {
    tip: 're-(何度も)＋put(考える＝compute)。周りから繰り返し語られる「評判・名声」。',
    point: 'have a reputation **for** ~（〜で評判がある）。fame（名声）より良い/悪い両方使える。',
  },
  resolve: {
    tip: 're-(完全に)＋solve(解く)。もつれた問題を解きほぐす「解決する・決意する」。',
    point: 'solve よりフォーマル。名詞 resolution（決議・決意・解決）。',
  },
  respond: {
    tip: 're-(返す)＋spond(約束)。ボールを打ち返す「返答する・反応する」。',
    point: '自動詞なので **to** が必須（respond **to** ~）。reply と同じ！',
  },
  restore: {
    tip: 're-(元に)＋store(戻す)。傷んだものを元の状態へ「修復・回復させる」。',
    point: 'restore peace / order / health（平和・秩序・健康を回復）。',
  },
  restrict: {
    tip: 're-(後ろへ)＋strict(縛る)。枠の中に縛り付けて「制限・限定する」。',
    point: 'restrict A **to** B（limit / confine と同じ仲間！）。',
  },
  reveal: {
    tip: 're-(戻す)＋veal(ベール＝veil)。カーテン（ベール）を取って「明らかにする・暴露する」。',
    point: '反対は conceal（隠す）。bring ~ to light の1語言い換え。',
  },
  reverse: {
    tip: 're-(後ろ)＋verse(向ける)。前後・表裏をクルッとひっくり返す「逆にする・撤回」。',
    point: 'reverse the trend（傾向を逆転）。反対は maintain。',
  },
  scarce: {
    tip: '資源や機会が足りなくて「乏しい・まれな」。',
    point: '副詞 **scarcely** は準否定語（「ほとんど〜ない」＝hardly / barely）！',
  },
  significant: {
    tip: 'sign(印・意味)＋fic(作る)。無視できない意味を持つ「重要な・かなりの（統計・量）」。',
    point: '長文では「a significant increase（**大幅な**増加）」の数量訳も超頻出！',
  },
  simulate: {
    tip: 'simil-(同じ＝similar)。本物そっくりに再現する「模擬実験する・真似る」。',
    point: '**stimulate**（刺激する）と1文字違い！t があると刺激、なしだと模擬。',
  },
  stimulate: {
    tip: '尖った棒でツンツン突くのが語源＝「刺激する・活性化する」。',
    point: 'simulate（模擬）と超紛らわしい！stimulate the economy / curiosity。',
  },
  specific: {
    tip: '種（species）のように1点に絞り込んだ「具体的な・特定の」。',
    point: '反対は general / vague。副詞 **specifically**（具体的に言うと）。',
  },
  strategy: {
    tip: 'ギリシャ語の「将軍の術」。全体を見渡して勝つ「戦略・計画」。',
    point: '名詞 strategy → 形容詞 strategic（戦略的な）。',
  },
  strict: {
    tip: 'ピンと張って緩みがない「厳しい・厳格な」。',
    point: 'be strict **with** 人 / **about** 規則。strictly speaking（厳密に言えば）。',
  },
  submit: {
    tip: 'sub-(下へ)＋mit(送る)。上役や先生の下へ差し出す「提出する・屈服する」。',
    point: '他動詞（提出する：submit a report）vs 自動詞 **submit to**（屈する・従う）。',
  },
  substantial: {
    tip: 'substance(中身)＋-ial。中身がズッシリ詰まった「かなりの・実質的な」。',
    point: 'considerable / significant と並ぶ「大幅な・かなりの」の超頻出上位語！',
  },
  substitute: {
    tip: 'sub-(代わりに)＋stitute(置く)。Bの代わりにAを置く「代用する・代替品」。',
    point: '最強ひっかけ：substitute **A(新) for B(旧)** ↔ replace **B(旧) with A(新)**！',
  },
  sufficient: {
    tip: 'suf-(下に)＋fic(作る)。足りている「十分な」。enough の硬め表現。',
    point: 'insufficient（不十分な）もセット！名詞 sufficiency。',
  },
  survive: {
    tip: 'sur-(超えて)＋vive(生きる)。困難や他者を超えて「生き残る」。',
    point: '他動詞（×survive from the accident → ○survive the accident！）。',
  },
  switch: {
    tip: 'カチッと切り替える「切り替える・交換する」。',
    point: 'switch **from** A **to** B（AからBへ切り替える）。',
  },
  temporary: {
    tip: 'tempor-(時間)＋-ary。限られた時間だけの「一時的な」。',
    point: '反対語は **permanent**（永久的な）！contemporary（同時代）と混同注意。',
  },
  tend: {
    tip: '「ある方向へグッと傾く」→「〜する傾向がある・世話をする」。',
    point: 'tend **to do**（傾向がある）＝have a **tendency** to do。',
  },
  thorough: {
    tip: 'through（通り抜ける）と同じ語源！端から端まで抜かりない「徹底的な」。',
    point: 'スペル超注意：thorough（徹底的な・サーロウ）vs through（通り抜けて・スルー）！',
  },
  tolerate: {
    tip: '重い荷物をじっと持ちこたえる「我慢する・容認する」。',
    point: 'put up with（No.501）の1語版。後ろは名詞・動名詞。tolerant（寛容な・of と組む）。',
  },
  transform: {
    tip: 'trans-(越えて)＋form(形)。見た目や本質を別物に変える「変形・変革する」。',
    point: '変化の **into**：transform A **into** B。',
  },
  transition: {
    tip: 'trans-(越えて)＋it(行く＝exit)。ある状態から別の状態への「移行・過渡期」。',
    point: 'transition **from** A **to** B。in transition（移行期にある）。',
  },
  ultimate: {
    tip: 'いちばん遠くの端まで行った「究極の・最終的な」。',
    point: '副詞 **ultimately**（結局は＝eventually / in the end）。',
  },
  undergo: {
    tip: 'under-(下で)＋go(行く)。変化や試練をくぐり抜ける「経験する・受ける」。',
    point: '不規則変化：undergo - underwent - undergone。手術・検査・変化と組む超頻出語！',
  },
  unique: {
    tip: 'uni-(1つ)。世界にたった1つしかない「独特の・唯一の」。',
    point: 'be unique **to** ~（〜に特有の）。peculiar to と同じ前置詞 **to**！',
  },
  urge: {
    tip: '背中を強く押して「強く促す・切望する・衝動」。',
    point: 'urge 人 **to do** / urge that S **(should) 原形**。形容詞 urgent（緊急の）。',
  },
  utilize: {
    tip: 'ut-(使う＝use)。眠っている資源をフルに「活用する」。',
    point: 'make use of / take advantage of のフォーマル1語版。',
  },
  valid: {
    tip: 'val-(価値・力＝value)。しっかり効力と筋が通っている「有効な・妥当な」。',
    point: '反対は invalid（無効な・発音インヴァリッド）。a valid argument / passport。',
  },
  vary: {
    tip: '「いろいろに変わる・異なる」。名詞は variety、形容詞 various。',
    point: 'vary **from** A **to** B（AからBまで様々だ）。vary **with / depending on**（〜によって変わる）。',
  },
  violate: {
    tip: '法律・規則・権利を力ずくで踏み越える「違反する・侵害する」。',
    point: 'abide by / comply with（守る）の反対。名詞 violation（違反）。',
  },
  virtual: {
    tip: 'virtue（力）から「①事実上の・実質的な ②仮想の（VR）」。',
    point: '評論文では副詞 **virtually**＝「**ほとんど・事実上**（＝almost）」の訳が圧倒的に頻出！',
  },
  vital: {
    tip: 'vit-(命＝vitamin)。命に関わるほど「極めて重要な・不可欠な」。',
    point: 'essential / crucial と同義。前置詞は **to / for**。',
  },
  vivid: {
    tip: 'viv-(生き生きした＝survive)。目の前に浮かぶほど「鮮やかな・生き生きした」。',
    point: 'vivid memory / imagination / description が定番コロケーション。',
  },
  vulnerable: {
    tip: 'vulner-(傷＝wound)。傷つきやすく守りが薄い「脆弱な・影響を受けやすい」。',
    point: 'be vulnerable **to** ~（to は前置詞！）。環境・健康・セキュリティ長文の超重要語。',
  },
  withdraw: {
    tip: 'with-(後ろ・離れて)＋draw(引く)。後ろに引く「①撤退する ②お金を引き出す ③発言を撤回」。',
    point: 'withdraw **from** ~。不規則変化：withdraw - withdrew - withdrawn。',
  },
};

export function getCustomWordTip(word: string): CustomWordTip | null {
  const key = word
    .toLowerCase()
    .replace(/\*\*/g, '')
    .replace(/[^a-z\s-]/g, '')
    .trim();
  if (!key) return null;
  return WORD_TIPS[key] || null;
}
