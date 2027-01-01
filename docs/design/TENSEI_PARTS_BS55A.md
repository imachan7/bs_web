# BS55（後半・担当A）足りない部品の一覧

`docs/design/TENSEI_PLAN_BS55A.md` で出た足りない部品のまとめ（新規 22 件 `F55A-1`〜`F55A-22`、および BS54B との共用 3 件 `F54B-4`・`F54B-10`・`F54B-15`）。コード・カードデータは未編集。
`TENSEI_LATTER.md` で設計済みの仕組み（創界石ネクサス・創界石をネクサス数に数える／創界石はネクサス対象を受けない等）は「設計どおり」とし、ここには含めない。

## BS54B から共用する部品（4 件）

| 番号 | 部品 | 使うカード（BS55A） | 共用・拡張メモ |
|---|---|---|---|
| F54A-1 | 創界石ネクサスにシンボルを足す（`symbolAddGrant` の対象） | BS55-010 |
| F54B-4 | 【強化】ではないコア除去個数+Nの継続効果（`coreRemoveBonus`） | BS55-024 | BS54-015 の `coreRemoveBonus` に `scope: "ownAll"`・`sourceFilter`・`to: ["reserve", "trash"]`・`optional: true`・`oncePerTurn: true`・`onceScope: "name"` を持たせる |
| F54B-10 | 自己軽減シンボル充足（`reductionFill` の `scope: "self"` 拡張） | BS55-011 | BS54-021 の `reductionFill`（`scope: "self"`＋`condition`）に `phaseTurn`（`own` `main`）を併用する |
| F54B-15 | `placeCores` の `slots` でのネクサス・スピリット混在同時配置 | BS55-027(B) | BS54-055(A) と同じく、1回の `placeCores.slots` でネクサス（自身）とスピリット（霊獣/樹魔1体）に1個ずつ同時に置く |

## 新規の足りない部品（`F55A-1`〜`F55A-22`）

