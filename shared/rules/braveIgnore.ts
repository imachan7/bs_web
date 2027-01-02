// 「合体条件を無視して合体できる」（constraint ignoreBraveCondition）の判定
import type { CardInstance, ConstraintDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { activeConstraints } from "./constraints"
import { cardHasColor } from "./level"
import { isSagaBrave } from "./sagaBrave"

// ホストが braveCardId の合体条件を無視できるか。matchesBraveCondition の無視判定と braveExtraMinCostFor が
// 同じ読みを共有する（片方だけ直すとずれる）
export function braveConditionIgnored(board: Board, hostOwnerPid: PlayerId, host: CardInstance, braveCardId: string): boolean {
    return activeConstraints(board, hostOwnerPid, host).some((c) => c.type === "ignoreBraveCondition" && ignoreCoversBrave(c, braveCardId))
}

// ホストが braveCardId の『このアルティメットのアタック時』を、このスピリットのアタック時として持てるか
export function ultimateAttackAsSpiritAllowed(board: Board, hostOwnerPid: PlayerId, host: CardInstance, braveCardId: string): boolean {
    return activeConstraints(board, hostOwnerPid, host).some(
        (c) => c.type === "ignoreBraveCondition" && c.ultimateAttackAsSpirit === true && ignoreCoversBrave(c, braveCardId),
    )
}

function ignoreCoversBrave(c: Extract<ConstraintDef, { type: "ignoreBraveCondition" }>, braveCardId: string): boolean {
    const brave = card(braveCardId)
    return (
        (c.braveColor === undefined || cardHasColor(brave, c.braveColor)) &&
        (c.braveOnlyColor === undefined || (brave.colors.length === 1 && brave.colors[0] === c.braveOnlyColor)) &&
        (c.braveSagaOnly !== true || isSagaBrave(braveCardId)) &&
        (c.braveFamily === undefined || [c.braveFamily].flat().some((f) => brave.family.includes(f))) &&
        (c.braveSymbolless !== true || brave.symbol.length === 0) &&
        (c.braveName === undefined || brave.name === c.braveName)
    )
}
