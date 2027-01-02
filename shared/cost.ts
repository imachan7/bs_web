// サーバー／クライアント共有のコスト計算層。
import { countAllFieldCards } from "./rules/allFieldCards"
import { boardCountOf } from "./rules/count"
import { matchingGrandwalkers, nexusInstances, referencedNexuses } from "./rules/grandwalker"
import { handIgnoresBan } from "./rules/handImmunity"
import { cardSelfImmuneInZone } from "./rules/cardSelfImmunity"
import { isOnlyColor, cardColorsInZone, hostOnlyColorIgnoringBraves, hostsOf, instKind, instColors, selfHostOf } from "./rules/level"
import { isAttacking } from "./rules/battleSides"
import { noteCoverage } from "./coverage"
import { unknownCondition } from "./unknownCondition"
// 軽減シンボル・コスト修正・マジック使用制約・無償化の判定を一本化する。
// クライアントは「軽減後のコスト表示」と「使用可能ハイライト」にこれを使うため、
// サーバーと実装がズレると『使えるのに使えないように見える』表示バグになる（旧 renderer のミラーで実在した）。
import type { CardData, CardInstance, CardType, Color, EffectCounter, Keyword, PaySource, PlayerId, SoulCoreLocation, SymbolMark } from "../server/src/type"
import type { EffectDef } from "../server/src/types/effectDef"
import { deckCountOf, type Board } from "./board"
import { card } from "./cardDb"
import { entryActive } from "./rules/effectStop"
import { hostsForWhileCombined } from "./rules/imajin"
import { flashSummonCostAs, flashSummonFixedCost, flashSummonKeyword, flashSummonOwnCost, flashSummonTrashExcludeCostDelta, hasShinsokuNamedEffect, isFlashFreeSummon } from "./rules/flashSummon"
import { checkAuraCondition } from "./rules/bp"
import { matchesTarget } from "./rules/targetFilter"
import { countTegamotoCards, hasTriggeredEffect } from "./rules/cardPick"
import { resolveSelfCostAs } from "./rules/selfCostAs"
import { selfHasSoulCore, soulCoreInZone } from "./rules/soulCore"
import { isOpponentSpiritSuppressedDuringSummon, type SummonSuppressionContext } from "./rules/summonSuppression"
import { countedSpirits, instanceSymbolCount, cardHasFamily, cardIsType, isMagicCard, magicFixedActivationFee, magicMinPayCost, magicMustPayOriginalCost, noReductionGrantFrom, trashFrozen, zoneSpiritEffectsDisabled, deckMillBlockedByRule, hasGlobalConstraint, cardHasTeam, cardMatchesSummonPick, canDiscardHand, timedPlayerRules, timedPlayerRulesWithOwner, cardHasColor, onlyColors, countSymbols, countNexusesWeighted, instanceSymbolUnits, flexibleSymbolUnits, symbolUnitsForInstance, countTrashSymbols, currentLevel, effectSources, hasKeyword, instHasColor, instBaseCost, isVirtualSource, matchesCostFilter, matchesFamilyFilter, noReductionBySummonCost, handReductionVoidFor, opponentFieldColorCount, grantedSpiritSoulColors, instMatchesCostFilter, isVanillaCard, battlers, cardNameContains, cardNameIs, accelOf, type AccelZone } from "./rules"
import { countOwnFieldMagicsByPick, countTrashColorSymbols, isSymbolFixed, ownFieldSymbolUnits, ownSymbolFieldInstances, ownTrashOnlySymbolColor } from "./rules/symbols"
import { hasHandAbilityFullReduction, selfHandAbilityCostDelta, selfHandAbilityCostReplace, type HandAbilityKeyword } from "./rules/handAbilityCost"
import { hasMagicRestriction } from "./rules/magicRestriction"
export { hasMagicRestriction, activeOncePerTurnMagicSources, oncePerTurnMagicLimitReached, hasMagicBanAll, hasMagicCostLock, hasMagicColorBan } from "./rules/magicRestriction"
export type { OncePerTurnMagicUseKind } from "./rules/magicRestriction"

// コスト修正（kind: "costMod"）の合計を求める。両プレイヤーのフィールド（スピリット＋ネクサス）を
// 走査し、レベル有効な costMod のうち条件（colorFilter・cardType・side・phaseTurn。すべて省略時は
// 常に一致）に合うものの amount を合計する。usingPid は実際にそのカードを使おうとしているプレイヤー
// （side:"opponent" の判定・validateSummon等の呼び出し元から渡る）
// （ルビーの太陽：「すべての白のカードは使用時+1コスト」＝発生源・対象カードの持ち主を問わず両陣営に効く。
//   螺旋の塔：「自分のアタックステップ中、相手のマジックは+1コスト」＝side:"opponent"＋phaseTurn）
// beforeReduction：省略時は「軽減の後に足す」ものだけ合計する。true 指定時は「軽減の前に足す」ものだけ合計する
// （effectiveCost が①置換→②beforeReduction加算→③軽減→④通常加算 の順で呼び分ける。BS15共通器：虚神）
export { accelEffectiveColors, magicEffectiveColors } from "./rules/useColors"
export function costModTotal(
    board: Board,
    usingPid: PlayerId,
    cardData: CardData,
    beforeReduction = false,
    zone: "hand" | "tegamoto" | "deck" | "trash" | "other" = "hand",
    isMagicUse = cardData.type === "magic",
    effectSummon = false,
    suppCtx: SummonSuppressionContext | undefined = undefined,
): number {
    return costModSum(board, usingPid, cardData, beforeReduction, false, zone, isMagicUse, effectSummon, suppCtx)
}

// asSurcharge の costMod（余分のコスト）だけの合計。summonSurcharge 経由で、無償召喚でも払う余分として扱う（COST_MODEL §11）
// 出どころはこの経路では分からないため手札として扱う（fromHandOnly と asSurcharge の併用カードは無い）
function costModSurcharge(board: Board, usingPid: PlayerId, cardData: CardData, isMagicUse: boolean, effectSummon: boolean, suppCtx: SummonSuppressionContext | undefined): number {
    return costModSum(board, usingPid, cardData, false, true, "hand", isMagicUse, effectSummon, suppCtx)
}

// 【アクセル】使用時の costMod 合計（alsoAccel:true。surchargeOnly:true は余分コスト＝BS48-094・Q25631、false は通常加算＝SD53-010/015・Q21672/Q26649）
function accelSurcharge(board: Board, usingPid: PlayerId, cardData: CardData, zone: AccelZone, beforeReduction = false, surchargeOnly = true): number {
    const costZone = zone === "hand" || zone === "tegamoto" || zone === "trash" ? zone : "other"
    return costModSum(board, usingPid, cardData, beforeReduction, surchargeOnly, costZone, false, false, undefined, true)
}

function countCostModCounter(board: Board, pid: PlayerId, counter: EffectCounter): number {
    if (counter === "opponentFieldColors") return opponentFieldColorCount(board, pid)
    if (typeof counter === "object") {
        if ("ownFamily" in counter) {
            return countedSpirits(board.players[pid]).filter((s) => matchesFamilyFilter(board, pid, s, counter.ownFamily)).length
        }
        if ("ownNameIncludes" in counter) {
            return countedSpirits(board.players[pid]).filter((s) => cardNameContains(s, counter.ownNameIncludes)).length
        }
        if ("ownTegamotoCards" in counter) {
            return countTegamotoCards(board, pid, counter.ownTegamotoCards)
        }
        if ("div" in counter) {
            const [inner, divisor] = counter.div
            return divisor > 0 ? Math.floor(countCostModCounter(board, pid, inner) / divisor) : 0
        }
    }
    return 0
}

function costModSum(
    board: Board,
    usingPid: PlayerId,
    cardData: CardData,
    beforeReduction: boolean,
    surchargeOnly: boolean,
    zone: "hand" | "tegamoto" | "deck" | "trash" | "other",
    isMagicUse: boolean,
    effectSummon: boolean,
    suppCtx: SummonSuppressionContext | undefined,
    isAccelUse = false,
): number {
    // 「召喚するとき」「マジックの効果を使用するとき」は、いまどちらとして使うかで見る。
    // 余分でない「マジックカードすべてのコスト」は、マジックとしても扱うスピリットカードなら召喚でも掛かる（Q5431）
    const useType: CardType = isMagicUse ? "magic" : cardData.type
    const matchesType = (types: readonly CardType[]): boolean =>
        types.includes(useType) || (!surchargeOnly && types.includes("magic") && isMagicCard(cardData, "hand", board, usingPid))
    const uniqueSeen = new Set<string>()
    const evalAdditive = (pid: PlayerId, effect: Extract<EffectDef, { kind: "costMod"; mode?: undefined }>, source: CardInstance | null): number => {
        if ((effect.asSurcharge === true) !== surchargeOnly) return 0
        if (isAccelUse && effect.alsoAccel !== true) return 0
        if (effect.fromHandOnly === true && zone !== "hand") return 0
        if (effect.zones !== undefined && (zone === "other" || !effect.zones.includes(zone))) return 0
        if (effect.colorFilter !== undefined) {
            const colors = Array.isArray(effect.colorFilter) ? effect.colorFilter : [effect.colorFilter]
            if (!colors.some((c) => cardHasColor(cardData, c, zone === "hand" ? "hand" : "other"))) return 0
        }
        if (effect.notOnlyColor !== undefined && isOnlyColor(cardColorsInZone(cardData, zone === "hand" ? "hand" : "other"), effect.notOnlyColor)) return 0
        if (effect.familyFilter !== undefined) {
            if (!cardHasFamily(board, usingPid, cardData, effect.familyFilter)) return 0
        }
        if (effect.effectSummonOnly === true && !effectSummon) return 0
        if (effect.hasTrigger !== undefined && !hasTriggeredEffect(cardData, effect.hasTrigger)) return 0
        if (!isAccelUse && effect.cardType !== undefined && !matchesType([effect.cardType])) return 0
        if (!isAccelUse && effect.cardTypes !== undefined && !matchesType(effect.cardTypes)) return 0
        if (effect.magicAsSpiritOnly === true && !(cardData.type === "spirit" && cardData.effects.some((e) => e.kind === "magicAs"))) return 0
        if (effect.costIn !== undefined && !effect.costIn.includes(cardData.cost)) return 0
        if (effect.minOriginalCost !== undefined && cardData.cost < effect.minOriginalCost) return 0
        // side:"opponent"：発生源の持ち主（pid）から見て相手（usingPid !== pid）のカードのみ
        if (effect.side === "opponent" && usingPid === pid) return 0
        if (effect.side === "own" && usingPid !== pid) return 0
        if (effect.cardName !== undefined && !zoneCardNameIs(board, cardData, effect.cardName)) return 0
        if (effect.keywordFilter !== undefined && !hasKeyword(cardData.cardId, effect.keywordFilter)) return 0
        if (effect.phaseTurn) {
            if (board.phase !== effect.phaseTurn.phase) return 0
            if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) return 0
            if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) return 0
        }
        // turn（ステップ不問。BS15-068要塞都市ナウマンシティーLv2：見出しが『相手のターン』のみ）
        if (effect.turn === "own" && pid !== board.turnPlayer) return 0
        if (effect.turn === "opponent" && pid === board.turnPlayer) return 0
        // whileAttacking（F51-9・BS51-022・BS49-080）：発生源（合体中のブレイヴはホスト）がアタックしている間だけ有効
        if (
            effect.whileAttacking === true &&
            (source === null ||
                (!isAttacking(board, source.instanceId) &&
                    !(card(source.cardId).type === "brave" && hostsOf(board.players[pid], source).some((h) => isAttacking(board, h.instanceId)))))
        ) return 0
        // Q8054：相手の手札が効果を受けない間は、手札のカードへのコスト加算を受けない（手元のカードは受ける。asSurcharge はプレイヤー対象なので除く）
        if (!surchargeOnly && zone === "hand" && pid !== usingPid && handIgnoresBan(board, usingPid, true, pid, source !== null ? card(source.cardId).type : undefined, cardData.cardId)) return 0
        if (effect.condition && !costModAddConditionMet(board, pid, effect.condition, source)) return 0
        // beforeReduction が今回集計したい枝と一致するものだけを合計する（省略時=false は従来どおり後で足す枝）
        if ((effect.beforeReduction === true) !== beforeReduction) return 0
        if (effect.uniqueByName === true && source !== null) {
            const key = `${pid}|${card(source.cardId).name}|${effect.id}`
            if (uniqueSeen.has(key)) return 0
            uniqueSeen.add(key)
        }
        const amt =
            effect.amountCounter === undefined
                ? effect.amount
                : effect.amount * countCostModCounter(board, pid, effect.amountCounter)
        noteCoverage(effect, "costMod")
        return amt
    }
    let total = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            if (!isMagicUse && isOpponentSpiritSuppressedDuringSummon(board, usingPid, cardData, pid, source, suppCtx)) continue
            const sourceLevel = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "costMod") continue
                // mode:"set"／mode:"replace"（コスト置換）は専用側、scope:"self" は手札の自身側が別途処理する
                if (effect.mode === "set" || effect.mode === "replace" || effect.scope === "self") continue
                if (effect.lentOnly && !isVirtualSource(source)) continue
                if (!entryActive(board, pid, source, effect, sourceLevel)) continue
                total += evalAdditive(pid, effect, source)
            }
        }
    }
    if (zone === "hand") {
        for (const effect of cardData.effects) {
            if (effect.kind !== "costMod" || effect.mode === "set" || effect.mode === "replace" || effect.scope !== "self") continue
            total += evalAdditive(usingPid, effect, null)
        }
    }
    return total
}
// 軽減シンボル付与（kind: "reductionGrant"）で追加される軽減シンボルを求める。
// pid 自身のフィールド（スピリット＋ネクサス）発生源のうち、レベル有効・カード種別/色一致・
// 条件成立（ownColorTotalAtLeast：自分のスピリット+ネクサス合計）のものを集める
// （ペンタン：黄のマジック軽減、天使バーチュ：手札の黄スピリット軽減）
// 軽減シンボル1つは、その色か also の色の場のシンボル1つで1回だけ満たされ、場のシンボルも1回しか使えない（Q22532・Q22533）。
// 軽減が最大になる割り当てを増加路で求める。供給は「そのシンボルが満たせる色の集合」の列（「◯色としても扱う」を持つ個体のシンボルは複数色の集合で、軽減シンボル1つにしか使えない）
function maxReductionMatch(demands: SymbolMark[], alsoFor: (demand: SymbolMark) => SymbolMark[], units: SymbolMark[][]): number {
    const owner: number[] = new Array(units.length).fill(-1) // 供給 → それを使っている要求の添字
    const place = (d: number, seen: Set<number>): boolean => {
        for (let u = 0; u < units.length; u++) {
            if (seen.has(u) || !(units[u]!.includes(demands[d]!) || units[u]!.some((c) => alsoFor(demands[d]!).includes(c)))) continue
            seen.add(u)
            if (owner[u] === -1 || place(owner[u]!, seen)) {
                owner[u] = d
                return true
            }
        }
        return false
    }
    let n = 0
    for (let d = 0; d < demands.length; d++) if (place(d, new Set())) n++
    return n
}

