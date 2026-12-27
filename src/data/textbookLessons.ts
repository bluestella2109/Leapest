import { TextbookLesson } from '../utils/textbookStorage';

export interface TextbookSummary {
  summaryEn: string;
  summaryJp: string;
  keyPoints: string[];
}

export interface TextbookKeyPhrase {
  phrase: string;
  meaning: string;
  exampleEn: string;
}

export interface TextbookVerbFormQuestion {
  id: string;
  sentenceWithBlank: string;
  baseVerb: string;
  answer: string;
  altAnswers?: string[];
  choices: string[];
  hint: string;
  jp: string;
  explanation: string;
  fullSentence: string;
}

export interface BuiltInTextbookLesson extends TextbookLesson {
  isBuiltIn: true;
  lessonNumber: number;
  sectionNumber: number;
  lessonTitle: string;
  summary: TextbookSummary;
  keyPhrases: TextbookKeyPhrase[];
  verbFormQuestions: TextbookVerbFormQuestion[];
}

/**
 * Built-in textbook passages organized by Lesson and Section.
 * New lessons/sections (through Lesson 10+) can be appended cleanly here.
 */
export const BUILT_IN_TEXTBOOK_LESSONS: BuiltInTextbookLesson[] = [
  {
    id: 'builtin_l9_s3',
    isBuiltIn: true,
    lessonNumber: 9,
    sectionNumber: 3,
    lessonTitle: 'Our Lost Friend',
    title: 'Lesson 9 Our Lost Friend — Section 3',
    unit: 'Section 3',
    source: 'Lesson 9 Our Lost Friend',
    createdAt: 1735116000000,
    updatedAt: 1735116000000,
    customMarkers: [],
    completedSentenceIds: [],
    paragraphs: [
      {
        id: 'l9s3_p1',
        heading: 'Paragraph 1',
        sentences: [
          {
            id: 'l9s3_p1_s1',
            en: 'The British Museum welcomed the delegation and discussed their proposal.',
            slashEn: 'The British Museum / welcomed the delegation / and discussed their proposal.',
            jp: '大英博物館は代表団を歓迎し、彼らの提案について話し合った。',
            svocmPattern: 'S + V₁ + O₁ and V₂ + O₂（第3文型の並列）',
            svocm: [
              { text: 'The British Museum', role: 'S' },
              { text: 'welcomed', role: 'V', sub: 'V₁' },
              { text: 'the delegation', role: 'O', sub: 'O₁' },
              { text: 'and', role: 'Conj' },
              { text: 'discussed', role: 'V', sub: 'V₂' },
              { text: 'their proposal.', role: 'O', sub: 'O₂' },
            ],
            svocmNote: '共通の主語 The British Museum に対して過去形動詞 welcomed と discussed が and で並列されています。discuss は他動詞なので about は不要です。',
          },
          {
            id: 'l9s3_p1_s2',
            en: "In the end, the museum offered to let Hoa Hakananai'a return, but only as a loan.",
            slashEn: "In the end, / the museum offered / to let Hoa Hakananai'a return, / but only as a loan.",
            jp: '結局、博物館はホア・ハカナナイアの返還を申し出たが、それはあくまで貸し出しという形でのみだった。',
            note: 'let + O + 原形「Oを〜させる（返還させる）」 / as a loan「貸し出しとして」',
            svocmPattern: 'M, S + V + O（不定詞内に使役第5文型）, Conj M',
            svocm: [
              { text: 'In the end,', role: 'M' },
              { text: 'the museum', role: 'S' },
              { text: 'offered', role: 'V' },
              {
                text: "to let Hoa Hakananai'a return,",
                role: 'O',
                sub: '不定詞句（使役第5文型）',
                children: [
                  { text: 'to let', role: 'V', roleLabel: "V'", sub: '使役' },
                  { text: "Hoa Hakananai'a", role: 'O', roleLabel: "O'" },
                  { text: 'return,', role: 'C', roleLabel: "C'", sub: '原形' },
                ],
              },
              { text: 'but', role: 'Conj' },
              { text: 'only as a loan.', role: 'M', sub: '省略: (return) only as a loan' },
            ],
            svocmNote: "offer の目的語 O が不定詞句 to let ~ return です。その内部は使役動詞 let + 目的語 Hoa Hakananai'a + 原形不定詞 return の第5文型です。",
          },
          {
            id: 'l9s3_p1_s3',
            en: 'They refused to give it back permanently.',
            slashEn: 'They refused / to give it back permanently.',
            jp: '彼らはそれを永久に返すことは拒否した。',
            note: 'refuse to do「〜することを拒む」 / give back「返す・返還する」',
            svocmPattern: 'S + V + O（第3文型・to不定詞目的語）',
            svocm: [
              { text: 'They', role: 'S' },
              { text: 'refused', role: 'V' },
              {
                text: 'to give it back permanently.',
                role: 'O',
                sub: '不定詞句',
                children: [
                  { text: 'to give', role: 'V', roleLabel: "V'" },
                  { text: 'it', role: 'O', roleLabel: "O'" },
                  { text: 'back', role: 'M', roleLabel: "M'" },
                  { text: 'permanently.', role: 'M', roleLabel: "M'" },
                ],
              },
            ],
            svocmNote: 'refuse は目的語に to不定詞を取ります。代名詞 it は動詞 give と副詞 back の間に置かれます。',
          },
        ],
      },
      {
        id: 'l9s3_p2',
        heading: 'Paragraph 2',
        sentences: [
          {
            id: 'l9s3_p2_s1',
            en: "The museum did not deny that the moai had been taken without the islanders' permission, so why didn't they immediately agree to return it?",
            slashEn: "The museum did not deny / that the moai had been taken / without the islanders' permission, / so why didn't they immediately agree / to return it?",
            jp: '博物館は、そのモアイ像が島民の許可なく持ち去られたことを否定しなかった。それなら、なぜすぐに返還に同意しなかったのだろうか。',
            note: 'had been taken は過去完了の受動態（否定しなかった時点より前に持ち去られていた）',
            svocmPattern: 'S + V + O(that節), Conj M + aux + S + M + V + O(不定詞)?',
            svocm: [
              { text: 'The museum', role: 'S' },
              { text: 'did not deny', role: 'V' },
              {
                text: "that the moai had been taken without the islanders' permission,",
                role: 'O',
                sub: '名詞節（that節）',
                children: [
                  { text: 'that', role: 'Conj', roleLabel: '接' },
                  { text: 'the moai', role: 'S', roleLabel: "S'" },
                  { text: 'had been taken', role: 'V', roleLabel: "V'", sub: '過去完了受動' },
                  { text: "without the islanders' permission,", role: 'M', roleLabel: "M'" },
                ],
              },
              { text: 'so', role: 'Conj', sub: '等位接続詞' },
              { text: 'why', role: 'M', sub: '疑問副詞' },
              { text: "didn't", role: 'V', sub: '助動詞' },
              { text: 'they', role: 'S' },
              { text: 'immediately', role: 'M' },
              { text: 'agree', role: 'V' },
              {
                text: 'to return it?',
                role: 'O',
                sub: '不定詞句',
                children: [
                  { text: 'to return', role: 'V', roleLabel: "V'" },
                  { text: 'it?', role: 'O', roleLabel: "O'" },
                ],
              },
            ],
            svocmNote: '前半の that節は deny の目的語 O。節内は過去（did not deny）よりさらに前の出来事を表す過去完了受動態 had been taken です。後半は疑問文で、to return it が agree の目的語 O です。',
          },
        ],
      },
      {
        id: 'l9s3_p3',
        heading: 'Paragraph 3',
        sentences: [
          {
            id: 'l9s3_p3_s1',
            en: 'From the point of view of the museum, there are good reasons to keep the statue.',
            slashEn: 'From the point of view of the museum, / there are good reasons / to keep the statue.',
            jp: '博物館の観点からすれば、その像を保管しておくもっともな理由がある。',
            note: 'from the point of view of ~「〜の観点から」',
            svocmPattern: 'M, there + V + S + M(不定詞)',
            svocm: [
              { text: 'From the point of view of the museum,', role: 'M', sub: '前置詞句' },
              { text: 'there', role: 'M', sub: '誘導副詞' },
              { text: 'are', role: 'V' },
              { text: 'good reasons', role: 'S', sub: '真主語（複数）' },
              { text: 'to keep the statue.', role: 'M', sub: '不定詞形容詞的用法 → reasons修飾' },
            ],
            svocmNote: 'There are ~ の存在文。真主語は複数の good reasons なので動詞は are。to keep the statue は reasons を後ろから修飾しています。',
          },
          {
            id: 'l9s3_p3_s2',
            en: 'Since Easter Island does not have the security and controlled environmental conditions that the British Museum has, the statue is safer in London.',
            slashEn: 'Since Easter Island does not have / the security and controlled environmental conditions / that the British Museum has, / the statue is safer in London.',
            jp: 'イースター島には大英博物館が備えているような警備や管理された環境条件がないため、その像はロンドンにある方が安全である。',
            note: 'since「〜なので（理由）」 / that は目的格の関係代名詞',
            svocmPattern: 'M(理由の副詞節), S + V + C + M（主節は第2文型）',
            svocm: [
              {
                text: 'Since Easter Island does not have the security and controlled environmental conditions that the British Museum has,',
                role: 'M',
                sub: '理由の副詞節',
                children: [
                  { text: 'Since', role: 'Conj', roleLabel: '接' },
                  { text: 'Easter Island', role: 'S', roleLabel: "S'" },
                  { text: 'does not have', role: 'V', roleLabel: "V'" },
                  {
                    text: 'the security and controlled environmental conditions that the British Museum has,',
                    role: 'O',
                    roleLabel: "O'",
                    sub: '関係代名詞節を含む',
                    children: [
                      { text: 'the security and controlled environmental conditions', role: 'O', roleLabel: '先行詞' },
                      {
                        text: 'that the British Museum has,',
                        role: 'M',
                        roleLabel: "M'",
                        sub: '目的格関係代名詞節',
                        children: [
                          { text: 'that', role: 'O', roleLabel: "O''" },
                          { text: 'the British Museum', role: 'S', roleLabel: "S''" },
                          { text: 'has,', role: 'V', roleLabel: "V''" },
                        ],
                      },
                    ],
                  },
                ],
              },
              { text: 'the statue', role: 'S' },
              { text: 'is', role: 'V' },
              { text: 'safer', role: 'C' },
              { text: 'in London.', role: 'M' },
            ],
            svocmNote: 'Since 節全体が主節を修飾する理由の副詞節 M。節中の that は目的格の関係代名詞で、先行詞 the security and controlled environmental conditions を修飾しています。',
          },
          {
            id: 'l9s3_p3_s3',
            en: 'The statue can now be seen by many more people than on a remote island.',
            slashEn: 'The statue can now be seen / by many more people / than on a remote island.',
            jp: 'その像は現在、遠く離れた島にある場合よりもはるかに多くの人々に見てもらうことができる。',
            note: 'many more ~「はるかに多くの〜（比較級の強調 many）」',
            svocmPattern: 'S + aux + M + V(受動) + M + M(比較)',
            svocm: [
              { text: 'The statue', role: 'S' },
              { text: 'can', role: 'V', sub: '助動詞' },
              { text: 'now', role: 'M' },
              { text: 'be seen', role: 'V', sub: '受動態' },
              { text: 'by many more people', role: 'M', sub: '行為者・manyで比較級強調' },
              { text: 'than on a remote island.', role: 'M', sub: '比較: (it can be seen) on ~' },
            ],
            svocmNote: '助動詞 can + 受動態 be seen。than の後ろには (it can be seen) by people が省略されており、in London と on a remote island を対比しています。',
          },
          {
            id: 'l9s3_p3_s4',
            en: 'Scholars have easier access to the statue.',
            slashEn: 'Scholars have easier access / to the statue.',
            jp: '学者たちはその像により簡単にアクセスできる。',
            note: 'have access to ~「〜に利用できる・近づける」',
            svocmPattern: 'S + V + O + M（第3文型）',
            svocm: [
              { text: 'Scholars', role: 'S' },
              { text: 'have', role: 'V' },
              { text: 'easier access', role: 'O' },
              { text: 'to the statue.', role: 'M', sub: '前置詞句 → access修飾' },
            ],
            svocmNote: 'access は不可算名詞で「利用・接近」。to the statue は名詞 access を修飾する形容詞句の働きをします。',
          },
          {
            id: 'l9s3_p3_s5',
            en: 'Moreover, some people argue that the moai deserves to be a world heritage object.',
            slashEn: 'Moreover, / some people argue / that the moai deserves / to be a world heritage object.',
            jp: 'さらに、そのモアイ像は世界遺産級の文化財であるに値すると主張する人もいる。',
            note: 'deserve to do「〜するに値する」',
            svocmPattern: 'M, S + V + O(that節)',
            svocm: [
              { text: 'Moreover,', role: 'M' },
              { text: 'some people', role: 'S' },
              { text: 'argue', role: 'V' },
              {
                text: 'that the moai deserves to be a world heritage object.',
                role: 'O',
                sub: '名詞節（that節）',
                children: [
                  { text: 'that', role: 'Conj', roleLabel: '接' },
                  { text: 'the moai', role: 'S', roleLabel: "S'" },
                  { text: 'deserves', role: 'V', roleLabel: "V'" },
                  {
                    text: 'to be a world heritage object.',
                    role: 'O',
                    roleLabel: "O'",
                    sub: '不定詞句',
                    children: [
                      { text: 'to be', role: 'V', roleLabel: "V''" },
                      { text: 'a world heritage object.', role: 'C', roleLabel: "C''" },
                    ],
                  },
                ],
              },
            ],
            svocmNote: "that節全体が argue の目的語 O。節内は deserves の目的語 O' が不定詞句 to be a world heritage object です（be の補語 C' = a world heritage object）。",
          },
        ],
      },
      {
        id: 'l9s3_p4',
        heading: 'Paragraph 4',
        sentences: [
          {
            id: 'l9s3_p4_s1',
            en: 'These reasons make sense.',
            slashEn: 'These reasons / make sense.',
            jp: 'これらの理由はもっともである。',
            note: 'make sense「筋が通る・納得できる」',
            svocmPattern: 'S + V + O（第3文型）',
            svocm: [
              { text: 'These reasons', role: 'S' },
              { text: 'make', role: 'V' },
              { text: 'sense.', role: 'O' },
            ],
            svocmNote: 'make sense で「意味をなす・筋が通る」を表す定番表現です。',
          },
          {
            id: 'l9s3_p4_s2',
            en: "However, the fact remains that Hoa Hakananai'a was taken without permission and is still kept against the people's will.",
            slashEn: "However, / the fact remains / that Hoa Hakananai'a was taken / without permission / and is still kept / against the people's will.",
            jp: 'しかし、ホア・ハカナナイアが許可なく持ち去られ、今も人々の意思に反して保管され続けているという事実は残る。',
            note: "the fact remains that ~「〜という事実は依然として残る」 / against one's will「本人の意思に反して」",
            svocmPattern: 'M, S + V + M(同格のthat節)（第1文型）',
            svocm: [
              { text: 'However,', role: 'M' },
              { text: 'the fact', role: 'S' },
              { text: 'remains', role: 'V', sub: '自動詞「残る」' },
              {
                text: "that Hoa Hakananai'a was taken without permission and is still kept against the people's will.",
                role: 'M',
                sub: '同格のthat節 (the fact の内容)',
                children: [
                  { text: 'that', role: 'Conj', roleLabel: '同格' },
                  { text: "Hoa Hakananai'a", role: 'S', roleLabel: "S'" },
                  { text: 'was taken', role: 'V', roleLabel: "V₁'", sub: '過去受動' },
                  { text: 'without permission', role: 'M', roleLabel: "M₁'" },
                  { text: 'and', role: 'Conj' },
                  { text: 'is still kept', role: 'V', roleLabel: "V₂'", sub: '現在受動' },
                  { text: "against the people's will.", role: 'M', roleLabel: "M₂'" },
                ],
              },
            ],
            svocmNote: 'remain は自動詞なので、後ろの that節は目的語ではなく主語 the fact を説明する「同格の that節」です（主語部 the fact that ~ が後ろへ移動した形）。',
          },
          {
            id: 'l9s3_p4_s3',
            en: "So, many people — not only the Rapa Nui — question the museum's reasoning.",
            slashEn: "So, / many people — not only the Rapa Nui — / question the museum's reasoning.",
            jp: 'そのため、ラパ・ヌイの人々だけでなく多くの人々が、博物館の論理に疑問を投げかけている。',
            note: '動詞 question「〜に疑問を抱く・異議を唱える」',
            svocmPattern: 'Conj, S (+挿入M) + V + O（第3文型）',
            svocm: [
              { text: 'So,', role: 'Conj' },
              { text: 'many people', role: 'S' },
              { text: '— not only the Rapa Nui —', role: 'M', sub: '挿入: many peopleを補足' },
              { text: 'question', role: 'V', sub: '他動詞「疑問を呈する」' },
              { text: "the museum's reasoning.", role: 'O' },
            ],
            svocmNote: 'ダッシュで囲まれた — not only the Rapa Nui — は主語 many people の補足情報。question はここでは名詞ではなく他動詞です。',
          },
        ],
      },
    ],
    newWords: [
      { word: 'discuss', pos: '動', phonetic: '/dɪˈskʌs/', meaning: '〜について話し合う、議論する' },
      { word: 'proposal', pos: '名', phonetic: '/prəˈpoʊzl/', meaning: '提案、申し出' },
      { word: 'loan', pos: '名', phonetic: '/loʊn/', meaning: '貸し出し、貸与（as a loan＝貸し出しとして）' },
      { word: 'permanently', pos: '副', phonetic: '/ˈpɜːrmənəntli/', meaning: '永久に、恒久的に' },
      { word: 'deny', pos: '動', phonetic: '/dɪˈnaɪ/', meaning: '否定する、否認する' },
      { word: 'controlled', pos: '形', phonetic: '/kənˈtroʊld/', meaning: '管理された、制御された' },
      { word: 'environmental', pos: '形', phonetic: '/ɪnˌvaɪrənˈmentl/', meaning: '環境の、環境上の' },
      { word: 'remote', pos: '形', phonetic: '/rɪˈmoʊt/', meaning: '遠く離れた、へんぴな' },
      { word: 'scholar', pos: '名', phonetic: '/ˈskɑːlər/', meaning: '学者' },
      { word: 'access', pos: '名', phonetic: '/ˈækses/', meaning: 'アクセス、接近（の利用権）' },
      { word: 'argue', pos: '動', phonetic: '/ˈɑːrɡjuː/', meaning: '主張する、議論する' },
      { word: 'heritage', pos: '名', phonetic: '/ˈherɪtɪdʒ/', meaning: '遺産（world heritage＝世界遺産）' },
      { word: 'object', pos: '名', phonetic: '/ˈɑːbdʒekt/', meaning: '物体、品物、文化財' },
    ],
    summary: {
      summaryEn:
        "The British Museum welcomed the Rapa Nui delegation, but it only offered to return Hoa Hakananai'a as a loan, not permanently. Although the museum admits the moai was taken without permission, it argues that London provides better security and climate control, allows more visitors and scholars to see the statue, and treats it as a world heritage object. However, many people question this reasoning because the statue is still kept against the Rapa Nui people's will.",
      summaryJp:
        '大英博物館はラパ・ヌイの代表団を歓迎したものの、ホア・ハカナナイアの返還は「貸し出し」のみで永久返還は拒否した。無断で持ち去られた事実は認めつつも、警備・管理環境・鑑賞者や研究者の利便性・世界遺産としての価値を理由にロンドン保管を正当化している。しかし、島民の意思に反して保管し続けている点から、その論理に疑問を抱く人は多い。',
      keyPoints: [
        '大英博物館は返還自体は申し出たが「貸し出し（as a loan）」にとどまり、永久返還は拒否した。',
        '無断で持ち去られた事実は否定していない。',
        '博物館側の主な理由：①警備と管理環境が整っている ②多くの人が見られる ③学者が研究しやすい ④世界遺産級の文化財である。',
        'しかし「今も人々の意思に反して保管されている」という事実が残るため、ラパ・ヌイ以外の人々も博物館の主張に疑問を持っている。',
      ],
    },
    keyPhrases: [
      {
        phrase: 'in the end',
        meaning: '結局、最終的に',
        exampleEn: "In the end, the museum offered to let Hoa Hakananai'a return, but only as a loan.",
      },
      {
        phrase: 'as a loan',
        meaning: '貸し出しとして、貸与の形で',
        exampleEn: "The museum offered to let Hoa Hakananai'a return, but only as a loan.",
      },
      {
        phrase: 'give ~ back',
        meaning: '〜を返す、返還する',
        exampleEn: 'They refused to give it back permanently.',
      },
      {
        phrase: 'from the point of view of ~',
        meaning: '〜の観点から',
        exampleEn: 'From the point of view of the museum, there are good reasons to keep the statue.',
      },
      {
        phrase: 'have access to ~',
        meaning: '〜にアクセスできる、利用できる',
        exampleEn: 'Scholars have easier access to the statue.',
      },
      {
        phrase: 'deserve to do',
        meaning: '〜するに値する',
        exampleEn: 'Some people argue that the moai deserves to be a world heritage object.',
      },
      {
        phrase: 'make sense',
        meaning: '筋が通る、納得できる',
        exampleEn: 'These reasons make sense.',
      },
      {
        phrase: "against one's will",
        meaning: '〜の意思に反して',
        exampleEn: "It is still kept against the people's will.",
      },
    ],
    verbFormQuestions: [
      {
        id: 'l9s3_v1',
        sentenceWithBlank: 'The British Museum welcomed the delegation and (_____) their proposal.',
        baseVerb: 'discuss',
        answer: 'discussed',
        choices: ['discussed', 'discuss', 'discussing', 'was discussed'],
        hint: '過去形（welcomed と並列）',
        jp: '大英博物館は代表団を歓迎し、彼らの提案について話し合った。',
        explanation: 'and の前の welcomed が過去形なので、並列の discuss も過去形 discussed にします。',
        fullSentence: 'The British Museum welcomed the delegation and discussed their proposal.',
      },
      {
        id: 'l9s3_v2',
        sentenceWithBlank: "The museum did not deny that the moai (_____) without the islanders' permission.",
        baseVerb: 'take',
        answer: 'had been taken',
        choices: ['had been taken', 'was taking', 'has taken', 'took'],
        hint: '過去完了の受動態（大過去＋受け身）',
        jp: '博物館は、そのモアイ像が島民の許可なく持ち去られたことを否定しなかった。',
        explanation: '「否定しなかった（過去）」よりさらに前に「持ち去られていた」受け身の内容なので、had been + 過去分詞にします。',
        fullSentence: "The museum did not deny that the moai had been taken without the islanders' permission.",
      },
      {
        id: 'l9s3_v3',
        sentenceWithBlank: "So why didn't they immediately agree (_____) it?",
        baseVerb: 'return',
        answer: 'to return',
        choices: ['to return', 'returning', 'returned', 'return'],
        hint: 'agree + 不定詞',
        jp: 'それなら、なぜ彼らはすぐに返還することに同意しなかったのだろうか。',
        explanation: '動詞 agree は目的語として不定詞（to + 原形）を取ります（agree to do「〜することに同意する」）。',
        fullSentence: "So why didn't they immediately agree to return it?",
      },
      {
        id: 'l9s3_v4',
        sentenceWithBlank: 'The statue can now (_____) by many more people than on a remote island.',
        baseVerb: 'see',
        answer: 'be seen',
        choices: ['be seen', 'seen', 'saw', 'seeing'],
        hint: '助動詞 + 受動態',
        jp: 'その像は今や、遠く離れた島よりもはるかに多くの人々に見てもらうことができる。',
        explanation: '主語が the statue（見られる側）で、助動詞 can の後ろなので be + 過去分詞の be seen にします。',
        fullSentence: 'The statue can now be seen by many more people than on a remote island.',
      },
      {
        id: 'l9s3_v5',
        sentenceWithBlank: 'Moreover, some people argue that the moai deserves (_____) a world heritage object.',
        baseVerb: 'be',
        answer: 'to be',
        choices: ['to be', 'being', 'been', 'is'],
        hint: 'deserve + 不定詞',
        jp: 'さらに、そのモアイ像は世界遺産級の文化財であるに値すると主張する人もいる。',
        explanation: 'deserve to do で「〜するに値する」という形を作ります。',
        fullSentence: 'Moreover, some people argue that the moai deserves to be a world heritage object.',
      },
      {
        id: 'l9s3_v6',
        sentenceWithBlank: "Hoa Hakananai'a was taken without permission and (_____) against the people's will.",
        baseVerb: 'keep',
        answer: 'is still kept',
        altAnswers: ['is kept'],
        choices: ['is still kept', 'still keeps', 'was still keeping', 'kept'],
        hint: '現在の受動態（still を含む）',
        jp: 'ホア・ハカナナイアは許可なく持ち去られ、今も人々の意思に反して保管され続けている。',
        explanation: '「今も保管されている」という現在の受動態なので、be動詞(is) + still + 過去分詞(kept)にします。',
        fullSentence: "Hoa Hakananai'a was taken without permission and is still kept against the people's will.",
      },
    ],
  },
  {
    id: 'builtin_l9_s4',
    isBuiltIn: true,
    lessonNumber: 9,
    sectionNumber: 4,
    lessonTitle: 'Our Lost Friend',
    title: 'Lesson 9 Our Lost Friend — Section 4',
    unit: 'Section 4',
    source: 'Lesson 9 Our Lost Friend',
    createdAt: 1735116060000,
    updatedAt: 1735116060000,
    customMarkers: [],
    completedSentenceIds: [],
    paragraphs: [
      {
        id: 'l9s4_p1',
        heading: 'Paragraph 1',
        sentences: [
          {
            id: 'l9s4_p1_s1',
            en: "Critics say that the real reason the British Museum refuses to return the Rapa Nui's Lost Friend is quite different.",
            slashEn: "Critics say / that the real reason / the British Museum refuses to return / the Rapa Nui's Lost Friend / is quite different.",
            jp: '批評家たちは、大英博物館がラパ・ヌイの「失われた友」の返還を拒む本当の理由は全く別にあると言う。',
            note: 'the real reason (why) ~「〜する本当の理由」（関係副詞 why が省略）',
            svocmPattern: "S + V + O(that節: S' + V' + C')",
            svocm: [
              { text: 'Critics', role: 'S' },
              { text: 'say', role: 'V' },
              {
                text: "that the real reason the British Museum refuses to return the Rapa Nui's Lost Friend is quite different.",
                role: 'O',
                sub: '名詞節（that節）',
                children: [
                  { text: 'that', role: 'Conj', roleLabel: '接' },
                  { text: 'the real reason', role: 'S', roleLabel: "S'" },
                  {
                    text: "the British Museum refuses to return the Rapa Nui's Lost Friend",
                    role: 'M',
                    roleLabel: "M'",
                    sub: '関係副詞 why 省略 → reason修飾',
                    children: [
                      { text: 'the British Museum', role: 'S', roleLabel: "S''" },
                      { text: 'refuses', role: 'V', roleLabel: "V''" },
                      { text: "to return the Rapa Nui's Lost Friend", role: 'O', roleLabel: "O''", sub: '不定詞' },
                    ],
                  },
                  { text: 'is', role: 'V', roleLabel: "V'" },
                  { text: 'quite different.', role: 'C', roleLabel: "C'" },
                ],
              },
            ],
            svocmNote: "that節が say の目的語 O。節の主語 S' は the real reason で、直後の the British Museum ~ Lost Friend は関係副詞 why が省略されて reason を修飾しています。述語動詞 V' は is です。",
          },
        ],
      },
      {
        id: 'l9s4_p2',
        heading: 'Paragraph 2',
        sentences: [
          {
            id: 'l9s4_p2_s1',
            en: "Hoa Hakananai'a is not the only artwork that was taken without permission.",
            slashEn: "Hoa Hakananai'a is not the only artwork / that was taken without permission.",
            jp: '許可なく持ち去られた美術品は、ホア・ハカナナイアだけではない。',
            note: 'not the only artwork that ~「〜された唯一の美術品ではない（他にもある）」',
            svocmPattern: 'S + V + C + M(関係代名詞節)（第2文型）',
            svocm: [
              { text: "Hoa Hakananai'a", role: 'S' },
              { text: 'is not', role: 'V' },
              { text: 'the only artwork', role: 'C' },
              {
                text: 'that was taken without permission.',
                role: 'M',
                sub: '関係代名詞節（主格）→ artwork修飾',
                children: [
                  { text: 'that', role: 'S', roleLabel: "S'" },
                  { text: 'was taken', role: 'V', roleLabel: "V'", sub: '受動' },
                  { text: 'without permission.', role: 'M', roleLabel: "M'" },
                ],
              },
            ],
            svocmNote: '主格の関係代名詞 that が導く節が先行詞 artwork を後ろから修飾しています。not the only ~ で部分否定「〜だけではない」。',
          },
          {
            id: 'l9s4_p2_s2',
            en: 'The British Museum got many of its artworks during the colonial period (the late 16th through the early 20th century).',
            slashEn: 'The British Museum got many of its artworks / during the colonial period / (the late 16th through the early 20th century).',
            jp: '大英博物館は、植民地時代（16世紀後半から20世紀初頭にかけて）に多くの美術品を手に入れた。',
            note: 'through「〜までずっと（期間）」',
            svocmPattern: 'S + V + O + M（第3文型）',
            svocm: [
              { text: 'The British Museum', role: 'S' },
              { text: 'got', role: 'V' },
              { text: 'many of its artworks', role: 'O' },
              { text: 'during the colonial period (the late 16th through the early 20th century).', role: 'M', sub: '時の前置詞句 + 補足' },
            ],
            svocmNote: 'during the colonial period が時の修飾語 M。カッコ内はその具体的な時代区分を同格的に補足しています。',
          },
          {
            id: 'l9s4_p2_s3',
            en: 'The list includes the Parthenon Marbles from Greece, the Rosetta Stone from Egypt, and the Benin Bronzes from present-day Nigeria.',
            slashEn: 'The list includes / the Parthenon Marbles from Greece, / the Rosetta Stone from Egypt, / and the Benin Bronzes / from present-day Nigeria.',
            jp: 'その一覧には、ギリシャのパルテノン神殿の大理石彫刻、エジプトのロゼッタ・ストーン、そして現在のナイジェリアにあたる地域のベニン・ブロンズが含まれている。',
            svocmPattern: 'S + V + O (A, B, and C)（第3文型）',
            svocm: [
              { text: 'The list', role: 'S' },
              { text: 'includes', role: 'V' },
              { text: 'the Parthenon Marbles from Greece, the Rosetta Stone from Egypt, and the Benin Bronzes from present-day Nigeria.', role: 'O', sub: '3つの名詞句の並列（各from句は直前の名詞を修飾）' },
            ],
            svocmNote: '目的語 O が A, B, and C の形で3つの文化遺産を並列しています。from ~ はそれぞれの出典・産地を説明します。',
          },
          {
            id: 'l9s4_p2_s4',
            en: 'And then there are some 23,000 Chinese artworks.',
            slashEn: 'And then / there are some 23,000 Chinese artworks.',
            jp: 'そしてさらに、約23,000点もの中国の美術品もある。',
            note: 'some + 数字「およそ〜、約〜」',
            svocmPattern: 'Conj + M + there + V + S（存在文・倒置）',
            svocm: [
              { text: 'And', role: 'Conj' },
              { text: 'then', role: 'M' },
              { text: 'there', role: 'M', sub: '誘導副詞' },
              { text: 'are', role: 'V' },
              { text: 'some 23,000 Chinese artworks.', role: 'S', sub: '真主語（複数）・some＝約' },
            ],
            svocmNote: 'There are ~ の存在文で、真主語は複数の some 23,000 Chinese artworks。ここでの some は数詞の前で「およそ」の意味です。',
          },
          {
            id: 'l9s4_p2_s5',
            en: 'The owners are asking for the return of their stolen treasures.',
            slashEn: 'The owners are asking / for the return / of their stolen treasures.',
            jp: '所有者たちは、盗まれた宝の返還を求めている。',
            note: 'ask for ~「〜を求める」 / stolen（過去分詞の形容詞的用法）「盗まれた」',
            svocmPattern: 'S + V + M(ask for ~)',
            svocm: [
              { text: 'The owners', role: 'S' },
              { text: 'are asking', role: 'V', sub: '現在進行形（自動詞）' },
              { text: 'for the return of their stolen treasures.', role: 'M', sub: '前置詞句: ask for ~「〜を求める」' },
            ],
            svocmNote: 'ask for で「〜を要求する」。過去分詞 stolen は直後の treasures を修飾しています（＝盗まれた宝）。',
          },
          {
            id: 'l9s4_p2_s6',
            en: 'If the museum returns the Lost Friend, it would set a precedent.',
            slashEn: 'If the museum returns the Lost Friend, / it would set a precedent.',
            jp: 'もし博物館が「失われた友」を返還すれば、それは前例を作ることになってしまうだろう。',
            note: 'set a precedent「前例を作る」 / would で帰結の推測をやわらかく表現',
            svocmPattern: 'M(条件の副詞節), S + V + O（第3文型）',
            svocm: [
              {
                text: 'If the museum returns the Lost Friend,',
                role: 'M',
                sub: '条件の副詞節',
                children: [
                  { text: 'If', role: 'Conj', roleLabel: '接' },
                  { text: 'the museum', role: 'S', roleLabel: "S'" },
                  { text: 'returns', role: 'V', roleLabel: "V'", sub: '現在形' },
                  { text: 'the Lost Friend,', role: 'O', roleLabel: "O'" },
                ],
              },
              { text: 'it', role: 'S' },
              { text: 'would set', role: 'V', sub: '助動詞would(推量・帰結) + 原形' },
              { text: 'a precedent.', role: 'O' },
            ],
            svocmNote: 'If 節は条件を表す副詞節 M（動詞は現在形 returns）。主節の would は「そうなると〜だろう」という仮想・推量のニュアンスを示します。',
          },
        ],
      },
      {
        id: 'l9s4_p3',
        heading: 'Paragraph 3',
        sentences: [
          {
            id: 'l9s4_p3_s1',
            en: 'Museums all over the world face a similar problem.',
            slashEn: 'Museums all over the world / face a similar problem.',
            jp: '世界中の博物館が似たような問題に直面している。',
            note: 'face ~「（問題などに）直面する」',
            svocmPattern: 'S + V + O（第3文型）',
            svocm: [
              { text: 'Museums all over the world', role: 'S', sub: 'all over the world は Museums 修飾' },
              { text: 'face', role: 'V', sub: '他動詞「直面する」' },
              { text: 'a similar problem.', role: 'O' },
            ],
            svocmNote: 'face はここでは他動詞で「〜に直面する」。前置詞 with は不要です。',
          },
          {
            id: 'l9s4_p3_s2',
            en: 'Who is the rightful owner of works of art that are hundreds or even thousands of years old?',
            slashEn: 'Who is the rightful owner / of works of art / that are hundreds or even thousands of years old?',
            jp: '何百年、あるいは何千年もの歴史がある美術品の正当な所有者は誰なのだろうか。',
            note: 'works of art「美術作品」 / hundreds or even thousands of ~「何百もの、さらには何千もの〜」',
            svocmPattern: 'S(疑問詞) + V + C + M（第2文型）',
            svocm: [
              { text: 'Who', role: 'S', sub: '疑問代名詞（主格）' },
              { text: 'is', role: 'V' },
              { text: 'the rightful owner', role: 'C' },
              {
                text: 'of works of art that are hundreds or even thousands of years old?',
                role: 'M',
                sub: 'of句 → owner修飾',
                children: [
                  { text: 'of works of art', role: 'M', roleLabel: '前置詞句' },
                  {
                    text: 'that are hundreds or even thousands of years old?',
                    role: 'M',
                    roleLabel: "M'",
                    sub: '関係代名詞節 → works of art修飾',
                    children: [
                      { text: 'that', role: 'S', roleLabel: "S''" },
                      { text: 'are', role: 'V', roleLabel: "V''" },
                      { text: 'hundreds or even thousands of years old?', role: 'C', roleLabel: "C''" },
                    ],
                  },
                ],
              },
            ],
            svocmNote: '疑問詞 Who 自体が主語 S。that は先行詞 works of art（複数）を受ける主格の関係代名詞なので、節内の動詞は are になります。',
          },
          {
            id: 'l9s4_p3_s3',
            en: 'These works are now part of our priceless world heritage.',
            slashEn: 'These works are now / part of our priceless world heritage.',
            jp: 'これらの作品は今や、私たちの計り知れない価値を持つ世界遺産の一部である。',
            svocmPattern: 'S + V + M + C（第2文型）',
            svocm: [
              { text: 'These works', role: 'S' },
              { text: 'are', role: 'V' },
              { text: 'now', role: 'M' },
              { text: 'part of our priceless world heritage.', role: 'C' },
            ],
            svocmNote: 'part of ~ は冠詞なしで補語 C「〜の一部」を表す定番形です。',
          },
          {
            id: 'l9s4_p3_s4',
            en: 'And even if the rightful owners can be found, can they be trusted to keep these works safe?',
            slashEn: 'And even if the rightful owners can be found, / can they be trusted / to keep these works safe?',
            jp: 'そしてたとえ正当な所有者が見つかったとしても、彼らがこれらの作品を安全に守ってくれると信頼できるだろうか。',
            note: 'even if ~「たとえ〜だとしても」 / trust O to do「Oが〜すると信頼する」の受動態',
            svocmPattern: "Conj + M(譲歩節), aux + S + V(受動) + M(不定詞: V'+O'+C')?",
            svocm: [
              { text: 'And', role: 'Conj' },
              {
                text: 'even if the rightful owners can be found,',
                role: 'M',
                sub: '譲歩節',
                children: [
                  { text: 'even if', role: 'Conj', roleLabel: '接' },
                  { text: 'the rightful owners', role: 'S', roleLabel: "S'" },
                  { text: 'can be found,', role: 'V', roleLabel: "V'", sub: '受動' },
                ],
              },
              { text: 'can', role: 'V', sub: '助動詞' },
              { text: 'they', role: 'S' },
              { text: 'be trusted', role: 'V', sub: '受動態 (trust O to do)' },
              {
                text: 'to keep these works safe?',
                role: 'M',
                sub: '不定詞句（第5文型）',
                children: [
                  { text: 'to keep', role: 'V', roleLabel: "V'" },
                  { text: 'these works', role: 'O', roleLabel: "O'" },
                  { text: 'safe?', role: 'C', roleLabel: "C'" },
                ],
              },
            ],
            svocmNote: '能動態 trust them to keep these works safe の受動態。不定詞の内部は keep + O(these works) + C(safe) の第5文型です。',
          },
          {
            id: 'l9s4_p3_s5',
            en: 'One can argue that great art belongs to the entire world and should be displayed where it can be safely viewed by the largest number of people.',
            slashEn: 'One can argue / that great art belongs to the entire world / and should be displayed / where it can be safely viewed / by the largest number of people.',
            jp: '優れた芸術は全世界に属するものであり、最も多くの人々が安全に鑑賞できる場所に展示されるべきだと主張することもできる。',
            note: 'belong to ~「〜に属する」 / where「〜できる場所で」',
            svocmPattern: "S + V + O(that節: S' + V₁'+M' and V₂'+M')",
            svocm: [
              { text: 'One', role: 'S', sub: '一般の人々「人」' },
              { text: 'can argue', role: 'V' },
              {
                text: 'that great art belongs to the entire world and should be displayed where it can be safely viewed by the largest number of people.',
                role: 'O',
                sub: '名詞節（that節）',
                children: [
                  { text: 'that', role: 'Conj', roleLabel: '接' },
                  { text: 'great art', role: 'S', roleLabel: "S'" },
                  { text: 'belongs', role: 'V', roleLabel: "V₁'", sub: '自動詞' },
                  { text: 'to the entire world', role: 'M', roleLabel: "M'" },
                  { text: 'and', role: 'Conj' },
                  { text: 'should be displayed', role: 'V', roleLabel: "V₂'", sub: '助動詞+受動' },
                  {
                    text: 'where it can be safely viewed by the largest number of people.',
                    role: 'M',
                    roleLabel: "M'",
                    sub: '場所の副詞節',
                    children: [
                      { text: 'where', role: 'Conj', roleLabel: '接' },
                      { text: 'it', role: 'S', roleLabel: "S''" },
                      { text: 'can be safely viewed', role: 'V', roleLabel: "V''", sub: '助動詞+受動' },
                      { text: 'by the largest number of people.', role: 'M', roleLabel: "M''" },
                    ],
                  },
                ],
              },
            ],
            svocmNote: 'belong は自動詞なので to the entire world は M（前置詞句）。and で belongs と should be displayed が並列され、where 節は展示場所を表す副詞節 M です。',
          },
        ],
      },
      {
        id: 'l9s4_p4',
        heading: 'Paragraph 4',
        sentences: [
          {
            id: 'l9s4_p4_s1',
            en: 'However, for the Rapa Nui people, these questions are less important than the simple human desire to bring home their lost family member, their Lost Friend.',
            slashEn: 'However, / for the Rapa Nui people, / these questions are less important / than the simple human desire / to bring home their lost family member, / their Lost Friend.',
            jp: 'しかし、ラパ・ヌイの人々にとって、こうした問いは、失われた家族の一員である「失われた友」を故郷へ連れ帰りたいという単純で人間的な願いほど重要ではないのだ。',
            note: 'less A than B「BほどAではない」 / desire to do「〜したいという願い・欲求」',
            svocmPattern: 'M, M, S + V + C + M(比較)（第2文型）',
            svocm: [
              { text: 'However,', role: 'M' },
              { text: 'for the Rapa Nui people,', role: 'M' },
              { text: 'these questions', role: 'S' },
              { text: 'are', role: 'V' },
              { text: 'less important', role: 'C' },
              { text: 'than the simple human desire to bring home their lost family member, their Lost Friend.', role: 'M', sub: '比較対象: to bring home ~ はdesire修飾 / their Lost Friend は同格' },
            ],
            svocmNote: 'less important than ~ で「〜ほど重要ではない」。不定詞句 to bring home ~ は直前の名詞 desire を修飾する形容詞的用法。末尾の their Lost Friend は lost family member と同格です。',
          },
        ],
      },
    ],
    newWords: [
      { word: 'critic', pos: '名', phonetic: '/ˈkrɪtɪk/', meaning: '批評家、評論家' },
      { word: 'artwork', pos: '名', phonetic: '/ˈɑːrtwɜːrk/', meaning: '美術品、芸術作品' },
      { word: 'colonial', pos: '形', phonetic: '/kəˈloʊniəl/', meaning: '植民地の、植民地時代の' },
      { word: 'Parthenon Marbles', pos: '名', phonetic: '/ˈpɑːrθənɑːn ˈmɑːrbəlz/', meaning: 'パルテノン・マーブルズ（パルテノン神殿の大理石彫刻群）' },
      { word: 'Rosetta Stone', pos: '名', phonetic: '/roʊˈzetə stoʊn/', meaning: 'ロゼッタ・ストーン' },
      { word: 'Benin Bronzes', pos: '名', phonetic: '/bəˈniːn ˈbrɑːnzɪz/', meaning: 'ベニン・ブロンズ（旧ベニン王国の青銅器彫刻群）' },
      { word: 'present-day', pos: '形', phonetic: '/ˌprezntˈdeɪ/', meaning: '現在の、現代の' },
      { word: 'Nigeria', pos: '名', phonetic: '/naɪˈdʒɪriə/', meaning: 'ナイジェリア（西アフリカの国）' },
      { word: 'precedent', pos: '名', phonetic: '/ˈpresɪdənt/', meaning: '前例（set a precedent＝前例を作る）' },
      { word: 'rightful', pos: '形', phonetic: '/ˈraɪtfəl/', meaning: '正当な、当然の権利を持つ' },
      { word: 'priceless', pos: '形', phonetic: '/ˈpraɪsləs/', meaning: '計り知れない価値のある、極めて貴重な' },
      { word: 'entire', pos: '形', phonetic: '/ɪnˈtaɪər/', meaning: '全体の、丸ごとの' },
      { word: 'display', pos: '動', phonetic: '/dɪˈspleɪ/', meaning: '展示する、陳列する' },
      { word: 'desire', pos: '名', phonetic: '/dɪˈzaɪər/', meaning: '願い、欲求、願望' },
    ],
    summary: {
      summaryEn:
        "Critics claim the real reason the British Museum refuses to return Hoa Hakananai'a is fear of setting a precedent. Many of its artworks — including the Parthenon Marbles, the Rosetta Stone, the Benin Bronzes, and some 23,000 Chinese treasures — were acquired during the colonial period, and their owners are demanding them back. Museums worldwide debate who rightfully owns priceless heritage and whether great art should be displayed where the most people can view it safely. Yet for the Rapa Nui people, bringing their Lost Friend home matters more than any of these debates.",
      summaryJp:
        '批評家は、大英博物館がホア・ハカナナイアの返還を拒む本当の理由は「前例を作ってしまうこと」にあると指摘する。植民地時代に収集されたパルテノン・マーブルズ、ロゼッタ・ストーン、ベニン・ブロンズ、約23,000点の中国美術品など、他にも返還を求められている文化財が多数存在する。世界中の博物館が「正当な所有者は誰か」「人類全体の宝として安全な場所で展示すべきか」という難題に直面しているが、ラパ・ヌイの人々にとっては家族である「失われた友」を故郷へ連れ帰りたいという願いが何より大切なのだ。',
      keyPoints: [
        '返還を拒む本当の理由は「一度返すと他の文化財の返還の前例（precedent）になってしまう」からだと批評家は見ている。',
        '植民地時代の例として、ギリシャ（パルテノン・マーブルズ）、エジプト（ロゼッタ・ストーン）、ナイジェリア（ベニン・ブロンズ）、中国（約23,000点）が挙げられている。',
        '世界中の博物館で「正当な所有権」「安全に管理できるか」「多くの人が見られるべきか」が議論されている。',
        'しかしラパ・ヌイの人々にとっては、そうした議論以上に「失われた家族を故郷へ連れ帰りたい」という純粋な願いの方が重要である。',
      ],
    },
    keyPhrases: [
      {
        phrase: 'without permission',
        meaning: '許可なく、無断で',
        exampleEn: "Hoa Hakananai'a is not the only artwork that was taken without permission.",
      },
      {
        phrase: 'during the colonial period',
        meaning: '植民地時代に',
        exampleEn: 'The British Museum got many of its artworks during the colonial period.',
      },
      {
        phrase: 'ask for ~',
        meaning: '〜を求める、要求する',
        exampleEn: 'The owners are asking for the return of their stolen treasures.',
      },
      {
        phrase: 'set a precedent',
        meaning: '前例を作る',
        exampleEn: 'If the museum returns the Lost Friend, it would set a precedent.',
      },
      {
        phrase: 'face a ~ problem',
        meaning: '〜な問題に直面する',
        exampleEn: 'Museums all over the world face a similar problem.',
      },
      {
        phrase: 'even if ~',
        meaning: 'たとえ〜だとしても',
        exampleEn: 'And even if the rightful owners can be found, can they be trusted to keep these works safe?',
      },
      {
        phrase: 'belong to ~',
        meaning: '〜に属する、〜の所有物である',
        exampleEn: 'One can argue that great art belongs to the entire world.',
      },
      {
        phrase: 'less A than B',
        meaning: 'BほどAではない',
        exampleEn: 'These questions are less important than the simple human desire to bring home their Lost Friend.',
      },
    ],
    verbFormQuestions: [
      {
        id: 'l9s4_v1',
        sentenceWithBlank: "Critics say that the real reason the British Museum (_____) to return the Lost Friend is quite different.",
        baseVerb: 'refuse',
        answer: 'refuses',
        choices: ['refuses', 'refuse', 'refusing', 'was refused'],
        hint: '三人称単数現在形',
        jp: '批評家たちは、大英博物館が「失われた友」の返還を拒む本当の理由は全く別にあると言う。',
        explanation: '主語は the British Museum（単数）で、一般的な現在の事実なので refus + s → refuses にします。',
        fullSentence: "Critics say that the real reason the British Museum refuses to return the Rapa Nui's Lost Friend is quite different.",
      },
      {
        id: 'l9s4_v2',
        sentenceWithBlank: "Hoa Hakananai'a is not the only artwork that (_____) without permission.",
        baseVerb: 'take',
        answer: 'was taken',
        choices: ['was taken', 'took', 'is taking', 'has taken'],
        hint: '過去の受動態',
        jp: '許可なく持ち去られた美術品は、ホア・ハカナナイアだけではない。',
        explanation: '先行詞 artwork は「持ち去られた」受け身であり過去の出来事なので was taken にします。',
        fullSentence: "Hoa Hakananai'a is not the only artwork that was taken without permission.",
      },
      {
        id: 'l9s4_v3',
        sentenceWithBlank: 'The owners are asking for the return of their (_____) treasures.',
        baseVerb: 'steal',
        answer: 'stolen',
        choices: ['stolen', 'stealing', 'steal', 'stole'],
        hint: '過去分詞の形容詞的用法',
        jp: '所有者たちは、盗まれた宝の返還を求めている。',
        explanation: 'treasures を修飾して「盗まれた〜」という受け身の意味を作るため、過去分詞 stolen を使います。',
        fullSentence: 'The owners are asking for the return of their stolen treasures.',
      },
      {
        id: 'l9s4_v4',
        sentenceWithBlank: 'And even if the rightful owners can (_____), can they be trusted?',
        baseVerb: 'find',
        answer: 'be found',
        choices: ['be found', 'find', 'found', 'finding'],
        hint: '助動詞 + 受動態',
        jp: 'そしてたとえ正当な所有者が見つかったとしても、彼らを信頼できるだろうか。',
        explanation: '主語 the rightful owners は「見つけられる」側なので、can の後ろを be + 過去分詞（be found）にします。',
        fullSentence: 'And even if the rightful owners can be found, can they be trusted to keep these works safe?',
      },
      {
        id: 'l9s4_v5',
        sentenceWithBlank: 'Can they be (_____) to keep these works safe?',
        baseVerb: 'trust',
        answer: 'trusted',
        choices: ['trusted', 'trust', 'trusting', 'to trust'],
        hint: '受動態の過去分詞',
        jp: '彼らがこれらの作品を安全に守ってくれると信頼できるだろうか。',
        explanation: 'trust O to do「Oが〜すると信頼する」の受動態なので be の後ろは過去分詞 trusted になります。',
        fullSentence: 'Can they be trusted to keep these works safe?',
      },
      {
        id: 'l9s4_v6',
        sentenceWithBlank: 'Great art belongs to the entire world and should (_____) where it can be safely viewed.',
        baseVerb: 'display',
        answer: 'be displayed',
        choices: ['be displayed', 'display', 'displayed', 'displaying'],
        hint: 'should + 受動態',
        jp: '優れた芸術は全世界に属し、安全に鑑賞できる場所に展示されるべきだ。',
        explanation: '主語 great art は「展示される」側で、助動詞 should の後ろなので be displayed にします。',
        fullSentence: 'One can argue that great art belongs to the entire world and should be displayed where it can be safely viewed by the largest number of people.',
      },
    ],
  },
];

export function isBuiltInLessonId(id: string): boolean {
  return BUILT_IN_TEXTBOOK_LESSONS.some(l => l.id === id);
}
