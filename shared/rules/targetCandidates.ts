// 効果の対象候補の列挙と、候補列挙時点の耐性判定（#1529 PR2）。
// サーバー（GameState）とクライアント（GameView）が同じ Board で同じ候補を数えるため、
// 解決中の一時状態（currentEffectSource）は EffectSourceContext で明示的に渡す。
// 起動能力の宣言時点では未設定＝undefined で、ボタン表示と validateActivateAbility が一致する。
// コストを払って防ぐ耐性（円卓）は probing では防がない。迷彩は払えなければ候補から外れるので、
// autoPayPlan で払えるかだけを見る（払う副作用はサーバーの適用点だけ）。
import { isAttacking } from "./battleSides"
import { grandwalkersCondMet, nexusInstances, nexusKindRules } from "./grandwalker"
import type { CardInstance, CardType, Color, EffectAction, EffectDef, PlayerId, ResolvedTargetFilter, TargetFilter } from "../../server/src/type"
import type { Board, EffectSourceContext } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { activeConstraints, hasDestroyImmunity, hasGlobalConstraint, hasTimedEffectDestroyImmunity, timedContentsOn, timedPlayerRules, uTriggerDestroyBpBonusOn } from "./constraints"
import { autoPayPlan } from "./coreGate"
import { entryActive } from "./effectStop"
import { kyokaBonus } from "./kyoka"
import { battlers, bravesOf, currentLevel, displayLevel, effectSources, effectSourcesWithTrash, instBaseCost, instColors, instCostWithoutBraves, instHasColor, isOnlyColor, selfHostOf } from "./level"
import { instanceSymbolCount } from "./symbols"
import { matchesFamilyFilter, spiritHasFamily } from "./keywordState"
import type { Pierce } from "./pierce"
import { pierces } from "./pierce"
import { grantedPierceFor } from "./pierceGrant"
import { boardResistanceAgainst, combinePierce, effectSourceTypeMatches, hasNexusEffectImmunity, type EffectAttempt, type Resistance } from "./resistance"
import { countAuraCounter, effectiveBp } from "./bp"
import { cardNameContains, fieldCandidates, matchesTarget, type KindsFilter } from "./targetFilter"
import { canBeTargeted, isTrashWaiting, isWaiting } from "./waiting"
import { bounceDenial } from "./bounceGate"
import { grantedZoneNames } from "./cardPick"
import { cardSelfCantReturnOrSwap } from "./cardSelfImmunity"
import { tegamotoImmuneFor } from "./tegamotoImmunity"

export const opponentOf = (pid: PlayerId): PlayerId => (pid === "p1" ? "p2" : "p1")

export interface PayJudgeContext {
    effectSource?: EffectSourceContext
    eventTarget?: string
    // 記録（lastMoved 等）を読む軸の解決はサーバー専用。共有判定で必要な形は
    // payResolve の supported 判定で落とし、サーバーは従来判定へ戻る。
    refreshContinuous?: (board: Board) => void
    counted?: (counter: import("../../server/src/type").EffectCounter, self: CardInstance | null, base: number, countMax?: number) => number
    movedProbe?: (max: number, fn: () => boolean) => boolean
    burstBlocked?: (burstCardId: string) => boolean // サーバーが渡す「このバーストを発動できないか」（期間つきの禁止・発動の費用も見る）。画面には無く、場の禁止だけを見る
    // 起動 pay で cost により場を離れる個体（return self）。then の回復対象から外す（BS32-027）
    excludedInstanceId?: string
    // 同じ sequence 内の先頭 timedEffect（target:"self"・duration:"effect"・cost setTo）が変える発生源コスト（SD52-014-2）
    sourceCostOverride?: number
}

function withEffectSource(attempt: EffectAttempt, ctx?: PayJudgeContext): EffectAttempt {
    const src = ctx?.effectSource
    const costOverride = attempt.sourceCost === undefined && ctx?.sourceCostOverride !== undefined ? { sourceCost: ctx.sourceCostOverride } : {}
    if (!src) return ctx?.sourceCostOverride !== undefined && attempt.sourceCost === undefined ? { ...attempt, ...costOverride } : attempt
    return {
        ...attempt,
        ...costOverride,
        ...(attempt.burst === undefined && src.burst === true ? { burst: true as const } : {}),
        ...(attempt.sourceInstanceId === undefined && src.instanceId !== undefined ? { sourceInstanceId: src.instanceId } : {}),
        ...(attempt.sourceCardId === undefined && src.cardId !== undefined ? { sourceCardId: src.cardId } : {}),
        ...(attempt.extraSourceTypes === undefined && src.extraSourceTypes !== undefined ? { extraSourceTypes: src.extraSourceTypes } : {}),
    }
}

function meisaiTollResistance(board: Board, targetOwnerPid: PlayerId, target: CardInstance, attempt: EffectAttempt): Resistance | null {
    if (attempt.scope !== "targeted") return null
    if (attempt.sourceType !== "spirit" && !attempt.extraSourceTypes?.includes("spirit")) return null
    if (attempt.actorPid === targetOwnerPid) return null
    const level = currentLevel(target).level
    const toll = card(target.cardId).effects.find(
        (e): e is Extract<EffectDef, { kind: "meisai" }> => e.kind === "meisai" && (e.levels === null || e.levels.includes(level)),
    )
    if (toll === undefined) return null
    // 候補列挙（probing）と、実際に適用する前の成立判定では払わない。
    // 払えなければ指定できないので候補から外し、払えれば候補に残す。
    return autoPayPlan(board, attempt.actorPid, toll.cost, false, undefined, undefined, false) === null ? { category: "meisai", label: "のコストが払えない" } : null
}

