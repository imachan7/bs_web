// 対象になるときコストを払って効果を受けない耐性（kind:"targetNegateByHandDiscard"・kind:"targetNegateByExhaust"）の判定と確認。
// probing（候補列挙）では払わない＝対象にはなる。実際に適用する1点だけ守る側へ確認して防ぐ。
import { instKind } from "../../../shared/rules/level"
import { zoneCardId } from "../../../shared/rules/cardFace"
import type { CardInstance, CardType, EffectAction, EffectDef, GameState, KourinMode, PlayerId } from "../type"
import type { EffectAttempt, Resistance } from "../../../shared/rules"
import { battlers, bravesOf, canDiscardHand, cantCombineWithBrave, costExhaustLocked, effectSources, handCardBanned, hostsOf, instColors, isImajinBrave, matchesBraveCondition, matchesFamilyFilter, matchesTarget, matchingImajinSlots, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { costPayPlan } from "../../../shared/rules/coreGate"
import { cardHasFamily } from "../../../shared/rules/keywordState"
import { kourinCheckCard } from "../../../shared/rules/kourin"
import { effectSourceTypeMatches } from "../../../shared/rules/resistance"
import { exhaustBoardResistance, exhaustDenial, type ExhaustCause } from "./exhaustGate"
import { entryActive } from "../../../shared/rules/effectStop"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { noteCoverage } from "../../../shared/coverage"
import { createInstance, currentLevel, getCard, log, noteMissedPayAsk } from "./GameState"
import { attachBrave } from "./brave"
import { doKourinByMode } from "./keywords/kourin"
import { payAutoPlan } from "./payCost"
import { isOnceUsed, markOnceUsed } from "./oncePerTurn"
import { exhaustSpirit } from "./state/exhaust"
import { requestCardChoice, requestChoice } from "./targeting"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { handGainDenial } from "./handGate"
import { takeManyFromHand, addToHand } from "./zones/hand"
import { putToTrash } from "./zones/trash"

// targetNegateByHandDiscard の1エントリが、この対象化に効くか（払えるかは見ない）。bySourceType(s) を省くと相手の全種別の効果
function negateEntryMatches(
    state: GameState,
    targetOwnerPid: PlayerId,
    source: CardInstance,
    effect: Extract<EffectDef, { kind: "targetNegateByHandDiscard" }>,
    target: CardInstance,
    attempt: EffectAttempt,
): boolean {
    const types = effect.bySourceTypes ?? (effect.bySourceType !== undefined ? [effect.bySourceType] : undefined)
    const attemptTypes = [attempt.sourceType, ...(attempt.extraSourceTypes ?? [])]
    if (types !== undefined && !attemptTypes.some((t) => (types as (CardType | undefined)[]).includes(t))) return false
    if (effect.phaseTurn) {
        if (state.phase !== effect.phaseTurn.phase) return false
        if (effect.phaseTurn.turn === "own" && targetOwnerPid !== state.turnPlayer) return false
        if (effect.phaseTurn.turn === "opponent" && targetOwnerPid === state.turnPlayer) return false
    }
    if (effect.target === "self" && target.instanceId !== source.instanceId) return false
    // 「ターンに1回」は個体ごと。払って防いだときに印を付ける（断る・払えないときは消費しない）
    if (effect.oncePerTurn && isOnceUsed(state, targetOwnerPid, source, effect, "triggeredUsedTurn")) return false
    if (effect.familyFilter && !matchesFamilyFilter(state, targetOwnerPid, target, effect.familyFilter)) return false
    if (effect.filter && !matchesTarget(state, targetOwnerPid, target, effect.filter, source.instanceId)) return false
    return true
}

// kind:"targetNegateByExhaust" pay.kind:"self"：回復状態の発生源自身を疲労させて相手の効果を受けないコストを払えるか
function canPayExhaustNegate(state: GameState, targetOwnerPid: PlayerId, source: CardInstance): boolean {
    return !source.isRested && !isTrashWaiting(source) && !costExhaustLocked(state, targetOwnerPid, source)
}

type ExhaustNegateEffect = Extract<EffectDef, { kind: "targetNegateByExhaust" }>

// pay.kind:"opponentSpirit" の候補：カード名 excludeName 以外の、回復状態で疲労させられる相手のスピリット。
// 疲労させられるかは発生源の効果として疲労させる場合の判定（装甲・疲労不可）で見る（BSC32-003。Q12229）。
// すでに疲労状態の相手は候補にならない
export function opponentSpiritExhaustCandidates(
    state: GameState,
    targetOwnerPid: PlayerId,
    source: CardInstance,
    excludeName: string,
): CardInstance[] {
    const opponentPid: PlayerId = targetOwnerPid === "p1" ? "p2" : "p1"
    const cause: ExhaustCause = {
        kind: "effect",
        source: {
            actorPid: targetOwnerPid,
            sourceType: getCard(source.cardId).type,
            sourceColors: instColors(source),
            sourceInstanceId: source.instanceId,
            sourceCardId: source.cardId,
            extraSourceTypes: undefined,
            scope: "targeted",
            pierce: null,
        },
    }
    return battlers(state.players[opponentPid]).filter(
        (inst) =>
            instKind(inst) === "spirit" &&
            getCard(inst.cardId).name !== excludeName &&
            !inst.isRested &&
            !isTrashWaiting(inst) &&
            exhaustDenial(state, { ownerPid: opponentPid, target: inst, cause }) === null &&
            exhaustBoardResistance(state, opponentPid, inst, cause) === null,
    )
}

// pay.kind:"opponentSpirit" の支払い実行。コストとして疲労させるが、発生源自身の効果のコストなので
// opponentSpiritExhaustBecomesHeavy があれば重疲労する（exhaustSpirit の入口が見る）
export function payOpponentSpiritExhaust(
    state: GameState,
    targetOwnerPid: PlayerId,
    source: CardInstance,
    candidate: CardInstance,
): boolean {
    const opponentPid: PlayerId = targetOwnerPid === "p1" ? "p2" : "p1"
    return exhaustSpirit(state, opponentPid, candidate, {
        kind: "cost",
        actorPid: targetOwnerPid,
        sourceType: getCard(source.cardId).type,
        sourceInstanceId: source.instanceId,
    })
}

// targetNegateByExhaust の1エントリが、この対象化に効くか（払えるかは見ない）
function exhaustNegateEntryMatches(effect: ExhaustNegateEffect, attempt: EffectAttempt): boolean {
    if (effect.pay.kind === "self") return true
    return effectSourceTypeMatches(effect.bySourceTypes, attempt.sourceType, attempt.extraSourceTypes)
}

// targetNegateByBraveSwap（F1012-30・CB12-023）：発生源に合体しているブレイヴの一覧
export function braveSwapHostBraves(state: GameState, targetOwnerPid: PlayerId, source: CardInstance): CardInstance[] {
    return bravesOf(state.players[targetOwnerPid], source)
}

// targetNegateByBraveSwap：手元（表向きのみ・裏向き不可）にある、このスピリットに合体できるブレイヴカードの添字一覧（Q14078）
export function braveSwapTegamotoCandidates(state: GameState, targetOwnerPid: PlayerId, source: CardInstance): number[] {
    const player = state.players[targetOwnerPid]
    const out: number[] = []
    for (let i = 0; i < player.tegamoto.length; i++) {
        const cardId = player.tegamoto[i]!
        if (getCard(cardId).type !== "brave") continue
        if (cantCombineWithBrave(state, targetOwnerPid, source, cardId)) continue
        const canCombine = isImajinBrave(cardId)
            ? matchingImajinSlots(state, targetOwnerPid, source, cardId, ["left", "right"], true).length > 0
            : matchesBraveCondition(state, targetOwnerPid, source, cardId, true)
        if (canCombine) out.push(i)
    }
    return out
}

// targetNegateByBraveSwap の支払い＋入れ替え実行。召喚ではないため『召喚時』も「召喚したとき」も起きず、追加コアも置かない（Q14082・Q14083）
export function executeBraveSwapNegate(
    state: GameState,
    targetOwnerPid: PlayerId,
    source: CardInstance,
    oldBrave: CardInstance,
    tegamotoIndex: number,
    pay: number,
): boolean {
    const player = state.players[targetOwnerPid]
    if (tegamotoIndex < 0 || tegamotoIndex >= player.tegamoto.length) return false
    const plan = costPayPlan(state, targetOwnerPid, pay, undefined, false)
    if (plan === null) return false
    payAutoPlan(state, targetOwnerPid, pay, 0, plan)
    const [newCardId] = player.tegamoto.splice(tegamotoIndex, 1)
    if (newCardId === undefined) return false
    for (const h of hostsOf(player, oldBrave)) {
        h.braveRefs = (h.braveRefs ?? []).filter((r) => r.instanceId !== oldBrave.instanceId)
        if (h.braveRefs.length === 0) delete h.braveRefs
    }
    const cbAt = player.field.combinedBraves.findIndex((b) => b.instanceId === oldBrave.instanceId)
    if (cbAt !== -1) player.field.combinedBraves.splice(cbAt, 1)
    player.tegamoto.push(zoneCardId(oldBrave))
    const newBrave = createInstance(newCardId, state.turn, 0)
    if (isImajinBrave(newCardId)) {
        const slot = matchingImajinSlots(state, targetOwnerPid, source, newCardId)[0] ?? "left"
        attachBrave(state, targetOwnerPid, source, newBrave, { slot })
    } else {
        attachBrave(state, targetOwnerPid, source, newBrave)
    }
    log(
        state,
        `${getCard(source.cardId).name}：${player.name}は${pay}コスト支払い、${getCard(oldBrave.cardId).name}と手元の${getCard(newCardId).name}を入れ替え、${getCard(source.cardId).name}は効果を受けなかった。`,
    )
    return true
}

type KourinNegateEffect = Extract<EffectDef, { kind: "targetNegateByKourin" }>

// targetNegateByKourin（F0911-18・CB09-064）：対象になった自分のスピリットに手札から《煌臨》できるカード一覧。
// 条件はカード自身の kourin 定義を kourinCheckCard で見る（Q13773）。[ソウルコア]は treatAsPlaced（Q13774）。
// すでに発揮して持続している効果には使えない（Q13778）。手札使用禁止・手札効果無効中は聞かない
export function targetNegateKourinCandidates(
    state: GameState,
    targetOwnerPid: PlayerId,
    target: CardInstance,
): { cardId: string; effect: KourinNegateEffect }[] {
    if (instKind(target) !== "spirit") return []
    if (state.currentEffectSource?.alreadyActivated === true) return []
    const player = state.players[targetOwnerPid]
    const seen = new Set<string>()
    const out: { cardId: string; effect: KourinNegateEffect }[] = []
    for (const cardId of player.hand) {
        if (seen.has(cardId)) continue
        const effect = getCard(cardId).effects.find((e): e is KourinNegateEffect => e.kind === "targetNegateByKourin")
        if (!effect) continue
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, targetOwnerPid, cardId) !== null) continue
        const mode: KourinMode = { from: "hand", soul: effect.soul, condition: "asPrinted", timing: "byEffect" }
        if (typeof kourinCheckCard(state, targetOwnerPid, cardId, mode, target.instanceId) === "string") continue
        seen.add(cardId)
        out.push({ cardId, effect })
    }
    return out
}

