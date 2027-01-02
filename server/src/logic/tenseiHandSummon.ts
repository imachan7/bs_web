// 転醒編の「手札にあるこのカードは、〜したとき、召喚できる」4枝（F52B-4・16・21／F53B-5）の誘発収集。
// 形は types/effectDefSelfSummon.ts の4枝で1回で決め、ここはきっかけごとに同じ列へ項目を並べるだけ。
// 召喚の確認・支払い・前に付く処理・「そうしたとき」の続きは handFreeSummon.ts が共通に処理する。
import type { CardInstance, CardType, EffectDef, FamilyFilter, GameState, PlayerId } from "../type"
import type { HandSummonBeforeResolved } from "../types/handSummonBefore"
import type { FieldEventExtraItem, LifeLossCause } from "./fieldEventTriggers"
import { notifyHandGained } from "./fieldEventTriggers"
import { getCard, log, opponentOf } from "./GameState"
import { noteCoverage } from "../../../shared/coverage"
import { effectSourceTypeMatches, handCardBanned, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { handGainDenial } from "../../../shared/rules/handGate"
import { spiritHasFamily } from "../../../shared/rules/keywordState"
import { canPayHandSummon, effectPayLabel, handSummonBeforeMet, handSummonMinMaintain } from "./handFreeSummon"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { instColors, instKind } from "../../../shared/rules/level"
import { cardNameContains } from "../../../shared/rules/targetFilter"
import { leaveField } from "./leaveField"

type TenseiHandEffect = Extract<
    EffectDef,
    {
        kind: "freeSummonFromHand"
        event:
            | "opponentKourined"
            | "ownFamilySpiritFlippedOrLeftByOpponent"
            | "ownCountIncreased"
            | "ownFlipped"
            | "anyFlipped"
            | "opponentLifeLost"
            | "opponentHandAddedBySource"
            | "ownSpiritOrNexusDestroyedByOpponent"
            | "anyAttackLifeLostOrSpiritDestroyed"
            | "ownBraveDestroyedByOpponent"
            | "ownNexusDestroyed"
            | "ownBraveOrNexusDestroyedByOpponent"
            | "ownSpiritSummonedOrKourinOrFlipped"
    }
>

function handEffects(state: GameState, pid: PlayerId, event: TenseiHandEffect["event"]): { cardId: string; effect: TenseiHandEffect; nth: number }[] {
    const out: { cardId: string; effect: TenseiHandEffect; nth: number }[] = []
    const seen = new Map<string, number>()
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        if (handCardBanned(state, pid, cardId) !== null) continue
        for (const e of getCard(cardId).effects ?? []) {
            if (e.kind !== "freeSummonFromHand" || e.event !== event) continue
            const nth = seen.get(cardId) ?? 0
            seen.set(cardId, nth + 1)
            out.push({ cardId, effect: e as TenseiHandEffect, nth })
        }
    }
    return out
}