export function probingResistanceAgainst(board: Board, targetOwnerPid: PlayerId, target: CardInstance, attempt: EffectAttempt, ctx?: PayJudgeContext): Resistance | null {
    const unpreventable = ctx?.effectSource?.unpreventableByOpponent === true && attempt.actorPid === ctx.effectSource.pid && attempt.actorPid !== targetOwnerPid
    const aware = withEffectSource(unpreventable ? { ...attempt, pierce: { stoppedOnlyBy: [] } } : attempt, ctx)
    const summonPid = board.resolvingSummonTriggerPid
    if (
        !pierces(aware.pierce, null) &&
        summonPid !== undefined &&
        aware.sourceType === "spirit" &&
        summonPid !== targetOwnerPid &&
        activeConstraints(board, targetOwnerPid, target).some((c) => c.type === "immuneToOpponentSummonEffects")
    ) {
        return { category: "summonEffectImmune", label: "相手のスピリットの召喚時効果を受けない" }
    }
    const boardResisted = boardResistanceAgainst(board, targetOwnerPid, target, aware)
    if (boardResisted) return boardResisted
    return meisaiTollResistance(board, targetOwnerPid, target, aware)
}

export function isProbingResisted(board: Board, targetOwnerPid: PlayerId, target: CardInstance, attempt: EffectAttempt, ctx?: PayJudgeContext): boolean {
    return probingResistanceAgainst(board, targetOwnerPid, target, attempt, ctx) !== null
}

function ownEffectImmune(board: Board, pid: PlayerId, inst: CardInstance, ctx?: PayJudgeContext): boolean {
    const src = ctx?.effectSource
    if (src === undefined || src.pid !== pid) return false
    return boardResistanceAgainst(board, pid, inst, {
        op: "other",
        scope: "area",
        actorPid: pid,
        ...(src.type !== undefined ? { sourceType: src.type } : {}),
        ...(src.instanceId !== undefined ? { sourceInstanceId: src.instanceId } : {}),
        ...(src.cardId !== undefined ? { sourceCardId: src.cardId } : {}),
        ...(src.burst === true ? { burst: true as const } : {}),
    }) !== null
}

export function targetableSpirits(board: Board, pid: PlayerId, pred: (s: CardInstance) => boolean = () => true, filter?: KindsFilter, ctx?: PayJudgeContext): CardInstance[] {
    return fieldCandidates(board.players[pid], filter).filter((s) => canBeTargeted(board, s) && !ownEffectImmune(board, pid, s, ctx) && pred(s))
}

export function targetableNexuses(board: Board, pid: PlayerId, pred: (n: CardInstance) => boolean = () => true, ctx?: PayJudgeContext): CardInstance[] {
    return board.players[pid].field.nexuses.filter((n) => canBeTargeted(board, n) && !ownEffectImmune(board, pid, n, ctx) && pred(n))
}

export function pickEnemyCandidates(
    board: Board,
    targetPid: PlayerId,
    maxBp: number,
    extraPredicate: (s: CardInstance) => boolean = () => true,
    sourceColors?: Color[],
    sourceType?: CardType,
    op: EffectAttempt["op"] = "other",
    filter?: KindsFilter,
    pierce?: Pierce,
    ctx?: PayJudgeContext,
): CardInstance[] {
    const attempt: EffectAttempt = {
        op: op === "bounce" ? "other" : op,
        scope: "targeted",
        actorPid: opponentOf(targetPid),
        probing: true,
        ...(sourceType !== undefined ? { sourceType } : {}),
        ...(sourceColors !== undefined ? { sourceColors } : {}),
        ...(pierce !== undefined ? { pierce } : {}),
    }
    return targetableSpirits(
        board,
        targetPid,
        (s) => effectiveBp(board, targetPid, s) <= maxBp && !isProbingResisted(board, targetPid, s, attempt, ctx) && extraPredicate(s),
        filter,
        ctx,
    )
}

function findBothSidesRedirectSource(board: Board): { pid: PlayerId; inst: CardInstance } | null {
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, ownerPid)) {
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "targetRedirect" || effect.includes !== "bothSides") continue
                if (!entryActive(board, ownerPid, source, effect, currentLevel(source).level)) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                noteCoverage(effect, "targetRedirect")
                return { pid: ownerPid, inst: source }
            }
        }
    }
    return null
}

export function bothSidesRedirectKeepPid(board: Board, sourceType: CardType | undefined): PlayerId | null {
    if (sourceType !== "magic") return null
    const decision = board.magicSideDecision
    if (!decision || decision.keepPid === null) return null
    const found = findBothSidesRedirectSource(board)
    if (!found || found.inst.instanceId !== decision.sourceInstanceId) return null
    return decision.keepPid
}

export function applyBothSidesRedirectToCandidates(board: Board, sourceType: CardType | undefined, candidates: CardInstance[]): CardInstance[] {
    const keepPid = bothSidesRedirectKeepPid(board, sourceType)
    if (keepPid === null) return candidates
    const keep = board.players[keepPid].field
    const ids = new Set([...keep.spirits, ...keep.nexuses].map((c) => c.instanceId))
    return candidates.filter((c) => ids.has(c.instanceId))
}

