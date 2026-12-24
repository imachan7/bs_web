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
import { payCostWithSoul, requestCardChoice, requestChoice, resolveAction } from "../EffectModules"
import { getCard, log, opponentOf, suspend } from "../GameState"
import { withEffectTax } from "../effectTax"
import { queueHandReduced } from "../fieldEventTriggers"
import { resolveMagic } from "../magic/cast"
import { beginMagicUse, finishMagicUseOrDefer } from "../magic/inUse"
import { findMagicNegateSource, payMagicNegate } from "../magic/negate"
import { bindMagicUseId } from "../magic/usedTriggers"
import { lastMovedOf, recordAccelUsed } from "../record"
import { repeatAccelAfter, takeAccelGrants } from "./accel"

export type AccelUseFrom = "hand" | "trash" | "revealed" | "opponentTrash"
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
    followUp?: EffectAction[] | undefined
}

// タイミング不問で発揮・使用できる【アクセル】節を探す（BS38-XX02 Q6162・BS42-061 Q6762）。
// 相手マジック割り込み専用（timing:"onOpponentMagicUse"）は無効化対象が無いため除外する
export function findOpenAccelEntry(cardId: string): HandActivatedDef | undefined {
    return getCard(cardId).effects.find(
        (e): e is HandActivatedDef => e.kind === "handActivated" && "pay" in e.cost && e.timing !== "onOpponentMagicUse",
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
        fromHand?: boolean
        followUp?: EffectAction[]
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
        let boundAction = bindMagicUseId(effect.action, opts.magicUseId, opts.as === "use" ? opts.summonInsteadOfTegamoto : undefined)
        if (opts.as === "use") {
            boundAction = withEffectTax(state, pid, "accel", card.cardId, boundAction, { fromHand: opts.fromHand })
        }
        resolveAction(state, pid, null, boundAction, undefined, srcColors, srcType, undefined, undefined, card.cardId, undefined, undefined, undefined, "accel")
        finishMagicUseOrDefer(state, opts.magicUseId)
        return
    }
    if (opts.after === "stay" || opts.after === "trash") {
        let body = stripTegamotoForAccel(effect.action, card.cardId, opts.as === "use")
        if (opts.as === "use") {
            body = withEffectTax(state, pid, "accel", card.cardId, body, { fromHand: opts.fromHand })
        }
        const actionToRun: EffectAction =
            opts.followUp && opts.followUp.length > 0
                ? { type: "sequence", actions: [body, ...opts.followUp] }
                : body
        resolveAction(state, pid, null, actionToRun, undefined, srcColors, srcType, undefined, undefined, card.cardId, undefined, undefined, undefined, "accel")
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
    if (mode.from === "revealed" && (input.revealedIndex === undefined || (mode.after !== "asPrinted" && mode.after !== "trash"))) {
        unknownCondition("runAccelUse.revealed", `${mode.after}` as never)
        return
    }
    if (mode.from === "trash" && mode.after !== "stay" && !(mode.after === "asPrinted" && input.handIndex !== undefined)) {
        unknownCondition("runAccelUse.trash", `${mode.after}` as never)
        return
    }
    if (mode.from === "opponentTrash" && mode.after !== "stay") {
        unknownCondition("runAccelUse.opponentTrash", `${mode.after}` as never)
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
        accelFree = mode.from === "hand" ? findAccelFreeGrant(state, pid, card, "hand") : null
        cost = handAbilityEffectiveCost(state, pid, effect.cost.pay, effect.cost.reduction, card, mode.from)
        payCostWithSoul(state, pid, cost, input.paySources, 0, input.paySoulCoreFromReserve)
    } else if (mode.pay !== "free") {
        unknownCondition("runAccelUse.pay", mode.pay)
        return
    }

    const repeatSource = mode.as === "use" ? takeAccelGrants(state, pid, card, accelFree) : null

    if (mode.from === "hand") {
        player.hand.splice(input.handIndex!, 1)
        queueHandReduced(state, pid, 1)
    } else if (mode.from === "trash" && mode.after === "asPrinted") {
        player.trashCards.splice(input.handIndex!, 1)
    } else if (mode.from === "revealed") {
        state.revealedCards?.cardIds.splice(input.revealedIndex!, 1)
        // Q6757：発揮と同時に手元に置かずに破棄する（1枚に【アクセル】が2つあっても1つだけ発揮）
        if (mode.after === "trash") player.trashCards.push(cardId)
    } else if (mode.from !== "trash" && mode.from !== "opponentTrash") {
        unknownCondition("runAccelUse.from", mode.from)
        return
    }

    // after:"asPrinted" のときは解決し終えるまで使用中（手元へ行かなければ finishMagicUseOrDefer でトラッシュへ。Q998・Q1006）
    const magicUseId = mode.after === "asPrinted" ? beginMagicUse(state, pid, cardId) : undefined
    if (mode.as === "use") recordAccelUsed(state, pid)

    if (mode.from === "hand") {
        log(state, `${player.name}は手札の${card.name}の効果を使用した。（コスト${cost}）`)
    } else if (mode.from === "trash" && mode.after === "asPrinted") {
        log(state, `${player.name}はトラッシュの${card.name}の【アクセル】を使用した。（コスト${cost}）`)
    } else if (mode.from === "trash") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果でトラッシュの${card.name}の【アクセル】をコストを支払わずに発揮した。`)
    } else if (mode.from === "opponentTrash") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果で相手のトラッシュの${card.name}の【アクセル】をコストを支払わずに発揮した。`)
    } else if (mode.after === "trash") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果でオープンした${card.name}の【アクセル】をコストを支払わずに発揮し、破棄した。`)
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
        fromHand: mode.from === "hand",
        ...(input.followUp !== undefined ? { followUp: input.followUp } : {}),
    })
    if (mode.as === "use") repeatAccelAfter(state, pid, cardId, effect.id, repeatSource)
    if (effect.timing === "flash" && input.passFlash) input.passFlash(state, pid)
}

// 相手のトラッシュのカード（マジックまたは【アクセル】）を発揮する（BS42-071-2・3。Q6779〜Q6781）。
// バースト効果は対象外。効果の持ち主は自分・色は相手のカードの色。カードは相手のトラッシュに残る
function handleOpponentTrashResolve(
    ctx: Parameters<ActionHandler<"useAccel">>[0],
    action: Extract<EffectAction, { type: "useAccel" }>,
): void {
    const { state, owner, self, sourceName, chosenOption } = ctx
    const player = state.players[owner]
    const oppTrash = state.players[opponentOf(owner)].trashCards

    const resolveCard = (cardId: string, chosenTiming?: "main" | "flash"): void => {
        const card = getCard(cardId)
        const accel = findOpenAccelEntry(cardId)
        const hasMain = action.includeMagic === true && card.effects.some((e) => e.kind === "magic" && e.timing === "main")
        const hasFlash = action.includeMagic === true && card.effects.some((e) => e.kind === "magic" && e.timing === "flash")
        if (chosenTiming !== undefined) {
            log(state, `${player.name}は${sourceName}の効果で相手のトラッシュの${card.name}の${chosenTiming === "flash" ? "フラッシュ" : "メイン"}効果をコストを支払わずに発揮した。`)
            resolveMagic(state, owner, cardId, chosenTiming, undefined, false, undefined, undefined, false)
            return
        }
        if (accel) {
            runAccelUse(
                state,
                owner,
                { from: "opponentTrash", as: action.as, pay: action.pay, after: action.after },
                { cardId, effect: accel, sourceName },
            )
            return
        }
        if (hasFlash || hasMain) {
            const timing = hasFlash ? "flash" : "main"
            log(state, `${player.name}は${sourceName}の効果で相手のトラッシュの${card.name}の${timing === "flash" ? "フラッシュ" : "メイン"}効果をコストを支払わずに発揮した。`)
            resolveMagic(state, owner, cardId, timing, undefined, false, undefined, undefined, false)
        }
    }

    // 確認・メイン/フラッシュ選択からの再開
    if (action.pendingCardIds !== undefined && action.pendingCardIds.length > 0) {
        const cardId = action.pendingCardIds[0]!
        if (chosenOption === "メイン効果を発揮") {
            resolveCard(cardId, "main")
        } else if (chosenOption === "フラッシュ効果を発揮") {
            resolveCard(cardId, "flash")
        } else if (chosenOption === "発揮する") {
            resolveCard(cardId)
        } else {
            log(state, `${player.name}は${getCard(cardId).name}の効果を発揮しなかった。`)
        }
        return
    }

    const candidates: string[] = []
    const pool = action.lastMovedOnly === true ? lastMovedOf(state) : oppTrash
    for (const id of pool) {
        if (action.lastMovedOnly === true && !oppTrash.includes(id)) continue
        const c = getCard(id)
        const hasAccel = findOpenAccelEntry(id) !== undefined
        const hasMagic = action.includeMagic === true && c.effects.some((e) => e.kind === "magic" && (e.timing === "main" || e.timing === "flash"))
        if (!hasAccel && !hasMagic) continue
        if (!matchesPick(id, action.pick, undefined, self?.cardId, state, owner)) continue
        candidates.push(id)
    }
    if (candidates.length === 0) return

    const cardId = candidates[0]!
    const card = getCard(cardId)
    const hasMain = action.includeMagic === true && card.effects.some((e) => e.kind === "magic" && e.timing === "main")
    const hasFlash = action.includeMagic === true && card.effects.some((e) => e.kind === "magic" && e.timing === "flash")

    if (state.interactiveTargets && (action.optional === true || (hasMain && hasFlash))) {
        const options = hasMain && hasFlash ? ["メイン効果を発揮", "フラッシュ効果を発揮"] : ["発揮する"]
        requestChoice(
            state,
            owner,
            `${sourceName}：破棄した${card.name}の効果を発揮しますか？`,
            [],
            action.optional === true,
            { ...action, pendingCardIds: [cardId] },
            self,
            "option",
            options,
        )
        return
    }

    resolveCard(cardId)
}

// 効果からトラッシュ／オープンしたカード／相手トラッシュの【アクセル】を使用または発揮する（BS42-026-1・061-2・059-1・071-2）
const useAccelHandler: ActionHandler<"useAccel"> = (ctx, action) => {
    if (action.from === "opponentTrash") {
        handleOpponentTrashResolve(ctx, action)
        return
    }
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

    const executeAt = (idx: number, hasMore: boolean): void => {
        const cardId = cards[idx]
        if (cardId === undefined) return
        const effect = findOpenAccelEntry(cardId)
        if (!effect) return
        const followUp: EffectAction[] | undefined = hasMore ? [{ type: "settleDerived" }, action] : undefined
        runAccelUse(
            state,
            owner,
            { from: action.from, as: action.as, pay: action.pay, after: action.after },
            {
                cardId,
                effect,
                ...(action.from === "revealed" ? { revealedIndex: idx } : {}),
                sourceName,
                ...(followUp !== undefined ? { followUp } : {}),
            },
        )
    }

    if (chosenCardIndex !== undefined) {
        if (candidateIndices.includes(chosenCardIndex)) {
            executeAt(chosenCardIndex, action.all === true && candidateIndices.length > 1)
        }
        return
    }

    if (candidateIndices.length === 0) return

    if (state.interactiveTargets && (action.optional === true || candidateIndices.length > 1)) {
        const verb = action.as === "use" ? "使用" : "発揮"
        const zoneLabel = action.from === "trash" ? "トラッシュの" : "オープンした"
        const prompt =
            action.all === true
                ? `${sourceName}：最初に${verb}する${zoneLabel}【アクセル】を選んでください`
                : `${sourceName}：${verb}する${zoneLabel}【アクセル】を選んでください`
        requestCardChoice(
            state,
            owner,
            prompt,
            action.from === "trash" ? "trash" : "reveal",
            candidateIndices,
            action.optional === true,
            action,
            self,
            action.optional === true,
        )
        return
    }

    executeAt(candidateIndices[0]!, action.all === true && candidateIndices.length > 1)
}

const handlers = {
    useAccel: useAccelHandler,
} satisfies Partial<ActionRegistry>

export default handlers
