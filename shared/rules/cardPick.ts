// ゾーンにあるカードの絞り込み（CardPick）と、ゾーン名の付与判定（#1529 PR2）。
// 手札は自分の分だけ Board に入る。相手の手札内容を読む形は payResolve の supported 判定で落とす。
import type { CardData, CardPick, CardType, Color, Keyword, PlayerId } from "../../server/src/type"
import { tegamotoFaceDownCountOf, type Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { trashCardCostAs } from "../cost"
import { currentLevel, effectSources } from "./level"
import { entryActive } from "./effectStop"
import { cardColorsInZone, cardHasTeam, hasAtLeastColors, hasKeyword, isOnlyColor, isVanillaCard } from "./level"
import { cardFamilies, cardHasFamily } from "./keywordState"
import { isMagicCard, revealedAsEffect } from "./magicAs"
import { isImajinBrave } from "./imajin"
import { isSagaBrave } from "./sagaBrave"
import { cardHasAccel } from "./targetFilter"
import { resolveSelfCostAs } from "./selfCostAs"

export function grantedZoneNames(board: Board, pid: PlayerId, cardId: string, zone?: "hand" | "other" | "trash"): string[] {
    const c = card(cardId)
    const out: string[] = []
    if (c.type === "spirit") {
        for (const effect of c.effects) {
            // C13A-1（CB13-004(A)・Q14104）：カードの状態のときだけの名前扱い
            if (effect.kind === "cardStateNameAs") {
                noteCoverage(effect, "cardStateNameAs")
                if (!out.includes(effect.name)) out.push(effect.name)
                continue
            }
            if (effect.kind !== "nameAsGrant" || effect.target !== "self" || effect.selfInZones !== true) continue
            noteCoverage(effect, "nameAsGrant")
            if (!out.includes(effect.nameIncludes)) out.push(effect.nameIncludes)
        }
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "nameAsGrant" || effect.includeZones !== true) continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (effect.familyFilter !== undefined) {
                    if (!cardHasFamily(board, pid, c, effect.familyFilter)) continue
                }
                if (!out.includes(effect.nameIncludes)) out.push(effect.nameIncludes)
            }
        }
    }
    if (zone === "trash") {
        for (const rec of board.timedEffects) {
            if (rec.target.kind !== "player" || rec.target.pid !== pid) continue
            for (const item of rec.content) {
                if (item.type !== "nameContainsAs" || !item.zones.includes("trash")) continue
                if (!cardHasFamily(board, pid, c, item.family)) continue
                if (!out.includes(item.nameContains)) out.push(item.nameContains)
            }
        }
    }
    return out
}

export function isSpiritCard(cardId: string, duringShorai: boolean): boolean {
    const c = card(cardId)
    if (c.type === "spirit") return true
    if (c.type !== "ultimate") return false
    return c.effects.some((e) => {
        if (e.kind !== "handAsSpiritCard" || (e.shoraiOnly === true && !duringShorai)) return false
        noteCoverage(e, "handAsSpiritCard")
        return true
    })
}

export function isSpiritCardInHand(board: Board, pid: PlayerId, cardId: string, duringShorai: boolean): boolean {
    if (!(board.players[pid].hand ?? []).includes(cardId)) return false
    return isSpiritCard(cardId, duringShorai)
}

// 誘発効果（『〜の召喚時』など）を持つか。pick.hasTrigger と costMod.hasTrigger の共通判定（BS51-073・Q8115）
export function hasTriggeredEffect(card: Pick<CardData, "effects">, trigger: NonNullable<CardPick["hasTrigger"]>): boolean {
    return card.effects.some((e) => e.kind === "triggered" && e.trigger === trigger)
}

