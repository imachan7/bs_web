// 取り込む弾のカードを「同じ表記」でまとめ、実装の単位を作る。
//   npx tsx scripts/notation-groups.ts BS25 [--md 出力.md]
// 効果文を「見出し＋1文」に切り、数字・色・「」『』の中の名前をならした型にする。
// - 実装済みカードに同じ型があれば「前例」：その書き方を写す（数字・色・名前だけ替える）
// - 取り込む弾の中で2枚以上に同じ型があれば「同型」：同じ単位に入れ、同じ形で1回で書く
// 単位は、同型でつながるカードを1つにまとめた塊（色では割らない）。
import * as fs from "node:fs"
import * as path from "node:path"
import { loadAllCards } from "../data/loadCards"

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

function main(): void {
    const args = process.argv.slice(2)
    const set = args[0]
    if (!set) throw new Error("使い方: npx tsx scripts/notation-groups.ts BS25 [--md 出力.md]")
    const mdAt = args.indexOf("--md")
    const all = loadAllCards() as Card[]
    const have = new Set(all.map((c) => c.cardId))
    const prec = new Map<string, Card>()
    for (const c of all) if (c.effect && c.effects?.length) for (const s of sentences(c.effect)) if (!prec.has(norm(s))) prec.set(norm(s), c)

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
    let nPrec = 0, nSame = 0, nNew = 0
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
                } else if (byKey.get(k)!.length >= 2) {
                    nSame++
                    lines.push(`- 【同型 ${byKey.get(k)!.filter((x) => x !== c.cardId).join("・")}】${s}`)
                } else {
                    nNew++
                    lines.push(`- 【新】${s}`)
                }
            }
            lines.push("")
        }
    }
    lines.splice(1, 0, `文 ${nPrec + nSame + nNew}：前例あり ${nPrec}／弾の中で同型 ${nSame}／新 ${nNew}。カード ${staged.length} 枚・塊 ${units.size}`, "")
    const text = lines.join("\n")
    if (mdAt >= 0) fs.writeFileSync(args[mdAt + 1]!, text)
    else console.log(text)
    console.log(lines[1])
}

main()
