// 破壊後バースト：同時に破壊された分をまとめ、トラッシュに置き終えてから1回だけ確認する（BURST.md §1.4）
import type { BurstDestroyedMember, Color, GameState, PlayerId } from "../type"
import { getCard } from "./GameState"
import { fireBurstsForCheck } from "./keywords/burst"
import { fireQueuedHandGained, fireQueuedHandReduced } from "./fieldEventTriggers"

// 破壊後バーストを、pendingBurstDestroyQueue にたまった分だけまとめて発火する。handleAction の末尾
// （ブレイヴの「残す/残さない」確認まで決着した安全な地点）から呼ぶ。groupKey＋持ち主単位でまとめ、同時破壊グループは1回にする（TIMING_CHART.md ＞６）
export function fireQueuedDestroyBursts(state: GameState): void {
    if (state.pendingChoice || state.winner) return
    // ブレイヴの「残す/残さない」がまだ決着していない間は、コストが確定しないので待つ
    if ((state.pendingBraveKeeps?.length ?? 0) > 0) return
    // コアの行き先選び（destroyedCoresToSelf）も同じく、決着するまで待つ
    if ((state.pendingCoreDestinations?.length ?? 0) > 0) return
    // 確定で手札に加わった分（BS33-028-2）の「手札が増えた」と、手札から離れた分の「手札が減った」はこの地点でバーストより先に出す
    fireQueuedHandGained(state)
    if (state.pendingChoice || state.winner) return
    fireQueuedHandReduced(state)
    if (state.pendingChoice || state.winner) return
    const queue = state.pendingBurstDestroyQueue
    if (!queue || queue.length === 0) return
    delete state.pendingBurstDestroyQueue
    const groups = new Map<string, typeof queue>()
    for (const e of queue) {
        const key = `${e.pid}:${e.groupKey}`
        const arr = groups.get(key)
        if (arr) arr.push(e)
        else groups.set(key, [e])
    }
    for (const members of groups.values()) {
        if (state.pendingChoice || state.winner) return
        const pid = members[0]!.pid
        const player = state.players[pid]
        const colors = new Set<Color>()
        const costs: number[] = []
        const memberInfos: BurstDestroyedMember[] = []
        let destroyedBp = 0
        let byOpponentEffect = false
        let vanishedByOpponentEffect = false
        let forbiddenBy: PlayerId | undefined
        for (const m of members) {
            for (const c of m.colors) colors.add(c)
            const braveCost = m.braves
                .filter((b) => !player.field.spirits.some((s) => s.instanceId === b.instanceId))
                .reduce((sum, b) => sum + b.cost, 0)
            costs.push(m.hostCost + braveCost)
            memberInfos.push({ type: getCard(m.cardId).type, colors: m.colors, cost: m.hostCost + braveCost, families: m.families, name: m.name, ...(m.namesAs !== undefined ? { namesAs: m.namesAs } : {}) })
            destroyedBp = Math.max(destroyedBp, m.destroyedBp)
            byOpponentEffect ||= m.byOpponentEffect
            vanishedByOpponentEffect ||= m.vanishedByOpponent === true
            forbiddenBy ??= m.forbiddenBy
        }
        // destroyedAsTarget：1体なら cardId を対象として、2体以上なら全員の cardId を候補として渡す（戻す1枚は持ち主が選ぶ。SD23_PLAN 013-1）
        const selfOverride = { pid, ...(members.length === 1 ? { cardId: members[0]!.cardId } : {}) }
        const trashCounts = members.map((m) => m.trashCountBefore).filter((n): n is number => n !== undefined)
        const trashCountAtDeclare = trashCounts.length > 0 ? Math.min(...trashCounts) : undefined
        // まとめた中に印のあるものと無いものが混ざるときは、全員に付いているプレイヤーだけ止める（印の無い別のきっかけでも条件を満たすため）
        const deniedP1 = members.every((m) => m.burstEffectDeniedFor === "both" || m.burstEffectDeniedFor === "p1")
        const deniedP2 = members.every((m) => m.burstEffectDeniedFor === "both" || m.burstEffectDeniedFor === "p2")
        const burstEffectDeniedFor: PlayerId | "both" | undefined =
            deniedP1 && deniedP2 ? "both" : deniedP1 ? "p1" : deniedP2 ? "p2" : undefined
        // セット済みと手札（Uハンド）の両方を見る。両方とも条件を満たすときは、ターンプレイヤーが順番を選ぶ
        fireBurstsForCheck(state, {
            pid,
            event: "ownSpiritDestroyed",
            subject: selfOverride,
            colors: [...colors],
            info: {
                byOpponentEffect,
                ...(vanishedByOpponentEffect ? { vanishedByOpponentEffect: true } : {}),
                destroyedBp,
                costs,
                members: memberInfos,
                ...(trashCountAtDeclare !== undefined ? { trashCountAtDeclare } : {}),
                ...(forbiddenBy !== undefined ? { destroyBurstForbiddenBy: forbiddenBy } : {}),
                ...(burstEffectDeniedFor !== undefined ? { burstEffectDeniedFor } : {}),
                ...(members.length > 1 ? { destroyedCardIds: members.map((m) => m.cardId) } : {}),
            },
            setCardId: members[0]!.setCardId,
        })
    }
}
