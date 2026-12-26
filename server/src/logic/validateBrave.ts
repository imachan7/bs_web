// メインステップのブレイヴの操作（合体・交換・左右の入れ替え・分離）を宣言できるか
import { braveKindRules } from "../../../shared/rules/braveKind"
import type { GameState, PaySource, PlayerId } from "../type"
import { findSpirit, getCard } from "./GameState"
import { hostsOf, battlers, canSwapImajinSlot } from "../../../shared/rules"
import { braveCombineCandidates, braveExchangeTargets, detachBraveDenial } from "../../../shared/summon"
import { braveKeepCores } from "../../../shared/rules"
import { checkMainTiming, validatePaySources } from "./RuleValidator"

// メインステップの任意合体（docs/design/BRAVE.md §6.4）。
// 合体先の候補列挙は braveCombineCandidates に一本化する（サーバーとUIで判定を共有し、
// 「UIにボタンが出るのにサーバーが弾く」ズレを構造的に防ぐ。§5.0 の規則）
export function validateCombineBrave(
    state: GameState,
    pid: PlayerId,
    braveInstanceId: string,
    hostInstanceId: string,
): string | null {
    const timing = checkMainTiming(state, pid)
    if (timing) return timing
    const player = state.players[pid]
    const brave =
        findSpirit(player, braveInstanceId) ??
        player.field.combinedBraves.find((b) => b.instanceId === braveInstanceId)
    if (!brave) return "対象のブレイヴが見つかりません"
    const braveCard = getCard(brave.cardId)
    if (braveCard.type !== "brave") return "ブレイヴカードではありません"
    // 異魔神ブレイヴで空いた枠があるときだけ、既に1体と合体中でも2体目との合体を通す（Q565・Q11853）
    const alreadyCombined = player.field.combinedBraves.some((b) => b.instanceId === braveInstanceId)
    if (alreadyCombined && hostsOf(player, brave).length >= braveKindRules(brave.cardId).maxHosts) {
        return "ブレイヴが合体しているため合体できません"
    }
    if ((brave.braveRefs ?? []).length > 0) return "ブレイヴが合体しているため合体できません"
    if (!braveCombineCandidates(state, pid, brave.cardId, { braveInstanceId }).includes(hostInstanceId)) {
        return "そのスピリットには合体できません"
    }
    return null
}

// メインステップの交換（§6.4.1）
export function validateExchangeBrave(state: GameState, pid: PlayerId, braveInstanceId: string, toInstanceId: string, fromHostInstanceId?: string): string | null {
    const timing = checkMainTiming(state, pid)
    if (timing) return timing
    if (!braveExchangeTargets(state, pid, braveInstanceId, fromHostInstanceId).includes(toInstanceId)) return "そのスピリットとは交換できません"
    return null
}

// メインステップの異魔神ブレイヴ左右入れ替え（Q576）
export function validateSwapImajinSlot(state: GameState, pid: PlayerId, braveInstanceId: string): string | null {
    const timing = checkMainTiming(state, pid)
    if (timing) return timing
    if (!canSwapImajinSlot(state, pid, braveInstanceId)) return "このブレイヴの左右は入れ替えられません"
    return null
}

// メインステップの任意分離（§6.4）。**効果による分離（コア不要）とは別の手順**で、
// スピリット状態のLv1維持コスト以上のコアを置く必要がある
export function validateDetachBrave(
    state: GameState,
    pid: PlayerId,
    braveInstanceId: string,
    paySources?: PaySource[],
    hostInstanceId?: string,
    placeSoulCoreFromReserve?: boolean,
): string | null {
    const timing = checkMainTiming(state, pid)
    if (timing) return timing
    const denial = detachBraveDenial(state, pid, braveInstanceId, hostInstanceId)
    if (denial) return denial
    const brave = state.players[pid].field.combinedBraves.find((b) => b.instanceId === braveInstanceId)!
    // 分離は「置くコア」だけの支払い。includeSoulCore（コスト用→トラッシュ）は使えず、置くコア（placeSoulCoreFromReserve／soulCoreToMaintain）だけ使える
    if (paySources?.some((s) => s.includeSoulCore === true)) return "[ソウルコア]はコストとしてのみ支払えます"
    // 片方だけ外して合体継続するときは、スピリット状態にならないので置くコアは要らない
    const hostCount = battlers(state.players[pid]).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === braveInstanceId)).length
    const need = hostInstanceId !== undefined && hostCount > 1 ? 0 : braveKeepCores(brave)
    if ((placeSoulCoreFromReserve === true || paySources?.some((s) => s.soulCoreToMaintain === true)) && need < 1) {
        return "維持コアを置かないため[ソウルコア]を置くコアに使えません"
    }
    return validatePaySources(state, pid, need, paySources, placeSoulCoreFromReserve === true)
}
