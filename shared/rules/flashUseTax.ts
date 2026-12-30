// フラッシュ効果を使うときの代価（docs/design/REST_PARTS_gw7.md G7-1）。
// 掛かる相手はプレイヤーなので、耐性・装甲では免れない（Q13787・Q13788）。複数あればすべて払う（コアは合計、疲労は別々のスピリット）
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { isAttacking } from "./battleSides"
import { costExhaustLocked, timedRecordsOn } from "./constraints"
import { costSpendableField } from "./coreGate"
import { entryActive } from "./effectStop"
import { spiritExhaustDenial } from "./exhaustGate"
import { currentLevel, effectSources, instEffectsSuppressed } from "./level"

export type FlashUseTaxDue = { cores: number; exhaust: number; sourceCardId: string }

export function flashUseTaxDue(board: Board, pid: PlayerId): FlashUseTaxDue | null {
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    let cores = 0
    let exhaust = 0
    let sourceCardId = ""
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const e of card(source.cardId).effects) {
            if (e.kind !== "flashUseTax" || !entryActive(board, opp, source, e, level)) continue
            if (!isAttacking(board, source.instanceId) && board.battle?.blockerInstanceId !== source.instanceId) continue
            noteCoverage(e, "flashUseTax")
            cores += e.tax.count
            sourceCardId = source.cardId
        }
    }
    if (board.timedEffects.some((r) => r.ownerPid === opp && r.content.some((c) => c.type === "flashUseTax"))) {
        for (const inst of board.players[opp].field.spirits) {
            if (instEffectsSuppressed(inst)) continue
            for (const r of timedRecordsOn(board, inst, false, (x) => x.ownerPid === opp)) {
                for (const c of r.content) {
                    if (c.type !== "flashUseTax") continue
                    exhaust += 1
                    sourceCardId = inst.cardId
                }
            }
        }
    }
    return cores === 0 && exhaust === 0 ? null : { cores, exhaust, sourceCardId }
}

// 代価として疲労させられる自分のスピリット
export function flashTaxExhaustables(board: Board, pid: PlayerId): CardInstance[] {
    return board.players[pid].field.spirits.filter(
        (s) => !s.isRested && !costExhaustLocked(board, pid, s) && spiritExhaustDenial(board, pid, s, { kind: "cost", actorPid: pid, sourceType: undefined }) === null,
    )
}

// 明らかに払えないときだけ true。払うと元の操作ができなくなる場合（Q27868）は宣言のときにサーバーが確かめる
export function flashUseTaxUnpayable(board: Board, pid: PlayerId): boolean {
    const due = flashUseTaxDue(board, pid)
    if (due === null) return false
    return board.players[pid].reserve + costSpendableField(board, pid) < due.cores || flashTaxExhaustables(board, pid).length < due.exhaust
}
