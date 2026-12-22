// smoke パート1845（「〜を破棄することで、ドローの枚数を+N枚する」は通常のドローの前に聞く。引いたばかりのカードを破棄に使えない）
import { assert, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"

const NEXUS = "BS16-069" // 手札の黄のスピリットカード1枚を破棄することで、ドローの枚数を+1枚
const YELLOW = "BS02-049" // ピヨン（黄のスピリット）
const RED = "BS01-002" // ロクケラトプス（赤のスピリット）

assert(getCard(YELLOW).colors.includes("yellow") && getCard(YELLOW).type === "spirit" && !getCard(RED).colors.includes("yellow"), "カードの前提")

function toDraw(hand: string[], deckTop: string) {
    const s = createGame("p1845", { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = true
    s.turn = 3
    s.turnPlayer = "p1"
    s.players.p1.field.nexuses.push(createInstance(NEXUS, 1, 0))
    s.players.p1.hand = [...hand]
    s.players.p1.deck = [deckTop, ...s.players.p1.deck.slice(0, 20)]
    const deck = s.players.p1.deck.length
    runTurnStart(s)
    return { s, drawn: () => deck - s.players.p1.deck.length }
}

{
    const { s, drawn } = toDraw([YELLOW], RED)
    assert(s.phase === "draw" && s.pendingChoice !== null && drawn() === 0, `通常のドローの前に聞く（${s.phase}・引いた枚数${drawn()}）`)
    for (let i = 0; i < 6 && s.pendingChoice !== null && s.phase === "draw"; i++) {
        const pc = s.pendingChoice
        const opt = pc.options?.[0]
        const err = opt !== undefined
            ? handleAction(s, "p1", { type: "resolveChoice", option: opt })
            : handleAction(s, "p1", { type: "resolveChoice", handIndex: 0 })
        if (err !== null) break
    }
    assert(s.players.p1.trashCards.includes(YELLOW) && drawn() === 2, `破棄すると、合わせて2枚引く（実際: ${drawn()}）`)
}
{
    const { s, drawn } = toDraw([RED], YELLOW)
    assert(drawn() === 1 && !s.players.p1.trashCards.includes(YELLOW) && s.phase !== "draw", `引いた黄のカードでは払えないので、聞かずに1枚だけ引く（${s.phase}・${drawn()}枚）`)
}

console.log("すべてのチェックに合格しました 🎉（part1845）")
