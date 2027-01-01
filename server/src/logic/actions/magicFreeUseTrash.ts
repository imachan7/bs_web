// トラッシュにあるマジック1枚のフラッシュ効果をコストを支払わずにただちに使用する（F55B-4・BS55-050・Q8667）
import { chargeEffectFlashUse } from "../flashUseTax"
import type { ActionHandler } from "./types"
import type { EffectAction, GameState, OptionCard, PlayerId } from "../../type"
import { getCard, log } from "../GameState"
import { requestChoice } from "../EffectModules"
import { isMagicCard, magicEffectsOf } from "../../../../shared/rules"
import { matchesPick as matchesCardPick } from "../../../../shared/rules/cardPick"
import { effectMagicUseDenial, useMagicByEffect } from "../magic/effectUse"
import { canPayMagicFreeUseSurcharge, payMagicFreeUseSurcharge } from "../magic/freeUseSurcharge"
import { takeFromTrash, trashTakeableByEffect } from "../zones/trash"
import { currentRecordScope, recordMoved } from "../record"

// トラッシュからコストを支払わずに使用できるマジックカードの候補（pay.ts の成立判定と共用）
export function magicFreeUseFromTrashCandidates(
    state: GameState,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "magicFreeUseFromTrash" }>,
    sourceCardId: string | null,
): string[] {
    const player = state.players[owner]
    return player.trashCards.filter((id) => {
        const card = getCard(id)
        if (!isMagicCard(card, "trash", state, owner)) return false
        if (!trashTakeableByEffect(state, id, owner, owner, sourceCardId)) return false
        if (!matchesCardPick(id, action.pick, undefined, undefined, state, owner, "trash")) return false
        if (!canPayMagicFreeUseSurcharge(state, owner, card)) return false
        const effects = magicEffectsOf(card, state, owner)
        if (!effects.some((e) => e.timing === action.timing)) return false
        return effectMagicUseDenial(state, owner, card, action.timing, undefined, false, false, "trash") === null
    })
}

export const magicFreeUseFromTrashHandler: ActionHandler<"magicFreeUseFromTrash"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    const scope = currentRecordScope(state)
    const player = state.players[owner]
    const candidates = magicFreeUseFromTrashCandidates(state, owner, action, ctx.sourceCardId ?? self?.cardId ?? null)
    if (candidates.length === 0) {
        recordMoved(state, [], scope)
        log(state, `${sourceName}：トラッシュにコストを支払わずに使用できるマジックカードがなかった。`)
        return
    }

    const doUse = (cardId: string): void => {
        const tax = chargeEffectFlashUse(state, owner, {
            paid: action.flashTaxPaid === true,
            again: { ...action, flashTaxPaid: true, flashTaxCardId: cardId },
            selfInstanceId: self?.instanceId ?? null,
            sourceCardId: cardId,
        })
        if (tax !== "go") return
        const idx = player.trashCards.indexOf(cardId)
        if (idx === -1) {
            recordMoved(state, [], scope)
            log(state, `${sourceName}：対象のマジックカードがトラッシュになかった。`)
            return
        }
        if (takeFromTrash(state, owner, idx, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? self?.cardId ?? null }) === null) return
        recordMoved(state, [cardId], scope)
        const cardData = getCard(cardId)
        log(state, `${player.name}は${sourceName}の効果で、トラッシュの${cardData.name}（フラッシュ効果）をコストを支払わずに使用した。`)
        const resume = { type: "useMagicCard" as const, cardId, timing: action.timing, paidCost: false }
        const decline = { magicReturn: { cardId, to: "trash" as const } }
        if (payMagicFreeUseSurcharge(state, owner, cardData, resume, decline) === "paid") {
            useMagicByEffect(state, owner, cardId, action.timing, false, undefined, false, undefined, undefined, false)
        }
    }

    if (action.flashTaxCardId !== undefined) {
        doUse(action.flashTaxCardId)
        return
    }
    if (chosenOption !== undefined) {
        const found = candidates.find((id) => getCard(id).name === chosenOption)
        if (!found) {
            recordMoved(state, [], scope)
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        doUse(found)
        return
    }
    if (state.interactiveTargets) {
        const options = candidates.map((id) => getCard(id).name)
        const optionCards: OptionCard[] = candidates.map((id) => ({ cardId: id, zone: "trash" }))
        requestChoice(
            state,
            owner,
            `${sourceName}：コストを支払わずにフラッシュ効果を使用するマジックカードを選んでください`,
            [],
            action.optional,
            action,
            self,
            "option",
            options,
            undefined,
            undefined,
            { optionCards },
        )
        return
    }
    let best = candidates[0]!
    for (const id of candidates) {
        if (getCard(id).cost > getCard(best).cost) best = id
    }
    doUse(best)
}
