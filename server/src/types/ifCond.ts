// if アクションの条件。effectAction.ts から移した。

import type { BurstDestroyedCond, CardType, Color, EffectCounter, GrandwalkerPick, Keyword, SymbolMark, TargetFilter } from "../type"
import type { CardPick } from "./cardPick"
import type { SummonedFrom } from "./cardInstance"
import type { SoulCoreZoneCond } from "./soulCoreCond"


// last＝GameState.lastMoved に pick を満たすカードが1枚以上
// event＝誘発のきっかけ（destroyedColor＝このバースト発動時に破壊されたスピリットの色。targetBpAtLeast＝きっかけの個体の実効BP）
// ownAllHaveTeam＝0体では不成立の簡略化（1体以上必要）
// ownTeamAtLeast／ownFamilyNameKindsAtLeast＝チーム体数／系統の名前種類数（F14）
// ownKeishoExcludedTeamAtLeast＝直近の《継召》で除外したカードのうち指定チーム所属がcount枚以上
// magicUsedVia＝いま解決中のマジックの使用経路が一致（ctx.usedVia を優先し、無ければ state.magicUsedVia）
// firstBlockOfTurn＝state.blocksThisTurn === 1。『ブロック時』の誘発中に限り「このターンの最初のブロック」（Q4528）
// firstBattleOfTurn＝state.attacksThisTurn === 1（アタック回数は誘発より前に加算）
// selfNameIs＝発生源（合体中のブレイヴの誘発ならホストの合体スピリット）のカード名が一致（nameIs と同じ判定）。
// selfSummonedBy＝CardInstance.summonedBy が一致。「かわりに」は if/else で書く
// self＝発生源（selfNameIs と同じく、合体中のブレイヴの誘発ならホストの合体スピリット）が filter に合う（「このスピリットが系統：〜を持つとき」）
// ownAllSpiritsHaveFamily.costIn＝すべてが、そのコストのどれかでもあること
// ownMagicUsedThisTurn＝このターンに自分が pick に合うマジックカードを使用していた
// ownLifeNotLostThisTurn／opponentLifeNotLostThisTurn＝このターンに自分／相手のライフが減っていない（state.lifeLostThisTurn）
// lastBuffed＝直前に BP を上げた個体（state.lastBpBuffTargetId）がいまもフィールドにいて filter に合う
// lastTargetMatches＝直前の対象（recordTargets）のどれかが場にいて filter に合う（BSC19-049-5）
// lastPlacedOnSelf＝直前の placeCores（spread 含む）でこのスピリット自身に1個以上コアを置いた（BS35-X01-1）
// lastEmptied＝直前の removeCores の解決でスピリットのコアが0個になった（lastEmptiedSpirits が1以上）
// lastMovedSoulCoreToTrash＝直前の removeCores の解決で[ソウルコア]をトラッシュに置いた（BSC25-020）
// ownImajinHasTwoSpirits＝自分のフィールドに、系統：「異魔神」を持つブレイヴ1つに自分のスピリット2体が合体しているものがある（F10・BS36-075）
// lastTargetsShareBrave＝直前の placeCores などでコアを置いたスピリット2体が同じブレイヴと合体している（BSC25 F8・BSC25-022）
export type IfCond =
    | { ownSpiritsCoverNames: { names: string[]; filter: TargetFilter } } // AuraCondition の同名軸と同じ判定（CB15-X02）
    | { burstActivatedFromHand: true }
    | { ownImajinHasTwoSpirits: true }
    | { lastTargetsShareBrave: true }
    | { lastMovedSoulCoreToTrash: true }
    | { lastAllTargetedDiscarded: true } // F49-23（BS49-064 Q7828〜Q7830）：直前の全破棄（handAndTegamoto count:"all"）で対象になったカード（1枚以上）をすべて破棄できた
    | { revealedAddedToHand: "any" | "thisEffect" } // 直前の revealOpen でオープンしたカードが手札に加わった。"any"＝openedBy 経由の回収も含む（BS47【星読】Q7548）。"thisEffect"＝この効果自身の moveCards／残りの手札行きで加えたときだけ（オープンされたカード自身の効果・場の継続効果の追加回収では真にならない。B35-1・BSC35-001 Q12355）。発生源の区別は値で必須にし、書き忘れ・true のままでは型と validate:types が落ちる
    | { braveBothSlots: TargetFilter }
    | { burstDestroyed: BurstDestroyedCond }
    | { allOf: IfCond[] }
    | { anyOf: IfCond[] }
    | { last: CardPick }
    | { lastAll: CardPick }
    | { lastMatchesEach: CardPick[] } // F49-24（BS49-067 Q7835）：直前の移動（lastMoved）に、各 CardPick に重複なく1枚ずつ対応させられるカードが含まれる（両方の条件を満たすカードは片方として数える）
    | { ownFieldDistinctColors: { kinds: ("spirit" | "nexus")[]; colors: Color[] } } // F5558-12（SD57-RV004 Q26673・Q26674）：自分のフィールドの kinds に該当する個体（ネクサスは創界神ネクサスを含む）を、colors の各色に重複なく1体/1つずつ割り当てられる（1体を2色分には数えない）
    | { lastCombined: true }
    | { lastEmptied: true }
    | { lastPlacedOnSelf: true }
    | { opponentAttackStepNow: true }
    | { opponentMainStepNow: true }
    | { count: EffectCounter; atLeast?: number; atMost?: number }
    | { event: { destroyedColor: Color } | { targetBpAtLeast: number } }
    | { ownCardsOnlyColor: { zones: ("field" | "tegamoto" | "trash")[]; color: Color; atLeast: number }; keyword?: "yamiOugiJigoku" | "yamiOugiTengoku" } // 【闇奥義・地獄/天獄】の枝条件（BS47-X05-2）。keyword は効果エントリの keyword で、BS44-053 の条件無視が効く範囲をこの枝だけに限る
    | { ownAllHaveTeam: string }
    | { ownAllHaveFamily: string } // スピリット/ネクサスすべて（アルティメットは見ない）
    | { ownAllHaveKeyword: Keyword[] } // 自分のスピリットすべてが指定キーワードのいずれかを持つ（0体は不成立。CB16-X06-e2）
    | { ownAllBattlersHaveFamily: string } // スピリット/アルティメットすべて（ネクサスは見ない）
    | { ownFieldSymbolsOnly: SymbolMark[] } // 自分のフィールドに指定マークのシンボルしかない（0個は不成立。BS46-058-2）
    | { ownTeamAtLeast: { team: string; count: number; restedOnly?: true } }
    | { ownFamilyNameKindsAtLeast: { family: string; count: number } }
    | { selfHasSoulCore: true }
    | { soulCoreIn: SoulCoreZoneCond }
    | { ownKeishoExcludedTeamAtLeast: { team: string; count: number } }
    | { ownAttackStepNow: true }
    | { ownMainStepNow: true }
    | { magicUsedVia: string }
    | { fromGrandwalkerSkill: string | true } // 自分の指定カード名（true なら任意の創界神ネクサス：G46-7 BS47-X02）の【神技】で発揮された効果か（BS46-030。引数・再開フレームで運ぶ）
    | { firstBattleOfTurn: true }
    | { firstBlockOfTurn: true }
    | { firstTurnOfGame: true } // ゲームの1ターン目（先攻の最初のターンだけ。後攻の最初のターンは2ターン目なので不成立。Q7728・F48-12・BS48-058）
    | { selfSummonedBy: string }
    | { selfSummonedByEffect: "own" | "any" } // 効果で召喚されている（"own"＝自分の効果限定 PB16-D02-1、"any"＝自分・相手の効果を問わない BS41-017-1。通常の召喚では偽）
    | { selfSummonedByOwnCardName: string } // C15A-18（CB15-028）：自分の指定カード名（［2］等の同名正規化一致）の効果で召喚されていたとき
    | { selfSummonedFrom: SummonedFrom }
    | { lastBuffed: TargetFilter }
    | { lastTargetMatches: TargetFilter }
    | { lastLeftBpAtLeast: number } // CB16-077-e2：直前にバウンス等で場から離れた個体のうち、離れる直前の実際のBPが指定値以上のものがある
    | { lastTargetGrandwalker: GrandwalkerPick }
    | { ownCreationStone: { color: Color | "any" } } // F54A-6：条件に合う自分の創界石ネクサスがある（color は必須で既定色を作らない）
    | { ownMagicUsedThisTurn: CardPick }
    | { ownLifeLostThisTurn: true }
    | { ownLifeNotLostThisTurn: true }
    | { opponentLifeNotLostThisTurn: true }
    | { keishoUsedForSummon: true }
    | { selfBpAtLeast: number }
    | { paidWithSoulCore: true }
    | { ownAllSpiritsHaveFamily: string; costIn?: number[] }
    | { ownSpiritDestroyedThisTurn: true }
    | { ownSpiritDestroyedByBattleThisTurn: true }
    | { ownAllNexusesHaveFamily: string }
    | { ownNexusHasFamily: string } // C16A-11（CB16-022(B)-2）：系統を持つ自分のネクサス（創界神ネクサス含む Q14582）があるとき
    | { selfBlocked: true }
    | { ownTurn: true }
    | { opponentTurn: true }
    | { ownEffectDestroyedOwnSpirit: { color: Color } }
    | { ownEffectRemovedOpponentSpirit: { kinds: ("destroy" | "vanish")[]; spiritMagicOnly?: true } }
    | { selfRested: boolean }
    | { blockedAttacker: TargetFilter }
    | { ownEffectDestroyedOwnOnDestroySpirit: true }
    | { ownBurstSet: boolean }
    | { opponentBurstSet: boolean }
    | { selfNameIs: string }
    | { self: TargetFilter }
    | { uTriggerHitting: TargetFilter }
    | { selfSymbolColor: Color }
    | { hostOnlyColorIgnoringBraves: Color } // 発生源（合体中のブレイヴの誘発ならホスト）がちょうどこの1色（合体ブレイヴから与えられる色を除く。F3435-28・SJ19-04 の赤枝をバトル終了時点で見直す）
    | { uTriggerHitCost: { min?: number; max?: number } }
    | { uTriggerHitCard: CardPick }
    | { burstSummonSourceType: CardType }
    | { burstActivatedVia: "kido" }
    | { lifeReducedAtLeast: number } // ライフ減少の出来事で減ったライフがN以上（withLifeReducedCount が適用の直前に真偽へ解決。BS42-046-1）
    | { burstEventCountAtLeast: number } // バーストのきっかけで1度に増えた枚数がN以上（別々の効果で1枚ずつ増えた分は合算しない Q7058。withBurstEventCount が適用の直前に真偽へ解決。BS43-X04-e1）
    | { stackedOnto: { kind: "spirit" | "brave"; family?: string; team?: string; nameContains?: string; whileKourin?: true; allColors?: Color[]; maxCost?: number } } // 『煌臨時』（『召喚/煌臨時』含む）：重ねる直前の重ね先の種類・系統（付与含む）・カード名・色（allColors：合体ブレイヴ込みの instColors。CB05-X05 Q13256〜Q13258）・【煌臨中】だったか・コスト（maxCost：合体ブレイヴ込みの instBaseCost。CB06-068）が合うか。重ね先の情報は煌臨時誘発の引数で運び、withStackedOnto が適用の直前に真偽へ解決する（召喚時は偽。BS42-036-2・045-2・RV005-2）
    | { ownTegamotoSameCostAtLeast: number } // 自分の手元にコストが同じカードがN枚以上ある（BS42-054-1）
    | { opponentTrashNonSoulCoreAtLeast: number } // 相手のトラッシュに[ソウルコア]以外のコアがN個以上ある（F5253-43・BS53-CP07）
    | { burstColor: Color } // burstColor＝発動したバーストのカードがその色を含む（BS33-025-2。ownBurstActivated／opponentBurstActivated の発火時に eventInfo.burstColors で渡し、bindEventAction が真偽に解決する。解決前の誤用は偽）。このスピリット（合体スピリットならブレイヴ込み）がその色のシンボルを持つとき。uTriggerHitCost＝ヒットした札のコストの条件（【クリティカルヒット】。uTrigger の withUTriggerHits が置く時点で allOf:[]／anyOf:[] の真偽に解決する）。uTriggerHitCard＝ヒットした札の絞り込み（BS28-082。withCounterHitCost が置く時点で allOf:[]／anyOf:[] の真偽に解決する。ヒットした札が分からない再入は偽）

// 《煌臨》で重ねる直前の重ね先の情報。state の一時欄には置かず、煌臨時誘発の引数と
// 内部アクション（選択待ち・同時誘発の列をまたぐ再開）で運ぶ。kind は重ね先カードの
// 種類そのまま（スピリット状態のブレイヴは "brave"、合体ホストは "spirit"、
// アルティメット／ネクサスへ重ねたときは stackedOnto のどちらの kind にも合わない）。
// families は付与された系統も含む。names は印刷名と「〜として扱う」名。colors は合体ブレイヴ込みの instColors
export type StackedOntoInfo = {
    kind: CardType
    cardId: string
    families: string[]
    teams: string[] // 印刷のチーム＋付与されたチーム（instTeams）。【アブソリューツ】の判定（BSC35-005-3）
    names: string[]
    colors: Color[]
    cost: number
    kourin: boolean // 重ねる前から【煌臨中】だったか。重ねた後の煌臨元の枚数では代用できない（【装填】等で抜ける）
}