| 番号 | 部品 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|---|---|---|---|---|
| F55A-1 | 場の継続効果によるセット中バーストの発動条件追加 | BS55-001 | 既存のバースト条件無視・追加発動はバーストカード自身の欄のみで、場のスピリットからセット中の指定系統バーストに条件を追加し、解決直前に発生源が離れたらセットへ戻す（Q8582・Q8583）仕組みがない | `effectDefContinuous.ts`（または `globalConstraint.ts`）に `burstConditionAdd`（`pick: CardPick`, `event: BurstEvent`, `summonSourceTypes`）を追加し、バースト宣言時と解決直前の2回で発生源の有効性を検査する |
| F55A-2 | 創界神ネクサスへの「相手の効果で破壊されない」継続耐性付与 | BS55-003 | `constraintGrant`（`indestructibleByOpponentEffect`）はスピリット・通常ネクサス向けで、`field.grandwalkers` の創界神ネクサスを対象にできない | `globalConstraint.ts` に `grandwalkerIndestructibleByOpponentEffect`（`pick: GrandwalkerPick`）を追加し、`destroyGrandwalker` の破壊可否判定で読む |
| F55A-3 | `destroyGrandwalker` の破壊対象自身の効果抑止 `suppressOwnEffects` | BS55-004(A) | `destroy` には `suppressOwnEffects` があるが、`grandwalkerAction.ts` の `destroyGrandwalker` には破壊された創界神自身の効果（破壊時・残存効果）を抑止する欄がない | `destroyGrandwalker` に `suppressOwnEffects?: true` を追加し、創界神の破壊待機解決で対象自身の効果を抑止する |
| F55A-4 | `pierceGrant` の `"bpDestroy"`・バースト効果込み・`turn` 対応 | BS55-004(B) | 既存の `pierceGrant`（`effectDefContinuous.ts`）は `categories: ("exhaust" \| "heavyExhaust" \| "bounceToHand")[]` のみで、「BP破壊効果」・バースト効果として発揮するスピリットカード（Q8592）・`turn: "own"` に対応していない | `pierceGrant` の `categories` に `"bpDestroy"` を追加し、`turn?: "own" \| "opponent"` と `includeBurst?: true` を持たせて `destroy` の BP破壊経路で読む |
| F55A-5 | `TargetFilter` の転醒後（B面）除外指定 `excludeFace` | BS55-005 | `TargetFilter.face` は `"front" \| "back" \| "any"` のみで、「転醒後ネクサス以外（片面通常ネクサス＋転醒前ネクサス）」を1つのフィルタで表せない | `TargetFilter` に `excludeFace?: "front" \| "back"` を追加し、`matchesTarget` で該当面を除外する |
| F55A-6 | セット中バーストの汎用追加イベントによる条件無視発動 | BS55-009・BS55-023・BS55-024 | `burst`（`effectDefTrigger.ts`）の条件無視発動欄は個別イベント（`alsoOnOwnAttack` 等）のみで、「自分の特定系統スピリットの効果で相手ネクサス破壊」「自分のスピリットの効果召喚」「特定条件の自スピリット召喚」を通常バースト解決タイミング（Q8601・Q8626・Q8632）で扱えない | `burst` に `alsoOnFieldEvent?: { event: FieldEventName; ... }` 型の条件無視発動欄を追加し、場の全効果解決後のバースト確認列に乗せる |
| F55A-7 | 自分のメインステップに手札/トラッシュから固定コストで自身を召喚する起動効果 | BS55-010 | `flashSummonFromTrash` はフラッシュ専用、`deployFromTrash` はネクサス専用で、自分のメインステップに手札/トラッシュから条件付き・固定コスト・同名ターン1回で自身を召喚する効果型がない | `effectDefCost.ts`（または `effectDefSelfSummon.ts`）に `mainStepSelfSummon`（`zones: ("hand" \| "trash")[]`, `pay: EffectPay`, `condition: AuraCondition`, `oncePerTurn: true`, `onceScope: "name"`）を追加する |
| F55A-9 | 条件に合う相手ネクサス（創界神・創界石含む）数を数える `EffectCounter` | BS55-012(A)・BS55-012(B)・BS55-027(A)・BS55-027(B) | `EffectCounter` には `ownNexuses: TargetFilter` はあるが相手側版がなく、`TargetFilter` に「6色（`minColors: 6`）」指定もないため、「コスト3以下の相手の6色のネクサス（創界神・創界石含む）1つにつき」を数えられない | `EffectCounter` に `{ opponentNexuses: TargetFilter }`（創界神・創界石も含む）を追加し、`TargetFilter` に `minColors?: number` を足す |
| F55A-10 | 創界神ネクサスの【神域】のみを抑止する `globalConstraint` | BS55-012(B) | `globalConstraint` に創界神の【神技】・【転神】を抑止する仕組みはあるが、【神域】だけを抑止する制約がない | `globalConstraint.ts` に `{ type: "grandwalkerDomainDisabled"; pick: GrandwalkerPick }` を追加し、【神域】の有効判定で読む |
| F55A-11 | 条件に合う転醒前ネクサスの裏返し禁止 `globalConstraint` | BS55-014 | `rebirth.ts` で6色の転醒前ネクサス（A面）の裏返しを禁止する継続制約が `globalConstraint` にない | `globalConstraint.ts` に `{ type: "cantRebirthNexus"; filter: ResolvedTargetFilter }` を追加し、転醒可否および強制裏返し判定で読む |
| F55A-12 | 条件に合う創界神の【神技】発揮時の追加コア支払い税 `globalConstraint` | BS55-014 | 既存の `grandwalkerSkillCostMod` は創界神自身からボイドへ置くコア数の増減のみで、「持ち主のフィールド/リザーブのコア4個をトラッシュに置かなければ発揮できない」を表せない | `globalConstraint.ts` に `{ type: "grandwalkerSkillExtraCost"; pick: GrandwalkerPick; cost: EffectAction }` を追加し、【神技】宣言時に追加支払いを要求する |
| F55A-13 | `flashSummonFromTrash` の `condition` と `oncePerTurn` / `onceScope: "name"` | BS55-016 | `flashSummonFromTrash`（`effectDefCost.ts`）に創界神有無の条件欄と同名ターン1回制限がない | `flashSummonFromTrash` に `condition?: AuraCondition`・`oncePerTurn?: true`・`onceScope?: "name"` を追加する |
| F55A-14 | `blockCost` の `"excludeHand"`・`"lifeCoreToTrash"` と重複不可 | BS55-018・BS55-023 | `timedContent.ts` の `blockCost` には `"discardHand"`・`"lifeCoreToReserve"`・`"lifeCoreToVoid"` はあるが、「手札をゲームから除外する」「ライフのコアをトラッシュに置く」と重複不可（`noStackId`）がない | `blockCost.cost` に `"excludeHand"` と `"lifeCoreToTrash"` を追加し、`noStackId?: string` で同名重複をまとめる |
| F55A-15 | 対象スピリットすべての効果のLv条件を無視する継続効果（`ignoreLevel`） | BS55-021(B) | `levelAs` はLv値の上書きだが、`BS55-021(B)` はLvを上げずに「すべての効果（Lv2・Lv3の《転醒》含む）をLv無視で発揮」（【合体中】等は無視しない・循環維持しない：Q8621〜Q8624）であり既存型にない | `effectDefContinuous.ts` に `kind: "ignoreEffectLevel"`（`filter: ResolvedTargetFilter`, `phaseTurn`）を追加し、効果有効判定・《転醒》Lv判定で循環参照を防ぎつつ読む |
| F55A-16 | `freeSummonFromHand` の `ownNexusDeployed` 条件絞り込み・`opponentNexusDeployed` 追加 | BS55-026・BS55-030 | `freeSummonFromHand` の `ownNexusDeployed` に配置されたネクサスの絞り込み（緑の創界石）がなく、相手側配置の `opponentNexusDeployed`（6色のネクサス）もない | `freeSummonFromHand` の `ownNexusDeployed` に `nexusPick?: CardPick` を追加し、同形の `event: "opponentNexusDeployed"` を追加する |
| F55A-17 | 自分の特定スピリットによってフィールドを離れる相手スピリットの効果抑止 | BS55-027(B) | `globalConstraint` の `destroyedByOwnEffectSuppressed` は破壊・消滅のみで、手札/デッキ戻し・除外を含む「フィールドを離れる」全般の相手スピリット効果を抑止できない | `destroyedByOwnEffectSuppressed` に `includeReturn?: true`（または `leavingByOwnEffectSuppressed`）を追加し、離脱待機（破壊・消滅・バウンス・除外）すべてで `suppressLeaveEffects` / `suppressOwnEffects` を立てる |
| F55A-18 | 相手スピリット上のコアが相手自身の効果・支払い・移動すべてで1個未満にならない制約 | BS55-028 | `coreFloorByCost` は効果除去のみ、`noCoreZeroOutsideEffect` は両陣営の効果外のみで、「相手ターン中、相手スピリットのコアは相手によって（効果・支払い・コア移動すべて）1個より少なくならない」を表せない | `globalConstraint.ts` に `{ type: "opponentSpiritCoreFloorByOpponent"; floor: number }`（`turn: "opponent"` で区間指定）を追加し、効果除去・コスト支払い・手動コア移動のすべてで相手自身の操作による1個未満化を止める |
| F55A-19 | `destroyGrandwalker` の「全体でN個だけ残して破壊（`keepTotal`）」モード | BS55-033 | `destroyGrandwalker`（`grandwalkerAction.ts`）は `keepPerName`（同名ごとに1つ残す）と `count`（N個選んで破壊）のみで、「相手の創界神ネクサスが1つだけになるように破壊」を表せない | `destroyGrandwalker` に `keepTotal: number`＋`optional: boolean` の枝を追加し、候補が `keepTotal + 1` 以上なら効果使用者が残す1つを選んで残りを破壊する |
| F55A-20 | 指定2色の自スピリットの重複なしペア数を数えるカウンタ | BS55-037 | `EffectCounter` / `AuraCounter` に、自分の紫スピリットと緑スピリットを重複なく1体ずつ組にした最大組数（多色1体は片方にのみ使用：Q8647）を数える軸がない | `AuraCounter` / `EffectCounter` に `{ ownColorPairs: [Color, Color] }` を追加し、単色A・単色B・両色持ちから最大ペア数を計算する |
| F55A-21 | `freeSummonFromHand`（`ownLifeLost`）での共通 `then` と `thenOnEffectLoss` の併用 | BS55-038 | `effectDefSelfSummon.ts` の `ownLifeLost` 枝で `then` と `thenOnEffectLoss` が判別共用体で排他になっており、「そうしたとき（共通）＋さらに相手の効果で減っていたとき（限定）」を同時に書けない | `ownLifeLost` 枝で `then?: EffectAction` と `thenOnEffectLoss?: EffectAction`（相手効果限定フラグ `effectLossByOpponentOnly?: true` 付き）を併用可能にする |
| F55A-22 | 「手札/トラッシュから召喚する効果」発揮時に任意で自身のコストを変更する効果 | BS55-039 | `optionalSummonCost`（`effectDefCost.ts`）は手札の通常召喚向けで、「手札/トラッシュにあるカードを召喚する効果」の候補のコスト条件判定と有償召喚コストの双方で任意にコスト5として扱う仕組みがない | `effectDefCost.ts` に `kind: "optionalEffectSummonCost"`（`zones: ("hand" \| "trash")[]`, `setTo: number`）を追加し、`moveCards` `dest: "summon"` の候補判定とコスト計算で読む |
