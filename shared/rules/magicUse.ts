// マジック使用の制限と、コストを支払わずに使用できる候補の共有判定（#1529 PR2）。
// 使用済みマジック効果名は Board.magicEffectsUsedByName（公開情報）で読む。
import type { CardData, Color, EffectAction, PaySource, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { hasMagicBanAll, hasMagicColorBan, hasMagicCostLock, hasMagicRestriction, magicFreeUseSurcharge, oncePerTurnMagicLimitReached, ownFieldSymbolColors, zoneCardCostAs } from "../cost"
import { magicConditionFailure } from "../magicCondition"
import { handCardBanned, magicMinPayCost, magicMustPayOriginalCost, magicUseBanKind, timedMagicLocked } from "./constraints"
import { tegamotoCardsBanned } from "./tegamotoBan"
import { summonPayPlan } from "./coreGate"
import { isMagicCard, magicEffectsOf } from "./magicAs"
import { cardHasFamily } from "./keywordState"
import { onlyUsableDenial } from "./onlyUsableBy"
import { flashUseDenial } from "./flashUse"
import { effectStoppedFor } from "./effectStop"

// 同名カードの効果をターンに1回しか使えない（magic・handActivated で共用。Board.magicEffectsUsedByName に記録）
export function oncePerTurnByNameDenial(board: Board, pid: PlayerId, cardName: string, keySuffix: string): string | null {
    return board.magicEffectsUsedByName?.[pid]?.includes(`${cardName}|${keySuffix}`)
        ? "このカードの効果はこのターンすでに使用しています"
        : null
}

export function magicUseRestriction(board: Board, pid: PlayerId, cardData: CardData, useTiming: "main" | "flash" | "zeroCounter" | "paidZeroCounter", paySources?: PaySource[], fromHand = false, zone?: "hand" | "tegamoto" | "tegamotoFaceDown" | "trash"): string | null {
    const onlyBy = onlyUsableDenial(board, pid, cardData.cardId)
    if (onlyBy) return onlyBy
    // kind:"effectStop"（BS43-036-3）：手札耐性では防げない（Q6933）ので fromHand の免除を付けない
    if (effectStoppedFor(board, pid, cardData)) return "効果により、このマジックの効果は発揮されません"
    const player = board.players[pid]
    if (timedMagicLocked(board, pid, fromHand, cardData.cardId, zone)) return "効果により、このバトルの間マジックを使用できません"
    const banKind = magicUseBanKind(board, pid, cardData.colors, cardData.cost, fromHand)
    if (banKind === "color") return "効果により、この色のマジックは使用できません"
    if (banKind === "cost") return "効果により、このマジックは使用できません"
    if (oncePerTurnMagicLimitReached(board, pid, "magic")) {
        return "このターンはすでにマジックの効果を使用しているため使用できません"
    }
    if (hasMagicBanAll(board, pid, "magic", fromHand)) {
        return "効果により、手札のマジックカードを使用できません"
    }
    if (hasMagicRestriction(board, pid, "oncePerTurnOpponent", fromHand) && (board.magicUsedThisTurn[pid] ?? 0) >= 1) {
        return "このターンはすでにマジックカードを使用しているため使用できません"
    }
    if (hasMagicCostLock(board, cardData, fromHand ? pid : undefined, pid)) {
        return "このコストのマジックは、場の効果によって使用できません"
    }
    if (hasMagicColorBan(board, cardData, fromHand ? pid : undefined, pid)) {
        return "この色のマジックは、場の効果によって使用できません"
    }
    if (hasMagicRestriction(board, pid, "reserveOnlyOpponent") && (paySources ?? []).length > 0) {
        return "このマジックのコストはすべてリザーブから支払わなくてはなりません"
    }
    if (
        hasMagicRestriction(board, pid, "noSpiritCoresOpponent") &&
        (paySources ?? []).some((src) => player.field.spirits.some((s) => s.instanceId === src.instanceId))
    ) {
        return "このマジックのコストは、相手のスピリット上のコアでは支払えません"
    }
    const fieldSymbolColors = ownFieldSymbolColors(board, pid)
    if (
        hasMagicRestriction(board, pid, "colorLockOpponent", fromHand) &&
        !cardData.colors.some((c) => fieldSymbolColors.has(c))
    ) {
        return "このマジックの色と一致するシンボルが自分のフィールドにないため使用できません"
    }
    if (hasMagicRestriction(board, pid, "trashColorLockOpponent", fromHand)) {
        const lockedColors = new Set<Color>()
        for (const trashed of board.players[pid].trashCards) {
            const t = card(trashed)
            if (!isMagicCard(t, "trash", board, pid)) continue
            for (const c of t.colors) lockedColors.add(c)
        }
        if (cardData.colors.some((c) => lockedColors.has(c))) {
            return "自分のトラッシュにある同じ色のマジックがあるため、このマジックは使用できません"
        }
    }
    if (
        board.turnPlayer === pid &&
        cardData.effects.some((e) => e.kind === "magic" && e.timing === useTiming && e.ownTurnForbidden)
    ) {
        return "このマジックは自分のターンでは使用できません"
    }
    for (const e of cardData.effects) {
        if (e.kind !== "magic" || e.timing !== useTiming || !e.useCondition) continue
        const failure = magicConditionFailure(board, pid, e.useCondition)
        if (failure) return `${failure}ため、このマジックは使用できません`
    }
    const useEntries = cardData.effects.filter((e) => e.kind === "magic" && e.timing === useTiming)
    const condFailures = useEntries.map((e) => (e.kind === "magic" && e.condition ? magicConditionFailure(board, pid, e.condition) : null))
    if (condFailures.length > 0 && condFailures.every((f) => f !== null)) return `${condFailures[0]}ため、このマジックは使用できません`
    if (cardData.effects.some((e) => e.kind === "magic" && e.timing === useTiming && e.oncePerTurnByName)) {
        const onceDenial = oncePerTurnByNameDenial(board, pid, cardData.name, useTiming)
        if (onceDenial) return onceDenial
    }
    return null
}

export function effectMagicUseDenial(board: Board, pid: PlayerId, cardData: CardData, timing: "main" | "flash", paySources?: PaySource[], fromHand = false, zone?: "hand" | "tegamoto" | "tegamotoFaceDown" | "trash"): string | null {
    if (magicMustPayOriginalCost(cardData)) {
        return "このマジックは本来のコストを支払わなければ使用できません"
    }
    const minPay = magicMinPayCost(cardData)
    if (minPay > 0) {
        return `このマジックは${minPay}コスト以上支払わなければ使用できません`
    }
    const restricted = magicUseRestriction(board, pid, cardData, timing, paySources, fromHand, zone)
    if (restricted) return restricted
    const flashDenial = timing === "flash" ? flashUseDenial(board, pid) : null
    if (flashDenial) return flashDenial
    if (timing === "flash" && (hasMagicRestriction(board, pid, "noFlashAll", fromHand) || hasMagicRestriction(board, pid, "noFlashOpponent", fromHand))) {
        return "マジックカードのフラッシュ効果を使用できません"
    }
    return null
}

export function canPayMagicFreeUseSurcharge(board: Board, pid: PlayerId, cardData: CardData): boolean {
    const n = magicFreeUseSurcharge(board, pid, cardData)
    if (n === 0) return true
    const reserveOnly = hasMagicRestriction(board, pid, "reserveOnlyOpponent")
    return summonPayPlan(board, pid, n, reserveOnly, false, undefined, 0) !== null
}

export function magicFreeUseTimingOf(board: Board, owner: PlayerId, cardId: string): "main" | "flash" {
    return board.battle ? "flash" : magicEffectsOf(card(cardId), board, owner).some((e) => e.timing === "main") ? "main" : "flash"
}

export interface MagicFreeUseCandidate {
    id: string
    i: number
    zone: "hand" | "tegamoto"
}

export function magicFreeUseCandidates(
    board: Board,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "magicFreeUseFromHandOrTegamoto" }>,
): { hand: MagicFreeUseCandidate[]; tegamoto: MagicFreeUseCandidate[]; all: MagicFreeUseCandidate[] } {
    const player = board.players[owner]
    const matchesFilter = (id: string, fromHand: boolean): boolean => {
        const timing = magicFreeUseTimingOf(board, owner, id)
        const cardData = card(id)
        return (
            isMagicCard(cardData, fromHand ? "hand" : "tegamoto", board, owner) &&
            magicEffectsOf(cardData, board, owner).some((e) => e.timing === timing) &&
            effectMagicUseDenial(board, owner, cardData, timing, undefined, fromHand, fromHand ? "hand" : "tegamoto") === null &&
            canPayMagicFreeUseSurcharge(board, owner, cardData) &&
            (action.colorFilter === undefined || cardData.colors.includes(action.colorFilter)) &&
            (action.familyFilter === undefined || cardHasFamily(board, owner, cardData, action.familyFilter)) &&
            (action.typeTag === undefined || (cardData.typeTags ?? []).includes(action.typeTag)) &&
            (action.maxCost === undefined || (zoneCardCostAs(board, owner, cardData, fromHand ? "hand" : "tegamoto") ?? cardData.cost) <= action.maxCost)
        )
    }
    const hand = (player.hand ?? [])
        .map((id, i) => ({ id, i, zone: "hand" as const }))
        .filter(({ id }) => matchesFilter(id, true) && handCardBanned(board, owner, id) === null)
    const tegamoto =
        action.handOnly === true
            ? []
            : player.tegamoto
                  .map((id, i) => ({ id, i, zone: "tegamoto" as const }))
                  .filter(({ id }) => matchesFilter(id, false) && tegamotoCardsBanned(board, owner, id) === null)
    return { hand, tegamoto, all: [...hand, ...tegamoto] }
}
