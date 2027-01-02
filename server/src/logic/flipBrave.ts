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
import { coreRemovalAllowed } from "../../../shared/rules/coreGate"
import { restedByKind } from "../../../shared/rules/braveKind"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { canBeTargeted } from "../../../shared/rules/waiting"
import { braveCombineCandidates } from "../../../shared/summon"
import { attachBrave } from "./brave"
import { askBraveCombineChoice } from "./braveCombineChoice"
import { emitEvent, placeCoresOnSpirit } from "./EffectModules"
import { findFieldZone, runSeparateAndFinish } from "./flip"
import { createInstance, currentLevel, getCard, log, pushSameEffectContinuation, suspend } from "./GameState"
import { leaveField } from "./leaveField"
import type { MagicInUseEntry } from "./magic/inUse"
import { takeNexusOffField } from "./nexusZone"
import { notifyTrashGained } from "./rebirth"
import { destroySpirit, takeCoresFromSpirit } from "./removal"
import { normalReserveOf, soulCoreInReserve, soulCoreOnInstance, wouldDeplete } from "./soulCore"
import { moveSoulCoreWithTrigger } from "./soulCorePlaced"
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
    opts?: { forceSpiritState?: true },
): boolean {
    if (findFieldZone(state, pid, inst) === null) return false
    // C16B-13（CB16-065(A)）：必ずスピリット状態にする。合体先から分離し、合体先の疲労状態を引き継ぐ（Q21237）
    if (opts?.forceSpiritState === true) {
        const player = state.players[pid]
        const host = battlers(player).find((h) => (h.braveRefs ?? []).some((r) => r.instanceId === inst.instanceId))
        if (host) inst.isRested = host.isRested
        for (const h of battlers(player)) {
            if (!(h.braveRefs ?? []).some((r) => r.instanceId === inst.instanceId)) continue
            h.braveRefs = (h.braveRefs ?? []).filter((r) => r.instanceId !== inst.instanceId)
            if (h.braveRefs.length === 0) delete h.braveRefs
        }
        delete inst.braveCombined
        return applyFlipToBrave(state, pid, inst, frontCard, backCard, cause, { mode: "spirit" })
    }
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

interface MagicSpiritCoreSource {
    label: string
    cardId?: string
    zone: "reserve" | "spirit"
    instanceId?: string
    isSoulCore: boolean
    spare: number
}

// スピリット状態で転醒するときに置けるコア1個の取り元（自分のスピリット／リザーブのみ。ネクサス・アルティメットは不可）
export function ownSpiritOrReserveCoreSources(state: GameState, pid: PlayerId): MagicSpiritCoreSource[] {
    const player = state.players[pid]
    const out: MagicSpiritCoreSource[] = []
    if (normalReserveOf(player) > 0) {
        out.push({ label: `リザーブ（通常コア${normalReserveOf(player)}個）`, zone: "reserve", isSoulCore: false, spare: Infinity })
    }
    if (soulCoreInReserve(player)) {
        out.push({ label: "リザーブ（ソウルコア）", zone: "reserve", isSoulCore: true, spare: Infinity })
    }
    const spirits = player.field.spirits.filter((s) => canBeTargeted(state, s))
    const nameCounts = new Map<string, number>()
    for (const s of spirits) {
        const name = getCard(s.cardId).name
        nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
    }
    const nameSeen = new Map<string, number>()
    for (const s of spirits) {
        const card = getCard(s.cardId)
        const idx = (nameSeen.get(card.name) ?? 0) + 1
        nameSeen.set(card.name, idx)
        const baseName = (nameCounts.get(card.name) ?? 0) > 1 ? `${card.name}（${idx}）` : card.name
        const spare = Math.max(0, s.cores - minLevelCores(card))
        const normalCap = coreRemovalAllowed(state, { ownerPid: pid, target: s, amount: 1, cause: "effect", actorPid: pid, sourceType: "magic", soulMode: "normalOnly" })
        if (normalCap >= 1) {
            out.push({
                label: `${baseName}（通常コア）`,
                cardId: s.cardId,
                zone: "spirit",
                instanceId: s.instanceId,
                isSoulCore: false,
                spare,
            })
        }
        if (soulCoreOnInstance(player, s.instanceId)) {
            const soulCap = coreRemovalAllowed(state, { ownerPid: pid, target: s, amount: 1, cause: "effect", actorPid: pid, sourceType: "magic", soulMode: "soulOnly" })
            if (soulCap >= 1) {
                out.push({
                    label: `${baseName}（ソウルコア）`,
                    cardId: s.cardId,
                    zone: "spirit",
                    instanceId: s.instanceId,
                    isSoulCore: true,
                    spare,
                })
            }
        }
    }
    return out
}

// 使用中マジックの転醒を中断・消滅させる（Q25789：カウントは増えず、転醒時やスピリット消滅時効果も発揮しない）
function abortMagicFlipToBrave(
    state: GameState,
    pid: PlayerId,
    magicEntry: MagicInUseEntry,
    frontCard: CardData,
    backCard: CardData,
    cause: FlipCause,
    reasonText: string,
): void {
    const player = state.players[pid]
    magicEntry.dest = "field"
    const trashCardId = frontCard.cardId
    player.trashCards.push(trashCardId)
    if (magicEntry.fromTrash !== true) notifyTrashGained(state, pid, [trashCardId])
    emitEvent(state, {
        type: "flip",
        pid,
        cause,
        fromCardId: frontCard.cardId,
        toCardId: backCard.cardId,
        cardName: backCard.name,
        instanceId: magicEntry.id,
        result: "vanished",
    })
    log(state, reasonText)
}

function moveMagicSpiritCore(
    state: GameState,
    pid: PlayerId,
    destInst: CardInstance,
    frontCard: CardData,
    src: MagicSpiritCoreSource,
): boolean {
    const player = state.players[pid]
    if (src.isSoulCore) {
        const fromInst = src.instanceId !== undefined ? player.field.spirits.find((s) => s.instanceId === src.instanceId) : undefined
        moveSoulCoreWithTrigger(state, pid, { zone: "instance", instanceId: destInst.instanceId }, {
            by: "effect",
            effectPid: pid,
            effectType: "magic",
        })
        recordCorePlaced(state, destInst, true)
        checkExhaustOnCoreChange(state, pid, destInst)
        log(state, `${frontCard.name}：${src.label}を置いた。`)
        if (fromInst) {
            checkExhaustOnCoreChange(state, pid, fromInst, { viaEffect: true, isRemoval: true })
            if (wouldDeplete(state, pid, fromInst)) {
                destroySpirit(state, pid, fromInst.instanceId, "deplete")
            }
        }
        return true
    }
    if (src.zone === "reserve") {
        if (normalReserveOf(player) < 1) return false
        player.reserve -= 1
        placeCoresOnSpirit(state, destInst, 1, pid)
        log(state, `${frontCard.name}：リザーブからコア1個を置いた。`)
        return true
    }
    const fromInst = src.instanceId !== undefined ? player.field.spirits.find((s) => s.instanceId === src.instanceId) : undefined
    if (!fromInst) return false
    const taken = takeCoresFromSpirit(state, pid, fromInst, 1, {
        kind: "effect",
        actorPid: pid,
        sourceType: "magic",
        sourceColors: frontCard.colors,
        sourceInstanceId: undefined,
        sourceCardId: frontCard.cardId,
        extraSourceTypes: undefined,
        scope: "targeted",
    })
    if (taken < 1) return false
    placeCoresOnSpirit(state, destInst, 1, pid)
    log(state, `${frontCard.name}：${getCard(fromInst.cardId).name}からコア1個を置いた。`)
    return true
}

function applyMagicFlipToBrave(
    state: GameState,
    pid: PlayerId,
    magicEntry: MagicInUseEntry,
    frontCard: CardData,
    backCard: CardData,
    cause: FlipCause,
    placement: FlipBravePlacement,
    needSpiritCore: boolean,
    chosenCoreLabel?: string,
): boolean {
    if (magicEntry.dest !== undefined) return false
    const player = state.players[pid]

    if (placement.mode === "combine") {
        const host = battlers(player).find((b) => b.instanceId === placement.hostInstanceId)
        if (!host) {
            return applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, cause, { mode: "spirit" }, needSpiritCore)
        }
        magicEntry.dest = "field"
        const inst = createInstance(backCard.cardId, state.turn, 0)
        attachBrave(state, pid, host, inst, { slot: placement.slot })
        log(state, `${player.name}の${frontCard.name}が${backCard.name}に転醒し、${getCard(host.cardId).name}と合体した！`)
        const flippedFrom: CardInstance = { ...inst, cardId: frontCard.cardId, cores: 0, isRested: false }
        return runSeparateAndFinish(state, pid, inst, flippedFrom, cause)
    }

    if (cantSpiritStateBrave(state, pid)) {
        abortMagicFlipToBrave(
            state,
            pid,
            magicEntry,
            frontCard,
            backCard,
            cause,
            `${player.name}の${frontCard.name}は合体もスピリット状態もできないため転醒が中断され、トラッシュに置かれた。`,
        )
        return false
    }

    let pickedCore: MagicSpiritCoreSource | undefined
    if (needSpiritCore) {
        const sources = ownSpiritOrReserveCoreSources(state, pid)
        if (sources.length === 0) {
            abortMagicFlipToBrave(
                state,
                pid,
                magicEntry,
                frontCard,
                backCard,
                cause,
                `${player.name}の${frontCard.name}はスピリット状態にするコアを置けないため消滅し、トラッシュに置かれた。`,
            )
            return false
        }
        if (chosenCoreLabel !== undefined) {
            pickedCore = sources.find((s) => s.label === chosenCoreLabel) ?? sources[0]
        } else if (state.interactiveTargets && sources.length > 1) {
            suspend(state, {
                pid,
                kind: "option",
                prompt: `${frontCard.name}：スピリット状態にするため、自分のスピリット/リザーブから置くコア1個を選んでください`,
                candidates: [],
                options: sources.map((s) => s.label),
                optionCards: sources.map((s) => (s.cardId !== undefined ? { cardId: s.cardId, zone: "field" as const, note: s.isSoulCore ? "ソウルコア" : "通常コア" } : null)),
                optional: false,
                selfInstanceId: null,
                sourceCardId: backCard.cardId,
                action: {
                    type: "flipBraveChoiceInternal",
                    cause,
                    magicUseId: magicEntry.id,
                    needSpiritCore: true,
                    stage: "spiritCore",
                },
            })
            return true
        } else {
            pickedCore = sources.find((s) => s.spare >= 1) ?? sources[0]
        }
    }

    magicEntry.dest = "field"
    const inst = createInstance(backCard.cardId, state.turn, 0)
    player.field.spirits.push(inst)
    if (pickedCore !== undefined) {
        const moved = moveMagicSpiritCore(state, pid, inst, frontCard, pickedCore)
        if (!moved) {
            const idx = player.field.spirits.indexOf(inst)
            if (idx !== -1) player.field.spirits.splice(idx, 1)
            delete magicEntry.dest
            abortMagicFlipToBrave(
                state,
                pid,
                magicEntry,
                frontCard,
                backCard,
                cause,
                `${player.name}の${frontCard.name}はスピリット状態にするコアを置けないため消滅し、トラッシュに置かれた。`,
            )
            return false
        }
    }
    if (!restedByKind(backCard.cardId, inst.isRested)) inst.isRested = false
    log(state, `${player.name}の${frontCard.name}が${backCard.name}に転醒した！（スピリット状態）`)
    const flippedFrom: CardInstance = { ...inst, cardId: frontCard.cardId, cores: 0, isRested: false }
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "flipAfterSeparateInternal", flippedFrom, cause } }])
        return true
    }
    return runSeparateAndFinish(state, pid, inst, flippedFrom, cause)
}

