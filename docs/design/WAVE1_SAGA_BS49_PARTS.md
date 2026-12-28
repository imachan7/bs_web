# WAVE1 神話ブレイヴ・【転神】 BS49（30枚）足りない部品（WSB-1〜WSB-14）

基準ブランチ：`feat/wave1-saga-combined`（`0e2182f96`）。既存コード（`server/src/types`・`server/src/logic`・`shared/rules`）の実査に基づき、BS49 の神話ブレイヴ・【転神】関連30枚の実装に不足している部品を列挙する。

## 再利用する既存部品・計画済み部品（新番号を付けない）
- **実装済み／マージ予定**：
  - `CardPick.sagaOnly`（WS-1：work `e` にて実装中・間もなく合流）
  - `CardPick.oracleFamily`・`CardPick.familyExclude`・`CardPick.onlyColor`・`CardPick.costIn`
  - `TargetFilter.combinedWithSagaBrave`・`TargetFilter.minPrintedCost`・`TargetFilter.costIgnoringBraves`・`TargetFilter.highestCost`・`TargetFilter.hasUnblockableEffectOrActive`
  - `IfCond.self`・`EffectCounter.ownBraves`（`sagaOnly?: true`）
  - `hostKinds`・`ability: "domain" | "skill" | null`・`whileCombined`・【転神】（`tenshin`）
  - `suppressOpponentBurst`・`trashReturnOnNameSummoned`・`summonConditionIgnoreSelf`・`reductionAlsoColor`・`braveCostAs`・`cantRefresh`
- **計画済み（`WAVE1_SAGA_PARTS.md`）**：
  - **WS-13**（`transferGrandwalkerBraveToSelf`）：`BS49-XX01` #1 の「自分のスピリット/創界神ネクサスのブレイヴ1つを分離させ、このスピリットに合体できる」で使用。WS-13 実装時に候補へ自分のスピリット上のブレイヴも含める（新番号は付けない）。

---

## WSB-1：`ownBraves` の単色絞り込みと、`AuraCounter`・`costMod`・`keyword.condition` への場カウンタ条件の横展開

- **使うカード（4枚）**：`BS49-022`・`BS49-045`・`BS49-048`・`BS49-050`
- **既存で書けない理由**：
  - `EffectCounter.ownBraves`（`server/src/types/effectCounter.ts:97`）には `sagaOnly?: true` はあるが、「紫1色の神話ブレイヴ」（`BS49-022`）・「白1色の神話ブレイヴ」（`BS49-050`）を絞る `onlyColor` がない。
  - `AuraCounter`（`server/src/types/auraCounter.ts`）に `ownBraves` がなく、常在条件として「自分の（指定単色の）神話ブレイヴがある間」を数えられない。
  - `costMod`（`server/src/types/effectDefCost.ts`）の `condition` と `keyword`（`server/src/types/effectDef.ts:67`）の `condition` に `{ count: AuraCounter; atLeast: number }` がなく、`BS49-045`（相手の手札/手元合計6枚以上でコスト3）・`BS49-048`（自分の神話ブレイヴがある間【重装甲】）・`BS49-050`（自分の白1色の神話ブレイヴがある間コスト5）が書けない。
- **足す欄の形**：
  - `EffectCounter.ownBraves`（`server/src/types/effectCounter.ts`）に `onlyColor?: Color` を追加。
  - `AuraCounter`（`server/src/types/auraCounter.ts`）に `{ ownBraves: { sagaOnly?: true; onlyColor?: Color } }` を追加。
  - `CostModCondition`（`server/src/types/effectDefCost.ts`）および `keyword.condition`（`server/src/types/effectDef.ts`）に `{ count: AuraCounter; atLeast: number }` を追加。
- **読む場所**：
  - サーバー：`server/src/logic/counters.ts`（`EffectCounter.ownBraves` の `onlyColor` 判定）
  - shared：`shared/rules/bp.ts`（`countAuraCounter` での `ownBraves` 集計）・`shared/rules/cost.ts`（`costMod` の `condition` 評価）・`shared/rules/entryActive.ts`（`keyword.condition` 評価）・`shared/rules/keywords.ts`（`spiritHasKeyword`）

## WSB-2：ブロック時コア要求（`blockReserveToTrash`）のボイド送り対応

