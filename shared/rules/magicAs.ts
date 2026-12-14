// N3（BS32-040 雪ガール・BS32-042 琵琶剣士ぼくぼく・BS32-X05-1 妖戒大将カシャネコ・イクサ）：
// スピリットカードをマジックカードとしても扱う判定と、マジック効果の列挙。
// 手札・手元・デッキ・トラッシュ・オープン中（revealed）でのみマジック種別を追加し、フィールド上では追加しない（Q5431・Q5434・Q5437・Q5439）。
import type { CardData, CardType, EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card as cardDb } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"

export type MagicCheckZone = "hand" | "tegamoto" | "deck" | "trash" | "revealed" | "field"

export type MagicEffectEntry = Extract<EffectDef, { kind: "magic" }>

function matchesMagicAsGrant(board: Board, ownerPid: PlayerId, target: CardData): MagicEffectEntry[] {
    if (target.type !== "spirit") return []
    const granted: MagicEffectEntry[] = []
    for (const source of effectSources(board, ownerPid)) {
        const level = currentLevel(source).level
        for (const e of cardDb(source.cardId).effects) {
            if (e.kind !== "magicAsGrant") continue
            // 同じ付与エントリが複数体から重なっても仮想フラッシュ効果は1回だけ（BS32-X05-1。X05が2体いても1回）
            if (granted.some((g) => g.id === `${e.id}:grant`)) continue
            if (!entryActive(board, ownerPid, source, e, level)) continue
            if (!target.family.some((f) => e.families.includes(f))) continue
            noteCoverage(e, "magicAsGrant")
            granted.push({
                id: `${e.id}:grant`,
                kind: "magic",
                timing: e.magicEffect.timing,
                action: e.magicEffect.action,
            })
        }
    }
    return granted
}

// 対象カードがそのゾーンでマジックカードとして扱われるか。
// zone === "field" では本来のマジックカードのみ true（スピリットはフィールド上でマジック扱いしない）
export function isMagicCard(
    cardData: CardData,
    zone: MagicCheckZone = "hand",
    board?: Board,
    ownerPid?: PlayerId,
): boolean {
    if (cardData.type === "magic") return true
    if (zone === "field") return false
    const own = cardData.effects.find((e) => e.kind === "magicAs")
    if (own) {
        noteCoverage(own, "magicAs")
        return true
    }
    if (board !== undefined && ownerPid !== undefined && matchesMagicAsGrant(board, ownerPid, cardData).length > 0) {
        return true
    }
    return false
}

// 場の外にあるカードがその種別か。マジックとしても扱うスピリットカードは spirit と magic の両方に当たる
export function cardIsType(board: Board, ownerPid: PlayerId, cardData: CardData, type: CardType, zone: MagicCheckZone = "hand"): boolean {
    return cardData.type === type || (type === "magic" && isMagicCard(cardData, zone, board, ownerPid))
}

// magicAsGrant による仮想エントリだけの一覧。使用を決めた時点で捕捉し、引数/action で解決まで運ぶために使う
// （コスト支払いや解決途中で付与元が場を離れても、使った時点の効果で最後まで解決する。BS32-X05-1）
export function grantedMagicEntriesOf(cardData: CardData, board: Board, ownerPid: PlayerId): MagicEffectEntry[] {
    return matchesMagicAsGrant(board, ownerPid, cardData)
}

// そのカードをマジックとして使用するときに使える kind:"magic" エントリ一覧（自身のエントリ＋magicAsGrant の仮想エントリ）
export function magicEffectsOf(
    cardData: CardData,
    board?: Board,
    ownerPid?: PlayerId,
): MagicEffectEntry[] {
    const own = cardData.effects.filter((e): e is MagicEffectEntry => e.kind === "magic")
    if (board === undefined || ownerPid === undefined) return own
    const granted = matchesMagicAsGrant(board, ownerPid, cardData)
    return granted.length === 0 ? own : [...own, ...granted]
}
