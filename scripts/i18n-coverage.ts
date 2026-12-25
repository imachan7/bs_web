// サーバーの文がどれだけ英語になるかを、全カードの火入れで出たログ・案内・選択肢で測る（docs/design/LOCALIZATION.md §4）。CI には入れない。
//   npx tsx scripts/i18n-coverage.ts            … 訳（messages.json）で測る
//   npx tsx scripts/i18n-coverage.ts --shape    … 訳がまだ無くても、型に合うかだけを測る
//   --show … 日本語が残った文を出す。PARTS=8 … カードの1/8だけで測る（既定 4）
import * as fs from "node:fs"
import * as path from "node:path"
import { loadAllCards } from "../data/loadCards"
import { registerCardNames, setLang, trMessage } from "../shared/i18n"
import { collectMessages } from "./i18n-messages"
import { fireAll } from "./smoke/fireAll"

const read = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, "../data/i18n/en", name), "utf-8"))
const JAPANESE = /[ぁ-んァ-ヶ一-龠]/
const shape = process.argv.includes("--shape") ? Object.fromEntries(collectMessages().map((k) => [k, `<${(k.match(/\{\d+\}/g) ?? []).join(" ")}>`])) : {}
setLang("en", { ui: { ...read("families.json"), ...read("ui.json") }, cards: read("cards.json"), messages: { ...shape, ...read("messages.json") } })
registerCardNames(loadAllCards())

const seen = new Map<string, string>()
const print = console.log
console.log = () => {}
fireAll(
    {
        setup: (s) => {
            s.interactiveTargets = true
            s.players.p1.name = "Alice"
            s.players.p2.name = "Bob"
        },
        onPending: (_, s) => {
            if (s.pendingChoice) {
                seen.set(s.pendingChoice.prompt, "案内")
                for (const o of s.pendingChoice.options ?? []) seen.set(o, "選択肢")
            }
            for (const line of s.log) seen.set(line, "ログ")
            s.log.length = 0
        },
    },
    { index: 1, total: Number(process.env.PARTS ?? 4) },
)
console.log = print
for (const kind of ["ログ", "案内", "選択肢"]) {
    const texts = [...seen].filter(([, k]) => k === kind).map(([t]) => t)
    const left = texts.filter((t) => JAPANESE.test(trMessage(t)))
    console.log(`${kind} ${texts.length} 種・日本語が残る ${left.length} 種（${Math.round(100 - (100 * left.length) / texts.length)}% 訳せる）`)
    if (process.argv.includes("--show")) for (const t of left) console.log(`  ${t} → ${trMessage(t)}`)
}
