// コアを「取り除く」器（R5。旧 coreRemove 系28種の統合先。旧ハンドラは data 移行が済むまで cores.ts に残す）。
// スキーマは docs/design/CORE_UNIFY_REMOVE.md §3。
import { hasNexusEffectImmunity } from "../../../../shared/rules/resistance"
import { lifeNonSoulCoreBlockedByEffect, takeCoreGainAllowance } from "../coreGainCap"
import { makeResumeLifeGainAction, tryReplaceOwnLifeGain } from "../replaceOwnLifeGain"
import { resolveOptionalCoreRemoveBonus } from "../coreRemoveBonusAsk"
import type { ActionHandler, ActionRegistry } from "./types"
import { uniquePids } from "./types"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { resolveOwnSoulCoreToReserveHandItems } from "../soulCoreReserveSummon"
import { fireLifeLostTriggers, fireLifeReducedByEffect } from "../lifeReducedTriggers"
import { checkNexusDeplete } from "../removal"
import {
    moveSoulCore,
    normalCoresOn,
    normalReserveOf,
    normalTrashOf,
    soulCoreInReserve,
    soulCoreInTrash,
    soulCoreInclusionDecision,
    soulCoreOnInstance,
} from "../soulCore"
import type { SoulCoreRemovalTarget } from "../soulCore"
import type { CoreRemovalCause } from "../coreRemoval"
import type { ActionCtx } from "./types"
import type { CardInstance, CardPick, CardType, Color, EffectAction, GameState, PendingChoice, PlayerId, ResolvedTargetFilter } from "../../type"
import { coresForLevel, getCard, log, opponentOf, pushSameEffectContinuation, findBattler } from "../GameState"
import {
    askPayToNegateIfNeeded,
    bothSidesPids,
    canTakeCoresFrom,
    coreFloorFor,
    findSpiritAny,
    removeCores,
    removeCoresToTrash,
    removeCoresToVoid,
    requestChoice,
    resistanceAgainst,
} from "../EffectModules"
import { coreProtectionLeaveFloor, coreRemovalAllowed, coreRemovalCapacity } from "../coreGate"
import type { CoreRemovalAttempt } from "../coreGate"
import type { Pierce } from "../../../../shared/rules"
import { coreZoneChoiceId, coresToOpponentReserveGoToTrash, currentLevel, effectiveBp, instBaseCost, matchesTarget, battlers, pierces, removableCoresAt } from "../../../../shared/rules"
import { lifePayableTo } from "../../../../shared/rules/payResolve"
import { battlerFilterForCores, fieldCandidates } from "../../../../shared/rules/targetFilter"
import { attemptOf, coreCauseOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { countedAmount } from "../counted"
import { redirectReentryId, settleList, settleOne } from "../designation"
import { recordCores, recordEmptiedSpirits, recordGrandwalkerCores, recordLeftCost, recordMoved, recordMovedSoulCoreToTrash, lastEmptiedSpiritsOf, lastMovedSoulCoreToTrashOf, lastVanishedOf, recordVanished, lastTargetsOf, recordTargets } from "../record"
import { canPayLife, lifeCostQuery, lifeLossAllowed, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { lifeCoresRedirectDest, lifeSoulInclusionDecision, needsLifeSoulChoice, normalLifeOf, spiritEffectLifeLossBonus, spiritLifeSource, takeLifeCores } from "../lifeCores"
import { finishHandLifeGuardThenPay, tegamotoLifeDamageGuardDecision, withoutGuardDecided } from "../tegamotoLifeGuard"
import { coreRemoveBonusTotal } from "../../../../shared/rules/kyoka"
import { kyokaBonus } from "../keywords/kyoka"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import { coreFloorPayApplicable, revealFloorPayCard } from "../state/coreFloorPay"
import { vanishSaveApplicable } from "../state/vanishSave"
import type { VanishPayAnswer } from "../state/vanishSave"
import { matchesPick } from "./revealAction"
import { grantedTargetKinds } from "../targetKindsGrant"
import { zoneCardCostAs } from "../../../../shared/cost"
import { requestCardChoice } from "../targeting"
import { resolveDeclaredSpread } from "./removeCoresDeclaredSpread"
import { takeCoresFromGrandwalker } from "../grandwalker/cores"
import { grandwalkerTakeableCores, matchingGrandwalkers } from "../../../../shared/rules/grandwalker"
import { askCoreRemoveRedirect, coreRemoveRedirectEffectOf, coreRemoveRedirectHandCandidates } from "../coreRemoveRedirect"
import { boardResistanceAgainst } from "../../../../shared/rules/resistance"
import { soulCoreFromTrashBlocked, soulCoreToTrashBlocked } from "../../../../shared/rules/constraints"

type RemoveCoresAction = Extract<EffectAction, { type: "removeCores" }>
type SoulCoreHandling = NonNullable<RemoveCoresAction["soulCore"]>
type Zone = "spirit" | "nexus" | "grandwalker" | "field" | "reserve" | "trash" | "life"

// "field" はスピリット・アルティメット・ネクサスのコア。"spirit" はスピリットだけ（B1）
const takesSpirits = (from: Zone[]): boolean => from.includes("spirit") || from.includes("field")
const takesNexuses = (from: Zone[]): boolean => from.includes("nexus") || from.includes("field")
// filter.kinds はスピリット／アルティメットの絞り込みで、ネクサスを含む指定は書けない。
// そのため kinds がある removeCores では、from の field からはネクサスを候補にしない（BS31-102-1「相手のスピリット/アルティメットのコア」）。
// 「スピリット/アルティメット/ネクサス」は from に "nexus" を明示して書く（kinds はネクサスに当てない。BS31-023。2026-12-22）
const nexusIsRemoveCoresCandidate = (filter: { kinds?: readonly string[] } | undefined): boolean =>
    filter?.kinds === undefined || filter.kinds.includes("nexus")
const takesNexusCandidates = (from: Zone[], filter: { kinds?: readonly string[] } | undefined): boolean =>
    from.includes("nexus") || (from.includes("field") && nexusIsRemoveCoresCandidate(filter))
// from に "nexus" を明示したときは、スピリット/アルティメット用の filter.kinds でネクサスを弾かない
const nexusFilterFor = (from: Zone[], filter: ResolvedTargetFilter): ResolvedTargetFilter => {
    if (!from.includes("nexus") || filter.kinds === undefined) return filter
    const { kinds: _k, ...rest } = filter
    return rest
}
const spiritsIn = (player: GameState["players"][PlayerId], from: Zone[], filter?: ResolvedTargetFilter): CardInstance[] =>
    from.includes("field") ? battlers(player) : from.includes("spirit") ? fieldCandidates(player, filter) : []
type Dest = "reserve" | "trash" | "void" | "life"
type CountSpec = number | "all" | "toLowerLevel" | "toSelfCores"

// 【強化】（紫）でリザーブに置くコアが+1個になる条件。行き先がリザーブ（既定）で、スピリットから
// 取る数値 count のときだけ（ライフのコア・行き先リザーブ以外・downTo／「1個残して残りすべて」は除く：Q759・Q761）。
// from にライフが混ざる全体にも足さない（ライフのコアには効かないので、混在を個別に増やすのは複雑すぎる）
export function removeCoresKyokaBonus(
    state: GameState,
    owner: PlayerId,
    action: RemoveCoresAction,
    srcType: CardType | undefined,
    targetPid?: PlayerId,
    sourceInst?: CardInstance | null,
    sourceCardId?: string,
): number {
    if (action.kyokaSettled === true) return 0
    const from = action.from
    const rawTo = action.to ?? "reserve"
    // Q765：行き先が変わるのは相手のスピリットから取るときだけ。陣営を書かない除去は対象が決まってから見る（2026-11-16 ユーザー指示）
    const takesOpponentsCore = targetPid !== undefined ? targetPid === opponentOf(owner) : action.side !== "own" && action.side !== "any"
    const redirectSource = {
        pid: owner,
        ...(sourceInst !== undefined ? { inst: sourceInst } : {}),
        ...(sourceCardId !== undefined ? { cardId: sourceCardId } : {}),
        ...(state.currentEffectSource?.effectDefId !== undefined ? { effectDefId: state.currentEffectSource.effectDefId } : {}),
    }
    const effectiveTo =
        rawTo === "reserve" && takesOpponentsCore && coresToOpponentReserveGoToTrash(state, opponentOf(owner), srcType, redirectSource)
            ? "trash"
            : rawTo
    if (effectiveTo !== "reserve" && effectiveTo !== "trash") return 0
    // ponytail: すべてのスピリットから取る除去は Q760（追加の1個は1体からだけ）の分け方が要る。該当カードが出たら足す
    if (action.target === "all") return 0
    if (action.side === "own") return 0 // 自分のスピリットのコアを置くのは「相手へのコアシュート」ではない
    if (!takesSpirits(from) || from.includes("life")) return 0
    // Q761 が除くのは「1個残して残りすべて」（count:"all"）だけ。数値の count に「0個にはできない」が付いた除去には足す（2026-11-08）
    if (action.downTo !== undefined || (action.leaveAtLeast !== undefined && action.count === "all")) return 0
    const kyoka = effectiveTo === "reserve" ? kyokaBonus(state, owner, "coreRemove", srcType) : 0
    return kyoka + coreRemoveBonusTotal(state, owner, effectiveTo, sourceInst) + (action.extraCoreRemoveBonus ?? 0)
}

// countCounter を解決した後の count（typeof action.count === "number" のときだけ EffectCounter を適用）
function resolvedCount(ctx: ActionCtx, action: RemoveCoresAction, targetPid?: PlayerId): CountSpec {
    if (action.count === "any") return 0 // removeCoresHandler が数を決めてから入れ直すので、ここには来ない
    if (typeof action.count !== "number") return action.count
    const base = action.countCounter === undefined ? action.count : countedAmount(ctx.state, ctx.owner, ctx.opp, ctx.self, action.count, action.countCounter, ctx.srcType, action.countMax)
    return base + removeCoresKyokaBonus(ctx.state, ctx.owner, action, ctx.srcType, targetPid, ctx.self, ctx.sourceCardId)
}

// 個体（スピリット／ネクサス）1体から取れる量。leaveAtLeast は個体上限、toLowerLevel は1つ下のLvのコア数まで、toSelfCores はこのスピリットと同じ数まで（F5253-27・BS53-020・Q8324）
function amountFor(inst: CardInstance, count: CountSpec, leaveAtLeast: number | undefined, self?: CardInstance | null): number {
    if (count === "all") return leaveAtLeast !== undefined ? Math.max(0, inst.cores - leaveAtLeast) : inst.cores
    if (count === "toLowerLevel") {
        const level = currentLevel(inst).level
        if (level <= 1) return 0
        const lowerCores = coresForLevel(getCard(inst.cardId), level - 1)
        if (lowerCores === null || inst.cores <= lowerCores) return 0
        return inst.cores - lowerCores
    }
    if (count === "toSelfCores") {
        if (!self) return 0
        const raw = Math.max(0, inst.cores - self.cores)
        return leaveAtLeast !== undefined ? Math.min(raw, Math.max(0, inst.cores - leaveAtLeast)) : raw
    }
    return leaveAtLeast !== undefined ? Math.min(count, Math.max(0, inst.cores - leaveAtLeast)) : count
}

// 行き先へ加算する（スピリット以外＝ネクサス／リザーブ／トラッシュ由来の1個分。スピリットは removeCores* が自前でログを出す）
function depositTo(state: GameState, pid: PlayerId, to: Dest, amount: number, label: string): void {
    if (amount <= 0) return
    const player = state.players[pid]
    if (to === "void") {
        log(state, `${player.name}の${label}のコア${amount}個をボイドに置いた。`)
        return
    }
    if (to === "trash") {
        player.trashCores += amount
        log(state, `${player.name}の${label}のコア${amount}個をトラッシュに置いた。`)
        return
    }
    if (to === "life") {
        player.life += amount
        log(state, `${player.name}の${label}のコア${amount}個をライフに置いた。`)
        return
    }
    player.reserve += amount
    log(state, `${player.name}の${label}のコア${amount}個をリザーブに置いた。`)
}

function depositNormalAndLog(state: GameState, pid: PlayerId, to: Dest, normalAmount: number, totalAmount: number, label: string): void {
    const player = state.players[pid]
    if (to === "void") {
        log(state, `${player.name}の${label}のコア${totalAmount}個をボイドに置いた。`)
        return
    }
    if (to === "trash") {
        player.trashCores += normalAmount
        log(state, `${player.name}の${label}のコア${totalAmount}個をトラッシュに置いた。`)
        return
    }
    if (to === "life") {
        player.life += normalAmount
        log(state, `${player.name}の${label}のコア${totalAmount}個をライフに置いた。`)
        return
    }
    player.reserve += normalAmount
    log(state, `${player.name}の${label}のコア${totalAmount}個をリザーブに置いた。`)
}

function takeFromZone(ctx: ActionCtx, pid: PlayerId, kind: "reserve" | "trash", amount: number, to: Dest, includeSoul: boolean, soulCore?: SoulCoreHandling): number {
    const { state, owner, srcType } = ctx
    const player = state.players[pid]
    let taken = Math.min(amount, removableCoresAt(state, pid, { kind }, to))
    if (kind === "trash" && pid === owner && (to === "reserve" || to === "life")) {
        taken = Math.min(taken, takeCoreGainAllowance(state, owner, srcType, "trash", to, taken))
    }
    if (taken <= 0) return 0
    const trashSoulBlocked = kind === "trash" && to === "reserve" && soulCoreFromTrashBlocked(state, pid, "reserve")
    const canMoveSoul = (to === "reserve" || to === "trash") && to !== kind && !trashSoulBlocked
    const hasSoul = canMoveSoul && (kind === "reserve" ? soulCoreInReserve(player) : soulCoreInTrash(player))
    const normal = kind === "reserve" ? normalReserveOf(player) : normalTrashOf(player)
    if (trashSoulBlocked || (soulCore !== undefined && "exclude" in soulCore)) taken = Math.min(taken, normal)
    const takeSoul = trashSoulBlocked || (soulCore !== undefined && "exclude" in soulCore) ? false : hasSoul && (includeSoul || taken > normal)
    const normalTaken = taken - (takeSoul ? 1 : 0)
    if (normalTaken > 0) {
        if (kind === "reserve") player.reserve -= normalTaken
        else player.trashCores -= normalTaken
    }
    if (takeSoul && moveSoulCore(player, { zone: to as "reserve" | "trash" })) {
        if (to === "trash") recordMovedSoulCoreToTrash(state, true)
        ctx.notifySoulCoreTrashed?.(pid)
    }
    depositNormalAndLog(state, pid, soulCore !== undefined && "nonSoulTo" in soulCore ? soulCore.nonSoulTo : to, normalTaken, taken, kind === "reserve" ? "リザーブ" : "トラッシュ")
    if (takeSoul && to === "reserve") resolveOwnSoulCoreToReserveHandItems(state, [pid])
    return taken
}

function takeFromNexus(ctx: ActionCtx, pid: PlayerId, nx: CardInstance, amount: number, to: Dest, includeSoul: boolean, soulCore?: SoulCoreHandling): number {
    const { state, owner, srcType } = ctx
    const player = state.players[pid]
    const cap = coreRemovalCapacity(state, {
        ownerPid: pid,
        target: nx,
        amount,
        cause: "effect",
        actorPid: owner,
        sourceType: srcType,
        ...(to === "reserve" ? { toReserve: true as const } : {}),
    })
    const canMoveSoul = (to === "reserve" || to === "trash") && !(to === "trash" && soulCoreToTrashBlocked(state, pid)) && !(soulCore !== undefined && "exclude" in soulCore)
    const maxSoul = canMoveSoul && cap.soul ? 1 : 0
    const maxNormal = Math.min(cap.normal, normalCoresOn(player, nx))
    const taken = Math.min(amount, removableCoresAt(state, pid, { kind: "instance", inst: nx }, to), maxNormal + maxSoul)
    if (taken <= 0) return 0
    const takeSoul = maxSoul === 1 && (includeSoul || taken > maxNormal)
    const normalTaken = Math.min(maxNormal, taken - (takeSoul ? 1 : 0))
    const actual = normalTaken + (takeSoul ? 1 : 0)
    if (actual <= 0) return 0
    if (normalTaken > 0) nx.cores -= normalTaken
    if (takeSoul && moveSoulCore(player, { zone: to as "reserve" | "trash" })) {
        if (to === "trash") recordMovedSoulCoreToTrash(state, true)
        ctx.notifySoulCoreTrashed?.(pid)
    }
    depositNormalAndLog(state, pid, soulCore !== undefined && "nonSoulTo" in soulCore ? soulCore.nonSoulTo : to, normalTaken, actual, `${getCard(nx.cardId).name}（ネクサス）`)
    checkNexusDeplete(state, pid, nx, owner)
    if (takeSoul && to === "reserve") resolveOwnSoulCoreToReserveHandItems(state, [pid])
    return actual
}

// 効果でスピリット／ネクサス／リザーブ／トラッシュからリザーブ／トラッシュへ移すとき、
// [ソウルコア]を含めるかを持ち主に聞く（SOULCORE.md §5・2026-12-16 方針で自分の効果でも聞く）。
// 答えは action.soulAnswers に溜める。resume は「この取り元の続きから」解決し直すアクション
function soulForSource(
    ctx: ActionCtx,
    resume0: RemoveCoresAction,
    pid: PlayerId,
    target: SoulCoreRemovalTarget,
    to: Dest,
    amount: number,
): boolean | "asked" {
    const resume = continueWith(ctx, resume0)
    if (resume0.soulCore !== undefined && "exclude" in resume0.soulCore) return false // [ソウルコア]以外だけ（BS39-RV006）。聞かない
    if (to !== "reserve" && to !== "trash") return false
    if (to === "trash" && soulCoreToTrashBlocked(ctx.state, pid)) return false
    if (target.kind === "trash" && to === "reserve" && soulCoreFromTrashBlocked(ctx.state, pid, "reserve")) return false
    const player = ctx.state.players[pid]
    if (target.kind === to) return false
    if (target.kind === "instance" && !battlers(player).includes(target.inst) && !player.field.nexuses.includes(target.inst)) return false
    const hasSoul =
        target.kind === "instance"
            ? soulCoreOnInstance(player, target.inst.instanceId)
            : target.kind === "reserve"
              ? soulCoreInReserve(player)
              : soulCoreInTrash(player)
    if (!hasSoul) return false
    if (target.kind === "instance") {
        const cap = coreRemovalCapacity(ctx.state, {
            ownerPid: pid,
            target: target.inst,
            amount: target.inst.cores,
            cause: "effect",
            actorPid: ctx.owner,
            sourceType: ctx.srcType,
            ...(to === "reserve" ? { toReserve: true as const } : {}),
        })
        if (!cap.soul) return false
        if (amount > cap.normal) return true
    } else {
        const normal = target.kind === "reserve" ? normalReserveOf(player) : normalTrashOf(player)
        // 全部取る・通常コアだけでは足りない数は必ず含むので聞かない（SOULCORE.md §5）。
        // 同じ取り元で「残す」と答えた後でも、通常コアが尽きたら自動で含める
        if (amount > normal) return true
    }
    const key = target.kind === "instance" ? target.inst.instanceId : target.choiceId
    const answered = resume.soulAnswers?.[key]
    if (answered !== undefined) return answered
    return soulCoreInclusionDecision(ctx.state, ctx.owner, pid, target, to, resume, ctx.self, ctx.sourceName, ctx.chosenOption)
}

function soulFor(ctx: ActionCtx, resume0: RemoveCoresAction, pid: PlayerId, inst: CardInstance, to: Dest, amount: number): boolean | "asked" {
    return soulForSource(ctx, resume0, pid, { kind: "instance", inst }, to, amount)
}

// coreFloorByPay（BS24-022）：相手の効果でコアを取り除きLv1コストを下回るとき、持ち主がコストを払うかを聞く。
// 答えは action.floorPayAnswers に溜める。resume は「この個体の続きから」解決し直すアクション。
// ソウルコアの確認より先に聞く（何個取られるかが決まってからソウルコアを聞く）。非対話は取り除く瞬間に自動で払う
function floorPayFor(ctx: ActionCtx, resume0: RemoveCoresAction, pid: PlayerId, inst: CardInstance, amount: number): boolean | "asked" {
    const resume = continueWith(ctx, resume0)
    if (pierces(resume0.pierce, null, getCard(inst.cardId).type)) return false
    if (!battlers(ctx.state.players[pid]).includes(inst)) return false
    if (!coreFloorPayApplicable(ctx.state, pid, inst, amount, ctx.owner, ctx.srcType)) return false
    const answered = resume.floorPayAnswers?.[inst.instanceId]
    if (answered === "paid") return true
    if (answered === false) return false
    if (!ctx.state.interactiveTargets) return false
    if (answered === true) {
        // 見せる旨の答えが戻っている：コストを払う（見せる手札が複数なら持ち主に選ばせる）
        const effect = getCard(inst.cardId).effects.find((e) => e.kind === "coreFloorByPay") as { cost: { type: "revealHandCard"; pick?: CardPick } } | undefined
        const hand = ctx.state.players[pid].hand
        const indices = hand.flatMap((id, i) => (matchesPick(id, effect?.cost.pick, zoneCardCostAs(ctx.state, pid, getCard(id), "hand"), ctx.sourceCardId) ? [i] : []))
        if (indices.length <= 1) {
            if (indices[0] !== undefined) revealFloorPayCard(ctx.state, pid, hand[indices[0]]!)
            resume0.floorPayAnswers = { ...resume0.floorPayAnswers, [inst.instanceId]: "paid" }
            return true
        }
        requestCardChoice(
            ctx.state,
            ctx.owner,
            `${ctx.sourceName}：${getCard(inst.cardId).name}のコアを守るために、相手に見せる手札のアルティメットカードを選んでください`,
            "hand",
            indices,
            false,
            { ...resume, floorPayTarget: inst.instanceId, floorPayRevealPick: true },
            ctx.self,
            false,
            false,
            pid, // 選ぶのは対象の持ち主。効果の解決は発動者側のまま
        )
        return "asked"
    }
    requestChoice(
        ctx.state,
        ctx.owner,
        `${ctx.sourceName}：${getCard(inst.cardId).name}からコアを取り除く際、手札のアルティメットカード1枚を見せて、コアの数をLv1コストより少なくしませんか？`,
        [],
        false,
        { ...resume, floorPayTarget: inst.instanceId },
        ctx.self,
        "option",
        ["見せる", "見せない"],
        pid, // 選ぶのは対象の持ち主。効果の解決は発動者側のまま
    )
    return "asked"
}

// vanishSaveByPay（BS24-038）：相手のアルティメット以外の効果でコアを取り除き消滅するとき、持ち主が
// リザーブのコアを何個置くかを聞く（0＝消滅）。答えは action.vanishPayAnswers に溜める。resume は「この個体の
// 続きから」解決し直すアクション。coreFloorByPay の確認の後に聞く（floorPay で止まれば消滅しないため）
function vanishPayFor(ctx: ActionCtx, resume0: RemoveCoresAction, pid: PlayerId, inst: CardInstance, amount: number): VanishPayAnswer | undefined | "asked" {
    const resume = continueWith(ctx, resume0)
    if (!battlers(ctx.state.players[pid]).includes(inst)) return undefined
    const save = vanishSaveApplicable(ctx.state, pid, inst, amount, ctx.owner, ctx.srcType)
    if (save === null) return undefined
    const answered = resume.vanishPayAnswers?.[inst.instanceId]
    if (answered !== undefined) {
        return resume.vanishPaySoulAnswers?.[inst.instanceId] === true ? { count: answered, soulFromLife: true } : answered
    }
    if (!ctx.state.interactiveTargets) return undefined // 非対話は取り除く瞬間に自動で置く
    const askLifeSoul = save.payLifeOne === true && needsLifeSoulChoice(ctx.state, pid, 1, "instance")
    requestChoice(
        ctx.state,
        ctx.owner,
        `${ctx.sourceName}：${getCard(inst.cardId).name}が消滅しないように、${save.payLifeOne === true ? "ライフのコア1個を置きますか？" : "リザーブのコアを何個置きますか？"}（0個なら消滅）`,
        [],
        false,
        { ...resume, vanishPayTarget: inst.instanceId },
        ctx.self,
        "option",
        askLifeSoul
            ? ["0", "1（[ソウルコア]は残す）", "1（[ソウルコア]を含める）"]
            : Array.from({ length: (save.payLifeOne === true ? 1 : ctx.state.players[pid].reserve) + 1 }, (_, i) => String(i)),
        pid, // 選ぶのは消滅する側の持ち主。効果の解決は発動者側のまま
    )
    return "asked"
}

// 中断・再入の続きのアクション。ここまでに0個にした体数と動いた個体を持たせる（入口で記録をこの値から数え直す）
function continueWith(ctx: ActionCtx, action: RemoveCoresAction): RemoveCoresAction {
    return {
        ...action,
        emptiedSoFar: lastEmptiedSpiritsOf(ctx.state),
        vanishedSoFar: lastVanishedOf(ctx.state),
        ...(lastMovedSoulCoreToTrashOf(ctx.state) ? { movedSoulCoreToTrashSoFar: true as const } : {}),
        ...(action.recordMovedTargets === true ? { movedTargetsSoFar: lastTargetsOf(ctx.state) } : {}),
    }
}

function onSoulCoreTrashedOf(ctx: ActionCtx): (pid: PlayerId) => void {
    return (pid) => {
        recordMovedSoulCoreToTrash(ctx.state, true)
        ctx.notifySoulCoreTrashed?.(pid)
    }
}

function noteMovedTarget(ctx: ActionCtx, instId: string): void {
    const prev = lastTargetsOf(ctx.state)
    if (!prev.includes(instId)) recordTargets(ctx.state, [...prev, instId])
}

// この効果でスピリットのコアが0個になったことを記録し、相手のスピリットなら「コアが0個になったとき」を起こす。
// 1体から取る経路と合計N個（spread）の経路の両方が通る
function noteEmptied(ctx: ActionCtx, pid: PlayerId, inst: CardInstance, before: number): void {
    const { state, owner, srcType } = ctx
    if (before === 0 || inst.cores !== 0) return
    recordEmptiedSpirits(state, lastEmptiedSpiritsOf(state) + 1)
    if (pid !== owner && srcType !== undefined && state.coresEmptiedNotifiedPid !== owner) {
        // 効果1回の解決につき1回（印は一番外側の効果を解決し終えた時点で消える。EffectModules の resolveAction）
        state.coresEmptiedNotifiedPid = owner
        fireFieldEventTriggers(state, owner, "opponentSpiritCoresEmptied", { pid, inst }, undefined, undefined, undefined, {
            causeType: srcType,
            ...(ctx.srcExtraTypes !== undefined ? { causeExtraTypes: ctx.srcExtraTypes } : {}),
        })
    }
}

// スピリット／ネクサス1体から amount 個取る（スピリットは保護・下限・維持コア割れを見る removeCores* を通す。
// ネクサスは装甲・維持コアの概念が無いので直接動かす＝bothSidesCoreToVoid等と同じ扱い）
function applyToIndividual(ctx: ActionCtx, pid: PlayerId, inst: CardInstance, amount: number, to: Dest, scope: "targeted" | "area", includeSoul = false, floorPayAnswer: boolean | undefined = undefined, vanishPayAnswer: VanishPayAnswer | undefined = undefined, byKagemushaEffect?: boolean, recordMoved = false, soulCore?: SoulCoreHandling, pierce?: Pierce): number {
    const { state } = ctx
    if (battlers(state.players[pid]).includes(inst)) {
        const before = inst.cores
        const taken = applyToSpirit(ctx, pid, inst, amount, to, scope, includeSoul, floorPayAnswer, vanishPayAnswer, byKagemushaEffect, soulCore, pierce)
        noteEmptied(ctx, pid, inst, before)
        if (recordMoved && taken > 0) noteMovedTarget(ctx, inst.instanceId)
        return taken
    }
    const before = inst.cores
    takeFromNexus(ctx, pid, inst, amount, to, includeSoul, soulCore)
    return Math.max(0, before - inst.cores)
}

function applyToSpirit(ctx: ActionCtx, pid: PlayerId, inst: CardInstance, amount: number, to: Dest, scope: "targeted" | "area", includeSoul = false, floorPayAnswer: boolean | undefined = undefined, vanishPayAnswer: VanishPayAnswer | undefined = undefined, byKagemushaEffect?: boolean, soulCore?: SoulCoreHandling, pierce?: Pierce): number {
    const { state } = ctx
    const cause = coreCauseOf(ctx, scope, pierce !== undefined ? { pierce } : undefined)
    if (to === "void") return removeCoresToVoid(state, pid, inst, amount, cause, floorPayAnswer, vanishPayAnswer, byKagemushaEffect)
    if (to === "trash") return removeCoresToTrash(state, pid, inst, amount, cause, includeSoul, floorPayAnswer, vanishPayAnswer, byKagemushaEffect, onSoulCoreTrashedOf(ctx), soulCore)
    if (to === "life") {
        // removeCores はリザーブへ置くところまで面倒を見るので、実際に取り除けたぶんだけリザーブからライフへ移す
        const taken = removeCores(state, pid, inst, amount, cause, undefined, true, floorPayAnswer, vanishPayAnswer, byKagemushaEffect)
        if (taken > 0) {
            const moved = Math.min(taken, state.players[pid].reserve)
            state.players[pid].reserve -= moved
            state.players[pid].life += moved
            log(state, `${state.players[pid].name}は${getCard(inst.cardId).name}から取り除いたコア${moved}個をライフに置いた。`)
        }
        return taken
    }
    return removeCores(state, pid, inst, amount, cause, includeSoul, undefined, floorPayAnswer, vanishPayAnswer, byKagemushaEffect, onSoulCoreTrashedOf(ctx), soulCore)
}

// side:"both" は removeCoresHandler が dispatchByTarget へ渡す前に own/opponent へ分解済みなので、
// ここに来ることはない（型上だけ受け取れるようにしてある）
function pidsFor(side: RemoveCoresAction["side"], owner: PlayerId, opp: PlayerId): PlayerId[] {
    if (side === "own") return [owner]
    if (side === "any") return uniquePids(owner, opp)
    return [opp]
}

// 取り先がリザーブ・トラッシュだけなら「1体から」は意味が無いので、既定は複数から合計
function defaultTarget(action: RemoveCoresAction): NonNullable<RemoveCoresAction["target"]> {
    if (action.target !== undefined) return action.target
    const from = action.from
    return takesSpirits(from) || takesNexuses(from) ? "one" : "spread"
}

// マジックの使用可否判定（targetMissing）が使う、removeCores の候補数。
// 「取り除けない」系の床・保護は対象に取ることを防がない（CONFIRMED_RULES）ので、
// 実際に動く量ではなく、コアがあり対象にできる候補がいるかで数える。
// 【装甲】等で対象にできないもの、filter に合わないもの、filter.kinds で外れるネクサスは数えない
export function removeCoresTargetCandidateCount(
    state: GameState,
    owner: PlayerId,
    action: RemoveCoresAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): number {
    const from = action.from
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    const pids = pidsFor(action.side ?? "opponent", owner, opponentOf(owner))
    const leaveAtLeast = action.leaveAtLeast ?? 0
    const to = action.to ?? "reserve"
    let candidates = 0
    for (const pid of pids) {
        const player = state.players[pid]
        if (from.includes("reserve") && removableCoresAt(state, pid, { kind: "reserve" }, to) > 0) candidates += 1
        if (from.includes("trash") && removableCoresAt(state, pid, { kind: "trash" }, to) > 0) candidates += 1
        if (takesSpirits(from)) {
            for (const s of spiritsIn(player, from, filter)) {
                if (s.cores <= leaveAtLeast) continue
                if (!matchesTarget(state, pid, s, battlerFilterForCores(from, filter))) continue
                if (!canTakeCoresFrom(state, pid, s, owner, srcColors, srcType, action.pierce)) continue
                candidates += 1
            }
        }
        if (takesNexusCandidates(from, filter)) {
            for (const n of player.field.nexuses) {
                const cores = removableCoresAt(state, pid, { kind: "instance", inst: n }, to)
                if (cores <= leaveAtLeast) continue
                if (!matchesTarget(state, pid, n, nexusFilterFor(from, filter))) continue
                if (!canTakeCoresFrom(state, pid, n, owner, srcColors, srcType, action.pierce)) continue
                candidates += 1
            }
        }
        if (from.includes("grandwalker")) {
            const gwTo = to === "void" ? "void" : to === "reserve" ? "ownerReserve" : "ownTrash"
            for (const gw of player.field.grandwalkers) {
                if (grandwalkerTakeableCores(state, pid, gw, gwTo, owner, state.currentEffectSource) <= leaveAtLeast) continue
                candidates += 1
            }
        }
    }
    return candidates
}

// pay の判定表（removeCores）が使う、取れる最大数。filter は self相対軸を解決せずに比べる
// （destroyCandidateCountForPay と同じ簡略化）。止める判定（保護・下限・耐性）は実際に取る処理と揃える
export function removeCoresAchievableCountForPay(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: RemoveCoresAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): number {
    const opp = opponentOf(owner)
    const countSpec: CountSpec =
        action.count === "any"
            ? "all"
            : typeof action.count === "number" && action.countCounter !== undefined
            ? countedAmount(state, owner, opp, self, action.count, action.countCounter, srcType, action.countMax)
            : action.count

    if (action.from.includes("life")) {
        if (action.side === "opponent") {
            // 相手のライフは resolveOpponentLifeDownTo と同じ読み（downTo ならそこまで、無ければ count 個）。
            // 効果としてのライフ減少なので lifeLossAllowed で上限を見る（BS30-X04-2）
            if (action.count === "any") return lifeLossAllowed(state, { pid: opp, amount: state.players[opp].life, cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined })
            const wanted = typeof action.downTo === "number" ? state.players[opp].life - action.downTo : (typeof countSpec === "number" ? countSpec : 0)
            return lifeLossAllowed(state, { pid: opp, amount: Math.max(0, wanted), cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined })
        }
        if (action.side !== "own") return 0
        // count:"any" は効果として好きなだけ置く形（BS29-X08）。コストの床（ライフは0にならない）は掛からないので、
        // 効果として減らせる量がそのまま置ける上限になる
        const payableLife = lifePayableTo(state, owner, action.to)
        if (action.count === "any") return lifeLossAllowed(state, { pid: owner, amount: payableLife, cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined })
        if (typeof countSpec !== "number") return 0
        return canPayLife(state, lifeCostQuery(owner, countSpec, self)) ? payableLife : 0
    }

    const toVoidOrLife = action.to === "void" || action.to === "life" || (action.soulCore !== undefined && "exclude" in action.soulCore) // exclude は通常コアだけ数える
    if (defaultTarget(action) === "self") {
        if (!self) return 0
        const own = state.players[owner]
        if (!battlers(own).includes(self) && !own.field.nexuses.includes(self)) return 0
        const amount = amountFor(self, countSpec, action.leaveAtLeast, self)
        return toVoidOrLife || (action.to === "trash" && soulCoreToTrashBlocked(state, owner)) ? Math.min(amount, normalCoresOn(own, self)) : amount
    }

    const from = action.from
    const filter = { ...(action.filter ?? {}) } as unknown as ResolvedTargetFilter
    const inKidoBurst = (action as { kidoBurst?: true }).kidoBurst === true
    if (filter.kinds === undefined) {
        const alsoKinds = grantedTargetKinds(state, owner, self, false, false, inKidoBurst)
        if (alsoKinds !== undefined) filter.alsoKinds = alsoKinds
    } else if (inKidoBurst && filter.kinds.includes("spirit")) {
        const alsoKinds = grantedTargetKinds(state, owner, self, false, true, true)
        if (alsoKinds !== undefined) filter.alsoKinds = alsoKinds
    }
    const pids = pidsFor(action.side ?? "opponent", owner, opp)
    // taxSource（Q5826）：効果税の支払いは税の発生源（相手側）の効果として耐性・保護を見る
    const effActor = action.taxSource ? opp : owner
    const effColors = action.taxSource ? action.taxSource.colors : srcColors
    const effType = action.taxSource ? action.taxSource.type : srcType
    // 実際に取る処理（removal.ts の removeCores*・takeCoresFromSpirit）と同じ止める判定で、1体ずつ取れる数を出す
    const perInst: number[] = []
    let zones = 0
    for (const pid of pids) {
        const player = state.players[pid]
        const normalOnly = toVoidOrLife || (action.to === "trash" && soulCoreToTrashBlocked(state, pid))
        if (from.includes("reserve")) zones += normalOnly ? normalReserveOf(player) : player.reserve
        if (from.includes("trash")) zones += normalOnly ? normalTrashOf(player) : player.trashCores
        if (takesSpirits(from)) {
            for (const s of spiritsIn(player, from, filter)) {
                if (!matchesTarget(state, pid, s, battlerFilterForCores(from, filter), self?.instanceId)) continue
                if (!canTakeCoresFrom(state, pid, s, effActor, effColors, effType, action.pierce)) continue
                const allowed = coreRemovalAllowed(state, { ownerPid: pid, target: s, amount: s.cores, cause: "effect", actorPid: effActor, sourceType: effType, ...(action.to === "trash" || action.to === "void" || action.to === "life" ? {} : { toReserve: true as const }), ...(action.pierce !== undefined ? { pierce: action.pierce } : {}) })
                perInst.push(Math.max(0, Math.min(allowed, s.cores - (action.leaveAtLeast ?? 0), ...(normalOnly ? [normalCoresOn(player, s)] : []))))
            }
        }
        if (takesNexusCandidates(from, filter)) {
            const nf = nexusFilterFor(from, filter)
            for (const n of player.field.nexuses) {
                if (!matchesTarget(state, pid, n, nf, self?.instanceId)) continue
                if (!canTakeCoresFrom(state, pid, n, owner, srcColors, srcType, action.pierce)) continue
                const allowed = coreRemovalAllowed(state, {
                    ownerPid: pid,
                    target: n,
                    amount: n.cores,
                    cause: "effect",
                    actorPid: effActor,
                    sourceType: effType,
                    ...(action.to === "trash" || action.to === "void" || action.to === "life" ? {} : { toReserve: true as const }),
                    ...(normalOnly ? { soulMode: "normalOnly" as const } : {}),
                    ...(action.pierce !== undefined ? { pierce: action.pierce } : {}),
                })
                perInst.push(Math.max(0, Math.min(allowed, normalOnly ? normalCoresOn(player, n) : n.cores)))
            }
        }
    }
    // targetsCounter（N体から1個ずつ）は、取れる体の数が N 以上か
    if (action.targetsCounter !== undefined) {
        const n = countedAmount(state, owner, opp, self, 1, action.targetsCounter, srcType)
        return perInst.filter((a) => a > 0).length >= n ? (typeof countSpec === "number" ? countSpec : 1) : 0
    }
    // 1体から取る形はその最大、それ以外（複数から合計・すべて）は合計
    if (defaultTarget(action) === "one") return perInst.length > 0 ? Math.max(...perInst) : 0
    return zones + perInst.reduce((a, b) => a + b, 0)
}

// ============ target: "self" / "event" ============

const resolveSelfTarget = (ctx: ActionCtx, action: RemoveCoresAction): void => {
    const { state, owner, self, sourceName } = ctx
    const to = action.to ?? "reserve"
    if (!self || !battlers(state.players[owner]).includes(self) && !state.players[owner].field.nexuses.includes(self)) {
        log(state, `${sourceName}のコア除去：対象がいなかった。`)
        return
    }
    const count = resolvedCount(ctx, action, owner)
    if (count === 0) {
        log(state, `${sourceName}のコア除去：カウントが0のため発動しなかった。`)
        return
    }
    const amount = amountFor(self, count, action.leaveAtLeast, self)
    const min = action.count === "all" && action.minCount !== undefined ? action.minCount : 1
    if (amount < min) {
        log(state, `${sourceName}のコア除去：${getCard(self.cardId).name}のコアは取り除けなかった。`)
        return
    }
    const soul = soulFor(ctx, action, owner, self, to, amount)
    if (soul === "asked") return
    applyToIndividual(ctx, owner, self, amount, to, "area", soul === true, undefined, undefined, undefined, action.recordMovedTargets === true, action.soulCore, action.pierce)
}

const resolveEventTarget = (ctx: ActionCtx, action: RemoveCoresAction): void => {
    const { state, sourceName } = ctx
    const targetInstanceId = ctx.targetInstanceId ?? action.soulChoiceTarget ?? action.floorPayTarget ?? action.vanishPayTarget
    const to = action.to ?? "reserve"
    if (targetInstanceId === undefined) {
        log(state, `${sourceName}のコア除去：対象が見つからなかった。`)
        return
    }
    const found = findSpiritAny(state, targetInstanceId)
    if (!found || found.inst.cores === 0) {
        log(state, `${sourceName}のコア除去：対象が見つからなかった。`)
        return
    }
    const count = resolvedCount(ctx, action, found.pid)
    if (count === 0) return
    const amount = amountFor(found.inst, count, action.leaveAtLeast, ctx.self)
    if (amount <= 0) return
    // BS47-033（F47-4）：「その効果を発揮したスピリットのコアすべて」はコア除去効果に当たるが
    // 対象は変更できず、召喚だけできる（Q7582 と同じ形）。召喚した個体は対象に入らない
    if (
        found.pid === ctx.opp &&
        !(action.coreRedirect !== undefined && "offered" in action.coreRedirect) &&
        askCoreRemoveRedirect(ctx, action, "summonOnly", [found.inst.instanceId], [found.inst.instanceId])
    ) {
        return
    }
    const floorPay = floorPayFor(ctx, action, found.pid, found.inst, amount)
    if (floorPay === "asked") return
    const vanishPay = floorPay === true ? undefined : vanishPayFor(ctx, action, found.pid, found.inst, amount)
    if (vanishPay === "asked") return
    const soul = soulFor(ctx, action, found.pid, found.inst, to, amount)
    if (soul === "asked") return
    applyToIndividual(ctx, found.pid, found.inst, amount, to, "area", soul, floorPay === true, vanishPay, undefined, action.recordMovedTargets === true, action.soulCore, action.pierce)
}

// ============ target: "all" ============

const resolveAllTarget = (ctx: ActionCtx, action: RemoveCoresAction): void => {
    const { state, owner, self, sourceName, srcColors, srcType } = ctx
    const to = action.to ?? "reserve"
    const from = action.from
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}のコア除去：対象がいなかった。`)
        return
    }
    const count = resolvedCount(ctx, action)
    if (count === 0) {
        log(state, `${sourceName}のコア除去：カウントが0のため発動しなかった。`)
        return
    }
    const pids = pidsFor(action.side ?? "opponent", owner, ctx.opp)
    // BS47-033（F47-4）：陣営を指定し直した後はスピリット/アルティメットだけその陣営で作り直す（ネクサス分は元のまま）
    const spiritPids = action.coreRedirect !== undefined && "allSide" in action.coreRedirect && action.coreRedirect.allSide !== undefined ? [action.coreRedirect.allSide] : pids
    const summonedForDesignation =
        action.coreRedirect !== undefined && "allSide" in action.coreRedirect && action.coreRedirect.allSide !== undefined && action.coreRedirect.summonedId !== undefined
            ? state.players[ctx.opp].field.spirits.find((sp) => sp.instanceId === (action.coreRedirect as { summonedId?: string }).summonedId)
            : undefined
    const list: { pid: PlayerId; inst: CardInstance }[] = []
    for (const pid of spiritPids) {
        if (takesSpirits(from)) {
            for (const s of spiritsIn(state.players[pid], from, filter)) {
                if (s.cores <= 0) continue
                if (action.leaveAtLeast !== undefined && s.cores <= action.leaveAtLeast) continue
                if (!matchesTarget(state, pid, s, battlerFilterForCores(from, filter), self?.instanceId)) continue
                if (!canTakeCoresFrom(state, pid, s, owner, srcColors, srcType, action.pierce)) continue
                // 指定し直しは召喚したカードの効果なので、その色の重装甲持ちは指定できない（Q7579）
                if (
                    summonedForDesignation &&
                    boardResistanceAgainst(state, pid, s, {
                        op: "coreRemove",
                        scope: "area",
                        actorPid: ctx.opp,
                        sourceType: "spirit",
                        sourceColors: getCard(summonedForDesignation.cardId).colors,
                        sourceInstanceId: summonedForDesignation.instanceId,
                        sourceCardId: summonedForDesignation.cardId,
                    })
                ) {
                    continue
                }
                list.push({ pid, inst: s })
            }
        }
    }
    for (const pid of pids) {
        if (takesNexusCandidates(from, filter) && !hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst)) {
            for (const n of state.players[pid].field.nexuses) {
                if (n.cores <= 0) continue
                if (!matchesTarget(state, pid, n, nexusFilterFor(from, filter), self?.instanceId)) continue
                if (!canTakeCoresFrom(state, pid, n, owner, srcColors, srcType, action.pierce)) continue
                list.push({ pid, inst: n })
            }
        }
    }
    if (list.length === 0) {
        log(state, `${sourceName}のコア除去：対象がいなかった。`)
        return
    }
    // BS47-033（F47-4）：「相手のスピリットすべて」は陣営を指定し直せる（Q7581）、
    // 「スピリットすべて」（side:"any"）は変更できず召喚だけできる（Q7582。side:"both" は分解前に提示する）
    if (!(action.coreRedirect !== undefined && "offered" in action.coreRedirect) && action.side !== "own" && takesSpirits(from)) {
        const designatedIds = list.filter((t) => t.pid === ctx.opp).map((t) => t.inst.instanceId)
        if (askCoreRemoveRedirect(ctx, action, action.side === "any" ? "allBoth" : "allSide", designatedIds, list.map((t) => t.inst.instanceId))) return
    }
    // 付け替えの確認。決まった後の再入（ソウルコアの質問など）は picked.ids をそのまま使う。
    // 指定し直しで召喚した後は、同じ指定で場の付け替え・【影武者】を重ねない
    const decided =
        action.picked !== undefined &&
        action.picked.settled !== true &&
        action.picked.ids.every((id) => action.picked!.passed.includes(id) || action.picked!.failed.includes(id))
    const settledList =
        action.picked?.redirectedTo !== undefined && decided
            ? list.filter((t) => action.picked!.passed.includes(t.inst.instanceId))
            : action.coreRedirect !== undefined && "offered" in action.coreRedirect && !decided
              ? action.picked?.settled === true
                  ? list.filter((t) => action.picked!.ids.includes(t.inst.instanceId))
                  : list
              : decided
                ? list.filter((t) => action.picked!.passed.includes(t.inst.instanceId))
                : settleList(ctx, action, list.map((t) => ({ ...t, instanceId: t.inst.instanceId })), attemptOf(ctx, "coreRemove", "area", action.pierce !== undefined ? { pierce: action.pierce } : undefined))
    if (settledList === null) return
    if (!decided) {
        const ids = settledList.map((t) => t.inst.instanceId)
        action = { ...action, picked: { ids, passed: ids, failed: [], ...(action.picked?.redirectedTo !== undefined ? { redirectedTo: action.picked.redirectedTo } : {}) } }
    }
    // 1体も動かす前に全員ぶん聞き終える（中断後の再入で二重に取り除かないため）。coreFloorByPay の確認を先にする
    for (const { pid, inst } of settledList) {
        const amount = amountFor(inst, count, action.leaveAtLeast, self)
        if (amount > 0 && floorPayFor(ctx, action, pid, inst, amount) === "asked") return
    }
    for (const { pid, inst } of settledList) {
        const amount = amountFor(inst, count, action.leaveAtLeast, self)
        if (amount > 0 && floorPayFor(ctx, action, pid, inst, amount) !== true && vanishPayFor(ctx, action, pid, inst, amount) === "asked") return
    }
    for (const { pid, inst } of settledList) {
        if (amountFor(inst, count, action.leaveAtLeast, self) > 0 && soulFor(ctx, action, pid, inst, to, amountFor(inst, count, action.leaveAtLeast, self)) === "asked") return
    }
    for (const { pid, inst } of settledList) {
        const amount = amountFor(inst, count, action.leaveAtLeast, self)
        if (amount <= 0) continue
        const floorPay = floorPayFor(ctx, action, pid, inst, amount) === true
        const vanishPay = floorPay ? undefined : vanishPayFor(ctx, action, pid, inst, amount)
        if (vanishPay === "asked") return
        applyToIndividual(ctx, pid, inst, amount, to, "area", soulFor(ctx, action, pid, inst, to, amount) === true, floorPay, vanishPay, inst.instanceId === action.picked?.redirectedTo, action.recordMovedTargets === true, action.soulCore, action.pierce)
    }
}

// ============ target: "one" ============

const resolveOneTarget = (ctx: ActionCtx, action: RemoveCoresAction): void => {
    const { state, owner, self, sourceName, srcColors, srcType } = ctx
    const reentry = redirectReentryId(action)
    const targetInstanceId = reentry ?? ctx.targetInstanceId ?? action.soulChoiceTarget ?? action.floorPayTarget ?? action.vanishPayTarget
    // 体数をカウンタで決める（「破棄した枚数と同じ数の相手のスピリットから1個ずつ」）。最初に一度だけ数えて固定する
    if (action.targetsCounter !== undefined) {
        const { targetsCounter, ...rest } = action
        const n = countedAmount(state, owner, ctx.opp, self, 1, targetsCounter, srcType)
        if (n <= 0) {
            log(state, `${sourceName}のコア除去：対象の数が0のため発動しなかった。`)
            return
        }
        ctx.resolve({ ...rest, targets: n })
        return
    }
    const to = action.to ?? "reserve"
    const from = action.from
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}のコア除去：対象がいなかった。`)
        return
    }
    const count = resolvedCount(ctx, action)
    if (count === 0) {
        log(state, `${sourceName}のコア除去：カウントが0のため発動しなかった。`)
        return
    }
    const pids = pidsFor(action.side ?? "opponent", owner, ctx.opp)
    const wantsNexus = takesNexusCandidates(from, filter)
    const excludeIds = action.excludeIds ?? []

    const candidatesFor = (): { pid: PlayerId; inst: CardInstance }[] => {
        const list: { pid: PlayerId; inst: CardInstance }[] = []
        for (const pid of pids) {
            for (const s of spiritsIn(state.players[pid], from, filter)) {
                if (excludeIds.includes(s.instanceId)) continue
                if (action.soulCore !== undefined && "exclude" in action.soulCore && normalCoresOn(state.players[pid], s) <= 0) continue // [ソウルコア]だけの個体は取るものが無い
                if (action.leaveAtLeast !== undefined && s.cores <= action.leaveAtLeast) continue
                if (!matchesTarget(state, pid, s, battlerFilterForCores(from, filter), self?.instanceId)) continue
                if (!canTakeCoresFrom(state, pid, s, owner, srcColors, srcType, action.pierce)) continue
                list.push({ pid, inst: s })
            }
            if (wantsNexus && !hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst)) {
                for (const n of state.players[pid].field.nexuses) {
                    if (excludeIds.includes(n.instanceId)) continue
                    if (!matchesTarget(state, pid, n, nexusFilterFor(from, filter), self?.instanceId)) continue
                    if (!canTakeCoresFrom(state, pid, n, owner, srcColors, srcType, action.pierce)) continue
                    list.push({ pid, inst: n })
                }
            }
            if (from.includes("grandwalker")) {
                const gwTo = to === "void" ? "void" : to === "reserve" ? "ownerReserve" : "ownTrash"
                for (const gw of state.players[pid].field.grandwalkers) {
                    if (excludeIds.includes(gw.instanceId)) continue
                    if (grandwalkerTakeableCores(state, pid, gw, gwTo, owner, state.currentEffectSource) <= (action.leaveAtLeast ?? 0)) continue
                    list.push({ pid, inst: gw })
                }
            }
        }
        return list
    }

    // 払う確認で中断したら true。resume は「この1体の続きから」解決し直すアクション。
    // bypassRedirect＝BS47-033 の指定し直し後の対象（場の付け替え・【影武者】は重ねず、元の効果への耐性だけ見る）
    const applyOne = (pid: PlayerId, inst0: CardInstance, resume: typeof action = action, bypassRedirect = false): boolean => {
        // 対象が選ばれた後に数える（対象の陣営で Q765 の判定が変わる。選択前に数えた count は使わない）
        const countFor = resolvedCount(ctx, action, pid)
        let inst = inst0
        // 創界神ネクサスは通常のネクサス効果・耐性を通さず takeCoresFromGrandwalker に委譲する（BS45-X02）
        if (getCard(inst.cardId).nexusKind === "grandwalker") {
            const amount = amountFor(inst, countFor, action.leaveAtLeast, self)
            if (amount <= 0) {
                log(state, `${sourceName}のコア除去：${getCard(inst.cardId).name}のコアは取り除けなかった。`)
                return false
            }
            const gwTo = to === "void" ? "void" : to === "reserve" ? "ownerReserve" : "ownTrash"
            recordMoved(state, [inst.cardId])
            recordLeftCost(state, inst.cardId, instBaseCost(inst))
            const taken = takeCoresFromGrandwalker(state, pid, inst, amount, gwTo, owner, null, sourceName)
            recordCores(state, taken)
            return false
        }
        if (pid !== owner || bypassRedirect) {
            const attempt = attemptOf(ctx, "coreRemove", "targeted", action.pierce !== undefined ? { pierce: action.pierce } : undefined)
            if (!bypassRedirect) {
                // 付け替えの確認で中断しても残りの体数・除外が失われないよう、再開用の resume を渡す
                const to = settleOne(ctx, resume, inst, candidatesFor().filter((c) => c.pid === pid).map((c) => c.inst.instanceId), attempt)
                // null は確認で中断したか、付け替え先が条件・耐性で受けられなかったか。前者は選択待ちが立っている
                if (to === null) return state.pendingChoice !== null
                inst = to
            }
            if (askPayToNegateIfNeeded(state, pid, inst, attempt, continueWith(ctx, resume), self, sourceName)) return true
            const resisted = resistanceAgainst(state, pid, inst, attempt)
            if (resisted) {
                log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
                return false
            }
        }
        const amount = amountFor(inst, countFor, action.leaveAtLeast, self)
        if (amount <= 0) {
            log(state, `${sourceName}のコア除去：${getCard(inst.cardId).name}のコアは取り除けなかった。`)
            return false
        }
        // 「そのスピリットのコスト」を後ろで読むため、コアを取り除いた個体を書く（カード自体は動かない）
        recordMoved(state, [inst.cardId])
        recordLeftCost(state, inst.cardId, instBaseCost(inst))
        const floorPay = floorPayFor(ctx, resume, pid, inst, amount)
        if (floorPay === "asked") return true
        const vanishPay = floorPay === true ? undefined : vanishPayFor(ctx, resume, pid, inst, amount)
        if (vanishPay === "asked") return true
        const soul = soulFor(ctx, resume, pid, inst, to, amount)
        if (soul === "asked") return true
        const taken = applyToIndividual(ctx, pid, inst, amount, to, "targeted", soul, floorPay === true, vanishPay, inst.instanceId === action.picked?.redirectedTo, action.recordMovedTargets === true, action.soulCore, action.pierce)
        recordCores(state, taken)
        return false
    }

    const picks = action.targets ?? 1

    // BS47-033（F47-4）：指定が確定した対象の列を適用する。designated＝提示を断った元の指定
    // （場の付け替え・【影武者】は各体で通常どおり聞く）、redesignated＝指定し直した対象（付け替えを重ねない）
    const findAny = (id: string): { pid: PlayerId; inst: CardInstance } | undefined => {
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            const inst =
                battlers(state.players[pid]).find((sp) => sp.instanceId === id) ??
                state.players[pid].field.nexuses.find((n) => n.instanceId === id) ??
                state.players[pid].field.grandwalkers.find((g) => g.instanceId === id)
            if (inst) return { pid, inst }
        }
        return undefined
    }
    const processQueue = (ids: string[], current?: { pid: PlayerId; inst: CardInstance }): void => {
        let rest = ids
        let cur = current
        for (;;) {
            if (!cur) {
                if (rest.length === 0) return
                cur = findAny(rest[0]!)
                rest = rest.slice(1)
                if (!cur) continue
            }
            const resume = {
                ...action,
                coreRedirect: {
                    offered: true as const,
                    mode: action.coreRedirect !== undefined && "mode" in action.coreRedirect ? action.coreRedirect.mode : ("designated" as const),
                    queue: rest,
                },
                targets: 1,
            } as RemoveCoresAction // 内部再開用（repeatByGrandwalkerPay 枝はこの経路に来ない。データ側の併用禁止は型と validate-cards）
            if (applyOne(cur.pid, cur.inst, resume, action.coreRedirect !== undefined && "mode" in action.coreRedirect && action.coreRedirect.mode === "redesignated")) return
            cur = undefined
        }
    }
    if (action.coreRedirect !== undefined && "queue" in action.coreRedirect) {
        // 【影武者】／【煌空蝉】で付け替えた再入は付け替え先だけを適用する（条件に合わなければ空振り。Q956）
        if (action.picked?.redirectedTo !== undefined) {
            const found = findAny(action.picked.redirectedTo)
            if (found && candidatesFor().some((c) => c.inst.instanceId === found.inst.instanceId)) {
                processQueue([], found)
            } else if (found) {
                log(state, `${sourceName}：${getCard(found.inst.cardId).name}は対象条件を満たさなかった。`)
            }
            return
        }
        // 中断からの再入（付け替え・円卓・ソウルコア等の答え）は targetInstanceId がいまの1体、queue は残り。
        // 提示の答えからの再入は targetInstanceId が無く、queue が全対象
        const current = targetInstanceId !== undefined ? findAny(targetInstanceId) : undefined
        processQueue(action.coreRedirect.queue, current)
        return
    }
    const holderHasRedirectCard =
        state.interactiveTargets &&
        !(action.coreRedirect !== undefined && "offered" in action.coreRedirect) &&
        state.players[ctx.opp].hand.some((cardId) => coreRemoveRedirectEffectOf(cardId) !== undefined)
    // 指定を全部集めてから提示する（複数体指定でも召喚1回で全部指定し直せる。Q7577）
    const offerOrProcess = (designatedIds: string[]): void => {
        const { coreRedirect: _collecting, ...restAction } = action
        if (askCoreRemoveRedirect(ctx, restAction, "one", designatedIds, candidatesFor().map((c) => c.inst.instanceId))) return
        processQueue(designatedIds)
    }

    if (targetInstanceId !== undefined && holderHasRedirectCard) {
        const designatedIds = [...(action.coreRedirect !== undefined && "designated" in action.coreRedirect ? action.coreRedirect.designated : []), targetInstanceId]
        if (designatedIds.length < picks) {
            const rest = candidatesFor().filter((c) => !designatedIds.includes(c.inst.instanceId))
            if (rest.length > 0) {
                const chooserPid = pids.length === 1 && action.chooser === "owner" ? pids[0]! : owner
                requestChoice(
                    state,
                    owner,
                    `${sourceName}のコア除去：対象を選んでください（あと${String(picks - designatedIds.length)}体）`,
                    rest.map((c) => c.inst.instanceId),
                    false,
                    continueWith(ctx, { ...action, coreRedirect: { designated: designatedIds } }),
                    self,
                    "target",
                    undefined,
                    chooserPid !== owner ? chooserPid : undefined,
                )
                return
            }
        }
        offerOrProcess(designatedIds)
        return
    }

    if (targetInstanceId !== undefined) {
        const found = candidatesFor().find((c) => c.inst.instanceId === targetInstanceId)
        if (!found) {
            log(state, `${sourceName}のコア除去：指定された対象は条件を満たさなかった。`)
            return
        }
        if (applyOne(found.pid, found.inst)) return
        if (picks > 1) {
            const { soulChoiceTarget: _answered, floorPayTarget: _answeredFloor, vanishPayTarget: _answeredVanish, ...withoutAnsweredTarget } = action
            ctx.resolve(continueWith(ctx, { ...withoutAnsweredTarget, targets: picks - 1, excludeIds: [...excludeIds, found.inst.instanceId] } as RemoveCoresAction))
        }
        return
    }

    const open = candidatesFor()
    if (open.length === 0) {
        log(state, `${sourceName}のコア除去：対象がいなかった。`)
        return
    }
    if (holderHasRedirectCard && open.length <= picks) {
        offerOrProcess(open.map((c) => c.inst.instanceId))
        return
    }
    // 「相手は」（chooser owner）はコアを失う側が選ぶ
    const chooserPid = pids.length === 1 && action.chooser === "owner" ? pids[0]! : owner
    if (state.interactiveTargets && open.length > picks) {
        requestChoice(
            state,
            owner,
            `${sourceName}のコア除去：対象を選んでください${picks > 1 ? `（あと${String(picks)}体）` : ""}`,
            open.map((c) => c.inst.instanceId),
            false,
            continueWith(ctx, action),
            self,
            "target",
            undefined,
            chooserPid !== owner ? chooserPid : undefined,
        )
        return
    }
    // 自動選択：使用者が選ぶなら実効BP上位から（既存coreRemove/coreRemoveMultiと同じ）、失う側が選ぶなら損の小さいBP下位から
    const favorHigh = chooserPid === owner
    // どちらの陣営からでも選べる（side any）ときの自動選択は、使用者の得になる相手側を優先する
    const oppOnly = open.filter((c) => c.pid !== owner)
    const remainingPool = favorHigh && action.side === "any" && oppOnly.length > 0 ? oppOnly : [...open]
    const n = Math.min(picks, remainingPool.length)
    const processed: string[] = []
    for (let i = 0; i < n; i++) {
        const best = remainingPool.reduce((b, c) => {
            const d = effectiveBp(state, c.pid, c.inst) - effectiveBp(state, b.pid, b.inst)
            return (favorHigh ? d > 0 : d < 0) ? c : b
        })
        remainingPool.splice(remainingPool.indexOf(best), 1)
        // 聞いて中断したら、この1体の続きと残りの体数は再開側（targetInstanceId の経路）が引き継ぐ。
        // 先に処理した個体は excludeIds で持ち越して選び直さない
        processed.push(best.inst.instanceId)
        const resume = { ...action, targets: picks - i, excludeIds: [...excludeIds, ...processed.slice(0, -1)] } as RemoveCoresAction
        if (applyOne(best.pid, best.inst, resume)) return
    }
}

