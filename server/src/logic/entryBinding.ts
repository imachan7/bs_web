// 誘発エントリ（triggered・fieldEvent）の action の中の whileEntry:true（宣言時の処理に続く BP+ など）を、発生源とエントリ id に束縛し直す。
// 記録は action に入れて運ぶので、選択待ちや再開フレームを挟んでも一緒に残る（記録の枠や state の一時欄は使わない）
// slot：エントリの中のどの手かを表す番号。同じエントリの再発火では同じ slot になるので重複除去で重ならず、
// 別の手（hit と hitBonus）は別の slot になるので重なる。同じアクション木が2回現れる場合（合体アタックの
// 繰り返しの包みで同じ action オブジェクトが2回出る）は、同じ手として同じ slot を振る
// gained：別のカードから得た効果。有効かどうかは「得させている効果」で見て、copyKey（どのカードの写しか）ごとに重ねる
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import { currentLevel, effectSources } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { getCard } from "./GameState"

// atBattleEnd.requireSelfEntryActive（CB06-010 Q13287・Q13288）：
// バトル終了時点で発生源が同一カードのまま場にあり、その効果エントリが有効（Lv維持・無効化されていない）か
export function isSelfEntryStillActive(
    state: GameState,
    ownerPid: PlayerId,
    src: { instanceId: string; cardId: string; effectId: string },
): boolean {
    const inst = effectSources(state, ownerPid).find((s) => s.instanceId === src.instanceId)
    if (!inst || inst.cardId !== src.cardId) return false
    const effect = getCard(inst.cardId).effects.find((e) => e.id === src.effectId)
    if (!effect || !("levels" in effect)) return false
    return entryActive(state, ownerPid, inst, effect, currentLevel(inst).level)
}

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
        if (out.type === "atBattleEnd" && out.requireSelfEntryActive === true) {
            out.selfEntrySource = { instanceId: src.instanceId, cardId: src.cardId, effectId: gained?.effectId ?? effect.id }
        }
        return out
    }
    // EffectDef の種類が多く、絞り込んだ型のまま展開すると型の計算が上限を超える（TS2590）
    const json = JSON.stringify(effect.action)
    return json.includes('"whileEntry":true') || json.includes('"requireSelfEntryActive":true') ? ({ ...(effect as object), action: walk(effect.action) } as T) : effect
}
