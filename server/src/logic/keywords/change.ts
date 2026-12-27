// 【チェンジ】の共通実行（SD42。BS43_PARTS.md §1・Q1137〜Q1144）。
// 【アクセル】とは別枠（CB04 Q13063）：手元には置かず、本文と派生効果を解決し終えた後に
// 破棄するか条件に合う自分のスピリットと回復状態で入れ替える。
import { handAbilityEffectiveCost } from "../../../../shared/cost"
import { noteCoverage } from "../../../../shared/coverage"
import { handCardBanned, zoneSpiritEffectsDisabled } from "../../../../shared/rules"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { changeSwapCandidates } from "../../../../shared/rules/handSwap"
import { isChangeEntry } from "../../../../shared/rules/targetFilter"
import { unknownCondition } from "../../../../shared/unknownCondition"
import type { CardInstance, EffectAction, EffectDef, GameState, PaySource, PlayerId, ResolvedTargetFilter } from "../../type"
import type { ChangeSwapMode, UseChangeFreeAction } from "../../types/effectActionChange"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { heldEffectId, settleDerived } from "../derivedSettle"
import { payCostWithSoul, requestCardChoice, resolveAction } from "../EffectModules"
import { getCard, log, pushResumeFrames, suspend } from "../GameState"
import { queueHandReduced } from "../fieldEventTriggers"
import { swapCardWithFieldSpirit } from "../handSwap"
import { beginMagicUse, finishMagicUseOrDefer, redirectMagicInUse } from "../magic/inUse"

export interface ChangeUseMode {
    from: "hand" | "revealed"
    pay: "printed" | "free"
    swapMode: ChangeSwapMode
}

type HandActivatedDef = Extract<EffectDef, { kind: "handActivated" }>

export interface ChangeUseInput {
    cardId: string
    effect: HandActivatedDef
    index: number // from の置き場での位置
    paySources?: PaySource[] | undefined
    paySoulCoreFromReserve?: boolean | undefined
    passFlash?: ((state: GameState, pid: PlayerId) => void) | undefined
}

function resolveChangeSwap(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    swap: { filter: ResolvedTargetFilter; state: "refreshed" },
    swapMode: ChangeSwapMode,
    magicUseId: string,
): void {
    const player = state.players[pid]
    const card = getCard(cardId)
    const candidates = changeSwapCandidates(state, pid, cardId, swap.filter)
    if (candidates.length === 0) {
        log(state, `${player.name}は入れ替えるスピリットがいないため${card.name}を破棄した。`)
        return
    }
    if (swapMode === "summonInsteadOfSwap") {
        // 「召喚する／トラッシュに置く」の確認と無償召喚は、マジックの使用後と同じ手順を通す。召喚しなければ外側の finishMagicUseOrDefer が破棄する
        resolveAction(state, pid, null, { type: "redirectUsedMagic", to: "trash", after: { kind: "summonInstead", require: "none" }, magicUseId }, undefined, card.colors, "spirit", undefined, undefined, cardId)
        return
    }
    if (swapMode !== "normal") {
        unknownCondition("resolveChangeSwap.swapMode", swapMode)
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
            action: { type: "changeSwapInternal", cardId, swap, swapMode, magicUseId, decided: true },
            selfInstanceId: null,
            sourceCardId: cardId,
        })
        return
    }
    const target = candidates[0]!
    redirectMagicInUse(state, pid, cardId, "field", target.instanceId)
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, cardId, target, swap.state, "hand")
    log(
        state,
        `${player.name}は${card.name}を${getCard(oldCardId).name}と回復状態で入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
}

// 本文が pay（または pay を含む chooseActionMode）のとき、入れ替え（とその前の settleDerived）を
// pay の then の続きへ入れる（Q13375：コストを払えなければ入れ替えも起きない）。pay でない枝は後ろへ付ける
function wrapChangeBodyWithSwap(action: EffectAction, tail: EffectAction[]): EffectAction | null {
    if (action.type === "pay") {
        return { ...action, then: { type: "sequence", actions: [action.then, ...tail] } }
    }
    if (action.type === "chooseActionMode" && action.modes.some((m) => m.actions.length === 1 && m.actions[0]!.type === "pay")) {
        return {
            ...action,
            modes: action.modes.map((m) => {
                if (m.actions.length === 1 && m.actions[0]!.type === "pay") {
                    const p = m.actions[0]!
                    return { ...m, actions: [{ ...p, then: { type: "sequence", actions: [p.then, ...tail] } }] }
                }
                return { ...m, actions: [...m.actions, ...tail] }
            }),
        }
    }
    return null
}

export function runChangeUse(
    state: GameState,
    pid: PlayerId,
    mode: ChangeUseMode,
    input: ChangeUseInput,
): void {
    const { cardId, effect } = input
    if (!("pay" in effect.cost)) {
        unknownCondition("runChangeUse.cost", effect.cost as never)
        return
    }
    if (effect.action.type !== "change") {
        unknownCondition("runChangeUse.action", effect.action.type as never)
        return
    }

    const player = state.players[pid]
    const card = getCard(cardId)
    noteCoverage(effect, "handActivated")

    let costText: string
    if (mode.pay === "printed") {
        const cost = handAbilityEffectiveCost(state, pid, effect.cost.pay, effect.cost.reduction, card)
        payCostWithSoul(state, pid, cost, input.paySources, 0, input.paySoulCoreFromReserve)
        costText = `使用した。（コスト${cost}）`
    } else if (mode.pay === "free") {
        costText = "コストを支払わずに使用した。"
    } else {
        unknownCondition("runChangeUse.pay", mode.pay)
        return
    }

    if (mode.from === "hand") {
        player.hand.splice(input.index, 1)
        queueHandReduced(state, pid, 1)
    } else if (mode.from === "revealed") {
        // 残りは使用する前に破棄する（Q13109）
        state.revealedCards?.cardIds.splice(input.index, 1)
        resolveAction(state, pid, null, { type: "revealRest", destPid: pid, rest: "trash" })
    } else {
        unknownCondition("runChangeUse.from", mode.from)
        return
    }

    const magicUseId = beginMagicUse(state, pid, cardId)
    log(state, `${player.name}は${mode.from === "hand" ? "手札の" : "オープンした"}${card.name}の【チェンジ】を${costText}`)

    const srcType = effect.asSpiritEffect ? "spirit" : card.type
    // 別の効果の中で使ったとき（useChangeFree）は、入れ替えの前に本文の派生効果をここで解決する。
    // 効果の外で使ったときは、本文の resolveAction の出口が受け持つ
    const outerEffectId = heldEffectId(state)
    const swapAction: EffectAction = { type: "changeSwapInternal", cardId, swap: effect.action.swap, swapMode: mode.swapMode, magicUseId }
    const wrapped = wrapChangeBodyWithSwap(effect.action.then, [{ type: "settleDerived" }, swapAction])
    if (wrapped !== null) {
        resolveAction(state, pid, null, wrapped, undefined, card.colors, srcType, undefined, undefined, cardId)
        finishMagicUseOrDefer(state, magicUseId)
    } else {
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

        const bodySuspended = state.pendingChoice !== null
        if (!bodySuspended && outerEffectId !== undefined) settleDerived(state, outerEffectId)
        if (state.pendingChoice) {
            pushResumeFrames(state, [
                ...(bodySuspended && outerEffectId !== undefined
                    ? [{ kind: "action" as const, selfInstanceId: null, actorPid: pid, action: { type: "settleDerived" as const }, effectId: outerEffectId }]
                    : []),
                {
                    kind: "action",
                    selfInstanceId: null,
                    actorPid: pid,
                    action: swapAction,
                },
            ])
        } else if (!state.winner) {
            resolveChangeSwap(state, pid, cardId, effect.action.swap, mode.swapMode, magicUseId)
        }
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
    if (state.winner) return
    if (action.decided !== true) {
        resolveChangeSwap(state, owner, action.cardId, action.swap, action.swapMode, action.magicUseId)
        return
    }
    const player = state.players[owner]
    const card = getCard(action.cardId)
    if (targetInstanceId === undefined) {
        log(state, `${player.name}は${card.name}を破棄した。`)
        return
    }
    const target = player.field.spirits.find((s) => s.instanceId === targetInstanceId)
    if (!target) {
        log(state, `${player.name}は入れ替えるスピリットがいないため${card.name}を破棄した。`)
        return
    }
    redirectMagicInUse(state, owner, action.cardId, "field", target.instanceId)
    const { oldCardId } = swapCardWithFieldSpirit(state, owner, action.cardId, target, action.swap.state, "hand")
    log(
        state,
        `${player.name}は${card.name}を${getCard(oldCardId).name}と回復状態で入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
}

