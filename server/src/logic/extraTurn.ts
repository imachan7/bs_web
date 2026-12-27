// 追加ターン（「このターン終了後、自分のターンを行う」。BS24-X01・BS41-X01・BS46-X09・BS48-067）。
// 行う人ごと GameState.extraTurns の列に積み、ターンを渡す直前（PhaseManager.endTurn の末尾）に
// advanceTurnPlayer が先頭から1つ消費して次のターンプレイヤーを決める
import { hasGlobalConstraint } from "../../../shared/rules"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import type { GameState } from "../type"
import { log, opponentOf } from "./GameState"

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
    const opponent = opponentOf(owner)
    // 積む時点で1回だけ見る（「発揮するとき、変更する」。積んだ後に発生源が場を離れても変わらない）
    const taken = hasGlobalConstraint(state, "takeOpponentExtraTurn", (_effect, sourcePid) => sourcePid === opponent)
    const targetPid = taken ? opponent : owner
    if (!state.extraTurns) state.extraTurns = []
    state.extraTurns.push(action.skipMainStep === true ? { pid: targetPid, skipMainStep: true } : { pid: targetPid })
    const targetName = state.players[targetPid].name
    if (taken) {
        log(
            state,
            action.skipMainStep === true
                ? `効果の変更により、${targetName}はこのターン終了後に追加ターンを行う（追加ターンでメインステップは行えない）。`
                : `効果の変更により、${targetName}はこのターン終了後に追加ターンを行う。`,
        )
    } else {
        log(
            state,
            action.skipMainStep === true
                ? `${targetName}は、このターン終了後にもう1回自分のターンを行う（追加ターンでメインステップは行えない）。`
                : `${targetName}は、このターン終了後にもう1回自分のターンを行う。`,
        )
    }
}

const handlers = {
    extraTurnAfterThis: extraTurnAfterThisHandler,
} satisfies Partial<ActionRegistry>

export default handlers

// ターン終了時に次のターンプレイヤーを決める（endTurn の末尾から呼ぶ。ターンを渡す所はここ1か所）。
// 追加ターンの列に積みがあれば先頭を1つ消費してその pid のターンにし、無ければ
// 最後のふつうのターン（lastRegularTurnPlayer、無ければ今のターンプレイヤー）の反対へ渡す（Q19560）
export function advanceTurnPlayer(state: GameState): void {
    const nextExtra = state.extraTurns?.shift()
    if (state.extraTurns && state.extraTurns.length === 0) delete state.extraTurns
    if (nextExtra !== undefined) {
        state.lastRegularTurnPlayer ??= state.turnPlayer
        state.turnPlayer = nextExtra.pid
        if (nextExtra.skipMainStep === true) state.skipMainStepNow = true
        log(state, `${state.players[nextExtra.pid].name}は追加ターンを行う。`)
        return
    }
    const regular = state.lastRegularTurnPlayer ?? state.turnPlayer
    delete state.lastRegularTurnPlayer
    state.turnPlayer = opponentOf(regular)
}
