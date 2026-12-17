// お互いのデッキを1枚ずつ同時にオープンし、相手・自分の順で持ち主が無償召喚を決めるアクション（P15-19-1・N1）。
// 開いたカードと途中経過は action の引数で運び、state の一時欄や state.revealedCards を使わない。
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import type { CardPick, EffectAction, PlayerId } from "../../type"
import { findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames, pushSameEffectContinuation, resolveInOrder, summonMinCores, suspend } from "../GameState"
import { onDeckRemoveTop } from "../zones/deckFaceUp"
import { emitEvent, fireSummonSequence, resolveTensho } from "../EffectModules"
import { summonDenial } from "../summonGate"
import { createSummoned } from "../summonInstance"
import { placeSummonedOnField } from "../summonPlacement"
import { askSummonCores } from "../summonCores"
import { askSurchargePay, canPayFreeSummonSurcharge, payFreeSummonSurchargeKeeping, surchargeOwed } from "../summonSurcharge"
import { placeSoulCoreOnSummoned } from "../soulCore"
import { summonVoidToll } from "../../../../shared/rules/summonToll"
import { isOnFieldAnyZone } from "../../../../shared/rules"
import { heldEffectId } from "../derivedSettle"
import { settleRuleProcessing } from "../ruleProcessing"
import { matchesPick } from "./revealAction"

type OpenBothStep = Extract<EffectAction, { type: "openBothSummonStep" }>
type OpenBothFinish = Extract<EffectAction, { type: "openBothSummonFinish" }>

const openBothSummonHandler: ActionHandler<"openBothSummon"> = (ctx, action) => {
    const { state, owner, opp, sourceName } = ctx
    const own = state.players[owner]
    const foe = state.players[opp]
    if (own.deck.length === 0 || foe.deck.length === 0) {
        log(state, `${sourceName}：どちらかのデッキが0枚のため、オープンできなかった。`)
        return
    }
    const ownCardId = own.deck.shift()!
    const oppCardId = foe.deck.shift()!
    onDeckRemoveTop(own, 1)
    onDeckRemoveTop(foe, 1)
    log(state, `${own.name}はデッキの上から${getCard(ownCardId).name}を、${foe.name}はデッキの上から${getCard(oppCardId).name}をオープンした。`)
    emitEvent(state, { type: "reveal", pid: owner, cardIds: [ownCardId] })
    emitEvent(state, { type: "reveal", pid: opp, cardIds: [oppCardId] })
    openBothSummonStepHandler(ctx, {
        type: "openBothSummonStep",
        effectOwner: owner,
        phase: "opp",
        oppCardId,
        ownCardId,
        ...(action.pick ? { pick: action.pick } : {}),
        summoned: [],
    })
}

