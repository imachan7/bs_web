# BSC28 の実装単位

- 材料は `docs/design/BSC28_PLAN_yellow.md`（処理順の表）、`data/staging/BSC28.json`（全67枚のうち `data/cards/BSC28.json` に収録済みの34枚を除いた残り33枚。すべて黄単色）。節の番号は PLAN の表の行（例: `001-1` ＝ BSC28-001 の1行目、`CP02-1` ＝ BSC28-CP02 の1行目）。
- 色ごとの枚数と節数：黄33枚・61節（他色の未実装カードは0枚）。全33枚が色の表にちょうど1回ずつ、下の単位表にもちょうど1回ずつ入ることを機械で数えた。
- 公式Q&A（`docs/design/BSC28_QA.md` および `docs/design/TWELVE_GODS_GENERIC_QA.md`）と全行照合済み。Q&Aで決まる行は根拠にQ番号と答えの1文を原文のまま引用し、読みを付けていない。残る読みは2行（下の一覧）。
- 新キーワードは【詩姫連鎖】（X03）と【呪歌】（X04）の2つ。【詩姫連鎖】はラベル登録＋`AuraCondition.ownDistinctTeamSpiritsAtLeast`（F10）、【呪歌】は既存【呪縛】と同じ `step:"each"`・`beforeStepAction:true` にラベル登録＋`step.condition` の `ownFieldMagicTypeTag`（F11）で分解した。
- **カードを足す単位は、同じ PR で画像も足す**（完了条件に入れる）。
- 全単位共通の完了条件：表の全節を実装（書けない節は「未実装」と PR に明記し、黙って落とさない）、新しい部品・処理順が変わる節は動く／動かない場面を smoke に1つずつ、部品を戻すと落ちること、ソウルコアを動かす・見る節はソウルコアありの場面を1つ入れること、同じ PR で画像も足すこと、typecheck・validate 一式・smoke・build・codemap:check（基準を上げて吸収しない）。smoke の part 番号は単位表で固定せず、実装時に origin/main と開いている PR の最大の次を取る。
- データのファイルは `data/cards/BSC28-u<NN>.json`（または既存の `data/cards/BSC28.json` への追記。実装時に方針に合わせる）。

## 読みの行（2行）

1. 黄 014-1：【アブソリューツ】を持つ自分のスピリット1体につき「相手のスピリットのコア1個を相手のトラッシュに置く」とき、複数の相手スピリットに1個ずつ割り振ってよいか（文面より割り振り可 `target:"spread"` と読んだ）。
2. 黄 X05-2：相手の継続効果（疲労状態で召喚させる効果）と同時に効いたときの優先順（自分の効果の「疲労状態で召喚」を上書きして回復状態で召喚すると読んだ）。

## 1. 部品の表

色の表の「足りない部品」14件をまとめたもの。N は本当に新しい部品、F は既存の器に欄・軸を1つ足すもの。部品は14件（N1件・F13件）。`draw.from: "bottom"`（001-1・013-1）は1件にまとめた。

### 本当に新しい部品（N）

| 部品 | 中身 | 使う節 |
|:-- |:-- |:-- |
| N1 `keywordRevealCostMod`（オープン時コスト±1変更） | 自分の【フレンド】でスピリットカードがオープンされた直後・召喚判定前に割り込み、任意で自身の[ソウルコア]を自分のトラッシュに置くことで、そのオープンカードのコスト判定値を +1 または -1 する部品（Q23629・Q23630）。既存の `keywordRevealCostAs` は静的固定値のみで任意支払い＋±1選択に対応できない | 051-3 |

### 既存の器に欄・軸を足す（F）

