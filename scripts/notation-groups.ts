// 取り込む弾のカードを「同じ表記」でまとめ、実装の単位を作る。
//   npx tsx scripts/notation-groups.ts BS25 [--md 出力.md]
// 効果文を「見出し＋1文」に切り、数字・色・「」『』の中の名前をならした型にする。
// - 実装済みカードに同じ型があれば「前例」：その書き方を写す（数字・色・名前だけ替える）
// - 取り込む弾の中で2枚以上に同じ型があれば「同型」：同じ単位に入れ、同じ形で1回で書く
// 単位は、同型でつながるカードを1つにまとめた塊（色では割らない）。
import * as fs from "node:fs"
import * as path from "node:path"
import { loadAllCards } from "../data/loadCards"
import { shapeOf } from "./effect-shape"

type Card = { cardId: string; name: string; colors?: string[]; effect?: string; effects?: { id?: string }[] }

const norm = (s: string): string =>
    s
        .replace(/[「『]([^」』]{1,24})[」』]/g, (m, i: string) => (/(時|ステップ|発揮後|破壊後|アタック後)$/.test(i) ? m : "「X」"))
        .replace(/[0-9０-９]+/g, "N")
        .replace(/赤|紫|緑|白|黄|青/g, "色")
        .replace(/[\s　、。・･：:（）()]/g, "")