- **使うカード（1枚）**：`BS49-022`
- **既存で書けない理由**：`ConstraintDef`（`server/src/types/constraintDef.ts`）の `blockReserveToTrash` はリザーブからトラッシュへの移動固定であり、「相手のリザーブのコア2個をボイドに置かなければブロックできない」を表せない。
- **足す欄の形**：`ConstraintDef` の `{ type: "blockReserveToTrash"; count: number }` に `to?: "trash" | "void"`（省略時は `"trash"`）を追加する。
- **読む場所**：
  - サーバー：`server/src/logic/blockDeclared.ts`（ブロック宣言時の支払いコア移動先を `to === "void"` ならボイドへ）
  - shared：`shared/rules/constraints.ts`（ブロック可能判定および必要リザーブコア数集計で `to` を保持して参照）

## WSB-3：`moveCards`（`dest: "excluded"`）の3ゾーン横断選択（トラッシュ＋表向き手元＋裏向き手元）

- **使うカード（1枚）**：`BS49-028`
- **既存で書けない理由**：`MoveCardsOtherAction`（`server/src/types/moveCardsAction.ts:106`）の `alsoFrom` は単一文字列（`"trash" | "tegamoto" | "fieldMagic" | "tegamotoFaceDown"`）しか取れず、`moveCards.ts:1215` も `from: "tegamoto"`＋`alsoFrom: "tegamotoFaceDown"` の2ゾーン専用。`BS49-028` #1 の「相手のトラッシュ/手元にある赤/紫/白/裏向きのカード合計4枚までをゲームから除外する」は、トラッシュ（`pick` 絞り込み）＋表向き手元（`pick` 絞り込み）＋裏向き手元（色不問）の3ゾーンをまたいで合計4枚まで選ぶ必要がある。
- **足す欄の形**：`MoveCardsOtherAction` の `alsoFrom` に配列を許容（`alsoFrom?: "trash" | "tegamoto" | "fieldMagic" | "tegamotoFaceDown" | ("trash" | "tegamoto" | "fieldMagic" | "tegamotoFaceDown")[]`）。`tegamotoFaceDown` は `pick` を適用せず裏向きカードとしてそのまま候補に含める。
- **読む場所**：
  - サーバー：`server/src/logic/actions/moveCards.ts`・`server/src/logic/actions/tegamotoFaceDown.ts`（3ゾーン統合候補一覧の生成・選択再開・1枚ずつの除外実行）
  - shared：`shared/rules/payMoveCards.ts`（`alsoFrom` が配列のときの候補数チェック）

## WSB-4：`ReturnAction`（`target: "opponentBrave"`）の `hostKinds` に `"grandwalker"` を追加

- **使うカード（1枚）**：`BS49-028`
- **既存で書けない理由**：`ReturnAction`（`server/src/types/effectActionReturn.ts:10`）の `hostKinds` は `("spirit" | "ultimate")[]` のみで `"grandwalker"` を指定できず、`bounce.ts:253` も `field.spirits` と `field.ultimates` しか走査しないため、「バトルしている相手のスピリット/アルティメット/創界神ネクサスのブレイヴ1つを手札に戻す」（【転神】中でバトルしている創界神ネクサスの合体ブレイヴ）を対象にできない。
- **足す欄の形**：`ReturnAction` の `hostKinds?: ("spirit" | "ultimate" | "grandwalker")[]` に `"grandwalker"` を追加する。
- **読む場所**：
  - サーバー：`server/src/logic/actions/bounce.ts`（`opponentBrave` の候補収集に `field.grandwalkers` を加え、分離処理も創界神ネクサス対応）
  - shared：`shared/rules/sagaBrave.ts`（ブレイヴのホスト種別判定・分離可能チェックの共通ヘルパ）

## WSB-5：`PlayerRuleDef` にターン限りの「ソウルコアをトラッシュに置けない」（`noSoulCoreToTrash`）を追加

- **使うカード（1枚）**：`BS49-034`
- **既存で書けない理由**：`noSoulCoreToTrash` は常在の `GlobalConstraintDef`（`server/src/types/globalConstraint.ts:237`）にしかなく、`timedEffect`（`until: "turn"`）から登録する `PlayerRuleDef`（`server/src/types/type.ts:530`）にないため、アタック時効果「このターンの間、相手は[ソウルコア]を相手のトラッシュに置けない」を発生源離脱後もターン終了まで維持できない。
- **足す欄の形**：`PlayerRuleDef`（`server/src/types/type.ts`）に `{ type: "noSoulCoreToTrash" }` を追加する（`timedEffect` の `side: "opponent"` で相手プレイヤーに付与）。
- **読む場所**：
  - サーバー：`server/src/logic/payment.ts`・`server/src/logic/actions/coreMove.ts`（支払い・移動時のソウルコアのトラッシュ行き禁止）
  - shared：`shared/rules/constraints.ts`（`soulCoreToTrashBlocked` で `globalConstraint` に加え `timedEffects` の `playerRule` も走査）

