// 効果文コンパイラ ⑤-動詞：コアを置く／取り除く（docs/design/EFFECT_COMPILER.md §6 単位F・M1）
//
// placeCores（ボイドなどからコアN個を〜に置く）と removeCores（〜のコアN個を〜に置く）を読む。
// 手書きデータの形そのまま：
// - placeCores：from・to・count 必須。行き先がこのスピリットなら target:"self"、
//   ネクサス1つなら target:"one"、すべてなら target:"all"。「自分のスピリット1体の上に」は
//   手書きが target:"self"（BS01-065 など2件）と無し（BS09-007 など2件）に割れているため規則にしない
// - removeCores：to はリザーブ（既定）のとき書かない。個体を数えない「スピリット上の」は
//   target:"spread"、N体は targets:N、「すべて」は target:"all"。「N個だけ残し、それ以外」は
//   count:"all" + leaveAtLeast:N。anySide は side:"any"（すべてのとき side:"both"）
import type { EffectAction, TargetFilter, EffectCounter, Color } from "../../../server/src/type"
import type { ParseContext, Parsed } from "../types"
import type { VerbRule } from "./index"
import { readPrefix } from "./prefix"
import { parseTarget } from "../phrases/target"
import { parseAmount } from "../phrases/amount"

// 色の語 → 手書きデータの filter.color の値（phrases/target.ts と同じ対応）
const COLOR_WORDS: Record<string, Color> = { 赤: "red", 紫: "purple", 緑: "green", 白: "white", 黄: "yellow", 青: "blue" }

// placeCores の行き先を読む。読めたら to・target・filter の欄と残りを返す
function placeDest(rest: string, ctx: ParseContext): { to: "reserve" | "life" | "spirit" | "nexus"; target?: "self" | "one" | "all"; filter?: TargetFilter; rest: string } | null {
    let m = rest.match(/^このスピリット(?:上|の上)?に/)
    if (m) return { to: "spirit", target: "self", rest: rest.slice(m[0].length) }
    m = rest.match(/^自分のリザーブに/)
    if (m) return { to: "reserve", rest: rest.slice(m[0].length) }
    m = rest.match(/^自分のライフに/)
    if (m) return { to: "life", rest: rest.slice(m[0].length) }
    m = rest.match(/^自分のネクサス1つの上に/)
    if (m) return { to: "nexus", target: "one", rest: rest.slice(m[0].length) }
    m = rest.match(/^このネクサス(?:上|の上)?に/)
    if (m) return { to: "nexus", target: "self", rest: rest.slice(m[0].length) }
    m = rest.match(/^自分のネクサスに/)
    if (m) return { to: "nexus", target: "one", rest: rest.slice(m[0].length) }
    m = rest.match(new RegExp(`^自分の(${Object.keys(COLOR_WORDS).join("|")})のスピリットに`))
    if (m) return { to: "spirit", filter: { color: COLOR_WORDS[m[1]!]! }, rest: rest.slice(m[0].length) }
    m = rest.match(/^スピリット1体の上に/)
    if (m) return { to: "spirit", rest: rest.slice(m[0].length) }
    m = rest.match(/^自分のスピリットに/)
    if (m) return { to: "spirit", rest: rest.slice(m[0].length) }
    // 「系統：「…」を持つ自分のスピリットすべての上に」「自分の青のネクサスすべての上に」：
    // 対象の部品で読み、すべてなら target:"all"
    const t = parseTarget(rest, ctx)
    if (t && t.value.all && t.value.ref === undefined && t.value.count !== undefined) {
        const mm = t.rest.match(/^の上に/)
        if (!mm) return null
        const dest: { to: "spirit" | "nexus"; target: "all"; filter?: TargetFilter; rest: string } = { to: t.value.nexus === "only" ? "nexus" : "spirit", target: "all", rest: t.rest.slice(mm[0].length) }
        if (t.value.filter) dest.filter = t.value.filter
        return dest
    }
    return null
}

