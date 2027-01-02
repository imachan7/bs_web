// 【天界放】【闇界放】でボイドに置くコアの数を変える継続効果（kaihouVoidCount）の読み口。
// 界放の処理（takeGrandwalkerCores・lifeCrush）の入口で、印（kaihouVoid）のある action の数を差し替える。
// 選択からの再入（選んだ数で続きを解決する途中）では差し替えない。最初の入口で差し替え済みのため。
import type { CardInstance, EffectAction, Keyword, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources, effectSourcesWithTrash } from "./level"
import { cardNameIs } from "./targetFilter"

export type KaihouAsPlacedKeyword = "tenshokaihou" | "tenkaihou"
export const KAIHOU_AS_PLACED_OPT = "指定されたコアを置いたものとして発揮する（コアは移動しない）"
export const KAIHOU_NORMAL_OPT = "通常どおり創界神ネクサスのコアを置く"
export const KAIHOU_DECLINE_OPT = "置かない"

const REENTRY_KEYS = ["upToChosen", "chosenAmount", "confirmed", "spreadRemaining", "spreadPicked", "movedSoFar", "destSpiritId"] as const

export function withKaihouVoidCount<A extends { kaihouVoid?: "tenkaihou" | "yamikaihou"; count?: number | "all"; upTo?: true; dest?: string; to?: string }>(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: A,
): A {
    if (action.kaihouVoid === undefined || self === null) return action
    if (REENTRY_KEYS.some((k) => (action as Record<string, unknown>)[k] !== undefined)) return action
    // takeGrandwalkerCores は型の判別共用体で void に限る。lifeCrush は dest の型と分けられないので、ここで止める
    const where = action.dest ?? action.to
    if (where !== "void") throw new Error(`kaihouVoid はボイドに置く処理（dest/to が void）にだけ書く（実際は ${where}）`)
    for (const source of effectSourcesWithTrash(board, owner, "kaihouVoidCount")) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "kaihouVoidCount") continue
            if (effect.keyword !== action.kaihouVoid || !cardNameIs(self, effect.cardName)) continue
            if (!entryActive(board, owner, source, effect, level)) continue
            noteCoverage(effect, "kaihouVoidCount")
            // 複数あっても足さない（対象のカード名が違うので、同じ界放に2つ重なることはない）
            const { upTo: _upTo, ...rest } = action
            return { ...rest, count: effect.count, ...(effect.upTo === true ? { upTo: true } : {}) } as A
        }
    }
    return action
}

// F5253-9（BS52-036 Lv2）：自分の【天照界放】/【天界放】が発揮するとき、指定されたコアを自分のスピリットに置いたものとして発揮できる（Q8218）
export function canTreatKaihouCoreAsPlaced(board: Board, owner: PlayerId, keyword: KaihouAsPlacedKeyword): boolean {
    for (const source of effectSources(board, owner)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "kaihouCoreAsPlaced") continue
            if (!effect.constraint.keywords.includes(keyword)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn === "own" && owner !== board.turnPlayer) continue
            if (effect.turn === "opponent" && owner === board.turnPlayer) continue
            if (!entryActive(board, owner, source, effect, level)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

export function kaihouCoreTreatedAsPaid(board: Board, owner: PlayerId, action: EffectAction): boolean {
    if (action.type !== "takeGrandwalkerCores") return false
    if (action.to !== "self" && action.to !== "ownSpirit" && action.to !== "lastSummonedBurstSelf") return false
    if (action.kaihouKeyword === undefined || typeof action.count !== "number") return false
    return canTreatKaihouCoreAsPlaced(board, owner, action.kaihouKeyword)
}

// 誘発・バーストの解決入口で、【天照界放】/【天界放】の指定コア移動（自分の創界神→自分のスピリット）にキーワードを刻印する
export function stampKaihouAsPlacedKeyword(action: EffectAction, keyword: Keyword | undefined): EffectAction {
    if (keyword !== "tenshokaihou" && keyword !== "tenkaihou") return action
    if (action.type === "takeGrandwalkerCores") {
        if (action.pick.side !== "own") return action
        if (action.to !== "self" && action.to !== "ownSpirit" && action.to !== "lastSummonedBurstSelf") return action
        return { ...action, kaihouKeyword: keyword }
    }
    if (action.type === "sequence") {
        return { ...action, actions: action.actions.map((a) => stampKaihouAsPlacedKeyword(a, keyword)) }
    }
    if (action.type === "pay") {
        return { ...action, cost: stampKaihouAsPlacedKeyword(action.cost, keyword) }
    }
    if (action.type === "summon" && action.from === "burst" && action.then !== undefined) {
        return { ...action, then: stampKaihouAsPlacedKeyword(action.then, keyword) }
    }
    if (action.type === "chooseActionMode") {
        return { ...action, modes: action.modes.map((m) => ({ ...m, actions: m.actions.map((a) => stampKaihouAsPlacedKeyword(a, keyword)) })) }
    }
    return action
}
