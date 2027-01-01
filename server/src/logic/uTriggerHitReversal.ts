// Uトリガーのヒット効果に書かれた「相手」を「自分」に読み替える（BS26-080。Q25318・Q25319・Q25321）。
// 選ぶ人は、そのアルティメットの持ち主のまま。ヒット効果に使われている動作だけを書き換えるので、ヒット効果に新しい動作を足したらここも見る
import type { EffectAction } from "../type"

// 「相手は〜できない／ブロックする」はアタックした側の自分には意味が無いので消す（Q25320）
const ATTACK_ONLY = ["opponentMustBlock", "unblockable", "blockRequiresCount", "grantTrigger"]

export function reverseHit(a: EffectAction): EffectAction {
    switch (a.type) {
        case "sequence":
        case "simultaneous":
            return { ...a, actions: a.actions.map(reverseHit) }
        case "if":
            return { ...a, then: reverseHit(a.then), ...(a.else !== undefined ? { else: reverseHit(a.else) } : {}) }
        case "pay":
            return { ...a, then: reverseHit(a.then) }
        case "destroy":
        case "exhaust": {
            if (a.side !== undefined) return a
            const { chooserIsTarget: _c, ...rest } = a
            return { ...rest, side: "own" }
        }
        case "return":
            if (a.to === "tegamoto" || a.to === "deckTopOrBottom" || a.to === "trash" || a.to === "excluded") return a
            return a.side === undefined ? { ...a, side: "own" } : a
        case "discard":
            return a.side === "opponent" ? { ...a, side: "own" } : a
        case "removeCores":
            if (a.repeatByGrandwalkerPay !== undefined) return a // C-19 の同時繰り返しは陣営を反転しない
            return a.side === undefined || a.side === "opponent" ? { ...a, side: "own" } : a
        case "lifeCrush":
            if (a.count === undefined) throw new Error("lifeCrush: declared が未置換のまま解決された")
            return { type: "removeCores", side: "own", from: ["life"], to: a.dest, count: a.count, ...(a.countCounter !== undefined ? { countCounter: a.countCounter } : {}) }
        case "bpMinus":
            return { type: "timedEffect", content: [{ type: "bp", amount: -a.amount }], duration: a.scope === "battle" ? "battle" : "turn", side: "own", count: a.count ?? 1 }
        case "timedEffect": {
            if (a.target !== "self") return a.side === undefined ? { ...a, side: "own" } : a
            return { ...a, content: a.content.filter((c) => !ATTACK_ONLY.includes(c.type)) }
        }
        default:
            return a
    }
}