// ============ target: "spread"（and downTo の委譲先） ============

interface RemoveSource {
    pid: PlayerId
    kind: Zone
    inst?: CardInstance
}

function sourceIdOf(s: RemoveSource): string {
    return s.inst ? s.inst.instanceId : coreZoneChoiceId(s.kind as "reserve" | "trash", s.pid)
}

function sourceCoresOf(state: GameState, s: RemoveSource): number {
    if (s.kind === "reserve") return state.players[s.pid].reserve
    if (s.kind === "trash") return state.players[s.pid].trashCores
    return s.inst!.cores
}

const ZONE_ORDER: Zone[] = ["spirit", "nexus", "reserve", "trash"]

// 非対話の自動選択：選ぶ人の得になる方（2026-09-26ユーザー確認。CORE_UNIFY_REMOVE.md §2-1/§3）。
// hurting=true は選ぶ人が相手のコアを奪う＝スピリットのコア最少優先→ネクサス→リザーブ→トラッシュ、
// false は選ぶ人が自分のコアを失う＝損の小さい逆順でスピリットはコア最多（お互いの自分の分・「相手は」）
function pickAutoSource(state: GameState, candidates: RemoveSource[], hurting: boolean): RemoveSource {
    const order = hurting ? ZONE_ORDER : [...ZONE_ORDER].reverse()
    for (const kind of order) {
        const inKind = candidates.filter((c) => c.kind === kind)
        if (inKind.length === 0) continue
        if (kind !== "spirit") return inKind[0]!
        // 奪う側が選ぶときは、破壊待機中のスピリットから取っても相手の損にならないので、ほかに候補があれば選ばない（失う側が選ぶときは避けない。対話では選べる）
        const live = inKind.filter((c) => !(c.inst && isTrashWaiting(c.inst)))
        const pool = hurting && live.length > 0 ? live : inKind
        return pool.reduce((best, c) =>
            hurting
                ? (sourceCoresOf(state, c) < sourceCoresOf(state, best) ? c : best)
                : (sourceCoresOf(state, c) > sourceCoresOf(state, best) ? c : best),
        )
    }
    return candidates[0]!
}

