# BSC30 の足りない部品（2026-12-24 設計案。まだ実装していない）

処理順の表 [BSC30_PLAN.md](./BSC30_PLAN.md) の F30-1〜15。14枚がどれかを待っている。
「足す形」は案で、型の名前は仮。**省略すると別の意味になる欄は必須**にしてある。行番号は 2026-12-24 時点。

| 番号 | 待っているカード | 部品 | 大きさ |
|:-- |:-- |:-- |:-- |
| F30-1 | 001・014 | 【煌起導】のラベル | 小。**BS43-039（u11）と同じ物** |
| F30-2 | 002 | このターンの間、相手は無償で召喚できない | 小 |
| F30-3 | 003 | `magicNegate` のコスト「自分のスピリットを疲労」と「アタックしている間」 | 中 |
| F30-4 | 005 | マジックと【アクセル】を合わせてターンに1回 | 中 |
| F30-5 | 007 | 無色化を【煌臨中】だけにする | 小 |
| F30-6 | 010 | オープンしたカードから枠ごとに1枚ずつ召喚（**今あるコードの間違い**） | 小 |
| F30-7 | 011 | 【真・影武者】 | 中 |
| F30-8 | 012 | 相手のバーストを公開し続ける | 中（画面あり） |
| F30-9 | 012 | 場に残るコスト「相手のバーストを破棄」 | 小 |
| F30-10 | 018 | 「【装填】で合体したとき」のきっかけ | 中 |
| F30-11 | 019 | 合体条件「◯色のスピリット」 | 小 |
| F30-12 | 022 | 手札に戻す合計コストで、ブレイヴのコストを無視 | 小 |
| F30-13 | X01 | 数が常に変わるシンボル追加 | 中 |
| F30-14 | X03 | 手札からの《煌臨》を「相手のエンドステップ」で | 中。**`kourinFromHandOnEvent` は BS43 の u11・u13 も触る予定** |
| F30-15 | X03 | 相手のネクサスすべてを好きな順番でデッキの上に | 小 |

小さい物だけで書けるようになるのは 001・014・002・007・010・019・022 の7枚。

## F30-1 【煌起導】のラベル（001-2・014-2）

- **組み合わせで書けない理由**：動きは `onKourin` の `activateBurstIgnoringCondition`（`filter: { color, hasSBurst: true }`・`via` なし）＋ `then: setBurstFromHand{ ask: true }` で書ける。足りないのは、カードの見出し【煌起導】を表すラベルだけ。`keyword: "kido"` で代用すると【起導】として扱われ、Q12107・Q12140「いいえ、発揮しません。【煌起導】は【起導】としては扱いません。」に反する
- **足す形**：`shared/keywords.ts` の `KEYWORD_REGISTRY` に `koukido: { label: "煌起導", grant: "labelOnly", labeled: true }` を1行
- **変える場所**：`shared/keywords.ts` だけ
- **テスト**：赤のSバーストが条件なしで発動し、その後にセットできる（Q12110：セット済みのターンでも）／「【起導】で発動していたら」の追加効果が出ない／赤でないSバーストは発動しない

## F30-2 このターンの間、相手はコストを支払わずに召喚できない（002-1）

- **組み合わせで書けない理由**：今の `noFreeSummonByEffect` は場にいる間の `globalConstraint` で、「お互い」に効く。【一騎打】の結果として「このターンの間・相手だけ」を置く形が無い。`cantSummonByCostForPid` は印刷コストで止める規則で、払えば可・軽減で0は可という区別ができない
- **足す形**：`playerRule` に `{ type: "noFreeSummonForPid"; kinds: ("spirit" | "brave")[]; burst: "banned" | "allowed" }`。002 は `burst: "banned"`（効果文にもQ12113にもバーストを除く書き方が無いため）
- **変える場所**：`server/src/types/timedContent.ts`（規則の型）、`shared/rules/summonGate.ts:308` と `server/src/logic/summonGate.ts:368`（`noFreeSummonByEffect` を見る所。2か所で同じ判定をしているので、期間つきの規則も同じ関数で読む）
- **テスト**：相手だけ破壊したターン、相手の無償召喚が止まる（Q12113）／軽減で0になったふつうの召喚はできる（Q12112）／相打ちでは止まらない／次のターンは戻る／自分の無償召喚は止まらない