// reductionAlsoColor：手札のこのカードの軽減シンボルを「としても」数える色（置き換えではなく追加）
type AlsoEntry = { color: Color | "ultimate"; cap?: number; fromSymbol?: Color }
function reductionAlsoColors(board: Board, pid: PlayerId, cardData: CardData): AlsoEntry[] {
    const out: AlsoEntry[] = []
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "reductionAlsoColor" || effect.scope === "self" || !entryActive(board, pid, source, effect, level)) continue
            if (effect.cardColor !== undefined && !cardHasColor(cardData, effect.cardColor, "hand")) continue
            if (effect.cardTypes !== undefined && !effect.cardTypes.some((t) => cardIsType(board, pid, cardData, t))) continue
            if (effect.familyFilter !== undefined && !cardHasFamily(board, pid, cardData, effect.familyFilter)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn === "own" && pid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && pid === board.turnPlayer) continue
            noteCoverage(effect, "reductionAlsoColor")
            if (effect.color === undefined) continue
            // limitPerSource（BS25-064「[赤]1つを[極]としても扱う」）：発生源ごとに1つだけ。複数の発生源は加算（Q22588）
            if (effect.limitPerSource === 1) {
                const prev = out.find((e) => e.color === effect.color && e.cap !== undefined && e.fromSymbol === effect.fromSymbol)
                if (prev) prev.cap! += 1
                else out.push({ color: effect.color, cap: 1, ...(effect.fromSymbol !== undefined ? { fromSymbol: effect.fromSymbol } : {}) })
            } else {
                out.push({ color: effect.color })
            }
        }
    }
    // scope:"self"：召喚するカード自身のエントリ。場の発生源ではないので、レベルは見ない（手札のカードにレベルは無い）
    for (const effect of cardData.effects) {
        if (effect.kind !== "reductionAlsoColor" || effect.scope !== "self") continue
        if (effect.on !== undefined && !effect.on.includes("summon")) continue
        noteCoverage(effect, "reductionAlsoColor")
        for (const c of effect.colors ?? []) out.push({ color: c })
    }
    return out
}

export function reductionGrantSymbols(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    // コスト計算対象のカードが手札にあるか（false＝トラッシュの【不死】・デッキ・バースト等から出す）。
    // zone 指定のある付与は、対象カードのゾーンと一致するときだけ効く（#777）
    fromHand = true,
): { extra: Color[] } {
    const extra: Color[] = []
    // effectSources：このターンだけの仮想発生源（マジックが lendSelfThisTurn で貸した継続効果）も含める
    // （BS07リボーンフレイム。従来は field だけを見ており、貸与された reductionGrant が無言で効かなかった）
    const sources = effectSources(board, pid)
    for (const source of sources) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "reductionGrant") continue
            // 器BJ：selfOnly（手札にあるこのカード自身への付与）はカード自身が場に無くても発揮するため、
            // effectSources（場の発生源）経由ではなく下のcardData.effects直読みループで扱う。ここでは対象外にする
            if (effect.selfOnly) continue
            // zone 指定：付与対象のゾーンとコスト計算時のゾーンが一致しないときは付与しない（#777）
            if (effect.zone === "trash" && fromHand) continue
            if (effect.zone === "hand" && !fromHand) continue
            // lentOnly：仮想発生源からのみ有効（実在スピリットが同じエントリを持っても恒久化させない）
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!entryActive(board, pid, source, effect, sourceLevel)) continue
            if (noReductionGrantFrom(board, card(source.cardId).type)) continue
            if (effect.cardType !== undefined && !cardIsType(board, pid, cardData, effect.cardType)) continue
            if (effect.cardColor !== undefined && !cardHasColor(cardData, effect.cardColor, fromHand ? "hand" : "other")) continue
            if (effect.keywordFilter !== undefined && !hasKeyword(cardData.cardId, effect.keywordFilter)) continue
            // vanillaFilter（BS10-080炎の結晶石：効果の記述を持たないスピリットカードのみ）
            if (effect.vanillaFilter === true && !isVanillaCard(cardData)) continue
            // phase指定時はこのステップ中のみ有効（ターンプレイヤー不問＝『お互いの〜ステップ』。BS06賢獣アイベリックス）
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            // turn指定時は発生源の持ち主基準でこのturn条件のときのみ有効（『自分の〜ステップ』。BS14-074千識の渓谷）
            if (effect.turn === "own" && pid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && pid === board.turnPlayer) continue
            // familyFilter は対象が手札のカードのため、カード静的な family のみで判定する（配列＝OR）
            if (effect.familyFilter !== undefined) {
                if (!cardHasFamily(board, pid, cardData, effect.familyFilter)) continue
            }
            if (effect.condition && !reductionGrantConditionMet(board, pid, effect.condition)) continue
            // 器BJ：symbolCountFromFamily＝固定1組ではなく、持ち主のフィールドの指定系統スピリット数ぶん繰り返す
            const repeated: Color[] = effect.symbolCountFromFamily
                ? new Array(
                      countedSpirits(board.players[pid]).filter((s) =>
                          matchesFamilyFilter(board, pid, s, effect.symbolCountFromFamily!),
                      ).length,
                  ).fill(effect.symbols[0]!)
                : effect.symbols
            noteCoverage(effect, "reductionGrant")
            extra.push(...repeated)
        }
    }
    // 器BJ：selfOnly＝手札にあるこのカード自身の効果として直接見る（effectSourcesを経由しない。
    // カードがまだ場に無くても発揮する。BS13-039神獣バーロン：「手札にあるこのスピリットカードに
    // 軽減シンボル[黄]を与える」）
    for (const effect of cardData.effects) {
        if (effect.kind !== "reductionGrant" || !effect.selfOnly) continue
        if (zoneSpiritEffectsDisabled(board, cardData.cardId)) continue
        if (noReductionGrantFrom(board, cardData.type)) continue
        // BS25-078-1：selfOnly の付与にも condition を効かせる（通常形と同じ1関数。#1523 PR3 C-5）
        if (effect.condition && !reductionGrantConditionMet(board, pid, effect.condition)) continue
        const repeated: Color[] = effect.symbolCountFromFamily
            ? new Array(
                  countedSpirits(board.players[pid]).filter((s) =>
                      matchesFamilyFilter(board, pid, s, effect.symbolCountFromFamily!),
                  ).length,
              ).fill(effect.symbols[0]!)
            : effect.symbols
        noteCoverage(effect, "reductionGrant")
        extra.push(...repeated)
    }
    return { extra }
}
// BS42-095 トランプオブパイレーツ：このターン、手札のネクサスをリザーブのコア1個をトラッシュに置くことでコストを支払わずに配置できるか
export function canPayNexusCostByReserveOneCore(board: Board, pid: PlayerId): boolean {
    return timedPlayerRules(board, pid).some((r) => r.type === "nexusDeployByReserveOneCoreForPid")
}

// 栄光の表彰台Lv1（kind:"nexusCostMillPay"）：ネクサスの配置コストを
// 「コスト1につきデッキを上から1枚破棄」で支払える発生源が場にあるか。
// **デッキの残り枚数による上限は呼び出し側でかける**（Board にデッキ枚数が無いため。
// サーバーは player.deck.length、クライアントは view の deckCount を使う）
export function canPayNexusCostByMill(board: Board, pid: PlayerId): boolean {
    if (deckMillBlockedByRule(board, pid, false, { type: "nexus", ownerPid: pid })) return false
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "nexusCostMillPay") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            noteCoverage(effect, "nexusCostMillPay")
            if (effect.phaseTurn) {
                if (board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            return true
        }
    }
    return false
}

// BS08ビクティム（kind:"summonCostHandDiscardPay"）：スピリットの召喚コストを
// 「コスト1につき手札1枚を破棄」で支払える発生源（＝このターン自分を貸したマジック）があるか。
// **手札の残り枚数による上限は呼び出し側でかける**（canPayNexusCostByMill と同じ理由。
// サーバーは player.hand.length、クライアントは view の handCount を使う。
// どちらも「召喚するカード自身」は破棄に使えないので1枚引くこと）
export function canPaySummonCostByHandDiscard(board: Board, pid: PlayerId): boolean {
    // BS11-065 満天の牧草地：メインステップは手札を破棄できない（COST_MODEL.md §1：払えないコストは発揮できない）
    // 効果が与えた払い方なので、この破棄は効果による破棄（10-30 ユーザー決定）
    if (!canDiscardHand(board, pid)) return false
    for (const source of effectSources(board, pid)) {
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "summonCostHandDiscardPay") continue
            noteCoverage(effect, "summonCostHandDiscardPay")
            return true
        }
    }
    return false
}

// magicFreeGrant の絞り込み2軸（F3435-29 印刷コスト上限・F3435-28 合体元自身がちょうど1色）。
// マジック側（findMagicFreeGrant）と【アクセル】側（findAccelFreeGrant）で同じ判定を通す。
// 合体元の色は使う時点で見る（SJ19-04 黄枝「黄1色の間」）
function magicFreeGrantNarrowingOk(
    player: Board["players"][PlayerId],
    source: CardInstance,
    effect: Extract<EffectDef, { kind: "magicFreeGrant" }>,
    cardData: CardData,
): boolean {
    if (effect.maxCost !== undefined && cardData.cost > effect.maxCost) return false
    if (effect.hostOnlyColorIgnoringBraves !== undefined) {
        const hosts = source.braveCombined === true ? hostsForWhileCombined(player, source, effect.whileCombined) : [source]
        // 印刷文は「合体元のスピリットが◯1色」なので、合体先がアルティメットなら成立しない
        if (!hosts.some((h) => instKind(h) === "spirit" && hostOnlyColorIgnoringBraves(h, effect.hostOnlyColorIgnoringBraves!))) return false
    }
    return true
}

// マジック無償化（kind: "magicFreeGrant"）の判定。使用者pid自身のフィールドに、
// レベル有効・色一致（またはscope一致）・phaseTurn一致の発生源があるかを調べる
// （薔薇人バロッサ：自分のアタックステップに自分の黄マジックカードを無償化）。
// requireTegamotoScope=true のときは、手元(tegamoto)のカードを無償使用しようとしている呼び出しのため、
// colorFilter指定の色限定バリアントは対象外とし、scope:"allMagicHandAndTegamoto"の発生源のみ有効とする
// （大天使ミカファールLv2）。requireTegamotoScope=false（手札からの通常使用）は、色限定バリアントの
// 色一致 or scope指定バリアント（色不問）のどちらでも成立する
export function hasMagicFreeGrant(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    requireTegamotoScope = false,
    fromHandOnly = !requireTegamotoScope,
): boolean {
    return findMagicFreeGrantSource(board, pid, cardData, requireTegamotoScope, fromHandOnly) !== null
}

// hasMagicFreeGrant の実体。無償化を成立させている**発生源のinstanceId**を返す（無ければ null）。
// oncePerBattle の消費を記録する側（EffectModules.consumeOncePerBattleMagicFree）が、
// 同じ絞り込みを二重に書かずに済むよう分けてある
export function findMagicFreeGrantSource(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    requireTegamotoScope = false,
    fromHandOnly = !requireTegamotoScope,
): string | null {
    return findMagicFreeGrant(board, pid, cardData, requireTegamotoScope, fromHandOnly)?.source.instanceId ?? null
}

// 無償化を成立させている発生源と、そのエントリ自体を返す（onUse の解決側が、
// 同じ発生源の別の magicFreeGrant エントリと取り違えないため。BS43-CP03-e4）
export function findMagicFreeGrant(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    requireTegamotoScope = false,
    fromHandOnly = !requireTegamotoScope,
): { source: CardInstance; effect: Extract<EffectDef, { kind: "magicFreeGrant" }> } | null {
    if (magicMustPayOriginalCost(cardData) || magicMinPayCost(cardData) > 0) return null
    const player = board.players[pid]
    const sources = [...battlers(player), ...player.field.combinedBraves, ...nexusInstances(player)]
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "magicFreeGrant") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            // oncePerBattle（BS07大天使イスフィール）：このバトルで既に1枚使っていれば、もう無償にしない
            if (effect.oncePerBattle && board.battle?.oncePerBattleMagicFreeUsed?.includes(source.instanceId)) {
                continue
            }
            // oncePerStep（BS31-X05 戦国姫 那由多、Q5344）：このステップで既に1枚使っていれば、もう無償にしない
            if (effect.oncePerStep && board.oncePerStepMagicFreeUsed?.includes(source.instanceId)) {
                continue
            }
            // allAccelHand は【アクセル】専用なのでマジック無償化では読まない（BS37-X05）
            if (effect.scope === "allAccelHand") continue
            const isAllHandAndTegamoto = effect.scope === "allMagicHandAndTegamoto"
            const isAllHand = effect.scope === "allMagicHand" || effect.scope === "allMagicAndAccelHand"
            if (isAllHand && !fromHandOnly) continue
            const isAllScope = isAllHandAndTegamoto || isAllHand
            // scope と colorFilter の両方を持つ発生源（BS09-X39 アンブロシウス＝「黄のマジックすべて」）は、手札・手元の両方で色を見る
            if (isAllScope && effect.colorFilter !== undefined && !cardHasColor(cardData, effect.colorFilter)) continue
            if (effect.typeTag !== undefined && !(cardData.typeTags ?? []).includes(effect.typeTag)) continue
            if (!magicFreeGrantNarrowingOk(player, source, effect, cardData)) continue
            if (requireTegamotoScope) {
                if (!isAllHandAndTegamoto) continue
            } else if (!isAllScope) {
                if (effect.colorFilter === undefined || !cardHasColor(cardData, effect.colorFilter)) continue
                // BS15共通器：hasBurst（BS15-044天使サクエルLv2-3）
                if (effect.hasBurst && !cardData.effects.some((e) => e.kind === "burst")) continue
            }
            if (effect.phaseTurn) {
                if (board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            if (typeof effect.condition === "string") {
                // 合体中のブレイヴが発生源のときは、該当枠のホストがバトル中／アタック中かを見る
                const battleTargets = source.braveCombined === true
                    ? hostsForWhileCombined(player, source, effect.whileCombined)
                    : [source]
                if (effect.condition === "selfInBattle") {
                    // 『このスピリットのバトル時』（BS07大天使イスフィール）：発生源自身がバトルの当事者のときだけ
                    if (!battleTargets.some((t) => isSelfInBattle(board, t.instanceId))) continue
                } else if (effect.condition === "selfIsAttacking") {
                    // 『このスピリットのアタック時』（BSC25-031 一角魔神）：発生源自身がアタックしているときだけ
                    if (!battleTargets.some((t) => isAttacking(board, t.instanceId))) continue
                } else {
                    unknownCondition("magicFreeGrant.condition", effect.condition)
                    continue
                }
            }
            // 【輝石奥義・地】のトラッシュ条件は、使う時点で見る（BS43-CP03-e4・Q7153）
            if (effect.trashCondition !== undefined) {
                const tc = effect.trashCondition
                if (!ownTrashOnlySymbolColor(board, pid, tc.ownTrashOnlySymbolColor)) continue
                if (countTrashColorSymbols(board, pid, tc.ownTrashColorSymbolsAtLeast.color) < tc.ownTrashColorSymbolsAtLeast.count) continue
            }
            noteCoverage(effect, "magicFreeGrant")
            return { source, effect }
        }
    }
    return null
}

