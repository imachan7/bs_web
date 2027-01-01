// コアステップの制御（N4。BS40-042）：2回続けて行う（extraCoreStep）と、
// コアを増やすかわりに別の効果を発揮する置き換え（coreStepReplace）。
import { noteCoverage } from "../../../shared/coverage"
import { effectSources, instColors } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { unknownCondition } from "../../../shared/unknownCondition"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import { unpayableReason } from "./actions/pay"
import { coreStepBonusFor, coreStepToLifeActive, requestChoice, resolveAction } from "./EffectModules"
import { currentLevel, findInstanceAnywhere, getCard, log, pushSameEffectContinuation } from "./GameState"
import { tryReplaceOwnLifeGain } from "./replaceOwnLifeGain"
import { isOnceNameUsed, markOnceNameUsed } from "./oncePerTurn"
import { extraTurnOrStepBlocked } from "./extraTurn"

type CoreStepReplaceEffect = Extract<EffectDef, { kind: "coreStepReplace" }>

export const CORE_STEP_REPLACE_OPTIONS = ["かわりに使う", "コアを増やす"] as const

// 通常のコアステップのコア増加本体（coreStepBonus・BS19-092 toLife を含む）
export function gainCoreStepCores(state: GameState, pid: PlayerId, lifeGainReplaceDeclinedIds?: readonly string[]): void {
    const player = state.players[pid]
    const coreStepBonus = coreStepBonusFor(state, pid)
    // 「リザーブに置くかわりにライフに置く」（kind:"coreStepBonus".toLife。BS19-092）。
    // 置き換えるのは通常の1個ぶん。coreStepBonus の追加コアはリザーブのまま
    if (coreStepToLifeActive(state, pid)) {
        const rep = tryReplaceOwnLifeGain(state, pid, {
            source: null,
            ...(lifeGainReplaceDeclinedIds !== undefined ? { declinedIds: lifeGainReplaceDeclinedIds } : {}),
            makeDeclineAction: (nextDeclinedIds) => ({
                type: "completeLifeGainInternal",
                kind: "coreStepToLife",
                lifePid: pid,
                lifeGainReplaceDeclinedIds: nextDeclinedIds,
            }),
            runReplacement: (repAction, repSource) => resolveAction(state, pid, repSource, repAction),
        })
        if (rep === "asked") {
            if (coreStepBonus > 0 && lifeGainReplaceDeclinedIds === undefined) {
                pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: null, actorPid: pid, action: { type: "completeLifeGainInternal", kind: "coreStepReserveBonus", lifePid: pid, count: coreStepBonus } }])
            }
            return
        }
        if (rep === "replaced") {
            if (coreStepBonus > 0 && lifeGainReplaceDeclinedIds === undefined) player.reserve += coreStepBonus
            return
        }
        player.life += 1
        if (lifeGainReplaceDeclinedIds === undefined) player.reserve += coreStepBonus
        log(state, `${player.name}はボイドからコアを1個ライフに置いた（コアステップ）。`)
    } else {
        player.reserve += 1 + coreStepBonus
        if (coreStepBonus > 0) {
            log(state, `${player.name}はリザーブにコアを${1 + coreStepBonus}個置いた（コアステップ+${coreStepBonus}）。`)
        } else {
            log(state, `${player.name}はリザーブにコアを1個置いた。`)
        }
    }
}

// 持ち主のフィールドで有効かつ解決可能な coreStepReplace の先頭1件を返す
function findCoreStepReplaceSource(
    state: GameState,
    pid: PlayerId,
): { inst: CardInstance; effect: CoreStepReplaceEffect } | null {
    for (const inst of effectSources(state, pid)) {
        const card = getCard(inst.cardId)
        const level = currentLevel(inst).level
        for (const effect of card.effects) {
            if (effect.kind !== "coreStepReplace") continue
            if (!entryActive(state, pid, inst, effect, level)) continue
            if (unpayableReason(state, pid, inst, effect.action, instColors(inst), card.type) !== null) continue
            return { inst, effect }
        }
    }
    return null
}

function executeCoreStepReplace(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    effect: CoreStepReplaceEffect,
): void {
    const card = getCard(inst.cardId)
    noteCoverage(effect, "coreStepReplace")
    // 置き換えたときは coreStepBonus の増える分も含めて全部置き換わる
    log(state, `${state.players[pid].name}は${card.name}の効果で、コアを増やすかわりに効果を発揮した。`)
    resolveAction(
        state,
        pid,
        inst,
        effect.action,
        undefined,
        instColors(inst),
        card.type,
        undefined,
        undefined,
        card.cardId,
        undefined,
        undefined,
        inst.instanceId,
    )
}

// コアステップ②（コア置き本体）：置き換えがあれば増やす直前に持ち主へ聞き、無ければ通常のコア増加を行う
export function runCoreStepGainOrReplace(state: GameState, pid: PlayerId): void {
    const found = findCoreStepReplaceSource(state, pid)
    if (!found) {
        gainCoreStepCores(state, pid)
        return
    }
    const { inst, effect } = found
    if (effect.optional && state.interactiveTargets) {
        requestChoice(
            state,
            pid,
            `${getCard(inst.cardId).name}：コアを増やすかわりに効果を発揮しますか？`,
            [],
            false,
            { type: "resolveCoreStepReplace", sourceInstanceId: inst.instanceId, effectId: effect.id },
            inst,
            "option",
            [...CORE_STEP_REPLACE_OPTIONS],
        )
        return
    }
    executeCoreStepReplace(state, pid, inst, effect)
}

// 置き換えの確認待ちからの再開
export const resolveCoreStepReplaceHandler: ActionHandler<"resolveCoreStepReplace"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    if (chosenOption === CORE_STEP_REPLACE_OPTIONS[0]) {
        const inst = findInstanceAnywhere(state, action.sourceInstanceId)
        const effect = inst
            ? getCard(inst.cardId).effects.find(
                  (e): e is CoreStepReplaceEffect => e.kind === "coreStepReplace" && e.id === action.effectId,
              )
            : undefined
        if (inst && effect) {
            executeCoreStepReplace(state, owner, inst, effect)
            return
        }
        gainCoreStepCores(state, owner)
        return
    }
    if (chosenOption === CORE_STEP_REPLACE_OPTIONS[1]) {
        gainCoreStepCores(state, owner)
        return
    }
    unknownCondition("resolveCoreStepReplace.chosenOption", chosenOption as never)
    gainCoreStepCores(state, owner)
}

// コアステップの直後に2回目のコアステップを行うか判定し、該当すれば使用済み（カード名単位）を記録して true を返す（Q6402）
export function tryRepeatCoreStep(state: GameState, pid: PlayerId): boolean {
    if (state.turn === 1) return false
    if (extraTurnOrStepBlocked(state, pid)) return false
    for (const inst of effectSources(state, pid)) {
        const card = getCard(inst.cardId)
        const level = currentLevel(inst).level
        for (const effect of card.effects) {
            if (effect.kind !== "extraCoreStep") continue
            if (!entryActive(state, pid, inst, effect, level)) continue
            if (effect.oncePerTurnByName && isOnceNameUsed(state, pid, inst.cardId, effect.id)) continue
            noteCoverage(effect, "extraCoreStep")
            markOnceNameUsed(state, pid, inst.cardId, effect.id)
            log(state, `${state.players[pid].name}は${card.name}の効果で2回目のコアステップを行う。`)
            return true
        }
    }
    return false
}