const RULES: VerbRule[] = [
    {
        id: "verb.placeCores",
        source:
            "ACTION_VOCABULARY「コア移動」。欄の形は開発用の弾の「1節だけのエントリ」45件の手書き（from・to・count 必須。「置くことができる」も同じ欄）",
        example: { cardId: "BS01-061", text: "ボイドから、コア1個を自分のリザーブに置く。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            let rest = prefix.rest
            // 元（ボイドから／自分のトラッシュから・にある・の／リザーブから）
            let from: "void" | "trash" | "reserve" | undefined
            let m = rest.match(/^ボイドから、?/)
            if (m) {
                from = "void"
                rest = rest.slice(m[0].length)
            } else if ((m = rest.match(/^自分のトラッシュ(?:から、?|にある|の)/))) {
                from = "trash"
                rest = rest.slice(m[0].length)
            } else if ((m = rest.match(/^(?:自分の)?リザーブから、?/))) {
                from = "reserve"
                rest = rest.slice(m[0].length)
            }
            // 数（コアN個(ずつ)を／このスピリットのLvと同じ個数のコアを）
            // 元の直後に「〜につき」が来る形（BS02-035・BS03-030・BS09-024）。数の部品を呼んで読む
            let countCounter: EffectCounter | undefined
            const per = parseAmount(rest, ctx)
            if (per?.value.countCounter) {
                countCounter = per.value.countCounter
                rest = per.rest
            }
            // 数（コアN個(ずつ)を／このスピリットのLvと同じ個数のコアを）。行き先が先に来る形
            // （BS01-126「リザーブから自分のライフにコア1個を置く」）は行き先を先に読む
            const readCount = (text: string): { count: number; countCounter?: EffectCounter; rest: string } | null => {
                let mm = text.match(/^コア(\d+)個(ずつ)?を/)
                if (mm) return { count: Number(mm[1]), rest: text.slice(mm[0].length) }
                mm = text.match(/^このスピリットのLvと同じ(?:個数|数)のコアを/)
                // 開発用の弾の 3件中3件が count:1, countCounter:"selfLevel"
                if (mm) return { count: 1, countCounter: "selfLevel", rest: text.slice(mm[0].length) }
                return null
            }
            if (from === undefined) return null
            let count: number | undefined
            let dest = placeDest(rest.replace(/^、/, ""), ctx)
            if (dest) {
                const c = readCount(dest.rest.replace(/^、/, ""))
                if (!c) return null
                count = c.count
                if (c.countCounter) countCounter = c.countCounter
                rest = c.rest
            } else {
                const c = readCount(rest.replace(/^、/, ""))
                if (!c) return null
                count = c.count
                if (c.countCounter) countCounter = c.countCounter
                dest = placeDest(c.rest.replace(/^、/, ""), ctx)
                if (!dest) return null
                rest = dest.rest
            }
            if (!(rest === "置く。" || rest === "置くことができる。")) return null
            const action: Extract<EffectAction, { type: "placeCores" }> = { type: "placeCores", from, to: dest.to, count }
            if (dest.target) action.target = dest.target
            if (dest.filter) action.filter = dest.filter
            if (countCounter) action.countCounter = countCounter
            else if (prefix.amount?.countCounter) action.countCounter = prefix.amount.countCounter
            return { action }
        },
    },
    {
        id: "verb.placeCoresFromSelf",
        source: "開発用の弾の「このスピリットのコアN個を自分のライフに置く」1件（BS12-035）の手書きが placeCores from:\"self\" to:\"life\"",
        example: { cardId: "BS12-035", text: "このスピリットのコア1個を自分のライフに置くことができる。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            const m = prefix.rest.match(/^このスピリットのコア(\d+)個を自分のライフに置く(ことができる)?。$/)
            if (!m) return null
            return { action: { type: "placeCores", from: "self", to: "life", count: Number(m[1]) } }
        },
    },
    {
        id: "verb.removeCores",
        source:
            "ACTION_VOCABULARY「コア移動」。欄の形は開発用の弾の「1節だけのエントリ」24件の手書き（to はリザーブのとき書かない・「スピリット上の」は target:\"spread\"・N体は targets・anySide は side:\"any\"）",
        example: { cardId: "BS02-017", text: "相手のスピリット1体の上に置いてあるコア1個を、相手のリザーブに置く。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            const t = prefix.target
            if (t?.ref !== undefined) return null
            const rest = prefix.rest
            // 元が自分のフィールド上またはトラッシュ（対象の書かれていない形。BS01-007 の 1件）
            let m = rest.match(/^自分のフィールド上、またはトラッシュにあるコア(\d+)個をボイドに置く。$/)
            if (m) return { action: { type: "removeCores", side: "own", from: ["field", "trash"], to: "void", target: "spread", count: Number(m[1]) } }
            // 対象の個体の後の形。single＝1体、spread＝個体を数えない、perSpirit＝N体ずつ、
            // leaveAll＝N個だけ残し、allEach＝すべて
            type Form = "single" | "spread" | "perSpirit" | "leaveAll" | "allEach"
            let form: Form | undefined
            let to: "reserve" | "trash" | undefined
            let count: number | undefined
            let leaveAtLeast: number | undefined
            const trash = /トラッシュに置く。$/.test(rest)
            if ((m = rest.match(/^の上にあるコア(\d+)個を、?(?:その持ち主|持ち主|相手)のリザーブに置く。$/))) {
                form = "single"
                count = Number(m[1])
                to = "reserve"
            } else if ((m = rest.match(/^の上に置いてあるコア(\d+)個を、?相手のリザーブに置く。$/))) {
                form = "single"
                count = Number(m[1])
                to = "reserve"
            } else if ((m = rest.match(/^の上に置かれたコア(\d+)個を相手のリザーブに置く。$/))) {
                form = "single"
                count = Number(m[1])
                to = "reserve"
            } else if ((m = rest.match(/^上のコア(\d+)個を、?相手の(?:リザーブ|トラッシュ)に置く。$/))) {
                form = "spread"
                count = Number(m[1])
                to = trash ? "trash" : "reserve"
            } else if ((m = rest.match(/^の?上から、?コア(\d+)個ずつを相手の(?:リザーブ|トラッシュ)に置く。$/))) {
                form = "perSpirit"
                count = Number(m[1])
                to = trash ? "trash" : "reserve"
            } else if ((m = rest.match(/^のコア(\d+)個ずつを、?相手の(?:リザーブ|トラッシュ)に置く。$/))) {
                form = "perSpirit"
                count = Number(m[1])
                to = trash ? "trash" : "reserve"
            } else if ((m = rest.match(/^のコア(\d+)個を、?(?:相手の)?(?:リザーブ|トラッシュ)に置く。$/))) {
                // 「相手のスピリットのコア1個を」（個体を数えない。BS10-020・BS15-013 の 2件とも target:"spread"）。
                // 「相手のスピリット1体のコアN個を」（個体を数え、につきが無い形。BS02-021・BS10-066・BS36-014・BS37-013）は single
                form = t?.count !== undefined && !prefix.amount?.countCounter ? "single" : "spread"
                count = Number(m[1])
                to = trash ? "trash" : "reserve"
            } else if ((m = rest.match(/^の上のコア(\d+)個ずつを相手の(?:リザーブ|トラッシュ)に置く。$/))) {
                form = "allEach"
                count = Number(m[1])
                to = trash ? "trash" : "reserve"
            } else if ((m = rest.match(/^の上のコアを(\d+)個だけ残し、それ以外を相手の(?:リザーブ|トラッシュ)に置く。$/))) {
                form = "leaveAll"
                leaveAtLeast = Number(m[1])
                to = trash ? "trash" : "reserve"
            } else if ((m = rest.match(/^の上のコアを、?(\d+)個だけになるように相手の(?:リザーブ|トラッシュ)に置く。$/))) {
                // 「1個だけになるように」（BS10-102 の 1件。count:"all" + leaveAtLeast は「残し」と同じ欄）
                form = "leaveAll"
                leaveAtLeast = Number(m[1])
                to = trash ? "trash" : "reserve"
            } else if ((m = rest.match(/^の上にあるコア(\d+)個だけを残し、それ以外をその持ち主のリザーブに置く。$/))) {
                form = "leaveAll"
                leaveAtLeast = Number(m[1])
                to = "reserve"
            } else if ((m = rest.match(/^のコアを、それぞれ1個だけになるように持ち主のリザーブに置く。$/))) {
                form = "allEach"
                leaveAtLeast = 1
                to = "reserve"
            }
            if (form === undefined || to === undefined) return null
            // 「すべての上から、コアN個ずつを」（BS04-021）は「すべて」の各個体からN個ずつ。
            // perSpirit の形に見えるが、手書きは target:"all" + count:N（allEach）
            if (form === "perSpirit" && t?.all === true) form = "allEach"
            // 対象の個体数の欄（single・perSpirit・leaveAll は対象が個体を数えている）
            const spiritCount = t?.count
            if ((form === "single" || form === "perSpirit" || form === "leaveAll") && spiritCount === undefined) return null
            if (form === "spread" && spiritCount !== undefined) return null
            if (form === "allEach" && !(t?.all && spiritCount !== undefined)) return null
            const action: EffectAction = { type: "removeCores", count: 0 }
            if (t?.filter) action.filter = t.filter
            // removeCores.ts:60 — from 省略時の既定 ["spirit"] はアルティメットを含まないため、ultimate を対象に含むときは ["field"] を明示する
            if (t?.filter?.kinds?.includes("ultimate")) action.from = ["field"]
            if (t?.side === "own") action.side = "own"
            if (t?.anySide) action.side = t.all ? "both" : "any"
            if (to === "trash") action.to = "trash"
            if (form === "spread") {
                action.target = "spread"
                action.count = count!
            } else {
                if (form === "allEach") action.target = "all"
                if (form === "perSpirit" || form === "leaveAll") action.targets = spiritCount!
                if (form === "leaveAll" || (form === "allEach" && leaveAtLeast !== undefined)) {
                    action.count = "all"
                    action.leaveAtLeast = leaveAtLeast!
                } else {
                    action.count = count!
                }
            }
            if (prefix.amount?.countCounter) action.countCounter = prefix.amount.countCounter
            return { action }
        },
    },
]

