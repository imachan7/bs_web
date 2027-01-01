// 期間つきシンボル操作（symbolSet / liveCounter つき symbolAdd）の盤面反映
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import { whileEntryHolds } from "../../../../shared/rules/effectStop"
import { continuousEffectReaches } from "../../../../shared/rules/resistance"
import { battlers, bravesOf, checkAuraCondition, matchesTarget, onlyColors, timedRecordsOn } from "../../../../shared/rules"
import { countEffectCounter } from "../EffectModules"
import { getCard, opponentOf } from "../GameState"
import type { CardInstance, Color, GameState, PlayerId, SymbolMark, TimedContent } from "../../type"

export function applyTimedSymbolSets(state: GameState): void {
    const entries: { pid: PlayerId; inst: CardInstance; isBattler: boolean }[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const field = state.players[pid].field
        for (const inst of battlers(state.players[pid])) entries.push({ pid, inst, isBattler: true })
        for (const inst of [...nexusInstances(state.players[pid]), ...field.combinedBraves]) entries.push({ pid, inst, isBattler: false })
    }
    for (const r of state.timedEffects) {
        const sets = r.content.filter((c): c is Extract<TimedContent, { type: "symbolSet" }> => c.type === "symbolSet")
        if (sets.length === 0) continue
        if (!whileEntryHolds(state, r)) continue
        if (r.whileCondition !== undefined && !checkAuraCondition(state, r.ownerPid, r.whileCondition)) continue
        const t = r.target
        for (const { pid, inst, isBattler } of entries) {
            const matched =
                t.kind === "instance"
                    ? t.instanceId === inst.instanceId
                    : t.kind === "braveHost"
                      ? bravesOf(state.players[pid], inst).some((b) => b.instanceId === t.braveInstanceId)
                      : t.kind === "rule" &&
                        isBattler &&
                        (t.pid === undefined || t.pid === pid) &&
                        matchesTarget(state, pid, inst, t.filter, t.selfInstanceId) &&
                        continuousEffectReaches(state, pid, inst, { pid: r.ownerPid, type: r.sourceType, colors: r.sourceColors, ...(r.sourceInstanceId !== undefined ? { instanceId: r.sourceInstanceId } : {}), ...(r.sourceCardId !== undefined ? { cardId: r.sourceCardId } : {}) })
            if (!matched) continue
            for (const c of sets) {
                if (c.scope === "ultimate") {
                    // 究極シンボルだけ固定し他の色は残す（SJ16-13）。全体固定より後に掛かれば究極分だけ上書きする
                    inst.timedUltimateSymbolCount = c.count
                } else {
                    inst.timedSymbolsOverride = c.count === 0 ? [] : new Array<Color>(c.count).fill(c.color ?? onlyColors(getCard(inst.cardId).symbol)[0]!)
                    delete inst.timedUltimateSymbolCount
                }
            }
        }
    }
}

// 盤面が変わるたびに数え直す期間つき symbolAdd（liveCounter。F30-13・BSC30-X01 Q12149・Q12150）。
// 相手の BP を見るカウンタもあるため applyBpAsOverrides の後に実行する
export function applyLiveTimedSymbolAdds(state: GameState): void {
    const all: CardInstance[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const field = state.players[pid].field
        all.push(...battlers(state.players[pid]), ...nexusInstances(state.players[pid]), ...field.combinedBraves)
    }
    for (const inst of all) {
        for (const r of timedRecordsOn(state, inst)) {
            for (const c of r.content) {
                if (c.type !== "symbolAdd" || c.liveCounter === undefined) continue
                const n = countEffectCounter(state, r.ownerPid, opponentOf(r.ownerPid), inst, c.liveCounter, r.sourceType)
                if (n > 0) {
                    ;(inst.timedSymbolsAdded ??= []).push(...new Array<SymbolMark>(n).fill(c.color))
                    const seq = r.symbolAddSeq ?? -1
                    const entries = (inst.timedSymbolsAddedEntries ??= [])
                    for (let i = 0; i < n; i++) entries.push({ recordSeq: seq, index: i, mark: c.color })
                }
            }
        }
    }
}