export function bothSidesPids(board: Board, srcType: CardType | undefined): PlayerId[] {
    const all: PlayerId[] = ["p1", "p2"]
    if (srcType !== "magic") return all
    const found = findBothSidesRedirectSource(board)
    if (!found) return all
    const decision = board.magicSideDecision
    if (decision && decision.sourceInstanceId === found.inst.instanceId) {
        if (decision.keepPid === null) return all
        return [decision.keepPid]
    }
    const excluded = found.pid
    return all.filter((p) => p !== excluded)
}

export function pickAnySideCandidates(
    board: Board,
    owner: PlayerId,
    matches: (s: CardInstance) => boolean,
    sourceColors?: Color[],
    sourceType?: CardType,
    op: EffectAttempt["op"] = "other",
    filter?: KindsFilter,
    pierce?: Pierce,
    ctx?: PayJudgeContext,
): CardInstance[] {
    const opp = opponentOf(owner)
    return applyBothSidesRedirectToCandidates(board, sourceType, [
        ...pickEnemyCandidates(board, opp, Infinity, matches, sourceColors, sourceType, op, filter, pierce, ctx),
        ...targetableSpirits(board, owner, matches, filter, ctx),
    ])
}

export function findBattlerOnBoard(board: Board, instanceId: string | undefined): { pid: PlayerId; inst: CardInstance } | null {
    if (instanceId === undefined) return null
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const inst = battlers(board.players[pid]).find((s) => s.instanceId === instanceId)
        if (inst) return { pid, inst }
    }
    return null
}

function findSourceOnBoard(board: Board, instanceId: string | undefined): CardInstance | undefined {
    if (instanceId === undefined) return undefined
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = board.players[pid]
        const hit = [...battlers(p), ...nexusInstances(p), ...p.field.combinedBraves].find((s) => s.instanceId === instanceId)
        if (hit) return hit
    }
    return undefined
}

// destroyBpThresholdBonus.sourceColor / sourceOnlyColor の判定（サーバー・画面の共用）。
// 発生源の個体が分かれば今の色（colorAs 込み）、分からなければ発生源カードの色で見る。
// onlyColor は「その1色だけ」（多色は false）。呼び出し元は必ず両方を渡す（渡し忘れを型で止める）
function destroyBonusSourceColorOk(color: Color | undefined, onlyColor: Color | undefined, sourceInst: CardInstance | null | undefined, sourceCardId: string | undefined): boolean {
    if (onlyColor !== undefined) {
        const colors = sourceInst ? instColors(sourceInst) : sourceCardId !== undefined ? card(sourceCardId).colors : undefined
        if (colors === undefined || !isOnlyColor(colors, onlyColor)) return false
    }
    if (color === undefined) return true
    if (sourceInst) return instHasColor(sourceInst, color)
    return sourceCardId !== undefined && card(sourceCardId).colors.includes(color)
}

function destroyBpBonusEntryMatches(
    board: Board,
    ownerPid: PlayerId,
    source: CardInstance,
    effect: Extract<EffectDef, { kind: "destroyBpThresholdBonus" }>,
    level: number,
    metric: "bp" | "cost",
    srcType: CardType | undefined,
    numeric: boolean,
    sourceCardId: string | undefined,
    sourceInst: CardInstance | null | undefined,
    ctx?: PayJudgeContext,
): boolean {
    if ((effect.metric ?? "bp") !== metric) return false
    if (effect.phaseTurn !== undefined) {
        if (board.phase !== effect.phaseTurn.phase) return false
        if (effect.phaseTurn.turn === "own" && board.turnPlayer !== ownerPid) return false
        if (effect.phaseTurn.turn === "opponent" && board.turnPlayer === ownerPid) return false
    }
    if (effect.cardName !== undefined) {
        const cid = sourceCardId ?? ctx?.effectSource?.cardId
        if (cid === undefined || card(cid).name !== effect.cardName) return false
    }
    if (effect.nameContains !== undefined) {
        if (sourceInst) {
            if (!cardNameContains(sourceInst, effect.nameContains)) return false
        } else {
            const cid = sourceCardId ?? ctx?.effectSource?.cardId
            if (cid === undefined || !card(cid).name.includes(effect.nameContains)) return false
        }
    }
    if (effect.sourceFamily !== undefined) {
        const famFilter = effect.sourceFamily
        if (sourceInst) {
            if (!matchesFamilyFilter(board, ownerPid, sourceInst, famFilter)) return false
        } else {
            const cid = sourceCardId ?? ctx?.effectSource?.cardId
            if (cid === undefined) return false
            const fam = card(cid).family
            const ok = Array.isArray(famFilter) ? famFilter.some((f) => fam.includes(f)) : fam.includes(famFilter)
            if (!ok) return false
        }
    }
    if (!destroyBonusSourceColorOk(effect.sourceColor, effect.sourceOnlyColor, sourceInst, sourceCardId ?? ctx?.effectSource?.cardId)) return false
    if (effect.sourceScope === "self" && sourceInst?.instanceId !== source.instanceId) return false
    if (effect.sourceScope === "excludeSelf" && sourceInst?.instanceId === source.instanceId) return false
    const resolvedCid = sourceInst?.cardId ?? sourceCardId ?? ctx?.effectSource?.cardId
    const isGwSource = srcType === "nexus" && resolvedCid !== undefined && card(resolvedCid).nexusKind === "grandwalker"
    const extra = srcType !== undefined && ctx?.effectSource?.type === srcType ? ctx.effectSource.extraSourceTypes : undefined
    if (
        effect.sourceTypes !== undefined
            ? !(
                  (isGwSource
                      ? effect.sourceTypes.includes("grandwalker")
                      : effectSourceTypeMatches(
                            effect.sourceTypes.filter((t): t is CardType => t !== "grandwalker"),
                            srcType,
                            extra,
                        )) && (numeric || (effect.pierce !== undefined && effect.amount === 0))
              )
            : effect.forUltimate
                ? !(srcType === "ultimate" && (numeric || (effect.pierce !== undefined && effect.amount === 0)))
                : !(srcType === "spirit" || srcType === "magic")
    ) {
        return false
    }
    // 条件に合う創界神ネクサスがあるとき（RV005：自分の「地竜」の上限は、この合体先の創界神ネクサスにコア3個以上のとき）
    if (effect.condition !== undefined && "grandwalkers" in effect.condition && !grandwalkersCondMet(board, ownerPid, source, effect.condition.grandwalkers)) return false
    // F53A-4（BS53-008）：発生源自身（合体中はホスト）がアタックしている間
    if (effect.condition !== undefined && "selfAttacking" in effect.condition && !isAttacking(board, selfHostOf(board.players[ownerPid], source).instanceId)) return false
    return entryActive(board, ownerPid, source, effect, level)
}

