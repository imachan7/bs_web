// お互いのデッキを1枚ずつ同時にオープンし、相手・自分の順で持ち主が無償召喚を決めるアクション（P15-19-1・N1）。
// 開いたカードと途中経過は action の引数で運び、state の一時欄や state.revealedCards を使わない。
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import type { CardPick, EffectAction, PlayerId } from "../../type"
import { findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames, pushSameEffectContinuation, resolveInOrder, summonMinCores, suspend } from "../GameState"
import { onDeckRemoveTop } from "../zones/deckFaceUp"
import { emitEvent, fireSummonSequence, resolveTensho } from "../EffectModules"
import { askSummonConditionExhaustChoice, paySummonConditionIgnoreByExhaust, resolveAskedSummonConditionExhaustChoice, summonConditionExhaustChosenId, summonDenial } from "../summonGate"
import { askEffectUltimateSummonTollChoice, payEffectUltimateSummonToll, resolveAskedEffectUltimateSummonTollChoice } from "../effectUltimateSummonToll"
import { askEffectSummonLifeTollChoice, paySummonLifeToll } from "../lifeToll"
import { askSummonExtraCosts, paySummonExtraCosts, settleSummonExtraCostAnswer } from "../summonCostRules"
import { createSummoned } from "../summonInstance"
import { placeSummonedOnField } from "../summonPlacement"
import { askSummonCores } from "../summonCores"
import { askSurchargePay, canPayFreeSummonSurcharge, payFreeSummonSurchargeKeeping, surchargeOwed } from "../summonSurcharge"
import { placeSoulCoreOnSummoned } from "../soulCore"
import { summonVoidToll, voidTollPayable } from "../../../../shared/rules/summonToll"
import { suppressionContextFromEffect } from "../../../../shared/rules/summonSuppression"
import { isOnFieldAnyZone } from "../../../../shared/rules"
import { heldEffectId } from "../derivedSettle"
import { settleRuleProcessing } from "../ruleProcessing"
import { matchesPick } from "./revealAction"
import { offerAnyDeckOpenToHand } from "../keywords/openedBy"
import { makeOpenBothAccelDeclareAction, stepDeclareRevealedAccel } from "../keywords/revealedAccel"
import { askBraveCombineChoice, braveChoiceHostId, resolveAskedBraveCombineChoice } from "../braveCombineChoice"
import { braveCombineCandidates } from "../../../../shared/summon"
import { attachBrave } from "../brave"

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
    const after = {
        type: "openBothSummon" as const,
        oppCardId,
        ownCardId,
        ...(action.pick ? { pick: action.pick } : {}),
    }
    const { suspended, added } = offerAnyDeckOpenToHand(
        ctx,
        [{ pid: opp, cardId: oppCardId }, { pid: owner, cardId: ownCardId }],
        after,
    )
    if (suspended) return
    // 開いた札の【アクセル】使用宣言（F47-27）を挟んでから召喚の続きへ進む
    const declare = makeOpenBothAccelDeclareAction(
        ctx,
        [{ pid: opp, cardId: oppCardId }, { pid: owner, cardId: ownCardId }],
        after,
        added,
    )
    if (declare !== null) {
        const step = stepDeclareRevealedAccel(ctx, declare)
        if (step.suspended) return
        startOpenBothSummonAfter(ctx, after, [...added, ...step.declared])
        return
    }
    startOpenBothSummonAfter(ctx, after, added)
}

export function startOpenBothSummonAfter(
    ctx: ActionCtx,
    after: { type: "openBothSummon"; oppCardId: string; ownCardId: string; pick?: CardPick },
    added: { pid: PlayerId; cardId: string }[],
): void {
    const { owner, opp } = ctx
    const oppAdded = added.some((a) => a.pid === opp && a.cardId === after.oppCardId)
    const ownAdded = added.some((a) => a.pid === owner && a.cardId === after.ownCardId)
    openBothSummonStepHandler(ctx, {
        type: "openBothSummonStep",
        effectOwner: owner,
        phase: "opp",
        oppCardId: after.oppCardId,
        ownCardId: after.ownCardId,
        ...(oppAdded ? { oppAdded: true as const } : {}),
        ...(ownAdded ? { ownAdded: true as const } : {}),
        ...(after.pick ? { pick: after.pick } : {}),
        summoned: [],
    })
}

