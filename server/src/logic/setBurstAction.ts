// バーストのセット実行（手札／手元からバーストエリアへ。docs/design/BURST.md）
import { payCoresToTrash } from "./soulCore"
import type { GameState, PlayerId } from "../type"
import { burstSetCoresRequired } from "../../../shared/rules"
import { log } from "./GameState"
import { placeBurst } from "./EffectModules"
import { queueHandReduced } from "./fieldEventTriggers"
import { validateSetBurst } from "./RuleValidator"

// バーストのセット（docs/design/BURST.md）。既にセット済みなら旧カードをトラッシュへ送ってから
export function doSetBurst(state: GameState, pid: PlayerId, handIndex: number, fromTegamoto?: boolean): string | null {
    const error = validateSetBurst(state, pid, handIndex, fromTegamoto)
    if (error) return error
    const player = state.players[pid]
    const cardId = fromTegamoto === true ? player.tegamoto[handIndex] : player.hand[handIndex]
    if (cardId === undefined) return fromTegamoto === true ? "手元にカードがありません" : "手札にカードがありません"
    // セットのたびにリザーブのコアをトラッシュへ置く効果（足りることは validateSetBurst で確認済み）
    const required = burstSetCoresRequired(state, pid)
    if (required > 0) {
        payCoresToTrash(player, required)
        log(state, `${player.name}は相手の効果により、バーストのセットにリザーブのコア${required}個をトラッシュへ置いた。`)
    }
    if (fromTegamoto === true) {
        player.tegamoto.splice(handIndex, 1)
    } else {
        player.hand.splice(handIndex, 1)
    }
    placeBurst(state, pid, cardId)
    player.burstSetThisTurn = true
    if (fromTegamoto !== true) queueHandReduced(state, pid, 1)
    return null
}