// 手札の【アクセル】無償化（magicFreeGrant の scope:"allAccelHand"／"allMagicAndAccelHand"。BS37-X05・BS39-X05）。
// 複数の発生源が重なるときは summonInsteadOfTegamoto つき（BS37-X05）を優先して返す。
// phaseTurn（お互いのアタックステップ）によりメイン【アクセル】は対象外（Q6074）、
// アタックステップ中の割り込み【アクセル】も handAbilityEffectiveCost 経由で無償になる（Q6075）
export function findAccelFreeGrant(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    zone: AccelZone = "hand",
): { sourceInstanceId: string; summonInsteadOfTegamoto: boolean } | null {
    if (zone !== "hand" || accelOf(board, pid, cardData.cardId, zone).length === 0) return null
    const player = board.players[pid]
    const sources = [...battlers(player), ...player.field.combinedBraves, ...nexusInstances(player)]
    let fallback: { sourceInstanceId: string; summonInsteadOfTegamoto: boolean } | null = null
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "magicFreeGrant") continue
            if (effect.scope !== "allAccelHand" && effect.scope !== "allMagicAndAccelHand") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (!magicFreeGrantNarrowingOk(player, source, effect, cardData)) continue
            if (effect.oncePerBattle && board.battle?.oncePerBattleMagicFreeUsed?.includes(source.instanceId)) continue
            if (effect.oncePerStep && board.oncePerStepMagicFreeUsed?.includes(source.instanceId)) continue
            if (effect.phaseTurn) {
                if (board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            if (typeof effect.condition === "string") {
                const battleTargets = source.braveCombined === true
                    ? hostsForWhileCombined(player, source, effect.whileCombined)
                    : [source]
                if (effect.condition === "selfInBattle") {
                    if (!battleTargets.some((t) => isSelfInBattle(board, t.instanceId))) continue
                } else if (effect.condition === "selfIsAttacking") {
                    if (!battleTargets.some((t) => isAttacking(board, t.instanceId))) continue
                } else {
                    unknownCondition("magicFreeGrant.condition", effect.condition)
                    continue
                }
            }
            noteCoverage(effect, "magicFreeGrant")
            if (effect.summonInsteadOfTegamoto === true) {
                return { sourceInstanceId: source.instanceId, summonInsteadOfTegamoto: true }
            }
            if (fallback === null) {
                fallback = { sourceInstanceId: source.instanceId, summonInsteadOfTegamoto: false }
            }
        }
    }
    return fallback
}

// accelCostMod の共通条件（keyword・cardColor・familyFilter・phaseTurn・heading:"attack"）
function accelCostModMatches(
    board: Board,
    pid: PlayerId,
    source: CardInstance,
    effect: Exclude<Extract<EffectDef, { kind: "accelCostMod" }>, { scope: "self" }>,
    level: number,
    cardData: CardData,
    keyword: HandAbilityKeyword,
): boolean {
    if (effect.keyword !== keyword || !entryActive(board, pid, source, effect, level)) return false
    if (effect.cardColor !== undefined && !cardData.colors.includes(effect.cardColor)) return false
    if (effect.familyFilter !== undefined && !cardHasFamily(board, pid, cardData, effect.familyFilter)) return false
    if (effect.phaseTurn) {
        if (board.phase !== effect.phaseTurn.phase) return false
        if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) return false
        if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) return false
    }
    if (effect.heading === "attack") {
        const player = board.players[pid]
        const battleTargets = source.braveCombined === true ? hostsForWhileCombined(player, source, effect.whileCombined) : [source]
        if (!battleTargets.some((t) => isAttacking(board, t.instanceId))) return false
    }
    return true
}

// 手札（指定があれば手元）の【アクセル】／【チェンジ】のコストと軽減シンボルの置換（kind:"accelCostMod" mode:"replace"。BS42-X02-2・CB06-006/007/008・BSC34-008）
// 発生源は effectSources（このターンに貸した発生源と、手元の表向きを含む）。zones の無いものは手札だけ（従来どおり）
export function accelCostReplace(board: Board, pid: PlayerId, cardData: CardData, zone: AccelZone = "hand", keyword: HandAbilityKeyword = "accel"): { cost: number; reduction: Color[] } | null {
    if (zone !== "hand" && zone !== "tegamoto") return null
    if (keyword === "accel" && accelOf(board, pid, cardData.cardId, zone).length === 0) return null
    if (zone === "hand") {
        const selfReplaced = selfHandAbilityCostReplace(board, pid, cardData, keyword)
        if (selfReplaced !== null) return selfReplaced
    }
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "accelCostMod" || effect.mode !== "replace" || effect.scope === "self") continue
            if (effect.zones === undefined ? zone !== "hand" : !effect.zones.includes(zone)) continue
            if (effect.nameContains !== undefined && !zoneCardNameContains(board, cardData, effect.nameContains)) continue
            if (effect.cardTypeFilter !== undefined && cardData.type !== effect.cardTypeFilter) continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!accelCostModMatches(board, pid, source, effect, level, cardData, keyword)) continue
            noteCoverage(effect, "accelCostMod")
            return { cost: effect.cost, reduction: effect.reduction }
        }
    }
    return null
}

// 手札の【アクセル】／【チェンジ】の総コスト増減（kind:"accelCostMod" mode:"delta"。BS37-077-2・CB09-061）。
export function accelCostModTotal(board: Board, pid: PlayerId, cardData: CardData, zone: AccelZone = "hand", keyword: HandAbilityKeyword = "accel"): number {
    if (zone !== "hand" || (keyword === "accel" && accelOf(board, pid, cardData.cardId, zone).length === 0)) return 0
    const player = board.players[pid]
    let total = selfHandAbilityCostDelta(board, pid, cardData, keyword)
    for (const source of [...battlers(player), ...player.field.combinedBraves, ...nexusInstances(player)]) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "accelCostMod" || effect.mode !== "delta" || effect.scope === "self") continue
            if (!accelCostModMatches(board, pid, source, effect, level, cardData, keyword)) continue
            noteCoverage(effect, "accelCostMod")
            total += effect.delta
        }
    }
    return total
}

// 発生源自身が現在のバトルの当事者（アタッカー/ブロッカー）か。
// magicFreeGrant / magicRepeatGrant の condition:"selfInBattle" が共用する
export function isSelfInBattle(board: Board, instanceId: string): boolean {
    if (!board.battle) return false
    return (
        isAttacking(board, instanceId) ||
        board.battle.blockerInstanceId === instanceId ||
        board.battle.coBlockerInstanceId === instanceId
    )
}

// 【神速】での召喚の無償化（kind: "sokuFreeSummon"）の判定。フラッシュタイミングの手札からの召喚で、
// レベル有効・phaseTurn一致・ターンに1回の枠が残っている発生源があればその instanceId を返す（無ければ null）
export function findSokuFreeSummonSource(board: Board, pid: PlayerId): string | null {
    if (!board.isFlashTiming) return null
    const sources = [...battlers(board.players[pid]), ...nexusInstances(board.players[pid])]
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "sokuFreeSummon") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (source.sokuFreeSummonUsedTurn === board.turn) continue
            if (effect.phaseTurn) {
                if (effect.phaseTurn.phase !== undefined && board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            noteCoverage(effect, "sokuFreeSummon")
            return source.instanceId
        }
    }
    return null
}

// pidのフィールド（スピリット＋ネクサス）が持つシンボルの色集合（力奪う凱旋門のcolorLockOpponent判定用。
// 軽減シンボルと同じシンボル集計対象を色の集合として求める）
// symbolAs：指定系統を持つ個体のシンボルを color としても数える（ソウルマジックの使用可否の判定でだけ渡す）
export function ownFieldSymbolColors(board: Board, pid: PlayerId, symbolAs?: { family: string; color: Color }): Set<Color> {
    const colors = new Set<Color>()
    for (const unit of ownFieldSymbolUnits(board.players[pid])) {
        for (const sym of onlyColors(unit)) colors.add(sym)
    }
    if (symbolAs !== undefined) {
        for (const inst of ownSymbolFieldInstances(board.players[pid])) {
            if (instanceSymbolCount(inst) === 0) continue // 神・極だけのシンボルでも「◯色としても数える」対象（#2546）
            if (matchesFamilyFilter(board, pid, inst, symbolAs.family)) colors.add(symbolAs.color)
        }
    }
    return colors
}
// F29（BSC19-012-1）：カード名に nameContains を含む（nameIs は完全一致）自分のスピリットが
// count 体以上いるか。名前扱い（namesAsContinuous）込みで数え、待機状態も数える。
// アルティメットは field.spirits に入らないので数えない（ULTIMATE_PLAN B1）
function ownFieldNameAtLeastMet(board: Board, pid: PlayerId, cond: { nameContains?: string; nameIs?: string; count: number }): boolean {
    const n = board.players[pid].field.spirits.filter((sp) =>
        cond.nameIs !== undefined ? cardNameIs(sp, cond.nameIs) : cond.nameContains !== undefined && cardNameContains(sp, cond.nameContains),
    ).length
    return n >= cond.count
}

// SJ15-05-2：指定カード名の自分のスピリットがそれぞれ1体以上いるか（名前扱い込み・待機状態込み・スピリット限定）
function ownFieldHasNamesMet(board: Board, pid: PlayerId, names: string[]): boolean {
    return names.every((name) => board.players[pid].field.spirits.some((sp) => cardNameIs(sp, name)))
}

// cost 系4種（costMod 加算／costMod 置換／reductionGrant／selfSummonCost）の condition 判定。
// 型ごとに1関数に寄せ、末尾の網羅検査で軸の書き忘れを型検査で落とす（#1523 PR3）。
// pid は発生源の持ち主（selfSummonCost は召喚しようとするプレイヤー）
function costModAddConditionMet(
    board: Board,
    pid: PlayerId,
    cond: NonNullable<Extract<EffectDef, { kind: "costMod"; mode?: undefined }>["condition"]>,
    source: CardInstance | null,
): boolean {
    if ("soulCoreIn" in cond) {
        return soulCoreInZone(board, pid, cond.soulCoreIn)
    } else if ("selfHasSoulCore" in cond) {
        // F25（BS35-083-2）：発生源自身に[ソウルコア]が置かれている間だけ
        return source !== null && selfHasSoulCore(board, source)
    } else if ("grandwalkers" in cond) {
        // BS50-079【神域】：発生源が合体中のブレイヴなら、合体先の創界神を self と見る（immunityCondition と同じ）
        if (source === null) return false
        const host = selfHostOf(board.players[pid], source)
        return matchingGrandwalkers(board, pid, cond.grandwalkers, host).length > 0
    } else if ("ownFamilyCountAtLeast" in cond) {
        // 魔力満ちる泉：発生源の持ち主のフィールドに指定系統のスピリットがcount体以上のときのみ
        const { family, count } = cond.ownFamilyCountAtLeast
        const owned = board.players[pid].field.spirits.filter((s) => matchesFamilyFilter(board, pid, s, family)).length
        return owned >= count
    } else if ("opponentFieldColorsAtLeast" in cond) {
        // BS15共通器：虚神。発生源の持ち主から見た相手フィールドの色の種類数がこれ以上のときのみ
        return opponentFieldColorCount(board, pid) >= cond.opponentFieldColorsAtLeast
    } else if ("ownAttackerMatches" in cond) {
        // F48-14（BS48-094）：絞り込みに合う自分のスピリット/アルティメットがアタックしている間だけ
        return checkAuraCondition(board, pid, cond, source ?? undefined)
    }
    const _exhaustive: never = cond
    return unknownCondition("costMod", _exhaustive)
}

// コスト置換（mode:"set"）の condition。自身形（scope:"self"）と場の発生源形で共通
// （場形は以前3軸だけ判定していた。#1523 PR3 C-4 で全軸に寄せた。現行カードへの影響は0枚）
function costModSetConditionMet(
    board: Board,
    pid: PlayerId,
    cond: NonNullable<Extract<EffectDef, { kind: "costMod"; mode: "set" }>["condition"]>,
): boolean {
    if ("soulCoreIn" in cond) {
        return soulCoreInZone(board, pid, cond.soulCoreIn)
    } else if ("ownNexusAtLeast" in cond) {
        return countNexusesWeighted(board, pid) >= cond.ownNexusAtLeast
    } else if ("grandwalkers" in cond) {
        return matchingGrandwalkers(board, pid, cond.grandwalkers).length > 0
    } else if ("ownLifeAtMost" in cond) {
        // BS11-X03 星騎士ハーキュリーΩ：自分のライフが3以下の間だけ
        return board.players[pid].life <= cond.ownLifeAtMost
    } else if ("ownTrashFamilyCountAtLeast" in cond) {
        // BS12-016骸巨人ギ・ガッシャ：自分のトラッシュに指定系統（配列＝OR）を持つスピリットカードがcount枚以上
        const { family, count } = cond.ownTrashFamilyCountAtLeast
        const wanted = Array.isArray(family) ? family : [family]
        const trashCount = board.players[pid].trashCards.filter((id) => {
            const c = card(id)
            return c.type === "spirit" && cardHasFamily(board, pid, c, family)
        }).length
        return trashCount >= count
    } else if ("ownBurstSet" in cond) {
        // BS15共通器：虚神。発生源の持ち主が自分のバーストをセットしている間（true）／していない間（false）だけ
        return board.players[pid].burstSet === cond.ownBurstSet
    } else if ("opponentSpiritCostAtMost" in cond) {
        const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
        return board.players[oppPid].field.spirits.some((sp) => instMatchesCostFilter(sp, { max: cond.opponentSpiritCostAtMost }))
    } else if ("ownNoSpirit" in cond) {
        return board.players[pid].field.spirits.length === 0
    } else if ("ownUltimateAtLeast" in cond) {
        // BS24-010：自分のアルティメットがいる間だけ（アルティメットはスピリットとは別置き。ULTIMATE_PLAN B1・B7）
        // color（BS25-007「自分の赤のアルティメットがいる間」）：instHasColor は合体で増えた色も見る
        const { ownUltimateAtLeast, color } = cond
        return board.players[pid].field.ultimates.filter((u) => color === undefined || instHasColor(u, color)).length >= ownUltimateAtLeast
    } else if ("ownFamilyCountAtLeast" in cond) {
        const { family, count } = cond.ownFamilyCountAtLeast
        return board.players[pid].field.spirits.filter((sp) => matchesFamilyFilter(board, pid, sp, family)).length >= count
    } else if ("ownColorSpiritsAtLeast" in cond) {
        // BS30-020-1：自分の指定色のスピリットがいる間だけ。色で数える（シンボル追加だけの
        // ウバタマンは青のスピリットではない。Q5213）。reductionGrant の同名軸と同じ数え方
        const { color, count } = cond.ownColorSpiritsAtLeast
        return board.players[pid].field.spirits.filter((sp) => instHasColor(sp, color)).length >= count
    } else if ("ownSpiritWithColorOtherThan" in cond) {
        // BS31-XX02-1：指定色でない色を持つ自分のスピリットがいる間だけ。指定色を含む多色も
        // その色を持つので数える（Q5349）。アルティメット・ネクサスは数えず、色を失った個体も数えない
        const color = cond.ownSpiritWithColorOtherThan
        return board.players[pid].field.spirits.some((sp) => instColors(sp).some((c) => c !== color))
    } else if ("ownFieldNameAtLeast" in cond) {
        // F29（BSC19-012-1）：名前条件の自分のスピリットが count 体以上いる間だけ
        return ownFieldNameAtLeastMet(board, pid, cond.ownFieldNameAtLeast)
    } else if ("ownFieldHasNames" in cond) {
        return ownFieldHasNamesMet(board, pid, cond.ownFieldHasNames)
    } else if ("ownAttackerMatches" in cond || "keywordSpirit" in cond) {
        return checkAuraCondition(board, pid, cond)
    } else if ("deckCount" in cond) {
        const n = deckCountOf(board.players[cond.deckCount.whose === "own" ? pid : pid === "p1" ? "p2" : "p1"])
        return (cond.deckCount.atMost === undefined || n <= cond.deckCount.atMost) && (cond.deckCount.atLeast === undefined || n >= cond.deckCount.atLeast)
    } else if ("ownFieldMagics" in cond || "opponentFieldMagics" in cond) {
        const targetPid: PlayerId = "ownFieldMagics" in cond ? pid : pid === "p1" ? "p2" : "p1"
        const pick = "ownFieldMagics" in cond ? cond.ownFieldMagics : cond.opponentFieldMagics
        return board.players[targetPid].field.magics.some((m) => cardMatchesSummonPick(card(m.cardId), pick, board, targetPid))
    } else if ("count" in cond) {
        return checkAuraCondition(board, pid, cond)
    }
    const _exhaustive: never = cond
    return unknownCondition("costMod set", _exhaustive)
}

