// コアを「置く」器（R5。旧 coreGain/voidCoreToSelf/voidCoreToOther/voidCoreToOwnNexuses/
// voidCoresToNexusLevel/trashCoresToSpirit/trashCoresToReserve/selfCoreToOwnLife/fieldCoreToLife/
// 旧 lifeCharge 等の統合先）。旧ハンドラは data 移行が済むまで残す（cores.ts）。
import { canBeTargeted } from "../../../../shared/rules/waiting"
import { targetableNexuses } from "../targeting"
import { grandwalkerCoreCapacity, grandwalkerVoidCoreGainBlocked, matchingGrandwalkers, nexusInstances } from "../../../../shared/rules/grandwalker"
import { coreGainAllowanceDetail, coreGainBlocked, recordCoreGain } from "../coreGainCap"
import { coreCapMaxForSpirit } from "../coreCap"
import { addGrandwalkerCores } from "../grandwalker/oracle"
import { noteKeyword } from "../../../../shared/coverage"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { uniquePids } from "./types"
import { normalCoresOn, normalReserveOf, normalTrashOf, soulCoreInReserve, soulCoreInTrash, stampSoulCorePlaced } from "../soulCore"
import { fireSoulCorePlaced } from "../soulCorePlaced"
import { fireLifeLostTriggers } from "../lifeReducedTriggers"
import type { CardInstance, CardType, EffectAction, GameState, PlaceCoresCommon, PlaceCoresGatherAction, PlaceCoresOrGrandwalkerAction, PlaceCoresOrTrashAction, PlaceCoresTo, PlayerId, ResolvedTargetFilter } from "../../type"
import { coresForLevel, findInstanceAnywhere, getCard, log, opponentOf, pushSameEffectContinuation, resolveInOrder } from "../GameState"
import {
    countEffectCounter,
    destroySpirit,
    fireFieldEventTriggers,
    placeCoresOnSpirit,
    requestChoice,
    voidCoreToOwnTrash,
} from "../EffectModules"
import { instKind, coreIntakeRefused, effectiveBp, hasGlobalConstraint, isEndStepLocked, noteHeldKeyword, spiritHasKeyword, battlers, currentLevel } from "../../../../shared/rules"
import { coreRemovalAllowed } from "../../../../shared/rules/coreGate"
import { grandwalkerCorePlacementBlocked, soulCoreFromTrashBlocked, soulCoreToTrashBlocked } from "../../../../shared/rules/constraints"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import { checkNexusDeplete, takeCoresFromSpirit } from "../removal"
import { matchesTarget, fieldCandidates } from "../../../../shared/rules"
import { normalizeFilter, SELF_REQUIRED } from "./filter"
import { countedAmount } from "../counted"
import { addPlacedCoresOnInstance, lastPlacedCoresOf, lastTargetsOf, recordPlacedCores, recordTargets, resetPlacedCoresByInstance } from "../record"
import { placeCoresGather } from "./placeCoresGather"
import { placeCoresToCreationStone } from "./placeCoresCreationStone"
import { offerSeimeiReplace, seimeiCoreCountOverride } from "../keywords/seimei"
import { makeResumeLifeGainAction, tryReplaceOwnLifeGain } from "../replaceOwnLifeGain"
import { applyFuuin } from "../keywords/fuuinGate"
import { gainCoreStepCores } from "../coreStepControl"
import { payTrashNonSoulOneToLife, payVoidOneToLife } from "../reviveCostHelpers"
import { canPayLife, lifeCostQuery, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { needsLifeSoulChoice, normalLifeOf, takeLifeCores } from "../lifeCores"
import { availableReplacedLifeCores, finishReplacedLifeLoss, hasVoidCoreFromLife, takeReplacedVoidCores } from "../voidCoreReplace"
import { tryVoidCoreGainToDrawInPlaceCores } from "../voidCoreGainToDraw"

type WidePlaceCores = Extract<EffectAction, { type: "placeCores" }>
// 単一の取り元・従来の行き先・数値/all の個数だけを受ける形。それ以外は placeCoresGather が処理する。
// WidePlaceCores は取り元の組み合わせで割れた union（#1268）なので、Omit で潰さず枝ごとに書く。
// paidSpirit は pay が destroyed へ書き換えてから実行するので、この経路には来ない
export type PlaceCoresAction =
    | PlaceCoresOrTrashAction
    | PlaceCoresOrGrandwalkerAction
    | (PlaceCoresCommon & { from: "void" | "destroyed"; to: Exclude<PlaceCoresTo, "self" | "selfOrOwnNexus" | "creationStone" | "selfOrCreationStone">; count: number | "all"; excludeSoulCore?: never })
    | (PlaceCoresCommon & { from: "reserve" | "trash" | "self" | "field" | "life"; to: Exclude<PlaceCoresTo, "self" | "selfOrOwnNexus" | "creationStone" | "selfOrCreationStone">; count: number | "all"; excludeSoulCore?: true })

// 置き先を問い合わせの区分へ（スピリット・ネクサスはフィールド。トラッシュなどはそのまま＝禁止も上限も掛からない）
export function gainTo(to: PlaceCoresAction["to"]): string {
    return to === "spirit" || to === "nexus" ? "field" : to
}

// coreGainBlocked 用の行き先区分（スピリット限定禁止で通常ネクサス・アルティメットを誤って止めない）
function blockTo(action: PlaceCoresAction): string {
    if (action.to === "nexus") return "nexus"
    if (action.to === "spirit") {
        if (action.anyField === true || action.filter?.kinds?.includes("ultimate")) return "mixedField"
        return "spirit"
    }
    return action.to
}

export function isLegacyPlaceCores(action: WidePlaceCores): action is PlaceCoresAction {
    return (
        !Array.isArray(action.from) &&
        (action.from === "void" ||
            action.from === "reserve" ||
            action.from === "trash" ||
            action.from === "self" ||
            action.from === "field" ||
            action.from === "destroyed" ||
            (action.from === "life" && (action.replacedFromVoid === true || action.downTo !== undefined || action.to === "spirit"))) &&
        action.to !== "self" &&
        action.to !== "selfOrOwnNexus" &&
        action.to !== "creationStone" &&
        action.to !== "selfOrCreationStone" &&
        action.count !== "any"
    )
}

function placeCoresTrashSoulDest(to: PlaceCoresAction["to"]): "field" | "reserve" | null {
    if (to === "reserve") return "reserve"
    if (to === "life" || to === "trash" || to === "deckSide" || to === "deckSideToReserve") return null
    return "field"
}

function trashSoulBlockedForPlaceCores(action: PlaceCoresAction, state?: GameState, owner?: PlayerId): boolean {
    if (action.from !== "trash" || state === undefined || owner === undefined) return false
    const dest = placeCoresTrashSoulDest(action.to)
    return dest !== null && soulCoreFromTrashBlocked(state, owner, dest)
}

// トラッシュのコア「すべて」をリザーブ／場へ置くときはソウルコアも含める（excludeSoulCore 指定時・トラッシュ[ソウルコア]移動禁止時は除く）
const includeTrashSoulCore = (action: PlaceCoresAction, state?: GameState, owner?: PlayerId): boolean =>
    !trashSoulBlockedForPlaceCores(action, state, owner) &&
    action.excludeSoulCore !== true &&
    action.from === "trash" && action.count === "all" && action.upTo !== true && action.to !== "life" && action.to !== "trash" && action.to !== "deckSide" && action.to !== "deckSideToReserve"

// リザーブ／トラッシュからリザーブ／トラッシュ／スピリット／ネクサスへ置くときは[ソウルコア]も含められる
// （excludeSoulCore 指定時・ボイド・ライフ・deckSide 行き、同じゾーンへの移動、トラッシュ[ソウルコア]移動禁止時は不可）
export const canMoveSoulFromZone = (action: PlaceCoresAction, state?: GameState, owner?: PlayerId): boolean =>
    !(action.to === "trash" && state !== undefined && owner !== undefined && soulCoreToTrashBlocked(state, owner)) &&
    !trashSoulBlockedForPlaceCores(action, state, owner) &&
    action.excludeSoulCore !== true &&
    (action.from === "reserve" || action.from === "trash") &&
    action.to !== "life" &&
    action.to !== "deckSide" &&
    action.to !== "deckSideToReserve" &&
    action.to !== action.from

// from の残量（count:"all" の解決に使う。void は上限なしなので呼び出し側で扱う）。
// pay の checker（pay.ts）とこのファイルのハンドラで共有する
export function availableFromSource(
    state: GameState,
    owner: PlayerId,
    from: PlaceCoresAction["from"],
    self: CardInstance | null,
    srcType?: CardType,
    downTo?: number,
    includeSoul = false,
    replacedFromVoid = false,
): number {
    const player = state.players[owner]
    switch (from) {
        case "void":
            return Number.POSITIVE_INFINITY
        case "life":
            if (downTo !== undefined) {
                const excess = Math.max(0, player.life - downTo)
                return excess > 0 && canPayLife(state, lifeCostQuery(owner, excess, self)) ? excess : 0
            }
            if (replacedFromVoid) return availableReplacedLifeCores(state, owner, self, srcType)
            return player.life > 0 && canPayLife(state, lifeCostQuery(owner, 1, self)) ? player.life : 0
        case "reserve":
            return includeSoul ? player.reserve : normalReserveOf(player)
        case "trash":
            return includeSoul ? player.trashCores : normalTrashOf(player)
        case "self": {
            if (!self) return 0
            if (battlers(player).includes(self)) {
                return coreRemovalAllowed(state, {
                    ownerPid: owner,
                    target: self,
                    amount: self.cores,
                    cause: "player",
                    actorPid: owner,
                    sourceType: srcType,
                    soulMode: "normalOnly",
                })
            }
            return normalCoresOn(player, self)
        }
        case "destroyed":
            return self ? normalCoresOn(player, self) : 0
        case "field":
            return (
                player.field.nexuses.reduce((sum, n) => sum + normalCoresOn(player, n), 0) +
                battlers(player).reduce(
                    (sum, s) =>
                        sum +
                        coreRemovalAllowed(state, {
                            ownerPid: owner,
                            target: s,
                            amount: s.cores,
                            cause: "player",
                            actorPid: owner,
                            sourceType: srcType,
                            soulMode: "normalOnly",
                        }),
                    0,
                )
            )
    }
}

// lifeDest は from:"life" のときの置き先（[ソウルコア]がライフにあるときの所在の行き先。#1498）
type LifeDest = { dest: "reserve" | "trash" | "void" | "instance"; toInstanceId?: string }

// 取り元から amount 個取り除き、実際に取れた個数を返す（不足時はあるだけ）。
// field はネクサス（コア最多）→スピリット（実効BP最小）の順（fieldCoreToLifeと同じ優先順）。
// self・field でスピリットから取るときは takeCoresFromSpirit（保護・下限・消滅）を通す

function takeFromSource(
    state: GameState,
    owner: PlayerId,
    from: PlaceCoresAction["from"],
    self: CardInstance | null,
    amount: number,
    srcType?: CardType,
    downTo?: number,
    includeSoul = false,
    lifeDest?: LifeDest,
    replacedFromVoid = false,
): number {
    if (amount <= 0) return 0
    const player = state.players[owner]
    switch (from) {
        case "void":
            return amount
        case "life": {
            if (replacedFromVoid) return takeReplacedVoidCores(state, owner, self, srcType, amount, lifeDest?.dest ?? "void", lifeDest?.toInstanceId, includeSoul)
            const want = downTo !== undefined ? Math.min(amount, Math.max(0, player.life - downTo)) : Math.min(amount, player.life)
            if (want <= 0 || !canPayLife(state, lifeCostQuery(owner, want, self))) return 0
            // 置き先の個体は呼び出し側で決まっている（spread の配り先。#1498）
            const { taken } = takeLifeCores(state, owner, want, lifeDest?.dest ?? "void", {
                ...(includeSoul ? { soulFromLife: true } : {}),
                ...(lifeDest?.toInstanceId !== undefined ? { toInstanceId: lifeDest.toInstanceId } : {}),
            })
            if (taken <= 0) return 0
            recordLifeLoss(state, owner, taken, self, "cost")
            settleLifeZero(state, owner)
            return taken
        }
        // 案B-inside: 通常コアだけを取る場合は normal*Of を上限にする。includeSoul 指定時はソウルコアも含めて数値から引く（ポインタ更新は呼び出し側）
        case "reserve": {
            const avail = includeSoul ? player.reserve : normalReserveOf(player)
            const taken = Math.min(amount, avail)
            player.reserve -= taken
            return taken
        }
        case "trash": {
            const avail = includeSoul ? player.trashCores : normalTrashOf(player)
            const taken = Math.min(amount, avail)
            player.trashCores -= taken
            return taken
        }
        case "self": {
            if (!self) return 0
            if (battlers(player).includes(self)) return takeCoresFromSpirit(state, owner, self, amount, { kind: "ownMove", actorPid: owner })
            const taken = Math.min(amount, normalCoresOn(player, self))
            self.cores -= taken
            checkNexusDeplete(state, owner, self, owner)
            return taken
        }
        case "destroyed": {
            if (!self) return 0
            const taken = Math.min(amount, normalCoresOn(player, self))
            self.cores -= taken
            // 破壊待機のまま残っているスピリットのコアが0になったら消滅へ切り替わる（enterDestroyWaiting）
            if (taken > 0 && self.cores === 0 && battlers(player).includes(self)) destroySpirit(state, owner, self.instanceId, "deplete")
            return taken
        }
        case "field": {
            let remaining = amount
            let taken = 0
            // 保護・下限で1個も取れなかったスピリットは候補から外す（外さないと同じ個体を選び続ける）
            const exhausted = new Set<string>()
            while (remaining > 0) {
                const nexusCandidates = player.field.nexuses.filter((n) => normalCoresOn(player, n) > 0)
                if (nexusCandidates.length > 0) {
                    const t = nexusCandidates.reduce((most, n) => (normalCoresOn(player, n) > normalCoresOn(player, most) ? n : most))
                    const got = Math.min(remaining, normalCoresOn(player, t))
                    t.cores -= got
                    checkNexusDeplete(state, owner, t, owner)
                    remaining -= got
                    taken += got
                    continue
                }
                const spirits = battlers(player).filter((s) => s.cores > 0 && !exhausted.has(s.instanceId))
                if (spirits.length === 0) break
                const t = spirits.reduce((worst, s) => (effectiveBp(state, owner, s) < effectiveBp(state, owner, worst) ? s : worst))
                const got = takeCoresFromSpirit(state, owner, t, remaining, { kind: "ownMove", actorPid: owner })
                if (got === 0) exhausted.add(t.instanceId)
                remaining -= got
                taken += got
            }
            return taken
        }
    }
}

function finishPlaceCoresLifeLoss(ctx: ActionCtx, action: PlaceCoresAction, lifeTaken: number): void {
    const { state, owner } = ctx
    if (action.replacedFromVoid === true) {
        finishReplacedLifeLoss(state, owner, lifeTaken, ctx.self, ctx.srcType)
    } else if (!state.winner) {
        fireLifeLostTriggers(state, owner, {
            lifeReduced: lifeTaken,
            lifeLossCause: { pid: owner, kind: "cost", sourceInst: ctx.self },
            ...(action.noOwnBurst === true ? { lifeLossByNoOwnBurst: true as const } : {}),
        }, "ownFirst")
    }
}

// coreGainCap（黒き聖杯・トトの聖刻神殿）の上限を掛けて取り元から取る。上限で置けなければ0（ログは出す）
function takeCapped(ctx: ActionCtx, action: PlaceCoresAction, to: string, want: number, includeSoul = includeTrashSoulCore(action, ctx.state, ctx.owner), lifeDest?: LifeDest): number {
    const { state, owner, self, srcType, sourceName } = ctx
    const blocked = coreGainBlocked(state, action.from, to === "field" ? blockTo(action) : to, ctx.srcColors, owner)
    if (blocked) {
        log(state, `${sourceName}：${blocked}ため発動しなかった。`)
        return 0
    }
    const { remaining: allowed, hasTurnCap, hasPerEffectCap } = coreGainAllowanceDetail(state, owner, srcType, action.from, to, ctx.srcColors)
    if (allowed <= 0) {
        log(state, `${sourceName}：効果により、これ以上コアを置けなかった。`)
        return 0
    }
    const taken = takeFromSource(state, owner, action.from, self, Math.min(want, allowed), srcType, action.downTo, includeSoul, lifeDest, action.replacedFromVoid === true)
    if (allowed !== Infinity) recordCoreGain(state, owner, taken, { turn: hasTurnCap, perEffect: hasPerEffectCap })
    return taken
}

// to:"spirit"/"nexus" の置き先候補（filter一致分のみ。target:"self"/"all"/"one" の絞り込みは
// 呼び出し側が行う）。pay の checker（pay.ts）とこのファイルのハンドラで共有する
export function placeCoresPoolCandidates(
    ctx: ActionCtx,
    action: PlaceCoresAction,
): CardInstance[] | typeof SELF_REQUIRED {
    const { state, owner, opp, self } = ctx
    const player = state.players[owner]
    const pool = action.anyField
        ? [...battlers(player), ...player.field.nexuses]
        : action.anySide
          ? action.to === "nexus"
              ? [...player.field.nexuses, ...(owner === opp ? [] : state.players[opp].field.nexuses)]
              : [...player.field.spirits, ...(owner === opp ? [] : state.players[opp].field.spirits)]
          : action.to === "spirit"
            ? fieldCandidates(player, action.filter)
            : player.field.nexuses
    const resolvedFilter = normalizeFilter(ctx, action)
    if (resolvedFilter === SELF_REQUIRED) return SELF_REQUIRED
    const spiritVoidBlocked = action.from === "void" && coreGainBlocked(state, "void", "spirit", ctx.srcColors, owner) !== null
    return pool.filter((inst) => {
        if (spiritVoidBlocked && instKind(inst) === "spirit") return false
        if (action.from === "void" && instKind(inst) === "spirit") {
            const instOwner: PlayerId = state.players[owner].field.spirits.includes(inst) ? owner : opp
            const cap = coreCapMaxForSpirit(state, instOwner, inst)
            if (cap !== null && inst.cores >= cap.max) return false
        }
        return matchesTarget(state, owner, inst, resolvedFilter, self?.instanceId) && !coreIntakeRefused(inst, self?.instanceId)
    })
}

// spread：トラッシュなどから count 個まで（取り元にあるだけ）を、targets 体までの別々の置き先へ1個ずつ振り分ける。
// 「N体までを指定する。コア合計N個までをそれらに置く」は指定を先に取らず、1個ずつ置き先を選ぶ形に畳む
// （選んだ体数が targets を超えない範囲なら、先に指定した場合と同じ結果）。非対話は先に選んだ個体から順
function placeCoresSpread(ctx: ActionCtx, action: PlaceCoresAction): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const player = state.players[owner]
    if (action.spreadRemaining === undefined) {
        recordTargets(state, [])
        recordPlacedCores(state, 0)
        resetPlacedCoresByInstance(state)
    }
    const blocked = coreGainBlocked(state, action.from, blockTo(action), ctx.srcColors, owner)
    if (blocked) {
        log(state, `${sourceName}：${blocked}ため発動しなかった。`)
        return
    }
    const allowSoul = canMoveSoulFromZone(action, state, owner)
    const available = availableFromSource(state, owner, action.from, self, ctx.srcType, action.downTo, allowSoul, action.replacedFromVoid === true)
    // countCounter（「〜1個につき」）は配り始める時点で数える（BS33-029-2。配る途中で置いたコアは数え直さない）
    const wanted = action.countCounter !== undefined && action.count !== "all"
        ? countedAmount(state, owner, ctx.opp, self, action.count, action.countCounter, ctx.srcType, action.countMax)
        : action.count === "all" ? available : action.count
    let left = action.spreadRemaining ?? Math.min(wanted, available)
    let chosen = action.spreadChosen ?? []
    let lifeTaken = action.lifeTakenCount ?? 0
    let becameLevelTargetId = action.spreadBecameLevelTargetId
    let soulAnswered = (action.soulChoiceTarget === "life" || action.soulChoiceTarget === action.from) && ctx.chosenOption !== undefined
    let soulFromChoiceOnce = soulAnswered && ctx.chosenOption!.includes("[ソウルコア]を含める")
    // 誘発が渡す出来事の対象（破壊された相手など）を置き先の選択と誤認しないよう、再入時だけ読む
    let pick = action.spreadRemaining !== undefined ? (soulAnswered ? action.upToTargetId : targetInstanceId) : undefined
    while (left > 0 && availableFromSource(state, owner, action.from, self, ctx.srcType, action.downTo, allowSoul, action.replacedFromVoid === true) > 0) {
        const pool = placeCoresPoolCandidates(ctx, action)
        if (pool === SELF_REQUIRED) break
        const full = action.targets !== undefined && chosen.length >= action.targets
        const candidates = full ? pool.filter((c) => chosen.includes(c.instanceId)) : pool
        if (candidates.length === 0) break
        let t: CardInstance | undefined
        if (pick !== undefined) {
            t = candidates.find((c) => c.instanceId === pick)
            pick = undefined
            if (!t) return
        } else if (state.interactiveTargets && (candidates.length > 1 || action.upTo === true)) {
            const { soulChoiceTarget: _dropSoul, upToTargetId: _dropTarget, ...cleanSpread } = action
            requestChoice(
                state,
                owner,
                `${sourceName}：コアを置く${action.anyField ? "対象" : "スピリット"}を選んでください（あと${left}個${action.downTo !== undefined ? "" : "まで"}）`,
                candidates.map((c) => c.instanceId),
                action.downTo === undefined,
                { ...cleanSpread, spreadRemaining: left, spreadChosen: chosen, ...(lifeTaken > 0 ? { lifeTakenCount: lifeTaken } : {}), ...(becameLevelTargetId !== undefined ? { spreadBecameLevelTargetId: becameLevelTargetId } : {}) },
                self,
            )
            return
        } else {
            t = candidates.find((c) => chosen.includes(c.instanceId)) ?? candidates[0]!
        }
        const targetOwner =
            player.field.spirits.includes(t) || player.field.ultimates.includes(t) || nexusInstances(player).includes(t)
                ? owner
                : ctx.opp
        let includeSoulThis = false
        if (action.from === "life" && (action.downTo !== undefined || action.replacedFromVoid === true)) {
            const needForChoice = action.downTo !== undefined ? left : Math.min(left, availableReplacedLifeCores(state, owner, self, ctx.srcType, left))
            if (soulAnswered) {
                includeSoulThis = soulFromChoiceOnce
                soulAnswered = false
                soulFromChoiceOnce = false
            } else if (needsLifeSoulChoice(state, owner, needForChoice, "instance")) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：ライフからコアを外す際、[ソウルコア]を含めますか？`,
                    [],
                    false,
                    {
                        ...action,
                        spreadRemaining: left,
                        spreadChosen: chosen,
                        ...(lifeTaken > 0 ? { lifeTakenCount: lifeTaken } : {}),
                        ...(becameLevelTargetId !== undefined ? { spreadBecameLevelTargetId: becameLevelTargetId } : {}),
                        soulChoiceTarget: "life",
                        upToTargetId: t.instanceId,
                    },
                    self,
                    "option",
                    ["[ソウルコア]は残す", "[ソウルコア]を含める"],
                )
                return
            }
        } else if (allowSoul && targetOwner === owner) {
            const zoneHasSoul = action.from === "trash" ? soulCoreInTrash(player) : action.from === "reserve" ? soulCoreInReserve(player) : false
            if (zoneHasSoul) {
                const normalAvail = action.from === "trash" ? normalTrashOf(player) : normalReserveOf(player)
                if (normalAvail <= 0) {
                    includeSoulThis = true
                } else if (soulAnswered) {
                    includeSoulThis = soulFromChoiceOnce
                    soulAnswered = false
                    soulFromChoiceOnce = false
                } else if (state.interactiveTargets) {
                    const label = action.from === "trash" ? "トラッシュ" : "リザーブ"
                    requestChoice(
                        state,
                        owner,
                        `${sourceName}：${label}からコアを置く際、[ソウルコア]を含めますか？`,
                        [],
                        false,
                        {
                            ...action,
                            spreadRemaining: left,
                            spreadChosen: chosen,
                            ...(lifeTaken > 0 ? { lifeTakenCount: lifeTaken } : {}),
                            ...(becameLevelTargetId !== undefined ? { spreadBecameLevelTargetId: becameLevelTargetId } : {}),
                            soulChoiceTarget: action.from,
                            upToTargetId: t.instanceId,
                        },
                        self,
                        "option",
                        ["[ソウルコア]は残す", "[ソウルコア]を含める"],
                    )
                    return
                }
            }
        }
        const taken = takeCapped(ctx, action, "field", 1, includeSoulThis, { dest: "instance", toInstanceId: t.instanceId })
        if (taken <= 0) break
        if (action.from === "life") lifeTaken += taken
        const levelBefore = currentLevel(t).level
        placeCoresOnSpirit(state, t, taken, targetOwner, { from: action.from, srcType: ctx.srcType, srcExtraTypes: ctx.srcExtraTypes, actorPid: owner })
        if (action.ifBecameLevel !== undefined && levelBefore !== action.ifBecameLevel.level && currentLevel(t).level === action.ifBecameLevel.level) {
            becameLevelTargetId = t.instanceId
        }
        if (includeSoulThis && action.from !== "life" && targetOwner === owner) {
            player.soulCore = { zone: "instance", instanceId: t.instanceId }
            t.soulCoreOn = true
            stampSoulCorePlaced(t)
            fireSoulCorePlaced(state, owner, { zone: "instance", instanceId: t.instanceId }, {
                by: "effect",
                effectPid: owner,
                ...(ctx.srcType !== undefined ? { effectType: ctx.srcType } : {}),
                ...(self ? { effectInstanceId: self.instanceId } : {}),
            })
        }
        if (!chosen.includes(t.instanceId)) chosen = [...chosen, t.instanceId]
        recordTargets(state, chosen)
        recordPlacedCores(state, lastPlacedCoresOf(state) + taken)
        addPlacedCoresOnInstance(state, t.instanceId, taken)
        log(state, `${sourceName}：${action.from === "life" ? "ライフから" : action.from === "trash" ? "トラッシュから" : ""}コア${taken}個を${getCard(t.cardId).name}に置いた。`)
        left--
    }
    if (becameLevelTargetId !== undefined && action.ifBecameLevel !== undefined) {
        const follow = action.ifBecameLevel.action
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [
                {
                    kind: "action",
                    selfInstanceId: self?.instanceId ?? null,
                    action: follow,
                    actorPid: owner,
                    targetInstanceId: becameLevelTargetId,
                    ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
                    ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
                },
            ])
        } else {
            ctx.resolve(follow, {
                targetInstanceId: becameLevelTargetId,
                ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
                ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
            })
        }
    }
    if (action.from === "life" && lifeTaken > 0) finishPlaceCoresLifeLoss(ctx, action, lifeTaken)
}

// BS24-013（kind:"voidCoreRedirect"）：コアを置く側から見た相手が、効果でボイドからコアを置くとき、
// 置き先をこのスピリット／このネクサス（BS43-081。または to:"ownLife" なら持ち主のライフ：BS42-052）に差し替える。
// 変更であって防止ではないので、コアを置く側の耐性・【重装甲】は絡まない（Q4652・Q6748）
function voidCoreRedirectTotal(ctx: ActionCtx, action: PlaceCoresAction): number {
    const { state, owner, self, srcType } = ctx
    let perTarget: number
    if (action.countCounter !== undefined) {
        perTarget = countEffectCounter(state, owner, ctx.opp, self, action.countCounter, srcType)
        if (action.countMax !== undefined) perTarget = Math.min(perTarget, action.countMax)
    } else if (typeof action.count === "number") {
        perTarget = action.count
    } else {
        perTarget = 1
    }
    if (perTarget <= 0) return 0
    const wantsField = action.to === "spirit" || action.to === "nexus"
    if (!wantsField) return perTarget
    const candidates = placeCoresPoolCandidates(ctx, action)
    if (candidates === SELF_REQUIRED) return 0
    if (action.spread) return candidates.length > 0 ? perTarget : 0
    if (action.target === "self") {
        const player = state.players[owner]
        const onField = [...battlers(player), ...nexusInstances(player)].includes(self as CardInstance)
        const resolvedFilter = normalizeFilter(ctx, action) as ResolvedTargetFilter
        return self && onField && matchesTarget(state, owner, self, resolvedFilter, self.instanceId) ? perTarget : 0
    }
    if (action.target === "all") return perTarget * candidates.length
    const wantTargets = action.targetsCounter !== undefined
        ? countEffectCounter(state, owner, ctx.opp, self, action.targetsCounter, srcType)
        : (action.targets ?? 1)
    if (wantTargets <= 0) return 0
    const countTargets = Math.min(wantTargets, candidates.length)
    if (countTargets <= 0 && action.orReserve) return perTarget
    return perTarget * countTargets
}

function voidCoreRedirectAction(ctx: ActionCtx, action: PlaceCoresAction): PlaceCoresAction | null {
    const { state, owner } = ctx
    const foePid = opponentOf(owner)
    for (const inst of [...battlers(state.players[foePid]), ...nexusInstances(state.players[foePid])]) {
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "voidCoreRedirect") continue
            if (!entryActive(state, foePid, inst, effect, currentLevel(inst).level)) continue
            if (effect.phaseTurn !== undefined) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn !== "both" && (effect.phaseTurn.turn === "own") !== (state.turnPlayer === foePid)) continue
            }
            noteCoverage(effect, "voidCoreRedirect")
            if (effect.to === "ownLife") {
                // BS42-052（Q6746・Q6747・Q6749）：相手がボイドから置く総コア数を自分のライフへ置く
                const total = voidCoreRedirectTotal(ctx, action)
                if (total <= 0) return null
                const { spread: _sp, spreadRemaining: _spr, spreadChosen: _spc, fillTo: _ft, upToLevel: _ul, anyField: _af, anySide: _as, targets: _tg, targetsCounter: _tc, target: _t, filter: _f, countCounter: _cc, countMax: _cm, upTo: _u, orReserve: _or, orTrash: _ot, orTrashRemaining: _otr, orTrashAsked: _ota, orGrandwalker: _og, maxLife: _ml, excludeIds: _ex, upToTargetId: _ut, ...rest } = action
                return { ...rest, to: "life", count: total, redirectLifePid: foePid }
            }
            const { spread: _sp, spreadRemaining: _spr, spreadChosen: _spc, fillTo: _ft, upToLevel: _ul, anyField: _af, targets: _tg, orTrash: _ot2, orTrashRemaining: _otr2, orTrashAsked: _ota2, orGrandwalker: _og2, ...rest } = action
            return { ...rest, to: getCard(inst.cardId).type === "nexus" ? "nexus" : "spirit", anySide: true, filter: { onlyInstanceId: inst.instanceId }, target: "one" }
        }
    }
    return null
}

const placeCoresHandler: ActionHandler<"placeCores"> = (ctx, wide) => {
    // side つき（ボイド→リザーブ）は置かれる側ごとに、従来の自分のリザーブの形で解決する。コアの増加制限・置換は置かれる側で見る
    if ("side" in wide) {
        const receivers = wide.side === "both" ? uniquePids(ctx.owner, ctx.opp) : [ctx.opp]
        for (const pid of receivers) {
            placeCoresHandler(
                { ...ctx, owner: pid, opp: opponentOf(pid) },
                { type: "placeCores", from: "void", to: "reserve", count: wide.count, ...(pid !== ctx.owner ? { voidCoreDrawDeclined: true as const } : {}) },
            )
        }
        return
    }
    // paidSpirit は pay が destroyed へ書き換えるのでここには来ない。来ても gather の取り元に無く置けない（従来どおり）
    if (wide.to === "creationStone" || wide.to === "selfOrCreationStone") {
        placeCoresToCreationStone(ctx, wide)
        return
    }
    if (!isLegacyPlaceCores(wide)) return placeCoresGather(ctx, wide as PlaceCoresGatherAction)
    let current: PlaceCoresAction = wide
    if (current.from === "void") {
        const hasGainTarget = (): boolean => {
            if (current.to === "reserve" || current.to === "life" || current.to === "trash" || current.to === "deckSide" || current.to === "deckSideToReserve") return true
            if (current.target === "self") return ctx.self !== null
            if (current.orReserve === true || current.orTrash === true) return true
            const cands = placeCoresPoolCandidates(ctx, current)
            return cands !== SELF_REQUIRED && cands.length > 0
        }
        const drawRes = tryVoidCoreGainToDrawInPlaceCores(ctx, current, hasGainTarget)
        if (drawRes === "replaced" || drawRes === "asked") return
        if (drawRes === "declined") current = { ...current, voidCoreDrawDeclined: true }
        const redirected = voidCoreRedirectAction(ctx, current)
        if (redirected) current = redirected as PlaceCoresAction
        if (hasVoidCoreFromLife(ctx.state)) current = { ...current, from: "life", replacedFromVoid: true }
    }
    // pay が払ったスピリットを instanceId で渡された形。取り元の「破壊されたスピリット」はその個体
    if (current.from === "destroyed" && current.fromInstanceId !== undefined) return placeCoresLegacy({ ...ctx, self: findInstanceAnywhere(ctx.state, current.fromInstanceId) ?? null }, current)
    return placeCoresLegacy(ctx, current)
}

// orTrash：「自分のスピリット/トラッシュに置く」（G51-5・BS51-027）。orReserve と同じ場所・同じ聞き方だが、
// 全個数を1回で選ぶ orReserve と違い、1個ずつ置き先を選ぶ（消滅したスピリット1体につき1個、振り分けられる）。
// 自分のスピリットがいなければ聞かずにトラッシュへ置く。個数は countCounter で数えた総数を最初に固定する
function placeCoresOrTrash(ctx: ActionCtx, action: PlaceCoresAction): void {
    const { state, owner, self, sourceName, srcType } = ctx
    if (!action.orTrash) return
    if ((action.from !== "void" && !(action.from === "life" && action.replacedFromVoid === true)) || action.to !== "spirit" || typeof action.count !== "number") {
        // 書ける形は型と validate-cards が from:"void"・to:"spirit"・数値 count に絞る。
        // from:"life" は voidCoreFromLife の置換後の内部形だけ。ここに来たら無言で置かず理由を残す
        log(state, `${sourceName}：orTrash はボイドから自分のスピリットへ個数指定で置く形でのみ使える。`)
        return
    }
    const wanted =
        action.countCounter !== undefined
            ? countedAmount(state, owner, ctx.opp, self, action.count, action.countCounter, srcType, action.countMax)
            : action.count
    const remaining = action.orTrashRemaining ?? wanted
    // 続き（orTrashRemaining 付きで再入）の置いた総数は、直前の1個の配置が記録した値から引き継ぐ
    const acc = action.accumulatePlaced ?? (action.orTrashRemaining !== undefined ? lastPlacedCoresOf(state) : 0)
    if (remaining <= 0) {
        recordPlacedCores(state, acc)
        if (action.orTrashRemaining === undefined && action.countCounter !== undefined && wanted <= 0) {
            log(state, `${sourceName}：カウントが0のため発動しなかった。`)
        }
        return
    }
    const { orTrash: _ot, orTrashRemaining: _otr, orTrashAsked: _ota, countCounter: _cc, countMax: _cm, ...base } = action
    const candidates = placeCoresPoolCandidates(ctx, action)
    if (candidates === SELF_REQUIRED || candidates.length === 0) {
        // 置ける自分のスピリットがいない。残り全部をトラッシュへ
        placeCoresLegacy({ ...ctx, chosenOption: undefined, targetInstanceId: undefined }, { ...base, to: "trash", count: remaining, accumulatePlaced: acc })
        return
    }
    const asked = action.orTrashAsked === true
    if (!asked && state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：コア1個を自分のスピリットか自分のトラッシュのどちらに置きますか？（あと${remaining}個）`,
            [],
            false,
            { ...action, orTrashRemaining: remaining, orTrashAsked: true, accumulatePlaced: acc },
            self,
            "option",
            ["自分のスピリットに置く", "自分のトラッシュに置く"],
        )
        return
    }
    // 非対話の既定はスピリット（置けるスピリットがいる場合）
    const dest = asked && ctx.chosenOption === "自分のトラッシュに置く" ? "trash" : "spirit"
    placeCoresLegacy({ ...ctx, chosenOption: undefined, targetInstanceId: undefined }, { ...base, to: dest, count: 1, accumulatePlaced: acc })
    if (remaining <= 1 || state.winner) return
    const { orTrashAsked: _asked, accumulatePlaced: _acc, ...continuationBase } = action
    const continuation: PlaceCoresAction = { ...continuationBase, orTrashRemaining: remaining - 1 }
    if (state.pendingChoice) {
        // 対象選択等で中断した。配置が終わってから残りの1個ずつの選択へ戻る（同じ効果の続き）
        pushSameEffectContinuation(state, [
            {
                kind: "action",
                selfInstanceId: self?.instanceId ?? null,
                action: continuation,
                actorPid: owner,
                ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
                ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
                ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
            },
        ])
    } else {
        placeCoresOrTrash({ ...ctx, chosenOption: undefined, targetInstanceId: undefined }, continuation)
    }
}

