// 召喚・配置を止める禁止と、手札／手元から効果で召喚できる候補の共有判定（#1529 PR2）。
// サーバー（GameState）とクライアント（GameView）が同じ Board で同じ答えを出すため、
// 解決中の一時状態（currentEffectSource）は EffectSourceContext で明示的に渡す。
// 起動能力の宣言時点では未設定＝undefined で、ボタン表示と validateActivateAbility が一致する。
// 召喚条件のカウンタは Board で数えられる ownSpirits／ownLife／ownNexuses だけを共有で数え、
// それ以外はサーバーが counted フックで従来の countEffectCounter を渡す。起動 pay の候補に
// そういう召喚条件のカードが来る形は現行データに無く、validate の全カード走査でも落とす。
import { matchingGrandwalkers, nexusInstances, nexusKindRules, referencedNexuses } from "./grandwalker"
import type { CardData, CardInstance, Color, EffectAction, EffectCounter, EffectDef, EffectPay, IfCond, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board, EffectSourceContext } from "../board"
import { card as cardDataOf } from "../cardDb"
import { noteCoverage } from "../coverage"
import { cantSummonByCostDenial, effectiveCost, zoneCardCostAs } from "../cost"
import { braveCombinableWithHost, braveCombineCandidates } from "../summon"
import { countSpiritsWeighted } from "./bp"
import { grantedZoneNames, isSpiritCard, matchesPick } from "./cardPick"
import { canExhaustNexus, costExhaustLocked, selfIsAttacking, timedPlayerRules, timedPlayerRulesWithOwner, trashFrozen } from "./constraints"
import { tegamotoCardsBanned } from "./tegamotoBan"
import { boardResistanceAgainst, hasNexusEffectImmunity } from "./resistance"
import { isWaiting } from "./waiting"
import { costSpendableField } from "./coreGate"
import { entryActive } from "./effectStop"
import { handIgnoresBan } from "./handImmunity"
import { cardSelfImmuneInZone } from "./cardSelfImmunity"
import { tegamotoImmuneFor } from "./tegamotoImmunity"
import { freeSummonPreludeSetCost } from "./summonPrelude"
import { lifeTollSummonDenial } from "./lifeToll"
import { cardHasColor, currentLevel, effectSources, effectSourcesWithTrash, hasKeyword, isVanillaCard, trashCardGrantedImmune } from "./level"
import { cardHasFamily } from "./keywordState"
import { onlyUsableDenial } from "./onlyUsableBy"
import { summonMinCores } from "./summonLevelCost"
import { summonBurstDiscardTollDenial, summonVoidToll, voidTollPayable } from "./summonToll"
import { effectUltimateSummonTollDenial } from "./effectUltimateSummonToll"
import { instMatchesCostFilter, matchesCostFilter, matchesTarget, trashCardNameMatches } from "./targetFilter"
import { triggerCounterFree } from "./triggerCounterFree"
import { keywordSummonPayRewrite, keywordSummonPayRewriteKeyword } from "./keywordSummonPayRewrite"
import { resolveEffectPay } from "./effectPay"
import { isOpponentSpiritSuppressedDuringSummon, suppressionContextFromEffect } from "./summonSuppression"

const card = cardDataOf

export function summonConditionCounterSupported(counter: EffectCounter): boolean {
    return (
        counter === "ownLife" ||
        counter === "ownNexuses" ||
        (typeof counter === "object" && ("ownSpirits" in counter || "grandwalkers" in counter || "ownNexusNameIncludes" in counter))
    )
}

function countSummonConditionCounter(board: Board, pid: PlayerId, counter: EffectCounter): number {
    if (counter === "ownLife") return board.players[pid].life
    if (counter === "ownNexuses") return referencedNexuses(board.players[pid]).length
    if (typeof counter === "object" && "ownNexusNameIncludes" in counter) {
        return referencedNexuses(board.players[pid]).filter((n) => card(n.cardId).name.includes(counter.ownNexusNameIncludes)).length
    }
    if (typeof counter === "object" && "ownSpirits" in counter) {
        const filter = counter.ownSpirits as unknown as ResolvedTargetFilter
        return countSpiritsWeighted(board, pid, pid, (s) => matchesTarget(board, pid, s, filter), undefined, filter)
    }
    if (typeof counter === "object" && "grandwalkers" in counter) {
        return matchingGrandwalkers(board, pid, counter.grandwalkers).length
    }
    // supported でないカウンタは共有では数えない。サーバーは counted フックで従来判定へ戻す。
    return 0
}

