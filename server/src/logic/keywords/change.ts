// 【チェンジ】の共通実行（SD42。BS43_PARTS.md §1・Q1137〜Q1144）。
// 【アクセル】とは別枠（CB04 Q13063）：手元には置かず、本文と派生効果を解決し終えた後に
// 破棄するか条件に合う自分のスピリットと回復状態で入れ替える。
import { handAbilityEffectiveCost } from "../../../../shared/cost"
import { noteCoverage } from "../../../../shared/coverage"
import { changeSwapCandidates } from "../../../../shared/rules/handSwap"
import { unknownCondition } from "../../../../shared/unknownCondition"
import type { EffectDef, GameState, PaySource, PlayerId, ResolvedTargetFilter } from "../../type"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { payCostWithSoul, resolveAction } from "../EffectModules"
import { getCard, log, pushResumeFrames, suspend } from "../GameState"
import { queueHandReduced } from "../fieldEventTriggers"
import { swapCardWithFieldSpirit } from "../handSwap"
import { beginMagicUse, finishMagicUseOrDefer, redirectMagicInUse } from "../magic/inUse"

export type ChangeUseFrom = "hand"
export type ChangeUseAs = "use"
export type ChangeUsePay = "printed"

export interface ChangeUseMode {
    from: ChangeUseFrom
    as: ChangeUseAs
    pay: ChangeUsePay
}

type HandActivatedDef = Extract<EffectDef, { kind: "handActivated" }>

export interface ChangeUseInput {
    cardId: string
    effect: HandActivatedDef
    handIndex: number
    paySources?: PaySource[] | undefined
    paySoulCoreFromReserve?: boolean | undefined
    passFlash?: ((state: GameState, pid: PlayerId) => void) | undefined
}

function resolveChangeSwap(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    swap: { filter: ResolvedTargetFilter; state: "refreshed" },
    magicUseId: string,
): void {
    const player = state.players[pid]
    const card = getCard(cardId)
    const candidates = changeSwapCandidates(state, pid, cardId, swap.filter)
    if (candidates.length === 0) {
        finishMagicUseOrDefer(state, magicUseId)
        log(state, `${player.name}は入れ替えるスピリットがいないため${card.name}を破棄した。`)
        return
    }
    if (state.interactiveTargets) {
        suspend(state, {
            pid,
            kind: "target",
            prompt: `${card.name}：入れ替える自分のスピリットを選んでください`,
            candidates: candidates.map((s) => s.instanceId),
            optional: true,
            skipLabel: "破棄する",
            resolveOnSkip: true,
            action: { type: "changeSwapInternal", cardId, swap, magicUseId, decided: true },
            selfInstanceId: null,
            sourceCardId: cardId,
        })
        return
    }
    const target = candidates[0]!
    redirectMagicInUse(state, pid, cardId, "field", target.instanceId)
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, cardId, target, swap.state)
    finishMagicUseOrDefer(state, magicUseId)
    log(
        state,
        `${player.name}は${card.name}を${getCard(oldCardId).name}と回復状態で入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
}

export function runChangeUse(
    state: GameState,
    pid: PlayerId,
    mode: ChangeUseMode,
    input: ChangeUseInput,
): void {
    const { cardId, effect } = input
    if (mode.from !== "hand") {
        unknownCondition("runChangeUse.from", mode.from)
        return
    }
    if (mode.as !== "use") {
        unknownCondition("runChangeUse.as", mode.as)
        return
    }
    if (mode.pay !== "printed" || !("pay" in effect.cost)) {
        unknownCondition("runChangeUse.pay", mode.pay as never)
        return
    }
    if (effect.action.type !== "change") {
        unknownCondition("runChangeUse.action", effect.action.type as never)
        return
    }

    const player = state.players[pid]
    const card = getCard(cardId)
    noteCoverage(effect, "handActivated")

    const cost = handAbilityEffectiveCost(state, pid, effect.cost.pay, effect.cost.reduction, card)
    payCostWithSoul(state, pid, cost, input.paySources, 0, input.paySoulCoreFromReserve)

    player.hand.splice(input.handIndex, 1)
    queueHandReduced(state, pid, 1)

    const magicUseId = beginMagicUse(state, pid, cardId)
    log(state, `${player.name}は手札の${card.name}の【チェンジ】を使用した。（コスト${cost}）`)

    const srcType = effect.asSpiritEffect ? "spirit" : card.type
    resolveAction(
        state,
        pid,
        null,
        effect.action.then,
        undefined,
        card.colors,
        srcType,
        undefined,
        undefined,
        cardId,
    )

    if (state.pendingChoice) {
        pushResumeFrames(state, [
            {
                kind: "action",
                selfInstanceId: null,
                action: { type: "changeSwapInternal", cardId, swap: effect.action.swap, magicUseId },
            },
        ])
    } else if (!state.winner) {
        resolveChangeSwap(state, pid, cardId, effect.action.swap, magicUseId)
    } else {
        finishMagicUseOrDefer(state, magicUseId)
    }

    if (effect.timing === "flash" && input.passFlash) input.passFlash(state, pid)
}

const changeHandler: ActionHandler<"change"> = (ctx, action) => {
    // 通常は runChangeUse 経由で then → settleDerived → changeSwapInternal を通る。
    // fireAll 等から直接 action を解決された場合も then だけ安全に解決する
    ctx.resolve(action.then)
}

const changeSwapInternalHandler: ActionHandler<"changeSwapInternal"> = (ctx, action) => {
    const { state, owner, targetInstanceId } = ctx
    if (action.decided !== true) {
        resolveChangeSwap(state, owner, action.cardId, action.swap, action.magicUseId)
        return
    }
    const player = state.players[owner]
    const card = getCard(action.cardId)
    if (targetInstanceId === undefined) {
        finishMagicUseOrDefer(state, action.magicUseId)
        log(state, `${player.name}は${card.name}を破棄した。`)
        return
    }
    const target = player.field.spirits.find((s) => s.instanceId === targetInstanceId)
    if (!target) {
        finishMagicUseOrDefer(state, action.magicUseId)
        log(state, `${player.name}は入れ替えるスピリットがいないため${card.name}を破棄した。`)
        return
    }
    redirectMagicInUse(state, owner, action.cardId, "field", target.instanceId)
    const { oldCardId } = swapCardWithFieldSpirit(state, owner, action.cardId, target, action.swap.state)
    finishMagicUseOrDefer(state, action.magicUseId)
    log(
        state,
        `${player.name}は${card.name}を${getCard(oldCardId).name}と回復状態で入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
}

const handlers: Pick<ActionRegistry, "change" | "changeSwapInternal"> = {
    change: changeHandler,
    changeSwapInternal: changeSwapInternalHandler,
}

export default handlers
