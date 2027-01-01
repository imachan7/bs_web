// smoke パート1795（効果エントリと効果文の節対応：手がかり語・nth推測の廃止。#1630）
import { assert, getCard } from "./helpers"
import {
    matchEffectSections,
} from "../../shared/rules/effectSectionMatch"
import { activeEffectText } from "../../shared/rules/activeEffect"
import { checkEffectSections } from "../check-effect-sections"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("SD26-007").name === "リューマン・スカイハイ", "SD26-007はリューマン・スカイハイ")
    assert(getCard("BS17-064").name === "死者の湖", "BS17-064は死者の湖")
    assert(getCard("BS37-X01").name === "寅の十二神皇リボル・ティーガ", "BS37-X01はリボル・ティーガ")
    assert(getCard("BS11-X06").name === "天秤造神リブラ・ゴレム", "BS11-X06は天秤造神リブラ・ゴレム")
}

console.log("=== 1. SD26-007 の e1・e2 が正しい節に対応する ===")
{
    const card = getCard("SD26-007")
    const e1 = activeEffectText(card, { by: "id", effectId: "SD26-007-e1" })!
    const e2 = activeEffectText(card, { by: "id", effectId: "SD26-007-e2" })!
    assert(e1.includes("【Uトリガー】Lv3･Lv4『このアルティメットのバトル時』"), `e1はUトリガーの節（実際: ${e1.split("\n")[0]}）`)
    assert(!e1.includes("デッキから1枚ドロー"), "e1にLv4の節が混ざらない")
    assert(e2.startsWith("Lv4『自分のアタックステップ』"), `e2はLv4の節（実際: ${e2.split("\n")[0]}）`)
    assert(e2.includes("デッキから1枚ドロー"), "e2はドローの本文")
    assert(!e2.includes("Uトリガー"), "e2にUトリガーの節が混ざらない")
}

console.log("=== 2. phase 無しの fieldEvent も手がかり語「とき」で別節へずれない（BS17-064-e1） ===")
{
    const card = getCard("BS17-064")
    const e1 = activeEffectText(card, { by: "id", effectId: "BS17-064-e1" })!
    assert(e1.startsWith("Lv1･Lv2『自分のバースト発動後』"), `e1はLv1･Lv2『自分のバースト発動後』（実際: ${e1.split("\n")[0]}）`)
    assert(!e1.includes("お互いのアタックステップ"), "e1にLv2の節が混ざらない")
}

console.log("=== 3. 【封印】が【封印時】の節に誤一致しない（BS37-X01-e1 / e2） ===")
{
    const card = getCard("BS37-X01")
    const e1 = activeEffectText(card, { by: "id", effectId: "BS37-X01-e1" })!
    const e2 = activeEffectText(card, { by: "id", effectId: "BS37-X01-e2" })!
    assert(e1.startsWith("Lv1･Lv2･Lv3【封印】"), `e1は【封印】の節（実際: ${e1.split("\n")[0]}）`)
    assert(!e1.includes("【砲撃】"), "e1に【封印時】【砲撃】の節が混ざらない")
    assert(e2.startsWith("【封印時】\nLv1･Lv2･Lv3【砲撃】"), `e2は【封印時】【砲撃】の節（実際: ${e2.split("\n")[0]}）`)
}

console.log("=== 4. 1つに決まらないときは推測せず候補の節をすべてつないで出す（BS11-X06-e2） ===")
{
    const card = getCard("BS11-X06")
    const entry = card.effects.find((e) => e.id === "BS11-X06-e2")!
    const matched = matchEffectSections(card, entry, { stripReminders: true })
    assert(matched.length === 2, `同じ見出しの2節が両方候補になる（実際: ${matched.length}件）`)
    const text = activeEffectText(card, { by: "id", effectId: "BS11-X06-e2" })!
    for (const sec of matched) {
        assert(text.includes(sec.lines.join("\n")), `候補節がすべて含まれる: ${sec.heading}`)
    }
}

console.log("=== 4b. 【連鎖】は直前の効果の続きとして、本体の効果文ごと出す（BS19-006-e1） ===")
{
    const text = activeEffectText(getCard("BS19-006"), { by: "id", effectId: "BS19-006-e1" })!
    assert(/^Lv.*『/.test(text) && text.includes("相手のスピリット1体を破壊する") && text.includes("【連鎖"), `本体の見出しから【連鎖】まで続けて出る（実際: ${text.split("\n")[0]}）`)
    // 【連鎖】は見出しの Lv で見る（Q774・Q775）。見出しに Lv1 が無いのにデータだけ Lv1 から発揮していた5枚
    for (const [id, eid] of [["BS21-036", "e2"], ["BS21-043", "e2"], ["BS21-X03", "e3"], ["BS21-X05", "e3"], ["BS24-032", "e2"]] as const) {
        const e = getCard(id).effects.find((x) => x.id === `${id}-${eid}`) as { levels?: number[] }
        assert(e.levels?.includes(1) === false, `${id} の【連鎖】は Lv1 では発揮しない`)
    }
}

console.log("=== 5. 全カード×全エントリで一意特定の Lv 食い違いが0件 ===")
{
    const summary = checkEffectSections()
    assert(summary.lvMismatchUnique.length === 0, `一意特定のLv食い違いは0件（実際: ${summary.lvMismatchUnique.length}件）`)
}

console.log("すべてのチェックに合格しました 🎉（part1795）")
