// 取り込み中の弾を目標にして測る（2026-12-02 ユーザー指示「一旦 BS24 は全部読めるようにしよう」）。
//   npx tsx scripts/effect-compiler/target.ts <作業場所> <弾> [--list]
//   例: npx tsx scripts/effect-compiler/target.ts ../sd24 BS24 --list
// 実装済みのカードは <作業場所>/data/cards の手書きと突き合わせ、未実装のカードは
// <作業場所>/data/staging/<弾>.json の効果文から下書きがどれだけ出るかを数える。
// 取り込み中の弾のデータをこのブランチへ持ち込まずに測るための入口（PR を混ぜない）
import * as fs from "fs"
import * as path from "path"
import type { CardData } from "../../server/src/type"
import { compileCard, checkPacking } from "./lower"
import { compareCard } from "./compare"

const [root, set] = process.argv.slice(2)
const list = process.argv.includes("--list")
if (!root || !set) {
    console.error("使い方: target.ts <作業場所> <弾> [--list]")
    process.exit(1)
}
const cardsDir = path.join(root, "data", "cards")
const implemented = new Map<string, CardData>()
for (const file of fs.readdirSync(cardsDir).filter((f) => f.endsWith(".json"))) {
    for (const c of JSON.parse(fs.readFileSync(path.join(cardsDir, file), "utf-8")) as CardData[]) {
        if (c.cardId.startsWith(`${set}-`)) implemented.set(c.cardId, c)
    }
}
const staging = JSON.parse(fs.readFileSync(path.join(root, "data", "staging", `${set}.json`), "utf-8")) as CardData[]

type Row = { cardId: string; status: string; entries: number; unread: { reason: string; text: string }[]; mismatch: number }
const rows: Row[] = []
let blocksRead = 0, blocksUnread = 0
for (const s of staging) {
    if (!s.effect || s.effect.trim() === "") continue
    const hand = implemented.get(s.cardId)
    const effect = hand?.effect ?? s.effect
    const r = compileCard({ cardId: s.cardId, type: s.type, effect, colors: hand?.colors ?? s.colors })
    if (checkPacking(effect, r) !== null) throw new Error(`${s.cardId} の敷き詰めが崩れた`)
    blocksRead += r.entries.length
    blocksUnread += r.unparsed.length
    const unread = r.unparsed.map((u) => ({ reason: u.reason, text: u.text.replace(/\s+/g, " ").trim() }))
    if (hand === undefined) {
        rows.push({ cardId: s.cardId, status: unread.length === 0 ? "未実装・全部下書きできる" : "未実装・一部下書き", entries: r.entries.length, unread, mismatch: 0 })
        continue
    }
    const cmp = compareCard(r.entries, r.unparsed.length, hand.effects ?? [])
    const mismatch = cmp.compilerOnly.length + (cmp.handwrittenOnlyClass === "mismatch" ? cmp.handwrittenOnly.length : 0)
    const status = mismatch > 0 ? "実装済み・食い違いあり" : unread.length === 0 ? "実装済み・全部読めて一致" : "実装済み・読めた所は一致"
    rows.push({ cardId: s.cardId, status, entries: r.entries.length, unread, mismatch })
}

const byStatus = new Map<string, number>()
for (const r of rows) byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1)
console.log(`${set}: 効果文のあるカード ${rows.length}枚・読めたエントリ ${blocksRead}・読めないブロック ${blocksUnread}・ブロック単位の読めた割合 ${(100 * blocksRead / (blocksRead + blocksUnread)).toFixed(1)}%`)
for (const [k, v] of [...byStatus].sort()) console.log(`  ${k}: ${v}枚`)

const reasons = new Map<string, number>()
for (const r of rows) for (const u of r.unread) {
    const k = u.reason.replace(/[0-9]+/g, "N").replace(/（当たりかけ.*$/, "").slice(0, 60)
    reasons.set(k, (reasons.get(k) ?? 0) + 1)
}
console.log("\n## 読めないブロックの理由")
for (const [k, v] of [...reasons].sort((a, b) => b[1] - a[1])) console.log(`${String(v).padStart(4)}  ${k}`)

if (list) {
    console.log("\n## カードごと")
    for (const r of rows) {
        if (r.unread.length === 0 && r.mismatch === 0) continue
        console.log(`${r.cardId}  ${r.status}（読めた ${r.entries}・読めない ${r.unread.length}${r.mismatch ? `・食い違い ${r.mismatch}` : ""}）`)
        for (const u of r.unread) console.log(`    [${u.reason.slice(0, 40)}] ${u.text.slice(0, 90)}`)
    }
}