const openBothSummonStepHandler: ActionHandler<"openBothSummonStep"> = (ctx, action) => {
    const { state, self, sourceName } = ctx
    const effectOwner = action.effectOwner
    const opp = opponentOf(effectOwner)
    const actorPid: PlayerId = action.phase === "opp" ? opp : effectOwner
    const cardId = action.phase === "opp" ? action.oppCardId : action.ownCardId
    const player = state.players[actorPid]
    const card = getCard(cardId)

    const nextAction = (summoned: { pid: PlayerId; instanceId: string }[]): OpenBothStep | OpenBothFinish =>
        action.phase === "opp"
            ? {
                  type: "openBothSummonStep",
                  effectOwner,
                  phase: "own",
                  oppCardId: action.oppCardId,
                  ownCardId: action.ownCardId,
                  ...(action.pick ? { pick: action.pick } : {}),
                  summoned,
              }
            : { type: "openBothSummonFinish", summoned }

    const advance = (summoned: { pid: PlayerId; instanceId: string }[]): void => {
        const next = nextAction(summoned)
        if (next.type === "openBothSummonStep") openBothSummonStepHandler(ctx, next)
        else openBothSummonFinishHandler(ctx, next)
    }

    const returnToDeckBottom = (): void => {
        player.deck.push(cardId)
        log(state, `${player.name}は${card.name}をデッキの下に戻した。`)
        advance(action.summoned)
    }

    if (action.asked === true && ctx.chosenOption === "召喚しない") {
        returnToDeckBottom()
        return
    }

    const pick: CardPick = action.pick ?? { cardType: "spirit" }
    if (!matchesPick(cardId, pick, undefined, ctx.sourceCardId, state, actorPid)) {
        returnToDeckBottom()
        return
    }

    const denial = summonDenial(state, { pid: actorPid, cardId, from: "revealed", cause: "effect" })
    if (denial) {
        log(state, `${sourceName}：${denial}：${card.name}を召喚できなかった。`)
        returnToDeckBottom()
        return
    }

    const maintain = action.placeCores ?? summonMinCores(state, actorPid, card)
    if (action.placeCores === undefined && !canPayFreeSummonSurcharge(state, actorPid, card, maintain, true)) {
        log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
        returnToDeckBottom()
        return
    }

    if (!action.asked && action.placeCores === undefined && !action.surchargePrepaid && state.interactiveTargets) {
        suspend(state, {
            pid: actorPid,
            kind: "option",
            prompt: `${sourceName}：${card.name}をコストを支払わずに召喚しますか？`,
            candidates: [],
            options: ["召喚する", "召喚しない"],
            optional: false,
            action: { ...action, asked: true },
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }

    if (action.surchargePrepaid) state.summonSurchargePaid = actorPid
    const owed = surchargeOwed(state, actorPid, card, true)
    const surchargeOnly = owed > 0
    const resumeBase: OpenBothStep = surchargeOnly ? { ...action, asked: true, surchargePrepaid: true } : { ...action, asked: true }
    if (action.placeCores === undefined && askSummonCores(state, actorPid, card, owed, resumeBase, surchargeOnly, false, false)) return
    if (action.placeCores !== undefined && player.reserve < maintain + summonVoidToll(state, card)) {
        log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
        returnToDeckBottom()
        return
    }
    if (action.placeCores === undefined && askSurchargePay(state, actorPid, card, true, maintain, { ...action, asked: true, surchargePrepaid: true })) return

    const placeSoul = action.placeSoulCore === true && maintain >= 1 && player.soulCore?.zone === "reserve"
    const paid = payFreeSummonSurchargeKeeping(state, actorPid, card, true, maintain - (placeSoul ? 1 : 0))
    const placedFromField = paid?.placedFromField ?? 0
    const soulMaintain = placeSoul || (paid?.soulMaintain ?? false)
    player.reserve -= maintain - placedFromField - (soulMaintain ? 1 : 0)
    const inst = createSummoned(state, actorPid, cardId, maintain, "deck")
    if (soulMaintain) placeSoulCoreOnSummoned(player, inst)
    placeSummonedOnField(state, actorPid, inst)
    log(state, `${player.name}は${sourceName}の効果で、${card.name}をコストを支払わずに召喚した。`)

    const nextSummoned = [...action.summoned, { pid: actorPid, instanceId: inst.instanceId }]
    if (!state.winner) resolveTensho(state, actorPid, inst)
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [
            { kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: effectOwner, action: nextAction(nextSummoned) },
        ])
        return
    }
    advance(nextSummoned)
}

// 両者の召喚・戻しが終わったあとに、場に出た個体の召喚時効果をターンプレイヤーの指定順で解決する（Q17965・Q17966）
const openBothSummonFinishHandler: ActionHandler<"openBothSummonFinish"> = (ctx, action) => {
    const { state } = ctx
    if (state.winner || action.summoned.length === 0) return
    if (heldEffectId(state) !== undefined) {
        for (const item of action.summoned) {
            const inst = findInstanceAnywhere(state, item.instanceId)
            if (inst && isOnFieldAnyZone(state.players[item.pid], item.instanceId)) fireSummonSequence(state, item.pid, inst)
        }
        return
    }
    settleRuleProcessing(state)
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: state.turnPlayer, action }])
        return
    }
    const cardIdOf = (item: { pid: PlayerId; instanceId: string }): string => findInstanceAnywhere(state, item.instanceId)?.cardId ?? item.instanceId
    resolveInOrder(state, action.summoned, {
        skip: (item) => !isOnFieldAnyZone(state.players[item.pid], item.instanceId),
        resolve: (item) => {
            const inst = findInstanceAnywhere(state, item.instanceId)
            if (inst) fireSummonSequence(state, item.pid, inst)
        },
        frame: (item) => ({ kind: "action", selfInstanceId: item.instanceId, actorPid: item.pid, action: { type: "summonSequence" } }),
        askOrder: { pid: state.turnPlayer, label: (item) => getCard(cardIdOf(item)).name, key: cardIdOf },
    })
}

const handlers = {
    openBothSummon: openBothSummonHandler,
    openBothSummonStep: openBothSummonStepHandler,
    openBothSummonFinish: openBothSummonFinishHandler,
} satisfies Partial<ActionRegistry>

export default handlers
