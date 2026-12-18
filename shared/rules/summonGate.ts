// 召喚・配置を止める禁止と、手札／手元から効果で召喚できる候補の共有判定（#1529 PR2）。
// サーバー（GameState）とクライアント（GameView）が同じ Board で同じ答えを出すため、
// 解決中の一時状態（currentEffectSource）は EffectSourceContext で明示的に渡す。
// 起動能力の宣言時点では未設定＝undefined で、ボタン表示と validateActivateAbility が一致する。
// 召喚条件のカウンタは Board で数えられる ownSpirits／ownLife／ownNexuses だけを共有で数え、
// それ以外はサーバーが counted フックで従来の countEffectCounter を渡す。起動 pay の候補に
// そういう召喚条件のカードが来る形は現行データに無く、validate の全カード走査でも落とす。
import type { CardData, CardInstance, Color, EffectAction, EffectCounter, EffectDef, IfCond, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board, EffectSourceContext } from "../board"
import { card as cardDataOf } from "../cardDb"
import { noteCoverage } from "../coverage"
import { cantSummonByCostDenial, effectiveCost, zoneCardCostAs } from "../cost"
import { braveCombinableWithHost, braveCombineCandidates } from "../summon"
import { countSpiritsWeighted } from "./bp"
import { isSpiritCard, matchesPick } from "./cardPick"
import { timedPlayerRules, trashFrozen } from "./constraints"
import { costSpendableField } from "./coreGate"
import { entryActive } from "./effectStop"
import { cardHasColor, currentLevel, effectSources, hasKeyword, instIsVanilla, isVanillaCard } from "./level"
import { onlyUsableDenial } from "./onlyUsableBy"
import { summonMinCores } from "./summonLevelCost"
import { summonVoidToll } from "./summonToll"
import { instMatchesCostFilter, matchesCostFilter, matchesTarget } from "./targetFilter"
import { triggerCounterFree } from "./triggerCounterFree"

const card = cardDataOf

export function summonConditionCounterSupported(counter: EffectCounter): boolean {
    return counter === "ownLife" || counter === "ownNexuses" || (typeof counter === "object" && "ownSpirits" in counter)
}

function countSummonConditionCounter(board: Board, pid: PlayerId, counter: EffectCounter): number {
    if (counter === "ownLife") return board.players[pid].life
    if (counter === "ownNexuses") return board.players[pid].field.nexuses.length
    if (typeof counter === "object" && "ownSpirits" in counter) {
        const filter = counter.ownSpirits as unknown as ResolvedTargetFilter
        return countSpiritsWeighted(board, pid, pid, (s) => matchesTarget(board, pid, s, filter), undefined, filter)
    }
    // supported でないカウンタは共有では数えない。サーバーは counted フックで従来判定へ戻す。
    return 0
}

export interface SummonAttempt {
    pid: PlayerId
    cardId: string
    from: "hand" | "trash" | "tegamoto" | "burst" | "deck" | "revealed"
    cause: "normal" | "effect"
    flash?: true
    braveTargetInstanceId?: string | undefined // ダイレクトブレイヴは体数が増えない
    viaBurstAction?: true // summon{from:"burst"} はバースト効果そのものなので currentEffectSource.burst を見ない
    paid?: true // コストを支払う召喚（noFreeSummon が見る）
    ignoreCondition?: true // 効果文に「召喚条件を無視して」と書かれた召喚（アルティメットの【召喚条件】を見ない）
    mayCombine?: true // 合体先をまだ決めていない段階（候補判定・バーストの自動合体）。ブレイヴは合体先があれば体数が増えずに出られる
    currentCost?: number // 召喚時に選んで下げたコスト（BS33-019 の破棄で-1等）。cantSummonByCostForPid はこの値で比べる（Q5501）
}

// ネクサスを場へ出す入口の禁止の問い合わせ（コストを支払わずに配置する効果が、配置の前に呼ぶ）。
// 「コストを支払わなければ配置できない」（noFreeSummon）のネクサスは、コストを支払って配置するもの（paid）だけが成り立つ
export function placeDenial(cardId: string, paid: boolean): string | null {
    if (paid) return null
    const card = cardDataOf(cardId)
    if (card.type !== "nexus") return null
    const noFree = card.effects.find((e) => e.kind === "noFreeSummon")
    if (!noFree) return null
    noteCoverage(noFree, "noFreeSummon")
    return "コストを支払わなければ配置できません"
}

