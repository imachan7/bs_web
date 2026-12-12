// smoke パート1362（#1118：効果コストの支払い待ちを断れる。払う欄の「やめる」＝発動しない）
// 絶甲氷盾（SD06-016）のバースト thenPay と、ターンに1回の pay を場面で確かめる。
// ⚠️ cardId はハードコードせず、名前と型をカードデータで機械検証してから使う。
import { act, assert, createGame, createInstance, getCard, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

console.log("=== 前提: カードの機械確認 ===")
{
    const c = getCard("SD06-016")
    assert(c.name === "絶甲氷盾" && c.cost === 4 && c.effects.some((e) => e.kind === "burst" && e.event === "ownLifeDamaged" && e.thenPay === "flash"), "SD06-016 は絶甲氷盾（コスト4・ライフ減少後・フラッシュの thenPay）")
    assert(getCard("BS01-001").type === "spirit", "BS01-001 はスピリット")
    assert(getCard("BS01-002").name === "ロクケラトプス" && getCard("BS01-002").type === "spirit", "BS01-002 はロクケラトプス")
}

// 相手のアタックをライフで受け、絶甲氷盾のバーストを発動し、フラッシュ効果の支払い待ちまで進める。
// リザーブ3＋フィールドのコアがあるので、支払い元の選択待ち（effectCostPay）が立つ
function toPayment(id: string): { s: GameState; defender: ReturnType<typeof createInstance> } {
    const s = createGame(id, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    runTurnStart(s)
    s.interactiveTargets = true
    const attacker = createInstance("BS01-001", s.turn, 1)
    s.players.p1.field.spirits.push(attacker)
    const defender = createInstance("BS01-002", s.turn, 3)
    s.players.p2.field.spirits.push(defender)
    s.players.p2.burst = "SD06-016"
    s.players.p2.burstSet = true
    s.players.p2.reserve = 3
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    let guard = 0
    while (s.battle && s.isFlashTiming && guard++ < 5) act(s, s.priorityPlayer, { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options?.[0] ?? "発動する" })
    act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options?.[0] ?? "発動する" })
    return { s, defender }
}

console.log("=== 1. 絶甲氷盾 thenPay の支払い待ちを断ると、フラッシュ効果は発揮されず対戦が進む ===")
{
    const { s, defender } = toPayment("p1362a")
    assert(s.pendingChoice?.effectCostPay !== undefined, "コストの支払い待ちが立つ")
    assert(s.pendingChoice?.optional === true && s.pendingChoice?.skipLabel === "発動しない", "支払い待ちは「発動しない」で断れる")
    assert(act(s, "p2", { type: "resolveChoice" }) === null, "払う欄でやめる")
    assert(s.pendingChoice?.effectCostPay === undefined, "支払い待ちから抜けられる")
    assert(!s.events.some((e) => e.type === "burstMagicEffect"), "フラッシュ効果の発揮通知は出ない")
    assert(s.players.p2.reserve === 4 && defender.cores === 3, "コストは払われていない（リザーブはライフ減少で増えた4のまま）")
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes("SD06-016"), "バーストカードはトラッシュへ行く")
    assert(s.turnPlayer === "p1" && s.phase === "attack", "アタックステップは終わらず、対戦が進む")
}

console.log("=== 2. 払えば従来どおりフラッシュ効果が発揮される ===")
{
    const { s, defender } = toPayment("p1362b")
    assert(s.pendingChoice?.effectCostPay !== undefined, "コストの支払い待ちが立つ")
    assert(act(s, "p2", { type: "resolveChoice", option: "支払う", paySources: [{ instanceId: defender.instanceId, count: 1 }] }) === null, "リザーブ3＋フィールド1で支払う")
    assert(s.events.some((e) => e.type === "burstMagicEffect" && e.cardId === "SD06-016"), "フラッシュ効果の発揮通知が出る")
    assert(defender.cores === 2 && s.log.some((l) => l.includes("4コストを支払った")), "コスト4を支払った")
    assert(s.battle === null && s.turnPlayer === "p2", "アタックステップが終わり、相手のターンへ進む")
    assert(s.players.p2.trashCards.includes("SD06-016"), "絶甲氷盾はトラッシュへ")
}

console.log("=== 3. ターンに1回の効果は、支払い待ちを断っても消費されず、もう一度使える ===")
{
    const s = createGame("p1362c", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.interactiveTargets = true
    const me = createInstance("BS01-002", s.turn, 2)
    s.players.p1.field.spirits.push(me)
    s.players.p1.reserve = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => "BS01-002")
    const handBefore = s.players.p1.hand.length
    // 「ターンに1回、1コスト支払うことで1枚引く」を、消費済みの印＋onceRevert 付き pay で表す
    me.triggeredUsedTurn = { "synthetic-once": s.turn }
    const payAction = {
        type: "pay",
        confirmed: true,
        onceRevert: { instanceId: me.instanceId, effectId: "synthetic-once" },
        cost: { type: "removeCores", from: ["reserve"], to: "trash", count: 1 },
        then: { type: "draw", count: 1 },
    } as never
    resolveAction(s, "p1", me, payAction)
    assert(s.pendingChoice?.effectCostPay !== undefined && s.pendingChoice?.skipLabel === "発動しない", "pay の支払い待ちは「発動しない」で断れる")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "支払い待ちを断る")
    assert(me.triggeredUsedTurn?.["synthetic-once"] === undefined, "「ターンに1回」は消費されていない")
    assert(s.players.p1.reserve === 5 && s.players.p1.hand.length === handBefore, "コストも払われず、効果も発揮されていない")
    // もう一度使える
    me.triggeredUsedTurn = { "synthetic-once": s.turn }
    resolveAction(s, "p1", me, payAction)
    assert(s.pendingChoice?.effectCostPay !== undefined, "もう一度支払い待ちまで進める")
    assert(act(s, "p1", { type: "resolveChoice", option: "支払う" }) === null, "今度は支払う")
    assert(s.players.p1.reserve === 4 && s.players.p1.hand.length === handBefore + 1, "コストを払って効果が発揮される")
}

console.log("すべてのチェックに合格しました 🎉（part1362）")