// targetNegateByKourin の実行。重ねる処理は doKourinByMode（stackKourin）を通し、
// 重ねた後に起きる誘発は対象指定の効果の解決が終わってから解決する（deferTriggers: true）
export function executeKourinNegate(
    state: GameState,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    cardId: string,
): "done" | "pending" | "failed" {
    const effect = getCard(cardId).effects.find((e): e is KourinNegateEffect => e.kind === "targetNegateByKourin")
    if (!effect) return "failed"
    const mode: KourinMode = { from: "hand", soul: effect.soul, condition: "asPrinted", timing: "byEffect" }
    return doKourinByMode(state, targetOwnerPid, cardId, target.instanceId, mode, () => {}, undefined, true)
}

// コスト払い耐性（手札破棄／自身疲労）の適用判定。対話中は事前に聞いた答え（state.payNegateDecision）を読むだけ
export function tryPayableTargetNegate(
    state: GameState,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
): Resistance | null {
    if (attempt.probing) return null
    if (attempt.scope !== "targeted" && attempt.scope !== "area") return null
    if (attempt.actorPid === targetOwnerPid) return null
    if (attempt.sourceType === undefined) return null
    const player = state.players[targetOwnerPid]
    const decision = state.payNegateDecision
    if (decision !== undefined && decision.targetInstanceId === target.instanceId) {
        delete state.payNegateDecision
        return decision.paid ? { category: "paidNegate", label: decision.label } : null
    }
    for (const source of effectSources(state, targetOwnerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind === "targetNegateByExhaust") {
                if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
                if (effect.target === "self" && target.instanceId !== source.instanceId) continue
                if (!exhaustNegateEntryMatches(effect, attempt)) continue
                const candidates =
                    effect.pay.kind === "opponentSpirit"
                        ? opponentSpiritExhaustCandidates(state, targetOwnerPid, source, effect.pay.excludeName)
                        : []
                if (effect.pay.kind === "self" && !canPayExhaustNegate(state, targetOwnerPid, source)) continue
                if (effect.pay.kind === "opponentSpirit" && candidates.length === 0) continue
                if (state.interactiveTargets) {
                    noteMissedPayAsk(`${getCard(source.cardId).name}：${getCard(target.cardId).name}を対象にする効果（${attempt.op}）が払う確認を通らず適用された`)
                    continue
                }
                noteCoverage(effect, "targetNegateByExhaust")
                if (effect.pay.kind === "self") {
                    if (!exhaustSpirit(state, targetOwnerPid, source, { kind: "cost", actorPid: targetOwnerPid, sourceType: getCard(source.cardId).type, sourceInstanceId: source.instanceId })) continue
                    log(
                        state,
                        `${getCard(source.cardId).name}：${player.name}は${getCard(source.cardId).name}を疲労させ、${getCard(target.cardId).name}は効果を受けなかった。`,
                    )
                } else {
                    const candidate = candidates.find((c) => payOpponentSpiritExhaust(state, targetOwnerPid, source, c))
                    if (candidate === undefined) continue
                    log(
                        state,
                        `${getCard(source.cardId).name}：${player.name}は相手の${getCard(candidate.cardId).name}を疲労させ、${getCard(target.cardId).name}は効果を受けなかった。`,
                    )
                }
                return { category: "paidNegate", label: "疲労して効果を受けなかった" }
            }
            if (effect.kind === "targetNegateByBraveSwap") {
                if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
                if (effect.target === "self" && target.instanceId !== source.instanceId) continue
                const hostBraves = braveSwapHostBraves(state, targetOwnerPid, source)
                if (hostBraves.length === 0) continue
                const tegamotoIndices = braveSwapTegamotoCandidates(state, targetOwnerPid, source)
                if (tegamotoIndices.length === 0) continue
                if (costPayPlan(state, targetOwnerPid, effect.pay, undefined, false) === null) continue
                if (state.interactiveTargets) {
                    noteMissedPayAsk(`${getCard(source.cardId).name}：${getCard(target.cardId).name}を対象にする効果（${attempt.op}）が払う確認を通らず適用された`)
                    continue
                }
                noteCoverage(effect, "targetNegateByBraveSwap")
                if (!executeBraveSwapNegate(state, targetOwnerPid, source, hostBraves[0]!, tegamotoIndices[0]!, effect.pay)) continue
                return { category: "paidNegate", label: "ブレイヴを入れ替えて効果を受けなかった" }
            }
            if (effect.kind === "targetNegateByTegamotoToHand") {
                if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
                if (effect.target === "self" && target.instanceId !== source.instanceId) continue
                const matchingIndices = player.tegamoto
                    .map((id, i) => ({ id, i }))
                    .filter(({ id }) => effect.familyFilter === undefined || cardHasFamily(state, targetOwnerPid, getCard(id), effect.familyFilter))
                    .map(({ i }) => i)
                if (matchingIndices.length < effect.count) continue
                // 手札を増やせない間は手元を手札に戻して払えない（C-18。対話側の提示も同じ判定で止める）
                if (handGainDenial(state, { pid: targetOwnerPid, from: "tegamoto", cause: "effect", actorPid: targetOwnerPid })) continue
                if (state.interactiveTargets) {
                    noteMissedPayAsk(`${getCard(source.cardId).name}：${getCard(target.cardId).name}を対象にする効果（${attempt.op}）が払う確認を通らず適用された`)
                    continue
                }
                noteCoverage(effect, "targetNegateByTegamotoToHand")
                const chosen = matchingIndices.slice(-effect.count).sort((a, b) => b - a)
                const returned: string[] = []
                for (const idx of chosen) {
                    const [cardId] = player.tegamoto.splice(idx, 1)
                    if (cardId !== undefined) {
                        returned.push(cardId)
                    }
                }
                addToHand(state, targetOwnerPid, returned, { gate: "checked" })
                const names = returned.map((id) => getCard(id).name).join("、")
                log(
                    state,
                    `${getCard(source.cardId).name}：${player.name}は手元「${names}」を手札に戻し、${getCard(target.cardId).name}は効果を受けなかった。`,
                )
                return { category: "paidNegate", label: "手元を手札に戻して効果を受けなかった" }
            }
            if (effect.kind !== "targetNegateByHandDiscard") continue
            if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
            if (!negateEntryMatches(state, targetOwnerPid, source, effect, target, attempt)) continue
            if (player.hand.length < effect.discardCount || !canDiscardHand(state, targetOwnerPid)) continue
            if (state.interactiveTargets) {
                noteMissedPayAsk(`${getCard(source.cardId).name}：${getCard(target.cardId).name}を対象にする効果（${attempt.op}）が払う確認を通らず適用された`)
                continue
            }
            noteCoverage(effect, "targetNegateByHandDiscard")
            if (effect.oncePerTurn) markOnceUsed(state, targetOwnerPid, source, effect, "triggeredUsedTurn")
            const start = Math.max(0, player.hand.length - effect.discardCount)
            const discarded = takeManyFromHand(state, targetOwnerPid, Array.from({ length: player.hand.length - start }, (_, k) => start + k))
            putToTrash(state, targetOwnerPid, discarded)
            notifyCardsPutToTrashByEffect(state, targetOwnerPid, discarded.map((cardId) => ({ cardId, from: "hand" as const })))
            log(
                state,
                `${getCard(source.cardId).name}：${player.name}は手札${effect.discardCount}枚を破棄し、${getCard(target.cardId).name}は効果を受けなかった。`,
            )
            return { category: "paidNegate", label: "手札を破棄して効果を受けなかった" }
        }
    }
    const kourinCands = targetNegateKourinCandidates(state, targetOwnerPid, target)
    if (kourinCands.length > 0) {
        const first = kourinCands[0]!
        if (state.interactiveTargets) {
            noteMissedPayAsk(`${getCard(first.cardId).name}：${getCard(target.cardId).name}を対象にする効果（${attempt.op}）が払う確認を通らず適用された`)
            return null
        }
        noteCoverage(first.effect, "targetNegateByKourin")
        if (executeKourinNegate(state, targetOwnerPid, target, first.cardId) === "done") {
            return { category: "paidNegate", label: "《煌臨》して効果を受けなかった" }
        }
    }
    return null
}

