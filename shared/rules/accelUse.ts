// 【アクセル】の一元読み出し（accelOf）と手札／トラッシュの【アクセル】使用制限の共有判定（BS40-063・064・BS42-XX01）。
// 画面（handUsageOptions・trashAccelOptions）とサーバー（validateUseHandAbility・accelUse）の唯一の判定元
import type { CardData, EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { hasMagicBanAll, oncePerTurnMagicLimitReached } from "../cost"
import { noteCoverage } from "../coverage"
import { matchesPick } from "./cardPick"
import { battleLockedByConstraint, hasGlobalConstraint, timedPlayerRules, trashCardEffectsDisabled, zoneSpiritEffectsDisabled } from "./constraints"
import { entryActive } from "./effectStop"
import { handIgnoresBan } from "./handImmunity"
import { currentLevel, effectSources } from "./level"
import { cardHasAccel, isChangeEntry } from "./targetFilter"

export type HandActivatedDef = Extract<EffectDef, { kind: "handActivated" }>
export type AccelZone = "hand" | "trash" | "revealed" | "opponentTrash" | "field" | "tegamoto"

// カードがこのゾーンで持っている【アクセル】（印刷分＋場からの handAccelGrant 付与分）を一元で返す。
// trash では alsoFromTrash: true のみ返す（BS42-XX01-1）。hand では印刷【アクセル】を持たないカードに限り handAccelGrant を付与する（BS42-XX01-3）
export function accelOf(board: Board, pid: PlayerId, cardId: string, zone: AccelZone): HandActivatedDef[] {
    const c = card(cardId)
    const ownDisabled = zone === "trash" ? trashCardEffectsDisabled(board, cardId, pid) : zone === "hand" && zoneSpiritEffectsDisabled(board, cardId)
    const own: HandActivatedDef[] = ownDisabled
        ? []
        : c.effects.filter(
              (e): e is HandActivatedDef =>
                  e.kind === "handActivated" && "pay" in e.cost && !isChangeEntry(e) && (zone !== "trash" || e.alsoFromTrash === true),
          )
    if (zone !== "hand" || cardHasAccel(c)) return own
    const granted: HandActivatedDef[] = []
    const seen = new Set<string>(own.map((e) => e.id))
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        const srcCard = card(source.cardId)
        for (const grant of srcCard.effects) {
            if (grant.kind !== "handAccelGrant") continue
            if (!entryActive(board, pid, source, grant, level)) continue
            if (!matchesPick(cardId, grant.pick, undefined, source.cardId, board, pid)) continue
            noteCoverage(grant, "handAccelGrant")
            for (const srcEff of srcCard.effects) {
                if (srcEff.kind !== "handActivated" || !("pay" in srcEff.cost) || isChangeEntry(srcEff)) continue
                if (seen.has(srcEff.id)) continue
                seen.add(srcEff.id)
                granted.push(srcEff)
            }
        }
    }
    return granted.length === 0 ? own : [...own, ...granted]
}

export function handAccelUseDenial(board: Board, pid: PlayerId, cardData: CardData, zone: AccelZone = "hand"): string | null {
    if (accelOf(board, pid, cardData.cardId, zone).length === 0) return null
    const fromHand = zone === "hand"
    if (battleLockedByConstraint(board, pid, "accel", cardData.cardId, fromHand, false, zone === "tegamoto" ? "tegamoto" : zone === "hand" ? "hand" : zone === "trash" ? "trash" : undefined)) {
        return fromHand
            ? "効果により、このバトルの間、手札の【アクセル】を使用できません"
            : "効果により、このバトルの間、【アクセル】を使用できません"
    }
    if (timedPlayerRules(board, pid, fromHand, cardData.cardId).some((r) => r.type === "cantUseAccelForPid")) {
        return fromHand
            ? "効果により、手札の【アクセル】を使用できません"
            : "効果により、【アクセル】を使用できません"
    }
    if (oncePerTurnMagicLimitReached(board, pid, "accel")) {
        return "このターンはすでにマジックカード/【アクセル】を使用しているため使用できません"
    }
    if (hasMagicBanAll(board, pid, "accel", fromHand)) {
        return "効果により、手札の【アクセル】を使用できません"
    }
    if (
        fromHand &&
        hasGlobalConstraint(
            board,
            "handAccelOncePerTurnAll",
            (_e, srcPid, src) => !handIgnoresBan(board, pid, true, srcPid, card(src.cardId).type, cardData.cardId),
        ) &&
        (board.accelUsedThisTurn[pid] ?? 0) >= 1
    ) {
        return "このターンはすでに手札の【アクセル】を使用しているため使用できません"
    }
    return null
}

// 【アクセル】1コスト以上支払い必須（kind:"accelNeedsCost"。BS43-018）。
// 支払うコスト（軽減・コスト変更・無償化を反映した後）が0なら使えない。
// 画面（handUsageOptions・trashAccelOptions）とサーバー（validateUseHandAbility・accelUse）の唯一の判定元
export function accelNeedsCostDenial(cardData: CardData, effectiveCost: number): string | null {
    const needs = cardData.effects.find((e) => e.kind === "accelNeedsCost")
    if (!needs || effectiveCost >= 1) return null
    noteCoverage(needs, "accelNeedsCost")
    return "1コスト以上支払わなければ【アクセル】を使用できません"
}
