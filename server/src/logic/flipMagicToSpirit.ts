// 使用中のマジックを裏のスピリットへ裏返す手順（docs/design/TENSEI_LATTER.md §3・BS55-TCP04〜TCP09）。
// 召喚ではない。2コスト支払い後、自分のフィールド（スピリット/アルティメット/通常ネクサス。創界神・創界石は除く）か
// リザーブからコアを好きなだけ置き、最低Lvに足りなければ消滅する（Q1315）。
import type { CardData, CardInstance, FlipCause, GameState, PlayerId } from "../type"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import type { MagicInUseEntry } from "./magic/inUse"
import { battlers, instLevels } from "../../../shared/rules"
import { coreRemovalAllowed } from "../../../shared/rules/coreGate"
import { createInstance, getCard, log, pushSameEffectContinuation, suspend } from "./GameState"
import { emitEvent, placeCoresOnSpirit } from "./EffectModules"
import { runSeparateAndFinish } from "./flip"
import { destroySpirit, takeCoresFromSpirit } from "./removal"
import { vanishNexus } from "./nexusVanish"
import { checkExhaustOnCoreChange, recordCorePlaced } from "./state/exhaust"
import { normalReserveOf, soulCoreInReserve, soulCoreOnInstance, wouldDeplete } from "./soulCore"
import { moveSoulCoreWithTrigger } from "./soulCorePlaced"
import { notifyTrashGained } from "./rebirth"

const DONE_PICKING_CORES = "置き終える（転醒する）"

interface MagicToSpiritCoreSource {
    label: string
    zone: "reserve" | "spirit" | "ultimate" | "nexus"
    instanceId?: string
    cardId?: string
    isSoulCore: boolean
    spare: number
}

function ownFieldOrReserveCoreSources(state: GameState, pid: PlayerId, pickedLabels: string[] = []): MagicToSpiritCoreSource[] {
    const player = state.players[pid]
    const out: MagicToSpiritCoreSource[] = []
    const pickedCount = (label: string): number => pickedLabels.filter((l) => l === label).length

    const normRes = normalReserveOf(player) - pickedCount("リザーブ（通常コア）")
    if (normRes > 0) {
        out.push({ label: "リザーブ（通常コア）", zone: "reserve", isSoulCore: false, spare: normRes })
    }
    if (soulCoreInReserve(player) && pickedCount("リザーブ（ソウルコア）") === 0) {
        out.push({ label: "リザーブ（ソウルコア）", zone: "reserve", isSoulCore: true, spare: 1 })
    }

    // 同じ名前のカードが2枚以上あるときは番号を付けて、1枚ずつ選べるようにする
    const all = [...player.field.spirits, ...player.field.ultimates, ...player.field.nexuses]
    const nameOf = (inst: CardInstance): string => {
        const name = getCard(inst.cardId).name
        const same = all.filter((i) => getCard(i.cardId).name === name)
        return same.length > 1 ? `${name}［${same.indexOf(inst) + 1}］` : name
    }

    const scanField = (zone: "spirit" | "ultimate" | "nexus", list: readonly CardInstance[]): void => {
        for (const inst of list) {
            if (inst.waiting) continue
            if (coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: 1, cause: "effect", actorPid: pid, sourceType: "magic", soulMode: "normalOnly" }) <= 0) continue
            const baseName = nameOf(inst)
            const hasSoul = soulCoreOnInstance(player, inst.instanceId)
            const normCores = inst.cores - (hasSoul ? 1 : 0)
            const minLv = Math.min(...instLevels(inst).map((lv) => lv.cores))
            const labelNorm = `${baseName}（通常コア）`
            const leftNorm = normCores - pickedCount(labelNorm)
            if (leftNorm > 0) {
                const spare = Math.max(0, leftNorm + (hasSoul ? 1 : 0) - minLv)
                out.push({ label: labelNorm, zone, instanceId: inst.instanceId, cardId: inst.cardId, isSoulCore: false, spare })
            }
            if (hasSoul) {
                const labelSoul = `${baseName}（ソウルコア）`
                if (pickedCount(labelSoul) === 0) {
                    const spare = Math.max(0, normCores + 1 - minLv)
                    out.push({ label: labelSoul, zone, instanceId: inst.instanceId, cardId: inst.cardId, isSoulCore: true, spare })
                }
            }
        }
    }

    scanField("spirit", player.field.spirits)
    scanField("ultimate", player.field.ultimates)
    scanField("nexus", player.field.nexuses)
    return out
}

