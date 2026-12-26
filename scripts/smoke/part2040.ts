// smoke パート2040（BS45-089・090・092：自分の〔色〕の効果でデッキからオープンされた／トラッシュに置かれたら手札に加えられる）
import { assert, createGame, createInstance, handleAction, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { Color } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス
// 発生源の色は個体の色で見るので、色ごとのスピリットを発生源にする
const SOURCE: Partial<Record<Color, string>> = { red: "BS01-002", yellow: "BS02-049", blue: "BS03-071", purple: "BS01-031" }
const CARDS: { cardId: string; color: Color; other: Color; milled?: true }[] = [
    { cardId: "BS45-089", color: "yellow", other: "red" }, // イシスの花園神殿
    { cardId: "BS45-090", color: "blue", other: "red" }, // セトの剛腕神殿
    { cardId: "BS45-092", color: "purple", other: "red", milled: true }, // リターンセブンショーグン
]

function game(seed: string, cardId: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = true
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand = []
    s.players.p1.deck = [cardId, ...Array.from({ length: 20 }, () => VANILLA)]
    return s
}
// 「できる」は受ける
function accept(s: GameState): void {
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const option = pc.options?.[0]
        const err = handleAction(s, pc.pid, { type: "resolveChoice", ...(option !== undefined ? { option } : { cardIndex: pc.cardIndices?.[0] ?? 0 }) })
        if (err !== null) throw new Error(err)
    }
}
function open(s: GameState, pid: PlayerId, color: Color): void {
    const self = createInstance(SOURCE[color]!, 1, 1)
    s.players[pid].field.spirits.push(self)
    resolveAction(s, pid, self, { type: "sequence", keepScope: true, actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", count: "all", dest: "trash" }] }, undefined, [color], "spirit")
    accept(s)
}
function mill(s: GameState, pid: PlayerId, color: Color): void {
    const self = createInstance(SOURCE[color]!, 1, 1)
    s.players[pid].field.spirits.push(self)
    resolveAction(s, pid, self, { type: "discard", from: "deck", side: pid === "p1" ? "own" : "opponent", count: 1 }, undefined, [color], "spirit")
    accept(s)
}

for (const { cardId, color, other, milled } of CARDS) {
    console.log(`=== ${cardId} ===`)
    const a = game(`p2040-a-${cardId}`, cardId)
    open(a, "p1", color)
    assert(a.players.p1.hand.includes(cardId) && !a.players.p1.trashCards.includes(cardId), "自分の指定色の効果でオープンされたら手札に加えられる")
    const b = game(`p2040-b-${cardId}`, cardId)
    open(b, "p1", other)
    assert(!b.players.p1.hand.includes(cardId), "色の違う効果では加えられない")
    if (milled !== true) continue
    const c = game(`p2040-c-${cardId}`, cardId)
    mill(c, "p1", color)
    assert(c.players.p1.hand.includes(cardId) && !c.players.p1.trashCards.includes(cardId), "自分の指定色の効果でトラッシュに置かれたら手札に加えられる")
    const d = game(`p2040-d-${cardId}`, cardId)
    mill(d, "p2", color)
    assert(!d.players.p1.hand.includes(cardId), "相手の効果で置かれたときは加えられない")
}

console.log("すべてのチェックに合格しました 🎉（part2040）")