// 見出し（Lv・『』・【】・フラッシュ／メイン）で区切り、本文を文に分けて、見出しの『』を各文の頭に付ける（Lv は外す）
export function sentences(effect: string): string[] {
    const blocks: string[] = []
    for (const line of effect.split("\n")) {
        if (blocks.length === 0 || /^(Lv|【|『|フラッシュ|メイン|［|\[)/.test(line)) blocks.push(line)
        else blocks[blocks.length - 1] += line
    }
    const out: string[] = []
    for (const b of blocks) {
        const m = b.match(/^((?:Lv\d[･・]?)*(?:『[^』]*』)?)(.*)$/s)!
        const head = m[1]!.replace(/Lv\d[･・]?/g, "")
        const body = m[2]!.split(/(?<=。)/).filter((x) => x.trim())
        if (body.length === 0) out.push(head)
        for (const x of body) out.push(head + x)
    }
    return out.map((c) => c.trim()).filter(Boolean)
}

const verbsOf = (shape: string): string => shape.split("｜")[2]!

function grams(s: string): Set<string> {
    const g = new Set<string>()
    for (let i = 0; i + 1 < s.length; i++) g.add(s.slice(i, i + 2))
    return g
}
function jaccard(a: Set<string>, b: Set<string>): number {
    let n = 0
    for (const x of a) if (b.has(x)) n++
    return n === 0 ? 0 : n / (a.size + b.size - n)
}

function main(): void {
    const args = process.argv.slice(2)
    const set = args[0]
    if (!set) throw new Error("使い方: npx tsx scripts/notation-groups.ts BS25 [--md 出力.md]")
    const mdAt = args.indexOf("--md")
    const all = loadAllCards() as Card[]
    const have = new Set(all.map((c) => c.cardId))
    const prec = new Map<string, Card>()
    for (const c of all) if (c.effect && c.effects?.length) for (const s of sentences(c.effect)) if (!prec.has(norm(s))) prec.set(norm(s), c)
    const precGrams = [...prec].map(([k, c]) => ({ k, c, g: grams(k) }))
    // 表記が違っても「いつ・何をする」の型が同じ既存の文（effect-shape.ts）。型ごとに文を持つ
    const byShape = new Map<string, { s: string; c: Card }[]>()
    for (const c of all)
        if (c.effect && c.effects?.length)
            for (const s of sentences(c.effect)) {
                const sh = shapeOf(s)
                if (sh) byShape.set(verbsOf(sh), [...(byShape.get(verbsOf(sh)) ?? []), { s, c }])
            }
    const sameShape = (s: string): { s: string; c: Card; j: number }[] => {
        const sh = shapeOf(s)
        if (!sh) return []
        const g = grams(norm(s))
        const seen = new Set<string>()
        // 動詞の組で引き、「いつ」も同じものを先に並べる
        return (byShape.get(verbsOf(sh)) ?? [])
            .map((x) => ({ ...x, j: jaccard(g, grams(norm(x.s))) + (shapeOf(x.s) === sh ? 1 : 0) }))
            .sort((a, b) => b.j - a.j)
            .filter((x) => !seen.has(x.c.cardId) && (seen.add(x.c.cardId), true))
            .slice(0, 3)
    }
    // 完全に同じ型が無い文に、2文字組の重なり（Jaccard）が 0.7 以上の既存の文を「近い前例」として添える（色・Lv・種類が1語違うだけのものが多い）
    const near = (k: string): { c: Card; s: number } | undefined => {
        const g = grams(k)
        let best: { c: Card; s: number } | undefined
        for (const p of precGrams) {
            const j = jaccard(g, p.g)
            if (j >= 0.7 && (!best || j > best.s)) best = { c: p.c, s: j }
        }
        return best
    }

    const staged = (JSON.parse(fs.readFileSync(path.resolve(__dirname, `../data/staging/${set}.json`), "utf8")) as Card[]).filter(
        (c) => c.effect && !have.has(c.cardId),
    )
    const byKey = new Map<string, string[]>()
    for (const c of staged) for (const s of new Set(sentences(c.effect!).map(norm))) byKey.set(s, [...(byKey.get(s) ?? []), c.cardId])

    // 同型（前例なし・2枚以上）でつながるカードを塊にする
    const parent = new Map(staged.map((c) => [c.cardId, c.cardId]))
    const find = (x: string): string => (parent.get(x) === x ? x : find(parent.get(x)!))
    for (const [k, ids] of byKey) if (!prec.has(k) && ids.length >= 2) for (const id of ids.slice(1)) parent.set(find(id), find(ids[0]!))
    const units = new Map<string, Card[]>()
    for (const c of staged) units.set(find(c.cardId), [...(units.get(find(c.cardId)) ?? []), c])

    const lines: string[] = [`# ${set} の表記のまとまり（scripts/notation-groups.ts で生成）`, ""]
    let nPrec = 0, nNear = 0, nSame = 0, nNew = 0, nShape = 0
    const sorted = [...units.values()].sort((a, b) => b.length - a.length)
    for (const u of sorted) {
        lines.push(`## ${u.length >= 2 ? "同型の塊" : "単独"}：${u.map((c) => `${c.cardId} ${c.name}`).join("・")}`, "")
        for (const c of u) {
            lines.push(`### ${c.cardId} ${c.name}（${(c.colors ?? []).join("/")}）`)
            for (const s of sentences(c.effect!)) {
                const k = norm(s)
                const p = prec.get(k)
                if (p) {
                    nPrec++
                    lines.push(`- 【前例 ${p.cardId}】${s}`, `  - ${p.cardId} の effects: ${JSON.stringify(p.effects).slice(0, 900)}`)
                } else if (near(k)) {
                    const n = near(k)!
                    nNear++
                    lines.push(`- 【近い前例 ${n.c.cardId} 似${n.s.toFixed(2)}】${s}`, `  - ${n.c.cardId} の文: ${sentences(n.c.effect!).find((x) => grams(norm(x)) && jaccard(grams(norm(x)), grams(k)) === n.s) ?? ""}`, `  - ${n.c.cardId} の effects: ${JSON.stringify(n.c.effects).slice(0, 900)}`)
                    if (byKey.get(k)!.length >= 2) lines.push(`  - 【同型 ${byKey.get(k)!.filter((x) => x !== c.cardId).join("・")}】`)
                } else if (byKey.get(k)!.length >= 2) {
                    nSame++
                    lines.push(`- 【同型 ${byKey.get(k)!.filter((x) => x !== c.cardId).join("・")}】${s}`)
                    for (const x of sameShape(s)) lines.push(`    - 同じ処理の候補 ${x.c.cardId} ${x.c.name}：${x.s}`, `      effects: ${JSON.stringify(x.c.effects).slice(0, 700)}`)
                } else {
                    nNew++
                    const cands = sameShape(s)
                    if (cands.length > 0) nShape++
                    lines.push(`- 【新】${s}`)
                    if (cands.length > 0) lines.push(`  - 同じ処理の候補（型 ${shapeOf(s)}。表記が違う。同じ処理かは読んで確かめる）`)
                    for (const x of cands) lines.push(`    - ${x.c.cardId} ${x.c.name}：${x.s}`, `      effects: ${JSON.stringify(x.c.effects).slice(0, 700)}`)
                }
            }
            lines.push("")
        }
    }
    lines.splice(1, 0, `文 ${nPrec + nNear + nSame + nNew}：前例あり ${nPrec}／近い前例 ${nNear}／弾の中で同型 ${nSame}／新 ${nNew}（うち同じ処理の候補あり ${nShape}）。カード ${staged.length} 枚・塊 ${units.size}`, "")
    const text = lines.join("\n")
    if (mdAt >= 0) fs.writeFileSync(args[mdAt + 1]!, text)
    else console.log(text)
    console.log(lines[1])
}

if (require.main === module) main()
