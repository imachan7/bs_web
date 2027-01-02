// F54A-2：ボイドから自分の創界石ネクサス（または自身/自分の創界石ネクサス）へコアを置く処理。
// 創界石側へ置くときはボイド増加阻害を受けず（Q1384）、ボイド増加誘発も起こさず（Q1385）、[ソウルコア]は置けない（Q1396）。
// 置く先の数が書かれていない効果は複数体へ分けて置ける（CONFIRMED_RULES）
import type { CardInstance, PlaceCoresToCreationStoneAction } from "../../type"
import { battlers, coreIntakeRefused, instColors, instHasColor, isOnlyColor } from "../../../../shared/rules"
import { canBeTargeted } from "../../../../shared/rules/waiting"
import { coreGainAllowanceDetail, coreGainBlocked, recordCoreGain } from "../coreGainCap"
import { notifyOwnCoresReached } from "../rebirth"
import { placeCoresOnSpirit, requestChoice } from "../EffectModules"
import { requestUpToChoice } from "../targeting"
import { getCard, log } from "../GameState"
import { recordPlacedCores, recordTargets } from "../record"
import { finishReplacedLifeLoss, hasVoidCoreFromLife, takeReplacedVoidCores } from "../voidCoreReplace"
import type { ActionCtx } from "./types"

function matchesCreationStoneFilter(inst: CardInstance, filter: PlaceCoresToCreationStoneAction["creationStoneFilter"]): boolean {
    if (filter.onlyColor !== undefined) return isOnlyColor(instColors(inst), filter.onlyColor)
    return filter.color === "any" || instHasColor(inst, filter.color)
}

function placeCoresToCreationStoneEach(
    ctx: ActionCtx,
    action: Extract<PlaceCoresToCreationStoneAction, { share: "each" }>,
    stones: CardInstance[],
): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    if (stones.length === 0 || action.targets <= 0 || action.count <= 0) {
        recordPlacedCores(state, 0)
        recordTargets(state, [])
        log(state, `${sourceName}：コアを置く対象がいなかった。`)
        return
    }
    const pickedIds: string[] = [...(action.creationStonePickedIds ?? [])]
    const skipped = action.creationStonePickedIds !== undefined && targetInstanceId === undefined
    if (!skipped && action.creationStonePickedIds !== undefined && targetInstanceId !== undefined) {
        if (!stones.some((s) => s.instanceId === targetInstanceId) || pickedIds.includes(targetInstanceId)) return
        pickedIds.push(targetInstanceId)
    }
    const remaining = stones.filter((s) => !pickedIds.includes(s.instanceId))
    if (!skipped && pickedIds.length < action.targets && remaining.length > 0) {
        if (!action.optional && pickedIds.length + remaining.length <= action.targets) {
            for (const s of remaining) pickedIds.push(s.instanceId)
        } else if (state.interactiveTargets) {
            const cap = Math.min(action.targets, stones.length)
            const prompt = `${sourceName}：コアを${action.count}個置く創界石ネクサスを選んでください（${pickedIds.length + 1}/${cap}つ目）`
            const remainingIds = remaining.map((s) => s.instanceId)
            const nextAction = { ...action, creationStonePickedIds: pickedIds }
            if (action.optional) {
                requestUpToChoice(state, owner, prompt, remainingIds, nextAction, self)
                if (state.pendingChoice) state.pendingChoice.resolveOnSkip = true
            } else {
                requestChoice(state, owner, prompt, remainingIds, false, nextAction, self, "target")
            }
            return
        } else {
            const need = action.targets - pickedIds.length
            for (const s of remaining.slice(0, need)) pickedIds.push(s.instanceId)
        }
    }
    if (pickedIds.length === 0) {
        recordPlacedCores(state, 0)
        recordTargets(state, [])
        log(state, `${sourceName}：コアを置かなかった。`)
        return
    }
    let totalPlaced = 0
    const placedIds: string[] = []
    const stonesPlaced: CardInstance[] = []
    for (const id of pickedIds) {
        const stone = stones.find((s) => s.instanceId === id)
        if (!stone) continue
        // 創界石ネクサスへの配置はボイド増加阻害を受けず（Q1384）、ボイド増加誘発も起こさない（Q1385）
        stone.cores += action.count
        log(state, `${sourceName}：ボイドからコア${action.count}個を${getCard(stone.cardId).name}に置いた。（${stone.cores}個）`)
        totalPlaced += action.count
        placedIds.push(stone.instanceId)
        stonesPlaced.push(stone)
    }
    recordPlacedCores(state, totalPlaced)
    recordTargets(state, placedIds)
    // コアは同時に置き、《解封》や「コアが増えたとき」は置き終わってから判定する
    for (const stone of stonesPlaced) {
        notifyOwnCoresReached(state, owner, stone)
    }
}