function globalConstraintsOf(board: Board, pid: PlayerId, type: string, withBraves = false) {
    const out: { effect: any; inst: ReturnType<typeof effectSources>[number] }[] = []
    const owners = board.players[pid].field
    const insts = withBraves ? effectSources(board, pid) : [...owners.spirits, ...owners.nexuses]
    for (const inst of insts) {
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== type) continue
            if (!entryActive(board, pid, inst, effect, level)) continue
            out.push({ effect, inst })
        }
    }
    return out
}

function summonConditionIgnoreMatches(
    board: Board,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"],
    requiresSoulCorePayment: boolean,
): boolean {
    for (const source of effectSources(board, pid)) {
        for (const effect of cardDataOf(source.cardId).effects) {
            if (effect.kind !== "summonConditionIgnore") continue
            if ((effect.requiresSoulCorePayment === true) !== requiresSoulCorePayment) continue
            // ソウルコア支払い必須の無視はコストを支払う召喚（バースト含む）すべてに効く。通常無視はバーストを除外（Q19740）
            if (requiresSoulCorePayment) {
                if (effect.burstOnly === true && from !== "burst") continue
            } else {
                if (effect.burstOnly === true ? from !== "burst" : from === "burst") continue
            }
            if (!entryActive(board, pid, source, effect, currentLevel(source).level)) continue
            if (effect.colorFilter !== undefined && !card.colors.includes(effect.colorFilter)) continue
            if (effect.familyFilter !== undefined) {
                const wanted = Array.isArray(effect.familyFilter) ? effect.familyFilter : [effect.familyFilter]
                if (!wanted.some((f: string) => card.family.includes(f))) continue
            }
            if (effect.maxPrintedCost !== undefined && card.cost > effect.maxPrintedCost) continue
            if (effect.nameIncludes !== undefined && !card.name.includes(effect.nameIncludes)) continue
            noteCoverage(effect, "summonConditionIgnore")
            return true
        }
    }
    return false
}

// 召喚条件の判定。支払いでコアが尽きて条件のスピリットが消えても、宣言時に満たしていれば召喚できる（Q487）ので、
// 支払いの前に呼ぶこと。破壊待機のスピリットは場に残っているので countEffectCounter がそのまま数える（A6）
// summonConditionIgnore（SD28-007）は、バースト効果による召喚（from:"burst"）には効かない（Q19740）。
// ただし burstOnly:true のエントリ（BS28-066）はその逆で、バースト効果による召喚のときにだけ効く
export function summonConditionMet(board: Board, pid: PlayerId, card: CardData, from: SummonAttempt["from"] = "hand", counted?: (counter: EffectCounter) => number): boolean {
    if (card.summonCondition === undefined) return true
    if (summonConditionIgnoreMatches(board, pid, card, from, false)) return true
    let countOwnUltimatesAsSpirits = false
    let minSpiritCost: number | undefined
    const nexusAs: NonNullable<Extract<EffectDef, { kind: "summonConditionUltimatesAsSpirits" }>["selfAsSpirits"]>[] = []
    if (card.type === "ultimate") {
        for (const source of effectSources(board, pid)) {
            for (const effect of cardDataOf(source.cardId).effects) {
                if (effect.kind !== "summonConditionUltimatesAsSpirits") continue
                if (!entryActive(board, pid, source, effect, currentLevel(source).level)) continue
                if (effect.familyFilter !== undefined) {
                    const wanted = Array.isArray(effect.familyFilter) ? effect.familyFilter : [effect.familyFilter]
                    if (!wanted.some((f: string) => card.family.includes(f))) continue
                }
                if (effect.selfAsSpirits !== undefined) {
                    noteCoverage(effect, "summonConditionUltimatesAsSpirits")
                    nexusAs.push(effect.selfAsSpirits)
                    continue
                }
                noteCoverage(effect, "summonConditionUltimatesAsSpirits")
                countOwnUltimatesAsSpirits = true
            }
        }
        for (const p of ["p1", "p2"] as const) {
            for (const { effect } of globalConstraintsOf(board, p, "summonConditionExcludeSpiritCost", true)) {
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && board.turnPlayer !== p) continue
                if (effect.turn === "opponent" && board.turnPlayer === p) continue
                noteCoverage(effect, "globalConstraint")
                const reqMin = effect.constraint.maxCost + 1
                minSpiritCost = minSpiritCost === undefined ? reqMin : Math.max(minSpiritCost, reqMin)
            }
        }
    }
    const countForCondition = (counter: EffectCounter): number => {
        if (typeof counter === "object" && "ownSpirits" in counter && (countOwnUltimatesAsSpirits || minSpiritCost !== undefined || nexusAs.length > 0)) {
            const baseFilter = counter.ownSpirits as unknown as ResolvedTargetFilter
            const baseKinds = baseFilter.kinds ?? ["spirit"]
            const kinds: ("spirit" | "ultimate")[] =
                countOwnUltimatesAsSpirits && baseKinds.includes("spirit") && !baseKinds.includes("ultimate") ? [...baseKinds, "ultimate"] : baseKinds
            const filter: ResolvedTargetFilter = kinds === baseKinds ? baseFilter : { ...baseFilter, kinds }
            // ponytail: 絞り込みは color と cost だけ読む（ほかの欄を持つ条件にはネクサスを数えない）。足りなければ matchesTarget を通す
            const { color, cost, kinds: _kinds, ...rest } = baseFilter as { color?: Color | Color[]; cost?: { min?: number; max?: number }; kinds?: unknown }
            const nexusExtra = Object.keys(rest).length > 0 || !baseKinds.includes("spirit") ? 0 : nexusAs.reduce((n, as) =>
                (color === undefined || [color].flat().includes(as.color)) && (cost?.min === undefined || as.cost >= cost.min) && (cost?.max === undefined || as.cost <= cost.max) ? n + as.count : n, 0)
            return nexusExtra + countSpiritsWeighted(
                board,
                pid,
                pid,
                (s) =>
                    matchesTarget(board, pid, s, filter) &&
                    (minSpiritCost === undefined || cardDataOf(s.cardId).type === "ultimate" || instMatchesCostFilter(s, { min: minSpiritCost })),
                undefined,
                filter,
            )
        }
        return counted ? counted(counter) : countSummonConditionCounter(board, pid, counter)
    }
    // 意図的な部分判定（#1523 表C-2）：召喚条件に書ける軸は allOf／anyOf／count だけに絞り、
    // それ以外は一律 false。ifCondMet とは結果が違うので寄せない
    const met = (c: IfCond): boolean =>
        "allOf" in c ? c.allOf.every(met) : "anyOf" in c ? c.anyOf.some(met) : "count" in c ? ((n) => (c.atLeast === undefined || n >= c.atLeast) && (c.atMost === undefined || n <= c.atMost))(countForCondition(c.count)) : false
    return met(card.summonCondition)
}

