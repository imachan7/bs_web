# CB07 足りない部品一覧

`docs/design/CB07_PLAN.md`（CB07 の全72枚）のうち、既存の部品だけでは表現できないものだけをまとめた。
番号は `FCB07-1`〜`FCB07-20` の20件（該当カードは重複を除き **23枚**、今ある部品だけで書けるカードは **49枚**）。

| 番号 | 部品名 | 使うカード・節 | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|:--|
| FCB07-1 | 【カードスラッシュ】キーワード登録＋手札スピリット破棄のLv1BP参照破壊 | `CB07-056` #2（1枚） | 新キーワード【カードスラッシュ】が `shared/keywords.ts` に未登録。また `activated` のコスト（`discardHandFamily`）または `pay`（`discard from:"hand"`）で破棄した手札スピリットカードの印刷 Lv1BP 以下を `destroy` の `filter` に渡す連携がない（`TargetFilter.maxLv1BpOfLastTarget` は場のスピリット対象専用）。なお `docs/design/CB07_QA.md` には【カードスラッシュ】汎用Q&Aが未収録（CB07-056 の収録Q&Aは 6色扱いの Q23786「赤/紫/緑/白/黄/青のネクサスです。」・Q23787「はい、手札やトラッシュにあるときも6色のカードになります。」のみ）。 | ①`shared/keywords.ts` に `cardSlash: { label: "カードスラッシュ", grant: "labelOnly", labeled: true, ... }` を登録する。②`TargetFilter` に `maxLv1BpOfLastDiscarded?: true` を追加し、直前の `discard`（`lastMoved` の先頭カードID）の印刷 Lv1BP 以下へ `normalizeFilter` で解決する（破壊は `destroy`、コストは `pay` の `discard from:"hand"` または `activated.cost.discardHandFamily`）。※汎用Q&A（効果発揮の有無・破棄不可時の扱い等）は取り込み前に公式確認を推奨。 |
| FCB07-2 | `handActivated` の同名ターン1回制限 | `CB07-014` #1（1枚） | `handActivated` には `timing` / `phase` / `turn` はあるが、`oncePerTurn` / `onceScope: "name"` がない（`magic` や `activated` にはある）。`CB07-014` の【アクセル】は「この効果はターンに1回しか使えず、『自分のアタックステップ』でしか使えない」ため、2回目の使用宣言自体を止める必要がある。 | `handActivated` に `oncePerTurn?: true`・`onceScope?: "name"` を追加し、`PlayerState` のターン使用済み記録で2回目の使用可否を弾く（`magic.oncePerTurnByName` と同型）。 |
| FCB07-3 | `attackRequiresCoreToll` / `blockRequiresSelfCoreToll` の条件つき通常コア・ボイド送り | `CB07-016` #2（1枚） | 既存の `globalConstraint` `attackRequiresCoreToll`（`from: "self"`）と `blockRequiresSelfCoreToll` はコアの移動先がトラッシュ固定であり、「自分のトラッシュにカード名：「アポカリモン」がある間、この効果でトラッシュに置く、[ソウルコア]以外のコアはボイドに置かれる」を表現できない（Q13446：耐性持ちは置かずにアタック/ブロック可、Q13447：コア1個で消滅するスピリットは不可）。 | `attackRequiresCoreToll`・`blockRequiresSelfCoreToll` に `nonSoulToVoidWhen?: AuraCondition`（または `ownTrashHasName`）を追加し、条件成立時に通常コアをボイドへ送る（ソウルコア選択時はトラッシュのまま）。 |
| FCB07-4 | デッキ破棄カードのコスト参照バウンスをコストにその破棄カードを手札回収 | `CB07-025` #2（1枚） | デッキ上から1枚破棄した後、「その破棄したカードのコスト以下の相手のスピリット1体を手札に戻すことで、破棄したカードを手札にする」（Q13462：戻したときは必ず手札に加える）を書くための、`TargetFilter` の「直前に破棄したカードのコスト以下（`maxCostOfLastMilled`）」と、`moveCards from:"trash"` で「直前にデッキから破棄したそのカード自身」を指す指定がない。 | `TargetFilter` に `maxCostOfLastMilled?: true`（`state.lastDeckMill` 先頭カードの印刷コストを `cost.max` へ解決）を追加し、`moveCards from:"trash"` に `onlyLastMilled?: true`（`state.lastDeckMill` のカードのみ対象）を追加して、`sequence([discard(deck,1), pay(return(hand, filter:{maxCostOfLastMilled:true}), moveCards(trash→hand, onlyLastMilled:true))])` で表す。 |
| FCB07-5 | 自他の手元／フィールドを横断して1体を持ち主のデッキ下に戻すコスト | `CB07-034` #2（1枚） | 「手元/フィールドのカード名：「クルモン」1体をデッキの下に戻すことで、自分の手札の系統：「完全体」/「究極体」を持つスピリットカード1枚を、コストを支払わずに召喚する」（Q13479：自分と相手どちらの「クルモン」でもよく、持ち主のデッキの下に戻す）。既存の `return to:"deckBottom"` はフィールド専用、`moveCards from:"tegamoto"` は自分の手元専用で、自他両方の手元・フィールドを横断して1体選ぶコストアクションがない。 | `return`（`to: "deckBottom"`）に `includeTegamoto?: true`（`anySide: true` と併用で自他のフィールド・手元から `filter` に合う1体を選び持ち主のデッキ下へ戻す）を追加するか、専用コストアクションを用意し、`pay` の `cost` から呼ぶ。相手側は耐性を尊重する。 |
| FCB07-6 | 相手選択式の手札破棄回避アクション（破棄しなければ自分ドロー） | `CB07-040` #1（1枚） | 「相手が相手の手札1枚を破棄しなければ、自分はデッキから1枚ドローする」（Q13493：破棄するかどうかは相手が選べる、Q13494：相手の手札が効果を受けないなら破棄できず自分1ドロー）。相手プレイヤーに破棄の可否を選ばせ、破棄しなかった／できなかった場合に `else` アクション（ドロー）を実行する分岐アクションがない。 | 新アクション `{ type: "opponentMayDiscardOr"; count: number; otherwise: EffectAction }` を追加する。相手の手札が0枚または手札耐性で破棄不可なら聞かずに `otherwise` を解決し、破棄可能なら相手に「手札1枚を破棄する／しない」を聞いて分岐する。 |
| FCB07-7 | `TargetFilter` の合体ブレイヴコスト無視指定（`ignoreBraveCost`） | `CB07-042` #2（1枚） | 「このターンの間、ブレイヴのコストを無視して、コスト9以下の相手のスピリットのアタックでは、自分のライフは減らない」。`timedEffect` の `noLifeDamage`（`all: true`）の `filter` に渡す `TargetFilter` には合体ブレイヴのコストを無視する軸がない（`globalConstraint.kourinRestrict.ignoreBraveCost` にしかない）。 | `TargetFilter` に `ignoreBraveCost?: true` を追加し、`matchesTarget` のコスト判定で合体ブレイヴのコスト加算を省いたコスト（ホスト単体コスト＋増減）を参照するようにする。 |
| FCB07-8 | `fieldEvent` `opponentDeckMilled` の発生源絞り込み＋破棄カード種別ごとの各1回分岐 | `CB07-044` #2・`CB07-046` #2（2枚） | ①`fieldEvent` の `opponentDeckMilled` には `bySelfEffectOnly` はあるが、「カード名に「リーパー」を含む自分のスピリットの『相手へのデッキ破棄効果』で破棄されたとき」の発生源絞り込み（`sourceFilter`）がない。②`CB07-046` #2 は破棄されたカード群にスピリット／ブレイヴ・ネクサス／マジックが含まれるかそれぞれ判定して各1回ずつ解決する（Q13509・Q13510）が、`IfCond` に `lastMilledHas`（`CardPick`）がなく、`fieldEvent.condition` の `lastMilledHas*` は `ownDeckMilled` 限定。 | ①`fieldEvent`（`opponentDeckMilled`）に `sourceFilter?: ResolvedTargetFilter`（破棄発生源の自スピリット絞り込み）と `milledPick?: CardPick`（`CB07-044` #2 のスピリットカード破棄時）を追加する。②`IfCond` に `{ lastMilled: CardPick }`（直前のデッキ破棄で `pick` に合うカードが1枚以上あったか）を追加し、`CB07-046` #2 を `sequence` 内の3つの `if`（スピリット→ブレイヴ/ネクサス→マジック）で書く。 |
| FCB07-9 | `costMod` の相手デッキ枚数上限条件（`opponentDeckAtMost`） | `CB07-047` #1（1枚） | 「相手のデッキが20枚以下の間、手札にあるこのカードをコスト1にする」（Q13513：軽減シンボルでさらに減らせる）。`costMod`（`mode: "set"`, `scope: "self"`）の `condition` に `opponentDeckAtMost: number` がない。 | `costMod`（`mode: "set"`）の `condition` に `{ opponentDeckAtMost: number }` を追加し、相手のデッキ枚数が指定値以下の間だけコスト置換を有効にする。 |
| FCB07-10 | `tegamotoSymbolAsField` の召喚カード絞り込み（`summonedPick`） | `CB07-049` #1（1枚） | 「自分の手元にあるこのカードのシンボルは、自分が系統：「成長期」を持つカードを召喚するとき、赤/紫/緑/白/青としても扱い、フィールドにあるものとしても扱う」（Q13523）。既存の `tegamotoSymbolAsField` は無条件で常時フィールド扱いになり、特定の召喚カード（`summonedPick`）の軽減計算だけに限定できない。 | `tegamotoSymbolAsField` に `summonedPick?: CardPick`（指定時はそのカードの召喚軽減計算中だけ有効）を追加し、`shared/cost.ts` の軽減シンボル計算で召喚対象カードと照合する。 |
| FCB07-11 | 相手効果の対象時手札召喚割り込み＋破壊/バウンス耐性付与＆直前破棄カード同系統破壊 | `CB07-050` #1・#2（1枚） | ①#1：「系統：「滅龍」を持つ自分のスピリットが相手の効果の対象になるとき、手札にあるこのカードを1コスト支払って召喚することで、このターンの間、そのスピリット1体は相手の効果で、破壊されず、フィールドから手札/デッキに戻らない」（Q21003〜Q21009）。既存の `targetRedirect` は対象を付け替える専用で、対象を変えずにそのスピリットへ破壊・バウンス耐性を与えて元効果を防ぐ枝がない。また `TimedContent` に相手効果による手札/デッキ戻しだけを防ぐ `effectUnbounceable`（`to: ["hand", "deck"]`）がない。②#2：「この効果で破棄したカードと同じ系統を持つ相手のスピリット1体を破壊する」のための `TargetFilter.sameFamilyAsLastMilled` がない。 | ①`targetRedirect` に `to: "protectTarget"`（`summonFrom: "hand"`, `pay: { fixed: 1 }`, `grant: TimedContent[]`）を追加し、対象に含まれる自スピリット1体を選んで召喚＋`timedEffect`（`effectIndestructible` + 新設 `effectUnbounceable: { by: "opponent", to: ["hand", "deck"] }`）を元効果の解決前に付与する。②`TargetFilter` に `sameFamilyAsLastMilled?: true` を追加し、`state.lastDeckMill` 先頭カードの系統へ解決する。 |
| FCB07-12 | `freeSummonFromHand` の自スピリット入れ替え誘発＋同名ターン1回制限 | `CB07-051` #1（1枚） | 「トラッシュにあるこのカードは、系統：「究極体」を持つ自分の紫1色のスピリットが召喚されたか、入れ替わったとき、コストを支払わずに召喚できる。この効果はターンに1回しか使えない」（Q21010）。既存の `freeSummonFromHand`（`event: "ownSpiritSummoned"`）には「入れ替わったとき（【チェンジ】等の `swapCardWithFieldSpirit`）」の発火と、プレイヤー・カード名単位の `oncePerTurn`（`onceScope: "name"`）がない。 | `freeSummonFromHand`（`event: "ownSpiritSummoned"`）に `alsoOnSwap?: true`（`swapCardWithFieldSpirit` の直後にも誘発）と `oncePerTurn?: true` / `onceScope?: "name"` を追加する。 |
| FCB07-13 | `globalConstraint` のトラッシュ全戻し禁止＋相手の「召喚/《煌臨》できない」効果無効化 | `CB07-057` #1（1枚） | 「お互い、…トラッシュにあるカードすべてはデッキに戻せない」（Q26276：トラッシュ1枚戻しは止めず「トラッシュのカードすべて」をデッキに戻す効果のみ止める）と、「さらに、相手の「召喚/《煌臨》できない」効果は発揮されない」（Q26277：耐性持ちの相手スピリットの効果は残る）に対応する `GlobalConstraintDef` がない。 | `GlobalConstraintDef` に ①`{ type: "noReturnAllTrashToDeck" }`（トラッシュ全カードをデッキへ戻す経路で発生源・カードの双方耐性がない限り止める）②`{ type: "suppressOpponentCantSummonOrKourin" }`（相手の召喚・《煌臨》禁止制約を、発生源が耐性を持たない限り無効化）を追加する。 |
| FCB07-14 | `magic` の条件つき無色化（`colorlessCondition`） | `CB07-059` #2（1枚） | 「さらに、系統：「究極体」を持つ自分の紫のスピリットがいるとき、このマジックの色を無色として扱う」（Q26280：【装甲：紫】等で防げなくなる）。既存の `magic.colorless` は無条件の `true` のみで、盤面条件つきの無色化ができない。 | `magic` に `colorlessCondition?: AuraCondition`（例：`{ ownSpirits: { color: "purple", family: "究極体" }, atLeast: 1 }`）を追加し、`shared/cost.ts` の `magicEffectiveColors` で条件成立時に色を空にする。 |
| FCB07-15 | オープンカードと完全色一致する自スピリットをデッキ下に戻すコスト連動召喚 | `CB07-062` #1（1枚） | 「その中の系統：「成熟期」/「完全体」/「究極体」を持つスピリットカード1枚を、そのカードと色が一致する自分のスピリット1体をデッキの下へ戻すことで、1コスト支払って召喚する」（Q26286：6色カードなら6色スピリットのみ可＝完全色一致）。オープンしたカードを選んでから、そのカードと完全色一致する自スピリットを戻すコスト連動と完全色一致フィルタがない。 | `moveCards`（`from: "revealed"`, `dest: "summon"`, `pay: { fixed: 1 }`）にコスト連動オプション `returnOwnSpiritToDeckBottomExactColor?: true`（選んだ公開カードと色が完全一致する自スピリット1体をデッキ下へ戻して召喚）を追加する。 |
| FCB07-16 | 創界神の移動先指定コア移動・対象ごとターン1回回復・創界神固定コア移動残し | `CB07-CP01` #3・`CB07-CP02` #2/#3・`CB07-CP03` #3（3枚） | ①`takeGrandwalkerCores` の `to: "ownSpirit"` に移動先スピリットを絞り込む `destFilter?: TargetFilter` がなく、「アタックしている「デュークモン」」「「サクヤモン」」への限定移動が書けない（`CB07-CP01` #3・`CB07-CP03` #3）。②`CB07-CP02` #2 の「ターンに1回ずつ、そのスピリットを回復させる」を表す `refresh` の対象個体ごとターン1回制限がない。③`CB07-CP02` #3 の `revive` の `cost.coresToLeaving` は `perTarget: "any" \| 1` のみで、「このネクサスのコア3個をそのスピリットに置く」固定3個指定ができない。 | ①`takeGrandwalkerCores` に `destFilter?: TargetFilter` を追加する（`CB07-CP01` #3 は `pay` 前に相手ライフ減少可能かの判定も含め Q23790 準拠）。②`refresh` に `oncePerTargetPerTurn?: true`（対象スピリット個体ごとにこの効果での回復をターン1回まで記録）を追加する。③`revive.cost.coresToLeaving` の `perTarget` を `"any" \| number` に広げる。 |
| FCB07-17 | `coreReturnBonus` の発生源自身限定＋動的カウンタ加算 | `CB07-X02` #3（1枚） | 「自分のトラッシュにある系統：「成長期」/「成熟期」/「完全体」/「究極体」を持つカード1枚につき、このスピリットの効果でリザーブに置くコアを+1個する」。既存の `coreReturnBonus` は固定値 `amount: number` かつお互いの効果全体が対象で、発生源自身限定（`selfOnly: true`）とカウンタ加算（`amountCounter`）がない。 | `coreReturnBonus` に `selfOnly?: true`（発生源自身の効果のみ）と `amountCounter?: EffectCounter`（`{ ownTrashCards: { family: ["成長期", "成熟期", "完全体", "究極体"] } }`）を追加する。 |
| FCB07-18 | 【チェンジ】使用時の相手リザーブ通常コア支払い許可（同名ターン1回） | `CB07-X03` #1（1枚） | 「このカードの【チェンジ】を『自分のアタックステップ』で使用するとき、相手のリザーブの[ソウルコア]以外のコアでもコストを支払うことができる。この効果はターンに1回しか使えない」（Q13526：自分のコアと混在可、Q13527：使った相手コアは相手のトラッシュへ）。既存の `summonPayFromOppReserve` は召喚コスト専用かつ場の発生源用で、手札の【チェンジ】コスト支払いには対応していない。 | `EffectDefCost` に `{ kind: "changePayFromOppReserve"; levels: null; phaseTurn: { phase: "attack"; turn: "own" }; oncePerTurn: true; onceScope: "name" }` を追加し、`handActivated`（`keyword: "change"`）のコスト支払い経路で相手リザーブ通常コアを許可し、使用時に同名ターン1回枠を消費する。 |
| FCB07-19 | `return`（`deckBottom`）の「(スピリット/アルティメット)1体＋(ネクサス/バースト)1つ」好きな順番戻し | `CB07-X04` #2（1枚） | 「相手のスピリット/アルティメット1体と、相手のネクサス/バースト1つを好きな順番でデッキの下に戻せる」（Q13530：バーストは内容を確認して戻す）。既存の `return to:"deckBottom"` の `eachKinds` は単一種別配列（`"spirit" \| "ultimate" \| "nexus"`）のみで、「スピリット/アルティメットから1体」と「ネクサス/バーストから1つ」を同時に選び好きな順番で戻す指定ができない。 | `return`（`to: "deckBottom"`）に `eachGroups?: ("spiritOrUltimate" | "nexusOrBurst")[]`（または `returnEach` へ `nexusOrBurst` と順番指定を追加）を用意し、2枠から選んで内容確認後に好きな順番でデッキ下に戻せるようにする。 |
| FCB07-20 | `redirectUsedMagic`（`to: "tegamoto"`）の条件つき固定コスト召喚（`require`＋`pay` 併用） | `CB07-X05` #1（1枚） | 「この効果発揮後、このカードはオープンして手元に置く。系統：「完全体」/「究極体」を持つ自分のスピリットがいるとき、手元に置かずに、1コスト支払って召喚できる」。既存の `UsedMagicDestAction` の `after: { kind: "summonInstead" }` は `require`（無償）と `pay`（無条件）が判別共用体で排他になっており、条件つきで1コスト支払って召喚する形が書けない。 | `UsedMagicDestAction` の `after: { kind: "summonInstead" }` で `require` と `pay?: EffectPay`（省略時は `"free"`、または必須明示）を併用できるようにする。 |

