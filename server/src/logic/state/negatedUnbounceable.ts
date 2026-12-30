// B35-7（BSC35-038）：無効化の後に発揮した期間つき「戻らない」は無効になる（確定規則54行。
// Q26220 が守るのはすでに発揮して持続している分だけ）。付ける時点で、受け取る側のスピリット
// すべてが無効化の対象なら effectUnbounceable の内容だけ外し、同じ効果の他の内容は付ける。
// 記録の共通入口 recordTimed（continuous.ts）から呼ぶ
import { allBraveHosts, ownBounceImmunityNegated, ownBounceImmunityNegatedForPid } from "../../../../shared/rules"
import type { GameState, PlayerId, TimedRecord } from "../../type"
import { findInstanceAnywhere } from "../GameState"

export function withoutNegatedUnbounceable(state: GameState, record: TimedRecord): TimedRecord {
    if (!record.content.some((c) => c.type === "effectUnbounceable")) return record
    const t = record.target
    let negated = false
    if (t.kind === "instance") {
        const inst = findInstanceAnywhere(state, t.instanceId)
        if (inst) {
            for (const pid of ["p1", "p2"] as PlayerId[]) {
                if (state.players[pid].field.spirits.includes(inst) || state.players[pid].field.ultimates.includes(inst)) {
                    negated = ownBounceImmunityNegated(state, pid, inst)
                }
            }
        }
    } else if (t.kind === "braveHost") {
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            const host = allBraveHosts(state.players[pid]).find((h) => h.braveRefs?.some((r) => r.instanceId === t.braveInstanceId))
            if (host) negated = ownBounceImmunityNegated(state, pid, host)
        }
    } else if (t.kind === "rule" && t.pid !== undefined) {
        // 「すべて」形はスピリットだけに当たる記録だけ（アルティメットにも当たる絞りは対象外）
        negated = (t.filter.kinds === undefined || (t.filter.kinds.length === 1 && t.filter.kinds[0] === "spirit")) && ownBounceImmunityNegatedForPid(state, t.pid)
    } else if (t.kind === "nextAttack") {
        negated = (t.filter.kinds === undefined || (t.filter.kinds.length === 1 && t.filter.kinds[0] === "spirit")) && ownBounceImmunityNegatedForPid(state, t.pid)
    }
    if (!negated) return record
    return { ...record, content: record.content.filter((c) => c.type !== "effectUnbounceable") }
}