// 通常の召喚条件を満たさず、支払いに[ソウルコア]を含める summonConditionIgnore（BS34-002-1 等）でだけ
// 条件を無視できるときに true。コストを支払わない召喚（paid=false）では選べない
export function summonConditionIgnoreNeedsSoulCore(
    board: Board,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"] = "hand",
    paid = true,
    counted?: (counter: EffectCounter) => number,
): boolean {
    if (!paid || card.summonCondition === undefined) return false
    if (summonConditionMet(board, pid, card, from, counted)) return false
    return summonConditionIgnoreMatches(board, pid, card, from, true)
}

export function summonDenial(board: Board, a: SummonAttempt, effectSource?: EffectSourceContext, counted?: (counter: EffectCounter) => number): string | null {
    const card = cardDataOf(a.cardId)
    const both: PlayerId[] = ["p1", "p2"]

    // 効果による召喚でも条件が要る（Q445）。満たさない召喚は呼び出し側で不発になり、カードは元の場所に残る
    if (
        card.type === "ultimate" &&
        a.ignoreCondition !== true &&
        !summonConditionMet(board, a.pid, card, a.from, counted) &&
        !(a.paid === true && summonConditionIgnoreNeedsSoulCore(board, a.pid, card, a.from, true, counted))
    ) {
        return "召喚条件を満たしていません"
    }

    const onlyBy = onlyUsableDenial(board, a.pid, a.cardId)
    if (onlyBy) return onlyBy

    if (a.cause === "effect") {
        // BS12-072：効果による召喚が両陣営で禁じられている間
        for (const p of both) {
            for (const { effect } of globalConstraintsOf(board, p, "noSummonByEffect", true)) {
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.constraint.spiritOnly && card.type !== "spirit") continue
                return "効果による召喚が禁じられています"
            }
        }
    }

    // 効果による召喚は払うコストを持たない（コストを払う効果の召喚も止めてしまう簡略化。Q20364）
    if (a.cause === "effect") {
        const needs = card.effects.find((e) => e.kind === "summonNeedsCost")
        if (needs) {
            noteCoverage(needs, "summonNeedsCost")
            return "1コスト以上支払わなければ召喚できません"
        }
    }

    // 効果による召喚はコストを支払うものだけが成り立つ（0コストを払う通常の召喚は止めない）。ネクサスの配置の入口は別（placeDenial）
    if (a.cause === "effect" && !a.paid) {
        const noFree = card.effects.find((e) => e.kind === "noFreeSummon")
        if (noFree) {
            noteCoverage(noFree, "noFreeSummon")
            return "コストを支払わなければ召喚できません"
        }
    }

    if (a.cause === "effect" && a.from === "trash" && trashFrozen(board)) return "トラッシュのカードは効果を受けない"

    if (a.cause === "effect" && !a.paid && (card.type === "brave" || card.type === "spirit")) {
        for (const p of both) {
            for (const { effect } of globalConstraintsOf(board, p, "noFreeSummonByEffect", true)) {
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (!effect.constraint.kinds.includes(card.type)) continue
                noteCoverage(effect, "globalConstraint")
                return card.type === "brave" ? "コストを支払わなければブレイヴを召喚できません" : "コストを支払わなければスピリットを召喚できません"
            }
        }
    }

    // BS16-058サテライド・バード（ブレイヴは対象外）
    if (card.type === "spirit" && (a.viaBurstAction || effectSource?.burst) && timedPlayerRules(board, a.pid).some((c) => c.type === "noBurstSpiritSummonForPid")) {
        return "このターンの間バースト効果でスピリットを召喚できません"
    }

    // コストで絞る召喚禁止（BS33-004-1）。通常・効果・バーストを問わず、現在のコストで判定する
    const byCost = cantSummonByCostDenial(board, a.pid, card, a.from === "hand" || a.from === "trash" || a.from === "deck" ? a.from : "other", a.currentCost)
    if (byCost) return byCost

    // 旋風渦巻く渓谷（両陣営の発生源のうち最も厳しい値）。「5体以上召喚できない」は召喚の結果5体以上になる召喚を止める＝データの max は4（2026-10-30 ユーザー確認）
    const combinesDirectly = a.braveTargetInstanceId !== undefined || (a.mayCombine === true && card.type === "brave" && braveCombineCandidates(board, a.pid, a.cardId).length > 0)
    if (board.phase === "main" && !combinesDirectly) {
        let cap: number | null = null
        for (const p of both) {
            for (const { effect } of globalConstraintsOf(board, p, "maxSpiritsOnField")) {
                noteCoverage(effect, "globalConstraint")
                cap = cap === null ? effect.constraint.max : Math.min(cap, effect.constraint.max)
            }
        }
        if (cap !== null && board.players[a.pid].field.spirits.length >= cap) return `効果により、スピリットは${cap}体までしか召喚できません`
    }

    // 発生源の持ち主から見た相手（召喚する側）への制限。数えるのはこのターンに出た体数（通常・効果を合算）
    const mine = board.players[a.pid].field.spirits
    const opp = (a.pid === "p1" ? "p2" : "p1")
    for (const { effect } of globalConstraintsOf(board, opp, "summonLimitByCostForOpponent")) {
        const { maxCost, limit } = effect.constraint
        if (card.cost > maxCost) continue
        if (mine.filter((s) => s.summonedTurn === board.turn && cardDataOf(s.cardId).cost <= maxCost).length >= limit) {
            return `効果により、コスト${maxCost}以下のスピリットはこのターンあと召喚できません`
        }
    }
    if (card.type === "spirit" || card.type === "ultimate") {
        for (const { effect } of globalConstraintsOf(board, opp, "opponentSpiritFieldCap")) {
            noteCoverage(effect, "globalConstraint")
            if (mine.length >= effect.constraint.max) return `効果により、スピリット/アルティメットは${effect.constraint.max}体までしか召喚できません`
        }
    }
    if (a.from === "hand") {
        for (const { effect } of globalConstraintsOf(board, opp, "summonLimitByEffectForOpponent")) {
            if (isVanillaCard(card)) continue
            if (mine.filter((s) => s.summonedTurn === board.turn && !instIsVanilla(s)).length >= effect.constraint.limit) {
                return "効果により、効果の記述を持つスピリットはこのターンあと召喚できません"
            }
        }
    }
    return null
}

