// 両面カード（転醒カード）の面と《転醒》の型（docs/design/TENSEI.md §2・§4）。
// 《転醒》は effects に書かず、表のカードだけが持つ rebirth に限定し、転醒以外の挙動を書けない形にする。
import type { ResolvedTargetFilter } from "../type"
import type { CardPick } from "./cardPick"

// 前半45枚（SD55〜SD57・BS52・BS53）に現れる《転醒》のきっかけ一覧。
// すべての欄を必須にし、省略時の既定値は作らない。絞り込みは既存の ResolvedTargetFilter / CardPick を使う。
export type RebirthWhen =
    | { on: "selfAttacks"; requireOwnBurstSet: boolean }
    | { on: "ownAttacks"; kind: "spirit"; filter: ResolvedTargetFilter }
    | { on: "ownAttacks"; kind: "grandwalker"; name: string }
    | { on: "lifeReduced"; side: "own" | "opponent" | "both" }
    | { on: "ownLifeIncreased"; family: string }
    | { on: "selfLeavesField"; by: "opponent" | "opponentEffect" }
    | { on: "opponentSpiritGone" } // 消滅/破壊した主体は問わない（Q8187・Q8317）
    | { on: "ownDestroysOpponent"; filter: ResolvedTargetFilter }
    | { on: "exhausted"; side: "own" | "opponent"; filter: ResolvedTargetFilter }
    | { on: "ownBlocksOrRefreshed"; filter: ResolvedTargetFilter } // 「ブロック/効果で回復したとき」＝ブロックするか、効果で回復したとき（リフレッシュステップは除く。Q23098）
    | { on: "ownBurstActivated" }
    | { on: "trashGained"; pick: CardPick }
    | { on: "opponentDeckDiscarded" } // 自分のアタックステップで相手のデッキから破棄/除外
    | { on: "selfBattleEnd" }
    | { on: "selfBlockedBy"; minCores: number }
    | { on: "flashTiming" } // お互いのアタックステップのフラッシュタイミング

export type RebirthCores =
    | { type: "none" } // コアを動かさない
    | { type: "soulCore" } // 自分のソウルコアを置く
    | { type: "ownCore" } // 自分のフィールド/リザーブの1個を置ける
    | { type: "voidCore" } // ボイドから1個を置く
    | { type: "allToReserve" } // 全部リザーブへ（裏が創界神ネクサスの6枚）

export type RebirthPay =
    | { type: "cost"; cost: number } // Nコスト支払う（BS52-034）
    | { type: "excludeOwnTrash"; pick: CardPick; count: number } // 自分のトラッシュの条件に合うカードN枚を除外する（BS52-046）
    | { type: "opponentLifeIfSymbolColors"; minColors: number } // 自分のシンボルがN色以上なら、かわりに相手のライフのコア1個をトラッシュに置く（SD57-TX01）

export interface RebirthDef {
    name: "転醒" | "六天転醒" // 《零転醒》などは、その弾を入れるときに足す
    levels: [number, ...number[]]
    countMax: 3 | 5
    when: [RebirthWhen, ...RebirthWhen[]] // 決まった出来事の一覧から選ぶ。自由な条件は書けない
    cores: RebirthCores
    pay: RebirthPay | null // 払うものがある3枚だけ。無いときも null と書く
}

export type Face =
    | { face?: undefined; backFace?: never; frontFace?: never; rebirth?: never; countOnFlip?: never } // 普通のカード
    | { face: "front"; backFace: string; rebirth: [RebirthDef, ...RebirthDef[]]; frontFace?: never; countOnFlip?: never }
    | { face: "back"; frontFace: string; countOnFlip: 1; backFace?: never; rebirth?: never }
