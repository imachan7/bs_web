// 場全体に掛かる制約 GlobalConstraintDef（kind:"globalConstraint" の constraint の種類）
import type { EffectAction } from "./effectAction";
import type { EffectPay } from "./effectPay";
import type { CardPick } from "./cardPick";
import type { CantRefreshDef } from "./cantRefresh";
import type { LifeGuardDef } from "./lifeGuard";
import type { CoresProtectedRule } from "./coresProtected";
import type { AuraCounter } from "./auraCounter";
import type { GrandwalkerPick } from "./grandwalkerAction";
import { Phase, Color, CardType, FamilyFilter, TriggerEvent, Keyword, BurstEvent, ResolvedTargetFilter, ImmuneSource } from "../type";

export type HandGainFrom = "deck" | "trash" | "revealed" | "field" | "tegamoto" | "fieldMagic" | "other"

// kind: "constraint" は発生源自身への制約だが、こちらは発生源の持ち主に関係なく両陣営のスピリット／ネクサスすべてに効く
// （RuleValidator.hasGlobalConstraint 経由）。片側限定の型は「発生源の持ち主」「相手」と明記してある。
export type GlobalConstraintDef =
    | { type: "ownBraveIndestructibleByOpponent"; family?: FamilyFilter; color?: Color; includeSpiritState?: true } // 発生源の持ち主のブレイヴ（既定＝合体中のみ、includeSpiritState:true でスピリット状態も含む。C16A-3：CB16-004）のうち、指定の系統・色を持つものは相手の効果で破壊されない（BS23-031。destroyCombinedBrave・destroyGate が読む。ホストごと破壊される場面は止めない）
    | { type: "suppressSpiritSoul"; maxCost: number } // コスト maxCost 以下のスピリットすべて（両陣営）の【スピリットソウル】（kind:"symbolWhenSummoning"）は発揮しない（BS29-070。Q22651：自分の側にも効く）。判定は shared/cost.ts の activeSummoningSymbolEffects（読み手はそこ1か所だけ）
    | { type: "singleCoreCantAct" } // コア1個のスピリットはアタックもブロックもできない（両陣営）
    | { type: "singleCoreCantAttack" } // アタックのみ不可（ブロックは可。両陣営）
    | { type: "opponentCantAttackByCost"; costs: number[]; minCost?: number; kinds?: ("spirit" | "ultimate")[] } // 発生源の持ち主から見た相手のスピリットのうち、コストが配列のいずれかと一致するものはアタック不可（ブロックは可。片側限定）。kinds 省略時はスピリットだけ（現行どおり）。"ultimate" を含むとアルティメットにも掛かる（BS29-038）
    | { type: "handReductionVoid"; maxPrintedCost: number; cardTypes: CardType[]; excludeSymbols: Color[] } // お互いの手札にある、印刷コストが maxPrintedCost 以下で種別が cardTypes のカードの軽減シンボルのうち、excludeSymbols に無い色と究極シンボルを無いものとして扱う（BS29-069。判定は shared/cost.ts の effectiveCost。付与された軽減シンボルも対象にする。2026-12-09 ユーザー確認）
    | { type: "opponentCantAttackByCores"; cores: number } // コア数がちょうどこの数の相手のスピリットはアタック不可（ブロックは可）
    | { type: "cantAttackByCost"; costs: number[]; minCost?: number; kinds: ("spirit" | "ultimate")[] } // opponentCantAttackByCost の両陣営版。kinds は必須（書き忘れによる対象種別のずれを防ぐ）
    | { type: "opponentCantBlockByCost"; costs: number[] } // opponentCantAttackByCost のブロック版（発生源の持ち主から見た相手のスピリットだけ。phase/turn は instCantBlockByCost が読む）
    | { type: "cantBlockByCost"; costs: number[] } // cantAttackByCost のブロック版（両陣営）
    | { type: "cantBounce"; side?: "own"; by?: "effect" | "opponentEffect"; to?: ("hand" | "deck")[]; target?: ResolvedTargetFilter; includeBrave?: true } // 両陣営（side:"own"＝発生源の持ち主のみ）のスピリット（includeBrave:true なら合体中・スピリット状態のブレイヴも含む。C16A-8：CB16-015）は、フィールドから to（省略＝手札のみ。デッキへ戻すのは止めない）へ戻らない。by:"effect" は効果による戻し（「〜することで」の支払いとして戻すのも効果のうち。2026-11-07 ユーザー確認）だけを止め、by:"opponentEffect" は相手の効果による戻しだけ、省略は原因を問わない。target＝戻される側の絞り込み。phase/turn はエントリ直下を見る（bounceDenial）
    | { type: "opponentBounceToDeckBottom" } // 発生源の持ち主から見た相手のスピリット/アルティメットが手札に戻るとき、原因を問わず持ち主のデッキの下に戻る（BS31-X04-3。判定は bounceGate の bounceRedirectToDeckBottom 1か所。対象に取っていない効果なので戻される側の装甲は見ない。Q5340）
    | { type: "bounceRedirect"; byEffectOf?: "own"; byOwnGrandwalkerSkill?: string; subjectSide: "opponent" | "any"; kinds?: ("spirit" | "ultimate")[]; to: ("deckTop" | "deckBottom" | "excluded")[]; cost?: EffectAction } // 手札に戻る予定の個体の行き先をデッキの上/下・除外へ振り替える一般器（BS34-066-2・BS47-041 等）。to==="hand" のままの待機個体だけを対象にする。cost は既存の pay 判定・支払いを使い、順番選択は既存の bounceRedirectOrder を使う（Q22716：戻ることが決まった個体の振り替えは【超装甲】で防げない）
    | { type: "opponentNexusesUnexhaustable"; phase?: Phase } // 発生源の持ち主から見た相手のネクサスは疲労させられない（【強襲】の疲労元等も止める）。phase 指定時はそのステップ中のみ
    | { type: "opponentGrandwalkerSkillCantActivate" } // FW1-9（BS48-072）：発生源の持ち主から見た相手の創界神ネクサスの【神技】は発揮できない（【神域】は止めない）。合体中・アタック中・Lv はエントリ直下（whileCombined・whileSelfAttacking・levels）で判定する。判定は shared/rules/grandwalker.ts の grandwalkerSkillBlockedFor 1か所（画面のボタン・サーバー検証・useGrandwalkerSkill が共用）
    | { type: "opponentSwapWithHandDisabled"; keyword: "ntd" } // C13A-4（CB13-016-2）：発生源の持ち主から見た相手のスピリットの指定キーワードの swapWithHand（【NT-D】）は発揮できない。判定は shared/rules/handSwap.ts の swapWithHandCheck 1か所（画面・サーバー・AI共用）
    | { type: "cantReduceOpponentLifeWhileSelfRefreshed" } // 発生源が自分のアタック中に回復状態なら、そのアタックの間は発生源自身が相手のライフを減らせない（同じ持ち主の別スピリット・アタック外の効果は止めない。2026-11-24 ユーザー確認。2026-09-02 の「広い読み」は撤回）
    | { type: "noDrawInMain" } // 両陣営とも、メインステップの間はドローできない
    | { type: "effectDrawCap"; side: "opponent" | "both"; max: number; sourceColors?: Color[] } // 1回の効果の発揮で max 枚を超えてドローできない（side:"opponent"＝BS29-068 翡翠の老木、side:"both"＝BS45-XX02 創界神オシリスの神域・Q22896。sourceColors 指定時はそのいずれかの色を含む効果でのドローだけ制限＝F49-12・BS49-030・Q7793。判定は shared/rules/constraints.ts の effectDrawCapFor。引いた枚数は state.effectDrawnByUse が効果ごとに数える）
    | { type: "noDrawInNonBlueBurst" } // お互い、青以外のカードのバースト効果ではドローできない（BS29-071 剣帝眠る霊廟 Lv1･Lv2。バースト効果そのものの解決中だけ。GameState.draw が state.currentEffectSource.burst と色で判定する）
    | { type: "noHandDiscardInMain" } // 両陣営とも、メインステップの間は手札を破棄できない（判定は shared/rules.ts の canDiscardHand。コストとしての破棄も止まる＝COST_MODEL.md §1）
    | { type: "handTrashSpiritEffectsDisabled" } // 両陣営の手札・トラッシュにあるスピリットカード自身の効果が発揮されない（判定は shared/rules/constraints.ts の zoneSpiritEffectsDisabled。2026-10-23 ユーザー確認）
    | { type: "noDeckMill"; side?: "both" | "own"; by?: "any" | "opponent"; whileSourceDeployedTurnOnly?: true; exceptSource?: never } // デッキが破棄されない。side は発生源から見た陣営（既定 both、own＝持ち主だけ）。by:"opponent" は相手の効果による破棄だけ止め、既定の any は自分の効果・コスト支払いも止める。ステップ限定はエントリの phase（判定は deckMillBlockedByRule）。mill・【粉砕】は0枚、デッキ破棄コストは払えない扱い。オープンしてからトラッシュへ置く処理は止めない（2026-10-23 ユーザー確認）。whileSourceDeployedTurnOnly は発生源が場に出たターンだけ（BS08-064）
    | { type: "noDeckMill"; side: "both"; by: "any"; whileSourceDeployedTurnOnly?: never; exceptSource: { types: ("spirit" | "ultimate")[]; withoutFamily: string } } // F5253-23（BS52-X09-2）：お互いのデッキは、指定系統を持たない types の効果で破棄されない（発生源の持ち主は問わない。マジック・ネクサス・指定系統を持つ types の効果では破棄される）。発生源は deckMillBlockedByRule の引数で渡す
    | { type: "noHandDiscardByEffect" } // 両陣営とも、効果では手札を破棄できない（canDiscardHand の関門で止める＝「手札を破棄することで」のコストも払えなくなる。破棄する効果自体は発揮するが1枚も破棄されない）
    | { type: "noOwnBurstDiscard" } // 発生源の持ち主のバーストは破棄されない（F28。CP14-X22-3。自分の効果・相手の効果のどちらでも。判定は drawDiscard の discardBurstOf。手札に戻す処理は破棄ではないので止めない。ステップ限定はエントリの phase/turn）
    | { type: "noHandGainByEffect"; exceptSourceOnlyColor?: Color; from?: HandGainFrom[] } // exceptSourceOnlyColor＝「青以外の効果では」。この色1色の発生源の効果だけは止めない（この色を含む多色は止める。Q8271 と同じ読み）。from 省略時は全出所を止める
    | { type: "handGainCap"; max: number; sourceTypes: CardType[]; from: HandGainFrom[] } // F50-5（BS50-028）：発生源の持ち主の相手が sourceTypes の効果で from から手札を増やすとき、1つの効果（同じタイミングで解決する別の効果を含む）で増やせる枚数を max 枚までにする（Q7926・Q7927）。判定は shared/rules/handGate.ts の handGainCapFor
    | { type: "noHandGainWhileHandAtLeast"; handAtLeast: number; from: HandGainFrom[] } // 発生源の持ち主の相手の手札が handAtLeast 枚以上の間、相手は from に含まれる出所からカードを手札に加えられない（ドローステップの通常ドローも含む。BS41-XX02-1。Q6648〜Q6652）
    | { type: "noVoidCoreGainByEffect"; side: "both" | "opponent"; exceptSourceOnlyColor?: Color; to?: never; grandwalkerWithoutFamily?: never } // コアステップのルール処理は対象外。side:"opponent"は発生源の持ち主の相手だけ。創界神・創界石ネクサスへ置くのは「増やす」に当たらないので、この判定を通さない（Q609・Q1384・Q13860）
    | { type: "noVoidCoreGainByEffect"; side: "opponent"; to: ("reserve" | "spirit")[]; grandwalkerWithoutFamily: string; exceptSourceOnlyColor?: never } // F5253-26（BS53-012・Q8311・Q29697）：相手は相手の効果でボイドから to（リザーブ/スピリット）および指定系統を持たない創界神ネクサスにコアを増やせない（プレイヤー対象なので耐性では防げない。創界神へのコア+1も含む）
    | { type: "burstAltEventFromOpponentSummon"; alsoOn?: "ownLifeDamaged" | "ownSpiritDestroyed" } // 発生源の持ち主だけ：バースト条件が opponentSummonEffectResolved のバーストは alsoOn の事象でも発動できる（省略は ownLifeDamaged。ownSpiritDestroyed のときは「相手による」の判定を通す）
    | {
          type: "ownSetBurstAlsoOn"
          events: ("ownLifeDamaged" | "ownSpiritDestroyedOrVanishByOpponent" | "opponentAttacked")[]
          color?: Color // 指定時はこの色を持つ自分のセット中バーストだけに適用（BS38-CP06）
          family?: never
          recheckSourceOnApply?: true // 宣言から解決までに発生源の効果が失われたら発動不可でセット状態に戻す（Q22774。BS38-CP06）
          lifeAs?: { name: string; life: number } // この追加条件で発動したバーストがこのカード名のとき、解決中の自分のライフを life として扱う（BS38-CP06。Lv2破棄時発動には適用されない：Q22775）
      } // 発生源の持ち主のセット中バースト（手札のバーストには効かない：Q11699・Q22773）に発動条件を追加する（BSC20-X03・BS38-CP06）
    | {
          type: "ownSetBurstAlsoOn"
          events: ("opponentSpiritSummonEffectResolved")[]
          family: string // F55A-1（BS55-001）：指定系統を持つ自分のセット中バーストだけに適用（手札の【Uハンド】対象には効かない：Q8582）
          recheckSourceOnApply: true // 宣言から解決までに発生源の効果が失われたら発動不可でセット状態に戻す（Q8583）
          color?: never
          lifeAs?: never
      }
    | { type: "ownSetBurstImmune"; from: "opponent"; families: string[] } // F5558-7（SD56-RV007 Lv2）：持ち主のセット中バーストのうち、指定系統のいずれかを持つものは相手の効果を受けない。プレイヤー対象の「バースト効果を発揮できない」は防がない（Q24286）。判定は shared/rules/level.ts の isBurstSetImmune
    | CantRefreshDef
    | { type: "refreshOnlyOneUncombined" } // 両陣営とも、リフレッシュステップで合体していないスピリットは1体しか回復できない（どれかはそのステップのプレイヤーが選ぶ）
    | { type: "noRefreshTrashCoreReturn"; scope: "all" | "soulCore"; side?: "opponent" | "both" } // リフレッシュステップの手順でトラッシュのコア（scope:"all"＝すべて／"soulCore"＝[ソウルコア]のみ。F61・BSC24-X05-1／F52A-2・BS52-015_B）をリザーブに戻せない（既定 side:"opponent"＝発生源の持ち主の相手だけ。同ステップ中の効果による戻しは止めない）
    | { type: "refreshTrashCoreReturnMinus"; side: "opponent" | "both"; counter: AuraCounter; maxPerSource: number } // リフレッシュステップの手順でトラッシュのコアをリザーブに戻せる個数を、counter の値（1つの発生源につき最大 maxPerSource 個）だけ減らす。発生源が複数なら合計（F3435-18・BSC35-027。Q12385・Q12386）。効果による戻しは止めない
    | { type: "opponentBraveConditionMinCost"; minCost: number } // 発生源の持ち主から見た相手のブレイヴ/ブレイヴカードの合体条件に「コストminCost以上」を足す（元の条件と両方。判定は shared/rules/constraints.ts の braveExtraMinCostFor。満たさなくなった合体は logic/braveConditionGate.ts が分離。BS21-X06）
    | { type: "opponentCantSpiritStateBrave" } // 発生源の持ち主から見た相手は、ブレイヴをスピリット状態にできない（片側のみ）。止めるのは3経路：メインステップの任意分離／場を離れるときの「残す」／ブレイヴ単体（合体先なし）の召喚
    | { type: "ownLifeDamageToTrashByKeyword"; keyword: Keyword } // 発生源の持ち主の、指定キーワードを持つスピリットのアタックで減る相手のライフのコアは、リザーブでなく相手のトラッシュに置かれる（battleResolve のライフ受けが見る）
    | { type: "ownLifeDamageToTrashByFamily"; family: FamilyFilter } // 発生源の持ち主の、指定系統を持つスピリットのアタックで減る相手のライフのコアは、リザーブでなく相手のトラッシュに置かれる（F5253-16・BS52-CP03。battleResolve のライフ受けが見る）
    | { type: "noBpCompareDestroy" } // 両陣営のスピリットはBP比べでは破壊されない（バトル自体は成立し、効果による破壊は通常どおり）
    | { type: "nexusIndestructible" } // すべてのネクサスは破壊されない（両陣営）
    | { type: "allNexusesImmuneToEffects"; against: ImmuneSource[] } // お互いのネクサスすべては、発生源の持ち主から見た相手の against 種別の効果（バースト除く）を受けない（BSC22-X04-2・Q11778・Q11779）
    | { type: "combinedBraveIndestructible" } // 発生源自身（このスピリット）に合体中のブレイヴは破壊されない（BS19-040【合体時】「このスピリットのブレイヴは破壊されない」）。ブレイヴだけを破壊する効果は不発。合体元が破壊されてもブレイヴは「残す」の確認なしで場に残る（コアの支払いは通常の残す手順と同じ）
    | LifeGuardDef
    | { type: "braveCostAs"; value: number; selfOnly?: true; unlessHostHasXU?: true; side?: "opponent"; includeSpiritState?: true } // 合体スピリット／アルティメットのコストに足すブレイヴ分を value として扱う（BS22-050 は両陣営で value:0、BS30-X08-3 は value:2）。selfOnly は発生源のブレイヴ1枚ぶんだけ（SD26-X02）。unlessHostHasXU は合体先の今のLvで有効な効果に XU を持つものがあれば適用しない（SD28-X02。Lv が変わるたびに組み直される）。side:"opponent" は相手のブレイヴのみ、includeSpiritState:true はスピリット状態のブレイヴも含む（C16B-4・CB16-044）
    | { type: "braveBpBonusZero"; side?: "opponent" } // side:"opponent" は発生源の持ち主から見た相手の合体スピリットだけ（省略時は両陣営）。両陣営の合体スピリットの「合体時BP+」（braveBpBonus）を0にする。ブレイヴ自体のLv判定は変えない＝加算値だけ無視する。主語が無いので両陣営が対象
    | { type: "ownLifeFloor"; floor: number; costSelfToTrash: true; then?: EffectAction } // 発生源の持ち主のライフが実際に0になる瞬間だけ、発生源自身を持ち主のトラッシュへ置いて floor に留める任意コスト版（下限1の無条件版は lifeGuard）。tryOwnLifeFloorByCost が life<=0 判定の直後で処理する
    | { type: "attackOncePerTurnBySymbolCount"; symbolCount: number; compare: "exact" | "atLeast"; kinds: ("spirit" | "ultimate")[] } // 両陣営とも、シンボル数が symbolCount と一致／以上（compare）の kinds のスピリット/アルティメットはターンに1回しかアタックできない（CardInstance.attackedThisTurn で判定。RuleValidator.validateAttack。F16・BS39-RV013）
    | { type: "attackOncePerTurnTotalByCost"; maxCost: number } // attackOncePerTurnByCost の合計版：コストが maxCost 以下のスピリットは、そのプレイヤーの該当スピリット全体でターンに合計1回しかアタックできない（PlayerState.minAttackCostThisTurn で判定。両陣営それぞれ。2026-10-11 ユーザー指示の解釈）
    | { type: "attackOncePerTurnTotalBySymbolCount"; minSymbols: number } // シンボル minSymbols 以上のスピリットは、そのプレイヤーの該当スピリット全体でターンに合計1回（PlayerState.maxAttackSymbolsThisTurn。両陣営それぞれ。EX13-04 Q18613）
    | { type: "attackOncePerTurnByCost"; maxCost: number } // attackOncePerTurnBySymbolCount のコスト版（両陣営。instHasCost で判定＝付与コストも見る）
    | { type: "ownNexusIndestructible"; colors?: Color[]; nameIncludes?: string; sourceColors?: Color[]; sourceTypes?: CardType[]; selfOnly?: true; alsoBounce?: true; alsoDeckReturn?: true; families?: never; includeGrandwalkers?: never; grandwalkersOnly?: never } // 発生源の持ち主のネクサスは、相手の効果によって破壊されない。colors＝そのいずれかの色のネクサスだけ守る。nameIncludes＝カード名にこの文字列を含むネクサスだけ守る（対象が分からないときは守らない側に倒す）。selfOnly＝守るのはエントリを持つインスタンス自身だけ（対象が分からないときは守らない。BS28-068）。alsoBounce＝相手の効果で手札に戻すことも防ぐ。alsoDeckReturn＝相手の効果でデッキに戻ることも防ぐ（BS42-065-1）
    | { type: "ownNexusIndestructible"; families: string[]; includeGrandwalkers: boolean; colors?: never; nameIncludes?: never; sourceColors?: never; sourceTypes?: never; selfOnly?: never; alsoBounce?: never; alsoDeckReturn?: never; grandwalkersOnly?: never } // F5558-8（SD56-RV007 Lv2：includeGrandwalkers:true）／C13A-15（CB13-008 Lv2：includeGrandwalkers:false）：指定系統のいずれかを持つ自分のネクサス（includeGrandwalkers:true なら創界神ネクサスも含む）すべては相手の効果で破壊されない
    | { type: "ownNexusIndestructible"; grandwalkersOnly: true; nameIncludes: string; colors?: never; families?: never; includeGrandwalkers?: never; sourceColors?: never; sourceTypes?: never; selfOnly?: never; alsoBounce?: never; alsoDeckReturn?: never } // F55A-2（BS55-003 Lv2）：カード名に nameIncludes を含む自分の創界神ネクサスすべては相手の効果で破壊されない
    // sourceColors / sourceTypes 指定時は、破壊しようとしている効果の発生源をさらに絞る。
    // どちらかを指定した場合は DestroyContext が要り、発生源が不明なときは守らない側に倒す（colors と同じ方針）。
    // 「相手の」を明示している効果なので、指定時は sourcePid が持ち主と異なることも求める
      // （hasGlobalConstraint の両陣営走査とは異なり、destroyNexus が破壊対象ネクサスの持ち主のフィールドのみを判定する）
    | { type: "maxSpiritsOnField"; max: number } // 両陣営とも、フィールドのスピリットが max 体以上のときは召喚できない（メインステップの通常召喚のみ）
    | { type: "levelCantAct"; levels: number[] } // currentLevel がこのリストに含まれるスピリットは、アタックもブロックもできない（両陣営）
    | { type: "costCantAct"; maxCost?: number; costs?: number[] } // コストが maxCost 以下のスピリットは、アタックもブロックもできない（両陣営。shared/rules.ts の costCantAct が参照）。costs＝maxCost の代わりに完全一致するコストのみ対象
    | { type: "filterCantAct"; side: "opponent"; filter: ResolvedTargetFilter } // 発生源の持ち主から見た相手の、filter に合うスピリット/アルティメットはアタックもブロックもできない（BS41-RV009-2。読む場所は shared/rules/constraints.ts の instCostCantAct のみ。常時効果の耐性判定 continuousEffectReaches を通す。phase/turn はエントリ直下を見る）
    | { type: "millCap"; maxCount: number; perTurn?: boolean; mutual?: true; bothSides?: true; sourceTypes?: CardType[]; total?: true; used?: number; whenAtLeast?: number } // 発生源の持ち主のデッキは、相手の効果によるミルで maxCount 枚を超えて破棄されない（whenAtLeast 指定時は1度に破棄しようとしている枚数がその数以上のときだけ働く）
      // （発生源の持ち主のみに効く。EffectModules.millCapFor が effectSources 経由で判定＝lendSelfThisTurn で貸与可。
      // perTurn 省略時は1回のミルにつき maxCount 枚まで。perTurn:true はターン累計（GameState.millCountThisTurn）
      // mutual 指定時は「相手の効果によるミルだけ」という既定を外れ、お互いのデッキを発生源の持ち主自身の効果によるミルも含めて
      // maxCount 枚（perTurn 前提）まで守る（GameState.millCountThisTurnMutual。EffectModules.mutualMillCapRemainingFor が両陣営の effectSources を見る）
      // bothSides 指定時は、mutual と違い自分の効果によるミルは含めない（相手の効果によるミルだけを見る既定判定のまま）。
      // 発生源がどちらの陣営にあっても、発生源の持ち主から見た相手と、発生源の持ち主自身のデッキの両方を同じ maxCount で守る。
      // millCapPerTurnRemaining が perTurn とあわせて両陣営の effectSources を走査する
    | ({ type: "coresProtected"; side?: "own" | "opponent" | "both"; filter?: ResolvedTargetFilter; battle?: "participants" } & CoresProtectedRule & { onlyOpponentOfSource?: never; armorChecked?: never; includeGrandwalkers?: never; excludeUltimates?: never; exceptKeywordNameContains?: never }) // side＝発生源から見てどちらのスピリットのコアか（既定 both）。battle:"participants"＝バトル中の両者だけ。判定は coreGate の coreProtectedBy
    | ({ type: "coresProtected"; side: "both"; filter: ResolvedTargetFilter; battle?: never } & Omit<CoresProtectedRule, "by" | "exceptOwnerEffects" | "leaveAtLeast" | "exceptSoulCore"> & { onlyOpponentOfSource: true; armorChecked: true; exceptSoulCore: true; includeGrandwalkers?: never; excludeUltimates?: never; exceptKeywordNameContains?: never; by?: never; exceptOwnerEffects?: never; leaveAtLeast?: never }) // 「相手は、疲労状態のスピリットすべての[ソウルコア]以外のコアを取り除けない」（BSC32-003。Q12218〜Q12223）。取り除く側が発生源の持ち主の相手のときだけ止め（メイン移動・コスト支払い・[ソウルコア]入替も）、対象がこの効果を受けない（【重装甲：緑】等）なら止めない。onlyOpponentOfSource と armorChecked は片方だけ書けない（判別共用体＋validate-cards）
    | ({ type: "coresProtected"; side: "opponent"; filter: ResolvedTargetFilter; battle?: never } & Omit<CoresProtectedRule, "by" | "exceptOwnerEffects" | "leaveAtLeast" | "exceptSoulCore"> & { armorChecked: true; exceptSoulCore: true; onlyOpponentOfSource?: never; includeNexuses?: never; includeGrandwalkers?: never; excludeUltimates?: never; exceptKeywordNameContains?: never; by?: never; exceptOwnerEffects?: never; leaveAtLeast?: never }) // 「（相手は）」と書かれていないので、どちらの操作でも取り除けない（CB12-CP03。Q23833〜Q23835）。対象がこの効果を受けないなら止めない
    | ({ type: "coresProtected"; side: "both"; includeNexuses: true; armorChecked: true; exceptSoulCore: true; battle?: never; filter?: never; onlyOpponentOfSource?: never; includeGrandwalkers?: never; excludeUltimates?: never; exceptKeywordNameContains?: never; by?: never; exceptOwnerEffects?: never; leaveAtLeast?: never } & Omit<CoresProtectedRule, "by" | "exceptOwnerEffects" | "leaveAtLeast" | "exceptSoulCore">) // 「お互い、スピリット/アルティメット/ネクサスすべての[ソウルコア]以外のコアを取り除けない」（F3435-17・BSC35-020。Q12373〜Q12376）。通常ネクサスを含む（創界神ネクサスは対象外）。対象がこの効果を受けない（【重装甲：黄】等）なら止めない
    | ({ type: "coresProtected"; side: "both"; includeGrandwalkers: true; armorChecked: true; exceptKeywordNameContains: string; battle?: never; filter?: never; onlyOpponentOfSource?: never; includeNexuses?: never; excludeUltimates?: never; by?: never; exceptOwnerEffects?: never; leaveAtLeast?: never; exceptSoulCore?: never } & Omit<CoresProtectedRule, "by" | "exceptOwnerEffects" | "leaveAtLeast" | "exceptSoulCore">) // 「お互い、効果名に『界放』を含む効果以外で、スピリット/アルティメット/創界神ネクサスのコアを移動できない」（WSB-10・BS49-082-2。Q20683〜Q20686）。通常ネクサスは対象外、創界神ネクサスは含む。対象がこの効果を受けない（【重装甲：緑】等）なら止めない
    | ({ type: "coresProtected"; side: "opponent"; includeGrandwalkers: true; excludeUltimates: true; armorChecked: true; exceptSoulCore: true; battle?: never; filter?: never; onlyOpponentOfSource?: never; includeNexuses?: never; exceptKeywordNameContains?: never; by?: never; exceptOwnerEffects?: never; leaveAtLeast?: never } & Omit<CoresProtectedRule, "by" | "exceptOwnerEffects" | "leaveAtLeast" | "exceptSoulCore">) // 「相手のスピリット/創界神ネクサスすべての[ソウルコア]以外のコアは移動できない」（F52B-7・BS52-062_B。Q23072〜Q23075）。アルティメット・通常ネクサスは対象外。対象がこの効果を受けないなら止めない
    | ({ type: "coresProtected"; side: "both"; armorChecked: true; battle?: never; filter?: never; onlyOpponentOfSource?: never; includeNexuses?: never; includeGrandwalkers?: never; excludeUltimates?: never; exceptKeywordNameContains?: never; by?: never; exceptOwnerEffects?: never; leaveAtLeast?: never; exceptSoulCore?: never } & Omit<CoresProtectedRule, "by" | "exceptOwnerEffects" | "leaveAtLeast" | "exceptSoulCore">) // 「スピリット/アルティメットすべてのコアは、取り除けない」（F5253-17・BS52-CP04。Q20741〜Q20743）。[ソウルコア]も含めコスト支払い等でも取り除けない。対象がこの効果を受けない（【重装甲：緑】等）なら止めない
    | ({ type: "coresProtected"; side: "opponent"; battle: "participants"; filter: ResolvedTargetFilter; armorChecked: true; onlyOpponentOfSource?: never; includeNexuses?: never; includeGrandwalkers?: never; excludeUltimates?: never; exceptKeywordNameContains?: never; by?: never; exceptOwnerEffects?: never; leaveAtLeast?: never; exceptSoulCore?: never } & Omit<CoresProtectedRule, "by" | "exceptOwnerEffects" | "leaveAtLeast" | "exceptSoulCore">) // 「バトルしている相手のスピリットすべてのコアは、取り除けない」（F5253-17・BS52-RV003。Q8252〜Q8254）。[ソウルコア]も含めコスト支払い等でも取り除けない。対象がこの効果を受けない（【重装甲：緑】等）なら止めない
    | { type: "opponentSpiritExhaustBecomesHeavy" } // 「自分の効果で疲労する相手のスピリットすべてを、重疲労させる」（BSC32-003。Q12224〜Q12228）。疲労の入口 exhaustSpirit で置き換え、重疲労化は発生源の効果として装甲判定する（shared/rules/exhaustGate の heavyExhaustConversionSource）。既疲労・疲労状態で残す/召喚・ブロック宣言は入口を通らない／原因が違うので置換しない
    | { type: "battlingEffectImmune" } // 現在バトルをしている両陣営のスピリットは、お互いのスピリット/マジックの効果を受けない（ネクサスの効果は通る。EffectModules.isEffectBlocked が参照）
    | { type: "coresToOpponentReserveGoToTrash"; source?: "self" | { side: "own"; type: "spirit"; family: string } | { side: "own"; cardName: string } } // 発生源の持ち主から見た相手のリザーブへ、スピリット/ブレイヴ/マジックの効果で置かれるコアはその相手のトラッシュへ振り替えられる（source 省略時は両陣営の発生源が効く＝主語なし。source 指定時はその陣営・種別・系統の効果のみ＝BS42-018-1、または cardName 一致の自分の効果のみ＝C15A-6・CB15-005）。ネクサスの効果・ルール処理は対象外。removeCores〈removal.ts〉の共通フックで判定
      // （removeCores/removeCoresToTrash/removeCoresToVoid の共通フックで判定。coreSqueezeAll/One・coreDrainAllOthers・coreToVoidOwn など
      // 直接コアを操作する一部アクションはこの経路を通らないため対象外＝簡略化）
    | { type: "trashFrozen"; opponentOnly?: true; cardTypes?: CardType[] } // トラッシュのカードは、効果を受けず自身の効果も使えない（PX19・BS35-027。発生源が場にいる間だけ。opponentOnly＝相手トラッシュのみ、cardTypes＝指定種別のみ。判定は shared/rules/constraints.ts の trashFrozen。数を数えるだけの参照は止めない）
    | { type: "noTrashRecovery" } // お互い、トラッシュからカードを手札に戻せない（recoverSpiritFromTrash / recoverMagicFromTrash / recoverAllMagicFromTrashByColorChoice の各ハンドラ冒頭で判定）
    | { type: "noOpponentTriggerByColor"; color?: Color; triggers: TriggerEvent[]; bothSides?: true } // 発生源の持ち主から見た相手の、指定色のスピリットの、指定した『〇〇時』効果は発揮されない（color 省略時は色を問わない）。bothSides 指定時は「相手」限定を外し、発生源の持ち主自身のスピリットも含めて両陣営が対象（主語の無い効果文＝CONJUNCTION.md／SEMANTICS_AUDIT.md §3.17の既存規則）
    // （noSummonTriggerByCost と違い両陣営ではなく片側だけ）。
    // ⚠️ 封じられるのは『』でカテゴライズされた効果＝`kind:"triggered"` だけで、
    // ネクサス等の常在効果による「破壊されたときフィールドに残る」（`kind:"reviveOnDestroy"`）は封じられない
    // （2026-08-16 ユーザー確認。docs/design/CONJUNCTION.md「効果ブロック（『』）の範囲」）。
    // fireTrigger の入口で判定するため、この2つが自然に分かれる
    | { type: "opponentMagicCostIncrease"; amount: number } // 発生源の持ち主の相手は、マジックの効果を使用するとき amount コスト余分に支払う。
    // opponentSummonCostIncrease のマジック版。shared/cost.ts の effectiveCost が読む
    | { type: "opponentSummonCostIncrease"; amount: number; maxCost?: number; keywordExclude?: Keyword } // 発生源の持ち主の相手は、
    // 条件を満たすスピリットカードを召喚するときコストを amount だけ余分に支払う
    // （maxCost＝カード記載コストがこれ以下のもの限定／keywordExclude＝そのキーワードを持たないもの限定）
    | ({ type: "noSummonTriggerByCost"; maxCost?: number; maxCostAsSelf?: never; side?: "opponent"; excludeUltimate?: true; excludeBrave?: true; braveOnly?: true; hasFamilyOtherThan?: string; colors?: Color[] } & (
          | { includeNexusDeploy?: true; nexusMaxCost?: never }
          | { nexusMaxCost: number; includeNexusDeploy?: never }
      )) // お互い、コストが maxCost 以下のスピリットの『このスピリットの召喚時』効果は発揮されない（召喚時トリガーの発火直前に判定して落とす）。maxCost 省略時はコストを問わずすべて。エントリの phase / turn を書けばその区間だけ有効。side:"opponent" 指定時は発生源の持ち主から見た相手のスピリット/ブレイヴだけが対象（既定は両陣営）。includeNexusDeploy＝『このネクサスの配置時』効果もコストを問わず止める（BS27-075）。nexusMaxCost＝コストが nexusMaxCost 以下のネクサスの『このネクサスの配置時』効果を止める（BS39-RV019。includeNexusDeploy とは排他）。excludeUltimate＝アルティメットの『召喚時』は止めない。excludeBrave＝ブレイヴの『召喚時』は止めない。hasFamilyOtherThan＝その系統以外の系統を1つでも持つスピリットだけを止める（併有も止まる Q24218。付与・書き換え・系統なし扱い込み。ブレイヴ・アルティメット・ネクサス配置時は止めない。maxCost とは AND。SD39-012）。colors＝いずれかの色を持つカードだけを止める（多色は1色でも該当。BS42-078。直接合体ブレイヴは合体先スピリットの耐性を見る Q22815）
    | { type: "noSummonTriggerByCost"; maxCostAsSelf: true; maxCost?: never; side?: "opponent"; excludeUltimate?: true; excludeBrave?: true; hasFamilyOtherThan?: string; colors?: Color[]; includeNexusDeploy?: never; nexusMaxCost?: never } // C13B-5（CB13-050 Lv2）：お互い、このスピリットのコスト以下のスピリットの『召喚時』効果を発揮させない
    | { type: "coreGainCap"; max: number; perEffect?: true; sourceTypes?: ("spirit" | "brave" | "nexus" | "magic" | "ultimate")[]; sourceColors?: Color[]; from: ("void" | "trash")[]; to: ("life" | "field" | "reserve")[]; side?: "opponent" | "both" } // side:"both" で発生源の持ち主にも掛かる（省略時は相手だけ）。perEffect:true＝1つの効果ごとの上限（BS47-095。ターン累計ではない）。sourceColors＝発生源の色で絞る（BS47-096）。max:0 はコアが1個も増えない（ボイド→ライフも対象。2026-10-23確認）。発生源の持ち主の相手が、sourceTypes の効果で自分の from から自分の to へ置くコアは、ターンに合計 max 個まで（coreGainCap.ts。置けたぶんだけ置く）。sourceTypes 省略時は原因を問わない（効果によらない動きも含む。エントリの phase / turn でステップを絞る。BS21-013）
    | { type: "noReductionGrantToHand"; sourceTypes: CardType[] } // お互い、sourceTypes の種別のカードの効果では、手札のカードに軽減シンボルを増やせない（付与だけ止める。印刷の軽減・軽減そのものは止めない。2026-10-23 ユーザー確認）
    | { type: "noVoidToLife" } // お互い、ボイドからライフにコアを置けない（placeCores の void→life を落とす。【聖命】も止まる）
    | { type: "noNonSoulCoreToLifeByEffect"; side: "opponent" | "both" } // F46-15（BS46-043）：指定側（"opponent"＝発生源の持ち主の相手／"both"＝お互い）は、効果でライフに[ソウルコア]以外のコアを置けない（[ソウルコア]は置ける）
    | { type: "noReturnAllTrashToDeck" } // FCB07-13（CB07-057 レッドカード）：お互い、トラッシュにあるカードすべてはデッキに戻せない（Q26276：トラッシュのカードと戻す効果の発生源の両方が耐性を持つ場合のみ戻せる）
    | { type: "suppressOpponentCantSummonOrKourin" } // FCB07-13（CB07-057 レッドカード）：相手の「召喚/《煌臨》できない」効果は発揮されない（Q26277：耐性を持つ相手発生源の効果は残る）
    | { type: "noReductionBySummonCost"; maxCost: number; side: "both" | "opponent"; cardTypes: CardType[]; familyExclude: FamilyFilter | null } // お互い（side:"opponent" で相手のみ）、familyExclude に当たらない本来のコストが maxCost 以下の cardTypes のカードを召喚/配置するとき、軽減シンボルによるコスト軽減ができない（カード静的なコスト＝軽減前の値で判定。F52B-8・BS52-064）
    | { type: "bp0DestroyedToDeckBottom"; maxCost: number } // 発生源の持ち主の相手のスピリットが、破壊直前の実効BPが0でコストが maxCost 以下のまま破壊されたとき、トラッシュに置くかわりに持ち主のデッキの下へ戻す（commitPendingDestruction が読む）。複数体の「好きな順」は選ばせず破壊順
    | { type: "ownDestroyedBunshinToHand" } // 発生源の持ち主の分身スピリットが破壊されたとき、元のカードをトラッシュではなく持ち主の手札に加える（BS33-028。2026-12-14 ユーザー確認。消滅・バウンスは対象外。commitPendingDestruction が読む）
    | {
          type: "destroyedVanishedToExcluded"
          kinds: ("spirit" | "ultimate" | "brave")[] // 消滅/破壊された個体の種別（合体ブレイヴ・スピリット状態ブレイヴは "brave"、煌臨元はホストの行き先に追随する）
          side: "both" | "own" | "opponent" // 発生源の持ち主から見て、どちらの消滅/破壊に効くか（省略で意味が変わるので必須）
          // この効果で除外したカード1枚ごとの誘発。null＝誘発なし（省略と区別するため明示する）。
          // side＝除外されたカードの持ち主が、発生源の持ち主から見てどちらか。
          // minPrintedCost＝本来のコスト（カードに書かれているコスト。合体・煌臨元は1枚ずつ見る。Q26195・Q26196）。
          // 「〜できる」の任意は action 側（moveCards の optional 等）で表す。発生源が複数あればそれぞれで発揮する（Q26197）
          onExcluded: { side: "both" | "own" | "opponent"; minPrintedCost: number; action: EffectAction } | null
      } // F47-37・F47-38（BSC32-034-1）：消滅/破壊されてトラッシュに置かれるはずの個体を、かわりにゲームから除外する。
    // 行き先の判定と除外の通知は logic/destroyedExcluded.ts の1か所。読むのは破壊・消滅の確定
    // （removal.ts commitPendingDestruction／brave.ts の合体ブレイヴだけの破壊と残さないブレイヴ）だけで、
    // バウンス・復活の振り替え・ネクサスの破壊/消滅・下のカードの破棄は対象外
    | { type: "coreFloorWhileBlockingKeyword"; keyword: Keyword; floor: number } // 発生源の持ち主の、keyword を持つスピリットをブロックしている相手のスピリット上のコアは、効果で floor 個より少なくならない（コアの動かし方を問わない。coreFloorFor が読む）
    | { type: "coreFloorOwnNamedByOpponent"; nameContains: string; floor: number } // 発生源自身と、持ち主のカード名に nameContains を含むスピリットのコアは、相手の効果では floor 個より少なくならない（actorPid が相手のときだけ床を張る。coreFloorFor が読む）
    | ({ type: "coreFloorByCost"; floor?: number; ownOnly?: true; selfOnly?: true; filter?: ResolvedTargetFilter } & (
          | { byOpponentOnly?: true; byOwnerOnly?: never }
          | { byOpponentOnly?: never; byOwnerOnly: true }
      )) // 両陣営のスピリット上のコアは、効果によってそのカードのコスト（Lv1コスト）を下回るまで取り除けない。「Lv1コスト」＝Lv1に必要なコア数（レベル表の表記。2026-08-14 ユーザー確認）。ownOnly＝発生源の持ち主のスピリットだけ。selfOnly＝発生源自身だけ（BS38-021・BS47-058）。filter＝それに合うスピリットだけ。byOpponentOnly＝相手の処理でのみ効く。byOwnerOnly＝持ち主自身の処理でのみ効く（G47-13・BS47-058・Q7617。byOpponentOnlyと同時指定不可）。removeCores/removeCoresToTrash/removeCoresToVoid の共通処理で判定し、コアの動かし方を問わず効く＝移動（moveCoresLeavingOne）と入れ替え（swapOpponentCores）も下限を割れない。入れ替えは同時の1つの動きなので、割るときは入れ替え自体を行わない（2026-08-24 ユーザー確認）
    | { type: "summonExhausted"; self?: true; opponentOnly?: true; byEffectOnly?: true; cardTypes?: CardType[]; familyExclude?: FamilyFilter; notOnlyColor?: Color; costFilter?: { max?: number; min?: number } } // お互い、条件を満たすカードを召喚するとき、疲労状態で召喚する。byEffectOnly＝効果召喚のみ（opponentOnly 併用時は自分の効果による相手召喚を除く。Q5795）。colorExclude＝指定色を含むカードを除外（多色含む）。ダイレクトブレイヴでは合体先のスピリットが疲労する（BS13_PLAN.md §1 #14）。「疲労する」であって「疲労状態になる」ではないため ownSpiritExhausted は発火せず、【装甲】等の耐性でも防げない（同 #24）。phase で「メインステップ」に絞る＝神速による召喚は対象外
    | { type: "handImmuneForPid"; includeNexus?: true } // 発生源の持ち主の手札は、相手のスピリット/ブレイヴ/マジックの効果を受けない（ネクサスの効果は防がない＝効果文に列挙が無いため意図的。EffectModules.handImmuneFor が判定し、discardOpponent 等の手札を対象に取る処理の冒頭で弾く）。includeNexus 指定時はネクサスの効果も防ぐ
    | { type: "handCardImmuneForPid"; pick: CardPick } // F46-21（BS46-090 Lv2）：発生源の持ち主の手札にある pick に合うカードは相手の効果を受けない（handImmunity.ts で1枚ごとに判定）
    | { type: "trashCardImmuneForPid"; pick: CardPick } // F1012-23（CB10-071 Lv2）：発生源の持ち主のトラッシュにある pick に合うカードは相手の効果を受けない（level.ts の isTrashCardProtected で1枚ごとに判定）
    | ({
          type: "tegamotoImmuneForPid"
          uncountableByOpponent: boolean
      } & (
          | { scope: "all" }
          | { scope: "faceDown" }
          | { scope: "faceUpPick"; pick: CardPick }
      )) // F49-3・F48-4（BS49-004・BS49-018・BS48-086）：発生源の持ち主の手元が相手の効果を受けない。scope で守る範囲を分け、uncountableByOpponent:true なら相手の効果から枚数・有無を数えられない（0枚扱い）。判定は shared/rules/tegamotoImmunity.ts に一本化
    | { type: "tegamotoLeaveToHand"; pick: CardPick; causes: ("discard" | "exclude")[]; by: "opponent" } // F49-19（BS49-049-1）：発生源の持ち主の手元にある pick に合う表向きカードが、相手の効果で causes（破棄/除外）されるとき、かわりに手札に戻す。判定と配置は server/src/logic/zones/tegamotoLeave.ts に一本化
    | { type: "suppressOpponentHandImmunity" } // 発生源の持ち主から見た相手の「手札は効果を受けない」効果すべて（handImmuneForPid と手札カード自身の耐性）を無効にする（F13。BS40-062。Q6423・Q6424）
    | { type: "noDrawOutsideDrawStep" } // お互い、ドローステップ以外でドローできない（GameState.draw の共通経路冒頭で判定。ドローステップ自身は fromDrawStep 引数で除外）
    | { type: "summonLimitByCostForOpponent"; maxCost: number; limit: number } // 発生源の持ち主から見た相手は、コストが maxCost 以下のスピリットをターンに limit 体までしか召喚できない（このターンに召喚した記録 summonsThisTurn を数えて判定（場を離れても数える。#1812）。神速召喚も対象）
    | { type: "opponentSpiritFieldCap"; max: number } // 発生源の持ち主から見た相手は、場のスピリット/アルティメットが max 体のとき、スピリット/アルティメットを召喚できない（効果・バーストによる召喚も。ブレイヴの召喚・分離・【分身】は止めない。Q17882〜Q17889）
    | { type: "summonLimitByEffectForOpponent"; limit: number; from: ("hand" | "tegamoto")[]; kinds: ("spirit" | "ultimate")[] } // summonLimitByCostForOpponent の兄弟：コストでなく効果の記述を持つ（isVanillaCard が false）カードでターンに limit 枚までしか召喚できない。from（手札/手元）と kinds（スピリット/アルティメット）は必須
    | { type: "voidCoreBlockedOutsideCoreStep" } // お互い、コアステップ以外でボイドからフィールド/リザーブにコアを置けない（ライフ・トラッシュへは対象外）。
    // ボイドから直接置く各アクションが冒頭で coreGainCap.ts の coreGainBlocked を呼ぶ（コアステップ自身の `player.reserve += 1` はガード不要）
    | { type: "noFreeSummonByEffect"; kinds: ("spirit" | "brave")[]; burst: "banned" | "allowed"; sourceTypes?: CardType[]; maxCost?: number; opponentOnly?: true } // お互い（opponentOnly:true なら発生源の持ち主から見た相手のみ＝FC2-8a・CB02-044-2）、効果による無償の召喚ができない（kinds で対象種別を指定。burst:"banned"＝バースト効果も止める（P040・PX13-04）、burst:"allowed"＝バースト効果以外を止める（BS41-069）。sourceTypes＝発生源の種別で絞る（BS42-047・057）。maxCost＝召喚するカードのコスト上限）。コストを払う召喚（軽減で0になった場合も「0を払った」）は止めない（公式 Q17764）。summonDenial が cause:"effect" かつ !paid の対象種別を弾く
    | { type: "noSummonByEffect"; spiritOnly?: true; opponentOnly?: never; cardTypes?: never } // お互い、スピリット/ブレイヴ/ネクサス/マジックの効果でスピリット/ブレイヴを召喚できない（通常の doSummon 経由は対象外。主語なし）。
    | { type: "noSummonByEffect"; opponentOnly: true; cardTypes: ("spirit" | "brave")[] } // C13B-18（CB13-XX01・Q14250〜Q14252）：相手は相手の効果/バースト効果で指定種別のカードを召喚できない（手札耐性があるカードは召喚可、セット中耐性バーストは解決時セット中でないため不可）
    // エントリの phase を書けばその区間だけ有効。summonByEffectBlocked が判定し、
    // summonFreeFromHandIndex/summonFreeFromTrashIndex/summonRevealedFree（効果による召喚の共通経路）の冒頭で弾く
    // spiritOnly指定時はスピリットの召喚だけ止め、ブレイヴの召喚は止めない（SD03-014オリンスピア競技場。効果文が「スピリットを召喚できない」でブレイヴに言及しない。BS12-072は「スピリット/ブレイヴ」と明記）
    | { type: "summonPayToll"; costIn: number[]; count: number } // 両陣営：印刷のコストが costIn のスピリットカードを召喚するとき、召喚する側のリザーブのコア count 個をボイドに置かなければ召喚できない（効果による召喚にも掛かる。トラッシュには置かない。shared/rules/summonToll.ts）
    | { type: "summonBurstDiscardToll"; side: "opponent"; from: "trash"; cardType: "spirit" } // F51-15（BS51-034）：相手がトラッシュからスピリットカードを召喚するとき、相手自身のバースト1つを破棄しなければ召喚できない（効果を受けないバーストは破棄できず召喚不可。Q8069。shared/rules/summonToll.ts）
    | { type: "attackPayToll"; count: number; attackerLevel: number; noStack?: true } // 発生源の持ち主から見た相手の、現在のLvが attackerLevel のスピリットがアタックするとき、持ち主のリザーブのコア count 個をトラッシュに置かなければアタックできない（払えるかぎり自動で払う。コスト支払いのうちリザーブからだけ払う簡略化）。noStack＝〔重複不可〕：同じカード名の発生源は何枚あっても1回分
    | { type: "attackRequiresCoreToll"; count?: number; maxCost?: number; side?: "opponent"; from?: "self"; filter?: ResolvedTargetFilter; blockIfImmune?: true; nonSoulToVoidWhen?: { ownTrashHasName: string }; noStack?: true } // 既定は両陣営とも、コストが maxCost 以下のスピリットがアタックするとき、持ち主のリザーブのコア1個を持ち主のトラッシュに置かなければアタックできない（リザーブが空ならアタック不可＝validateAttack が弾く）。払えるかぎり自動で払う（GameEngine.doAttack が宣言成立時に移す）。「断ればアタックしない」はクライアント側で表現する（public/src/main.ts の confirmExtraCost が send() 直前に確認をはさむ）。2026-09-10 ユーザー確認。side:"opponent"指定時は発生源の持ち主から見た相手のアタックだけ（SD16-004戦鎚のゴードン）。maxCost省略時はコストを問わない（SD03-014オリンスピア競技場）。filterはアタッカーの絞り込み（ResolvedTargetFilter。SD03-014の「合体していない」＝{combined:false}）。countは払う個数（省略時1）で、同じ効果が複数あれば合計する（Q22609） ／ noStack:true は同じカード名の発生源が複数あっても重複しない（WSB-12・BS49-085） ／ from:"self"＝リザーブでなくアタッカー自身のコアを払う（BS27-013。払った後にコアが0になる個体は宣言不可。既定では【装甲】で効果が届かない個体は払わない。Q4927・Q4928）。blockIfImmune:true＝効果を受けない個体はコアを置けないため宣言不可（BSC22-105・Q23613）。nonSoulToVoidWhen＝条件を満たす間、from:"self" のコアは[ソウルコア]以外をボイドに置く（CB07-016・FCB07-3）
    | { type: "blockRequiresSelfCoreToll"; count?: number; side?: "opponent"; filter?: ResolvedTargetFilter; nonSoulToVoidWhen?: { ownTrashHasName: string } } // ブロックするスピリット/アルティメット自身のコアを持ち主のトラッシュに置かなければブロックできない（attackRequiresCoreToll from:"self" のブロック版。BS27-013）。nonSoulToVoidWhen＝条件を満たす間、[ソウルコア]以外をボイドに置く（CB07-016・FCB07-3）
    | { type: "opponentKyokaSuppressed" } // 発生源の持ち主の相手のスピリット（合体中のブレイヴ含む）の【強化】は数えない（kyokaBonus が読む）
    | { type: "ownCantReturnFromTrashToHand"; exceptNameContains: string } // 持ち主自身は、名前にこれを含まないカードをトラッシュから手札に戻せない（BS51-X09）
    | { type: "opponentCantReturnFromTrashToHand" } // 発生源の持ち主から見た相手は、トラッシュからカードを手札に戻せない（noTrashRecovery〈両陣営〉の片側版）。トラッシュ→手札の経路の各ハンドラ冒頭が共通ヘルパーで一括して弾く
    | { type: "opponentCantReturnOwnTegamotoToHand" } // FW1-3（BS48-005）：発生源の持ち主から見た相手の手元にあるカード（表裏問わず）は、その相手自身の効果で手札に戻せない（handGainDenial が共通判定）
    | { type: "noBurstActivation" } // 発生源の持ち主の**相手**は、条件を問わずバーストを発動できない（セットされたまま残る。playerRule の noBurstActivation の継続版。BSC20-009-e2）
    | { type: "suppressOpponentBurstOnSummonedBySelf" } // F49-11（BS49-024-3）：発生源自身の効果で召喚したスピリットの『このスピリットの召喚時』効果で、相手のバーストを発動できない
    | { type: "noBurstEffect"; cost: { min: number; max: number }; cardType?: CardType; whileOwnBattler?: ResolvedTargetFilter } // 発生源の持ち主の**相手**は、cost の範囲のバースト効果を発揮できない（cardType 指定時はその種別のバーストカードのみ。F3435-22・BSC35-X04・Q12436。発動宣言自体は成立し、トラッシュへ行き発動後誘発も起きる。F47-20。BS47-086。Q19545-Q19547）
    | { type: "burstFaceUp"; side: "opponent" } // side のバーストは表向きで公開し続ける（side は発生源の持ち主から見た陣営。判定は GameState.burstRevealedOf。BSC30-012・Q12131〜Q12134）
    | { type: "noBurstActivationByEvent"; events: BurstEvent[]; whileOwnAttackerFamily?: FamilyFilter; destroyedMaxBp?: number; bothSides?: true } // 発生源の持ち主の**相手**は、バースト条件が events のいずれかのバーストを**発動できない**（セットされたまま残る。noBurstEffectForPid は発動が成立して解決だけ飛ぶ別物）。whileOwnAttackerFamily＝発生源の持ち主のその系統のスピリットがアタックしている間だけ。ownSpiritDestroyed は byOpponentEffectOnly の有無を区別しない（現行データのバーストは全部「相手による」。2026-10-23）。destroyedMaxBp＝破壊されたスピリットの破壊時のBPがこの値以下の出来事だけに効く（Q4623。BPが運ばれていない出来事には効かない）。bothSides＝「お互いは発動できない」の読みで、発生源の持ち主自身のバーストも同じ条件で止める（BS24-003。2026-11-23 表）
    | { type: "coreIntakeSelfOnly" } // 発生源自身には、発生源自身の効果以外ではコアを置けない（配置時を含む。coreIntake.ts の coreIntakeRefused。BS23-072）
    | { type: "keywordSummonPayRewrite"; keywords: Keyword[]; pay: Exclude<EffectPay, "free"> } // 発生源の持ち主の、keywords のキーワード召喚に書かれた「コストを支払わずに」を pay の支払いに変更できる（BSC33-052-1。召喚するカードを選ぶ前に持ち主が決め、変更すれば有償召喚として「コストを支払わずに召喚できない」制約を受けない。払えないときは変更の選択肢を出さない。判定は shared/rules/keywordSummonPayRewrite.ts、聞くのは server/src/logic/keywords/keywordSummonPayRewrite.ts）
    | { type: "onstageReturnSubstitute"; restTarget?: "self" | "subject" } // 発生源の持ち主のスピリットが【オンステージ】を発揮したとき、疲労させることで、デッキの下に戻す処理を「戻したものとして扱う」に代える（実際には戻さず残す。restTarget 省略／"self"＝発生源自身を疲労、BSC18-039-1。"subject"＝オンステージしたスピリット自身を疲労し発生源の疲労状態は問わない、BSC23-X02-2。判定は shared/rules/onstage.ts、処理は server/src/logic/keywords/onstage.ts）
    | { type: "armorShinkaReturnSubstitute" } // 発生源の持ち主が【アーマー進化】するとき、このネクサスを疲労させることで、自分のスピリットを手札に戻したものとして扱う（自分のスピリットが0体でも使える。CB05-056-e3 Q23761。判定は shared/rules/onstage.ts、処理は server/src/logic/keywords/onstage.ts）
    | { type: "burstActivationCost" } // 発生源の持ち主の**相手**は、バーストを発動するとき、そのカードのコスト（軽減込み）を発動宣言時に支払わなければ発動できない（払えなければセットしたまま。プレイヤーに掛かるのでセット中のカードの耐性は関係しない。burstActivationFee.ts。Q4617〜Q4621）
    | { type: "noBurstActivationByColor"; colors: Color[]; whileOwnAttackerKeyword?: Keyword } // 発生源の持ち主の**相手**は、colors のいずれかの色のバーストカードを発動できない（バースト条件のイベント軸は問わない。BS19-064・096）。whileOwnAttackerKeyword＝発生源の持ち主のそのキーワードを持つスピリットがアタックしている間だけ（§3.23。whileOwnAttackerFamily のキーワード版）
    | { type: "opponentMustAttackOnce" } // 発生源の持ち主の相手は、アタックできるスピリットがいるのにそのターン1回もアタックしていなければターンを終えられない（validateEndTurn。メインからの終了も同じ＝アタックステップは必ず来るので phase:"attack" の効果もメイン中から数える）。2026-10-23 ユーザー確認の読み。継続効果として levels／phase／turn を使うため playerRule（timedEffect 専用）でなくここに置いた
    | { type: "cantAttackIfFewOwnSpirits"; atMost: number }
    | { type: "noExhaustByEffect" } // 両陣営のスピリットすべては、お互いの効果で疲労しない（アタック・ブロック宣言やコストの疲労は通常どおり。exhaustDenial が止める。BS19-099）
    | { type: "noBattlerSwap" } // 両陣営とも、バトル中のスピリットの入れ替え（swapBattler）はできない（BS19-099「入れ替わらない」）
    | { type: "noCoreZeroOutsideEffect" } // 両陣営とも、効果以外の手段（コア移動・コスト・【転召】の支払い）でスピリットのコアを0個にできない（coreRemovalAllowed が止める。効果によるコア除去は通常どおり。BS19-103）
    | { type: "handGainOnlyInDrawStep" } // 両陣営とも、ドローステップ以外では手札を増やせない（ドロー・バウンス・トラッシュ回収など、手札が増える経路すべて。handGainDenial と draw の共通経路が止める。BS19-103）
    | { type: "magicOnlyOwnFieldSymbolColors" } // 両陣営とも、それぞれの自分のフィールドにあるシンボルと同じ色のマジックカードしか使用できない（magicColorBanned が判定。BS19-112）
    | { type: "attackEffectsToll" } // 発生源の持ち主から見た相手のスピリットがアタックしたとき、そのアタックの間『このスピリットのアタック/バトル時』効果すべてを発揮するには、アタックした側が自分のリザーブのコア1個を自分のトラッシュに置く（置かななければ発揮しない。リザーブが空なら置けず発揮されない。BS20-072 Lv2）
    | { type: "battleLockWhileBattling"; lock: "burst" | "magic" | "flash" | "allFlash" | "handCards" | "handAndTegamoto" | "accel" | "magicOrAccel"; role: "attacker" | "blocker" | "either"; colors?: Color[]; notOnlyColor?: Color; bothSides?: true; fromHandOnly?: true; ownBattler?: ResolvedTargetFilter; uTriggerHitting?: ResolvedTargetFilter } // 発生源（合体中のブレイヴはホスト）が現在のバトルの role である間、発生源の持ち主の**相手**は lock を封じられる（burst＝発動できない／magic＝使用できない／flash＝フラッシュで手札のカードを使えない／allFlash＝フラッシュ効果を使えない（プレイヤー対象なので手札の耐性で防げない。CB15-X03 Q14537〜Q14539。読み手は flashUseDenial）／handCards＝手札のカードを使用できない／handAndTegamoto＝手札/手元のカードを使用できない（F3435-23・BSC35-XA03・Q12441）／accel＝【アクセル】を使用できない／magicOrAccel＝マジックカード/【アクセル】を使用できない。Q20600〜Q20603）。期間の書かれていない『アタック時／ブロック時／バトル時』の「〜できない」はこれ（誘発ではない）。colors は lock:"burst" 限定でその色のバーストカードだけ。ownBattler＝発生源自身でなく、持ち主のバトル当事者（role の側）が絞り込みに合うとき（SD28-003「系統：殻人を持つ自分のアルティメットがバトルしている間」）。読み手は burstActivationForbidden・timedMagicLocked・timedFlashLocked・handCardBanned・tegamotoCardsBanned・handAccelUseDenial（battleLockedByConstraint） uTriggerHitting＝このバトルでヒットしている持ち主のアルティメット（絞り込みに合うもの）がいる間だけ効く（role・ownBattler は見ない。BS26-X05 は role:"either" で書く）
    | { type: "handAccelOncePerTurnAll" } // お互い、ターンに1回しか手札の【アクセル】を使用できない（F15。BS40-064 Lv2。読み手は shared/rules/accelUse.ts）
    | { type: "burstOnlyOwnFieldSymbolColors" } // 発生源の持ち主の相手は、その相手自身のフィールドにあるシンボルと同じ色のバーストカードしか発動できない（発動できないバーストはセットされたまま残る。burstActivationForbidden が判定。BS20-X06）
    | { type: "burstMagicBanByOwnNexusCost" } // 発生源の持ち主の相手は、持ち主のフィールドのネクサスの今のコスト（instAllCosts）のどれかと印刷コストが同じバーストを発動できず、同じコストのマジックカードを使用できない（BS32-052-2。burstActivationForbidden と magicColorBanned が共通の集合計算で判定）
    | { type: "summonConditionExcludeSpiritCost"; maxCost: number } // Q22604：アルティメットの召喚条件を数えるとき、コスト maxCost 以下のスピリットは数に入れない
    | { type: "noDefeatAtZeroLife"; onlySymbolColor?: Color } // 発生源の持ち主は、ライフが0になっても敗北しない（BS32-XX02-1。onlySymbolColor 指定時は自分のフィールドのシンボルがその色だけの間。Q5484〜Q5488・Q12487）
    | { type: "opponentActivationUseCost"; on: ("burst" | "magic")[]; amount: number } // 発生源の持ち主の相手は、on に含まれる種別（バースト発動／マジックカード使用）の宣言時に amount コスト余分に支払わなければ発動・使用できない（BS34-052-2。Q5709〜Q5712）
    | { type: "opponentLifeDamageToVoid"; dest: "void" | "trash"; whileAttacking: boolean } // 発生源の持ち主から見た相手のライフが減るとき、リザーブではなく dest（"void"＝redirectedVoid／"trash"＝相手のトラッシュ）に置かれる（BS35-073-2・SD42-011-2。whileAttacking=true は発生源がアタック中のみ。アタック・効果の両方。Q22727・Q22728）
    | { type: "changeSwapBraveCostZero" } // 【合体中】自分の【チェンジ】で入れ替えるときのコスト判定だけ、このブレイヴのコストを0として扱う（SD42-012-2。通常の場のコストは変えない）
    | { type: "redirectToHandOnOpponentLeaveTrigger" } // 『相手によるこのスピリットの消滅/破壊時』効果（『相手による消滅時』『相手による破壊時』含む）を発揮した自分のスピリットすべては、自分のトラッシュではなく手札に戻す（バウンス耐性貫通・破壊後バースト不発。SD34-011 Lv2。Q24202〜Q24204）
    | { type: "noBurstMagicThenPay" } // お互い、マジックのバースト効果でメイン/フラッシュ効果を発揮できない（thenPay・burstMagicFreeEffect の両方を止める。バースト効果本体や通常のマジック使用は止めない。BS39-018）
    | { type: "effectUltimateSummonToll"; maxCost: number } // N7：お互い、効果でアルティメットカードを召喚するとき、コスト maxCost 以下の持ち主のアルティメット1体をデッキの下に戻さなければ召喚できない（BS39-045 持国天将シュトラ）
    | {
          type: "destroyedByOwnEffectSuppressed"
          by: "effect" | "effectOrBattle" | "battle"
          source: "any" | "self" | { kinds: ("spirit" | "ultimate" | "grandwalker")[]; family?: FamilyFilter; nameContains?: string | string[] }
          targetKinds: ("spirit" | "ultimate" | "nexus")[]
          onlyOpponentDestroyed?: true // バトルで相手の対象だけを破壊したとき（相打ちは除く。G46-11・BS46-081）
          includeVanish?: true // 相手の効果による消滅でも対象自身の効果を抑止する（WS-6・BS48-075。Q20670）
          includeReturn?: true // 手札/デッキ/手元戻し・除外を含む「フィールドを離れる」全般でも対象自身の効果を抑止する（F55A-17・BS55-027(B)）
      } // S6：発生源の持ち主の効果（by:"effectOrBattle" ならバトルも含む、by:"battle" ならバトルのみ）で破壊（includeVanish:true なら消滅も含む、includeReturn:true ならバウンス等離脱も含む）した相手の targetKinds の効果は発揮されない（BS41-072・CB02-X08・BS46-008・BS46-011・BS46-081・BS48-075・BS55-027(B)）
    | { type: "ownFlashFirst" } // 発生源の持ち主のアタックステップ中、フラッシュタイミングは発生源の持ち主（アタック側）から先に行う（BS41-X05-2。Q6635。phase:"attack"・turn:"own" で区間を絞る）
    | { type: "imajinSymbolsZero" } // お互い、異魔神ブレイヴのシンボルは0になる（BS41-081-1。isImajinBrave で判定。スピリット状態・合体中とも。合体中の異魔神は合体先スピリットが1体でもこの効果を受けないなら0にならない：Q22809・Q22810・Q22811）
    | { type: "cantSummonPick"; side: "both" | "opponent"; pick: CardPick; fromHandOnly?: true; alsoBanKourin?: true } // side:"both"＝お互い、side:"opponent"＝相手は pick に合うカードを召喚できない（効果による召喚も含む。BS41-081-1。fromHandOnly:true＝手札からのみ、alsoBanKourin:true＝《煌臨》も禁止 BS45-007。判定は shared/rules/summonGate.ts の summonDenial と shared/rules/kourin.ts の kourinCheckCard）
    | { type: "combineBan"; scope: { brave: CardPick } | { host: "opponentSpirits" } } // 合体禁止（BS42-004-1 系統「異魔神」ブレイヴ／SD41-RVX01-1 相手スピリットすべて。新規合体はホストとブレイヴ両方が耐性を持つときだけ無視 Q6687・Q6688、既存合体はホストに耐性が無ければ分離 Q6685。判定は shared/rules/combineBan.ts）
    | { type: "lifeToll"; gate: "summonEffect"; side: "both" | "opponent"; count: number; pick?: CardPick; noBurst: boolean } // お互い/相手が召喚時/配置時効果の発揮の直前に、通常ライフのコア count 個をボイドに置かなければ発揮できない（BS42-003・BS42-009。side・noBurst 必須。Q6681・Q6682）
    | { type: "lifeToll"; gate: "summon"; side: "both" | "opponent"; count: number; pick?: CardPick; dest: "void" | "trash"; burstBlock: "none" | "noActivation" | "noEffect"; targetScope: "card" | "player"; excludeBurst?: true; perCard: boolean } // お互い/相手が召喚の直前に、ライフのコア count 個を dest（"void"＝ボイド・通常コアのみ／"trash"＝トラッシュ・[ソウルコア]可）に置かなければ召喚できない（SD40-001・BS48-085・BS53-002。F53A-2：side・dest・burstBlock・targetScope・perCard 必須。burstBlock:"noActivation"＝発動不可／"noEffect"＝発動可・効果発揮不可 Q8294。targetScope:"card"＝カード対象で手札耐性免除 Q16882／"player"＝プレイヤー対象で手札耐性貫通 Q8290。excludeBurst:true＝バースト効果以外。perCard:false＝同時召喚は1回だけ Q22965・Q8292）
    | { type: "opponentCantUseHandCards"; pick?: never } // F31-12：発生源の持ち主の相手は手札のカードを使用できない。区間・条件はエントリの phase／turn／condition で書き、判定は handCardBanned（battleLockWhileBattling lock:"handCards" と同じ共通入口。BSC31-CP04-4）
    | { type: "opponentCantUseHandCards"; pick: CardPick } // C13B-7（CB13-059）：pick に一致する相手の手札カードだけ使用不可にする
    | { type: "attackRequiresHandDiscard"; count: number; maxCost: number; side: "opponent" } // F31-9：発生源の持ち主から見た相手の、今のコストが maxCost 以下のスピリットがアタックするとき（アタックするかわりの起動能力を含む）、相手は手札 count 枚を破棄しなければ宣言できない。個数・上限・陣営は必須。判定は attackHandDiscardRequirement（BSC31-052-1。Q23654・Q26951）
    | { type: "ignoreYamiOugiCondition" } // F44-18：発生源の持ち主のスピリットすべての【闇奥義・地獄/天獄】は、条件（ownCardsOnlyColor）を無視して発揮する（タイミングは通常どおり。BS44-053 Lv3・Q7232・Q7233）
    | { type: "cantEndAttackStepByEffect"; side: "opponent" | "both" } // S4：効果でアタックステップを終了できない（side:"opponent"＝発生源の持ち主の相手／"both"＝お互い。条件はエントリの condition に書く。実行点 forceEndTurnIfFlagged・endAttackStep・endAttackStepAfterBattle の1関数 attackStepEndBlockedByEffect で止める。Q7506）
    | { type: "cantEndBattleByEffect"; side: "opponent" | "both" } // C13A-9（CB13-032 Lv2-3）：効果でバトルを終了できない（side:"opponent"＝発生源の持ち主の相手／"both"＝お互い。条件はエントリの condition に書く。判定は battleEndBlockedByEffect）
    | { type: "opponentFreeSpiritSummonImmediateDiscard"; count: number; burst: "excluded" }
    | { type: "opponentFreeSpiritSummonReturnDeckBottom"; count: 1; burst: "excluded" }
    | { type: "opponentFreeSummonedCores"; cardTypes: ("spirit" | "brave")[]; burst: "excluded"; cores: number; to: "life" | "self" } // 相手がバースト効果以外でコストを支払わずに cardTypes を召喚したとき、1体につきボイドから cores 個を自分のライフ／このネクサスに置く（通常の派生。SD44-008・SD44-CP02） // BS44-079 Lv1-2：相手がバースト効果以外でコストを支払わずにスピリットを召喚したとき、そのスピリット1体をただちにデッキの下に戻す（同時召喚は持ち主が1体選ぶ。Q22846） // F44-20：相手がバースト効果以外でコストを支払わずにスピリットを召喚したとき、召喚時効果より先に相手の手札 count 枚を内容を見ないでただちに破棄する（BS44-060 Lv1-2・Q7244。discardHand の random:true 共通処理を通す）
    | { type: "opponentHandLimit"; max: number } // F44-11：相手の手札は max+1 枚以上にならず、すでに max+1 枚以上のとき max 枚になるように相手が破棄する（BS44-030 Lv2-3・Q7192〜Q7196。手札増加は shared/rules/handGate.ts で1か所に止め、超過破棄は ruleProcessing.ts で手札耐性を尊重して行う）
    | { type: "noDrawByEffectSource"; colors: Color[]; sourceTypes: CardType[] } // F45-9（BS45-024）：発生源の色が colors のいずれかを含み、種別が sourceTypes に含まれる効果（バースト・創界神ネクサス含む）で、お互いドローできない（Q7332〜Q7334）
    | { type: "bpMinusSingleToAll" } // F45-22（BS45-RV004）：発生源の持ち主が相手のスピリット/アルティメット1体を対象とした「BP-効果」を発揮するとき、その対象をすべてにする
    | {
          type: "kourinRestrict"
          allowedOnto: ("spirit" | "nexus")[] // 重ねられる対象の種類（BS45-058: ["spirit", "nexus"]、BS45-090: ["spirit"]）。ここに無い種類（アルティメット・魂状態等）は色が一致しても《煌臨》できない（Q22878・Q22879）
          ignoreBraveCost: boolean // 合体スピリットのブレイヴのコストを無視する（BS45-058: true、BS45-090: false。スピリット状態のブレイヴ自身のコストは無視しない：Q7386）
          forbidMainStep: boolean // メインステップで《煌臨》できない（BS45-090: true、BS45-058: false）
      } // G45-14（BS45-058 Lv2・BS45-090 Lv1-2）：お互い、色が完全一致する allowedOnto にしか《煌臨》できない（手札/手元と煌臨元の双方が耐性を持つ場合のみ通過：Q7387・Q22875）
    | { type: "nexusSymbolsZero"; side: "opponent" | "both"; target: ("nexus" | "grandwalker")[]; grandwalkerOnlyColor: Color[]; filter?: never } // side は発生源から見た対象の陣営（opponent＝相手だけ、both＝お互い両陣営。F5253-8）。grandwalkerOnlyColor：その色1色だけの創界神ネクサスに絞る（084-3 の赤1色/白1色。2色以上は0にならない）。filter とは同時に書けない（下の枝）。G46-1。発生源が場を離れたら即座に戻る
    | { type: "nexusSymbolsZero"; side: "opponent" | "both"; target: ("nexus" | "grandwalker")[]; grandwalkerOnlyColor?: never; filter: ResolvedTargetFilter } // F5558-20（SD58-013-1）：side の陣営の、filter に合うネクサス／創界神ネクサスすべてのシンボルは0になる（区間はエントリの phase／turn）
    | { type: "nexusSymbolsZero"; side: "opponent" | "both"; target: ("nexus" | "grandwalker")[]; grandwalkerOnlyColor?: never; filter?: never } // 絞り込みなし。G46-1（BS46-005 Lv3: ["grandwalker"]、BS46-056 Lv2-3: ["nexus", "grandwalker"]）
    | { type: "opponentOracleOncePerTurn" } // BS51-049-e2（G51-9・Q8086）：発生源の持ち主から見た相手の創界神ネクサスそれぞれは、ターンに1回しか《神託》できない（《神託》の記録は制約の有無によらず付ける。grandwalker/oracle.ts）
    | { type: "effectSummonSurcharge"; sourceColors: Color[]; cardTypes: ("spirit" | "brave" | "ultimate")[]; amount: number } // G46-3（BS46-020 Lv1-2）：お互い、sourceColors のいずれかの色を含む効果で cardTypes を召喚するとき、amount コスト余分に支払わなければ召喚できない（phase/turn はエントリ直下）。発生源の色は召喚の引数で渡す
    | { type: "spiritSummonSourceOnly"; allowed: ("burst" | "accel" | "grandwalker")[] } // G46-9（BS46-044 Lv2）：お互い、allowed に含まれる発生源の効果以外でスピリットカードを召喚できない（ブレイヴ・アルティメット・《煌臨》は止めない。phase/turn はエントリ直下）
    | { type: "grandwalkerCoreFloorByOpponent"; pick: GrandwalkerPick; floor: number } // G47-3（BS47-029 Lv2 floor:4「3個以下にならない」／BS47-082 Lv5 floor:5「4個以下にならない」）／W49-13（BS49-087 Lv1-2 floor:3「2個以下にならない」）：pick に合う創界神ネクサスは、発生源の持ち主から見た相手の効果でコアが floor 個より少なくならない。grandwalkerTakeableCores の1か所だけで読む
    | { type: "noCoresToGrandwalker" } // G47-12（BS47-055 Lv1-2）：お互い、創界神ネクサスにコアを置けない（《神託》・効果ともに不可。phase/turn/condition はエントリ直下で指定）
    | { type: "grandwalkerCoreGainCap"; side: "both" | "opponent"; max: number } // F5054-22（SD54-015-1）：ターンごとに、それぞれの創界神ネクサスにコア max 個までしか増やせない（プレイヤー対象の制約なのでマジック効果耐性を持つ創界神にも掛かる。Q26657・Q26658）
    | { type: "noKourin"; side: "both" | "opponent" } // FC5-6（CB05-055 Lv1-2 ダークタワー）：お互い（または相手）は《煌臨》（《神煌臨》含む：BSC33 Q12310）できない。手札側と《煌臨》対象の両方がこの効果を受けない場合のみ通過（Q23751）。判定は shared/rules/kourin.ts の canKourinOnto 1か所
    | { type: "opponentNoSoulCoreToTrash"; whileOwnBattler: ResolvedTargetFilter } // 発生源の持ち主の**相手**は[ソウルコア]を相手自身のトラッシュに置けない（BS49-073・BS51-075）。whileOwnBattler に合う持ち主のアタッカーがアタックしている間だけ（excludeSelf は発生源自身を外す）。phase/turn はエントリ直下。判定は shared/rules/constraints.ts の soulCoreToTrashBlocked 1か所で、支払い・《煌臨》・効果移動の各経路がそれを読む。維持コアとして置く・リザーブ／ライフ／個体へ移すのは止めない
    | { type: "takeOpponentExtraTurn" } // S13（BS48-067 Lv4 聖刻妃クイン・セシャト）：相手が追加のターンを行う効果を発揮するとき、その効果に書かれた「自分のターン」を「相手のターン」に変更する（extraTurnAfterThis が積む時点で1回だけ見る。skipMainStep は引き継ぐ。Q19559・Q19560）
    | { type: "noExtraTurnByOpponentEffect"; sources: ("spirit" | "grandwalker")[] } // BS51-080 の【神域】：持ち主の相手は、その発生源の種類（スピリット・創界神ネクサス）の効果で追加のターンを行えない。追加のステップは止めない
    | { type: "noExtraTurnOrStep"; side: "opponent" } // F49-22（BS49-093）：相手は追加でターン/ステップを行えない（プレイヤー対象のため耐性持ちや創界神の効果も止める。Q25651）
    | { type: "destroyedBySelfToDeckBottom"; whileBattling: boolean; targetKinds: ("spirit" | "ultimate")[] } // F5054-10（SD52-012 キラ・ヤマト）：発生源（合体中は合体先）が破壊した相手の targetKinds の行き先を、破壊時/離れる効果の解決後にトラッシュのかわりにデッキの下へ変える（対象を取らないため耐性貫通・破壊後バースト不発。Q21655〜Q21657）
    | { type: "opponentCantUseTegamotoCards" } // W49-9（BS49-033-2）：発生源の持ち主から見た相手は手元のカードを使えない（使用・効果発揮の両方。Q7426。裏向きの手元バースト発動は使用ではないので止めない Q7787）。区間・条件はエントリの phase／turn／condition で書き、判定は shared/rules/tegamotoBan.ts の tegamotoEffectsBanned 1か所
    | { type: "skipPostBlockFlash"; excludeDesignatedBlock: boolean } // WS-14（SD49-005-3）：ブロックされたとき、お互いブロック後のフラッシュタイミングを行えない（バースト発動は可。excludeDesignatedBlock:true なら指定アタック・ブロッカー指定等の指定する効果によるブロックを除く。Q19790〜Q19795）
    | { type: "noFlashTiming" } // C15A-17（CB15-042(B)）：お互い、フラッシュタイミングを行えない（ブロック前・後とも。区間はエントリ直下の phase / turn。耐性持ちも不可：Q14467）
    | { type: "allowCoAttack"; family: string; maxSymbols: number } // BS49-X08 創界神アレス【神域】：自分のアタックステップに、指定系統かつシンボル maxSymbols 個以下の自分のスピリット2体で同時にアタックできる（Q22997〜Q23013）
    | { type: "coAttackCountOverride"; grandwalkerName: string; max: number } // BS50-X03 Lv2：指定名の自分の創界神ネクサスの Lv2【神域】（allowCoAttack）が有効な間、同時アタックできる体数を max 体までに増やす（Q7995）
    | { type: "openedReturnToDeckToTrash"; sourceFamily: FamilyFilter } // F51-31（BS51-X06 Lv2）：発生源の持ち主の、sourceFamily の系統を持つスピリットの効果で相手のデッキからオープンされてデッキに戻るカードを、デッキに戻さずトラッシュに置く（Q8152。デッキ破棄の耐性は見ない）。判定は logic/openedReturnToTrash.ts
    | { type: "kaihouCoreAsPlaced"; keywords: ("tenshokaihou" | "tenkaihou")[] } // F5253-9（BS52-036 Lv2）：発生源の持ち主の指定界放キーワードが発揮するとき、指定されたコアを自分のスピリットに置いたものとして発揮できる（コアは1つも動かさない。創界神ネクサスが無くても可。Q8218）。読み口は shared/rules/kaihou.ts
    | { type: "suppressOpponentDrawHandTriggers"; onlyColor: Color; color?: never; sourceType: "spirit" } // F5253-11（BS52-052 Lv2）：発生源の持ち主の onlyColor 1色の sourceType の効果でドローしたとき、相手は「ドローしたとき/手札が増えたとき」効果を発揮できない（バースト条件は止めない Q8233・プレイヤー対象のため耐性では防げない Q8234）
    | { type: "suppressOpponentDrawHandTriggers"; color: Color; onlyColor?: never; sourceType: "spirit" } // F54A-11（BS54-066 Lv1-2）：発生源の持ち主の color を持つ（多色を含む）sourceType の効果でドローしたとき、相手は「ドローしたとき/手札が増えたとき」効果を発揮できない（Q23180・Q23181）
    | { type: "cantRebirthNexus"; filter: ResolvedTargetFilter } // F55A-11（BS55-014 Lv1-2）：お互いの filter に合う転醒前ネクサスすべては裏返せない（《転醒》・効果による裏返しの両方。判定は shared/rules/rebirthBan.ts の isNexusFlipBlocked）
    | { type: "grandwalkerDomainDisabled"; pick: GrandwalkerPick } // F55A-10（BS55-012(B)）：お互いの pick に合う創界神ネクサスすべての【神域】は発揮されない（【神技】【転神】《神託》は止めない。判定は shared/rules/grandwalker.ts の grandwalkerDomainBlockedFor）
    | { type: "grandwalkerSkillExtraCost"; pick: GrandwalkerPick; count: number; from: ("field" | "reserve")[]; to: "trash" } // F55A-12（BS55-014 Lv1-2）：お互いの pick に合う創界神ネクサスの【神技】を発揮するとき、その持ち主の from のコア count 個を to に置かなければ発揮できない（【転神】は対象外。判定は shared/rules/grandwalker.ts、支払いは grandwalker/skill.ts）
    | { type: "opponentSpiritCoreFloorByOpponent"; floor: number } // F55A-18（BS55-028 Lv1-3）：発生源の持ち主から見た相手のスピリットすべてのコアは、相手自身による操作（効果・コスト支払い・コア移動すべて）で floor 個より少なくならない（shared/rules/coreGate.ts と server/src/logic/coreRemoval.ts の coreFloorFor）
    | { type: "treatCountAs"; side: "own"; value: number } // TENSEI_LATTER.md §4（BS54-TX01_B）：自分のカウントを value として扱う（固定値扱い中はカウントの増減もできない：Q1336・Q1337・Q8549・Q8550・Q23189・Q23190）
    | { type: "noSetBurstLeave"; side: "both"; prevent: ("discard" | "hand" | "deck")[] } // F55C-15（BS55-XX02・Q8757・Q8758）：お互いのセット中のバーストは prevent（破棄／手札／デッキ）へ離れない（発動して発揮中のバーストは対象外。判定は shared/rules/burstStop.ts）
    | { type: "noBurstStopEffects"; side: "both" } // F55C-16（BS55-XX03・Q8759〜Q8762）：お互い、「バーストは発動できない/バースト効果を発揮できない」効果は使えない（プレイヤー対象のため耐性貫通・既に適用済みの時限効果は消さない・複合効果はバーストを止める部分だけ止める。判定は shared/rules/burstStop.ts）
    | { type: "blockExhaustOwnSpirit"; count: number; attackerFilter: ResolvedTargetFilter } // C15B-5（CB15-049・Q14491〜Q14494）：attackerFilter に合う自分のスピリットがアタックしたとき、相手はブロックするスピリット以外の疲労可能な自分のスピリット count 体を同時に疲労させなければブロックできない（プレイヤー対象のため超装甲貫通、「ブロックされない」効果ではない）
    | { type: "blockDestroyOwnSpirit"; count: number } // C15A-15（CB15-028・Q14429〜Q14432）：発生源の持ち主のアタックに対し、相手はブロッカー以外の相手のスピリット count 体を破壊しなければブロックできない（区間はエントリ直下の phase / turn。shared/block.ts の blockDestroyTolls に統合）
    | { type: "allSpiritCoreFloor"; side: "both" | "own" | "opponent"; floor: number } // C16B-1（CB16-041 Lv2）：指定側のスピリットすべてのコアは、効果・コスト支払い・コア移動すべてで floor 個より少なくならない（shared/rules/coreGate.ts と server/src/logic/coreRemoval.ts の coreFloorFor）
    | { type: "opponentCantPayCostByEffect"; sourceTypes: ("spirit" | "nexus")[] } // C16B-7（CB16-047 Lv1）：相手プレイヤーは指定種別の効果でコストを支払うことができない（プレイヤー対象のため耐性貫通・Q14643〜Q14651・Q29457）
    | { type: "opponentHandCardUseExtraCost"; amount: number } // C16B-8（CB16-048 Lv2）：相手は手札のカードを使用するとき（召喚・配置・マジック・《煌臨》・【アクセル】・【チェンジ】）amount コスト余分に支払わなければ使用できない（手札耐性で防げる・Q14654・Q14655）
