// 【転神】を持つ創界神ネクサスの発揮を、持ち主に1つずつ確かめて行う（BS51-026-2。Q8061「この効果は【転神】のタイミングを変更する効果です」）。
// 発揮の可否は Lv・回数・コアの支払い・無効化を通常の起動と同じ判定で見る。timing と phaseTurn だけは見ない（タイミングを変える効果そのものだから）。
// 「いいえ」と答えた個体と、承認して発揮した個体の id は action に載せて運ぶ（中断・再開をまたいでも残りの個体に続けて聞く）。
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { executeActivatedEffect } from "../activateAbility"
import { activatedConditionsDenial } from "../../../../shared/rules/activatedCondition"
import { activatedActionResolvable } from "../../../../shared/rules/activation"
import { entryActive } from "../../../../shared/rules/effectStop"
import { grandwalkerTenshinBlockedFor, matchingGrandwalkers } from "../../../../shared/rules/grandwalker"
import { currentLevel } from "../../../../shared/rules/level"
import type { CardData, CardInstance, GameState, PlayerId } from "../../type"
import { getCard } from "../GameState"
import { requestActivationConfirm } from "../targeting"
import { containsTenshinAction } from "./tenshin"

type ActivatedEffect = Extract<CardData["effects"][number], { kind: "activated" }>

function tenshinEffectOf(cardId: string): ActivatedEffect | undefined {
    return getCard(cardId).effects.find((e): e is ActivatedEffect => e.kind === "activated" && containsTenshinAction(e.action))
}

// 今この個体を【転神】できるなら、その起動効果を返す。すでに【転神】中のものは聞かない（tenshin の印で見る）
function usableTenshin(state: GameState, owner: PlayerId, gw: CardInstance): ActivatedEffect | null {
    if (gw.tenshin !== undefined || grandwalkerTenshinBlockedFor(state, owner)) return null
    const effect = tenshinEffectOf(gw.cardId)
    if (effect === undefined) return null
    const { timing: _timing, phaseTurn: _phaseTurn, ...timingFree } = effect
    if (!entryActive(state, owner, gw, timingFree, currentLevel(gw).level, gw)) return null
    if (activatedConditionsDenial(state, owner, gw, gw, effect.condition) !== null) return null
    return activatedActionResolvable(state, owner, gw, effect.action) ? effect : null
}

const useGrandwalkerTenshinHandler: ActionHandler<"useGrandwalkerTenshin"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    const declined = action.declined ?? []
    if (action.acceptedId !== undefined) {
        const acceptedId = action.acceptedId
        const gw = state.players[owner].field.grandwalkers.find((g) => g.instanceId === acceptedId)
        const effect = gw === undefined ? null : usableTenshin(state, owner, gw)
        if (gw !== undefined && effect !== null) executeActivatedEffect(state, owner, gw, gw, effect)
        // 発揮の途中で選択待ちになったら、残りは聞かずに止める（簡略化。選択の解決後の続きは持たない）
        if (state.pendingChoice) return
        const { acceptedId: _accepted, ...rest } = action
        return useGrandwalkerTenshinHandler(ctx, { ...rest, declined: [...declined, acceptedId] })
    }
    let next: CardInstance | undefined
    let effect: ActivatedEffect | null = null
    for (const { inst } of matchingGrandwalkers(state, owner, action.pick, self)) {
        if (declined.includes(inst.instanceId)) continue
        effect = usableTenshin(state, owner, inst)
        if (effect !== null) {
            next = inst
            break
        }
    }
    if (next === undefined || effect === null) return
    if (!state.interactiveTargets) {
        executeActivatedEffect(state, owner, next, next, effect)
        if (state.pendingChoice) return
        return useGrandwalkerTenshinHandler(ctx, { ...action, declined: [...declined, next.instanceId] })
    }
    requestActivationConfirm(
        state,
        owner,
        `${sourceName}：${getCard(next.cardId).name}の【転神】を発揮しますか？`,
        { ...action, acceptedId: next.instanceId },
        self,
        undefined,
        {
            sourceCardId: ctx.sourceCardId,
            sourceInstanceId: ctx.srcInstanceId,
            sourceType: ctx.srcType,
            sourceColors: ctx.srcColors,
            declineAction: { ...action, declined: [...declined, next.instanceId] },
        },
    )
}

const handlers: Pick<ActionRegistry, "useGrandwalkerTenshin"> = {
    useGrandwalkerTenshin: useGrandwalkerTenshinHandler,
}

export default handlers
