# CB08 不足部品一覧

対象：`data/staging/CB08.json`（全86枚）
処理順の表：`docs/design/CB08_PLAN.md`

| 番号 | 部品名 | 使うカード・節 | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|---|---|---|---|---|
| FCB08-1 | 自デッキ枚数カウンタ（`ownDeck`）＋ `burstSetImmunity` のデッキ枚数条件 | CB08-010 #2、CB08-011 #1、CB08-X02 #3 | `EffectCounter` に自分のデッキ残枚数を返す軸がなく、`burstSetImmunity` の `condition` にもデッキ枚数条件がない。 | `EffectCounter` に `"ownDeck"` を追加し、`burstSetImmunity.condition` に `{ ownDeckAtLeast: number }` を追加する。`addSymbol` の `per` でも `ownDeck` を使えるようにする。 |
| FCB08-2 | お互いの【チェンジ】効果発揮後イベント（`anyChangeResolved`） | CB08-014 #1・#3 | `freeSummonFromHand`・`FieldEvent` のどちらにも【チェンジ】効果発揮後を通知するイベントがない。 | `FieldEvent` と `freeSummonFromHand` に `anyChangeResolved`（`phase`/`turn` 絞り込み付き）を追加し、【チェンジ】解決末尾（破棄/入れ替え完了後）で発火させる。 |
| FCB08-3 | `symbolWhenSummoning` の【チェンジ】使用対応＋複数色各1シンボル追加 | CB08-017 #2 | 既存の `symbolWhenSummoning` はスピリット召喚時のみ・単色または同色N個追加のみで、【チェンジ】使用時の軽減計算と「赤と紫を1つずつ追加」を表現できない。 | `symbolWhenSummoning` に `alsoOnChangeCardFilter?: CardPick` と `symbols?: SymbolMark[]` を追加し、コスト軽減計算（召喚および【チェンジ】使用）で該当シンボルを追加カウントする。 |
| FCB08-4 | トラッシュ除外枚数の2倍扱い（`trashExcludeCountAs`） | CB08-021 #1 | 特定カード名（「ゲムデウスバグスター」）の効果によるゲームからの除外枚数を、トラッシュにある別カードが2枚分としてカウントさせる継続効果がない。 | 継続効果 `trashExcludeCountAs`（`zone: "trash"`, `sourceName: string`, `pick: CardPick`, `countAs: number`）を追加し、除外枚数選択時にこのカード1枚を2枚分として選択・集計できるようにする。 |
| FCB08-5 | `costMod` のフィールドマジック条件（`ownFieldMagics`） | CB08-022 #1、CB08-023 #1、CB08-024 #1、CB08-028 #1、CB08-030 #1、CB08-067 #1 | 既存の `costMod`（`mode: "set"`, `scope: "self"`）には `zones: ["hand","trash"]` がすでにあるが、`condition` に自フィールドのマジックカード名存在条件がない（軽減シンボルはそのまま効く：Q13625）。 | `costMod.condition`（`AuraCondition`）に `{ ownFieldMagics: CardPick }` を追加し、召喚コスト計算時に基本コストを置換したうえで軽減シンボルを通常通り適用する。 |
| FCB08-6 | `constraint`（`immuneToOpponentEffects`）の例外発生源フィルタ（`exceptSourceFilter`） | CB08-033 #2 | 既存の `constraint`（`immuneToOpponentEffects`）は「〜以外の相手の効果を受けない」という除外条件（「コスト1の相手のスピリット以外」）を持てない。 | `immuneToOpponentEffects` に `exceptSourceFilter?: TargetFilter` を追加し、発生源が `exceptSourceFilter` に合致する場合のみ耐性を適用しない判定を入れる。 |
| FCB08-7 | `freeSummonFromHand` の自スピリット手札入れ替え誘発＋`uniqueByName` | CB08-034 #1、CB08-069 #1 | 既存の `freeSummonFromHand` に「自分のスピリットが手札から入れ替わったとき（【チェンジ】等の入れ替え）」の誘発イベントがなく、`CB08-034` の「召喚または手札入れ替え」＋`〔重複不可〕`＋召喚時点在籍チェック（Q29242）を1つで書けない。 | `freeSummonFromHand` に `ownSpiritSwappedFromHand`（`ownSpiritSummoned` と併用可）と `uniqueByName?: true` を追加し、入れ替え完了時および召喚時点で既に手札/トラッシュにあったカードだけを候補提示する。 |
| FCB08-8 | 【チェンジ】入れ替え対象指定時の割り込み誘発（`onSelfChangeSwapTarget`） | CB08-036 #1、CB08-037 #1 | Q13566・Q13567 の通り、【チェンジ】解決中で入れ替え対象にこのスピリットを指定した瞬間、手札に戻る前に割り込んで発揮し、特定名の【チェンジ】なら「かわりに」別効果へ置換するフックがない。 | 継続効果/誘発 `onSelfChangeSwapTarget`（`levels`, `changeCardFilter: CardPick`, `actions: EffectAction[]`）を追加し、`change` アクションで対象確定直後・手札戻し直前に割り込み解決する（`if` 条件で `changeCard` の名前判定を参照可）。 |
| FCB08-9 | `moveCards`（`picks`）の全枠召喚必須チェック（`requireAllPicks`） | CB08-039 #2 | Q13568 の通り、LとRの両方を1枚ずつ召喚できるときしかフラッシュ効果自体を発揮できないが、既存の `moveCards` には複数 `picks` すべてを満たせなければ起動不可とする事前検証がない。 | `moveCards` に `requireAllPicks?: true` を追加し、`pay` / `activated` の起動可否判定（`canResolve`）で全枠に有効な候補が揃っていることを要求する。 |
| FCB08-10 | `colorAs` の神シンボル扱い（`alsoGodSymbol`） | CB08-044 #2 | 既存の `colorAs` は6色の追加のみで、「紫/神としても扱う」の神シンボル追加に対応していない。 | `colorAs`（またはシンボル種別拡張）に `alsoSymbols?: SymbolMark[]`（`"god"` を含む）を追加し、軽減計算・シンボル判定で神シンボルとしても数える。 |
| FCB08-11 | 新キーワード《檀黎斗神煌臨》 | CB08-045 #1 | 新キーワード。《煌臨》として扱うが《神煌臨》としては扱わない（Q13576）。通常のソウルコア破棄に加えて、カード名に「檀黎斗」を含む自分の創界神ネクサスのコア1個を自分のスピリットに置く代替コストで《煌臨》できる。 | 詳細設計は下記「新キーワード《檀黎斗神煌臨》の設計案」を参照。`kourin` 定義に `keyword: "檀黎斗神煌臨"`、`countsAsKourin: true`、`countsAsGodKourin: false`、`altCost: { grandwalkerCoreToSpirit: { nameIncludes: "檀黎斗", count: 1 } }` を追加する。 |
| FCB08-12 | `AuraCondition` の自スピリットバトル中条件（`ownInBattleMatches`） | CB08-046 #2 | 既存の `AuraCondition` には `ownAttackerMatches`（アタック中のみ）しかなく、アタック・ブロック双方を含む「自分のスピリットの『ブレイド』がバトルしている間」を表せない。 | `AuraCondition` に `{ ownInBattleMatches: TargetFilter }` を追加し、現在バトル中の自側当事者（アタッカーまたはブロッカー）がフィルタに一致する間成立とする。 |
| FCB08-13 | 手札【チェンジ】破棄先の手元置換（`changeDiscardToTegamoto`） | CB08-048 #2 | 手札から使用した【チェンジ】カードを破棄する際、破棄するかわりにオープンして手元に置く置換効果がない。 | 継続効果 `changeDiscardToTegamoto`（`levels`, `fromHandOnly: true`, `optional: true`）を追加し、`change` アクションの「破棄する」分岐で任意に手元へ送れるようにする。 |
| FCB08-14 | `BorrowedEffectAction`（`fireLastMovedTrigger`）の参照元・複合タイミング・実行主体拡張 | CB08-051 #2、CB08-053 #1、CB08-070 #3、CB08-X06 #2 | 新アクションは作らず既存の `BorrowedEffectAction`（`server/src/types/effectActionBorrowed.ts` の `fireLastMovedTrigger`）に欄を足して書ける。現行 `fireLastMovedTrigger` は Lv無視・参照元移動耐性をすでに持つ一方、以下の3点だけが足りない：（1）参照元が直前の `lastMoved` 固定で、`lastDestroyed`（CB08-053・070・X06）と `tegamoto` 選択（CB08-051）が無い。（2）`trigger` が単一 `"onAttack"` のみで、`"onSummon"`（CB08-053）および複合タイミング（『アタック/ブロック時』『召喚/アタック時』『召喚/煌臨時』）と `activated` のフラッシュ『アタック時』（複数回発揮：Q13587・Q13655）を拾えない。（3）現行は「場に個体がいない」扱いで元カード色として発揮するため、借りる側（このスピリット／この【チェンジ】カード）の効果として色耐性・【煌臨中】/《封印中》/【合体中】条件・`self` 参照を判定する欄が無い（Q13584・Q13585・Q13591〜Q13594・Q21024・Q21025・Q13653）。 | 既存の `fireLastMovedTrigger` に（1）`source?: "lastMoved" \| "lastDestroyed" \| { zone: "tegamoto"; pick: CardPick }`、（2）`trigger: "onAttack" \| "onSummon"`＋`matchCompound?: true`＋`includeFlashAttack?: true`、（3）`asOwner?: "self" \| "changeCard"`、`optional?: true` の3点を足す。フラッシュ『アタック時』選択時はそのバトル中のフラッシュ起動権をこのスピリットへ一時付与する。 |
| FCB08-15 | `handActivated` の同名ターン1回制限（`oncePerTurn` / `onceScope: "name"`） | CB08-060 #1 | 既存の `handActivated`（【チェンジ】）に「この効果はターンに1回しか使えない」のカード名単位ターン1回制限フィールドがない。 | `handActivated` に `oncePerTurn?: true`・`onceScope?: "name"` を追加し、ターン内使用済みカード名リストで使用可否を制限する。 |
| FCB08-16 | フィールドマジック配置時のトラッシュ回収（`trashReturnOnFieldMagicPlaced`） | CB08-064 #1 | `server/src/types/effectDefTrigger.ts` の `trashReturn*` 8種（`AtStep`/`OnOwnHeavyExhaust`/`OnOwnSpiritDestroyed`/`OnOwnKeywordSpiritDestroyed`/`OnBattleWon`/`OnNameSummoned`/`OnShoraiSummon`/`OnOwnBurstActivated`）と `effectDefSelfSummon.ts` を `grep` で確認した結果、フィールドマジック配置（`ownFieldMagicPlaced`）でトラッシュから手札に戻す誘発は存在しなかった（`freeSummonFromHand` の `ownFieldMagicPlaced` は召喚専用で手札回収・`placedMagicPick`・同名ターン1回制限を持たない：Q13616）。 | トラッシュ誘発 `trashReturnOnFieldMagicPlaced`（`placedMagicPick: CardPick`, `oncePerTurnByName: true`, `optional: true`）を追加し、`notifyOwnFieldMagicPlaced` から発火させて同名ターン1回で手札回収を提示する。 |
| FCB08-17 | `directAttack`（`canDirectAttack`）の最低コスト指定（`targetLowestCost`） | CB08-065 #2 | 既存の `directAttack`（`canDirectAttack`）に「ブロックできないスピリットや効果を受けないスピリットを除いて最もコストの低い相手のスピリット1体」（Q13619）へ絞るオプションがない。 | `canDirectAttack` に `targetLowestCost?: true` を追加し、ブロック可能かつ耐性を持たない相手スピリット集合から最小コストの候補のみを指定対象に絞る。 |
| FCB08-18 | ドローステップのドロー後手札破棄（`drawStepBonus.discardAfter`）と手札からの手元置きドロー増加 | CB08-072 #1、CB08-X01 #1 | 既存の `drawStepBonus` はドロー枚数加算のみで、ドロー後の手札破棄（複数枚時は合計ドロー後に合計枚数を同時破棄：Q23792/Q13636）や、ドローステップのドロー前に手札から手元に置いて+1枚＋手札4枚以上時破棄（Q13633〜Q13635）を表現できない。 | `drawStepBonus` に `discardAfter?: { count: number; ifHandAtLeast?: number }` を追加し、さらに手札用 `handDrawStepToTegamotoBonus` を追加する。ドローステップ処理で（1）手札からの手元置き宣言→（2）合計枚数の通常ドロー→（3）全破棄条件を合算して同時手札破棄、の順で実行する。 |
| FCB08-19 | ネクサスの【チェンジ】入れ替え許可（`allowChangeSwapAsNexus`） | CB08-072 #2 | 既存の `change` アクションは入れ替え対象をスピリットに限定しており、コア1個以上のネクサスを特定名【チェンジ】の入れ替え対象に含める仕組みがない（Q23793）。 | 継続効果 `allowChangeSwapAsNexus`（`levels`, `phase`, `turn`, `coresMin: number`, `changeCardFilter: CardPick`）を追加し、`change` アクションの候補収集で条件を満たす自ネクサスも対象に含め、入れ替え時はコアを引き継いでネクサスを手札に戻す。 |
| FCB08-20 | 手元からの【チェンジ】/《煌臨》使用許可（`tegamotoChangeAndKourinGrant`）＋ バトル中以外の回復自スピリット存在オーラ条件（`otherOwnRefreshedSpirit`） | CB08-074 #1・#2 | （1）手元にある指定系統カードを手元から【チェンジ】/《煌臨》使用可能にする継続効果がない。（2）`AuraCondition` に「バトル中のそのスピリット以外の回復状態の自スピリットがいる間」を表す条件がない。 | 継続効果 `tegamotoChangeAndKourinGrant`（`levels`, `pick: CardPick`）を追加して手元カードの使用可能判定を拡張し、`AuraCondition` に `{ otherOwnRefreshedSpirit: true }` を追加する。 |
| FCB08-21 | `revealedAs` の無色オープン＆トラッシュ拡張 ＋ `EffectCounter` `"ownAttackerBp"` | CB08-076 #1・#2 | （1）既存の `revealedAs` は色指定オープン限定かつトラッシュ未対応で、「自分の効果でオープンされたか、トラッシュにある間、系統「仮面」スピリットカード扱い（召喚不可：Q26287）」を表せない。（2）`EffectCounter` にアタック中の指定名自スピリット1体のBPを返す軸がない（Q26288）。 | `revealedAs` に `ownEffectOnly?: true`・`alsoInTrash?: true` を追加（カード種別判定のみ拡張し召喚可否は元カード種別を維持）。`EffectCounter` に `{ ownAttackerBp: TargetFilter }` を追加する。 |
| FCB08-22 | `redirectUsedMagic` の `to: "fieldMagic"`（使用マジック自身の自フィールド配置） | CB08-077 #2・#3 | 既存の `UsedMagicDestAction` に使用したマジック自身を `field.magics` に置く `to: "fieldMagic"` がない（何枚でも置けて再使用不可：Q26292/Q26293）。 | `UsedMagicDestAction` に `to: "fieldMagic"` を追加し、効果解決時にこのカードをトラッシュではなく持ち主の `field.magics` へ移動して `ownFieldMagicPlaced` を発火させる。 |
| FCB08-23 | 手元からのステップ開始時無償召喚（`tegamotoStepSummon`） | CB08-X01 #2 | 手元にあるカードがステップ開始時（「自分のアタックステップ開始時」）に盤面条件（「コスト6以上のスピリットがいるとき」）を満たして無償召喚できる誘発がない。 | 誘発 `tegamotoStepSummon`（`step`, `turn`, `condition: AuraCondition`, `pay: EffectPay`）を追加し、該当ステップ開始時に手元から任意召喚を提示する。 |
| FCB08-24 | フィールドにあるカード総数カウンタ（`ownAllFieldCards` / `bothAllFieldCards`）＋ `selfSummonCost` カウンタ軽減 ＋ 破壊した相手スピリットの非ソウルコア1個ボイド送り | CB08-X04 #1・#2、CB08-XX01 #1 | （1）Q13642・Q13658 の定義（スピリット/アルティメット/ネクサス/創界神/合体ブレイヴ/フィールドマジック/裏向き下敷きカードを含み、煌臨元カードとセット中バーストは除く）でフィールド総カード枚数を数える `EffectCounter` と、それを参照する `selfSummonCost` 軽減がない。（2）破壊アクション直後に「破壊したのが相手スピリットだった場合、そのスピリットの非ソウルコア1個をボイドへ置く」処理がない。 | `EffectCounter` に `"ownAllFieldCards"`・`"bothAllFieldCards"` を追加し、`selfSummonCost` に `{ minusPer: number; counter: EffectCounter }` を追加する。また `destroy` に `voidNonSoulCoreIfOpponent?: number` を追加し、破壊された対象が相手スピリットなら非ソウルコア1個をリザーブではなくボイドへ送る。 |
| FCB08-25 | `moveKourinOrigin` のデッキ上からの目標枚数追加（`from: "deckTop", fillTo`）＋ `ownBraves.color` | CB08-X05 #2 | Q13645〜Q13647 の通り、デッキ上から煌臨元がちょうど7枚になるように不足分を追加し（途中止め不可）、自フィールドの「青のブレイヴ（スピリット状態・合体中）」存在時に追加したカードのコスト合計まで相手を破壊する仕組みがない。 | `moveKourinOrigin` に `from: "deckTop"`・`fillTo: number` と追加カードのコスト合計を返すカウンタ `lastAddedKourinOriginCostSum` を追加し、`IfCond` に `{ ownBraves: { color: Color; atLeast: number } }` を追加する。 |
| FCB08-26 | `useChangeFree` の固定コスト支払い＋発揮後 `then` 拡張 | CB08-XX01 #3 | 既存の `useChangeFree` は無償使用のみで、「1コスト支払って使用」および「その【チェンジ】の効果発揮後、1枚ドロー」の後続処理を持たない。 | `useChangeFree` に `pay?: EffectPay`（`{ fixed: 1 }`）と `then?: EffectAction[]` を追加し、指定コスト支払い後に【チェンジ】を解決し、完了後（破棄・入れ替え後）に `then` を実行する。 |

