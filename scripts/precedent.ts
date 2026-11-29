// 処理順の表（*_PLAN_*.md）の行の効果文に似た、実装済みカードの効果文と effects を引く（同じ文面の先例探し）。
//   npx tsx <このファイル> 表.md… [--top 3] [--min 0.5]
// カードは実行したディレクトリの data/loadCards.ts から読む（effects の入っている最新のワークツリーで回す）。
// 似ている度合いは、数字・カード名・色などをならした文字の2文字組の重なり（Jaccard）。言い回しの近さしか見ないので、
// 出た先例が同じ処理かは読んで確かめる
import * as fs from "node:fs"
import * as path from "node:path"

type Card = { cardId: string; name: string; type: string; effect?: string; effects?: { id?: string }[] }

const COLORS = /赤|紫|緑|白|黄|青/g
function norm(s: string): string {
    return s
        .replace(/[「『]([^」』]{1,20})[」』]/g, (m, inner: string) => (/(時|ステップ|発揮後|破壊後|アタック後)$/.test(inner) ? m : "「X」"))
        .replace(/[0-9０-９]+/g, "N")
        .replace(COLORS, "色")
        .replace(/[\s　、。・･：:（）()]/g, "")
}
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
    const top = Number(args[args.indexOf("--top") + 1] ?? 3) || 3
    const min = args.includes("--min") ? Number(args[args.indexOf("--min") + 1]) : 0.5
    const plans = args.filter((a, i) => a.endsWith(".md") && args[i - 1] !== "--top" && args[i - 1] !== "--min")
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { loadAllCards } = require(path.join(process.cwd(), "data/loadCards")) as { loadAllCards: () => Card[] }
    const pool: { card: Card; clause: string; g: Set<string> }[] = []
    for (const card of loadAllCards()) {
        if (!card.effect || !card.effects || card.effects.length === 0) continue
        // 見出し（Lv…『』・【】で始まる行）ごとに節に分ける。見出しの次の行は本文として同じ節に入れる
        const clauses: string[] = []
        for (const line of card.effect.split("\n")) {
            if (clauses.length === 0 || /^(Lv|【|『|フラッシュ|メイン)/.test(line)) clauses.push(line)
            else clauses[clauses.length - 1] += line
        }
        for (const c of clauses) pool.push({ card, clause: c, g: grams(norm(c)) })
    }
    for (const plan of plans) {
        let cardId = "?"
        for (const l of fs.readFileSync(plan, "utf8").split("\n")) {
            const h = l.match(/^## (\S+) /)
            if (h) cardId = h[1]!
            const r = l.match(/^\| *([0-9X]+-\d+) *\| *「(.*?)」：/)
            if (!r) continue
            const g = grams(norm(r[2]!))
            const best = pool
                .filter((p) => !cardId.startsWith(p.card.cardId.split("-")[0]! + "-") || p.card.cardId !== cardId)
                .map((p) => ({ ...p, s: jaccard(g, p.g) }))
                .filter((p) => p.s >= min)
                .sort((a, b) => b.s - a.s)
            const seen = new Set<string>()
            const picked = best.filter((p) => !seen.has(p.card.cardId) && (seen.add(p.card.cardId), true)).slice(0, top)
            console.log(`### ${cardId.replace(/-(\d+|X\d+)$/, "")}-${r[1]}`)
            // シリーズ共通のキーワード（【Uハンド】【スピリットソウル】【Uトリガー】【召喚条件】など）は、文面が違っても同じ部品で書く。
            // 同じキーワードを持つ実装済みカードを、言い回しの近さと別に必ず出す
            for (const kw of new Set([...r[2]!.matchAll(/【([^】：:]+)/g)].map((m) => m[1]!))) {
                const same = [...new Set(pool.filter((p) => p.clause.includes(`【${kw}`)).map((p) => p.card.cardId))]
                console.log(same.length === 0 ? `- 【${kw}】：実装済みのカードなし（新しい共通部品。ULTIMATE_PARTS.md を見る）` : `- 【${kw}】：実装済み ${same.length} 枚（${same.slice(0, 4).join("・")}${same.length > 4 ? " ほか" : ""}）`)
            }
            if (picked.length === 0) {
                console.log("- 先例なし\n")
                continue
            }
            for (const p of picked) {
                const json = JSON.stringify(p.card.effects)
                console.log(`- ${p.card.cardId} ${p.card.name}（${p.card.type}・似 ${p.s.toFixed(2)}）：${p.clause.slice(0, 120)}\n  effects: ${json.length > 700 ? json.slice(0, 700) + "…" : json}`)
            }
            console.log("")
        }
    }
}

main()
