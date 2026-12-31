// 「〜することで〜する」（pay）の成立判定をサーバーとクライアントで共有する（#1529 PR2）。
// 起動能力の pay に現れる type（cost 9種・then 13種、sequence 込み19種）だけをここで判定し、
// ボタン表示（shared/rules/activation.ts）と validateActivateAbility が同じ関数を呼ぶ。
// Board で読めない形（記録を読む軸・相手の手札内容・デッキ内容・バースト中身など）は
// payActionSupportedForShared で落とし、マジック・誘発の pay はサーバー従来判定へ戻す。
// 起動 pay にそういう形を書いたら validate の全カード走査で落ちる（範囲外を true で素通りさせない）。
import { matchesGrandwalkerDestroyFilter, nexusInstances } from "./grandwalker"
import { kaihouCoreTreatedAsPaid } from "./kaihou"
import { nonGrandwalkerCombinedBraves } from "./sagaBrave"
import { containsTenshinAction, isTenshin } from "./tenshin"
import type {
    CardData,
    CardInstance,
    CardPick,
    CardType,
    Color,
    EffectAction,
    MoveCardsAction,
    MoveKourinOriginAddAction,
    PlaceCoresGatherAction,
    PlayerId,
    ResolvedTargetFilter,
    SoulCoreLocation,
    TargetFilter,
} from "../../server/src/type"
import type { Board, BoardPlayer } from "../board"
import { deckCountOf, tegamotoFaceDownCountOf } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { zoneCardCostAs } from "../cost"
import { isEndStepLocked } from "./endStepLock"
import { isEffectPayPaid, grandwalkerPaySources } from "./effectPay"
import { pierces } from "./pierce"
import { kourinOriginPayable } from "./kourinOrigin"
import { bounceDenial } from "./bounceGate"
import { grantedZoneNames, matchesPick } from "./cardPick"
import { refreshBlocked, refreshBlockedByRule, refreshByEffectDenial } from "./cantRefresh"
import { canActivateBurstIgnoringConditionShared } from "./payBurst"
import { designatePayableShared, designateThenDestroyPayableShared } from "./payDesignate"
import { effectCostDiscountNexusShared, isReserveTollShared } from "./payEffectCost"
export { effectCostDiscountNexusShared, isReserveTollShared }
import { moveCardCandidatesShared, moveCardsPayableShared } from "./payMoveCards"
export { moveCardCandidatesShared, moveCardsPayableShared }
import { findOwnInstance, moveSoulCoreAllowedShared, moveSoulCoreDestinationCandidatesShared, moveSoulCoreFromFilterOkShared, moveSoulCoreSourceInstanceShared } from "./payMoveSoulCore"
export { moveSoulCoreAllowedShared, moveSoulCoreDestinationCandidatesShared, moveSoulCoreSourceInstanceShared }
import {
    canDiscardHand,
    canExhaustNexus,
    costExhaustLocked,
    deckMillBlockedByRule,
    grandwalkerCorePlacementBlocked,
    handCardBanned,
    hasGlobalConstraint,
    lifeLossAllowed,
    ownBurstDiscardBlocked,
    soulCoreToTrashBlocked,
    timedPlayerRules,
    zoneSpiritEffectsDisabled,
    nexusRuleZone,
} from "./constraints"
import { coresToOpponentReserveGoToTrash } from "./coreRedirect"
import { coreIntakeRefused } from "./coreIntake"
import {
    coreRemovalAllowed,
    costPayPlan,
    normalCoresOn,
    normalReserveOf,
    normalTrashOf,
    soulCoreOnInstance,
} from "./coreGate"
import { entryActive } from "./effectStop"
import { filterHasRecordAxis, normalizeFilterForPay, SELF_REQUIRED } from "./filterNormalize"
import { handGainCapFor, handGainDenial, ownHandDiscardModFor } from "./handGate"
import { handCardSelfImmune, handImmuneFor } from "./handImmunity"
import { cardSelfImmuneInZone } from "./cardSelfImmunity"
import { tegamotoImmuneFor } from "./tegamotoImmunity"
import { bofuCountFor } from "./keywordState"
import { countSpiritsWeighted } from "./bp"
import { kyokaBonus } from "./kyoka"
import { canPayRewrittenSoulCoreCost, isSelfSoulCoreToTrashCost, selfSoulCoreToTrashRewriteOption } from "./soulCorePayRewrite"
import {
    instKind,
    battlers,
    bravesOf,
    currentLevel,
    effectSources,
    instBaseCost,
    instMinLevelCores,
    isBurstSetDiscardImmune,
    isBurstSetImmune,
    isTrashCardProtected,
} from "./level"
import { magicFreeUseCandidates } from "./magicUse"
import { cardIsType } from "./magicAs"
import { boardResistanceAgainst, effectSourceTypeMatches, hasNexusEffectImmunity, isExhaustImmuneOnBoard } from "./resistance"
import {
    fchangeCostAs,
    placeDenial,
    summonDenial,
    summonFromHandFreeCandidateMatches,
    summonZoneCards,
    summonZones,
} from "./summonGate"
import { summonMinCores } from "./summonLevelCost"
import {
    canTakeCoresFrom,
    budgetDestroyHasTargetShared,
    destroyCandidateCountForPay,
    destroyDenial,
    destroyNexusCandidateCountForPay,
    findBattlerOnBoard,
    opponentOf,
    ownBraveCandidates,
    ownSideBounceCandidates,
    ownSideDestroyCandidates,
    pickAnySideCandidates,
    pickEnemyCandidates,
    returnToDeckTopCandidateCountForPay,
    returnToHandCandidateCountForPay,
    targetableSpirits,
    type PayJudgeContext,
} from "./targetCandidates"
import { battlerFilterForCores, cardNameIs, fieldCandidates, isChangeEntry, matchesTarget, trashCardNameMatches } from "./targetFilter"
import { grantedTargetKinds } from "./targetKindsGrant"
import { canPayGrandwalkerSkill, heavyExhaustableGrandwalkers, grandwalkerCoreCapacity, grandwalkerPaySourcesAvailable, grandwalkerTakeableCores, grandwalkerVoidCoreGainBlocked, matchingGrandwalkers } from "./grandwalker"
import { isImajinBrave } from "./imajin"
import { isWaiting } from "./waiting"

export type { PayJudgeContext }

// 起動能力の pay の cost／then に現れる type（#1529 承認コメントの範囲。sequence は入れ子も含む）
export const ACTIVATED_PAY_TYPES = [
    "return",
    "destroy",
    "exhaust",
    "heavyExhaust",
    "moveSoulCore",
    "moveCards",
    "removeCores",
    "discard",
    "moveKourinOrigin",
    "placeCores",
    "moveCoresFromSpirit",
    "summon",
    "draw",
    "timedEffect",
    "refresh",
    "refreshGrandwalkers",
    "destroyBrave",
    "removeOneOfAnyType",
    "bpMinus",
    "magicFreeUseFromHandOrTegamoto",
    "useChangeFree",
    "endBattle",
    "extraTurnAfterThis",
    "swapOpponentSteps",
    "mirrorNextOpponentSteps",
    "activateBurstIgnoringCondition",
    "negateOpponentEffectsOnOwnOne",
    "returnToBurst",
    "sequence",
    "fireEffect",
    "lifeCrush",
    "excludeDeckAndTrash",
    "grandwalkerCores",
    "placeGrandwalkerCores",
    "takeGrandwalkerCores",
    "destroyGrandwalker",
    "discardAndFireSummonAsSkill",
    "tenshin",
    "chooseActionMode",
    "chooseOneCost",
    "returnLastUsedMagicToHand",
    "revealOpen",
    "setBurstFromHand",
    "skipBpCompare",
    "trashReturnToHandInternal",
    "peekOpponentBurst",
    "negateActiveMagicOrAccel",
    "designate",
] as const

const ACTIVATED_PAY_TYPE_SET = new Set<string>(ACTIVATED_PAY_TYPES)

type PayAction = Extract<EffectAction, { type: "pay" }>

// matchesPick が読まない CardPick の軸（解決側の別処理が見る）。共有判定では落とす
const PICK_UNSUPPORTED_AXES = [
    "distinctColors",
    "distinctNames",
    "sameName",
    "sameTeamAsEventSubject",
    "sameFamilyAsEventSubject",
    "atLeastTaxedCost",
    "costVsEventTarget",
    "maxCostAsPaid",
    "sameColorAsPaid",
    "costEqualsLastDestroyedPlus",
] as const

function pickUnsupported(pick: CardPick | undefined): boolean {
    if (pick === undefined) return false
    const rec = pick as Record<string, unknown>
    if (PICK_UNSUPPORTED_AXES.some((k) => rec[k] !== undefined)) return true
    const anyOf = (pick as { anyOf?: CardPick[] }).anyOf
    return anyOf !== undefined && anyOf.some((p) => pickUnsupported(p))
}

function hasCounter(action: EffectAction): boolean {
    const rec = action as Record<string, unknown>
    return rec["countCounter"] !== undefined || rec["targetsCounter"] !== undefined || rec["costPaidAsIfCounter"] !== undefined
}

// Board で数えられるカウンタ（ownSpirits）。サーバーの countEffectCounter と同じ数え方
// （countSpiritsWeighted＋matchesTarget）を共有でも行い、画面とサーバーの判定を揃える（BS48-XX02）
function boardCountableOwnSpirits(counter: unknown): ResolvedTargetFilter | null {
    if (typeof counter !== "object" || counter === null || !("ownSpirits" in counter)) return null
    const filter = (counter as { ownSpirits: ResolvedTargetFilter }).ownSpirits
    return filterHasRecordAxis(filter as unknown as TargetFilter) ? null : filter
}