export function placeCoresToCreationStone(ctx: ActionCtx, action: PlaceCoresToCreationStoneAction): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    if (action.count <= 0) {
        recordPlacedCores(state, 0)
        recordTargets(state, [])
        return
    }
    const player = state.players[owner]
    const stones = player.field.creationStones.filter((cs) => canBeTargeted(state, cs) && matchesCreationStoneFilter(cs, action.creationStoneFilter))
    if (action.share === "each") {
        placeCoresToCreationStoneEach(ctx, action, stones)
        return
    }
    const canPlaceOnSelf =
        action.to === "selfOrCreationStone" &&
        self !== null &&
        battlers(player).includes(self) &&
        coreGainBlocked(state, "void", "spirit", ctx.srcColors, owner) === null &&
        !coreIntakeRefused(self, self.instanceId)
    const candidates: CardInstance[] = canPlaceOnSelf && self !== null ? [self, ...stones] : stones

    if (candidates.length === 0) {
        recordPlacedCores(state, 0)
        recordTargets(state, [])
        log(state, `${sourceName}：コアを置く対象がいなかった。`)
        return
    }

    const plan: Record<string, number> = { ...(action.creationStonePlan ?? {}) }
    let left = action.creationStoneRemaining ?? action.count

    if (action.creationStoneRemaining !== undefined) {
        if (targetInstanceId === undefined) {
            // upTo で途中終了した場合
            left = 0
        } else {
            const picked = candidates.find((c) => c.instanceId === targetInstanceId)
            if (picked === undefined) return
            plan[picked.instanceId] = (plan[picked.instanceId] ?? 0) + 1
            left -= 1
        }
    }

    while (left > 0) {
        if (candidates.length === 1 && action.upTo !== true) {
            const only = candidates[0]!
            plan[only.instanceId] = (plan[only.instanceId] ?? 0) + left
            left = 0
            break
        }
        if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：コアを置く対象を選んでください（あと${left}個）`,
                candidates.map((c) => c.instanceId),
                action.upTo === true,
                { ...action, creationStonePlan: plan, creationStoneRemaining: left },
                self,
                "target",
            )
            return
        }
        const preferred =
            action.creationStoneRemaining === undefined && targetInstanceId !== undefined
                ? candidates.find((c) => c.instanceId === targetInstanceId)
                : undefined
        const dest = preferred ?? candidates[0]!
        plan[dest.instanceId] = (plan[dest.instanceId] ?? 0) + left
        left = 0
    }

    let totalPlaced = 0
    const placedIds: string[] = []
    const stonesPlaced: CardInstance[] = []

    if (canPlaceOnSelf && self !== null) {
        const selfWant = plan[self.instanceId] ?? 0
        if (selfWant > 0) {
            const { remaining, hasTurnCap, hasPerEffectCap } = coreGainAllowanceDetail(state, owner, ctx.srcType, "void", "field", ctx.srcColors)
            const allowed = Math.min(selfWant, remaining)
            if (allowed > 0) {
                if (hasVoidCoreFromLife(state)) {
                    const taken = takeReplacedVoidCores(state, owner, self, ctx.srcType, allowed, "instance", self.instanceId)
                    if (taken > 0) {
                        placeCoresOnSpirit(state, self, taken, owner, {
                            from: "life",
                            srcType: ctx.srcType,
                            srcExtraTypes: ctx.srcExtraTypes,
                            actorPid: owner,
                        })
                        log(state, `${sourceName}：ライフからコア${taken}個を${getCard(self.cardId).name}に置いた。`)
                        finishReplacedLifeLoss(state, owner, taken, self, ctx.srcType)
                        totalPlaced += taken
                        placedIds.push(self.instanceId)
                    }
                } else {
                    placeCoresOnSpirit(state, self, allowed, owner, {
                        from: "void",
                        srcType: ctx.srcType,
                        srcExtraTypes: ctx.srcExtraTypes,
                        actorPid: owner,
                    })
                    recordCoreGain(state, owner, allowed, { turn: hasTurnCap, perEffect: hasPerEffectCap })
                    log(state, `${sourceName}：ボイドからコア${allowed}個を${getCard(self.cardId).name}に置いた。`)
                    totalPlaced += allowed
                    placedIds.push(self.instanceId)
                }
            }
        }
    }

    for (const stone of stones) {
        const n = plan[stone.instanceId] ?? 0
        if (n <= 0) continue
        // 創界石ネクサスへの配置はボイド増加阻害を受けず（Q1384）、ボイド増加誘発も起こさない（Q1385）
        stone.cores += n
        log(state, `${sourceName}：ボイドからコア${n}個を${getCard(stone.cardId).name}に置いた。（${stone.cores}個）`)
        totalPlaced += n
        placedIds.push(stone.instanceId)
        stonesPlaced.push(stone)
    }

    recordPlacedCores(state, totalPlaced)
    recordTargets(state, placedIds)

    for (const stone of stonesPlaced) {
        notifyOwnCoresReached(state, owner, stone)
    }
}
