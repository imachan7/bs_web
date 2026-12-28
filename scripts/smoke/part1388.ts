import assert from "node:assert/strict"
import { assert as countPass } from "./helpers"
import { DECK_RECIPES } from "../../data/constants"
import { readFileSync } from "node:fs"
import { loadAllCards, loadReleasedCards } from "../../data/loadCards"
import { seriesByEra, seriesGroupOf, seriesLabel, seriesOf } from "../../public/src/deck/logic/series"
import { AFTER_ERA_INDEX, AFTER_ERA_LABEL, eraIndexOfSeries, ERAS, OTHER_ERA_LABEL } from "../../shared/deckEra"
import { ERA_REVISIONS } from "../../shared/rules/regulation"

// 弾を足したのに編の表（shared/deckEra.ts の ERAS）や弾の名前に足し忘れると、絞り込みの「〜より後」「その他」に落ちる
// （2026-12-13 BS31、2026-12-23 十二神皇編がまるごと「烈火伝編より後」で発生）。10枚以上ある弾を見る
// 編を足すには終わりの改定（data/banlist）も要り、そのカード名が揃うまで足せないので、本番で見える弾だけを見る
const releasedCards = loadReleasedCards(true)
const releasedPrefixes = new Set(releasedCards.map((c) => c.cardId.split("-")[0]!))
const counts = new Map<string, number>()
for (const c of loadAllCards()) counts.set(seriesOf(c.cardId), (counts.get(seriesOf(c.cardId)) ?? 0) + 1)
const sets = [...counts].filter(([s, n]) => /^(BS|SD|BSC)\d+$/.test(s) && n >= 10 && releasedPrefixes.has(s)).map(([s]) => s)
assert.ok(sets.includes("BS31") && sets.includes("BSC20"), "BS31・BSC20 が収録されている")
assert.deepEqual(sets.filter((s) => (eraIndexOfSeries(s) ?? AFTER_ERA_INDEX) >= AFTER_ERA_INDEX), [], "編の表に入っていない弾がある（shared/deckEra.ts の ERAS に編を足す）")
assert.deepEqual(sets.filter((s) => seriesLabel(s) === ""), [], "名前の無い弾がある（series.ts の SERIES_LABELS に足す）")
assert.equal(ERA_REVISIONS.length, ERAS.length, "編を足したら、終わりの改定（data/banlist）も足す")
// プロモも含めて、本番で見える全カードがどれかの編の見出しに入る（「〜より後」「その他」が出たら、足した番号の編を書き忘れている）
const headings = seriesByEra([...new Set(releasedCards.map((c) => seriesGroupOf(c.cardId)))]).map((g) => g.heading)
assert.deepEqual(headings.filter((h) => h === AFTER_ERA_LABEL || h === OTHER_ERA_LABEL), [], "編の決まっていないプロモがある（shared/deckEra.ts の PROMO_ERA か、series.ts の LATE_PROMO_HEADING に足す）")
// 構築済みデッキの商品を取り込んだら、そのまま選べるレシピ（data/constants.ts）も足す（2026-12-23 SD36 で忘れた）
// 取り込み途中の SD は、商品の全カードと構成（商品ページの保存が要る。docs/design/KOURIN_ERA.md）が
// 揃うまでレシピを作れないので、理由つきでここに書く。レシピが入ったら外す（残ると下で落ちる）
const RECIPE_PENDING: string[] = [
    "SD54", // 取り込み途中（u01 のみ追加済み）
    "SD53", // 取り込み途中（u08 のみ追加済み）
    "SD52", // 取り込み途中（u01 のみ追加済み）
    "SD50", // 取り込み途中（全カード・レシピ未登録）
    "SD54", // 取り込み途中（u12 のみ追加済み）
    "SD48", // 取り込み途中（docs/design/CHOUKOURIN_ERA.md）
]
const recipeKeys = Object.keys(DECK_RECIPES)
const products = [...counts.keys()].filter((s) => /^SD\d+$/.test(s))
const hasRecipe = (s: string) => recipeKeys.some((k) => k.startsWith(s.toLowerCase()))
assert.deepEqual(products.filter((s) => !hasRecipe(s) && !RECIPE_PENDING.includes(s)), [], "レシピの無い構築済みデッキがある（data/constants.ts の DECK_RECIPES に足す）")
assert.deepEqual(RECIPE_PENDING.filter((s) => hasRecipe(s) || !products.includes(s)), [], "レシピが入った（またはカードが無い）SD が取り込み途中の一覧に残っている")
console.log("✅ 収録済みの弾には、ビルダーの絞り込みの名前と編がある")

// 本番で見せる弾の一覧（data/released-sets.json）。書き間違いは黙って隠れるので、カードのある弾だけかを見る
const released = JSON.parse(readFileSync("data/released-sets.json", "utf-8")) as string[]
const prefixes = new Set(loadAllCards().map((c) => c.cardId.split("-")[0]!))
assert.deepEqual(released.filter((s, i) => !prefixes.has(s) || released.indexOf(s) !== i), [], "released-sets.json に、カードの無い弾か重複がある")
assert.deepEqual(RECIPE_PENDING.filter((s) => released.includes(s)), [], "レシピの無い構築済みデッキを公開しようとしている")
process.env.NODE_ENV = "production"
const shown = new Set(loadReleasedCards().map((c) => c.cardId.split("-")[0]!))
delete process.env.NODE_ENV
assert.deepEqual([...shown].sort(), [...released].sort(), "本番で読むカードが released-sets.json の弾と一致しない")
assert.equal(loadReleasedCards().length, loadAllCards().length, "開発中は全部のカードを読む")
console.log("✅ 本番では公開する弾だけを読む（隠している弾: " + [...prefixes].filter((s) => !shown.has(s)).join("、") + "）")

countPass(true, "part1388 の確認を全部通った") // node:assert は落ちると例外になる。ここまで来た印をランナーに数えさせる
console.log("すべてのチェックに合格しました 🎉（part1388）")
