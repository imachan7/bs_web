// 【六天連鎖】/《六天転醒》の条件用シンボル色数（FTS-5・SD57-CP01 Lv2【神域】Q24300）。
// 通常の「自分のシンボルの色1色につき」（【神技】等）には使わず、六天連鎖／六天転醒の条件判定だけが呼ぶ
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"
import { ownSymbolColorCount } from "./symbols"

// 自分の【六天連鎖】/《六天転醒》の条件に足すシンボル色数の合計（重複不可ではないため合算）
export function rokutenColorBonus(board: Board, pid: PlayerId): number {
    let bonus = 0
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "rokutenColorBonus") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            noteCoverage(effect, "rokutenColorBonus")
            bonus += effect.amount
        }
    }
    return bonus
}

// 【六天連鎖】/《六天転醒》の条件で数える自分のシンボル色数（実シンボル色数＋rokutenColorBonus。上限6色）
export function rokutenSymbolColorCount(board: Board, pid: PlayerId): number {
    return Math.min(6, ownSymbolColorCount(board.players[pid]) + rokutenColorBonus(board, pid))
}
