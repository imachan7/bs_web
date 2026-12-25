import assert from "node:assert/strict"
import { DECK_RECIPES } from "../../data/constants"
import { loadAllCards } from "../../data/loadCards"
import { seriesByEra, seriesGroupOf, seriesLabel, seriesOf } from "../../public/src/deck/logic/series"
import { AFTER_ERA_INDEX, AFTER_ERA_LABEL, eraIndexOfSeries, ERAS, OTHER_ERA_LABEL } from "../../shared/deckEra"
import { ERA_REVISIONS } from "../../shared/rules/regulation"

// 弾を足したのに編の表（shared/deckEra.ts の ERAS）や弾の名前に足し忘れると、絞り込みの「〜より後」「その他」に落ちる
// （2026-12-13 BS31、2026-12-23 十二神皇編がまるごと「烈火伝編より後」で発生）。10枚以上ある弾を見る
const counts = new Map<string, number>()
for (const c of loadAllCards()) counts.set(seriesOf(c.cardId), (counts.get(seriesOf(c.cardId)) ?? 0) + 1)
const sets = [...counts].filter(([s, n]) => /^(BS|SD|BSC)\d+$/.test(s) && n >= 10).map(([s]) => s)
assert.ok(sets.includes("BS31") && sets.includes("BSC20"), "BS31・BSC20 が収録されている")
assert.deepEqual(sets.filter((s) => (eraIndexOfSeries(s) ?? AFTER_ERA_INDEX) >= AFTER_ERA_INDEX), [], "編の表に入っていない弾がある（shared/deckEra.ts の ERAS に編を足す）")
assert.deepEqual(sets.filter((s) => seriesLabel(s) === ""), [], "名前の無い弾がある（series.ts の SERIES_LABELS に足す）")
// 編だけ先に足した時代は「禁止・制限あり」を選べないだけで、対戦はできる。改定の一覧が手に入ったら ERA_REVISIONS に足し、ここから外す
const REVISION_PENDING = ["神煌臨編"]
assert.deepEqual(ERAS.slice(ERA_REVISIONS.length).map((e) => e.heading), REVISION_PENDING, "編を足したら、終わりの改定（data/banlist）も足す")
// プロモも含めて、全カードがどれかの編の見出しに入る（「〜より後」「その他」が出たら、足した番号の編を書き忘れている）
const headings = seriesByEra([...new Set(loadAllCards().map((c) => seriesGroupOf(c.cardId)))]).map((g) => g.heading)
assert.deepEqual(headings.filter((h) => h === AFTER_ERA_LABEL || h === OTHER_ERA_LABEL), [], "編の決まっていないプロモがある（shared/deckEra.ts の PROMO_ERA か、series.ts の LATE_PROMO_HEADING に足す）")
// 構築済みデッキの商品を取り込んだら、そのまま選べるレシピ（data/constants.ts）も足す（2026-12-23 SD36 で忘れた）
// 取り込み途中の SD は、商品の全カードと構成（商品ページの保存が要る。docs/design/KOURIN_ERA.md）が
// 揃うまでレシピを作れないので、理由つきでここに書く。レシピが入ったら外す（残ると下で落ちる）
const RECIPE_PENDING: string[] = []
const recipeKeys = Object.keys(DECK_RECIPES)
const products = [...counts.keys()].filter((s) => /^SD\d+$/.test(s))
const hasRecipe = (s: string) => recipeKeys.some((k) => k.startsWith(s.toLowerCase()))
assert.deepEqual(products.filter((s) => !hasRecipe(s) && !RECIPE_PENDING.includes(s)), [], "レシピの無い構築済みデッキがある（data/constants.ts の DECK_RECIPES に足す）")
assert.deepEqual(RECIPE_PENDING.filter((s) => hasRecipe(s) || !products.includes(s)), [], "レシピが入った（またはカードが無い）SD が取り込み途中の一覧に残っている")
console.log("✅ 収録済みの弾には、ビルダーの絞り込みの名前と編がある")

console.log("すべてのチェックに合格しました 🎉（part1388）")