// 共有判定でサーバーと同じ答えが出せる形か。hasCounted はサーバーが countEffectCounter を
// フックで渡す場合だけ true（クライアント・起動 pay の validate では false）
export function payActionSupportedForShared(action: EffectAction, hasCounted = false): boolean {
    if (!ACTIVATED_PAY_TYPE_SET.has(action.type)) return false
    if (needsPaidSpirit(action)) return false // 払ったスピリットの値を見る形は、サーバーだけが判定する（X13-17）
    if (!hasCounted && hasCounter(action) && boardCountableOwnSpirits((action as { countCounter?: unknown }).countCounter) === null) return false
    const filter = (action as { filter?: TargetFilter }).filter
    if (filterHasRecordAxis(filter)) return false
    switch (action.type) {
        case "sequence": {
            // revealOpen より後ろはオープンした中身で決まり canPayResolveShared も revealOpen までしか見ない
            const open = action.actions.findIndex((a) => a.type === "revealOpen")
            const head = open < 0 ? action.actions : action.actions.slice(0, open + 1)
            return head.every((a, i) => {
                // 同じ sequence の前の処理が記録した対象だけを見る形。候補の有無は前の処理で判定できる
                if (i > 0 && (a.type === "destroy" || a.type === "placeCores") && a.filter?.lastTarget === true) return true
                if (i > 0 && a.type === "destroy" && a.filter?.maxBpAsLastTarget === true && action.actions[i - 1]?.type === "designate") return true
                if (i > 0 && a.type === "timedEffect" && (a.target === "lastTargets" || a.filter?.lastBpBuffTarget === true)) return true
                if (i > 0 && a.type === "if" && a.cond !== undefined && ("lastTargetMatches" in a.cond || "lastBuffed" in a.cond || ("count" in a.cond && (a.cond.count === "lastMoved" || a.cond.count === "lastDestroyedCount")))) return true
                return payActionSupportedForShared(a, hasCounted)
            })
        }
        case "revealOpen":
            return true
        case "chooseActionMode":
            // 払う前に「どれかを発揮できるか」を見られるのは、発揮できるものだけを選ばせる形だけ
            return action.viableOnly === true && action.modes.every((m) => m.cond === undefined && m.actions.every((a) => payActionSupportedForShared(a, hasCounted)))
        case "chooseOneCost":
            return action.options.length > 0 && action.options.every((o) => payActionSupportedForShared(o.cost, hasCounted))
        case "draw":
            return true
        case "fireEffect":
            // 自身の『煌臨時』等を発揮させる形だけ共有で判定する（BS43-008）
            return "trigger" in action && action.ofSelf === true && action.filter === undefined && action.count === undefined
        case "discard":
            if (action.from === "deck") return action.countCounter === undefined && action.downTo === undefined && action.until === undefined
            if ("pick" in action && action.pick !== undefined && (action.side !== "own" || pickUnsupported(action.pick))) return false
            if (action.side === "either") return true
            if (action.weighted !== undefined) return action.forcedTargetPid === undefined && !pickUnsupported(action.weighted.pick)
            if (action.downToOrLess !== undefined) return action.forcedTargetPid === undefined
            // 相手の手札内容を読む形は Board に無い
            if (action.cardTypeFilter !== undefined && action.side !== "own") return false
            if (action.forcedTargetPid !== undefined) return false
            return true
        case "setBurstFromHand":
            return action.then === undefined && (action.pick === undefined || !pickUnsupported(action.pick))
        case "moveKourinOrigin":
            // 召喚の可否（summonDenial・維持コア）はサーバー判定。共有では trash/hand/kourinOrigin 行きだけ。
            // 足す形（BS43-008）は手札・トラッシュ・場・自身・イベント対象からだけ共有で判定する
            if (action.source.from === "kourinOrigin") {
                // summonFree（BS43-X01-3）も候補の有無は共有で判定できる（召喚可否の細部はサーバー）
                return !pickUnsupported(action.source.pick)
            }
            return action.dest.to === "kourinOrigin" &&
                action.source.from !== "revealed" && action.source.from !== "milled" &&
                !("pick" in action.source && pickUnsupported(action.source.pick))
        case "timedEffect":
            return action.target === undefined || action.target === "self" || action.target === "braveHost" || action.target === "event"
        case "bpMinus":
            return true
        case "useChangeFree":
            return (action.from === "hand" || action.from === "kourinOrigin") && !pickUnsupported(action.pick)
        case "destroy":
            // 数値 amount の budget（PB18-U05）は共有判定で読める。counter・atLeast・fromPaidBp 等は範囲外
            if (action.budget !== undefined && (action.budget.amount === undefined || action.budget.counter !== undefined || action.budget.atLeast !== undefined || action.budget.fromPaidBp !== undefined || action.budget.fromFamilyBpSum !== undefined)) return false
            if (action.countPerOpponentTrashMagicColors) return false
            if (action.eachFilter !== undefined && action.eachFilter.some((f) => filterHasRecordAxis(f as unknown as TargetFilter))) return false
            return true
        case "return":
            return !("budget" in action && action.budget !== undefined) && !("costBudget" in action && action.costBudget !== undefined)
        case "removeCores":
            return true
        case "exhaust":
            return action.budget === undefined
        case "heavyExhaust":
            return true
        case "refresh":
        case "refreshGrandwalkers":
            return true
        case "placeCores": {
            if (action.from === "paidSpirit") return false
            if (action.ifSoulCorePlaced !== undefined && !payActionSupportedForShared(action.ifSoulCorePlaced, hasCounted)) return false
            return true
        }
        case "summon":
            if (action.from !== "hand") return false
            return !pickUnsupported(action.pick)
        case "moveCards": {
            if (action.from === "deck" && action.dest === "excluded") return true
            if (action.from === "deck" || action.from === "revealed") return false
            if (action.side === "opponent") return false
            if (action.fromEvent || action.lastMovedOnly || action.onlyEventCard || action.onlyCardIds !== undefined || action.hitCardOnly) return false
            if ("picks" in action && action.picks !== undefined) return action.dest === "summon" && (action.picksOptional === true || ("requireAllPicks" in action && action.requireAllPicks === true)) && !action.picks.some(pickUnsupported)
            return !pickUnsupported(action.pick)
        }
        case "moveSoulCore":
            return !filterHasRecordAxis(action.fromFilter)
        case "removeOneOfAnyType":
            return (
                action.mode === "destroy" &&
                action.types?.length === 1 &&
                action.types[0] === "brave" &&
                action.maxBpFromSelf !== true &&
                action.sameColorAsEventSubject !== true &&
                action.colors === undefined &&
                action.all !== true
            )
        default:
            return true
    }
}

function costHasMoveSoulCoreToInstance(c: EffectAction): boolean {
    return (c.type === "moveSoulCore" && c.to === "instance") ||
        (c.type === "sequence" && c.actions.some((x) => x.type === "moveSoulCore" && x.to === "instance"))
}

// 起動能力の pay が共有判定の範囲外なら理由を返す（validate の全カード走査用。範囲内なら null）
export function activatedPayUnsupportedReason(action: PayAction): string | null {
    if (action.limitByKeyword !== undefined) return "起動 pay に limitByKeyword（強襲の代替支払い）は書けない（共有判定の範囲外）"
    for (const side of ["cost", "then"] as const) {
        if (side === "then" && action.costOnly === true) continue
        const a = action[side]
        if (!ACTIVATED_PAY_TYPE_SET.has(a.type)) {
            return `起動 pay の ${side} に共有判定の範囲外の type "${a.type}" がある（対応は ${ACTIVATED_PAY_TYPES.join(" / ")} のみ。#1529）`
        }
        // BS45-XX02-e2 等：cost の moveKourinOrigin で追加先の個体が決まり、then でその個体（filter.lastTarget）を回復させる形
        if (side === "then" && a.type === "refresh" && a.filter?.lastTarget === true && Object.keys(a.filter).length === 1) continue
        // BS46-CP02-e2 等：cost の moveSoulCore(to:"instance") で置いた先の個体に then の timedEffect(target:"lastTargets") を掛ける形
        if (side === "then" && a.type === "timedEffect" && a.target === "lastTargets" && costHasMoveSoulCoreToInstance(action.cost)) continue
        if (!payActionSupportedForShared(a)) {
            return `起動 pay の ${side}（${a.type}）に共有判定で読めない形がある（記録を読む軸・相手の手札／デッキ内容・countCounter 等。#1529）`
        }
    }
    return null
}

// 足す形の moveKourinOrigin を pay の cost にしたとき（BS43-008）の共有判定。
// サーバー側 moveKourinOriginAddPayable と同じ候補の読み方をする
function moveKourinOriginAddPayableShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: MoveKourinOriginAddAction,
    srcType: CardType | undefined,
    eventTarget: string | undefined,
): boolean {
    const attempt = {
        op: "other" as const,
        scope: "targeted" as const,
        actorPid: owner,
        ...(srcType !== undefined ? { sourceType: srcType } : {}),
        ...(self !== null ? { sourceInstanceId: self.instanceId, sourceCardId: self.cardId } : {}),
    }
    const player = board.players[owner]
    const hostSpec = action.dest.host
    let fixedHostId: string | undefined
    if (hostSpec === "self") {
        if (!self || isWaiting(self)) return false
        if (!player.field.spirits.some((s) => s.instanceId === self.instanceId)) return false
        if (boardResistanceAgainst(board, owner, self, attempt) !== null) return false
        fixedHostId = self.instanceId
    } else if (hostSpec === "eventTarget") {
        if (eventTarget === undefined) return false
        const found = battlers(player).find((s) => s.instanceId === eventTarget && !isWaiting(s))
        if (!found || boardResistanceAgainst(board, owner, found, attempt) !== null) return false
        fixedHostId = found.instanceId
    } else {
        const filter = "choose" in hostSpec ? hostSpec.choose : hostSpec.spread
        const excludeId = action.source.from === "self" ? self?.instanceId : action.source.from === "eventTarget" ? eventTarget : undefined
        const hosts = targetableSpirits(board, owner, (s) =>
            s.instanceId !== excludeId &&
            matchesTarget(board, owner, s, filter, self?.instanceId) &&
            boardResistanceAgainst(board, owner, s, attempt) === null)
        if (hosts.length === 0) return false
    }
    const source = action.source
    if (source.from === "self") {
        return self !== null && self.instanceId !== fixedHostId &&
            (player.field.spirits.some((s) => s.instanceId === self.instanceId) ||
                player.field.nexuses.some((n) => n.instanceId === self.instanceId))
    }
    if (source.from === "eventTarget") {
        return eventTarget !== undefined && eventTarget !== fixedHostId &&
            (player.field.spirits.some((s) => s.instanceId === eventTarget) ||
                player.field.nexuses.some((n) => n.instanceId === eventTarget))
    }
    if (source.from === "field") {
        const cands = [
            ...(source.kinds.includes("spirit") ? targetableSpirits(board, owner) : []),
            ...(source.kinds.includes("nexus") ? player.field.nexuses.filter((n) => !isWaiting(n)) : []),
        ].filter((s) =>
            s.instanceId !== fixedHostId &&
            matchesTarget(board, owner, s, source.filter, self?.instanceId) &&
            boardResistanceAgainst(board, owner, s, attempt) === null)
        return source.count.kind === "exact" ? cands.length >= source.count.count : cands.length > 0
    }
    if (source.from === "revealed" || source.from === "milled") return false
    if (source.from === "deckTop") return deckCountOf(player) > 0
    const cands = source.from.flatMap((zone) =>
        (zone === "hand" ? player.hand ?? [] : player.trashCards)
            .filter((cardId) => matchesPick(cardId, source.pick, undefined, self?.cardId, board, owner)))
    return source.count.kind === "exact" ? cands.length >= source.count.count : cands.length > 0
}

function countedAmountShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    base: number,
    counter: Parameters<NonNullable<PayJudgeContext["counted"]>>[0],
    ctx?: PayJudgeContext,
    countMax?: number,
): number {
    if (ctx?.counted) return ctx.counted(counter, self, base, countMax)
    const filter = boardCountableOwnSpirits(counter)
    if (filter !== null) {
        const raw = base * countSpiritsWeighted(board, owner, owner, (s) => matchesTarget(board, owner, s, filter, self?.instanceId), undefined, filter)
        return countMax !== undefined ? Math.min(raw, countMax) : raw
    }
    return base
}

function handSizeOf(player: BoardPlayer): number {
    return player.hand?.length ?? player.handCount ?? 0
}

function discardPayableShared(
    board: Board,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "discard"; from: "hand" | "burst" | "tegamoto" | "handAndTegamoto" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): boolean {
    if (action.side === "either") {
        const opp = opponentOf(owner)
        const ownN =
            board.players[owner].tegamoto.filter((id) => !tegamotoImmuneFor(board, owner, owner, { kind: "card", cardId: id, faceDown: false })).length +
            tegamotoFaceDownCountOf(board.players[owner])
        const oppN =
            board.players[opp].tegamoto.filter((id) => !tegamotoImmuneFor(board, opp, owner, { kind: "card", cardId: id, faceDown: false })).length +
            (tegamotoImmuneFor(board, opp, owner, { kind: "card", faceDown: true }) ? 0 : tegamotoFaceDownCountOf(board.players[opp]))
        return ownN + oppN >= action.count
    }
    const pids: PlayerId[] =
        action.side === "both" ? [owner, opponentOf(owner)] : [action.forcedTargetPid ?? (action.side === "own" ? owner : opponentOf(owner))]
    return pids.every((pid) => {
        const p = board.players[pid]
        if (action.from === "burst") {
            // サーバー（GameState）は burst 本体、クライアント（GameView）は公開情報の burstSet を読む（相手伏せ札の中身は画面に渡さない）
            const raw = p as { burst?: string | null }
            const cardId = typeof raw.burst === "string" ? raw.burst : null
            const hasBurst = "you" in board ? p.burstSet : raw.burst !== undefined ? raw.burst !== null : p.burstSet
            if (!hasBurst) return false
            if (cardId !== null && !pierces(action.pierce, null) && isBurstSetImmune(board, pid, cardId, owner)) return false
            if (action.dest === "hand") return handGainDenial(board, { pid, from: "other", cause: "effect" }) === null
            if (cardId !== null && pid !== owner && isBurstSetDiscardImmune(board, pid, cardId)) return false
            if (ownBurstDiscardBlocked(board, pid)) return false
            return true
        }
        if (action.from === "tegamoto") {
            const faceDownCount = tegamotoFaceDownCountOf(p)
            const faceDownAllowed = action.pick === undefined && !action.faceUpOnly && !tegamotoImmuneFor(board, pid, owner, { kind: "card", faceDown: true })
            if (action.count === "all") {
                if (p.tegamoto.some((id) => (action.pick === undefined || matchesPick(id, action.pick, undefined, undefined, board, pid)) && tegamotoImmuneFor(board, pid, owner, { kind: "card", cardId: id, faceDown: false }))) return false
                if (action.pick === undefined && !action.faceUpOnly && faceDownCount > 0 && !faceDownAllowed) return false
            }
            const tegN =
                (action.faceDownOnly === true ? 0 : p.tegamoto.filter((id) => !tegamotoImmuneFor(board, pid, owner, { kind: "card", cardId: id, faceDown: false }) && (action.pick === undefined || matchesPick(id, action.pick, undefined, undefined, board, pid))).length) +
                (faceDownAllowed ? faceDownCount : 0)
            return tegN >= (typeof action.count === "number" ? action.count : 1)
        }
        const handImmune = pid !== owner && handImmuneFor(board, pid, srcType)
        const visibleHand = p.hand ?? null
        if (action.from === "handAndTegamoto") {
            const handCount = handImmune
                ? 0
                : visibleHand !== null
                    ? visibleHand.filter((id) => !(pid !== owner && handCardSelfImmune(board, pid, id))).length
                    : handSizeOf(p)
            const tegCount =
                p.tegamoto.filter((id) => !tegamotoImmuneFor(board, pid, owner, { kind: "card", cardId: id, faceDown: false })).length +
                (tegamotoImmuneFor(board, pid, owner, { kind: "card", faceDown: true }) ? 0 : tegamotoFaceDownCountOf(p))
            return handCount + tegCount >= 1
        }
        if (handImmune) return false
        if (action.weighted !== undefined) {
            if (!canDiscardHand(board, pid)) return false
            const mod = ownHandDiscardModFor(board, pid, srcColors, srcType, ctx?.effectSource)
            const need = action.count - mod
            if (need <= 0) return false
            if (visibleHand === null) return handSizeOf(p) >= need
            const weightAllowed = Math.ceil(action.count / action.weighted.weight) - mod > 0
            let sum = 0
            for (const id of visibleHand) {
                const isW = matchesPick(id, action.weighted.pick, undefined, undefined, board, owner)
                if (isW) {
                    if (weightAllowed) sum += action.weighted.weight
                } else {
                    sum += 1
                }
            }
            return sum >= need
        }
        if (action.downToOrLess !== undefined) {
            if (pid !== owner && visibleHand !== null && !visibleHand.some((id) => !handCardSelfImmune(board, pid, id))) return false
            return handSizeOf(p) >= 1 && canDiscardHand(board, pid)
        }
        if (action.count === "all") {
            if (pid !== owner && visibleHand !== null && visibleHand.some((id) => handCardSelfImmune(board, pid, id))) return false
            return handSizeOf(p) >= 1 && canDiscardHand(board, pid)
        }
        const pick = "pick" in action ? action.pick : undefined
        const n = visibleHand !== null
            ? visibleHand.filter((id) =>
                (action.cardTypeFilter === undefined || cardIsType(board, pid, card(id), action.cardTypeFilter)) &&
                (pick === undefined || matchesPick(id, pick, undefined, undefined, board, owner)) &&
                !(pid !== owner && !action.random && handCardSelfImmune(board, pid, id)),
            ).length
            : action.cardTypeFilter
                ? 0
                : handSizeOf(p)
        const need = action.count ?? 1
        if (typeof action.count === "number" && action.downTo === undefined && pid === owner) {
            const effective = need - ownHandDiscardModFor(board, owner, srcColors, srcType, ctx?.effectSource)
            return effective > 0 && n >= effective
        }
        return n >= need
    })
}

function summonFromHandPayableShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "summon"; from: "hand" }>,
    ctx?: PayJudgeContext,
): boolean {
    const summonCtx = {
        ...(ctx?.effectSource !== undefined ? { effectSource: ctx.effectSource } : {}),
        ...(ctx?.counted ? { counted: (counter: Parameters<NonNullable<PayJudgeContext["counted"]>>[0], s: CardInstance | null) => ctx.counted!(counter, s, 1) } : {}),
    }
    const candidates = summonZones(action).flatMap((zone) =>
        summonZoneCards(board, owner, zone).filter((id) => summonFromHandFreeCandidateMatches(board, owner, self, action, id, zone, summonCtx)),
    )
    if (action.countCounter === undefined) return candidates.length > 0
    const n = countedAmountShared(board, owner, self, action.count ?? 1, action.countCounter, ctx)
    if (n === 0) return false
    if (candidates.length < n) return false
    const maintain = candidates
        .map((id) => summonMinCores(board, owner, card(id)))
        .sort((a, b) => a - b)
        .slice(0, n)
        .reduce((a, b) => a + b, 0)
    return board.players[owner].reserve - n >= maintain
}

// ---- moveCards（shared/rules/payMoveCards.ts へ切り出し済み） ----

// ---- placeCores ----

type PlaceCoresActionShared = Extract<EffectAction, { type: "placeCores" }>

function isLegacyPlaceCoresShared(action: PlaceCoresActionShared): boolean {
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
        action.count !== "any"
    )
}

function gainToShared(to: PlaceCoresActionShared["to"]): string {
    return to === "spirit" || to === "nexus" ? "field" : to
}

function canMoveSoulFromZoneShared(action: PlaceCoresActionShared, board?: Board, owner?: PlayerId): boolean {
    if (action.to === "trash" && board !== undefined && owner !== undefined && soulCoreToTrashBlocked(board, owner)) return false
    if ("excludeSoulCore" in action && action.excludeSoulCore === true) return false
    return (action.from === "reserve" || action.from === "trash") && action.to !== "life" && action.to !== "deckSide" && action.to !== action.from
}

function lifeCostQueryShared(pid: PlayerId, amount: number, source: CardInstance | null) {
    return {
        pid,
        amount,
        cause: "cost" as const,
        actorPid: pid,
        sourceType: source ? card(source.cardId).type : undefined,
        sourceInstance: source ?? undefined,
    }
}

function canPayLifeShared(board: Board, pid: PlayerId, amount: number, source: CardInstance | null): boolean {
    return lifeLossAllowed(board, lifeCostQueryShared(pid, amount, source)) >= amount
}

function availableFromSourceShared(
    board: Board,
    owner: PlayerId,
    from: string,
    self: CardInstance | null,
    srcType: CardType | undefined,
    downTo?: number,
    includeSoul = false,
): number {
    const player = board.players[owner]
    switch (from) {
        case "void":
            return Number.POSITIVE_INFINITY
        case "life": {
            if (downTo !== undefined) {
                const excess = Math.max(0, player.life - downTo)
                return excess > 0 && canPayLifeShared(board, owner, excess, self) ? excess : 0
            }
            if (player.life <= 0) return 0
            const allowed = lifeLossAllowed(board, {
                pid: owner,
                amount: Number.POSITIVE_INFINITY,
                cause: "effect",
                actorPid: owner,
                sourceType: srcType,
                sourceInstance: self ?? undefined,
            })
            return Math.min(player.life, allowed)
        }
        case "reserve":
            return includeSoul ? player.reserve : normalReserveOf(player)
        case "trash":
            return includeSoul ? player.trashCores : normalTrashOf(player)
        case "self":
            return self ? self.cores : 0
        case "destroyed":
            return self ? normalCoresOn(player, self) : 0
        case "field":
            return player.field.nexuses.reduce((sum, n) => sum + normalCoresOn(player, n), 0) + battlers(player).reduce((sum, s) => sum + normalCoresOn(player, s), 0)
        default:
            return 0
    }
}

function coreGainAllowedShared(
    board: Board,
    a: { pid: PlayerId; from: string; to: string; count: number; srcType?: CardType | undefined; srcColors?: Color[] | undefined },
    ctx?: PayJudgeContext,
): number {
    // coreGainBlocked
    if (a.to === "life") {
        if ((a.from === "void" || a.from === "reserve") && isEndStepLocked(board, "lifeChargeFromVoidOrReserve")) return 0
        if (a.from === "void" && hasGlobalConstraint(board, "noVoidToLife")) return 0
    }
    if (a.from === "void" && (a.to === "field" || a.to === "reserve") && board.phase !== "core" && hasGlobalConstraint(board, "voidCoreBlockedOutsideCoreStep")) return 0
    if (a.from === "void") {
        const colors = a.srcColors ?? ctx?.effectSource?.colors
        if (
            hasGlobalConstraint(board, "noVoidCoreGainByEffect", (effect, srcPid) => {
                const c = effect.constraint
                if (c.type !== "noVoidCoreGainByEffect") return false
                if (c.side === "opponent" && srcPid === a.pid) return false
                if (c.to !== undefined) {
                    return (a.to === "reserve" && c.to.includes("reserve")) || ((a.to === "spirit" || a.to === "field") && c.to.includes("spirit"))
                }
                const except = c.exceptSourceColors
                if (except !== undefined && colors?.some((col) => except.includes(col))) return false
                return true
            })
        ) {
            return 0
        }
    }
    // coreGainAllowance
    if (a.from !== "void" && a.from !== "trash") return a.count
    if (a.to !== "life" && a.to !== "field" && a.to !== "reserve") return a.count
    let remaining = Number.POSITIVE_INFINITY
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coreGainCap") continue
                if (!entryActive(board, sourcePid, source, effect, level)) continue
                const c = effect.constraint
                if (c.side !== "both" && sourcePid === a.pid) continue
                if (c.sourceTypes !== undefined && !effectSourceTypeMatches(c.sourceTypes, a.srcType, a.srcType !== undefined && ctx?.effectSource?.type === a.srcType ? ctx.effectSource.extraSourceTypes : undefined)) continue
                if (c.sourceColors !== undefined && !(a.srcColors ?? ctx?.effectSource?.colors)?.some((col) => c.sourceColors!.includes(col))) continue
                if (!c.from.includes(a.from as "void" | "trash") || !c.to.includes(a.to as "life" | "field" | "reserve")) continue
                if (effect.phase !== undefined && effect.phase !== board.phase) continue
                if (effect.turn === "own" && board.turnPlayer !== sourcePid) continue
                if (effect.turn === "opponent" && board.turnPlayer === sourcePid) continue
                noteCoverage(effect, "globalConstraint")
                const used = c.perEffect ? (ctx?.effectSource?.effectId ? (board.coreGainCountByEffect?.[`${ctx.effectSource.effectId}:${a.pid}`] ?? 0) : 0) : (board.coreGainCountThisTurn?.[a.pid] ?? 0)
                remaining = Math.min(remaining, c.max - used)
            }
        }
    }
    return Math.max(0, Math.min(a.count, remaining))
}

function placeCoresPoolCandidatesShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: PlaceCoresActionShared,
): CardInstance[] | typeof SELF_REQUIRED {
    const player = board.players[owner]
    const pool = action.anyField
        ? [...battlers(player), ...player.field.nexuses]
        : action.anySide
          ? [...player.field.spirits, ...board.players[opponentOf(owner)].field.spirits]
          : action.to === "spirit"
            ? fieldCandidates(player, action.filter)
            : player.field.nexuses
    const resolvedFilter = normalizeFilterForPay(board, owner, self, action)
    if (resolvedFilter === SELF_REQUIRED) return SELF_REQUIRED
    return pool.filter((inst) => matchesTarget(board, owner, inst, resolvedFilter, self?.instanceId) && !coreIntakeRefused(inst, self?.instanceId))
}

function gatherPayableShared(board: Board, owner: PlayerId, self: CardInstance | null, action: PlaceCoresGatherAction): boolean {
    const player = board.players[owner]
    if (action.to === "self") {
        if (!self || ![...battlers(player), ...nexusInstances(player)].some((s) => s.instanceId === self.instanceId)) return false
    } else if (action.to !== "life" && action.to !== "reserve" && action.to !== "trash") return false
    if (typeof action.count !== "number") return true
    const destSelfId = action.to === "self" ? self?.instanceId : undefined
    const srcFilter =
        action.filter !== undefined && (action.to as string) !== "spirit" && (action.to as string) !== "nexus" ? normalizeFilterForPay(board, owner, self, action) : undefined
    const seen = new Set<string>()
    let cap = 0
    const addInst = (inst: CardInstance): void => {
        if (inst.instanceId === destSelfId || seen.has(inst.instanceId)) return
        if (srcFilter !== undefined && srcFilter !== SELF_REQUIRED && !matchesTarget(board, owner, inst, srcFilter, self?.instanceId)) return
        seen.add(inst.instanceId)
        cap += normalCoresOn(player, inst)
    }
    const froms = Array.isArray(action.from) ? action.from : [action.from]
    for (const f of froms) {
        if (f === "reserve") cap += normalReserveOf(player)
        else if (f === "trash") cap += (action.count as unknown) === "all" && action.to !== "life" && action.to !== "trash" ? player.trashCores : normalTrashOf(player)
        else if (f === "life") {
            if (player.life > 0 && canPayLifeShared(board, owner, 1, self)) cap += player.life
        } else if (f === "self" && self) addInst(self)
        else if (f === "ownSpirits") for (const s of player.field.spirits) addInst(s)
        else if (f === "field") for (const i of [...player.field.nexuses, ...(action.excludeUltimate ? player.field.spirits : battlers(player))]) addInst(i)
    }
    return cap >= action.count
}

// ---- removeCores ----

type RemoveCoresActionShared = Extract<EffectAction, { type: "removeCores" }>
type RemoveZone = "spirit" | "nexus" | "grandwalker" | "field" | "reserve" | "trash" | "life"
const takesSpiritsShared = (from: RemoveZone[]): boolean => from.includes("spirit") || from.includes("field")
const takesNexusesShared = (from: RemoveZone[]): boolean => from.includes("nexus") || from.includes("field")
const takesNexusCandidatesShared = (from: RemoveZone[], filter: { kinds?: readonly string[] } | undefined): boolean =>
    from.includes("nexus") || (from.includes("field") && (filter?.kinds === undefined || filter.kinds.includes("nexus")))
const nexusFilterForShared = (from: RemoveZone[], filter: ResolvedTargetFilter): ResolvedTargetFilter => {
    if (!from.includes("nexus") || filter.kinds === undefined) return filter
    const { kinds: _k, ...rest } = filter
    return rest
}

