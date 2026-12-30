// 異魔神ブレイヴの判定・左右スロット管理・条件 braveBothSlots（docs/design/BRAVE.md §11）
import type { CardInstance, PlayerId, ResolvedTargetFilter, TargetFilter, WhileCombined } from "../../server/src/type"
import type { Board, BoardPlayer } from "../board"
import { card } from "../cardDb"
import { battlers, bravesOf, hostsOf, matchingImajinSlots, lentSideMatches } from "./level"
import { activeConstraints, cantCombineWithBrave } from "./constraints"
import { matchesTarget } from "./targetFilter"

export const IMAJIN_SLOT_LEFT = "左に合体"
export const IMAJIN_SLOT_RIGHT = "右に合体"

// 異魔神かどうかはカードの braveKind で決める（系統「異魔神」は見ない。Q29235）
export function isImajinBrave(cardId: string): boolean {
    return card(cardId).braveKind === "imajin"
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

// ホスト側でまだ埋まっていない異魔神の枠（左右に1つずつ合体できるスピリット BS38-RVX01 で、
// 既に left 枠と合体済みのホストは right のみ、right 枠と合体済みのホストは left のみを返す。2026-12-20 ユーザー確認）
export function hostAvailableImajinSlots(
    host: CardInstance,
    braveFreeSlots: readonly ("left" | "right")[] = ["left", "right"],
): ("left" | "right")[] {
    const usedOnHost = new Set(
        (host.braveRefs ?? [])
            .map((r) => r.slot)
            .filter((s): s is "left" | "right" => s === "left" || s === "right"),
    )
    return braveFreeSlots.filter((s) => !usedOnHost.has(s))
}

// whileCombined の指定（true / "left" / "right"）に一致するホストだけを返す
export function hostsForWhileCombined(
    player: BoardPlayer,
    brave: CardInstance,
    wc: WhileCombined | undefined,
): CardInstance[] {
    if (brave.lentImajinSide !== undefined) {
        if (!lentSideMatches(wc, brave.lentImajinSide)) return []
        return battlers(player).filter((s) => s.instanceId === brave.lentImajinHostId)
    }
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

// メインステップの合体/分離/交換で、1体合体中の異魔神ブレイヴの左右を入れ替えられるか（Q576）。
// 1体合体（反対側の枠が空いている）のときだけ。2体合体中は対象外。
// 合体・分離を禁じる効果（cantSeparate・cantCombine）がかかっているスピリットでは入れ替えできない。
// 反対側の枠の合体条件を満たすなら移り先の枠（"left" | "right"）を返し、不可なら null
export function imajinSwapTargetSlot(board: Board, pid: PlayerId, braveInstanceId: string): "left" | "right" | null {
    const player = board.players[pid]
    const brave = player.field.combinedBraves.find((b) => b.instanceId === braveInstanceId)
    if (!brave || !isImajinBrave(brave.cardId)) return null
    const hosts = battlers(player).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === braveInstanceId))
    if (hosts.length !== 1) return null
    const host = hosts[0]!
    const ref = (host.braveRefs ?? []).find((r) => r.instanceId === braveInstanceId)
    if (!ref || (ref.slot !== "left" && ref.slot !== "right")) return null
    const constraints = activeConstraints(board, pid, host)
    if (constraints.some((c) => c.type === "cantSeparate") || cantCombineWithBrave(board, pid, host, brave.cardId)) return null
    const targetSlot: "left" | "right" = ref.slot === "left" ? "right" : "left"
    if (!hostAvailableImajinSlots(host, [targetSlot]).includes(targetSlot)) return null
    // 交換（Q71）と同じく、今合体しているブレイヴ自身のコストを除いて反対側の合体条件を見る
    return matchingImajinSlots(board, pid, host, brave.cardId, [targetSlot], true).length > 0 ? targetSlot : null
}

export function canSwapImajinSlot(board: Board, pid: PlayerId, braveInstanceId: string): boolean {
    return imajinSwapTargetSlot(board, pid, braveInstanceId) !== null || imajinDualSwapHosts(board, pid, braveInstanceId) !== null
}

// 2体合体中の左右入れ替え（2026-12-21 ユーザー指定：スマホで左を押して交換を選んだとき、
// 交換先に右ホストも出して右と左を交換できるようにする）。両ホストが反対側の枠の合体条件を
// 満たし、合体・分離を禁じる効果がどちらにもかかっていなければ { left, right } を返す
export function imajinDualSwapHosts(board: Board, pid: PlayerId, braveInstanceId: string): { left: CardInstance; right: CardInstance } | null {
    const player = board.players[pid]
    const brave = player.field.combinedBraves.find((b) => b.instanceId === braveInstanceId)
    if (!brave || !isImajinBrave(brave.cardId)) return null
    const hosts = battlers(player).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === braveInstanceId))
    if (hosts.length !== 2) return null
    const left = hosts.find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === braveInstanceId && r.slot === "left"))
    const right = hosts.find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === braveInstanceId && r.slot === "right"))
    if (!left || !right || left.instanceId === right.instanceId) return null
    for (const host of [left, right]) {
        if (activeConstraints(board, pid, host).some((c) => c.type === "cantSeparate") || cantCombineWithBrave(board, pid, host, brave.cardId)) return null
    }
    if (matchingImajinSlots(board, pid, left, brave.cardId, ["right"], true).length === 0) return null
    if (matchingImajinSlots(board, pid, right, brave.cardId, ["left"], true).length === 0) return null
    return { left, right }
}

// 異魔神ブレイヴに合体しているホストの「もう片方の枠」に合体しているホストを返す（2体合体していなければ null）。
// 1体のスピリットは異魔神ブレイヴ1つとしか合体できない（Q577）ため、left/right の参照は高々1件。
export function imajinPartnerHost(
    player: BoardPlayer,
    host: CardInstance,
): CardInstance | null {
    const ref = (host.braveRefs ?? []).find((r) => r.slot === "left" || r.slot === "right")
    if (!ref) return null
    const otherSlot: "left" | "right" = ref.slot === "left" ? "right" : "left"
    return (
        battlers(player).find((h) =>
            (h.braveRefs ?? []).some((r) => r.instanceId === ref.instanceId && r.slot === otherSlot),
        ) ?? null
    )
}

// 自分のフィールドに、系統：「異魔神」を持つブレイヴ1つに自分のスピリット2体が合体しているものがあるか（F10・BS36-075）
export function ownImajinHasTwoSpirits(board: Board, ownerPid: PlayerId): boolean {
    const player = board.players[ownerPid]
    return player.field.combinedBraves.some(
        (b) =>
            card(b.cardId).family.includes("異魔神") &&
            player.field.spirits.filter((s) => (s.braveRefs ?? []).some((r) => r.instanceId === b.instanceId)).length >= 2,
    )
}
