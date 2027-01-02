// smoke パート2500：トラッシュで働く効果の種類が、調べる一覧（WHILE_IN_TRASH_KINDS）にそろっている。
// 一覧に無い種類はトラッシュを見に行かない（見に行くと常時効果の判定が何十倍も遅くなる。2027-01-02）ので、足し忘れると効果が働かない
import { assert } from "./helpers"
import { ALL_CARDS } from "../../server/src/logic/GameState"
import { whileInTrashKinds } from "../../shared/rules/level"

let used = 0
const missing: string[] = []
for (const c of ALL_CARDS) {
    try {
        if (whileInTrashKinds(c.cardId).size > 0) used++
    } catch (e) {
        missing.push((e as Error).message)
    }
}
assert(missing.length === 0, `全カードの種類が一覧にある（${missing.join("・")}）`)
assert(used > 0, `トラッシュで働く効果を持つカードがある（${used}枚）`)

console.log("すべてのチェックに合格しました 🎉（part2500）")
