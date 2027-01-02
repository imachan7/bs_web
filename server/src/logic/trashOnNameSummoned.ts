// 自分の召喚・《煌臨》に反応してトラッシュから召喚する／手札に戻る効果
import { takeFromTrash } from "./zones/trash"
import { instKind, cardHasTeam, cardNameContains, cardNameIs, instColors, instMatchesCostFilter, instTeams, matchesFamilyFilter, trashCardEffectsDisabled } from "../../../shared/rules"
import { isOnceNameUsed, markOnceNameUsed, onceNameKey } from "./oncePerTurn"
import { noteCoverage } from "../../../shared/coverage"
import { summonVoidToll } from "../../../shared/rules/summonToll"
import { isEffectPayPaid, resolveEffectPay } from "../../../shared/rules/effectPay"
import type { CardInstance, EffectDefTrigger, EffectPay, GameState, PlayerId } from "../type"
import { getCard, log, summonMinCores, pushResumeFrames, requestTrashReturn, suspend } from "./GameState"
import { handGainDenial } from "./handGate"
import { summonFreeFromTrashIndex, summonPayable } from "./summon"
import { addToHand } from "./zones/hand"

function trashSummonPayPhrase(pay: EffectPay): string {
    if (pay === "free") return "コストを支払わずに"
    if (pay === "cost") return "コストを支払って"
    if (pay === "fieldCoresOnly") return "フィールドのコアだけでコストを支払って"
    if ("fixed" in pay) return `${pay.fixed}コスト支払って`
    if ("allFor" in pay) return `${pay.allFor}コストで召喚コストすべてを支払って`
    if ("fromGrandwalker" in pay) return `創界神ネクサスから${pay.fromGrandwalker.count}コストをボイドに支払って`
    if ("minusPerLastMoved" in pay) return `戻した枚数×-${pay.minusPerLastMoved}コストで`
    if ("fixedWithOpponentCores" in pay) return `${pay.fixedWithOpponentCores.cost}コスト支払って`
    return `コスト${pay.as}として`
}

// トラッシュにあるカード自身の効果（kind:"trashSummonOnNameSummoned"）。
// いま召喚されたスピリットのカード名が nameIncludes を含むとき、そのカードを
// コストを支払わずに召喚できる（任意）。【不死】と同じく**トラッシュが発生源**なので、
// effectSources では拾えず、ここで持ち主のトラッシュを直接走査する（BS11-004 プロミネンスワイバーン）
export function tryTrashSummonOnNameSummoned(state: GameState, pid: PlayerId, summoned: CardInstance): void {
    const player = state.players[pid]
    const summonedName = getCard(summoned.cardId).name
    const matches: { cardId: string; pay: EffectPay }[] = []
    for (let i = 0; i < player.trashCards.length; i++) {
        const cardId = player.trashCards[i]
        if (cardId === undefined) continue
        if (trashCardEffectsDisabled(state, cardId, pid)) continue
        const card = getCard(cardId)
        const hit = card.effects.find(
            (e): e is Extract<EffectDefTrigger, { kind: "trashSummonOnNameSummoned" }> =>
                e.kind === "trashSummonOnNameSummoned" &&
                ((e.name !== undefined && cardNameIs(summoned, e.name)) ||
                    (e.nameIncludes !== undefined && summonedName.includes(e.nameIncludes)) ||
                    (e.family !== undefined && instKind(summoned) === "spirit" && matchesFamilyFilter(state, pid, summoned, e.family)) ||
                    (e.colors !== undefined && instKind(summoned) === "spirit" && e.colors.some((c) => instColors(summoned).includes(c)))),
        )
        if (!hit) continue
        noteCoverage(hit, "trashSummonOnNameSummoned")
        matches.push({ cardId, pay: hit.pay })
    }
    for (let k = 0; k < matches.length; k++) {
        const m = matches[k]!
        const idx = player.trashCards.indexOf(m.cardId)
        if (idx === -1 || trashCardEffectsDisabled(state, m.cardId, pid)) continue
        const card = getCard(m.cardId)
        // 召喚コスト・維持コアを払えないなら確認自体を出さない（【不死】と同じ方針）
        const isPaid = isEffectPayPaid(m.pay)
        const maintain = summonMinCores(state, pid, card)
        const cost = isPaid ? resolveEffectPay(state, pid, card, m.pay, { fromHand: false, origin: "trash", effectSummon: true, effectSourceColors: card.colors, summonSuppression: undefined }).cost : 0
        const toll = isPaid ? summonVoidToll(state, card, pid, undefined) : 0
        if (!summonPayable(state, pid, card, cost, maintain, toll, 0, { ...(isPaid ? { payCost: true as const } : {}), effectSourceColors: card.colors })) continue
        const restFrames = matches.slice(k + 1).map((r) => ({
            kind: "action" as const,
            selfInstanceId: null,
            actorPid: pid,
            action: { type: "summonFreeFromTrashIndexInternal" as const, trashIndex: -1, cardId: r.cardId, pay: r.pay, ask: true as const },
        }))
        if (state.interactiveTargets) {
            suspend(state, {
                pid,
                kind: "option",
                prompt: `トラッシュの${card.name}を、${trashSummonPayPhrase(m.pay)}召喚しますか？`,
                candidates: [],
                options: ["召喚する"],
                optional: true,
                confirm: true,
                action: { type: "summonFreeFromTrashIndexInternal", trashIndex: idx, cardId: m.cardId, pay: m.pay },
                selfInstanceId: null,
            })
            if (restFrames.length > 0) pushResumeFrames(state, restFrames)
            return
        }
        summonFreeFromTrashIndex(state, pid, card.name, idx, { ...(isEffectPayPaid(m.pay) ? { effectPay: m.pay } : {}), effectSourceColors: card.colors })
        if (state.pendingChoice) {
            if (restFrames.length > 0) pushResumeFrames(state, restFrames)
            return
        }
    }
}