## WSB-6：場のスピリット/アルティメットが持つ「自分のデッキがオープンされたとき、その中の神話ブレイヴを創界神ネクサスに直接合体召喚できる」割り込み効果

- **使うカード（2枚）**：`BS49-063`・`BS49-072`
- **既存で書けない理由**：`server/src/types/effectDefOpenedBy.ts` にはオープンされたカード自身の `openedBy` と、スピリット効果によるオープン時の手札回収専用 `openedExtraToHand` しかなく、場の別カードが自分のデッキオープン全般に割り込んで特定の神話ブレイヴ1枚を自分の指定色創界神ネクサスへ直接合体するようにノーコスト召喚する仕組みがない。
- **足す欄の形**：`effectDefOpenedBy.ts` に以下を追加する。
  ```ts
  {
      id: string
      kind: "openedDirectCombineSummon"
      levels: number[]
      pick: CardPick
      hostGrandwalker: GrandwalkerPick
      optional: true
  }
  ```
- **読む場所**：
  - サーバー：`server/src/logic/actions/revealAction.ts`（デッキオープン直後の割り込み候補収集・召喚確認キュー）および `server/src/logic/summon.ts`（指定創界神ネクサスへの直接合体召喚）
  - shared：`shared/rules/cardPick.ts`（`pick` 照合）・`shared/rules/grandwalker.ts`（`hostGrandwalker` 照合）・`shared/rules/entryActive.ts`（場の発生源のレベル・有効判定）

## WSB-7：`TargetFilter.tenshinOnly` と、手札誘発召喚・`lifeGuard` への【転神】中創界神ネクサス対応

- **使うカード（2枚）**：`BS49-078`・`BS49-RV007`
- **既存で書けない理由**：
  - `TargetFilter`（`server/src/types/targetFilter.ts`）に【転神】中の創界神ネクサスだけを指定する軸がなく、`BS49-078` #3 の「【転神】している相手の創界神ネクサスをブロックしたとき」を通常の創界神ネクサスやスピリットと区別できない。
  - `freeSummonFromHand`（`server/src/types/effectDefSelfSummon.ts`）の `event: "opponentBattlerAttacked"` に有償召喚（`pay: "cost"`）・`ignoreSummonCondition?: true`・【転神】中創界神アタック時の発火経路がない（`BS49-078` #2）。
  - `lifeGuard`（`server/src/types/globalConstraint.ts`・`shared/rules/lifeGuard.ts:54`）は `per: "spiritOrNexus"` を持つが、ダメージ源を【転神】中創界神ネクサスのみに絞る `sourceFilter` がない（`BS49-RV007` #1）。
- **足す欄の形**：
  - `TargetFilter` に `tenshinOnly?: true` を追加。
  - `freeSummonFromHand` に `pay?: "free" | "cost"`・`ignoreSummonCondition?: true` を追加し、`opponentBattlerAttacked` で【転神】中創界神のアタックも対象化。
  - `lifeGuard`（`globalConstraint.ts`）に `sourceFilter?: ResolvedTargetFilter`（`tenshinOnly: true` 指定可）を追加。
- **読む場所**：
  - サーバー：`server/src/logic/fieldEventTriggers.ts`（【転神】中創界神アタック時の手札誘発発火）・`server/src/logic/lifeDamage.ts`（ダメージ源の `sourceFilter` 照合）
  - shared：`shared/rules/targetFilter.ts`（`isTenshin(inst)` 判定）・`shared/rules/lifeGuard.ts`（`sourceFilter` による【転神】創界神単位の制限判定）・`shared/rules/summonMode.ts`（`ignoreSummonCondition`）

## WSB-8：相手の創界神ネクサスすべての【神技】発揮を禁じる `GlobalConstraintDef`（`noGrandwalkerSkill`）

- **使うカード（1枚）**：`BS49-080`
- **既存で書けない理由**：`GlobalConstraintDef`（`server/src/types/globalConstraint.ts`）に創界神ネクサスの【神技】発揮そのものを禁止する制約型がない（既存の `noGrandwalkerCoreReduction` 等はコア移動・軽減用で別物）。
- **足す欄の形**：`GlobalConstraintDef` に `{ type: "noGrandwalkerSkill"; side: "opponent" | "both" }` を追加する。
- **読む場所**：
  - サーバー：`server/src/logic/grandwalker/skill.ts`（【神技】起動時の実行拒否チェック）
  - shared：`shared/rules/grandwalker.ts`（使用可能な【神技】判定・UI起動可否判定で `noGrandwalkerSkill` を確認）

