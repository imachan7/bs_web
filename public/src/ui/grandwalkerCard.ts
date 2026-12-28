// 場の創界神ネクサスの、並び順・【神技】【転神】のボタン・コアを動かせない理由の文
import type { CardInstance, GameView } from "../../../server/src/type"
import type { BoardPlayer } from "../../../shared/board"
import { tr } from "../../../shared/i18n"
import { battlers, grandwalkerSkills, grandwalkerTenshins, isTenshin } from "../../../shared/rules"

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
export function nexusRow(field: { nexuses: CardInstance[]; grandwalkers: CardInstance[] }): CardInstance[] {
    const rest = field.grandwalkers.filter((g) => !showsInSpiritZone(g))
    const row: CardInstance[] = []
    for (const nexus of field.nexuses) {
        while (rest[0] !== undefined && rest[0].instanceId < nexus.instanceId) row.push(rest.shift()!)
        row.push(nexus)
    }
    return [...row, ...rest]
}

// 使うコアの数で呼び分けるので「起動」ではなく「神技：N」「転神：N」と出し、1枚に2つあれば2つとも出す。コアが足りないものは押せない形で残りの数を出す
export function skillButtons(view: GameView, inst: CardInstance, mobile: boolean): HTMLButtonElement[] {
    const entries = [
        ...grandwalkerSkills(view, view.you, inst).map((s) => ({ ...s, label: tr`神技：${s.cost}` })),
        ...grandwalkerTenshins(view, view.you, inst).map((s) => ({ ...s, label: tr`転神：${s.cost}` })),
    ]
    return entries.map(({ effectId, cost, missing, instanceId, label }) => {
        const btn = document.createElement("button")
        btn.className = "activate-badge skill-badge"
        btn.dataset.activate = instanceId
        btn.dataset.effect = effectId
        btn.textContent = label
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

// コアを動かす場面（自分のメインステップ・支払い中）で押したときに出す理由
export function coreLockedNote(view: GameView, paying: boolean): string | null {
    const mainFree = view.turnPlayer === view.you && view.phase === "main" && !view.battle
    return paying || mainFree ? tr`創界神ネクサスのコアは移動できず、支払いにも使えません` : null
}
