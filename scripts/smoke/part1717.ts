// smoke パート1717（#1717 表示系の漏れ：Sバースト見出し・ステップ条件・合体条件の表示文言）
// 画面そのものはスクショで確かめる。ここでは表示が読む純粋な判定・文言だけを固定する
import { assert, createGame, createInstance, getCard, viewFor } from "./helpers"
import { burstConditionText, effectLineSegments } from "../../public/src/effectText"
import { activeEffectText } from "../../shared/rules/activeEffect"
import { braveConditionText, braveSlotsText } from "../../public/src/deck/logic/cardInfo"
import { stepConditionMet } from "../../shared/rules/stepCondition"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS32-007").name === "武者竜リンドウ" && getCard("BS32-007").effect.startsWith("【Sバースト："), "BS32-007はSバースト持ち")
    assert(getCard("BS36-X02").name === "辰の十二神皇ウロヴォリアス", "BS36-X02はウロヴォリアス")
    assert(getCard("BS37-073").name === "悪龍魔神" && getCard("BS37-073").braveSlots !== undefined, "BS37-073は異魔神ブレイヴ")
    assert(getCard("BS36-057").name === "火魔神" && getCard("BS36-057").braveSlots?.left !== undefined, "BS36-057は異魔神ブレイヴ")
}

console.log("=== 1. Sバースト見出しを3か所とも拾う ===")
{
    const effect = getCard("BS32-007").effect
    assert(burstConditionText(effect) === "相手による自分のスピリット破壊後", "演出の条件表示がSバーストの条件を拾う")
    const section = activeEffectText(getCard("BS32-007"), { by: "burst" })!
    assert(section.startsWith("【Sバースト：") && !section.includes("Lv2"), "バースト通知はSバーストの節だけ（Lv2の本文を含まない）")
    // 補足注記（コストを支払わずに）はSバーストの本文にも付く
    const segs = effectLineSegments("【Sバースト：自分のライフ減少後】\nこのスピリットカードを召喚する。")
    assert(segs[1]!.some((s) => s.note === true && s.text === "コストを支払わずに"), "Sバースト本文の召喚に補足注記が付く")
    // 通常バーストは従来どおり
    assert(burstConditionText("【バースト：自分のライフ減少後】\n本文") === "自分のライフ減少後", "通常バーストの条件も拾う")
    assert(burstConditionText("Lv1\n本文") === "", "見出しが無ければ空")
}

console.log("=== 2. ステップ条件（soulCoreIn）がサーバー状態でもクライアント視点でも同じ ===")
{
    const s = createGame("part1717", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    const inst = createInstance("BS36-X02", s.turn, 1)
    s.players.p1.field.spirits.push(inst)
    const cond = { soulCoreIn: { whose: "own", zone: "life" } } as const
    s.players.p1.soulCore = { zone: "reserve" }
    assert(stepConditionMet(s, "p1", inst, cond, undefined) === false, "ソウルコアがリザーブでは封印中条件は不成立")
    s.players.p1.soulCore = { zone: "life" }
    assert(stepConditionMet(s, "p1", inst, cond, undefined) === true, "ソウルコアがライフでは封印中条件が成立")
    // クライアントへ配信される視点（相手の手札 null・デッキは枚数だけ）でも同じ答えになる
    const view = viewFor(s, { kind: "player", pid: "p2" })
    assert(stepConditionMet(view, "p1", inst, cond, undefined) === true, "相手視点のGameViewでも封印中条件が成立")
    assert(stepConditionMet(view, "p1", inst, "handNotGreaterThanOpponent", undefined) === (s.players.p1.hand.length <= s.players.p2.hand.length), "手札枚数の条件もGameViewで判定できる")
    s.players.p2.deck = []
    assert(stepConditionMet(viewFor(s, { kind: "player", pid: "p1" }), "p1", inst, { opponentDeckNotEmpty: true }, undefined) === false, "相手デッキ0枚はGameViewのdeckCountで判定できる")
}

console.log("=== 3. 合体条件の表示文言（左右・全軸） ===")
{
    assert(braveSlotsText(getCard("BS37-073").braveSlots!) === "左 コスト4以上 / 右 コスト5以上", "左右で違う条件は両方出す")
    assert(braveSlotsText(getCard("BS36-057").braveSlots!) === "左右ともコスト3以下", "左右同じ・コスト以下も出す")
    assert(braveConditionText({ kind: "ultimate", minCost: 5 }) === "アルティメット・コスト5以上", "kind軸を落とさない")
    assert(braveConditionText({ symbolColor: "green" }) === "緑のシンボルを持つ", "symbolColor軸を落とさない")
    assert(braveConditionText({ keyword: "bofu" }) === "【暴風】を持つ", "keyword軸を落とさない")
    assert(braveConditionText({ minSymbols: 2 }) === "シンボル2つ以上", "minSymbols軸を落とさない")
}