## F30-3 `magicNegate` のコストと「アタックしている間」（003-2）

- **組み合わせで書けない理由**：コストは「自身を疲労・自身のコア・[ソウルコア]・デッキ破棄・煌臨元」だけで、ほかのスピリットを選んで疲労させられない。有効な期間も `phase`・`turn` までで、「このスピリットがアタックしている間」を書けない（`phase: "attack"` では、ほかのスピリットのアタック中にも使えてしまう）
- **足す形**：`cost` に `{ exhaustOwn: ResolvedTargetFilter }`、エントリに `during?: "selfAttacking"`（省略＝今までどおり場にいる間。省略しても今あるデータの意味は変わらない）
- **変える場所**：`server/src/types/effectDefContinuous.ts:89`、`server/src/logic/magic/negate.ts:71`（使えるかの判定）と `payMagicNegate`（支払い。疲労させる1体を選ばせるので、選択待ちと再開が要る）、画面の確認の文言
- **テスト**：白のマジック・黄の【アクセル】を無効にする／赤の【アクセル】は無効にできない（Q12116）／2体いれば選ぶ（対話）／疲労させられる忍風/地竜がいなければ聞かれない／ほかのスピリットのアタック中は聞かれない

## F30-4 マジックと【アクセル】を合わせてターンに1回（005-1）

- **組み合わせで書けない理由**：`magicRestriction: "oncePerTurnAll"` ＋ `phase: "main"` でマジックは止まるが、【アクセル】は止まらず、`magicUsedThisTurn` にも数えない
- **足す形**：`restriction: "oncePerTurnAll"` に `alsoAccel` を**必須**で足す（今ある BS03-079・BS04-074・BS11-045 は `false` を書いて移す）。プレイヤーごとに `accelUsedThisTurn` を数え、`alsoAccel: true` のときだけ `magicUsedThisTurn` と足して1回以上なら止める。数を1つにまとめると、マジックだけを数える今のカードに【アクセル】が混ざる
- **変える場所**：`server/src/types/effectDefContinuous.ts:1275`、`shared/cost.ts:289`（`hasMagicRestriction`）、`shared/rules/magicUse.ts:22`、`server/src/logic/RuleValidator.ts:807`、【アクセル】を使えるかの判定（`shared/rules/handUsage.ts` と `server/src/logic/keywords/accelUse.ts`。使った回数を足すのもここ）、回数を戻す `PhaseManager.ts:944`・`gameRestart.ts:86`、画面へ渡す `GameState.ts:1390`
- **決めておくこと**：Q12118「いいえ、使えません。」により「手札は相手の効果を受けない」では逃れられない。今の `hasMagicRestriction` は `handIgnoresBan` で逃がしている。**ほかの `oncePerTurnAll` の3枚も同じ直しが要るか**は、実装前に確認したい
- **テスト**：マジック→【アクセル】・【アクセル】→マジック・【アクセル】→【アクセル】の2回目が使えない／アタックステップでは使える／手札が効果を受けなくても使えない（Q12118）／置かれているマジックの効果は数えない（Q27865）

## F30-5 無色化を【煌臨中】だけにする（007-3）

- **組み合わせで書けない理由**：`colorlessGrant` には `whileKourin` が無い。型に足すだけでは効かない（判定の `colorlessWhenAttacking` が共通の `entryActive` を通らず、Lv・合体を自分で見ているため）
- **足す形**：`colorlessGrant` に `whileKourin?: true`（ほかの継続効果と同じ名前・同じ意味）
- **変える場所**：`server/src/types/effectDefContinuous.ts:732`、`shared/rules/level.ts:575`（Lv を見ている行に【煌臨中】の判定を足す）
- **テスト**：煌臨中・Lv2・アタックステップで紫でなくなり、紫の軽減にもならない（Q12123・Q12124）／煌臨していない・Lv1・メインステップでは紫のまま

