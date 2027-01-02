import assert from "node:assert/strict"
import { assert as countPass } from "./helpers"
import { loadAllCards } from "../../data/loadCards"
import { colorGroupsOf } from "../../public/src/deck/logic/families"
import { buildMentionedKeywords, keywordFilterLabel, matchesKeywordFilter, ownedKeywordsOf } from "../../public/src/deck/logic/keywords"

// ビルダーのキーワードの絞り込み：効果文の見出しにあるキーワードが、一覧から漏れない（2026-12-23。【アクセル】102枚などが抜けていた）
const cards = loadAllCards()
const listed = new Set<string>()
for (const c of cards) for (const k of ownedKeywordsOf(c)) listed.add(keywordFilterLabel(k))

// キーワードではない見出し（【星座封印】は【封印】として、《零転醒》は《転醒》として出る。ほかは合体の状態・条件・シンボル・チーム名など）
const NOT_KEYWORD = /^(左|右|スピリット|アルティメット|ネクサス|\/)*合体(時|中)|条件|^チーム|^タイプ|封印(時|中)|^星座封印$|^零転醒$|シンボル|^WU|^XU|煌臨中|^歌$/
// 「【チーム：A/B】」に出てくる名前は、「【A】を持つ」と書かれていてもキーワードではない
const TEAMS = new Set(cards.flatMap((c) => [...(c.effect ?? "").matchAll(/【チーム：([^】]+)】/g)].flatMap((m) => m[1]!.split("/"))))
const count = new Map<string, number>()
for (const c of cards) {
    const heads = new Set([...(c.effect ?? "").matchAll(/^(?:フラッシュ|Lv[\d･Lv]+)?\s*[【《]([^】》：:]+)[：】》]/gm)].map((m) => m[1]!))
    for (const h of heads) count.set(h, (count.get(h) ?? 0) + 1)
}
const missing = [...count].filter(([h, n]) => n >= 3 && !listed.has(h) && !NOT_KEYWORD.test(h) && !TEAMS.has(h))
assert.deepEqual(missing, [], "3枚以上が持つのに、絞り込みに出ないキーワードがある（keywords.ts の TEXT_KEYWORDS か shared/keywords.ts に足す）")
console.log("✅ 3枚以上が持つキーワードは、ビルダーの絞り込みに全部出る")

const byKw = (k: string): number => cards.filter((c) => matchesKeywordFilter(c, new Set([k]), undefined, true, false)).length
assert.ok(byKw("accel") >= 60 && byKw("spiritSoul") >= 40, `アクセル ${byKw("accel")}枚・スピリットソウル ${byKw("spiritSoul")}枚`)
// 「【アクセル】を持つ」と書くだけのカードは、持つ側でなく「扱う」側
const mention = buildMentionedKeywords(cards)
const refOnly = cards.filter((c) => (c.effect ?? "").includes("【アクセル】") && !(c.effect ?? "").includes("【アクセル："))
assert.ok(refOnly.length > 0 && refOnly.every((c) => !ownedKeywordsOf(c).has("accel") && mention.get(c.cardId)?.has("accel")), "参照するだけのカードは持つ側に入らない")
console.log("✅ 【アクセル】を持つカードと、扱うだけのカードを分ける")

const color = colorGroupsOf(cards, new Set(["zoushoku", "clash", "braveDraw"]), ownedKeywordsOf)
assert.equal(color.get("zoushoku"), "yellow")
assert.equal(color.get("clash"), "red")
console.log("✅ キーワードを、持つカードの色で分ける（【増食】は黄・【激突】は赤）")
countPass(true, "part1854 の確認を全部通った") // node:assert は落ちると例外になる。ここまで来た印をランナーに数えさせる
console.log("すべてのチェックに合格しました 🎉（part1854）")
