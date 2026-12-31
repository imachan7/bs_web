// smoke パート2359（SD54-009 クシャトリヤ：起動効果2つの選択肢文言が区別できること）
// 同じ Lv・同じ「フラッシュ」見出しの節が2つあるカードは、phaseTurn（お互いの／自分の）で
// 節を分けられないと選択肢が「クシャトリヤの効果（効果を発動）」×2になって区別できない
import { assert, getCard } from "./helpers"
import { effectSectionChoiceText } from "../../shared/rules/effectSectionMatch"

console.log("=== 前提: カードの機械確認 ===")
{
    const k = getCard("SD54-009")
    assert(k.name === "クシャトリヤ" && k.type === "spirit", "SD54-009はクシャトリヤ（スピリット）")
    assert(getCard("CB08-075").name === "ライドベンダー", "CB08-075はライドベンダー")
}

console.log("=== 1. クシャトリヤの起動効果2つが別の節になる ===")
{
    const k = getCard("SD54-009")
    const e2 = effectSectionChoiceText(k, "SD54-009-e2")
    const e3 = effectSectionChoiceText(k, "SD54-009-e3")
    assert(e2 !== null && e2.heading.includes("お互いのアタックステップ") && e2.body.includes("BP4000"), `e2はお互い・BP4000側: ${JSON.stringify(e2)}`)
    assert(e3 !== null && e3.heading.includes("自分のアタックステップ") && e3.body.includes("BP12000"), `e3は自分・BP12000側: ${JSON.stringify(e3)}`)
}

console.log("=== 2. phaseTurn のある側だけがその節になる（CB08-075） ===")
{
    const c = getCard("CB08-075")
    const e2 = effectSectionChoiceText(c, "CB08-075-e2")
    assert(e2 !== null && e2.heading.includes("自分のアタックステップ") && !e2.body.includes("バースト1つの内容を見る"), `e2は自分のアタックステップ側だけ: ${JSON.stringify(e2)}`)
}

console.log("すべてのチェックに合格しました 🎉（part2359）")