export function resolveTrashSummonNameTrigger(
    state: GameState,
    owner: PlayerId,
    action: { trashIndex: number; pay: EffectPay; cardId?: string; ask?: true },
): void {
    const player = state.players[owner]
    const idx = action.cardId !== undefined ? player.trashCards.indexOf(action.cardId) : action.trashIndex
    const cardId = idx >= 0 ? player.trashCards[idx] : undefined
    if (cardId === undefined) return
    const isPaid = isEffectPayPaid(action.pay)
    if (action.ask) {
        if (trashCardEffectsDisabled(state, cardId, owner)) return
        const card = getCard(cardId)
        const maintain = summonMinCores(state, owner, card)
        const cost = isPaid ? resolveEffectPay(state, owner, card, action.pay, { fromHand: false, origin: "trash", effectSummon: true, effectSourceColors: card.colors, summonSuppression: undefined }).cost : 0
        const toll = isPaid ? summonVoidToll(state, card, owner, undefined) : 0
        if (!summonPayable(state, owner, card, cost, maintain, toll, 0, { ...(isPaid ? { payCost: true as const } : {}), effectSourceColors: card.colors })) return
        if (state.interactiveTargets) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `トラッシュの${card.name}を、${trashSummonPayPhrase(action.pay)}召喚しますか？`,
                candidates: [],
                options: ["召喚する"],
                optional: true,
                confirm: true,
                action: { type: "summonFreeFromTrashIndexInternal", trashIndex: idx, cardId, pay: action.pay },
                selfInstanceId: null,
            })
            return
        }
    }
    const card = getCard(cardId)
    summonFreeFromTrashIndex(state, owner, card.name, idx, { ...(isEffectPayPaid(action.pay) ? { effectPay: action.pay } : {}), effectSourceColors: card.colors })
}

// trashReturnOnNameSummoned の当たり判定（returnTrashOnNameSummoned と hasTrashSummonTrigger で共有）。
// kinds が無ければ ["spirit"]（既存の挙動）。nameIncludes と family はどちらかが当たればよい
// （trashSummonOnNameSummoned の既存の形にそろえる。spiritHasFamily は種別を見ないのでアルティメットにも効く）
function trashReturnOnNameSummonedMatches(
    state: GameState,
    pid: PlayerId,
    e: Extract<EffectDefTrigger, { kind: "trashReturnOnNameSummoned" }>,
    summoned: CardInstance,
    paidCost: boolean,
    event: "summoned" | "kourin",
): boolean {
    if (!e.on.includes(event)) return false
    const summonedCard = getCard(summoned.cardId)
    const kinds = e.kinds ?? ["spirit"]
    if (!kinds.includes(summonedCard.type as "spirit" | "ultimate")) return false
    if (e.paidCostOnly === true && !paidCost) return false
    if (e.cost !== undefined && !instMatchesCostFilter(summoned, e.cost)) return false
    if (e.team !== undefined && !instTeams(state, pid, summoned).includes(e.team) && !cardHasTeam(summonedCard, e.team)) return false
    if (e.nameIs === undefined && e.nameIncludes === undefined && e.family === undefined) return e.cost !== undefined || e.team !== undefined
    return (
        (e.nameIs !== undefined && cardNameIs(summoned, e.nameIs)) ||
        (e.nameIncludes !== undefined &&
            (Array.isArray(e.nameIncludes)
                ? e.nameIncludes.some((s) => cardNameContains(summoned, s))
                : cardNameContains(summoned, e.nameIncludes))) ||
        (e.family !== undefined && matchesFamilyFilter(state, pid, summoned, e.family))
    )
}

