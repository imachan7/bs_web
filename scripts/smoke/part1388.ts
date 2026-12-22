import assert from "node:assert/strict"
import { loadAllCards } from "../../data/loadCards"
import { seriesByEra, seriesLabel, seriesOf } from "../../public/src/deck/logic/series"

// 弾を足したのにビルダーの弾の名前・編に足し忘れると、絞り込みの「プロモ・その他」に落ちる（2026-12-13 BS31 で発生）。
// 配布カードだけの番号（BS55-XX01 など）は対象にしないよう、10枚以上ある弾だけを見る
const counts = new Map<string, number>()
for (const c of loadAllCards()) counts.set(seriesOf(c.cardId), (counts.get(seriesOf(c.cardId)) ?? 0) + 1)
const boosters = [...counts].filter(([s, n]) => /^BS\d+$/.test(s) && n >= 10).map(([s]) => s)
assert.ok(boosters.includes("BS31"), "BS31 が収録されている")
const others = seriesByEra(boosters).find((e) => e.heading === "プロモ・その他")!.series
assert.deepEqual(others, [], "編に入っていない弾がある（series.ts の ERAS に足す）")
assert.deepEqual(boosters.filter((s) => seriesLabel(s) === ""), [], "名前の無い弾がある（series.ts の SERIES_LABELS に足す）")
console.log("✅ 収録済みのブースターには、ビルダーの絞り込みの名前と編がある")

console.log("すべてのチェックに合格しました 🎉（part1388）")