---

## 新キーワード《檀黎斗神煌臨》の設計案（`FCB08-11` / `CB08-045`）

> **確定（2026-12-27 ユーザー確認）**：下の案のうち型の形は、こちらを使う。
> - 《神煌臨》の判定・支払い・画面をそのまま使う。`kourinKind` に `{ type: "kuroto"; coreTo: "anySpirit"; nexusNameContains: "檀黎斗" }` を足し、違うのは「コアを使える創界神ネクサスを名前で絞る」「《神煌臨》と数えない」の2つだけ。`altCost`・`countsAs…` の欄は作らない
> - 「スピリットに置く」は自分のとは書かれていないので `anySpirit`（BS46-X01 と同じ）
> - `kourinKind !== "normal"` で《神煌臨》と判断している所は `type === "god"` に直す（《檀黎斗神煌臨》を数えてしまう）

### 関連 Q&A（`docs/design/CB08_QA.md`）
- **Q13576**: 《檀黎斗神煌臨》は《煌臨》としても扱うの？
  → 「はい、扱います。ただし、《檀黎斗神煌臨》は《神煌臨》としては扱いません。」

### 仕様・設計案
1. **キーワード登録（`shared/keywords.ts`・`server/src/types/keyword.ts`）**
   - `"檀黎斗神煌臨"` をキーワードとして追加。
   - 判定ヘルパーでは `isKourinKeyword("檀黎斗神煌臨") === true`（《煌臨》として扱う）、`isGodKourinKeyword("檀黎斗神煌臨") === false`（《神煌臨》としては扱わない）。
