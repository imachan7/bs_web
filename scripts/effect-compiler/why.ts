// 読めなかった所を原因ごとに数える（EFFECT_COMPILER.md §7「原因を潰すループ」）。
//   npx tsx scripts/effect-compiler/why.ts [--dev] [--examples N]
// 既定は確認用（新しい弾）。単位の前後で同じ物差しで測り、狙った原因の件数が減ったかを見る。
// 述語・つまずきの分類は文字列の当たりでの目安で、規則そのものではない
import { loadAllCards } from "../../data/loadCards"
import { compileCard } from "./lower"
import { splitBlocks } from "./blocks"
import { tryVerbs } from "./verbs/index"
import { DEV_SETS, type ParseContext } from "./types"

const args = process.argv.slice(2)
const dev = args.includes("--dev")
const nEx = Number(args[args.indexOf("--examples") + 1] ?? 0) || 0

const norm = (s: string) => s.replace(/[0-9]+/g, "N").replace(/「[^」]*」/g, "「X」").replace(/[赤紫緑白黄青]/g, "色")

const PREDICATES: [RegExp, string][] = [
    [/BP[+\-]Nする$/, "BP増減"], [/破壊(する|できる)$/, "破壊"], [/ドロー(する|できる)$/, "ドロー"],
    [/疲労させる$/, "疲労"], [/回復(させる|する)$/, "回復"], [/取り除く$/, "コアを取り除く"], [/置(く|ける)$/, "置く"],
    [/手札に(戻す|加える|戻る)$/, "手札へ"], [/デッキの(上|下)に戻す$/, "デッキへ"], [/破棄する$/, "破棄"],
    [/召喚(する|できる)$/, "召喚"], [/配置(する|できる)$/, "配置"], [/(使用|発揮)(する|できる)$/, "使用・発揮"],
    [/(ブロック|アタック)できない$|ブロックされない$/, "アタック・ブロック制限"], [/受けない$/, "効果を受けない"],
    [/しか(使え|発揮でき)ない$/, "回数・時期の制限"],
    [/ない$/, "禁止（その他）"], [/としても?扱う$/, "〜として扱う"],
    [/を与える$/, "与える"], [/追加する$/, "追加"], [/(オープン|公開)(する|できる)$|見せる$/, "オープン・見せる"],
    [/指定する$/, "指定"], [/にする$/, "〜にする"], [/アタックできる$/, "アタックできる"], [/条件《.*》】$/, "【連鎖】の条件行"],
]
const M1 = new Set(["BP増減", "破壊", "ドロー", "疲労", "回復", "コアを取り除く", "置く", "手札へ", "デッキへ", "破棄"])
const predicateOf = (s: string) => PREDICATES.find(([re]) => re.test(s))?.[1] ?? "その他"

