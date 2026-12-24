// smoke パート1816（アタックステップを行えないターンは、アタックの義務がターン終了を妨げない。2026-12-22 乱数の対戦で発見）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"

const WILL_ORB = "BS01-027" // ウィル・オーブ（アタックできるとき、必ずアタックする）
const SEAL = "BS10-108" // ルナティックシール（お互い、アタックステップは行えず…）
const VANILLA = "BS01-002" // ロクケラトプス

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(WILL_ORB).name === "ウィル・オーブ" && getCard(SEAL).name === "ルナティックシール" && getCard(VANILLA).name === "ロクケラトプス", "3枚の名前")

function game(seed: string, locked: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "white" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p1.field.spirits = [createInstance(WILL_ORB, 1, 1)]
    if (locked) s.endStepLocks.push({ pid: "p2", remaining: 3, cardId: SEAL, locks: ["attackStep", "deckMill", "lifeChargeFromVoidOrReserve"] })
    refreshLevelAsOverrides(s)
    return s
}

console.log("=== 1. ルナティックシール中：アタックステップへは進めないが、ターンは終了できる ===")
{
    const s = game("lock", true)
    assert(handleAction(s, "p1", { type: "nextPhase" }) !== null, "アタックステップは行えない")
    assert(viewFor(s, { kind: "player", pid: "p1" }).endTurnBlockedReason === undefined, "画面のターン終了ボタンも押せる")
    assert(handleAction(s, "p1", { type: "endTurn" }) === null && s.turnPlayer === "p2", "ウィル・オーブがいてもターンを終了できる")
}

console.log("=== 2. 封印が無ければ、今までどおりアタックするまで終了できない ===")
{
    const s = game("free", false)
    assert(handleAction(s, "p1", { type: "endTurn" }) !== null && s.turnPlayer === "p1", "必ずアタックする効果でターンを終了できない")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(handleAction(s, "p1", { type: "endTurn" }) !== null, "アタックステップでも、アタックするまで終了できない")
}

console.log("すべてのチェックに合格しました 🎉（part1816）")