// スピリット1体からあと何個取れるか（床だけを見る）。床＝coreFloorByCost 等の coreFloorFor、
// coresProtected の leaveAtLeast、この効果自身の leaveAtLeast のうち最も高いもの。
// 全止めの保護（leaveAtLeast の無い coresProtected）はここでは数えない（候補に残して取り除く時点で止める）
type TaxSource = { colors: Color[]; type: CardType }

function spreadSpiritRemovable(ctx: ActionCtx, pid: PlayerId, s: CardInstance, leaveAtLeast: number | undefined, to: Dest, taxSource?: TaxSource, pierce?: Pierce): number {
    const { state, owner, opp, srcType } = ctx
    const effActor = taxSource ? opp : owner
    const effType = taxSource ? taxSource.type : srcType
    const attempt: CoreRemovalAttempt = {
        ownerPid: pid,
        target: s,
        amount: s.cores,
        cause: "effect",
        actorPid: effActor,
        sourceType: effType,
        ...(to === "reserve" ? { toReserve: true as const } : {}),
        ...(pierce !== undefined ? { pierce } : {}),
    }
    const floorLimit = pierces(pierce, null)
        ? (leaveAtLeast ?? 0)
        : Math.max(coreFloorFor(state, s, pid, effActor, pierce), coreProtectionLeaveFloor(state, attempt), leaveAtLeast ?? 0)
    const removable = s.cores - floorLimit
    return Math.min(removable, removableCoresAt(state, pid, { kind: "instance", inst: s }, to))
}