function abortMagicFlipToSpirit(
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

function moveOneCoreToFlippedSpirit(
    state: GameState,
    pid: PlayerId,
    destInst: CardInstance,
    frontCard: CardData,
    source: MagicToSpiritCoreSource,
): boolean {
    const player = state.players[pid]
    if (source.zone === "reserve" && source.isSoulCore) {
        if (!soulCoreInReserve(player)) return false
        moveSoulCoreWithTrigger(state, pid, { zone: "instance", instanceId: destInst.instanceId }, {
            by: "effect",
            effectPid: pid,
            effectType: "magic",
        })
        recordCorePlaced(state, destInst, true)
        checkExhaustOnCoreChange(state, pid, destInst)
        return true
    }
    if (source.zone === "reserve") {
        if (normalReserveOf(player) < 1) return false
        player.reserve -= 1
        placeCoresOnSpirit(state, destInst, 1, pid)
        return true
    }
    const isSoul = source.isSoulCore
    const fromInst = [...player.field.spirits, ...player.field.ultimates, ...player.field.nexuses].find((i) => !i.waiting && i.instanceId === source.instanceId)
    if (!fromInst) return false
    if (isSoul) {
        moveSoulCoreWithTrigger(state, pid, { zone: "instance", instanceId: destInst.instanceId }, {
            by: "effect",
            effectPid: pid,
            effectType: "magic",
        })
        recordCorePlaced(state, destInst, true)
        checkExhaustOnCoreChange(state, pid, destInst)
        checkExhaustOnCoreChange(state, pid, fromInst, { viaEffect: true, isRemoval: true })
        if (wouldDeplete(state, pid, fromInst)) {
            if (player.field.nexuses.includes(fromInst)) vanishNexus(state, pid, fromInst.instanceId, pid)
            else destroySpirit(state, pid, fromInst.instanceId, "deplete")
        }
        return true
    }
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
    return true
}

function applyMagicFlipToSpirit(
    state: GameState,
    pid: PlayerId,
    magicEntry: MagicInUseEntry,
    frontCard: CardData,
    backCard: CardData,
    cause: FlipCause,
    pickedCoreLabels: string[],
): boolean {
    if (magicEntry.dest !== undefined) return false
    const player = state.players[pid]
    const minLvCores = Math.min(...backCard.levels.map((lv) => lv.cores))
    if (pickedCoreLabels.length < minLvCores) {
        abortMagicFlipToSpirit(
            state,
            pid,
            magicEntry,
            frontCard,
            backCard,
            cause,
            `${player.name}の${frontCard.name}は最低Lvのコアを置けないため消滅し、トラッシュに置かれた。`,
        )
        return false
    }

    // 番号は場の並びで決まるので、裏返したスピリットが場に出る前・コアを動かす前に、どのカードかへ直しておく
    const byLabel = new Map(ownFieldOrReserveCoreSources(state, pid).map((x) => [x.label, x]))
    magicEntry.dest = "field"
    const inst = createInstance(backCard.cardId, state.turn, 0)
    player.field.spirits.push(inst)
    let moved = 0
    for (const label of pickedCoreLabels) {
        const source = byLabel.get(label)
        if (source !== undefined && moveOneCoreToFlippedSpirit(state, pid, inst, frontCard, source)) moved += 1
    }
    if (inst.cores < minLvCores) {
        const idx = player.field.spirits.indexOf(inst)
        if (idx !== -1) player.field.spirits.splice(idx, 1)
        if (moved > 0) player.reserve += moved
        delete magicEntry.dest
        abortMagicFlipToSpirit(
            state,
            pid,
            magicEntry,
            frontCard,
            backCard,
            cause,
            `${player.name}の${frontCard.name}は最低Lvのコアを置けないため消滅し、トラッシュに置かれた。`,
        )
        return false
    }
    inst.isRested = false
    log(state, `${player.name}の${frontCard.name}が${backCard.name}に転醒した！（コア${inst.cores}個）`)
    const flippedFrom: CardInstance = { ...inst, cardId: frontCard.cardId, cores: 0, isRested: false }
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "flipAfterSeparateInternal", flippedFrom, cause } }])
        return true
    }
    return runSeparateAndFinish(state, pid, inst, flippedFrom, cause)
}

