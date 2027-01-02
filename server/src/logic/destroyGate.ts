// 破壊の問い合わせ：「破壊されない」系の禁止を1か所に集める（EFFECT_GATE.md §4 の 5b）
//
// 「破壊されない」は対象に取られることを防がない（Q1711・2026-10-30）。選択肢には出し、破壊の時点で止める。
// コストの破壊だけは、全部払えるときだけ払えるので候補から外す（呼び出し側が cause:"cost" で聞く）
import { nexusInstances, nexusKindRules } from "../../../shared/rules/grandwalker"
import { entryActive } from "../../../shared/rules/effectStop"
import { spiritHasFamily } from "../../../shared/rules/keywordState"
import { activeConstraints, activeConstraintsWithSource, boardResistanceAgainst, cardNameContains, checkAuraCondition, effectSourceTypeMatches, hasDestroyImmunity, hasGlobalConstraint, hasTimedEffectDestroyImmunity, hasNexusEffectImmunity, instHasColor, selfHostOf, sourceCardTypeOf, timedContentsOn, timedRecordsOn, battlers } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import { pierces, type Pierce } from "../../../shared/rules/pierce"
import type { CardInstance, CardType, Color, DestroyContext, GameState, PlayerId } from "../type"
import { currentLevel, getCard } from "./GameState"
import { ownBraveProtectedFromOpponent } from "./brave"