// 発生源の持ち主の「BP◯以下／コスト◯以下を破壊する」判定の閾値ボーナス合計（kind:"destroyBpThresholdBonus"）。
// 数値の上限に乗るかは destroyBpBonusEntryMatches が決め、ここでは量（amount × amountCounter）を足す。
// activationLevel は発動時点のLv（支払い後にLvが下がる【神技】。Q24230）。ctx は発生源の名前・色を個体で読めないときだけ使う。
function destroyBonusTotal(
    board: Board,
    ownerPid: PlayerId,
    metric: "bp" | "cost",
    srcType: CardType | undefined,
    numeric: boolean,
    sourceCardId: string | undefined,
    sourceInst: CardInstance | null | undefined,
    ctx: PayJudgeContext | undefined,
    activationLevel: number | undefined,
): number {
    let total = 0
    for (const source of effectSourcesWithTrash(board, ownerPid, "destroyBpThresholdBonus")) {
        const curLv = currentLevel(source).level
        const level = source.instanceId === sourceInst?.instanceId && activationLevel !== undefined ? Math.max(curLv, activationLevel) : curLv
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "destroyBpThresholdBonus") continue
            if (!destroyBpBonusEntryMatches(board, ownerPid, source, effect, level, metric, srcType, numeric, sourceCardId, sourceInst, ctx)) continue
            noteCoverage(effect, "destroyBpThresholdBonus")
            total += effect.amountCounter !== undefined ? effect.amount * countAuraCounter(board, ownerPid, effect.amountCounter, source, srcType) : effect.amount
        }
    }
    // 期間つきの「数値指定のBP破壊の上限を+N」（CB11-019 の【神技】。効果で破壊する側のプレイヤーに掛かる。相手の効果には乗らない）
    if (metric === "bp" && numeric) {
        for (const rule of timedPlayerRules(board, ownerPid)) {
            if (rule.type === "destroyBpThresholdBonusForPid") total += rule.amount
        }
    }
    return total
}

export function destroyBpThresholdBonusFor(board: Board, ownerPid: PlayerId, srcType: CardType | undefined, numeric: boolean, sourceCardId?: string, sourceInst?: CardInstance | null, ctx?: PayJudgeContext, activationLevel?: number): number {
    return destroyBonusTotal(board, ownerPid, "bp", srcType, numeric, sourceCardId, sourceInst, ctx, activationLevel)
}

export function destroyCostThresholdBonusFor(board: Board, ownerPid: PlayerId, srcType: CardType | undefined, numeric: boolean, sourceCardId?: string, sourceInst?: CardInstance | null, ctx?: PayJudgeContext): number {
    return destroyBonusTotal(board, ownerPid, "cost", srcType, numeric, sourceCardId, sourceInst, ctx, undefined)
}

export function destroyBpIgnoresSuperArmor(board: Board, ownerPid: PlayerId, srcType: CardType | undefined, numeric: boolean, sourceCardId?: string, sourceInst?: CardInstance | null, ctx?: PayJudgeContext): Pierce | undefined {
    let result: Pierce | undefined
    for (const source of effectSourcesWithTrash(board, ownerPid, "destroyBpThresholdBonus")) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "destroyBpThresholdBonus" || effect.pierce === undefined) continue
            if (!destroyBpBonusEntryMatches(board, ownerPid, source, effect, level, "bp", srcType, numeric, sourceCardId, sourceInst, ctx)) continue
            noteCoverage(effect, "destroyBpThresholdBonus")
            result = combinePierce(result, effect.pierce)
        }
    }
    const granted = grantedPierceFor(board, ownerPid, "bpDestroy", {
        instanceId: sourceInst?.instanceId ?? ctx?.effectSource?.instanceId,
        cardId: sourceCardId ?? ctx?.effectSource?.cardId,
        burst: ctx?.effectSource?.burst,
        usedVia: ctx?.effectSource?.usedVia,
    })
    return combinePierce(result, granted)
}