function spreadSourceRemovable(ctx: ActionCtx, c: RemoveSource, leaveAtLeast: number | undefined, to: Dest, taxSource?: TaxSource, pierce?: Pierce): number {
    if (c.kind === "reserve" || c.kind === "trash") return removableCoresAt(ctx.state, c.pid, { kind: c.kind }, to)
    if (c.kind === "nexus") return removableCoresAt(ctx.state, c.pid, { kind: "instance", inst: c.inst! }, to)
    return Math.max(spreadSpiritRemovable(ctx, c.pid, c.inst!, leaveAtLeast, to, taxSource, pierce), 0)
}

function soulForRemoveSource(ctx: ActionCtx, resume: RemoveCoresAction, s: RemoveSource, to: Dest, amount: number): boolean | "asked" {
    if (s.kind === "reserve" || s.kind === "trash") {
        return soulForSource(ctx, resume, s.pid, { kind: s.kind, choiceId: sourceIdOf(s) }, to, amount)
    }
    return soulFor(ctx, resume, s.pid, s.inst!, to, amount)
}

// 対話の再入で選ばれた取り元が「床・空で取り尽くしている」か。取り尽くした取り元からは
// 何を選んでも0個しか取れないので、回数を消費せず除外して続ける（#857）。全止めの保護で
// 止められた場合は取り尽くしていないので、従来どおり選んだ分を消費する
function sourceExhausted(ctx: ActionCtx, c: RemoveSource, leaveAtLeast: number | undefined, to: Dest, taxSource?: TaxSource, pierce?: Pierce): boolean {
    return spreadSourceRemovable(ctx, c, leaveAtLeast, to, taxSource, pierce) < 1
}