// 段2〜3の誘発元がトラッシュにあるか（無いのに列へ積むと、順番を聞く件数が増えるため）
export function hasTrashSummonTrigger(state: GameState, pid: PlayerId, summoned: CardInstance, paidCost: boolean): boolean {
    const name = getCard(summoned.cardId).name
    return state.players[pid].trashCards.some((cardId) =>
        getCard(cardId).effects.some((e) => {
            if (e.kind === "trashReturnOnNameSummoned") {
                if (e.oncePerTurn && isOnceNameUsed(state, pid, cardId, e.id)) return false
                return trashReturnOnNameSummonedMatches(state, pid, e, summoned, paidCost, "summoned")
            }
            if (e.kind !== "trashSummonOnNameSummoned") return false
            return (
                (e.name !== undefined && cardNameIs(summoned, e.name)) ||
                (e.nameIncludes !== undefined && name.includes(e.nameIncludes)) ||
                (e.family !== undefined && instKind(summoned) === "spirit" && matchesFamilyFilter(state, pid, summoned, e.family)) ||
                (e.colors !== undefined && instKind(summoned) === "spirit" && e.colors.some((c) => instColors(summoned).includes(c)))
            )
        }),
    )
}

// 《煌臨》したときに戻るトラッシュのカード（kind:"trashReturnOnNameSummoned"、on に "kourin" を含む）があるか
export function hasTrashKourinReturnTrigger(state: GameState, pid: PlayerId, kourined: CardInstance): boolean {
    return state.players[pid].trashCards.some((cardId) => {
        if (trashCardEffectsDisabled(state, cardId, pid)) return false
        return getCard(cardId).effects.some(
            (e) =>
                e.kind === "trashReturnOnNameSummoned" &&
                !(e.oncePerTurn && isOnceNameUsed(state, pid, cardId, e.id)) &&
                trashReturnOnNameSummonedMatches(state, pid, e, kourined, false, "kourin"),
        )
    })
}

// トラッシュにあるカード自身の効果（kind:"trashReturnOnNameSummoned"）。既定はすべて強制で戻り、optional:true は1枚ずつ確認する（Q20609）
export function returnTrashOnNameSummoned(
    state: GameState,
    pid: PlayerId,
    summoned: CardInstance,
    paidCost: boolean,
    event: "summoned" | "kourin",
): void {
    const player = state.players[pid]
    const optionalEntries: { cardId: string; onceEffectId?: string }[] = []
    const seenUnique = new Set<string>()
    for (let i = player.trashCards.length - 1; i >= 0; i--) {
        const cardId = player.trashCards[i]
        if (cardId === undefined || trashCardEffectsDisabled(state, cardId, pid)) continue
        const card = getCard(cardId)
        const hit = card.effects.find(
            (e): e is Extract<EffectDefTrigger, { kind: "trashReturnOnNameSummoned" }> =>
                e.kind === "trashReturnOnNameSummoned" &&
                !(e.oncePerTurn && isOnceNameUsed(state, pid, cardId, e.id)) &&
                trashReturnOnNameSummonedMatches(state, pid, e, summoned, paidCost, event),
        )
        if (!hit) continue
        if (hit.uniqueByName === true) {
            const nameKey = onceNameKey(cardId, hit.id)
            if (seenUnique.has(nameKey)) continue
            seenUnique.add(nameKey)
        }
        if (handGainDenial(state, { pid, from: "trash", cause: "effect", cardId: cardId })) continue
        noteCoverage(hit, "trashReturnOnNameSummoned")
        if (hit.optional) {
            optionalEntries.push({ cardId, ...(hit.oncePerTurn ? { onceEffectId: hit.id } : {}) })
            continue
        }
        if (takeFromTrash(state, pid, i, { effectOf: pid, sourceCardId: cardId }) === null) continue
        if (hit.oncePerTurn) markOnceNameUsed(state, pid, cardId, hit.id)
        addToHand(state, pid, [cardId], { gate: "checked", effectPid: pid, beforeNotify: () => log(state, `トラッシュの${card.name}は手札に戻った。`) })
    }
    for (const entry of optionalEntries) {
        requestTrashReturn(state, pid, entry.cardId, entry.onceEffectId)
    }
}