export interface SummonAttempt {
    pid: PlayerId
    cardId: string
    from: "hand" | "trash" | "tegamoto" | "burst" | "deck" | "revealed" | "kourinOrigin"
    cause: "normal" | "effect"
    flash?: true
    braveTargetInstanceId?: string | undefined // ダイレクトブレイヴは体数が増えない
    viaBurstAction?: true // summon{from:"burst"} はバースト効果そのものなので currentEffectSource.burst を見ない
    paid?: true // コストを支払う召喚（noFreeSummon が見る）
    ignoreCondition?: true // 効果文に「召喚条件を無視して」と書かれた召喚（アルティメットの【召喚条件】を見ない）
    mayCombine?: true // 合体先をまだ決めていない段階（候補判定・バーストの自動合体）。ブレイヴは合体先があれば体数が増えずに出られる
    currentCost?: number // 召喚時に選んで下げたコスト（BS33-019 の破棄で-1等）。cantSummonByCostForPid はこの値で比べる（Q5501）
    summonedBy?: string // 【進化】/【超進化】/【ジョグレス進化】等のキーワード識別子（場の suppressOpponentSpiritsDuringSummon が宣言時から効くかを判定する）
    beforeTrash?: true // デッキ破棄でトラッシュに置くかわりに召喚する（beforeTrash。Q6491）。from:"trash" でもトラッシュ凍結では止めない
}

// このターンに召喚したカードの記録のうち、条件に合うものの数（#1812）。
// 場の個体で数えると場を離れた分が抜けるため、記録（summonsThisTurn）を数える。
// 画面（GameView）とサーバー（GameState）が同じ記録・同じ数え方を使う
export function countSummonsThisTurn(board: Board, pid: PlayerId, match: (card: CardData, from: "hand" | "tegamoto" | "trash" | "deck" | "burst" | "field" | "kourinOrigin" | null) => boolean): number {
    return (board.summonsThisTurn?.[pid] ?? []).filter((r) => match(cardDataOf(r.cardId), r.from)).length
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

export function globalConstraintsOf(board: Board, pid: PlayerId, type: string, withBraves = false) {
    const out: { effect: any; inst: ReturnType<typeof effectSources>[number] }[] = []
    const owners = board.players[pid].field
    const insts = withBraves ? effectSourcesWithTrash(board, pid, `globalConstraint:${type}`) : [...owners.spirits, ...nexusInstances(board.players[pid])]
    for (const inst of insts) {
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== type) continue
            if (!entryActive(board, pid, inst, effect, level)) continue
            if (effect.whileSelfAttacking === true && !selfIsAttacking(board, pid, inst)) continue
            out.push({ effect, inst })
        }
    }
    return out
}

// 無視の払い方：plain＝無条件、soul＝支払いに[ソウルコア]を含める、exhaust＝発生源を疲労させる（SD36-005）
type SummonConditionIgnoreMode = "plain" | "soul" | "exhaust"

function summonConditionIgnoreSources(
    board: Board,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"],
    mode: SummonConditionIgnoreMode,
): CardInstance[] {
    const out: CardInstance[] = []
    for (const source of effectSources(board, pid)) {
        for (const effect of cardDataOf(source.cardId).effects) {
            if (effect.kind !== "summonConditionIgnore") continue
            const effectMode: SummonConditionIgnoreMode = effect.exhaustSelf === true ? "exhaust" : effect.requiresSoulCorePayment === true ? "soul" : "plain"
            if (effectMode !== mode) continue
            // ソウルコア支払い必須の無視はコストを支払う召喚（バースト含む）すべてに効く。通常無視はバーストを除外（Q19740）。
            // 疲労で無視するものはバースト召喚・魂状態（手元）が対象外（SD36-005。Q24211・Q24213）
            if (mode === "soul") {
                if (effect.burstOnly === true && from !== "burst") continue
            } else if (mode === "exhaust") {
                if (from === "burst" || from === "tegamoto") continue
            } else {
                if (effect.burstOnly === true ? from !== "burst" : from === "burst") continue
            }
            if (!entryActive(board, pid, source, effect, currentLevel(source).level)) continue
            if (mode === "exhaust") {
                // 疲労させられない発生源は候補にならない（疲労済み・待機中・ネクサス疲労禁止・効果では疲労しない）
                if (source.isRested || isWaiting(source) || costExhaustLocked(board, pid, source)) continue
                if (board.players[pid].field.nexuses.includes(source) && !canExhaustNexus(board, pid)) continue
            }
            if (effect.colorFilter !== undefined && !cardHasColor(card, effect.colorFilter, from === "hand" ? "hand" : "other")) continue
            if (effect.familyFilter !== undefined && !cardHasFamily(board, pid, card, effect.familyFilter)) continue
            if (effect.maxPrintedCost !== undefined && card.cost > effect.maxPrintedCost) continue
            if (effect.nameIncludes !== undefined && !card.name.includes(effect.nameIncludes)) continue
            noteCoverage(effect, "summonConditionIgnore")
            out.push(source)
            break
        }
    }
    return out
}

function summonConditionIgnoreMatches(
    board: Board,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"],
    mode: SummonConditionIgnoreMode,
): boolean {
    return summonConditionIgnoreSources(board, pid, card, from, mode).length > 0
}