function spreadCandidatesFor(
    ctx: ActionCtx,
    pids: PlayerId[],
    from: Zone[],
    filter: ResolvedTargetFilter,
    leaveAtLeast: number | undefined,
    to: Dest,
    taxSource?: TaxSource,
    pierce?: Pierce,
): RemoveSource[] {
    const { state, owner, opp, self, srcColors, srcType } = ctx
    const effActor = taxSource ? opp : owner
    const effColors = taxSource ? taxSource.colors : srcColors
    const effType = taxSource ? taxSource.type : srcType
    const out: RemoveSource[] = []
    for (const pid of pids) {
        const player = state.players[pid]
        // 候補は from に書いた順に並ぶ（先頭が既定の選択になるので、リザーブから先に取りたいカードは reserve を先頭に書く）
        for (const zone of from) {
            if (zone === "spirit" || zone === "field") {
                for (const s of spiritsIn(player, [zone], filter)) {
                    if (!matchesTarget(state, pid, s, battlerFilterForCores(from, filter), self?.instanceId)) continue
                    if (!canTakeCoresFrom(state, pid, s, effActor, effColors, effType, pierce)) continue
                    // 床（「N個より少なくならない」）で取り尽くした体は候補にしない（#857）。
                    // 全止めの保護（「コアを取り除くことができない」）は対象に取ることを防がないので
                    // 候補に残し、取り除く時点で止める（coreGate.ts 冒頭の決定。ツバメ BS22-021）
                    if (spreadSpiritRemovable(ctx, pid, s, leaveAtLeast, to, taxSource, pierce) < 1) continue
                    out.push({ pid, kind: "spirit", inst: s })
                }
            }
            if (zone === "nexus" || (zone === "field" && nexusIsRemoveCoresCandidate(filter))) {
                for (const n of player.field.nexuses) {
                    if (removableCoresAt(state, pid, { kind: "instance", inst: n }, to) <= 0) continue
                    if (!matchesTarget(state, pid, n, nexusFilterFor(from, filter), self?.instanceId)) continue
                    if (!canTakeCoresFrom(state, pid, n, owner, srcColors, srcType, pierce)) continue
                    const allowed = coreRemovalAllowed(state, {
                        ownerPid: pid,
                        target: n,
                        amount: n.cores,
                        cause: "effect",
                        actorPid: owner,
                        sourceType: srcType,
                        ...(to === "reserve" ? { toReserve: true as const } : {}),
                        ...(to === "void" || to === "life" ? { soulMode: "normalOnly" as const } : {}),
                        ...(pierce !== undefined ? { pierce } : {}),
                    })
                    if (allowed < 1) continue
                    out.push({ pid, kind: "nexus", inst: n })
                }
            } else if (zone === "reserve" && removableCoresAt(state, pid, { kind: "reserve" }, to) > 0) out.push({ pid, kind: "reserve" })
            else if (zone === "trash" && removableCoresAt(state, pid, { kind: "trash" }, to) > 0) out.push({ pid, kind: "trash" })
        }
    }
    return out
}

// 選ばれた1つから1個だけ移す。実際に取れた数（0/1）を返す
function takeOneFromSource(ctx: ActionCtx, s: RemoveSource, to: Dest, includeSoul = false, floorPayAnswer: boolean | undefined = undefined, vanishPayAnswer: VanishPayAnswer | undefined = undefined, byKagemushaEffect?: boolean, soulCore?: SoulCoreHandling, taxSource?: TaxSource, pierce?: Pierce): number {
    const { state } = ctx
    const player = state.players[s.pid]
    if (s.kind === "reserve" || s.kind === "trash") {
        return takeFromZone(ctx, s.pid, s.kind, 1, to, includeSoul, soulCore)
    }
    if (s.kind === "nexus") {
        const nx = player.field.nexuses.find((n) => n.instanceId === s.inst!.instanceId)
        if (!nx) return 0
        return takeFromNexus(ctx, s.pid, nx, 1, to, includeSoul, soulCore)
    }
    const sp = findBattler(player, s.inst!.instanceId)
    if (!sp) return 0
    const before = sp.cores
    const taken = takeOneFromSpirit(ctx, s.pid, sp, to, includeSoul, floorPayAnswer, vanishPayAnswer, byKagemushaEffect, soulCore, taxSource, pierce)
    noteEmptied(ctx, s.pid, sp, before)
    return taken
}