// reductionGrant の condition。通常形と selfOnly 形で共通
// （selfOnly 形は以前 opponentBurstSet だけ判定していた。#1523 PR3 C-5 で全軸に寄せた。現行カードへの影響は0枚）
function reductionGrantConditionMet(
    board: Board,
    pid: PlayerId,
    cond: NonNullable<Extract<EffectDef, { kind: "reductionGrant" }>["condition"]>,
): boolean {
    if ("ownColorTotalAtLeast" in cond) {
        const { color, count } = cond.ownColorTotalAtLeast
        // スピリット+ネクサス合計。発生源一覧（effectSources）で数える従来の数え方のまま
        return effectSources(board, pid).filter((src) => instHasColor(src, color)).length >= count
    } else if ("ownColorSpiritsAtLeast" in cond) {
        // ティ・ターニャ：ネクサスを数えず、指定色のスピリット数のみで判定
        const { color, count } = cond.ownColorSpiritsAtLeast
        return countedSpirits(board.players[pid]).filter((sp) => instHasColor(sp, color)).length >= count
    } else if ("opponentFieldColorsAtLeast" in cond) {
        // BS15共通器：BS15-070風吹くロリポップ高地
        return opponentFieldColorCount(board, pid, cond.spiritsOnly === true) >= cond.opponentFieldColorsAtLeast
    } else if ("opponentBurstSet" in cond) {
        // BS25-078-1：相手がバーストをセットしている／していない間だけ付与
        const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
        return board.players[oppPid].burstSet === cond.opponentBurstSet
    }
    const _exhaustive: never = cond
    return unknownCondition("reductionGrant", _exhaustive)
}

function selfSummonCostConditionMet(
    board: Board,
    pid: PlayerId,
    cond: NonNullable<Exclude<Extract<EffectDef, { kind: "selfSummonCost" }>, { mode: "perOwnNexus" }>["condition"]>,
): boolean {
    const me = board.players[pid]
    if ("ownAttacksAtLeast" in cond) {
        return board.turnPlayer === pid && board.attacksThisTurn >= cond.ownAttacksAtLeast
    } else if ("ownMagicUsedThisTurn" in cond) {
        return (board.magicIdsUsedThisTurn?.[pid] ?? []).some((id) => cardMatchesSummonPick(card(id), cond.ownMagicUsedThisTurn))
    } else if ("ownTrashAllColor" in cond) {
        return me.trashCards.every((id) => cardHasColor(card(id), cond.ownTrashAllColor))
    } else if ("ownEffectDestroyedOwnSpirit" in cond) {
        return (board.ownSpiritDestroyedByOwnEffectColors?.[pid]?.length ?? 0) > 0
    } else if ("ownFieldNameAtLeast" in cond) {
        return ownFieldNameAtLeastMet(board, pid, cond.ownFieldNameAtLeast)
    } else if ("ownInBattleMatches" in cond) {
        return checkAuraCondition(board, pid, cond)
    }
    const _exhaustive: never = cond
    return unknownCondition("selfSummonCost", _exhaustive)
}

// 場以外にあるカードの名前の照合。「〜として扱う」名（自身の nameAsGrant selfInZones）も数える
function zoneCardNameMatches(board: Board, cardData: CardData, hit: (name: string) => boolean): boolean {
    if (hit(cardData.name)) return true
    if (zoneSpiritEffectsDisabled(board, cardData.cardId)) return false
    const found = cardData.effects.find((e) => e.kind === "nameAsGrant" && e.target === "self" && e.selfInZones === true && hit(e.nameIncludes))
    if (found) noteCoverage(found, "nameAsGrant")
    return found !== undefined
}

function zoneCardNameIs(board: Board, cardData: CardData, name: string): boolean {
    return zoneCardNameMatches(board, cardData, (n) => n === name)
}

function zoneCardNameContains(board: Board, cardData: CardData, text: string): boolean {
    return zoneCardNameMatches(board, cardData, (n) => n.includes(text))
}

// F6（BS31-020-1）・BS31-095-2：pid の zone（手札／トラッシュ）にあるカードのコスト置換値
// （kind:"costMod" mode:"set" zones にそのゾーンを含むもの）。「（手札／トラッシュ）にある〜は
// コストNとして扱う」は召喚コストだけでなく、その場所にある間のコストを見る判定すべてに効く
// （2026-12-13 確定）ので、その場所のカードのコストを読む側はすべてここを通す。場の発生源から
// 系統などで絞ったすべてと、自身形（scope:"self"。u07）の両方をここで読む。競合は「後から
// 発揮した効果が優先」（Q5279・Q5280）：自身形はカードがその場所に入った時点でかかり始め、
// すべてのゾーンで自身のコストを counter の値として扱う（BS41-CP04-1）。
// 手札・トラッシュでのみ、スピリットカードの効果を封じる制約（zoneSpiritEffectsDisabled）に従う
export function selfCostAsValue(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    zone?: "hand" | "tegamoto" | "trash" | "deck" | "burst",
): number | undefined {
    if ((zone === "hand" || zone === "trash") && zoneSpiritEffectsDisabled(board, cardData.cardId)) return undefined
    for (const effect of cardData.effects) {
        if (effect.kind !== "selfCostAs") continue
        const v = resolveSelfCostAs(board, pid, effect)
        if (v === undefined) continue
        noteCoverage(effect, "selfCostAs")
        return v
    }
    return undefined
}

// 場の形は発生源が有効になった時点と入った時点の遅い方なので、場の形が必ず後か同時。よって
// 場の形があればそれを使い、無ければ自身形を使う（#1138 承認）。同時の場合のターンプレイヤー
// 選択（Q5280）は未対応で場の形を採る（既知の制限）
export function zoneCardCostAs(board: Board, pid: PlayerId, cardData: CardData, zone: "hand" | "tegamoto" | "trash" | "deck"): number | undefined {
    let selfResult: number | undefined
    let fieldResult: number | undefined
    const takeSelf = (v: number): void => {
        if (selfResult === undefined || v < selfResult) selfResult = v
    }
    const takeField = (v: number): void => {
        if (fieldResult === undefined || v < fieldResult) fieldResult = v
    }
    const selfAs = selfCostAsValue(board, pid, cardData, zone)
    if (selfAs !== undefined) takeSelf(selfAs)
    for (const effect of cardData.effects) {
        if (effect.kind !== "costMod" || effect.mode !== "set" || effect.scope !== "self") continue
        if (!effect.zones?.includes(zone)) continue
        if (zoneSpiritEffectsDisabled(board, cardData.cardId)) continue
        if (effect.phaseTurn !== undefined && !inPhaseTurn(board, pid, effect.phaseTurn)) continue
        if (effect.condition && !costModSetConditionMet(board, pid, effect.condition)) continue
        noteCoverage(effect, "costMod")
        takeSelf(effect.setToCounter === "ownLife" ? board.players[pid].life : effect.setTo)
    }
    for (const source of effectSources(board, pid)) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "costMod") continue
            if (effect.mode === "replace") {
                if (!effect.zones?.includes(zone)) continue
                if (!entryActive(board, pid, source, effect, sourceLevel)) continue
                if (effect.fromHandOnly && zone !== "hand") continue
                if (effect.cardTypeFilter !== undefined && cardData.type !== effect.cardTypeFilter) continue
                if (effect.nameContains !== undefined && !zoneCardNameContains(board, cardData, effect.nameContains)) continue
                if (effect.lentOnly && !isVirtualSource(source)) continue
                noteCoverage(effect, "costMod")
                takeField(effect.cost)
                continue
            }
            if (effect.mode !== "set" || effect.scope === "self") continue
            if (!effect.zones?.includes(zone)) continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!entryActive(board, pid, source, effect, sourceLevel)) continue
            if (effect.condition && !costModSetConditionMet(board, pid, effect.condition)) continue
            if (effect.familyFilter !== undefined) {
                if (!cardHasFamily(board, pid, cardData, effect.familyFilter)) continue
            }
            if (effect.keywordFilter !== undefined && !hasKeyword(cardData.cardId, effect.keywordFilter)) continue
            if (effect.colorFilter !== undefined && !cardHasColor(cardData, effect.colorFilter, zone === "hand" ? "hand" : "other")) continue
            if (effect.fromHandOnly && zone !== "hand") continue
            if (effect.costFilter !== undefined && !matchesCostFilter(cardData.cost, effect.costFilter)) continue
            if (effect.nameContains !== undefined && !zoneCardNameContains(board, cardData, effect.nameContains)) continue
            if (effect.cardName !== undefined && !zoneCardNameIs(board, cardData, effect.cardName)) continue
            if (effect.cardTypeFilter !== undefined && cardData.type !== effect.cardTypeFilter) continue
            noteCoverage(effect, "costMod")
            takeField(effect.setToCounter === "ownLife" ? board.players[pid].life : effect.setTo)
        }
    }
    return fieldResult ?? selfResult
}

export function trashCardCostAs(board: Board, pid: PlayerId, cardData: CardData): number | undefined {
    return zoneCardCostAs(board, pid, cardData, "trash")
}

// F8（BS31-088-2・BS31-101-2）：「コストの支払いに[ソウルコア]を使用することで／使用していたら」
// の必須判定。召喚側（trashSummon.ts）とマジック側（RuleValidator.validateCastMagic）の
// 両方がここ1か所を通す。満たさなければ理由の文字列、満たせば null。
// 維持コアとして置く指定（placeSoulCoreFromReserve／soulCoreToMaintain）は支払いではないので満たさない
export function soulCorePaymentError(args: {
    cost: number // 軽減後のコスト
    paySoulCoreFromReserve?: boolean | undefined
    paySources?: PaySource[] | undefined
    soulCore: SoulCoreLocation | null
}): string | null {
    // 軽減でコスト0なら[ソウルコア]を使えない（余計に支払うことはできない。Q22672）
    if (args.cost < 1) return "コストが0のため、[ソウルコア]を支払いに使えません"
    if (args.soulCore === null || args.soulCore.zone === "trash" || args.soulCore.zone === "removed") return "[ソウルコア]が支払いに使えません"
    const included = args.paySoulCoreFromReserve === true || (args.paySources ?? []).some((src) => src.includeSoulCore === true)
    if (!included) return "コストの支払いに[ソウルコア]を使用する必要があります"
    return null
}

// 任意の「コストの支払いに[ソウルコア]を使用していたら」（IfCond {paidWithSoulCore}）を
// 効果が参照するか。必須（requiresSoulCorePayment）と違い払わなくても使えるが、
// 使うかどうかで結果が変わるので、支払い自動モードでも選ぶ機会を残す判定に使う（#1425）
export function soulCorePaymentChoosable(cardData: CardData, cost: number): boolean {
    if (cost < 1) return false
    const refs = (value: unknown): boolean => {
        if (Array.isArray(value)) return value.some(refs)
        if (value === null || typeof value !== "object") return false
        const record = value as Record<string, unknown>
        return record.paidWithSoulCore === true || Object.values(record).some(refs)
    }
    return refs(cardData.effects)
}

// 召喚時効果がリザーブの[ソウルコア]を動かすか（【封印】『召喚時』BS36-X02・BS37-X05）。
// 自動支払いの維持コアへの優先配置（SOULCORE.md §2）が先にリザーブから持ち去ると
// 効果が不発になるため、自動配置を止めて置くかどうかを選べる形にする判定（#1731）
export function onSummonMovesReserveSoulCore(cardData: CardData): boolean {
    const moves = (value: unknown): boolean => {
        if (Array.isArray(value)) return value.some(moves)
        if (value === null || typeof value !== "object") return false
        const record = value as Record<string, unknown>
        if (record.type === "moveSoulCore") {
            const from = record.from
            if (from === "reserve" || (Array.isArray(from) && from.includes("reserve"))) return true
        }
        return Object.values(record).some(moves)
    }
    return cardData.effects.some((effect) => effect.kind === "triggered" && effect.trigger === "onSummon" && moves(effect.action))
}

function inPhaseTurn(board: Board, pid: PlayerId, t: { phase: string; turn: "own" | "opponent" | "both" }): boolean {
    if (t.phase !== "any" && board.phase !== t.phase) return false
    if (t.turn === "own") return board.turnPlayer === pid
    if (t.turn === "opponent") return board.turnPlayer !== pid
    return true
}

// コスト置換（kind:"costMod" の mode:"replace"：総コストと軽減シンボルをまとめて置き換える。BS43-RV025-1）
function costReplaceOverride(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    fromHand = true,
    origin?: "deck" | "trash" | "tegamoto" | "tegamotoFaceDown",
): { cost: number; reduction: Color[] } | undefined {
    const zone = origin === "tegamotoFaceDown" ? "other" : origin ?? (fromHand ? "hand" : "other")
    let best: { cost: number; reduction: Color[] } | undefined
    for (const source of effectSources(board, pid)) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "costMod" || effect.mode !== "replace") continue
            if (!entryActive(board, pid, source, effect, sourceLevel)) continue
            if (effect.fromHandOnly && !fromHand) continue
            if (effect.zones !== undefined && (zone === "other" || !effect.zones.includes(zone))) continue
            if (effect.cardTypeFilter !== undefined && cardData.type !== effect.cardTypeFilter) continue
            if (effect.nameContains !== undefined && !zoneCardNameContains(board, cardData, effect.nameContains)) continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            noteCoverage(effect, "costMod")
            if (best === undefined || effect.cost < best.cost) {
                best = { cost: effect.cost, reduction: effect.reduction }
            }
        }
    }
    return best
}