---

## カード仕分け

### 今ある部品だけで書けるカード（49枚）
- `CB07-001` ギルモン
- `CB07-002` レオモン（テイマーズ）
- `CB07-003` ダークティラノモン
- `CB07-004` グラウモン
- `CB07-005` ミヒラモン
- `CB07-006` インダラモン
- `CB07-007` メガログラウモン
- `CB07-008` スーツェーモン
- `CB07-009` メギドラモン
- `CB07-010` インプモン
- `CB07-011` ゴブリモン
- `CB07-012` アイスデビモン
- `CB07-013` デビドラモン
- `CB07-015` サンティラモン
- `CB07-017` マジラモン
- `CB07-018` ガルフモン
- `CB07-019` シンドゥーラモン
- `CB07-020` シェンウーモン
- `CB07-021` テリアモン
- `CB07-022` ガードロモン
- `CB07-023` ガルゴモン
- `CB07-024` パジラモン
- `CB07-026` ヴァジラモン
- `CB07-027` ラピッドモン（テイマーズ）
- `CB07-028` バイフーモン
- `CB07-029` モノドラモン
- `CB07-030` サイバードラモン
- `CB07-031` クンビラモン
- `CB07-032` レナモン
- `CB07-033` ロップモン
- `CB07-035` キュウビモン
- `CB07-036` ウェンディモン
- `CB07-037` タオモン
- `CB07-038` ケルビモン（悪）
- `CB07-039` アンティラモン（デーヴァ）
- `CB07-041` ヴィカラーラモン
- `CB07-043` デ・リーパーADR-02 サーチャー
- `CB07-045` デ・リーパーADR-07 パラティスヘッド
- `CB07-048` クルモン
- `CB07-052` 白い羽
- `CB07-053` ヒュプノス
- `CB07-054` デジタルモンスターカードゲーム
- `CB07-055` シャッガイ
- `CB07-058` ファイナル・エリシオン
- `CB07-060` プチツイスター
- `CB07-061` 狐葉楔
- `CB07-X01` デュークモン
- `CB07-X06` サクヤモン
- `CB07-XX01` デュークモン クリムゾンモード