function takeOneFromSpirit(ctx: ActionCtx, pid: PlayerId, sp: CardInstance, to: Dest, includeSoul: boolean, floorPayAnswer: boolean | undefined = undefined, vanishPayAnswer: VanishPayAnswer | undefined = undefined, byKagemushaEffect?: boolean, soulCore?: SoulCoreHandling, taxSource?: TaxSource, pierce?: Pierce): number {
    const { state } = ctx
    // spread は範囲の効果（候補・付け替えも area で判定している）
    // taxSource（Q5826）：効果税の支払いは税の発生源（相手側）の効果として耐性・保護を見る
    const base = coreCauseOf(ctx, "area", pierce !== undefined ? { pierce } : undefined)
    const cause: CoreRemovalCause = taxSource && base.kind === "effect"
        ? { ...base, actorPid: ctx.opp, sourceColors: taxSource.colors, sourceType: taxSource.type, sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined }
        : base
    if (to === "void") return removeCoresToVoid(state, pid, sp, 1, cause, floorPayAnswer, vanishPayAnswer, byKagemushaEffect)
    if (to === "trash") return removeCoresToTrash(state, pid, sp, 1, cause, includeSoul, floorPayAnswer, vanishPayAnswer, byKagemushaEffect, onSoulCoreTrashedOf(ctx), soulCore)
    if (to === "life") {
        const taken = removeCores(state, pid, sp, 1, cause, undefined, true, floorPayAnswer, vanishPayAnswer, byKagemushaEffect)
        if (taken > 0) {
            const moved = Math.min(taken, state.players[pid].reserve)
            state.players[pid].reserve -= moved
            state.players[pid].life += moved
        }
        return taken
    }
    return removeCores(state, pid, sp, 1, cause, includeSoul, undefined, floorPayAnswer, vanishPayAnswer, byKagemushaEffect, onSoulCoreTrashedOf(ctx), soulCore)
}


// C-19（BSC33-X04・Q12305〜Q12307）：repeatByGrandwalkerPay の支払い元候補と払える個数
function repeatPaySources(ctx: ActionCtx, action: RemoveCoresAction): { inst: CardInstance; takeable: number }[] {
    const repeat = action.repeatByGrandwalkerPay
    if (repeat === undefined) return []
    return matchingGrandwalkers(ctx.state, ctx.owner, repeat.pick).map(({ pid, inst }) => ({
        inst,
        takeable: grandwalkerTakeableCores(ctx.state, pid, inst, repeat.to, ctx.owner, ctx.state.currentEffectSource),
    }))
}

// 配分宣言（declared spread 第3段）の直前に、支払い元の配分計画だけを集めてから支払いを適用する。
// 除去の適用はこの直後に同じ解決の中で続くので、支払いと除去は誘発を挟まず同時になる（Q12305）
function prepareRepeatPayment(ctx: ActionCtx, action: RemoveCoresAction): RemoveCoresAction | "asked" {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const repeat = action.repeatByGrandwalkerPay
    if (repeat === undefined || action.repeatPayApplied === true) return action
    const paid = action.repeatPaid ?? 0
    if (paid <= 0) return { ...action, repeatPayApplied: true }
    const plan: Record<string, number> = { ...(action.repeatPayPlan ?? {}) }
    // 対話で支払い元を選んだ再入（repeatPayRemaining があるときだけ、選ばれた創界神を1個分として数える）
    if (action.repeatPayRemaining !== undefined && targetInstanceId !== undefined) {
        const src = repeatPaySources(ctx, action).find((s) => s.inst.instanceId === targetInstanceId)
        if (src !== undefined && (plan[targetInstanceId] ?? 0) < src.takeable) {
            plan[targetInstanceId] = (plan[targetInstanceId] ?? 0) + 1
        }
    }
    let remaining = paid - Object.values(plan).reduce((n, v) => n + v, 0)
    while (remaining > 0) {
        const candidates = repeatPaySources(ctx, action).filter((s) => s.takeable - (plan[s.inst.instanceId] ?? 0) > 0)
        if (candidates.length === 0) break // 宣言後に払えなくなった分は払わず、除去の配分はそのまま解決する（読み。PR質問）
        if (state.interactiveTargets && candidates.length > 1) {
            requestChoice(
                state,
                owner,
                `${sourceName}：ボイドに置くコアの支払い元の創界神ネクサスを選んでください（あと${remaining}個）`,
                candidates.map((s) => s.inst.instanceId),
                false,
                continueWith(ctx, { ...action, repeatPayPlan: plan, repeatPayRemaining: remaining }),
                self,
                "target",
            )
            return "asked"
        }
        const picked = candidates[0]!
        const take = Math.min(remaining, picked.takeable - (plan[picked.inst.instanceId] ?? 0))
        plan[picked.inst.instanceId] = (plan[picked.inst.instanceId] ?? 0) + take
        remaining -= take
    }
    let moved = 0
    for (const [instanceId, n] of Object.entries(plan)) {
        if (n <= 0) continue
        const gw = state.players[owner].field.grandwalkers.find((g) => g.instanceId === instanceId)
        if (gw !== undefined) moved += takeCoresFromGrandwalker(state, owner, gw, n, repeat.to, owner, null, sourceName)
    }
    recordGrandwalkerCores(state, moved)
    const { repeatPayRemaining: _r, ...rest } = action
    return { ...rest, repeatPayPlan: plan, repeatPayApplied: true }
}

// target:"spread" と downTo（1個ずつ委譲された結果）の共通解決。pids/from/to/filter/leaveAtLeast/chooserは
// すべて action から都度導出するので、requestChoiceの再入（spreadRemaining/excludeIds）はaction一つで完結する。
const resolveSpread = (ctx: ActionCtx, action: RemoveCoresAction): void => {
    const { state, owner, opp, self, sourceName, targetInstanceId, chosenOption } = ctx
    const to = action.to ?? "reserve"
    const from = action.from
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}のコア除去：対象がいなかった。`)
        return
    }
    const pids = pidsFor(action.side ?? "opponent", owner, opp)
    const drainPid = pids.length === 1 ? pids[0]! : undefined
    const chooserPid = drainPid !== undefined && action.chooser === "owner" ? drainPid : owner
    // 自分のコアを失う側が選ぶか（損を小さく）、相手のコアを奪う側が選ぶか（痛手を大きく）
    const hurting = drainPid === undefined ? chooserPid === owner : chooserPid !== drainPid

    const count = resolvedCount(ctx, action, drainPid)
    if (count === 0) {
        log(state, `${sourceName}のコア除去：カウントが0のため発動しなかった。`)
        return
    }
    // C-19（BSC33-X04）：支払い個数を先に宣言する（Q12305。対象の配分指定と同時に行う宣言）。
    // 上限0（払える創界神コアが無い）なら聞かずに0。非対話は、追加で取り除ける分がある範囲だけ自動で払う（読み。PR質問）
    if (action.repeatByGrandwalkerPay !== undefined && action.repeatPaid === undefined) {
        const repeat = action.repeatByGrandwalkerPay
        const payable = repeatPaySources(ctx, action).reduce((n, s) => n + s.takeable, 0)
        const cap = Math.min(repeat.max, payable)
        const declared = chosenOption !== undefined && /^\d+個$/.test(chosenOption) ? Number(chosenOption.slice(0, -1)) : undefined
        if (declared !== undefined) {
            action = { ...action, repeatPaid: Math.max(0, Math.min(cap, declared)) }
        } else if (cap <= 0 || spreadCandidatesFor(ctx, pids, from, filter, action.leaveAtLeast, to, action.taxSource).length === 0) {
            // 払えない／取り除く対象がいないときは宣言を聞かない（対象なし時の読み。PR質問）
            action = { ...action, repeatPaid: 0 }
        } else if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：創界神ネクサスのコアを何個ボイドに置きますか（置いた1個につき、この効果を1回追加で発揮します）`,
                [],
                false,
                continueWith(ctx, action),
                self,
                "option",
                Array.from({ length: cap + 1 }, (_, i) => `${i}個`),
            )
            return
        } else {
            const base = count as number
            const removableTotal = spreadCandidatesFor(ctx, pids, from, filter, action.leaveAtLeast, to, action.taxSource)
                .reduce((n, c) => n + spreadSourceRemovable(ctx, c, action.leaveAtLeast, to, action.taxSource, action.pierce), 0)
            const useful = base > 0 ? Math.max(0, Math.ceil((removableTotal - base) / base)) : 0
            action = { ...action, repeatPaid: Math.min(cap, useful) }
        }
        if ((action.repeatPaid ?? 0) > 0) log(state, `${sourceName}：創界神ネクサスのコア${action.repeatPaid}個をボイドに置くことを宣言し、この効果を${action.repeatPaid}回追加で発揮する。`)
    }
    // 発揮が1＋支払い個数の回数になるので、【強化】の+1（count に含まれている）も発揮のたびに乗る（Q12305・Q12307「複数発揮する」）
    const totalWanted = count === "all" ? Number.POSITIVE_INFINITY : (count as number) * (1 + (action.repeatPaid ?? 0))

    // BS47-033（F47-4）：手札に指定し直しのカードがあり剣獣が候補に入る spread は、配分を宣言してから提示する
    const medeiaSpread =
        state.interactiveTargets &&
        action.side !== "own" &&
        takesSpirits(from) &&
        !(action.coreRedirect !== undefined && "offered" in action.coreRedirect) &&
        coreRemoveRedirectHandCandidates(
            state,
            opp,
            spreadCandidatesFor(ctx, pids, from, filter, action.leaveAtLeast, to, action.taxSource, action.pierce)
                .filter((c) => c.pid === opp && c.inst !== undefined)
                .map((c) => c.inst!.instanceId),
        ).length > 0
    if (action.declareBeforeRedirect === true || medeiaSpread || action.repeatByGrandwalkerPay !== undefined) {
        const removableOf = (c: RemoveSource): number => spreadSourceRemovable(ctx, c, action.leaveAtLeast, to, action.taxSource, action.pierce)
        resolveDeclaredSpread(ctx, action, {
            pids,
            drainPid,
            chooserPid,
            hurting,
            from,
            to,
            filter,
            totalWanted,
            spreadCandidates: () => spreadCandidatesFor(ctx, pids, from, filter, action.leaveAtLeast, to, action.taxSource, action.pierce),
            removableOf,
            sourceIdOf,
            pickAutoSource: (cands, h) => pickAutoSource(state, cands, h),
            continueWith: (a) => continueWith(ctx, a),
            takeFromZone: (pid, kind, amount, d, includeSoul) => takeFromZone(ctx, pid, kind, amount, d, includeSoul, action.soulCore),
            applyToIndividual: (pid, inst, amount, d, includeSoul, floorPay, vanishPay) => applyToIndividual(ctx, pid, inst, amount, d, "area", includeSoul, floorPay, vanishPay, undefined, action.recordMovedTargets === true, action.soulCore, action.pierce),
            floorPayFor: (resume, pid, inst, amount) => floorPayFor(ctx, resume, pid, inst, amount),
            vanishPayFor: (resume, pid, inst, amount) => vanishPayFor(ctx, resume, pid, inst, amount),
            soulFor: (resume, pid, inst, d, amount) => soulFor(ctx, resume, pid, inst, d, amount),
            soulForZone: (resume, pid, kind, choiceId, d, amount) => soulForSource(ctx, resume, pid, { kind, choiceId }, d, amount),
            takesNexus: takesNexusCandidates(from, filter),
            beforeApply: (a) => prepareRepeatPayment(ctx, a),
        })
        return
    }

    // 付け替えの確認（スピリット・ネクサスの候補が対象）。決まった後は picked.ids の外の候補を除く。
    // リザーブ・トラッシュは場のカードではないので付け替えの対象にしない
    const fieldIds = (): string[] =>
        spreadCandidatesFor(ctx, pids, from, filter, action.leaveAtLeast, to, action.taxSource, action.pierce).flatMap((c) => (c.inst ? [c.inst.instanceId] : []))
    if (action.picked === undefined || action.picked.settled === true) {
        const settled = settleList(ctx, action, fieldIds().map((instanceId) => ({ instanceId })), attemptOf(ctx, "coreRemove", "area", action.pierce !== undefined ? { pierce: action.pierce } : undefined))
        if (settled === null) return
        const ids = settled.map((t) => t.instanceId)
        action = { ...action, picked: { ids, passed: ids, failed: [], ...(action.picked?.redirectedTo !== undefined ? { redirectedTo: action.picked.redirectedTo } : {}) } }
    }
    const decidedIds = action.picked!.ids
    const candidatesOf = (): RemoveSource[] =>
        spreadCandidatesFor(ctx, pids, from, filter, action.leaveAtLeast, to, action.taxSource, action.pierce).filter((c) => c.inst === undefined || decidedIds.includes(c.inst.instanceId))

    // ここまでに取り元ごとに取った数（選択画面の内訳表示用。#927）。再入のたびに action.spreadPicked から引き継ぐ
    let pickedRec: Record<string, number> = { ...(action.spreadPicked ?? {}) }
    const notePicked = (c: RemoveSource, taken: number): void => {
        if (taken <= 0) return
        const id = sourceIdOf(c)
        pickedRec = { ...pickedRec, [id]: (pickedRec[id] ?? 0) + taken }
    }

    const finishSpread = (): void => recordCores(state, Object.values(pickedRec).reduce((a, b) => a + b, 0))

    // targets（【分散】が立てる）＝選べるスピリットの体数の上限。無いときは上限なし（従来どおり）。
    // 実際にコアを取れたスピリットの個体 id を spreadBodiesUsed で持ち回り、上限に達したら新しいスピリットは候補に出さない
    const bodyCap = action.targets
    const step = (left: number, excludeIds: string[], usedBodies: string[]): void => {
        if (state.winner || left <= 0) return finishSpread()
        const capReached = bodyCap !== undefined && usedBodies.length >= bodyCap
        const candidates = candidatesOf().filter(
            (c) => !excludeIds.includes(sourceIdOf(c)) && (!capReached || c.kind !== "spirit" || usedBodies.includes(c.inst!.instanceId)),
        )
        if (candidates.length === 0) return finishSpread()
        // 候補が1つなら選ぶ余地が無いので聞かない（「リザーブのコアすべて」で個数ぶん確認が出ないように）
        if (state.interactiveTargets && candidates.length > 1) {
            // 提示する残り個数は、候補から実際に取り除ける総数までに抑える（#1222）。
            // 妖華吸血爪のように取り除ける総数より多く要求されると、クライアントのドックは
            // その個数ちょうどの予定を積めず「確定する」が有効にならないため進行不可になる。
            // 全止めの保護は取り除ける数に数える（候補に残して取り除く時点で止め、選んだ分を
            // 消費する #857 の扱いは変えない）。分散の体数上限があるときは、新しく選べる体は
            // 上限の残りぶんだけ数える
            const removableOf = (c: RemoveSource): number => spreadSourceRemovable(ctx, c, action.leaveAtLeast, to, action.taxSource, action.pierce)
            const nonSpiritTotal = candidates.filter((c) => c.kind !== "spirit").reduce((n, c) => n + removableOf(c), 0)
            const spiritRemovable = candidates
                .filter((c) => c.kind === "spirit")
                .map((c) => ({ used: usedBodies.includes(c.inst!.instanceId), n: removableOf(c) }))
            const newBodySlots = bodyCap === undefined ? Number.POSITIVE_INFINITY : Math.max(bodyCap - usedBodies.length, 0)
            const spiritTotal =
                spiritRemovable.filter((x) => x.used).reduce((n, x) => n + x.n, 0) +
                spiritRemovable
                    .filter((x) => !x.used)
                    .map((x) => x.n)
                    .sort((a, b) => b - a)
                    .slice(0, newBodySlots)
                    .reduce((n, x) => n + x, 0)
            const shownLeft = Number.isFinite(left) ? Math.min(left, nonSpiritTotal + spiritTotal) : left
            // 合計2個以上のときだけ進捗を載せる（1個だけの選択は従来どおり盤面クリックで即決。#927）
            const spreadView: Partial<PendingChoice> =
                totalWanted === 1
                    ? {}
                    : {
                          coreSpread: {
                              total: Number.isFinite(totalWanted) ? totalWanted : null,
                              remaining: Number.isFinite(shownLeft) ? shownLeft : null,
                              to,
                              picked: Object.entries(pickedRec)
                                  .filter(([, n]) => n > 0)
                                  .map(([id, count]) => ({ id, count })),
                              // 取り元ごとの上限と新規体の残り枠も送る。ドックの予定は
                              // 取り元の残りコア数までしか制限されず、床や体数上限で
                              // 実行できない組み合わせが積めてしまうため（#1222 レビュー対応）
                              caps: candidates.map((c) => ({
                                  id: sourceIdOf(c),
                                  max: removableOf(c),
                                  ...(c.kind === "spirit" ? { spirit: true as const } : {}),
                                  ...(c.kind === "spirit" && usedBodies.includes(c.inst!.instanceId) ? { used: true as const } : {}),
                              })),
                              newBodyLimit: Number.isFinite(newBodySlots) ? newBodySlots : null,
                          },
                      }
            requestChoice(
                state,
                owner,
                `${sourceName}のコア除去：コアを取り除く場所を選んでください${Number.isFinite(shownLeft) ? `（あと${String(shownLeft)}個）` : ""}`,
                candidates.map(sourceIdOf),
                false,
                continueWith(ctx, { ...action, spreadRemaining: left, excludeIds, spreadBodiesUsed: usedBodies, spreadPicked: pickedRec }),
                self,
                "target",
                undefined,
                chooserPid !== owner ? chooserPid : undefined,
                undefined,
                spreadView,
            )
            return
        }
        // どちらの陣営からでも選べるときは、奪う側の得になる相手側を優先する
        const oppSide = candidates.filter((c) => c.pid !== chooserPid)
        const picked = pickAutoSource(state, drainPid === undefined && oppSide.length > 0 ? oppSide : candidates, hurting)
        // 自動選択の確認で中断しても、ここまでに取った内訳（pickedRec）が再開側に残るよう共通の再開アクションにする
        const resumeAction = { ...action, spreadRemaining: left, excludeIds, spreadBodiesUsed: usedBodies, spreadPicked: pickedRec }
        const floorPay = picked.kind === "spirit" ? floorPayFor(ctx, resumeAction, picked.pid, picked.inst!, 1) : false
        if (floorPay === "asked") return
        const vanishPay = picked.kind === "spirit" && floorPay !== true ? vanishPayFor(ctx, resumeAction, picked.pid, picked.inst!, 1) : undefined
        if (vanishPay === "asked") return
        const soul = soulForRemoveSource(ctx, resumeAction, picked, to, 1)
        if (soul === "asked") return
        const taken = takeOneFromSource(ctx, picked, to, soul, floorPay === true, vanishPay, picked.inst?.instanceId === action.picked?.redirectedTo, action.soulCore, action.taxSource, action.pierce)
        if (action.recordMovedTargets === true && taken > 0 && picked.kind === "spirit") noteMovedTarget(ctx, picked.inst!.instanceId)
        notePicked(picked, taken)
        const nextUsed = taken > 0 && picked.kind === "spirit" && !usedBodies.includes(picked.inst!.instanceId) ? [...usedBodies, picked.inst!.instanceId] : usedBodies
        step(left - (taken > 0 ? 1 : 0), taken > 0 ? excludeIds : [...excludeIds, sourceIdOf(picked)], nextUsed)
    }

    // 対話の再入：選ばれた1つから1個取り、続きを解決する
    const reTarget = targetInstanceId ?? action.soulChoiceTarget ?? action.floorPayTarget ?? action.vanishPayTarget
    if (action.spreadRemaining !== undefined && reTarget !== undefined) {
        const remaining = action.spreadRemaining
        const candidates = candidatesOf()
        const chosen = candidates.find((c) => sourceIdOf(c) === reTarget)
        let usedBodies = action.spreadBodiesUsed ?? []
        let taken = 0
        if (chosen) {
            const floorPay = chosen.kind === "spirit" ? floorPayFor(ctx, action, chosen.pid, chosen.inst!, 1) : false
            if (floorPay === "asked") return
            const vanishPay = chosen.kind === "spirit" && floorPay !== true ? vanishPayFor(ctx, action, chosen.pid, chosen.inst!, 1) : undefined
            if (vanishPay === "asked") return
            const soul = soulForRemoveSource(ctx, action, chosen, to, 1)
            if (soul === "asked") return
            taken = takeOneFromSource(ctx, chosen, to, soul, floorPay === true, vanishPay, chosen.inst?.instanceId === action.picked?.redirectedTo, action.soulCore, action.taxSource, action.pierce)
            if (action.recordMovedTargets === true && taken > 0 && chosen.kind === "spirit") noteMovedTarget(ctx, chosen.inst!.instanceId)
            notePicked(chosen, taken)
            if (taken > 0 && chosen.kind === "spirit" && !usedBodies.includes(chosen.inst!.instanceId)) usedBodies = [...usedBodies, chosen.inst!.instanceId]
        }
        const { soulChoiceTarget: _s, floorPayTarget: _f, vanishPayTarget: _v, ...cleanAction } = action
        action = cleanAction
        // 取れたときだけ残り回数を減らす。0個しか取れなかった場合、取り元が床・空で取り尽くして
        // いたなら回数を消費せず除外して同じ残り回数で続ける（#857。候補が尽きれば step 側で終わる）。
        // 全止めの保護で止められた場合は、従来どおり選んだ分を消費する
        if (taken > 0) step(remaining - 1, action.excludeIds ?? [], usedBodies)
        else if (chosen && sourceExhausted(ctx, chosen, action.leaveAtLeast, to, action.taxSource, action.pierce)) {
            step(remaining, [...(action.excludeIds ?? []), sourceIdOf(chosen)], usedBodies)
        } else step(remaining - 1, action.excludeIds ?? [], usedBodies)
        return
    }
    step(totalWanted, action.excludeIds ?? [], action.spreadBodiesUsed ?? [])
}

