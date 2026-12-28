// 手札・手元・トラッシュにあるカード自身が効果を受けない耐性（S7。旧 trashImmunity・handSelfImmune を統合）
// 1か所で判定し、手札・手元・トラッシュの全入口からここを呼ぶ。
// - zones: ["trash"], from: "any"      … 旧 trashImmunity（自分の効果も相手の効果も受けない）
// - zones: ["trash"], from: "opponent" … BS46-028 等（Q7459：相手の効果だけを受けず、自分の効果は受ける）
// - zones: ["hand"], from: "opponent"  … 旧 handSelfImmune（F14。BS40-X04 等。F13 suppressOpponentHandImmunity で無効化）
// - zones: ["tegamoto"], from: "opponent" … BS46-040 等（Q7469：破棄・デッキ戻し・相手からの召喚禁止を受けない。Q7470：枚数参照は可）
import { noteCoverage } from "../coverage"
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { zoneSpiritEffectsDisabled } from "./constraints"
import { handImmunitySuppressed } from "./handImmunity"

export type SelfImmunityZone = "hand" | "tegamoto" | "trash" | "revealed" | "kourinOrigin" | "fieldMagic"

export function cardSelfProtectsMagicUse(cardId: string): boolean {
    for (const effect of card(cardId).effects) {
        if (effect.kind !== "cardSelfImmunity" || effect.protectMagicUse !== true) continue
        noteCoverage(effect, "cardSelfImmunity")
        return true
    }
    return false
}

export function cardSelfImmuneInZone(
    board: Board,
    holderPid: PlayerId,
    cardId: string,
    zone: SelfImmunityZone,
    effectOwnerPid: PlayerId,
): boolean {
    for (const effect of card(cardId).effects) {
        if (effect.kind !== "cardSelfImmunity") continue
        if (!effect.zones.includes(zone)) continue
        if (effect.from === "opponent" && effectOwnerPid === holderPid) continue
        if (zone === "hand") {
            if (effect.from === "opponent" && handImmunitySuppressed(board, holderPid)) continue
            if (zoneSpiritEffectsDisabled(board, cardId)) continue
        } else if (zone === "tegamoto") {
            if (zoneSpiritEffectsDisabled(board, cardId)) continue
        }
        noteCoverage(effect, "cardSelfImmunity")
        return true
    }
    return false
}

// F46-16（BS46-050）：お互いの効果でフィールド/トラッシュ/手元から、手札/デッキに戻らず、入れ替わらない。
// 効果を無効にする効果では止められず（Q27196）、entryActive は通さない。
export function cardSelfCantReturnOrSwap(
    cardId: string,
    zone: "field" | "trash" | "tegamoto",
    to: "hand" | "deck" | "swap",
): boolean {
    for (const effect of card(cardId).effects) {
        if (effect.kind !== "selfCantReturnOrSwap") continue
        if (!effect.zones.includes(zone)) continue
        if (to !== "swap" && !effect.to.includes(to)) continue
        noteCoverage(effect, "selfCantReturnOrSwap")
        return true
    }
    return false
}
