// 裏面がブレイヴのカードを裏返す手順（docs/design/TENSEI_LATTER.md §2）。
// ・裏返す前に「自分のスピリットに合体する（異魔神は左右どちらか1体：Q565）」か「スピリット状態にする」かを選ぶ（Q28145）
// ・合体は召喚ではないため召喚時効果やコア移動は起きず（Q1319）、元のカードに残ったコアは合体先へ移る（Q1327）
// ・合体もスピリット状態もできないときは中断し、カウントは増えずトラッシュへ置く（Q1314）
// ・『このブレイヴの転醒時』は合体してもスピリット状態でも働く（Q23198）
import type { CardData, CardInstance, FlipCause, GameState, PlayerId } from "../type"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import {
    battlers,
    cantSpiritStateBrave,
    effectiveBp,
    hostAvailableImajinSlots,
    IMAJIN_SLOT_LEFT,
    IMAJIN_SLOT_RIGHT,
    instLevels,
    isImajinBrave,
    matchingImajinSlots,
    minLevelCores,
    nexusInstances,
} from "../../../shared/rules"
import { restedByKind } from "../../../shared/rules/braveKind"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { braveCombineCandidates } from "../../../shared/summon"
import { attachBrave } from "./brave"
import { askBraveCombineChoice } from "./braveCombineChoice"
import { emitEvent } from "./EffectModules"
import { findFieldZone, runSeparateAndFinish } from "./flip"
import { currentLevel, getCard, log, suspend } from "./GameState"
import { leaveField } from "./leaveField"
import { takeNexusOffField } from "./nexusZone"
import { notifyTrashGained } from "./rebirth"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { refreshLevelAsOverrides } from "./state/continuous"
import { checkExhaustOnCoreChange, recordCorePlaced } from "./state/exhaust"

type FlipBravePlacement =
    | { mode: "spirit" }
    | { mode: "combine"; hostInstanceId: string; slot: "left" | "right" | "single" }

// 裏返す前の時点で合体できる自分のスピリット一覧（自分自身は合体先から除く。手札耐性は適用しない）
function flipCombineHosts(state: GameState, pid: PlayerId, inst: CardInstance, backCardId: string): string[] {
    return braveCombineCandidates(state, pid, backCardId, { fromHand: false }).filter((id) => id !== inst.instanceId)
}

// 合体もスピリット状態もできないときの中断処理（Q1314）：カウント+1せず、カードはトラッシュへ
function abortFlipToBrave(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    frontCard: CardData,
    backCard: CardData,
    cause: FlipCause,
): void {
    const player = state.players[pid]
    let soulToReserve = false
    const onSoul = (): void => {
        soulToReserve = true
    }
    if (nexusInstances(player).includes(inst)) {
        takeNexusOffField(state, pid, inst.instanceId, onSoul)
    } else {
        leaveField(state, pid, inst, onSoul)
    }
    const cardId = zoneCardId(inst)
    player.trashCards.push(cardId)
    notifyTrashGained(state, pid, [cardId])
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
    emitEvent(state, {
        type: "flip",
        pid,
        cause,
        fromCardId: frontCard.cardId,
        toCardId: backCard.cardId,
        cardName: backCard.name,
        instanceId: inst.instanceId,
        result: "vanished",
    })
    log(state, `${player.name}の${frontCard.name}は合体もスピリット状態もできないため転醒が中断され、トラッシュに置かれた。`)
}