export function ownSideDestroyCandidates(board: Board, owner: PlayerId, selfInstanceId: string | undefined, filter: ResolvedTargetFilter, ctx?: PayJudgeContext): CardInstance[] {
    return targetableSpirits(board, owner, (s) => matchesTarget(board, owner, s, filter, selfInstanceId), filter, ctx)
}

function applyDestroyFilterBonuses(
    board: Board,
    owner: PlayerId,
    srcType: CardType | undefined,
    srcCardId: string | undefined,
    srcInst: CardInstance | undefined,
    raw: ResolvedTargetFilter,
    ctx?: PayJudgeContext,
): { filter: ResolvedTargetFilter; pierce: Pierce | undefined } {
    const filter: ResolvedTargetFilter = { ...raw }
    const numericMaxBp = typeof raw.maxBp === "number"
    const pierce = filter.maxBp !== undefined ? destroyBpIgnoresSuperArmor(board, owner, srcType, numericMaxBp, srcCardId, srcInst, ctx) : undefined
    if (filter.maxBp !== undefined && numericMaxBp) {
        filter.maxBp += destroyBpThresholdBonusFor(board, owner, srcType, numericMaxBp, srcCardId, srcInst, ctx)
        if ((srcType === "ultimate" || srcType === "spirit") && numericMaxBp) {
            filter.maxBp += uTriggerDestroyBpBonusOn(board, srcInst)
        }
        if (numericMaxBp) filter.maxBp += kyokaBonus(board, owner, "bpDestroy", srcType) * 1000
    }
    const numericMaxCost = typeof raw.cost?.max === "number"
    if (filter.cost?.max !== undefined) {
        const costBonus = destroyCostThresholdBonusFor(board, owner, srcType, numericMaxCost, srcCardId, srcInst, ctx)
        if (costBonus > 0) filter.cost = { ...filter.cost, max: filter.cost.max + costBonus }
    }
    const numericMaxCostIgBrave = typeof raw.costIgnoringBraves === "object" && typeof raw.costIgnoringBraves.max === "number"
    if (typeof filter.costIgnoringBraves === "object" && filter.costIgnoringBraves.max !== undefined) {
        const costBonus = destroyCostThresholdBonusFor(board, owner, srcType, numericMaxCostIgBrave, srcCardId, srcInst, ctx)
        if (costBonus > 0) filter.costIgnoringBraves = { ...filter.costIgnoringBraves, max: filter.costIgnoringBraves.max + costBonus }
    }
    return { filter, pierce }
}

type DestroyAction = Extract<EffectAction, { type: "destroy" }>

// budget 破壊（「コスト合計Nまで好きなだけ破壊」。PB18-U05）の共有成立判定。
// 数値 amount の形だけ（counter・atLeast・fromPaidBp 等は共有判定の範囲外＝payActionSupportedForShared で落とす）。
// 予算への【強化】・閾値ボーナス加算はサーバー budgetOf と同じ
export function budgetDestroyHasTargetShared(
    board: Board,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    action: DestroyAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): boolean {
    const b = action.budget
    if (b === undefined || b.amount === undefined) return false
    const opp = opponentOf(owner)
    const srcInst = findSourceOnBoard(board, selfInstanceId)
    const byBp = b.by === "bp" || b.by === "bpIgnoringBraves"
    const budget =
        b.amount +
        (byBp ? kyokaBonus(board, owner, "bpDestroy", srcType) * 1000 + destroyBpThresholdBonusFor(board, owner, srcType, true, srcInst?.cardId, srcInst, ctx) : 0) +
        (b.by === "cost" || b.by === "costIgnoringBraves" ? destroyCostThresholdBonusFor(board, owner, srcType, true, srcInst?.cardId, srcInst, ctx) : 0)
    if (budget <= 0) return false
    const weightOf = (sp: CardInstance): number =>
        b.by === "bp"
            ? effectiveBp(board, opp, sp)
            : b.by === "bpIgnoringBraves"
              ? effectiveBp(board, opp, sp, { ignoreBraveBp: true })
              : b.by === "cost"
                ? instBaseCost(sp)
                : b.by === "costIgnoringBraves"
                  ? instCostWithoutBraves(sp)
                  : instanceSymbolCount(sp)
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    const bpPierce = byBp ? destroyBpIgnoresSuperArmor(board, owner, srcType, true, srcInst?.cardId, srcInst, ctx) : undefined
    const pierce = combinePierce(action.pierce, bpPierce)
    return (
        pickEnemyCandidates(
            board,
            opp,
            Infinity,
            (s) => !isTrashWaiting(s) && matchesTarget(board, opp, s, filter, selfInstanceId) && weightOf(s) <= budget,
            srcColors,
            srcType,
            "other",
            filter,
            pierce,
            ctx,
        ).length >= 1
    )
}

