// 召喚を止める禁止の問い合わせ。召喚の制限は効果文に「通常の召喚」と書かれていなければ、効果による召喚にも効く
// （2026-10-29 ユーザー確認。docs/design/EFFECT_GATE.md §4 PR 2a）。新しい禁止はここへ足す
import { nexusInstances, nexusKindRules } from "../../../shared/rules/grandwalker"
import { noteCoverage } from "../../../shared/coverage"
import { instKind, canExhaustNexus, cardHasFamily, costExhaustLocked, onlyUsableDenial, effectSources, isVanillaCard, timedPlayerRules, trashFrozen, countSpiritsWeighted, instMatchesCostFilter, matchesTarget } from "../../../shared/rules"
import { matchesPick } from "../../../shared/rules/cardPick"
import { isWaiting } from "../../../shared/rules/waiting"
import { countSummonsThisTurn, isCantSummonOrKourinSuppressed, noFreeSummonForPidDenial } from "../../../shared/rules/summonGate"
import { timedPlayerRulesWithOwner } from "../../../shared/rules/constraints"
import { isOpponentSpiritSuppressedDuringSummon, suppressionContextFromEffect } from "../../../shared/rules/summonSuppression"
import type { EffectSourceContext } from "../../../shared/board"
import { entryActive } from "../../../shared/rules/effectStop"
import { handIgnoresBan } from "../../../shared/rules/handImmunity"
import { cardSelfImmuneInZone } from "../../../shared/rules/cardSelfImmunity"
import { tegamotoImmuneFor } from "../../../shared/rules/tegamotoImmunity"
import { lifeTollSummonDenial } from "../../../shared/rules/lifeToll"
import { summonBurstDiscardTollDenial } from "../../../shared/rules/summonToll"
import { braveCombineCandidates } from "../../../shared/summon"
import { cantSummonByCostDenial } from "../../../shared/cost"
import { effectUltimateSummonTollDenial } from "../../../shared/rules/effectUltimateSummonToll"
import type { CardData, CardInstance, Color, EffectAction, EffectCounter, EffectDef, GameState, PendingChoice, PlayerId, ResolvedTargetFilter, SummonConditionExhaustChoice } from "../type"
import type { IfCond } from "../types/effectAction"
import { countEffectCounter } from "./EffectModules"
import { currentLevel, getCard, log, opponentOf, suspend } from "./GameState"
import { exhaustNexus, exhaustSpirit } from "./state/exhaust"
import { summonExtraExcludePlan } from "./summonCostRules"
import { summonHandCostCandidates, summonHandCostNeed } from "./summonHandCost"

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
    summonedBy?: string // 召喚を行うキーワード（【進化】・【超進化】・【ジョグレス進化】・【オンステージ】等）
    effectSource?: EffectSourceContext // 起動判定時など currentEffectSource 未設定時に渡す発生源
    beforeTrash?: true // デッキ破棄でトラッシュに置くかわりに召喚する（beforeTrash。Q6491）。from:"trash" でもトラッシュ凍結では止めない
}

// ネクサスを場へ出す入口の禁止の問い合わせ（コストを支払わずに配置する効果が、配置の前に呼ぶ）。
// 「コストを支払わなければ配置できない」（noFreeSummon）のネクサスは、コストを支払って配置するもの（paid）だけが成り立つ
export function placeDenial(cardId: string, paid: boolean): string | null {
    if (paid) return null
    const card = getCard(cardId)
    if (card.type !== "nexus") return null
    const noFree = card.effects.find((e) => e.kind === "noFreeSummon")
    if (!noFree) return null
    noteCoverage(noFree, "noFreeSummon")
    return "コストを支払わなければ配置できません"
}

