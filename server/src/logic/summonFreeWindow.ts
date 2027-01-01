// 無償召喚に割り込む効果の窓（BS41-069・【ゼロカウンター】等）。summon.ts から切り出し（#2309）
import { hasGlobalConstraint, isOnFieldAnyZone } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { EffectAction, GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import { findInstanceAnywhere, getCard, opponentOf, resolveInOrder } from "./GameState"
import { refreshLevelAsOverrides } from "./state/continuous"
import { resolveAction } from "./EffectModules"
import { entryActive } from "../../../shared/rules/effectStop"
import { currentLevel } from "../../../shared/rules"
import { opponentSpiritFreeSummonedHandItems } from "./summonOnOpponentAction"
import { zeroCounterWindowItem, type ZeroCounterSubject } from "./zeroCounter"

export interface FreeSummonContext {
    actorPid: PlayerId
    paid: boolean
    paidZero: boolean // 実際に払った召喚コストが0（S10・BS51-055-1・P19-13）
    burst: boolean
    bySoku: boolean
    byEffect?: boolean // 効果による召喚か（省略時は true。通常の0コスト／軽減0召喚は false）
    groupId?: string
}

export function freeSummonSubjects(state: GameState, entries: { instanceId: string; ownerPid: PlayerId }[]): ZeroCounterSubject[] {
    return entries.flatMap((e) => {
        const inst = findInstanceAnywhere(state, e.instanceId)
        if (!inst || !isOnFieldAnyZone(state.players[e.ownerPid], e.instanceId)) return []
        const type = getCard(inst.cardId).type
        return type === "spirit" || type === "ultimate" || type === "brave" ? [{ instanceId: e.instanceId, ownerPid: e.ownerPid, cardType: type }] : []
    })
}

// 無償召喚・0コスト召喚に割り込む効果（BS41-069・BS44-060・BS44-079・【ゼロカウンター】・P19-13等）を1か所で集める。
// 見るのは召喚効果の持ち主（Q26941）で、応答するのはその相手。スピリットだけに反応するものと
// ブレイヴにも反応する【ゼロカウンター】、0コスト・軽減0の通常召喚も含む paidZeroCounter をここで分ける。
export function collectFreeSummonWindowItems(state: GameState, subjects: ZeroCounterSubject[], ctx: FreeSummonContext): { immediate: CollectedTrigger[]; derived: CollectedTrigger[] } {
    if (ctx.burst || subjects.length === 0) return { immediate: [], derived: [] }
    const isFreeByEffect = ctx.byEffect !== false && !ctx.paid && !ctx.bySoku
    const isPaidZero = ctx.paidZero || isFreeByEffect
    if (!isFreeByEffect && !isPaidZero) return { immediate: [], derived: [] }
    refreshLevelAsOverrides(state)
    const responderPid = opponentOf(ctx.actorPid)
    const taggedSubjects: ZeroCounterSubject[] = subjects.map((s) => ({
        ...s,
        freeByEffect: s.freeByEffect ?? isFreeByEffect,
        paidZero: s.paidZero ?? isPaidZero,
    }))
    const spiritSubjects = taggedSubjects.filter((x) => x.cardType === "spirit")
    const items: CollectedTrigger[] = []
    const derived: CollectedTrigger[] = []
    if (isFreeByEffect && spiritSubjects.length > 0) {
        for (const item of opponentSpiritFreeSummonedHandItems(state, responderPid)) {
            items.push(ctx.groupId === undefined ? item : { ...item, mergeKey: `${item.key}:${ctx.groupId}`, subjectIds: spiritSubjects.map((x) => x.instanceId) })
        }
        for (const subject of spiritSubjects) {
            hasGlobalConstraint(state, "opponentFreeSpiritSummonImmediateDiscard", (effect, sourcePid, source) => {
                if (sourcePid !== responderPid || effect.constraint.type !== "opponentFreeSpiritSummonImmediateDiscard") return false
                if (effect.phase !== undefined && state.phase !== effect.phase) return false
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (state.turnPlayer === responderPid)) return false
                const srcCard = getCard(source.cardId)
                const discardAction: EffectAction = { type: "discard", from: "hand", side: "opponent", count: effect.constraint.count, random: true }
                items.push({
                    label: `${srcCard.name}（相手の手札${effect.constraint.count}枚をランダムに破棄）`,
                    key: `${effect.id}:${source.instanceId}:${subject.instanceId}`,
                    run: () => {
                        noteCoverage(effect, "globalConstraint")
                        resolveAction(state, responderPid, source, discardAction, undefined, srcCard.colors, srcCard.type, undefined, undefined, source.cardId, undefined, undefined, source.instanceId)
                    },
                    frame: { kind: "action", selfInstanceId: source.instanceId, actorPid: responderPid, action: discardAction, sourceColors: srcCard.colors, sourceType: srcCard.type, sourceCardId: source.cardId, sourceInstanceId: source.instanceId },
                })
                return false
            })
        }
        hasGlobalConstraint(state, "opponentFreeSpiritSummonReturnDeckBottom", (effect, sourcePid, source) => {
            if (sourcePid !== responderPid || effect.constraint.type !== "opponentFreeSpiritSummonReturnDeckBottom") return false
            if (effect.phase !== undefined && state.phase !== effect.phase) return false
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (state.turnPlayer === responderPid)) return false
            const srcCard = getCard(source.cardId)
            const ids = spiritSubjects.map((x) => x.instanceId)
            const returnAction: EffectAction = { type: "return", to: "deckBottom", count: 1, filter: { instanceIn: ids } }
            items.push({
                label: `${srcCard.name}（召喚されたスピリット1体をデッキの下に戻す）`,
                key: `${effect.id}:${source.instanceId}`,
                run: () => {
                    noteCoverage(effect, "globalConstraint")
                    resolveAction(state, responderPid, source, returnAction, undefined, srcCard.colors, srcCard.type, undefined, undefined, source.cardId, undefined, undefined, source.instanceId)
                },
                frame: { kind: "action", selfInstanceId: source.instanceId, actorPid: responderPid, action: returnAction, sourceColors: srcCard.colors, sourceType: srcCard.type, sourceCardId: source.cardId, sourceInstanceId: source.instanceId },
                ...(ctx.groupId !== undefined ? { mergeKey: `${effect.id}:${source.instanceId}:${ctx.groupId}`, subjectIds: ids } : {}),
            })
            return false
        })
    }
    // 「ただちに」と書いていない同時点の誘発（SD44-008・SD44-CP02）は通常の派生として解決する
    if (isFreeByEffect) {
        hasGlobalConstraint(state, "opponentFreeSummonedCores", (effect, sourcePid, source) => {
            if (sourcePid !== responderPid || effect.constraint.type !== "opponentFreeSummonedCores") return false
            if (effect.phase !== undefined && state.phase !== effect.phase) return false
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (state.turnPlayer === responderPid)) return false
            const constraint = effect.constraint
            const srcCard = getCard(source.cardId)
            for (const subject of taggedSubjects.filter((x) => x.cardType !== "ultimate" && constraint.cardTypes.includes(x.cardType))) {
                const coreAction: EffectAction = constraint.to === "life"
                    ? { type: "placeCores", from: "void", to: "life", count: constraint.cores }
                    : { type: "placeCores", from: "void", to: "spirit", target: "self", count: constraint.cores }
                derived.push({
                    label: `${srcCard.name}（ボイドからコア${constraint.cores}個を${constraint.to === "life" ? "ライフ" : "このネクサス"}に置く）`,
                    key: `${effect.id}:${source.instanceId}:${subject.instanceId}`,
                    run: () => {
                        noteCoverage(effect, "globalConstraint")
                        resolveAction(state, responderPid, source, coreAction, undefined, srcCard.colors, srcCard.type, undefined, undefined, source.cardId, undefined, undefined, source.instanceId)
                    },
                    frame: { kind: "action", selfInstanceId: source.instanceId, actorPid: responderPid, action: coreAction, sourceColors: srcCard.colors, sourceType: srcCard.type, sourceCardId: source.cardId, sourceInstanceId: source.instanceId },
                })
            }
            return false
        })
    }
    if (isFreeByEffect || spiritSubjects.length > 0) {
        items.push(zeroCounterWindowItem(state, responderPid, ctx.actorPid, taggedSubjects))
    }
    return { immediate: items, derived }
}

export function resolveFreeSummonWindowItems(state: GameState, items: CollectedTrigger[]): void {
    if (items.length === 0) return
    const savedSoku = state.summoningBySoku
    const savedFromHand = state.summoningFromHand
    const savedPaid = state.summoningPaid
    const savedPaidZero = state.summoningPaidZero
    delete state.summoningBySoku
    delete state.summoningFromHand
    delete state.summoningPaid
    delete state.summoningPaidZero
    resolveInOrder(state, items, {
        skip: (i) => i.skip?.() === true,
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
    if (!state.pendingChoice) {
        if (savedSoku !== undefined) state.summoningBySoku = savedSoku
        if (savedFromHand !== undefined) state.summoningFromHand = savedFromHand
        if (savedPaid !== undefined) state.summoningPaid = savedPaid
        if (savedPaidZero !== undefined) state.summoningPaidZero = savedPaidZero
    }
}