// コスト置換（kind:"costMod"のmode:"set"）を求める。pid自身のeffectSources（フィールド＋
// このターンの仮想発生源。lendSelfThisTurnでマジックが貸与するBS05ゴッドスピードに対応）を走査し、
// レベル有効・familyFilter/keywordFilter/costFilter一致の値を返す（複数重なる状況は現状無いが、
// 決定的にするため最小値を採用する）。該当なしはundefined
export function costSetOverride(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    fromHand = true,
    origin?: "deck" | "trash" | "tegamoto" | "tegamotoFaceDown", // デッキ（オープン中を含む）から出すときだけ "deck"（F2。BS30-005-1）、トラッシュから出すときだけ "trash"（F6）、手元から出すときだけ "tegamoto"（BSC29-027-1）。origin が出どころの正で、fromHand より優先する
): number | undefined {
    let result: number | undefined
    // 手元のカードは手札と同様に使うので（CONFIRMED_RULES 188行）、「手札にある」と書かれた置換も今までどおり fromHand で見る。
    // 「手元にある」と書かれた分（zones に "tegamoto"。BSC29-027-1）は最後に足す。裏向きの手元は手元で発揮する自己効果を使わない（Q653）
    const zone = origin === "deck" || origin === "trash" ? origin : origin === "tegamotoFaceDown" ? "other" : fromHand ? "hand" : "other"
    // BS10-059：手札にあるこのスピリットカード自身の効果（scope:"self"）。effectSourcesでは拾えないため
    // cardData.effects を直接見る（hasTrashSymbolReductionと同じ形）。裏向きの手元は zone==="other" なので anyZone のみ働く（Q659）
    for (const effect of cardData.effects) {
        if (effect.kind !== "costMod" || effect.mode !== "set" || effect.scope !== "self") continue
        if (zoneSpiritEffectsDisabled(board, cardData.cardId)) continue
        // scope:"self" の効果文は通常「手札にあるこのカード」で、トラッシュ・デッキ・バーストからの召喚には効かない。
        // anyZone（BSC17-X02-2「このアルティメットカードは、召喚するときコスト5として扱う」）だけはゾーンを問わない。
        // zones 指定はそのゾーンにある間だけ。手札／トラッシュの分は zoneCardCostAs が読んで
        // 最後に合流させるので、ここではデッキ出どころの分と、anyZone 併用の "other"（手元・バースト等）を読む
        if (effect.zones !== undefined) {
            if (zone === "other") {
                if (effect.anyZone !== true) continue
            } else if (zone !== "deck" || !effect.zones.includes(zone)) continue
        } else if (zone !== "hand" && effect.anyZone !== true) continue
        if (effect.condition && !costModSetConditionMet(board, pid, effect.condition)) continue
        noteCoverage(effect, "costMod")
        const selfSetTo = effect.setToCounter === "ownLife" ? board.players[pid].life : effect.setTo
        if (result === undefined || selfSetTo < result) result = selfSetTo
    }
    // handCostSetForPid：手札のカードだけ（両陣営に掛かる＝timedEffect side:"both"）。
    // トラッシュのマジック使用は fromHand:true＋origin:"trash" で来るので、出どころが手札のときだけ
    if (zone === "hand") {
        for (const r of timedPlayerRules(board, pid)) {
            if (r.type === "handCostSetForPid" && (r.color === undefined || cardHasColor(cardData, r.color, "hand")) && (r.cardType === undefined || cardIsType(board, pid, cardData, r.cardType)) && (result === undefined || r.value < result)) result = r.value
            if (r.type === "summonCostSetOnceForPid" && cardData.type === r.cardType && zoneCardNameContains(board, cardData, r.nameContains)) {
                const value = board.players[pid].life
                if (result === undefined || value < result) result = value
            }
        }
    }
    const sources = effectSources(board, pid)
    for (const source of sources) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "costMod" || effect.mode !== "set") continue
            // scope:"self" は「手札にあるこのカード自身」の効果なので、上の cardData.effects の枝だけが扱う。
            // ここで除外しないと、そのカードが**場に出たとたん**（BS10-059は絞り込みを持たないため）
            // あらゆるカードのコストを置換してしまう
            if (effect.scope === "self") continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!entryActive(board, pid, source, effect, sourceLevel)) continue
            if (effect.condition && !costModSetConditionMet(board, pid, effect.condition)) continue
            if (effect.familyFilter !== undefined) {
                if (!cardHasFamily(board, pid, cardData, effect.familyFilter)) continue
            }
            if (effect.keywordFilter !== undefined && !hasKeyword(cardData.cardId, effect.keywordFilter)) continue
            if (effect.colorFilter !== undefined && !cardHasColor(cardData, effect.colorFilter, fromHand ? "hand" : "other")) continue
            if (effect.fromHandOnly && !fromHand) continue
            // F2（BS30-005-1）：zones の絞り。出どころ（手札／デッキ／トラッシュ／それ以外）と照らす。
            // 手札／トラッシュの分は zoneCardCostAs が読んで最後に合流させるので、ここでは
            // デッキ出どころの分と、anyZone 併用の "other"（手元・バースト等）を読む
            if (effect.zones !== undefined) {
                if (zone === "other") {
                    if (effect.anyZone !== true) continue
                } else if (zone !== "deck" || !effect.zones.includes(zone)) continue
            }
            if (effect.costFilter !== undefined && !matchesCostFilter(cardData.cost, effect.costFilter)) continue
            // BS07女帝ペンプレスLv2-3：手札のカード名に「ペンタン」を含むスピリットカードのみ
            if (effect.nameContains !== undefined && !zoneCardNameContains(board, cardData, effect.nameContains)) continue
            if (effect.cardName !== undefined && !zoneCardNameIs(board, cardData, effect.cardName)) continue
            if (effect.cardTypeFilter !== undefined && cardData.type !== effect.cardTypeFilter) continue
            // setToCounter（BS09-067ビッグバンエナジー＝「コストを自分のライフと同じ数にする」）：
            // 固定値でなく、その時点の値を置換後のコストにする
            const setTo =
                effect.setToCounter === "ownLife" ? board.players[pid].life : effect.setTo
            // 複数の置換が同時に効く場合は最も小さい値を採る（決定的にするため。現状そのカードは無い）
            noteCoverage(effect, "costMod")
            if (result === undefined || setTo < result) result = setTo
        }
    }
    // 手札／トラッシュから出すときは、その場所にある間の置換も総コスト決定に合流する
    // （置換後の値からさらに軽減できる既存の順序のまま）
    const readZones: ("hand" | "trash" | "tegamoto")[] = []
    if (zone === "hand" || zone === "trash") readZones.push(zone)
    if (origin === "tegamoto") readZones.push("tegamoto")
    for (const z of readZones) {
        const asZone = zoneCardCostAs(board, pid, cardData, z)
        if (asZone !== undefined && (result === undefined || asZone < result)) result = asZone
    }
    // デッキ・バースト等、上の readZones に乗らない出どころからの召喚でも selfCostAs を効かせる
    if (readZones.length === 0) {
        const selfAs = selfCostAsValue(board, pid, cardData, origin === "deck" ? "deck" : undefined)
        if (selfAs !== undefined && (result === undefined || selfAs < result)) result = selfAs
    }
    return result
}

function handCostDelta(board: Board, pid: PlayerId, cardData: CardData, fromHand: boolean): number {
    if (!fromHand) return 0
    let delta = 0
    for (const r of timedPlayerRules(board, pid)) {
        if (r.type !== "handCostDeltaForPid") continue
        if (r.cardType !== undefined && !cardIsType(board, pid, cardData, r.cardType)) continue
        if (r.cardIds !== undefined && !r.cardIds.includes(cardData.cardId)) continue
        delta += r.amount
    }
    return delta
}

// BS10-092／BS10-X05：この cardData がトラッシュのシンボルでも軽減できるか。
// self（X05：手札にあるカード自身の効果）は effectSources では拾えないので cardData.effects を直接見る。
// ownHand（092：ネクサス）は発生源側の走査で cardType/cardColor の絞り込みを効かせる
// 《継召》(kind:"exTrashReduction")：この cardData がトラッシュのEXシンボルで軽減できるか。
// 効果は「召喚しようとするカード自身」が持っているかで判定する（手札以外＝トラッシュ等から
// コストを支払う召喚でも効く）。手札のカードは effectSources では拾えないため cardData.effects を直接見る
function hasExTrashReduction(board: Board, cardData: CardData): boolean {
    if (trashFrozen(board)) return false
    return !zoneSpiritEffectsDisabled(board, cardData.cardId) && cardData.effects.some((e) => e.kind === "exTrashReduction")
}

// トラッシュのEXシンボル持ちカード（軽減に使える候補）のインデックス一覧。
// 除外で消えるため trashCards から除いた分は数えない
export function exTrashReductionCandidateIndices(board: Board, pid: PlayerId, cardData: CardData): number[] {
    if (!hasExTrashReduction(board, cardData)) return []
    const result: number[] = []
    const trash = board.players[pid].trashCards
    for (let i = 0; i < trash.length; i++) {
        if (trashFrozen(board, pid, trash[i]!)) continue
        if (card(trash[i]!).symbolEx === true || trashCardAsEx(board, pid, i) !== undefined) result.push(i)
    }
    return result
}

// 効果で「シンボル1つをEXシンボルとして扱う」と指定されたトラッシュのカード（26RBS03-X04）。
// 位置ではなく cardId で覚える（指定のあとトラッシュの途中が抜けても外れない）。同じ cardId の写しは区別できないので、
// トラッシュでその cardId の最初の1枚を指定したカードとみなす（記録1件につき1枚）
function trashCardAsEx(board: Board, pid: PlayerId, index: number): Color | undefined {
    const trash = board.players[pid].trashCards
    const id = trash[index]
    const rules = timedPlayerRules(board, pid).filter((r): r is Extract<typeof r, { type: "trashCardAsEx" }> => r.type === "trashCardAsEx" && r.cardId === id)
    const nth = trash.slice(0, index).filter((x) => x === id).length
    return rules[nth]?.color
}

// 除外するトラッシュのカードのEXシンボルの色。もともとEXなら全シンボル、指定で扱うだけなら指定した1つ
export function exSymbolsOfTrashCard(board: Board, pid: PlayerId, index: number): Color[] {
    const data = card(board.players[pid].trashCards[index]!)
    if (data.symbolEx === true) return onlyColors(data.symbol)
    const as = trashCardAsEx(board, pid, index)
    return as === undefined ? [] : [as]
}

// 《継召》のEXシンボル除外軽減の検証とシンボル列の取得（召喚・マジック使用の共通処理）
export function validateExReductionTrash(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    indices: number[],
    selfTrashIndex?: number,
): { error: string } | { symbols: Color[] } {
    const candidates = exTrashReductionCandidateIndices(board, pid, cardData)
    const seen = new Set<number>()
    for (const idx of indices) {
        if (selfTrashIndex !== undefined && idx === selfTrashIndex) return { error: "使用するカード自身は《継召》の軽減に使えません" }
        if (!candidates.includes(idx)) return { error: "指定したトラッシュのカードは《継召》の軽減に使えません" }
        if (seen.has(idx)) return { error: "同じカードを重複して指定しています" }
        seen.add(idx)
    }
    return { symbols: indices.flatMap((idx) => exSymbolsOfTrashCard(board, pid, idx)) }
}

// kind:"selfSummonCost"（手札・手元等のこのカードの召喚コスト注記）のうち、条件を満たす mode のもの。
// viaSoryo 付きは【操霊】での召喚（effectiveCost の viaSoryo 引数）のときだけ有効。from 付きはその領域からの召喚のときだけ有効
function selfSummonCostNotes(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    mode: string,
    viaSoryo: boolean,
    fromOrigin: "hand" | "tegamoto" | "deck" | "trash" | "other" = "hand",
    effectSummon = false,
) {
    if (zoneSpiritEffectsDisabled(board, cardData.cardId)) return []
    return cardData.effects.flatMap((e) => {
        if (e.kind !== "selfSummonCost" || e.mode !== mode) return []
        if (e.from !== undefined && e.from !== fromOrigin) return []
        if (e.mode !== "perOwnNexus") {
            if (e.effectSummonOnly && !effectSummon) return []
            if (e.viaSoryo && !viaSoryo) return []
            if (e.condition && !selfSummonCostConditionMet(board, pid, e.condition)) return []
            if (e.oncePerTurnName && (board.selfSummonCostUsedNames?.[pid] ?? []).includes(cardData.name)) return []
        }
        noteCoverage(e, "selfSummonCost")
        return [e]
    })
}

// 「手札のこのカードを召喚する時、〜なら、コストNにする」が効いているときの N（召喚側が「ターンに1回」の記録に使う）
export function selfSetCost(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    viaSoryo = false,
    opts?: { effectSummon?: boolean; fromOrigin?: "hand" | "tegamoto" | "deck" | "trash" | "other" },
): number | undefined {
    const e = selfSummonCostNotes(board, pid, cardData, "setCost", viaSoryo, opts?.fromOrigin ?? "hand", opts?.effectSummon ?? false)[0]
    return e && e.mode !== "perOwnNexus" ? e.setTo : undefined
}

// 「手札にあるこのカードはコストNとして召喚できる」（任意コスト変更。BS36 五賢龍帝）で選べるコスト値の一覧。
// kind:"grantedOptionalSummonCost"（BSC29-021）は、貸された仮想発生源から手札の「神速」名のスピリットカードへ与える
export function optionalSummonCosts(board: Board, pid: PlayerId, cardData: CardData): number[] {
    if (zoneSpiritEffectsDisabled(board, cardData.cardId)) return []
    const seen = new Set<number>()
    const out: number[] = []
    const add = (setTo: number): void => {
        if (seen.has(setTo)) return
        seen.add(setTo)
        out.push(setTo)
    }
    for (const e of cardData.effects) {
        if (e.kind === "optionalSummonCost") add(e.setTo)
    }
    if (cardData.type === "spirit" && hasShinsokuNamedEffect(cardData.cardId)) {
        for (const source of effectSources(board, pid)) {
            if (!isVirtualSource(source)) continue
            for (const e of card(source.cardId).effects) {
                if (e.kind !== "grantedOptionalSummonCost") continue
                noteCoverage(e, "grantedOptionalSummonCost")
                add(e.setTo)
            }
        }
    }
    return out
}

export function selfMillDeckSpec(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    viaSoryo = false,
    fromOrigin: "hand" | "tegamoto" | "deck" | "trash" | "other" = "hand",
): { maxCount: number; per: number } | null {
    const e = selfSummonCostNotes(board, pid, cardData, "millDeckUpTo", viaSoryo, fromOrigin)[0]
    if (!e || e.mode === "perOwnNexus" || e.maxCount === undefined) return null
    return { maxCount: e.maxCount, per: e.per ?? -1 }
}

function hasTrashSymbolReduction(board: Board, pid: PlayerId, cardData: CardData, viaSoryo = false): CardType[] | "all" | null {
    // お互いのトラッシュの凍結（PX19）の間は、トラッシュのシンボルで軽減できない（2026-10-31 ユーザー確認）
    if (trashFrozen(board)) return null
    let allowed: CardType[] | null = null
    const addTypes = (types: CardType[] | undefined): "all" | void => {
        if (types === undefined) return "all"
        if (allowed === null) allowed = [...types]
        else for (const t of types) if (!allowed.includes(t)) allowed.push(t)
    }
    const selfEntry = zoneSpiritEffectsDisabled(board, cardData.cardId) ? undefined : cardData.effects.find((e) => e.kind === "trashSymbolReduction" && e.scope === "self")
    if (selfEntry && selfEntry.kind === "trashSymbolReduction") {
        noteCoverage(selfEntry, "trashSymbolReduction")
        if (addTypes(selfEntry.trashCardTypes) === "all") return "all"
    }
    if (selfSummonCostNotes(board, pid, cardData, "trashSymbols", viaSoryo).length > 0) return "all"
    for (const source of effectSources(board, pid)) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "trashSymbolReduction" || effect.scope !== "ownHand") continue
            if (!entryActive(board, pid, source, effect, sourceLevel)) continue
            if (effect.cardType !== undefined && !cardIsType(board, pid, cardData, effect.cardType)) continue
            if (effect.cardColor !== undefined && !cardHasColor(cardData, effect.cardColor, "hand")) continue
            noteCoverage(effect, "trashSymbolReduction")
            if (addTypes(effect.trashCardTypes) === "all") return "all"
        }
    }
    return allowed
}

