// 場を離れるときに、煌臨元カードをコストを支払わずに召喚する共通処理（BS40-040・BS40-093・BS40-X02。docs/design/KOURIN.md §5）。
// 待機（破壊・消滅・手札/デッキに戻る）で誘発した効果が全部終わり、「残る」効果でも残らず、
// 離れることが決まったあと、カードを動かす直前に1回だけ呼ぶ（Q25533・Q6398・Q6445）。
// 同時に何体も離れるときは、全員ぶんを1体ずつ処理してから、呼び出し元がまとめて動かす。
import { placeNexusOnField } from "../nexusZone"
import { noteCoverage } from "../../../../shared/coverage"
import { entryActive } from "../../../../shared/rules/effectStop"
import { battlers, currentLevel, instColors } from "../../../../shared/rules/level"
import type { CardInstance, CardType, EffectDef, GameState, PlayerId } from "../../type"
import type { BraveCombineChoice } from "../../types/effectAction"
import type { ActionRegistry } from "../actions/types"
import { resolveAskedBraveCombineChoice } from "../braveCombineChoice"
import { createInstance, getCard, log, pushResumeFrames, summonMinCores, suspend } from "../GameState"
import { fireNexusDeployed } from "../fieldEventTriggers"
import { placeDenial } from "../summonGate"
import { askSummonCores, summonCoreOptions } from "../summonCores"
import { payVoidToll } from "../summonSurcharge"
import { normalReserveOf, placeSoulCoreOnSummoned, soulCoreInReserve } from "../soulCore"
import { summonVoidToll, voidTollPayable } from "../../../../shared/rules/summonToll"
import { summonFreeFromKourinOrigin } from "../summon"
import { summonDenial } from "../summonGate"
import { settleSummonExtraCostAnswer } from "../summonCostRules"
import type { SummonExtraCostAnswer } from "../../type"

export interface KourinLeaveItem {
    pid: PlayerId
    instanceId: string
    byOpponentEffect: boolean
    bottomSummon?: { cardType: CardType; skipOnSummon: boolean }
}

type HostLeaveEffect = Extract<EffectDef, { kind: "summonKourinOriginsOnLeave"; scope: "host" }>
type OriginLeaveEffect = Extract<EffectDef, { kind: "summonKourinOriginsOnLeave"; scope: "origin" }>

interface DriveState {
    items: KourinLeaveItem[]
    stage: "bottom" | "hostAsk" | "hostPick" | "origin" | "summon" | "deployNexus"
    deploy?: { cardId: string }
    hostDone?: true
    originIndex?: number
    remainingOriginIds?: string[]
    summon?: {
        cardId: string
        originIndex?: number
        skipOnSummon?: true
        sourceName: string
        nextStage: "hostPick" | "origin"
        braveChoice?: BraveCombineChoice
    } & SummonExtraCostAnswer
    chosenOption?: string
    costAnswerIndex?: number
    braveAnswerId?: string
    placeCores?: number
    placeSoulCore?: true
}

function canSummonOrigin(state: GameState, pid: PlayerId, cardId: string): boolean {
    const type = getCard(cardId).type
    if (type !== "spirit" && type !== "brave" && type !== "ultimate") return false
    return summonDenial(state, { pid, cardId, from: "kourinOrigin", cause: "effect" }) === null
}

function levelForLeave(inst: CardInstance): number {
    // 消滅の待機は直前の Lv で解決する（PENDING_STATE §1・Q6445）
    if (inst.waiting?.kind === "vanish") return inst.waiting.levelAtVanish ?? currentLevel(inst).level
    return currentLevel(inst).level
}

function activeHostLeaveEffect(state: GameState, pid: PlayerId, inst: CardInstance, byOpponentEffect: boolean): HostLeaveEffect | undefined {
    // F49-16（BS49-RV004）：この効果で戻るスピリット自身の効果は発揮されない
    if (inst.waiting?.kind === "return" && inst.waiting.suppressLeaveEffects === true) return undefined
    const level = levelForLeave(inst)
    for (const effect of getCard(inst.cardId).effects) {
        if (effect.kind !== "summonKourinOriginsOnLeave" || effect.scope !== "host") continue
        if (effect.by === "opponentEffect" && !byOpponentEffect) continue
        if (!entryActive(state, pid, inst, effect, level)) continue
        return effect
    }
    return undefined
}