// 対話中に守る側へ「コストを払って効果を受けないか」を聞く。聞いて中断したら true
export function askTargetNegateIfNeeded(
    state: GameState,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
    resume: EffectAction,
    self: CardInstance | null,
    sourceName: string,
): boolean {
    const player = state.players[targetOwnerPid]
    for (const source of effectSources(state, targetOwnerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind === "targetNegateByExhaust") {
                if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
                if (effect.target === "self" && target.instanceId !== source.instanceId) continue
                if (!exhaustNegateEntryMatches(effect, attempt)) continue
                if (effect.pay.kind === "self") {
                    if (!canPayExhaustNegate(state, targetOwnerPid, source)) continue
                    noteCoverage(effect, "targetNegateByExhaust")
                    requestChoice(
                        state,
                        attempt.actorPid,
                        `${sourceName}の効果から${getCard(target.cardId).name}を守るために${getCard(source.cardId).name}を疲労させますか？`,
                        [],
                        false,
                        {
                            type: "exhaustNegateDecide",
                            payKind: "self",
                            targetInstanceId: target.instanceId,
                            exhaustSourceInstanceId: source.instanceId,
                            sourceName: getCard(source.cardId).name,
                            resume,
                        },
                        self,
                        "option",
                        ["疲労させる", "効果を受ける"],
                        targetOwnerPid,
                    )
                    return true
                }
                const candidates = opponentSpiritExhaustCandidates(state, targetOwnerPid, source, effect.pay.excludeName)
                if (candidates.length === 0) continue
                noteCoverage(effect, "targetNegateByExhaust")
                // 同名が複数いるときは番号で区別する（選択肢の文言で候補を特定するため）
                const names = candidates.map((c) => getCard(c.cardId).name)
                const optionLabels = candidates.map((c, i) =>
                    names.filter((n) => n === names[i]).length > 1
                        ? `疲労させる：${names[i]}（${names.slice(0, i + 1).filter((n) => n === names[i]).length}体目）`
                        : `疲労させる：${names[i]}`,
                )
                requestChoice(
                    state,
                    attempt.actorPid,
                    `${sourceName}の効果から${getCard(target.cardId).name}を守るために疲労させる相手のスピリットを選んでください`,
                    [],
                    false,
                    {
                        type: "exhaustNegateDecide",
                        payKind: "opponentSpirit",
                        targetInstanceId: target.instanceId,
                        sourceInstanceId: source.instanceId,
                        candidateInstanceIds: candidates.map((c) => c.instanceId),
                        optionLabels,
                        sourceName: getCard(source.cardId).name,
                        resume,
                    },
                    self,
                    "option",
                    [...optionLabels, "効果を受ける"],
                    targetOwnerPid,
                    undefined,
                    { optionCards: [...candidates.map((c) => ({ cardId: c.cardId, zone: "field" as const, note: "疲労させる" })), null] },
                )
                return true
            }
            if (effect.kind === "targetNegateByBraveSwap") {
                if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
                if (effect.target === "self" && target.instanceId !== source.instanceId) continue
                const hostBraves = braveSwapHostBraves(state, targetOwnerPid, source)
                if (hostBraves.length === 0) continue
                const tegamotoIndices = braveSwapTegamotoCandidates(state, targetOwnerPid, source)
                if (tegamotoIndices.length === 0) continue
                if (costPayPlan(state, targetOwnerPid, effect.pay, undefined, false) === null) continue
                noteCoverage(effect, "targetNegateByBraveSwap")
                requestCardChoice(
                    state,
                    attempt.actorPid,
                    `${sourceName}の効果から${getCard(target.cardId).name}を守るために${effect.pay}コスト支払って入れ替える手元のブレイヴを選んでください（選ばなければ効果を受けます）`,
                    "tegamoto",
                    tegamotoIndices,
                    true,
                    {
                        type: "braveSwapNegateDecide",
                        stage: "pickTegamoto",
                        targetInstanceId: target.instanceId,
                        pay: effect.pay,
                        sourceName: getCard(source.cardId).name,
                        resume,
                    },
                    self,
                    false,
                    true,
                    targetOwnerPid,
                )
                return true
            }
            if (effect.kind === "targetNegateByTegamotoToHand") {
                if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
                if (effect.target === "self" && target.instanceId !== source.instanceId) continue
                const matchingIndices = player.tegamoto
                    .map((id, i) => ({ id, i }))
                    .filter(({ id }) => effect.familyFilter === undefined || cardHasFamily(state, targetOwnerPid, getCard(id), effect.familyFilter))
                    .map(({ i }) => i)
                if (matchingIndices.length < effect.count) continue
                if (handGainDenial(state, { pid: targetOwnerPid, from: "tegamoto", cause: "effect", actorPid: targetOwnerPid })) continue
                noteCoverage(effect, "targetNegateByTegamotoToHand")
                requestCardChoice(
                    state,
                    attempt.actorPid,
                    `${sourceName}の効果から${getCard(target.cardId).name}を守るために手札に戻す手元のカードを選んでください（選ばなければ効果を受けます）`,
                    "tegamoto",
                    matchingIndices,
                    true,
                    {
                        type: "tegamotoNegateDecide",
                        targetInstanceId: target.instanceId,
                        count: effect.count,
                        sourceName: getCard(source.cardId).name,
                        resume,
                    },
                    self,
                    false,
                    true,
                    targetOwnerPid,
                )
                return true
            }
            if (effect.kind !== "targetNegateByHandDiscard") continue
            if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
            if (!negateEntryMatches(state, targetOwnerPid, source, effect, target, attempt)) continue
            if (player.hand.length < effect.discardCount || !canDiscardHand(state, targetOwnerPid)) continue
            noteCoverage(effect, "targetNegateByHandDiscard")
            const countHint = effect.discardCount > 1 ? `（1/${effect.discardCount}枚目）` : ""
            requestCardChoice(
                state,
                attempt.actorPid,
                `${sourceName}の効果から${getCard(target.cardId).name}を守るために破棄する手札を選んでください${countHint}（選ばなければ効果を受けます）`,
                "hand",
                player.hand.map((_, i) => i),
                true,
                {
                    type: "payNegateDecide",
                    targetInstanceId: target.instanceId,
                    discardCount: effect.discardCount,
                    sourceName: getCard(source.cardId).name,
                    resume,
                    ...(effect.oncePerTurn ? { once: { sourceInstanceId: source.instanceId, effectId: effect.id } } : {}),
                },
                self,
                false,
                true,
                targetOwnerPid,
            )
            return true
        }
    }
    const kourinCands = targetNegateKourinCandidates(state, targetOwnerPid, target)
    if (kourinCands.length > 0) {
        for (const c of kourinCands) noteCoverage(c.effect, "targetNegateByKourin")
        const optionLabels =
            kourinCands.length === 1
                ? ["煌臨する"]
                : kourinCands.map((c) => `${getCard(c.cardId).name}を煌臨する`)
        const prompt =
            kourinCands.length === 1
                ? `${sourceName}の効果から${getCard(target.cardId).name}を守るために手札の${getCard(kourinCands[0]!.cardId).name}を《煌臨》しますか？`
                : `${sourceName}の効果から${getCard(target.cardId).name}を守るために手札から《煌臨》するカードを選んでください`
        requestChoice(
            state,
            attempt.actorPid,
            prompt,
            [],
            false,
            {
                type: "kourinNegateDecide",
                stage: "pick",
                targetInstanceId: target.instanceId,
                candidateCardIds: kourinCands.map((c) => c.cardId),
                optionLabels,
                resume,
            },
            self,
            "option",
            [...optionLabels, "効果を受ける"],
            targetOwnerPid,
        )
        return true
    }
    return false
}