// 使用中のマジックを裏のブレイヴへ裏返す入口（docs/design/TENSEI_LATTER.md §2・BS54-TX04）
export function beginMagicFlipToBrave(
    state: GameState,
    pid: PlayerId,
    magicUseId: string,
    needSpiritCore: boolean,
    cause: FlipCause,
): boolean {
    const magicEntry = state.magicsInUse?.find((m) => m.id === magicUseId && m.pid === pid && m.dest === undefined)
    if (!magicEntry) return false
    const frontCard = getCard(magicEntry.cardId)
    if (frontCard.face !== "front") return false
    const backCard = getCard(frontCard.backFace)
    if (backCard.face !== "back" || backCard.type !== "brave") return false

    const hosts = braveCombineCandidates(state, pid, backCard.cardId, { fromHand: false })
    const canSpiritState = !cantSpiritStateBrave(state, pid) && (!needSpiritCore || ownSpiritOrReserveCoreSources(state, pid).length > 0)

    if (hosts.length === 0 && !canSpiritState) {
        abortMagicFlipToBrave(
            state,
            pid,
            magicEntry,
            frontCard,
            backCard,
            cause,
            `${state.players[pid].name}の${frontCard.name}は合体もスピリット状態もできないため消滅し、トラッシュに置かれた。`,
        )
        return false
    }

    if (state.interactiveTargets) {
        if (hosts.length > 0) {
            askBraveCombineChoice(
                state,
                pid,
                backCard.cardId,
                {
                    type: "flipBraveChoiceInternal",
                    cause,
                    magicUseId,
                    ...(needSpiritCore ? { needSpiritCore: true as const } : {}),
                    stage: "host",
                },
                null,
                {
                    canSpiritState,
                    sourceName: frontCard.name,
                    sourceCardId: backCard.cardId,
                    hosts,
                    spiritStatePrompt: needSpiritCore ? "選ばない場合はスピリット状態にしてコア1個を置きます" : "選ばない場合はスピリット状態にします",
                },
            )
            return true
        }
        return applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, cause, { mode: "spirit" }, needSpiritCore)
    }

    // 非対話：合体できるスピリットがいれば先頭へ合体、いなければスピリット状態
    if (hosts.length > 0) {
        const host = battlers(state.players[pid]).find((b) => b.instanceId === hosts[0])
        const slot = host !== undefined ? defaultSlotFor(state, pid, host, backCard.cardId) : null
        if (host !== undefined && slot !== null) {
            return applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, cause, { mode: "combine", hostInstanceId: host.instanceId, slot }, needSpiritCore)
        }
    }
    return applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, cause, { mode: "spirit" }, needSpiritCore)
}

