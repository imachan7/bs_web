# WAVE1 神話ブレイヴ・【転神】 足りない部品（WS-1〜WS-14）

基準ブランチ：`docs/wave1-saga`（`7e52f0771`）。既存コードの実査（`grep`・型定義確認）に基づき、設計文書にのみ記載があって実装されていないものも含め、現行エンジンで不足している部品を列挙する。

神話ブレイヴの基盤（`braveKind: "saga"`・`nexusBraveCondition`・`hostKinds`・`shared/rules/sagaBrave.ts`）および【転神】の基盤（`tenshin` アクション・`shared/rules/tenshin.ts`・`server/src/logic/grandwalker/tenshin.ts`）はすでに実装済みのため、本一覧には含めない。

---

## WS-1：`CardPick` に `braveKind: "saga"`（神話ブレイヴカード判定）を足す

- **使うカード（12枚）**：`BS48-012`・`BS48-023`・`BS48-029`・`BS48-042`・`BS48-043`・`BS48-055`・`BS48-063`・`BS48-RV007`・`SD48-002`・`SD48-005`・`SD48-008`・`SD48-X01`
- **足りない理由・既存で書けない理由**：`CardPick`（`server/src/types/cardPick.ts`）には異魔神用の `imajinOnly?: true` しかなく、神話ブレイヴを `braveKind === "saga"` で絞る軸がない。公式Q&A Q29236 の通り、神話ブレイヴの判定は系統：「神話」の有無ではなくカード種別（`braveKind`）で行う必要があり、`family: "神話"` では代用できない（系統を失っても神話ブレイヴであり、系統「神話」を得ても神話ブレイヴではない）。`BS48-043` の `freeSummonFromHandOnOwnSummoned` が使う `bravePick` も `CardPick` 経由でここを通る。
- **案**：`CardPick` に `sagaOnly?: true`（または `braveKind?: BraveKind`）を追加し、`shared/rules/cardPick.ts` の `matchesPick` と `shared/rules/level.ts` の `cardMatchesSummonPick` で `card.braveKind === "saga"` を判定する。
- **触るエンジンファイル**：`server/src/types/cardPick.ts`・`shared/rules/cardPick.ts`・`shared/rules/level.ts`

## WS-2：場の個体・条件に「神話ブレイヴと合体中 / 自分の神話ブレイヴがある」判定（`braveKind: "saga"`）を足す

- **使うカード（12枚）**：`BS48-015`・`BS48-035`・`BS48-042`・`BS48-043`・`BS48-044`・`BS48-063`・`BS48-068`・`BS48-RV012`・`SD48-001`・`SD48-004`・`SD48-006`・`SD48-X01`
- **足りない理由・既存で書けない理由**：
  - `TargetFilter`（`server/src/types/targetFilter.ts`）には `imajinOnly?: true` のみで、「神話ブレイヴと合体している（`combinedWithSagaBrave?: true`）」および「神話ブレイヴ自身（`sagaOnly?: true`）」の絞り込みがない。
  - `GrandwalkerPick`（`server/src/types/grandwalkerAction.ts`）には合体中ブレイヴの種別絞り込み（`combinedWithSagaBrave?: true`）がなく、`SD48-X01` の `symbolAddGrant.alsoGrandwalkers` で「神話ブレイヴと合体している自分の創界神ネクサス」を絞れない。
  - `IfCond`（`server/src/types/ifCond.ts`）・`AuraCondition`（`server/src/types/auraCondition.ts`）・`ImmunityCondition`（`shared/rules/immunityCondition.ts`）・`deckMillBonus`（`server/src/types/effectDefContinuous.ts`）にも、「自身が神話ブレイヴと合体中（`selfCombinedWithSagaBrave`）」および「自分の場に神話ブレイヴがある（`ownSagaBrave`：スピリット状態・合体中を問わず）」の条件がない。
  - Q29236 により `braveFamily: "神話"` では代用できない。
- **案**：`shared/rules/sagaBrave.ts` に `isSagaBrave(cardId)`・`isCombinedWithSagaBrave(player, inst)`・`hasOwnSagaBrave(player)` の共通ヘルパを置き、`TargetFilter`・`GrandwalkerPick`・`IfCond`・`AuraCondition`・`ImmunityCondition`・`deckMillBonus` から参照する。
- **触るエンジンファイル**：`shared/rules/sagaBrave.ts`・`server/src/types/targetFilter.ts`・`server/src/types/grandwalkerAction.ts`・`server/src/types/ifCond.ts`・`server/src/types/auraCondition.ts`・`server/src/types/effectDefContinuous.ts`・`shared/rules/targetFilter.ts`・`shared/rules/grandwalker.ts`・`shared/rules/bp.ts`・`shared/rules/immunityCondition.ts`・`server/src/logic/actions/ifAction.ts`・`server/src/logic/actions/deckMill.ts`