const openBothSummonStepHandler: ActionHandler<"openBothSummonStep"> = (ctx, given) => {
    const { state, self, sourceName } = ctx
    let action = settleSummonExtraCostAnswer(given, ctx.chosenCardIndex)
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
                  ...(action.oppAdded ? { oppAdded: true as const } : {}),
                  ...(action.ownAdded ? { ownAdded: true as const } : {}),
                  ...(action.pick ? { pick: action.pick } : {}),
                  summoned,
              }
            : { type: "openBothSummonFinish", summoned }

    const advance = (summoned: { pid: PlayerId; instanceId: string }[]): void => {
        const next = nextAction(summoned)
        if (next.type === "openBothSummonStep") openBothSummonStepHandler(ctx, next)
        else openBothSummonFinishHandler(ctx, next)
    }

    // 「デッキからオープンされたこのカードは、手札に加えられる」で既に手札へ移ったカードは対象から外れる
    if ((action.phase === "opp" && action.oppAdded) || (action.phase === "own" && action.ownAdded)) {
        advance(action.summoned)
        return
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

    // 合体先選択の答え（#1476）：選択待ちからの再開なら運べる形に直す
    const braveChoice =
        action.braveChoice === "asked" ? resolveAskedBraveCombineChoice(state, actorPid, cardId, ctx.targetInstanceId) : action.braveChoice
    // 召喚条件を疲労で無視する発生源の選択の答え（SD36-005）も同じく運べる形に直す
    const conditionExhaustChoice =
        action.conditionExhaustChoice === "asked"
            ? resolveAskedSummonConditionExhaustChoice(state, actorPid, card, "revealed", ctx.targetInstanceId)
            : action.conditionExhaustChoice
    const ultimateTollChoice =
        action.ultimateTollChoice?.askingIndex !== undefined
            ? resolveAskedEffectUltimateSummonTollChoice(state, actorPid, card, action.ultimateTollChoice, ctx.targetInstanceId)
            : action.ultimateTollChoice
    const braveHostId = braveChoiceHostId(braveChoice)
    // 直接合体でも置くコアを選べる（0個から。聞いた数を捨てない。Q21005・#2358）
    const maintain = action.placeCores ?? (braveHostId !== undefined ? 0 : summonMinCores(state, actorPid, card))
    // 合体すれば維持コア0で召喚できる場合があるので、候補があるブレイヴは合体前提でも払えるか見る
    const srcColors = ctx.srcColors ?? (self ? getCard(self.cardId).colors : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : [])
    const suppCtx = suppressionContextFromEffect(actorPid, false, card, undefined, state.currentEffectSource)
    const combinePossible =
        card.type === "brave" && braveChoice === undefined && braveCombineCandidates(state, actorPid, cardId).length > 0
    if (
        action.placeCores === undefined &&
        !canPayFreeSummonSurcharge(state, actorPid, card, maintain, true, false, undefined, srcColors, suppCtx) &&
        !(combinePossible && canPayFreeSummonSurcharge(state, actorPid, card, 0, true, false, undefined, srcColors, suppCtx))
    ) {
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

    // 合体先選択の共通ゲート（#1476）：召喚する確認の後、置くコア・余分の選択の前に聞く。
    // 現行データの pick はスピリット限定だが、ブレイヴが選ばれる形になっても聞き漏らさない
    if (braveChoice === undefined && action.placeCores === undefined && !action.surchargePrepaid) {
        const canSpiritState = canPayFreeSummonSurcharge(state, actorPid, card, summonMinCores(state, actorPid, card), true, false, undefined, srcColors, suppCtx)
        const asked = askBraveCombineChoice(
            state,
            actorPid,
            cardId,
            { ...action, asked: true, braveChoice: "asked" },
            self ? self.instanceId : null,
            { canSpiritState, sourceName },
        )
        if (asked) return
    }

    // 召喚条件を疲労で無視できる発生源が2つ以上あるときはどれを疲労させるか選ばせる
    // （SD36-005。置くコア・余分の選択より前に聞く）
    if (conditionExhaustChoice === undefined && action.placeCores === undefined && !action.surchargePrepaid) {
        const asked = askSummonConditionExhaustChoice(
            state,
            actorPid,
            card,
            "revealed",
            { ...action, asked: true, ...(braveChoice !== undefined ? { braveChoice } : {}), conditionExhaustChoice: "asked" },
            self ? self.instanceId : null,
        )
        if (asked) return
    }
    // N7（BS39-045）：効果によるアルティメット召喚の追加コスト（デッキ下に戻すアルティメット）が複数候補なら選ばせる
    if (action.placeCores === undefined && !action.surchargePrepaid) {
        const asked = askEffectUltimateSummonTollChoice(
            state,
            actorPid,
            card,
            (nextChoice) => ({ ...action, asked: true, ...(braveChoice !== undefined ? { braveChoice } : {}), ...(conditionExhaustChoice !== undefined ? { conditionExhaustChoice } : {}), ultimateTollChoice: nextChoice }),
            self ? self.instanceId : null,
            ultimateTollChoice,
        )
        if (asked) return
    }

    const extraCost = askSummonExtraCosts(
        state,
        actorPid,
        card,
        action,
        (answer) => ({ ...action, asked: true, ...(braveChoice !== undefined ? { braveChoice } : {}), ...(conditionExhaustChoice !== undefined ? { conditionExhaustChoice } : {}), ...(ultimateTollChoice !== undefined ? { ultimateTollChoice } : {}), ...answer }),
        self ? self.instanceId : null,
    )
    if (extraCost === "asked") return
    action = { ...action, ...extraCost }
    if (action.surchargePrepaid) state.summonSurchargePaid = actorPid
    const owed = surchargeOwed(state, actorPid, card, true, true, srcColors, suppCtx)
    const surchargeOnly = owed > 0
    const resumeBase: OpenBothStep = { ...action, asked: true, ...(braveChoice !== undefined ? { braveChoice } : {}), ...(conditionExhaustChoice !== undefined ? { conditionExhaustChoice } : {}), ...(ultimateTollChoice !== undefined ? { ultimateTollChoice } : {}), ...(surchargeOnly ? { surchargePrepaid: true as const } : {}) }
    if (action.placeCores === undefined && askSummonCores(state, actorPid, card, owed, resumeBase, surchargeOnly, false, false, false, undefined, false, braveHostId !== undefined)) return
    const voidToll = summonVoidToll(state, card, actorPid, suppCtx)
    if (action.placeCores !== undefined && (!voidTollPayable(state, actorPid, voidToll) || player.reserve < maintain + voidToll)) {
        log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
        returnToDeckBottom()
        return
    }
    if (action.placeCores === undefined && askSurchargePay(state, actorPid, card, true, maintain, { ...action, asked: true, ...(braveChoice !== undefined ? { braveChoice } : {}), ...(conditionExhaustChoice !== undefined ? { conditionExhaustChoice } : {}), ...(ultimateTollChoice !== undefined ? { ultimateTollChoice } : {}), surchargePrepaid: true }, { effectSourceColors: srcColors, summonSuppression: suppCtx })) return

    const placeSoul = action.placeSoulCore === true && maintain >= 1 && player.soulCore?.zone === "reserve"
    const paid = payFreeSummonSurchargeKeeping(state, actorPid, card, true, maintain - (placeSoul ? 1 : 0), false, undefined, srcColors, suppCtx)
    const placedFromField = paid?.placedFromField ?? 0
    const soulMaintain = placeSoul || (paid?.soulMaintain ?? false)
    player.reserve -= maintain - placedFromField - (soulMaintain ? 1 : 0)
    if (!paySummonLifeToll(state, actorPid, cardId, { from: "revealed", cause: "effect" })) return
    paySummonConditionIgnoreByExhaust(state, actorPid, card, "revealed", summonConditionExhaustChosenId(conditionExhaustChoice))()
    payEffectUltimateSummonToll(state, actorPid, card, ultimateTollChoice)()
    paySummonExtraCosts(state, actorPid, card, extraCost)
    const inst = createSummoned(state, actorPid, cardId, maintain, "deck", undefined, undefined, effectOwner)
    if (soulMaintain) placeSoulCoreOnSummoned(player, inst)
    const braveHost =
        braveHostId !== undefined
            ? player.field.spirits.find((sp) => sp.instanceId === braveHostId) ?? player.field.ultimates.find((sp) => sp.instanceId === braveHostId)
            : undefined
    if (braveHost !== undefined) attachBrave(state, actorPid, braveHost, inst, { summoned: true })
    else placeSummonedOnField(state, actorPid, inst)
    log(state, `${player.name}は${sourceName}の効果で、${braveHost !== undefined ? `${getCard(braveHost.cardId).name}に合体させて` : ""}${card.name}をコストを支払わずに召喚した。`)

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