export function removeCoresKyokaBonusShared(
    board: Board,
    owner: PlayerId,
    action: RemoveCoresActionShared,
    srcType: CardType | undefined,
    sourceInst?: CardInstance | null,
): number {
    if (action.kyokaSettled === true) return 0
    const from = action.from
    if ((action.to ?? "reserve") !== "reserve") return 0
    const takesOpponentsCore = action.side !== "own" && action.side !== "any"
    const redirectSource = { pid: owner, ...(sourceInst !== undefined ? { inst: sourceInst } : {}), ...(sourceInst ? { cardId: sourceInst.cardId } : {}) }
    if (takesOpponentsCore && coresToOpponentReserveGoToTrash(board, opponentOf(owner), srcType, redirectSource)) return 0
    if (action.target === "all") return 0
    if (action.side === "own") return 0
    if (!takesSpiritsShared(from) || from.includes("life")) return 0
    if (action.downTo !== undefined || (action.leaveAtLeast !== undefined && action.count === "all")) return 0
    return kyokaBonus(board, owner, "coreRemove", srcType)
}

function amountForShared(inst: CardInstance, count: number | "all" | "toLowerLevel" | "toSelfCores", leaveAtLeast: number | undefined, self?: CardInstance | null): number {
    if (count === "all") return leaveAtLeast !== undefined ? Math.max(0, inst.cores - leaveAtLeast) : inst.cores
    if (count === "toLowerLevel") {
        const level = currentLevel(inst).level
        if (level <= 1) return 0
        const lower = card(inst.cardId).levels.find((l) => l.level === level - 1)?.cores ?? null
        if (lower === null || inst.cores <= lower) return 0
        return inst.cores - lower
    }
    if (count === "toSelfCores") {
        if (!self) return 0
        const raw = Math.max(0, inst.cores - self.cores)
        return leaveAtLeast !== undefined ? Math.min(raw, Math.max(0, inst.cores - leaveAtLeast)) : raw
    }
    return leaveAtLeast !== undefined ? Math.min(count, Math.max(0, inst.cores - leaveAtLeast)) : count
}

function defaultRemoveTarget(action: RemoveCoresActionShared): NonNullable<RemoveCoresActionShared["target"]> {
    if (action.target !== undefined) return action.target
    const from = action.from
    return takesSpiritsShared(from) || takesNexusesShared(from) ? "one" : "spread"
}

export function removeCoresAchievableCountForPayShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: RemoveCoresActionShared,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): number {
    const opp = opponentOf(owner)
    const countSpec: number | "all" | "toLowerLevel" | "toSelfCores" =
        action.count === "any"
            ? "all"
            : typeof action.count === "number" && action.countCounter !== undefined
              ? countedAmountShared(board, owner, self, action.count, action.countCounter, ctx, action.countMax)
              : action.count
    if (action.from.includes("life")) {
        if (action.side === "opponent") {
            if (action.count === "any") {
                return lifeLossAllowed(board, { pid: opp, amount: board.players[opp].life, cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined })
            }
            const wanted = typeof action.downTo === "number" ? board.players[opp].life - action.downTo : typeof countSpec === "number" ? countSpec : 0
            return lifeLossAllowed(board, { pid: opp, amount: Math.max(0, wanted), cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined })
        }
        if (action.side !== "own") return 0
        if (action.count === "any") {
            return lifeLossAllowed(board, { pid: owner, amount: board.players[owner].life, cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined })
        }
        if (typeof countSpec !== "number") return 0
        return canPayLifeShared(board, owner, countSpec, self) ? board.players[owner].life : 0
    }
    const toVoidOrLife = action.to === "void" || action.to === "life"
    if (defaultRemoveTarget(action) === "self") {
        if (!self) return 0
        const own = board.players[owner]
        if (![...battlers(own), ...own.field.nexuses].some((s) => s.instanceId === self.instanceId)) return 0
        const amount = amountForShared(self, countSpec, action.leaveAtLeast, self)
        return toVoidOrLife || (action.to === "trash" && soulCoreToTrashBlocked(board, owner)) ? Math.min(amount, normalCoresOn(own, self)) : amount
    }
    const from = action.from
    const filter = { ...(action.filter ?? {}) } as unknown as ResolvedTargetFilter
    if (filter.kinds === undefined) {
        const alsoKinds = grantedTargetKinds(board, owner, self)
        if (alsoKinds !== undefined) filter.alsoKinds = alsoKinds
    }
    const side = action.side ?? "opponent"
    const pids: PlayerId[] = side === "own" ? [owner] : side === "any" ? [owner, opp] : [opp]
    const perInst: number[] = []
    let zones = 0
    for (const pid of pids) {
        const player = board.players[pid]
        const normalOnly = toVoidOrLife || (action.to === "trash" && soulCoreToTrashBlocked(board, pid))
        if (from.includes("reserve")) zones += normalOnly ? normalReserveOf(player) : player.reserve
        if (from.includes("trash")) zones += normalOnly ? normalTrashOf(player) : player.trashCores
        if (takesSpiritsShared(from)) {
            const effActor = action.taxSource ? opp : owner
            const effColors = action.taxSource ? action.taxSource.colors : srcColors
            const effType = action.taxSource ? action.taxSource.type : srcType
            const pool = from.includes("field") ? battlers(player) : fieldCandidates(player, filter)
            for (const s of pool) {
                if (!matchesTarget(board, pid, s, battlerFilterForCores(from, filter), self?.instanceId)) continue
                if (!canTakeCoresFrom(board, pid, s, effActor, effColors, effType, ctx)) continue
                const allowed = coreRemovalAllowed(
                    board,
                    {
                        ownerPid: pid,
                        target: s,
                        amount: s.cores,
                        cause: "effect",
                        actorPid: effActor,
                        sourceType: effType,
                        ...(action.to === "trash" || action.to === "void" || action.to === "life" ? {} : { toReserve: true as const }),
                    },
                    ctx?.effectSource,
                )
                perInst.push(Math.max(0, Math.min(allowed, s.cores - (action.leaveAtLeast ?? 0), ...(normalOnly ? [normalCoresOn(player, s)] : []))))
            }
        }
        if (takesNexusCandidatesShared(from, filter)) {
            for (const n of player.field.nexuses) {
                if (!matchesTarget(board, pid, n, nexusFilterForShared(from, filter), self?.instanceId)) continue
                perInst.push(normalOnly ? normalCoresOn(player, n) : n.cores)
            }
        }
    }
    if (action.targetsCounter !== undefined) {
        const n = countedAmountShared(board, owner, self, 1, action.targetsCounter, ctx)
        return perInst.filter((a) => a > 0).length >= n ? (typeof countSpec === "number" ? countSpec : 1) : 0
    }
    if (defaultRemoveTarget(action) === "one") return perInst.length > 0 ? Math.max(...perInst) : 0
    return zones + perInst.reduce((a, b) => a + b, 0)
}

function moveCoresFromSpiritPayableShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "moveCoresFromSpirit" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): boolean {
    const opp = opponentOf(owner)
    const pool = action.anySide
        ? pickAnySideCandidates(board, owner, () => true, srcColors, srcType, "coreRemove", undefined, undefined, ctx)
        : pickEnemyCandidates(board, opp, Number.POSITIVE_INFINITY, () => true, srcColors, srcType, "coreRemove", undefined, undefined, ctx)
    const need = action.exactCount ? action.maxCount : 1
    return pool.some((s) => {
        const pid = action.anySide ? (board.players.p1.field.spirits.some((x) => x.instanceId === s.instanceId) ? "p1" : "p2") : opp
        const others = targetableSpirits(board, pid, (x) => x.instanceId !== s.instanceId && !coreIntakeRefused(x, self?.instanceId), undefined, ctx)
        if (others.length === 0) return false
        const allowed = Math.min(
            action.maxCount,
            s.cores,
            coreRemovalAllowed(board, { ownerPid: pid, target: s, amount: s.cores, cause: "effect", actorPid: owner, sourceType: srcType }, ctx?.effectSource),
        )
        return allowed >= need
    })
}

// ---- 判定表 ----