export type SummonZone = "hand" | "trash" | "tegamoto"

export function fchangeCostAs(board: Board, owner: PlayerId, cardId: string): number | undefined {
    for (const e of card(cardId).effects) {
        if (e.kind !== "fchangeCostAs") continue
        const opp = owner === "p1" ? "p2" : "p1"
        if (Math.min(board.players[owner].life, board.players[opp].life) <= e.anyLifeAtMost) return e.cost
    }
    return undefined
}

export interface SummonCandidateContext {
    effectSource?: EffectSourceContext
    counted?: (counter: EffectCounter, self: CardInstance | null) => number
}

function handSummonCostPayableForPay(board: Board, pid: PlayerId, cardData: CardData, paid: number, fullReduction: boolean): boolean {
    const p = board.players[pid]
    return p.reserve + costSpendableField(board, pid) >= summonMinCores(board, pid, cardData) + Math.max(0, effectiveCost(board, pid, cardData, false, [], false, true, fullReduction, undefined, undefined, undefined, true) - paid) + summonVoidToll(board, cardData)
}

export function summonFromHandFreeCandidateMatches(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "summon"; from: "hand" }>,
    candidateId: string,
    zone: SummonZone = "hand",
    ctx?: SummonCandidateContext,
): boolean {
    const player = board.players[owner]
    const selfFamily = action.sameFamilyAsSelf && self ? card(self.cardId).family : null
    const candidate = card(candidateId)
    const countedForCondition = ctx?.counted ? (counter: EffectCounter) => ctx.counted!(counter, self) : undefined
    if (summonDenial(board, { pid: owner, cardId: candidateId, from: zone, cause: "effect", mayCombine: true, ...(action.payCost ? { paid: true as const } : {}) }, ctx?.effectSource, countedForCondition)) return false
    if (action.bravesOnly ? candidate.type !== "brave" : zone !== "hand" ? candidate.type !== "spirit" : !isSpiritCard(candidateId, false)) return false
    if (action.combinableWithSelf && (!self || !braveCombinableWithHost(board, owner, self, candidateId))) return false
    if (action.colorFilter !== undefined) {
        const wantedColors = Array.isArray(action.colorFilter) ? action.colorFilter : [action.colorFilter]
        if (!wantedColors.some((c) => cardHasColor(candidate, c))) return false
    }
    if (action.sameFamilyAsSelf) {
        if (!selfFamily) return false
        if (!candidate.family.some((f) => selfFamily.includes(f))) return false
    }
    if (action.familyFilter !== undefined) {
        const wanted = Array.isArray(action.familyFilter) ? action.familyFilter : [action.familyFilter]
        if (!wanted.some((f: string) => candidate.family.includes(f))) return false
    }
    const candidateCost = zone === "hand" ? zoneCardCostAs(board, owner, candidate, "hand") ?? candidate.cost : candidate.cost
    if (action.costFilter !== undefined) {
        const costFilter = action.costFilter
        const ok = (cost: number): boolean => (typeof costFilter === "number" ? cost === costFilter : matchesCostFilter(cost, costFilter))
        const asCost = action.summonedBy === "fchange" ? fchangeCostAs(board, owner, candidateId) : undefined
        if (!ok(candidateCost) && (asCost === undefined || !ok(asCost))) return false
    }
    if (action.symbolCount !== undefined && candidate.symbol.length !== action.symbolCount) return false
    if (action.nameIncludes !== undefined && !candidate.name.includes(action.nameIncludes)) return false
    if (action.nameExcludes !== undefined && candidate.name.includes(action.nameExcludes)) return false
    if (action.namePair !== undefined && !action.namePair.some((n) => !(action.namePairUsed ?? []).includes(n) && candidate.name.includes(n))) return false
    if (action.nameExcludesSelf === true && self && candidate.name.includes(card(self.cardId).name)) return false
    if (action.maxCostFromOwnTrashCores && candidateCost > player.trashCores) return false
    if (action.keywordFilter !== undefined && !hasKeyword(candidateId, action.keywordFilter)) return false
    if (action.pick !== undefined && !matchesPick(candidateId, action.pick, zone === "hand" ? candidateCost : undefined, self?.cardId, board, owner)) return false
    if (action.payCost && !(action.summonedBy === "triggerCounter" && triggerCounterFree(board, owner, "brave")) && !handSummonCostPayableForPay(board, owner, candidate, action.costPaidAsIfCounter === undefined ? 0 : (ctx?.counted ? ctx.counted(action.costPaidAsIfCounter, self) : 0), action.fullReduction === true)) return false
    return true
}

export function summonZones(action: Extract<EffectAction, { type: "summon"; from: "hand" }>): SummonZone[] {
    const zones: SummonZone[] = [action.onlyFrom ?? "hand"]
    if (action.alsoFrom !== undefined && !zones.includes(action.alsoFrom)) zones.push(action.alsoFrom)
    return zones
}

export function summonZoneCards(board: Board, owner: PlayerId, zone: SummonZone): string[] {
    const player = board.players[owner]
    return zone === "hand" ? (player.hand ?? []) : zone === "trash" ? player.trashCards : player.tegamoto
}
