// 相手の創界神ネクサス/フィールド/リザーブ/トラッシュのコアを合計 keep 個になるように相手が選んでボイドに置く（CB10-XX01【タイムベント】・Q13965〜Q13967）
import { battlers } from "../../../../shared/rules"
import type { CardInstance, GameState, PlayerId } from "../../type"
import { removeCoresToVoid } from "../coreRemoval"
import { redirectedTargetId, settleTargets } from "../designation"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { getCard, log, pushSameEffectContinuation, suspend } from "../GameState"
import { checkNexusDeplete } from "../nexusVanish"
import { normalCoresOn, soulCoreInReserve, soulCoreInTrash, soulCoreOnInstance } from "../soulCore"
import { attemptOf } from "./filter"
import { moveCardsPayable } from "./moveCardsCandidates"
import type { ActionHandler, ActionRegistry } from "./types"

type CoreSlot =
    | { key: string; kind: "battler"; inst: CardInstance; normal: number; label: string }
    | { key: string; kind: "grandwalker"; inst: CardInstance; normal: number; label: string }
    | { key: string; kind: "nexus"; inst: CardInstance; normal: number; label: string }
    | { key: string; kind: "reserve"; normal: number; label: string }
    | { key: string; kind: "trash"; normal: number; label: string }

function total4ZoneCores(state: GameState, pid: PlayerId, zones: readonly ("grandwalker" | "field" | "reserve" | "trash")[]): number {
    const p = state.players[pid]
    let total = 0
    if (zones.includes("grandwalker")) {
        for (const gw of p.field.grandwalkers) total += gw.cores
    }
    if (zones.includes("field")) {
        for (const b of battlers(p)) total += b.cores
        for (const nx of p.field.nexuses) total += nx.cores
    }
    if (zones.includes("reserve")) total += p.reserve
    if (zones.includes("trash")) total += p.trashCores
    return total
}

function collectAffectedSlots(
    state: GameState,
    pid: PlayerId,
    zones: readonly ("grandwalker" | "field" | "reserve" | "trash")[],
    redirectedFieldId: string | undefined,
): { slots: CoreSlot[]; untouchedCores: number; soulInAffected: number } {
    const p = state.players[pid]
    const slots: CoreSlot[] = []
    let untouchedCores = 0
    let soulInAffected = 0

    const addInst = (kind: "battler" | "grandwalker" | "nexus", inst: CardInstance): void => {
        if (redirectedFieldId !== undefined && inst.instanceId !== redirectedFieldId) {
            untouchedCores += inst.cores
            return
        }
        if (soulCoreOnInstance(p, inst.instanceId)) soulInAffected++
        const normal = normalCoresOn(p, inst)
        if (normal > 0) {
            slots.push({
                key: `${kind}:${inst.instanceId}`,
                kind,
                inst,
                normal,
                label: getCard(inst.cardId).name,
            })
        }
    }

    if (zones.includes("field")) {
        for (const b of battlers(p)) addInst("battler", b)
    }
    if (zones.includes("grandwalker")) {
        for (const gw of p.field.grandwalkers) addInst("grandwalker", gw)
    }
    if (zones.includes("field")) {
        for (const nx of p.field.nexuses) addInst("nexus", nx)
    }
    if (zones.includes("reserve")) {
        if (soulCoreInReserve(p)) soulInAffected++
        const normal = p.reserve - (soulCoreInReserve(p) ? 1 : 0)
        if (normal > 0) slots.push({ key: "reserve", kind: "reserve", normal, label: "リザーブ" })
    }
    if (zones.includes("trash")) {
        if (soulCoreInTrash(p)) soulInAffected++
        const normal = p.trashCores - (soulCoreInTrash(p) ? 1 : 0)
        if (normal > 0) slots.push({ key: "trash", kind: "trash", normal, label: "トラッシュ" })
    }

    return { slots, untouchedCores, soulInAffected }
}

