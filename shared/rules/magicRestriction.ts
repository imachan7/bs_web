// マジック・【アクセル】の使用を制限する継続効果（kind: "magicRestriction"）の判定（cost.ts から移設。cost.ts が再エクスポートする）
import { isOnlyColor, cardColorsInZone } from "./level"
import type { CardData, CardInstance, PlayerId } from "../../server/src/type"
import type { EffectDef } from "../../server/src/types/effectDef"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { battlers, cardHasColor, currentLevel, effectSources, isVirtualSource, matchesFamilyFilter, spiritHasKeyword } from "../rules"
import { checkAuraCondition, countAuraCounter } from "./bp"
import { entryActive } from "./effectStop"
import { nexusInstances } from "./grandwalker"
import { handIgnoresBan } from "./handImmunity"
import { countedSpirits } from "./tenshin"

// マジック使用制約（kind: "magicRestriction"）の判定。両陣営のフィールドを走査し、
// レベル有効・restriction一致・turn条件成立の発生源があるか調べる。
// oncePerTurnAll は持ち主を問わず両陣営に効くため usingPid との一致チェックをしない。
// noReductionOpponent / colorLockOpponent は「発生源の持ち主の相手」にのみ効くため、
// 発生源の持ち主自身が使用者（usingPid === ownerPid）のときは対象外とする
// （イワトビペンタン／作戦参謀フォクシン／力奪う凱旋門）
export function hasMagicRestriction(
    board: Board,
    usingPid: PlayerId,
    restriction:
        | "oncePerTurnAll"
        | "oncePerTurnOpponent"
        | "noReductionOpponent"
        | "colorLockOpponent"
        | "trashColorLockOpponent"
        | "noFreeCastOpponent"
        | "reserveOnlyOpponent"
        | "noFlashAll"
        | "noFlashOpponent"
        | "noSpiritCoresOpponent"
        | "noReductionOpponentNexus"
        | "noReductionOpponentAll",
    fromHand = false, // 使用を禁じるものだけに渡す。支払いの制限はプレイヤーに掛かるので渡さない（handImmunity.ts）
): boolean {
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        // noFlashAll（BS06軍師ショウジョウジ）はoncePerTurnAllと同じく「お互い」に効くため、
        // usingPid===ownerPidでもスキップしない
        if (restriction !== "oncePerTurnAll" && restriction !== "noFlashAll" && usingPid === ownerPid) continue
        const sources = [...battlers(board.players[ownerPid]), ...nexusInstances(board.players[ownerPid])]
        for (const source of sources) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "magicRestriction") continue
                if (effect.restriction !== restriction) continue
                // 「お互い、ターンに1回しか〜使えない」（oncePerTurnAll）はプレイヤーに掛かる制限のため、手札耐性では防げない（Q12118）
                if (restriction !== "oncePerTurnAll" && handIgnoresBan(board, usingPid, fromHand, ownerPid, card(source.cardId).type)) continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                if (effect.condition !== undefined && !checkAuraCondition(board, ownerPid, effect.condition, source, undefined, { keyword: effect.keyword })) continue
                if (
                    effect.requireOwnFamily !== undefined &&
                    !countedSpirits(board.players[ownerPid]).some((s) =>
                        matchesFamilyFilter(board, ownerPid, s, effect.requireOwnFamily!),
                    )
                ) {
                    continue
                }
                noteCoverage(effect, "magicRestriction")
                return true
            }
        }
    }
    return false
}

export type OncePerTurnMagicUseKind = "magic" | "accel" | "magicBurst"

// 今有効な restriction:"oncePerTurnAll" を持つ発生源（個体と効果エントリ）を列挙する。
// 判定（oncePerTurnMagicLimitReached）と加算（record.ts）で同じ条件を使うための唯一の入口
export function activeOncePerTurnMagicSources(
    board: Board,
    useKind: OncePerTurnMagicUseKind,
): { source: CardInstance; effect: Extract<EffectDef, { kind: "magicRestriction"; restriction: "oncePerTurnAll" }> }[] {
    const out: { source: CardInstance; effect: Extract<EffectDef, { kind: "magicRestriction"; restriction: "oncePerTurnAll" }> }[] = []
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        const sources = [...battlers(board.players[ownerPid]), ...nexusInstances(board.players[ownerPid])]
        for (const source of sources) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "magicRestriction" || effect.restriction !== "oncePerTurnAll") continue
                if (useKind === "accel" && !effect.alsoAccel) continue
                if (useKind === "magicBurst" && !effect.countsBurst) continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                if (
                    effect.requireOwnFamily !== undefined &&
                    !countedSpirits(board.players[ownerPid]).some((s) =>
                        matchesFamilyFilter(board, ownerPid, s, effect.requireOwnFamily!),
                    )
                ) {
                    continue
                }
                out.push({ source, effect })
            }
        }
    }
    return out
}

