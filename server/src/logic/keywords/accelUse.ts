// 【アクセル】の共通実行（BS42_PARTS.md §1）。
// 出どころ（from）・扱い（as）・コスト支払い（pay）・解決後の扱い（after）の4軸を必ず明示して受け取り、
// 手札からの通常使用（doUseHandAbility）も効果からの使用／発揮（useAccel）も同じ手順を通す。
import { accelEffectiveColors, findAccelFreeGrant, handAbilityEffectiveCost, zoneCardCostAs } from "../../../../shared/cost"
import { noteCoverage } from "../../../../shared/coverage"
import { isTrashCardProtected } from "../../../../shared/rules"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { unknownCondition } from "../../../../shared/unknownCondition"
import type { CardData, EffectAction, EffectDef, GameState, PaySource, PlayerId } from "../../type"
import type { AccelUseAfter, AccelUseAs, AccelUsePay } from "../../types/effectActionAccel"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { payCostWithSoul, requestCardChoice, resolveAction } from "../EffectModules"
import { getCard, log, suspend } from "../GameState"
import { queueHandReduced } from "../fieldEventTriggers"
import { beginMagicUse, finishMagicUseOrDefer } from "../magic/inUse"
import { findMagicNegateSource, payMagicNegate } from "../magic/negate"
import { bindMagicUseId } from "../magic/usedTriggers"
import { recordAccelUsed } from "../record"
import { repeatAccelAfter, takeAccelGrants } from "./accel"

export type AccelUseFrom = "hand" | "trash" | "revealed"
export type { AccelUseAs, AccelUsePay, AccelUseAfter }

export interface AccelUseMode {
    from: AccelUseFrom
    as: AccelUseAs
    pay: AccelUsePay
    after: AccelUseAfter
}

export type HandActivatedDef = Extract<EffectDef, { kind: "handActivated" }>

export interface AccelUseInput {
    cardId: string
    effect: HandActivatedDef
    handIndex?: number | undefined
    revealedIndex?: number | undefined
    paySources?: PaySource[] | undefined
    paySoulCoreFromReserve?: boolean | undefined
    passFlash?: ((state: GameState, pid: PlayerId) => void) | undefined
    sourceName?: string | undefined
}

// タイミング不問で発揮・使用できる【アクセル】節を探す（BS38-XX02 Q6162・BS42-061 Q6762）。
// 相手マジック割り込み専用（timing:"onOpponentMagicUse"）と【チェンジ】は除外する
export function findOpenAccelEntry(cardId: string): HandActivatedDef | undefined {
    return getCard(cardId).effects.find(
        (e): e is HandActivatedDef =>
            e.kind === "handActivated" && "pay" in e.cost && e.timing !== "onOpponentMagicUse" && e.action.type !== "change",
    )
}

// カードを移動させずに【アクセル】本体だけを実行するため、redirectUsedMagic(to:"tegamoto") を差し替える。
// fireActivated=true のときは accelActivated へ、false（as:"resolve"＝使用ではない。Q6716）のときは noop へ変える
export function stripTegamotoForAccel(action: EffectAction, cardId: string, fireActivated: boolean): EffectAction {
    if (action.type === "redirectUsedMagic") {
        return action.to === "tegamoto" && fireActivated ? { type: "accelActivated", cardId } : { type: "noop" }
    }
    if (action.type === "placeSelfOnField") return { type: "noop" }
    if (action.type === "sequence" || action.type === "simultaneous") {
        return { ...action, actions: action.actions.map((a) => stripTegamotoForAccel(a, cardId, fireActivated)) }
    }
    if (action.type === "if") {
        return {
            ...action,
            then: stripTegamotoForAccel(action.then, cardId, fireActivated),
            ...(action.else !== undefined ? { else: stripTegamotoForAccel(action.else, cardId, fireActivated) } : {}),
        }
    }
    if (action.type === "pay") return { ...action, then: stripTegamotoForAccel(action.then, cardId, fireActivated) }
    if (action.type === "chooseActionMode") {
        return {
            ...action,
            modes: action.modes.map((m) => ({ ...m, actions: m.actions.map((a) => stripTegamotoForAccel(a, cardId, fireActivated)) })),
        }
    }
    return action
}

