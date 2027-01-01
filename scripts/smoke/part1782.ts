// smoke パート1782（効果文の節の切り出し：【封印時】だけの行は次の節の頭に付く。#1761）
import { loadAllCards } from "../../data/loadCards"
import { matchEffectSections } from "../../shared/rules/effectSectionMatch"
import { assert, getCard } from "./helpers"
import { effectSections, isEffectBadgeOnlyLine } from "../../shared/rules/effectSections"
import { activeEffectText } from "../../shared/rules/activeEffect"

const TIGER = "BS37-X01" // 寅の十二神皇リボル・ティーガ（赤・コスト7）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TIGER).name === "寅の十二神皇リボル・ティーガ" && getCard(TIGER).cost === 7, "TIGERはリボル・ティーガ")
}

console.log("=== 1. BS37-X01 の3節：2・3節目の頭に【封印時】が付く ===")
{
    const sections = effectSections(getCard(TIGER).effect)
    assert(sections.length === 3, `節は3つ（実際 ${sections.length}）`)
    assert(sections[0]?.[0]?.includes("【封印】") === true && sections[0]?.includes("【封印時】") === false, "1節目は【封印】で【封印時】は付かない")
    assert(sections[1]?.[0] === "【封印時】" && sections[1]?.[1]?.includes("【砲撃】") === true, "2節目は【封印時】＋【砲撃】")
    assert(sections[2]?.[0] === "【封印時】" && sections[2]?.[1] === "Lv2･Lv3", "3節目は【封印時】＋Lv2･Lv3")
}

console.log("=== 2. 同時誘発の札でも【封印時】が抜けない ===")
{
    const text = activeEffectText(getCard(TIGER), { by: "id", effectId: "BS37-X01-e2" })!
    assert(text.startsWith("【封印時】\nLv1･Lv2･Lv3【砲撃】"), `e2 の札は【封印時】から始まる（実際: ${text.split("\n")[0]}）`)
}

console.log("=== 3. 札だけの行の形 ===")
{
    assert(isEffectBadgeOnlyLine("【封印時】"), "【封印時】だけの行は札だけ")
    assert(isEffectBadgeOnlyLine("【召喚条件：自分の赤スピリット1体以上】"), "【召喚条件：…】だけの行も札だけ")
    assert(!isEffectBadgeOnlyLine("Lv1･Lv2･Lv3【砲撃】『このスピリットのアタック時』"), "見出し行は札だけではない")
    assert(!isEffectBadgeOnlyLine("自分のデッキを上から2枚オープンできる。"), "本文は札だけではない")
    // 札の次が本文なら、その札が見出しの節になる（次の節に吸われない）
    const combined = effectSections("【合体時】\nこのスピリットは、相手のブレイヴの効果を受けない。\nLv2『このスピリットのアタック時』\n相手のスピリット1体を破壊する。")
    assert(combined.length === 2 && combined[0]?.[0] === "【合体時】" && combined[1]?.[0]?.startsWith("Lv2") === true, "【合体時】＋本文は1節で、次の節と分かれる")
    // 札だけの行が末尾にあっても消えない
    const tail = effectSections("Lv1『このスピリットの召喚時』\nカードを1枚引く。\n【封印時】")
    assert(tail.length === 2 && tail[1]?.[0] === "【封印時】", "末尾の札だけの行も残る")
}

console.log("=== 《煌臨》の効果は、全カードで《煌臨》の節1つに決まる ===")
{
    const bad: string[] = []
    for (const c of loadAllCards()) for (const e of c.effects) {
        const heads = matchEffectSections(c, e).map((x) => /^(?:フラッシュ|メイン)?《(?:檀黎斗神|神|超)?煌臨：/m.test(x.heading))
        if (e.kind === "kourin" ? heads.length !== 1 || !heads[0] : heads.length === 1 && heads[0]) bad.push(e.id)
    }
    assert(bad.length === 0, `《煌臨》の節を引き違えた効果が無い（${bad.join("、")}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1782）")
