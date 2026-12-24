// このスピリットを消滅/破壊したマジックの同じ効果を、自分が発揮する（CB01-008）。
// 「使用」ではないので、使用条件・ターンに1回・使用の記録・【分散】・使用税は通らない（fireMagicFlashFromTegamoto と同じ扱い。#901）。
// コストも支払わない（Q12806）
import { magicEffectiveColors } from "../../../../shared/cost"
import { magicEffectsOf } from "../../../../shared/rules"
import { getCard, log, withWaitingEvent } from "../GameState"
import { resolveAction } from "../EffectModules"
import { fireMagicBurstEffect } from "../handBurstEffect"
import { magicEffectConditionFailure } from "../magic/resolve"
import { withMagicSlot } from "../magic/slot"
import { markPayConfirmed } from "./pay"
import type { ActionHandler, ActionRegistry } from "./types"

const repeatCauseMagicEffectHandler: ActionHandler<"repeatCauseMagicEffect"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    if (action.cause === undefined) return
    const { cardId, slot } = action.cause
    const card = getCard(cardId)
    if (slot === "burst") {
        log(state, `${sourceName}：${card.name}のバースト効果を発揮する。`)
        // バースト効果を発揮したので、続く「コストを支払うことで、メイン/フラッシュ効果」も発揮できる（Q12808）
        withWaitingEvent(state, undefined, () => fireMagicBurstEffect(state, owner, cardId))
        return
    }
    const entries = magicEffectsOf(card, state, owner).filter((e) => e.timing === slot)
    const actions = entries.flatMap((e) => {
        const failure = magicEffectConditionFailure(state, owner, e)
        if (failure === null) return [e.action]
        log(state, `${card.name}：${failure}ため発動しなかった。`)
        return []
    })
    if (actions.length === 0) return
    log(state, `${sourceName}：${card.name}の効果を発揮する。`)
    const body = actions.length === 1 ? actions[0]! : { type: "sequence" as const, actions }
    // マジックの効果はこのスピリットの破壊を見る効果ではないので、待機中のこのスピリットを対象やコストに選べない
    withWaitingEvent(state, undefined, () =>
        resolveAction(state, owner, null, withMagicSlot(markPayConfirmed(body), slot), undefined, magicEffectiveColors(state, owner, card), "magic", undefined, undefined, cardId),
    )
}

export default { repeatCauseMagicEffect: repeatCauseMagicEffectHandler } satisfies Partial<ActionRegistry>