## F30-6 オープンしたカードから、枠ごとに1枚ずつ召喚（010-1）

- **組み合わせで書けない理由**：書き方は今の型にある（`moveCards` の `from: "revealed"`・`dest: "summon"`・`picks`）。しかし `server/src/logic/actions/moveCardsPicks.ts:78` が、手札以外はすべてトラッシュから召喚する関数を呼ぶので、**公開中のカードの番号でトラッシュのカードを召喚する**。3枚オープンして動かすと、公開した2枚の代わりにトラッシュのアイバーンが召喚された。この組み合わせを使うカードは今は無い
- 1枚ずつの `moveCards` を3つ並べる形は使えない。同時の召喚にならず、先の枠で選んだカードによって Q12127「3体です。」の場面が2体で終わる
- **足す形**：型は変えない。公開中のカードは、枠を使わない今の召喚と同じ処理（`revealApplyOne`）に渡す
- **変える場所**：`server/src/logic/actions/moveCardsPicks.ts:58〜86`。あわせて、手札・トラッシュ以外の置き場（デッキ・手元）で召喚しようとしたら止める
- **テスト**：Q12127 の3枚で3体（トラッシュに別のスピリットを置き、それが動かないことも見る）／枠の選び方を変えても3体（対話）／召喚しなかったカードだけがデッキの下／召喚時効果が3体の召喚の後に解決する

## F30-7 【真・影武者】（011-1）

- **組み合わせで書けない理由**：`targetRedirect{ includes: "own", to: "summoned" }` で召喚と付け替えはできるが、`server/src/logic/kagemusha.ts:24` は `to: "summoned"` をすべて【影武者】とみなす。「【影武者】を無償にする」BS32-066・条件を緩める BS32-X04 が効いてしまい、Q12128「【影武者】としては扱いませんが、処理は【影武者】と同様です。」に反する
- **足す形**：`to: "summoned"` の枝に `keyword: "kagemusha" | "shinKagemusha"` を**必須**で足し（今ある5枚は `kagemusha` を書いて移す）、`KEYWORD_REGISTRY` に `shinKagemusha`（真・影武者）を1行
- **変える場所**：`server/src/types/effectDefContinuous.ts:49`、`server/src/logic/kagemusha.ts`（無償・条件緩和を見る所で `keyword` を見る）、`shared/keywords.ts`、BS32-031〜033・BS33-033・BS34-038 のデータ、画面の「【影武者】を使いますか」の文言
- **テスト**：[ソウルコア]の無いスピリットが対象でも使える／コストを払う／紫のコア除去の身代わりになって受けない（Q12130）／BS32-066 では無償にならない

## F30-8 相手のバーストを公開し続ける（012-1）

- **組み合わせで書けない理由**：今の公開（`burstRevealedCardId`）は、発動を宣言したバーストを表にする印で、場の効果で公開し続ける形が無い
- **足す形**：`globalConstraint` に `{ type: "burstFaceUp"; side: "opponent" }`（`side` は必須）。印は持たず、`burstRevealedOf`（`server/src/logic/GameState.ts:1171`）で「この制約が効いているか」も見る。いなくなれば自動で裏向きに戻る（Q12131「裏向きにします。」）
- **変える場所**：`server/src/types/globalConstraint.ts`、`GameState.ts:1171`（呼び出しは 1242・1336・1337）、画面（自分のバーストが相手に見えていることを持ち主に示す）、AI（相手のバーストは GameView で見えるようになるだけ）
- **テスト**：セット済み・後からセットの両方が見える／012 が離れると伏せに戻る／表でも発動できる（Q12133）／012 の持ち主のバーストは見えない／「フィールドの【歌】を持つマジック」に数えない（Q12134）

