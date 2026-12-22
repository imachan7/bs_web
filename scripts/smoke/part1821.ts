// smoke パート1821（手元からの召喚で、手札にある同じカードが消えない）
import { assert, createGame, handleAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const CARD = "BS01-002" // ロクケラトプス（コスト1・効果なし）

function game(seed: string, reserve: number): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.hand = [CARD]
    s.players.p1.tegamoto = [CARD]
    s.players.p1.reserve = reserve
    return s
}

console.log("=== 手札と手元に同じカードがあるとき ===")
{
    const s = game("tegamoto-same-card", 5)
    const error = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: { kind: "normal" } })
    assert(error === null && s.players.p1.field.spirits.length === 1, "手元から召喚できる")
    assert(s.players.p1.tegamoto.length === 0, "手元から抜かれる")
    assert(s.players.p1.hand.length === 1, "手札の同じカードは残る")
}
{
    const s = game("tegamoto-same-card-denied", 0)
    const error = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: { kind: "normal" } })
    assert(error !== null && s.players.p1.field.spirits.length === 0, "コアが無ければ召喚できない")
    assert(s.players.p1.hand.length === 1 && s.players.p1.tegamoto.length === 1, "断られたら手札も手元も変わらない")
}

console.log("すべてのチェックに合格しました 🎉（part1821）")
