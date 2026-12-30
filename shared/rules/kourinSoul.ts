// 《煌臨》の[ソウルコア]の扱いの判定（docs/design/KOURIN.md §4.1 の表そのもの）。
// 場所 × 扱い → できる・できない・動かす先。ほかの場所で soulCore.zone を見て
// 《煌臨》を判定しない（§4.5）。
//
// 「トラッシュに置かずに」（keep）と「トラッシュに置いたものとして」（treatAsPlaced）は
// 別の意味で、トラッシュ・除外にあるときの可否が逆になる。
import type { KourinMode, KourinSoulPrinted, SoulCoreLocation } from "../../server/src/type"

// [ソウルコア]のある場所（§4.1 の5つ）。個体の上はフィールド
export type KourinSoulPlace = "field" | "reserve" | "life" | "trash" | "removed"

// その回の扱い（KourinMode.soul と印刷された払い方を合わせた実効の扱い）
export type KourinSoulTreatment = "trash" | "exclude" | "life" | "keep" | "treatAsPlaced" | "lifeToVoid" | "targetCoreToTrash" | "toSpirit"

export function kourinSoulPlace(soul: SoulCoreLocation | null | undefined): KourinSoulPlace | null {
    if (soul === null || soul === undefined) return null
    switch (soul.zone) {
        case "instance":
            return "field"
        case "reserve":
            return "reserve"
        case "life":
            return "life"
        case "trash":
            return "trash"
        case "removed":
            return "removed"
        default: {
            const _exhaustive: never = soul
            throw new Error(`未知の[ソウルコア]の場所: ${JSON.stringify(_exhaustive)}`)
        }
    }
}

// 印刷された払い方と、その回の重ね方から実効の扱いを決める。
// life（【煌封印】の「かわりにライフに置ける」）は、置く時点で持ち主が選んだ結果が
// mode.soul に書かれて来る。印刷が除外のカードに life が来る形は想定外として止める
export function kourinSoulTreatment(printed: KourinSoulPrinted, mode: KourinMode): KourinSoulTreatment {
    switch (mode.soul) {
        case "asPrinted":
            return typeof printed === "object" ? "toSpirit" : printed
        case "life":
            if (printed !== "trash") {
                throw new Error("トラッシュに置くかわりにライフに置く形は、印刷が「トラッシュに置くことで」のカードだけ")
            }
            return "life"
        case "keep":
            if (typeof printed === "object") {
                throw new Error("《超煌臨》はトラッシュに置かずに《煌臨》する効果では発揮できない（Q1082）")
            }
            return "keep"
        case "treatAsPlaced":
            if (typeof printed === "object") {
                throw new Error("《超煌臨》はトラッシュに置いたものとして《煌臨》する効果では発揮できない（Q1082）")
            }
            return "treatAsPlaced"
        case "lifeToVoid":
            if (printed !== "trash") {
                throw new Error("トラッシュに置くかわりにライフからボイドに置く形は、印刷が「トラッシュに置くことで」のカードだけ")
            }
            return "lifeToVoid"
        case "targetCoreToTrash":
            if (printed !== "trash") {
                throw new Error("トラッシュに置くかわりに煌臨元の通常コアをトラッシュに置く形は、印刷が「トラッシュに置くことで」のカードだけ")
            }
            return "targetCoreToTrash"
        default: {
            const _exhaustive: never = mode.soul
            throw new Error(`未知の[ソウルコア]の扱い: ${JSON.stringify(_exhaustive)}`)
        }
    }
}

export interface KourinSoulJudgment {
    // その場所・扱いで《煌臨》できるか
    ok: boolean
    // 動かす先。動かさない扱い（keep・treatAsPlaced）と、できないときは null
    moveTo: "trash" | "removed" | "life" | "spirit" | null
}

// §4.1 の表。行＝扱い、列＝[ソウルコア]の場所
const TABLE: Record<KourinSoulTreatment, Record<KourinSoulPlace, boolean>> = {
    // トラッシュに置くことで（ふつう）：トラッシュ・除外からはできない（Q1031・Q1069）
    trash: { field: true, reserve: true, life: true, trash: false, removed: false },
    // ゲームから除外することで：トラッシュからもできる（Q6461）。除外済みは動かせない
    exclude: { field: true, reserve: true, life: true, trash: true, removed: false },
    // トラッシュに置くかわりにライフに置く：ライフへはできない（ふつうの払い方ならできる。Q6466）。
    // トラッシュ・除外からもできない（ふつうの払い方と同じ範囲）
    life: { field: true, reserve: true, life: false, trash: false, removed: false },
    // トラッシュに置かずに：動かさないが、トラッシュ・除外にあるとできない
    // （Q6586・Q6634・Q6671・Q6676・Q6791・Q6802・Q18535）
    keep: { field: true, reserve: true, life: true, trash: false, removed: false },
    // トラッシュに置いたものとして：動かさず、トラッシュ・除外にあってもできる
    // （Q6824・Q6876。除外は§4.1「上の表から当てはめた」）
    treatAsPlaced: { field: true, reserve: true, life: true, trash: true, removed: true },
    // トラッシュに置くかわりに自分のライフのコア1個をボイドに置く（F1012-16・CB10-048・Q13911）：
    // [ソウルコア]がトラッシュに置ける状態にあるときだけ使える（トラッシュ・除外からは不可）
    lifeToVoid: { field: true, reserve: true, life: true, trash: false, removed: false },
    // トラッシュに置くかわりに重ねる先スピリットの通常コア1個をトラッシュに置く（F0911-2・CB09-006/010・Q13665・Q13671）：
    // [ソウルコア]がトラッシュに置ける状態にあるときだけ使える（トラッシュ・除外からは不可）
    targetCoreToTrash: { field: true, reserve: true, life: true, trash: false, removed: false },
    // 《超煌臨》（G51-24・BS51-10thX04）：リザーブ・トラッシュの[ソウルコア]を自分のスピリットに置く
    toSpirit: { field: false, reserve: true, life: false, trash: true, removed: false },
}

export function judgeKourinSoul(place: KourinSoulPlace | null, treatment: KourinSoulTreatment): KourinSoulJudgment {
    if (place === null) return { ok: false, moveTo: null }
    const ok = TABLE[treatment][place]
    if (!ok) return { ok: false, moveTo: null }
    switch (treatment) {
        case "trash":
            return { ok, moveTo: "trash" }
        case "exclude":
            return { ok, moveTo: "removed" }
        case "life":
            return { ok, moveTo: "life" }
        case "toSpirit":
            return { ok, moveTo: "spirit" }
        case "keep":
        case "treatAsPlaced":
        case "lifeToVoid":
        case "targetCoreToTrash":
            return { ok, moveTo: null }
        default: {
            const _exhaustive: never = treatment
            throw new Error(`未知の[ソウルコア]の扱い: ${JSON.stringify(_exhaustive)}`)
        }
    }
}