## WS-3：`aura`・`effectGrant` の「自分のスピリット/創界神ネクサスすべて」に【転神】中の創界神ネクサスを含める

- **使うカード（2枚）**：`SD48-001`・`SD48-004`
- **足りない理由・既存で書けない理由**：`shared/rules/bp.ts` の `auraAppliesTo` は `fieldCandidates(board.players[targetOwnerPid], aura.filter)` で対象を集めるが、`fieldCandidates`（`shared/rules/targetFilter.ts:103`）は `field.spirits` と `field.ultimates` のみ返し、`field.grandwalkers` にいる【転神】中個体を含まない。Q17044（BPを持たない創界神ネクサスは BP+ されない＝【転神】中のみ）および Q17046（スピリットとして扱っていない創界神ネクサスには与えられない＝【転神】中のみ）の通り、非【転神】時は適用せず【転神】中のみ適用する経路が必要。
- **案**：`aura`（`target: "ownAll"`）と `effectGrant` に `includeTenshinGrandwalkers?: true` を設け、`bp.ts`（`auraAppliesTo`）・`lend.ts`（`grantReaches`）・`triggers.ts`（攻撃時等の誘発収集）で `tenshinBattlers(player)` を合流させる。
- **触るエンジンファイル**：`server/src/types/effectDefContinuous.ts`・`shared/rules/bp.ts`・`shared/rules/lend.ts`・`server/src/logic/triggers.ts`

## WS-4：`colorAs` に `whileCombined`・`hostKinds` を対応させ、合体先の創界神ネクサスへシンボル色扱いを載せる

- **使うカード（1枚）**：`SD48-X02`
- **足りない理由・既存で書けない理由**：`effectDefContinuous.ts:956` の `colorAs` には `whileCombined` がなく、`server/src/logic/state/continuous.ts:1132` も `target` 省略時に `[source]`（ブレイヴ自身）へ `symbolColorsAsContinuous` を載せるため、神話ブレイヴの【ネクサス合体中】【神域】「このネクサスのシンボルは赤/紫/緑/白/黄/青としても扱う」を合体先の創界神ネクサスへ載せられない。
- **案**：`colorAs` に `whileCombined?: WhileCombined` を追加し、`continuous.ts` で `effect.whileCombined !== undefined && player.field.combinedBraves.includes(source)` のとき `hostsForWhileCombined(player, source, effect.whileCombined)` を `targets` にする（`symbolAddGrant` の `continuous.ts:1199` と同じ形）。
- **触るエンジンファイル**：`server/src/types/effectDefContinuous.ts`・`server/src/logic/state/continuous.ts`

## WS-5：場のスピリット1体の持つバースト効果を「このスピリットの効果として」発揮するアクション（`fireEffect` の `burst` 枝）

- **使うカード（1枚）**：`BS48-015`
- **足りない理由・既存で書けない理由**：`fireEffect`（`server/src/types/effectAction.ts:122-153`）には `trigger` と `keyword` の枝しかなく、場のスピリット1体の持つ `kind: "burst"` の効果を発揮する枝がない。また Q7692 の通り「このスピリットの効果として発揮している」ため、バースト効果内の「このカードをコストを支払わずに召喚する」はすでに場にいるこのスピリットを再召喚せずそのままフィールドに残す必要がある。
- **案**：`fireEffect` に `burst: true`（または `kind: "burst"`）枝を追加し、対象スピリットの `kind: "burst"` 効果のアクションを `self = 発生源スピリット` で解決する。この経路で `summon`（`from: "burst"`）に到達したときは再召喚せず no-op とする。
- **触るエンジンファイル**：`server/src/types/effectAction.ts`・`server/src/logic/actions/fireEffect.ts`

## WS-6：`destroyedByOwnEffectSuppressed` を「消滅」と「創界神ネクサスの効果」へ広げる

- **使うカード（1枚）**：`BS48-075`
- **足りない理由・既存で書けない理由**：`globalConstraint.ts:203-208` の `destroyedByOwnEffectSuppressed` は `source.kinds` が `("spirit" | "ultimate")[]` のみで `"grandwalker"` を書けず、`server/src/logic/removal.ts:300` も `cause === "destroy"` のみ判定して消滅（`cause === "deplete"`）を通らない。また Q20670 の通りフィールドのスピリット/創界神ネクサスに限り、手札のスピリットカードの効果は対象外にする必要がある。
- **案**：`destroyedByOwnEffectSuppressed` に `includeVanish?: true` と `source.kinds` への `"grandwalker"` 追加を行い、`removal.ts` で `cause === "deplete"`（かつ相手効果による消滅）と `srcInst` が `field.grandwalkers` の場合も `suppressOwnEffects` / `suppressOnDestroy` を立てる。
- **触るエンジンファイル**：`server/src/types/globalConstraint.ts`・`server/src/logic/removal.ts`