export function beginMagicFlipToSpirit(
    state: GameState,
    pid: PlayerId,
    magicUseId: string,
    rebirthIndex: number,
    cause: FlipCause,
): boolean {
    const magicEntry = state.magicsInUse?.find((m) => m.id === magicUseId && m.pid === pid && m.dest === undefined)
    if (!magicEntry) return false
    const frontCard = getCard(magicEntry.cardId)
    if (frontCard.face !== "front") return false
    const backCard = getCard(frontCard.backFace)
    if (backCard.face !== "back" || backCard.type !== "spirit") return false

    const sources = ownFieldOrReserveCoreSources(state, pid)
    if (state.interactiveTargets && sources.length > 0) {
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${frontCard.name}→${backCard.name}：フィールド/リザーブから置くコアを選んでください（0個選択済み）`,
            candidates: [],
            options: [...sources.map((s) => s.label), DONE_PICKING_CORES],
            optionCards: [...sources.map((s) => (s.cardId !== undefined ? { cardId: s.cardId, zone: "field" as const, note: s.isSoulCore ? "ソウルコア" : "通常コア" } : null)), null],
            optional: false,
            selfInstanceId: null,
            sourceCardId: backCard.cardId,
            action: {
                type: "flipMagicSpiritCoreInternal",
                magicUseId,
                rebirthIndex,
                cause,
                pickedCoreLabels: [],
            },
        })
        return true
    }

    // 非対話/CPU：余剰コア（リザーブ優先）から最低Lv分だけ置く
    const minLvCores = Math.min(...backCard.levels.map((lv) => lv.cores))
    const picked: string[] = []
    for (let i = 0; i < minLvCores; i++) {
        const curSources = ownFieldOrReserveCoreSources(state, pid, picked)
        if (curSources.length === 0) break
        const best = curSources.find((s) => s.zone === "reserve" && !s.isSoulCore)
            ?? curSources.find((s) => s.spare >= 1 && !s.isSoulCore)
            ?? curSources.find((s) => s.spare >= 1)
            ?? curSources[0]!
        picked.push(best.label)
    }
    return applyMagicFlipToSpirit(state, pid, magicEntry, frontCard, backCard, cause, picked)
}

export function previewMagicFlipToSpirit(
    state: GameState,
    pid: PlayerId,
    backCard: CardData,
): { level: number; bp: number | null; willDeplete: boolean } {
    const sources = ownFieldOrReserveCoreSources(state, pid)
    const minLvCores = Math.min(...backCard.levels.map((lv) => lv.cores))
    if (sources.length < minLvCores) return { level: 0, bp: 0, willDeplete: true }
    const bLv = backCard.levels[0]
    return { level: bLv?.level ?? 1, bp: bLv?.bp ?? null, willDeplete: false }
}

const flipMagicSpiritCoreInternalHandler: ActionHandler<"flipMagicSpiritCoreInternal"> = (ctx, action) => {
    const { state, owner: pid, chosenOption } = ctx
    if (state.winner) return
    const magicEntry = state.magicsInUse?.find((m) => m.id === action.magicUseId && m.pid === pid && m.dest === undefined)
    if (!magicEntry) return
    const frontCard = getCard(magicEntry.cardId)
    if (frontCard.face !== "front") return
    const backCard = getCard(frontCard.backFace)
    if (backCard.face !== "back" || backCard.type !== "spirit") return
    const picked = [...(action.pickedCoreLabels ?? [])]

    if (chosenOption === undefined || chosenOption === DONE_PICKING_CORES) {
        applyMagicFlipToSpirit(state, pid, magicEntry, frontCard, backCard, action.cause, picked)
        return
    }
    picked.push(chosenOption)
    const sources = ownFieldOrReserveCoreSources(state, pid, picked)
    if (sources.length === 0) {
        applyMagicFlipToSpirit(state, pid, magicEntry, frontCard, backCard, action.cause, picked)
        return
    }
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${frontCard.name}→${backCard.name}：さらに置くコアを選んでください（${picked.length}個選択済み）`,
        candidates: [],
        options: [...sources.map((s) => s.label), DONE_PICKING_CORES],
        optionCards: [...sources.map((s) => (s.cardId !== undefined ? { cardId: s.cardId, zone: "field" as const, note: s.isSoulCore ? "ソウルコア" : "通常コア" } : null)), null],
        optional: false,
        selfInstanceId: null,
        sourceCardId: backCard.cardId,
        action: {
            ...action,
            pickedCoreLabels: picked,
        },
    })
}

const handlers = {
    flipMagicSpiritCoreInternal: flipMagicSpiritCoreInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