export function matchesPick(
    id: string,
    pick: CardPick | undefined,
    costOverride?: number | number[],
    selfCardId?: string,
    board?: Board,
    pid?: PlayerId,
    zone?: "hand" | "other" | "trash",
    effectSource?: { pid: PlayerId; colors?: Color[]; type?: CardType },
): boolean {
    if (!pick) return true
    const c = card(id)
    const revAs = zone === "trash" && board !== undefined && pid !== undefined ? revealedAsEffect(c, pid, effectSource, "trash") : undefined
    const colorZone = zone === "trash" ? "other" : zone
    if (pick.differentNameFromSelf === true && selfCardId !== undefined && c.name === card(selfCardId).name) return false
    if (pick.nameExcludes !== undefined && c.name === pick.nameExcludes) return false
    if (pick.usedInCurrentBattle === true) {
        if (!board?.battle?.usedMagics || pid === undefined) return false
        if (!board.battle.usedMagics.some((m) => m.pid === pid && m.cardId === id)) return false
    }
    if (pick.name !== undefined) {
        const granted = board !== undefined && pid !== undefined ? grantedZoneNames(board, pid, id, zone) : []
        if (c.name !== pick.name && !granted.includes(pick.name)) return false
    }
    if (pick.cardType !== undefined) {
        const wanted = Array.isArray(pick.cardType) ? pick.cardType : [pick.cardType]
        if (!wanted.includes(c.type)) {
            const asSpirit = wanted.includes("spirit") && board !== undefined && pid !== undefined && isSpiritCardInHand(board, pid, id, false)
            const asMagic = wanted.includes("magic") && isMagicCard(c, "hand", board, pid)
            const asRevealed = revAs !== undefined && wanted.includes(revAs.cardType)
            if (!asSpirit && !asMagic && !asRevealed) return false
        }
    }
    if (pick.nexusKind !== undefined && (c.type !== "nexus" || c.nexusKind !== pick.nexusKind)) return false
    if (pick.oracleFamily !== undefined && !(c.oracle?.targets ?? []).some((t) => ([] as string[]).concat(t.family ?? [], t.familyAll ?? []).includes(pick.oracleFamily!))) return false
    if (pick.family !== undefined || pick.familyAll !== undefined || pick.familyExclude !== undefined) {
        const baseFams = board !== undefined && pid !== undefined ? cardFamilies(board, pid, c) : c.family
        const fams = revAs !== undefined && !baseFams.includes(revAs.addFamily) ? [...baseFams, revAs.addFamily] : baseFams
        if (pick.family !== undefined) {
            const wanted = Array.isArray(pick.family) ? pick.family : [pick.family]
            if (!wanted.some((f) => fams.includes(f))) return false
        }
        if (pick.familyAll !== undefined && !pick.familyAll.every((f) => fams.includes(f))) return false
        if (pick.familyExclude !== undefined && ([] as string[]).concat(pick.familyExclude).some((f) => fams.includes(f))) return false
    }
    if (pick.color !== undefined && !(Array.isArray(pick.color) ? pick.color : [pick.color]).some((col) => cardColorsInZone(c, colorZone).includes(col))) return false
    if (pick.allColors !== undefined) {
        const cols = cardColorsInZone(c, colorZone)
        if (!pick.allColors.every((col) => cols.includes(col))) return false
    }
    if (pick.exactColors !== undefined) {
        const cols = cardColorsInZone(c, colorZone)
        const want = [...new Set(pick.exactColors)]
        if (cols.length !== want.length || !want.every((col) => cols.includes(col))) return false
    }
    if (pick.onlyColor !== undefined && !isOnlyColor(cardColorsInZone(c, colorZone), pick.onlyColor)) return false
    // minColors は印刷色数で見る（手札で無色として扱う6色カードも「2色以上」に当たる。P18-04・Q18109）
    if (pick.minColors !== undefined && !hasAtLeastColors(c.colors, pick.minColors)) return false
    if (pick.anyOf !== undefined && !pick.anyOf.some((p) => matchesPick(id, p, costOverride, selfCardId, board, pid, zone, effectSource))) return false
    if (pick.noBurst === true && c.effects.some((e) => e.kind === "burst")) return false
    if (pick.hasWhileCombined === true && !c.effects.some((e) => "whileCombined" in e && e.whileCombined !== undefined)) return false
    if (pick.symbolless === true && c.symbol.length !== 0) return false
    if (pick.imajinOnly === true && !isImajinBrave(id)) return false
    if (pick.sagaOnly === true && !isSagaBrave(id)) return false
    if (pick.doubleFaced === true && c.face !== "front" && c.face !== "back") return false
    if (pick.hasTrigger !== undefined && !hasTriggeredEffect(c, pick.hasTrigger)) return false
    if (pick.hasSpiritSoul === true && !c.effect.includes("【スピリットソウル：")) return false
    if (pick.keyword !== undefined && !hasKeyword(id, pick.keyword)) return false
    if (pick.keywordAny !== undefined && !pick.keywordAny.some((k) => hasKeyword(id, k))) return false
    if (pick.keywordExclude !== undefined && (hasKeyword(id, pick.keywordExclude) || c.effects.some((e) => e.kind !== "openedBy" && e.kind !== "keywordRevealCostAs" && e.kind !== "keywordRevealCostMod" && (e as { keyword?: Keyword }).keyword === pick.keywordExclude))) return false
    if (pick.hasEx === true && c.symbolEx !== true) return false
    if (pick.nameIncludes !== undefined) {
        const needles = Array.isArray(pick.nameIncludes) ? pick.nameIncludes : [pick.nameIncludes]
        const granted = board !== undefined && pid !== undefined ? grantedZoneNames(board, pid, id, zone) : []
        if (!needles.some((n) => c.name.includes(n) || granted.some((g) => g.includes(n)))) return false
    }
    if (pick.nameIncludesAll !== undefined) {
        const granted = board !== undefined && pid !== undefined ? grantedZoneNames(board, pid, id, zone) : []
        if (!pick.nameIncludesAll.every((n) => c.name.includes(n) || granted.some((g) => g.includes(n)))) return false
    }
    if (pick.nameNotContains !== undefined) {
        const needles = Array.isArray(pick.nameNotContains) ? pick.nameNotContains : [pick.nameNotContains]
        const granted = board !== undefined && pid !== undefined ? grantedZoneNames(board, pid, id, zone) : []
        if (needles.some((n) => c.name.includes(n) || granted.some((g) => g.includes(n)))) return false
    }
    if (pick.team !== undefined && !([] as string[]).concat(pick.team).some((t) => cardHasTeam(c, t))) return false
    if (pick.typeTag !== undefined && !(c.typeTags ?? []).includes(pick.typeTag)) return false
    // costOverride が未指定でも、board/pid が渡されていれば selfCostAs（BS41-CP04-1・SD41-RVX01-1）を全ゾーンで反映する
    const fallbackCost =
        costOverride === undefined && board !== undefined && pid !== undefined
            ? (() => {
                  const e = c.effects.find((ef) => ef.kind === "selfCostAs")
                  if (!e || e.kind !== "selfCostAs") return c.cost
                  const v = resolveSelfCostAs(board, pid, e)
                  if (v === undefined) return c.cost
                  noteCoverage(e, "selfCostAs")
                  return v
              })()
            : c.cost
    const costs = costOverride === undefined ? [fallbackCost] : Array.isArray(costOverride) ? costOverride : [costOverride]
    if (pick.cost !== undefined) {
        const wanted = pick.cost
        const hit = typeof wanted === "number"
            ? costs.includes(wanted)
            : costs.some((cost) => (wanted.min === undefined || cost >= wanted.min) && (wanted.max === undefined || cost <= wanted.max))
        if (!hit) return false
    }
    if (pick.costIn !== undefined && !costs.some((cost) => pick.costIn!.includes(cost))) return false
    if (pick.costNotIn !== undefined && costs.every((cost) => pick.costNotIn!.includes(cost))) return false
    if (pick.vanilla === true && !isVanillaCard(c)) return false
    if (pick.keisho === true && !c.effects.some((e) => e.kind === "exTrashReduction")) return false
    if (pick.hasBurst === true && !c.effects.some((e) => e.kind === "burst")) return false
    if (pick.hasSBurst === true && !c.effects.some((e) => e.kind === "burst" && e.sBurst === true)) return false
    if (pick.hasAccel !== undefined && cardHasAccel(c) !== pick.hasAccel) return false
    if (pick.burstEvent !== undefined && !c.effects.some((e) => e.kind === "burst" && e.event === pick.burstEvent)) return false
    return true
}