2. **コスト・対象条件（`server/src/types/kourin.ts`）**
   - 対象：`colors: ["purple", "white"]`、`costMin: 5`、`phase: "attack"`、`turn: "both"`。
   - コスト2択：
     1. 通常の《煌臨》コスト：自分の `[ソウルコア]` をトラッシュに置く。
     2. 代替コスト：カード名に「檀黎斗」を含む自分の創界神ネクサス上のコア1個を、自分のスピリット（煌臨対象または他の自スピリット）に置く。
3. **解決フロー（`server/src/logic/keywords/kourin.ts`）**
   - フラッシュタイミングで手札から《檀黎斗神煌臨》を選ぶと、コスト支払い方法（ソウルコア破棄／「檀黎斗」創界神からコア1個をスピリットへ移動）を選択させる。
   - 支払い完了後、通常の《煌臨》と同じ重ね処理・煌臨元追加・`kourin` トリガー発火を行う。

---

## カード仕分け（全86枚）

### 今ある部品だけで書けるカード（49枚）
- `CB08-001` 仮面ライダージオウ ［2］
- `CB08-002` 仮面ライダーウォズ フューチャーリング クイズ
- `CB08-003` 仮面ライダージオウ フォーゼアーマー
- `CB08-004` キャッスルハードスマッシュ
- `CB08-005` 仮面ライダーゲイツ ゴーストアーマー
- `CB08-006` 仮面ライダージオウ 鎧武アーマー
- `CB08-007` 仮面ライダーウォズ フューチャーリング シノビ
- `CB08-008` 仮面ライダージオウ ディケイドアーマービルドフォーム
- `CB08-009` 仮面ライダーゲイツ ゲンムアーマー
- `CB08-012` 仮面ライダーウォズ フューチャーリング キカイ
- `CB08-013` 仮面ライダーファイズ ブラスターフォーム ［2］
- `CB08-015` イカジャガーヤミー
- `CB08-016` リクガメヤミー
- `CB08-018` バッタヤミー
- `CB08-019` 仮面ライダーイクサ セーブモード
- `CB08-020` サメヤミー
- `CB08-025` プテラノドンヤミー（♂・♀）
- `CB08-026` ロブスターオルフェノク
- `CB08-027` スパイダーオルフェノク
- `CB08-029` アンク（ロスト）
- `CB08-031` 仮面ライダーキバ 飛翔態
- `CB08-032` ゲムデウスクロノス
- `CB08-035` エボルト（怪人態）
- `CB08-038` 仮面ライダーレーザー バイクゲーマー レベル1
- `CB08-040` 仮面ライダーポッピー ときめきクライシスゲーマー レベルX
- `CB08-041` 仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX R
- `CB08-042` 仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX L
- `CB08-043` 仮面ライダーブレイブ レガシーゲーマー レベル100
- `CB08-047` 仮面ライダーブレイド
- `CB08-049` オウルハードスマッシュ
- `CB08-050` 仮面ライダーレンゲル
- `CB08-052` 仮面ライダーギャレン ジャックフォーム
- `CB08-054` 仮面ライダーブレイド ジャックフォーム ［2］
- `CB08-055` 仮面ライダーワイルドカリス
- `CB08-056` 仮面ライダーレンゲル ［2］
- `CB08-057` 仮面ライダーオーズ タトバ コンボ ［2］
- `CB08-058` 仮面ライダーバース
- `CB08-059` スタッグハードスマッシュ
- `CB08-061` 仮面ライダーオーズ ガタキリバ コンボ
- `CB08-062` 仮面ライダーオーズ ラトラーター コンボ
- `CB08-063` 仮面ライダーオーズ サゴーゾ コンボ
- `CB08-066` 仮面ライダーオーズ タトバ コンボ（真のオーズ）
- `CB08-068` 仮面ライダービルド トライアルフォーム（ラビットドラゴン）
- `CB08-071` アンク
- `CB08-073` 欲望の館
- `CB08-075` ライドベンダー
- `CB08-078` ライトニングブラスト
- `CB08-079` タトバキック
- `CB08-X03` 仮面ライダーブレイド キングフォーム

