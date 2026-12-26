import assert from "node:assert/strict"
import { loadAllBanlists } from "../../data/loadBanlists"
import { eraIndexOfSeries, ERAS } from "../../shared/deckEra"
import { banlistForEra, regulationProblems, setBanlists } from "../../shared/rules/regulation"
import { setCardLookup } from "../../shared/cardDb"
import { assert as countPass, getCard } from "./helpers"

// 煌臨編の禁止・制限（第19回改定 2017/9/1〜2018/3/31。Wiki の改定ページ）と、制限＜20＞
setBanlists(loadAllBanlists())
setCardLookup(getCard)
const KOURIN = ERAS.findIndex((e) => e.heading === "煌臨編")
const BOOBOO = "P16-26"
assert.equal(getCard(BOOBOO).name, "BooBooマン")
assert.ok(["BS40", "SD42", "BSC31", "CB04", "P17"].every((s) => eraIndexOfSeries(s) === KOURIN), "煌臨編の商品")
assert.ok(banlistForEra(KOURIN)?.limit1.includes("申の十二神皇ハヌマーリン") && !banlistForEra(KOURIN - 1)?.limit1.includes("申の十二神皇ハヌマーリン"), "ハヌマーリンは煌臨編で制限になった")

const at = (era: number, n: number): string[] => regulationProblems({ [BOOBOO]: n }, { from: null, to: era, banlist: true })
assert.deepEqual(at(KOURIN, 20), [])
assert.deepEqual(at(KOURIN, 21), ["BooBooマンは煌臨編の制限カード＜20＞です（20枚まで、現在21枚）"])
assert.deepEqual(at(KOURIN - 1, 21), [], "十二神皇編までは何枚でも入れられる")
console.log("✅ 煌臨編では BooBooマン は20枚まで（21枚は止まり、十二神皇編なら止まらない）")
countPass(true, "part1859 の確認を全部通った") // node:assert は落ちると例外になる。ここまで来た印をランナーに数えさせる
console.log("すべてのチェックに合格しました 🎉（part1859）")
