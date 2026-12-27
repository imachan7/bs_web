// FCB08-20（CB08-074 BOARD）：手元にある対象カードへ【チェンジ】／《煌臨》の使用を許可する共有判定
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { matchesPick } from "./cardPick"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"

export function tegamotoGrantedAllows(
    board: Board,
    pid: PlayerId,
    cardId: string,
    kind: "change" | "kourin",
): boolean {
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const eff of card(source.cardId).effects) {
            if (eff.kind !== "tegamotoUseGrant") continue
            if (!eff.allow.includes(kind)) continue
            if (!entryActive(board, pid, source, eff, level)) continue
            if (!matchesPick(cardId, eff.pick, undefined, source.cardId, board, pid)) continue
            noteCoverage(eff, "tegamotoUseGrant")
            return true
        }
    }
    return false
}
