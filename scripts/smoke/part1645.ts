// smoke パート1645（誘発順選択の札の効果文対応と自分／相手表示。#1630）
// SD26-007 リューマン・スカイハイ Lv4 の fieldEvent（e2）で、札に Lv3･Lv4【Uトリガー】（e1）の
// 節が出ていた。サーバーは正しい effectId を渡すが、クライアントが本文の「とき」の
// 最初のヒットで節を引いていた。節の見出しと Lv 指定で対応付ける形に直した。
// あわせて札に発生源の持ち主（自分／相手）を出すため、サーバーが ownerPid を渡す。
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { activeEffectText } from "../../shared/rules/activeEffect"
import type { GameState } from "./helpers"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("SD26-007").name === "リューマン・スカイハイ" && getCard("SD26-007").type === "ultimate", "SD26-007はリューマン・スカイハイ（アルティメット）")
    assert(getCard("BS13-012").name.includes("ジャイナガン"), "BS13-012はジャイナガン")
}

console.log("=== 効果文の節対応: fieldEvent は見出しと Lv で引く ===")
{
    const card = getCard("SD26-007")
    const e2 = activeEffectText(card, { by: "id", effectId: "SD26-007-e2" })!
    assert(e2.startsWith("Lv4『自分のアタックステップ』"), `e2はLv4の節（実際: ${e2.split("\n")[0]}）`)
    assert(e2.includes("デッキから1枚ドロー"), "e2はドローの本文")
    assert(!e2.includes("Uトリガー"), "e2にUトリガーの節が混ざらない")
    const e1 = activeEffectText(card, { by: "id", effectId: "SD26-007-e1" })!
    assert(e1.includes("【Uトリガー】Lv3･Lv4『このアルティメットのバトル時』"), `e1はUトリガーの節（実際: ${e1.split("\n")[0]}）`)
    assert(!e1.includes("ドロー"), "e1にLv4の節が混ざらない")
}

console.log("=== 効果文の節対応: 同じ見出しが複数あるときは Lv で分ける ===")
{
    // BS02-024 暗黒将軍ブラッディ・シーザー: Lv1･Lv2『アタック時』と Lv2『アタック時』の2節
    const card = getCard("BS02-024")
    const onAttack = card.effects.filter((e) => e.kind === "triggered" && e.trigger === "onAttack")
    assert(onAttack.length >= 1, "アタック時エントリがある")
    for (const e of onAttack) {
        const text = activeEffectText(card, { by: "id", effectId: e.id })!
        const levels = "levels" in e ? e.levels : null
        if (levels !== null && levels !== undefined) {
            const heading = text.split("\n")[0]!
            assert(levels.every((l) => heading.includes(`Lv${l}`)), `${e.id}（Lv${levels.join("･")}）の節見出しにLvが合う（実際: ${heading}）`)
        }
    }
}

console.log("=== 順番選択の札に持ち主が付く（自分と相手の同時破壊） ===")
{
    const s: GameState = createGame("trigger-order-owner", { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "purple" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    const mine = createInstance("BS13-012", s.turn, 1)
    const theirs = createInstance("BS13-012", s.turn, 1)
    s.players.p1.field.spirits.push(mine)
    s.players.p2.field.spirits.push(theirs)
    refreshLevelAsOverrides(s)
    s.turnPlayer = "p1"
    s.phase = "attack"
    destroyTargetsBatch(s, "p1", [
        { pid: "p1", instanceId: mine.instanceId },
        { pid: "p2", instanceId: theirs.instanceId },
    ])
    assert(s.pendingChoice?.triggerOrder !== undefined, "解決順の選択が立つ")
    const cards = s.pendingChoice!.triggerOrder!.cards ?? []
    assert(cards.length === 2, `候補は2件（実際: ${cards.length}件）`)
    const owners = cards.map((c) => c?.ownerPid).sort()
    assert(owners[0] === "p1" && owners[1] === "p2", `持ち主が自分（p1）と相手（p2）に分かれる（実際: ${owners.join(",")}）`)
    assert(cards.every((c) => c?.cardId === "BS13-012"), "発生源カードは両方ジャイナガン")
}