// ============ downTo（number／equalize） ============
// 合計（from の全ゾーン）が limit 以下になるまで、chooser owner（コアを失う側）が1個ずつ選ぶ。
// 具体的な excess 個数を求めたら target:"spread" の一発呼び出しに委譲する（対話の再入はそちら任せ）

function totalCoresAcross(state: GameState, pid: PlayerId, from: Zone[]): number {
    const player = state.players[pid]
    let total = 0
    if (takesSpirits(from)) total += spiritsIn(player, from).reduce((sum, s) => sum + s.cores, 0)
    if (takesNexuses(from)) total += player.field.nexuses.reduce((sum, n) => sum + n.cores, 0)
    if (from.includes("reserve")) total += player.reserve
    if (from.includes("trash")) total += player.trashCores
    return total
}

const resolveDownTo = (ctx: ActionCtx, action: RemoveCoresAction): void => {
    const { state, owner, opp, sourceName } = ctx
    const from = action.from
    let pid: PlayerId
    let limit: number
    if (action.downTo === "equalize") {
        const totalOwner = totalCoresAcross(state, owner, from)
        const totalOpp = totalCoresAcross(state, opp, from)
        if (totalOwner === totalOpp) {
            log(state, `${sourceName}：お互いのコア合計は同数だった。`)
            return
        }
        pid = totalOwner > totalOpp ? owner : opp
        limit = Math.min(totalOwner, totalOpp)
    } else {
        pid = (action.side ?? "opponent") === "own" ? owner : opp
        limit = action.downTo as number
    }
    const excess = totalCoresAcross(state, pid, from) - limit
    if (excess <= 0) {
        log(state, `${sourceName}：${state.players[pid].name}のコアはすでに${String(limit)}個以下だった。`)
        return
    }
    const { downTo: _downTo, minCount: _minCount, ...rest } = action
    const spreadAction = {
        ...rest,
        side: pid === owner ? "own" : "opponent",
        target: "spread",
        count: excess,
        chooser: action.chooser ?? "owner",
        kyokaSettled: true, // 余剰分はこの場で算出済み。【強化】の加算対象にしない
    } as RemoveCoresAction // downTo 枝に repeatByGrandwalkerPay は書けない（型の never）ので、ここでは通常枝として扱う
    resolveSpread(ctx, spreadAction)
}

// ============ トップレベル ============

// 好きなだけ：0〜取れる数（pay が渡す anyMax まで）から持ち主が選ぶ。非対話は上限まで（discardSelfChoose の any と同じ）
const resolveAny = (ctx: ActionCtx, action: RemoveCoresAction): void => {
    const { state, owner, self, sourceName, srcColors, srcType, chosenOption } = ctx
    const { anyMax, minCount: _minCount, ...rest } = action
    const max = Math.min(removeCoresAchievableCountForPay(state, owner, self, action, srcColors, srcType), anyMax ?? Infinity)
    let n = max
    if (chosenOption !== undefined) {
        n = Math.max(0, Math.min(max, Number(chosenOption) || 0))
    } else if (state.interactiveTargets && max > 0) {
        requestChoice(
            state,
            owner,
            `${sourceName}：コアを置く数を選んでください`,
            [],
            false,
            action,
            self,
            "option",
            Array.from({ length: max + 1 }, (_, i) => String(i)),
            undefined,
            true,
        )
        return
    }
    recordCores(state, n)
    if (n === 0) {
        log(state, `${sourceName}：コアを置かなかった。`)
        return
    }
    // 自分のライフを好きなだけ置く形は、コストでなく効果として置く（lifeAsEffect。BS29-X08）
    dispatchByTarget(ctx, { ...rest, count: n, kyokaSettled: true, ...(rest.from.includes("life") ? { lifeAsEffect: true as const } : {}) }) // n は選択で決まった数。【強化】の加算対象にしない
}

const removeCoresHandler: ActionHandler<"removeCores"> = (ctx0, action0) => {
    // 消滅で発揮しない印（BSC34-X02-2）は action から ctx へ載せ、コア除去の原因（coreCauseOf）まで運ぶ
    const ctx = action0.suppressVanishedOwnEffects === true ? { ...ctx0, suppressVanishedOwnEffects: true as const } : ctx0
    const { state, owner, opp, srcType } = ctx
    // [ソウルコア]の質問の答えが戻ってきた再入：答えを記録して続きを解決する
    let action: RemoveCoresAction = action0.soulChoiceTarget !== undefined && ctx.chosenOption !== undefined
        ? { ...action0, soulAnswers: { ...action0.soulAnswers, [action0.soulChoiceTarget]: ctx.chosenOption.includes("[ソウルコア]を含める") } }
        : action0
    // coreFloorByPay の質問の答えが戻ってきた再入：答えを記録して続きを解決する
    action = action.floorPayTarget !== undefined && ctx.chosenOption !== undefined
        ? { ...action, floorPayAnswers: { ...action.floorPayAnswers, [action.floorPayTarget]: ctx.chosenOption.includes("見せる") } }
        : action
    // vanishSaveByPay の質問の答えが戻ってきた再入：答え（置くコアの数・ライフ時は[ソウルコア]可否）を記録して続きを解決する
    if (action.vanishPayTarget !== undefined && ctx.chosenOption !== undefined) {
        const count = Number.parseInt(ctx.chosenOption, 10) || 0
        const soul = ctx.chosenOption.includes("[ソウルコア]を含める")
        action = {
            ...action,
            vanishPayAnswers: { ...action.vanishPayAnswers, [action.vanishPayTarget]: count },
            ...(soul ? { vanishPaySoulAnswers: { ...action.vanishPaySoulAnswers, [action.vanishPayTarget]: true } } : {}),
        }
    }
    // 見せる手札を選ぶ選択の再入：見せて（コストを払って）払い済みと記録する
    if (action.floorPayRevealPick && action.floorPayTarget !== undefined && ctx.chosenCardIndex !== undefined) {
        const found = findSpiritAny(state, action.floorPayTarget)
        const cardId = found ? state.players[found.pid].hand[ctx.chosenCardIndex] : undefined
        if (found && cardId !== undefined) revealFloorPayCard(state, found.pid, cardId)
        const { floorPayRevealPick: _picking, ...rest } = action
        action = { ...rest, floorPayAnswers: { ...rest.floorPayAnswers, [rest.floorPayTarget!]: "paid" } }
    }
    recordEmptiedSpirits(state, action.emptiedSoFar ?? 0)
    recordVanished(state, action.vanishedSoFar ?? [])
    recordMovedSoulCoreToTrash(state, action.movedSoulCoreToTrashSoFar ?? false)
    if (action.recordMovedTargets === true) recordTargets(state, action.movedTargetsSoFar ?? [])
    const offerLifeGainReplace = (a: RemoveCoresAction): boolean => {
        if (a.to !== "life" || a.side === "both" || a.side === "any") return false
        if (a.emptiedSoFar !== undefined || a.picked !== undefined || a.spreadPicked !== undefined || a.soulChoiceTarget !== undefined || a.floorPayTarget !== undefined || a.vanishPayTarget !== undefined) return false
        const lifePid = a.side === "own" ? owner : opp
        const filter = normalizeFilter(ctx, a)
        const hasSource =
            a.target === "self"
                ? ctx.self !== null && spreadSpiritRemovable(ctx, lifePid, ctx.self, a.leaveAtLeast, "life", a.taxSource, a.pierce) >= 1
                : filter !== SELF_REQUIRED && spreadCandidatesFor(ctx, [lifePid], a.from, filter, a.leaveAtLeast, "life", a.taxSource, a.pierce).length > 0
        if (!hasSource) return false
        return (
            tryReplaceOwnLifeGain(state, lifePid, {
                source: { actorPid: owner, inst: ctx.self, srcType: ctx.srcType },
                declinedIds: a.lifeGainReplaceDeclinedIds,
                makeDeclineAction: (nextDeclinedIds) =>
                    makeResumeLifeGainAction(lifePid, owner, ctx.self, ctx.sourceCardId, ctx.srcType, {
                        ...a,
                        lifeGainReplaceDeclinedIds: nextDeclinedIds,
                    }),
                runReplacement: (repAction, repSource) => {
                    const repCard = getCard(repSource.cardId)
                    if (lifePid === owner) {
                        ctx.resolve(repAction, { self: repSource, sourceCardId: repSource.cardId, sourceColors: [...repCard.colors], sourceType: repCard.type })
                    } else {
                        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: repSource.instanceId, actorPid: lifePid, action: repAction }])
                    }
                },
            }) !== "notReplaced"
        )
    }
    if (offerLifeGainReplace(action)) return
    const bonusRes = resolveOptionalCoreRemoveBonus(ctx, action)
    if (bonusRes.suspended) return
    action = bonusRes.action
    if (action.count === "any") {
        resolveAny(ctx, action)
        return
    }
    if (
        action.side === "both" &&
        defaultTarget(action) === "all" &&
        !(action.coreRedirect !== undefined && "offered" in action.coreRedirect) &&
        takesSpirits(action.from)
    ) {
        // BS47-033（F47-4）：「スピリットすべて」は対象を変更できないが召喚はできる（Q7582）。
        // 陣営ごとに分解する前に提示し、召喚後に一覧を作り直して召喚したスピリットも含める
        const filter = normalizeFilter(ctx, action)
        if (filter !== SELF_REQUIRED) {
            const designatedOf = (pid: PlayerId): string[] =>
                spiritsIn(state.players[pid], action.from, filter)
                    .filter((sp) => sp.cores > (action.leaveAtLeast ?? 0) && matchesTarget(state, pid, sp, battlerFilterForCores(action.from, filter), ctx.self?.instanceId))
                    .map((sp) => sp.instanceId)
            if (askCoreRemoveRedirect(ctx, action, "allBoth", designatedOf(opp), [...designatedOf(opp), ...designatedOf(owner)])) return
        }
    }
    if (action.side === "both") {
        // 陣営ごとに順に解決する。選ぶ人はカードの chooser に従う（「お互い、それぞれの」は owner＝各持ち主。
        // 2026-09-26 ユーザー確認）。途中で選択待ちが立ったら、残りの陣営は選び終わってから解決する
        const perSide = (pid: PlayerId): RemoveCoresAction => ({ ...action, side: pid === owner ? "own" : "opponent" })
        const pids = bothSidesPids(state, srcType)
        for (let i = 0; i < pids.length; i++) {
            const sideAction = perSide(pids[i]!)
            if (!offerLifeGainReplace(sideAction)) dispatchByTarget(ctx, sideAction)
            if (state.pendingChoice) {
                const rest = pids.slice(i + 1)
                if (rest.length > 0) {
                    pushSameEffectContinuation(
                        state,
                        rest.map((p) => ({ kind: "action" as const, selfInstanceId: ctx.self ? ctx.self.instanceId : null, actorPid: owner, action: perSide(p) })),
                    )
                }
                return
            }
        }
        return
    }
    dispatchByTarget(ctx, action)
}

