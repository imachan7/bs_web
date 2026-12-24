// FC1-1：手札の複数グループから各最大1枚（同一カードの二重選択不可・0枚可）を任意で相手に見せるアクション（CB01-040 等。Q12851・Q12852）。
// 見せたカードは手札に残したまま、カードID列を recordMoved へ記録し（後続は "lastMoved" で読む）、
// ログと emitEvent("reveal") で相手にも内容を見せる。
import type { ActionHandler, ActionRegistry } from "./types"
import {
    canAssignCardsToGroups,
    cardMatchingGroupIndices,
    maxMatchingCardsForGroups,
    selectableIndicesForGroups,
} from "../../../../shared/rules/revealGroups"
import { emitEvent } from "../EffectModules"
import { getCard, log, suspend } from "../GameState"
import { recordMoved } from "../record"

const revealHandGroupsHandler: ActionHandler<"revealHandGroups"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex } = ctx
    if (action.groups.length === 0) {
        recordMoved(state, [])
        return
    }
    const player = state.players[owner]
    const hand = player.hand
    const cardGroups = cardMatchingGroupIndices(state, owner, hand, action.groups, "hand", ctx.sourceCardId)
    const hasAnyCandidate = cardGroups.some((gs) => gs.length > 0)

    const finish = (picked: number[]): void => {
        const revealedIds = picked.map((i) => hand[i]!).filter((id): id is string => id !== undefined)
        recordMoved(state, revealedIds)
        if (revealedIds.length === 0) {
            log(state, `${sourceName}：手札を見せなかった。`)
            return
        }
        log(state, `${player.name}は手札の${revealedIds.map((id) => getCard(id).name).join("、")}を相手に見せた。`)
        emitEvent(state, { type: "reveal", pid: owner, cardIds: [...revealedIds] })
    }

    if (!hasAnyCandidate) {
        recordMoved(state, [])
        log(state, `${sourceName}：見せられる手札がなかった。`)
        return
    }

    if (!state.interactiveTargets) {
        finish(maxMatchingCardsForGroups(cardGroups))
        return
    }

    const chosen = (action.chosenIndices ?? []).filter((i) => i >= 0 && i < hand.length)

    const ask = (selected: number[]): void => {
        const candidates = selectableIndicesForGroups(cardGroups, selected)
        suspend(state, {
            pid: owner,
            kind: "card",
            prompt: `${sourceName}：相手に見せる手札を選んでください（各指定につき1枚まで・選んだものをもう一度押すと外れます）`,
            candidates: [],
            cardZone: "hand",
            cardOwner: owner,
            cardIndices: candidates,
            selectedCardIndices: selected,
            skipLabel: selected.length > 0 ? `決定（${selected.length}枚見せる）` : "見せない",
            optional: true,
            resolveOnSkip: true,
            action: { ...action, choosing: true, chosenIndices: selected },
            selfInstanceId: self ? self.instanceId : null,
            ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
        })
    }

    if (!action.choosing) {
        ask([])
        return
    }

    if (chosenCardIndex !== undefined) {
        if (chosen.includes(chosenCardIndex)) {
            ask(chosen.filter((i) => i !== chosenCardIndex))
            return
        }
        const next = [...chosen, chosenCardIndex]
        if (!canAssignCardsToGroups(cardGroups, next)) {
            ask(chosen)
            return
        }
        ask(next)
        return
    }

    finish(chosen)
}

const handlers = {
    revealHandGroups: revealHandGroupsHandler,
} satisfies Partial<ActionRegistry>

export default handlers
