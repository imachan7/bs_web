// 「Nコスト支払う」の肩代わりと、その形の判定（payResolve から切り出し）
import type { CardInstance, EffectAction, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { canExhaustNexus } from "./constraints"
import { entryActive } from "./effectStop"
import { nexusInstances } from "./grandwalker"
import { currentLevel } from "./level"

// 「Nコスト支払う」の肩代わりネクサス（effectCostExhaustDiscount）
export function effectCostDiscountNexusShared(
    board: Board,
    owner: PlayerId,
    sourceCardId: string | undefined,
): { nexus: CardInstance; amount: number } | null {
    if (sourceCardId === undefined || !canExhaustNexus(board, owner)) return null
    const teams = card(sourceCardId).team ?? []
    for (const nexus of nexusInstances(board.players[owner])) {
        if (nexus.isRested) continue
        const level = currentLevel(nexus).level
        for (const e of card(nexus.cardId).effects) {
            if (e.kind === "effectCostExhaustDiscount" && teams.includes(e.team) && entryActive(board, owner, nexus, e, level)) {
                return { nexus, amount: e.amount }
            }
        }
    }
    return null
}

export function isReserveTollShared(a: EffectAction): a is Extract<EffectAction, { type: "removeCores" }> & { count: number } {
    return (
        a.type === "removeCores" &&
        a.from.length === 1 &&
        a.from[0] === "reserve" &&
        a.to === "trash" &&
        typeof a.count === "number" &&
        a.countCounter === undefined &&
        a.chooser === undefined &&
        a.reserveOnly === undefined
    )
}