function item(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    effect: TenseiHandEffect,
    nth: number,
    before: HandSummonBeforeResolved,
    opts: { thenTargetInstanceId?: string; groupOnce?: string; requiresPendingLeaveOf?: string; requiresPendingDestructionOf?: string; zone?: "hand" | "tegamoto" } = {},
): FieldEventExtraItem | null {
    const zone = opts.zone ?? "hand"
    if (effect.uniqueByName && nth > 0) return null // 「この効果は重複しない」：同名は1枚だけ提示する
    if (!handSummonBeforeMet(state, pid, cardId, before)) return null
    if (!canPayHandSummon(state, pid, getCard(cardId), zone, effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) return null
    noteCoverage(effect, "freeSummonFromHand")
    return {
        key: `tenseiHandSummon:${effect.event}:${pid}:${zone}:${cardId}:${nth}`,
        label: effectPayLabel(cardId, zone, effect.pay),
        action: {
            type: "resolveHandFreeSummon",
            pid,
            cardId,
            zone,
            pay: effect.pay,
            ...(effect.then != null ? { then: effect.then } : {}),
            ...(opts.thenTargetInstanceId !== undefined ? { thenTargetInstanceId: opts.thenTargetInstanceId } : {}),
            beforeSummon: before,
        },
        selfInstanceId: null,
        actorPid: pid,
        ...(opts.groupOnce !== undefined ? { groupOnce: opts.groupOnce } : {}),
        ...(opts.requiresPendingLeaveOf !== undefined ? { requiresPendingLeaveOf: opts.requiresPendingLeaveOf } : {}),
        ...(opts.requiresPendingDestructionOf !== undefined ? { requiresPendingDestructionOf: opts.requiresPendingDestructionOf } : {}),
    }
}

// BS52-058-1：相手が《煌臨》したとき。『煌臨時』と同じ列（kourinExtraItems）へ、相手の手札から並べる（Q8240）
export function opponentKourinedHandItems(state: GameState, kourinPid: PlayerId, target: CardInstance): FieldEventExtraItem[] {
    const pid = opponentOf(kourinPid)
    return handEffects(state, pid, "opponentKourined")
        .map(({ cardId, effect, nth }) =>
            item(state, pid, cardId, effect, nth, { kind: "eventSpiritStillOnField", ownerPid: kourinPid, instanceId: target.instanceId }, { thenTargetInstanceId: target.instanceId }),
        )
        .filter((i): i is FieldEventExtraItem => i !== null)
}

// BS52-X05-1（転醒側）／BS53-X01-1：自分のカードが転醒したとき。条件は転醒前の面で見る（Q8267・Q8417）。
// 『転醒時』・カウント増加と同じ列（flip.ts の items）へ並べる（Q8266・Q8416）
export function flippedHandItems(state: GameState, pid: PlayerId, flippedFrom: CardInstance): FieldEventExtraItem[] {
    const out: FieldEventExtraItem[] = []
    for (const { cardId, effect, nth } of handEffects(state, pid, "ownFamilySpiritFlippedOrLeftByOpponent")) {
        if (effect.event !== "ownFamilySpiritFlippedOrLeftByOpponent") continue
        if (instKind(flippedFrom) !== "spirit" || !spiritHasFamily(state, pid, flippedFrom, effect.family)) continue
        const i = item(state, pid, cardId, effect, nth, { kind: "returnOpponentSpiritToDeckBottom" }, { groupOnce: `tenseiHandSummon:flipped:${pid}:${cardId}:${flippedFrom.instanceId}` })
        if (i) out.push(i)
    }
    for (const { cardId, effect, nth } of handEffects(state, pid, "ownFlipped")) {
        if (effect.event !== "ownFlipped") continue
        if (!effect.subject.types.includes(instKind(flippedFrom) as "spirit" | "nexus")) continue
        if (!spiritHasFamily(state, pid, flippedFrom, effect.subject.family)) continue
        const colors = instColors(flippedFrom)
        if (colors.length !== 1 || colors[0] !== effect.subject.onlyColor) continue
        if (state.phase !== effect.phaseTurn.phase) continue
        if (effect.phaseTurn.turn === "own" && state.turnPlayer !== pid) continue
        if (effect.phaseTurn.turn === "opponent" && state.turnPlayer === pid) continue
        const i = item(state, pid, cardId, effect, nth, { kind: "none" }, { groupOnce: `tenseiHandSummon:flipped:${pid}:${cardId}:${flippedFrom.instanceId}` })
        if (i) out.push(i)
    }
    // C16B-6②（CB16-061）：カード名に〜を含む自分のスピリットが転醒（前→後）したとき。転醒前の姿で照合する（Q21220）
    if (getCard(flippedFrom.cardId).face === "front" && instKind(flippedFrom) === "spirit") {
        for (const cardId of state.players[pid].hand) {
            const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownSpiritSummonedOrKourinOrFlipped")
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownSpiritSummonedOrKourinOrFlipped") continue
            if (!effect.zones.includes("hand")) continue
            const needles = effect.subjectFilter.nameContains === undefined ? [] : [effect.subjectFilter.nameContains].flat()
            if (needles.length > 0 && !needles.some((n) => cardNameContains(flippedFrom, n))) continue
            const i = item(state, pid, cardId, effect as TenseiHandEffect, 0, { kind: "none" }, { groupOnce: `tenseiHandSummon:flipped:${pid}:${cardId}:${flippedFrom.instanceId}` })
            if (i) out.push(i)
        }
    }
    const fromKind = instKind(flippedFrom)
    if (fromKind === "spirit" || fromKind === "nexus") {
        for (const handPid of [pid, opponentOf(pid)] as const) {
            for (const { cardId, effect, nth } of handEffects(state, handPid, "anyFlipped")) {
                if (effect.event !== "anyFlipped") continue
                if (!effect.kinds.includes(fromKind)) continue
                const i = item(state, handPid, cardId, effect, nth, { kind: "none" }, { groupOnce: `tenseiHandSummon:flipped:${handPid}:${cardId}:${flippedFrom.instanceId}` })
                if (i) out.push(i)
            }
        }
    }
    return out
}

// BS52-XX01〜03-1：自分のカウントが増えたとき。転醒が原因なら flip.ts の同じ列、
// 効果による増加なら ownCountIncreased の fieldEvent と同じ列へ並べる（Q8272〜Q8274）
export function countIncreasedHandItems(state: GameState, pid: PlayerId, countAfter: number): FieldEventExtraItem[] {
    const out: FieldEventExtraItem[] = []
    for (const { cardId, effect, nth } of handEffects(state, pid, "ownCountIncreased")) {
        if (effect.event !== "ownCountIncreased") continue
        if (countAfter < effect.countAtLeast) continue
        const i = item(state, pid, cardId, effect, nth, effect.beforeSummon)
        if (i) out.push(i)
    }
    return out
}

// BS52-X05-1（場離れ側）：系統 family の自分のスピリットが相手によって場を離れたとき。
// 破壊・消滅は破壊の列（removal.ts）、手札/デッキ等への移動は戻りの誘発の列（bounce.ts）から呼ばれる。
// 自身が手札へ戻る分だけは集める時点で手札に無いので、移動後（bounce.ts の fireBounceTriggers）からも呼ばれる（Q8269）。
// families は離れる直前の系統（付与分を含む）。groupKey は同時の場離れで1回だけにするための鍵
export function leftByOpponentHandItems(state: GameState, pid: PlayerId, families: readonly string[], groupKey: string, requiresPendingLeaveOf?: string): FieldEventExtraItem[] {
    const out: FieldEventExtraItem[] = []
    for (const { cardId, effect, nth } of handEffects(state, pid, "ownFamilySpiritFlippedOrLeftByOpponent")) {
        if (effect.event !== "ownFamilySpiritFlippedOrLeftByOpponent") continue
        if (!families.includes(effect.family)) continue
        const i = item(state, pid, cardId, effect, nth, { kind: "returnOpponentSpiritToDeckBottom" }, { groupOnce: `tenseiHandSummon:left:${pid}:${cardId}:${groupKey}`, ...(requiresPendingLeaveOf !== undefined ? { requiresPendingLeaveOf } : {}) })
        if (i) out.push(i)
    }
    return out
}

// C13A-10（CB13-035 レイダーガンダム）：相手のライフが減ったとき opponentLifeAtMost 以下なら手札から召喚できる
export function opponentLifeLostHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const oppLife = state.players[opponentOf(pid)].life
    const out: FieldEventExtraItem[] = []
    for (const { cardId, effect, nth } of handEffects(state, pid, "opponentLifeLost")) {
        if (effect.event !== "opponentLifeLost") continue
        if (oppLife > effect.opponentLifeAtMost) continue
        const i = item(state, pid, cardId, effect, nth, { kind: "none" })
        if (i) out.push(i)
    }
    return out
}