function matchingOriginLeaveEffect(cardId: string, byOpponentEffect: boolean): OriginLeaveEffect | undefined {
    for (const effect of getCard(cardId).effects) {
        if (effect.kind !== "summonKourinOriginsOnLeave" || effect.scope !== "origin") continue
        if (effect.by === "opponentEffect" && !byOpponentEffect) continue
        return effect
    }
    return undefined
}

// 残りの煌臨元カードID一覧から、現在もホストの下にあって召喚できるものだけを順に抜き出す（同名の枚数も保つ）
function filterRemainingOrigins(state: GameState, pid: PlayerId, inst: CardInstance, remaining: string[]): string[] {
    const pool = [...(inst.kourinOrigins ?? [])]
    const out: string[] = []
    for (const id of remaining) {
        const at = pool.indexOf(id)
        if (at === -1) continue
        pool.splice(at, 1)
        if (canSummonOrigin(state, pid, id)) out.push(id)
    }
    return out
}

function makeInternalAction(
    items: KourinLeaveItem[],
    stage: DriveState["stage"],
    extra?: {
        hostDone?: true
        originIndex?: number
        remainingOriginIds?: string[]
        summon?: DriveState["summon"]
        deploy?: DriveState["deploy"]
    },
) {
    return {
        type: "kourinLeaveSummonInternal" as const,
        items,
        stage,
        ...(extra?.hostDone ? { hostDone: true as const } : {}),
        ...(extra?.originIndex !== undefined ? { originIndex: extra.originIndex } : {}),
        ...(extra?.remainingOriginIds !== undefined ? { remainingOriginIds: extra.remainingOriginIds } : {}),
        ...(extra?.summon !== undefined ? { summon: extra.summon } : {}),
        ...(extra?.deploy !== undefined ? { deploy: extra.deploy } : {}),
    }
}

