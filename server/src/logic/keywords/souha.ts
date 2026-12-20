// 【走破】（SD33-X01。Q16800〜Q16805）：
// effectGrant で付与されたバトル終了時予約（atBattleEnd requireGrantActive）に付与元（instanceId・effectId）を結び、
// バトル終了時の解決時点で付与元の効果がまだ有効（場にありLv維持・封印中・対象に届く）かを判定する
import type { EffectAction, GameState, PlayerId } from "../../type"
import { findInstanceAnywhere, getCard } from "../GameState"
import { effectSources } from "../../../../shared/rules"
import { grantReaches } from "../../../../shared/rules/lend"

export interface GrantSourceRef {
    instanceId: string
    effectId: string
}

// effectGrant で付与したアクション内の requireGrantActive つき atBattleEnd に付与元を結ぶ
export function bindGrantSourceToAction(action: EffectAction, grantSource: GrantSourceRef): EffectAction {
    if (action.type === "atBattleEnd") {
        if (action.requireGrantActive !== true) return action
        return { ...action, grantSource }
    }
    if (action.type === "directAttack" && action.then !== undefined) {
        const nextThen = action.then.map((a) => bindGrantSourceToAction(a, grantSource))
        return nextThen.some((a, i) => a !== action.then![i]) ? { ...action, then: nextThen } : action
    }
    if (action.type === "sequence") {
        const nextActions = action.actions.map((a) => bindGrantSourceToAction(a, grantSource))
        return nextActions.some((a, i) => a !== action.actions[i]) ? { ...action, actions: nextActions } : action
    }
    if (action.type === "if") {
        const nextThen = bindGrantSourceToAction(action.then, grantSource)
        const nextElse = action.else !== undefined ? bindGrantSourceToAction(action.else, grantSource) : undefined
        if (nextThen === action.then && nextElse === action.else) return action
        return { ...action, then: nextThen, ...(nextElse !== undefined ? { else: nextElse } : {}) }
    }
    if (action.type === "pay") {
        const nextThen = bindGrantSourceToAction(action.then, grantSource)
        return nextThen !== action.then ? { ...action, then: nextThen } : action
    }
    return action
}

// バトル終了時に、付与元の effectGrant がいまも対象（selfInstanceId）へ届いているか（Q16801）
export function isGrantedEffectStillActive(
    state: GameState,
    ownerPid: PlayerId,
    selfInstanceId: string | undefined,
    grantSource: GrantSourceRef,
): boolean {
    const source = effectSources(state, ownerPid).find((s) => s.instanceId === grantSource.instanceId)
    if (!source) return false
    const effect = getCard(source.cardId).effects.find((e) => e.kind === "effectGrant" && e.id === grantSource.effectId)
    if (!effect || effect.kind !== "effectGrant") return false
    if (selfInstanceId === undefined) return false
    const target = findInstanceAnywhere(state, selfInstanceId)
    if (!target) return false
    return grantReaches(state, ownerPid, source, effect, target)
}