## WS-7：`useGrandwalkerSkill` を `takeGrandwalkerCores` なしで合体先（自身）の創界神ネクサス対象・指定Lv限定で呼べるようにする

- **使うカード（1枚）**：`BS48-077`
- **足りない理由・既存で書けない理由**：`server/src/logic/grandwalker/skill.ts:260` の `useGrandwalkerSkillHandler` は直前の `pay(takeGrandwalkerCores)` が埋める `action.targetGrandwalkerId` しか受け付けず、神話ブレイヴの【ネクサス合体中】【神域】から「このネクサス（合体先の創界神ネクサス）の Lv1・Lv2【神技】を、コアをボイドに置いたものとしてただちに発揮できる」を直接・任意で発揮できない。
- **案**：`useGrandwalkerSkill` に `target?: "self"`（合体中ブレイヴなら合体先の創界神ネクサス）・`levels?: number[]`・`optional?: true` を追加し、`skill.ts` で `target === "self"` 時に `self`（ホストの創界神ネクサス）から対象レベルの【神技】を選んで発揮できるようにする。
- **触るエンジンファイル**：`server/src/types/grandwalkerAction.ts`・`server/src/logic/grandwalker/skill.ts`

## WS-8：自分が使用したマジックカードの効果を、発揮後にもう1度だけ発揮できる効果

- **使うカード（1枚）**：`BS48-081`
- **足りない理由・既存で書けない理由**：既存の `magicMirrorRepeat` は相手マジック専用、`accelRepeatGrant` は【アクセル】専用で、自分が系統：「楽族」を持つマジックカードを使用したときにその効果発揮後もう1度だけ同じ効果を発揮する部品がない。Q20671・Q22976 の通り「マジックの使用」ではなく「効果の発揮」なので《神託》や使用時誘発は再度起きない。
- **案**：`fieldEvent` の `ownMagicUsed`（`pick: { family: "楽族" }`）から呼ぶ `repeatLastUsedMagicEffect` アクション（`optional: true`）を追加し、直前に解決した自分のマジックの `timing`（メイン／フラッシュ）の効果本体を `isUse: false` で1回だけ再解決する（再使用扱いしない）。
- **触るエンジンファイル**：`server/src/types/effectAction.ts`・`server/src/logic/magic/cast.ts`・`server/src/logic/fieldEventTriggers.ts`

## WS-9：`opponentActivationUseCost` に `whileSelfAttacking` 判定を通す

- **使うカード（1枚）**：`BS48-084`
- **足りない理由・既存で書けない理由**：`effectDefContinuous.ts:320` の `globalConstraint` 型には `whileSelfAttacking?: true` が定義されているが、`shared/rules/activationUseFee.ts:34` の `activationUseFee` は `entryActive` と `globalConstraintWindowOpen` しか呼ばず `whileSelfAttacking` を見ていない。そのため `BS48-084` の『このアルティメットのアタック時』限定の3コスト課金がアタック外でも常時掛かってしまう。
- **案**：`shared/rules/activationUseFee.ts` の `activationUseFee` で `effect.whileSelfAttacking === true && !selfIsAttacking(board, opp, source)` をスキップする（`shared/rules/constraints.ts:343` と同じ判定）。
- **触るエンジンファイル**：`shared/rules/activationUseFee.ts`

## WS-10：`lifeToll`（`gate: "summon"`）に「相手のみ」「バースト効果以外」「同時召喚は1個」を足す

- **使うカード（1枚）**：`BS48-085`
- **足りない理由・既存で書けない理由**：`globalConstraint.ts:213` の `lifeToll` は両陣営固定・バースト召喚除外なし（`shared/rules/lifeToll.ts:105` が `side` や `excludeBurst` を見ない）。また Q22965「同時なら1個だけでかまいません」の同時召喚1回課金にも対応していない。
- **案**：`lifeToll` に `side?: "both" | "opponent"`・`excludeBurst?: true`・`oncePerSimultaneousSummon?: true` を追加し、`shared/rules/lifeToll.ts` と `server/src/logic/lifeToll.ts` で相手のみ・バースト効果以外・同時召喚1回課金を判定する。
- **触るエンジンファイル**：`server/src/types/globalConstraint.ts`・`shared/rules/lifeToll.ts`・`server/src/logic/lifeToll.ts`

