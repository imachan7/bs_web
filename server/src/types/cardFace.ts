// 両面カード（転醒カード）の面と《転醒》・《解封》の型（docs/design/TENSEI.md §2・§4、TENSEI_LATTER.md §1）。
// 《転醒》は effects に書かず、表のカードだけが持つ rebirth に限定し、転醒以外の挙動を書けない形にする。
import type { AuraCondition, ResolvedTargetFilter } from "../type"
import type { CardPick } from "./cardPick"

// 創界石ネクサスの《解封》条件（docs/design/TENSEI_LATTER.md §1）。
// 創界石ネクサスだけが持つ必須の欄 unseal に書く。書けるのは条件だけで、置くのはいつもボイドから1個。
export type UnsealFrontFilter =
    | { family: string; nameIncludes?: never }
    | { nameIncludes: string; family?: never }

export type UnsealWhen =
    | { on: "summonOrFlip"; filter: UnsealFrontFilter; minCost: 3 } // BS54-061〜066（系統か、カード名に「竜騎士」）
    | { on: "attack"; filter: UnsealFrontFilter; minCost: 3 } // BS54-TX01
    | { on: "drawBySpirit"; family: "起幻" } // BS54-TX02
    | { on: "voidCoreBySpirit"; family: "起幻" } // BS54-TX03
    | { on: "lifeReduced"; side: "both" } // BS55-TX04

// 前半45枚（SD55〜SD57・BS52・BS53）＋後半の創界石に現れる《転醒》のきっかけ一覧。
// すべての欄を必須にし、省略時の既定値は作らない。絞り込みは既存の ResolvedTargetFilter / CardPick を使う。
export type RebirthWhen =
    | { on: "selfAttacks"; condition: AuraCondition | null }
    | { on: "selfBlocks" } // CB13-046(A)・047(A)：このスピリットがブロックしたとき
    | { on: "ownAttacks"; kind: "spirit"; filter: ResolvedTargetFilter }
    | { on: "ownAttacks"; kind: "grandwalker"; name: string }
    | { on: "lifeReduced"; side: "own" | "opponent" | "both" }
    | { on: "ownLifeIncreased"; family: string }
    | { on: "selfLeavesField"; by: "opponent" | "opponentEffect" }
    | { on: "ownSpiritLeavesField"; by: "opponent" | "opponentEffect"; filter: ResolvedTargetFilter } // F55B-5（BS55-051(A)）：条件に合う自分のスピリット（自身含む）が相手によって/相手の効果でフィールドを離れるとき
    | { on: "opponentLifeReducedByOwnSpirit"; filter: ResolvedTargetFilter } // F55B-5（BS55-063(A)）：条件に合う自分のスピリットによって相手のライフが減ったとき
    | { on: "opponentSpiritGone" } // 消滅/破壊した主体は問わない（Q8187・Q8317）
    | { on: "ownDestroysOpponent"; filter: ResolvedTargetFilter }
    | { on: "exhausted"; side: "own" | "opponent"; filter: ResolvedTargetFilter }
    | { on: "ownBlocksOrRefreshed"; filter: ResolvedTargetFilter } // 「ブロック/効果で回復したとき」＝ブロックするか、効果で回復したとき（リフレッシュステップは除く。Q23098）
    | { on: "ownVoidCoreGained"; excludeSelf: boolean; filter: ResolvedTargetFilter; includeBrave: boolean } // 条件一致する自分のスピリット/ブレイヴの効果でボイドからコアが増えたとき（F54A-7・BS54-024）
    | { on: "ownBurstActivated" }
    | { on: "trashGained"; pick: CardPick }
    | { on: "opponentDeckDiscarded" } // 自分のアタックステップで相手のデッキから破棄/除外
    | { on: "selfBattleEnd" }
    | { on: "selfBlockedBy"; minCores: number }
    | { on: "flashTiming"; turn: "own" | "both"; condition: { anyFieldSpiritMinSymbols: number } | { ownNexusHasFamily: string } | null } // アタックステップのフラッシュタイミング（turn:"own"＝自分のアタックステップのみ、condition＝シンボルN以上のスピリットがいる／系統を持つ自分のネクサス（創界神ネクサス含む Q14586）がある等。C13A-2・C16A-12）
    | { on: "opponentSpiritAttacksOrBlocks" } // C13A-2（CB13-027(A)）：相手のスピリットがアタック/ブロックしたとき
    | { on: "ownCoresReached"; count: 3 | 4 } // 創界石ネクサス上のコアが指定個以上になったとき（TENSEI_LATTER.md §1）
    | { on: "selfMagicDestroysOpponent"; kinds: ("spirit" | "ultimate")[] } // 使用中のこのマジックの効果で相手のスピリット/アルティメットを破壊したとき（TENSEI_LATTER.md §2・BS54-TX04・Q25788〜Q25792）
    | { on: "hadouSucceeded" } // 【覇導】の効果で条件を満たしたとき（TENSEI_LATTER.md §3。相手の「場に残す」「手札に戻す」「回復する」等で打ち消しても成り立つ：Q25749・Q25755・Q25761・Q25768・Q25775）
    | { on: "selfSummonedSpiritByEffect" } // F55C-7（BS55-TX02(A)）：このスピリットが効果でスピリットを召喚したとき
    | { on: "opponentUsedMagicOrAccel" } // F55C-8（BS55-TX03(A)）：相手がマジックカード/【アクセル】を使用したとき（破壊待機中など離脱待機時は発火しない：Q8741）
    | { on: "opponentDestroyed"; targetKinds: ("spirit" | "nexus")[] } // C15A-2（CB15-004(A)）：相手のスピリット/ネクサスが破壊されたとき（破壊した側を問わない：Q14392。同時破壊でも場に残る：Q14393）
    | { on: "ownChangeResolved"; cardPick: CardPick } // C15A-4（CB15-033(A)）：自分が条件一致カードの【チェンジ】を使用したとき、その効果発揮後（破棄/入れ替え後、使用時点で場にいた個体のみ：Q14441・Q14442）
    | { on: "opponentEndStep" } // C16B-13（CB16-065(A)）：相手のエンドステップ（【合体中】のブレイヴ用）
    | { on: "selfOrHostLeavesField"; by: "opponent" } // C16B-13（CB16-065(A)）：合体中のこのブレイヴか合体先スピリットが相手によってフィールドを離れるとき（Q21237）