// C13A-10（CB13-037 カラミティガンダム）：相手のブレイヴ/ネクサスの効果で相手の手札が増えたとき手札から召喚できる
export function opponentHandAddedHandItems(
    state: GameState,
    pid: PlayerId,
    eventInfo?: { byOpponentEffect?: boolean; causeType?: CardType; causeExtraTypes?: CardType[] },
): FieldEventExtraItem[] {
    if (eventInfo?.byOpponentEffect !== true) return []
    const out: FieldEventExtraItem[] = []
    for (const { cardId, effect, nth } of handEffects(state, pid, "opponentHandAddedBySource")) {
        if (effect.event !== "opponentHandAddedBySource") continue
        if (!effectSourceTypeMatches(effect.sourceTypes, eventInfo.causeType, eventInfo.causeExtraTypes)) continue
        const i = item(state, pid, cardId, effect, nth, { kind: "none" })
        if (i) out.push(i)
    }
    return out
}

// C13A-10（CB13-038(A) ジャスティスガンダム）：指定系統の自分のスピリット/ネクサスが相手によって破壊されたとき手札から召喚できる
export function ownDestroyedByOpponentHandItems(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    groupKey: string,
    requiresPendingDestructionOf: string,
): FieldEventExtraItem[] {
    const out: FieldEventExtraItem[] = []
    for (const { cardId, effect, nth } of handEffects(state, pid, "ownSpiritOrNexusDestroyedByOpponent")) {
        if (effect.event !== "ownSpiritOrNexusDestroyedByOpponent") continue
        if (!effect.families.some((f) => spiritHasFamily(state, pid, inst, f))) continue
        const i = item(
            state,
            pid,
            cardId,
            effect,
            nth,
            { kind: "none" },
            {
                groupOnce: `tenseiHandSummon:ownDestroyed:${pid}:${cardId}:${nth}:${groupKey}`,
                requiresPendingDestructionOf,
            },
        )
        if (i) out.push(i)
    }
    return out
}

