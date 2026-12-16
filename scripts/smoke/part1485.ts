// smoke パート1485（#1358：陰陽皇リクドウのアタック時、対話ありで紫スピリットを召喚しても
// ハンデスが発揮されなかった。moveCards の続きフレームに recordScope が無く、
// recordMoved の記録が別枠に入って後段の if cond.last が読めなかった）
import { act, assert, createGame, createInstance, getCard, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const RIKUDOU = "BS34-X02" // 陰陽皇リクドウ（紫・Lv2:2/9000）
const KEMURI = "BS34-011" // ケムリネコ（紫スピリット・コスト2）
const VANILLA = "BS01-002"

assert(getCard(RIKUDOU).name === "陰陽皇リクドウ", "RIKUDOUは陰陽皇リクドウ")
assert(getCard(KEMURI).colors.includes("purple") && getCard(KEMURI).type === "spirit", "KEMURIは紫スピリット")

function game(seed: string, interactive: boolean): { s: GameState; rikudou: ReturnType<typeof createInstance> } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.trashCards = [KEMURI]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    const rikudou = createInstance(RIKUDOU, s.turn, 2) // Lv2
    s.players.p1.field.spirits.push(rikudou)
    return { s, rikudou }
}

function e3Action() {
    const e3 = getCard(RIKUDOU).effects.find((e) => e.id === "BS34-X02-e3")
    if (!e3 || !("action" in e3)) throw new Error("BS34-X02-e3 が無い")
    return e3.action
}

// 選択待ちに先頭の候補で答え続ける（カード選択→置くコア数の選択→…）
function answerAll(s: GameState): string[] {
    const prompts: string[] = []
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        prompts.push(pc.prompt)
        const err =
            pc.kind === "card"
                ? act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
                : pc.kind === "option"
                  ? act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
                  : act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        if (err) throw new Error(`選択への応答に失敗: ${err}（${pc.prompt}）`)
    }
    return prompts
}

console.log("=== 1. 対話あり：カード選択→置くコア数選択で召喚 → 相手手札が1枚破棄される ===")
{
    const { s, rikudou } = game("1358-interactive", true)
    resolveAction(s, "p1", rikudou, e3Action())
    const prompts = answerAll(s)
    assert(prompts.length >= 2, `選択待ちが2回以上あった（${prompts.length}回：${prompts.join(" / ")}）`)
    assert(s.pendingChoice === null, "選択待ちが解消した")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === KEMURI), "ケムリネコが召喚された")
    assert(s.players.p2.hand.length === 2, `相手手札が3枚→2枚に減った（実際 ${s.players.p2.hand.length}枚）`)
    assert(!s.log.some((l) => l.includes("条件を満たさなかった")), "「条件を満たさなかった」が出ていない")
}

console.log("=== 2. 対話あり：召喚を選ばない → ハンデスは発揮されない ===")
{
    const { s, rikudou } = game("1358-decline", true)
    resolveAction(s, "p1", rikudou, e3Action())
    assert(s.pendingChoice?.kind === "card", "召喚するカードの選択待ちが出た")
    const err = act(s, "p1", { type: "resolveChoice" }) // 選ばない
    assert(err === null, `スキップが通った（${err ?? ""}）`)
    answerAll(s)
    assert(!s.players.p1.field.spirits.some((i) => i.cardId === KEMURI), "ケムリネコは召喚されていない")
    assert(s.players.p2.hand.length === 3, `相手手札は3枚のまま（実際 ${s.players.p2.hand.length}枚）`)
}

console.log("=== 3. 非対話：従来どおり召喚して破棄する ===")
{
    const { s, rikudou } = game("1358-auto", false)
    resolveAction(s, "p1", rikudou, e3Action())
    assert(s.players.p1.field.spirits.some((i) => i.cardId === KEMURI), "ケムリネコが召喚された")
    assert(s.players.p2.hand.length === 2, `相手手札が3枚→2枚に減った（実際 ${s.players.p2.hand.length}枚）`)
}