export function canPayResolveShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: EffectAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): boolean {
    switch (action.type) {
        case "grandwalkerCores":
            return self !== null && canPayGrandwalkerSkill(board, owner, self, action.count, action.discount, action.exactPrintedCount, action.forTenshin === true)
        case "tenshin":
            return self !== null && board.players[owner].field.grandwalkers.some((g) => g.instanceId === self.instanceId)
        case "negateActiveMagicOrAccel":
            return true
        case "destroyGrandwalker": {
            // 候補（side の創界神ネクサス。filter に合うもの）が1つも無ければ発揮できない（takeGrandwalkerCores と同じ。BS50-XX02）
            if (action.count === undefined) return true
            const pids: PlayerId[] = action.side === "opponent" ? [opponentOf(owner)] : action.side === "own" ? [owner] : ["p1", "p2"]
            return pids.some((pid) => board.players[pid].field.grandwalkers.some((g) => matchesGrandwalkerDestroyFilter(board, pid, g, action.filter)))
        }
        case "takeGrandwalkerCores": {
            if (action.to === "self" && (self === null || coreIntakeRefused(self, self.instanceId))) return false
            if (action.to === "ownSpirit") {
                const destFilter = action.destFilter as ResolvedTargetFilter | undefined
                if (!board.players[owner].field.spirits.some((s) => !isWaiting(s) && !coreIntakeRefused(s, self?.instanceId) && (destFilter === undefined || matchesTarget(board, owner, s, destFilter, self?.instanceId)))) return false
            }
            const { matches, takeables, reserveAvail, total } = grandwalkerPaySourcesAvailable(board, owner, action, self, ctx?.effectSource)
            if (matches.length === 0 && reserveAvail <= 0) return false
            if (action.count === "all" || action.upTo === true) return total >= 1
            const need = action.countCounter !== undefined ? countedAmountShared(board, owner, self, action.count, action.countCounter, ctx) : action.count
            if (need <= 0) return false
            if (action.share === "one") return takeables.some((n) => n >= need)
            if (action.share === "spread") return total >= need
            return takeables.every((n) => n >= need)
        }
        case "placeGrandwalkerCores": {
            const need = action.count === "all" ? Infinity : action.countCounter !== undefined ? countedAmountShared(board, owner, self, action.count, action.countCounter, ctx) : action.count
            if (need < 1) return false
            const selfOk = action.orSelf === true && self !== null && !coreIntakeRefused(self)
            const matches = grandwalkerCorePlacementBlocked(board)
                ? []
                : matchingGrandwalkers(board, owner, action.pick, self).filter((m) => grandwalkerCoreCapacity(board, m.pid, m.inst) > 0 && !(action.from === "void" && grandwalkerVoidCoreGainBlocked(board, m.pid, m.inst, owner)))
            if (matches.length === 0 && !selfOk) return false
            if (action.from === "void") {
                if (action.upTo === true || action.count === "all" || selfOk) return true
                return action.share === "spread"
                    ? matches.reduce((sum, m) => sum + grandwalkerCoreCapacity(board, m.pid, m.inst), 0) >= need
                    : matches.some((m) => grandwalkerCoreCapacity(board, m.pid, m.inst) >= need)
            }
            const totalRoom = matches.reduce((sum, m) => sum + grandwalkerCoreCapacity(board, m.pid, m.inst), 0) + (selfOk ? Infinity : 0)
            const maxRoom = selfOk ? Infinity : Math.max(...matches.map((m) => grandwalkerCoreCapacity(board, m.pid, m.inst)))
            const fullRequired =
                action.share === "each"
                    ? matches.reduce((sum, m) => sum + Math.min(need, grandwalkerCoreCapacity(board, m.pid, m.inst)), 0) + (selfOk ? need : 0)
                    : action.share === "spread"
                      ? Math.min(need, totalRoom)
                      : Math.min(need, maxRoom)
            const required = action.upTo === true ? Math.min(1, fullRequired) : fullRequired
            if (required < 1) return false
            if (action.from === "ownTrash") return normalTrashOf(board.players[owner]) >= required
            if (action.from === "self") {
                if (self === null) return false
                const avail =
                    card(self.cardId).type === "nexus"
                        ? normalCoresOn(board.players[owner], self)
                        : coreRemovalAllowed(board, {
                              ownerPid: owner,
                              target: self,
                              amount: self.cores,
                              cause: "effect",
                              actorPid: owner,
                              sourceType: srcType,
                              soulMode: "normalOnly",
                          })
                return avail >= required
            }
            const p = board.players[owner]
            // Q19542：ライフの[ソウルコア]は創界神ネクサスには置けないが、orSelf の自身には置ける
            const lifePool = selfOk ? p.life : Math.max(0, p.life - (p.soulCore?.zone === "life" ? 1 : 0))
            return (
                lifePool >= required &&
                lifeLossAllowed(board, { pid: owner, amount: required, cause: "effect", actorPid: owner, sourceInstance: self ?? undefined }) >= required
            )
        }
        case "chooseActionMode":
            return (viableModeIndexesShared(board, owner, self, action, srcColors, srcType, ctx) ?? []).length > 0
        case "fireEffect": {
            if (!("trigger" in action) || action.ofSelf !== true || self === null) return false
            const level = currentLevel(self).level
            return [self, ...bravesOf(board.players[owner], self)].some((src) =>
                card(src.cardId).effects.some((e) =>
                    e.kind === "triggered" && e.trigger === action.trigger && entryActive(board, owner, src, e, level)))
        }
        case "lifeCrush": {
            if (action.count === undefined) throw new Error("lifeCrush: declared が未置換のまま解決された")
            const opp = opponentOf(owner), p = board.players[opp], count = action.countCounter !== undefined ? countedAmountShared(board, owner, self, action.count || 1, action.countCounter, ctx) : action.count
            const avail = action.dest === "void" ? Math.max(0, p.life - (p.soulCore?.zone === "life" ? 1 : 0)) : p.life
            const allowed = count > 0 ? lifeLossAllowed(board, { pid: opp, amount: count, cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined, floor: action.neverZero ? 1 : 0 }) : 0
            return count > 0 && (action.upTo ? avail >= 1 && allowed >= 1 : avail >= count && allowed >= count)
        }
        case "draw": {
            const count =
                action.countCounter !== undefined ? countedAmountShared(board, owner, self, action.count ?? 1, action.countCounter, ctx) : action.count
            const drawer = action.side === "opponent" ? opponentOf(owner) : owner
            if (handGainDenial(board, { pid: drawer, from: "deck", cause: "effect", srcColors, srcType }, ctx?.effectSource) !== null) return false
            const cap = handGainCapFor(board, { pid: drawer, from: "deck", cause: "effect", srcType }, ctx?.effectSource)
            if (cap !== undefined && !action.upTo && cap < count) return false
            return count >= 1 && deckCountOf(board.players[drawer]) >= count
        }
        case "revealOpen":
            return deckCountOf(board.players[owner]) >= 1
        case "discard":
            if (action.from === "deck") {
                const targetPid = action.side === "own" ? owner : opponentOf(owner)
                if (isEndStepLocked(board, "deckMill") || deckMillBlockedByRule(board, targetPid, targetPid !== owner)) return false
                const need = action.asMany === true || action.upTo === true ? 1 : action.count
                return need >= 1 && deckCountOf(board.players[targetPid]) >= need
            }
            return discardPayableShared(board, owner, action, srcColors, srcType, ctx)
        case "setBurstFromHand": {
            const p = board.players[owner]
            if (p.burstSet && ownBurstDiscardBlocked(board, owner)) return false
            if (timedPlayerRules(board, owner).some((r) => r.type === "noBurstSetForPid")) return false
            // from:"revealed" は直前の revealOpen でめくったカードを見るため、事前判定では成立とする
            if (action.from === "revealed") return true
            const hand = p.hand ?? []
            const cards = action.from === "tegamoto" ? p.tegamoto : action.from === "trash" ? p.trashCards : action.from === "handAndTegamoto" ? [...hand, ...p.tegamoto] : hand
            return cards.some((cardId) =>
                card(cardId).effects.some((e) => e.kind === "burst") &&
                matchesPick(cardId, action.pick, undefined, self?.cardId, board, owner),
            )
        }
        case "moveKourinOrigin":
            return action.source.from === "kourinOrigin"
                ? kourinOriginPayable(board, owner, self, ctx?.eventTarget, action.source, action.dest, srcType, self?.instanceId)
                : moveKourinOriginAddPayableShared(board, owner, self, action as MoveKourinOriginAddAction, srcType, ctx?.eventTarget)
        case "destroyBrave": {
            if (action.side === "own") {
                return self !== null && bravesOf(board.players[owner], self).some((b) => b.cardId === action.cardId)
            }
            const braveFilter = action.filter as ResolvedTargetFilter | undefined
            const kinds = action.hostKinds
            const hasHost = (pid: PlayerId): boolean => {
                const p = board.players[pid]
                const hosts = kinds
                    ? [
                          ...(kinds.includes("spirit") ? p.field.spirits : []),
                          ...(kinds.includes("ultimate") ? p.field.ultimates : []),
                          ...(kinds.includes("grandwalker") ? p.field.grandwalkers : []),
                      ]
                    : battlers(p)
                return hosts.some((sp) =>
                    bravesOf(p, sp).some((b) => braveFilter === undefined || matchesTarget(board, pid, b, braveFilter, self?.instanceId)),
                )
            }
            const opp = opponentOf(owner)
            return hasHost(opp) || (action.side === "both" && hasHost(owner))
        }
        case "removeOneOfAnyType": {
            const opp = opponentOf(owner)
            const oppPlayer = board.players[opp]
            const attempt = {
                op: "destroy" as const,
                scope: "targeted" as const,
                actorPid: owner,
                ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                ...(srcType !== undefined ? { sourceType: srcType } : {}),
                ...(self !== null ? { sourceInstanceId: self.instanceId, sourceCardId: self.cardId } : {}),
            }
            const imajinMatch = (c: CardInstance): boolean => action.imajinOnly !== true || isImajinBrave(c.cardId)
            const spiritBraves = oppPlayer.field.spirits.filter(
                (sp) =>
                    card(sp.cardId).type === "brave" &&
                    !isWaiting(sp) &&
                    imajinMatch(sp) &&
                    boardResistanceAgainst(board, opp, sp, attempt) === null &&
                    destroyDenial(
                        board,
                        {
                            cause: "effect",
                            ownerPid: opp,
                            target: sp,
                            actorPid: owner,
                            ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                            ...(srcType !== undefined ? { sourceType: srcType } : {}),
                        },
                        ctx,
                    ) === null,
            )
            const combinedBraves = nonGrandwalkerCombinedBraves(oppPlayer).filter((b) => {
                if (isWaiting(b) || !imajinMatch(b)) return false
                const hosts = battlers(oppPlayer).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === b.instanceId))
                const targets = hosts.length > 0 ? hosts : [b]
                if (targets.some((h) => boardResistanceAgainst(board, opp, h, attempt) !== null)) return false
                if (
                    hosts.some((h) =>
                        card(h.cardId).effects.some(
                            (e) => e.kind === "globalConstraint" && e.constraint.type === "combinedBraveIndestructible" && entryActive(board, opp, h, e, currentLevel(h).level),
                        ),
                    )
                ) {
                    return false
                }
                if (
                    effectSources(board, opp).some((src) =>
                        card(src.cardId).effects.some(
                            (e) =>
                                e.kind === "globalConstraint" &&
                                e.constraint.type === "ownBraveIndestructibleByOpponent" &&
                                card(b.cardId).family.includes(e.constraint.family) &&
                                entryActive(board, opp, src, e, currentLevel(src).level),
                        ),
                    )
                ) {
                    return false
                }
                return true
            })
            const need =
                action.countCounter !== undefined
                    ? countedAmountShared(board, owner, self, action.count ?? 1, action.countCounter, ctx)
                    : (action.count ?? 1)
            return need >= 1 && spiritBraves.length + combinedBraves.length >= need
        }
        case "sequence": {
            const open = action.actions.findIndex((a) => a.type === "revealOpen")
            const head = open < 0 ? action.actions : action.actions.slice(0, open + 1)
            let seqCtx = ctx
            return head.every((a, i) => {
                // 指定した個体のBP以下を破壊する形は、指定と破壊の組で成立するかを見る（PX19-01）
                if (i > 0 && a.type === "destroy" && a.filter?.maxBpAsLastTarget === true && a.budget === undefined && a.eachFilter === undefined && a.nexus !== "only") {
                    const prev = head[i - 1]
                    if (prev?.type === "designate") return designateThenDestroyPayableShared(board, owner, self, prev, a, srcColors, srcType, seqCtx)
                }
                if (i > 0 && (a.type === "destroy" || a.type === "placeCores") && a.filter?.lastTarget === true) return true
                if (i > 0 && a.type === "timedEffect" && (a.target === "lastTargets" || a.filter?.lastBpBuffTarget === true)) return true
                if (i > 0 && a.type === "if" && a.cond !== undefined && ("lastTargetMatches" in a.cond || "lastBuffed" in a.cond || ("count" in a.cond && (a.cond.count === "lastMoved" || a.cond.count === "lastDestroyedCount")))) return true
                if (
                    i > 0 &&
                    a.type === "discard" &&
                    a.from === "hand" &&
                    a.side === "own" &&
                    head.slice(0, i).some((prev) => prev.type === "draw" && prev.side !== "opponent")
                ) {
                    return canDiscardHand(board, owner)
                }
                if (i > 0 && a.type === "refresh" && a.upTo === true) return true
                const ok = canPayResolveShared(board, owner, self, a, srcColors, srcType, seqCtx)
                if (ok && a.type === "timedEffect" && a.target === "self" && a.duration === "effect") {
                    const costSet = a.content.find((c) => c.type === "cost" && c.setTo !== undefined)
                    if (costSet && costSet.type === "cost" && costSet.setTo !== undefined) {
                        seqCtx = { ...seqCtx, sourceCostOverride: costSet.setTo }
                    }
                }
                return ok
            })
        }
        case "chooseOneCost":
            return action.options.length > 0 && action.options.some((o) => canPayResolveShared(board, owner, self, o.cost, srcColors, srcType, ctx))
        case "moveSoulCore": {
            const player = board.players[owner]
            if (action.side === "opponent") return moveSoulCoreAllowedShared(board.players[owner === "p1" ? "p2" : "p1"].soulCore, action.from, action.to, undefined)
            if (!moveSoulCoreAllowedShared(player.soulCore, action.from, action.to, self?.instanceId)) return false
            if (action.to === "trash" && soulCoreToTrashBlocked(board, owner)) return false
            if (player.soulCore?.zone === "life" && (player.life < 1 || !canPayLifeShared(board, owner, 1, self))) return false
            const soul = player.soulCore
            if (soul?.zone === "instance") {
                const fromInst = battlers(player).find((s) => s.instanceId === soul.instanceId)
                if (
                    fromInst !== undefined &&
                    coreRemovalAllowed(board, {
                        ownerPid: owner,
                        target: fromInst,
                        amount: 1,
                        cause: "effect",
                        actorPid: owner,
                        sourceType: srcType,
                        soulMode: "soulOnly",
                    }) < 1
                ) {
                    return false
                }
            }
            if (!moveSoulCoreFromFilterOkShared(board, owner, self, action.fromFilter)) return false
            if (action.to !== "instance") return true
            return moveSoulCoreDestinationCandidatesShared(board, owner, self, action).length > 0
        }
        case "timedEffect": {
            if (action.content.length > 0 && action.content.every((c) => c.type === "symbolAdd" && c.countCounter !== undefined)) {
                const anyPositive = action.content.some((c) => {
                    if (c.type !== "symbolAdd" || c.countCounter === undefined) return false
                    const raw = countedAmountShared(board, owner, self, c.count ?? 1, c.countCounter, ctx)
                    const capped = c.countMax !== undefined ? Math.min(raw, c.countMax) : raw
                    return capped > 0
                })
                if (!anyPositive) return false
            }
            if (action.grandwalkerTarget !== undefined) return matchingGrandwalkers(board, owner, action.grandwalkerTarget, self).length > 0
            if (action.target === "self" || action.target === "braveHost") return self !== null
            if (action.target === "lastBuffed" || action.target === "lastTargets" || action.target === "nextAttack") return false
            if (action.target === "event") return ctx?.eventTarget !== undefined ? findBattlerOnBoard(board, ctx.eventTarget) !== null : true
            if (action.content.every((c) => c.type === "playerRule" || c.type === "battleLock" || c.type === "braveBpBonusZero" || c.type === "braveCostAs" || c.type === "trashCoreReturnCap" || c.type === "trashCoreReturnMinus" || c.type === "lifeDamageCoresTo" || c.type === "sourceEffectCoresToTrash" || c.type === "magicRepeat" || (c.type === "coresProtected" && "scope" in c && c.scope === "allField"))) return true
            const filter = { ...(action.filter ?? {}) } as unknown as ResolvedTargetFilter
            if (filter.kinds === undefined) {
                const alsoKinds = grantedTargetKinds(board, owner, self)
                if (alsoKinds !== undefined) filter.alsoKinds = alsoKinds
            }
            const pids = action.side === "own" ? [owner] : action.side === "both" ? [owner, opponentOf(owner)] : [opponentOf(owner)]
            if (nexusRuleZone(board.players[owner], action.content) !== undefined) {
                const need = typeof action.count === "number" ? Math.max(1, action.count) : 1
                const found = pids.reduce(
                    (n, pid) => n + nexusRuleZone(board.players[pid], action.content)!.filter((nx) => matchesTarget(board, pid, nx, filter, self?.instanceId)).length,
                    0,
                )
                return found >= need
            }
            const need = typeof action.count === "number" ? Math.max(1, action.count) : 1
            const found = pids.reduce(
                (n, pid) =>
                    n +
                    (pid === owner
                        ? fieldCandidates(board.players[pid], filter).filter((s) => matchesTarget(board, pid, s, filter, self?.instanceId)).length
                        : pickEnemyCandidates(
                              board,
                              pid,
                              Number.POSITIVE_INFINITY,
                              (s) => matchesTarget(board, pid, s, filter, self?.instanceId),
                              srcColors,
                              srcType,
                              "other",
                              filter,
                              undefined,
                              ctx,
                          ).length),
                0,
            )
            return found >= need
        }
        case "bpMinus": {
            const opp = opponentOf(owner)
            const filter = { ...(action.filter ?? {}) } as unknown as ResolvedTargetFilter
            if (filter.kinds === undefined) {
                const alsoKinds = grantedTargetKinds(board, owner, self)
                if (alsoKinds !== undefined) filter.alsoKinds = alsoKinds
            }
            if (action.all) {
                return targetableSpirits(board, opp, (s) => matchesTarget(board, opp, s, filter, self?.instanceId), filter, ctx).length > 0
            }
            const need = action.countCounter !== undefined ? countedAmountShared(board, owner, self, 1, action.countCounter, ctx) : (action.count ?? 1)
            if (need <= 0) return false
            return (
                pickEnemyCandidates(board, opp, Number.POSITIVE_INFINITY, (s) => matchesTarget(board, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter, undefined, ctx)
                    .length >= need
            )
        }
        case "destroy": {
            if (action.budget) return budgetDestroyHasTargetShared(board, owner, self?.instanceId, action, srcColors, srcType, ctx)
            if (action.target === "self") {
                return self !== null && [...battlers(board.players[owner]), ...nexusInstances(board.players[owner])].some((s) => s.instanceId === self.instanceId)
            }
            // 「N体まで」は候補1体で成立する（P19-16 の50体まで。return の upTo と同じ）
            const need = action.upTo === true ? 1 : typeof action.count === "number" ? action.count : 1
            if (action.nexus === "only") return action.count === "any" || destroyNexusCandidateCountForPay(board, owner, action, srcType, ctx) >= need
            return action.count === "any" || destroyCandidateCountForPay(board, owner, self?.instanceId, action, srcColors, srcType, ctx) >= need
        }
        case "return": {
            if (action.to === "tegamoto") {
                if (action.target === "self") {
                    return (
                        self !== null &&
                        battlers(board.players[owner]).some((s) => s.instanceId === self.instanceId) &&
                        bounceDenial(board, owner, self, "tegamoto", true, ctx?.effectSource) === null
                    )
                }
                const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
                const need = action.upTo === true ? 1 : action.count
                if (action.side === "own") return ownSideBounceCandidates(board, owner, self?.instanceId, filter, "tegamoto", ctx).length >= need
                const opp = opponentOf(owner)
                return pickEnemyCandidates(board, opp, Infinity, (s) => matchesTarget(board, opp, s, filter, self?.instanceId), srcColors, srcType, "bounce", filter, action.pierce, ctx).length >= need
            }
            if (action.to === "trash") {
                return (
                    self !== null &&
                    battlers(board.players[owner]).some((s) => s.instanceId === self.instanceId) &&
                    bounceDenial(board, owner, self, "trash", true, ctx?.effectSource) === null
                )
            }
            if (action.to !== "hand") {
                if ((action.to === "deckBottom" || action.to === "deckTop") && action.target === "self") {
                    return (
                        self !== null &&
                        battlers(board.players[owner]).some((s) => s.instanceId === self.instanceId) &&
                        bounceDenial(board, owner, self, action.to, true, ctx?.effectSource) === null
                    )
                }
                // 相手のバーストをデッキの下に戻すコスト（BS43-CP02-4）。クライアント側はセット有無だけ見える
                if (action.to === "deckBottom" && action.target === "opponentBurst") {
                    const oppPlayer = board.players[opponentOf(owner)] as { burst?: string | null; burstSet?: boolean }
                    return "you" in board ? oppPlayer.burstSet === true : oppPlayer.burst !== null && oppPlayer.burst !== undefined
                }
                // ownSpirits カウンタは数えた体数どおり戻せること（0体なら発揮できない。BS48-XX02・BSC32-018-e2）。記録カウンタ（lastGrandwalkerCores 等）は支払い前は0なので従来どおり1体で判定（BS47-083）
                const need = action.upTo === true ? 1 : "countCounter" in action && boardCountableOwnSpirits(action.countCounter) !== null ? countedAmountShared(board, owner, self, typeof action.count === "number" ? action.count : 1, action.countCounter, ctx, action.to === "deckBottom" ? action.countMax : undefined) : typeof action.count === "number" ? action.count : 1
                return need >= 1 && returnToDeckTopCandidateCountForPay(board, owner, self?.instanceId, action, srcColors, srcType, ctx) >= need
            }
            if (action.costBudget !== undefined) return true
            if (action.target === "self") {
                if (self === null) return false
                if (board.players[owner].field.nexuses.some((n) => n.instanceId === self.instanceId)) return true
                return (
                    battlers(board.players[owner]).some((s) => s.instanceId === self.instanceId) &&
                    bounceDenial(board, owner, self, "hand", true, ctx?.effectSource) === null
                )
            }
            if (action.target === "selfBrave") return self !== null && (self.braveRefs?.length ?? 0) >= 1
            if (action.target === "ownBrave") return ownBraveCandidates(board, owner, self, action.filter).length >= (action.count ?? 1)
            if (action.target === "destroyedGroup") return (action.destroyedGroupIds?.length ?? 0) > 0 // 同時破壊グループ（BS48-10thX02。場の候補では数えない）
            const need = action.upTo === true ? 1 : action.countCounter !== undefined ? countedAmountShared(board, owner, self, action.count ?? 1, action.countCounter, ctx) : (action.count ?? 1)
            return returnToHandCandidateCountForPay(board, owner, self?.instanceId, action, srcColors, srcType, ctx) >= need
        }
        case "returnToBurst": {
            if (board.players[owner].burstSet) return false
            if (action.target === "self") {
                return (
                    self !== null &&
                    battlers(board.players[owner]).some((s) => s.instanceId === self.instanceId) &&
                    bounceDenial(board, owner, self, "burst", true, ctx?.effectSource) === null
                )
            }
            const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
            return (
                board.players[owner].field.spirits.filter(
                    (s) => matchesTarget(board, owner, s, filter, self?.instanceId) && bounceDenial(board, owner, s, "burst", true, ctx?.effectSource) === null,
                ).length >= (action.count ?? 1)
            )
        }
        case "removeCores": {
            if (action.count === "any") return true
            const achievable = removeCoresAchievableCountForPayShared(board, owner, self, action, srcColors, srcType, ctx)
            if (typeof action.count !== "number") {
                const min = action.count === "all" && action.minCount !== undefined ? action.minCount : 1
                const spirits = board.players[action.side === "own" ? owner : opponentOf(owner)].field.spirits.length
                return achievable >= min && (action.targets === undefined || spirits >= action.targets)
            }
            const need =
                (action.countCounter !== undefined ? countedAmountShared(board, owner, self, action.count, action.countCounter, ctx, action.countMax) : action.count) +
                removeCoresKyokaBonusShared(board, owner, action, srcType, self)
            return achievable >= need
        }
        case "exhaust": {
            if (action.target === "self") return self !== null && !self.isRested && !costExhaustLocked(board, owner, self)
            if (action.count === "any") return true
            if (action.fieldMagicOnly) {
                const filter = action.filter as unknown as ResolvedTargetFilter | undefined
                return (
                    board.players[owner].field.magics.filter(
                        (m) => !m.isRested && (filter === undefined || matchesTarget(board, owner, m, filter, self?.instanceId)),
                    ).length >= (action.count ?? 1)
                )
            }
            if (action.nexusOnly) {
                const filter = action.filter as unknown as ResolvedTargetFilter | undefined
                const player = board.players[owner]
                const gws = action.excludeGrandwalkerIds ? player.field.grandwalkers.filter((n) => !action.excludeGrandwalkerIds!.includes(n.instanceId)) : player.field.grandwalkers
                const pool = action.grandwalkerOnly ? gws : action.includeGrandwalker ? [...player.field.nexuses, ...gws] : player.field.nexuses
                return (
                    !hasNexusEffectImmunity(board, owner, srcType, ctx?.effectSource?.extraSourceTypes, ctx?.effectSource?.burst) &&
                    canExhaustNexus(board, owner) &&
                    pool.filter((n) => !n.isRested && (filter === undefined || matchesTarget(board, owner, n, filter, self?.instanceId))).length >= (action.count ?? 1)
                )
            }
            if (action.side === "own") {
                const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
                const count = fieldCandidates(board.players[owner], filter).filter(
                    (s) => !s.isRested && !costExhaustLocked(board, owner, s) && matchesTarget(board, owner, s, filter, self?.instanceId),
                ).length
                return count >= (action.count ?? 1)
            }
            return canPayEnemyExhaustShared(board, owner, self, action, srcColors, srcType, ctx, false)
        }
        case "heavyExhaust":
            return canPayEnemyExhaustShared(board, owner, self, action, srcColors, srcType, ctx, true)
        case "refreshGrandwalkers":
            return matchingGrandwalkers(board, owner, action.pick, self).some((m) => !refreshBlocked(board, m.pid, m.inst, srcType))
        case "refresh": {
            const refreshable = (s: CardInstance) => srcType === undefined || !refreshBlockedByRule(board, owner, s, { by: "effect", sourceType: srcType })
            if (action.filter?.lastTarget === true) return true
            if (action.target === "self") return self !== null && refreshByEffectDenial(board, owner, self, srcType, action.pierce) === null
            if (action.eventTargetOnly) {
                return ctx?.eventTarget !== undefined && board.players[owner].field.spirits.some((s) => s.instanceId === ctx.eventTarget && refreshByEffectDenial(board, owner, s, srcType) === null)
            }
            if (action.all) {
                const ids = (action.filter as { instanceIn?: string[] } | undefined)?.instanceIn
                if (ids !== undefined) {
                    return battlers(board.players[owner]).some((s) => ids.includes(s.instanceId) && s.isRested && refreshable(s))
                }
                const filter = normalizeFilterForPay(board, owner, self, action)
                if (filter === SELF_REQUIRED) return false
                return targetableSpirits(board, owner, (s) => s.isRested && matchesTarget(board, owner, s, filter, self?.instanceId), filter, ctx).some(refreshable)
            }
            const filter = normalizeFilterForPay(board, owner, self, action)
            if (filter === SELF_REQUIRED) return false
            const candidates = targetableSpirits(board, owner, (s) => matchesTarget(board, owner, s, filter, self?.instanceId), filter, ctx).filter(
                (s) => s.instanceId !== ctx?.excludedInstanceId && refreshable(s),
            )
            return ctx?.excludedInstanceId !== undefined && typeof action.count === "number" ? candidates.length >= action.count : candidates.length > 0
        }
        case "placeCores": {
            if (!isLegacyPlaceCoresShared(action)) return gatherPayableShared(board, owner, self, action as PlaceCoresGatherAction)
            const downToNeed = action.from === "life" && action.downTo !== undefined ? board.players[owner].life - action.downTo : undefined
            if (downToNeed !== undefined && (downToNeed <= 0 || !canPayLifeShared(board, owner, downToNeed, self))) return false
            const need =
                action.upTo === true
                    ? 0
                    : downToNeed !== undefined
                      ? downToNeed
                      : action.to === "life" && action.fillTo !== undefined
                        ? Math.max(0, action.fillTo - board.players[owner].life)
                        : action.countCounter !== undefined && typeof action.count === "number"
                          ? countedAmountShared(board, owner, self, action.count, action.countCounter, ctx, action.countMax)
                          : typeof action.count === "number"
                            ? action.count
                            : 1
            if (need > 0 && coreGainAllowedShared(board, { pid: owner, from: action.from as string, to: gainToShared(action.to), count: need, srcType, srcColors }, ctx) < need) {
                return false
            }
            if (action.to === "spirit" || action.to === "nexus") {
                if (action.target === "self") {
                    if (!self) return false
                    if (![...battlers(board.players[owner]), ...nexusInstances(board.players[owner])].some((s) => s.instanceId === self.instanceId)) return false
                } else {
                    const candidates = placeCoresPoolCandidatesShared(board, owner, self, action)
                    if (candidates === SELF_REQUIRED || candidates.length < (action.target === "all" ? 1 : (action.targets ?? 1))) return false
                }
            }
            if (action.from === "life" && downToNeed === undefined) {
                if (need > 0 && (board.players[owner].life < need || !canPayLifeShared(board, owner, need, self))) return false
            }
            if (action.from === "reserve" || action.from === "trash" || action.from === "self" || action.from === "field") {
                if (need > 0 && typeof action.count === "number" && availableFromSourceShared(board, owner, action.from, self, srcType, undefined, canMoveSoulFromZoneShared(action, board, owner)) < action.count) {
                    return false
                }
            }
            return true
        }
        case "summon":
            if (action.from !== "hand") return false
            return summonFromHandPayableShared(board, owner, self, action, ctx)
        case "moveCards":
            return moveCardsPayableShared(board, owner, self, action, srcType, srcColors, ctx)
        case "moveCoresFromSpirit":
            return moveCoresFromSpiritPayableShared(board, owner, self, action, srcColors, srcType, ctx)
        case "skipBpCompare":
        case "endBattle":
            return board.battle !== null
        case "extraTurnAfterThis":
            return true
        case "discardAndFireSummonAsSkill":
            return true
        case "swapOpponentSteps":
        case "mirrorNextOpponentSteps":
            return true
        case "activateBurstIgnoringCondition":
            return canActivateBurstIgnoringConditionShared(board, owner, action, ctx?.burstBlocked, self)
        case "negateOpponentEffectsOnOwnOne":
            return board.players[owner].field.spirits.length + board.players[owner].field.ultimates.length > 0
        case "magicFreeUseFromHandOrTegamoto":
            return magicFreeUseCandidates(board, owner, action).all.length > 0
        case "useChangeFree": {
            const cards = action.from === "hand" ? (board.players[owner].hand ?? []) : action.from === "kourinOrigin" ? (self?.kourinOrigins ?? []) : []
            return cards.some((id) => {
                if (zoneSpiritEffectsDisabled(board, id)) return false
                if (!card(id).effects.some((e) => e.kind === "handActivated" && isChangeEntry(e))) return false
                if (action.from === "hand" && handCardBanned(board, owner, id) !== null) return false
                return matchesPick(id, action.pick, undefined, self?.cardId, board, owner)
            })
        }
        case "excludeDeckAndTrash":
            return deckCountOf(board.players[owner]) >= action.deckRemaining
        case "returnLastUsedMagicToHand":
            return true
        case "trashReturnToHandInternal": {
            if (handGainDenial(board, { pid: owner, from: "trash", cause: "effect", srcColors, cardId: action.cardId }, ctx?.effectSource) !== null) return false
            const cardName = card(action.cardId).name
            return board.players[owner].trashCards.some((id) => (action.matchByName ? card(id).name === cardName : id === action.cardId))
        }
        case "peekOpponentBurst":
            return board.players[owner === "p1" ? "p2" : "p1"].burstSet
        case "designate":
            return designatePayableShared(board, owner, self, action, srcColors, srcType, ctx)
        default:
            return false
    }
}

