// 後で解決する効果の予約（「このターン終了時に」「このバトルの終了時に」など）。ここでは記録だけして、解決は各ステップの側が行う
import type { ActionHandler, ActionRegistry } from "./types"
import { deferredKeyField, log } from "../GameState"
import { lastTargetsOf } from "../record"

// atTurnEnd（BS16-068）：解決した時点ではactionを実行せず、state.turnEndActionsへ記録するだけ。
// 実際の解決はPhaseManager.endTurnが「エンドステップの誘発の後・timedEffectsのuntil:"turn"を消す前」で行う
const atTurnEndHandler: ActionHandler<"atTurnEnd"> = (ctx, action) => {
    const { state, owner, sourceName, sourceCardId } = ctx
    state.turnEndActions = [
        ...(state.turnEndActions ?? []),
        { ownerPid: owner, action: action.action, ...(sourceCardId !== undefined ? { sourceCardId } : {}) },
    ]
    log(state, `${sourceName}：このターン終了時に効果を発揮する。`)
}

// atEndStep：atTurnEnd と同じく記録だけ。印を付けておき、エンドステップの列で解決する（stepTriggers.collectAtEndStepActions）
const atEndStepHandler: ActionHandler<"atEndStep"> = (ctx, action) => {
    const { state, owner, sourceName, sourceCardId } = ctx
    state.turnEndActions = [
        ...(state.turnEndActions ?? []),
        {
            ownerPid: owner,
            action: action.action,
            atEndStep: true,
            ...(sourceCardId !== undefined ? { sourceCardId } : {}),
            ...(action.withSelf && ctx.self ? { selfInstanceId: ctx.self.instanceId } : {}),
        },
    ]
    log(state, `${sourceName}：このターンのエンドステップに効果を発揮する。`)
}

// atBattleEnd：記録だけ。バトル終了時の段（resolveBattleEndActions）が解決する（BS24-103）。バトルの外で使われたときは予約しない
const atBattleEndHandler: ActionHandler<"atBattleEnd"> = (ctx, action) => {
    const { state, owner, sourceName, sourceCardId } = ctx
    if (!state.battle) {
        log(state, `${sourceName}：バトルの外ではバトル終了時の効果は予約できない。`)
        return
    }
    state.battleEndActions = [
        ...(state.battleEndActions ?? []),
        {
            ownerPid: owner,
            action: action.action,
            ...(sourceCardId !== undefined ? { sourceCardId } : {}),
            ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
            ...(ctx.srcColors !== undefined ? { sourceColors: [...ctx.srcColors] } : {}),
            ...(ctx.usedVia === "accel" ? { fromAccel: true as const } : {}),
            ...(action.withSelf && ctx.self ? { selfInstanceId: ctx.self.instanceId } : {}),
            ...(action.onlyIfBlocked ? { onlyIfBlocked: true as const } : {}),
            ...(action.grantSource !== undefined ? { grantSource: action.grantSource } : {}),
            ...(action.selfEntrySource !== undefined ? { selfEntrySource: action.selfEntrySource } : {}),
            ...(action.withLast ? { lastInstanceIds: [...lastTargetsOf(state)] } : {}),
            ...deferredKeyField(ctx),
        },
    ]
    log(state, `${sourceName}：このバトルの終了時に効果を発揮する。`)
}

// atBattleResolve：記録だけ。バトル解決の先頭（resolveBattleResolveActions）が解決する（BS25-X05）。バトルの外で使われたときは予約しない
const atBattleResolveHandler: ActionHandler<"atBattleResolve"> = (ctx, action) => {
    const { state, owner, sourceName, sourceCardId } = ctx
    if (!state.battle) {
        log(state, `${sourceName}：バトルの外ではバトル解決時の効果は予約できない。`)
        return
    }
    state.battleResolveActions = [
        ...(state.battleResolveActions ?? []),
        { ownerPid: owner, action: action.action, ...(sourceCardId !== undefined ? { sourceCardId } : {}), ...deferredKeyField(ctx) },
    ]
    log(state, `${sourceName}：このバトルの解決時に効果を発揮する。`)
}

const handlers = {
    atTurnEnd: atTurnEndHandler,
    atEndStep: atEndStepHandler,
    atBattleEnd: atBattleEndHandler,
    atBattleResolve: atBattleResolveHandler,
} satisfies Partial<ActionRegistry>

export default handlers
