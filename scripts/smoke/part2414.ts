// smoke パート2414（発動している効果の文：1つの効果だけを出し、決まらなければ全文でなく「分からない」を返す。shared/rules/activeEffect.ts）
import { assert, getCard } from "./helpers"
import { loadAllCards } from "../../data/loadCards"
import { activeEffectText } from "../../shared/rules/activeEffect"
import { rebirthEffectId } from "../../shared/rules/effectSectionMatch"
import type { CardData } from "../../server/src/type"

console.log("=== 1. 全カードのマジックとバースト：使ったタイミングの文が必ず1つに決まる ===")
{
    const lost: string[] = []
    let seen = 0
    for (const c of loadAllCards()) {
        for (const e of c.effects) {
            if (e.kind !== "magic" && e.kind !== "burst") continue
            seen++
            const text = activeEffectText(c, e.kind === "magic" ? { by: "magic", timing: e.timing } : { by: "burst" })
            if (!text) lost.push(`${c.cardId} ${e.id}`)
        }
    }
    assert(seen > 2000 && lost.length === 0, `マジック・バースト${seen}件の文が出せる（出せない: ${lost.join(" ") || "なし"}）`)
}

console.log("=== 2. 《転醒》：前後の効果とくっつかず、その《転醒》だけを出す ===")
{
    const front = {
        ...getCard("BS01-002"), face: "front", backFace: "X", rebirth: [{}, {}],
        effect: "手札にあるこのカードは、召喚できる。\nLv1･Lv2《転醒：自分のカウント3以下》(転醒は同時に使えない)\nこのスピリットがアタックしたとき、裏返せる。\nLv2『このスピリットのアタック/ブロック時』\nこのスピリットは回復する。\n【合体中】《六天転醒：自分のカウント3以下》\nバトル終了時、裏返せる。",
    } as unknown as CardData
    const first = activeEffectText(front, { by: "id", effectId: rebirthEffectId(0) })
    const second = activeEffectText(front, { by: "id", effectId: rebirthEffectId(1) })
    assert(first === "Lv1･Lv2《転醒：自分のカウント3以下》(転醒は同時に使えない)\nこのスピリットがアタックしたとき、裏返せる。", "1つ目の《転醒》の2行だけ")
    assert(second?.includes("バトル終了時") === true && !second.includes("アタックしたとき"), "2つ目の《転醒》は2つ目の文")
    assert(activeEffectText(front, { by: "id", effectId: rebirthEffectId(2) }) === null, "無い番号は「分からない」")
}

console.log("=== 3. 番号が無いとき：効果が1つのカードはその文、2つ以上なら全文を出さない ===")
{
    const two = { ...getCard("BS01-002"), effect: "Lv1『このスピリットの召喚時』\n1枚ドローする。\nLv2『このスピリットのアタック時』\nBP+1000する。" } as CardData
    const one = { ...two, effect: "Lv1『このスピリットの召喚時』\n1枚ドローする。" } as CardData
    assert(activeEffectText(two, { by: "id", effectId: undefined }) === null, "2つ以上なら null")
    assert(activeEffectText(one, { by: "id", effectId: undefined }) === one.effect, "1つならその文")
}

console.log("すべてのチェックに合格しました 🎉（part2414）")
