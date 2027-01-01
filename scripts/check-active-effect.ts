// 画面で効果文を自分で切り出していないかの検査。発動している効果の文は public/src/ui/activeEffect.ts からだけ出す（2027-01-01 ユーザー決定）。
// 画面ごとに切り出していた間は、どの効果か分からないときに全文が出て、人に指摘されるまで気づけなかった
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(__dirname, "../public/src")
// 1か所の例外ごとに、効果の発動を出す表示でない理由を書く
const ALLOW: Record<string, string> = {
    "ui/activeEffect.ts": "部品そのもの",
    "renderer.ts effectSectionChoiceText": "起動効果の選択肢の見出しと本文。決まらなければ出さない",
    "ui/choiceBanner.ts sectionsOfEffectId": "「処理中」の札の見出しだけを引く。本文は部品から出す",
}
const BANNED = /\b(effectSections|parseEffectSections|matchEffectSections|sectionsOfEffectId|effectSectionChoiceText|activeEffectText)\s*\(|\.effect\s*\.\s*(?:slice|split|indexOf|search|match|substring)\b/g

const bad: string[] = []
const used = new Set<string>()
for (const rel of readdirSync(ROOT, { recursive: true, encoding: "utf8" })) {
    if (!/\.(ts|svelte)$/.test(rel)) continue
    readFileSync(join(ROOT, rel), "utf8").split("\n").forEach((line, i) => {
        if (/^\s*(\/\/|\*)/.test(line)) return
        for (const m of line.matchAll(BANNED)) {
            const key = [rel, `${rel} ${m[1] ?? ""}`].find((k) => k in ALLOW)
            if (key !== undefined) used.add(key)
            else bad.push(`public/src/${rel}:${i + 1} ${m[0]}`)
        }
    })
}
const stale = Object.keys(ALLOW).filter((k) => !used.has(k))
if (bad.length > 0) console.error(`❌ 効果文を画面で直接切り出している（ui/activeEffect.ts を使う）\n  ${bad.join("\n  ")}`)
if (stale.length > 0) console.error(`❌ もう使われていない例外: ${stale.join("、")}`)
if (bad.length > 0 || stale.length > 0) process.exit(1)
console.log("✅ 発動している効果の文は、共通の部品からだけ出している")