// 軽減後の実コスト（フィールドの一致シンボル数だけ軽減、軽減シンボル数が上限）に
// costMod（例: ルビーの太陽の白カード+1コスト）を加算した実コスト。
// reductionGrant（ペンタン／天使バーチュ）で付与された軽減シンボルは cardData.reduction に連結してから計算する。
// noReductionOpponent（イワトビペンタン）が有効なマジックは軽減シンボルによる軽減自体ができない
// F52B-20（BS52-X08 Lv2【神域】）＋ F54B-10（BS54-021・BS55-011 自己軽減充足）：指定条件のカードを召喚/配置/使用するとき、色・種別を問わず軽減シンボルを満たす数
function reductionFillTotal(board: Board, pid: PlayerId, cardData: CardData, mode: "summon" | "deploy" | "magic", fromHand: boolean, viaShinsoku: boolean): number {
    let total = 0
    const seen = new Set<string>()
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "reductionFill" || effect.scope !== undefined) continue
            if (!effect.on.includes(mode)) continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (!cardMatchesSummonPick(cardData, effect.pick, board, pid)) continue
            if (effect.uniqueByName) {
                const key = `${card(source.cardId).name}:${effect.id}`
                if (seen.has(key)) continue
                seen.add(key)
            }
            noteCoverage(effect, "reductionFill")
            total += effect.count
        }
    }
    if (mode === "summon" && !zoneSpiritEffectsDisabled(board, cardData.cardId)) {
        for (const effect of cardData.effects) {
            if (effect.kind !== "reductionFill" || effect.scope !== "self") continue
            if (effect.from === "hand" && !fromHand) continue
            if (effect.via === "soku" && !viaShinsoku) continue
            if (!inPhaseTurn(board, pid, effect.phaseTurn)) continue
            if (!checkAuraCondition(board, pid, effect.condition)) continue
            noteCoverage(effect, "reductionFill")
            total += effect.count
        }
    }
    return total
}

// F54A-12（BS54-TX01）：指定条件（OR配列）のカードの召喚/配置/使用時に、指定色の軽減シンボルだけを count 個満たす柔軟単位を返す
function reductionFillColorUnits(board: Board, pid: PlayerId, cardData: CardData, mode: "summon" | "deploy" | "magic"): SymbolMark[][] {
    const units: SymbolMark[][] = []
    const seen = new Set<string>()
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "reductionFill" || effect.scope !== "colored") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (!effect.targets.some((t) => t.on.includes(mode) && cardMatchesSummonPick(cardData, t.pick, board, pid))) continue
            if (effect.uniqueByName) {
                const key = `${card(source.cardId).name}:${effect.id}`
                if (seen.has(key)) continue
                seen.add(key)
            }
            noteCoverage(effect, "reductionFill")
            for (let i = 0; i < effect.count; i++) units.push([...effect.colors])
        }
    }
    return units
}

// kind:"symbolWhenSummoning"（26系RDB01-030「自分がコスト7以上で【イエローライズ】を持つスピリットカードを召喚する時、
// このスピリットに黄シンボル1つを追加する」）。召喚するカードによって変わるので、盤面のシンボルでなく軽減計算で足す
// 召喚するカードに対して有効な symbolWhenSummoning エントリ（件数は count×追加先の数）
function activeSummoningSymbolEffects(board: Board, pid: PlayerId, cardData: CardData, fromHand = true, mode: "summon" | "deploy" | "change" | "magic" = "summon"): {
    bonuses: { color: Color | "ultimate" | "summoned" | Color[]; n: number }[]
    extraUnits: SymbolMark[][]
    excludeIds: Set<string>
} {
    const bonuses: { color: Color | "ultimate" | "summoned" | Color[]; n: number }[] = []
    const extraUnits: SymbolMark[][] = []
    const excludeIds = new Set<string>()
    if (mode === "deploy") {
        if (cardData.type !== "nexus") return { bonuses, extraUnits, excludeIds }
    } else if (mode !== "magic" && cardData.type !== "spirit" && cardData.type !== "brave" && cardData.type !== "ultimate") {
        return { bonuses, extraUnits, excludeIds }
    }
    // BS29-070【スピリットソウル】無効化（suppressSpiritSoul）：両陣営の発生源を見て、有効な上限の最大値を取る。
    // 上限以下のコストのスピリットの symbolWhenSummoning は「無いものとして扱う」（Q22651。自分の側にも効く）
    let suppressMax: number | undefined
    hasGlobalConstraint(board, "suppressSpiritSoul", (effect) => {
        if (effect.constraint.type === "suppressSpiritSoul") {
            suppressMax = Math.max(suppressMax ?? 0, effect.constraint.maxCost)
        }
        return false
    })
    const forSummonArg: boolean | "change" = mode === "change" ? "change" : mode === "summon" || mode === "deploy"
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "symbolWhenSummoning") continue
            if (!effect.on.includes(mode)) continue
            if (suppressMax !== undefined && effect.perOwnFieldMagics === undefined && instKind(source) === "spirit" && instBaseCost(source) <= suppressMax) continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (effect.fromHandOnly && !fromHand) continue
            if (effect.phaseTurn !== undefined && !inPhaseTurn(board, pid, effect.phaseTurn)) continue
            if (effect.team !== undefined && !cardHasTeam(cardData, effect.team)) continue
            if (effect.minCost !== undefined && cardData.cost < effect.minCost) continue
            // pick.cardType を書かないエントリは従来どおりスピリットだけ（ブレイヴ・アルティメットへ効かせるには cardType を明示する。changePick 指定の【チェンジ】使用時はカード種別を問わない）
            const activePick = mode === "change" && effect.changePick !== undefined ? effect.changePick : effect.pick
            if (mode !== "magic" && mode !== "deploy" && cardData.type !== "spirit" && !(activePick?.cardType !== undefined || activePick?.anyOf !== undefined) && !(mode === "change" && effect.changePick !== undefined)) continue
            if (activePick && !cardMatchesSummonPick(cardData, activePick, board, pid)) continue
            if (effect.opponentSpiritVanishedThisTurn && board.spiritVanishedThisTurn?.[pid === "p1" ? "p2" : "p1"] !== true) continue
            noteCoverage(effect, "symbolWhenSummoning")
            if (effect.mode === "alsoColors") {
                // 自身のシンボルを指定色としても扱う（総数は増えない。BS42-081-1・CB06-075-1）
                excludeIds.add(source.instanceId)
                const extra: SymbolMark[] = effect.color === "summoned" ? [...cardData.colors] : Array.isArray(effect.color) ? effect.color : [effect.color]
                for (const unit of symbolUnitsForInstance(source, forSummonArg, cardData)) {
                    extraUnits.push([...new Set([...unit, ...extra])])
                }
                continue
            }
            if (effect.mode === "replace") {
                // 自身の元のシンボルを数えず、指定シンボルへ置き換える（BS42-038-1）
                excludeIds.add(source.instanceId)
            }
            const toCost = effect.toOwnSpiritsCost
            const toFamily = effect.toOwnSpiritsFamily
            const targets = effect.perOwnFieldMagics !== undefined
                ? countOwnFieldMagicsByPick(board, pid, effect.perOwnFieldMagics)
                : effect.alsoToOwnName !== undefined
                ? new Set([
                      source.instanceId,
                      ...battlers(board.players[pid]).filter((s) => cardNameIs(s, effect.alsoToOwnName!)).map((s) => s.instanceId),
                      ...nexusInstances(board.players[pid]).filter((s) => cardNameIs(s, effect.alsoToOwnName!)).map((s) => s.instanceId),
                  ]).size
                : toCost === undefined && toFamily === undefined ? 1
                : board.players[pid].field.spirits.filter((s) =>
                    (toCost === undefined || instMatchesCostFilter(s, { in: [toCost] })) &&
                    (toFamily === undefined || matchesFamilyFilter(board, pid, s, toFamily))).length
            for (const c of effect.addColors ?? [effect.color]) bonuses.push({ color: c, n: (effect.count ?? 1) * targets })
        }
    }
    // 付与された【スピリットソウル】（keywordGrant keyword:"spiritSoul"。P16-13）：アルティメット召喚時だけ、
    // 付与先スピリット1体につき色ごとにシンボル1つ。無効化（suppressSpiritSoul）は付与先のコストで見る
    if (mode === "summon" && cardData.type === "ultimate") {
        for (const inst of board.players[pid].field.spirits) {
            if (suppressMax !== undefined && instBaseCost(inst) <= suppressMax) continue
            for (const color of grantedSpiritSoulColors(board, pid, inst)) {
                bonuses.push({ color, n: 1 })
            }
        }
    }
    // kind:"symbolWhenSummoningSelf"（BS45-X02 魔界七将デストロードRV・BS50-036 槍騎士グラントビート）：
    // このカード自身が召喚されるとき、条件に合う自分のスピリットすべてに指定色のシンボルを追加する
    if (mode === "summon") {
        for (const effect of cardData.effects) {
            if (effect.kind !== "symbolWhenSummoningSelf") continue
            if (effect.fromHandOnly === true && !fromHand) continue
            const targets = board.players[pid].field.spirits.filter((s) => {
                if (excludeIds.has(s.instanceId) || isSymbolFixed(s, true, cardData)) return false
                return "family" in effect.target
                    ? matchesFamilyFilter(board, pid, s, effect.target.family)
                    : cardNameContains(s, effect.target.nameContains)
            }).length
            if (targets === 0) continue
            noteCoverage(effect, "symbolWhenSummoningSelf")
            bonuses.push({ color: effect.color, n: effect.count * targets })
        }
    }
    return { bonuses, extraUnits, excludeIds }
}

// color:"summoned"：追加するシンボル1つ1つが、召喚するカードの色のどれとしても数えられる（多色でも総数は増えない。SD24-007・2026-11-29 ユーザー確認）
// color:Color[]：追加するシンボル1つが、配列のどれか1色として使える（Q5060。BS28-037）。1つのユニットは赤か黄のどちらか1色にだけ使う
function summonedColorUnitsFrom(bonuses: { color: Color | "ultimate" | "summoned" | Color[]; n: number }[], cardData: CardData): SymbolMark[][] {
    const units: SymbolMark[][] = []
    for (const e of bonuses) {
        if (e.color === "summoned") for (let i = 0; i < e.n; i++) units.push([...cardData.colors])
        else if (Array.isArray(e.color)) for (let i = 0; i < e.n; i++) units.push([...e.color])
    }
    return units
}

function ownFamilySpiritCostAdjust(board: Board, pid: PlayerId, cardData: CardData, viaSoryo: boolean, fromOrigin: "hand" | "tegamoto" | "deck" | "trash" | "other"): number {
    let total = 0
    for (const e of selfSummonCostNotes(board, pid, cardData, "perOwnFamilySpirit", viaSoryo, fromOrigin)) {
        if (e.mode === "perOwnNexus") continue
        const n = countedSpirits(board.players[pid]).filter((s) => matchesFamilyFilter(board, pid, s, e.family!)).length
        const raw = (e.per ?? 0) * n
        total += e.maxTotal === undefined ? raw : Math.sign(raw) * Math.min(Math.abs(raw), e.maxTotal)
    }
    for (const e of selfSummonCostNotes(board, pid, cardData, "perOwnCount", viaSoryo, fromOrigin)) {
        const raw = (e.per ?? 0) * boardCountOf(board, pid)
        total += e.maxTotal === undefined ? raw : Math.sign(raw) * Math.min(Math.abs(raw), e.maxTotal)
    }
    for (const e of selfSummonCostNotes(board, pid, cardData, "perAllFieldCards", viaSoryo, fromOrigin)) {
        if (e.mode === "perOwnNexus") continue
        const n = e.side === "both" ? countAllFieldCards(board, "p1") + countAllFieldCards(board, "p2") : countAllFieldCards(board, pid)
        const raw = (e.per ?? 0) * n
        total += e.maxTotal === undefined ? raw : Math.sign(raw) * Math.min(Math.abs(raw), e.maxTotal)
    }
    for (const e of selfSummonCostNotes(board, pid, cardData, "perOwnTrashCards", viaSoryo, fromOrigin)) {
        if (e.mode === "perOwnNexus") continue
        const n = board.players[pid].trashCards.filter((id) => {
            const c = card(id)
            if (e.familyAll !== undefined && !e.familyAll.every((f) => cardHasFamily(board, pid, c, f))) return false
            if (e.family !== undefined) {
                const fams = Array.isArray(e.family) ? e.family : [e.family]
                if (!fams.some((f) => cardHasFamily(board, pid, c, f))) return false
            }
            return true
        }).length
        const raw = (e.per ?? 0) * n
        total += e.maxTotal === undefined ? raw : Math.sign(raw) * Math.min(Math.abs(raw), e.maxTotal)
    }
    for (const e of selfSummonCostNotes(board, pid, cardData, "perOwnNexus", viaSoryo, fromOrigin)) {
        if (e.mode !== "perOwnNexus") continue
        const n = countNexusesWeighted(board, pid, (inst) => matchesTarget(board, pid, inst, e.nexusFilter), cardData.type)
        const raw = e.per * n
        total += Math.sign(raw) * Math.min(Math.abs(raw), e.maxTotal)
    }
    return total
}