export function previewMagicFlipToBrave(
    state: GameState,
    pid: PlayerId,
    backCard: CardData,
    needSpiritCore: boolean,
): { level: number; bp: number | null; willDeplete: boolean } {
    const hosts = braveCombineCandidates(state, pid, backCard.cardId, { fromHand: false })
    const canSpiritState = !cantSpiritStateBrave(state, pid) && (!needSpiritCore || ownSpiritOrReserveCoreSources(state, pid).length > 0)
    if (hosts.length === 0 && !canSpiritState) {
        return { level: 0, bp: 0, willDeplete: true }
    }
    const bLv = backCard.levels[0] ?? backCard.braveLevels?.[0]
    return { level: bLv?.level ?? 1, bp: bLv?.bp ?? null, willDeplete: false }
}

const flipBraveChoiceInternalHandler: ActionHandler<"flipBraveChoiceInternal"> = (ctx, action) => {
    const { state, owner: pid, self: inst } = ctx
    if (state.winner) return

    if (action.magicUseId !== undefined) {
        const magicEntry = state.magicsInUse?.find((m) => m.id === action.magicUseId && m.pid === pid && m.dest === undefined)
        if (!magicEntry) return
        const frontCard = getCard(magicEntry.cardId)
        if (frontCard.face !== "front") return
        const backCard = getCard(frontCard.backFace)
        if (backCard.face !== "back" || backCard.type !== "brave") return
        const needSpiritCore = action.needSpiritCore === true

        if (action.stage === "host") {
            if (ctx.targetInstanceId === undefined) {
                applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, action.cause, { mode: "spirit" }, needSpiritCore)
                return
            }
            const host = battlers(state.players[pid]).find((b) => b.instanceId === ctx.targetInstanceId)
            if (host === undefined) {
                applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, action.cause, { mode: "spirit" }, needSpiritCore)
                return
            }
            if (isImajinBrave(backCard.cardId)) {
                const matched = matchingImajinSlots(state, pid, host, backCard.cardId, hostAvailableImajinSlots(host, ["left", "right"]))
                if (matched.length === 0) {
                    applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, action.cause, { mode: "spirit" }, needSpiritCore)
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
                        selfInstanceId: null,
                        sourceCardId: backCard.cardId,
                        action: {
                            type: "flipBraveChoiceInternal",
                            cause: action.cause,
                            magicUseId: action.magicUseId,
                            ...(needSpiritCore ? { needSpiritCore: true as const } : {}),
                            stage: "slot",
                            hostInstanceId: host.instanceId,
                        },
                    })
                    return
                }
                applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, action.cause, {
                    mode: "combine",
                    hostInstanceId: host.instanceId,
                    slot: matched[0]!,
                }, needSpiritCore)
                return
            }
            applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, action.cause, {
                mode: "combine",
                hostInstanceId: host.instanceId,
                slot: "single",
            }, needSpiritCore)
            return
        }

        if (action.stage === "slot") {
            let slot: "left" | "right"
            if (ctx.chosenOption === IMAJIN_SLOT_LEFT) slot = "left"
            else if (ctx.chosenOption === IMAJIN_SLOT_RIGHT) slot = "right"
            else throw new Error(`flipBraveChoiceInternal: 想定外の選択肢: ${String(ctx.chosenOption)}`)
            applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, action.cause, {
                mode: "combine",
                hostInstanceId: action.hostInstanceId,
                slot,
            }, needSpiritCore)
            return
        }

        if (action.stage === "spiritCore") {
            applyMagicFlipToBrave(state, pid, magicEntry, frontCard, backCard, action.cause, { mode: "spirit" }, needSpiritCore, ctx.chosenOption)
            return
        }

        const _never: never = action
        throw new Error(`flipBraveChoiceInternal: 想定外の stage: ${JSON.stringify(_never)}`)
    }

    if (inst === null) return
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

    if (action.stage === "spiritCore") {
        throw new Error("flipBraveChoiceInternal: magicUseId なしで spiritCore は呼べない")
    }

    const _never: never = action
    throw new Error(`flipBraveChoiceInternal: 想定外の stage: ${JSON.stringify(_never)}`)
}

const handlers: Pick<ActionRegistry, "flipBraveChoiceInternal"> = {
    flipBraveChoiceInternal: flipBraveChoiceInternalHandler,
}

export default handlers
