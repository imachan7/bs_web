# CB04（仮面ライダー）足りない部品の設計案

`docs/design/CB04_PLAN.md` で洗い出した足りない部品（`FC4-1`〜`FC4-16`、該当21枚）の設計案。
1カード専用の複合型は作らず、既存の型・ハンドラにパラメータやイベント枝を足す方針でまとめている。

## 目次

| 番号 | 部品の要約 | 該当カード |
| --- | --- | --- |
| [FC4-1](#fc4-1-スピリット状態のブレイヴの特定カード名チェンジ入れ替え許可) | スピリット状態のブレイヴが特定カード名の【チェンジ】入れ替え対象になれる許可 | 059-1・060-1・061-1・062-1・064-1 |
| [FC4-2](#fc4-2-チェンジをコストを支払わずに使用するアクション) | 【チェンジ】をコストを支払わずに使用するアクション（オープン残り破棄後・手札・入れ替えかわり無償召喚） | 050-2・069-2・X03-3 |
| [FC4-3](#fc4-3-kourinfromhandonevent-に自分のスピリットが相手ライフを減らしたときを追加) | `kourinFromHandOnEvent` に自分のスピリットが相手ライフを減らしたときの誘発を追加 | 009-2 |
| [FC4-4](#fc4-4-corestoopponentreservegototrash-の発生源絞り込みに-self-を追加) | `coresToOpponentReserveGoToTrash` の発生源絞り込みに `"self"`（このスピリット自身）を追加 | 023-2 |
| [FC4-5](#fc4-5-fieldevent-に相手のスピリットが入れ替わったときを追加) | `fieldEvent` に相手のスピリットが入れ替わったときのイベントを追加 | 031-1 |
| [FC4-6](#fc4-6-相手の手札すべてを確認し一致不一致枚数ごとに解決するアクション) | 相手の手札すべてを確認し、一致枚数・不一致枚数ごとに効果を解決するアクション | 035-2 |
| [FC4-7](#fc4-7-ifcond-に直前のコア置きで自身以外のスピリットに置いた判定を追加) | `IfCond` に直前のコア置きで自身以外のスピリットに置いた判定（`lastPlacedOnOtherSpirit`）を追加 | 051-1 |
| [FC4-8](#fc4-8-burst-にバースト条件を無視してただちに発動するトリガーを追加) | `burst` に特定条件でバースト条件を無視してただちに発動するトリガーを追加 | 055-1 |
| [FC4-9](#fc4-9-magicrestriction-に相手リザーブコアをトラッシュへ置くトールを追加) | `magicRestriction` に相手リザーブのコアN個をトラッシュへ置くトール（`reserveToTrashToll`）を追加 | 055-3 |
| [FC4-10](#fc4-10-triggered-から呼べる自身手札トラッシュ同状態入れ替えアクション) | `triggered` から呼べる自身⇔手札/トラッシュ同状態入れ替えアクション（`BSC31` `F31-1` の拡張） | 057-1 |
| [FC4-11](#fc4-11-targetfilter-に-samecolorasself-と-triggeredcondition-に-selfmatches-を追加) | `TargetFilter` に `sameColorAsSelf`＋`triggered.condition`・`symbolAddGrant.condition` に `selfMatches` を追加 | 058-2・065-2 |
| [FC4-12](#fc4-12-kourintargetcostas-に重ね先絞り込み-targetfilter-を追加) | `KourinTargetCostAs` に重ね先絞り込み `targetFilter` を追加 | 068-2 |
| [FC4-13](#fc4-13-ブレイヴが相手によってフィールドを離れるとき手元に置ける置換) | ブレイヴが相手によってフィールドを離れるとき（合体中含む）手元に置ける置換 | 070-2 |
| [FC4-14](#fc4-14-ドローステップ置換デッキ上n枚見て1枚手札残りを上か下へ) | ドローステップ置換＋デッキ上N枚見て1枚手札・残りをデッキ上/下へ戻すアクション | 071-1 |
| [FC4-15](#fc4-15-ifcond-stackedonto-に煌臨中判定を追加) | `IfCond` `stackedOnto` に【煌臨中】のスピリットに重ねた判定（`whileKourin: true`）を追加 | X05-2 |
| [FC4-16](#fc4-16-召喚煌臨条件の共通化) | 【召喚/煌臨条件】を《煌臨》の条件判定および条件無視効果と共通化 | XX01-1 |

---

## FC4-1 スピリット状態のブレイヴの特定カード名【チェンジ】入れ替え許可

- **該当カード**：CB04-059（キンタロス）、060（リュウタロス）、061（ウラタロス）、062（ジーク）、064（モモタロス）
- **決まり**：通常、スピリット状態のブレイヴは【チェンジ】の入れ替え対象にできない（`BS43_PARTS.md` §1）。ただしこの効果を持つスピリット状態のブレイヴは、指定されたカード名（完全一致）の【チェンジ】の入れ替え対象になれる（系統：「仮面」やコスト6以下の条件を満たしていなくてもよい：Q20992・Q20994〜Q20997「はい、入れ替えられます。」）。
- **既存の組み合わせで書けない理由**：既存の `change` ハンドラは入れ替え候補を「スピリットのみ」かつ `swap.filter` 一致で絞り込んでおり、スピリット状態のブレイヴを例外許可する制約・付与型が存在しない。`constraint` や `globalConstraint` にも該当項目がない。
- **足す形**：`ConstraintDef`（`server/src/types/constraintDef.ts`）に `{ type: "allowChangeSwapAsBrave"; cardName: string }` を追加し、ブレイヴ側に `kind: "constraint"`, `onlyWhileSpiritState: true`（または `levels: [1]`）で記述する。
- **変える場所**：`server/src/types/constraintDef.ts`、`server/src/logic/actions/` 内の【チェンジ】入れ替え候補列挙（`swap.filter` の判定に「スピリット状態ブレイヴかつ `allowChangeSwapAsBrave.cardName === changeCard.name` なら候補に含める」分岐を追加）。
- **テスト**：
  - 動く：スピリット状態のキンタロス（系統：呪鬼/道化）を「仮面ライダー電王 アックスフォーム」の【チェンジ】で回復状態入れ替えできる。
  - 動かない：同じキンタロスを「仮面ライダー電王 ソードフォーム」など別カード名の【チェンジ】では入れ替えられない。合体中のキンタロスには働かない。
- **確かめたいこと**：なし。

## FC4-2 【チェンジ】をコストを支払わずに使用するアクション

- **該当カード**：CB04-050-2（海賊レッシャーフォーム）、069-2（風都タワー）、X03-3（ディケイド 激情態）
- **決まり**：
  1. `050-2`：デッキ上3枚をオープンし、その中のスピリット1枚の【チェンジ】をコストを支払わずに使用できる。Q13109「【チェンジ】を使用する前です。【チェンジ】はこの効果に割り込んで解決しません。」に従い、使う1枚を決めたら先に残りのカードを破棄し、その後その【チェンジ】を実行する（入れ替えるスピリットは手札に戻る）。
  2. `069-2`：手札にあるカード名に「W」を含むスピリットカード1枚の【チェンジ】をコストを支払わずに使用できる（2択の片方）。
  3. `X03-3`：手札にあるスピリットカード1枚の【チェンジ】をコストを支払わずに使用できる。入れ替え対象の自スピリットがいる場合は入れ替えるかわりに無償召喚か破棄を選び、対象がいなければ破棄のみ（Q13135「いいえ、召喚できません。」、Q13136「いいえ、できません。入れ替えるスピリットがいる場合は、コストを支払わずに召喚するか、破棄するかを選びます。」）。
- **既存の組み合わせで書けない理由**：既存の `moveCards`（`dest: "cast"`）や `magicFreeUseFromHandOrTegamoto` はマジック／【アクセル】向けであり、【チェンジ】の `handActivated` エントリをコスト0で起動し、さらに `X03-3` のように「入れ替え対象の有無を確認した上で入れ替えを無償召喚に差し替える」経路が存在しない。`pay` や `if` の組み合わせでも、オープン領域から残り破棄を挟んで【チェンジ】を起動する流れを表現できない。
- **足す形**：`EffectAction` に `{ type: "useChangeFree"; from: "hand" | "revealed"; pick?: CardPick; swapMode?: "normal" | "summonInsteadOfSwap"; discardRestBeforeUse?: true }` を追加する（`change` 解決時に `swapMode === "summonInsteadOfSwap"` なら入れ替え対象の存在を確認し、いれば無償召喚／破棄の2択、いなければ破棄とする）。
- **変える場所**：`server/src/types/effectAction.ts`、`server/src/logic/actions/`（【チェンジ】実行共通関数へ `free`・`from`・`swapMode` 引数を追加）、`server/src/logic/actions/revealAction.ts`（`discardRestBeforeUse` 時に残りを破棄してから起動）。
- **テスト**：
  - 動く：`050-2` で3枚オープン→残り2枚破棄→1枚の【チェンジ】無償使用し入れ替え（入れ替え元は手札へ）。`069-2` で手札のWの【チェンジ】無償使用。`X03-3` で入れ替え対象があるときに無償召喚または破棄を選択。
  - 動かない：`X03-3` で入れ替え対象の自スピリットがいない場合は召喚できず破棄のみ。`X03-3` で通常の入れ替えは選べない。
- **確かめたいこと**：なし。

## FC4-3 `kourinFromHandOnEvent` に自分のスピリットが相手ライフを減らしたときを追加

- **該当カード**：CB04-009-2（仮面ライダービルド ラビットラビットフォーム）
- **決まり**：系統：「仮面」を持つ自分のスピリットが相手のライフを減らしたとき（アタック・効果の両方）、手札にあるこのカードをそのスピリットに《煌臨》で重ねられる。煌臨条件（コスト6以上）と[ソウルコア]のトラッシュ送りは通常どおり必要（Q13036「いいえ、無視できません。」）。
- **既存の組み合わせで書けない理由**：`fieldEvent` には `ownSpiritReducedLife` が存在するが、手札の《煌臨》カードを誘発させる `kourinFromHandOnEvent` の判別共用体には「自分のスピリットが相手ライフを減らしたとき」の枝が無い。
- **足す形**：`EffectDefTrigger` の `kourinFromHandOnEvent` に `event: "ownSpiritReducedLife"`, `subjectFilter?: ResolvedTargetFilter`（そのスピリット自身にのみ重ねる）を追加する。
- **変える場所**：`server/src/types/effectDefTrigger.ts`、`server/src/logic/fieldEventTriggers.ts`（`ownSpiritReducedLife` 発火地点で手札の `kourinFromHandOnEvent` を収集して `resolveHandKourin` を積む）。
- **テスト**：
  - 動く：コスト6以上の系統：「仮面」自スピリットが相手ライフを減らした直後に、手札の009をそのスピリットへ《煌臨》できる。
  - 動かない：コスト5以下の仮面スピリットがライフを減らしても重ねられない（Q13036）。ライフを減らしたスピリット以外の自スピリットには重ねられない。
- **確かめたいこと**：なし。

## FC4-4 `coresToOpponentReserveGoToTrash` の発生源絞り込みに `"self"` を追加

- **該当カード**：CB04-023-2（ナスカ・ドーパント）
- **決まり**：Lv3の間、「このスピリットの効果で相手のリザーブに置かれるコアすべては相手のトラッシュに置かれる」。自身の 023-1 だけでなく、自身に付与された効果・合体ブレイヴの効果で相手リザーブへ置かれるコアも含めて相手トラッシュへ振り替える。
- **既存の組み合わせで書けない理由**：既存の `GlobalConstraint` `coresToOpponentReserveGoToTrash` は `source?: { side: "own"; type: "spirit"; family: string }` しか持たず、発生源のインスタンス一致（このスピリット自身）を指定できない。`023-1` の `removeCores` 内で `if` 分岐しても、合体ブレイヴや他から得た効果で置かれるコアに対応できない。
- **足す形**：`GlobalConstraint` の `coresToOpponentReserveGoToTrash` の `source` を `source?: "self" | { side: "own"; type: "spirit"; family: string }` に拡張する。
- **変える場所**：`server/src/types/globalConstraint.ts`、`server/src/logic/coreRemoval.ts`（振り替え判定で `source === "self"` のとき `currentEffectSource.instanceId === constraintSource.instanceId` を照合）。
- **テスト**：
  - 動く：Lv3のナスカ・ドーパントのアタック時効果（023-1）で除去する6コアが相手トラッシュへ置かれる。
  - 動かない：Lv2以下のナスカ・ドーパントや、他の自スピリットの効果で相手リザーブへ置かれるコアは通常どおり相手リザーブへ置かれる。
- **確かめたいこと**：なし。

## FC4-5 `fieldEvent` に相手のスピリットが入れ替わったときを追加

- **該当カード**：CB04-031-1（仮面ライダーエターナル）
- **決まり**：「相手のスピリットが相手の効果で召喚されたか、入れ替わったとき、そのスピリットすべてを疲労させる。」【チェンジ】や `handSwapWithField`・`swapSelfWithZone` 等で相手のスピリットが入れ替わったときに誘発し、入れ替わって場に出た相手スピリットを疲労させる。
- **既存の組み合わせで書けない理由**：`FIELD_EVENTS` には `opponentEffectSummoned`（相手の効果で召喚されたとき）はあるが、入れ替わり（非召喚移動）を通知するイベントが存在しない。
- **足す形**：`FIELD_EVENTS`（`server/src/types/fieldEvent.ts`）に `"opponentSpiritSwapped"` を追加し、`CB04-031-1` は `opponentEffectSummoned` と `opponentSpiritSwapped` の2エントリ（または複数イベント対応）で同じ `exhaust`（`target: "eventSubject"`）を呼ぶ。
- **変える場所**：`server/src/types/fieldEvent.ts`、`server/src/logic/fieldEventTriggers.ts`、`server/src/logic/actions/` の入れ替え完了点（【チェンジ】・`handSwapWithField`・`FC4-10` の入れ替え後）。
- **テスト**：
  - 動く：相手が【チェンジ】で入れ替えた回復状態のスピリット、または相手の効果で召喚されたスピリットが即座に疲労する。
  - 動かない：相手の通常の召喚（メインステップ召喚・手札の通常召喚）では誘発しない。
- **確かめたいこと**：なし。

## FC4-6 相手の手札すべてを確認し一致・不一致枚数ごとに解決するアクション

- **該当カード**：CB04-035-2（仮面ライダーW サイクロンジョーカーエクストリーム）
- **決まり**：相手の手札すべてを見て、その中のスピリットカード1枚につき相手のスピリット/アルティメット1体を疲労させ、それ以外のカード1枚につきボイドからコア1個をこのスピリットに置く。スピリットカードでありマジックカードとしても扱うカードは「スピリットカード」にのみ数え、「それ以外のカード」には数えない（Q13081「いいえ、疲労させる効果は発揮しますが、コアは増やせません。」）。
- **既存の組み合わせで書けない理由**：既存の `EffectCounter` は相手の手札総数（`opponentHand`）しか数えられず、非公開領域である相手手札の内容を公開確認した上で「条件一致枚数」と「不一致枚数（補集合）」をそれぞれ別アクションの回数へ渡す仕組みが存在しない。
- **足す形**：`EffectAction` に `{ type: "inspectOpponentHand"; match: CardPick; onMatchPerCard: EffectAction; onNonMatchPerCard?: EffectAction }` を追加し、相手手札を自分へ公開した上で `match` 一致枚数（重複カウントなし・補集合で非一致枚数を算出）をそれぞれのアクションの `count` へバインドして同時解決する。
- **変える場所**：`server/src/types/effectAction.ts`、`server/src/logic/actions/index.ts`（新ハンドラ追加）、クライアント側の一時公開ログ/表示（既存 `reveal` 表示を流用）。
- **テスト**：
  - 動く：相手手札がスピリット2枚・マジック1枚のとき、相手スピリット/アルティメット2体疲労＋自身にコア1個。
  - 動かない：相手手札0枚なら両方0。マジックとしても扱うスピリットカード1枚のみのとき、1体疲労のみでコアは増えない（Q13081）。
- **確かめたいこと**：なし。

## FC4-7 `IfCond` に直前のコア置きで自身以外のスピリットに置いた判定を追加

- **該当カード**：CB04-051-1（仮面ライダークローズ）
- **決まり**：自分のトラッシュの[ソウルコア]以外のコア2個までを系統：「仮面」を持つ自分のスピリットに好きなだけ置く。この効果でこのスピリット以外のスピリットにコアを置いたとき、BP5000以下の相手のスピリット1体を破壊する。
- **既存の組み合わせで書けない理由**：既存の `IfCond` には `{ lastPlacedOnSelf: true }` しかなく、「自身以外のスピリットに1個以上置いた」（自身と他スピリットの両方に1個ずつ置いた場合も含む）を表す条件が無い。`{ not: { lastPlacedOnSelf: true } }` だと0個置いた場合や「自身1個＋他1個」の場合を誤判定する。
- **足す形**：`IfCond`（`server/src/types/ifCond.ts`）に `| { lastPlacedOnOtherSpirit: true }` を追加し、`placeCores` 解決時に `ctx` へ「自身以外のスピリットに1個以上置いたか」を記録する。
- **変える場所**：`server/src/types/ifCond.ts`、`server/src/logic/ifCond.ts`、`server/src/logic/actions/placeCores.ts`。
- **テスト**：
  - 動く：他の仮面スピリットに1個以上（自身1個＋他1個でも可）置いたとき、BP5000以下の相手スピリット1体を破壊。
  - 動かない：自身のみに2個置いた場合・0個置いた場合・トラッシュにソウルコアしか無かった場合は破壊しない。
- **確かめたいこと**：なし。

## FC4-8 `burst` にバースト条件を無視してただちに発動するトリガーを追加

- **該当カード**：CB04-055-1（仮面ライダークローズチャージ）
- **決まり**：セットしているこのバーストは、カード名に「ビルド」/「クローズ」を含む自分のスピリットがアタックしたとき、バースト条件を無視してただちに発動できる。通常のバーストと異なりフィールドの他の効果の解決を待たず、『このスピリットのアタック時』や「アタックしたとき」の効果解決に入る前に発動宣言・即時解決する（他のアタック時効果の解決に入った後では発動できない：Q13128・Q13129）。
- **既存の組み合わせで書けない理由**：既存の `burst` は `event` による通常バースト待機列にしか載らず、アタック宣言直後に他誘発より先へ割り込んでバースト条件を無視して即時発動するフックが無い。
- **足す形**：`EffectDefTrigger` の `burst` エントリに任意の `immediateOn?: { event: "ownSpiritAttacked"; subjectFilter: TargetFilter }` を追加し、アタック宣言直後（`onAttack` 誘発列の解決開始前）にセット中バーストを確認して発動可否を問う。
- **変える場所**：`server/src/types/effectDefTrigger.ts`、`server/src/logic/GameEngine.ts`（アタック宣言処理の `onAttack` 解決前）、`server/src/logic/keywords/burst.ts`（条件無視即時発動入口）。
- **テスト**：
  - 動く：名称「ビルド」または「クローズ」の自スピリットがアタック宣言した直後、その『アタック時』より先に055を発動しコスト6以下3体破壊＋無償召喚できる。
  - 動かない：別名称スピリットのアタックでは発動不可。他の『アタック時』の解決に入った後では発動できない（Q13129）。
- **確かめたいこと**：なし。

## FC4-9 `magicRestriction` に相手リザーブコアをトラッシュへ置くトールを追加

- **該当カード**：CB04-055-3（仮面ライダークローズチャージ）
- **決まり**：Lv2-3『自分のアタックステップ』中、「相手は、相手のリザーブのコア2個を相手のトラッシュに置かなければマジックカードを使用できない。」通常のコスト支払いとは別に、軽減不可かつリザーブ限定で2個をトラッシュへ置く必要がある。
- **既存の組み合わせで書けない理由**：既存の `GlobalConstraint` `opponentActivationUseCost` は「Nコスト余分に支払う」（フィールドコア・軽減の扱いあり）であり、「相手のリザーブのコア2個を相手のトラッシュに置く」（リザーブ限定・軽減不可・トラッシュ送り）を表現できない。`magicRestriction` にも該当する `restriction` が無い。
- **足す形**：`EffectDefContinuous` の `magicRestriction` に `| { restriction: "reserveToTrashTollOpponent"; count: number }` を追加する。
- **変える場所**：`server/src/types/effectDefContinuous.ts`、`shared/rules/handUsage.ts`（マジック使用可能判定で相手リザーブに `count` 個以上あるか確認）、`server/src/logic/GameEngine.ts`（マジック使用支払い時にリザーブから `count` 個をトラッシュへ移す）。
- **テスト**：
  - 動く：相手リザーブに2個以上あれば、マジック使用時に2個をトラッシュへ置いて使用できる。
  - 動かない：相手リザーブが1個以下（スピリット上に多数あっても不可）ならマジックを使用できない。相手ターン・Lv1では課されない。
- **確かめたいこと**：なし。

## FC4-10 `triggered` から呼べる自身⇔手札/トラッシュ同状態入れ替えアクション

- **該当カード**：CB04-057-1（ネガタロス）
- **決まり**：【合体時】『このスピリットのアタック時』任意で、この合体スピリットを自分の手札/トラッシュにあるカード名：「仮面ライダーネガ電王 ネガフォーム」1枚と同じ状態（疲労・コア・合体状態引き継ぎ）で入れ替えることができる（元のスピリットは手札へ戻る）。
- **既存の組み合わせで書けない理由**：既存の `handSwapWithField` は手札からのフラッシュ起動専用であり、場のスピリットのアタック時誘発から起動できない。また `BSC31` の `F31-1`（場のスピリットから始める手札との入れ替え）は手札限定・フラッシュ起動想定のため、トラッシュからの入れ替えと `triggered`（`EffectAction`）からの呼び出しに対応する必要がある。
- **足す形**：`EffectAction` に `{ type: "swapSelfWithZone"; zones: ("hand" | "trash")[]; pick: CardPick; keepState: true; optional?: true }` を追加する（`BSC31` `F31-1` の入れ替え本体と共通化する）。
- **変える場所**：`server/src/types/effectAction.ts`、`server/src/logic/actions/`（入れ替え共通処理：コア・ブレイヴ・疲労状態・バトル継続を引き継ぎ、元のホストを手札へ戻す）。
- **テスト**：
  - 動く：ネガタロス合体中のアタック時に、手札またはトラッシュの「仮面ライダーネガ電王 ネガフォーム」と疲労状態・合体維持のまま入れ替わりバトル継続。
  - 動かない：手札・トラッシュに該当カードが無い、またはスピリット状態のネガタロス単体では発揮しない。
- **確かめたいこと**：入れ替え元のスピリットは「手札に戻る」でよいか（汎用編「スピリットを入れ替える」の標準どおり。トラッシュのカードと入れ替えた場合も元のスピリットは手札に戻る扱い）。

## FC4-11 `TargetFilter` に `sameColorAsSelf` と `triggered.condition` に `selfMatches` を追加

- **該当カード**：CB04-058-2（プリズムビッカー）、CB04-065-2（カイゾクハッシャー）
- **決まり**：
  1. `058-2`：【合体中】『このスピリットのアタック時』カード名に「エクストリーム」を含むスピリットとの合体中、このスピリットに緑のシンボル1つを追加する。
  2. `065-2`：【合体時】『このスピリットのアタック時』カード名に「ビルド」を含むスピリットとの合体時、このスピリット（合体ブレイヴ込みの実効色）と同じ色を含む相手のスピリット1体を破壊する（例：赤/白のビルド＋青の本ブレイヴなら赤/白/青のいずれかを含む相手スピリットが対象：Q20998「はい、その通りです。」）。
- **既存の組み合わせで書けない理由**：`TargetFilter` には `sameColorAsPaid`・`sameColorAsBattleLoser` はあるが、発生源自身（合体スピリット全体の実効色）と同じ色を指す軸が無い。また `AuraCondition` には `{ selfMatches: ResolvedTargetFilter }` があるが、`triggered.condition` と `symbolAddGrant.condition` にはまだ無いため「特定カード名のスピリットとの合体中/合体時」を直接書けない。
- **足す形**：
  1. `TargetFilter`（`server/src/types/targetFilter.ts`）に `sameColorAsSelf?: true` を追加（`normalizeFilter` で `instColors(board, ownerPid, selfInst)` を `color` 配列へ展開）。
  2. `EffectDefTrigger` の `triggered.condition` および `EffectDefContinuous` の `symbolAddGrant.condition` に `| { selfMatches: ResolvedTargetFilter }` を追加（`AuraCondition` と同じ判定関数を流用）。
- **変える場所**：`server/src/types/targetFilter.ts`、`shared/rules/targetFilter.ts`、`server/src/types/effectDefTrigger.ts`、`server/src/types/effectDefContinuous.ts`、`server/src/logic/triggers.ts`、`server/src/logic/state/continuous.ts`。
- **テスト**：
  - 動く：赤/白のビルド＋青の本ブレイヴ合体中、アタック時に赤・白・青のいずれかの相手スピリット1体を破壊できる（Q20998）。
  - 動かない：緑単色の相手スピリットは破壊不可。カード名に「ビルド」を含まないスピリットとの合体時は不発。
- **確かめたいこと**：なし。

## FC4-12 `KourinTargetCostAs` に重ね先絞り込み `targetFilter` を追加

- **該当カード**：CB04-068-2（地球の本棚）
- **決まり**：Lv2『自分のアタックステップ』自分がカード名に「W」を含むカードを《煌臨》するとき、系統：「仮面」を持つ自分のスピリットすべてのコストを+3する（例：コスト4の仮面スピリットにコスト7以上条件のWを重ねられる：Q23744「はい、重ねられます。」）。
- **既存の組み合わせで書けない理由**：既存の `KourinTargetCostAs` は `target: "self" | "ownAll"` のみで、`ownAll` の対象を系統等で絞り込む軸が無い。
- **足す形**：`KourinTargetCostAs`（`server/src/types/kourin.ts`）に `targetFilter?: TargetFilter` を追加し、`target: "ownAll"` のときに重ね先スピリットが `targetFilter` を満たすか判定する。
- **変える場所**：`server/src/types/kourin.ts`、`shared/rules/kourin.ts`（`kourinTargetCostAs` 評価箇所）。
- **テスト**：
  - 動く：Lv2自アタックステップに、系統：「仮面」コスト4の自スピリットへ《煌臨：コスト7以上》のWを重ねられる（Q23744）。
  - 動かない：系統：「仮面」を持たない自スピリットや、相手アタックステップ・W以外の《煌臨》ではコスト+3されない。
- **確かめたいこと**：なし。

## FC4-13 ブレイヴが相手によってフィールドを離れるとき手元に置ける置換

- **該当カード**：CB04-070-2（デンライナー）
- **決まり**：Lv2の間、系統：「道化」を持つ自分のブレイヴが相手によってフィールドを離れるとき（破壊・消滅・手札/デッキ戻し。合体スピリットが破壊等されて合体中のブレイヴが離れる場合も含む：Q23746・Q23747）、任意でオープンして自分の手元に置ける。
- **既存の組み合わせで書けない理由**：既存の `reviveOnDestroy` はスピリット（またはスピリット状態）の破壊待機が対象であり、合体スピリットが相手によって破壊・バウンス・消滅した際の `detachBravesOnLeave` 経路で「トラッシュや手札ではなく手元へ置く」選択肢を差し込む仕組みが無い。
- **足す形**：`EffectDefTrigger` に `kind: "braveLeaveReplace"`, `levels: number[] | null`, `byOpponentOnly: true`, `filter: TargetFilter`, `to: "tegamoto"`, `optional: true` を追加し、合体ブレイヴ離脱（`detachBravesOnLeave`）とスピリット状態ブレイヴの離脱の両方で確認する。
- **変える場所**：`server/src/types/effectDefTrigger.ts`、`server/src/logic/removal.ts`・`server/src/logic/bounce.ts`（ブレイヴがトラッシュ/手札/デッキへ移る直前の共通出口）。
- **テスト**：
  - 動く：合体スピリットが相手によって破壊されたとき、合体していた系統：「道化」ブレイヴをトラッシュでなく手元へ置ける（Q23747）。スピリット状態の道化ブレイヴが相手効果でバウンス・破壊されたときも手元へ置ける（Q23746）。
  - 動かない：自分の効果による破壊・離脱や、系統：「道化」を持たないブレイヴでは発揮しない。
- **確かめたいこと**：なし。

## FC4-14 ドローステップ置換＋デッキ上N枚見て1枚手札・残りを上か下へ

- **該当カード**：CB04-071-1（時の分岐点）
- **決まり**：自分のドローステップでドローするかわりに、自分のデッキの上から2枚のカードの内容を自分だけ見ることができる。その中のカード1枚を手札に加え、残ったカードはデッキの上か下に戻す。2つ配置していても「ドローするかわりに」なので1回しか使えない（Q23748「いいえ、できません。」）。
- **既存の組み合わせで書けない理由**：既存の `peekOwnDeckTop` は見てデッキの上か下へ振り分けるだけで「1枚を手札に加えて残りを上か下へ戻す」ことができない。またドローステップの置換自体は `coreStepReplace` と同型の1ターン1回置換（`drawStepReplace`）として扱うと2枚配置時の非重複（Q23748）も自然に保証できる。
- **足す形**：
  1. `EffectDefContinuous` に `coreStepReplace` の兄弟として `kind: "drawStepReplace"`, `levels: number[] | null`, `optional: boolean`, `action: EffectAction` を追加（ドローステップの通常ドロー前に先頭1件だけ置換確認）。
  2. `EffectAction` の `peekOwnDeckTop` に `takeToHand?: number`（見た中から指定枚数を手札に加え、残りを上/下へ戻す）を追加。
- **変える場所**：`server/src/types/effectDefContinuous.ts`、`server/src/types/effectAction.ts`、`server/src/logic/PhaseManager.ts`（ドローステップ本体）、`server/src/logic/actions/moveCards.ts`（`peekOwnDeckTop` の手札回収段階）。
- **テスト**：
  - 動く：ドローステップに通常ドローのかわりにデッキ上2枚を確認し、1枚手札・残り1枚をデッキ上または下へ戻す。
  - 動かない：時の分岐点を2つ配置しても1回しか使えない（Q23748）。置換を断った場合は通常どおりドローする。
- **確かめたいこと**：なし。

## FC4-15 `IfCond` `stackedOnto` に【煌臨中】判定を追加

- **該当カード**：CB04-X05-2（仮面ライダーW サイクロンジョーカーゴールドエクストリーム）
- **決まり**：『召喚/煌臨時』効果の後半「さらに、【煌臨中】のスピリットに《煌臨》していたとき、ボイドからコア2個をこのスピリットに置き、自分はデッキから2枚ドローする。」重ねる直前の重ね先スピリットがすでに煌臨元カードを1枚以上持っていた（【煌臨中】だった）ときのみ成立する。
- **既存の組み合わせで書けない理由**：既存の `IfCond` の `stackedOnto` は `{ kind: "spirit" | "brave"; family?: string; nameContains?: string }` しか持たず、重ねる直前に重ね先が【煌臨中】だったかのフラグを持たない（重ねた後は自身も【煌臨中】になるため、重ねた後の盤面を見ても区別できない）。
- **足す形**：`StackedOntoInfo` および `IfCond` の `stackedOnto` に `whileKourin?: true` を追加し、重ねる直前の `instIsKourin(target)` を `StackedOntoInfo` に記録して `withStackedOnto` で判定する。
- **変える場所**：`server/src/types/ifCond.ts`、`server/src/types/internalAction.ts`（`StackedOntoInfo`）、`server/src/logic/keywords/kourin.ts`、`server/src/logic/ifCond.ts`。
- **テスト**：
  - 動く：すでに煌臨元を持つスピリットにX05を《煌臨》したとき、2コア置き＋2ドローが発揮する。
  - 動かない：煌臨元を持たない通常スピリットへの《煌臨》、または通常の召喚では2コア置き＋2ドローは発揮しない。
- **確かめたいこと**：なし。

## FC4-16 【召喚/煌臨条件】の共通化

- **該当カード**：CB04-XX01-1（仮面ライダークウガ アルティメットフォーム）
- **決まり**：【召喚/煌臨条件：自分のライフ3以下】は通常召喚・効果召喚だけでなく《煌臨》にも掛かり（Q13147「はい、ライフが3以下でなければ重ねられません。」）、条件を無視して《煌臨》できる効果ではこの条件も無視できる（Q13149「はい、無視できます。」）。なお《煌臨》の重ね先は「対象の自分のスピリット」なのでアルティメットには重ねられない（Q13148）。
- **既存の組み合わせで書けない理由**：既存の `CardData.summonCondition` は召喚経路（通常召喚・効果召喚）でのみチェックされており、《煌臨》の実行可否判定（`shared/rules/kourin.ts`）では参照されていない。
- **足す形**：`EffectDef` の `kourin` に `requireSummonCondition?: true`（または `CardData` に `kourinConditionSharesSummonCondition?: true`）を追加し、`shared/rules/kourin.ts` の《煌臨》条件判定で `card.summonCondition` を評価する（`conditionIgnore` 指定時はスキップする）。
- **変える場所**：`server/src/types/effectDef.ts`（または `server/src/type.ts`）、`shared/rules/kourin.ts`、`server/src/logic/keywords/kourin.ts`。
- **テスト**：
  - 動く：自ライフ3以下のときコスト5以上の自スピリットに《煌臨》でき、条件無視効果があればライフ4以上でも《煌臨》できる（Q13149）。
  - 動かない：自ライフ4以上では通常《煌臨》不可（Q13147）。ライフ3以下でも自アルティメットには《煌臨》不可（Q13148）。
- **確かめたいこと**：なし。

---

## 決まったこと（2026-12-25。レビュー）

1. **FC4-7 は足さない**：051-1 の「このスピリット以外のスピリットにコアを置いたとき」は、今ある `if` の `cond: { lastTargetMatches: { excludeSelf: true } }` で書ける（`placeCores` は置いた先を記録している）
2. **FC4-14 は小さくする**：「自分のドローステップでドローするかわりに」は、`step:"draw"`＋`beforeStepAction: true`＋`skipDrawStep` で書ける（手本：BS30-067・BSC23-048・BSC31-051）。足すのは `peekOwnDeckTop` の `takeToHand` だけ。2つ配置しても2回目は使えない（Q23748）ことをテストする
3. **FC4-6 は数える部品にする**：専用のアクション（`inspectOpponentHand`）は作らない。`peekOpponentHand` に「すべて見る」を足し、`EffectCounter` に「相手の手札で `CardPick` に合う枚数」と「合わない枚数」を足す。疲労とコアは今ある `exhaust`・`placeCores` に `countCounter` で渡す。マジックとしても扱うスピリットカードは「スピリットカード」だけに数える（Q13081）
4. **FC4-10**：手札のカードと入れ替えたら、元のスピリットは手札へ（Q554・Q1138）。**トラッシュのカードと入れ替えたときの行き先はユーザーに確認中**（公式の答えは無い）。057 は最後に作る
5. **FC4-10 の入れ替え本体は、BSC31 の F31-1 と同じ関数を使う**。F31-1 が入ってから作る
6. **FC4-5**：入れ替えの完了を知らせる場所は、入れ替えの共通処理（`handSwap.ts`）の1か所だけにする
7. **CB04-012-1**：`return`（`to:"deckBottom"`・`target:"opponentBrave"`）に、合体しているスピリットの絞り込み `hostFilter` を足した（「疲労状態の相手の合体スピリットの」）
8. **CB04-066-1**：`reviveGroupAll` の `cost: { handDiscardOne }` が払われていなかったのを直した（BS36-067 も同じ）
9. **CB04-034-1**：`flashSummonFromTrash` の `payRequirement` に `"reserveOnly"`（支払いも上に置くコアもリザーブだけ）を足した
10. **CB04-053-1**：`moveCards` の `atEndStep`（召喚した個体をエンドステップに〜する）は、手札からの召喚でも効くようにした
11. **CB04-046-2**：回復状態のときは、相手を手札に戻せない（Q13095）。うちの確定規則「〜することで回復する、は回復状態でも使える」（2026-12-04）と食い違うので、ユーザーに確認中。046 は Q&A に合わせてある
12. **FC4-9・FC4-11 の `selfMatches` は足さずに済んだ**：055 は `effectTax`（`on:"magic"`・`blocksUse`・`removeCores`）、065 は `if` の `self`、058 は `symbolAddGrant` の `filter`
13. **CB04-070-2**：同時に2体の道化のブレイヴが離れたとき、手元に置けるのは何体かをユーザーに確認中。今は、スピリット状態で同時に破壊されたときだけ1体（Q22359 の扱い）、ほかの離れ方では1体ずつ聞く
14. **CB04-031-1**：【神速】での召喚も「効果で召喚された」に入る（Q270「はい、召喚できます。」の質問が、「効果で召喚できない」効果の対象に【神速】を挙げている）
