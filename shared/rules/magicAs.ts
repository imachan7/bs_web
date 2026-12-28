// N3（BS32-040 雪ガール・BS32-042 琵琶剣士ぼくぼく・BS32-X05-1 妖戒大将カシャネコ・イクサ）：
// スピリットカードをマジックカードとしても扱う判定と、マジック効果の列挙。
// 手札・手元・デッキ・トラッシュ・オープン中（revealed）でのみマジック種別を追加し、フィールド上では追加しない（Q5431・Q5434・Q5437・Q5439）。
import type { CardData, CardType, EffectDef, PlayerId } from "../../server/src/type"
import type { Board, EffectSourceContext } from "../board"
import { card as cardDb } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"
import { cardHasFamily } from "./keywordState"

export type MagicCheckZone = "hand" | "tegamoto" | "deck" | "trash" | "revealed" | "kourinOrigin" | "field"

export type MagicEffectEntry = Extract<EffectDef, { kind: "magic" }>

type GrantedMagicEntry = { entry: MagicEffectEntry; source: CardData }

function grantedMagicEntriesWithSource(board: Board, ownerPid: PlayerId, target: CardData): GrantedMagicEntry[] {
    if (target.type !== "spirit") return []
    const granted: GrantedMagicEntry[] = []
    for (const source of effectSources(board, ownerPid)) {
        const level = currentLevel(source).level
        const sourceCard = cardDb(source.cardId)
        for (const e of sourceCard.effects) {
            if (e.kind !== "magicAsGrant") continue
            // 同じ付与エントリが複数体から重なっても仮想フラッシュ効果は1回だけ（BS32-X05-1。X05が2体いても1回）
            if (granted.some((g) => g.entry.id === `${e.id}:grant`)) continue
            if (!entryActive(board, ownerPid, source, e, level)) continue
            if (!cardHasFamily(board, ownerPid, target, e.families)) continue
            noteCoverage(e, "magicAsGrant")
            granted.push({
                entry: {
                    id: `${e.id}:grant`,
                    kind: "magic",
                    timing: e.magicEffect.timing,
                    action: e.magicEffect.action,
                },
                source: sourceCard,
            })
        }
    }
    return granted
}

function matchesMagicAsGrant(board: Board, ownerPid: PlayerId, target: CardData): MagicEffectEntry[] {
    return grantedMagicEntriesWithSource(board, ownerPid, target).map((g) => g.entry)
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

// F46-4（BS46-087・090・RV009〜RV012）・FCB08-21（CB08-076）：自分の（指定色の／省略時は任意色の）効果でデッキからオープンされたとき
// （alsoInTrash:true ならトラッシュにある間も）、指定種別・指定系統のカードとしても扱う
export function revealedAsEffect(
    cardData: CardData,
    ownerPid: PlayerId,
    effectSource?: EffectSourceContext,
    zone: "revealed" | "trash" = "revealed",
): Extract<EffectDef, { kind: "revealedAs" }> | undefined {
    if (zone === "revealed" && (effectSource === undefined || effectSource.pid !== ownerPid)) return undefined
    for (const e of cardData.effects) {
        if (e.kind !== "revealedAs") continue
        if (zone === "trash") {
            if (!e.alsoInTrash) continue
        } else {
            if (e.byOwnColor !== undefined && !effectSource!.colors?.includes(e.byOwnColor)) continue
        }
        noteCoverage(e, "revealedAs")
        return e
    }
    return undefined
}

// 使用を決めた時点で捕捉するマジック効果エントリの一覧。引数/action で解決まで運ぶ
// （コスト支払いや解決途中で付与元が場を離れても、使った時点の効果で最後まで解決する。BS32-X05-1）。
// 同じタイミングにカード自身のエントリと magicAsGrant の仮想エントリの両方があるときは、
// どちらか1つだけを選ぶ（BS32-X05-1 の続き、#1213。雪ガール・琵琶剣士ぼくぼく）。
// choice.alternatives は [自身を選んだときの一覧, 付与を選んだときの一覧] で、
// 選ばなかった側はそのタイミングの分だけ除く（他のタイミングのエントリは残す）。
// entries は対話でないときの既定＝自身の効果
export interface MagicEntryCapture {
    entries: MagicEffectEntry[]
    choice?: {
        options: [string, string]
        alternatives: [MagicEffectEntry[], MagicEffectEntry[]]
    }
}

function ownMagicEffectText(cardData: CardData, timing: MagicEffectEntry["timing"]): string {
    const text = cardData.effect
    if (timing === "triggerCounter" || timing === "zeroCounter" || timing === "paidZeroCounter") {
        const m = text.match(/■([\s\S]*?)(?=(メイン|フラッシュ)：|$)/)
        return m ? m[1]!.trim() : text
    }
    const head = timing === "flash" ? "フラッシュ：" : "メイン："
    const at = text.indexOf(head)
    if (at === -1) return text
    const rest = text.slice(at + head.length)
    const next = rest.search(/(メイン|フラッシュ)：/)
    return (next === -1 ? rest : rest.slice(0, next)).trim()
}

function grantedMagicEffectText(source: CardData): string {
    // 付与元の効果文にある引用（“[フラッシュ]…”）が仮想エントリの効果文
    const quoted = source.effect.match(/“([^”]+)”/)?.[1] ?? source.effect.match(/"([^"]+)"/)?.[1]
    if (quoted === undefined) return "付与された効果"
    return quoted.replace(/^\[(メイン|フラッシュ)\]/, "").replace(/^(メイン|フラッシュ)：/, "").trim()
}

export function magicEntryCaptureOf(
    cardData: CardData,
    board: Board,
    ownerPid: PlayerId,
    timing: MagicEffectEntry["timing"],
): MagicEntryCapture {
    const own = cardData.effects.filter((e): e is MagicEffectEntry => e.kind === "magic")
    const granted = grantedMagicEntriesWithSource(board, ownerPid, cardData)
    const grantedEntries = granted.map((g) => g.entry)
    const ownAtTiming = own.filter((e) => e.timing === timing)
    const grantedAtTiming = granted.filter((g) => g.entry.timing === timing)
    if (ownAtTiming.length === 0 || grantedAtTiming.length === 0) {
        return { entries: [...own, ...grantedEntries] }
    }
    const ownAlternative = [...own, ...grantedEntries.filter((e) => e.timing !== timing)]
    const grantedAlternative = [...own.filter((e) => e.timing !== timing), ...grantedEntries]
    const sourceNames = [...new Set(grantedAtTiming.map((g) => g.source.name))]
    const grantedTexts = grantedAtTiming.map((g) => grantedMagicEffectText(g.source))
    return {
        entries: ownAlternative,
        choice: {
            options: [
                `自身の効果：${ownMagicEffectText(cardData, timing)}`,
                `${sourceNames.join("・")}が与える効果：${grantedTexts.join("\n")}`,
            ],
            alternatives: [ownAlternative, grantedAlternative],
        },
    }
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
