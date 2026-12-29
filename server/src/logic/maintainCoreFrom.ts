// FW1-15（BS48-X01【創聖】Q7743）：召喚時に置く維持コアの個数と出どころを限定する処理。
// 召喚するカードごとに、指定数だけ（リザーブからは置けず、2個以上も置けない）自分のフィールド／指定色の創界神ネクサスから置く
import { battlers, instColors } from "../../../shared/rules/level"
import { summonMinCores } from "../../../shared/rules/summonLevelCost"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import type { CardData, CardInstance, EffectAction, GameState, PlayerId } from "../type"
import type { MaintainCoreFrom } from "../types/moveCardsAction"
import { destroySpirit, vanishNexus } from "./removal"
import { findBattler, findNexus, getCard, log, suspend } from "./GameState"
import { moveSoulCore, normalReserveOf, soulCoreOnInstance, wouldDeplete } from "./soulCore"
import { summonPayPlan } from "./summonCores"

function grandwalkerPool(state: GameState, pid: PlayerId, spec: MaintainCoreFrom): CardInstance[] {
    const player = state.players[pid]
    return player.field.grandwalkers.filter(
        (gw) => gw.cores >= spec.count && (spec.grandwalkerColor === undefined || instColors(gw).includes(spec.grandwalkerColor)),
    )
}

function fieldPool(state: GameState, pid: PlayerId, spec: MaintainCoreFrom): CardInstance[] {
    const player = state.players[pid]
    return [...battlers(player), ...player.field.nexuses].filter((inst) => inst.cores >= spec.count)
}

// この個体から維持コア spec.count 個を取った残りの盤面で、召喚コスト cost と通行料 toll を払えるか
function canPayAfterTakingMaintainFrom(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    isGrandwalker: boolean,
    cost: number,
    toll: number,
    spec: MaintainCoreFrom,
): boolean {
    const player = state.players[pid]
    if (normalReserveOf(player) < toll) return false
    if (isGrandwalker) {
        return summonPayPlan(state, pid, cost + toll, false, false, undefined, 0) !== null
    }
    const origCores = inst.cores
    const origSoul = player.soulCore
    const hadSoul = origSoul?.zone === "instance" && origSoul.instanceId === inst.instanceId
    const takesSoul = hadSoul && origCores - 1 < spec.count
    inst.cores = origCores - spec.count
    if (takesSoul) player.soulCore = null
    try {
        return summonPayPlan(state, pid, cost + toll, false, false, undefined, 0) !== null
    } finally {
        inst.cores = origCores
        player.soulCore = origSoul
    }
}

export function maintainCoreSourceCandidates(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    cost: number,
    toll: number,
    spec: MaintainCoreFrom,
): string[] {
    if (summonMinCores(state, pid, card) > spec.count) return []
    const gws = grandwalkerPool(state, pid, spec).filter((gw) => canPayAfterTakingMaintainFrom(state, pid, gw, true, cost, toll, spec))
    const fields = fieldPool(state, pid, spec).filter((inst) => canPayAfterTakingMaintainFrom(state, pid, inst, false, cost, toll, spec))
    return [...gws, ...fields].map((i) => i.instanceId)
}

export function canPayWithMaintainCoreFrom(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    cost: number,
    toll: number,
    spec: MaintainCoreFrom,
): boolean {
    return maintainCoreSourceCandidates(state, pid, card, cost, toll, spec).length > 0
}

export function pickDefaultMaintainCoreSource(state: GameState, pid: PlayerId, candidateIds: string[], spec: MaintainCoreFrom): string | undefined {
    if (candidateIds.length === 0) return undefined
    const player = state.players[pid]
    const set = new Set(candidateIds)
    // 1. 創界神ネクサス（コアが多い方を優先。フィールドのスピリットを減らさない）
    const gws = player.field.grandwalkers.filter((gw) => set.has(gw.instanceId)).sort((a, b) => b.cores - a.cores)
    if (gws.length > 0) return gws[0]!.instanceId
    // 2. フィールド個体（取っても消滅しない方を優先、同条件ならコアが多い方）
    const fields = [...battlers(player), ...player.field.nexuses].filter((inst) => set.has(inst.instanceId))
    const safe = fields.filter((inst) => inst.cores - spec.count >= 1).sort((a, b) => b.cores - a.cores)
    if (safe.length > 0) return safe[0]!.instanceId
    return fields.sort((a, b) => b.cores - a.cores)[0]?.instanceId
}

export function askMaintainCoreSource(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    candidateIds: string[],
    spec: MaintainCoreFrom,
    resume: EffectAction,
    selfInstanceId: string | null,
): boolean {
    if (!state.interactiveTargets || candidateIds.length < 2) return false
    suspend(state, {
        pid,
        kind: "target",
        prompt: `${card.name}：置くコア${spec.count}個の移動元を選んでください`,
        candidates: candidateIds,
        optional: false,
        action: resume,
        selfInstanceId,
    })
    return true
}

export function takeMaintainCoreToReserve(
    state: GameState,
    pid: PlayerId,
    sourceId: string,
    count: number,
): { tookSoulCore: boolean; fieldSourceId: string | undefined } {
    const player = state.players[pid]
    const gw = player.field.grandwalkers.find((n) => n.instanceId === sourceId)
    if (gw) {
        gw.cores -= count
        player.reserve += count
        log(state, `${getCard(gw.cardId).name}のコア${count}個を召喚するカードに置くコアに充てた。`)
        return { tookSoulCore: false, fieldSourceId: undefined }
    }
    const inst = [...battlers(player), ...player.field.nexuses].find((i) => i.instanceId === sourceId)
    if (!inst) return { tookSoulCore: false, fieldSourceId: undefined }
    const hadSoul = soulCoreOnInstance(player, inst.instanceId)
    const tookSoulCore = hadSoul && inst.cores - 1 < count
    if (tookSoulCore) {
        moveSoulCore(player, { zone: "reserve" }, inst)
        if (count > 1) {
            inst.cores -= count - 1
            player.reserve += count - 1
        }
    } else {
        inst.cores -= count
        player.reserve += count
    }
    log(state, `${getCard(inst.cardId).name}のコア${count}個を召喚するカードに置くコアに充てた。`)
    return { tookSoulCore, fieldSourceId: inst.instanceId }
}

export function settleMaintainCoreSourceDeplete(state: GameState, pid: PlayerId, fieldSourceId: string | undefined): void {
    if (fieldSourceId === undefined) return
    const player = state.players[pid]
    const inst = findBattler(player, fieldSourceId)
    if (inst && (!isTrashWaiting(inst) || inst.waiting?.kind === "destroy") && wouldDeplete(state, pid, inst)) {
        destroySpirit(state, pid, inst.instanceId, "deplete", { ownerAction: true })
        return
    }
    const nx = findNexus(player, fieldSourceId)
    if (nx && !isTrashWaiting(nx) && wouldDeplete(state, pid, nx)) {
        vanishNexus(state, pid, nx.instanceId, pid)
    }
}
