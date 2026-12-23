// バーストセットの可否判定。サーバー（validateSetBurst）と画面（public/src/ui/hand.ts）が共用する。
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { checkMainTimingError } from "../magicTiming"
import { burstSetCoresRequired } from "./activation"
import { ownBurstDiscardBlocked, timedPlayerRules } from "./constraints"
import { onlyUsableDenial } from "./onlyUsableBy"

export function setBurstDenial(board: Board, pid: PlayerId, handIndex: number): string | null {
    const timing = checkMainTimingError(board, pid)
    if (timing) return timing
    const player = board.players[pid]
    // 「バーストをセットできない」記録（F11。BS40-CP03）。セット済みのバーストはそのまま（Q6482）
    if (timedPlayerRules(board, pid).some((r) => r.type === "noBurstSetForPid")) {
        return "相手の効果により、バーストをセットできません"
    }
    if (player.burstSetThisTurn) return "バーストのセットはターンに1回までです"
    const cardId = player.hand?.[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    if (!card(cardId).effects.some((e) => e.kind === "burst")) return "バースト効果を持たないカードです"
    const onlyByBurst = onlyUsableDenial(board, pid, cardId)
    if (onlyByBurst) return onlyByBurst
    // 「自分のバーストは破棄されない」間は上書きセットもできない（Q17994。P16-15）
    if (player.burstSet && ownBurstDiscardBlocked(board, pid)) {
        return "自分のバーストは破棄されないため、新たにセットできません"
    }
    // 相手はリザーブのコアを指定数トラッシュへ置かなければセットできない（足りなければ手札に残る）
    const required = burstSetCoresRequired(board, pid)
    if (required > 0 && player.reserve < required) {
        return `相手の効果により、バーストのセットにはリザーブのコアが${required}個必要です`
    }
    return null
}
