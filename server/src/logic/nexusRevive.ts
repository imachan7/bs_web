// 破壊されるネクサスを場に残す効果（reviveOnDestroy の scope:"self"／"ownNexus"）の判定・確認・支払い
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { restedByKind } from "../../../shared/rules/braveKind"
import { noteCoverage } from "../../../shared/coverage"
import { entryActive } from "../../../shared/rules/effectStop"
import { matchesTarget } from "../../../shared/rules/targetFilter"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { effectSources, instColors } from "../../../shared/rules"
import { checkAuraCondition } from "../../../shared/rules/bp"
import type { CardInstance, EffectDef, GameState, PendingChoice, PlayerId, ResolvedTargetFilter } from "../type"
import { canExhaustNexus, exhaustNexus } from "./EffectModules"
import { unpayableReason } from "./actions/pay"
import { currentLevel, getCard, log, suspend } from "./GameState"
import { canPayDrawOwnCost, payDrawOwnCost } from "./reviveDrawCost"
import { startRevivePayAction } from "./reviveCostHelpers"

type ReviveEffect = Extract<EffectDef, { kind: "reviveOnDestroy" }>

export function canPayNexusReviveCost(state: GameState, ownerPid: PlayerId, source: CardInstance, effect: ReviveEffect): boolean {
    if (effect.cost === undefined) return true
    if (effect.cost.drawOwn !== undefined) return canPayDrawOwnCost(state, ownerPid, effect.cost.drawOwn, source)
    if (effect.cost.exhaustSelf === true) return !isTrashWaiting(source) && !source.isRested && canExhaustNexus(state, ownerPid)
    if (effect.cost.action !== undefined) {
        return unpayableReason(state, ownerPid, source, effect.cost.action, instColors(source), getCard(source.cardId).type) === null
    }
    return false
}

export function findSelfNexusRevive(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    byOpponentEffect: boolean,
): { source: CardInstance; effect: ReviveEffect } | undefined {
    for (const effect of getCard(inst.cardId).effects) {
        if (effect.kind !== "reviveOnDestroy" || effect.scope !== "self") continue
        if (!entryActive(state, ownerPid, inst, effect, currentLevel(inst).level)) continue
        if ((effect.when.byOpponentEffect || effect.when.byOpponent) && !byOpponentEffect) continue
        if (effect.filter && !matchesTarget(state, ownerPid, inst, effect.filter, inst.instanceId)) continue
        const cond = effect.condition
        if (
            cond !== undefined &&
            typeof cond === "object" &&
            "ownSpiritMatches" in cond &&
            !state.players[ownerPid].field.spirits.some((s) => matchesTarget(state, ownerPid, s, cond.ownSpiritMatches as ResolvedTargetFilter, inst.instanceId))
        ) continue
        if (!canPayNexusReviveCost(state, ownerPid, inst, effect)) continue
        return { source: inst, effect }
    }
    return undefined
}

export function nexusRevivePrompt(inst: CardInstance, source: CardInstance, effect: ReviveEffect): { prompt: string; optionLabel: string } {
    const head = `${getCard(source.cardId).name}：${inst.instanceId === source.instanceId ? "" : `${getCard(inst.cardId).name}を、`}`
    const drawN = effect.cost?.drawOwn
    if (drawN !== undefined) {
        return {
            prompt: `${head}デッキから${drawN}枚ドローして、破壊される代わりに疲労状態でフィールドに残しますか？`,
            optionLabel: `${drawN}枚ドローして残す`,
        }
    }
    if (effect.cost?.action !== undefined) {
        return {
            prompt: `${head}コストを支払って、破壊される代わりに疲労状態でフィールドに残しますか？`,
            optionLabel: "コストを支払って残す",
        }
    }
    return {
        prompt: `${getCard(source.cardId).name}：このカードを疲労させて、${inst.instanceId === source.instanceId ? "" : `${getCard(inst.cardId).name}を、`}破壊される代わりに疲労状態でフィールドに残しますか？`,
        optionLabel: "疲労させて残す",
    }
}

// ネクサス版の reviveOnDestroy（scope:"self"／scope:"ownNexus"）で、破壊待機中のネクサスを場に残せる発生源
export function nexusReviveSource(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    byOpponentEffect = false,
): { source: CardInstance; effect: Extract<EffectDef, { kind: "reviveOnDestroy" }> } | undefined {
    const selfFound = findSelfNexusRevive(state, ownerPid, inst, byOpponentEffect)
    if (selfFound) return selfFound
    for (const source of nexusInstances(state.players[ownerPid])) {
        if (source.instanceId === inst.instanceId) continue
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "reviveOnDestroy" || effect.scope !== "ownNexus") continue
            if (effect.when.byOpponentEffect && !byOpponentEffect) continue
            if (!entryActive(state, ownerPid, source, effect, currentLevel(source).level)) continue
            if (!matchesTarget(state, ownerPid, inst, effect.filter, source.instanceId)) continue
            if (!canPayNexusReviveCost(state, ownerPid, source, effect)) continue
            return { source, effect }
        }
    }
    return undefined
}