## WS-11：`FIELD_EVENTS` に「自分が【転神】を発揮したとき」（`ownTenshin`）を足す

- **使うカード（1枚）**：`BS48-085`
- **足りない理由・既存で書けない理由**：`server/src/types/fieldEvent.ts` に【転神】の発揮を表すイベントがなく、`server/src/logic/grandwalker/tenshin.ts` からも `fireFieldEventTriggers` が呼ばれていない。
- **案**：`FIELD_EVENTS` に `"ownTenshin"` を追加し、`server/src/logic/grandwalker/tenshin.ts` で【転神】の解決完了時に `fireFieldEventTriggers(state, owner, "ownTenshin", { pid: owner, inst: gw })` を発火させる。
- **触るエンジンファイル**：`server/src/types/fieldEvent.ts`・`server/src/logic/grandwalker/tenshin.ts`

## WS-12：【神技】/【転神】でボイドに置くコアのうち最大3個をターンに1回自分のトラッシュに置ける置換効果

- **使うカード（1枚）**：`BS48-X07`
- **足りない理由・既存で書けない理由**：`grandwalkerCores` の支払い（`server/src/logic/grandwalker/skill.ts`）は常にボイドへ置く固定実装で、ターンに1回・最大3個まで自分のトラッシュへ振り替える継続効果がない（Q20677：4個以上置く場合も3個までトラッシュ・残りをボイドに置ける）。
- **案**：`effectDefContinuous.ts` に `kind: "grandwalkerSkillCoreRedirect"`（`whileCombined`・`hostKinds: ["grandwalker"]`・`ability: "domain"`・`condition`・`maxCores: 3`・`to: "ownTrash"`・`oncePerTurn: true`）を追加し、`shared/rules/grandwalker.ts` と `server/src/logic/grandwalker/skill.ts` の `grandwalkerCores` 支払い経路でターン1回の任意振り替え選択を挟む。
- **触るエンジンファイル**：`server/src/types/effectDefContinuous.ts`・`shared/rules/grandwalker.ts`・`server/src/logic/grandwalker/skill.ts`

## WS-13：創界神ネクサスに合体中のブレイヴをスピリット状態にせず直接このスピリットへ分離合体させるアクション

- **使うカード（1枚）**：`SD48-X01`
- **足りない理由・既存で書けない理由**：既存の `combineOwnBrave`（`server/src/types/effectActionBrave.ts`）は `SAGA_BRAVE.md` の通り創界神ネクサス合体中のブレイヴを対象外としており、Q17050「スピリット状態にならずにそのままこのスピリットに合体します。その際、コアの移動はできません」および Q17051「合体できなかった場合、分離したブレイヴをLv1コスト以上のコアを置いてスピリット状態にするか、コアを置かずに破棄するか持ち主が決める。合体できなかった場合、このスピリットは回復しない」の専用遷移が必要。
- **案**：`effectActionBrave.ts` に `transferGrandwalkerBraveToSelf`（`optional?: true`・`then?: EffectAction`）を追加し、`server/src/logic/actions/brave.ts` で創界神ネクサスからブレイヴを直接ホスト移し替え（合体不能時は分離→Lv1コア置き/破棄の選択、合体成功時のみ `then` の回復を実行）を行う。
- **触るエンジンファイル**：`server/src/types/effectActionBrave.ts`・`server/src/logic/actions/brave.ts`

## WS-14：「指定する効果以外でブロックされたとき、お互い、フラッシュタイミングを行えない」（フラッシュ②スキップ）

- **使うカード（1枚）**：`SD49-005`
- **足りない理由・既存で書けない理由**：既存の `noFlashAll` / `battleLockWhileBattling` はフラッシュ中のマジック／カード使用を止めるだけで、ブロック後にフラッシュタイミング（フラッシュ②）自体を発生させずバトル解決へ進む制約（Q19790〜Q19795：バースト発動以外のフラッシュ効果・《煌臨》・【神技】・【アクセル】等をすべて行えない）と、「指定する効果（指定アタック等）によるブロックかどうか」の区別がない。
- **案**：`globalConstraint` に `{ type: "skipPostBlockFlash"; excludeDesignatedBlock: true }`（`whileCombined`・`hostKinds: ["spirit"]`・`whileSelfAttacking: true`）を追加し、`blockDeclared.ts` で通常ブロック（指定アタック以外）かどうかを記録して、`PhaseManager.ts` のブロック後フラッシュ開始点で即座にバトル解決へ進める。
- **触るエンジンファイル**：`server/src/types/globalConstraint.ts`・`server/src/logic/blockDeclared.ts`・`server/src/logic/PhaseManager.ts`
