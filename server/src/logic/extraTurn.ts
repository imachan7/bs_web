// 追加ターン（「このターン終了後、自分のターンを行う」。BS24-X01）。数をプレイヤー状態に積み、
// ターンを渡す直前（PhaseManager.endTurn の末尾）に1つ消費して同じプレイヤーのターンをもう1回始める
import type { ActionHandler, ActionRegistry } from "./actions/types"
import type { GameState } from "../type"
import { log } from "./GameState"

const extraTurnAfterThisHandler: ActionHandler<"extraTurnAfterThis"> = (ctx, action) => {
    const { state, owner } = ctx
    if (state.winner) return
    const player = state.players[owner]
    if (action.sameTurn === "once") {
        if (player.extraTurnOnceUsedTurn === state.turn) {
            log(state, `${player.name}は、このターンすでに追加ターンを得ているため、追加ターンは増えなかった。`)
            return
        }
        player.extraTurnOnceUsedTurn = state.turn
    } else if (action.sameTurn !== "stack") {
        throw new Error(`extraTurnAfterThis: 想定外の sameTurn=${String(action.sameTurn)}`)
    }
    player.pendingExtraTurns = (player.pendingExtraTurns ?? 0) + 1
    if (!player.pendingExtraTurnSkipMain) player.pendingExtraTurnSkipMain = []
    player.pendingExtraTurnSkipMain.push(action.skipMainStep === true)
    log(
        state,
        action.skipMainStep === true
            ? `${player.name}は、このターン終了後にもう1回自分のターンを行う（追加ターンでメインステップは行えない）。`
            : `${player.name}は、このターン終了後にもう1回自分のターンを行う。`,
    )
}

const handlers = {
    extraTurnAfterThis: extraTurnAfterThisHandler,
} satisfies Partial<ActionRegistry>

export default handlers

// endTurn のターン交代の直前で呼ぶ。積みがあれば1減らして true（呼び出し側はターンプレイヤーを変えずに
// もう1回ターンを始める）。積みが無ければ false（通常どおり相手へ渡す）
export function consumePendingExtraTurn(state: GameState): boolean {
    const pid = state.turnPlayer
    const player = state.players[pid]
    const pending = player.pendingExtraTurns ?? 0
    if (pending <= 0) return false
    player.pendingExtraTurns = pending - 1
    const skipMain = player.pendingExtraTurnSkipMain?.shift() === true
    if (player.pendingExtraTurnSkipMain && player.pendingExtraTurnSkipMain.length === 0) delete player.pendingExtraTurnSkipMain
    if (skipMain) state.skipMainStepNow = true
    log(state, `${player.name}は追加ターンを行う。`)
    return true
}
