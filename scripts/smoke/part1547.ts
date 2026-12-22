// smoke パート1547（デッキビルダーの時代チェック：regulationProblems で問題を全件返す）
import { assert, getCard } from "./helpers"
import { banlistForEra, checkRegulation, regulationProblems, type Regulation } from "../../shared/rules/regulation"

const EVIL = "BS01-124" // イビルオーラ（烈火伝編で禁止）
const STORM = "BS14-100" // ストームアタック（烈火伝編で制限＜1＞）
const REKKA: Regulation = { from: null, to: 5, banlist: true } // 烈火伝編まで・禁止制限あり
const NONE: Regulation = { from: null, to: null, banlist: false }

console.log("=== 前提: カードと改定データの機械確認 ===")
{
    assert(getCard(EVIL).name === "イビルオーラ" && banlistForEra(5)?.banned.includes("イビルオーラ") === true, "イビルオーラは烈火伝編で禁止")
    assert(getCard(STORM).name === "ストームアタック" && banlistForEra(5)?.limit1.includes("ストームアタック") === true, "ストームアタックは烈火伝編で制限＜1＞")
}

console.log("=== 1. 動く場面（禁止と制限超過が両方あるデッキで2件返る） ===")
{
    const deck = { [EVIL]: 1, [STORM]: 2 }
    const problems = regulationProblems(deck, REKKA)
    assert(problems.length === 2, `禁止と制限超過で2件返る（実際: ${problems.length}）`)
    assert(problems[0] === "イビルオーラは烈火伝編の禁止カードです", `1件目は禁止: ${problems[0]}`)
    assert(problems[1] === "ストームアタックは烈火伝編の制限カード＜1＞です（1枚まで、現在2枚）", `2件目は制限超過: ${problems[1]}`)
    assert(checkRegulation(deck, REKKA) === problems[0], "checkRegulation は problems[0] と一致する")
}

console.log("=== 2. 動かない場面（問題なしのデッキ・制限なしでは空配列） ===")
{
    assert(regulationProblems({ [STORM]: 1 }, REKKA).length === 0, "制限＜1＞が1枚だけなら0件")
    assert(checkRegulation({ [STORM]: 1 }, REKKA) === null, "checkRegulation は null")
    assert(regulationProblems({ [EVIL]: 1, [STORM]: 2 }, NONE).length === 0, "制限なしでは0件")
}

console.log("すべてのチェックに合格しました 🎉（part1547）")
