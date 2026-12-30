// 自分のフィールドにある指定カード名（完全一致）の枚数（種別を問わず・fieldCountAsName 込み。F0911-12・CB09-042/043）
import type { Board } from "../board"
import type { PlayerId } from "../../server/src/type"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { effectActiveOnBoard } from "./effectStop"
import { referencedNexuses } from "./grandwalker"
import { currentLevel, effectSources, instColors } from "./level"
import { continuousEffectReaches } from "./resistance"
import { cardNameIs } from "./targetFilter"

export function countOwnFieldByName(board: Board, ownerPid: PlayerId, name: string): number {
    const own = board.players[ownerPid]
    const countedIds = new Set<string>()
    for (const inst of [
        ...own.field.spirits,
        ...own.field.ultimates,
        ...own.field.combinedBraves,
        ...referencedNexuses(own),
        ...own.field.magics,
    ]) {
        if (cardNameIs(inst, name)) countedIds.add(inst.instanceId)
    }
    const oppPid: PlayerId = ownerPid === "p1" ? "p2" : "p1"
    for (const source of effectSources(board, ownerPid)) {
        const level = currentLevel(source).level
        const srcCard = card(source.cardId)
        for (const effect of srcCard.effects) {
            if (effect.kind !== "fieldCountAsName" || effect.name !== name) continue
            if (!effectActiveOnBoard(board, ownerPid, source, effect, level)) continue
            noteCoverage(effect, "fieldCountAsName")
            const targetPids: PlayerId[] = effect.side === "both" ? [ownerPid, oppPid] : effect.side === "own" ? [ownerPid] : [oppPid]
            const srcInfo = {
                pid: ownerPid,
                type: srcCard.type,
                colors: instColors(source),
                instanceId: source.instanceId,
                cardId: source.cardId,
            }
            for (const tPid of targetPids) {
                const tf = board.players[tPid].field
                if (effect.targetKinds.includes("spirit")) {
                    for (const sp of tf.spirits) {
                        if (countedIds.has(sp.instanceId)) continue
                        if (!continuousEffectReaches(board, tPid, sp, srcInfo)) continue
                        countedIds.add(sp.instanceId)
                    }
                }
                if (effect.targetKinds.includes("nexus")) {
                    // 創界神ネクサス（field.grandwalkers）はネクサス対象の効果を受けないため数えない（Q13737）
                    for (const nx of tf.nexuses) {
                        if (countedIds.has(nx.instanceId)) continue
                        if (!continuousEffectReaches(board, tPid, nx, srcInfo)) continue
                        countedIds.add(nx.instanceId)
                    }
                }
            }
        }
    }
    return countedIds.size
}
