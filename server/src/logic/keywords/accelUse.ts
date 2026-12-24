// 【アクセル】の共通実行（BS42_PARTS.md §1）。
// 出どころ（from）・扱い（as）・コスト支払い（pay）・解決後の扱い（after）の4軸を必ず明示して受け取り、
// 手札からの通常使用（doUseHandAbility）も効果からの使用／発揮（useAccel）も同じ手順を通す。
import { accelEffectiveColors, findAccelFreeGrant, handAbilityEffectiveCost, zoneCardCostAs } from "../../../../shared/cost"
import { noteCoverage } from "../../../../shared/coverage"
import { isTrashCardProtected, battlers } from "../../../../shared/rules"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { unknownCondition } from "../../../../shared/unknownCondition"
import type { CardData, CardInstance, EffectAction, EffectDef, GameState, PaySource, PlayerId } from "../../type"
import type { AccelUseAfter, AccelUseAs, AccelUsePay, UseAccelAction } from "../../types/effectActionAccel"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { payCostWithSoul, refreshLevelAsOverrides, requestCardChoice, resolveAction } from "../EffectModules"
import { returnSpiritToTegamoto } from "../bounce"
import { getCard, log, suspend } from "../GameState"
import { queueHandReduced } from "../fieldEventTriggers"
import { beginMagicUse, finishMagicUseOrDefer } from "../magic/inUse"
import { findMagicNegateSource, payMagicNegate } from "../magic/negate"
import { bindMagicUseId } from "../magic/usedTriggers"
import { recordAccelUsed } from "../record"
import { repeatAccelAfter, takeAccelGrants } from "./accel"

export type AccelUseFrom = "hand" | "trash" | "revealed" | "field"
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
    fieldInstanceId?: string | undefined
    paySources?: PaySource[] | undefined
    paySoulCoreFromReserve?: boolean | undefined
    passFlash?: ((state: GameState, pid: PlayerId) => void) | undefined
    sourceName?: string | undefined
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
    },
): void {
    // 無色化（ownMagicColorless target:"accel"）は「使用」に関する効果のため as:"use" のときだけ適用（Q6716）
    const srcColors = opts.as === "use" ? accelEffectiveColors(state, pid, card) : card.colors
    const srcType = effect.asSpiritEffect ? "spirit" : card.type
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
    if (mode.from === "field" && input.fieldInstanceId === undefined) {
        unknownCondition("runAccelUse.fieldInstanceId", "undefined" as never)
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
    } else if (mode.from !== "trash" && mode.from !== "field") {
        unknownCondition("runAccelUse.from", mode.from)
        return
    }

    // after:"asPrinted" のときは解決し終えるまで使用中（手元へ行かなければ finishMagicUseOrDefer でトラッシュへ。Q998・Q1006）。
    // フィールドの個体は場に残したまま解決し、最後に returnFieldAccelToTegamoto で手元へ送る（Q6819）
    const magicUseId = mode.after === "asPrinted" && mode.from !== "field" ? beginMagicUse(state, pid, cardId) : undefined
    if (mode.as === "use") recordAccelUsed(state, pid)

    if (mode.from === "hand") {
        if (mode.as === "resolve") {
            log(state, `${player.name}は${input.sourceName ?? "効果"}の効果で手札の${card.name}の【アクセル】をコストを支払わずに発揮した。`)
        } else {
            log(state, `${player.name}は手札の${card.name}の効果を使用した。（コスト${cost}）`)
        }
    } else if (mode.from === "field") {
        log(state, `${player.name}は${input.sourceName ?? "効果"}の効果でフィールドの${card.name}の【アクセル】をコストを支払わずに発揮した。`)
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
        ...(mode.from === "field" && input.fieldInstanceId !== undefined ? { fieldInstanceId: input.fieldInstanceId } : {}),
        ...(accelFree?.summonInsteadOfTegamoto ? { summonInsteadOfTegamoto: true as const } : {}),
    })
    if (mode.as === "use") repeatAccelAfter(state, pid, cardId, effect.id, repeatSource)
    if (effect.timing === "flash" && input.passFlash) input.passFlash(state, pid)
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
            if (findOpenAccelEntry(id) === undefined) continue
            if (!matchesPick(id, action.pick, zoneCardCostAs(state, owner, getCard(id), "hand"), self?.cardId, state, owner)) continue
            out.push({ kind: "hand", index: i, cardId: id, key: `hand:${i}:${id}` })
        }
    }
    // フィールドのスピリット（単体・合体・スピリット状態のブレイヴ）と合体中のブレイヴが対象。
    // 煌臨元カード（kourinOrigins）は対象外（Q6820）
    for (const inst of [...player.field.spirits, ...player.field.combinedBraves]) {
        if (findOpenAccelEntry(inst.cardId) === undefined) continue
        if (!matchesPick(inst.cardId, action.pick, undefined, self?.cardId, state, owner)) continue
        out.push({ kind: "field", instanceId: inst.instanceId, cardId: inst.cardId, key: `field:${inst.instanceId}:${inst.cardId}` })
    }
    return out
}

// pay のコストとして useAccel が成立するか（BS42-X05-2）
export function useAccelViable(state: GameState, owner: PlayerId, self: CardInstance | null, action: UseAccelAction): boolean {
    if (action.from === "handOrField" || action.from === "field") {
        return handOrFieldAccelCandidates(state, owner, self, action).length > 0
    }
    const cards = action.from === "trash" ? state.players[owner].trashCards : state.revealedCards?.cardIds ?? []
    return cards.some((id) => {
        if (action.from === "trash" && isTrashCardProtected(id, state, owner)) return false
        if (findOpenAccelEntry(id) === undefined) return false
        const costOverride = action.from === "trash" ? zoneCardCostAs(state, owner, getCard(id), "trash") : undefined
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
    player.tegamoto.push(brave.cardId)
    refreshLevelAsOverrides(state)
    log(state, `${sourceName}：${player.name}はフィールドの${getCard(brave.cardId).name}をオープンして手元に置いた。`)
    if (action.fireActivated === true) ctx.resolve({ type: "accelActivated", cardId: action.cardId })
}

// 効果からトラッシュ／オープン／手札・フィールドの【アクセル】を使用または発揮する（BS42-026-1・BS42-061-2・BS42-X05-2）
const useAccelHandler: ActionHandler<"useAccel"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex, chosenOption } = ctx
    const player = state.players[owner]
    if (action.from === "handOrField" || action.from === "field") {
        const entries = handOrFieldAccelCandidates(state, owner, self, action)
        const executeEntry = (entry: HandOrFieldAccelCandidate): void => {
            const effect = findOpenAccelEntry(entry.cardId)
            if (!effect) return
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
    const from: "trash" | "revealed" = action.from
    const cards =
        from === "trash"
            ? player.trashCards
            : from === "revealed"
              ? state.revealedCards?.cardIds ?? []
              : (unknownCondition("useAccel.from", from), [])

    const candidateIndices: number[] = []
    for (let i = 0; i < cards.length; i++) {
        const id = cards[i]
        if (id === undefined) continue
        if (from === "trash" && isTrashCardProtected(id, state, owner)) continue
        if (findOpenAccelEntry(id) === undefined) continue
        const costOverride = from === "trash" ? zoneCardCostAs(state, owner, getCard(id), "trash") : undefined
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
            { from, as: action.as, pay: action.pay, after: action.after },
            {
                cardId,
                effect,
                ...(from === "revealed" ? { revealedIndex: idx } : {}),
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
    returnFieldAccelToTegamoto: returnFieldAccelToTegamotoHandler,
} satisfies Partial<ActionRegistry>

export default handlers
