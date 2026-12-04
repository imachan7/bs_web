// 【トリガーカウンター】で使うカードのコストを払わなくてよいか（kind:"triggerCounterFree"。BS26-066・X02）。
// 通常の召喚・使用には効かず、Uトリガーのヒットの窓（logic/uTriggerCounter.ts）が使う
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { currentLevel, effectSources } from "./level"
import { entryActive } from "./effectStop"

export function triggerCounterFree(board: Board, pid: PlayerId, cardType: "brave" | "magic"): boolean {
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "triggerCounterFree" || effect.cardType !== cardType) continue
            if (!entryActive(board, pid, source, effect, level)) continue
            noteCoverage(effect, "triggerCounterFree")
            return true
        }
    }
    return false
}
