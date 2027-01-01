// 【アクセル】の共通実行（BS42_PARTS.md §1）。
// 出どころ（from）・扱い（as）・コスト支払い（pay）・解決後の扱い（after）の4軸を必ず明示して受け取り、
// 手札からの通常使用（doUseHandAbility）も効果からの使用／発揮（useAccel）も同じ手順を通す。
import { FROM_HAND, tegamotoUseFrom, type UseFrom } from "../../../../shared/rules/handCardTax"
import { flashEffectDenied } from "../../../../shared/rules/flashUse"
import { chargeEffectFlashUse } from "../flashUseTax"
import { notifyTrashGained } from "../rebirth"
import { accelEffectiveColors, findAccelFreeGrant, handAbilityEffectiveCost, hasMagicBanAll, oncePerTurnMagicLimitReached, zoneCardCostAs } from "../../../../shared/cost"
import { noteCoverage } from "../../../../shared/coverage"
import { accelNeedsCostDenial, accelOf, isTrashCardProtected, battlers, trashCardEffectsDisabled } from "../../../../shared/rules"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { unknownCondition } from "../../../../shared/unknownCondition"
import type { CardData, CardInstance, EffectAction, EffectDef, GameState, PaySource, PlayerId } from "../../type"
import type { AccelUseAfter, AccelUseAs, AccelUsePay, UseAccelAction } from "../../types/effectActionAccel"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { payCostWithSoul, refreshLevelAsOverrides, requestCardChoice, requestChoice, resolveAction } from "../EffectModules"
import { returnSpiritToTegamoto } from "../bounce"
import { getCard, log, opponentOf, suspend } from "../GameState"
import { withEffectTax } from "../effectTax"
import { queueHandReduced } from "../fieldEventTriggers"
import { takeFromTrash } from "../zones/trash"
import { resolveMagic } from "../magic/cast"
import { beginMagicUse, finishMagicUseOrDefer } from "../magic/inUse"
import { afterHandNegateSummon, findMagicNegateSource, magicNegateChoiceSource, magicNegateOptions, magicNegateSourceName, payMagicNegate } from "../magic/negate"
import { bindMagicUseId } from "../magic/usedTriggers"
import { lastMovedOf, recordAccelUsed, recordOncePerTurnByName } from "../record"
import { repeatAccelAfter, takeAccelGrants } from "./accel"

export type AccelUseFrom = "hand" | "trash" | "revealed" | "opponentTrash" | "field" | "tegamoto"
export type { AccelUseAs, AccelUsePay, AccelUseAfter }

export interface AccelUseMode {
    from: AccelUseFrom
    as: AccelUseAs
    // { prepaid }＝支払い元選択で支払い済み（F47-27。オープン【アクセル】の発揮。コストは支払った数）
    pay: AccelUsePay | { prepaid: number }
    after: AccelUseAfter
}

export type HandActivatedDef = Extract<EffectDef, { kind: "handActivated" }>

export interface AccelUseInput {
    cardId: string
    effect: HandActivatedDef
    handIndex?: number | undefined
    revealedIndex?: number | undefined
    fieldInstanceId?: string | undefined
    paySources?: PaySource[] | undefined
    paySoulCoreFromReserve?: boolean | undefined
    passFlash?: ((state: GameState, pid: PlayerId) => void) | undefined
    sourceName?: string | undefined
    followUp?: EffectAction[] | undefined
}

// タイミング不問で発揮・使用できる【アクセル】節を探す（BS38-XX02 Q6162・BS42-061 Q6762）。
// 相手マジック割り込み専用（timing:"onOpponentMagicUse"）と【チェンジ】は除外する
export function openAccelEntries(cardId: string): HandActivatedDef[] {
    return getCard(cardId).effects.filter(
        (e): e is HandActivatedDef =>
            e.kind === "handActivated" && "pay" in e.cost && e.timing !== "onOpponentMagicUse" && e.action.type !== "change",
    )
}

export function findOpenAccelEntry(cardId: string): HandActivatedDef | undefined {
    return openAccelEntries(cardId)[0]
}

// 効果から使う・発揮する側の候補はこちら。フラッシュ効果を使えない間はフラッシュの【アクセル】を外す
export function usableAccelEntries(state: GameState, pid: PlayerId, cardId: string): HandActivatedDef[] {
    return openAccelEntries(cardId).filter((e) => !flashEffectDenied(state, pid, e.timing))
}

