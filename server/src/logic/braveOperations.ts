// メインステップのブレイヴの操作（任意の合体・分離・交換・異魔神の左右入れ替え）
import { restedByKind } from "../../../shared/rules/braveKind"
import { allBraveHosts, isGrandwalkerHost } from "../../../shared/rules/sagaBrave"
import { braveExchangePlan } from "../../../shared/summon"
import type { CardInstance, GameState, PaySource, PlayerId } from "../type"
import { findSpirit, getCard, log } from "./GameState"
import { swapImajinSlots } from "./brave"
import { attachBrave, detachBraveVoluntary, checkExhaustOnCoreChange, recordCorePlaced } from "./EffectModules"
import { validateCombineBrave, validateExchangeBrave, validateSwapImajinSlot, validateDetachBrave } from "./validateBrave"

// メインステップの任意合体（docs/design/BRAVE.md §6.4）
export function doCombineBrave(state: GameState, pid: PlayerId, braveInstanceId: string, hostInstanceId: string): string | null {
    const error = validateCombineBrave(state, pid, braveInstanceId, hostInstanceId)
    if (error) return error
    const player = state.players[pid]
    const brave =
        findSpirit(player, braveInstanceId) ??
        player.field.combinedBraves.find((b) => b.instanceId === braveInstanceId)
    const host = allBraveHosts(player).find((sp) => sp.instanceId === hostInstanceId)
    if (!brave || !host) return "対象のカードが見つかりません"
    const moved = brave.cores
    attachBrave(state, pid, host, brave, { afterCombine: true })
    if (state.pendingChoice !== null) return null
    // 効果以外でホストのコアが増えたので、相手の魔帝の寝所などで疲労する（ブレイヴQ&A Q7）。
    // 創界神ネクサスへの合体ではコアはすべてリザーブへ行くためホストに置かれない（Q1207）
    if (moved > 0 && !isGrandwalkerHost(player, host)) {
        recordCorePlaced(state, host, false)
        checkExhaustOnCoreChange(state, pid, host)
    }
    log(state, `${player.name}は${getCard(brave.cardId).name}を${getCard(host.cardId).name}に合体させた。`)
    return null
}

// メインステップの任意分離（§6.4）。コアの支払いは detachBraveVoluntary が行う
export function doDetachBrave(state: GameState, pid: PlayerId, braveInstanceId: string, paySources?: PaySource[], hostInstanceId?: string, placeSoulCoreFromReserve?: boolean): string | null {
    const error = validateDetachBrave(state, pid, braveInstanceId, paySources, hostInstanceId, placeSoulCoreFromReserve)
    if (error) return error
    const player = state.players[pid]
    const brave = player.field.combinedBraves.find((b) => b.instanceId === braveInstanceId)
    const hosts = allBraveHosts(player).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === braveInstanceId))
    const host = hostInstanceId === undefined ? hosts[0] : hosts.find((sp) => sp.instanceId === hostInstanceId)
    if (!brave || !host) return "対象のカードが見つかりません"
    detachBraveVoluntary(state, pid, host, brave, paySources, hostInstanceId !== undefined && hosts.length > 1, placeSoulCoreFromReserve)
    return null
}

// メインステップのブレイヴの交換（BRAVE.md §6.4.1）。スピリット状態を経ずに付け直すので、コアは動かさない。
// 疲労は移動元を引き継ぐ（外すときに写し、attachBrave の疲労合成で移動先へ伝わる。§12.5）
export function doExchangeBrave(state: GameState, pid: PlayerId, braveInstanceId: string, toInstanceId: string, fromHostInstanceId?: string): string | null {
    const error = validateExchangeBrave(state, pid, braveInstanceId, toInstanceId, fromHostInstanceId)
    if (error) return error
    const plan = braveExchangePlan(state, pid, braveInstanceId, toInstanceId, fromHostInstanceId)
    if (!plan) return "そのスピリットとは交換できません"
    const player = state.players[pid]
    const from = fromHostInstanceId === undefined
        ? allBraveHosts(player).find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === braveInstanceId))
        : allBraveHosts(player).find((sp) => sp.instanceId === fromHostInstanceId)
    const to = allBraveHosts(player).find((sp) => sp.instanceId === toInstanceId)
    if (!from || !to) return "対象のカードが見つかりません"
    // 入れ替えで戻るブレイヴの枠も、外す前に同じ判定で決める（異魔神は元の左右を優先。#1716）
    const backId = plan.mode === "swap" ? to.braveRefs![0]!.instanceId : undefined
    const backPlan = backId === undefined ? null : braveExchangePlan(state, pid, backId, from.instanceId)
    if (backId !== undefined && !backPlan) return "そのスピリットとは交換できません"
    const take = (host: CardInstance, id: string): CardInstance | undefined => {
        host.braveRefs = (host.braveRefs ?? []).filter((r) => r.instanceId !== id)
        if (host.braveRefs.length === 0) delete host.braveRefs
        // 異魔神の左右合体で片方だけ交換するときは、実体は残りのホストと合体したまま combinedBraves に残す
        const stillCombined = allBraveHosts(player).some((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === id))
        const at = player.field.combinedBraves.findIndex((b) => b.instanceId === id)
        const brave = at === -1 ? undefined : stillCombined ? player.field.combinedBraves[at] : player.field.combinedBraves.splice(at, 1)[0]
        if (brave) brave.isRested = restedByKind(brave.cardId, host.isRested)
        return brave
    }
    const moving = take(from, braveInstanceId)
    const back = backId === undefined ? undefined : take(to, backId)
    if (!moving) return "対象のブレイヴが見つかりません"
    attachBrave(state, pid, to, moving, { slot: plan.slot })
    if (back && backPlan) attachBrave(state, pid, from, back, { slot: backPlan.slot })
    log(state, back
        ? `${player.name}は${getCard(from.cardId).name}と${getCard(to.cardId).name}のブレイヴを入れ替えた。`
        : `${player.name}は${getCard(moving.cardId).name}を${getCard(to.cardId).name}に合体させ直した。`)
    return null
}

// メインステップの異魔神ブレイヴ左右入れ替え（Q576）。実処理は brave.ts の swapImajinSlots
export function doSwapImajinSlot(state: GameState, pid: PlayerId, braveInstanceId: string): string | null {
    const error = validateSwapImajinSlot(state, pid, braveInstanceId)
    if (error) return error
    return swapImajinSlots(state, pid, braveInstanceId)
}