export function effectiveCost(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    ignoreFreeGrant = false,
    // 《継召》(kind:"exTrashReduction")：除外したトラッシュのEXシンボル持ちカードのシンボル列。
    // 呼び出し側（summon アクション）が検証済みの値を渡す。軽減シンボルと同じ色だけが軽減に使え、
    // 軽減シンボル数の上限内で有効（赤軽減なら赤のEXシンボルでしか軽減できない）
    exReductionSymbols: Color[] = [],
    viaSoryo = false, // 【操霊】による召喚か（kind:"selfSummonCost" の viaSoryo 用）
    // 手札以外（トラッシュの【不死】・デッキ・バースト等）から出すときは false。既定は手札
    fromHand = true,
    forceFullReduction = false, // 「軽減をすべて満たしたものとして扱う」（kind:"summonPayOff" treatAs:"fullReduction"）
    origin?: "deck" | "trash" | "tegamoto" | "tegamotoFaceDown", // 出どころ（F2 の "deck"・F6 の "trash"・F46 の "tegamoto"・BS48 の "tegamotoFaceDown"）。costSetOverride へは deck/trash のみ渡す
    costOverride?: number, // 総コストの置き換え（「コスト◯として召喚できる」。BS30-X02-1）。costMod mode:"set" と同じく①総コスト決定の値で、軽減はさらに効く
    asMagic?: boolean, // N3：スピリットカードをマジックとして使用するときのコスト計算なら true（省略時は cardData.type === "magic"）
    effectSummon = false,
    millDeckCount = 0,
    effectSourceColors?: readonly Color[],
    suppCtx?: SummonSuppressionContext,
    flashTrashExcludeCount = 0,
    viaShinsoku = false,
    excludeSymbolIds?: ReadonlySet<string>,
): number {
    const isMagicUse = asMagic ?? cardData.type === "magic"
    // マジック無償化（薔薇人バロッサ）：相手フィールドに noFreeCastOpponent（力奪う凱旋門Lv2）が
    // なければコスト0（costModも無視。他の軽減とは独立した完全無償化）。
    // ignoreFreeGrant は「無償で使えるが**あえてコストを払う**」を選んだとき（2026-08-15 ユーザー確認）。
    // 無償化の枠が1枚きりのカード（大天使イスフィール）で枠を温存する余地があるため、使用時に選ばせる
    if (
        !ignoreFreeGrant &&
        isMagicUse &&
        origin !== "tegamotoFaceDown" &&
        hasMagicFreeGrant(board, pid, cardData, !fromHand, fromHand && origin === undefined) &&
        !hasMagicRestriction(board, pid, "noFreeCastOpponent")
    ) {
        return 0
    }
    // 支払いの順序は「①総コスト決定 → ②軽減シンボル適用 → ③余分コスト適用」（バトスピ Wiki）。
    // コスト置換（BS05パントマイスター／ゴッドスピード等「コストを◯にする」）は①で総コストを決めるだけなので、
    // **置換したコストからさらに軽減できる**（2026-09-16 ユーザー確定。以前は置換すると軽減を一切適用しなかった）
    // 軽減の前に足すコスト増（beforeReduction:true。「コスト+1する」＝軽減で打ち消せる。BS15共通器：虚神）
    // 手元から使うマジックは呼び出し元ごとに origin が揺れる（fromHand:false で origin 無しがある）ので、ここで1回だけ手元と見なす
    const zoneOrigin = origin ?? (isMagicUse && !fromHand ? "tegamoto" : undefined)
    const setOrigin = zoneOrigin
    const flashZone = origin === "tegamoto" ? "tegamoto" : "hand"
    // flashSummonFromHand payment:"free"（BS35-033）：召喚コストは0だが余分コスト（螺旋の塔等）は払う（確定規則133行）
    if (fromHand && !isMagicUse && (origin === undefined || origin === "tegamoto") && isFlashFreeSummon(board, pid, cardData.cardId, flashZone)) {
        return summonSurcharge(board, pid, cardData, false, [], suppCtx)
    }
    const flashFixedCost = fromHand && !isMagicUse && (origin === undefined || origin === "tegamoto") ? flashSummonFixedCost(board, pid, cardData.cardId, flashZone) : undefined
    if (flashFixedCost !== undefined) {
        return flashFixedCost + summonSurcharge(board, pid, cardData, false, [], suppCtx)
    }
    // flashSummonFromHand ownCost（【武力介入】Q1235〜Q1239）：総コスト・軽減シンボルは効果独自の値で計算し、
    // 手札のカードのコスト・軽減変更効果は受けない（Q1236）。カードのコストを見る条件（BS08-062 等）は本来のコストで見る（Q1239）
    const flashOwnCost = fromHand && !isMagicUse && !effectSummon && (origin === undefined || origin === "tegamoto") ? flashSummonOwnCost(board, pid, cardData.cardId, flashZone) : undefined
    const flashCostAs = fromHand && !isMagicUse && (origin === undefined || origin === "tegamoto") ? flashSummonCostAs(board, pid, cardData, flashZone) : undefined
    const replaceOverride = costReplaceOverride(board, pid, cardData, fromHand, setOrigin)
    const baseCost = Math.max(0, (costOverride ?? flashCostAs ?? selfSetCost(board, pid, cardData, viaSoryo, { effectSummon, fromOrigin: origin === "tegamotoFaceDown" ? "other" : origin ?? (fromHand ? "hand" : "other") }) ?? replaceOverride?.cost ?? costSetOverride(board, pid, cardData, fromHand, setOrigin) ?? cardData.cost) + handCostDelta(board, pid, cardData, fromHand && origin === undefined))
    // トラッシュから使うマジックは fromHand:true で origin:"trash" が来るため、出どころを優先する
    const zone = zoneOrigin === "tegamotoFaceDown" ? "other" : zoneOrigin ?? (fromHand ? "hand" : "other")
    const millSpec = millDeckCount > 0 ? selfMillDeckSpec(board, pid, cardData, viaSoryo, zone) : null
    const millAdjust = millSpec ? millDeckCount * millSpec.per : 0
    const flashTrashExcludeAdjust =
        fromHand && !isMagicUse && (origin === undefined || origin === "tegamoto") && flashTrashExcludeCount > 0
            ? flashSummonTrashExcludeCostDelta(board, pid, cardData.cardId, flashTrashExcludeCount, flashZone)
            : 0
    const totalCost = flashOwnCost !== undefined ? flashOwnCost.total : Math.max(0, baseCost + costModTotal(board, pid, cardData, true, zone, isMagicUse, effectSummon) + ownFamilySpiritCostAdjust(board, pid, cardData, viaSoryo, zone) + millAdjust + flashTrashExcludeAdjust)
    let base: number
    {
        // handReductionVoidForPid（BS19-078「相手の手札にある〜」）：該当カードの軽減シンボルすべてを
        // 無いものとして扱う（消去）。文言どおり手札のカードだけが対象なので、fromHand のときだけ効く
        // （トラッシュの【不死】やデッキ・バーストから出すときは消えない）
        const handVoid = fromHand
            ? timedPlayerRules(board, pid).find(
                  (c) =>
                      c.type === "handReductionVoidForPid" &&
                      (c.cardType === undefined || cardIsType(board, pid, cardData, c.cardType)) &&
                      (c.keywordExclude === undefined || !cardData.effects.some((e) => (e as { keyword?: Keyword }).keyword === c.keywordExclude)),
              )
            : undefined
        // handReductionColorAsForPid（BS12-042ヒノキ・ゴレムLv1）：このターンの間、手札にある該当カード種別の
        // 軽減シンボルすべてを指定色1色として扱う（printed reduction の色を置き換え。件数は変えない）
        const handColorOverride = timedPlayerRules(board, pid).find(
            (c) => c.type === "handReductionColorAsForPid" && cardIsType(board, pid, cardData, c.cardType),
        )
        const printedReduction = replaceOverride?.reduction ?? cardData.reduction
        const baseReduction =
            handColorOverride?.type === "handReductionColorAsForPid"
                ? printedReduction.map(() => handColorOverride.color)
                : printedReduction
        const grantedReduction = reductionGrantSymbols(board, pid, cardData, fromHand)
        // handReductionVoidForPid（BS19-078）と handReductionVoid（BS29-069「お互いの手札にある〜」）：
        // 該当カードの軽減シンボルを無いものとして扱う。印刷だけでなく、効果で付与された軽減シンボルも
        // 対象（2026-12-09 ユーザー確認）。どちらも手札のカードだけに効くので fromHand のときだけ。
        // handReductionVoid は excludeSymbols にある色だけを残す（白/青は残る）。両方掛かれば両方落とす
        const voidKept = fromHand ? handReductionVoidFor(board, cardData, pid, suppCtx) : null
        const reductionColors = flashOwnCost !== undefined
            ? flashOwnCost.reduction
            : (handVoid ? [] : [...baseReduction, ...grantedReduction.extra]).filter(
                  (s) => voidKept === null || voidKept.includes(s),
              )
        const reductionBlocked =
            (isMagicUse && hasMagicRestriction(board, pid, "noReductionOpponent")) ||
            // 器AZ：発生源の持ち主の相手は、ネクサス配置時に軽減シンボルによる軽減ができない（BS13-069）
            (cardData.type === "nexus" && hasMagicRestriction(board, pid, "noReductionOpponentNexus")) ||
            // BS44-X06【闇奥義・天獄】：相手はすべてのカードのコストを軽減できない（手札保護があれば軽減できる Q7290）
            hasMagicRestriction(board, pid, "noReductionOpponentAll", fromHand)
        // 軽減シンボルは**色ごとに**、その色のフィールドシンボル数までしか適用されない。
        // 全体を1つの集合として数えると、混色の軽減（BS05-X19 聖皇ジークフリーデン＝赤3白3）で
        // 赤シンボルだけを大量に並べたときに白の軽減まで払えてしまい、過剰に軽減される
        // （コスト9が3になる。正しくは6）。単色カードは軽減シンボルが1色なので結果は従来と同じ
        // noReductionBySummonCost（BS08超時空重力炉）：コストがmaxCost以下のスピリットカードを
        // 召喚するとき、軽減シンボルによる軽減が一切できなくなる（**カード静的なコスト**で判定）
        const reductionBlockedBySummonCost =
            !isMagicUse && noReductionBySummonCost(board, cardData.cost, pid, cardData, suppCtx, fromHand)
        let reduction = 0
        if (!reductionBlocked && !reductionBlockedBySummonCost) {
            // BS10-092／BS10-X05：フィールドのシンボルに加え、自分のトラッシュにあるカードのシンボルでも
            // 軽減できる（ループの外で1回だけ判定し、色ごとには呼ばない）
            const withTrash = hasTrashSymbolReduction(board, pid, cardData, viaSoryo)
            const fullReduction = flashOwnCost === undefined && (forceFullReduction || selfSummonCostNotes(board, pid, cardData, "fullReduction", viaSoryo).length > 0)
            const alsoEntries = flashOwnCost === undefined && fromHand ? reductionAlsoColors(board, pid, cardData) : []
            const alsoColors: (Color | "ultimate")[] = alsoEntries.map((e) => e.color)
            // 極・神の枠はそのシンボルと、シンボルを足す効果だけで埋まる（トラッシュ・《継召》は色のシンボルだけ）
            const fromHandExact = fromHand && origin === undefined
            const symMode = isMagicUse ? "magic" : cardData.type === "nexus" ? "deploy" : "summon"
            const symFx = activeSummoningSymbolEffects(board, pid, cardData, fromHandExact, symMode)
            const excludeIds =
                symFx.excludeIds.size > 0 && excludeSymbolIds !== undefined && excludeSymbolIds.size > 0
                    ? new Set([...symFx.excludeIds, ...excludeSymbolIds])
                    : symFx.excludeIds.size > 0
                      ? symFx.excludeIds
                      : excludeSymbolIds !== undefined && excludeSymbolIds.size > 0
                        ? excludeSymbolIds
                        : undefined
            const useKeyword = flashOwnCost !== undefined ? flashSummonKeyword(board, pid, cardData.cardId, flashZone) : undefined
            const bonusOf = (color: SymbolMark): number => symFx.bonuses.reduce((n, e) => (e.color === color ? n + e.n : n), 0)
            const haveOf = (color: SymbolMark): number =>
                color === "ultimate" || color === "god"
                    ? countSymbols(board.players[pid], [color], true, true, cardData, excludeIds, useKeyword) +
                      bonusOf(color)
                    : countSymbols(board.players[pid], [color], true, true, cardData, excludeIds, useKeyword) +
                      (withTrash !== null ? countTrashSymbols(board.players[pid], [color], withTrash === "all" ? undefined : withTrash) : 0) +
                      // 《継召》：除外したカードのシンボルのうち、この色に一致するものだけ軽減に加算する
                      exReductionSymbols.filter((c) => c === color).length +
                      bonusOf(color)
            if (fullReduction) {
                reduction += reductionColors.length
            } else {
                const units: SymbolMark[][] = [
                    ...flexibleSymbolUnits(board.players[pid], true, cardData, excludeIds, useKeyword),
                    ...symFx.extraUnits,
                    ...summonedColorUnitsFrom(symFx.bonuses, cardData),
                    ...(flashOwnCost === undefined ? reductionFillColorUnits(board, pid, cardData, symMode) : []),
                ]
                for (const color of new Set([...reductionColors, ...alsoColors])) {
                    // cap（BS25-064）：この色のシンボルで満たせるのは cap つまで（発生源の数が上限）
                    const cap = alsoEntries.find((e) => e.color === color && e.cap !== undefined)?.cap
                    const avail = haveOf(color)
                    for (let i = cap === undefined ? avail : Math.min(cap, avail); i > 0; i--) units.push([color])
                }
                // fromSymbol（BS25-064「軽減シンボル[赤]1つを」）：その色の軽減シンボルだけを color でも満たせる
                const alsoFor = (demand: SymbolMark): SymbolMark[] => alsoEntries.filter((e) => e.fromSymbol === undefined || e.fromSymbol === demand).map((e) => e.color)
                reduction += maxReductionMatch(reductionColors, alsoFor, units)
            }
            // 相手のリザーブのコア1個につき、色を問わず軽減シンボル1つを満たせる（満たしていない分が上限）
            if (flashOwnCost === undefined && !fullReduction && selfSummonCostNotes(board, pid, cardData, "perOppReserveCore", viaSoryo).length > 0) {
                reduction += Math.min(reductionColors.length - reduction, board.players[pid === "p1" ? "p2" : "p1"].reserve)
            }
            // F52B-20（BS52-X08 Lv2【神域】）＋ F54B-10（自己軽減充足）：色・種別を問わず軽減シンボルを指定個数満たす（満たしていない分が上限）
            if (flashOwnCost === undefined && !fullReduction) {
                const fill = reductionFillTotal(board, pid, cardData, symMode, fromHand && origin === undefined, viaShinsoku)
                if (fill > 0) reduction += Math.min(reductionColors.length - reduction, fill)
            }
        }
        base = Math.max(totalCost - reduction, 0)
    }
    // SD02-013 転召の祭壇Lv1-2：相手フィールドの発生源が、条件を満たすスピリットカードの召喚に
    // 追加コストを課す（「1コスト余分に支払わなければならない」）。軽減の後に足す
    return Math.max(
        base +
            (flashOwnCost !== undefined ? 0 : costModTotal(board, pid, cardData, false, zone, isMagicUse, effectSummon, suppCtx)) +
            (isMagicUse ? costModSurcharge(board, pid, cardData, true, effectSummon, suppCtx) : summonSurcharge(board, pid, cardData, effectSummon, effectSourceColors ?? [], suppCtx)) +
            opponentMagicCostIncrease(board, pid, cardData, isMagicUse),
        0,
    )
}

// 効果によるマジックの固定コスト支払い（軽減不可・余分コストは加算。F54B-14・BS54-047）
export function fixedMagicCost(board: Board, pid: PlayerId, cardData: CardData, fixed: number): number {
    return Math.max(
        0,
        Math.max(0, fixed) + costModSurcharge(board, pid, cardData, true, true, undefined) + opponentMagicCostIncrease(board, pid, cardData, true),
    )
}

