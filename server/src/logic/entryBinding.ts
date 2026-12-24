// 誘発エントリ（triggered・fieldEvent）の action の中の whileEntry:true（宣言時の処理に続く BP+ など）を、発生源とエントリ id に束縛し直す。
// 記録は action に入れて運ぶので、選択待ちや再開フレームを挟んでも一緒に残る（記録の枠や state の一時欄は使わない）
// slot：エントリの中のどの手かを表す番号。同じエントリの再発火では同じ slot になるので重複除去で重ならず、
// 別の手（hit と hitBonus）は別の slot になるので重なる。同じアクション木が2回現れる場合（合体アタックの
// 繰り返しの包みで同じ action オブジェクトが2回出る）は、同じ手として同じ slot を振る
// gained：別のカードから得た効果。有効かどうかは「得させている効果」で見て、copyKey（どのカードの写しか）ごとに重ねる
import type { CardInstance, EffectDef } from "../type"

export function bindEntry<T extends EffectDef>(effect: T, src: CardInstance, gained?: { effectId: string; copyKey: string }): T {
    if (effect.kind !== "triggered" && effect.kind !== "fieldEvent" && effect.kind !== "activated") return effect
    const slots = new Map<object, number>()
    let next = 0
    const walk = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(walk)
        if (v === null || typeof v !== "object") return v
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(v)) out[k] = walk(x)
        if (out.type === "timedEffect" && out.whileEntry === true) {
            let slot = slots.get(v)
            if (slot === undefined) {
                slot = next
                next += 1
                slots.set(v, slot)
            }
            out.whileEntry = { sourceInstanceId: src.instanceId, effectId: gained?.effectId ?? effect.id, slot, ...(gained !== undefined ? { copyKey: gained.copyKey } : {}) }
        }
        return out
    }
    // EffectDef の種類が多く、絞り込んだ型のまま展開すると型の計算が上限を超える（TS2590）
    return JSON.stringify(effect.action).includes('"whileEntry":true') ? ({ ...(effect as object), action: walk(effect.action) } as T) : effect
}