## F30-9 場に残るコスト「相手のバーストを破棄」（012-2）

- **組み合わせで書けない理由**：`reviveOnDestroy` のコストには自分のバーストの破棄（`discardOwnBurst`）しか無い。`onDestroy` の誘発に書くと、場に残れない
- **足す形**：`cost` に `discardOpponentBurst?: true`。相手のバーストが無い・破棄できないなら使えない
- **変える場所**：`server/src/types/effectDefTrigger.ts:823`、`server/src/logic/revive.ts`（払えるかの判定と支払い。`discardOwnBurst` の隣）
- **テスト**：Lv3で破棄して疲労状態で残る／相手のバーストが無い・Lv2・自分の効果での破壊では残らない／断れる

## F30-10 「【装填】で合体したとき」（018-2）

- **組み合わせで書けない理由**：【装填】の合体は召喚でも通常の合体でもなく、`server/src/logic/keywords/souten.ts:32` の `applySoutenCombine` から何の出来事も出ない。`ownKourinStacked` で代用すると、ふつうに合体しているスピリットへの《煌臨》でも起きてしまう
- **足す形**：`fieldEvent` の `event` に `ownSoutenCombined`（主体＝合体したスピリット、合体したブレイヴの個体を引数で渡す）。「このブレイヴが」は `selfOnly` でなく、合体したブレイヴの個体と発生源を比べる
- **変える場所**：`server/src/types/fieldEvent.ts`、`souten.ts:92`（自動）と `souten.ts:257`（選んだ後）の2か所。誘発の解決が終わってから `kourinAfterPostStackInternal`（『煌臨時』）へ進む
- **決めておくこと**：この誘発は『煌臨時』より前に解決してよいか（表では前と読んだ）
- **テスト**：【装填】で手札の赤を煌臨元に足し、皇獣をデッキの上へ（対話）／【煌臨中】の『煌臨時』が、足した煌臨元のおかげで発揮する／メインステップの合体・「合体しない」では起きない

## F30-11 合体条件「◯色のスピリット」（019-1）

- **組み合わせで書けない理由**：`BraveConditionTerm` の色は `symbolColor`（シンボルの色）だけ。紫のスピリットでも紫のシンボルを持たないもの、その逆があり、同じにならない
- **足す形**：`BraveConditionTerm` に `color?: Color`（合体先の今の色）
- **変える場所**：`server/src/type.ts:79`、`shared/rules/level.ts:968〜981`（`instColors(host)` を見る）、`scripts/new-unit-cards.ts`（「紫＆コスト4以上」を読めるように。任意）
- **テスト**：紫のコスト4と合体／赤のコスト4・紫のコスト3は不可／色を無いものとして扱われている紫は不可

## F30-12 手札に戻す合計コストで、ブレイヴのコストを無視（022-1）

- **組み合わせで書けない理由**：`return{ to: "hand" }` の `budget.by` は `cost`・`bp` だけ。`destroy` には `costIgnoringBraves` がある
- **足す形**：`return{ to: "hand" }` の `budget.by` に `"costIgnoringBraves"` を足す
- **変える場所**：`server/src/types/effectAction.ts:206`、`server/src/logic/actions/bounce.ts` の `returnToHandByBudget`（数え方は `destroy.ts:1218` と同じ `instCostWithoutBraves`）、AI の `server/src/ai/smartFilter.ts:311`・`damageCalc.ts:748`
- **テスト**：コスト6＋ブレイヴ5とコスト6を両方戻す／ブレイヴを除いて13になる組は選べない／アルティメットも戻せる／戻し終えてから召喚

## F30-13 数が常に変わるシンボル追加（X01-2）