// 「お互い、ターンに1回しかマジック（/【アクセル】）を使えない」（restriction:"oncePerTurnAll"）の判定。
// プレイヤーに掛かる制限なので手札耐性では防げない（Q12118）。
// 発生源の個体ごとに効果が有効な間に使った回数（oncePerTurnMagicCount）を見て、どれか1体でも上限なら止める（Q1911・Q2055・Q3027）
export function oncePerTurnMagicLimitReached(board: Board, usingPid: PlayerId, useKind: OncePerTurnMagicUseKind): boolean {
    for (const { source, effect } of activeOncePerTurnMagicSources(board, useKind)) {
        const rec = source.oncePerTurnMagicCount
        const used = rec !== undefined && rec.turn === board.turn ? rec[usingPid] : 0
        if (used >= 1) {
            noteCoverage(effect, "magicRestriction")
            return true
        }
    }
    return false
}

// 手札からのマジック・【アクセル】使用の全面禁止（restriction:"banAll"）。CB01 FC1-5c・CB01-046-3（Q12863）。
// 画面（handUsageOptions・accelUse）とサーバー（RuleValidator・magicUse・accelUse）の唯一の判定元
export function hasMagicBanAll(board: Board, usingPid: PlayerId, useKind: "magic" | "accel", fromHand: boolean): boolean {
    if (!fromHand) return false
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, ownerPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "magicRestriction" || effect.restriction !== "banAll") continue
                if (useKind === "accel" && !effect.alsoAccel) continue
                if (useKind === "magic" && effect.accelOnly) continue
                if (effect.lentOnly && !isVirtualSource(source)) continue
                if (effect.opponentOnly && usingPid === ownerPid) continue
                if (handIgnoresBan(board, usingPid, true, ownerPid, card(source.cardId).type)) continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                if (effect.condition !== undefined && !checkAuraCondition(board, ownerPid, effect.condition, source, undefined, { keyword: effect.keyword })) continue
                noteCoverage(effect, "magicRestriction")
                return true
            }
        }
    }
    return false
}

// コスト上限によるマジック使用制約（restriction:"costLimitAll"）の判定。
// hasMagicRestriction と分けているのは、こちらだけ「使おうとしているカードのコスト」を要るため。
// 「お互い」に効くので usingPid と発生源の持ち主の一致チェックはしない（oncePerTurnAll と同じ）。
// コストは**カード記載のコスト（軽減前）**で比べる（BS05青嵐の虚空Lv2＝コスト4以下）。
// requireOwnKeyword 指定時は、発生源の持ち主のフィールドにそのキーワードを持つスピリットがいる間だけ有効
// handUser：手札から使うプレイヤー（handImmunity.ts）
export function hasMagicCostLock(board: Board, cardData: CardData, handUser?: PlayerId, usingPid: PlayerId | undefined = handUser): boolean {
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, ownerPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "magicRestriction") continue
                if (effect.restriction !== "costLimitAll") continue
                if (effect.lentOnly && !isVirtualSource(source)) continue
                if (effect.opponentOnly && (usingPid === undefined || usingPid === ownerPid)) continue
                if (effect.fromHandOnly && handUser === undefined) continue
                if (handUser !== undefined && handIgnoresBan(board, handUser, true, ownerPid, card(source.cardId).type)) continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                if (effect.condition !== undefined && !checkAuraCondition(board, ownerPid, effect.condition, source, undefined, { keyword: effect.keyword })) continue
                if (effect.maxCost === undefined) continue
                const maxCost = typeof effect.maxCost === "number" ? effect.maxCost : countAuraCounter(board, ownerPid, effect.maxCost, source, card(source.cardId).type)
                if (cardData.cost > maxCost) continue
                if (
                    effect.requireOwnKeyword !== undefined &&
                    !countedSpirits(board.players[ownerPid]).some((s) =>
                        spiritHasKeyword(board, ownerPid, s, effect.requireOwnKeyword!),
                    )
                ) {
                    continue
                }
                noteCoverage(effect, "magicRestriction")
                return true
            }
        }
    }
    return false
}

// 色によるマジック使用制約（restriction:"colorBanAll"）の判定。お互いに効くので
// 使用者と発生源の持ち主の一致チェックはしない（opponentOnly指定時は相手のみ。costLimitAll と同じ）。
// colors 指定時はそのいずれかの色を含むマジック、notOnlyColor 指定時はその色1色だけのマジックのほかを使用できない
// （BS19-066「お互い、緑/白/黄のマジックカードを使用できない」／BS35-065「相手は、手札にある青以外のマジックカードを使用できない」）
export function hasMagicColorBan(board: Board, cardData: CardData, handUser?: PlayerId, usingPid: PlayerId | undefined = handUser): boolean {
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, ownerPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "magicRestriction") continue
                if (effect.restriction !== "colorBanAll") continue
                if (effect.lentOnly && !isVirtualSource(source)) continue
                if (effect.opponentOnly && (usingPid === undefined || usingPid === ownerPid)) continue
                if (effect.fromHandOnly && handUser === undefined) continue
                if (handUser !== undefined && handIgnoresBan(board, handUser, true, ownerPid, card(source.cardId).type)) continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                if (effect.condition !== undefined && !checkAuraCondition(board, ownerPid, effect.condition, source, undefined, { keyword: effect.keyword })) continue
                if (effect.notOnlyColor !== undefined) {
                    if (isOnlyColor(cardColorsInZone(cardData), effect.notOnlyColor)) continue
                } else if (effect.colors !== undefined) {
                    if (!effect.colors.some((c) => cardHasColor(cardData, c))) continue
                } else {
                    continue
                }
                noteCoverage(effect, "magicRestriction")
                return true
            }
        }
    }
    return false
}