// 発生源を疲労させることで召喚条件を無視できる発生源（SD36-005）。条件を満たしている・条件が無いときは空
export function summonConditionIgnoreExhaustSources(
    board: Board,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"] = "hand",
    counted?: (counter: EffectCounter) => number,
): CardInstance[] {
    if (card.summonCondition === undefined) return []
    if (summonConditionMet(board, pid, card, from, counted)) return []
    return summonConditionIgnoreSources(board, pid, card, from, "exhaust")
}

// 召喚条件の判定。支払いでコアが尽きて条件のスピリットが消えても、宣言時に満たしていれば召喚できる（Q487）ので、
// 支払いの前に呼ぶこと。破壊待機のスピリットは場に残っているので countEffectCounter がそのまま数える（A6）
// summonConditionIgnore（SD28-007）は、バースト効果による召喚（from:"burst"）には効かない（Q19740）。
// ただし burstOnly:true のエントリ（BS28-066）はその逆で、バースト効果による召喚のときにだけ効く
export function summonConditionMet(board: Board, pid: PlayerId, card: CardData, from: SummonAttempt["from"] = "hand", counted?: (counter: EffectCounter) => number): boolean {
    if (card.summonCondition === undefined) return true
    if (from === "revealed") {
        const selfIgnore = card.effects.find((e) => e.kind === "summonConditionIgnoreSelf" && e.from === "revealed")
        if (selfIgnore) {
            noteCoverage(selfIgnore, "summonConditionIgnoreSelf")
            return true
        }
    }
    if (summonConditionIgnoreMatches(board, pid, card, from, "plain")) return true
    return printedSummonConditionMet(board, pid, card, counted)
}

