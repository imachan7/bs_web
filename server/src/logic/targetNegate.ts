// 対象になるときコストを払って効果を受けない耐性（kind:"targetNegateByHandDiscard"・kind:"targetNegateByExhaust"）の判定と確認。
// probing（候補列挙）では払わない＝対象にはなる。実際に適用する1点だけ守る側へ確認して防ぐ。
import type { CardInstance, CardType, EffectAction, EffectDef, GameState, PlayerId } from "../type"
import type { EffectAttempt, Resistance } from "../../../shared/rules"
import { canDiscardHand, costExhaustLocked, effectSources, matchesFamilyFilter, matchesTarget } from "../../../shared/rules"
import { cardHasFamily } from "../../../shared/rules/keywordState"
import { entryActive } from "../../../shared/rules/effectStop"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { noteCoverage } from "../../../shared/coverage"
import { currentLevel, getCard, log, noteMissedPayAsk } from "./GameState"
import { isOnceUsed, markOnceUsed } from "./oncePerTurn"
import { exhaustSpirit } from "./state/exhaust"
import { requestCardChoice, requestChoice } from "./targeting"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { handGainDenial } from "./handGate"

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

// kind:"targetNegateByExhaust"：回復状態の発生源自身を疲労させて相手の効果を受けないコストを払えるか
function canPayExhaustNegate(state: GameState, targetOwnerPid: PlayerId, source: CardInstance): boolean {
    return !source.isRested && !isTrashWaiting(source) && !costExhaustLocked(state, targetOwnerPid, source)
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
                if (attempt.scope !== "targeted") continue
                if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
                if (effect.target === "self" && target.instanceId !== source.instanceId) continue
                if (!canPayExhaustNegate(state, targetOwnerPid, source)) continue
                if (state.interactiveTargets) {
                    noteMissedPayAsk(`${getCard(source.cardId).name}：${getCard(target.cardId).name}を対象にする効果（${attempt.op}）が払う確認を通らず適用された`)
                    continue
                }
                noteCoverage(effect, "targetNegateByExhaust")
                if (!exhaustSpirit(state, targetOwnerPid, source, { kind: "cost", actorPid: targetOwnerPid, sourceType: getCard(source.cardId).type, sourceInstanceId: source.instanceId })) continue
                log(
                    state,
                    `${getCard(source.cardId).name}：${player.name}は${getCard(source.cardId).name}を疲労させ、${getCard(target.cardId).name}は効果を受けなかった。`,
                )
                return { category: "paidNegate", label: "疲労して効果を受けなかった" }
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
                if (handGainDenial(state, { pid: targetOwnerPid, from: "tegamoto", cause: "effect" })) continue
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
                        player.hand.push(cardId)
                        returned.push(cardId)
                    }
                }
                const names = returned.map((id) => getCard(id).name).join("、")
                log(
                    state,
                    `${getCard(source.cardId).name}：${player.name}は手元「${names}」を手札に戻し、${getCard(target.cardId).name}は効果を受けなかった。`,
                )
                return { category: "paidNegate", label: "手元を手札に戻して効果を受けなかった" }
            }
            if (effect.kind !== "targetNegateByHandDiscard") continue
            if (attempt.scope !== "targeted") continue
            if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
            if (!negateEntryMatches(state, targetOwnerPid, source, effect, target, attempt)) continue
            if (player.hand.length < effect.discardCount || !canDiscardHand(state, targetOwnerPid)) continue
            if (state.interactiveTargets) {
                noteMissedPayAsk(`${getCard(source.cardId).name}：${getCard(target.cardId).name}を対象にする効果（${attempt.op}）が払う確認を通らず適用された`)
                continue
            }
            noteCoverage(effect, "targetNegateByHandDiscard")
            if (effect.oncePerTurn) markOnceUsed(state, targetOwnerPid, source, effect, "triggeredUsedTurn")
            const discarded = player.hand.splice(player.hand.length - effect.discardCount, effect.discardCount)
            player.trashCards.push(...discarded)
            notifyCardsPutToTrashByEffect(state, targetOwnerPid, discarded.map((cardId) => ({ cardId, from: "hand" as const })))
            log(
                state,
                `${getCard(source.cardId).name}：${player.name}は手札${effect.discardCount}枚を破棄し、${getCard(target.cardId).name}は効果を受けなかった。`,
            )
            return { category: "paidNegate", label: "手札を破棄して効果を受けなかった" }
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
                if (attempt.scope !== "targeted" || attempt.pierce !== undefined) continue
                if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
                if (effect.target === "self" && target.instanceId !== source.instanceId) continue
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
            if (effect.kind === "targetNegateByTegamotoToHand") {
                if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
                if (effect.target === "self" && target.instanceId !== source.instanceId) continue
                const matchingIndices = player.tegamoto
                    .map((id, i) => ({ id, i }))
                    .filter(({ id }) => effect.familyFilter === undefined || cardHasFamily(state, targetOwnerPid, getCard(id), effect.familyFilter))
                    .map(({ i }) => i)
                if (matchingIndices.length < effect.count) continue
                if (handGainDenial(state, { pid: targetOwnerPid, from: "tegamoto", cause: "effect" })) continue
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
            if (attempt.scope !== "targeted" || attempt.pierce !== undefined) continue
            if (!entryActive(state, targetOwnerPid, source, effect, level)) continue
            if (!negateEntryMatches(state, targetOwnerPid, source, effect, target, attempt)) continue
            if (player.hand.length < effect.discardCount || !canDiscardHand(state, targetOwnerPid)) continue
            noteCoverage(effect, "targetNegateByHandDiscard")
            requestCardChoice(
                state,
                attempt.actorPid,
                `${sourceName}の効果から${getCard(target.cardId).name}を守るために破棄する手札を選んでください（選ばなければ効果を受けます）`,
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
    return false
}