// 相手を疲労／重疲労させる pay の共通判定。heavy=true は重疲労（!heavyRested・耐性・疲労しない・疲労禁止をすべて見る。疲労状態の相手も重疲労の対象になる＝server の heavyExhaustHandler と同じ）
function canPayEnemyExhaustShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "exhaust" | "heavyExhaust" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx: PayJudgeContext | undefined,
    heavy: boolean,
): boolean {
    let need: number
    if (action.type === "heavyExhaust") {
        need = action.all
            ? 1
            : action.countCounter !== undefined
              ? countedAmountShared(board, owner, self, action.count ?? 1, action.countCounter, ctx)
              : (action.count ?? 1)
    } else {
        const baseCount = typeof action.count === "number" ? action.count : 1
        need = action.countFromBofu
            ? self
                ? bofuCountFor(board, owner, self)
                : 0
            : (action.countCounter !== undefined ? countedAmountShared(board, owner, self, baseCount, action.countCounter, ctx) : baseCount) +
              (action.anySide || action.nexus || action.all ? 0 : kyokaBonus(board, owner, "exhaust", srcType))
    }
    if (need <= 0) return false
    const filter = heavy ? normalizeFilterForPay(board, owner, self, action) : ((action.filter ?? {}) as unknown as ResolvedTargetFilter)
    if (filter === SELF_REQUIRED) return false
    const opp = opponentOf(owner)
    const pierce = action.type === "heavyExhaust" ? (action.pierce ?? undefined) : action.pierce
    const pred = (s: CardInstance) =>
        (!heavy || (!s.heavyRested && (pierces(pierce, null) || !isExhaustImmuneOnBoard(board, opp, s, srcType)))) &&
        !costExhaustLocked(board, opp, s) &&
        matchesTarget(board, opp, s, filter, self?.instanceId)
    const candidates = heavy
        ? pickEnemyCandidates(board, opp, Number.POSITIVE_INFINITY, pred, srcColors, srcType, "exhaust", filter, pierce, ctx)
        : fieldCandidates(board.players[opp], filter).filter(pred)
    const grandwalkers = action.type === "heavyExhaust" && action.alsoGrandwalkers
        ? heavyExhaustableGrandwalkers(board, opp, (g) => boardResistanceAgainst(board, opp, g, { op: "exhaust", scope: "targeted", actorPid: owner, ...(srcType ? { sourceType: srcType } : {}), ...(srcColors ? { sourceColors: srcColors } : {}), ...(pierce ? { pierce } : {}) }) !== null)
        : []
    return candidates.length + grandwalkers.length >= need
}