// 無効化チェックを通過した（または不要な）【アクセル】本文の解決と後始末。
// magic/negate.ts の無効化確認スキップ再開からも同じ関数を呼ぶ
export function resolveAccelBody(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    effect: HandActivatedDef,
    opts: {
        as: AccelUseAs
        after: AccelUseAfter
        magicUseId?: string
        summonInsteadOfTegamoto?: true
    },
): void {
    // 無色化（ownMagicColorless target:"accel"）は「使用」に関する効果のため as:"use" のときだけ適用（Q6716）
    const srcColors = opts.as === "use" ? accelEffectiveColors(state, pid, card) : card.colors
    const srcType = effect.asSpiritEffect ? "spirit" : card.type
    if (opts.after === "asPrinted") {
        if (opts.magicUseId === undefined) {
            unknownCondition("resolveAccelBody.magicUseId", "undefined" as never)
            return
        }
        // 本文に「〜することで」がある場合は確認を出して断れるようにするため、markPayConfirmed は掛けない（Q1006）
        const boundAction = bindMagicUseId(effect.action, opts.magicUseId, opts.as === "use" ? opts.summonInsteadOfTegamoto : undefined)
        resolveAction(state, pid, null, boundAction, undefined, srcColors, srcType, undefined, undefined, card.cardId, undefined, undefined, undefined, "accel")
        finishMagicUseOrDefer(state, opts.magicUseId)
        return
    }
    if (opts.after === "stay") {
        const body = stripTegamotoForAccel(effect.action, card.cardId, opts.as === "use")
        resolveAction(state, pid, null, body, undefined, srcColors, srcType, undefined, undefined, card.cardId, undefined, undefined, undefined, "accel")
        return
    }
    unknownCondition("resolveAccelBody.after", opts.after)
}

export function runAccelUse(
    state: GameState,
    pid: PlayerId,
    mode: AccelUseMode,
    input: AccelUseInput,
): void {
    const { cardId, effect } = input
    if (mode.from === "hand" && input.handIndex === undefined) {
        unknownCondition("runAccelUse.handIndex", "undefined" as never)
        return
    }
    if (mode.from === "revealed" && (input.revealedIndex === undefined || mode.after !== "asPrinted")) {
        unknownCondition("runAccelUse.revealed", `${mode.after}` as never)
        return
    }
    if (mode.from === "trash" && mode.after !== "stay") {
        unknownCondition("runAccelUse.trash", `${mode.after}` as never)
        return
    }

    const player = state.players[pid]
    const card = getCard(cardId)
    noteCoverage(effect, "handActivated")

    let accelFree: ReturnType<typeof findAccelFreeGrant> = null
    let cost = 0
    if (mode.pay === "printed") {
        if (!("pay" in effect.cost)) {
            unknownCondition("runAccelUse.pay", "printed_without_pay" as never)
            return
        }
        accelFree = mode.from === "hand" ? findAccelFreeGrant(state, pid, card) : null
        cost = handAbilityEffectiveCost(state, pid, effect.cost.pay, effect.cost.reduction, card)
        payCostWithSoul(state, pid, cost, input.paySources, 0, input.paySoulCoreFromReserve)
    } else if (mode.pay !== "free") {
        unknownCondition("runAccelUse.pay", mode.pay)
        return
    }

    const repeatSource = mode.as === "use" ? takeAccelGrants(state, pid, card, accelFree) : null

    if (mode.from === "hand") {
        player.hand.splice(input.handIndex!, 1)
        queueHandReduced(state, pid, 1)
    } else if (mode.from === "revealed") {
        state.revealedCards?.cardIds.splice(input.revealedIndex!, 1)
    } else if (mode.from !== "trash") {
        unknownCondition("runAccelUse.from", mode.from)
        return
    }

    // after:"asPrinted" のときは解決し終えるまで使用中（手元へ行かなければ finishMagicUseOrDefer でトラッシュへ。Q998・Q1006）
    const magicUseId = mode.after === "asPrinted" ? beginMagicUse(state, pid, cardId) : undefined
    if (mode.as === "use") recordAccelUsed(state, pid)

    if (mode.from === "hand") {
        log(state, `${player.name}は手札の${card.name}の効果を使用した。（コスト${cost}）`)
    } else if (mode.from === "trash") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果でトラッシュの${card.name}の【アクセル】をコストを支払わずに発揮した。`)
    } else {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果でオープンした${card.name}の【アクセル】をコストを支払わずに使用した。`)
    }

    // 【アクセル】の効果発揮前に割り込む無効化（magicNegate alsoAccel:true。BS41-RV008-3・Q6617）は as:"use" のときだけ
    if (mode.as === "use") {
        const negate = findMagicNegateSource(state, pid, card, { forAccel: true })
        if (negate) {
            if (state.interactiveTargets && magicUseId !== undefined) {
                suspend(state, {
                    pid: negate.pid,
                    kind: "option",
                    prompt: `${getCard(negate.inst.cardId).name}：${card.name}の【アクセル】の効果を無効にしますか？`,
                    candidates: [],
                    options: ["無効にする"],
                    optional: true,
                    confirm: true,
                    magicNegate: {
                        casterPid: pid,
                        cardId,
                        timing: effect.timing === "flash" ? "flash" : "main",
                        targetInstanceId: undefined,
                        source: { from: "field", instanceId: negate.inst.instanceId },
                        paidCost: cost > 0,
                        triggers: { own: [], opponent: [] },
                        accel: {
                            effectId: effect.id,
                            magicUseId,
                            ...(accelFree?.summonInsteadOfTegamoto ? { summonInsteadOfTegamoto: true as const } : {}),
                            ...(repeatSource !== null ? { repeatSourceId: repeatSource.instanceId } : {}),
                            ...(input.passFlash !== undefined ? { passFlash: true as const } : {}),
                        },
                    },
                    action: { type: "noop" },
                    selfInstanceId: negate.inst.instanceId,
                })
                return
            }
            payMagicNegate(state, negate, card)
            // Q6617：無効にされた【アクセル】は手元に置かれず、トラッシュに置かれる
            if (magicUseId !== undefined) finishMagicUseOrDefer(state, magicUseId)
            if (effect.timing === "flash" && input.passFlash) input.passFlash(state, pid)
            return
        }
    }

    resolveAccelBody(state, pid, card, effect, {
        as: mode.as,
        after: mode.after,
        ...(magicUseId !== undefined ? { magicUseId } : {}),
        ...(accelFree?.summonInsteadOfTegamoto ? { summonInsteadOfTegamoto: true as const } : {}),
    })
    if (mode.as === "use") repeatAccelAfter(state, pid, cardId, effect.id, repeatSource)
    if (effect.timing === "flash" && input.passFlash) input.passFlash(state, pid)
}

