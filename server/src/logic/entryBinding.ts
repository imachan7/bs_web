// 誘発エントリの action の中の whileEntry:true（宣言時の処理に続く BP+ など）を、発生源とエントリ id に束縛し直す。
// 記録は action に入れて運ぶので、選択待ちや再開フレームを挟んでも一緒に残る（記録の枠や state の一時欄は使わない）
import type { CardInstance, EffectDef } from "../type"

export function bindEntry<T extends EffectDef>(effect: T, src: CardInstance): T {
    if (effect.kind !== "triggered") return effect
    const walk = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(walk)
        if (v === null || typeof v !== "object") return v
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(v)) out[k] = walk(x)
        if (out.type === "timedEffect" && out.whileEntry === true) out.whileEntry = { sourceInstanceId: src.instanceId, effectId: effect.id }
        return out
    }
    return JSON.stringify(effect.action).includes('"whileEntry":true') ? { ...effect, action: walk(effect.action) as typeof effect.action } : effect
}