export function destroyCandidateCountForPay(
    board: Board,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    action: DestroyAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): number {
    const opp = opponentOf(owner)
    const srcInst = findSourceOnBoard(board, selfInstanceId)
    const srcCardId = srcInst?.cardId
    if (action.eachFilter) {
        const ids = new Set<string>()
        for (const rawF of action.eachFilter) {
            const { filter: rf, pierce: bpPierce } = applyDestroyFilterBonuses(board, owner, srcType, srcCardId, srcInst, rawF, ctx)
            const ok = (s: CardInstance): boolean => !isTrashWaiting(s) && matchesTarget(board, findBattlerOnBoard(board, s.instanceId)?.pid ?? opp, s, rf, selfInstanceId)
            const pierce = combinePierce(action.pierce, bpPierce)
            const list = action.anySide
                ? pickAnySideCandidates(board, owner, ok, srcColors, srcType, "other", rf, pierce, ctx)
                : pickEnemyCandidates(board, opp, Infinity, ok, srcColors, srcType, "other", rf, pierce, ctx).filter((s) => !isTrashWaiting(s))
            for (const s of list) ids.add(s.instanceId)
        }
        return ids.size
    }
    const filter = { ...(action.filter ?? {}) } as unknown as ResolvedTargetFilter
    if (action.filter?.sameLevelAsSource) {
        const src = selfInstanceId ? [...board.players.p1.field.spirits, ...board.players.p2.field.spirits].find((s) => s.instanceId === selfInstanceId) : undefined
        if (!src) return 0
        filter.level = [currentLevel(src).level]
    }
    if (action.filter?.maxBpOfPaidDestination || action.filter?.maxCostOfPaidSource || action.filter?.paidDestination) return 0
    if (action.filter?.maxBpOfInstance !== undefined) {
        let bp: number | undefined
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            const f = board.players[pid].field
            const inst = [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.instanceId === action.filter!.maxBpOfInstance)
            if (inst) bp = effectiveBp(board, pid, inst)
        }
        if (bp === undefined) return 0
        filter.maxBp = filter.maxBp === undefined ? bp : Math.min(filter.maxBp, bp)
        delete filter.maxBpOfInstance
    }
    if (action.side === "own") return ownSideDestroyCandidates(board, owner, selfInstanceId, filter, ctx).length
    const { filter: bonused, pierce: bpPierce } = applyDestroyFilterBonuses(board, owner, srcType, srcCardId, srcInst, filter, ctx)
    const matches = (s: CardInstance) => matchesTarget(board, opp, s, bonused, selfInstanceId)
    const pierce = combinePierce(action.pierce, bpPierce)
    if (action.anySide) return pickAnySideCandidates(board, owner, matches, srcColors, srcType, "other", bonused, pierce, ctx).length
    return pickEnemyCandidates(board, opp, Infinity, (s) => !isTrashWaiting(s) && matches(s), srcColors, srcType, "other", bonused, pierce, ctx).length
}

export interface DestroyDenialQuery {
    ownerPid: PlayerId
    target: CardInstance
    cause: "effect" | "cost" | "bpCompare"
    actorPid?: PlayerId
    sourceType?: CardType
    extraSourceTypes?: CardType[]
    sourceColors?: Color[]
    sourceInstanceId?: string
    sourceCardId?: string
    sourceCost?: number
    pierce?: Pierce
}

function hasIndestructibleConstraint(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    return activeConstraints(board, ownerPid, inst).some((c) => c.type === "indestructible")
}