export type RebirthCores =
    | { type: "none" } // コアを動かさない
    | { type: "soulCore" } // 自分のソウルコアを置く
    | { type: "ownCore" } // 自分のフィールド/リザーブの1個を置ける
    | { type: "voidCore" } // ボイドから1個を置く
    | { type: "allToReserve" } // 全部リザーブへ（裏が創界神ネクサスの6枚）
    | { type: "allToVoid" } // 全部ボイドへ（創界石ネクサスで裏がブレイヴ等。TENSEI_LATTER.md §1）
    | { type: "allButOneToVoid" } // 1個残して残りをボイドへ（創界石ネクサスで裏がスピリット。BS54-TX01〜04）
    | { type: "ownSpiritOrReserveOnSpiritState" } // スピリット状態にするときだけ、自分のスピリット/リザーブのコア1個を置く。置けなければ消滅（BS54-TX04・Q25789）
    | { type: "ownFieldOrReserveAny" } // 自分のフィールド/リザーブからコアを好きなだけ、この転醒後スピリットに置く。最低Lvに足りなければ消滅（TENSEI_LATTER.md §3・Q1315）

export type RebirthPay =
    | { type: "cost"; cost: number } // Nコスト支払う（BS52-034）
    | { type: "excludeOwnTrash"; pick: CardPick; count: number } // 自分のトラッシュの条件に合うカードN枚を除外する（BS52-046）
    | { type: "opponentLifeIfSymbolColors"; minColors: number } // 自分のシンボルがN色以上なら、かわりに相手のライフのコア1個をトラッシュに置く（SD57-TX01）
    | { type: "discardOwnHand"; pick: CardPick; count: number } // C15A-3（CB15-019(A)）：自分の手札の条件に合うカードN枚を破棄する
    | { type: "destroySpirit"; anySide: true; excludeSelf: true; filter: ResolvedTargetFilter } // C17A-9（CB17-045(A)）：自身以外の条件に合うスピリット1体（両陣営対象）を破壊する

interface RebirthDefBase {
    levels: [number, ...number[]] | null // マジック等のレベルを持たないカードは null
    when: [RebirthWhen, ...RebirthWhen[]] // 決まった出来事の一覧から選ぶ。自由な条件は書けない
    cores: RebirthCores
    pay: RebirthPay | null // 払うものがある3枚だけ。無いときも null と書く
    refreshOnFlip?: true // F55C-8（BS55-TX03(A)）：1回回復してから裏返す（重疲労なら疲労状態になる）
    whileCombined?: true // C16B-13（CB16-065(A)）：【合体中】のブレイヴだけが発揮できる（スピリット状態では発揮しない：Q21238）
    forceSpiritState?: true // C16B-13（CB16-065(A)）：裏返したとき必ずスピリット状態にする（合体を選べない：Q21237）
}

// 通常の《転醒》《六天転醒》は countMax: 3 | 5 のみ、《零転醒》（CB13）は countMax: 0 のみ（TENSEI_CB.md §1）
export type RebirthDef =
    | (RebirthDefBase & { name: "転醒" | "六天転醒"; countMax: 3 | 5 })
    | (RebirthDefBase & { name: "零転醒"; countMax: 0 })

export type Face =
    | { face?: undefined; backFace?: never; frontFace?: never; rebirth?: never; countOnFlip?: never } // 普通のカード
    | { face: "front"; backFace: string; rebirth: [RebirthDef, ...RebirthDef[]]; frontFace?: never; countOnFlip?: never }
    | { face: "back"; frontFace: string; countOnFlip: 0 | 1; backFace?: never; rebirth?: never }
