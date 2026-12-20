# BS37 処理順の表：緑

- 対象（3枚・5節）：BS37-024 BS37-032 BS37-074（`data/staging/BS37.json` 88枚から `data/cards/` 実装済み 64枚を除いた残り 24枚のうち緑の全3枚）。
- 公式Q&A（`docs/design/BS37_QA.md`）と照合済み。この3枚中Q&Aがあるのは BS37-032（Q6003）・BS37-074（Q20582）の2枚。Q&A・`docs/design/CONFIRMED_RULES.md`・既存実装で決まらない行（**読み**）は 0件。
- 全カード共通：「スピリット」と書かれた節はアルティメットに当たらない（CONFIRMED_RULES §9）。

## BS37-024 チャトランナー（スピリット／緑／コスト1）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 024-1 | 効果なし | staging の effect が空。公式Q&Aなし | 効果エントリなし | —（既存） |

## BS37-032 丁騎士ヘビークイック（スピリット／緑／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 032-1 | 「【Sバースト：相手による自分のスピリット破壊後】自分の手札にある、ブレイヴカードと、系統：「爪鳥」を持つスピリットカード1枚ずつを、コストを支払わずに召喚できる。この効果発揮後、このスピリットカードをコストを支払わずに召喚する」：相手によって自分のスピリットが破壊されトラッシュに置かれた後に発動できるSバースト。手札からブレイヴカード1枚と系統「爪鳥」を持つスピリットカード1枚までを任意でコストを支払わずに召喚し（派生処理確定）、その後このスピリットカードをコストを支払わずに召喚する | Q6003（汎用編参照）・CONFIRMED_RULES §1（29行目）・§7（215行目）。先例：`BS32-036-e1` | 既存 `burst`（`event: "ownSpiritDestroyed"`・`subjectSide: "own"`・`byOpponentEffectOnly: true`・`sBurst: true`）＋`sequence`［`moveCards`（`from: "hand"`・`dest: "summon"`・`count: 2`・`picks: [{ cardType: "brave" }, { cardType: "spirit", family: "爪鳥" }]`・`picksOptional: true`）、`settleDerived`、`summon`（`from: "burst"`）］。足りない部品なし | —（既存） |
| 032-2 | 「【合体時】Lv2『このスピリットのアタック/ブロック時』ボイドからコア2個を自分のスピリットに置く」：合体中でLv2のとき、アタック宣言時またはブロック宣言時に強制で、ボイドからコア2個を自分のスピリットに置く | 効果文。CONFIRMED_RULES §6・§8 | 既存 `triggered`（`trigger: "onBattleStart"`・`heading: "attackOrBlock"`・`eventTarget: "ignore"`・`levels: [2]`・`whileCombined: true`・`optional: false`）＋`placeCores`（`from: "void"`・`to: "spirit"`・`count: 2`）。足りない部品なし | —（既存） |

## BS37-074 兜魔神（ブレイヴ／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 074-1 | 「【右合体中】『このスピリットのアタック時』このスピリットをBP+5000し、自分はデッキから1枚ドローする」：右合体中のスピリットがアタックしている間、常時このスピリットをBP+5000し、アタック宣言時に強制でデッキから1枚ドローする | 効果文。CONFIRMED_RULES §6（169行目：期間の書いていないBP+はアタックしている間ずっと効く常時効果）・§8 | 既存 `aura`（`target: "self"`・`amount: 5000`・`whileCombined: "right"`・`heading: "attack"`）＋既存 `triggered`（`trigger: "onAttack"`・`whileCombined: "right"`・`levels: null`・`optional: false`・`action: { type: "draw", count: 1 }`）。足りない部品なし | —（既存） |
| 074-2 | 「【左合体中】『このスピリットのアタック時』このターンの間、自分の合体スピリットがアタックしている間、相手のバーストは発動できない」：左合体中のスピリットがアタック宣言したとき強制で、このターンの間、自分の合体スピリットがアタックしている間は相手のバーストを発動できなくする。効果発揮後にこのブレイヴや合体スピリットが破壊されても、このターンの間は別の自分の合体スピリットのアタック中も継続する | Q20582「いいえ、発動できません。」・CONFIRMED_RULES §6（169行目：期間の書いてある効果はアタック宣言時に解決）・§7（213行目）・§8 | `triggered`（`trigger: "onAttack"`・`whileCombined: "left"`・`levels: null`・`optional: false`）＋`timedEffect`（`duration: "turn"`・`side: "opponent"`・`content: [{ type: "playerRule", rule: { type: "noBurstActivation", ... } }]`）で書けるが、`PlayerRuleDef.noBurstActivation`（`server/src/type.ts:433`）には `byEvent` しか無く「自分の合体スピリットがアタックしている間」に限定する軸が無い。足りない部品：`PlayerRuleDef.noBurstActivation.whileOwnAttackerMatches`（`ResolvedTargetFilter`。同型の `attackStepEndPrevented.attackerFilter` と同じ形で、アタック中の自分スピリットがフィルタに合う間だけバースト発動を禁止する） | 動く：左合体スピリットのアタック時効果を発揮後、このブレイヴが破壊されても同ターン中の別の自分の合体スピリットのアタック中は相手のバーストが発動できない／動かない：同ターン中でも非合体スピリットのアタック中や相手ターンには相手のバーストが発動できる |

## 足りない部品の候補

| 仮ID | 区分 | 名前 | 使うカード | 組み合わせで書けない理由 |
|:-- |:-- |:-- |:-- |:-- |
| F1 | F（欄追加） | `PlayerRuleDef.noBurstActivation.whileOwnAttackerMatches` | BS37-074 | 既存の `noBurstActivation` にアタッカー条件の軸が無く、発生源喪失後もターン中「自分の合体スピリットのアタック中のみ」バースト発動を禁止する処理（Q20582）が書けない |
