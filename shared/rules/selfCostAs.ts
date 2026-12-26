// selfCostAs の値計算と条件判定（BS41-CP04-1・SD41-RVX01-1）。
// 手札・トラッシュ・デッキ/オープン・手元・バースト・煌臨元カードで同じ式を共有する（場の個体には効かない。Q16923）
import type { EffectDefCost, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"

type SelfCostAsEffect = Extract<EffectDefCost, { kind: "selfCostAs" }>

// お互いの場にブレイヴ（合体中・スピリット状態とも）が1つ以上あるか
export function anyBraveOnField(board: Board): boolean {
    for (const pid of ["p1", "p2"] as const) {
        const field = board.players[pid].field
        if (field.combinedBraves.length > 0) return true
        if (field.spirits.some((sp) => card(sp.cardId).type === "brave")) return true
    }
    return false
}

// 条件を満たしていれば置き換え後のコスト、満たさなければ undefined を返す
export function resolveSelfCostAs(board: Board, pid: PlayerId, effect: SelfCostAsEffect): number | undefined {
    if (effect.condition !== undefined) {
        if ("anyBraveOnField" in effect.condition) {
            if (!anyBraveOnField(board)) return undefined
        } else if ("ownLifeAtMost" in effect.condition) {
            if (board.players[pid].life > effect.condition.ownLifeAtMost) return undefined
        } else {
            throw new Error(`想定外の selfCostAs.condition: ${JSON.stringify(effect.condition)}`)
        }
    }
    if (effect.counter === "ownLife") return board.players[pid].life
    if (typeof effect.counter === "object" && "fixed" in effect.counter) return effect.counter.fixed
    throw new Error(`想定外の selfCostAs.counter: ${JSON.stringify(effect.counter)}`)
}
