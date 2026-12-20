// smoke パート1727（#1721：ソウルコアを使わないを選んでも召喚したスピリットに置かれる）
import { assert, createGame, getCard, handleAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1 && getCard(VANILLA).type === "spirit", "VANILLAはコスト1のスピリット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [VANILLA]
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. 「置かない」明示ではソウルコアはリザーブに残る ===")
{
    const s = game("case1")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, placeSoulCoreFromReserve: false })
    assert(err === null, "召喚できる")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブに残る")
    assert(s.players.p1.field.spirits[0]?.soulCoreOn !== true, "召喚した個体にソウルコアは載っていない")
}

console.log("=== 2. 「置く」明示ではソウルコアが個体へ移る ===")
{
    const s = game("case2")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, placeSoulCoreFromReserve: true })
    assert(err === null, "召喚できる")
    assert(s.players.p1.soulCore?.zone === "instance", "ソウルコアは個体へ移る")
    assert(s.players.p1.field.spirits[0]?.soulCoreOn === true, "召喚した個体にソウルコアが載っている")
}

console.log("すべてのチェックに合格しました 🎉（part1724）")
