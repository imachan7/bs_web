// 「自分のトラッシュにある〜が持つ『〜時』効果すべてを、このスピリットが得る」（kind:"gainTrashTriggers"。CB01-X01）。
// 得た効果はこのスピリット自身の効果として発揮する（色・種別・Lv はこのスピリット。Q12877・2026-12-25 ユーザー確認）ので、
// 「トラッシュのカードの効果は使えない」の影響は受けない（Q12879）
import { noteCoverage } from "../../../shared/coverage"
import { matchesPick } from "../../../shared/rules/cardPick"
import { entryActive } from "../../../shared/rules/effectStop"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import type { TriggerEvent } from "../type"
import { getCard } from "./GameState"
import { bindEntry } from "./entryBinding"

type Triggered = Extract<EffectDef, { kind: "triggered" }>

// gainId：得させている継続効果の id。後回しにした誘発の Lv の見直しは、このカードが持つこの効果で行う
export function gainedTrashTriggers(state: GameState, owner: PlayerId, inst: CardInstance, event: TriggerEvent, level: number): { effect: Triggered; src: CardInstance; gainId: string }[] {
    const out: { effect: Triggered; src: CardInstance; gainId: string }[] = []
    for (const gain of getCard(inst.cardId).effects) {
        if (gain.kind !== "gainTrashTriggers" || gain.trigger !== event || !entryActive(state, owner, inst, gain, level)) continue
        const copies = new Map<string, number>()
        for (const cardId of state.players[owner].trashCards) {
            if (!matchesPick(cardId, gain.pick, undefined, inst.cardId, state, owner)) continue
            const copy = (copies.get(cardId) ?? 0) + 1
            copies.set(cardId, copy)
            for (const effect of getCard(cardId).effects) {
                if (effect.kind !== "triggered" || effect.trigger !== event) continue
                noteCoverage(gain, "gainTrashTriggers")
                // whileEntry の印は「得させている効果」に束縛する：得ている間だけ効き、2枚分は重なる（Q12878）。
                // id は1枚ごとに変え、同じカード2枚・場の自分と同じカードの効果を別々の誘発として扱わせる
                const key = `${cardId}#${copy}:${effect.id}`
                const bound = bindEntry({ ...effect, id: `${gain.id}@${key}` } as Triggered, inst, { effectId: gain.id, copyKey: key })
                out.push({ effect: bound, src: inst, gainId: gain.id })
            }
        }
    }
    return out
}