// 本来のコストを支払って召喚するか（BS36 五賢龍帝 Q5864・Q5870・Q5871、BS37-XX01 Q6084）。
// 通常の軽減シンボル・《彷徨う天空寺院》の代替疲労は許可し、コスト変更（setCost・costMod・handCostDelta・millDeck 等）・無償召喚は除外する
export function isOriginalSummonCost(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    opts?: {
        exReductionSymbols?: Color[]
        viaSoryo?: boolean
        fromHand?: boolean
        forceFullReduction?: boolean
        origin?: "deck" | "trash" | "tegamoto" | "tegamotoFaceDown"
        costOverride?: number
        effectSummon?: boolean
        millDeckCount?: number
    },
): boolean {
    const viaSoryo = opts?.viaSoryo ?? false
    const fromHand = opts?.fromHand ?? true
    const origin = opts?.origin
    const costOverride = opts?.costOverride
    const effectSummon = opts?.effectSummon ?? false
    const millDeckCount = opts?.millDeckCount ?? 0
    if (costOverride !== undefined || millDeckCount > 0) return false
    const flashZone = origin === "tegamoto" ? "tegamoto" : "hand"
    if (fromHand && (origin === undefined || origin === "tegamoto") && (isFlashFreeSummon(board, pid, cardData.cardId, flashZone) || flashSummonFixedCost(board, pid, cardData.cardId, flashZone) !== undefined || flashSummonOwnCost(board, pid, cardData.cardId, flashZone) !== undefined)) return false
    const setOrigin = origin
    const flashCostAs = fromHand && (origin === undefined || origin === "tegamoto") ? flashSummonCostAs(board, pid, cardData, flashZone) : undefined
    if (flashCostAs !== undefined || selfSetCost(board, pid, cardData, viaSoryo, { effectSummon, fromOrigin: origin === "tegamotoFaceDown" ? "other" : origin ?? (fromHand ? "hand" : "other") }) !== undefined || costReplaceOverride(board, pid, cardData, fromHand, setOrigin) !== undefined || costSetOverride(board, pid, cardData, fromHand, setOrigin) !== undefined) return false
    if (handCostDelta(board, pid, cardData, fromHand && origin === undefined) !== 0) return false
    const zone = origin === "tegamotoFaceDown" ? "other" : origin ?? (fromHand ? "hand" : "other")
    if (costModTotal(board, pid, cardData, true, zone, false, effectSummon) !== 0) return false
    if (ownFamilySpiritCostAdjust(board, pid, cardData, viaSoryo, zone) !== 0) return false
    if (costModTotal(board, pid, cardData, false, zone, false, effectSummon) !== 0) return false
    return true
}

// 【アクセル】・【チェンジ】など手札からコストを払って使う効果の実効コスト（Q1001・Q1005・FCB06-1/5）。
// 手札のカードのコストや軽減を変える効果は掛けず、場の自分のシンボルと該当キーワード向け効果だけで計算する
export function handAbilityEffectiveCost(
    board: Board,
    pid: PlayerId,
    pay: number,
    reduction: SymbolMark[],
    cardData: CardData,
    zone: AccelZone = "hand",
    keyword: HandAbilityKeyword = "accel",
): number {
    const surcharge = keyword === "accel" ? accelSurcharge(board, pid, cardData, zone) : 0
    if (keyword === "accel" && findAccelFreeGrant(board, pid, cardData, zone) !== null) return surcharge
    const replaced = accelCostReplace(board, pid, cardData, zone, keyword)
    if (replaced !== null) {
        pay = replaced.cost
        reduction = replaced.reduction
    }
    const accelAfterMod = keyword === "accel" ? accelSurcharge(board, pid, cardData, zone, false, false) : 0
    pay = Math.max(0, pay + accelCostModTotal(board, pid, cardData, zone, keyword) + (keyword === "accel" ? accelSurcharge(board, pid, cardData, zone, true, false) : 0))
    if (reduction.length === 0) return Math.max(0, pay + accelAfterMod) + surcharge
    if (hasHandAbilityFullReduction(board, pid, cardData, zone, keyword, accelCostModMatches)) return Math.max(0, Math.max(0, pay - reduction.length) + accelAfterMod) + surcharge
    const forSummon: boolean | "change" = keyword === "change" ? "change" : true
    const symFx = keyword === "change" ? activeSummoningSymbolEffects(board, pid, cardData, zone === "hand", "change") : null
    const ex = symFx && symFx.excludeIds.size > 0 ? symFx.excludeIds : undefined
    const units: SymbolMark[][] = [...flexibleSymbolUnits(board.players[pid], forSummon, cardData, ex), ...(symFx?.extraUnits ?? []), ...(symFx ? summonedColorUnitsFrom(symFx.bonuses, cardData) : [])]
    // 「このカード/【アクセル】の軽減シンボルは〜としても扱う」（BS48-XX01）、「このカードの【チェンジ】の軽減シンボルは〜としても扱う」（F0911-26・CB09-XX01-1）
    const abilityAlsoEffects = cardData.effects.filter(
        (e) =>
            e.kind === "reductionAlsoColor" &&
            e.scope === "self" &&
            ((keyword === "accel" && e.accelAlso === true) || (keyword === "change" && e.on?.includes("change") === true)),
    )
    const abilityAlsoColors: Color[] = abilityAlsoEffects.flatMap((e) => (e.kind === "reductionAlsoColor" ? (e.colors ?? []) : []))
    for (const e of abilityAlsoEffects) noteCoverage(e, "reductionAlsoColor")
    for (const color of new Set([...reduction, ...abilityAlsoColors])) for (let i = countSymbols(board.players[pid], [color], forSummon, true, cardData, ex) + (symFx ? symFx.bonuses.reduce((n, e) => (e.color === color ? n + e.n : n), 0) : 0); i > 0; i--) units.push([color])
    return Math.max(0, Math.max(0, pay - maxReductionMatch(reduction, () => abilityAlsoColors, units)) + accelAfterMod) + surcharge
}

// 召喚する時点のカードのコスト（軽減シンボルを当てる前の総コスト。effectiveCost の totalCost と同じ段）。
// 「コストN以下の〜を召喚できない」は印刷コストでなくこの値で比べる（BS33-004-1。Q5500：トラッシュで
// コスト3として扱う印刷6は召喚できない）。軽減後の支払い額や余分コスト（surcharge）はカードのコストではない
export function currentSummonCost(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    from: "hand" | "trash" | "deck" | "other" = "hand",
    costOverride?: number,
): number {
    const origin = from === "trash" || from === "deck" ? from : undefined
    const flashCostAs = from === "hand" ? flashSummonCostAs(board, pid, cardData) : undefined
    const baseCost = Math.max(0, (costOverride ?? flashCostAs ?? selfSetCost(board, pid, cardData) ?? costReplaceOverride(board, pid, cardData, from === "hand", origin)?.cost ?? costSetOverride(board, pid, cardData, from === "hand", origin) ?? cardData.cost) + handCostDelta(board, pid, cardData, from === "hand"))
    return Math.max(0, baseCost + costModTotal(board, pid, cardData, true, from, false) + ownFamilySpiritCostAdjust(board, pid, cardData, false, from))
}

// cantSummonByCostForPid に掛かるか。掛かるなら理由、掛からなければ null。
// chosenCost：召喚時に選んでコストを下げる効果（BS33-019 のデッキ破棄で-1等）で決まった値。
// その選択を実装する側は、選んだ結果のコストをここへ渡して判定すること（Q5501：コスト4以下になる
// 選び方はできず、5になる選び方はできる）。渡さなければ現在のコストで判定する
export function cantSummonByCostDenial(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    from: "hand" | "trash" | "deck" | "burst" | "other" = "hand",
    chosenCost?: number,
): string | null {
    for (const { rule: r, ownerPid } of timedPlayerRulesWithOwner(board, pid, from === "hand")) {
        if (r.type !== "cantSummonByCostForPid") continue
        if (hasGlobalConstraint(board, "suppressOpponentCantSummonOrKourin", (_e, srcPid) => srcPid !== ownerPid)) continue
        if (r.from === "hand" && from !== "hand") continue
        if (r.from === "trash" && from !== "trash") continue
        // F47-2（BS47-X01・Q7636）：バースト効果でそのカード自身を召喚する場合の例外
        if (r.exceptBurstSelf === true && from === "burst") continue
        // Q7638：手札/トラッシュにあるカード自身が「相手の効果を受けない」耐性を持つときは、相手によるコスト指定召喚制限を受けない
        if ((from === "hand" || from === "trash") && cardSelfImmuneInZone(board, pid, cardData.cardId, from, pid === "p1" ? "p2" : "p1")) continue
        if (!r.cardTypes.includes(cardData.type)) continue
        const costZone = from === "burst" ? "other" : from
        if (r.costs !== undefined) {
            const cost = chosenCost ?? currentSummonCost(board, pid, cardData, costZone)
            if (r.costs.includes(cost)) return `効果により、コスト${r.costs.join("/")}のカードは召喚できません`
            continue
        }
        if (r.maxCost === undefined) return "効果により、このカードは召喚できません"
        const cost = chosenCost ?? currentSummonCost(board, pid, cardData, costZone)
        if (cost <= r.maxCost) return `効果により、コスト${r.maxCost}以下のカードは召喚できません`
    }
    return null
}

// globalConstraint "opponentMagicCostIncrease" / "opponentActivationUseCost"：発生源の持ち主の**相手**が、
// マジックの効果を使用するときに増える追加コストの合計（BS10-077 ギョクリューン＝2コスト、BS34-052-2＝3コスト）。
function opponentMagicCostIncrease(board: Board, usingPid: PlayerId, cardData: CardData, isMagicUse: boolean): number {
    if (!isMagicUse) return 0
    let total = magicFixedActivationFee(board, usingPid)
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        if (ownerPid === usingPid) continue
        for (const source of effectSources(board, ownerPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "opponentMagicCostIncrease") continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                noteCoverage(effect, "globalConstraint")
                total += effect.constraint.amount
            }
        }
    }
    return total
}

// globalConstraint "opponentSummonCostIncrease"：発生源の持ち主の**相手**が、条件を満たす
// スピリットカードを召喚するときに増える追加コストの合計（SD02-013 転召の祭壇Lv1-2）。
// 条件は**カード静的な**コストとキーワードで見る（場に出る前の判定のため）
// 「コストを支払わずに」マジックを使っても払う余分（Q20060：ペリュトーンでも螺旋の塔の余分が掛かる。COST_MODEL §11 の召喚と同じ）
export function magicFreeUseSurcharge(board: Board, usingPid: PlayerId, cardData: CardData): number {
    return costModSurcharge(board, usingPid, cardData, true, false, undefined) + opponentMagicCostIncrease(board, usingPid, cardData, true)
}

export function summonSurcharge(board: Board, usingPid: PlayerId, cardData: CardData, effectSummon: boolean, effectSourceColors: readonly Color[], suppCtx: SummonSuppressionContext | undefined): number {
    return (
        opponentSummonCostIncrease(board, usingPid, cardData, suppCtx) +
        costModSurcharge(board, usingPid, cardData, false, effectSummon, suppCtx) +
        (effectSummon && effectSourceColors.length > 0
            ? effectSummonSurcharge(board, usingPid, cardData, effectSourceColors, suppCtx)
            : 0)
    )
}

// G46-3（BS46-020 Lv1-2）：指定色を含む効果で対象種別のカードを召喚するときの余分コスト合計（お互い）。
// 発生源の色は state の一時欄ではなく呼び出しの引数 effectSourceColors から受け取る
function effectSummonSurcharge(board: Board, usingPid: PlayerId, cardData: CardData, effectSourceColors: readonly Color[], suppCtx: SummonSuppressionContext | undefined): number {
    let total = 0
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, ownerPid)) {
            if (isOpponentSpiritSuppressedDuringSummon(board, usingPid, cardData, ownerPid, source, suppCtx)) continue
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "effectSummonSurcharge") continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                if (!effect.constraint.cardTypes.includes(cardData.type as "spirit" | "brave" | "ultimate")) continue
                if (!effect.constraint.sourceColors.some((c) => effectSourceColors.includes(c))) continue
                noteCoverage(effect, "globalConstraint")
                total += effect.constraint.amount
            }
        }
    }
    return total
}

// マジック使用時の余分コスト（asSurcharge:true。ソウルコア1個でコスト全額を払うときも余分コストは別に払う）
export function magicSurcharge(board: Board, usingPid: PlayerId, cardData: CardData): number {
    return costModSurcharge(board, usingPid, cardData, true, false, undefined)
}

// 場の発生源から持ち主のマジック使用へ「自分の[ソウルコア]1個でコストすべてを支払える」を付与する（PX15-05）
export function hasMagicSoulCoreOnlyGrant(board: Board, pid: PlayerId): boolean {
    const sources = [...battlers(board.players[pid]), ...nexusInstances(board.players[pid])]
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "magicSoulCoreOnlyGrant") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (effect.phaseTurn) {
                if (board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            noteCoverage(effect, "magicSoulCoreOnlyGrant")
            return true
        }
    }
    return false
}

// マジックを[ソウルコア]1個でコスト全額支払いできるか（カード自身の soulCoreOnlyCast または場の magicSoulCoreOnlyGrant）
export function canCastMagicBySoulCoreOnly(board: Board, pid: PlayerId, cardData: CardData): boolean {
    if (magicMustPayOriginalCost(cardData) || magicMinPayCost(cardData) > 1) return false
    if (cardData.effects.some((e) => e.kind === "soulCoreOnlyCast" && ownFieldSymbolColors(board, pid, e.symbolAs).has(e.color))) return true
    return hasMagicSoulCoreOnlyGrant(board, pid)
}

// 場の発生源から持ち主の召喚コスト支払いへ「[ソウルコア]1個を2コストとして支払える」が効いているか（BS35-076 竜骸山脈）
export function hasSummonSoulCoreAsTwo(board: Board, pid: PlayerId, cardData: CardData): boolean {
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "summonSoulCoreAsTwo") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (cardData.type !== effect.cardType) continue
            if (effect.familyFilter !== undefined) {
                const wanted = Array.isArray(effect.familyFilter) ? effect.familyFilter : [effect.familyFilter]
                if (!wanted.some((f) => cardData.family.includes(f))) continue
            }
            if (effect.phaseTurn && !inPhaseTurn(board, pid, effect.phaseTurn)) continue
            noteCoverage(effect, "summonSoulCoreAsTwo")
            return true
        }
    }
    return false
}

// 召喚コストの支払いに[ソウルコア]を使うとき、summonSoulCoreAsTwo で節約できるコア数（0 または 1）。
// 支払うコストが2以上のときだけ1個ぶん節約できる（1コストのときは Q22731 のとおり発揮せず1コストとして払える）
export function summonSoulCoreDiscount(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    cost: number,
    usingSoulCoreForCost: boolean,
): number {
    if (!usingSoulCoreForCost || cost < 2) return 0
    return hasSummonSoulCoreAsTwo(board, pid, cardData) ? 1 : 0
}

function opponentSummonCostIncrease(board: Board, usingPid: PlayerId, cardData: CardData, suppCtx: SummonSuppressionContext | undefined): number {
    if (cardData.type !== "spirit") return 0
    let total = 0
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        if (ownerPid === usingPid) continue
        for (const source of effectSources(board, ownerPid)) {
            if (isOpponentSpiritSuppressedDuringSummon(board, usingPid, cardData, ownerPid, source, suppCtx)) continue
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "opponentSummonCostIncrease") continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                // phase／turn は発生源の持ち主基準（turn:"opponent"＝持ち主のターンでないとき。26RDB01-053『相手のメインステップ』）
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                const { amount, maxCost, keywordExclude } = effect.constraint
                if (maxCost !== undefined && cardData.cost > maxCost) continue
                if (keywordExclude !== undefined && hasKeyword(cardData.cardId, keywordExclude)) continue
                total += amount
            }
        }
    }
    return total
}