function applyFlipToBrave(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    frontCard: CardData,
    backCard: CardData,
    cause: FlipCause,
    placement: FlipBravePlacement,
): boolean {
    const fromZone = findFieldZone(state, pid, inst)
    if (fromZone === null) return false
    const player = state.players[pid]
    const flippedFrom: CardInstance = { ...inst }

    if (placement.mode === "combine") {
        const host = battlers(player).find((b) => b.instanceId === placement.hostInstanceId)
        const stillValid = host !== undefined && flipCombineHosts(state, pid, inst, backCard.cardId).includes(host.instanceId)
        if (!stillValid) {
            if (!cantSpiritStateBrave(state, pid)) {
                return applyFlipToBrave(state, pid, inst, frontCard, backCard, cause, { mode: "spirit" })
            }
            abortFlipToBrave(state, pid, inst, frontCard, backCard, cause)
            return false
        }
        const idx = fromZone.indexOf(inst)
        if (idx !== -1) fromZone.splice(idx, 1)
        inst.cardId = backCard.cardId
        if (!restedByKind(backCard.cardId, inst.isRested)) inst.isRested = false
        const movedCores = inst.cores
        log(state, `${player.name}の${frontCard.name}が${backCard.name}に転醒し、${getCard(host.cardId).name}に合体した！`)
        attachBrave(state, pid, host, inst, { slot: placement.slot })
        if (movedCores > 0) {
            recordCorePlaced(state, host, false)
            checkExhaustOnCoreChange(state, pid, host)
        }
        return runSeparateAndFinish(state, pid, inst, flippedFrom, cause)
    }

    if (cantSpiritStateBrave(state, pid)) {
        abortFlipToBrave(state, pid, inst, frontCard, backCard, cause)
        return false
    }
    const spirits = player.field.spirits
    if (fromZone !== spirits) {
        const idx = fromZone.indexOf(inst)
        if (idx !== -1) fromZone.splice(idx, 1)
        spirits.push(inst)
    }
    inst.cardId = backCard.cardId
    if (!restedByKind(backCard.cardId, inst.isRested)) inst.isRested = false
    log(state, `${player.name}の${frontCard.name}が${backCard.name}に転醒した！（スピリット状態）`)
    return runSeparateAndFinish(state, pid, inst, flippedFrom, cause)
}

function defaultSlotFor(state: GameState, pid: PlayerId, host: CardInstance, backCardId: string): "left" | "right" | "single" | null {
    if (!isImajinBrave(backCardId)) return "single"
    const matched = matchingImajinSlots(state, pid, host, backCardId, hostAvailableImajinSlots(host, ["left", "right"]))
    return matched[0] ?? null
}

// 裏面がブレイヴのカードを裏返す入口（flipCard から呼ばれる）
export function beginFlipToBrave(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    frontCard: CardData,
    backCard: CardData,
    cause: FlipCause,
): boolean {
    if (findFieldZone(state, pid, inst) === null) return false
    const hosts = flipCombineHosts(state, pid, inst, backCard.cardId)
    const canSpiritState = !cantSpiritStateBrave(state, pid)

    if (hosts.length === 0 && !canSpiritState) {
        abortFlipToBrave(state, pid, inst, frontCard, backCard, cause)
        return false
    }

    if (state.interactiveTargets) {
        if (hosts.length > 0) {
            askBraveCombineChoice(
                state,
                pid,
                backCard.cardId,
                { type: "flipBraveChoiceInternal", cause, stage: "host" },
                inst.instanceId,
                {
                    canSpiritState,
                    sourceName: frontCard.name,
                    sourceCardId: backCard.cardId,
                    hosts,
                    spiritStatePrompt: "選ばない場合はスピリット状態にします",
                },
            )
            return true
        }
        return applyFlipToBrave(state, pid, inst, frontCard, backCard, cause, { mode: "spirit" })
    }

    // 非対話：合体できるスピリットがいれば先頭へ合体、いなければスピリット状態
    if (hosts.length > 0) {
        const host = battlers(state.players[pid]).find((b) => b.instanceId === hosts[0])
        const slot = host !== undefined ? defaultSlotFor(state, pid, host, backCard.cardId) : null
        if (host !== undefined && slot !== null) {
            return applyFlipToBrave(state, pid, inst, frontCard, backCard, cause, { mode: "combine", hostInstanceId: host.instanceId, slot })
        }
    }
    return applyFlipToBrave(state, pid, inst, frontCard, backCard, cause, { mode: "spirit" })
}