## WSB-9：継続効果による耐性貫通付与（`pierceGrant`）と「フィールドに残る効果以外では防げない」貫通モード

- **使うカード（2枚）**：`BS49-082`・`BS49-083`
- **既存で書けない理由**：
  - 既存の `Pierce`（`shared/rules/pierce.ts`）は個別アクションに静的に書く方式のみで、合体中ブレイヴや【神域】から自分のスピリット／創界神ネクサスが発揮する特定カテゴリの効果へ動的に貫通を付与する継続効果がない（`BS49-082` #1 の「このスピリットの『疲労効果』/『重疲労効果』は【重装甲】/【超装甲】以外では防げない」、`BS49-083` #2 の「このネクサスと系統：『甲竜』を持つ自分のスピリットが発揮する『相手のスピリット/アルティメットを手札に戻す』効果は『フィールドに残る』効果以外では防げない」）。
  - `Pierce` に「『フィールドに残る』効果以外では防げない」（`exceptRemainOnField`）のモードがない。また Q20688・Q20690 により、創界神ネクサスを対象にしていない効果は対象外、手札のスピリットカードの効果も対象外とする必要がある。
- **足す欄の形**：
  - `Pierce`（`shared/rules/pierce.ts`）に `"exceptRemainOnField"` を追加。
  - `EffectDefContinuous`（`server/src/types/effectDefContinuous.ts`）に以下を追加：
    ```ts
    {
        id: string
        kind: "pierceGrant"
        levels: number[] | null
        whileCombined?: WhileCombined
        hostKinds?: BraveHostKind[]
        ability?: "domain" | null
        whileSelfAttacking?: true
        sourceFilter?: ResolvedTargetFilter
        includeSelfHost?: true
        categories: ("exhaust" | "heavyExhaust" | "bounceToHand")[]
        pierce: Pierce
    }
    ```
- **読む場所**：
  - サーバー：`server/src/logic/actions/exhaustRefresh.ts`（疲労・重疲労の `attemptOf`）・`server/src/logic/actions/bounce.ts`（手札戻しの `attemptOf`）・`server/src/logic/removal.ts`（`exceptRemainOnField` 時にフィールド残存置換のみ許可）
  - shared：`shared/rules/pierce.ts`（`grantedPierceFor` 集計と `exceptRemainOnField` 判定）・`shared/rules/immunity.ts`（`isResisted` での動的貫通参照）

## WSB-10：`coresProtected`（`GlobalConstraintDef`）の創界神ネクサス対応と「効果名に『界放』を含む効果以外」除外

- **使うカード（1枚）**：`BS49-082`
- **既存で書けない理由**：`coresProtected`（`server/src/types/globalConstraint.ts`）はスピリット/アルティメットのみを対象としており創界神ネクサス上のコア移動（【神技】・【転神】・コアシュート等）を止められない。また `BS49-082` #2「お互い、効果名に『界放』を含む効果以外で、スピリット/アルティメット/創界神ネクサスのコアを移動できない」（Q20684：【界放】は移動可、Q20685：破壊に伴うルール処理のリザーブ移動は可、Q20686：フィールドに残るためのコア移動は不可）を表す除外条件がない。
- **足す欄の形**：`coresProtected`（`server/src/types/globalConstraint.ts`）に `includeGrandwalkers?: true`・`exceptKeywordNameContains?: string`・`bothSides?: true` を追加する。
- **読む場所**：
  - サーバー：`server/src/logic/actions/coreMove.ts`・`server/src/logic/grandwalker/skill.ts`・`server/src/logic/actions/pay.ts`（効果・コストでのコア移動実行時チェック）
  - shared：`shared/rules/constraints.ts`（`coreMoveBlocked` での創界神ネクサスと `exceptKeywordNameContains` 判定）・`shared/rules/grandwalker.ts`（【神技】/【転神】起動可否の事前判定）

## WSB-11：`nexusSymbolControl` の「相手創界神ネクサス対象・色固定・お互いのシンボル扱い」拡張

