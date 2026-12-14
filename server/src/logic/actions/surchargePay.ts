// 召喚の余分（転召の祭壇など）の支払い待ちから、払い済みとして無償召喚を再開する内部専用アクション
import type { ActionHandler, ActionRegistry } from "./types"
import { summonFreeFromHandIndex, summonFreeFromTegamotoIndex, summonFreeFromTrashIndex } from "../summon"
import { applyFushiSummon, applySpiritMillFreeSummon } from "../revive"
import { summonSurcharge } from "../../../../shared/cost"
import { getCard } from "../GameState"

const summonFreeIndexInternalHandler: ActionHandler<"summonFreeIndexInternal"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    // 同じ召喚の余分は払い済み。batch の「払い済み」の印を立てて、召喚側が二重に請求しないようにする
    // 余分の無い召喚（置くコアの選択だけを挟んだ再開）では印を立てない。同じ効果の次の1体の余分が無料になってしまう
    const zoneCard = action.zone === "hand" ? state.players[owner].hand[action.index] : action.zone === "tegamoto" ? state.players[owner].tegamoto[action.index] : state.players[owner].trashCards[action.index]
    if (zoneCard !== undefined && summonSurcharge(state, owner, getCard(zoneCard)) > 0) state.summonSurchargePaid = owner
    const opts = {
        surchargeBatch: true as const,
        ...(action.payCost ? { payCost: true as const } : {}),
        ...(action.fullReduction ? { fullReduction: true as const } : {}),
        ...(action.costPaid ? { costPaid: true as const } : {}),
        ...(action.costOverride !== undefined ? { costOverride: action.costOverride } : {}),
        ...(action.placeCores !== undefined ? { placeCores: action.placeCores } : {}),
        ...(action.placeSoulCore ? { placeSoulCore: true as const } : {}),
        ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}),
        ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}),
        ...(action.declinable ? { declinable: true as const } : {}),
        ...(action.then !== undefined ? { then: action.then } : {}),
    }
    if (action.zone === "hand" || action.zone === "tegamoto") {
        const summonFromZone = action.zone === "hand" ? summonFreeFromHandIndex : summonFreeFromTegamotoIndex
        summonFromZone(state, owner, sourceName, action.index, action.skipTensho, {
            ...opts,
            ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
            ...(action.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: action.braveTargetInstanceId } : {}),
        })
    } else {
        summonFreeFromTrashIndex(state, owner, sourceName, action.index, {
            ...opts,
            ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
            ...(action.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
            ...(action.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: action.braveTargetInstanceId } : {}),
        })
    }
}

const trashSummonPaidInternalHandler: ActionHandler<"trashSummonPaidInternal"> = (ctx, action) => {
    const info = { pid: ctx.owner, cardId: action.cardId, trashIndex: action.trashIndex }
    if (action.via === "mill") applySpiritMillFreeSummon(ctx.state, info, true, action.placeCores)
    else applyFushiSummon(ctx.state, { ...info, ...(action.freeNexusInstanceId !== undefined ? { freeNexusInstanceId: action.freeNexusInstanceId } : {}) }, action.via === "fushiFree" ? true : undefined, true, action.placeCores)
}

const handlers = {
    summonFreeIndexInternal: summonFreeIndexInternalHandler,
    trashSummonPaidInternal: trashSummonPaidInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