export const CORES_RULES: VerbRule[] = RULES

// BS16 以降の追加動詞規則（part1148 の BS01〜15 例チェック対象外として分離）
const EXTENDED_RULES: VerbRule[] = [
    {
        id: "verb.moveSoulCoreSelfToTrash",
        source:
            "BS35〜39（BS37-011 等）の機械集計：「このスピリットの[ソウルコア]を自分のトラッシュに置く。」は {type:\"moveSoulCore\", from:\"self\", to:\"trash\"} 1通り",
        example: { cardId: "BS37-011", text: "このスピリットの[ソウルコア]を自分のトラッシュに置く。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            if (prefix.target !== null || prefix.amount !== null) return null
            if (prefix.rest !== "このスピリットの[ソウルコア]を自分のトラッシュに置く。") return null
            return { action: { type: "moveSoulCore", from: "self", to: "trash" } }
        },
    },
]

export const parseCores = (clause: string, ctx: ParseContext): Parsed<EffectAction> | null => {
    const hits = [...RULES, ...EXTENDED_RULES].map((r) => ({ r, m: r.match(clause, ctx) })).filter((h) => h.m !== null)
    if (hits.length !== 1) return null
    return { value: hits[0]!.m!.action, rest: "", consumed: clause.length, rule: hits[0]!.r.id }
}