// 自分のライフのコアを置く（「〜することで」のコスト用。from: ["life"] は単独・side "own" だけ）。
// 「ライフは0にならない」が働いている間は払って0にできない（COST_MODEL §9。2026-09-16 ユーザー確定）
function resolveLife(ctx: ActionCtx, action: RemoveCoresAction): void {
    const { state, owner, opp, sourceName, self } = ctx
    const count = resolvedCount(ctx, action, owner)
    const player = state.players[owner]
    // 効果として置く形（count:"any" で選んだ数。lifeAsEffect。BS29-X08）：コストの床は掛からず0まで置ける。
    // 原因は効果として記録し、ライフ0の勝敗は settleLifeZero に任せる（特例は作らない）
    if (action.lifeAsEffect) {
        const n = typeof count === "number" ? lifeLossAllowed(state, { pid: owner, amount: count, cause: "effect", actorPid: owner, sourceType: ctx.srcType, sourceInstance: self ?? undefined }) : 0
        if (n <= 0) {
            log(state, `${sourceName}：ライフのコアを置けないため発動しなかった。`)
            state.effectFizzled = true
            return
        }
        const guard = tegamotoLifeDamageGuardDecision(state, owner, owner, continueWith(ctx, action), self, sourceName, ctx.chosenOption, n)
        if (guard.kind === "asked" || guard.kind === "guarded") return
        if (guard.kind === "usedMagic") {
            resolveLife({ ...ctx, chosenOption: undefined }, withoutGuardDecided(action))
            return
        }
        // ライフからライフへはデータに無い組み合わせなので触らない（#1498）
        const rawDest = action.to ?? "trash"
        const dest = rawDest === "reserve" ? (lifeCoresRedirectDest(state, owner, null, "reserve", { pid: owner, type: ctx.srcType, inst: self, ...(ctx.sourceCardId !== undefined ? { cardId: ctx.sourceCardId } : {}) }) ?? "reserve") : rawDest
        let taken = n
        let soulTaken = false
        let soulToReserve = false
        if (dest === "life") {
            player.life -= n
        } else {
            const answered = action.soulAnswers?.["life"]
            const soulFromLife =
                answered !== undefined
                    ? answered
                    : lifeSoulInclusionDecision(state, owner, owner, n, dest, continueWith(ctx, action), self, sourceName, undefined)
            if (soulFromLife === "asked") return
            const res = takeLifeCores(state, owner, n, dest, { soulFromLife })
            taken = res.taken
            soulTaken = res.soulTaken
            soulToReserve = res.soulToReserve
            if (taken <= 0) {
                log(state, `${sourceName}：ライフのコアを置けないため発動しなかった。`)
                state.effectFizzled = true
                return
            }
        }
        recordLifeLoss(state, owner, taken, self, "effect")
        if (dest === "redirectedVoid") {
            if (soulTaken) player.reserve += 1
            log(state, `${sourceName}：${player.name}のライフのコア${taken}個を${soulTaken ? "ボイド（[ソウルコア]はリザーブ）" : "ボイド"}に置いた。`)
        } else {
            depositTo(state, owner, dest, taken, "ライフ")
        }
        if (settleLifeZero(state, owner) !== "lost" && taken > 0) {
            fireLifeLostTriggers(state, owner, { lifeReduced: taken, ...(soulToReserve ? { soulCoreToReserve: true as const } : {}), lifeLossCause: { pid: owner, kind: "effect", sourceType: ctx.srcType, sourceInst: self } }, "ownFirst")
        }
        return
    }
    const dest = action.to ?? "trash"
    const availLife = dest === "void" ? normalLifeOf(state, owner) : player.life
    if (action.side !== "own" || typeof count !== "number" || availLife < count || !canPayLife(state, lifeCostQuery(owner, count, self))) {
        log(state, `${sourceName}：ライフのコアを置けないため発動しなかった。`)
        state.effectFizzled = true
        return
    }
    let taken = count
    let soulToReserve = false
    if (dest === "life") {
        player.life -= count
    } else {
        const answered = action.soulAnswers?.["life"]
        const soulFromLife =
            answered !== undefined
                ? answered
                : lifeSoulInclusionDecision(state, owner, owner, count, dest, continueWith(ctx, action), self, sourceName, undefined)
        if (soulFromLife === "asked") return
        const res = takeLifeCores(state, owner, count, dest, { soulFromLife })
        taken = res.taken
        soulToReserve = res.soulToReserve
    }
    recordLifeLoss(state, owner, taken, self, "cost")
    depositTo(state, owner, dest, taken, "ライフ")
    if (settleLifeZero(state, owner) !== "lost" && taken > 0) fireLifeLostTriggers(state, owner, { lifeReduced: taken, ...(soulToReserve ? { soulCoreToReserve: true as const } : {}), lifeLossCause: { pid: owner, kind: "cost", sourceInst: self } }, "ownFirst")
}

// 相手のライフを downTo 個になるまで置く。直接の形（BS30-X04等）はここでライフ減少の誘発を発火する（#1886）。
// lifeDamageReplace の置き換え先だけは lifeTriggersByCaller が付き、呼び出し側の settle が発火するので二重にしない
function resolveOpponentLifeDownTo(ctx: ActionCtx, action: RemoveCoresAction): void {
    const { state, owner, opp, sourceName, self, srcType } = ctx
    const player = state.players[opp]
    const excludeSoul = action.soulCore !== undefined && "exclude" in action.soulCore
    // downTo なしの count 個は相手のライフから直接取る（BS22-X05 の聖命の置き換え）。countCounter があるときは解決後の数を使う
    const resolved = resolvedCount(ctx, action)
    const rawWanted = typeof action.downTo === "number" ? player.life - action.downTo : (typeof resolved === "number" ? resolved : 0)
    const bonus = !action.lifeTriggersByCaller && rawWanted > 0 ? spiritEffectLifeLossBonus(state, owner, srcType) : 0
    const wanted = excludeSoul ? Math.min(rawWanted + bonus, normalLifeOf(state, opp)) : rawWanted + bonus
    const n = lifeLossAllowed(state, { pid: opp, amount: Math.max(0, wanted), cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined })
    if (wanted <= 0) {
        log(state, `${sourceName}：${player.name}のライフ${excludeSoul ? "に[ソウルコア]以外のコアがなかった" : action.downTo !== undefined ? `はすでに${String(action.downTo)}個以下だった` : "は減らなかった"}。`)
        return
    }
    if (n <= 0) {
        log(state, `${sourceName}：${player.name}のライフはこれ以上減らせなかった。`)
        return
    }
    const guard = tegamotoLifeDamageGuardDecision(state, owner, opp, continueWith(ctx, action), self, sourceName, ctx.chosenOption, n)
    if (guard.kind === "asked" || guard.kind === "guarded") return
    if (guard.kind === "usedMagic") {
        resolveOpponentLifeDownTo({ ...ctx, chosenOption: undefined }, withoutGuardDecided(action))
        return
    }
    const cap = guard.kind === "capped" ? guard.maxDamage : action.lifeGuardCap
    const thenPay = guard.kind === "capped" ? guard.thenPay : undefined
    const effectiveN = cap !== undefined ? Math.min(n, cap) : n
    const nextAction = cap !== undefined ? { ...action, lifeGuardCap: cap } : action
    const rawDest = action.to ?? "reserve"
    const dest =
        rawDest === "reserve" || rawDest === "trash"
            ? (lifeCoresRedirectDest(state, opp, spiritLifeSource(owner, srcType, self), rawDest, { pid: owner, type: srcType, inst: self, ...(ctx.sourceCardId !== undefined ? { cardId: ctx.sourceCardId } : {}) }) ?? rawDest)
            : rawDest
    let taken = effectiveN
    let soulTaken = false
    let soulToReserve = false
    if (dest === "life") {
        player.life -= effectiveN
    } else {
        const answered = action.soulAnswers?.["life"]
        const soulFromLife =
            excludeSoul
                ? false
                : answered !== undefined
                  ? answered
                  : lifeSoulInclusionDecision(state, owner, opp, effectiveN, dest, continueWith(ctx, nextAction), self, sourceName, undefined)
        if (soulFromLife === "asked") {
            finishHandLifeGuardThenPay(state, thenPay)
            return
        }
        const res = takeLifeCores(state, opp, effectiveN, dest, { soulFromLife })
        taken = res.taken
        soulTaken = res.soulTaken
        soulToReserve = res.soulToReserve
        if (taken <= 0) {
            log(state, `${sourceName}：${player.name}のライフはこれ以上減らせなかった。`)
            return
        }
    }
    recordLifeLoss(state, opp, taken, self, "effect")
    if (dest === "redirectedVoid") {
        if (soulTaken) player.reserve += 1
        log(state, `${sourceName}：${player.name}のライフのコア${taken}個を${soulTaken ? "ボイド（[ソウルコア]はリザーブ）" : "ボイド"}に置いた。`)
    } else if (dest === "redirectedVoidOrTrash") {
        if (soulTaken) player.trashCores += 1
        log(state, `${sourceName}：${player.name}のライフのコア${taken}個を${soulTaken ? "ボイド（[ソウルコア]はトラッシュ）" : "ボイド"}に置いた。`)
    } else {
        depositTo(state, opp, dest, taken, "ライフ")
    }
    if (settleLifeZero(state, opp) !== "lost" && action.lifeTriggersByCaller !== true) {
        fireLifeReducedByEffect(state, opp, owner, taken, srcType, self, soulToReserve)
    }
    finishHandLifeGuardThenPay(state, thenPay)
}

function dispatchByTarget(ctx: ActionCtx, action: RemoveCoresAction): void {
    const alreadyVanished =
        action.vanishTo === "excluded"
            ? new Set((["p1", "p2"] as PlayerId[]).flatMap((p) => battlers(ctx.state.players[p]).filter((s) => s.waiting?.kind === "vanish").map((s) => s.instanceId)))
            : undefined
    dispatchByTargetCore(ctx, action)
    if (alreadyVanished !== undefined) {
        for (const p of ["p1", "p2"] as PlayerId[]) {
            for (const s of battlers(ctx.state.players[p])) {
                if (s.waiting?.kind === "vanish" && !alreadyVanished.has(s.instanceId)) {
                    s.waiting.vanishTo = "excluded"
                }
            }
        }
    }
}

function dispatchByTargetCore(ctx: ActionCtx, action: RemoveCoresAction): void {
    if (action.to === "life") {
        const blocked = lifeNonSoulCoreBlockedByEffect(ctx.state, ctx.owner)
        if (blocked !== null) {
            log(ctx.state, `${ctx.sourceName}：${blocked}ため発動しなかった。`)
            return
        }
    }
    if (action.from.includes("life") && action.side === "opponent" && (typeof action.downTo === "number" || typeof action.count === "number")) {
        resolveOpponentLifeDownTo(ctx, action)
        return
    }
    if (action.from.includes("life")) {
        resolveLife(ctx, action)
        return
    }
    if (action.downTo !== undefined) {
        resolveDownTo(ctx, action)
        return
    }
    switch (defaultTarget(action)) {
        case "self":
            resolveSelfTarget(ctx, action)
            return
        case "event":
            resolveEventTarget(ctx, action)
            return
        case "all":
            resolveAllTarget(ctx, action)
            return
        case "spread":
            resolveSpread(ctx, action)
            return
        default:
            resolveOneTarget(ctx, action)
            return
    }
}

const handlers = { removeCores: removeCoresHandler } satisfies Partial<ActionRegistry>
export default handlers
