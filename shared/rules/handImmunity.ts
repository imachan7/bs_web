// 「自分の手札は相手の効果を受けない」（globalConstraint:"handImmuneForPid"）。破棄のほか、相手の効果による使用禁止も手札のカードには効かない
// （Q4942・Q17875・Q20062・Q22264。フラッシュの禁止とターン1回の制限は 2026-12-04 ユーザー確認）。
// 召喚の追加コストなどプレイヤーに掛かる効果は防がない（Q4339・Q22539）
import { noteCoverage } from "../coverage"
import type { CardType, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { currentLevel, effectSources } from "./level"
import { entryActive } from "./effectStop"
import { cardSelfImmuneInZone } from "./cardSelfImmunity"
import { matchesPick } from "./cardPick"

export function handImmunitySuppressed(board: Board, targetPid: PlayerId): boolean {
    const opp: PlayerId = targetPid === "p1" ? "p2" : "p1"
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "suppressOpponentHandImmunity") continue
            if (!entryActive(board, opp, source, effect, level)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

export function handImmuneFor(board: Board, targetPid: PlayerId, sourceType: CardType | undefined): boolean {
    if (handImmunitySuppressed(board, targetPid)) return false
    for (const source of effectSources(board, targetPid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "handImmuneForPid") continue
            if (!entryActive(board, targetPid, source, effect, level)) continue
            // ネクサスの効果は既定では防がない＝意図的（BS12-067）。includeNexus指定時のみ防ぐ（BS14-082五角形の砦）
            if (sourceType === "nexus" && !effect.constraint.includeNexus) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// F46-21（BS46-090 Lv2）：場の globalConstraint:"handCardImmuneForPid" により、手札の条件に合うカードだけが相手の効果を受けないか
export function handCardGrantedImmune(board: Board, targetPid: PlayerId, cardId: string, sourceType?: CardType): boolean {
    if (handImmunitySuppressed(board, targetPid)) return false
    for (const source of effectSources(board, targetPid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "handCardImmuneForPid") continue
            if (!entryActive(board, targetPid, source, effect, level)) continue
            if (sourceType === "nexus" && !effect.constraint.includeNexus) continue
            if (!matchesPick(cardId, effect.constraint.pick, undefined, source.cardId, board, targetPid, "hand")) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// 手札にある特定カード1枚自身が相手の効果を受けないか（S7。旧 handSelfImmune。BS40-X04 等。Q6423・Q6448〜Q6452）。
// F46-21 の絞り込みつき手札耐性（BS46-090 Lv2）もここで合わせて見る（手札の1枚ごとの全入口に一本化）
export function handCardSelfImmune(board: Board, targetPid: PlayerId, cardId: string, sourceType?: CardType): boolean {
    const opp: PlayerId = targetPid === "p1" ? "p2" : "p1"
    return cardSelfImmuneInZone(board, targetPid, cardId, "hand", opp) || handCardGrantedImmune(board, targetPid, cardId, sourceType)
}

// 手札にある特定カード1枚が相手（sourceType）の効果を受けないか（手札全体耐性とカード自身耐性・絞り込み耐性の両方）
export function handCardImmuneFor(board: Board, targetPid: PlayerId, cardId: string, sourceType: CardType | undefined): boolean {
    return handImmuneFor(board, targetPid, sourceType) || handCardSelfImmune(board, targetPid, cardId, sourceType)
}

// bannerPid の効果による使用禁止を、pid が手札から使うカードは受けないか。fromHand が false（手元・トラッシュなど）なら受ける。
// cardId が渡されたときはカード自身の手札耐性（F14。Q6448）と絞り込み手札耐性（F46-21）も見る
export function handIgnoresBan(board: Board, pid: PlayerId, fromHand: boolean, bannerPid: PlayerId, sourceType: CardType | undefined, cardId?: string): boolean {
    if (!fromHand || bannerPid === pid) return false
    if (handImmuneFor(board, pid, sourceType)) return true
    return cardId !== undefined && handCardSelfImmune(board, pid, cardId, sourceType)
}

// F31-12：pid の相手の globalConstraint "opponentCantUseHandCards" が有効か。
// 区間（phase／turn）と条件（condition）は発生源の持ち主基準で読み、手札耐性は
// battleLockWhileBattling lock:"handCards" と同じ handIgnoresBan で見る（別の範囲を作らない）
export function opponentCantUseHandCardsActive(board: Board, pid: PlayerId, cardId: string): boolean {
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "opponentCantUseHandCards") continue
            if (!entryActive(board, opp, source, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === opp)) continue
            if (handIgnoresBan(board, pid, true, opp, card(source.cardId).type, cardId)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

