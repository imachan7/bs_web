// 【転神】中の創界神ネクサス（いま戦える創界神ネクサス）の唯一の入口（docs/design/SAGA_BRAVE.md §3）。
// field.grandwalkers に置いたまま印（inst.tenshin）だけを見て、戦う処理（アタック・ブロック・BP比べ・ライフ減少）へ渡す。
// スピリットを対象にする処理（battlers / findBattler / findSpiritAny）には入れない（Q1173・Q1187・Q1191）
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board, BoardPlayer } from "../board"
import { battlers } from "./level"
import { isWaiting } from "./waiting"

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

// 戦う処理（アタック・ブロック・AI列挙・画面候補）が読む「戦える個体」一覧
export function combatants(player: BoardPlayer): CardInstance[] {
    const tenshin = tenshinBattlers(player)
    return tenshin.length === 0 ? battlers(player) : [...battlers(player), ...tenshin]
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
