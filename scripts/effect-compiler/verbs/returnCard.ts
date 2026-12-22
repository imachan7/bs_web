// 効果文コンパイラ ⑤-動詞：手札／デッキの上・下に戻す（docs/design/EFFECT_COMPILER.md §6 単位F・M1）
//
// 手書きデータの形そのまま：{type:"return", to:"hand"|"deckTop", ...}。
// 手札に戻すときは count 必須（対象の部品の count をそのまま出す）、デッキの上に戻すときは
// 手書きに count が現れない（開発用の弾の 3件中3件）。side 省略＝相手。
import type { EffectAction } from "../../../server/src/type"
import type { ParseContext, Parsed } from "../types"
import type { VerbRule } from "./index"
import { readPrefix } from "./prefix"

const RULES: VerbRule[] = [
    {
        id: "verb.returnHand",
        source:
            "ACTION_VOCABULARY「バウンス」。欄の形は開発用の弾の「1節だけのエントリ」8件の手書き（to:\"hand\" は count 必須。「自分の手札に」「（その）持ち主の手札に」「手札に」のどれも同じ欄）",
        example: { cardId: "BS01-146", text: "相手のスピリット1体を手札に戻す。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            const t = prefix.target
            if (!t) return null
            if (t.ref !== undefined) return null
            if (t.count === undefined) return null
            const m = prefix.rest.replace(/^、/, "").match(/^(?:自分の|その持ち主の|持ち主の|相手の)?手札に戻す。$/)
            if (!m) return null
            const action: EffectAction = { type: "return", to: "hand", count: t.count }
            if (t.filter) action.filter = t.filter
            if (t.all) action.all = true
            if (t.anySide) action.anySide = true
            if (t.side) action.side = t.side
            if (t.nexus) action.nexus = t.nexus
            if (t.target === "self") action.target = "self"
            if (prefix.amount?.countCounter) action.countCounter = prefix.amount.countCounter
            return { action }
        },
    },
    {
        id: "verb.returnDeckTop",
        source:
            "開発用の弾の「デッキの上に戻す」3件（BS01-147・SD02-021・BS01-112 の Lv2 など）の手書きがどれも count を書かない return to:\"deckTop\"",
        example: { cardId: "BS01-147", text: "スピリット1体をデッキの上に戻す。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            const t = prefix.target
            if (!t) return null
            if (t.ref !== undefined) return null
            const m = prefix.rest.replace(/^、/, "").match(/^(?:相手の)?デッキの上に戻す。$/)
            if (!m) return null
            if (t.side === "both") return null // return to:"deckTop" の side は "own" しか書けない
            const action: EffectAction = { type: "return", to: "deckTop" }
            if (t.filter) action.filter = t.filter
            if (t.all) action.all = true
            if (t.anySide) action.anySide = true
            if (t.side === "own") action.side = "own"
            if (t.nexus) action.nexus = t.nexus
            if (t.target === "self") action.target = "self"
            return { action }
        },
    },
]

const TRASH_COLOR_WORDS: Record<string, "red" | "purple" | "green" | "white" | "yellow" | "blue"> = {
    赤: "red",
    紫: "purple",
    緑: "green",
    白: "white",
    黄: "yellow",
    青: "blue",
}

const TRASH_CARD_TYPES: Record<string, "spirit" | "magic" | "brave" | "nexus"> = {
    スピリット: "spirit",
    マジック: "magic",
    ブレイヴ: "brave",
    ネクサス: "nexus",
}

const EXTENDED_RETURN_RULES: VerbRule[] = [
    {
        id: "verb.returnDeckBottom",
        source: "BS04-104 など「デッキの下に戻す」の手書きが return to:\"deckBottom\" + count",
        example: { cardId: "BS04-104", text: "相手のスピリット2体を好きな順番でデッキの下に戻す。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            const t = prefix.target
            if (!t || t.ref !== undefined || t.count === undefined || t.side === "both") return null
            const m = prefix.rest.replace(/^、/, "").match(/^(?:相手の|自分の)?(?:好きな順番で)?デッキの下に戻す。$/)
            if (!m) return null
            const action: EffectAction = { type: "return", to: "deckBottom", count: t.count }
            if (t.filter) action.filter = t.filter
            if (t.all) action.all = true
            if (t.anySide) action.anySide = true
            if (t.side === "own") action.side = "own"
            if (t.nexus) action.nexus = t.nexus
            if (t.target === "self") action.target = "self"
            if (prefix.amount?.countCounter) action.countCounter = prefix.amount.countCounter
            return { action }
        },
    },
    {
        id: "verb.returnFromTrash",
        source: "BS01-014・BS02-072・BS03-123・BS04-083・BS35-046 の手書きが moveCards from:\"trash\" dest:\"hand\" pick",
        example: { cardId: "BS01-014", text: "自分のトラッシュにあるスピリットカード1枚を手札に戻す。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix || prefix.target || !("kind" in prefix.duration) || prefix.amount) return null
            const m = prefix.rest.match(
                /^自分のトラッシュにある、?(?:系統：「([^」]+)」((?:\/「[^」]+」)*)を持つ)?(?:(赤|紫|緑|白|黄|青)の)?(スピリット|マジック|ブレイヴ|ネクサス)カード(?:(\d+)枚|すべて)を(?:選んで)?手札に戻す。$/,
            )
            if (!m) return null
            const cardType = TRASH_CARD_TYPES[m[4]!]!
            const pick: { cardType: "spirit" | "magic" | "brave" | "nexus"; family?: string | string[]; color?: "red" | "purple" | "green" | "white" | "yellow" | "blue" } = { cardType }
            if (m[1]) {
                const extra = [...(m[2] ?? "").matchAll(/「([^」]+)」/g)].map((x) => x[1]!)
                pick.family = extra.length === 0 ? m[1] : [m[1], ...extra]
            }
            if (m[3]) pick.color = TRASH_COLOR_WORDS[m[3]!]!
            const count: number | "all" = m[5] ? Number(m[5]) : "all"
            return { action: { type: "moveCards", from: "trash", count, dest: "hand", pick } }
        },
    },
]

export const RETURN_RULES: VerbRule[] = RULES

export const parseReturnCard = (clause: string, ctx: ParseContext): Parsed<EffectAction> | null => {
    const hits = [...RULES, ...EXTENDED_RETURN_RULES].map((r) => ({ r, m: r.match(clause, ctx) })).filter((h) => h.m !== null)
    if (hits.length !== 1) return null
    return { value: hits[0]!.m!.action, rest: "", consumed: clause.length, rule: hits[0]!.r.id }
}
