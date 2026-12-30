// 召喚中の相手スピリット効果封じ（suppressOpponentSpiritsDuringSummon）。
// 1. カード自身型（levels:null。BS36-041 ジャックオーランタン・Q5913）：
//    召喚宣言から召喚完了（召喚時効果の解決を含む）までの間、相手のスピリットすべては効果すべてを失う。
//    召喚自体の禁止（beforeDeclaration）は止めない。
// 2. 場の発生源型（levels:number[]。CB05-056 D-3 Q23758〜Q23760・BSC33-CP02 プロデューサーリリ Q23684〜Q23687）：
//    効果の宣言時（beforeDeclaration）から召喚完了（duringSummon）まで、相手のスピリットすべての効果を発揮させない。
//    召喚完了後（afterSummon：召喚時効果封じ等）や、すでに解決済みの期間つき制限（Q23686）は止めない
import { noteCoverage } from "../coverage"
import type { CardData, CardInstance, Keyword, PlayerId } from "../../server/src/type"
import type { Board, EffectSourceContext } from "../board"
import { card } from "../cardDb"
import { entryActive } from "./effectStop"
import { cardHasFamily } from "./keywordState"
import { battlers, currentLevel, effectSources, hostsOf, instFamilies } from "./level"

export type SummonSuppressionStage = "beforeDeclaration" | "duringSummon" | "afterSummon"

export type SummonSuppressionContext = {
    summonedBy?: string
    // 自分の系統Xスピリットの効果による無償スピリット召喚（BSC33-CP02-e3【神域】Q23684〜Q23687）
    freeSpiritByOwnSpirit?: EffectSummonSource
    // 自分の系統Xスピリットの効果によるスピリット召喚全般（コストを支払う効果召喚を含む。B35-6・BSC35-036 Q23689〜Q23691）
    effectSummonByOwnSpirit?: EffectSummonSource
}

type EffectSummonSource = {
    sourceCardId?: string
    sourceInstanceId?: string
    sourceFamilies?: readonly string[]
}

export function suppressionContextFromEffect(
    summonerPid: PlayerId,
    paid: boolean,
    cardData: CardData,
    summonedBy?: string,
    effectSource?: EffectSourceContext,
): SummonSuppressionContext | undefined {
    // 効果召喚の発生源が自分のスピリットか（paid の有無で free／全般を分ける。通常の召喚は
    // 呼び出し側が effectSource を渡さない／cause:"normal" でここへ来ないので含めない）
    const isOwnSpiritEffectSummon =
        cardData.type === "spirit" &&
        effectSource !== undefined &&
        effectSource.pid === summonerPid &&
        effectSource.type === "spirit"
    if (summonedBy === undefined && !isOwnSpiritEffectSummon) return undefined
    const sourceInfo = isOwnSpiritEffectSummon
        ? {
              ...(effectSource.cardId !== undefined ? { sourceCardId: effectSource.cardId } : {}),
              ...(effectSource.instanceId !== undefined ? { sourceInstanceId: effectSource.instanceId } : {}),
              ...(effectSource.families !== undefined ? { sourceFamilies: effectSource.families } : {}),
          }
        : undefined
    return {
        ...(summonedBy !== undefined ? { summonedBy } : {}),
        ...(sourceInfo !== undefined && !paid ? { freeSpiritByOwnSpirit: sourceInfo } : {}),
        ...(sourceInfo !== undefined ? { effectSummonByOwnSpirit: sourceInfo } : {}),
    }
}

export function suppressesOpponentSpiritsDuringSummon(cardData: CardData): boolean {
    const effect = cardData.effects.find((e) => e.kind === "suppressOpponentSpiritsDuringSummon" && e.levels === null)
    if (!effect) return false
    noteCoverage(effect, "suppressOpponentSpiritsDuringSummon")
    return true
}

