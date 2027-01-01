// smoke パート2414（発動している効果の文：1つの効果だけを出し、決まらなければ全文でなく「分からない」を返す。shared/rules/activeEffect.ts）
import { assert, getCard } from "./helpers"
import { loadAllCards } from "../../data/loadCards"
import { activeEffectText } from "../../shared/rules/activeEffect"
import { matchEffectSections, ORACLE_EFFECT_ID, parseEffectSections, rebirthEffectId, sectionsOfEffectId } from "../../shared/rules/effectSectionMatch"
import { EFFECT_SECTION_TABLE } from "../../shared/rules/effectSectionTable"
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

console.log("=== 4. 節の番号の表：実在し、表が無ければ決まらないものだけ ===")
{
    const bad: string[] = []
    for (const [id, index] of Object.entries(EFFECT_SECTION_TABLE)) {
        const card = loadAllCards().find((c) => c.effects.some((e) => e.id === id))
        const entry = card?.effects.find((e) => e.id === id)
        if (!card || !entry) bad.push(`${id} が無い`)
        else if (parseEffectSections(card.effect, { stripReminders: true })[index] === undefined) bad.push(`${id} の節${index}が無い`)
        else if (matchEffectSections(card, entry, { stripReminders: true }).length === 1) bad.push(`${id} は表が無くても決まる`)
    }
    assert(bad.length === 0, `表の行は全部必要（${bad.join("、") || "問題なし"}）`)
}

console.log("=== 5. 《神託》：創界神ネクサス全部で、《神託》の行から後だけを出す（次の効果やルールの説明は混ぜない） ===")
{
    const gws = loadAllCards().filter((c) => c.nexusKind === "grandwalker")
    const bad = gws.filter((c) => {
        const hit = sectionsOfEffectId(c, ORACLE_EFFECT_ID, { stripReminders: true })
        const text = activeEffectText(c, { by: "id", effectId: ORACLE_EFFECT_ID })
        return hit.length !== 1 || !hit[0]!.body.startsWith("《神託》") || text === null || !text.startsWith("《神託》") || /【神技|【神域|しか受けない。|転醒時』/.test(text)
    })
    assert(gws.length > 100 && bad.length === 0, `創界神ネクサス${gws.length}枚（出せない: ${bad.map((c) => c.cardId).join(" ") || "なし"}）`)
    assert(sectionsOfEffectId(getCard("BS01-002"), ORACLE_EFFECT_ID).length === 0, "創界神ネクサスでなければ出さない")
}

console.log("すべてのチェックに合格しました 🎉（part2414）")