// 効果からトラッシュ／オープンしたカードの【アクセル】を使用または発揮する（BS42-026-1・BS42-061-2）
const useAccelHandler: ActionHandler<"useAccel"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex } = ctx
    const player = state.players[owner]
    const cards =
        action.from === "trash"
            ? player.trashCards
            : action.from === "revealed"
              ? state.revealedCards?.cardIds ?? []
              : (unknownCondition("useAccel.from", action.from), [])

    const candidateIndices: number[] = []
    for (let i = 0; i < cards.length; i++) {
        const id = cards[i]
        if (id === undefined) continue
        if (action.from === "trash" && isTrashCardProtected(id, state, owner)) continue
        if (findOpenAccelEntry(id) === undefined) continue
        const costOverride = action.from === "trash" ? zoneCardCostAs(state, owner, getCard(id), "trash") : undefined
        if (!matchesPick(id, action.pick, costOverride, self?.cardId, state, owner)) continue
        candidateIndices.push(i)
    }

    const executeAt = (idx: number): void => {
        const cardId = cards[idx]
        if (cardId === undefined) return
        const effect = findOpenAccelEntry(cardId)
        if (!effect) return
        runAccelUse(
            state,
            owner,
            { from: action.from, as: action.as, pay: action.pay, after: action.after },
            {
                cardId,
                effect,
                ...(action.from === "revealed" ? { revealedIndex: idx } : {}),
                sourceName,
            },
        )
    }

    if (chosenCardIndex !== undefined) {
        if (candidateIndices.includes(chosenCardIndex)) executeAt(chosenCardIndex)
        return
    }

    if (candidateIndices.length === 0) return

    if (state.interactiveTargets && (action.optional === true || candidateIndices.length > 1)) {
        const verb = action.as === "use" ? "使用" : "発揮"
        const zoneLabel = action.from === "trash" ? "トラッシュの" : "オープンした"
        requestCardChoice(
            state,
            owner,
            `${sourceName}：${verb}する${zoneLabel}【アクセル】を選んでください`,
            action.from === "trash" ? "trash" : "reveal",
            candidateIndices,
            action.optional === true,
            action,
            self,
            action.optional === true,
        )
        return
    }

    executeAt(candidateIndices[0]!)
}

const handlers = {
    useAccel: useAccelHandler,
} satisfies Partial<ActionRegistry>

export default handlers
