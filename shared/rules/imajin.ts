// 異魔神ブレイヴの判定・左右スロット管理・条件 braveBothSlots（docs/design/BRAVE.md §11）
import type { CardInstance, PlayerId, ResolvedTargetFilter, TargetFilter, WhileCombined } from "../../server/src/type"
import type { Board, BoardPlayer } from "../board"
import { card } from "../cardDb"
import { battlers, bravesOf, hostsOf } from "./level"
import { matchesTarget } from "./targetFilter"

export const IMAJIN_SLOT_LEFT = "左に合体"
export const IMAJIN_SLOT_RIGHT = "右に合体"

// 異魔神かどうかは braveSlots の有無だけで決める（系統「異魔神」は見ない。Q29235）
export function isImajinBrave(cardId: string): boolean {
    return card(cardId).braveSlots !== undefined
}

// 異魔神ブレイヴの空いている枠（1体目は左右両方、2体目は空いた側だけ。Q11853）
export function imajinFreeSlots(player: BoardPlayer, braveInstanceId: string): ("left" | "right")[] {
    const used = new Set<"left" | "right">()
    for (const host of battlers(player)) {
        for (const r of host.braveRefs ?? []) {
            if (r.instanceId === braveInstanceId && (r.slot === "left" || r.slot === "right")) {
                used.add(r.slot)
            }
        }
    }
    return (["left", "right"] as const).filter((slot) => !used.has(slot))
}

// whileCombined の指定（true / "left" / "right"）に一致するホストだけを返す
export function hostsForWhileCombined(
    player: BoardPlayer,
    brave: CardInstance,
    wc: WhileCombined | undefined,
): CardInstance[] {
    if (wc === "left" || wc === "right") {
        return battlers(player).filter((s) =>
            (s.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId && r.slot === wc),
        )
    }
    return hostsOf(player, brave)
}

// 条件 braveBothSlots：このブレイヴ（発生源が合体元なら、そのブレイヴ）の left と right の合体元が
// 両方ともフィルタを満たすとき真
export function braveBothSlotsMet(
    board: Board,
    ownerPid: PlayerId,
    source: CardInstance | null | undefined,
    filter: TargetFilter,
): boolean {
    if (!source) return false
    const player = board.players[ownerPid]
    const braves = isImajinBrave(source.cardId)
        ? [source]
        : bravesOf(player, source).filter((b) => isImajinBrave(b.cardId))
    if (braves.length === 0) return false
    const resolved = filter as unknown as ResolvedTargetFilter
    const hosts = battlers(player)
    return braves.some((b) => {
        const left = hosts.find((h) => (h.braveRefs ?? []).some((r) => r.instanceId === b.instanceId && r.slot === "left"))
        const right = hosts.find((h) => (h.braveRefs ?? []).some((r) => r.instanceId === b.instanceId && r.slot === "right"))
        if (!left || !right) return false
        return matchesTarget(board, ownerPid, left, resolved, source.instanceId) && matchesTarget(board, ownerPid, right, resolved, source.instanceId)
    })
}