### 部品を待つカード（23枚）
- `CB07-014` ドーベルモン（`FCB07-2`）
- `CB07-016` メフィスモン（`FCB07-3`）
- `CB07-025` メイルドラモン（`FCB07-4`）
- `CB07-034` マクラモン（`FCB07-5`）
- `CB07-040` チャツラモン（`FCB07-6`）
- `CB07-042` マリンエンジェモン（`FCB07-7`）
- `CB07-044` デ・リーパーADR-01 ジュリ（`FCB07-8`）
- `CB07-046` リーパー（`FCB07-8`）
- `CB07-047` マザー デ・リーパー（`FCB07-9`）
- `CB07-049` デジノーム（`FCB07-10`）
- `CB07-050` グラニ（`FCB07-11`）
- `CB07-051` ベヒーモス（`FCB07-12`）
- `CB07-056` ディーアーク（`FCB07-1`）
- `CB07-057` レッドカード（`FCB07-13`）
- `CB07-059` ダークネスクロウ（`FCB07-14`）
- `CB07-062` ブルーカード（`FCB07-15`）
- `CB07-CP01` 松田 啓人（`FCB07-16`）
- `CB07-CP02` 李 健良（`FCB07-16`）
- `CB07-CP03` 牧野 留姫（`FCB07-16`）
- `CB07-X02` ベルゼブモン（`FCB07-17`）
- `CB07-X03` ベルゼブモン ブラストモード（`FCB07-18`）
- `CB07-X04` セントガルゴモン（`FCB07-19`）
- `CB07-X05` ジャスティモン（`FCB07-20`）

## 【カードスラッシュ】の確定（`FCB07-1` / `CB07-056`。2026-12-27 ユーザー確認）

- Lv2 のフラッシュで、場のネクサスから使う（ほかのネクサスの起動する効果と同じ操作）。キーワードは見出しのラベルだけ
- 手札の1枚を破棄 → そのカードに書かれた Lv1 の BP 以下の相手のスピリット/アルティメット1体を破壊、の順
- 「ターンに1回」と書かれていないので、手札がある限り何度でも使える
- 「〜することで」と書かれていないので、破壊できる相手がいなくても使える
