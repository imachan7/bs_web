// 手元のスピリット/ブレイヴ/アルティメットを手札と同様に召喚する。手元のカードはどの効果で置いても手札と同様に使える（基本ルール。2026-11-29 ユーザー）。
// 手元のカードを手札の末尾へ一時的に移して通常の doSummon に通す。拒否されれば元へ戻す。
// 【神速】無償の確認で止まったときは召喚がまだ始まっていないので手元へ戻し、答えが来たらここへ入り直す（手札に残さない）
import type { GameAction, GameState, PlayerId } from "../type"
import { tegamotoUsageOptions } from "../../../shared/rules/handUsage"
import { doSummon } from "./GameEngine"

export function doSummonFromTegamoto(state: GameState, pid: PlayerId, action: Extract<GameAction, { type: "summon" }>): string | null {
    const player = state.players[pid]
    const cardId = player.tegamoto[action.handIndex]
    if (cardId === undefined) return "手元にカードがありません"
    const opt = tegamotoUsageOptions(state, pid, action.handIndex).find((o) => o.kind === "summon")
    if (opt?.denial !== undefined && opt.denial !== null) return opt.denial
    player.tegamoto.splice(action.handIndex, 1)
    player.hand.push(cardId)
    const error = doSummon(state, pid, player.hand.length - 1, action.paySources, action.level, action.substituteInstanceId, action.discardHandIndices, action.braveTargetInstanceId, action.altSummonNexusInstanceIds, action.shinsokuAssistInstanceIds, action.exReductionTrashIndices, action.paySoulCoreFromReserve, action.placeSoulCoreFromReserve, action.sokuFreeChoice, action.extraDiscardHandIndices, action.payOffInstanceId, true, action.cores, action.millDeckCount)
    const asking = error === null ? state.pendingChoice?.sokuFreeChoice : undefined
    const stayedInHand = error === null && asking === undefined && player.hand[player.hand.length - 1] === cardId
    if (error !== null || asking !== undefined || stayedInHand) {
        player.hand.pop()
        player.tegamoto.splice(action.handIndex, 0, cardId)
        if (asking) {
            asking.handIndex = action.handIndex
            asking.fromTegamoto = true
        }
    }
    return error
}