// 既存の動詞なのに読めない文の、つまずく所（上から順に当てる）
const STUMBLES: [RegExp, string][] = [
    [/^(?!このターンの間、|このバトルの間、)[^、]*(とき|なら|場合|間)、/, "文頭の条件（〜とき／なら／間、）"],
    [/^(ターンにN回|バトル終了時|ステップ開始時|このバトル終了時)、/, "文頭のタイミング・回数（バトル終了時、／ターンにN回、）"],
    [/^(自分|相手|お互い)は、/, "主語（自分は、／相手は、）"],
    [/ことで、/, "〜することで（支払い）"],
    [/または、|^または/, "または（選択）"],
    [/合計N?まで|好きなだけ/, "合計Nまで・好きなだけ"],
    [/につき/, "〜につき"],
    [/この効果で|その(スピリット|カード|ブレイヴ|中の|ネクサス)|そのカード/, "前の文を受ける（その／その中の／この効果で）"],
    [/コアがN個|アタックしている|ブロックしている|疲労状態の|回復状態の|合体している|【[^】]+】を持つ|バトルしている/, "状態の絞り込み（コアがN個の／アタックしている／【〜】を持つ）"],
    [/(トラッシュ|手札|デッキ|ライフ|リザーブ|ボイド)(にある|から|の)|残ったカード/, "置き場所"],
    [/系統|カード名|シンボル|コストN(以上|以下)?の|BPN(以上|以下)|色の/, "対象の絞り込み（系統・カード名・シンボル・コスト・BP）"],
    [/上限|\(/, "括弧の上限など"],
]
const stumbleOf = (s: string) => STUMBLES.find(([re]) => re.test(s))?.[1] ?? "その他"

type Count = { n: number; ex: string[] }
const bump = (m: Map<string, Count>, k: string, ex: string) => {
    const c = m.get(k) ?? { n: 0, ex: [] }
    c.n++
    if (c.ex.length < nEx) c.ex.push(ex)
    m.set(k, c)
}

let entries = 0, unparsed = 0
const reasons = new Map<string, Count>(), preds = new Map<string, Count>(), stumbles = new Map<string, Count>(), structural = new Map<string, Count>()
for (const c of loadAllCards() as { cardId: string; type: string; effect?: string; colors?: readonly import("../../server/src/type").Color[] }[]) {
    if (!c.effect || DEV_SETS.test(c.cardId.replace(/-.*/, "")) !== dev) continue
    const r = compileCard({ cardId: c.cardId, type: c.type, effect: c.effect, colors: c.colors })
    entries += r.entries.length
    unparsed += r.unparsed.length
    const blocks = splitBlocks(c.effect).blocks
    for (const u of r.unparsed) {
        // 合体条件は braveCondition と別に比べている（cli.ts）ので、文の集計には入れない
        if (u.reason.startsWith("合体条件")) { bump(reasons, "合体条件の行（braveCondition で別に比べる）", c.cardId); continue }
        bump(reasons, u.reason.replace(/[0-9]+/g, "N").replace(/（当たりかけ.*$/, "").slice(0, 50), c.cardId)
        const block = blocks.find((b) => b.span.start <= u.span.start && u.span.end <= b.span.end)
        const body = (block ? c.effect.slice(block.body.start, block.body.end) : u.text).replace(/（[^）]*）/g, "").replace(/\s+/g, "")
        const sents = body.split("。").filter((s) => s.length > 2)
        const ctx: ParseContext = { block: block ?? ({ heading: null, levels: null, timing: null, keywords: [], whileCombined: false, burst: null } as unknown as ParseContext["block"]), nouns: [] }
        let allRead = sents.length > 0
        for (const s0 of sents) {
            const s = norm(s0)
            const p = predicateOf(s)
            const read = "parsed" in tryVerbs(s0 + "。", ctx)
            if (!read) allRead = false
            bump(preds, `${p}${read ? "（文は読める）" : ""}`, `${c.cardId} ${s0.slice(0, 50)}`)
            if (M1.has(p) && !read) bump(stumbles, stumbleOf(s), `${c.cardId} ${s0.slice(0, 50)}`)
        }
        if (allRead) bump(structural, u.reason.replace(/[0-9]+/g, "N").slice(0, 50), c.cardId)
    }
}

const show = (title: string, m: Map<string, Count>, top = 20) => {
    console.log(`\n## ${title}`)
    for (const [k, c] of [...m].sort((a, b) => b[1].n - a[1].n).slice(0, top)) {
        console.log(`${String(c.n).padStart(5)}  ${k}`)
        for (const e of c.ex) console.log(`         ${e}`)
    }
}
console.log(`${dev ? "開発用" : "確認用（新しい弾）"}: 読めたエントリ ${entries}・読めないブロック ${unparsed}・ブロック単位の読めた割合 ${(100 * entries / (entries + unparsed)).toFixed(1)}%`)
show("読めないブロックの理由（compileCard の reason）", reasons, 12)
show("読めない文の述語（文末）", preds, 25)
show("既存の動詞（M1）なのに読めない文のつまずき", stumbles)
show("文はすべて読めるのにブロックが読めない理由（骨組みの原因）", structural, 8)