function hasOwnNexusIndestructible(board: Board, ownerPid: PlayerId, target: CardInstance, q: DestroyDenialQuery): boolean {
    const player = board.players[ownerPid]
    const targetIsGrandwalker = !nexusKindRules(target.cardId).takesNexusEffects
    for (const inst of [...battlers(player), ...nexusInstances(player), ...player.field.combinedBraves]) {
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "ownNexusIndestructible") continue
            if (targetIsGrandwalker && effect.constraint.selfOnly !== true && effect.constraint.includeGrandwalkers !== true) continue
            if (!entryActive(board, ownerPid, inst, effect, level)) continue
            if (effect.constraint.families !== undefined && !effect.constraint.families.some((f) => spiritHasFamily(board, ownerPid, target, f))) continue
            if (effect.constraint.colors !== undefined && !effect.constraint.colors.some((c) => instHasColor(target, c))) continue
            if (effect.constraint.nameIncludes !== undefined && !cardNameContains(target, effect.constraint.nameIncludes)) continue
            if (effect.constraint.selfOnly === true && target.instanceId !== selfHostOf(board.players[ownerPid], inst).instanceId) continue
            if (q.actorPid === ownerPid) continue
            if (effect.constraint.sourceColors !== undefined || effect.constraint.sourceTypes !== undefined) {
                if (q.actorPid === undefined || q.actorPid === ownerPid) continue
                if (effect.constraint.sourceColors !== undefined && !effect.constraint.sourceColors.some((c) => (q.sourceColors ?? []).includes(c))) continue
                if (effect.constraint.sourceTypes !== undefined && !effectSourceTypeMatches(effect.constraint.sourceTypes, q.sourceType, q.extraSourceTypes)) continue
            }
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

export function destroyDenial(board: Board, q: DestroyDenialQuery, ctx?: PayJudgeContext): string | null {
    if (q.cause === "bpCompare") {
        const guarded =
            hasGlobalConstraint(board, "noBpCompareDestroy") ||
            timedContentsOn(board, q.target).some((c) => c.type === "noBpCompareDestroy" || c.type === "indestructible") ||
            activeConstraints(board, q.ownerPid, q.target).some((c) => c.type === "noBpCompareDestroy") ||
            hasIndestructibleConstraint(board, q.ownerPid, q.target) ||
            // 「相手によって破壊されない」（alsoBattle）はバトルのBP比較でも防ぐ（F47-34・BSC32-008）
            hasDestroyImmunity(board, q.ownerPid, q.target, undefined, q.ownerPid === "p1" ? "p2" : "p1", { battleOnly: true })
        return guarded ? "BP比べでは破壊されない" : null
    }
    if (q.cause === "effect" && timedContentsOn(board, q.target).some((c) => c.type === "indestructible")) return "破壊されない"
    if (q.cause === "effect" && hasTimedEffectDestroyImmunity(board, q.ownerPid, q.target, q.actorPid)) return "破壊されない"
    if (ctx?.effectSource?.unpreventableByOpponent === true && q.cause === "effect" && q.actorPid === ctx.effectSource.pid && q.actorPid !== q.ownerPid) return null
    if (hasIndestructibleConstraint(board, q.ownerPid, q.target)) return "破壊されない"
    const srcInstId = q.sourceInstanceId ?? ctx?.effectSource?.instanceId
    const srcCardId = q.sourceCardId ?? ctx?.effectSource?.cardId
    if (
        q.cause === "effect" &&
        q.actorPid !== undefined &&
        hasDestroyImmunity(board, q.ownerPid, q.target, q.sourceType, q.actorPid, {
            ...(q.sourceCost !== undefined ? { sourceCost: q.sourceCost } : {}),
            ...(srcInstId !== undefined ? { sourceInstanceId: srcInstId } : {}),
            ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
        })
    ) {
        return "破壊耐性"
    }
    if (card(q.target.cardId).type !== "nexus") return null
    const nexusPierce = q.pierce
    if (
        q.cause === "effect" &&
        q.actorPid !== undefined &&
        boardResistanceAgainst(board, q.ownerPid, q.target, {
            op: "destroy",
            scope: "area",
            actorPid: q.actorPid,
            ...(q.sourceType !== undefined ? { sourceType: q.sourceType } : {}),
            ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
            ...(q.sourceColors !== undefined ? { sourceColors: q.sourceColors } : {}),
            ...(q.extraSourceTypes !== undefined ? { extraSourceTypes: q.extraSourceTypes } : ctx?.effectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: ctx.effectSource.extraSourceTypes } : {}),
            ...(ctx?.effectSource?.burst === true ? { burst: true } : {}),
            ...(nexusPierce !== undefined ? { pierce: nexusPierce } : {}),
        }) !== null
    ) {
        return "効果を受けない状態"
    }
    if (nexusKindRules(q.target.cardId).takesNexusEffects) {
        if (hasGlobalConstraint(board, "nexusIndestructible")) return "破壊耐性"
        if (
            q.cause === "effect" &&
            hasNexusEffectImmunity(board, q.actorPid, q.sourceType, q.extraSourceTypes ?? ctx?.effectSource?.extraSourceTypes, ctx?.effectSource?.burst)
        ) {
            return "効果を受けない状態"
        }
    }
    return hasOwnNexusIndestructible(board, q.ownerPid, q.target, q) ? "破壊耐性" : null
}

export function destroyNexusCandidateCountForPay(board: Board, owner: PlayerId, action: DestroyAction, srcType: CardType | undefined, ctx?: PayJudgeContext): number {
    const opp = opponentOf(owner)
    const sides: PlayerId[] = action.side === "both" ? bothSidesPids(board, srcType) : action.anySide ? [owner, opp] : action.side === "own" ? [owner] : [opp]
    const matchesIn = (pid: PlayerId) => (n: CardInstance) =>
        canBeTargeted(board, n) &&
        (action.levelFilter === undefined || action.levelFilter.includes(displayLevel(n).level)) &&
        matchesTarget(board, pid, n, (action.filter ?? {}) as unknown as ResolvedTargetFilter) &&
        !(action.asCost === true && destroyDenial(board, { ownerPid: pid, target: n, cause: "cost", actorPid: owner, ...(srcType ? { sourceType: srcType } : {}) }, ctx) !== null)
    return sides.reduce((sum, pid) => sum + board.players[pid].field.nexuses.filter(matchesIn(pid)).length, 0)
}

export function ownSideBounceCandidates(board: Board, owner: PlayerId, selfInstanceId: string | undefined, filter: ResolvedTargetFilter, to: "hand" | "deckTop" | "tegamoto", ctx?: PayJudgeContext): CardInstance[] {
    return board.players[owner].field.spirits.filter((s) => canBeTargeted(board, s) && (to !== "tegamoto" || !isWaiting(s)) && matchesTarget(board, owner, s, filter, selfInstanceId) && bounceDenial(board, owner, s, to, true, ctx?.effectSource) === null)
}