// 手元にある pick に合うカードの枚数（EffectCounter・AuraCounter・costMod で共有する 1 か所。#2559）。
// 絞り込みが無い「手元のカード1枚につき」は裏向きの手元も枚数に入る（Q650）。
// 種類・名前・色・系統・コスト等で絞るときは、裏向きの中身を参照できないので数えない（Q650）
export function countTegamotoCards(board: Board, pid: PlayerId, pick: CardPick): number {
    const player = board.players[pid]
    const faceUp = player.tegamoto.filter((id) => matchesPick(id, pick, undefined, undefined, board, pid)).length
    // __eid は coverage:effects がカードデータに足す計測用の印なので絞り込みとして読まない（CI の COV_OUT 実行で空の pick にも付く）
    const unfiltered = Object.entries(pick).every(([k, v]) => k === "__eid" || v === undefined)
    return unfiltered ? faceUp + tegamotoFaceDownCountOf(player) : faceUp
}

// トラッシュにある pick に合うカードの、カード名の種類数。両面カードは表の名前で数える（Q14532。トラッシュには表の番号で置かれる）
export function countTrashDistinctNames(board: Board, pid: PlayerId, pick: CardPick, effectSource?: { pid: PlayerId; colors?: Color[]; type?: CardType }): number {
    return new Set(
        board.players[pid].trashCards
            .filter((id) => matchesPick(id, pick, trashCardCostAs(board, pid, card(id)), undefined, board, pid, "trash", effectSource))
            .map((id) => card(id).name),
    ).size
}

// トラッシュにある pick に合うカードの枚数（EffectCounter と AuraCounter で共有する 1 か所）。
// F6：トラッシュにある間のコスト置換（trashCardCostAs）でコストの絞り込みを見る
export function countTrashCards(
    board: Board,
    pid: PlayerId,
    pick: CardPick,
    effectSource?: { pid: PlayerId; colors?: Color[]; type?: CardType },
): number {
    return board.players[pid].trashCards.filter((id) =>
        matchesPick(id, pick, trashCardCostAs(board, pid, card(id)), undefined, board, pid, "trash", effectSource),
    ).length
}