| 部品 | 中身 | 使う節 |
|:-- |:-- |:-- |
| F1 `draw.from: "bottom"` | 既存 `draw` にデッキの一番下から引く軸を足す。既存の `draw` の共通経路を通り、ドロー制限・ドロー時誘発を共有する | 001-1・013-1 |
| F2 `ConstraintDef.immuneToEffects.sourceTeam` | 既存 `immuneToEffects` に指定チームを持つ発生源の効果だけを受けない軸を足す | 019-2 |
| F3 `symbolAddGrant.uniqueByName` | 既存 `symbolAddGrant` に「この効果は重複しない」（同名で1つ分）の軸を足す | 024-1 |
| F4 `PlayerRuleDef.noDraw` ＋ `timedEffect.duration: "nextOpponentTurn"` | 次の相手ターン開始〜終了の間、対象プレイヤーの通常ドロー・効果ドローを禁止するルール（ドローステップ自体は飛ばさない） | 032-1 |
| F5 `lifeDamageDeckMillGuard` のコスト・原因拡張 | 既存 `lifeDamageDeckMillGuard` に `cost: "selfToDeckBottom"`（発生源自身をデッキの下に戻す）と `byAttackOnly: true`（相手のアタック限定）を足す（Q12068） | 041-1 |
| F6 `TimedContent.noLifeDamage.forOpponent` | 既存 `noLifeDamage` に、記録者自身ではなく相手プレイヤーのライフを減らせなくする軸を足す（`lifeDamageNegatedFor = opponentOf(r.ownerPid)`） | 055-1 |
| F7 `burst` `tryBurstThenPay` のフィールド置き排他 | バースト解決中に `placeSelfOnField` でカードをフィールドに置いた場合、直後の `thenPay` を提示しない制御（Q26180） | 057-1 |
| F8 `chooseActionMode` の枝ごと条件 `cond?: IfCond` | 既存 `chooseActionMode` の各枝に条件を書き、条件を満たさない枝を選択肢から外す軸（Q12090〜Q12092） | CP02-2 |
| F9 `return`（`to: "deckBottom"`）の `target: "opponentBrave"` | 既存 `return` の `deckBottom` 枝に、相手の合体しているブレイヴ1つをデッキの下に戻す軸を足す（`deckTop`・`hand` には既存） | CP02-2 |
| F10 `shikiRensa` キーワード登録 ＋ `AuraCondition.ownDistinctTeamSpiritsAtLeast` | `shared/keywords.ts` に `shikiRensa`（詩姫連鎖）ラベルを登録し、`AuraCondition` に「チーム名の異なる自分のスピリットがN体以上いる間」の条件を足す（Q12082・Q12083） | X03-3 |
| F11 `juka` キーワード登録 ＋ `step.condition.ownFieldMagicTypeTag` | `shared/keywords.ts` に `juka`（呪歌）ラベルを登録し、既存 `step`（`step:"each"`・`beforeStepAction:true`）の `condition` に `{ ownFieldMagicTypeTag: string }` を足す（Q12084） | X04-1 |
| F12 `flashSummonFromHand.condition` の汎用カウント条件 | 既存 `flashSummonFromHand.condition` に `{ count: EffectCounter; atLeast: number }` を足し、複数チーム合計体数等を書けるようにする（Q12086） | X05-1 |
| F13 `keywordSummonRefreshed` の `keyword` 省略対応 | 既存 `keywordSummonRefreshed` の `keyword` を省略可能にし、自分の効果によるスピリットカード召喚全般（`moveCards` 等）を回復状態にする拡張 | X05-2 |

## 2. 単位の表

1単位＝新しい部品2〜3個・カード6〜7枚（全33枚を5単位に分割。部品数上限3個を守るため5単位とした）。全33枚がちょうど1回ずつ入ることを機械確認済み。

| 単位 | カード | 新しい部品 | 依存（先にマージ） |
|:-- |:-- |:-- |:-- |
| u01 | BSC28-001 ［学園制服］レイ・オーバ・BSC28-013 ［学園制服］フォンニーナ・BSC28-019 ［応援大使］マリモ・イーディス・BSC28-024 ［学園制服］キャシー・レイム・BSC28-003 ［学園制服］ラビィ・ダーリン・BSC28-004 ［学園制服］エマ・ジーン・BSC28-005 ［みんなのお姉さん］エマ・ジーン | F1・F2・F3 | なし |
| u02 | BSC28-032 ［学園の四魔女］フラム・サンドリア・BSC28-041 ［シャイガール］ローリア・シープス・BSC28-055 ロマンティックフライト・BSC28-008 ［焔姫］センリ・タイガ・BSC28-010 ［赤き星装］ホクト・アポロニア・BSC28-014 ［学園制服］デリス・ペルティオ・BSC28-015 ［学園制服］フリーダ・ライファ | F4・F5・F6 | なし |
| u03 | BSC28-051 思い出の修学旅行・BSC28-057 イージーダンス・BSC28-X04 ［儚き闇姫］リアス・ウロヴォルン・BSC28-020 ［学園制服］ナナカ・シロナガ・BSC28-025 ［学園制服］セイナ・リューミン・BSC28-026 ［学園制服］ソニア・A・ワスプ・BSC28-027 ［音速の歌姫］ソニア・A・ワスプ | N1・F7・F11 | なし（`shared/keywords.ts` を触るため u04 より先にマージ） |
| u04 | BSC28-CP02 ［虹色の才覚］キリカ・BSC28-X03 ［歌姫神］ゼクシア・テンマ・BSC28-029 ［学園制服］シエラ・ムルセーヌ・BSC28-037 ［学園制服］ムゥ・BSC28-039 ［可愛さリンリン］フーガ・リン・BSC28-047 ［学園制服］ペンタンリュックのラクェル | F8・F9・F10 | u03（`shared/keywords.ts` を触るため競合回避） |
| u05 | BSC28-X05 ［ホップステップ］ミスティ・ライルビット・BSC28-050 詩姫学園指定学生鞄・BSC28-054 詩姫学園・BSC28-056 魂のリフレイン・BSC28-058 ラブウィンズ・BSC28-CP03 トイレのミズノさん | F12・F13 | u03（【フレンド】の召喚経路を触るため競合回避） |

## 3. rules-check lint の候補の理由

`npx tsx scripts/rules-check.ts lint docs/design/BSC28_PLAN_yellow.md` の候補2件は、いずれも表の読みの誤りではない。

- 確定規則304行目・305行目に印が無い（2件）：main の `docs/design/CONFIRMED_RULES.md` 自体の不足であり、この計画では確定規則を触らず理由をここに書く。