export function returnToHandCandidateCountForPay(
    board: Board,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    action: Extract<EffectAction, { type: "return"; to: "hand" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): number {
    const opp = opponentOf(owner)
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    if ("side" in action && action.side === "own") return ownSideBounceCandidates(board, owner, selfInstanceId, filter, "hand", ctx).length
    const matches = (s: CardInstance) => matchesTarget(board, opp, s, filter, selfInstanceId)
    const granted = !("braveOnly" in action && action.braveOnly) && !("nexus" in action && action.nexus === "only") ? grantedPierceFor(board, owner, "bounceToHand", { instanceId: selfInstanceId ?? ctx?.effectSource?.instanceId, burst: ctx?.effectSource?.burst, usedVia: ctx?.effectSource?.usedVia }) : undefined
    const pierce = combinePierce(action.pierce, granted)
    if (action.anySide) return pickAnySideCandidates(board, owner, matches, srcColors, srcType, "bounce", undefined, pierce, ctx).length
    return pickEnemyCandidates(board, opp, Infinity, matches, srcColors, srcType, "bounce", filter, pierce, ctx).length
}

// FCB07-5（CB07-034 Q13479）：return to:"deckBottom" alsoFrom:"tegamoto" の手元候補を列挙する。
// 共有の payResolve（画面の起動ボタン判定）とサーバーの bounce.ts の両方から使う
export function tegamotoReturnToDeckBottomCandidates(
    board: Board,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "return"; to: "deckBottom" }>,
): { pid: PlayerId; index: number; cardId: string }[] {
    if (action.alsoFrom !== "tegamoto") return []
    const opp = opponentOf(owner)
    const pids: PlayerId[] = action.side === "own" ? [owner] : action.anySide ? [owner, opp] : [opp]
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    const out: { pid: PlayerId; index: number; cardId: string }[] = []
    for (const pid of pids) {
        const tegamoto = board.players[pid].tegamoto
        for (let index = 0; index < tegamoto.length; index++) {
            const cardId = tegamoto[index]!
            if (tegamotoImmuneFor(board, pid, owner, { kind: "card", cardId, faceDown: false })) continue
            if (cardSelfCantReturnOrSwap(cardId, "tegamoto", "deck")) continue
            const c = card(cardId)
            if (filter.nameIs !== undefined) {
                const granted = grantedZoneNames(board, pid, cardId)
                if (c.name !== filter.nameIs && !granted.includes(filter.nameIs)) continue
            }
            if (filter.nameContains !== undefined) {
                const needles = Array.isArray(filter.nameContains) ? filter.nameContains : [filter.nameContains]
                const granted = grantedZoneNames(board, pid, cardId)
                if (!needles.some((n) => c.name.includes(n) || granted.some((g) => g.includes(n)))) continue
            }
            if (filter.family !== undefined) {
                const fams = Array.isArray(filter.family) ? filter.family : [filter.family]
                if (!fams.some((f) => c.family.includes(f))) continue
            }
            if (filter.color !== undefined) {
                const cols = Array.isArray(filter.color) ? filter.color : [filter.color]
                if (!cols.some((col) => c.colors.includes(col))) continue
            }
            out.push({ pid, index, cardId })
        }
    }
    return out
}

export function returnToDeckTopCandidateCountForPay(
    board: Board,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    action: Extract<EffectAction, { type: "return"; to: "deckTop" | "deckBottom" | "deckTopOrBottom" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): number {
    const opp = opponentOf(owner)
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    if ("nexus" in action && action.nexus === "only") {
        if (!pierces(action.pierce, null) && !(ctx?.effectSource?.unpreventableByOpponent === true && ctx.effectSource.pid === owner) && hasNexusEffectImmunity(board, owner, srcType, ctx?.effectSource?.extraSourceTypes, ctx?.effectSource?.burst)) return 0
        const sides: PlayerId[] = "anySide" in action && action.anySide ? [opp, owner] : ["side" in action && action.side === "own" ? owner : opp]
        return sides.reduce((n, pid) => n + targetableNexuses(board, pid, (nx) => action.filter === undefined || matchesTarget(board, pid, nx, filter, selfInstanceId), ctx).length, 0)
    }
    const tegamotoCount = action.to === "deckBottom" && action.alsoFrom === "tegamoto" ? tegamotoReturnToDeckBottomCandidates(board, owner, action).length : 0
    if ("side" in action && action.side === "own") return ownSideBounceCandidates(board, owner, selfInstanceId, filter, "deckTop", ctx).length + tegamotoCount
    const matches = (s: CardInstance) => matchesTarget(board, opp, s, filter, selfInstanceId)
    const granted = grantedPierceFor(board, owner, "bounceToDeck", { instanceId: selfInstanceId ?? ctx?.effectSource?.instanceId, burst: ctx?.effectSource?.burst, usedVia: ctx?.effectSource?.usedVia })
    const pierce = combinePierce(action.pierce, granted)
    return (
        ("anySide" in action && action.anySide
            ? pickAnySideCandidates(board, owner, matches, srcColors, srcType, "bounce", filter, pierce, ctx).length
            : pickEnemyCandidates(board, opp, Infinity, matches, srcColors, srcType, "bounce", filter, pierce, ctx).length) + tegamotoCount
    )
}

export function ownBraveCandidates(board: Board, owner: PlayerId, self: CardInstance | null | undefined, filter: TargetFilter | undefined): { host: CardInstance; brave: CardInstance }[] {
    const wanted = (filter ?? {}) as unknown as ResolvedTargetFilter
    return board.players[owner].field.spirits.flatMap((host) =>
        bravesOf(board.players[owner], host)
            .filter((brave) => matchesTarget(board, owner, brave, wanted, self?.instanceId))
            .map((brave) => ({ host, brave })),
    )
}

export function canTakeCoresFrom(board: Board, ownerPid: PlayerId, inst: CardInstance, actorPid: PlayerId, srcColors?: Color[], srcType?: CardType, ctx?: PayJudgeContext): boolean {
    return !isProbingResisted(board, ownerPid, inst, {
        op: "coreRemove",
        scope: "area",
        actorPid,
        probing: true,
        ...(srcType !== undefined ? { sourceType: srcType } : {}),
        ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
    }, ctx)
}
