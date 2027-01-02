// 手札のマジックカード1枚のフラッシュ効果をコストを支払って使用し、発揮後に後続を行う（F5253-21・BS52-RV005。Q8255・Q8256）
import { effectiveCost } from "../../../../shared/cost"
import { handCardBanned, isMagicCard, magicEffectsOf } from "../../../../shared/rules"
import type { ActionHandler } from "./types"
import type { EffectAction, GameState, OptionCard, PlayerId } from "../../type"
import { getCard, log } from "../GameState"
import { requestChoice } from "../EffectModules"
import { chargeEffectFlashUse } from "../flashUseTax"
import { effectMagicUseDenial } from "../magic/effectUse"
import { beginMagicUse } from "../magic/inUse"
import { canPayMagicCost, payMagicCostThenResolve } from "../magic/payThenResolve"
import { currentRecordScope, recordMoved } from "../record"
import { takeFromHand } from "../zones/hand"

export interface UseMagicFromHandCandidate {
    id: string
    i: number
    cost: number
}

// 手札からコストを支払ってフラッシュ効果を使用できるマジックカードの候補（pay.ts の成立判定と共用）
export function useMagicFromHandCandidates(
    state: GameState,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "useMagicFromHand" }>,
): UseMagicFromHandCandidate[] {
    const player = state.players[owner]
    const out: UseMagicFromHandCandidate[] = []
    for (let i = 0; i < player.hand.length; i++) {
        const id = player.hand[i]!
        if (handCardBanned(state, owner, id) !== null) continue
        const card = getCard(id)
        if (!isMagicCard(card, "hand", state, owner)) continue
        if (!magicEffectsOf(card, state, owner).some((e) => e.timing === action.timing)) continue
        if (effectMagicUseDenial(state, owner, card, action.timing, undefined, true, true) !== null) continue
        const cost = effectiveCost(state, owner, card, false, [], false, true, false, undefined)
        if (!canPayMagicCost(state, owner, cost)) continue
        out.push({ id, i, cost })
    }
    return out
}

export const useMagicFromHandHandler: ActionHandler<"useMagicFromHand"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    if (!self) return
    const scope = currentRecordScope(state)
    const player = state.players[owner]
    const candidates = useMagicFromHandCandidates(state, owner, action)
    if (candidates.length === 0) {
        recordMoved(state, [], scope)
        log(state, `${sourceName}：使用できる手札のマジックカードがなかった。`)
        return
    }

    const doUse = (idx: number, cardId: string, cost: number): void => {
        if (action.timing === "flash") {
            const tax = chargeEffectFlashUse(state, owner, {
                paid: action.flashTaxPaid === true,
                again: { ...action, flashTaxPaid: true, flashTaxCardId: cardId },
                selfInstanceId: self.instanceId,
                sourceCardId: cardId,
                needAfterCores: cost,
            })
            if (tax === "asked") return
            if (tax === "cannot") {
                recordMoved(state, [], scope)
                log(state, `${sourceName}：${getCard(cardId).name}を使用できなかった（フラッシュ効果を使うための代価を支払えません）。`)
                return
            }
        }
        takeFromHand(state, owner, idx)
        recordMoved(state, [cardId], scope)
        beginMagicUse(state, owner, cardId)
        const cardData = getCard(cardId)
        log(state, `${player.name}は${sourceName}の効果で、手札の${cardData.name}を使用する。（コスト${String(cost)}）`)
        const thenPart = action.then !== undefined ? { then: action.then, thenSelfInstanceId: self.instanceId } : {}
        payMagicCostThenResolve(
            state,
            owner,
            cardId,
            cost,
            { type: "useMagicCard", cardId, timing: action.timing, paidCost: true, inUse: true, fromHand: true, ...thenPart },
            { decline: { magicReturn: { cardId, to: "hand" } } },
        )
    }

    if (action.flashTaxCardId !== undefined) {
        const found = candidates.find((c) => c.id === action.flashTaxCardId)
        if (found) doUse(found.i, found.id, found.cost)
        return
    }

    if (chosenOption !== undefined) {
        const prefix = "手札："
        const cardName = chosenOption.startsWith(prefix) ? chosenOption.slice(prefix.length) : chosenOption
        const found = candidates.find((c) => getCard(c.id).name === cardName)
        if (!found) {
            recordMoved(state, [], scope)
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        doUse(found.i, found.id, found.cost)
        return
    }

    if (state.interactiveTargets) {
        const options: string[] = []
        const optionCards: OptionCard[] = []
        for (const { id } of candidates) {
            options.push(`手札：${getCard(id).name}`)
            optionCards.push({ cardId: id, zone: "hand" })
        }
        requestChoice(
            state,
            owner,
            `${sourceName}：コストを支払ってフラッシュ効果を使用するマジックカードを選んでください`,
            [],
            false,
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

    // 非対話：最もコストが高い候補を自動選択（決定的）
    let best = candidates[0]!
    for (const c of candidates) {
        if (getCard(c.id).cost > getCard(best.id).cost) best = c
    }
    doUse(best.i, best.id, best.cost)
}
