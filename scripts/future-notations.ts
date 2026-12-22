// 今後の弾（staging）の未実装カードで、実装済みに前例の無いキーワードと表記を弾をまたいで数える（使い回しを先に決めるため）
//   npx tsx scripts/future-notations.ts BS26 BS27 ... [--md 出力.md]
import * as fs from "node:fs"
import { loadAllCards } from "../data/loadCards"
import { sentences } from "./notation-groups"
import { shapeOf } from "./effect-shape"

type Card = { cardId: string; name: string; effect?: string; effects?: unknown[] }
const norm = (s: string): string =>
    s.replace(/[「『]([^」』]{1,24})[」』]/g, (m, i: string) => (/(時|ステップ|発揮後|破壊後|アタック後)$/.test(i) ? m : "「X」"))
        .replace(/[0-9０-９]+/g, "N").replace(/赤|紫|緑|白|黄|青/g, "色").replace(/[\s　、。・･：:（）()]/g, "")
const kwOf = (s: string): string[] => [...s.matchAll(/【([^】：:]+)/g)].map((m) => m[1]!.replace(/[0-9０-９]+/g, ""))

const args = process.argv.slice(2)
const mdAt = args.indexOf("--md")
const sets = args.filter((a, i) => !a.startsWith("--") && i !== mdAt + 1)
const all = loadAllCards() as Card[]
const have = new Set(all.map((c) => c.cardId))
const known = new Set<string>(), knownKw = new Set<string>()
for (const c of all) if (c.effect && c.effects?.length) for (const s of sentences(c.effect)) { known.add(norm(s)); kwOf(s).forEach((k) => knownKw.add(k)) }

const kw = new Map<string, Set<string>>(), notes = new Map<string, { s: string; cards: Set<string>; sets: Set<string> }>()
for (const set of sets) {
    const cards = JSON.parse(fs.readFileSync(`data/staging/${set}.json`, "utf8")) as Card[]
    for (const c of cards) {
        if (have.has(c.cardId) || !c.effect) continue
        for (const s of sentences(c.effect)) {
            for (const k of kwOf(s)) if (!knownKw.has(k)) kw.set(k, (kw.get(k) ?? new Set()).add(`${c.cardId} ${c.name}`))
            const n = norm(s)
            if (known.has(n)) continue
            const e = notes.get(n) ?? { s, cards: new Set(), sets: new Set() }
            e.cards.add(`${c.cardId} ${c.name}`); e.sets.add(set); notes.set(n, e)
        }
    }
}
const out: string[] = [`# 今後の弾（${sets.join("・")}）の前例の無いキーワードと表記`, ""]
out.push(`新しいキーワード ${kw.size} 種／前例の無い表記 ${notes.size} 種（うち2枚以上 ${[...notes.values()].filter((e) => e.cards.size >= 2).length} 種）`, "")
out.push("## 新しいキーワード（枚数順）", "", "| キーワード | 枚数 | カード（先頭3枚） |", "| :-- | --: | :-- |")
for (const [k, v] of [...kw].sort((a, b) => b[1].size - a[1].size)) out.push(`| 【${k}】 | ${v.size} | ${[...v].slice(0, 3).join("・")} |`)
out.push("", "## 2枚以上に出る前例の無い表記（枚数順）", "", "| 枚数 | 弾 | 表記（例文） | 型 |", "| --: | :-- | :-- | :-- |")
for (const e of [...notes.values()].filter((e) => e.cards.size >= 2).sort((a, b) => b.cards.size - a.cards.size))
    out.push(`| ${e.cards.size} | ${[...e.sets].join(" ")} | ${e.s.replace(/\|/g, "｜").slice(0, 120)} | ${shapeOf(e.s) ?? "-"} |`)
if (mdAt >= 0) fs.writeFileSync(args[mdAt + 1]!, out.join("\n") + "\n")
console.log(out[2])