// orGrandwalker：「自分の条件に合う創界神ネクサスか、自分のスピリットに置く」（G50-11・BS50-044）。
// 創界神ネクサスとスピリットを1回の対象選択でまとめて選べる。創界神側へ置くときは addGrandwalkerCores を通す
function placeCoresOrGrandwalker(ctx: ActionCtx, action: PlaceCoresOrGrandwalkerAction): void {
    const { state, owner, self, sourceName, srcType } = ctx
    const wanted =
        action.countCounter !== undefined
            ? countedAmount(state, owner, ctx.opp, self, action.count, action.countCounter, srcType, action.countMax)
            : action.count
    if (wanted <= 0) {
        recordPlacedCores(state, 0)
        return
    }
    const grandwalkers = grandwalkerCorePlacementBlocked(state)
        ? []
        : matchingGrandwalkers(state, owner, action.orGrandwalker, self)
              .filter((m) => grandwalkerCoreCapacity(state, m.pid, m.inst) > 0 && !(action.from === "void" && grandwalkerVoidCoreGainBlocked(state, m.pid, m.inst, owner)))
              .map((m) => m.inst)
    const spiritBlocked = coreGainBlocked(state, action.from, "spirit", ctx.srcColors, owner) !== null
    const spiritPool = spiritBlocked ? [] : placeCoresPoolCandidates(ctx, action)
    const spirits = spiritPool === SELF_REQUIRED ? [] : spiritPool
    const candidates = [...grandwalkers, ...spirits]
    if (candidates.length === 0) {
        recordPlacedCores(state, 0)
        log(state, `${sourceName}：コアを置く対象がいなかった。`)
        return
    }
    // spread：複数コアを1個ずつ自由に振り分ける（BS54-TCP02_B「ボイドからコア2個を、このネクサスか系統：「殻人」を持つ自分のスピリットに置く」）。
    // 同じ対象にまとめても、創界神とスピリットに1個ずつ分けてもよい
    if (action.spread && wanted > 1) {
        let left = action.spreadRemaining ?? wanted
        const pickedIds = [...(action.spreadChosen ?? [])]
        if (action.spreadRemaining !== undefined && ctx.targetInstanceId !== undefined && candidates.some((c) => c.instanceId === ctx.targetInstanceId)) {
            pickedIds.push(ctx.targetInstanceId)
            left -= 1
        }
        if (left > 0) {
            if (candidates.length === 1) {
                for (let i = 0; i < left; i++) pickedIds.push(candidates[0]!.instanceId)
                left = 0
            } else if (state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：コアを置く対象を選んでください（あと${left}個）`,
                    candidates.map((c) => c.instanceId),
                    false,
                    { ...action, spreadRemaining: left, spreadChosen: pickedIds },
                    self,
                    "target",
                )
                return
            } else {
                for (let i = 0; i < left; i++) pickedIds.push(candidates[0]!.instanceId)
                left = 0
            }
        }
        const counts = new Map<string, number>()
        for (const id of pickedIds) counts.set(id, (counts.get(id) ?? 0) + 1)
        let totalAdded = 0
        const placedIds: string[] = []
        const { orGrandwalker: _og, spread: _sp, spreadRemaining: _spr, spreadChosen: _spc, ...base } = action
        for (const [id, cnt] of counts) {
            const targetInst = candidates.find((c) => c.instanceId === id)
            if (!targetInst) continue
            if (grandwalkers.includes(targetInst)) {
                const added = addGrandwalkerCores(state, targetInst, cnt, sourceName, action.from === "void" ? owner : null)
                totalAdded += added
                if (added > 0) placedIds.push(targetInst.instanceId)
            } else {
                placeCoresLegacy({ ...ctx, targetInstanceId: targetInst.instanceId }, { ...base, count: cnt, accumulatePlaced: totalAdded })
                totalAdded = lastPlacedCoresOf(state)
                placedIds.push(targetInst.instanceId)
            }
        }
        recordPlacedCores(state, totalAdded)
        recordTargets(state, placedIds)
        return
    }
    let chosen: CardInstance | undefined
    if (ctx.targetInstanceId !== undefined) {
        chosen = candidates.find((c) => c.instanceId === ctx.targetInstanceId)
    }
    if (chosen === undefined) {
        if (candidates.length === 1) {
            chosen = candidates[0]
        } else if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：コアを置く対象を選んでください`,
                candidates.map((c) => c.instanceId),
                false,
                action,
                self,
                "target",
            )
            return
        } else {
            chosen = candidates[0]
        }
    }
    if (chosen === undefined) return
    if (grandwalkers.includes(chosen)) {
        const added = addGrandwalkerCores(state, chosen, wanted, sourceName, action.from === "void" ? owner : null)
        recordPlacedCores(state, added)
        recordTargets(state, added > 0 ? [chosen.instanceId] : [])
        return
    }
    const { orGrandwalker: _og, ...base } = action
    placeCoresLegacy({ ...ctx, targetInstanceId: chosen.instanceId }, base)
}

