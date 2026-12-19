// smoke パート1643（BS18-060 チャリオット・アームズ：「手札にあるカードすべてのコストを8にする」は
// セット中のバーストのマジック（thenPay）には効かない。手札のカードだけが対象。
// 【Uハンド】で手札から発動したときは thenPay にも効く）
import { act, assert, createGame, createInstance, effectiveCost, getCard, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const BURST_MAGIC = "SD06-016" // 絶甲氷盾（白マジック・コスト4・バースト thenPay:flash）
const ATTACKER = "BS01-001" // ゴラドン（赤スピリット）
const UHAND_ULT = "BS28-060" // 鋼極天ゴールデン・バッファロー（白アルティメット・【Uハンド】：白）

console.log("=== 前提: カードの機械確認 ===")
assert(getCard("BS18-060").name === "チャリオット・アームズ", "BS18-060 はチャリオット・アームズ")
assert(getCard(BURST_MAGIC).name === "絶甲氷盾" && getCard(BURST_MAGIC).cost === 4 && getCard(BURST_MAGIC).effects.some((e) => e.kind === "burst" && e.thenPay === "flash"), "SD06-016 は絶甲氷盾（コスト4・thenPay）")
assert(getCard(ATTACKER).type === "spirit", "BS01-001 はスピリット")
assert(getCard(UHAND_ULT).name === "鋼極天ゴールデン・バッファロー" && getCard(UHAND_ULT).type === "ultimate" && getCard(UHAND_ULT).effects.some((e) => e.kind === "keyword" && e.keyword === "uHand" && e.color === "white"), "BS28-060 は【Uハンド】：白のアルティメット")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    // チャリオット・アームズの合体アタック時効果と同じ記録（お互いの手札のコストを8にする）
    resolveAction(s, "p1", null, { type: "timedEffect", content: [{ type: "playerRule", rule: { type: "handCostSetForPid", value: 8 } }], duration: "turn", side: "both" })
    return s
}

console.log("=== 1. 手札のカードには効く ===")
{
    const s = game("hc-burst1")
    s.players.p2.hand = [BURST_MAGIC]
    assert(effectiveCost(s, "p2", getCard(BURST_MAGIC)) === 8, "手札の絶甲氷盾のコストは8")
}

console.log("=== 2. セット中のバーストの thenPay には効かない ===")
{
    const s = game("hc-burst2")
    const attacker = createInstance(ATTACKER, s.turn, 1)
    s.players.p1.field.spirits.push(attacker)
    s.players.p2.burst = BURST_MAGIC
    s.players.p2.burstSet = true
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    let guard = 0
    while (s.battle && s.isFlashTiming && guard++ < 5) act(s, s.priorityPlayer, { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options?.[0] ?? "発動する" })
    assert(s.pendingChoice?.burstThenPay?.cost === 4, `バーストのフラッシュ効果のコストは印刷どおり4（実際: ${String(s.pendingChoice?.burstThenPay?.cost)}）`)
}

console.log("=== 3. トラッシュから使うマジックにも効かない（同型） ===")
{
    const s = game("hc-burst3")
    // トラッシュのマジック使用は fromHand:true＋origin:"trash" で計算される
    assert(effectiveCost(s, "p2", getCard(BURST_MAGIC), false, [], false, true, false, "trash") === 4, "トラッシュの絶甲氷盾のコストは4")
    assert(effectiveCost(s, "p2", getCard(BURST_MAGIC), false, [], false, false) === 4, "手札以外（バースト等）の絶甲氷盾のコストは4")
}

console.log("=== 4. 【Uハンド】で手札から発動したバーストの thenPay には効く ===")
{
    const s = game("hc-burst4")
    const attacker = createInstance(ATTACKER, s.turn, 1)
    s.players.p1.field.spirits.push(attacker)
    s.players.p2.field.ultimates.push(createInstance(UHAND_ULT, s.turn, 1))
    s.players.p2.hand = [BURST_MAGIC]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    let guard = 0
    while (s.battle && s.isFlashTiming && guard++ < 5) act(s, s.priorityPlayer, { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options?.[0] ?? "発動する" })
    assert(s.pendingChoice?.burstThenPay?.cost === 8, `【Uハンド】のフラッシュ効果のコストは手札扱いで8（実際: ${String(s.pendingChoice?.burstThenPay?.cost)}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1643）")