// 召喚条件を無視する効果を見ない、印刷された条件だけの判定（【召喚/煌臨条件】の《煌臨》側も使う）
export function printedSummonConditionMet(board: Board, pid: PlayerId, card: CardData, counted?: (counter: EffectCounter) => number): boolean {
    if (card.summonCondition === undefined) return true
    let countOwnUltimatesAsSpirits = false
    const selfOnlyUltimateIds = new Set<string>()
    let minSpiritCost: number | undefined
    const nexusAs: NonNullable<Extract<EffectDef, { kind: "summonConditionUltimatesAsSpirits" }>["selfAsSpirits"]>[] = []
    if (card.type === "ultimate") {
        for (const source of effectSources(board, pid)) {
            for (const effect of cardDataOf(source.cardId).effects) {
                if (effect.kind !== "summonConditionUltimatesAsSpirits") continue
                if (!entryActive(board, pid, source, effect, currentLevel(source).level)) continue
                if (effect.familyFilter !== undefined && !cardHasFamily(board, pid, card, effect.familyFilter)) continue
                if (effect.selfAsSpirits !== undefined) {
                    noteCoverage(effect, "summonConditionUltimatesAsSpirits")
                    nexusAs.push(effect.selfAsSpirits)
                    continue
                }
                noteCoverage(effect, "summonConditionUltimatesAsSpirits")
                // selfOnly（SD36-002。Q19750）：発生源自身1体だけをスピリットとして数える。他のアルティメットは数えない
                if (effect.selfOnly === true) selfOnlyUltimateIds.add(source.instanceId)
                else countOwnUltimatesAsSpirits = true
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
        if (typeof counter === "object" && "ownSpirits" in counter && (countOwnUltimatesAsSpirits || selfOnlyUltimateIds.size > 0 || minSpiritCost !== undefined || nexusAs.length > 0)) {
            const baseFilter = counter.ownSpirits as unknown as ResolvedTargetFilter
            const baseKinds = baseFilter.kinds ?? ["spirit"]
            const kinds: ("spirit" | "ultimate")[] =
                (countOwnUltimatesAsSpirits || selfOnlyUltimateIds.size > 0) && baseKinds.includes("spirit") && !baseKinds.includes("ultimate") ? [...baseKinds, "ultimate"] : baseKinds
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
                    // selfOnly の発生源以外のアルティメットは、全体を数える効果が無い限り数えない
                    (countOwnUltimatesAsSpirits || cardDataOf(s.cardId).type !== "ultimate" || selfOnlyUltimateIds.has(s.instanceId) || baseKinds.includes("ultimate")) &&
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
    return summonConditionIgnoreMatches(board, pid, card, from, "soul")
}

// FCB07-13（CB07-057 レッドカード・Q26277）：召喚/《煌臨》を止める発生源（banOwnerPid / banInst）が、
// 相手の「相手の『召喚/《煌臨》できない』効果は発揮されない」によって発揮を止められているか。
// 止める側の発生源が耐性を持つ場合は発揮される（Q26277）
export function isCantSummonOrKourinSuppressed(
    board: Board,
    banOwnerPid: PlayerId,
    banInst?: CardInstance,
): boolean {
    const opp: PlayerId = banOwnerPid === "p1" ? "p2" : "p1"
    for (const { effect, inst: supInst } of globalConstraintsOf(board, opp, "suppressOpponentCantSummonOrKourin", true)) {
        if (effect.phase !== undefined && board.phase !== effect.phase) continue
        if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === opp)) continue
        if (banInst !== undefined) {
            const supCard = cardDataOf(supInst.cardId)
            const banType = cardDataOf(banInst.cardId).type
            const attempt = {
                op: "other" as const,
                scope: "area" as const,
                actorPid: opp,
                sourceColors: supCard.colors,
                sourceType: supCard.type,
                sourceCardId: supInst.cardId,
            }
            if (banType === "nexus") {
                if (hasNexusEffectImmunity(board, opp, supCard.type)) continue
            } else if (banType === "spirit" || banType === "ultimate" || banType === "brave") {
                if (boardResistanceAgainst(board, banOwnerPid, banInst, attempt) !== null) continue
            }
        }
        noteCoverage(effect, "globalConstraint")
        return true
    }
    return false
}

// FCB07-13（CB07-057 レッドカード・Q26276）：トラッシュにあるカードすべてがデッキに戻せない状態か。
// トラッシュのカードと戻す効果の発生源の両方が「効果を受けない」等の耐性を持つ場合のみ戻せる
export function isTrashReturnToDeckBlocked(
    board: Board,
    zonePid: PlayerId,
    cardId: string,
    actorPid: PlayerId,
    sourceInst?: CardInstance | null,
): boolean {
    for (const p of ["p1", "p2"] as const) {
        for (const { effect, inst: blockInst } of globalConstraintsOf(board, p, "noReturnAllTrashToDeck", true)) {
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === p)) continue
            const cardImmune = cardSelfImmuneInZone(board, zonePid, cardId, "trash", p) || trashCardGrantedImmune(board, zonePid, cardId, p)
            let sourceImmune = false
            if (sourceInst !== null && sourceInst !== undefined) {
                const blockCard = cardDataOf(blockInst.cardId)
                const srcType = cardDataOf(sourceInst.cardId).type
                const attempt = {
                    op: "other" as const,
                    scope: "area" as const,
                    actorPid: p,
                    sourceColors: blockCard.colors,
                    sourceType: blockCard.type,
                    sourceCardId: blockInst.cardId,
                }
                if (srcType === "nexus") sourceImmune = hasNexusEffectImmunity(board, p, blockCard.type)
                else if (srcType === "spirit" || srcType === "ultimate" || srcType === "brave") sourceImmune = boardResistanceAgainst(board, actorPid, sourceInst, attempt) !== null
            }
            if (cardImmune && sourceImmune) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

export function summonDenial(board: Board, a: SummonAttempt, effectSource?: EffectSourceContext, counted?: (counter: EffectCounter) => number): string | null {
    const card = cardDataOf(a.cardId)
    const both: PlayerId[] = ["p1", "p2"]
    const suppCtx = a.cause === "effect" ? suppressionContextFromEffect(a.pid, a.paid === true, card, a.summonedBy, effectSource) : undefined

    // 効果による召喚でも条件が要る（Q445）。満たさない召喚は呼び出し側で不発になり、カードは元の場所に残る
    if (
        card.type === "ultimate" &&
        a.ignoreCondition !== true &&
        !summonConditionMet(board, a.pid, card, a.from, counted) &&
        !(a.paid === true && summonConditionIgnoreNeedsSoulCore(board, a.pid, card, a.from, true, counted)) &&
        summonConditionIgnoreExhaustSources(board, a.pid, card, a.from, counted).length === 0
    ) {
        return "召喚条件を満たしていません"
    }

    const onlyBy = onlyUsableDenial(board, a.pid, a.cardId)
    if (onlyBy) return onlyBy

    if (a.cause === "effect") {
        // BS12-072：効果による召喚が両陣営で禁じられている間
        for (const p of both) {
            for (const { effect, inst } of globalConstraintsOf(board, p, "noSummonByEffect", true)) {
                if (isCantSummonOrKourinSuppressed(board, p, inst)) continue
                if (isOpponentSpiritSuppressedDuringSummon(board, a.pid, card, p, inst, suppCtx, "beforeDeclaration")) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.constraint.opponentOnly === true) {
                    if (p === a.pid) continue
                    // 相手自身の効果またはバースト効果のみ止める（発生源の持ち主の効果で相手が召喚する場合は止めない）
                    if (effectSource !== undefined && effectSource.pid === p && a.viaBurstAction !== true && effectSource.burst !== true) continue
                    if (!effect.constraint.cardTypes.includes(card.type)) continue
                    if (a.from === "hand" && handIgnoresBan(board, a.pid, true, p, cardDataOf(inst.cardId).type, a.cardId)) continue
                    noteCoverage(effect, "globalConstraint")
                    return "相手の効果/バースト効果による召喚が禁じられています"
                }
                if (effect.constraint.spiritOnly && card.type !== "spirit") continue
                return "効果による召喚が禁じられています"
            }
        }
        const ultTollDenial = effectUltimateSummonTollDenial(board, a.pid, card)
        if (ultTollDenial) return ultTollDenial
        if (timedPlayerRulesWithOwner(board, a.pid).some(({ rule: r, ownerPid }) => r.type === "noSummonByEffectForPid" && r.cardTypes.includes(card.type) && !isCantSummonOrKourinSuppressed(board, ownerPid))) {
            return "このターンの間、効果で召喚できません"
        }
    }

    // 効果による召喚は払うコストを持たない（コストを払う効果の召喚も止めてしまう簡略化。Q20364）
    if (a.cause === "effect") {
        const needs = card.effects.find((e) => e.kind === "summonNeedsCost")
        if (needs) {
            noteCoverage(needs, "summonNeedsCost")
            return `${needs.minCost}コスト以上支払わなければ召喚できません`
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

    if (a.cause === "effect" && a.from === "trash" && a.beforeTrash !== true && trashFrozen(board, a.pid, a.cardId)) return "トラッシュのカードは効果を受けない"

    if (a.cause === "effect" && !a.paid && (card.type === "brave" || card.type === "spirit")) {
        const isBurst = a.viaBurstAction === true || effectSource?.burst === true
        const currentCost = a.currentCost ?? card.cost
        const srcTypes = [
            ...(effectSource?.type !== undefined ? [effectSource.type] : []),
            ...(effectSource?.extraSourceTypes ?? []),
        ]
        for (const p of both) {
            for (const { effect, inst } of globalConstraintsOf(board, p, "noFreeSummonByEffect", true)) {
                if (isCantSummonOrKourinSuppressed(board, p, inst)) continue
                if (isOpponentSpiritSuppressedDuringSummon(board, a.pid, card, p, inst, suppCtx, "beforeDeclaration")) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === p)) continue
                if (effect.constraint.opponentOnly === true && p === a.pid) continue
                if (!effect.constraint.kinds.includes(card.type)) continue
                if (effect.constraint.burst === "allowed" && isBurst) continue
                if (effect.constraint.maxCost !== undefined && currentCost > effect.constraint.maxCost) continue
                if (effect.constraint.sourceTypes !== undefined && !srcTypes.some((t) => effect.constraint.sourceTypes!.includes(t))) continue
                noteCoverage(effect, "globalConstraint")
                return card.type === "brave" ? "コストを支払わなければブレイヴを召喚できません" : "コストを支払わなければスピリットを召喚できません"
            }
        }
        const timedNoFree = noFreeSummonForPidDenial(board, a.pid, card.type, isBurst)
        if (timedNoFree !== null) return timedNoFree
    }

    // BS16-058サテライド・バード（ブレイヴは対象外）
    if (card.type === "spirit" && (a.viaBurstAction || effectSource?.burst) && timedPlayerRulesWithOwner(board, a.pid).some(({ rule: c, ownerPid }) => c.type === "noBurstSpiritSummonForPid" && !isCantSummonOrKourinSuppressed(board, ownerPid))) {
        return "このターンの間バースト効果でスピリットを召喚できません"
    }

    // コストで絞る召喚禁止（BS33-004-1）。通常・効果・バーストを問わず、現在のコストで判定する
    const byCost = cantSummonByCostDenial(board, a.pid, card, a.from === "hand" || a.from === "trash" || a.from === "deck" || a.from === "burst" ? a.from : "other", a.currentCost)
    if (byCost) return byCost

    // CardPick で絞る召喚禁止（BS41-081-1 系統「異魔神」ブレイヴカード等）。通常・効果の召喚とも止める
    for (const p of both) {
        for (const { effect, inst } of globalConstraintsOf(board, p, "cantSummonPick", true)) {
            if (isCantSummonOrKourinSuppressed(board, p, inst)) continue
            if (isOpponentSpiritSuppressedDuringSummon(board, a.pid, card, p, inst, suppCtx, "beforeDeclaration")) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === p)) continue
            if (effect.constraint.side === "opponent" && p === a.pid) continue
            if (effect.constraint.fromHandOnly === true && a.from !== "hand") continue
            if (!matchesPick(a.cardId, effect.constraint.pick, undefined, undefined, board, a.pid)) continue
            // 手札保護（Q6686）・手元自身耐性（S7・BS46-040 Q7469）：相手の効果による召喚禁止を受けない
            if (handIgnoresBan(board, a.pid, a.from === "hand", p, cardDataOf(inst.cardId).type, a.cardId)) continue
            if (a.from === "tegamoto" && tegamotoImmuneFor(board, a.pid, p, { kind: "card", cardId: a.cardId, faceDown: false })) continue
            noteCoverage(effect, "globalConstraint")
            return "効果により、このカードは召喚できません"
        }
    }

    // G46-9（BS46-044 Lv2）：お互い、指定発生源（バースト/【アクセル】/創界神ネクサス）の効果以外でスピリットカードを召喚できない。
    // ブレイヴ・アルティメット・《煌臨》は止めない。共有の summonDenial で止めるため画面のボタンも出ない
    if (card.type === "spirit") {
        const isBurst = a.cause === "effect" && (a.viaBurstAction === true || effectSource?.burst === true)
        const isAccel = a.cause === "effect" && effectSource?.usedVia === "accel"
        const isGrandwalker =
            a.cause === "effect" && effectSource?.cardId !== undefined && nexusKindRules(effectSource.cardId).zone === "grandwalkers"
        for (const p of both) {
            for (const { effect, inst } of globalConstraintsOf(board, p, "spiritSummonSourceOnly", true)) {
                if (isCantSummonOrKourinSuppressed(board, p, inst)) continue
                if (isOpponentSpiritSuppressedDuringSummon(board, a.pid, card, p, inst, suppCtx, "beforeDeclaration")) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === p)) continue
                const ok =
                    (isBurst && effect.constraint.allowed.includes("burst")) ||
                    (isAccel && effect.constraint.allowed.includes("accel")) ||
                    (isGrandwalker && effect.constraint.allowed.includes("grandwalker"))
                if (ok) continue
                noteCoverage(effect, "globalConstraint")
                return "効果により、このスピリットカードは召喚できません"
            }
        }
    }

    // 手元のカードの使用禁止（G45-32・BS45-X03・Q7426）：通常召喚は止める。
    // フィールドの効果で手元のカードを対象にして召喚するのは手元のカードの効果を使っていないため通る（Q22922：創界神アテナ【神域】）
    if (a.from === "tegamoto" && a.cause === "normal") {
        const tegamotoBan = tegamotoCardsBanned(board, a.pid, a.cardId)
        if (tegamotoBan) return tegamotoBan
    }

    // globalConstraint "lifeToll"（gate:"summon"：SD40-001）：通常のライフコアが足りなければ召喚不可（Q16881・Q16882）
    const lifeTollDenial = lifeTollSummonDenial(board, a.pid, a.cardId, { from: a.from, cause: a.cause, effectSource })
    if (lifeTollDenial) return lifeTollDenial

    // globalConstraint "summonBurstDiscardToll"（F51-15・BS51-034）：相手がトラッシュからスピリットを召喚するとき自分のバーストを破棄できなければ召喚不可（Q8069）
    const burstTollDenial = summonBurstDiscardTollDenial(board, card, a.pid, a.from, suppCtx)
    if (burstTollDenial) return burstTollDenial

    // 旋風渦巻く渓谷（両陣営の発生源のうち最も厳しい値）。「5体以上召喚できない」は召喚の結果5体以上になる召喚を止める＝データの max は4（2026-10-30 ユーザー確認）
    const combinesDirectly = a.braveTargetInstanceId !== undefined || (a.mayCombine === true && card.type === "brave" && braveCombineCandidates(board, a.pid, a.cardId).length > 0)
    if (board.phase === "main" && !combinesDirectly) {
        let cap: number | null = null
        for (const p of both) {
            for (const { effect, inst } of globalConstraintsOf(board, p, "maxSpiritsOnField")) {
                if (isCantSummonOrKourinSuppressed(board, p, inst)) continue
                noteCoverage(effect, "globalConstraint")
                cap = cap === null ? effect.constraint.max : Math.min(cap, effect.constraint.max)
            }
        }
        if (cap !== null && board.players[a.pid].field.spirits.length >= cap) return `効果により、スピリットは${cap}体までしか召喚できません`
    }

    // 発生源の持ち主から見た相手（召喚する側）への制限。数えるのはこのターンに出た体数（通常・効果を合算）
    const mine = board.players[a.pid].field.spirits
    const opp = (a.pid === "p1" ? "p2" : "p1")
    for (const { effect, inst } of globalConstraintsOf(board, opp, "summonLimitByCostForOpponent")) {
        if (isCantSummonOrKourinSuppressed(board, opp, inst)) continue
        const { maxCost, limit } = effect.constraint
        if (card.cost > maxCost) continue
        if (countSummonsThisTurn(board, a.pid, (c) => c.type === "spirit" && c.cost <= maxCost) >= limit) {
            return `効果により、コスト${maxCost}以下のスピリットはこのターンあと召喚できません`
        }
    }
    if (card.type === "spirit" || card.type === "ultimate") {
        for (const { effect, inst } of globalConstraintsOf(board, opp, "opponentSpiritFieldCap")) {
            if (isCantSummonOrKourinSuppressed(board, opp, inst)) continue
            noteCoverage(effect, "globalConstraint")
            if (mine.length >= effect.constraint.max) return `効果により、スピリット/アルティメットは${effect.constraint.max}体までしか召喚できません`
        }
    }
    if ((a.from === "hand" || a.from === "tegamoto") && (card.type === "spirit" || card.type === "ultimate")) {
        for (const { effect, inst } of globalConstraintsOf(board, opp, "summonLimitByEffectForOpponent")) {
            if (isCantSummonOrKourinSuppressed(board, opp, inst)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === opp)) continue
            if (!effect.constraint.from.includes(a.from)) continue
            if (!effect.constraint.kinds.includes(card.type)) continue
            if (isVanillaCard(card)) continue
            if (a.from === "tegamoto" ? tegamotoImmuneFor(board, a.pid, opp, { kind: "card", cardId: a.cardId, faceDown: false }) : cardSelfImmuneInZone(board, a.pid, a.cardId, a.from, opp)) continue
            const used = countSummonsThisTurn(board, a.pid, (c, from) =>
                (from === "hand" || from === "tegamoto") &&
                effect.constraint.from.includes(from) &&
                (c.type === "spirit" || c.type === "ultimate") &&
                effect.constraint.kinds.includes(c.type) &&
                !isVanillaCard(c),
            )
            if (used >= effect.constraint.limit) {
                noteCoverage(effect, "globalConstraint")
                return effect.constraint.kinds.includes("ultimate")
                    ? "効果により、効果の記述を持つスピリット/アルティメットはこのターンあと召喚できません"
                    : "効果により、効果の記述を持つスピリットはこのターンあと召喚できません"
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

function handSummonCostPayableForPay(board: Board, pid: PlayerId, cardData: CardData, paid: number, fullReduction: boolean, spiritStateOnly: boolean): boolean {
    const p = board.players[pid]
    const toll = summonVoidToll(board, cardData, pid, undefined)
    // 合体先候補があるブレイヴは合体召喚（維持コア0）で出せる（keywordRewritePayable と同じ形。#2529）
    const maintain = cardData.type === "brave" && !spiritStateOnly && braveCombineCandidates(board, pid, cardData.cardId).length > 0 ? 0 : summonMinCores(board, pid, cardData)
    const preludeCost = freeSummonPreludeSetCost(board, pid, cardData.cardId)
    return voidTollPayable(board, pid, toll) && p.reserve + costSpendableField(board, pid) >= maintain + Math.max(0, effectiveCost(board, pid, cardData, false, [], false, true, fullReduction, undefined, preludeCost, undefined, true) - paid) + toll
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
    // BSC33-052-1：【オンステージ】の「コストを支払わずに」を有償に変更できる間は、
    // 変更を決める前（keywordPayRewrite 未設定）の候補判定では無償・有償のどちらかで
    // 召喚できるカードを候補にする（起動可否・画面表示が変更後の候補を消さないため）。
    // 決めた後は選んだ側だけで判定する
    const rewriteKeyword = action.payCost ? null : keywordSummonPayRewriteKeyword(action.summonedBy)
    const rewrite = rewriteKeyword !== null && action.keywordPayRewrite === undefined
        ? keywordSummonPayRewrite(board, owner, rewriteKeyword)
        : null
    const rewrittenPay = typeof action.keywordPayRewrite === "object" ? action.keywordPayRewrite.pay : null
    const effSrc = ctx?.effectSource ?? (self ? { pid: owner, type: card(self.cardId).type, cardId: self.cardId, instanceId: self.instanceId } : undefined)
    const denialFor = (paid: boolean): string | null =>
        summonDenial(
            board,
            {
                pid: owner,
                cardId: candidateId,
                from: zone,
                cause: "effect",
                mayCombine: true,
                ...(paid ? { paid: true as const } : {}),
                ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}),
            },
            effSrc,
            countedForCondition,
        )
    if (action.payCost || rewrittenPay !== null) {
        if (denialFor(true)) return false
    } else if (rewrite !== null) {
        if (denialFor(false) && (denialFor(true) || !effectSummonPayable(board, owner, candidate, rewrite.pay, self, zone))) return false
    } else if (denialFor(false)) return false
    if (action.bravesOnly ? candidate.type !== "brave" : zone !== "hand" ? candidate.type !== "spirit" : !isSpiritCard(candidateId, false)) return false
    if (action.combinableWithSelf && (!self || !braveCombinableWithHost(board, owner, self, candidateId))) return false
    if (action.colorFilter !== undefined) {
        const wantedColors = Array.isArray(action.colorFilter) ? action.colorFilter : [action.colorFilter]
        if (!wantedColors.some((c) => cardHasColor(candidate, c, zone === "hand" ? "hand" : "other"))) return false
    }
    if (action.sameFamilyAsSelf) {
        if (!selfFamily) return false
        if (!cardHasFamily(board, owner, candidate, selfFamily)) return false
    }
    if (action.familyFilter !== undefined && !cardHasFamily(board, owner, candidate, action.familyFilter)) return false
    const candidateCost = zone === "hand" || zone === "trash" ? zoneCardCostAs(board, owner, candidate, zone) ?? candidate.cost : candidate.cost
    if (action.costFilter !== undefined) {
        const costFilter = action.costFilter
        const ok = (cost: number): boolean => (typeof costFilter === "number" ? cost === costFilter : matchesCostFilter(cost, costFilter))
        const asCost = action.summonedBy === "fchange" ? fchangeCostAs(board, owner, candidateId) : undefined
        if (!ok(candidateCost) && (asCost === undefined || !ok(asCost))) return false
    }
    if (action.symbolCount !== undefined && candidate.symbol.length !== action.symbolCount) return false
    // 候補の名前は付与名（nameAsGrant）込みで見る。トラッシュは trashNameAs も読む trashCardNameMatches を通す
    const candidateGrantedNames = grantedZoneNames(board, owner, candidateId)
    const candidateNameIncludes = (needle: string): boolean =>
        (zone === "trash" ? trashCardNameMatches(candidateId, needle, board) : candidate.name.includes(needle)) ||
        candidateGrantedNames.some((g) => g.includes(needle))
    if (action.nameIncludes !== undefined && !candidateNameIncludes(action.nameIncludes)) return false
    if (action.nameExcludes !== undefined && candidateNameIncludes(action.nameExcludes)) return false
    if (action.namePair !== undefined && !action.namePair.some((n) => !(action.namePairUsed ?? []).includes(n) && candidateNameIncludes(n))) return false
    if (action.nameExcludesSelf === true && self && candidateNameIncludes(card(self.cardId).name)) return false
    if (action.maxCostFromOwnTrashCores && candidateCost > player.trashCores) return false
    if (action.keywordFilter !== undefined && !hasKeyword(candidateId, action.keywordFilter)) return false
    if (action.pick !== undefined && !matchesPick(candidateId, action.pick, zone === "hand" ? candidateCost : undefined, self?.cardId, board, owner)) return false
    if (action.payCost && !(action.summonedBy === "triggerCounter" && triggerCounterFree(board, owner, "brave")) && !handSummonCostPayableForPay(board, owner, candidate, action.costPaidAsIfCounter === undefined ? 0 : (ctx?.counted ? ctx.counted(action.costPaidAsIfCounter, self) : 0), action.fullReduction === true, action.spiritStateOnly === true)) return false
    // 変更して有償で召喚する側は、支払い＋維持コアをリザーブとフィールドのコアで払える候補だけ
    if (rewrittenPay !== null && !effectSummonPayable(board, owner, candidate, rewrittenPay, self, zone)) return false
    return true
}

