// フィールドイベントで動いたカードのコスト・チーム・系統・色を、効果の「対象の条件」に差し込む（fieldEventTriggers.ts が使う）
import type { Color, EffectAction } from "../type"

// カードの効果の中に「アタックステップを終了する」（endAttackStep／endAttackStepAfterBattle）が含まれるか。
// sequence・if・pay などに入れ子になった action まで辿る（magicHasEndAttackStep の判定。BS25-011）
// pick の costVsEventTarget を「イベント対象のコスト未満／より高い」（cost.max / cost.min）に置き換えた action を返す。含まなければ undefined。
// sequence の直下の moveCards にも効く（BS26-067。先に revealOpen してから比べる形）。
export function bindEventTargetCostPick(action: EffectAction, eventCost: number): EffectAction | undefined {
    if (action.type === "moveCards" && action.pick?.costVsEventTarget !== undefined) {
        const { costVsEventTarget, ...pickRest } = action.pick
        let boundCost: { min?: number; max?: number }
        if (costVsEventTarget === "lower") {
            boundCost = { max: eventCost - 1 }
        } else if (costVsEventTarget === "higher") {
            boundCost = { min: eventCost + 1 }
        } else {
            const _exhaustive: never = costVsEventTarget
            throw new Error(`想定外の costVsEventTarget: ${String(_exhaustive)}`)
        }
        return { ...action, pick: { ...pickRest, cost: boundCost } }
    }
    if (action.type === "sequence") {
        let changed = false
        const actions = action.actions.map((a) => {
            const bound = bindEventTargetCostPick(a, eventCost)
            if (bound === undefined) return a
            changed = true
            return bound
        })
        return changed ? { ...action, actions } : undefined
    }
    return undefined
}

// pick の sameTeamAsEventSubject をイベント主体のチーム集合（team 配列）に置き換えた action を返す（BSC23-045-2）
export function bindEventSubjectTeamPick(action: EffectAction, teams: string[]): EffectAction | undefined {
    if (action.type === "moveCards" && action.pick?.sameTeamAsEventSubject) {
        const { sameTeamAsEventSubject: _s, ...pickRest } = action.pick
        return { ...action, pick: { ...pickRest, team: teams } }
    }
    if (action.type === "sequence") {
        let changed = false
        const actions = action.actions.map((a) => {
            const bound = bindEventSubjectTeamPick(a, teams)
            if (bound === undefined) return a
            changed = true
            return bound
        })
        return changed ? { ...action, actions } : undefined
    }
    return undefined
}

// pick の sameFamilyAsEventSubject をイベント主体の系統集合（family 配列）に置き換えた action を返す（BS38-RVX05-2）
export function bindEventSubjectFamilyPick(action: EffectAction, families: string[]): EffectAction | undefined {
    if (action.type === "moveCards" && action.pick?.sameFamilyAsEventSubject) {
        const { sameFamilyAsEventSubject: _s, ...pickRest } = action.pick
        return { ...action, pick: { ...pickRest, family: families } }
    }
    if (action.type === "sequence") {
        let changed = false
        const actions = action.actions.map((a) => {
            const bound = bindEventSubjectFamilyPick(a, families)
            if (bound === undefined) return a
            changed = true
            return bound
        })
        return changed ? { ...action, actions } : undefined
    }
    return undefined
}

// removeOneOfAnyType の sameColorAsEventSubject をイベント主体の色集合（colors 配列）に置き換えた action を返す（BS43-078-1）
export function bindEventSubjectColorFilter(action: EffectAction, colors: Color[]): EffectAction | undefined {
    if (action.type === "removeOneOfAnyType" && action.sameColorAsEventSubject) {
        const { sameColorAsEventSubject: _s, ...rest } = action
        return { ...rest, colors }
    }
    if (action.type === "sequence") {
        let changed = false
        const actions = action.actions.map((a) => {
            const bound = bindEventSubjectColorFilter(a, colors)
            if (bound === undefined) return a
            changed = true
            return bound
        })
        return changed ? { ...action, actions } : undefined
    }
    return undefined
}