const changeEntryOf = (cardId: string): HandActivatedDef | undefined =>
    getCard(cardId).effects.find((e): e is HandActivatedDef => e.kind === "handActivated" && isChangeEntry(e))

// コストを支払わずに使用できる【チェンジ】の位置（手札またはオープンしたカードの中）
export function changeFreeCandidates(state: GameState, owner: PlayerId, self: CardInstance | null, action: UseChangeFreeAction): number[] {
    const cards = action.from === "hand" ? state.players[owner].hand : (state.revealedCards?.cardIds ?? [])
    return cards.flatMap((id, i) => {
        if (zoneSpiritEffectsDisabled(state, id) || changeEntryOf(id) === undefined) return []
        if (action.from === "hand" && handCardBanned(state, owner, id) !== null) return []
        return matchesPick(id, action.pick, undefined, self?.cardId, state, owner) ? [i] : []
    })
}

const useChangeFreeHandler: ActionHandler<"useChangeFree"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex } = ctx
    const candidates = changeFreeCandidates(state, owner, self, action)
    if (candidates.length === 0) {
        log(state, `${sourceName}：使用できる【チェンジ】がなかった。`)
        return
    }
    if (chosenCardIndex === undefined && state.interactiveTargets && (action.optional || candidates.length > 1)) {
        requestCardChoice(
            state,
            owner,
            `${sourceName}：【チェンジ】を使用するカードを選んでください`,
            action.from === "hand" ? "hand" : "reveal",
            candidates,
            action.optional,
            action,
            self,
            action.optional,
        )
        return
    }
    const index = chosenCardIndex ?? candidates[0]!
    if (!candidates.includes(index)) return
    const cardId = (action.from === "hand" ? state.players[owner].hand : state.revealedCards!.cardIds)[index]!
    runChangeUse(state, owner, { from: action.from, pay: "free", swapMode: action.swapMode }, { cardId, effect: changeEntryOf(cardId)!, index })
}

const handlers: Pick<ActionRegistry, "change" | "changeSwapInternal" | "useChangeFree"> = {
    change: changeHandler,
    useChangeFree: useChangeFreeHandler,
    changeSwapInternal: changeSwapInternalHandler,
}

export default handlers