// 効果召喚の支払い（固定額1等）＋維持コア＋通行料を、リザーブとフィールドのコアで払えるか。
// 実際の支払い（summonFreeFromHandIndex の effectPay）と同じ財布で見る。
// moveCards の召喚をコストにする pay（BS53-CP05「召喚することで回復する」）の成立判定もここを読む
export function effectSummonPayable(
    board: Board,
    owner: PlayerId,
    candidate: CardData,
    pay: EffectPay,
    self: CardInstance | null,
    zone: SummonZone,
): boolean {
    const preludeCost = zone === "hand" && pay === "cost" ? freeSummonPreludeSetCost(board, owner, candidate.cardId) : undefined
    const { cost } = resolveEffectPay(board, owner, candidate, pay, {
        fromHand: zone === "hand",
        ...(preludeCost !== undefined ? { costOverride: preludeCost } : {}),
        effectSummon: true,
        effectSourceColors: self ? card(self.cardId).colors : [],
        summonSuppression: undefined,
    })
    const maintain = candidate.type === "brave" && braveCombineCandidates(board, owner, candidate.cardId).length > 0
        ? 0
        : summonMinCores(board, owner, candidate)
    const toll = summonVoidToll(board, candidate, owner, undefined)
    return voidTollPayable(board, owner, toll) && board.players[owner].reserve + costSpendableField(board, owner) >= cost + maintain + toll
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

// F30-2（BSC30-002-1）：期間つきの「コストを支払わずに召喚できない」（noFreeSummonForPid）の判定。
// shared/rules/summonGate.ts と server/src/logic/summonGate.ts の両方から呼ぶ
export function noFreeSummonForPidDenial(board: Board, pid: PlayerId, cardType: "spirit" | "brave", isBurst: boolean): string | null {
    for (const { rule, ownerPid } of timedPlayerRulesWithOwner(board, pid)) {
        if (rule.type !== "noFreeSummonForPid") continue
        if (isCantSummonOrKourinSuppressed(board, ownerPid)) continue
        if (!rule.kinds.includes(cardType)) continue
        if (rule.burst === "allowed" && isBurst) continue
        return cardType === "brave" ? "コストを支払わなければブレイヴを召喚できません" : "コストを支払わなければスピリットを召喚できません"
    }
    return null
}
