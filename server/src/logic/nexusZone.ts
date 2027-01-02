// ネクサスを場に出す・場から外す所の共通部分。置き場とコアの行き先は種類の決まり（shared/rules/grandwalker.ts）で決まる。
// カードの行き先（トラッシュ・手札・デッキ）と、配置時・離脱時の誘発は呼び出し側が受け持つ
import { nexusInstances, nexusKindRules } from "../../../shared/rules/grandwalker"
import type { CardInstance, GameState, PlayerId, PlayerState } from "../type"
import { getCard, log } from "./GameState"
import { soulCoreLeavesField } from "./soulCore"
import { trashUnderCards } from "./zones/underCards"

export function placeNexusOnField(player: PlayerState, inst: CardInstance): void {
    player.field[nexusKindRules(inst.cardId).zone].push(inst)
}

// 場にいなければ undefined。onSoulToReserve は[ソウルコア]がリザーブへ移ったことを呼び出し側へ運ぶ必須コールバック（CB09-037-1）。
// coresToTrash:true のとき、通常リザーブへ戻るコア（ソウルコア含む）をトラッシュへ置く（C16A-6：CB16-010）
export function takeNexusOffField(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
    onSoulToReserve: () => void,
    coresToTrash = false,
): CardInstance | undefined {
    const player = state.players[ownerPid]
    const inst = nexusInstances(player).find((n) => n.instanceId === instanceId)
    if (!inst) return undefined
    const rules = nexusKindRules(inst.cardId)
    const zone = player.field[rules.zone]
    zone.splice(zone.indexOf(inst), 1)
    trashUnderCards(state, ownerPid, inst) // 下のカードは場を離れるとき破棄（BS25-069。トラッシュでは下のカードが先）
    // 案B-inside: 先に[ソウルコア]を退避させる（inst.cores の数値も動かす）。ボイドへは行けないので、行き先がボイドの種類でもリザーブへ（SOULCORE.md §1）
    const soulDest = coresToTrash && rules.coresOnLeave === "reserve" ? "trash" : "reserve"
    soulCoreLeavesField(player, inst, soulDest, onSoulToReserve)
    if (rules.coresOnLeave === "reserve") {
        if (coresToTrash) player.trashCores += inst.cores
        else player.reserve += inst.cores
    } else if (inst.cores > 0) log(state, `${getCard(inst.cardId).name}の上のコア${inst.cores}個はボイドに置かれた。`)
    return inst
}