const reduceCoresToTotalHandler: ActionHandler<"reduceCoresToTotal"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcType, srcColors, chosenOption } = ctx
    const oppPlayer = state.players[opp]
    const attempt = { ...attemptOf(ctx, "coreRemove", "area"), ...(action.pierce !== undefined ? { pierce: action.pierce } : {}) }

    // Step 1: 代価の支払い前（事前チェック → 【影武者】/【煌空蝉】等の対象変更 → 合計 keep 個にできるか再判定 → 代価支払い）
    if (action.costPaid !== true) {
        if (action.cost !== undefined && !moveCardsPayable(state, owner, self, action.cost, srcType, srcColors)) {
            log(state, `${sourceName}：除外するカードが足りないため発揮できなかった。`)
            state.effectFizzled = true
            return
        }
        const initialTotal = total4ZoneCores(state, opp, action.zones)
        if (initialTotal <= action.keep) {
            log(state, `${sourceName}：${oppPlayer.name}のコアの合計が${action.keep}個以下のため発揮できなかった。`)
            state.effectFizzled = true
            return
        }

        // Q13967：対象変更（【影武者】/【煌空蝉】等）の確認は代価の支払いより先に行う
        if (action.picked === undefined) {
            const fieldIds = [
                ...(action.zones.includes("field") ? [...battlers(oppPlayer).map((b) => b.instanceId), ...oppPlayer.field.nexuses.map((n) => n.instanceId)] : []),
                ...(action.zones.includes("grandwalker") ? oppPlayer.field.grandwalkers.map((g) => g.instanceId) : []),
            ]
            if (fieldIds.length > 0) {
                const settled = settleTargets(ctx, action, fieldIds, fieldIds, attempt)
                if (settled === null) return
            }
        }

        const redirectedId = redirectedTargetId(ctx, action)
        const postTotal = total4ZoneCores(state, opp, action.zones)
        const { untouchedCores, soulInAffected } = collectAffectedSlots(state, opp, action.zones, redirectedId)
        const forcedKept = untouchedCores + soulInAffected
        if (postTotal <= action.keep || forcedKept > action.keep) {
            log(state, `${sourceName}：対象のコアだけでは合計${action.keep}個にできないため、効果を発揮できなかった。`)
            state.effectFizzled = true
            return
        }

        const afterCostAction = {
            ...action,
            costPaid: true as const,
            ...(redirectedId !== undefined ? { redirectedFieldId: redirectedId } : {}),
        }
        if (action.cost !== undefined) {
            ctx.resolve(action.cost)
            if (state.winner) return
            if (state.pendingChoice) {
                pushSameEffectContinuation(state, [
                    {
                        kind: "action",
                        selfInstanceId: self ? self.instanceId : null,
                        actorPid: owner,
                        action: afterCostAction,
                        ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                        ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                        ...(srcType !== undefined ? { sourceType: srcType } : {}),
                    },
                ])
                return
            }
        }
        action = afterCostAction
    }

    // Step 2: 残す通常コアを相手が選ぶ（[ソウルコア]と対象外の場のコアは自動で残る）
    const total = total4ZoneCores(state, opp, action.zones)
    const { slots, untouchedCores, soulInAffected } = collectAffectedSlots(state, opp, action.zones, action.redirectedFieldId)
    const forcedKept = untouchedCores + soulInAffected
    if (total <= action.keep || forcedKept > action.keep) return

    const keptSlots: Record<string, number> = { ...(action.keptSlots ?? {}) }
    const remainingToKeepTotal = action.keep - forcedKept

    // 再入時：選ばれたスロットに残すコアを1個追加する
    if (chosenOption !== undefined) {
        const idx = Number(chosenOption.split(".")[0]) - 1
        const openSlots = slots.filter((s) => s.normal - (keptSlots[s.key] ?? 0) > 0)
        const picked = openSlots[idx]
        if (picked) {
            keptSlots[picked.key] = (keptSlots[picked.key] ?? 0) + 1
        }
    }

    const alreadyKept = Object.values(keptSlots).reduce((sum, n) => sum + n, 0)
    let need = remainingToKeepTotal - alreadyKept
    const openSlots = slots.filter((s) => s.normal - (keptSlots[s.key] ?? 0) > 0)

    if (need > 0 && openSlots.length > 0) {
        if (openSlots.length === 1) {
            const only = openSlots[0]!
            const canAdd = Math.min(need, only.normal - (keptSlots[only.key] ?? 0))
            keptSlots[only.key] = (keptSlots[only.key] ?? 0) + canAdd
            need -= canAdd
        } else if (state.interactiveTargets) {
            const options = openSlots.map((s, i) => {
                const kept = keptSlots[s.key] ?? 0
                return `${i + 1}. ${s.label}（残す: ${kept}/${s.normal}）`
            })
            suspend(state, {
                pid: opp,
                kind: "option",
                prompt: `${sourceName}：残すコアを選んでください（あと ${need} 個）`,
                candidates: [],
                options,
                optional: false,
                action: { ...action, keptSlots },
                selfInstanceId: self ? self.instanceId : null,
                actorPid: owner,
            })
            return
        } else {
            // 非対話モード（自動対戦・テスト）：スピリット/アルティメット → 創界神 → ネクサス → リザーブ → トラッシュの順で残す
            for (const s of openSlots) {
                if (need <= 0) break
                const canAdd = Math.min(need, s.normal - (keptSlots[s.key] ?? 0))
                keptSlots[s.key] = (keptSlots[s.key] ?? 0) + canAdd
                need -= canAdd
            }
        }
    }

    // Step 3: 残さない通常コアをすべてボイドへ置く
    const cause = {
        kind: "effect" as const,
        actorPid: owner,
        sourceType: srcType,
        sourceColors: srcColors,
        sourceInstanceId: self?.instanceId,
        sourceCardId: ctx.sourceCardId ?? self?.cardId,
        extraSourceTypes: ctx.srcExtraTypes,
        scope: "area" as const,
        ...(action.pierce !== undefined ? { pierce: action.pierce } : {}),
    }

    const grandwalkerTaken: { inst: CardInstance; count: number }[] = []
    for (const s of slots) {
        const keepHere = keptSlots[s.key] ?? 0
        const toVoid = s.normal - keepHere
        if (toVoid <= 0) continue
        if (s.kind === "battler") {
            removeCoresToVoid(state, opp, s.inst, toVoid, cause)
        } else if (s.kind === "grandwalker" || s.kind === "nexus") {
            // 耐性を見る takeCoresFromGrandwalker は通さない（この効果は防げない。Q13966）
            s.inst.cores -= toVoid
            log(state, `${oppPlayer.name}の${getCard(s.inst.cardId).name}のコア${toVoid}個をボイドに置いた。`)
            if (s.kind === "nexus") checkNexusDeplete(state, opp, s.inst, owner)
            else grandwalkerTaken.push({ inst: s.inst, count: toVoid })
        } else if (s.kind === "reserve") {
            oppPlayer.reserve -= toVoid
            log(state, `${oppPlayer.name}のリザーブのコア${toVoid}個をボイドに置いた。`)
        } else if (s.kind === "trash") {
            oppPlayer.trashCores -= toVoid
            log(state, `${oppPlayer.name}のトラッシュのコア${toVoid}個をボイドに置いた。`)
        }
    }
    // 合計を減らすのは同時なので、誘発は全部の置き場所を減らし終えてから出す
    for (const g of grandwalkerTaken) {
        fireFieldEventTriggers(state, opp, "ownGrandwalkerCoresRemovedByOpponent", { pid: opp, inst: g.inst }, undefined, undefined, g.count)
    }
}

export default {
    reduceCoresToTotal: reduceCoresToTotalHandler,
} satisfies Partial<ActionRegistry>
