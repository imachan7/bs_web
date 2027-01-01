// F5253-43（BS53-CP07）：相手のトラッシュとライフの[ソウルコア]以外のコアすべてを入れ替える。
// 入れ替えでは増減の誘発・バーストを起こさず（Q8475）、ライフに置けない・トラッシュから移動できない制限の下では入れ替えられない（Q8477）
import type { ActionHandler, ActionRegistry } from "./types"
import { coreGainAllowance, coreGainBlocked } from "../coreGainCap"
import { log, opponentOf } from "../GameState"
import { normalTrashOf } from "../soulCore"

const swapOpponentTrashAndLifeNonSoulCoresHandler: ActionHandler<"swapOpponentTrashAndLifeNonSoulCores"> = (ctx) => {
    const { state, owner, sourceName, srcType, srcColors } = ctx
    const opp = opponentOf(owner)
    const oppPlayer = state.players[opp]
    const trashNonSoul = normalTrashOf(oppPlayer)
    if (trashNonSoul <= 0) {
        log(state, `${sourceName}：相手のトラッシュに[ソウルコア]以外のコアがないため発動しなかった。`)
        return
    }
    const blocked = coreGainBlocked(state, "trash", "life", srcColors, owner)
    if (blocked !== null) {
        log(state, `${sourceName}：${blocked}ため、コアを入れ替えられなかった。`)
        return
    }
    if (
        coreGainAllowance(state, opp, srcType, "trash", "life", srcColors) === 0 ||
        coreGainAllowance(state, owner, srcType, "trash", "life", srcColors) === 0
    ) {
        log(state, `${sourceName}：効果によりトラッシュのコアを移動できないため、コアを入れ替えられなかった。`)
        return
    }
    const trashHasSoul = oppPlayer.soulCore !== null && oppPlayer.soulCore.zone === "trash"
    const lifeHasSoul = oppPlayer.soulCore !== null && oppPlayer.soulCore.zone === "life"
    const lifeNonSoul = oppPlayer.life - (lifeHasSoul ? 1 : 0)
    // Q8475：入れ替えでは前後で数が異なっていても、ライフ増減の誘発・バーストは発揮しない
    oppPlayer.trashCores = (trashHasSoul ? 1 : 0) + lifeNonSoul
    oppPlayer.life = (lifeHasSoul ? 1 : 0) + trashNonSoul
    log(
        state,
        `${sourceName}：${oppPlayer.name}のトラッシュの[ソウルコア]以外のコア${trashNonSoul}個とライフの[ソウルコア]以外のコア${lifeNonSoul}個を入れ替えた。`,
    )
}

const handlers = {
    swapOpponentTrashAndLifeNonSoulCores: swapOpponentTrashAndLifeNonSoulCoresHandler,
} satisfies Partial<ActionRegistry>

export default handlers
