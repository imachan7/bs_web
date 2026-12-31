// Lv1コストを「◯にする」と「+N」は、後から働き始めた方が効く（BS51-X09・Q23048）。
// その並び（GameState.levelCostOrder）の鍵と読み方。「◯にする」より後に働き始めた増減だけを上に足す
import type { CardInstance } from "../../server/src/type"

export const fieldLevelCostKey = (sourceInstanceId: string, effectId: string): string => `${sourceInstanceId}:${effectId}`
export const recordLevelCostKey = (seq: number): string => `record:${seq}`

export type LevelCostAdd = { order: number; amount: number; byOpponent?: true }

export const sumAfter = (adds: LevelCostAdd[] | undefined, order: number): number =>
    (adds ?? []).reduce((sum, a) => (a.order > order ? sum + a.amount : sum), 0)

// 最低Lvを固定しているときは、後から足された相手の加算だけが「相手による消滅」の原因になる（Q23049）
export function effectiveOpponentMinBonus(inst: CardInstance, minLevel: number | undefined): number {
    const set = inst.levelCostSetContinuous
    if (set?.order === undefined || set.level !== minLevel) return inst.levelCostOpponentMinBonusContinuous ?? 0
    return sumAfter(inst.levelCostAddsContinuous?.filter((a) => a.byOpponent === true), set.order)
}