// 破壊の列の1項目（removal.ts の driveNexusDestruction が積む）。実対戦では確認を出し、断れば破壊はそのまま確定する
export function tryNexusReviveOnDestroy(state: GameState, ownerPid: PlayerId, inst: CardInstance, byOpponentEffect = false): void {
    const found = nexusReviveSource(state, ownerPid, inst, byOpponentEffect)
    if (!found) return
    const { source, effect } = found
    if (!state.interactiveTargets || (effect.cost === undefined && !effect.optional)) {
        applyNexusRevive(state, ownerPid, inst, source, effect)
        return
    }
    const { prompt, optionLabel } = nexusRevivePrompt(inst, source, effect)
    suspend(state, {
        pid: ownerPid,
        kind: "option",
        prompt,
        candidates: [],
        options: [optionLabel],
        optional: true,
        confirm: true,
        reviveNexusConfirm: { pid: ownerPid, instanceId: inst.instanceId, sourceInstanceId: source.instanceId, effectId: effect.id },
        sourceCardId: source.cardId,
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
    })
}

// 確認で「残す」が選ばれたときの後処理（choice.ts から呼ぶ）。コストを払って復活を確定させる
export function applyNexusReviveConfirm(state: GameState, entry: NonNullable<PendingChoice["reviveNexusConfirm"]>): void {
    const player = state.players[entry.pid]
    const inst = nexusInstances(player).find((n) => n.instanceId === entry.instanceId)
    const source = nexusInstances(player).find((n) => n.instanceId === entry.sourceInstanceId)
    if (!inst || !source || !isTrashWaiting(inst)) return
    const effect = getCard(source.cardId).effects.find(
        (e): e is Extract<EffectDef, { kind: "reviveOnDestroy" }> =>
            e.kind === "reviveOnDestroy" && e.id === entry.effectId && (e.scope === "ownNexus" || e.scope === "self"),
    )
    if (!effect || !canPayNexusReviveCost(state, entry.pid, source, effect)) {
        log(state, `${getCard(source.cardId).name}：コストを払えないため発動しなかった。`)
        return
    }
    applyNexusRevive(state, entry.pid, inst, source, effect)
}

function applyNexusRevive(state: GameState, ownerPid: PlayerId, inst: CardInstance, source: CardInstance, effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>): void {
    if (effect.cost?.action !== undefined) {
        startRevivePayAction(state, ownerPid, inst, source, effect, "destroy")
        return
    }
    if (effect.cost?.drawOwn !== undefined) {
        if (!payDrawOwnCost(state, ownerPid, effect.cost.drawOwn, source)) return
    } else if (effect.cost?.exhaustSelf === true) {
        const src = { actorPid: ownerPid, sourceType: getCard(source.cardId).type, sourceColors: instColors(source), sourceInstanceId: source.instanceId, sourceCardId: source.cardId, extraSourceTypes: undefined, scope: "area" as const, pierce: null }
        if (!exhaustNexus(state, ownerPid, source, { kind: "effect", source: src })) return
    } else if (effect.cost !== undefined) return
    delete inst.waiting
    // 異魔神ブレイヴは疲労できないため回復状態で残る（Q583）
    const rested = "rested" in effect.revived ? effect.revived.rested : true
    inst.isRested = restedByKind(inst.cardId, rested)
    noteCoverage(effect, "reviveOnDestroy")
    log(
        state,
        source.instanceId === inst.instanceId
            ? `${state.players[ownerPid].name}の${getCard(inst.cardId).name}は、効果で破壊される代わりに疲労状態でフィールドに残った。`
            : `${state.players[ownerPid].name}の${getCard(inst.cardId).name}は、${getCard(source.cardId).name}の効果で破壊される代わりに疲労状態でフィールドに残った。`,
    )
}

// C15B-13（CB15-071 衛星ゼア）：reviveOnDestroy（scope:"ownAll", includeGrandwalker:true）による創界神ネクサス破壊の残置判定
export function findGrandwalkerReviveSource(
    state: GameState,
    ownerPid: PlayerId,
    gw: CardInstance,
    byOpponentEffect: boolean,
): { source: CardInstance; effect: ReviveEffect } | undefined {
    for (const source of effectSources(state, ownerPid)) {
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "reviveOnDestroy" || effect.scope !== "ownAll" || effect.includeGrandwalker !== true) continue
            if (!entryActive(state, ownerPid, source, effect, currentLevel(source).level)) continue
            if ((effect.when.byOpponentEffect || effect.when.byOpponent) && !byOpponentEffect) continue
            if (effect.filter && !matchesTarget(state, ownerPid, gw, effect.filter, source.instanceId)) continue
            if (effect.condition !== undefined && !checkAuraCondition(state, ownerPid, effect.condition as Parameters<typeof checkAuraCondition>[2], source)) continue
            return { source, effect }
        }
    }
    return undefined
}