export function findUsableAccelEntry(state: GameState, pid: PlayerId, cardId: string): HandActivatedDef | undefined {
    return usableAccelEntries(state, pid, cardId)[0]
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

// フィールドのスピリット/ブレイヴの【アクセル】を解決するときの本文変換（BS42-X05-2）。
// ・to:"tegamoto" → 場の個体をオープンして手元に置く（Q6819）
// ・to:"summonFree"（およびそれを then に持つ pay）→ すでに場にあるため召喚もコスト支払いも行わず場に留まる（Q6823）
function containsSummonInsteadOfTegamoto(action: EffectAction): boolean {
    if (action.type === "redirectUsedMagic") return action.to === "summonFree"
    if (action.type === "sequence" || action.type === "simultaneous") return action.actions.some(containsSummonInsteadOfTegamoto)
    return false
}

function bindFieldAccelAction(action: EffectAction, instanceId: string, cardId: string, fireActivated: boolean): EffectAction {
    if (action.type === "redirectUsedMagic") {
        if (action.to === "tegamoto") {
            return { type: "returnFieldAccelToTegamoto", instanceId, cardId, ...(fireActivated ? { fireActivated: true as const } : {}) }
        }
        return { type: "noop" }
    }
    if (action.type === "pay") {
        if (containsSummonInsteadOfTegamoto(action.then)) return { type: "noop" }
        return { ...action, then: bindFieldAccelAction(action.then, instanceId, cardId, fireActivated) }
    }
    if (action.type === "sequence" || action.type === "simultaneous") {
        return { ...action, actions: action.actions.map((a) => bindFieldAccelAction(a, instanceId, cardId, fireActivated)) }
    }
    if (action.type === "if") {
        return {
            ...action,
            then: bindFieldAccelAction(action.then, instanceId, cardId, fireActivated),
            ...(action.else !== undefined ? { else: bindFieldAccelAction(action.else, instanceId, cardId, fireActivated) } : {}),
        }
    }
    if (action.type === "chooseActionMode") {
        return {
            ...action,
            modes: action.modes.map((m) => ({ ...m, actions: m.actions.map((a) => bindFieldAccelAction(a, instanceId, cardId, fireActivated)) })),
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
        fieldInstanceId?: string
        summonInsteadOfTegamoto?: true
        from?: UseFrom | undefined // 使うカードの場所（手札・手元の税の判定。トラッシュ等は undefined）
        followUp?: EffectAction[]
    },
): void {
    // 無色化（ownMagicColorless target:"accel"）は「使用」に関する効果のため as:"use" のときだけ適用（Q6716）
    const srcColors = opts.as === "use" ? accelEffectiveColors(state, pid, card) : card.colors
    const srcType = effect.asSpiritEffect ? "spirit" : card.type
    state.resumeEffectDefId = effect.id // 選択の画面が、その効果の文だけを出す
    if (opts.after === "asPrinted") {
        if (opts.fieldInstanceId !== undefined) {
            const boundAction = bindFieldAccelAction(effect.action, opts.fieldInstanceId, card.cardId, opts.as === "use")
            resolveAction(state, pid, null, boundAction, undefined, srcColors, srcType, undefined, undefined, card.cardId, undefined, undefined, undefined, "accel")
            return
        }
        if (opts.magicUseId === undefined) {
            unknownCondition("resolveAccelBody.magicUseId", "undefined" as never)
            return
        }
        // 本文に「〜することで」がある場合は確認を出して断れるようにするため、markPayConfirmed は掛けない（Q1006）
        let boundAction = bindMagicUseId(effect.action, opts.magicUseId, opts.as === "use" ? opts.summonInsteadOfTegamoto : undefined)
        if (opts.as === "use") {
            boundAction = withEffectTax(state, pid, "accel", card.cardId, boundAction, { from: opts.from, flashTimingUse: Boolean(state.battle && state.isFlashTiming) })
        }
        resolveAction(state, pid, null, boundAction, undefined, srcColors, srcType, undefined, undefined, card.cardId, undefined, undefined, undefined, "accel")
        finishMagicUseOrDefer(state, opts.magicUseId)
        return
    }
    if (opts.after === "stay" || opts.after === "trash") {
        let body = stripTegamotoForAccel(effect.action, card.cardId, opts.as === "use")
        if (opts.as === "use") {
            body = withEffectTax(state, pid, "accel", card.cardId, body, { from: opts.from, flashTimingUse: Boolean(state.battle && state.isFlashTiming) })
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
    // from:"revealed" で revealedIndex が無い形は、宣言時点で公開ゾーンから抜き済みの札
    // （F47-27。オープン【アクセル】。after:"asPrinted" だけ）
    if (mode.from === "revealed" && (mode.after !== "asPrinted" && mode.after !== "trash" || (input.revealedIndex === undefined && mode.after !== "asPrinted"))) {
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
    if (mode.from === "tegamoto" && mode.after !== "stay") {
        unknownCondition("runAccelUse.tegamoto", `${mode.after}` as never)
        return
    }
    if (mode.from === "field" && input.fieldInstanceId === undefined) {
        unknownCondition("runAccelUse.fieldInstanceId", "undefined" as never)
        return
    }

    const player = state.players[pid]
    const card = getCard(cardId)
    if (mode.as === "use" && oncePerTurnMagicLimitReached(state, pid, "accel")) {
        log(state, `${card.name}：このターンはすでにマジックカード/【アクセル】を使用しているため使用できません。`)
        return
    }
    if (mode.as === "use" && hasMagicBanAll(state, pid, "accel", mode.from === "hand")) {
        log(state, `${card.name}：効果により、手札の【アクセル】を使用できません。`)
        return
    }
    noteCoverage(effect, "handActivated")

    let accelFree: ReturnType<typeof findAccelFreeGrant> = null
    let cost = 0
    if (typeof mode.pay === "object") {
        cost = mode.pay.prepaid
        const needsCostError = accelNeedsCostDenial(card, cost)
        if (needsCostError) {
            log(state, `${card.name}：${needsCostError}`)
            return
        }
    } else if (mode.pay === "printed") {
        if (!("pay" in effect.cost)) {
            unknownCondition("runAccelUse.pay", "printed_without_pay" as never)
            return
        }
        accelFree = mode.from === "hand" ? findAccelFreeGrant(state, pid, card, "hand") : null
        cost = handAbilityEffectiveCost(state, pid, effect.cost.pay, effect.cost.reduction, card, mode.from)
        const needsCostError = accelNeedsCostDenial(card, cost)
        if (needsCostError) {
            log(state, `${card.name}：${needsCostError}`)
            return
        }
        payCostWithSoul(state, pid, cost, input.paySources, 0, input.paySoulCoreFromReserve)
    } else if (mode.pay === "free") {
        const needsCostError = accelNeedsCostDenial(card, 0)
        if (needsCostError) {
            log(state, `${card.name}：${needsCostError}`)
            return
        }
    } else {
        unknownCondition("runAccelUse.pay", mode.pay)
        return
    }

    const repeatSource = mode.as === "use" ? takeAccelGrants(state, pid, card, accelFree) : null

    if (mode.from === "hand") {
        player.hand.splice(input.handIndex!, 1)
        queueHandReduced(state, pid, 1)
    } else if (mode.from === "trash" && mode.after === "asPrinted") {
        takeFromTrash(state, pid, input.handIndex!, "rule")
    } else if (mode.from === "revealed") {
        if (input.revealedIndex !== undefined) state.revealedCards?.cardIds.splice(input.revealedIndex, 1)
        // Q6757：発揮と同時に手元に置かずに破棄する（1枚に【アクセル】が2つあっても1つだけ発揮）
        if (mode.after === "trash") {
            player.trashCards.push(cardId)
            notifyTrashGained(state, pid, [cardId])
        }
    } else if (mode.from !== "trash" && mode.from !== "opponentTrash" && mode.from !== "field" && mode.from !== "tegamoto") {
        unknownCondition("runAccelUse.from", mode.from)
        return
    }

    // after:"asPrinted" のときは解決し終えるまで使用中（手元へ行かなければ finishMagicUseOrDefer でトラッシュへ。Q998・Q1006）。
    // フィールドの個体は場に残したまま解決し、最後に returnFieldAccelToTegamoto で手元へ送る（Q6819）
    const magicUseId = mode.after === "asPrinted" && mode.from !== "field" ? beginMagicUse(state, pid, cardId, mode.from === "trash" ? { fromTrash: true } : undefined) : undefined
    if (mode.as === "use") {
        recordAccelUsed(state, pid)
        if (effect.oncePerTurnByName) recordOncePerTurnByName(state, pid, card.name, effect.timing)
    }

    if (mode.from === "hand") {
        if (mode.as === "resolve") {
            log(state, `${player.name}は${input.sourceName ?? "効果"}の効果で手札の${card.name}の【アクセル】をコストを支払わずに発揮した。`)
        } else {
            log(state, `${player.name}は手札の${card.name}の効果を使用した。（コスト${cost}）`)
        }
    } else if (mode.from === "trash" && mode.after === "asPrinted") {
        log(state, `${player.name}はトラッシュの${card.name}の【アクセル】を使用した。（コスト${cost}）`)
    } else if (mode.from === "field") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果でフィールドの${card.name}の【アクセル】をコストを支払わずに発揮した。`)
    } else if (mode.from === "trash") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果でトラッシュの${card.name}の【アクセル】をコストを支払わずに発揮した。`)
    } else if (mode.from === "opponentTrash") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果で相手のトラッシュの${card.name}の【アクセル】をコストを支払わずに発揮した。`)
    } else if (mode.from === "tegamoto") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果で手元の${card.name}の【アクセル】をコストを支払わずに発揮した。`)
    } else if (mode.after === "trash") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果でオープンした${card.name}の【アクセル】をコストを支払わずに発揮し、破棄した。`)
    } else if (mode.pay === "free") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果でオープンした${card.name}の【アクセル】をコストを支払わずに使用した。`)
    } else {
        log(state, `${player.name}はオープンした${card.name}の【アクセル】を使用した。（コスト${cost}）`)
    }

    // 【アクセル】の効果発揮前に割り込む無効化（magicNegate alsoAccel:true。BS41-RV008-3・Q6617／handUseNegate：BS47-X09・BS49-X05）は as:"use" のときだけ
    if (mode.as === "use") {
        const negate = findMagicNegateSource(state, pid, card, { forAccel: true, useZone: mode.from === "hand" ? "hand" : mode.from === "tegamoto" ? "tegamoto" : undefined, isFlash: effect.timing === "flash" })
        if (negate) {
            if (state.interactiveTargets && magicUseId !== undefined) {
                suspend(state, {
                    pid: negate.pid,
                    kind: "option",
                    prompt: `${magicNegateSourceName(negate)}：${card.name}の【アクセル】の効果を無効にしますか？`,
                    candidates: [],
                    options: magicNegateOptions(negate),
                    optional: true,
                    confirm: true,
                    magicNegate: {
                        casterPid: pid,
                        cardId,
                        timing: effect.timing === "flash" ? "flash" : "main",
                        targetInstanceId: undefined,
                        source: magicNegateChoiceSource(negate),
                        paidCost: cost > 0,
                        triggers: { own: [], opponent: [] },
                        ...(mode.from === "hand" || mode.from === "tegamoto" ? { useZone: mode.from } : {}),
                        accel: {
                            effectId: effect.id,
                            magicUseId,
                            ...(accelFree?.summonInsteadOfTegamoto ? { summonInsteadOfTegamoto: true as const } : {}),
                            ...(repeatSource !== null ? { repeatSourceId: repeatSource.instanceId } : {}),
                            ...(input.passFlash !== undefined ? { passFlash: true as const } : {}),
                        },
                    },
                    action: { type: "noop" },
                    selfInstanceId: negate.from === "field" ? negate.inst.instanceId : null,
                })
                return
            }
            payMagicNegate(state, negate, card)
            // Q6617：無効にされた【アクセル】は手元に置かれず、トラッシュに置かれる
            if (magicUseId !== undefined) finishMagicUseOrDefer(state, magicUseId)
            if (effect.timing === "flash" && input.passFlash) input.passFlash(state, pid)
            afterHandNegateSummon(state, negate)
            return
        }
    }

    resolveAccelBody(state, pid, card, effect, {
        as: mode.as,
        after: mode.after,
        ...(magicUseId !== undefined ? { magicUseId } : {}),
        ...(mode.from === "field" && input.fieldInstanceId !== undefined ? { fieldInstanceId: input.fieldInstanceId } : {}),
        ...(accelFree?.summonInsteadOfTegamoto ? { summonInsteadOfTegamoto: true as const } : {}),
        from: mode.from === "hand" ? FROM_HAND : mode.from === "tegamoto" ? tegamotoUseFrom(false, cardId) : undefined,
        ...(input.followUp !== undefined ? { followUp: input.followUp } : {}),
    })
    if (mode.as === "use") repeatAccelAfter(state, pid, cardId, effect.id, repeatSource)
    if (effect.timing === "flash" && input.passFlash) input.passFlash(state, pid)
}