function drive(state: GameState, ds: DriveState): boolean {
    let items = ds.items
    let stage = ds.stage
    let hostDone = ds.hostDone
    let originIndex = ds.originIndex ?? 0
    let remainingOriginIds = ds.remainingOriginIds
    let summon = ds.summon
    let deploy = ds.deploy
    let chosenOption = ds.chosenOption
    let braveAnswerId = ds.braveAnswerId
    let costAnswerIndex = ds.costAnswerIndex
    let placeCores = ds.placeCores
    let placeSoulCore = ds.placeSoulCore

    while (items.length > 0 && !state.winner) {
        const current = items[0]!
        const { pid, instanceId, byOpponentEffect, bottomSummon } = current
        const inst = battlers(state.players[pid]).find((s) => s.instanceId === instanceId)
        if (!inst || !inst.waiting || inst.waiting.kourinLeaveDone === true || (inst.kourinOrigins?.length ?? 0) === 0) {
            if (inst?.waiting) inst.waiting.kourinLeaveDone = true
            items = items.slice(1)
            stage = "bottom"
            hostDone = undefined
            originIndex = 0
            remainingOriginIds = undefined
            summon = undefined
            deploy = undefined
            chosenOption = undefined
            continue
        }

        if (stage === "summon" && summon !== undefined) {
            const s = summon
            const braveChoice =
                s.braveChoice === "asked"
                    ? resolveAskedBraveCombineChoice(state, pid, s.cardId, braveAnswerId)
                    : s.braveChoice
            const host = battlers(state.players[pid]).find((x) => x.instanceId === instanceId)
            const effectSourceColors = s.nextStage === "hostPick" && host ? instColors(host) : getCard(s.cardId).colors
            const result = summonFreeFromKourinOrigin(
                state,
                pid,
                s.sourceName,
                instanceId,
                s.cardId,
                {
                    ...(braveChoice !== undefined ? { braveChoice } : {}),
                    ...(placeCores !== undefined ? { placeCores } : {}),
                    ...(placeSoulCore !== undefined ? { placeSoulCore } : {}),
                    ...(s.skipOnSummon ? { skipOnSummon: true as const } : {}),
                    ...(s.originIndex !== undefined ? { originIndex: s.originIndex } : {}),
                    effectSourceColors,
                    extraCost: settleSummonExtraCostAnswer(s, costAnswerIndex),
                },
                (progress) =>
                    makeInternalAction(items, "summon", {
                        ...(hostDone ? { hostDone } : {}),
                        originIndex,
                        ...(remainingOriginIds !== undefined ? { remainingOriginIds } : {}),
                        summon: {
                            ...s,
                            ...(progress.braveChoice !== undefined ? { braveChoice: progress.braveChoice } : {}),
                            ...progress.extraCost,
                        },
                    }),
            )
            braveAnswerId = undefined
            costAnswerIndex = undefined
            placeCores = undefined
            placeSoulCore = undefined
            if (result === "pending") return true
            summon = undefined
            if (s.nextStage === "hostPick") {
                const nextRemaining = [...(remainingOriginIds ?? [])]
                const rmIdx = nextRemaining.indexOf(s.cardId)
                if (rmIdx >= 0) nextRemaining.splice(rmIdx, 1)
                remainingOriginIds = nextRemaining
                stage = "hostPick"
            } else {
                // 召喚に失敗した場合はカードが下に残っているため添字を1つ進めて無限ループを防ぐ
                if (result === "failed" && hostDone === true) originIndex += 1
                stage = hostDone === true ? "origin" : "hostAsk"
            }
            if (state.pendingChoice && !state.winner) {
                pushResumeFrames(state, [
                    {
                        kind: "action",
                        actorPid: pid,
                        action: makeInternalAction(items, stage, {
                            ...(hostDone ? { hostDone } : {}),
                            originIndex,
                            ...(remainingOriginIds !== undefined ? { remainingOriginIds } : {}),
                        }),
                        selfInstanceId: null,
                    },
                ])
                return true
            }
            continue
        }

        if (stage === "bottom") {
            const origins = inst.kourinOrigins ?? []
            const bottomIdx = origins.length - 1
            const bottomCardId = bottomIdx >= 0 ? origins[bottomIdx] : undefined
            if (
                bottomSummon !== undefined &&
                bottomCardId !== undefined &&
                getCard(bottomCardId).type === bottomSummon.cardType &&
                canSummonOrigin(state, pid, bottomCardId)
            ) {
                summon = {
                    cardId: bottomCardId,
                    originIndex: bottomIdx,
                    ...(bottomSummon.skipOnSummon ? { skipOnSummon: true as const } : {}),
                    sourceName: "場を離れる効果",
                    nextStage: "origin",
                }
                stage = "summon"
                continue
            }
            stage = "hostAsk"
            continue
        }

        if (stage === "hostAsk") {
            const hostEffect = hostDone ? undefined : activeHostLeaveEffect(state, pid, inst, byOpponentEffect)
            // 煌臨元のネクサスカード1枚を無償配置する形（BS43-041-3。Q6952）
            if (hostEffect?.then === "deployNexusOne") {
                const deployable = (inst.kourinOrigins ?? []).filter(
                    (id) => getCard(id).type === "nexus" && placeDenial(id, false) === null && summonCoreOptions(state, pid, getCard(id), 0).length > 0,
                )
                if (deployable.length === 0) {
                    hostDone = true
                    stage = "origin"
                    chosenOption = undefined
                    continue
                }
                if (hostEffect.optional && state.interactiveTargets && chosenOption === undefined) {
                    suspend(state, {
                        pid,
                        kind: "option",
                        prompt: `${getCard(inst.cardId).name}：煌臨元のネクサスカード1枚をコストを支払わずに配置しますか？`,
                        candidates: [],
                        options: [...deployable.map((id, i) => `${i + 1}. ${getCard(id).name}を配置する`), "配置しない"],
                        optionCards: [...deployable.map((cardId) => ({ cardId, zone: "kourinOrigin" as const })), null],
                        optional: false,
                        action: makeInternalAction(items, "hostAsk"),
                        selfInstanceId: inst.instanceId,
                    })
                    return true
                }
                const answer = chosenOption
                chosenOption = undefined
                hostDone = true
                const pickedIdx = answer !== undefined ? parseInt(answer, 10) - 1 : 0
                const pickedId = deployable[pickedIdx]
                if (pickedId === undefined || (hostEffect.optional && answer === "配置しない")) {
                    stage = "origin"
                    continue
                }
                noteCoverage(hostEffect, "summonKourinOriginsOnLeave")
                deploy = { cardId: pickedId }
                stage = "deployNexus"
                continue
            }
            const summonable = hostEffect ? (inst.kourinOrigins ?? []).filter((id) => canSummonOrigin(state, pid, id)) : []
            if (!hostEffect || summonable.length === 0) {
                hostDone = true
                stage = "origin"
                chosenOption = undefined
                continue
            }
            if (hostEffect.optional && state.interactiveTargets && chosenOption === undefined) {
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${getCard(inst.cardId).name}：このスピリットの煌臨元カードすべてをコストを支払わずに召喚しますか？`,
                    candidates: [],
                    options: ["はい", "いいえ"],
                    optional: false,
                    action: makeInternalAction(items, "hostAsk"),
                    selfInstanceId: inst.instanceId,
                })
                return true
            }
            const answer = chosenOption
            chosenOption = undefined
            hostDone = true
            if (hostEffect.optional && answer === "いいえ") {
                stage = "origin"
                continue
            }
            noteCoverage(hostEffect, "summonKourinOriginsOnLeave")
            remainingOriginIds = summonable
            stage = "hostPick"
            continue
        }

        if (stage === "deployNexus" && deploy !== undefined) {
            // ほかの「コストを支払わずに配置」（revealApplyOne の placeNexus）と同じ手順：
            // 置くコアを選ばせ、リザーブから置き、配置時の誘発を通す
            const cardId = deploy.cardId
            const card = getCard(cardId)
            const player = state.players[pid]
            if (!(inst.kourinOrigins ?? []).includes(cardId)) {
                deploy = undefined
                stage = "origin"
                continue
            }
            if (placeCores === undefined && askSummonCores(state, pid, card, 0, makeInternalAction(items, "deployNexus", { hostDone: true, originIndex, deploy }))) return true
            const maintain = placeCores ?? summonMinCores(state, pid, card)
            const soul = maintain >= 1 && soulCoreInReserve(player) && (placeSoulCore === true || (placeCores !== undefined && maintain > normalReserveOf(player)))
            deploy = undefined
            placeCores = undefined
            placeSoulCore = undefined
            stage = "origin"
            const toll = summonVoidToll(state, card, pid, undefined)
            if (!voidTollPayable(state, pid, toll) || player.reserve < maintain - (soul ? 1 : 0) + toll) {
                log(state, `${getCard(inst.cardId).name}：リザーブが足りず${card.name}を配置できなかった。`)
                continue
            }
            payVoidToll(state, pid, card, undefined)
            const origins = inst.kourinOrigins ?? []
            origins.splice(origins.indexOf(cardId), 1)
            player.reserve -= maintain - (soul ? 1 : 0)
            const nexus = createInstance(cardId, state.turn, maintain)
            placeNexusOnField(player, nexus)
            if (soul) placeSoulCoreOnSummoned(player, nexus)
            log(state, `${player.name}は${getCard(inst.cardId).name}の効果で、煌臨元の${card.name}をコストを支払わずに配置した。`)
            fireNexusDeployed(state, pid, nexus, [])
            if (state.pendingChoice && !state.winner) {
                pushResumeFrames(state, [
                    {
                        kind: "action",
                        actorPid: pid,
                        action: makeInternalAction(items, "origin", { hostDone: true, originIndex }),
                        selfInstanceId: null,
                    },
                ])
                return true
            }
            continue
        }

        if (stage === "hostPick") {
            const remaining = filterRemainingOrigins(state, pid, inst, remainingOriginIds ?? [])
            if (remaining.length === 0) {
                remainingOriginIds = undefined
                stage = "origin"
                chosenOption = undefined
                continue
            }
            if (remaining.length >= 2 && state.interactiveTargets && chosenOption === undefined) {
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${getCard(inst.cardId).name}：召喚する煌臨元カードを選んでください（残り${remaining.length}枚）`,
                    candidates: [],
                    options: remaining.map((id, i) => `${i + 1}. ${getCard(id).name}`),
                    optionCards: remaining.map((cardId) => ({ cardId, zone: "kourinOrigin" as const })),
                    optional: false,
                    action: makeInternalAction(items, "hostPick", { hostDone: true, remainingOriginIds: remaining }),
                    selfInstanceId: inst.instanceId,
                })
                return true
            }
            const pickedIdx = chosenOption !== undefined ? Math.max(0, parseInt(chosenOption, 10) - 1) : 0
            chosenOption = undefined
            const pickedId = remaining[pickedIdx] ?? remaining[0]!
            remainingOriginIds = remaining
            summon = {
                cardId: pickedId,
                sourceName: getCard(inst.cardId).name,
                nextStage: "hostPick",
            }
            stage = "summon"
            continue
        }

        if (stage === "origin") {
            const origins = inst.kourinOrigins ?? []
            let foundIdx = -1
            let foundEffect: OriginLeaveEffect | undefined
            for (let i = originIndex; i < origins.length; i++) {
                const cid = origins[i]!
                const eff = matchingOriginLeaveEffect(cid, byOpponentEffect)
                if (eff && canSummonOrigin(state, pid, cid)) {
                    foundIdx = i
                    foundEffect = eff
                    break
                }
            }
            if (foundIdx === -1 || !foundEffect) {
                inst.waiting.kourinLeaveDone = true
                items = items.slice(1)
                stage = "bottom"
                hostDone = undefined
                originIndex = 0
                remainingOriginIds = undefined
                summon = undefined
                deploy = undefined
                chosenOption = undefined
                continue
            }
            const cardId = origins[foundIdx]!
            originIndex = foundIdx
            if (foundEffect.optional && state.interactiveTargets && chosenOption === undefined) {
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${getCard(cardId).name}：この煌臨元カードをコストを支払わずに召喚しますか？`,
                    candidates: [],
                    options: ["はい", "いいえ"],
                    optional: false,
                    action: makeInternalAction(items, "origin", { hostDone: true, originIndex: foundIdx }),
                    selfInstanceId: inst.instanceId,
                })
                return true
            }
            const answer = chosenOption
            chosenOption = undefined
            if (foundEffect.optional && answer === "いいえ") {
                originIndex = foundIdx + 1
                continue
            }
            noteCoverage(foundEffect, "summonKourinOriginsOnLeave")
            summon = {
                cardId,
                originIndex: foundIdx,
                sourceName: getCard(cardId).name,
                nextStage: "origin",
            }
            hostDone = true
            stage = "summon"
            continue
        }

        // 想定外の stage は素通りさせず止める
        throw new Error(`kourinLeaveSummon: 想定外の stage (${String(stage)})`)
    }

    return false
}

// 場を離れることが確定した個体一覧について、カードを動かす直前の煌臨元カード召喚を1体ずつ処理する。
// 途中で選択待ちになったら true を返す（呼び出し元は元の移動確定フレームを pushResumeFrames して戻る）
export function runKourinLeaveSummon(state: GameState, items: KourinLeaveItem[]): boolean {
    if (items.length === 0 || state.winner) return false
    return drive(state, { items, stage: "bottom" })
}

const handlers = {
    kourinLeaveSummonInternal: (ctx, action) => {
        drive(ctx.state, {
            items: action.items,
            stage: action.stage,
            ...(action.hostDone ? { hostDone: action.hostDone } : {}),
            ...(action.originIndex !== undefined ? { originIndex: action.originIndex } : {}),
            ...(action.remainingOriginIds !== undefined ? { remainingOriginIds: action.remainingOriginIds } : {}),
            ...(action.summon !== undefined ? { summon: action.summon } : {}),
            ...(action.deploy !== undefined ? { deploy: action.deploy } : {}),
            ...(ctx.chosenOption !== undefined ? { chosenOption: ctx.chosenOption } : {}),
            ...(ctx.targetInstanceId !== undefined ? { braveAnswerId: ctx.targetInstanceId } : {}),
            ...(ctx.chosenCardIndex !== undefined ? { costAnswerIndex: ctx.chosenCardIndex } : {}),
            ...(action.placeCores !== undefined ? { placeCores: action.placeCores } : {}),
            ...(action.placeSoulCore !== undefined ? { placeSoulCore: action.placeSoulCore } : {}),
        })
    },
} satisfies Partial<ActionRegistry>

export default handlers
