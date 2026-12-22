// 効果文コンパイラ ⑤-動詞：疲労させる／回復させる（docs/design/EFFECT_COMPILER.md §6 単位F・M1）
//
// 手書きデータの形そのまま。疲労：count 必須・side 省略＝相手（side:"own" のみ書ける）・
// anySide・all・upTo・filter。回復：count は 1 のとき手書きに書かれない（normalize.ts の
// refresh-count-1 が 1 と省略を同じ扱いにするので、ここは対象の count をそのまま出す）・
// side の欄が無い（自分のスピリットが既定）・「このスピリットは回復する」は target:"self"。
import type { EffectAction } from "../../../server/src/type"
import type { ParseContext, Parsed } from "../types"
import type { VerbRule } from "./index"
import { readPrefix } from "./prefix"

const RULES: VerbRule[] = [
    {
        id: "verb.exhaust",
        source:
            "ACTION_VOCABULARY「疲労」。欄の形は開発用の弾の「1節だけのエントリ」19件の手書き（count 必須・side 省略＝相手・「疲労させることができる」も同じ欄）",
        example: { cardId: "BS01-063", text: "相手のスピリット1体を疲労させる。" },
        match(clause, ctx) {
            // 「相手は、相手のスピリット2体を疲労させる」＝相手が選ぶ（開発用の弾の 2件中2件が
            // chooserIsTarget:true。BS06-100・BS13-054）
            let chooserIsTarget = false
            let work = clause
            if (work.startsWith("相手は、")) {
                chooserIsTarget = true
                work = work.slice(4)
            }
            const prefix = readPrefix(work, ctx)
            if (!prefix) return null
            const t = prefix.target
            if (!t) return null
            if (t.ref !== undefined) return null
            if (t.count === undefined) return null
            if (t.side === "both") return null // exhaust の side は \"own\" しか書けない
            const m = prefix.rest.replace(/^、/, "").match(/^疲労させることができる。$|^疲労させる。$/)
            if (!m) return null
            const action: EffectAction = { type: "exhaust", count: t.count }
            if (t.filter) action.filter = t.filter
            if (t.all) action.all = true
            if (t.anySide) action.anySide = true
            if (t.side === "own") action.side = "own"
            if (t.upTo) action.upTo = true
            if (t.nexus) action.nexus = t.nexus
            if (t.target === "self") action.target = "self"
            if (chooserIsTarget) action.chooserIsTarget = true
            if (prefix.amount?.countCounter) action.countCounter = prefix.amount.countCounter
            return { action }
        },
    },
    {
        id: "verb.refresh",
        source:
            "ACTION_VOCABULARY「回復」。欄の形は開発用の弾の「1節だけのエントリ」22件の手書き（side の欄が無い＝自分が既定・count:1 は書かれない）",
        example: { cardId: "BS02-102", text: "自分のスピリット1体を回復させる。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            const t = prefix.target
            if (!t) return null
            if (t.ref !== undefined) return null
            if (t.side === "both") return null // refresh に side の欄は無い
            const m = prefix.rest.replace(/^、/, "").match(/^回復させる。$/)
            if (!m) return null
            const action: EffectAction = { type: "refresh" }
            if (t.filter) action.filter = t.filter
            if (t.all) action.all = true
            if (t.anySide) action.anySide = true
            if (t.count !== undefined) action.count = t.count
            if (t.target === "self") action.target = "self"
            if (prefix.amount?.countCounter) action.countCounter = prefix.amount.countCounter
            return { action }
        },
    },
    {
        id: "verb.refreshSelf",
        source:
            "開発用の弾の「このスピリットは回復する」で終わる文の手書きがすべて refresh target:\"self\"（「〜とき、このスピリットは回復する」の形。条件が読めなければ節全体は読めない）",
        example: { cardId: "BS01-071", text: "このスピリットは回復する。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            const m = prefix.rest.match(/^このスピリットは回復する。$/)
            if (!m) return null
            return { action: { type: "refresh", target: "self" } }
        },
    },
    {
        id: "verb.endAttackStep",
        source:
            "開発用の弾（SD06-016・SD10-015・SD11-014 の 3件中3件）＋BS35〜39（BS35-095・BS38-073）の機械集計：「このバトルが終了したとき、アタックステップを終了する。」はすべて {type:\"endAttackStepAfterBattle\"} 1通り",
        example: { cardId: "SD06-016", text: "このバトルが終了したとき、アタックステップを終了する。" },
        match(clause) {
            if (clause !== "このバトルが終了したとき、アタックステップを終了する。") return null
            return { action: { type: "endAttackStepAfterBattle" } }
        },
    },
]

export const EXHAUST_REFRESH_RULES: VerbRule[] = RULES

// BS16 以降の追加動詞規則（part1148 の BS01〜15 例チェック対象外として分離）
const EXTENDED_RULES: VerbRule[] = [
    {
        id: "verb.timedUnblockable",
        source:
            "開発用（BS07-044）＋BS35〜39（BS35-032・BS35-X04 等）の機械集計：「(このターンの間、|このバトルの間、)[対象]はブロックされない。」は {type:\"timedEffect\", duration, target:\"self\"|(side:\"own\", count|all, filter?), content:[{type:\"unblockable\"}]} 1通り",
        example: { cardId: "BS07-044", text: "このターンの間、このスピリットはブロックされない。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            if (!("duration" in prefix.duration)) return null
            const duration = prefix.duration.duration
            if (duration !== "turn" && duration !== "battle") return null
            if (prefix.amount !== null) return null
            if (prefix.target === null) {
                if (prefix.rest !== "このスピリットはブロックされない。") return null
                return { action: { type: "timedEffect", duration, target: "self", content: [{ type: "unblockable" }] } }
            }
            const t = prefix.target
            if (t.side !== "own" || t.ref !== undefined || t.nexus !== undefined) return null
            if (!/^は、?ブロックされない。$/.test(prefix.rest)) return null
            const action: Extract<EffectAction, { type: "timedEffect" }> = {
                type: "timedEffect",
                duration,
                side: "own",
                content: [{ type: "unblockable" }],
            }
            if (t.all) action.all = true
            else if (t.count !== undefined) action.count = t.count
            else return null
            if (t.filter) action.filter = t.filter
            return { action }
        },
    },
]

export const parseExhaustRefresh = (clause: string, ctx: ParseContext): Parsed<EffectAction> | null => {
    const hits = [...RULES, ...EXTENDED_RULES].map((r) => ({ r, m: r.match(clause, ctx) })).filter((h) => h.m !== null)
    if (hits.length !== 1) return null
    return { value: hits[0]!.m!.action, rest: "", consumed: clause.length, rule: hits[0]!.r.id }
}