- **使うカード（1枚）**：`BS49-084`
- **既存で書けない理由**：`nexusSymbolControl`（`server/src/types/effectDefSymbol.ts:97`, `server/src/logic/state/continuous.ts:1346`）は自分のネクサス用または奪取用であり、`BS49-084` #3 の「相手の創界神ネクサスすべてのシンボルを黄として扱い、この効果以外でシンボルの色は変更されない。さらに、そのシンボルをお互いのシンボルとして扱う」（Q20691：創界神ネクサスの色自体は変わらない、Q20692・Q20693：双方の黄シンボルとして軽減でき神シンボルとしては使えない、Q20694：他の色変更・色追加を無効化）を表せない。
- **足す欄の形**：`nexusSymbolControl`（`server/src/types/effectDefSymbol.ts`）に `target?: "ownNexuses" | "opponentGrandwalkers"`・`replaceColor?: Color`・`lockColor?: true`・`mutual?: true` を追加する。
- **読む場所**：
  - サーバー：`server/src/logic/state/continuous.ts`（対象創界神ネクサスのシンボル色上書き・`lockColor` による他色変更抑制・`mutual` フラグ付与）
  - shared：`shared/rules/symbols.ts`（軽減・シンボル数集計で `mutual` の相手側黄シンボル加算と `lockColor` の適用）

## WSB-12：`attackRequiresCoreToll` に重複不可（`noStack?: true`）を追加

- **使うカード（1枚）**：`BS49-085`
- **既存で書けない理由**：`instAttackRequiresCoreToll`（`shared/rules/constraints.ts:880`）は複数発生源の `count` を常に合算しており、`BS49-085` #2 の「この効果は重複しない」を制御する `noStack` 欄がない。
- **足す欄の形**：`attackRequiresCoreToll`（`server/src/types/globalConstraint.ts:167`）に `noStack?: true` を追加する（同ファイル 166行目の `attackPayToll.noStack` と同じ形）。
- **読む場所**：
  - サーバー：`server/src/logic/attackDeclared.ts`（`instAttackRequiresCoreToll` の返り値でコア移動）
  - shared：`shared/rules/constraints.ts`（`instAttackRequiresCoreToll` 内で `noStack: true` の同一 `effect.id` を1回のみ合算）

## WSB-13：`grandwalkerSkillCostMod` の色・常在条件絞り込みと【転神】コア数増減対応

- **使うカード（1枚）**：`BS49-086`
- **既存で書けない理由**：`grandwalkerSkillCostMod`（`server/src/types/effectDefCost.ts:367`, `shared/rules/grandwalker.ts:53`）には対象創界神ネクサスの色絞り込み（`colors?: Color[]`）・常在条件（`condition?: AuraCondition`）・【転神】への適用（`includeTenshin?: true`）がない。Q22989 の通り「ボイドに置くコアが3個か5個のとき」等の分岐値と整合させる必要がある。
- **足す欄の形**：`grandwalkerSkillCostMod`（`server/src/types/effectDefCost.ts`）に `colors?: Color[]`・`condition?: AuraCondition`・`includeTenshin?: true` を追加する。
- **読む場所**：
  - サーバー：`server/src/logic/grandwalker/skill.ts`・`server/src/logic/grandwalker/tenshin.ts`（【神技】・【転神】のコア支払い数計算）
  - shared：`shared/rules/grandwalker.ts`（`skillCostAfterOpponent` の拡張と【転神】コスト計算ヘルパ）

## WSB-14：`negateActiveMagicOrAccel` の「相手のみ・すべて・フィールド以外」拡張と、`ActivatedCondition.ownAttackerMatches`

- **使うカード（1枚）**：`BS49-XX02`
- **既存で書けない理由**：
  - `negateActiveMagicOrAccel`（`server/src/types/effectAction.ts:273`, `server/src/logic/grandwalker/skill.ts:521`）は `count: number`（固定枚数）のみで、「すべて」（`count: "all"`）・「相手の」（`side: "opponent"`）・「フィールド以外で効果発揮中」（`excludeField: true`）を指定できない。
  - `ActivatedCondition`（`server/src/types/effectDef.ts:19`）に「系統：「古竜」を持つ自分のスピリットがアタックしているとき」を表す条件がない。
- **足す欄の形**：
  - `negateActiveMagicOrAccel`（`server/src/types/effectAction.ts`）の `count` を `number | "all"` に広げ、`side?: "opponent" | "both"`・`excludeField?: true` を追加する。
  - `ActivatedCondition`（`server/src/types/effectDef.ts`）に `{ ownAttackerMatches: ResolvedTargetFilter }` を追加する。
- **読む場所**：
  - サーバー：`server/src/logic/grandwalker/skill.ts`（`negateActiveMagicOrAccelHandler` での全件無効・陣営・非フィールド判定）
  - shared：`shared/rules/activation.ts`（`activatedConditionMet` での `ownAttackerMatches` 判定）
