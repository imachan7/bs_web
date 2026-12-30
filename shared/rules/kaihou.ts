// 【天界放】【闇界放】でボイドに置くコアの数を変える継続効果（kaihouVoidCount）の読み口。
// 界放の処理（takeGrandwalkerCores・lifeCrush）の入口で、印（kaihouVoid）のある action の数を差し替える。
// 選択からの再入（選んだ数で続きを解決する途中）では差し替えない。最初の入口で差し替え済みのため。
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { currentLevel, effectSourcesWithTrash } from "./level"
import { cardNameIs } from "./targetFilter"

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
    for (const source of effectSourcesWithTrash(board, owner)) {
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