const UNPAYABLE_REASONS_SHARED: Partial<Record<EffectAction["type"], string>> = {
    draw: "ドローできるデッキの枚数がない",
    discard: "破棄できるカードが足りない",
    skipBpCompare: "バトル中ではない",
    moveKourinOrigin: "煌臨元カードが足りない",
    timedEffect: "指定できるスピリットがいない",
    destroy: "破壊するスピリットがいない",
    heavyExhaust: "重疲労させる対象がいない",
    moveSoulCore: "移せる[ソウルコア]がない",
    return: "デッキに戻すカードがない",
    removeCores: "移せるコアが足りない",
    moveCoresFromSpirit: "コアを移動できる相手のスピリットがいない",
    placeCores: "置けるコアが足りない",
    refresh: "回復させる対象がいない",
    refreshGrandwalkers: "回復させる創界神ネクサスがない",
    summon: "バーストのカードを召喚できない",
    destroyBrave: "破壊できる合体中のブレイヴがいない",
    removeOneOfAnyType: "破壊できる相手のブレイヴがいない",
    magicFreeUseFromHandOrTegamoto: "コストを支払わずに使用できるマジックカードがない",
    useChangeFree: "使用できる【チェンジ】がない",
    bpMinus: "指定できるスピリットがいない",
    endBattle: "バトル中ではない",
    negateOpponentEffectsOnOwnOne: "指定できるスピリットがいない",
    excludeDeckAndTrash: "デッキの枚数が足りない",
    grandwalkerCores: "ボイドに置くコアが足りない",
    takeGrandwalkerCores: "創界神ネクサスのコアが足りない",
    placeGrandwalkerCores: "コアを置ける創界神ネクサスがない",
    chooseActionMode: "発揮できる効果がない",
    revealOpen: "デッキにオープンできるカードがない",
}

function destroyUnpayableReasonShared(a: Extract<EffectAction, { type: "destroy" }>): string {
    if (a.target === "self") return "このスピリットがフィールドにいない"
    return a.nexus === "only" ? "破壊するネクサスがない" : "破壊するスピリットがいない"
}

function summonUnpayableReasonShared(action: Extract<EffectAction, { type: "summon"; from: "hand" }>): string {
    const zones = summonZones(action)
        .map((z) => (z === "hand" ? "手札" : z === "tegamoto" ? "手元" : "トラッシュ"))
        .join("/")
    return `${zones}に召喚できるカードがない`
}

function moveCardsUnpayableReasonShared(a: MoveCardsAction): string {
    const zone = a.from === "hand" ? "手札" : a.from === "trash" ? "トラッシュ" : a.from === "tegamoto" ? "手元" : a.from === "tegamotoFaceDown" ? "裏向きの手元" : "オープンしたカード"
    if (a.dest === "trash") return `${zone}に破棄できるカードがない`
    if (a.dest === "excluded") return `${zone}に除外できるカードがない`
    if (a.dest === "summon") return `${zone}に召喚できるカードがない`
    if (a.dest === "hand") return `${zone}に回収できるカードがない`
    if (a.dest === "deckTop" || a.dest === "deckBottom") return `${zone}にデッキへ戻せるカードがない`
    if (a.dest === "fieldMagic" || a.dest === "kimeraCards") return `${zone}にフィールドへ置けるカードがない`
    return `${zone}に動かせるカードがない`
}

export function unpayableReasonShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: EffectAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): string | null {
    if (canPayResolveShared(board, owner, self, action, srcColors, srcType, ctx)) return null
    if (action.type === "sequence") {
        for (const a of action.actions) {
            const r = unpayableReasonShared(board, owner, self, a, srcColors, srcType, ctx)
            if (r !== null) return r
        }
    }
    if (action.type === "chooseOneCost") {
        for (const o of action.options) {
            const r = unpayableReasonShared(board, owner, self, o.cost, srcColors, srcType, ctx)
            if (r !== null) return r
        }
        return "コストを支払えない"
    }
    if (action.type === "exhaust") {
        if (action.target === "self") return "このスピリットが疲労している"
        if (action.fieldMagicOnly) return "疲労させられる自分のフィールドのマジックカードがない"
        if (action.nexusOnly) return "疲労させられる自分のネクサスがない"
        return action.side === "own" ? "疲労させられる自分のスピリットがいない" : "疲労させられる相手のスピリットが指定数いない"
    }
    if (action.type === "moveCards") return moveCardsUnpayableReasonShared(action)
    if (action.type === "destroy") return destroyUnpayableReasonShared(action)
    if (action.type === "return" && action.to === "hand") return "手札に戻すスピリットがいない"
    if (action.type === "summon" && action.from === "hand") return summonUnpayableReasonShared(action)
    return UNPAYABLE_REASONS_SHARED[action.type] ?? "条件を満たさない"
}

// ---- judgePay ----

function needsPaidDestination(then: EffectAction): boolean {
    const filter = (then as { filter?: TargetFilter }).filter
    return filter?.maxBpOfPaidDestination === true || filter?.paidDestination === true
}

function bindPaidDestination(then: EffectAction, instanceId: string): EffectAction {
    const filter: TargetFilter = { ...(then as { filter?: TargetFilter }).filter }
    if (filter.maxBpOfPaidDestination === true) {
        delete filter.maxBpOfPaidDestination
        filter.maxBpOfInstance = instanceId
    }
    if (filter.paidDestination === true) {
        delete filter.paidDestination
        filter.instanceIn = filter.instanceIn === undefined ? [instanceId] : filter.instanceIn.filter((id) => id === instanceId)
    }
    return { ...then, filter } as EffectAction
}

function needsPaidSource(then: EffectAction): boolean {
    return (then as { filter?: TargetFilter }).filter?.maxCostOfPaidSource === true
}

function bindPaidSourceCost(then: EffectAction, maxCost: number): EffectAction {
    const filter: TargetFilter = { ...(then as { filter?: TargetFilter }).filter }
    if (filter.maxCostOfPaidSource === true) {
        delete filter.maxCostOfPaidSource
        const prevMax = filter.cost?.max
        filter.cost = { ...filter.cost, max: prevMax === undefined ? maxCost : Math.min(prevMax, maxCost) }
    }
    return { ...then, filter } as EffectAction
}

function needsPaidSpirit(then: EffectAction): boolean {
    return (
        (then.type === "destroy" && then.budget?.atLeast === "paidCost") ||
        (then.type === "placeCores" && then.from === "paidSpirit") ||
        (then.type === "activateBurstIgnoringCondition" && (then.filter?.maxCostAsPaid === true || then.filter?.sameColorAsPaid === true)) ||
        (then.type === "moveCards" && then.pick?.exactColorAsPaid === true)
    )
}

// ソウルコアの原始の移動（数値と所在だけ。ログ・誘発は出さない）
function moveSoulCorePrimitiveShared(player: BoardPlayer, to: SoulCoreLocation, board: Board, owner: PlayerId): void {
    const from = player.soulCore
    if (!from) return
    const dec = (loc: SoulCoreLocation): void => {
        if (loc.zone === "reserve") player.reserve -= 1
        else if (loc.zone === "trash") player.trashCores -= 1
        else if (loc.zone === "life") player.life -= 1
        else if (loc.zone === "instance") {
            const inst = findOwnInstance(board, owner, loc.instanceId)
            if (inst) {
                inst.cores -= 1
                delete inst.soulCoreOn
            }
        }
    }
    const inc = (loc: SoulCoreLocation): void => {
        if (loc.zone === "reserve") player.reserve += 1
        else if (loc.zone === "trash") player.trashCores += 1
        else if (loc.zone === "life") player.life += 1
        else if (loc.zone === "instance") {
            const inst = findOwnInstance(board, owner, loc.instanceId)
            if (inst) {
                inst.cores += 1
                inst.soulCoreOn = true
            }
        }
    }
    dec(from)
    player.soulCore = to
    inc(to)
}

function paidDestinationOkShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    cost: EffectAction,
    then: EffectAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): boolean {
    if (cost.type !== "moveSoulCore" || cost.to !== "instance") return false
    const original = board.players[owner].soulCore
    if (!original) return false
    if (ctx?.refreshContinuous) {
        // サーバー：実盤面で仮に移して継続効果を作り直し、finally で必ず戻す（従来と同じ）
        return moveSoulCoreDestinationCandidatesShared(board, owner, self, cost).some((dest) => {
            try {
                moveSoulCorePrimitiveShared(board.players[owner], { zone: "instance", instanceId: dest.instanceId }, board, owner)
                ctx.refreshContinuous!(board)
                return canPayResolveShared(board, owner, self, bindPaidDestination(then, dest.instanceId), srcColors, srcType, ctx)
            } finally {
                moveSoulCorePrimitiveShared(board.players[owner], original, board, owner)
                ctx.refreshContinuous!(board)
            }
        })
    }
    // クライアント：GameView を汚さないよう写しで仮に移す（コア数・所在から Lv/BP は再計算される）
    const clone = structuredClone(board) as Board
    const cloneSelf = self ? (findOwnInstance(clone, owner, self.instanceId) ?? self) : null
    return moveSoulCoreDestinationCandidatesShared(clone, owner, cloneSelf, cost).some((dest) => {
        const player = clone.players[owner]
        const before = player.soulCore
        if (!before) return false
        moveSoulCorePrimitiveShared(player, { zone: "instance", instanceId: dest.instanceId }, clone, owner)
        try {
            return canPayResolveShared(clone, owner, cloneSelf, bindPaidDestination(then, dest.instanceId), srcColors, srcType, ctx)
        } finally {
            moveSoulCorePrimitiveShared(player, before, clone, owner)
        }
    })
}

function narrowCostByLastRecordShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: PayAction,
    cost: EffectAction,
): EffectAction | "none" | null {
    const then = action.then
    if (then.type === "destroy" && typeof then.budget?.atLeast === "number") {
        if (cost.type !== "destroy" || cost.side !== "own") return null
        const oppSpirits = board.players[opponentOf(owner)].field.spirits
        if (oppSpirits.length === 0) return "none"
        const sum = oppSpirits.reduce((s, sp) => s + instBaseCost(sp), 0)
        return { ...cost, filter: { ...cost.filter, cost: { ...cost.filter?.cost, max: sum } } }
    }
    if (then.type !== "destroy" || then.side === "own" || then.filter === undefined) return null
    const same = then.filter.sameCostAsLast === true
    if (!same && then.filter.maxCostAsLast !== true) return null
    const opp = opponentOf(owner)
    const oppTargets = then.filter.kinds?.includes("ultimate") ? [...board.players[opp].field.spirits, ...board.players[opp].field.ultimates] : board.players[opp].field.spirits
    const costs = oppTargets
        .filter((s) => matchesTarget(board, opp, s, then.filter as unknown as ResolvedTargetFilter, self?.instanceId))
        .map((s) => instBaseCost(s))
    if (costs.length === 0) return "none"
    const axis = same ? { in: [...new Set(costs)] } : { min: Math.min(...costs) }
    if (cost.type === "destroy" && cost.side === "own") {
        return { ...cost, filter: { ...cost.filter, cost: { ...cost.filter?.cost, ...axis } } }
    }
    return null
}

function coreCostVanishesSelfShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance,
    cost: EffectAction,
    ctx?: PayJudgeContext,
): boolean {
    if (cost.type === "moveSoulCore") {
        return soulCoreOnInstance(board.players[owner], self.instanceId) && self.cores - 1 < instMinLevelCores(self)
    }
    if (cost.type === "removeCores" && cost.target === "self" && cost.side === "own") {
        if (cost.count === "all") return true
        if (typeof cost.count === "number") {
            const need = cost.countCounter !== undefined ? countedAmountShared(board, owner, self, cost.count, cost.countCounter, ctx) : cost.count
            return self.cores - need < instMinLevelCores(self)
        }
    }
    return false
}

function soulCoreToTrashTreatedAsPaidShared(board: Board, owner: PlayerId, self: CardInstance | null, cost: EffectAction): boolean {
    if (cost.type !== "moveSoulCore" || cost.to !== "trash" || self === null) return false
    const c = card(self.cardId)
    if (instKind(self) !== "spirit") return false
    return timedPlayerRules(board, owner).some((r) => r.type === "treatSoulCorePaidToTrashForPid" && c.name.includes(r.nameContains))
}

function anyCapacityShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    cost: EffectAction,
    ctx?: PayJudgeContext,
): number | undefined {
    if (cost.type === "removeCores" && cost.count === "any") {
        return removeCoresAchievableCountForPayShared(board, owner, self, cost, undefined, undefined, ctx)
    }
    if (cost.type === "moveCards" && cost.upTo && typeof cost.count === "number" && cost.from === "hand" && cost.dest === "trash") {
        if (!canDiscardHand(board, owner)) return 0
        return Math.min(cost.count, moveCardCandidatesShared(board, owner, cost, undefined, self?.cardId, ctx).length)
    }
    if (cost.type === "moveCards" && cost.count === "all" && cost.upTo) {
        if (cost.from === "hand" && cost.dest === "trash" && !canDiscardHand(board, owner)) return 0
        return moveCardCandidatesShared(board, owner, cost, undefined, self?.cardId, ctx).length
    }
    if (cost.type === "return" && cost.to === "deckBottom" && cost.count === "any" && cost.side === "own") {
        const candidates = ownSideBounceCandidates(board, owner, self?.instanceId, (cost.filter ?? {}) as unknown as ResolvedTargetFilter, "deckTop", ctx).length
        return Math.min(candidates, deckCountOf(board.players[owner]))
    }
    if (cost.type === "destroy" && cost.side === "own" && cost.count === "any") {
        return ownSideDestroyCandidates(board, owner, self?.instanceId, (cost.filter ?? {}) as unknown as ResolvedTargetFilter, ctx).length
    }
    return undefined
}

export function judgePayShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: PayAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
    skipThen = false,
): { cost: EffectAction; reason: string | null } {
    let c: EffectAction = action.cost.type === "destroy" && action.cost.nexus === "only" ? { ...action.cost, asCost: true } : action.cost
    if (c.type === "grandwalkerCores" && containsTenshinAction(action.then)) c = { ...c, forTenshin: true }
    const narrowed = narrowCostByLastRecordShared(board, owner, self, action, c)
    if (narrowed !== null) {
        if (narrowed === "none") {
            return { cost: c, reason: action.then.type === "activateBurstIgnoringCondition" ? "発動できるバーストがない" : "破壊する相手のスピリットがいない" }
        }
        c = narrowed
        skipThen = true
    }
    if (action.costOnly) skipThen = true
    if (action.cost.type === "revealOpen") skipThen = true
    const soulPaidAsIf = soulCoreToTrashTreatedAsPaidShared(board, owner, self, c)
    const kaihouPaidAsIf = kaihouCoreTreatedAsPaid(board, owner, c)
    const soulRewrite = !soulPaidAsIf && isSelfSoulCoreToTrashCost(c) ? selfSoulCoreToTrashRewriteOption(board, owner, self) : null
    const canPaySoulRewrite = soulRewrite !== null && canPayRewrittenSoulCoreCost(board, owner, soulRewrite.payCost)
    if (soulPaidAsIf || kaihouPaidAsIf) {
        // コアを置いたものとして扱うのでコストの成立判定は不要
    } else if (isReserveTollShared(c)) {
        const assist = effectCostDiscountNexusShared(board, owner, self?.cardId)
        if (costPayPlan(board, owner, Math.max(0, c.count - (assist?.amount ?? 0)), undefined, false) === null) {
            return { cost: c, reason: UNPAYABLE_REASONS_SHARED.removeCores ?? "コアが足りない" }
        }
    } else {
        const costReason = unpayableReasonShared(board, owner, self, c, srcColors, srcType, ctx)
        if (costReason !== null && !canPaySoulRewrite) return { cost: c, reason: costReason }
    }
    if (!skipThen && !soulPaidAsIf && !kaihouPaidAsIf && !canPaySoulRewrite && self && coreCostVanishesSelfShared(board, owner, self, c, ctx) && (action.then.type === "renjin" || ("target" in action.then && action.then.target === "self"))) {
        return { cost: c, reason: "効果を受けるこのスピリットが消滅する" }
    }
    if (!skipThen && !soulPaidAsIf && !kaihouPaidAsIf && !canPaySoulRewrite && self && action.thenLevels !== undefined) {
        const delta = c.type === "moveSoulCore" && soulCoreOnInstance(board.players[owner], self.instanceId) ? 1 : 0
        const lvAfter = currentLevel({ ...self, cores: Math.max(0, self.cores - delta) }).level
        if (!action.thenLevels.includes(lvAfter)) {
            return { cost: c, reason: "コストを支払うと効果を発揮できるLvを満たさなくなる" }
        }
    }
    if (needsPaidDestination(action.then) && !skipThen) {
        const ok = paidDestinationOkShared(board, owner, self, c, action.then, srcColors, srcType, ctx)
        return {
            cost: c,
            reason: ok ? null : action.then.type === "destroy" ? "破壊する相手のスピリットがいない" : action.then.type === "refresh" ? "回復させる対象がいない" : "条件を満たすスピリットがいない",
        }
    }
    if (needsPaidSource(action.then) && !skipThen) {
        const src = c.type === "moveSoulCore" ? moveSoulCoreSourceInstanceShared(board, owner, self, c.fromFilter) : undefined
        const ok = src !== undefined && canPayResolveShared(board, owner, self, bindPaidSourceCost(action.then, instBaseCost(src)), srcColors, srcType, ctx)
        return { cost: c, reason: ok ? null : action.then.type === "destroy" ? "破壊する相手のスピリットがいない" : "条件を満たすスピリットがいない" }
    }
    if (needsPaidSpirit(action.then) && !skipThen) {
        // 払ったスピリットの値を要る形は共有判定の範囲外（supported で落ち、サーバー従来判定へ戻る）
        return { cost: c, reason: "条件を満たすスピリットがいない" }
    }
    // cost の moveSoulCore(to:"instance") でソウルコアを置いたスピリットに then の timedEffect(target:"lastTargets") を掛ける形（BS46-CP02-e2）
    if (!skipThen && action.then.type === "timedEffect" && action.then.target === "lastTargets" && costHasMoveSoulCoreToInstance(c)) {
        return { cost: c, reason: null }
    }
    const thenReason = (): string | null => (skipThen ? null : unpayableReasonShared(board, owner, self, action.then, srcColors, srcType, ctx))
    const capacity = anyCapacityShared(board, owner, self, c, ctx)
    if (capacity === undefined) return { cost: c, reason: thenReason() }
    if (skipThen) return { cost: c, reason: null }
    const thenOk = (): boolean => canPayResolveShared(board, owner, self, action.then, srcColors, srcType, ctx)
    const probe = ctx?.movedProbe ?? ((_max: number, fn: () => boolean) => fn())
    let max = capacity
    while (max >= 0 && !probe(max, thenOk)) max--
    if (max < 0) return { cost: c, reason: thenReason() ?? "条件を満たさない" }
    c = c.type === "moveCards" && c.dest !== "kimeraCards" ? { ...c, count: max } : ({ ...c, anyMax: max } as EffectAction)
    return { cost: c, reason: null }
}

export function unpayablePayReasonShared(
    board: Board,
    owner: PlayerId,
    action: PayAction,
    source: CardData,
    self: CardInstance | null = null,
    ctx?: PayJudgeContext,
): string | null {
    const skipThen = JSON.stringify(action.then).includes('"eventTargetOnly"') || JSON.stringify(action.then).includes('"destroyedGroup"')
    return judgePayShared(board, owner, self, action, source.colors, source.type, ctx, skipThen).reason
}

// chooseActionMode viableOnly の提示絞り（共有版）
export function viableModeIndexesShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "chooseActionMode" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): number[] | null {
    if (!action.viableOnly) return null
    return action.modes.flatMap((m, i) => {
        if (m.oncePerTurnInstance !== undefined && self?.usedOncePerTurnModes?.[m.oncePerTurnInstance] === board.turn) return []
        if (m.oncePerGameInstance !== undefined && self?.usedOncePerGameModes?.includes(m.oncePerGameInstance)) return []
        const modeColors = m.colorless ? [] : srcColors
        const only = m.actions.length === 1 ? m.actions[0]! : null
        const ok =
            only?.type === "pay"
                ? judgePayShared(board, owner, self, only, modeColors, srcType, ctx).reason === null
                : canPayResolveShared(board, owner, self, { type: "sequence", actions: m.actions }, modeColors, srcType, ctx)
        return ok ? [i] : []
    })
}

