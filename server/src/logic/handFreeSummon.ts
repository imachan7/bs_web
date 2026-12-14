// 手札のカード自身が誘発してコストを支払わずに召喚できる効果（kind:"freeSummonFromHand"）の監視
import { zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { CardData, CardInstance, EffectDef, GameState, PlayerId } from "../type"
import type { MagicUsedDecision, PresentedHandCard } from "../types/choice"
import { getCard, log, summonMinCores } from "./GameState"
import { withCoresGainedCount } from "./eventCards"
import type { FieldEventExtraItem } from "./fieldEventTriggers"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { matchesPick } from "./actions/revealAction"

// 相手の効果でボイドからコアが増えたとき、手札の「コストを支払わずに召喚できる」すべて（Q5531・Q5537・Q27214）
export function coresGainedFromVoidHandItems(state: GameState, pid: PlayerId, gained: number): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "coresGainedFromVoid")
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        noteCoverage(effect, "freeSummonFromHand")
        const then = effect.then === undefined ? undefined : withCoresGainedCount(effect.then, gained)
        items.push({
            key: `handFreeSummonOnCoresGained:${pid}:${cardId}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            action: { type: "resolveHandFreeSummon", pid, cardId, ...(then !== undefined ? { then } : {}) },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 【覚醒】で自分のスピリットが消滅したとき、手札の「コストを支払わずに召喚できる」すべて（Q5512）
export function awakenVanishHandItems(state: GameState, pid: PlayerId, vanished: CardInstance): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const seen: Record<string, number> = {}
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownSpiritVanishedByAwaken")
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        if (!canPayFreeSummonSurcharge(state, pid, getCard(cardId), summonMinCores(state, pid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        const nth = (seen[cardId] = (seen[cardId] ?? 0) + 1)
        items.push({
            groupOnce: `handFreeSummon:${vanished.waiting?.event ?? ""}:${pid}:${cardId}:${nth}`,
            key: `handFreeSummonOnAwakenVanish:${pid}:${cardId}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            action: { type: "resolveHandFreeSummon", pid, cardId },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

function matchesMagicUsedHandCard(
    state: GameState,
    pid: PlayerId,
    magicCard: CardData,
    handCardId: string,
): Extract<EffectDef, { kind: "freeSummonFromHand" }> | null {
    if (zoneSpiritEffectsDisabled(state, handCardId)) return null
    const effect = getCard(handCardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownMagicUsed")
    if (!effect || effect.kind !== "freeSummonFromHand") return null
    if (effect.phase !== undefined && state.phase !== effect.phase) return null
    if (effect.turn === "own" && pid !== state.turnPlayer) return null
    if (effect.turn === "opponent" && pid === state.turnPlayer) return null
    if (effect.magicPick && !matchesPick(magicCard.cardId, effect.magicPick)) return null
    return effect
}

// マジック本体の効果解決後・派生効果の解決前に手札の該当カードを提示する（Q5582）
export function presentMagicUsedHandCards(state: GameState, pid: PlayerId, card: CardData): PresentedHandCard[] {
    const counts = new Map<string, number>()
    for (const cardId of state.players[pid].hand) {
        const effect = matchesMagicUsedHandCard(state, pid, card, cardId)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        counts.set(cardId, (counts.get(cardId) ?? 0) + 1)
    }
    const presented: PresentedHandCard[] = []
    for (const [cardId, count] of counts) {
        presented.push({ cardId, count })
        const name = getCard(cardId).name
        log(state, count > 1 ? `${name}を提示した（${count}枚）。` : `${name}を提示した。`)
    }
    return presented
}

// 自分のマジック使用の効果発揮後に手札から召喚できるカードすべて（Q5581・Q5582）。
// 派生効果があるときは派生効果の解決前に提示したカードだけを候補にする（2026-12-14 ユーザー確認：派生効果のドローで引いたカードは召喚できない）
export function magicUsedHandItems(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    presented?: PresentedHandCard[],
): MagicUsedDecision["own"] {
    const items: MagicUsedDecision["own"] = []
    const pushItem = (cardId: string) => {
        items.push({
            key: `handFreeSummonOnMagicUsed:${pid}:${cardId}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: pid,
                action: { type: "resolveHandFreeSummon", pid, cardId },
            },
        })
    }
    if (presented !== undefined) {
        for (const entry of presented) {
            const effect = matchesMagicUsedHandCard(state, pid, card, entry.cardId)
            if (!effect) continue
            const inHand = state.players[pid].hand.filter((id) => id === entry.cardId).length
            const usable = Math.min(entry.count, inHand)
            if (usable <= 0) continue
            noteCoverage(effect, "freeSummonFromHand")
            for (let i = 0; i < usable; i++) pushItem(entry.cardId)
        }
        return items
    }
    for (const cardId of state.players[pid].hand) {
        const effect = matchesMagicUsedHandCard(state, pid, card, cardId)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        pushItem(cardId)
    }
    return items
}
