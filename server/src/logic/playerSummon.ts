// プレイヤー自身の召喚操作（手札／手元／トラッシュ）の入口
import type { GameAction, GameState, PlayerId } from "../type"
import { tryBraveFreeSummon } from "./braveFreeSummon"
import { doResshinsokuSummon, doSummon } from "./GameEngine"
import type { SummonPreludeResolution } from "./summonPrelude"
import { doSummonFromTegamoto } from "./tegamotoSummon"
import { doTrashSummon } from "./trashSummon"

// プレイヤー自身の召喚操作（手札／手元／トラッシュ）の入口。handleAction の dispatch と、
// 召喚条件を疲労で無視する発生源の選択待ち（choice.ts）の答え後のやり直しが共用する。
// handleAction を呼び直す形にしないのは、state.events のクリア・settleAfterResolution 等の
// 入口の後始末が選択の解決側と二重になるため（やり直しは同じ1手の続き）
export function doPlayerSummonAction(
    state: GameState,
    pid: PlayerId,
    action: Extract<GameAction, { type: "summon" } | { type: "summonFromTrash" }>,
    preludeResolution?: SummonPreludeResolution,
): string | null {
    if (action.type === "summonFromTrash") return doTrashSummon(state, pid, action)
    if (action.mode?.kind === "resshinsoku") return doResshinsokuSummon(state, pid, action.handIndex)
    const braveFree = tryBraveFreeSummon(state, pid, action)
    if (braveFree !== undefined) return braveFree
    if (action.fromTegamoto || action.fromTegamotoFaceDown) return doSummonFromTegamoto(state, pid, action, preludeResolution)
    return doSummon(state, pid, action.handIndex, action.paySources, action.level, action.substituteInstanceId, action.discardHandIndices, action.braveTargetInstanceId, action.altSummonNexusInstanceIds, action.shinsokuAssistInstanceIds, action.exReductionTrashIndices, action.paySoulCoreFromReserve, action.placeSoulCoreFromReserve, action.sokuFreeChoice, action.extraDiscardHandIndices, action.payOffInstanceId, undefined, action.cores, action.millDeckCount, undefined, action.oppReserveCores, action.useOptionalCost, action.mode, action.conditionExhaustSourceId, action, action.preludeTargets, preludeResolution, undefined, action.payAllCost, action.extraExcludeTrashIndices, action.grandwalkerPay, action.trashCoreToFieldPay, action.flashTrashExcludeIndices)
}

