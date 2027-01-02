// デッキからのオープン・トラッシュ送り（破棄／《神託》）を起こした効果の発生源判定。
// openedBy と onMilledFromDeck の両方からこの1関数だけを読む
import type { CardInstance, CardType, Color, GameState, PlayerId } from "../type"
import type { DeckEffectSourceFilter } from "../types/deckSourceFilter"
import { getCard } from "./GameState"
import { cardHasFamily, matchesFamilyFilter } from "../../../shared/rules/keywordState"
import { instColors } from "../../../shared/rules/level"
import { effectSourceTypeMatches } from "../../../shared/rules/resistance"
import { cardNameContains, cardNameIs } from "../../../shared/rules/targetFilter"

export interface DeckEffectSourceInfo {
    actorPid: PlayerId
    cardId?: string
    instance?: CardInstance | null
    colors?: Color[]
    type?: CardType
    extraTypes?: CardType[]
    grandwalkerSkillName?: string // 【神技】から呼ばれたときだけ入る創界神ネクサスのカード名
}

export function matchesDeckEffectSource(
    state: GameState,
    cardOwnerPid: PlayerId,
    filter: DeckEffectSourceFilter,
    source: DeckEffectSourceInfo | undefined,
): boolean {
    if (source === undefined) return false
    if (filter.anyOf !== undefined) {
        return filter.anyOf.some((sub) => matchesDeckEffectSource(state, cardOwnerPid, sub, source))
    }
    if (filter.side === "own" && source.actorPid !== cardOwnerPid) return false
    if (filter.side === "opponent" && source.actorPid === cardOwnerPid) return false

    const inst = source.instance ?? null
    const cid = inst?.cardId ?? source.cardId

    if (filter.cardType !== undefined) {
        const wanted = Array.isArray(filter.cardType) ? filter.cardType : [filter.cardType]
        const actualType = source.type ?? (cid !== undefined ? getCard(cid).type : undefined)
        if (!effectSourceTypeMatches(wanted, actualType, source.extraTypes)) return false
    }

    if (filter.nexusKind !== undefined) {
        if (cid === undefined || getCard(cid).type !== "nexus" || getCard(cid).nexusKind !== filter.nexusKind) return false
    }

    if (filter.color !== undefined) {
        const wanted = Array.isArray(filter.color) ? filter.color : [filter.color]
        const colors = inst !== null ? instColors(inst) : (source.colors ?? (cid !== undefined ? getCard(cid).colors : []))
        if (!wanted.some((c) => colors.includes(c))) return false
    }

    if (filter.onlyColor !== undefined) {
        const colors = inst !== null ? instColors(inst) : (source.colors ?? (cid !== undefined ? getCard(cid).colors : []))
        if (colors.length !== 1 || colors[0] !== filter.onlyColor) return false
    }

    if (filter.family !== undefined) {
        if (inst !== null) {
            if (!matchesFamilyFilter(state, source.actorPid, inst, filter.family)) return false
        } else if (cid !== undefined) {
            if (!cardHasFamily(state, source.actorPid, getCard(cid), filter.family)) return false
        } else {
            return false
        }
    }

    if (filter.familyAll !== undefined) {
        // AND 版（CB15-065・066）。family の OR と同じ判定関数を系統ごとに通す
        for (const fam of filter.familyAll) {
            if (inst !== null) {
                if (!matchesFamilyFilter(state, source.actorPid, inst, fam)) return false
            } else if (cid !== undefined) {
                if (!cardHasFamily(state, source.actorPid, getCard(cid), fam)) return false
            } else {
                return false
            }
        }
    }

    if (filter.cardName !== undefined) {
        if (inst !== null) {
            if (!cardNameIs(inst, filter.cardName)) return false
        } else if (cid !== undefined) {
            if (getCard(cid).name !== filter.cardName) return false
        } else {
            return false
        }
    }

    if (filter.cardNameIncludes !== undefined) {
        if (inst !== null) {
            if (!cardNameContains(inst, filter.cardNameIncludes)) return false
        } else if (cid !== undefined) {
            if (!getCard(cid).name.includes(filter.cardNameIncludes)) return false
        } else {
            return false
        }
    }

    if (filter.grandwalkerNameIncludes !== undefined) {
        if (cid === undefined) return false
        const card = getCard(cid)
        if (card.type !== "nexus" || card.nexusKind !== "grandwalker") return false
        const nameOk = inst !== null ? cardNameContains(inst, filter.grandwalkerNameIncludes) : card.name.includes(filter.grandwalkerNameIncludes)
        if (!nameOk) return false
    }

    if (filter.grandwalkerSkillName !== undefined) {
        if (source.grandwalkerSkillName !== filter.grandwalkerSkillName) return false
    }

    return true
}
