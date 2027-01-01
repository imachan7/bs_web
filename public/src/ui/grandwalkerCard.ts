// 場の創界神ネクサスの、並び順・【神技】【転神】【神域】のボタン・コアを動かせない理由の文
import type { CardInstance, GameView } from "../../../server/src/type"
import type { BoardPlayer } from "../../../shared/board"
import { tr } from "../../../shared/i18n"
import { activatableAbilities, battlers, grandwalkerSkills, isTenshin } from "../../../shared/rules"
import { card } from "../../../shared/cardDb"
import type { GrandwalkerEffectDef } from "../../../server/src/type"

// 【転神】中の創界神ネクサスをスピリット段へ移して見せるかの唯一の判定（自分・相手・PC・スマホ共通）。
// 盤面のデータ（field.grandwalkers）は変えず、描画の置き場だけを切り替える
export function showsInSpiritZone(inst: CardInstance): boolean {
    return isTenshin(inst)
}

// スピリット段に並べる個体（スピリット・アルティメット＋【転神】中の創界神ネクサス）
export function spiritRow(player: BoardPlayer): CardInstance[] {
    const moved = player.field.grandwalkers.filter(showsInSpiritZone)
    const base = battlers(player)
    return moved.length === 0 ? base : [...base, ...moved]
}

// 普通のネクサスと、場に出た順に1列で並べる（置き場ごとに並べると、配置のたびに後ろの置き場のカードがずれる）。instanceId は出た順の通し番号。
// 【転神】中でスピリット段に移している創界神ネクサスはここから外し、2か所に出さない
export function nexusRow(field: { nexuses: CardInstance[]; grandwalkers: CardInstance[]; creationStones: CardInstance[] }): CardInstance[] {
    const rest = [...field.grandwalkers.filter((g) => !showsInSpiritZone(g)), ...field.creationStones].sort((a, b) => (a.instanceId < b.instanceId ? -1 : a.instanceId > b.instanceId ? 1 : 0))
    const row: CardInstance[] = []
    for (const nexus of field.nexuses) {
        while (rest[0] !== undefined && rest[0].instanceId < nexus.instanceId) row.push(rest.shift()!)
        row.push(nexus)
    }
    return [...row, ...rest]
}

// 使うコアの数で呼び分けるので「起動」ではなく「神技：N」「転神：N」と出し、1枚に2つあれば2つとも出す。コアが足りないものは押せない形で残りの数を出す
export function skillButtons(view: GameView, inst: CardInstance, mobile: boolean): HTMLButtonElement[] {
    return grandwalkerSkills(view, view.you, inst).map(({ effectId, cost, missing, instanceId, kind }) => {
        const btn = document.createElement("button")
        btn.className = "activate-badge skill-badge"
        btn.dataset.activate = instanceId
        btn.dataset.effect = effectId
        btn.textContent = kind === "tenshin" ? tr`転神：${cost}` : tr`神技：${cost}`
        btn.title = tr`このネクサスのコア${cost}個をボイドに置いて発揮する`
        if (missing > 0) {
            btn.disabled = true
            const short = document.createElement("span")
            short.className = "skill-short"
            short.textContent = mobile ? tr`（あと${missing}個）` : tr`あと${missing}個`
            btn.appendChild(short)
        }
        return btn
    })
}

// 【神技：N】のボタンに出ない、今使える起動効果。フラッシュで使う【神域】（CB07-CP01 ほか）と、
// コアの数を選ぶ【神技：3/5】（BS46-X09 創界神ゼウス）がここに来る。使えるときだけ出し、
// ボタンの文字は効果の ability（神技／神域）で呼び分ける（#2408）
export function domainButtons(view: GameView, inst: CardInstance): HTMLButtonElement[] {
    const skills = grandwalkerSkills(view, view.you, inst)
    return activatableAbilities(view, view.you, inst)
        .filter((a) => !skills.some((s) => s.effectId === a.effectId))
        .map((a) => {
            // 合体中の神話ブレイヴの効果は、ブレイヴのカードから引く
            const source = view.players[view.you].field.combinedBraves.find((b) => b.instanceId === a.instanceId) ?? inst
            const ability = (card(source.cardId).effects.find((e) => e.id === a.effectId) as GrandwalkerEffectDef | undefined)?.ability
            const btn = document.createElement("button")
            btn.className = "activate-badge skill-badge"
            btn.dataset.activate = a.instanceId ?? inst.instanceId
            btn.dataset.effect = a.effectId
            btn.textContent = ability === "skill" ? tr`神技` : tr`神域`
            btn.title = ability === "skill" ? tr`【神技】の効果を使う` : tr`【神域】の効果を使う`
            return btn
        })
}

// コアを動かす場面（自分のメインステップ・支払い中）で押したときに出す理由
export function coreLockedNote(view: GameView, paying: boolean): string | null {
    const mainFree = view.turnPlayer === view.you && view.phase === "main" && !view.battle
    return paying || mainFree ? tr`創界神ネクサスのコアは移動できず、支払いにも使えません` : null
}
