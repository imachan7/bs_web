// 相手の破棄済みバーストを自分が発動するときの自己移動抑止（BS34-054-3・Q5714・Q5717）。
// カード自身をトラッシュから場・手札等へ移すアクションだけを noop に置き換え、残りの効果はそのまま発揮させる
import type { EffectAction } from "../../type"

export function stripBurstSelfMove(action: EffectAction): EffectAction {
    switch (action.type) {
        case "summon":
            return action.from === "burst" ? { type: "noop" } : action
        case "deployNexus":
            return action.from === "burst" ? { type: "noop" } : action
        case "resetSelfBurst":
            return { type: "noop" }
        case "sequence":
            return { ...action, actions: action.actions.map(stripBurstSelfMove) }
        case "simultaneous":
            return { ...action, actions: action.actions.map(stripBurstSelfMove) }
        case "if":
            return {
                ...action,
                then: stripBurstSelfMove(action.then),
                ...(action.else !== undefined ? { else: stripBurstSelfMove(action.else) } : {}),
            }
        case "pay":
            return { ...action, then: stripBurstSelfMove(action.then) }
        case "chooseActionMode":
            return {
                ...action,
                modes: action.modes.map((m) => ({ ...m, actions: m.actions.map(stripBurstSelfMove) })),
            }
        default:
            return action
    }
}