// 転醒選択画面の予告（previewFlip から呼ばれる）。合体可能ならコア不足でも消滅予告にしない
export function previewFlipToBrave(
    sim: GameState,
    pid: PlayerId,
    inst: CardInstance,
    backCard: CardData,
): { level: number; bp: number | null; willDeplete: boolean } {
    const hosts = flipCombineHosts(sim, pid, inst, backCard.cardId)
    const canSpiritState = !cantSpiritStateBrave(sim, pid)
    if (hosts.length === 0 && !canSpiritState) {
        return { level: 0, bp: 0, willDeplete: true }
    }
    const fromZone = findFieldZone(sim, pid, inst)
    if (fromZone !== null && fromZone !== sim.players[pid].field.spirits) {
        const idx = fromZone.indexOf(inst)
        if (idx !== -1) fromZone.splice(idx, 1)
        sim.players[pid].field.spirits.push(inst)
    }
    inst.cardId = backCard.cardId
    refreshLevelAsOverrides(sim)
    const minCores = Math.min(...instLevels(inst).map((lv) => lv.cores))
    if (inst.cores < minCores) {
        // スピリット状態では消滅するが、合体できるなら合体して残れる
        if (hosts.length > 0) {
            const bLv = backCard.braveLevels?.[0] ?? backCard.levels[0]
            return { level: bLv?.level ?? 1, bp: bLv?.bp ?? null, willDeplete: false }
        }
        return { level: 0, bp: 0, willDeplete: true }
    }
    if (!canSpiritState) {
        const bLv = backCard.braveLevels?.[0] ?? backCard.levels[0]
        return { level: bLv?.level ?? 1, bp: bLv?.bp ?? null, willDeplete: false }
    }
    if (minLevelCores(backCard) > inst.cores) return { level: 0, bp: 0, willDeplete: true }
    return { level: currentLevel(inst).level, bp: effectiveBp(sim, pid, inst), willDeplete: false }
}

const flipBraveChoiceInternalHandler: ActionHandler<"flipBraveChoiceInternal"> = (ctx, action) => {
    const { state, owner: pid, self: inst } = ctx
    if (state.winner || inst === null) return
    const frontCard = getCard(inst.cardId)
    if (frontCard.face !== "front") return
    const backCard = getCard(frontCard.backFace)
    if (backCard.face !== "back" || backCard.type !== "brave") return

    if (action.stage === "host") {
        if (ctx.targetInstanceId === undefined) {
            applyFlipToBrave(state, pid, inst, frontCard, backCard, action.cause, { mode: "spirit" })
            return
        }
        const host = battlers(state.players[pid]).find((b) => b.instanceId === ctx.targetInstanceId)
        if (host === undefined) {
            applyFlipToBrave(state, pid, inst, frontCard, backCard, action.cause, { mode: "spirit" })
            return
        }
        if (isImajinBrave(backCard.cardId)) {
            const matched = matchingImajinSlots(state, pid, host, backCard.cardId, hostAvailableImajinSlots(host, ["left", "right"]))
            if (matched.length === 0) {
                applyFlipToBrave(state, pid, inst, frontCard, backCard, action.cause, { mode: "spirit" })
                return
            }
            if (matched.length === 2 && state.interactiveTargets) {
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${backCard.name}を${getCard(host.cardId).name}の左右どちらに合体させるか選んでください`,
                    candidates: [],
                    options: [IMAJIN_SLOT_LEFT, IMAJIN_SLOT_RIGHT],
                    optional: false,
                    selfInstanceId: inst.instanceId,
                    sourceCardId: backCard.cardId,
                    action: {
                        type: "flipBraveChoiceInternal",
                        cause: action.cause,
                        stage: "slot",
                        hostInstanceId: host.instanceId,
                    },
                })
                return
            }
            applyFlipToBrave(state, pid, inst, frontCard, backCard, action.cause, {
                mode: "combine",
                hostInstanceId: host.instanceId,
                slot: matched[0]!,
            })
            return
        }
        applyFlipToBrave(state, pid, inst, frontCard, backCard, action.cause, {
            mode: "combine",
            hostInstanceId: host.instanceId,
            slot: "single",
        })
        return
    }

    if (action.stage === "slot") {
        let slot: "left" | "right"
        if (ctx.chosenOption === IMAJIN_SLOT_LEFT) slot = "left"
        else if (ctx.chosenOption === IMAJIN_SLOT_RIGHT) slot = "right"
        else throw new Error(`flipBraveChoiceInternal: 想定外の選択肢: ${String(ctx.chosenOption)}`)
        applyFlipToBrave(state, pid, inst, frontCard, backCard, action.cause, {
            mode: "combine",
            hostInstanceId: action.hostInstanceId,
            slot,
        })
        return
    }

    const _never: never = action
    throw new Error(`flipBraveChoiceInternal: 想定外の stage: ${JSON.stringify(_never)}`)
}

const handlers: Pick<ActionRegistry, "flipBraveChoiceInternal"> = {
    flipBraveChoiceInternal: flipBraveChoiceInternalHandler,
}

export default handlers