### 部品を待つカード（37枚）
- `CB08-010` 仮面ライダージオウ クウガアーマー（`FCB08-1`）
- `CB08-011` 仮面ライダージオウ ディケイドアーマー（`FCB08-1`）
- `CB08-014` 仮面ライダーディケイド（2018ver.）（`FCB08-2`）
- `CB08-017` スネークオルフェノク（`FCB08-3`）
- `CB08-021` バガモンバグスター（`FCB08-4`）
- `CB08-022` メズール（`FCB08-5`）
- `CB08-023` ガメル（`FCB08-5`）
- `CB08-024` カザリ（`FCB08-5`）
- `CB08-028` ウヴァ（`FCB08-5`）
- `CB08-030` 恐竜グリード（`FCB08-5`）
- `CB08-033` 超ゲムデウス（`FCB08-6`）
- `CB08-034` 仮面ライダーマッドローグ（`FCB08-7`）
- `CB08-036` 仮面ライダースナイプ シューティングゲーマー レベル1（`FCB08-8`）
- `CB08-037` 仮面ライダーブレイブ クエストゲーマー レベル1（`FCB08-8`）
- `CB08-039` 仮面ライダーエグゼイド ダブルアクションゲーマー レベルX（`FCB08-9`）
- `CB08-044` 仮面ライダーゲンム アクションゲーマー レベル1（`FCB08-10`）
- `CB08-045` 仮面ライダーゲンム ゴッドマキシマムゲーマー レベルビリオン（`FCB08-11`）
- `CB08-046` 仮面ライダーギャレン（`FCB08-12`）
- `CB08-048` 仮面ライダーカリス（`FCB08-13`）
- `CB08-051` 仮面ライダーブレイド ［2］（`FCB08-14`）
- `CB08-053` 仮面ライダーブレイド ジャックフォーム（`FCB08-14`）
- `CB08-060` 仮面ライダーオーズ シャウタ コンボ（`FCB08-15`）
- `CB08-064` バース・デイ（`FCB08-16`）
- `CB08-065` 仮面ライダーオーズ タジャドル コンボ（`FCB08-17`）
- `CB08-067` アンク グリード態（`FCB08-5`）
- `CB08-069` 魔皇剣ザンバットソード（`FCB08-7`）
- `CB08-070` 醒剣ブレイラウザー（`FCB08-14`）
- `CB08-072` タイムマジーン ビークルモード（`FCB08-18`、`FCB08-19`）
- `CB08-074` BOARD（`FCB08-20`）
- `CB08-076` タイムブレーク（`FCB08-21`）
- `CB08-077` セルメダル（`FCB08-22`）
- `CB08-X01` 仮面ライダーウォズ（`FCB08-18`、`FCB08-23`）
- `CB08-X02` 仮面ライダージオウII（`FCB08-1`）
- `CB08-X04` 仮面ライダーオーズ プトティラ コンボ（`FCB08-24`）
- `CB08-X05` 仮面ライダーオーズ タジャドル コンボ（最終回ver.）（`FCB08-25`）
- `CB08-X06` ジョーカー（`FCB08-14`）
- `CB08-XX01` 仮面ライダーオーマジオウ（`FCB08-24`、`FCB08-26`）