function globalConstraintsOf(state: GameState, pid: PlayerId, type: string, withBraves = false) {
    const out: { effect: any; inst: ReturnType<typeof effectSources>[number] }[] = []
    const owners = state.players[pid].field
    const insts = withBraves ? effectSources(state, pid) : [...owners.spirits, ...nexusInstances(state.players[pid])]
    for (const inst of insts) {
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== type) continue
            if (!entryActive(state, pid, inst, effect, level)) continue
            out.push({ effect, inst })
        }
    }
    return out
}

// 無視の払い方：plain＝無条件、soul＝支払いに[ソウルコア]を含める、exhaust＝発生源を疲労させる（SD36-005）
type SummonConditionIgnoreMode = "plain" | "soul" | "exhaust"

function summonConditionIgnoreSources(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"],
    mode: SummonConditionIgnoreMode,
): CardInstance[] {
    const out: CardInstance[] = []
    for (const source of effectSources(state, pid)) {
        for (const effect of getCard(source.cardId).effects) {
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
            if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
            if (mode === "exhaust") {
                // 疲労させられない発生源は候補にならない（疲労済み・待機中・ネクサス疲労禁止・効果では疲労しない）
                if (source.isRested || isWaiting(source) || costExhaustLocked(state, pid, source)) continue
                if (state.players[pid].field.nexuses.includes(source) && !canExhaustNexus(state, pid)) continue
            }
            if (effect.colorFilter !== undefined && !card.colors.includes(effect.colorFilter)) continue
            if (effect.familyFilter !== undefined && !cardHasFamily(state, pid, card, effect.familyFilter)) continue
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
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"],
    mode: SummonConditionIgnoreMode,
): boolean {
    return summonConditionIgnoreSources(state, pid, card, from, mode).length > 0
}

// 発生源を疲労させることで召喚条件を無視できる発生源（SD36-005）。条件を満たしている・条件が無いときは空
export function summonConditionIgnoreExhaustSources(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"] = "hand",
): CardInstance[] {
    if (card.summonCondition === undefined) return []
    if (summonConditionMet(state, pid, card, from)) return []
    return summonConditionIgnoreSources(state, pid, card, from, "exhaust")
}

// 召喚条件を疲労で無視できる発生源が2つ以上あるとき、どれを疲労させるか選ばせる
// （SD36-005。2026-12-20 ユーザー確認。候補1つ・非対話は自動で聞かない）。
// resumeAction は選択の答えを受けて同じ召喚を再開する action で、
// conditionExhaustChoice: "asked" を載せてあること。再開側は
// resolveAskedSummonConditionExhaustChoice で答えを {sourceId} に直して運び直す
export function askSummonConditionExhaustChoice(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"],
    resumeAction: EffectAction,
    selfInstanceId: string | null,
): boolean {
    if (!state.interactiveTargets) return false
    const candidates = summonConditionIgnoreExhaustSources(state, pid, card, from)
    if (candidates.length <= 1) return false
    suspend(state, {
        pid,
        kind: "target",
        prompt: `${card.name}の召喚条件を無視するために疲労させるカードを選んでください`,
        candidates: candidates.map((source) => source.instanceId),
        optional: false,
        action: resumeAction,
        selfInstanceId,
    })
    return true
}

// 選択待ちからの再開で、答えを運べる形に直す。選んだ発生源がもう候補でなければ
// （選択の間に盤面が動いた等）自動選択（先頭）に倒す
export function resolveAskedSummonConditionExhaustChoice(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"],
    targetInstanceId: string | undefined,
): SummonConditionExhaustChoice | undefined {
    if (targetInstanceId === undefined) return undefined
    const candidates = summonConditionIgnoreExhaustSources(state, pid, card, from)
    return candidates.some((source) => source.instanceId === targetInstanceId) ? { sourceId: targetInstanceId } : undefined
}

// プレイヤー自身の召喚操作（手札／トラッシュ）用。答えを持って元の操作をやり直す
// （choice.ts の summonConditionExhaustPick）。効果召喚は askSummonConditionExhaustChoice の方
export function askSummonConditionExhaustPick(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"],
    resume: NonNullable<PendingChoice["summonConditionExhaustPick"]>["resume"],
): boolean {
    if (!state.interactiveTargets) return false
    const candidates = summonConditionIgnoreExhaustSources(state, pid, card, from)
    if (candidates.length <= 1) return false
    // クライアントが最初から答えを送ってきた場合は候補に入っているときだけ受け付ける。
    // 候補外の id は答えとして扱わず、改めて選ばせる
    if (resume.conditionExhaustSourceId !== undefined && candidates.some((source) => source.instanceId === resume.conditionExhaustSourceId)) return false
    suspend(state, {
        pid,
        kind: "target",
        prompt: `${card.name}の召喚条件を無視するために疲労させるカードを選んでください`,
        candidates: candidates.map((source) => source.instanceId),
        optional: false,
        action: { type: "noop" },
        selfInstanceId: null,
        summonConditionExhaustPick: { resume },
    })
    return true
}

export function summonConditionExhaustChosenId(choice: SummonConditionExhaustChoice | undefined): string | undefined {
    return choice !== undefined && choice !== "asked" ? choice.sourceId : undefined
}

// 召喚条件を発生源の疲労で無視する支払い（SD36-005）。候補は宣言時点で掴み、
// 返した関数を召喚が成立する直前に呼んで疲労させる（支払いで発生源のLvが下がっても掴んだ候補を使う）。
// 候補が複数あるときは対話時に選ばせた発生源（chosenSourceId）を使い、無ければ先頭を使う。
// 疲労はコストとして疲労の入口を通す（payAssistByExhaust の肩代わりと同じ通し方）
export function paySummonConditionIgnoreByExhaust(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"] = "hand",
    chosenSourceId?: string,
): () => void {
    const candidates = summonConditionIgnoreExhaustSources(state, pid, card, from)
    const source = candidates.find((candidate) => candidate.instanceId === chosenSourceId) ?? candidates[0]
    return () => {
        if (source === undefined || source.isRested) return
        const cause = { kind: "cost", actorPid: pid, sourceType: getCard(source.cardId).type, sourceInstanceId: source.instanceId } as const
        const exhausted = nexusInstances(state.players[pid]).includes(source)
            ? exhaustNexus(state, pid, source, cause)
            : exhaustSpirit(state, pid, source, cause)
        if (exhausted) log(state, `${state.players[pid].name}は${getCard(source.cardId).name}を疲労させ、${card.name}の召喚条件を無視した。`)
    }
}

// 召喚条件の判定。支払いでコアが尽きて条件のスピリットが消えても、宣言時に満たしていれば召喚できる（Q487）ので、
// 支払いの前に呼ぶこと。破壊待機のスピリットは場に残っているので countEffectCounter がそのまま数える（A6）
// summonConditionIgnore（SD28-007）は、バースト効果による召喚（from:"burst"）には効かない（Q19740）。
// ただし burstOnly:true のエントリ（BS28-066）はその逆で、バースト効果による召喚のときにだけ効く
export function summonConditionMet(state: GameState, pid: PlayerId, card: CardData, from: SummonAttempt["from"] = "hand"): boolean {
    if (card.summonCondition === undefined) return true
    if (from === "revealed") {
        const selfIgnore = card.effects.find((e) => e.kind === "summonConditionIgnoreSelf" && e.from === "revealed")
        if (selfIgnore) {
            noteCoverage(selfIgnore, "summonConditionIgnoreSelf")
            return true
        }
    }
    if (summonConditionIgnoreMatches(state, pid, card, from, "plain")) return true
    let countOwnUltimatesAsSpirits = false
    const selfOnlyUltimateIds = new Set<string>()
    let minSpiritCost: number | undefined
    const nexusAs: NonNullable<Extract<EffectDef, { kind: "summonConditionUltimatesAsSpirits" }>["selfAsSpirits"]>[] = []
    if (card.type === "ultimate") {
        for (const source of effectSources(state, pid)) {
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "summonConditionUltimatesAsSpirits") continue
                if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                if (effect.familyFilter !== undefined && !cardHasFamily(state, pid, card, effect.familyFilter)) continue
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
            for (const { effect } of globalConstraintsOf(state, p, "summonConditionExcludeSpiritCost", true)) {
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn === "own" && state.turnPlayer !== p) continue
                if (effect.turn === "opponent" && state.turnPlayer === p) continue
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
                state,
                pid,
                pid,
                (s) =>
                    matchesTarget(state, pid, s, filter) &&
                    // selfOnly の発生源以外のアルティメットは、全体を数える効果が無い限り数えない
                    (countOwnUltimatesAsSpirits || instKind(s) !== "ultimate" || selfOnlyUltimateIds.has(s.instanceId) || baseKinds.includes("ultimate")) &&
                    (minSpiritCost === undefined || instKind(s) === "ultimate" || instMatchesCostFilter(s, { min: minSpiritCost })),
                undefined,
                filter,
            )
        }
        return countEffectCounter(state, pid, opponentOf(pid), null, counter)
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
    state: GameState,
    pid: PlayerId,
    card: CardData,
    from: SummonAttempt["from"] = "hand",
    paid = true,
): boolean {
    if (!paid || card.summonCondition === undefined) return false
    if (summonConditionMet(state, pid, card, from)) return false
    return summonConditionIgnoreMatches(state, pid, card, from, "soul")
}

export function summonDenial(state: GameState, a: SummonAttempt): string | null {
    const card = getCard(a.cardId)
    const both: PlayerId[] = ["p1", "p2"]
    const effSrc = a.effectSource ?? state.currentEffectSource
    // FTS-4（Q17255）：相手の効果では防げないバースト効果による召喚は、相手の召喚禁止・制限を貫通する
    const unpreventable = a.cause === "effect" && effSrc?.unpreventableByOpponent === true && effSrc.pid === a.pid
    const suppCtx = a.cause === "effect" ? suppressionContextFromEffect(a.pid, a.paid === true, card, a.summonedBy, effSrc) : undefined

    // 効果による召喚でも条件が要る（Q445）。満たさない召喚は呼び出し側で不発になり、カードは元の場所に残る
    if (
        card.type === "ultimate" &&
        a.ignoreCondition !== true &&
        !summonConditionMet(state, a.pid, card, a.from) &&
        !(a.paid === true && summonConditionIgnoreNeedsSoulCore(state, a.pid, card, a.from, true)) &&
        summonConditionIgnoreExhaustSources(state, a.pid, card, a.from).length === 0
    ) {
        return "召喚条件を満たしていません"
    }

    const onlyBy = onlyUsableDenial(state, a.pid, a.cardId)
    if (onlyBy) return onlyBy

    if (a.cause === "effect") {
        // BS12-072：効果による召喚が両陣営で禁じられている間
        for (const p of both) {
            if (unpreventable && p !== a.pid) continue
            for (const { effect, inst } of globalConstraintsOf(state, p, "noSummonByEffect", true)) {
                if (isCantSummonOrKourinSuppressed(state, p, inst)) continue
                if (isOpponentSpiritSuppressedDuringSummon(state, a.pid, card, p, inst, suppCtx, "beforeDeclaration")) continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.constraint.opponentOnly === true) {
                    if (p === a.pid) continue
                    // 相手自身の効果またはバースト効果のみ止める（発生源の持ち主の効果で相手が召喚する場合は止めない）
                    if (effSrc !== undefined && effSrc.pid === p && a.viaBurstAction !== true && effSrc.burst !== true) continue
                    if (!effect.constraint.cardTypes.includes(card.type)) continue
                    // 手札のカードが耐性を持つ場合は召喚できる（Q14250・Q14252）。バースト効果は from:"burst" なので貫通しない（Q14251）
                    if (a.from === "hand" && handIgnoresBan(state, a.pid, true, p, getCard(inst.cardId).type, a.cardId)) continue
                    noteCoverage(effect, "globalConstraint")
                    return "相手の効果/バースト効果による召喚が禁じられています"
                }
                if (effect.constraint.spiritOnly && card.type !== "spirit") continue
                return "効果による召喚が禁じられています"
            }
        }
        const ultTollDenial = unpreventable ? null : effectUltimateSummonTollDenial(state, a.pid, card)
        if (ultTollDenial) return ultTollDenial
        if (timedPlayerRulesWithOwner(state, a.pid).some(({ rule: r, ownerPid }) => r.type === "noSummonByEffectForPid" && r.cardTypes.includes(card.type) && !(unpreventable && ownerPid !== a.pid) && !isCantSummonOrKourinSuppressed(state, ownerPid))) {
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

    // 手札を払うカードは、どの経路の召喚でも払えなければ召喚できない
    const handNeed = summonHandCostNeed(card)
    if (handNeed !== null && summonHandCostCandidates(state, a.pid, card).length < handNeed.count) {
        return `手札のカードを${handNeed.exclude ? "ゲームから除外し" : "破棄し"}なければ召喚できません`
    }

    // 効果による召喚でも「このカードを召喚するとき、〜除外しなければ召喚できない」（CB06-041）の条件を満たす必要がある
    if (a.cause === "effect") {
        const selfTrashIdx = a.from === "trash" ? state.players[a.pid].trashCards.indexOf(a.cardId) : -1
        const excludePlan = summonExtraExcludePlan(state, a.pid, card, undefined, selfTrashIdx >= 0 ? [selfTrashIdx] : undefined)
        if ("error" in excludePlan) return excludePlan.error
    }

    // 効果による召喚はコストを支払うものだけが成り立つ（0コストを払う通常の召喚は止めない）。ネクサスの配置の入口は別（placeDenial）
    if (a.cause === "effect" && !a.paid) {
        const noFree = card.effects.find((e) => e.kind === "noFreeSummon")
        if (noFree) {
            noteCoverage(noFree, "noFreeSummon")
            return "コストを支払わなければ召喚できません"
        }
    }

    if (a.cause === "effect" && a.from === "trash" && a.beforeTrash !== true && trashFrozen(state, a.pid, a.cardId)) return "トラッシュのカードは効果を受けない"

    if (a.cause === "effect" && !a.paid && (card.type === "brave" || card.type === "spirit")) {
        const isBurst = a.viaBurstAction === true || effSrc?.burst === true
        const currentCost = a.currentCost ?? card.cost
        const srcTypes = [
            ...(effSrc?.type !== undefined ? [effSrc.type] : []),
            ...(effSrc?.extraSourceTypes ?? []),
        ]
        for (const p of both) {
            if (unpreventable && p !== a.pid) continue
            for (const { effect, inst } of globalConstraintsOf(state, p, "noFreeSummonByEffect", true)) {
                if (isCantSummonOrKourinSuppressed(state, p, inst)) continue
                if (isOpponentSpiritSuppressedDuringSummon(state, a.pid, card, p, inst, suppCtx, "beforeDeclaration")) continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (state.turnPlayer === p)) continue
                if (effect.constraint.opponentOnly === true && p === a.pid) continue
                if (!effect.constraint.kinds.includes(card.type)) continue
                if (effect.constraint.burst === "allowed" && isBurst) continue
                if (effect.constraint.maxCost !== undefined && currentCost > effect.constraint.maxCost) continue
                if (effect.constraint.sourceTypes !== undefined && !srcTypes.some((t) => effect.constraint.sourceTypes!.includes(t))) continue
                noteCoverage(effect, "globalConstraint")
                return card.type === "brave" ? "コストを支払わなければブレイヴを召喚できません" : "コストを支払わなければスピリットを召喚できません"
            }
        }
        const timedNoFree = unpreventable ? null : noFreeSummonForPidDenial(state, a.pid, card.type, isBurst)
        if (timedNoFree !== null) return timedNoFree
    }

    // BS16-058サテライド・バード（ブレイヴは対象外）
    if (card.type === "spirit" && (a.viaBurstAction || effSrc?.burst) && timedPlayerRulesWithOwner(state, a.pid).some(({ rule: c, ownerPid }) => c.type === "noBurstSpiritSummonForPid" && !(unpreventable && ownerPid !== a.pid) && !isCantSummonOrKourinSuppressed(state, ownerPid))) {
        return "このターンの間バースト効果でスピリットを召喚できません"
    }

    // コストで絞る召喚禁止（BS33-004-1）。通常・効果・バーストを問わず、現在のコストで判定する
    const byCost = unpreventable ? null : cantSummonByCostDenial(state, a.pid, card, a.from === "hand" || a.from === "trash" || a.from === "deck" || a.from === "burst" ? a.from : "other", a.currentCost)
    if (byCost) return byCost

    // CardPick で絞る召喚禁止（BS41-081-1 系統「異魔神」ブレイヴカード等）。通常・効果の召喚とも止める
    for (const p of both) {
        if (unpreventable && p !== a.pid) continue
        for (const { effect, inst } of globalConstraintsOf(state, p, "cantSummonPick", true)) {
            if (isCantSummonOrKourinSuppressed(state, p, inst)) continue
            if (isOpponentSpiritSuppressedDuringSummon(state, a.pid, card, p, inst, suppCtx, "beforeDeclaration")) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (state.turnPlayer === p)) continue
            if (effect.constraint.side === "opponent" && p === a.pid) continue
            if (effect.constraint.fromHandOnly === true && a.from !== "hand") continue
            if (!matchesPick(a.cardId, effect.constraint.pick, undefined, undefined, state, a.pid)) continue
            // 手札保護（Q6686）・手元自身耐性（S7・BS46-040 Q7469）：相手の効果による召喚禁止を受けない
            if (handIgnoresBan(state, a.pid, a.from === "hand", p, getCard(inst.cardId).type, a.cardId)) continue
            if (a.from === "tegamoto" && tegamotoImmuneFor(state, a.pid, p, { kind: "card", cardId: a.cardId, faceDown: false })) continue
            noteCoverage(effect, "globalConstraint")
            return "効果により、このカードは召喚できません"
        }
    }

    // G46-9（BS46-044 Lv2）：お互い、指定発生源（バースト/【アクセル】/創界神ネクサス）の効果以外でスピリットカードを召喚できない。
    // ブレイヴ・アルティメット・《煌臨》は止めない
    if (card.type === "spirit") {
        const src = effSrc
        const isBurst = a.cause === "effect" && (a.viaBurstAction === true || src?.burst === true)
        const isAccel = a.cause === "effect" && src?.usedVia === "accel"
        const isGrandwalker = a.cause === "effect" && src?.cardId !== undefined && nexusKindRules(src.cardId).zone === "grandwalkers"
        for (const p of both) {
            if (unpreventable && p !== a.pid) continue
            for (const { effect, inst } of globalConstraintsOf(state, p, "spiritSummonSourceOnly", true)) {
                if (isCantSummonOrKourinSuppressed(state, p, inst)) continue
                if (isOpponentSpiritSuppressedDuringSummon(state, a.pid, card, p, inst, suppCtx, "beforeDeclaration")) continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (state.turnPlayer === p)) continue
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

    // globalConstraint "lifeToll"（gate:"summon"：SD40-001・BS48-085）：通常のライフコアが足りなければ召喚不可（Q16881・Q16882）
    const lifeTollDenial = unpreventable ? null : lifeTollSummonDenial(state, a.pid, a.cardId, { from: a.from, cause: a.cause, effectSource: state.currentEffectSource, paidSourceIds: state.summonBatch !== undefined ? state.summonBatchLifeTollPaid : undefined })
    if (lifeTollDenial) return lifeTollDenial

    // globalConstraint "summonBurstDiscardToll"（F51-15・BS51-034）：相手がトラッシュからスピリットを召喚するとき自分のバーストを破棄できなければ召喚不可（Q8069）
    const burstTollDenial = unpreventable ? null : summonBurstDiscardTollDenial(state, card, a.pid, a.from, suppCtx)
    if (burstTollDenial) return burstTollDenial

    // 旋風渦巻く渓谷（両陣営の発生源のうち最も厳しい値）。「5体以上召喚できない」は召喚の結果5体以上になる召喚を止める＝データの max は4（2026-10-30 ユーザー確認）
    const combinesDirectly = a.braveTargetInstanceId !== undefined || (a.mayCombine === true && card.type === "brave" && braveCombineCandidates(state, a.pid, a.cardId).length > 0)
    if (state.phase === "main" && !combinesDirectly) {
        let cap: number | null = null
        for (const p of both) {
            if (unpreventable && p !== a.pid) continue
            for (const { effect, inst } of globalConstraintsOf(state, p, "maxSpiritsOnField")) {
                if (isCantSummonOrKourinSuppressed(state, p, inst)) continue
                noteCoverage(effect, "globalConstraint")
                cap = cap === null ? effect.constraint.max : Math.min(cap, effect.constraint.max)
            }
        }
        if (cap !== null && state.players[a.pid].field.spirits.length >= cap) return `効果により、スピリットは${cap}体までしか召喚できません`
    }

    // 発生源の持ち主から見た相手（召喚する側）への制限。数えるのはこのターンに出た体数（通常・効果を合算）
    if (unpreventable) return null
    const mine = state.players[a.pid].field.spirits
    const opp = opponentOf(a.pid)
    for (const { effect, inst } of globalConstraintsOf(state, opp, "summonLimitByCostForOpponent")) {
        if (isCantSummonOrKourinSuppressed(state, opp, inst)) continue
        const { maxCost, limit } = effect.constraint
        if (card.cost > maxCost) continue
        if (countSummonsThisTurn(state, a.pid, (c) => c.type === "spirit" && c.cost <= maxCost) >= limit) {
            return `効果により、コスト${maxCost}以下のスピリットはこのターンあと召喚できません`
        }
    }
    if (card.type === "spirit" || card.type === "ultimate") {
        for (const { effect, inst } of globalConstraintsOf(state, opp, "opponentSpiritFieldCap")) {
            if (isCantSummonOrKourinSuppressed(state, opp, inst)) continue
            noteCoverage(effect, "globalConstraint")
            if (mine.length >= effect.constraint.max) return `効果により、スピリット/アルティメットは${effect.constraint.max}体までしか召喚できません`
        }
    }
    if ((a.from === "hand" || a.from === "tegamoto") && (card.type === "spirit" || card.type === "ultimate")) {
        for (const { effect, inst } of globalConstraintsOf(state, opp, "summonLimitByEffectForOpponent")) {
            if (isCantSummonOrKourinSuppressed(state, opp, inst)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (state.turnPlayer === opp)) continue
            if (!effect.constraint.from.includes(a.from)) continue
            if (!effect.constraint.kinds.includes(card.type)) continue
            if (isVanillaCard(card)) continue
            if (a.from === "tegamoto" ? tegamotoImmuneFor(state, a.pid, opp, { kind: "card", cardId: a.cardId, faceDown: false }) : cardSelfImmuneInZone(state, a.pid, a.cardId, a.from, opp)) continue
            const used = countSummonsThisTurn(state, a.pid, (c, from) =>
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