// orReserve で置き先を1体選ぶ形（SD56-003_B・BSC32-016・CB11-021）：「スピリットかリザーブか」を先に聞き、
// 答えに合わせて orReserve を外した形で解決する。先に対象を選ばせると、次の「どちらに置くか」で選んだ対象が
// 引き継がれず、候補が2体以上のときに2つの質問を永遠に繰り返していた（CPU 同士の対戦で発見）
function askOrReserveFirst(ctx: ActionCtx, action: PlaceCoresAction): boolean {
    const { state, owner } = ctx
    if (!action.orReserve || !state.interactiveTargets || (action.to !== "spirit" && action.to !== "nexus") || (action.target ?? "one") !== "one") return false
    const { orReserve: _or, ...base } = action
    const next = { ...ctx, chosenOption: undefined, targetInstanceId: undefined }
    const pool = coreGainBlocked(state, action.from, action.to, ctx.srcColors, owner) !== null ? [] : placeCoresPoolCandidates(ctx, action)
    if (ctx.chosenOption === "リザーブに置く" || pool === SELF_REQUIRED || pool.length === 0) {
        const { target: _t, filter: _f, ...toReserve } = base
        placeCoresLegacy(next, { ...toReserve, to: "reserve" } as PlaceCoresAction)
        return true
    }
    if (ctx.chosenOption === "対象の上に置く") {
        placeCoresLegacy(next, base as PlaceCoresAction)
        return true
    }
    const count = typeof action.count === "number" ? `${action.count}個` : ""
    requestChoice(state, owner, `${ctx.sourceName}：コア${count}を、対象か自分のリザーブのどちらに置きますか？`, [], false, action, ctx.self, "option", ["対象の上に置く", "リザーブに置く"])
    return true
}

