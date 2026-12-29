// 【転神】中の創界神ネクサス（いま戦える創界神ネクサス）の唯一の入口（docs/design/SAGA_BRAVE.md §3）。
// field.grandwalkers に置いたまま印（inst.tenshin）だけを見て、戦う処理（アタック・ブロック・BP比べ・ライフ減少）へ渡す。
// スピリットを対象にする処理（battlers / findBattler / findSpiritAny）には入れない（Q1173・Q1187・Q1191）
import type { CardInstance, CardType, EffectAction, PlayerId } from "../../server/src/type"
import type { Board, BoardPlayer } from "../board"
import { isWaiting } from "./waiting"

// アクション内に【転神】本体が含まれるか（【神技】と同じ grandwalkerCores で払うが、【神技】発揮後イベントは出さない）
export function containsTenshinAction(action: EffectAction): boolean {
    if (action.type === "tenshin") return true
    if (action.type === "sequence") return action.actions.some(containsTenshinAction)
    if (action.type === "simultaneous") return action.actions.some(containsTenshinAction)
    if (action.type === "if") return containsTenshinAction(action.then) || (action.else !== undefined && containsTenshinAction(action.else))
    if (action.type === "pay") return containsTenshinAction(action.then) || (action.else !== undefined && containsTenshinAction(action.else))
    return false
}

type CombatantField = {
    field: {
        spirits: CardInstance[]
        ultimates: CardInstance[]
        grandwalkers: CardInstance[]
    }
}

export function isTenshin(inst: CardInstance): boolean {
    return inst.tenshin !== undefined
}

// いま戦える創界神ネクサス（【転神】中で、離れる待機中ではないもの）
export function tenshinBattlers(player: { field: { grandwalkers: CardInstance[] } }): CardInstance[] {
    return player.field.grandwalkers.filter((g) => g.tenshin !== undefined && !isWaiting(g))
}

// 条件でスピリットの数・有無・合計を見るときの入口（field.spirits ＋ 【転神】中の創界神ネクサス。Q1176・Q29456）。
// 効果の対象を選ぶ所・効果を当てる所には使わない（Q1173・Q1187・Q1191）
export function countedSpirits(player: { field: { spirits: CardInstance[]; grandwalkers: CardInstance[] } }): CardInstance[] {
    const tenshin = tenshinBattlers(player)
    return tenshin.length === 0 ? player.field.spirits : [...player.field.spirits, ...tenshin]
}

// 戦う処理（アタック・ブロック・AI列挙・画面候補）が読む「戦える個体」一覧
export function combatants(player: BoardPlayer): CardInstance[] {
    const tenshin = tenshinBattlers(player)
    const base = player.field.ultimates.length === 0 ? player.field.spirits : [...player.field.spirits, ...player.field.ultimates]
    return tenshin.length === 0 ? base : [...base, ...tenshin]
}

// 【転神】中の創界神ネクサス（または合体中のブレイヴ）が発揮する効果は、スピリットの効果でもネクサスの効果でもある（Q1182・Q1183）。
// 耐性判定の入口で extraSourceTypes に不足側（spirit / nexus）を補う
export function tenshinExtraSourceTypes(
    board: Board,
    actorPid: PlayerId | undefined,
    sourceInstanceId: string | undefined,
    sourceType: CardType | undefined,
    existing?: readonly CardType[],
): CardType[] | undefined {
    if (sourceInstanceId === undefined) return existing !== undefined ? [...existing] : undefined
    const pids: readonly PlayerId[] = actorPid !== undefined ? [actorPid] : ["p1", "p2"]
    let fromTenshin = false
    for (const pid of pids) {
        for (const gw of board.players[pid].field.grandwalkers) {
            if (!isTenshin(gw)) continue
            if (gw.instanceId === sourceInstanceId || (gw.braveRefs ?? []).some((r) => r.instanceId === sourceInstanceId)) {
                fromTenshin = true
                break
            }
        }
        if (fromTenshin) break
    }
    if (!fromTenshin) return existing !== undefined ? [...existing] : undefined
    const out: CardType[] = existing !== undefined ? [...existing] : []
    for (const t of ["spirit", "nexus"] as const) {
        if (sourceType !== t && !out.includes(t)) out.push(t)
    }
    return out.length > 0 ? out : existing !== undefined ? [...existing] : undefined
}

// 戦う処理（attackerInstanceId・blockerInstanceId 等）から個体1体を引く入口
export function findCombatant(player: CombatantField, instanceId: string | null | undefined): CardInstance | undefined {
    if (instanceId === null || instanceId === undefined || instanceId === "") return undefined
    return (
        player.field.spirits.find((s) => s.instanceId === instanceId) ??
        player.field.ultimates.find((u) => u.instanceId === instanceId) ??
        tenshinBattlers(player).find((g) => g.instanceId === instanceId)
    )
}

// 両陣営から戦う個体を引く入口
export function findCombatantAny(board: Board, instanceId: string | null | undefined): { pid: PlayerId; inst: CardInstance } | undefined {
    if (instanceId === null || instanceId === undefined || instanceId === "") return undefined
    for (const pid of ["p1", "p2"] as const) {
        const inst = findCombatant(board.players[pid], instanceId)
        if (inst !== undefined) return { pid, inst }
    }
    return undefined
}