// C13B-16（CB13-X05 アルケーガンダム）：スピリットのアタックによって自分か相手のライフが減ったとき手札から召喚できる
export function attackLifeLostHandItems(state: GameState, pid: PlayerId, cause?: LifeLossCause): FieldEventExtraItem[] {
    if (cause?.kind !== "attack" || cause.sourceType !== "spirit") return []
    const out: FieldEventExtraItem[] = []
    for (const { cardId, effect, nth } of handEffects(state, pid, "anyAttackLifeLostOrSpiritDestroyed")) {
        if (effect.event !== "anyAttackLifeLostOrSpiritDestroyed") continue
        const i = item(state, pid, cardId, effect, nth, { kind: "none" })
        if (i) out.push(i)
    }
    return out
}

// C13B-16（CB13-X05 アルケーガンダム）：スピリットが破壊されたとき手札から召喚できる
export function anySpiritDestroyedHandItems(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    groupKey: string,
    requiresPendingDestructionOf: string,
): FieldEventExtraItem[] {
    if (instKind(inst) !== "spirit") return []
    const out: FieldEventExtraItem[] = []
    for (const { cardId, effect, nth } of handEffects(state, pid, "anyAttackLifeLostOrSpiritDestroyed")) {
        if (effect.event !== "anyAttackLifeLostOrSpiritDestroyed") continue
        const i = item(
            state,
            pid,
            cardId,
            effect,
            nth,
            { kind: "none" },
            {
                groupOnce: `tenseiHandSummon:anyAttackLifeLostOrSpiritDestroyed:${pid}:${cardId}:${nth}:${groupKey}`,
                requiresPendingDestructionOf,
            },
        )
        if (i) out.push(i)
    }
    return out
}

function matchesFamilyFilter(state: GameState, pid: PlayerId, inst: CardInstance, family: FamilyFilter): boolean {
    return Array.isArray(family) ? family.some((f) => spiritHasFamily(state, pid, inst, f)) : spiritHasFamily(state, pid, inst, family)
}

function destroyedWaitingBraves(state: GameState, ownerPid: PlayerId, event: string, family: FamilyFilter): CardInstance[] {
    const player = state.players[ownerPid]
    return [...player.field.spirits, ...player.field.combinedBraves].filter(
        (b) => b.waiting?.kind === "destroy" && b.waiting.event === event && instKind(b) === "brave" && matchesFamilyFilter(state, ownerPid, b, family),
    )
}

export function hasDestroyedWaitingBraves(state: GameState, ownerPid: PlayerId, event: string, family: FamilyFilter): boolean {
    if (handGainDenial(state, { pid: ownerPid, from: "field", cause: "effect" }) !== null) return false
    return destroyedWaitingBraves(state, ownerPid, event, family).length > 0
}

export function returnAllDestroyedBravesToHand(
    state: GameState,
    ownerPid: PlayerId,
    event: string,
    family: FamilyFilter,
    sourceCardId: string,
): boolean {
    if (handGainDenial(state, { pid: ownerPid, from: "field", cause: "effect" }) !== null) return false
    const braves = destroyedWaitingBraves(state, ownerPid, event, family)
    if (braves.length === 0) return false
    const player = state.players[ownerPid]
    for (const b of braves) {
        if (player.field.spirits.includes(b)) {
            leaveField(state, ownerPid, b, () => {}, false)
        } else {
            const idx = player.field.combinedBraves.indexOf(b)
            if (idx >= 0) player.field.combinedBraves.splice(idx, 1)
        }
        delete b.waiting
        player.hand.push(zoneCardId(b))
        log(state, `${getCard(sourceCardId).name}：破壊された${getCard(b.cardId).name}を手札に戻した。`)
    }
    notifyHandGained(state, ownerPid, braves.length)
    return true
}