function placeCoresLegacy(ctx: ActionCtx, inAction: PlaceCoresAction): void {
    if (inAction.orTrash) return placeCoresOrTrash(ctx, inAction)
    if (askOrReserveFirst(ctx, inAction)) return
    if (inAction.orGrandwalker !== undefined) return placeCoresOrGrandwalker(ctx, inAction)
    // targetsCounter：置き先の数を効果の解決時に数える（0なら何もしない）。以降は targets と同じ
    let action = inAction
    if (action.targetsCounter !== undefined) {
        const n = countEffectCounter(ctx.state, ctx.owner, ctx.opp, ctx.self, action.targetsCounter, ctx.srcType)
        if (n <= 0) {
            log(ctx.state, `${ctx.sourceName}：対象がいなかった。`)
            return
        }
        const { targetsCounter: _t, ...rest } = action
        action = { ...rest, targets: n }
    }
    if (action.spread) return placeCoresSpread(ctx, action)
    // slots：「◯◯1体と△△1体にコア1個ずつを置く」（BS51-055-2・F54B-15）。枠ごとに別々の個体を選び、
    // 全枠の対象を決めてから同時に置く。候補の無い枠は置かずに次へ進む
    if (action.slots !== undefined) {
        const chosen: (string | null)[] = [...(action.slotsChosen ?? [])]
        if (action.slotsPicking === true && ctx.targetInstanceId !== undefined) chosen.push(ctx.targetInstanceId)
        const player = ctx.state.players[ctx.owner]
        const spiritVoidBlocked = action.from === "void" && coreGainBlocked(ctx.state, "void", "spirit", ctx.srcColors, ctx.owner) !== null
        const canPlaceOn = (inst: CardInstance): boolean =>
            !chosen.includes(inst.instanceId) &&
            canBeTargeted(ctx.state, inst) && // 離れるのを待っている個体には置けない
            (!spiritVoidBlocked || instKind(inst) !== "spirit") &&
            !coreIntakeRefused(inst, ctx.self?.instanceId)
        while (chosen.length < action.slots.length) {
            const slot = action.slots[chosen.length]!
            let candidates: CardInstance[]
            switch (slot.to) {
                case "self": {
                    const selfOnField =
                        ctx.self && (battlers(player).includes(ctx.self) || targetableNexuses(ctx.state, ctx.owner).includes(ctx.self))
                            ? ctx.self
                            : null
                    candidates = selfOnField && canPlaceOn(selfOnField) ? [selfOnField] : []
                    break
                }
                case "spirit": {
                    const slotFilter = normalizeFilter(ctx, { filter: slot.filter })
                    candidates = slotFilter === SELF_REQUIRED ? [] : fieldCandidates(player, slotFilter).filter(
                        (c) => canPlaceOn(c) && matchesTarget(ctx.state, ctx.owner, c, slotFilter, ctx.self?.instanceId),
                    )
                    break
                }
                case "nexus": {
                    const slotFilter = normalizeFilter(ctx, { filter: slot.filter })
                    candidates = slotFilter === SELF_REQUIRED ? [] : targetableNexuses(ctx.state, ctx.owner).filter(
                        (c) => canPlaceOn(c) && matchesTarget(ctx.state, ctx.owner, c, slotFilter, ctx.self?.instanceId),
                    )
                    break
                }
                default: {
                    const _exhaustive: never = slot
                    throw new Error(`未対応の placeCores slot: ${JSON.stringify(_exhaustive)}`)
                }
            }
            if (candidates.length === 0) {
                chosen.push(null)
                continue
            }
            if (ctx.state.interactiveTargets && candidates.length > 1) {
                requestChoice(
                    ctx.state,
                    ctx.owner,
                    `${ctx.sourceName}：コアを置く対象を選んでください（${chosen.length + 1}体目）`,
                    candidates.map((c) => c.instanceId),
                    false,
                    { ...action, slotsChosen: chosen, slotsPicking: true },
                    ctx.self,
                )
                return
            }
            chosen.push(candidates[0]!.instanceId)
        }
        const ids = chosen.filter((id): id is string => id !== null)
        if (ids.length === 0) {
            recordPlacedCores(ctx.state, 0)
            log(ctx.state, `${ctx.sourceName}：対象がいなかった。`)
            return
        }
        const { slots: _slots, slotsChosen: _chosen, slotsPicking: _picking, ...rest } = action
        placeCoresLegacy({ ...ctx, targetInstanceId: undefined }, { ...rest, anyField: true, filter: { kinds: ["spirit", "ultimate"], instanceIn: ids }, targets: ids.length })
        return
    }
    const { state, owner, self, sourceName, srcType, targetInstanceId, chosenOption } = ctx
    const player = state.players[owner]
    recordPlacedCores(state, action.accumulatePlaced ?? 0) // 途中で「置けない」と分かって抜けたときに、前の記録が残らないようにする（分けて置くときは持ち回り分を残す）
    if (action.accumulatePlaced === undefined) resetPlacedCoresByInstance(state)

    // ライフからライフへの配置（voidCoreFromLife で置換されたライフ増加効果）は何も起きない（Q5376）
    if (action.from === "life" && action.to === "life" && !action.orReserve) {
        log(state, `${sourceName}：ライフからライフへはコアを増やせなかった。`)
        return
    }

    const blocked = coreGainBlocked(state, action.from, blockTo(action), ctx.srcColors, owner)
    if (blocked) {
        log(state, `${sourceName}：${blocked}ため発動しなかった。`)
        return
    }

    const wantsSpiritOrNexus = action.to === "spirit" || action.to === "nexus"

    if (action.to === "life" && action.from === "void" && action.seimeiChecked !== true && self && spiritHasKeyword(state, owner, self, "seimei")) {
        if (offerSeimeiReplace(state, owner, self, action)) return
    }
    if (action.to === "life") {
        const lifePid = action.redirectLifePid ?? owner
        const sourceAvailable =
            action.from === "void" ||
            availableFromSource(state, owner, action.from, self, srcType, undefined, canMoveSoulFromZone(action, state, owner), action.replacedFromVoid === true) > 0
        const underCap = action.maxLife === undefined || state.players[lifePid].life < action.maxLife
        if (sourceAvailable && underCap) {
            const rep = tryReplaceOwnLifeGain(state, lifePid, {
                source: { actorPid: owner, inst: self, srcType: ctx.srcType },
                declinedIds: action.lifeGainReplaceDeclinedIds,
                makeDeclineAction: (nextDeclinedIds) =>
                    makeResumeLifeGainAction(lifePid, owner, self, ctx.sourceCardId, ctx.srcType, {
                        ...action,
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
            })
            if (rep !== "notReplaced") return
        }
    }

    // 取り元が空でfillTo/upToLevelでもないなら、対象選択より前に打ち切る（無駄な選択を出さない）
    if (
        action.from !== "void" &&
        action.fillTo === undefined &&
        action.upToLevel === undefined &&
        availableFromSource(state, owner, action.from, self, srcType, undefined, canMoveSoulFromZone(action, state, owner), action.replacedFromVoid === true) <= 0
    ) {
        log(state, `${sourceName}：コアが無かった。`)
        if (action.from === "life" && (action.lifeTakenCount ?? 0) > 0) finishPlaceCoresLifeLoss(ctx, action, action.lifeTakenCount!)
        return
    }

    // --- 対象の決定（spirit/nexus のときだけ） ---
    let targetInst: CardInstance | null = null
    let allTargets: CardInstance[] | null = null
    let nextPick: PlaceCoresAction | null = null

    if (wantsSpiritOrNexus && action.upToTargetId !== undefined) {
        // upTo（true）の個数選択・ソウルコア選択から戻ってきた再入：対象は既に決めてあるので選び直さない
        const pool = action.anyField
            ? [...battlers(player), ...player.field.nexuses]
            : action.to === "spirit"
              ? fieldCandidates(player, action.filter)
              : player.field.nexuses
        const found = pool.find((c) => c.instanceId === action.upToTargetId)
        if (!found) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        targetInst = found
    } else if (wantsSpiritOrNexus) {
        const candidates = placeCoresPoolCandidates(ctx, action)
        if (candidates === SELF_REQUIRED) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }

        if (action.target === "self") {
            // 「自分自身」は発生源そのもの。ネクサスの誘発で召喚されたスピリットを指すこともあるので、to に関係なく両方から探す
            const onField = [...battlers(player), ...nexusInstances(player)].includes(self as CardInstance)
            // candidates が SELF_REQUIRED でない時点で normalizeFilter は解決済み（同じ ctx/action への再呼び出しは同じ結果になる）
            const resolvedFilter = normalizeFilter(ctx, action) as ResolvedTargetFilter
            if (!self || !onField || !matchesTarget(state, owner, self, resolvedFilter, self.instanceId)) {
                log(state, `${sourceName}：対象がいなかった。`)
                return
            }
            targetInst = self
        } else if (action.target === "all") {
            if (candidates.length === 0) {
                log(state, `${sourceName}：対象がいなかった。`)
                return
            }
            allTargets = candidates
        } else {
            // "one"（既定）。targets 体は別々の個体（「白のスピリット2体に」）。対話では1体ずつ選ばせ、
            // 選んだ個体を excludeIds に積んで残りを選び直す
            const picks = action.targets ?? 1
            // 自身のコアを動かす（from:"self"）ときは、自身への移動は何も起こらないので候補から外す
            const open = candidates.filter((c) => !action.excludeIds?.includes(c.instanceId) && !(action.from === "self" && c === self))
            // バースト等が渡すきっかけの対象（相手のアタッカー・破壊済みの個体）は自分の置き先の指定ではないので無視する
            const givenTarget = targetInstanceId && [...(action.anyField ? battlers(player) : fieldCandidates(player, action.filter)), ...player.field.nexuses, ...(action.anySide && owner !== ctx.opp ? (action.to === "nexus" ? state.players[ctx.opp].field.nexuses : state.players[ctx.opp].field.spirits) : [])].some((c) => c.instanceId === targetInstanceId) ? targetInstanceId : undefined
            if (givenTarget) {
                const found = open.find((c) => c.instanceId === givenTarget)
                if (!found) {
                    log(state, `${sourceName}：指定された対象は条件を満たさなかった。`)
                    return
                }
                targetInst = found
                if (picks > 1) {
                    nextPick = { ...action, targets: picks - 1, excludeIds: [...(action.excludeIds ?? []), found.instanceId] }
                }
            } else if (open.length === 0) {
                log(state, `${sourceName}：対象がいなかった。`)
                return
            } else if (picks >= open.length) {
                if (open.length === 1) targetInst = open[0]!
                else allTargets = open
            } else if (state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：コアを置く対象を選んでください${picks > 1 ? `（あと${picks}体）` : ""}`,
                    open.map((c) => c.instanceId),
                    false,
                    action,
                    self,
                )
                return
            } else if (picks <= 1) {
                targetInst =
                    action.to === "spirit"
                        ? open.reduce((best, c) => (effectiveBp(state, owner, c) > effectiveBp(state, owner, best) ? c : best))
                        : open.reduce((best, c) => (c.cores < best.cores ? c : best))
            } else {
                const ordered =
                    action.to === "spirit"
                        ? [...open].sort((a, b) => effectiveBp(state, owner, b) - effectiveBp(state, owner, a))
                        : [...open].sort((a, b) => a.cores - b.cores)
                allTargets = ordered.slice(0, picks)
            }
        }
    }

    // --- 個数の決定 ---
    let perTarget: number
    if (action.upToLevel !== undefined) {
        if (action.to !== "nexus" || !targetInst) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        const required = coresForLevel(getCard(targetInst.cardId), action.upToLevel)
        if (required === null || targetInst.cores >= required) {
            log(state, `${sourceName}：${getCard(targetInst.cardId).name}は対象条件を満たさなかった。`)
            return
        }
        perTarget = required - targetInst.cores
    } else if (action.fillTo !== undefined) {
        const current =
            action.to === "life"
                ? player.life
                : action.to === "reserve"
                  ? player.reserve
                  : action.to === "trash"
                    ? player.trashCores
                    : action.to === "deckSide"
                      ? player.deckSideCores
                      : action.to === "deckSideToReserve"
                        ? (player.deckSideToReserveCores ?? 0)
                        : (targetInst?.cores ?? 0)
        const need = action.fillTo - current
        if (need <= 0) {
            log(state, `${sourceName}：すでに${String(action.fillTo)}以上のため、コアは置かれなかった。`)
            return
        }
        perTarget = need
    } else if (action.upTo === true) {
        // 「count個まで」＝0〜count個の好きな数（2026-09-28ユーザー決定）。対象は上の「対象の決定」で確定済み
        // （複数対象・all指定は今回の対象カードには無いため未対応。来たら相談する）
        // count:"all"＋upTo＝「好きなだけ」（取り元にあるだけが上限）
        if (typeof action.count !== "number" && action.count !== "all") {
            log(state, `${sourceName}：置ける個数を決められなかった。`)
            return
        }
        const capacity = availableFromSource(state, owner, action.from, self, srcType, undefined, canMoveSoulFromZone(action, state, owner), action.replacedFromVoid === true)
        const n = action.count === "all" ? capacity : Math.min(action.count, capacity)
        if (n <= 0) {
            log(state, `${sourceName}：置けるコアがなかった。`)
            return
        }
        if (chosenOption !== undefined && action.soulChoiceTarget === undefined) {
            const chosenN = Math.max(0, Math.min(n, Number(chosenOption) || 0))
            if (chosenN <= 0) {
                log(state, `${sourceName}：コアを置かなかった。`)
                return
            }
            perTarget = chosenN
        } else if (state.interactiveTargets) {
            if (wantsSpiritOrNexus && !targetInst) {
                log(state, `${sourceName}：対象がいなかった。`)
                return
            }
            requestChoice(
                state,
                owner,
                `${sourceName}：置くコアの数を選んでください（最大${n}個）`,
                [],
                false,
                { ...action, ...(targetInst ? { upToTargetId: targetInst.instanceId } : {}) },
                self,
                "option",
                Array.from({ length: n + 1 }, (_, i) => String(i)),
                undefined,
                true,
            )
            return
        } else {
            perTarget = n
        }
    } else if (action.count === "all") {
        perTarget = availableFromSource(state, owner, action.from, self, srcType, action.downTo, includeTrashSoulCore(action, state, owner), action.replacedFromVoid === true)
    } else {
        perTarget =
            action.countCounter !== undefined
                ? countedAmount(state, owner, ctx.opp, self, action.count, action.countCounter, srcType, action.countMax)
                : action.count
        if (action.countCounter !== undefined && perTarget === 0) {
            log(state, `${sourceName}：カウントが0のため発動しなかった。`)
            return
        }
    }
    if (action.to === "life" && action.from === "void" && self && instKind(self) !== "ultimate" && spiritHasKeyword(state, owner, self, "seimei")) {
        const override = seimeiCoreCountOverride(state, owner)
        if (override !== null) perTarget = override
    }
    if (!Number.isFinite(perTarget) || perTarget <= 0) {
        log(state, `${sourceName}：置けるコアがなかった。`)
        return
    }

    // orReserve：to以外にリザーブへ置く選択肢を、効果の使用者に毎回選ばせる（旧 voidCoreToSelf・lifeCharge の鏡）。
    // 非対話の既定は to==="life" ならライフ、それ以外はリザーブ（既存2種の非対話挙動をそのまま踏襲）
    if (action.orReserve && action.to !== "reserve") {
        const destLabel = action.to === "life" ? "自分のライフに置く" : "対象の上に置く"
        if (chosenOption === "リザーブに置く") {
            const taken = takeCapped(ctx, action, "reserve", perTarget, undefined, { dest: "reserve" })
            player.reserve += taken
            log(state, `${player.name}は${sourceName}のコア${taken}個をリザーブに置いた。（リザーブ${player.reserve}）`)
            if (action.from === "life" && taken > 0) finishPlaceCoresLifeLoss(ctx, action, taken)
            return
        }
        if (chosenOption !== destLabel) {
            if (state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：コア${String(perTarget)}個を、${destLabel === "自分のライフに置く" ? "自分のライフ" : "対象"}か自分のリザーブのどちらに置きますか？`,
                    [],
                    false,
                    action,
                    self,
                    "option",
                    [destLabel, "リザーブに置く"],
                )
                return
            }
            if (action.to !== "life") {
                const taken = takeCapped(ctx, action, "reserve", perTarget, undefined, { dest: "reserve" })
                player.reserve += taken
                log(state, `${player.name}は${sourceName}のコア${taken}個をリザーブに置いた。（リザーブ${player.reserve}）`)
                if (action.from === "life" && taken > 0) finishPlaceCoresLifeLoss(ctx, action, taken)
                return
            }
            // 非対話 + to==="life" はここを素通りして下の通常配置（ライフ）へ進む
        }
    }

    // --- 実際の移動 ---
    const targetsFinal: (CardInstance | null)[] = allTargets ?? [targetInst]
    const isOwnTarget = (t: CardInstance | null): boolean =>
        t === null ||
        state.players[owner].field.spirits.includes(t) ||
        state.players[owner].field.ultimates.includes(t) ||
        nexusInstances(state.players[owner]).includes(t)
    const lifeFrom = action.from === "life" && action.to !== "life" && action.to !== "deckSide" && action.to !== "deckSideToReserve"
    const zoneHasSoul =
        action.from === "reserve"
            ? soulCoreInReserve(player)
            : action.from === "trash"
              ? soulCoreInTrash(player)
              : lifeFrom
                ? player.soulCore?.zone === "life"
                : false
    const ownTargetCount = targetsFinal.filter(isOwnTarget).length
    let includeSoul = false
    if ((canMoveSoulFromZone(action, state, owner) || (lifeFrom && !(action.to === "trash" && soulCoreToTrashBlocked(state, owner)))) && zoneHasSoul && perTarget >= 1 && ownTargetCount > 0) {
        const normalAvail =
            action.from === "reserve"
                ? normalReserveOf(player)
                : action.from === "trash"
                  ? normalTrashOf(player)
                  : normalLifeOf(state, owner)
        if (includeTrashSoulCore(action, state, owner) || perTarget * ownTargetCount > normalAvail) {
            // 全部置く・通常コアだけでは足りないときは聞かずに[ソウルコア]を含める
            includeSoul = true
        } else if (action.soulChoiceTarget === action.from && chosenOption !== undefined) {
            includeSoul = chosenOption.includes("[ソウルコア]を含める")
        } else if (state.interactiveTargets) {
            const label = action.from === "reserve" ? "リザーブ" : action.from === "trash" ? "トラッシュ" : "ライフ"
            const resume: PlaceCoresAction = {
                ...action,
                count: perTarget,
                soulChoiceTarget: action.from,
                ...(targetInst ? { upToTargetId: targetInst.instanceId } : {}),
            }
            delete resume.upTo
            delete resume.countCounter
            requestChoice(
                state,
                owner,
                `${sourceName}：${label}からコアを置く際、[ソウルコア]を含めますか？`,
                [],
                false,
                resume,
                self,
                "option",
                ["[ソウルコア]は残す", "[ソウルコア]を含める"],
            )
            return
        }
    }
    const FROM_LABEL = { void: "ボイドから", life: "ライフから", reserve: "リザーブから", trash: "トラッシュから", self: "", destroyed: "", field: "フィールドから" }
    const TO_LABEL = { reserve: "自分のリザーブに", trash: "自分のトラッシュに", life: "自分のライフに", deckSide: "デッキの横に", deckSideToReserve: "デッキの横に", spirit: "", nexus: "" }
    let totalMoved = 0
    let soulPlaced = false
    let soulPlacedDestId: string | undefined
    let becameLevelTargetId: string | undefined
    const placedTargetIds: string[] = action.excludeIds !== undefined ? [...lastTargetsOf(state)] : []
    const soulCause = {
        by: "effect" as const,
        effectPid: owner,
        ...(ctx.srcType !== undefined ? { effectType: ctx.srcType } : {}),
        ...(self ? { effectInstanceId: self.instanceId } : {}),
    }
    const lifeRecipient = action.redirectLifePid !== undefined ? state.players[action.redirectLifePid] : player
    const lifeLabel = action.redirectLifePid !== undefined && action.redirectLifePid !== owner ? "相手のライフに" : TO_LABEL.life
    for (const t of targetsFinal) {
        if (action.from === "life" && action.to === "life") continue
        const want = action.maxLife !== undefined && action.to === "life" ? Math.max(0, Math.min(perTarget, action.maxLife - lifeRecipient.life)) : perTarget
        const willMoveSoul =
            includeSoul &&
            !soulPlaced &&
            isOwnTarget(t) &&
            (action.from === "reserve"
                ? soulCoreInReserve(player)
                : action.from === "trash"
                  ? soulCoreInTrash(player)
                  : action.from === "life"
                    ? player.soulCore?.zone === "life"
                    : false)
        const taken = takeCapped(ctx, action, t ? "field" : action.to, want, willMoveSoul, t ? { dest: "instance", toInstanceId: t.instanceId } : { dest: action.to === "reserve" ? "reserve" : action.to === "trash" ? "trash" : "void" })
        if (taken <= 0) continue
        const movedSoul = willMoveSoul && taken >= 1
        totalMoved += taken
        const fromLabel = (action.from === "self" || action.from === "destroyed") && self ? `${getCard(self.cardId).name}の` : FROM_LABEL[action.from]
        log(state, `${sourceName}：${fromLabel}コア${taken}個を${t ? `${getCard(t.cardId).name}に` : action.to === "life" ? lifeLabel : TO_LABEL[action.to]}置いた。`)
        if (t) {
            const targetOwner = isOwnTarget(t) ? owner : ctx.opp
            const levelBefore = currentLevel(t).level
            placeCoresOnSpirit(state, t, taken, targetOwner, { from: action.from, srcType: ctx.srcType, srcExtraTypes: ctx.srcExtraTypes, actorPid: owner })
            addPlacedCoresOnInstance(state, t.instanceId, taken)
            if (action.ifBecameLevel !== undefined && levelBefore !== action.ifBecameLevel.level && currentLevel(t).level === action.ifBecameLevel.level) {
                becameLevelTargetId = t.instanceId
            }
            if (!placedTargetIds.includes(t.instanceId)) placedTargetIds.push(t.instanceId)
            if (movedSoul) {
                if (action.from !== "life") {
                    player.soulCore = { zone: "instance", instanceId: t.instanceId }
                    t.soulCoreOn = true
                    stampSoulCorePlaced(t)
                }
                fireSoulCorePlaced(state, owner, { zone: "instance", instanceId: t.instanceId }, soulCause)
                soulPlaced = true
                soulPlacedDestId = t.instanceId
            }
        } else {
            switch (action.to) {
                case "reserve":
                    player.reserve += taken
                    if (movedSoul) {
                        if (action.from !== "life") player.soulCore = { zone: "reserve" }
                        fireSoulCorePlaced(state, owner, { zone: "reserve" }, soulCause)
                        soulPlaced = true
                    }
                    break
                case "trash":
                    voidCoreToOwnTrash(state, owner, taken)
                    if (movedSoul) {
                        if (action.from !== "life") player.soulCore = { zone: "trash" }
                        ctx.notifySoulCoreTrashed?.(owner)
                        fireSoulCorePlaced(state, owner, { zone: "trash" }, soulCause)
                        soulPlaced = true
                    }
                    break
                case "life":
                    lifeRecipient.life += taken
                    break
                case "deckSide":
                    player.deckSideCores += taken
                    break
                case "deckSideToReserve":
                    player.deckSideToReserveCores = (player.deckSideToReserveCores ?? 0) + taken
                    break
            }
        }
    }
    if (placedTargetIds.length > 0) recordTargets(state, placedTargetIds)
    recordPlacedCores(state, (action.accumulatePlaced ?? 0) + totalMoved)
    if (totalMoved <= 0) {
        log(state, `${sourceName}：置けるコアがなかった。`)
        if (action.from === "life" && (action.lifeTakenCount ?? 0) > 0) finishPlaceCoresLifeLoss(ctx, action, action.lifeTakenCount!)
        return
    }

    const followSteps: EffectAction[] = [
        ...(action.andThen !== undefined ? [action.andThen] : []),
        ...(soulPlaced && action.ifSoulCorePlaced ? [action.ifSoulCorePlaced] : []),
        ...(becameLevelTargetId !== undefined && action.ifBecameLevel ? [action.ifBecameLevel.action] : []),
    ]
    if (followSteps.length > 0) {
        const scope = state.recordScope
        const targetOf = (a: EffectAction): string | undefined =>
            a === action.andThen ? action.eventTargetId : a === action.ifSoulCorePlaced ? soulPlacedDestId : becameLevelTargetId
        const makeFrame = (a: EffectAction) => {
            const target = targetOf(a)
            return {
                kind: "action" as const,
                selfInstanceId: self?.instanceId ?? null,
                action: a,
                actorPid: owner,
                ...(target !== undefined ? { targetInstanceId: target } : {}),
                ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
                ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
            }
        }
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, followSteps.map(makeFrame))
        } else {
            resolveInOrder(state, followSteps, {
                resolve: (a) => {
                    if (scope !== undefined) state.recordScope = scope
                    const target = targetOf(a)
                    ctx.resolve(a, {
                        ...(target !== undefined ? { targetInstanceId: target } : {}),
                        ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
                        ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
                    })
                },
                frame: (a) => ({ ...makeFrame(a), ...(scope !== undefined ? { recordScope: scope } : {}) }),
            })
        }
    }

    // BS09-064天駆ける方舟：「【聖命】の効果で自分のライフにコアが置かれたとき」（from:void限定。旧 lifeCharge と同じ絞り）
    const lifePid = action.redirectLifePid ?? owner
    if (action.to === "life" && action.from === "void" && lifePid === owner && self && spiritHasKeyword(state, owner, self, "seimei")) {
        noteHeldKeyword(state, owner, self, "seimei")
        fireFieldEventTriggers(state, owner, "ownSeimeiLifeCharged", { pid: owner, inst: self })
    }
    if (action.to === "life" && action.from === "void") fireFieldEventTriggers(state, opponentOf(lifePid), "opponentLifeCoreFromVoid", undefined, undefined, undefined, totalMoved)
    const lifeTaken = (action.lifeTakenCount ?? 0) + (action.from === "life" ? totalMoved : 0)
    if (nextPick && !state.pendingChoice) {
        placeCoresLegacy({ ...ctx, targetInstanceId: undefined }, { ...nextPick, accumulatePlaced: (action.accumulatePlaced ?? 0) + totalMoved, ...(lifeTaken > 0 ? { lifeTakenCount: lifeTaken } : {}) })
        return
    }
    if (action.from === "life" && lifeTaken > 0) finishPlaceCoresLifeLoss(ctx, action, lifeTaken)
}