function sourceHasFamilyForSuppression(
    board: Board,
    summonerPid: PlayerId,
    info: EffectSummonSource,
    family: string,
): boolean {
    if (info.sourceInstanceId !== undefined) {
        const inst = battlers(board.players[summonerPid]).find((s) => s.instanceId === info.sourceInstanceId)
        if (inst) return instFamilies(inst).includes(family)
    }
    if (info.sourceFamilies !== undefined && info.sourceFamilies.includes(family)) return true
    if (info.sourceCardId !== undefined) return cardHasFamily(board, summonerPid, card(info.sourceCardId), family)
    return false
}

// 場の発生源型（D-3・プロデューサーリリ）がこの召喚に対して相手スピリットの効果を止めているか
export function fieldSuppressesOpponentSpirits(
    board: Board,
    summonerPid: PlayerId,
    cardData: CardData,
    ctx: SummonSuppressionContext | undefined,
    stage: SummonSuppressionStage = "duringSummon",
): boolean {
    if (stage === "afterSummon" || ctx === undefined) return false
    for (const inst of effectSources(board, summonerPid)) {
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "suppressOpponentSpiritsDuringSummon" || effect.levels === null) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (summonerPid === board.turnPlayer)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (!entryActive(board, summonerPid, inst, effect, level)) continue
            const matched =
                "byKeywords" in effect.scope
                    ? ctx.summonedBy !== undefined && effect.scope.byKeywords.includes(ctx.summonedBy as Keyword)
                    : "byOwnSpiritFamilyFree" in effect.scope
                      ? cardData.type === "spirit" &&
                        ctx.freeSpiritByOwnSpirit !== undefined &&
                        sourceHasFamilyForSuppression(board, summonerPid, ctx.freeSpiritByOwnSpirit, effect.scope.byOwnSpiritFamilyFree)
                      : cardData.type === "spirit" &&
                        ctx.effectSummonByOwnSpirit !== undefined &&
                        sourceHasFamilyForSuppression(board, summonerPid, ctx.effectSummonByOwnSpirit, effect.scope.byOwnSpiritFamilyEffectSummon)
            if (!matched) continue
            noteCoverage(effect, "suppressOpponentSpiritsDuringSummon")
            return true
        }
    }
    return false
}

// 場の発生源が、このキーワード効果の解決中に相手の手札使用を禁じているか（CB05-056-e2 Q23760）
export function hasFieldHandBanForKeyword(board: Board, summonerPid: PlayerId, keyword: Keyword): boolean {
    for (const inst of effectSources(board, summonerPid)) {
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "suppressOpponentSpiritsDuringSummon" || effect.levels === null) continue
            if (effect.banOpponentHandUntilEffectEnd !== true) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (summonerPid === board.turnPlayer)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (!entryActive(board, summonerPid, inst, effect, level)) continue
            if (!("byKeywords" in effect.scope) || !effect.scope.byKeywords.includes(keyword)) continue
            noteCoverage(effect, "suppressOpponentSpiritsDuringSummon")
            return true
        }
    }
    return false
}

// summonerPid が cardData を召喚する手続き中、sourceOwnerPid の source が効果を失う相手スピリットか
export function isOpponentSpiritSuppressedDuringSummon(
    board: Board,
    summonerPid: PlayerId,
    cardData: CardData,
    sourceOwnerPid: PlayerId,
    source: CardInstance,
    ctx: SummonSuppressionContext | undefined,
    stage: SummonSuppressionStage = "duringSummon",
): boolean {
    if (sourceOwnerPid === summonerPid) return false
    const byCard = stage !== "beforeDeclaration" && suppressesOpponentSpiritsDuringSummon(cardData)
    const byField = fieldSuppressesOpponentSpirits(board, summonerPid, cardData, ctx, stage)
    if (!byCard && !byField) return false
    const oppField = board.players[sourceOwnerPid].field
    if (oppField.spirits.includes(source)) return true
    if (oppField.combinedBraves.includes(source)) {
        const hosts = hostsOf(board.players[sourceOwnerPid], source)
        return hosts.length > 0 && hosts.every((h) => oppField.spirits.includes(h))
    }
    return false
}
