// 概念: kind:"summonPrelude"（召喚コスト支払いの前に選んだ対象を破壊・疲労させ、結果で召喚コストを下げる。N3：BS39-023-1・BS39-040-1）
import type { Color, GameState, PaySource, PlayerId } from "../type"
import { noteCoverage } from "../../../shared/coverage"
import { summonSurcharge } from "../../../shared/cost"
import { battlers, instColors } from "../../../shared/rules/level"
import { preludeExhaustCause, preludeTargetOf, summonPreludeSpecs, validateSummonPreludeForSummon, type SummonPreludeTarget } from "../../../shared/rules/summonPrelude"
import { summonCostWithPayOff } from "../../../shared/summonPayOff"
import { validateSummonPayOff } from "./summonPayOff"
import { getCard, log } from "./GameState"
import { destroyTargetsBatch } from "./removal"
import { exhaustSpirit } from "./state/exhaust"

// validateSummon 向け：payOff・summonPrelude の検証・破壊返還コア・assist 前の基本コスト計算をまとめる
export function validateSummonPreludeAndCost(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    opts: {
        preludeTargets: SummonPreludeTarget[] | undefined
        paySources: PaySource[] | undefined
        exReductionSymbols: Color[]
        fromTegamoto?: boolean | undefined
        useOptionalCost?: number | undefined
        millDeckCount?: number | undefined
        sokuFree: boolean
        useSurchargeOnly: boolean
        payOffInstanceId: string | undefined
        payOffBlocked: boolean
    },
): { error: string } | { destroyIds: Set<string>; returned: { normal: number; soul: boolean }; costBeforeAssist: number } {
    const payOffCheck = validateSummonPayOff(state, pid, cardId, opts.payOffInstanceId, opts.payOffBlocked)
    if ("error" in payOffCheck) return payOffCheck
    const check = validateSummonPreludeForSummon(state, pid, cardId, opts.preludeTargets, opts.paySources, {
        exReductionSymbols: opts.exReductionSymbols,
        fromHand: true,
        ...(opts.fromTegamoto === true ? { origin: "tegamoto" as const } : {}),
        ...(opts.useOptionalCost !== undefined ? { costOverride: opts.useOptionalCost } : {}),
        ...(opts.millDeckCount !== undefined && opts.millDeckCount > 0 ? { millDeckCount: opts.millDeckCount } : {}),
    })
    if ("error" in check) return check
    const card = getCard(cardId)
    const costBeforeAssist = opts.sokuFree
        ? 0
        : opts.useSurchargeOnly
          ? summonSurcharge(state, pid, card)
          : payOffCheck.payOff !== undefined
            ? summonCostWithPayOff(state, pid, cardId, payOffCheck.payOff, opts.exReductionSymbols)
            : check.cost
    return { destroyIds: check.destroyIds, returned: check.returned, costBeforeAssist }
}

// 召喚コスト支払い直前に、選んだ preludeTargets の破壊・疲労を解決する（破壊は同時）。
// 検証（候補・数の範囲・支払い可否）は validateSummon で済んでいる前提
export function executeSummonPreludes(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    preludeTargets: SummonPreludeTarget[] | undefined,
    preludeDiscount: number,
): void {
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    const specs = summonPreludeSpecs(state, pid, cardId)
    if (specs.length === 0) return
    const card = getCard(cardId)
    for (const spec of specs) {
        const ids = preludeTargetOf(spec, preludeTargets)
        if (ids.length === 0) continue
        noteCoverage(spec.effect, "summonPrelude")
        const targetPid = spec.side === "own" ? pid : oppPid
        const srcCard = getCard(spec.sourceCardId)
        const sourceInst =
            spec.sourceInstanceId === null
                ? null
                : battlers(state.players[pid]).find((b) => b.instanceId === spec.sourceInstanceId) ?? state.players[pid].field.nexuses.find((n) => n.instanceId === spec.sourceInstanceId) ?? null
        const srcColors = sourceInst ? instColors(sourceInst) : srcCard.colors
        if (spec.op === "destroy") {
            const targets = ids
                .filter((id) => battlers(state.players[targetPid]).some((b) => b.instanceId === id))
                .map((instanceId) => ({ pid: targetPid, instanceId }))
            if (targets.length > 0) {
                destroyTargetsBatch(state, pid, targets, {
                    sourceType: srcCard.type,
                    sourceColors: srcColors,
                    sourceCardId: spec.sourceCardId,
                    ...(sourceInst ? { sourceInstanceId: sourceInst.instanceId } : {}),
                })
            }
        } else if (spec.op === "exhaust") {
            const cause = preludeExhaustCause(state, pid, spec)
            for (const id of ids) {
                const inst = battlers(state.players[targetPid]).find((b) => b.instanceId === id)
                if (!inst) continue
                exhaustSpirit(state, targetPid, inst, cause)
            }
        } else {
            const _exhaustive: never = spec.op
            throw new Error(`未対応の summonPrelude op: ${String(_exhaustive)}`)
        }
    }
    if (preludeDiscount > 0) {
        log(state, `${card.name}の召喚コストを-${preludeDiscount}した。`)
    }
}
