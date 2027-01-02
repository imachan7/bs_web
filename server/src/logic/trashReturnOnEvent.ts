// トラッシュにあるカード自身の誘発効果（kind:"trashReturnOnEvent"）。
// アタック・消滅・召喚の誘発を集める所から1つの関数で呼び、同時発揮の列へ並べる（Q8044：出来事の時点でトラッシュにある札だけ）
import { instKind, matchesTarget, trashCardEffectsDisabled } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, EffectDefTrigger, GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import { getCard, opponentOf } from "./GameState"
import { isOnceNameUsed, onceNameKey } from "./oncePerTurn"
import { resolveAction } from "./EffectModules"
import { matchesPick } from "./actions/revealAction"

export type TrashReturnEvent =
    | { event: "ownSpiritAttack"; pid: PlayerId; subject: CardInstance }
    | { event: "opponentSpiritVanished"; pid: PlayerId; subject: CardInstance }
    | { event: "opponentSummoned"; pid: PlayerId; subject: CardInstance }
    | { event: "ownMagicUsed"; pid: PlayerId; magicCardId: string }
    | { event: "ownNexusDeployed"; pid: PlayerId; subject: CardInstance }

type TrashReturnOnEventDef = Extract<EffectDefTrigger, { kind: "trashReturnOnEvent" }>

function matchesEvent(state: GameState, ev: TrashReturnEvent, effect: TrashReturnOnEventDef): boolean {
    if (effect.on.event !== ev.event) return false
    switch (effect.on.event) {
        case "ownSpiritAttack":
            if (ev.event !== "ownSpiritAttack") return false
            return instKind(ev.subject) === "spirit" && matchesTarget(state, ev.pid, ev.subject, effect.on.subject)
        case "opponentSpiritVanished":
            if (ev.event !== "opponentSpiritVanished") return false
            return instKind(ev.subject) === "spirit"
        case "opponentSummoned":
            if (ev.event !== "opponentSummoned") return false
            return matchesTarget(state, opponentOf(ev.pid), ev.subject, effect.on.subject)
        case "ownMagicUsed":
            if (ev.event !== "ownMagicUsed") return false
            return matchesPick(ev.magicCardId, effect.on.magicPick, undefined, undefined, state, ev.pid)
        case "ownNexusDeployed":
            if (ev.event !== "ownNexusDeployed") return false
            return instKind(ev.subject) === "nexus" && matchesTarget(state, ev.pid, ev.subject, effect.on.subject)
        default: {
            const _exhaustive: never = effect.on
            throw new Error(`想定外の trashReturnOnEvent.on: ${String(_exhaustive)}`)
        }
    }
}

export function collectTrashReturnOnEvent(state: GameState, ev: TrashReturnEvent, collect: CollectedTrigger[]): void {
    const pid = ev.pid
    const player = state.players[pid]
    const seenOnce = new Set<string>()
    const seenUnique = new Set<string>()
    player.trashCards.forEach((cardId, index) => {
        if (trashCardEffectsDisabled(state, cardId, pid)) return
        const card = getCard(cardId)
        const hit = card.effects.find((e): e is TrashReturnOnEventDef => e.kind === "trashReturnOnEvent" && matchesEvent(state, ev, e))
        if (!hit) return
        const onceEffectId = hit.oncePerTurn === true ? hit.id : undefined
        if (onceEffectId !== undefined) {
            if (isOnceNameUsed(state, pid, cardId, onceEffectId)) return
            const nameKey = onceNameKey(cardId, onceEffectId)
            if (seenOnce.has(nameKey)) return
            seenOnce.add(nameKey)
        } else if (hit.uniqueByName === true) {
            const nameKey = onceNameKey(cardId, hit.id)
            if (seenUnique.has(nameKey)) return
            seenUnique.add(nameKey)
        }
        const action = {
            type: "trashReturnToHandInternal" as const,
            cardId,
            ask: true as const,
            ...(onceEffectId !== undefined ? { onceEffectId } : {}),
        }
        collect.push({
            key: onceEffectId !== undefined ? `${pid}:${cardId}` : `${pid}:${cardId}:${index}`,
            firedKey: `trashReturnOnEvent:${ev.event}:${cardId}:${index}`,
            label: `${player.name}の${card.name}`,
            skip: () => !state.players[pid].trashCards.includes(cardId) || (onceEffectId !== undefined && isOnceNameUsed(state, pid, cardId, onceEffectId)),
            frame: {
                kind: "action",
                selfInstanceId: null,
                action,
                actorPid: pid,
                waitingEvent: null,
                sourceType: card.type,
                sourceCardId: cardId,
                sourceColors: card.colors,
                effectId: hit.id,
            },
            run: () => {
                noteCoverage(hit, "trashReturnOnEvent")
                resolveAction(state, pid, null, action, undefined, card.colors, card.type, undefined, undefined, cardId)
            },
        })
    })
}
