// 自分のシンボルと同じ色の相手のスピリット/アルティメット1体ずつを同時破壊する（BS34-XX02-3・Q5752〜Q5756）
import { instColors, matchesTarget, ownSymbolColorUnits } from "../../../../shared/rules"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import type { CardInstance, Color, DestroyContext, EffectAction, PlayerId } from "../../type"
import { getCard, log, suspend } from "../GameState"
import { destroyTargetsBatch, findSpiritAny, pickEnemyCandidates as pickEnemyCandidatesIncludingPending } from "../EffectModules"
import { gatePickedTargets } from "../pickTargets"
import { attemptOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import type { ActionCtx } from "./types"

type DestroyAction = Extract<EffectAction, { type: "destroy" }>

// 選んだ個体列のそれぞれに、異なる色と異なる自分のシンボルユニットを1対1で割り当てられるか
function canAssignSymbolColors(chosen: readonly CardInstance[], units: readonly Color[][]): boolean {
    if (chosen.length === 0) return true
    if (chosen.length > 6 || chosen.length > units.length) return false
    const targetColors = chosen.map((s) => instColors(s)).sort((a, b) => a.length - b.length)
    if (targetColors.some((c) => c.length === 0)) return false
    const usedUnits = new Set<number>()
    const usedColors = new Set<Color>()
    const dfs = (idx: number): boolean => {
        if (idx === targetColors.length) return true
        for (const color of targetColors[idx]!) {
            if (usedColors.has(color)) continue
            usedColors.add(color)
            for (let u = 0; u < units.length; u++) {
                if (usedUnits.has(u) || !units[u]!.includes(color)) continue
                usedUnits.add(u)
                if (dfs(idx + 1)) return true
                usedUnits.delete(u)
            }
            usedColors.delete(color)
        }
        return false
    }
    return dfs(0)
}

// prefix を選んだ状態から、追加で破壊できる最大体数の組み合わせを求める
function maxAssignableSelection(
    remaining: readonly CardInstance[],
    prefix: readonly CardInstance[],
    units: readonly Color[][],
): CardInstance[] {
    const maxCap = Math.min(6, new Set(units.flat()).size, units.length)
    let best: CardInstance[] = [...prefix]
    if (best.length >= maxCap) return best
    const dfs = (start: number, cur: CardInstance[]): void => {
        if (cur.length > best.length) best = [...cur]
        if (best.length >= maxCap) return
        if (cur.length + (remaining.length - start) <= best.length) return
        for (let i = start; i < remaining.length; i++) {
            const next = [...cur, remaining[i]!]
            if (!canAssignSymbolColors(next, units)) continue
            dfs(i + 1, next)
            if (best.length >= maxCap) return
        }
    }
    dfs(0, [...prefix])
    return best
}

export function destroyEachOwnSymbolColor(
    ctx: ActionCtx,
    action: DestroyAction,
    destroyContext?: DestroyContext,
): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}の破壊効果：対象がいなかった。`)
        return
    }
    const units = ownSymbolColorUnits(state.players[owner])
    if (units.length === 0) {
        log(state, `${sourceName}の破壊効果：自分のシンボルが無かった。`)
        return
    }
    const pool = pickEnemyCandidatesIncludingPending(
        state,
        opp,
        owner,
        Infinity,
        (s) => !isTrashWaiting(s) && matchesTarget(state, opp, s, filter, self?.instanceId) && instColors(s).length > 0,
        srcColors,
        srcType,
        "destroy",
        filter,
    )
    if (pool.length === 0) {
        log(state, `${sourceName}の破壊効果：対象がいなかった。`)
        return
    }

    let ids = action.picked?.ids
    if (!ids) {
        if (!state.interactiveTargets) {
            ids = maxAssignableSelection(pool, [], units).map((s) => s.instanceId)
        } else {
            const chosenIds = [...(action.chosenIds ?? [])]
            if (action.choosing && targetInstanceId !== undefined && !chosenIds.includes(targetInstanceId)) {
                chosenIds.push(targetInstanceId)
            }
            const chosen = chosenIds
                .map((id) => pool.find((s) => s.instanceId === id))
                .filter((s): s is CardInstance => s !== undefined)
            while (true) {
                const rem = pool.filter((s) => !chosen.some((c) => c.instanceId === s.instanceId))
                const maxTotal = maxAssignableSelection(rem, chosen, units).length
                if (chosen.length >= maxTotal) break
                const nextCandidates = rem.filter((cand) => {
                    const nextChosen = [...chosen, cand]
                    if (!canAssignSymbolColors(nextChosen, units)) return false
                    const nextRem = rem.filter((x) => x.instanceId !== cand.instanceId)
                    return maxAssignableSelection(nextRem, nextChosen, units).length === maxTotal
                })
                if (nextCandidates.length === 0) break
                if (nextCandidates.length === 1) {
                    chosen.push(nextCandidates[0]!)
                    continue
                }
                suspend(state, {
                    pid: owner,
                    kind: "target",
                    prompt: `${sourceName}の破壊効果：自分のシンボルと同じ色の対象を選んでください`,
                    candidates: nextCandidates.map((s) => s.instanceId),
                    optional: false,
                    action: { ...action, chosenIds: chosen.map((s) => s.instanceId), choosing: true },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            ids = chosen.map((s) => s.instanceId)
        }
    }

    const poolIds = pool.map((s) => s.instanceId)
    const passed = gatePickedTargets(
        ctx,
        action,
        ids,
        poolIds,
        (id) => findSpiritAny(state, id) ?? undefined,
        attemptOf(ctx, "destroy", "targeted"),
        (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
    )
    if (passed === null) return
    if (passed.length === 0) {
        log(state, `${sourceName}の破壊効果：対象がいなかった。`)
        return
    }
    const redirectedTo = action.picked?.redirectedTo
    destroyTargetsBatch(
        state,
        owner,
        passed.map((instanceId) => ({
            pid: findSpiritAny(state, instanceId)!.pid as PlayerId,
            instanceId,
            ...(redirectedTo === instanceId ? { context: { ...destroyContext, byKagemushaEffect: true } } : {}),
        })),
        destroyContext,
        self ? { selfInstanceId: self.instanceId } : undefined,
    )
}
