// 直前に動かしたカード（record.ts の lastMoved）が持つ『〜時』効果1つを発揮する（CB01-051）。
// 発揮するのはそのカードの効果（色・種別はそのカード。Q23704）で、場に個体はいない（self なし）。Lv は見ない（2026-12-25 ユーザー確認）
import { isCombinedAttackEntry } from "../../../../shared/rules/effectHeading"
import { trashCardEffectsDisabled } from "../../../../shared/rules"
import type { EffectAction, EffectDef } from "../../type"
import { getCard, log } from "../GameState"
import { requestChoice } from "../EffectModules"
import { lastMovedOf } from "../record"
import { stampOnAttackMill } from "../triggers"
import { groupEffects } from "./fireEffect"
import type { ActionHandler, ActionRegistry } from "./types"

type Triggered = Extract<EffectDef, { kind: "triggered" }>

const fireLastMovedTriggerHandler: ActionHandler<"fireLastMovedTrigger"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    const cardId = action.cardId ?? lastMovedOf(state)[0]
    if (cardId === undefined) return
    const card = getCard(cardId)
    // トラッシュにあるカードの効果が使えない間は発揮できない（Q23706）
    if (trashCardEffectsDisabled(state, cardId, owner)) {
        log(state, `${sourceName}：${card.name}の効果は発揮できない。`)
        return
    }
    // 合体・煌臨している間だけの効果は、場にいないカードでは条件を満たさない
    const entries = card.effects.filter(
        (e): e is Triggered => e.kind === "triggered" && e.trigger === action.trigger && e.whileCombined === undefined && e.whileKourin !== true && !isCombinedAttackEntry(e),
    )
    // 条件つきの『〜時』効果は「このスピリット」を見るものがあり、場にいないカードでは確かめられない
    const conditional = entries.find((e) => e.condition !== undefined)
    if (conditional !== undefined) throw new Error(`条件つきの効果は fireLastMovedTrigger で発揮できない: ${conditional.id}`)
    const groups = groupEffects(entries)
    if (groups.length === 0) {
        log(state, `${sourceName}：${card.name}は発揮できる効果を持っていない。`)
        return
    }
    if (groups.length > 1 && chosenOption === undefined && state.interactiveTargets) {
        requestChoice(state, owner, `${sourceName}：発揮する${card.name}の効果を選んでください`, [], false, { ...action, cardId }, self, "option", groups.map((g) => g.label))
        return
    }
    const group = groups.find((g) => g.label === chosenOption) ?? groups[0]!
    const actions = entries
        .filter((e) => group.ids.includes(e.id))
        .map((e): EffectAction => {
            const body = action.trigger === "onAttack" ? stampOnAttackMill(e.action) : e.action
            return e.optional ? { type: "grantedTriggerAskInternal", action: body } : body
        })
    log(state, `${sourceName}：${card.name}の効果を発揮する。`)
    ctx.resolve(actions.length === 1 ? actions[0]! : { type: "sequence", actions }, { self: null, sourceColors: card.colors, sourceType: card.type, sourceCardId: cardId })
}

export default { fireLastMovedTrigger: fireLastMovedTriggerHandler } satisfies Partial<ActionRegistry>