// F53B-9（BS53-X05・Q8433）：replaceOwnLifeGain 確認待ちで「置き換えない」を選んだ後の本来のライフ増加再開
const completeLifeGainInternalHandler: ActionHandler<"completeLifeGainInternal"> = (ctx, action) => {
    const { state } = ctx
    if (action.kind === "resumeAction") {
        const origSelf = action.selfInstanceId !== null ? findInstanceAnywhere(state, action.selfInstanceId) ?? null : null
        if (action.actorPid === ctx.owner) {
            ctx.resolve(action.action, {
                self: origSelf,
                ...(action.sourceCardId !== null ? { sourceCardId: action.sourceCardId } : {}),
                ...(action.srcType !== null ? { sourceType: action.srcType } : {}),
            })
        } else {
            pushSameEffectContinuation(state, [
                {
                    kind: "action",
                    selfInstanceId: action.selfInstanceId,
                    actorPid: action.actorPid,
                    action: action.action,
                    ...(action.sourceCardId !== null ? { sourceCardId: action.sourceCardId } : {}),
                    ...(action.srcType !== null ? { sourceType: action.srcType } : {}),
                },
            ])
        }
        return
    }
    if (action.kind === "fuuin") {
        const subject = action.subjectInstanceId !== null ? findInstanceAnywhere(state, action.subjectInstanceId) ?? null : null
        applyFuuin(
            state,
            action.lifePid,
            subject,
            action.sourceName,
            (a) => ctx.resolve(a),
            {
                ...(action.srcType !== null ? { srcType: action.srcType } : {}),
                ...(action.srcInstanceId !== null ? { srcInstanceId: action.srcInstanceId } : {}),
            },
            action.keepInstanceId ?? undefined,
            action.lifeGainReplaceDeclinedIds,
        )
        return
    }
    if (action.kind === "coreStepToLife") {
        gainCoreStepCores(state, action.lifePid, action.lifeGainReplaceDeclinedIds)
        return
    }
    if (action.kind === "coreStepReserveBonus") {
        state.players[action.lifePid].reserve += action.count
        return
    }
    if (action.kind === "voidOneToLife") {
        const inst = findInstanceAnywhere(state, action.instId)
        if (!inst) return
        const src = action.sourceId !== null ? findInstanceAnywhere(state, action.sourceId) : undefined
        payVoidOneToLife(state, action.lifePid, inst, src, action.lifeGainReplaceDeclinedIds)
        return
    }
    const inst = findInstanceAnywhere(state, action.instId)
    if (!inst) return
    payTrashNonSoulOneToLife(state, action.lifePid, inst, action.lifeGainReplaceDeclinedIds)
}

const handlers = {
    placeCores: placeCoresHandler,
    completeLifeGainInternal: completeLifeGainInternalHandler,
} satisfies Partial<ActionRegistry>
export default handlers