- **組み合わせで書けない理由**：`timedEffect` の `symbolAdd` は、`countCounter` を置いた時点で数えて固定する。Q12150「…BP15000以下の相手のスピリットの数によって常に変動します。」にならない。場にいる間の継続効果で書くと、「この効果発揮後」に1体もいなかったときにも効いてしまう（Q12151）
- **足す形**：`symbolAdd` に、固定の `count`・置く時点で数える `countCounter` と並べて `liveCounter: EffectCounter` を足す（3つのうち1つだけ書ける形にする）。盤面が変わるたびに数え直す
- **変える場所**：`server/src/types/timedContent.ts:49`、`server/src/logic/state/continuous.ts:153`（シンボルを組み直す所で数える。相手のBPを読むので、BPの組み直しより後に置く）、`server/src/logic/actions/timedEffect.ts:1072〜1121`
- **テスト**：Q12149（2体→0体で0個、ブロックされないまま）・Q12150（1体→2体で2個）・Q12151（0体なら発揮しない）・Q12148（派生で召喚されたら数える）

## F30-14 手札からの《煌臨》を「相手のエンドステップ」で（X03-2）

- **組み合わせで書けない理由**：`kourinFromHandOnEvent` は `event: "ownBraveSummoned"` だけで、重ねる先もそのブレイヴに決まっている。ステップの誘発（`step`）は場のカードしか集めない
- **足す形**：`event` で分かれる判別共用体にする。`{ event: "ownBraveSummoned"; braveFamily }` と `{ event: "opponentEndStep" }`。後のほうは重ねる先を自分のスピリットから選ぶ
- **変える場所**：`server/src/types/effectDefTrigger.ts:653`、`server/src/logic/handFreeSummon.ts:762〜850`（候補集め・重ねる先の選択）、`server/src/logic/stepTriggers.ts`（エンドステップの列に、手札のこのカードも並べる。並べる時点で手札にあるものだけ＝Q12160）
- **テスト**：相手のエンドステップに重ねられる／条件（白＆コスト5以上）に合わないと聞かれない（Q12157）／機巧城で引いた後は聞かれない（Q12160）／重ねたターンの X03-4 は発揮しない（Q12158）／重ねる先が2体なら選ぶ（対話）

## F30-15 相手のネクサスすべてを好きな順番でデッキの上に（X03-4）

- **組み合わせで書けない理由**：`return{ to: "deckTop", nexus: "only", all: true }` は順番を聞かず、場の並びのまま戻す（3枚で動かして確かめた。`server/src/logic/actions/bounce.ts:572`）。`count` に大きな数を書くと1つずつ選ばせるので順番は決められるが、「すべて」ではなく個数の指定になり、戻せないネクサスがあると同じものを選び続けられる
- **足す形**：型は変えない。`all` でネクサスをデッキへ戻すとき、2つ以上なら順番を聞く（スピリットの `returnAllMatchingToDeck` と同じ）
- **変える場所**：`bounce.ts:572〜587`
- **テスト**：3つのネクサスを選んだ順に戻す（対話）／1つなら聞かない／戻せないネクサスは場に残る

## 決まったこと（2026-12-24）

- 【煌臨中】の見出しは、すぐ下の節だけに掛かる。既存の19枚（【封印時】を含む）が同じ作り。X02-4 には掛からない
- 「相手の手札すべてを破棄することで〜」（016-1・BS30-083・BS34-055）は断れる。「〜することで」は任意（COST_MODEL §1・CONFIRMED_RULES）。3枚一緒に、バーストの発動とは別に聞くよう直す
- 「自分の手札は相手の効果を受けない」でも、「ターンに1回しか使えない」からは逃れられない（Q12118）。プレイヤーに掛かる制限なので、BS03-079・BS04-074・BS11-045 も同じ直しをする（それぞれのカードの Q&A に反対の答えが無いことを、直す前に確かめる）
- F30-1 は BS43 の u11 で入る `koukidou` を使う。F30-14 は u13 の `kourinFromHandOnEvent` の後に行う