// 相手または自分のトラッシュのカード（マジックまたは【アクセル】）を発揮する（BS42-071-2・3・CB09-043-2。Q6779〜Q6781）。
// バースト効果は対象外。効果の持ち主は自分・色は対象カードの色。カードはトラッシュに残る（placeSelfOnField 等の効果で移動する場合を除く）
function handleOpponentTrashResolve(
    ctx: Parameters<ActionHandler<"useAccel">>[0],
    action: Extract<EffectAction, { type: "useAccel" }>,
    trashOwner: PlayerId = opponentOf(ctx.owner),
): void {
    const { state, owner, self, sourceName, chosenOption } = ctx
    const player = state.players[owner]
    const trash = state.players[trashOwner].trashCards
    const isOwnTrash = trashOwner === owner
    const ownerLabel = isOwnTrash ? "自分の" : "相手の"

    const resolveCard = (cardId: string, chosenTiming?: "main" | "flash"): void => {
        const card = getCard(cardId)
        const accel = findUsableAccelEntry(state, owner, cardId)
        const hasMain = action.includeMagic === true && card.effects.some((e) => e.kind === "magic" && e.timing === "main")
        const hasFlash = action.includeMagic === true && card.effects.some((e) => e.kind === "magic" && e.timing === "flash") && !flashEffectDenied(state, owner, "flash")
        if (chosenTiming !== undefined) {
            if (chosenTiming === "flash") {
                const tax = chargeEffectFlashUse(state, owner, {
                    paid: action.flashTaxPaid === true,
                    again: { ...action, pendingCardIds: [cardId], flashTaxPaid: true, flashTaxTiming: "flash" },
                    selfInstanceId: self ? self.instanceId : null,
                    sourceCardId: cardId,
                })
                if (tax !== "go") return
            }
            log(state, `${player.name}は${sourceName}の効果で${ownerLabel}トラッシュの${card.name}の${chosenTiming === "flash" ? "フラッシュ" : "メイン"}効果をコストを支払わずに発揮した。`)
            resolveMagic(state, owner, cardId, chosenTiming, undefined, false, undefined, undefined, false)
            return
        }
        if (accel) {
            if (accel.timing === "flash") {
                const tax = chargeEffectFlashUse(state, owner, {
                    paid: action.flashTaxPaid === true,
                    again: { ...action, pendingCardIds: [cardId], flashTaxPaid: true },
                    selfInstanceId: self ? self.instanceId : null,
                    sourceCardId: cardId,
                })
                if (tax !== "go") return
            }
            runAccelUse(
                state,
                owner,
                { from: isOwnTrash ? "trash" : "opponentTrash", as: action.as, pay: action.pay, after: action.after },
                { cardId, effect: accel, sourceName },
            )
            return
        }
        if (hasFlash || hasMain) {
            const timing = hasFlash ? "flash" : "main"
            if (timing === "flash") {
                const tax = chargeEffectFlashUse(state, owner, {
                    paid: action.flashTaxPaid === true,
                    again: { ...action, pendingCardIds: [cardId], flashTaxPaid: true, flashTaxTiming: "flash" },
                    selfInstanceId: self ? self.instanceId : null,
                    sourceCardId: cardId,
                })
                if (tax !== "go") return
            }
            log(state, `${player.name}は${sourceName}の効果で${ownerLabel}トラッシュの${card.name}の${timing === "flash" ? "フラッシュ" : "メイン"}効果をコストを支払わずに発揮した。`)
            resolveMagic(state, owner, cardId, timing, undefined, false, undefined, undefined, false)
        }
    }

    const askTimingOrResolve = (cardId: string): void => {
        const card = getCard(cardId)
        const hasMain = action.includeMagic === true && card.effects.some((e) => e.kind === "magic" && e.timing === "main")
        const hasFlash = action.includeMagic === true && card.effects.some((e) => e.kind === "magic" && e.timing === "flash") && !flashEffectDenied(state, owner, "flash")
        if (state.interactiveTargets && (action.optional === true || (hasMain && hasFlash))) {
            const options = hasMain && hasFlash ? ["メイン効果を発揮", "フラッシュ効果を発揮"] : ["発揮する"]
            const prompt = isOwnTrash
                ? `${sourceName}：自分のトラッシュの${card.name}の効果を発揮しますか？`
                : `${sourceName}：破棄した${card.name}の効果を発揮しますか？`
            requestChoice(
                state,
                owner,
                prompt,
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

    // 確認・カード選択・メイン/フラッシュ選択からの再開
    if (action.pendingCardIds !== undefined && action.pendingCardIds.length > 0) {
        if (action.pendingCardIds.length >= 2) {
            if (chosenOption === undefined) return
            const n = Number(/^(\d+)\./.exec(chosenOption)?.[1] ?? "0")
            const pickedId = action.pendingCardIds[n - 1]
            if (pickedId !== undefined) askTimingOrResolve(pickedId)
            return
        }
        const cardId = action.pendingCardIds[0]!
        if (action.flashTaxPaid === true) {
            resolveCard(cardId, action.flashTaxTiming)
            return
        }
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
    const pool = action.lastMovedOnly === true ? lastMovedOf(state) : trash
    for (const id of pool) {
        if (action.lastMovedOnly === true && !trash.includes(id)) continue
        // Q6779：トラッシュにあるカードの効果を使えない間・トラッシュで相手の効果を受けないカードは発揮できない
        if (isTrashCardProtected(id, state, trashOwner, owner, ctx.sourceCardId ?? self?.cardId ?? null) || trashCardEffectsDisabled(state, id, trashOwner)) continue
        const c = getCard(id)
        const hasAccel = findUsableAccelEntry(state, owner, id) !== undefined && !(action.pay === "free" && accelNeedsCostDenial(c, 0) !== null)
        const hasMagic = action.includeMagic === true && c.effects.some((e) => e.kind === "magic" && (e.timing === "main" || (e.timing === "flash" && !flashEffectDenied(state, owner, e.timing))))
        if (!hasAccel && !hasMagic) continue
        const costOverride = isOwnTrash ? zoneCardCostAs(state, owner, c, "trash") : undefined
        if (!matchesPick(id, action.pick, costOverride, self?.cardId, state, owner)) continue
        candidates.push(id)
    }
    if (candidates.length === 0) return

    // 同名だけのときはカード選択を聞かない
    const uniqueCandidates: string[] = []
    const seenNames = new Set<string>()
    for (const id of candidates) {
        const name = getCard(id).name
        if (seenNames.has(name)) continue
        seenNames.add(name)
        uniqueCandidates.push(id)
    }

    if (state.interactiveTargets && uniqueCandidates.length >= 2) {
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：${ownerLabel}トラッシュから効果を発揮するカードを選んでください`,
            candidates: [],
            options: uniqueCandidates.map((id, i) => `${i + 1}. ${getCard(id).name}`),
            optionCards: uniqueCandidates.map((id) => ({ cardId: id, zone: "trash" as const })),
            optional: action.optional === true,
            action: { ...action, pendingCardIds: uniqueCandidates },
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }

    askTimingOrResolve(uniqueCandidates[0]!)
}

// 手札のカードの【アクセル】。与えられた分（BS42-XX01-3）も数える
function handAccelEntry(state: GameState, pid: PlayerId, cardId: string): HandActivatedDef | undefined {
    return accelOf(state, pid, cardId, "hand").find((e) => e.timing !== "onOpponentMagicUse" && !flashEffectDenied(state, pid, e.timing))
}

type HandOrFieldAccelCandidate =
    | { kind: "hand"; index: number; cardId: string; key: string }
    | { kind: "field"; instanceId: string; cardId: string; key: string }

function handOrFieldAccelCandidates(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: UseAccelAction,
): HandOrFieldAccelCandidate[] {
    const player = state.players[owner]
    const out: HandOrFieldAccelCandidate[] = []
    if (action.from === "handOrField") {
        for (let i = 0; i < player.hand.length; i++) {
            const id = player.hand[i]
            if (id === undefined) continue
            if (handAccelEntry(state, owner, id) === undefined) continue
            if (action.pay === "free" && accelNeedsCostDenial(getCard(id), 0) !== null) continue
            if (!matchesPick(id, action.pick, zoneCardCostAs(state, owner, getCard(id), "hand"), self?.cardId, state, owner)) continue
            out.push({ kind: "hand", index: i, cardId: id, key: `hand:${i}:${id}` })
        }
    }
    // フィールドのスピリット（単体・合体・スピリット状態のブレイヴ）と合体中のブレイヴが対象。
    // 煌臨元カード（kourinOrigins）は対象外（Q6820）
    for (const inst of [...player.field.spirits, ...player.field.combinedBraves]) {
        if (findUsableAccelEntry(state, owner, inst.cardId) === undefined) continue
        if (action.pay === "free" && accelNeedsCostDenial(getCard(inst.cardId), 0) !== null) continue
        if (!matchesPick(inst.cardId, action.pick, undefined, self?.cardId, state, owner)) continue
        out.push({ kind: "field", instanceId: inst.instanceId, cardId: inst.cardId, key: `field:${inst.instanceId}:${inst.cardId}` })
    }
    return out
}

// 手元のうち、lastMovedOnly なら直前の移動で末尾に置かれたカードだけの添字を返す（前から手元にある同名は選ばない。SJ17-10）
function tegamotoPoolIndices(tegamoto: readonly string[], lastMoved: readonly string[], lastMovedOnly: boolean): number[] {
    if (!lastMovedOnly) return tegamoto.map((_, i) => i)
    const remaining = [...lastMoved]
    const indices: number[] = []
    for (let i = tegamoto.length - 1; i >= 0 && remaining.length > 0; i--) {
        const hit = remaining.indexOf(tegamoto[i]!)
        if (hit >= 0) {
            remaining.splice(hit, 1)
            indices.unshift(i)
        }
    }
    return indices
}

// pay のコストとして useAccel が成立するか（BS42-X05-2）
export function useAccelViable(state: GameState, owner: PlayerId, self: CardInstance | null, action: UseAccelAction): boolean {
    if (action.as === "use" && oncePerTurnMagicLimitReached(state, owner, "accel")) return false
    if (action.from === "handOrField" || action.from === "field") {
        return handOrFieldAccelCandidates(state, owner, self, action).length > 0
    }
    if (action.from === "tegamoto") {
        const tegamoto = state.players[owner].tegamoto
        const indices = tegamotoPoolIndices(tegamoto, lastMovedOf(state), action.lastMovedOnly === true)
        return indices.some((i) => {
            const id = tegamoto[i]!
            if (findUsableAccelEntry(state, owner, id) === undefined) return false
            if (action.pay === "free" && accelNeedsCostDenial(getCard(id), 0) !== null) return false
            return matchesPick(id, action.pick, undefined, self?.cardId, state, owner)
        })
    }
    const cards = action.from === "trash" ? state.players[owner].trashCards : state.revealedCards?.cardIds ?? []
    return cards.some((id) => {
        if (action.from === "trash" && (isTrashCardProtected(id, state, owner, owner, self?.cardId ?? null) || trashCardEffectsDisabled(state, id, owner))) return false
        const c = getCard(id)
        const hasAccel = findUsableAccelEntry(state, owner, id) !== undefined && !(action.pay === "free" && accelNeedsCostDenial(c, 0) !== null)
        const hasMagic = action.from === "trash" && action.includeMagic === true && c.effects.some((e) => e.kind === "magic" && (e.timing === "main" || (e.timing === "flash" && !flashEffectDenied(state, owner, e.timing))))
        if (!hasAccel && !hasMagic) return false
        const costOverride = action.from === "trash" ? zoneCardCostAs(state, owner, c, "trash") : undefined
        return matchesPick(id, action.pick, costOverride, self?.cardId, state, owner)
    })
}

// フィールドの【アクセル】発揮後、そのスピリット/ブレイヴをオープンして手元に置く（Q6819）
const returnFieldAccelToTegamotoHandler: ActionHandler<"returnFieldAccelToTegamoto"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    const player = state.players[owner]
    const spirit = player.field.spirits.find((s) => s.instanceId === action.instanceId)
    if (spirit) {
        if (returnSpiritToTegamoto(state, owner, spirit, sourceName) && action.fireActivated === true) {
            ctx.resolve({ type: "accelActivated", cardId: action.cardId })
        }
        return
    }
    const braveIdx = player.field.combinedBraves.findIndex((b) => b.instanceId === action.instanceId)
    if (braveIdx === -1) return
    const brave = player.field.combinedBraves.splice(braveIdx, 1)[0]!
    for (const host of battlers(player)) {
        if (!host.braveRefs?.some((r) => r.instanceId === brave.instanceId)) continue
        host.braveRefs = host.braveRefs.filter((r) => r.instanceId !== brave.instanceId)
        if (host.braveRefs.length === 0) delete host.braveRefs
    }
    player.tegamoto.push(zoneCardId(brave))
    refreshLevelAsOverrides(state)
    log(state, `${sourceName}：${player.name}はフィールドの${getCard(brave.cardId).name}をオープンして手元に置いた。`)
    if (action.fireActivated === true) ctx.resolve({ type: "accelActivated", cardId: action.cardId })
}

// 効果からトラッシュ／オープン／手札・フィールドの【アクセル】を使用または発揮する（BS42-026-1・BS42-061-2・BS42-X05-2）
const useAccelHandler: ActionHandler<"useAccel"> = (ctx, action) => {
    if (action.as === "use" && oncePerTurnMagicLimitReached(ctx.state, ctx.owner, "accel")) return
    if (action.from === "opponentTrash" || (action.from === "trash" && action.includeMagic === true)) {
        handleOpponentTrashResolve(ctx, action, action.from === "opponentTrash" ? opponentOf(ctx.owner) : ctx.owner)
        return
    }
    const { state, owner, self, sourceName, chosenCardIndex, chosenOption } = ctx
    const player = state.players[owner]
    if (action.from === "handOrField" || action.from === "field") {
        const entries = handOrFieldAccelCandidates(state, owner, self, action)
        const executeEntry = (entry: HandOrFieldAccelCandidate): void => {
            const effect = entry.kind === "hand" ? handAccelEntry(state, owner, entry.cardId) : findUsableAccelEntry(state, owner, entry.cardId)
            if (!effect) return
            if (effect.timing === "flash") {
                const tax = chargeEffectFlashUse(state, owner, {
                    paid: action.flashTaxPaid === true,
                    again: { ...action, flashTaxPaid: true, flashTaxPickedKey: entry.key },
                    selfInstanceId: self ? self.instanceId : null,
                    sourceCardId: entry.cardId,
                })
                if (tax !== "go") return
            }
            runAccelUse(
                state,
                owner,
                { from: entry.kind, as: action.as, pay: action.pay, after: action.after },
                {
                    cardId: entry.cardId,
                    effect,
                    ...(entry.kind === "hand" ? { handIndex: entry.index } : { fieldInstanceId: entry.instanceId }),
                    sourceName,
                },
            )
        }
        if (action.flashTaxPickedKey !== undefined) {
            const picked = entries.find((e) => e.key === action.flashTaxPickedKey)
            if (picked) executeEntry(picked)
            return
        }
        if (chosenOption !== undefined && action.candidateKeys !== undefined) {
            const n = Number(/^(\d+)\./.exec(chosenOption)?.[1] ?? "0")
            const key = action.candidateKeys[n - 1]
            const picked = entries.find((e) => e.key === key)
            if (picked) executeEntry(picked)
            return
        }
        if (entries.length === 0) return
        if (state.interactiveTargets && (action.optional === true || entries.length > 1)) {
            const verb = action.as === "use" ? "使用" : "発揮"
            const zoneText = action.from === "field" ? "フィールドの" : "手札/フィールドの"
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：${verb}する${zoneText}【アクセル】を選んでください`,
                candidates: [],
                options: entries.map((e, i) => `${i + 1}. ${getCard(e.cardId).name}（${e.kind === "hand" ? "手札" : "フィールド"}）`),
                optionCards: entries.map((e) => ({ cardId: e.cardId, zone: e.kind })),
                optional: action.optional === true,
                action: { ...action, candidateKeys: entries.map((e) => e.key) },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        executeEntry(entries[0]!)
        return
    }
    const from: "trash" | "revealed" | "tegamoto" = action.from
    const cards =
        from === "trash"
            ? player.trashCards
            : from === "revealed"
              ? state.revealedCards?.cardIds ?? []
              : from === "tegamoto"
                ? player.tegamoto
                : (unknownCondition("useAccel.from", from), [])

    const poolIndices =
        from === "tegamoto"
            ? tegamotoPoolIndices(cards, lastMovedOf(state), action.lastMovedOnly === true)
            : cards.map((_, i) => i)

    const candidateIndices: number[] = []
    for (const i of poolIndices) {
        const id = cards[i]
        if (id === undefined) continue
        if (from === "trash" && (isTrashCardProtected(id, state, owner, owner, ctx.sourceCardId ?? self?.cardId ?? null) || trashCardEffectsDisabled(state, id, owner))) continue
        if (findUsableAccelEntry(state, owner, id) === undefined) continue
        if (action.pay === "free" && accelNeedsCostDenial(getCard(id), 0) !== null) continue
        const costOverride = from === "trash" ? zoneCardCostAs(state, owner, getCard(id), "trash") : undefined
        if (!matchesPick(id, action.pick, costOverride, self?.cardId, state, owner)) continue
        candidateIndices.push(i)
    }

    const executeAt = (idx: number, hasMore: boolean): void => {
        const cardId = cards[idx]
        if (cardId === undefined) return
        const effect = findUsableAccelEntry(state, owner, cardId)
        if (!effect) return
        if (effect.timing === "flash") {
            const tax = chargeEffectFlashUse(state, owner, {
                paid: action.flashTaxPaid === true,
                again: { ...action, flashTaxPaid: true, flashTaxPickedIndex: idx },
                selfInstanceId: self ? self.instanceId : null,
                sourceCardId: cardId,
            })
            if (tax !== "go") return
        }
        const { flashTaxPaid: _p, flashTaxPickedIndex: _i, ...nextAction } = action
        const followUp: EffectAction[] | undefined = hasMore ? [{ type: "settleDerived" }, nextAction] : undefined
        runAccelUse(
            state,
            owner,
            { from, as: action.as, pay: action.pay, after: action.after },
            {
                cardId,
                effect,
                ...(from === "revealed" ? { revealedIndex: idx } : {}),
                sourceName,
                ...(followUp !== undefined ? { followUp } : {}),
            },
        )
    }

    if (action.flashTaxPickedIndex !== undefined) {
        if (candidateIndices.includes(action.flashTaxPickedIndex)) {
            executeAt(action.flashTaxPickedIndex, action.all === true && candidateIndices.length > 1)
        }
        return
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
        const zoneLabel = from === "trash" ? "トラッシュの" : from === "tegamoto" ? "手元の" : "オープンした"
        const prompt =
            action.all === true
                ? `${sourceName}：最初に${verb}する${zoneLabel}【アクセル】を選んでください`
                : `${sourceName}：${verb}する${zoneLabel}【アクセル】を選んでください`
        requestCardChoice(
            state,
            owner,
            prompt,
            from === "trash" ? "trash" : from === "tegamoto" ? "tegamoto" : "reveal",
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
    returnFieldAccelToTegamoto: returnFieldAccelToTegamotoHandler,
} satisfies Partial<ActionRegistry>

export default handlers