// 破壊対象ネクサスの持ち主（ownerPid）自身のフィールド（スピリット＋ネクサス）のみを走査し、
// レベル有効かつ condition（ownVanillaSpiritsAtLeast＝持ち主のバニラスピリット数）を満たす
// globalConstraint "ownNexusIndestructible" があるか判定する。
// hasGlobalConstraint は両陣営を走査する汎用判定だが、こちらは破壊対象の持ち主側のみに効く
// 制約（サファイアの城壁）専用の判定のため別関数にしている。
function hasOwnNexusIndestructible(
    state: GameState,
    ownerPid: PlayerId,
    target?: CardInstance,
    context?: DestroyContext,
): boolean {
    const player = state.players[ownerPid]
    const instances = [...battlers(player), ...nexusInstances(player), ...player.field.combinedBraves]
    const targetIsGrandwalker = target !== undefined && !nexusKindRules(target.cardId).takesNexusEffects
    for (const inst of instances) {
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "ownNexusIndestructible") continue
            if (effect.constraint.grandwalkersOnly === true) {
                if (!target || getCard(target.cardId).nexusKind !== "grandwalker") continue
            } else if (targetIsGrandwalker && effect.constraint.selfOnly !== true && effect.constraint.includeGrandwalkers !== true) {
                continue
            }
            if (!entryActive(state, ownerPid, inst, effect, level)) continue
            // families（F5558-8：SD56-RV007 Lv2＝指定系統を持つ自分のネクサス/創界神ネクサスだけ）：対象が分からないときは守らない側に倒す
            if (effect.constraint.families !== undefined) {
                if (!target) continue
                if (!effect.constraint.families.some((f) => spiritHasFamily(state, ownerPid, target, f))) continue
            }
            // colors（BS09-062ノルンの泉Lv2＝白/黄のネクサスだけ）：対象が分からないときは守らない側に倒す
            if (effect.constraint.colors !== undefined) {
                if (!target) continue
                if (!effect.constraint.colors.some((c) => instHasColor(target, c))) continue
            }
            // nameIncludes（SD06-012英雄皇の御盾Lv2＝カード名に「英雄皇」と入っているネクサスだけ）：対象が分からないときは守らない側に倒す
            if (effect.constraint.nameIncludes !== undefined) {
                if (!target) continue
                if (!cardNameContains(target, effect.constraint.nameIncludes)) continue
            }
            // selfOnly（BS28-068／BS51-083）：守るのはエントリを持つインスタンス自身（合体中ブレイヴなら合体先）だけ。対象が分からないときは守らない側に倒す
            if (effect.constraint.selfOnly === true) {
                if (!target) continue
                if (target.instanceId !== selfHostOf(state.players[ownerPid], inst).instanceId) continue
            }
            // 相手の効果による破壊だけを防ぐ（自分の効果・コストによる破壊は防がない）
            if (context?.sourcePid === ownerPid) continue
            // sourceColors / sourceTypes（SD01-032 機械神の加護＝「相手の赤のスピリット/マジックの効果では」）：
            // 破壊しようとしている効果の発生源で絞る。発生源が分からないときは守らない側に倒す
            if (effect.constraint.sourceColors !== undefined || effect.constraint.sourceTypes !== undefined) {
                if (!context || context.sourcePid === undefined) continue
                if (context.sourcePid === ownerPid) continue
                if (
                    effect.constraint.sourceColors !== undefined &&
                    !effect.constraint.sourceColors.some((c) => (context.sourceColors ?? []).includes(c))
                ) {
                    continue
                }
                if (
                    effect.constraint.sourceTypes !== undefined &&
                    !effectSourceTypeMatches(effect.constraint.sourceTypes, context.sourceType, context.extraSourceTypes)
                ) {
                    continue
                }
            }
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// ownNexusIndestructible の alsoBounce（BS28-068）：ネクサスの手札戻しは markBounce を通らない
// （ネクサスは returnNexusToHand で直接移動する）ため、判定だけをここに置き、bounce.ts の
// ネクサス戻し経路から呼ぶ。防ぐのは相手の効果による手札への戻しだけ（デッキへの戻し・
// 自分の効果やコストでの戻しは防がない）。選ぶ段階では対象から外さず、戻す時点で止める
export function hasOwnNexusBounceProtection(
    state: GameState,
    ownerPid: PlayerId,
    target: CardInstance,
    context?: DestroyContext,
    dest: "hand" | "deck" = "hand",
): boolean {
    if (state.currentEffectSource?.unpreventableByOpponent === true && context?.sourcePid === state.currentEffectSource.pid && context.sourcePid !== ownerPid) return false
    const player = state.players[ownerPid]
    const instances = [...battlers(player), ...nexusInstances(player), ...player.field.combinedBraves]
    const targetIsGrandwalker = !nexusKindRules(target.cardId).takesNexusEffects
    for (const inst of instances) {
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "ownNexusIndestructible") continue
            if (targetIsGrandwalker && effect.constraint.selfOnly !== true) continue
            if (dest === "hand" ? effect.constraint.alsoBounce !== true : effect.constraint.alsoDeckReturn !== true) continue
            if (!entryActive(state, ownerPid, inst, effect, level)) continue
            if (effect.constraint.colors !== undefined && !effect.constraint.colors.some((c) => instHasColor(target, c))) continue
            if (effect.constraint.nameIncludes !== undefined && !cardNameContains(target, effect.constraint.nameIncludes)) continue
            if (effect.constraint.selfOnly === true && target.instanceId !== selfHostOf(state.players[ownerPid], inst).instanceId) continue
            // 「相手の効果で」：発生源が持ち主自身なら守らない。発生源が分からないときは守らない側に倒す
            if (!context || context.sourcePid === undefined) continue
            if (context.sourcePid === ownerPid) continue
            if (
                effect.constraint.sourceColors !== undefined &&
                !effect.constraint.sourceColors.some((c) => (context.sourceColors ?? []).includes(c))
            ) {
                continue
            }
            if (
                effect.constraint.sourceTypes !== undefined &&
                !effectSourceTypeMatches(effect.constraint.sourceTypes, context.sourceType, context.extraSourceTypes)
            ) {
                continue
            }
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// kind:"constraint" の indestructible（「このスピリットは破壊されない」。相手の効果に限らない）
export function hasIndestructibleConstraint(state: GameState, ownerPid: PlayerId, inst: CardInstance, pierce?: Pierce): boolean {
    return activeConstraintsWithSource(state, ownerPid, inst).some(
        ({ constraint: c, sourceInstanceId }) => c.type === "indestructible" && !pierces(pierce, null, sourceCardTypeOf(state, ownerPid, sourceInstanceId)),
    )
}

export interface DestroyDenialQuery {
    ownerPid: PlayerId // 破壊される側の持ち主
    target: CardInstance
    cause: "effect" | "cost" | "bpCompare"
    actorPid?: PlayerId
    sourceType?: CardType
    extraSourceTypes?: CardType[]
    sourceColors?: Color[]
    sourceInstanceId?: string
    sourceCardId?: string
    sourceCost?: number
    pierce?: Pierce
}

// 破壊を止める理由（ログ用）。止められないなら null。スピリットに効く禁止は bpCompare だけ
export function destroyDenial(state: GameState, q: DestroyDenialQuery): string | null {
    if (q.cause === "bpCompare") {
        const guarded =
            hasGlobalConstraint(state, "noBpCompareDestroy") ||
            timedContentsOn(state, q.target).some((c) => c.type === "noBpCompareDestroy" || c.type === "indestructible") ||
            activeConstraints(state, q.ownerPid, q.target).some((c) => c.type === "noBpCompareDestroy") ||
            hasIndestructibleConstraint(state, q.ownerPid, q.target) ||
            // 「相手によって破壊されない」（alsoBattle）はバトルのBP比較でも防ぐ（F47-34・BSC32-008）
            hasDestroyImmunity(state, q.ownerPid, q.target, undefined, q.ownerPid === "p1" ? "p2" : "p1", { battleOnly: true })
        return guarded ? "BP比べでは破壊されない" : null
    }
    // FTS-4（Q17255）：相手の効果では防げないバースト効果は、相手の破壊耐性・破壊禁止をすべて貫通する
    if (state.currentEffectSource?.unpreventableByOpponent === true && q.cause === "effect" && q.actorPid === state.currentEffectSource.pid && q.actorPid !== q.ownerPid) return null
    // indestructible（BS24-071のUトリガー。期間 battle）：自分の効果による破壊も防ぐ（Q19092）
    if (
        q.cause === "effect" &&
        timedRecordsOn(state, q.target).some((r) => !pierces(q.pierce, null, r.sourceType) && r.content.some((c) => c.type === "indestructible"))
    ) {
        return "破壊されない"
    }
    if (q.cause === "effect" && hasTimedEffectDestroyImmunity(state, q.ownerPid, q.target, q.actorPid, q.pierce)) return "破壊されない"
    if (hasIndestructibleConstraint(state, q.ownerPid, q.target, q.cause === "effect" ? q.pierce : undefined)) return "破壊されない"
    if (
        q.cause === "effect" &&
        q.actorPid !== undefined &&
        q.actorPid !== q.ownerPid &&
        !pierces(q.pierce, null) &&
        activeConstraintsWithSource(state, q.ownerPid, q.target).some(
            ({ constraint: c, sourceInstanceId }) =>
                c.type === "indestructibleByOpponentEffect" && !pierces(q.pierce, null, sourceCardTypeOf(state, q.ownerPid, sourceInstanceId)),
        )
    ) {
        return "相手の効果では破壊されない"
    }
    const srcInstId = q.sourceInstanceId ?? state.currentEffectSource?.instanceId
    const srcCardId = q.sourceCardId ?? state.currentEffectSource?.cardId
    if (
        q.cause === "effect" &&
        q.actorPid !== undefined &&
        hasDestroyImmunity(state, q.ownerPid, q.target, q.sourceType, q.actorPid, {
            ...(q.sourceCost !== undefined ? { sourceCost: q.sourceCost } : {}),
            ...(srcInstId !== undefined ? { sourceInstanceId: srcInstId } : {}),
            ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
            ...(q.pierce !== undefined ? { pierce: q.pierce } : {}),
        })
    ) {
        return "破壊耐性"
    }
    if (
        q.cause === "effect" &&
        q.actorPid !== undefined &&
        q.actorPid !== q.ownerPid &&
        !pierces(q.pierce, null) &&
        getCard(q.target.cardId).type === "brave" &&
        ownBraveProtectedFromOpponent(state, q.ownerPid, q.target, { sourcePid: q.actorPid }, true)
    ) {
        return "相手の効果では破壊されない"
    }
    if (getCard(q.target.cardId).type !== "nexus") return null
    if (
        q.cause === "effect" &&
        q.actorPid !== undefined &&
        boardResistanceAgainst(state, q.ownerPid, q.target, {
            op: "destroy",
            scope: "area",
            actorPid: q.actorPid,
            ...(q.sourceType !== undefined ? { sourceType: q.sourceType } : {}),
            ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
            ...(q.sourceColors !== undefined ? { sourceColors: q.sourceColors } : {}),
            ...(q.extraSourceTypes !== undefined ? { extraSourceTypes: q.extraSourceTypes } : state.currentEffectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}),
            ...(srcInstId !== undefined ? { sourceInstanceId: srcInstId } : {}),
            ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
            ...(q.pierce !== undefined ? { pierce: q.pierce } : {}),
        }) !== null
    ) {
        return "効果を受けない状態"
    }
    if (nexusKindRules(q.target.cardId).takesNexusEffects) {
        if (!pierces(q.pierce, null) && hasGlobalConstraint(state, "nexusIndestructible")) return "破壊耐性"
        if (
            !pierces(q.pierce, null) &&
            q.cause === "effect" &&
            hasNexusEffectImmunity(state, q.actorPid, q.sourceType, q.extraSourceTypes ?? state.currentEffectSource?.extraSourceTypes, q.extraSourceTypes !== undefined ? undefined : state.currentEffectSource?.burst)
        ) {
            return "効果を受けない状態"
        }
    }
    const context: DestroyContext = {
        ...(q.actorPid !== undefined ? { sourcePid: q.actorPid } : {}),
        ...(q.sourceType !== undefined ? { sourceType: q.sourceType } : {}),
        ...(q.sourceColors !== undefined ? { sourceColors: q.sourceColors } : {}),
    }
    return !pierces(q.pierce, null) && hasOwnNexusIndestructible(state, q.ownerPid, q.target, context) ? "破壊耐性" : null
}

// 期間つき destroyedCoresTo の各条件（byBattle / renjinOnly / designatedBlockerOnly）がこの破壊個体に合うか
export function matchesDestroyedCoresRedirect(
    state: GameState,
    inst: CardInstance,
    isVanish: boolean,
    commitContext: DestroyContext | undefined,
    sourceInstanceId: string | undefined,
    c: Extract<import("../types/timedContent").TimedContent, { type: "destroyedCoresTo" }>,
): boolean {
    if (c.byBattle && commitContext?.battle === undefined) return false
    if (c.renjinOnly && !(commitContext?.battle?.renjin === true && sourceInstanceId !== undefined && commitContext?.battleOpponent?.instanceId === sourceInstanceId)) return false
    if (c.designatedBlockerOnly) {
        if (isVanish) return false
        if (state.battle?.blockerInstanceId !== inst.instanceId) return false
        if (!state.battle.directedBlockerIds?.includes(inst.instanceId)) return false
        if (sourceInstanceId !== undefined && state.battle.attackerInstanceId !== sourceInstanceId) return false
    }
    return true
}