// C13B-18（CB13-XX01 ユニコーンガンダム［覚醒］）：指定系統の自分のブレイヴが相手によって破壊されたとき、すべて手札に戻して召喚できる
export function ownBraveDestroyedByOpponentHandItems(
    state: GameState,
    pid: PlayerId,
    braves: readonly CardInstance[],
    groupKey: string,
): FieldEventExtraItem[] {
    const out: FieldEventExtraItem[] = []
    for (const { cardId, effect, nth } of handEffects(state, pid, "ownBraveDestroyedByOpponent")) {
        if (effect.event !== "ownBraveDestroyedByOpponent") continue
        if (!braves.some((b) => instKind(b) === "brave" && matchesFamilyFilter(state, pid, b, effect.family))) continue
        const i = item(
            state,
            pid,
            cardId,
            effect,
            nth,
            { kind: "returnAllDestroyedBravesToHand", ownerPid: pid, event: groupKey, family: effect.family },
            { groupOnce: `tenseiHandSummon:ownBraveDestroyed:${pid}:${cardId}:${nth}:${groupKey}` },
        )
        if (i) out.push(i)
    }
    return out
}

// C15B-4（CB15-048）：自分のネクサスが破壊されたとき手札から召喚できる
export function ownNexusDestroyedHandItems(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    byOpponentEffect: boolean,
    groupKey: string,
    requiresPendingDestructionOf: string,
): FieldEventExtraItem[] {
    const out: FieldEventExtraItem[] = []
    const colors = instColors(inst)
    for (const { cardId, effect, nth } of handEffects(state, pid, "ownNexusDestroyed")) {
        if (effect.event !== "ownNexusDestroyed") continue
        if (effect.byOpponentEffectOnly && !byOpponentEffect) continue
        if (effect.colorFilter !== null && !colors.includes(effect.colorFilter)) continue
        const i = item(
            state,
            pid,
            cardId,
            effect,
            nth,
            { kind: "none" },
            {
                groupOnce: `tenseiHandSummon:ownNexusDestroyed:${pid}:${cardId}:${nth}:${groupKey}`,
                requiresPendingDestructionOf,
            },
        )
        if (i) out.push(i)
    }
    return out
}

// C16A-9（CB16-020-1）：onlyColor 1色の自分のブレイヴ/ネクサスが相手によって破壊されたとき、手札/手元から召喚できる。
// 合体中ブレイヴは brave.ts、スピリット状態ブレイヴは removal.ts、ネクサスは nexusDestruction.ts から呼ばれる
export function ownBraveOrNexusDestroyedByOpponentHandItems(
    state: GameState,
    pid: PlayerId,
    destroyed: readonly CardInstance[],
    groupKey: string,
    requiresPendingDestructionOf?: string,
): FieldEventExtraItem[] {
    const out: FieldEventExtraItem[] = []
    const player = state.players[pid]
    for (const zone of ["hand", "tegamoto"] as const) {
        const seen = new Map<string, number>()
        for (const cardId of zone === "hand" ? player.hand : player.tegamoto) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (handCardBanned(state, pid, cardId) !== null) continue
            for (const e of getCard(cardId).effects ?? []) {
                if (e.kind !== "freeSummonFromHand" || e.event !== "ownBraveOrNexusDestroyedByOpponent") continue
                if (!e.zones.includes(zone)) continue
                const nth = seen.get(cardId) ?? 0
                seen.set(cardId, nth + 1)
                if (!destroyed.some((d) => instColors(d).length === 1 && instColors(d)[0] === e.onlyColor)) continue
                const i = item(state, pid, cardId, e, nth, { kind: "none" }, {
                    zone,
                    groupOnce: `tenseiHandSummon:ownBraveOrNexusDestroyed:${pid}:${zone}:${cardId}:${nth}:${groupKey}`,
                    ...(requiresPendingDestructionOf !== undefined ? { requiresPendingDestructionOf } : {}),
                })
                if (i) out.push(i)
            }
        }
    }
    return out
}
