// smoke パート2090（オープンしたカードの行き先を、選ぶ欄に渡す）
import { assert, createGame, getCard, handleAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"

const YATSU = "SD47-004" // ヤツギョリュウ（アクセル：4枚オープンし、緑の十冠/界渡/化神のスピリットカード1枚を手札に）
const HIT = "SD47-002"
const VANILLA = "BS01-002"

function open(deckHead: string[]): GameState {
    const s = createGame("open", { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p1.hand = [YATSU]
    s.players.p1.deck = [...deckHead, ...Array.from({ length: 20 }, () => VANILLA)]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: getCard(YATSU).effects.find((e) => e.kind === "handActivated")!.id }) === null, "アクセルを使える")
    for (let i = 0; i < 8 && s.pendingChoice && !s.pendingChoice.orderPick; i++) {
        const pc = s.pendingChoice
        handleAction(s, "p1", pc.kind === "card" ? { type: "resolveChoice", cardIndex: pc.cardIndices![0]! } : { type: "resolveChoice", option: pc.options![0]! })
    }
    return s
}
for (const who of ["p1", "p2"] as const) {
    console.log(`=== ${who} の画面 ===`)
    const hit = viewFor(open([VANILLA, HIT, VANILLA, VANILLA]), { kind: "player", pid: who }).cardPick
    const taken = hit?.cards.filter((c) => c.note !== undefined) ?? []
    assert(hit?.mode.kind === "order" && taken.length === 1 && taken[0]!.cardId === HIT && taken[0]!.note === "手札へ" && !taken[0]!.enabled, "加えたカードが「手札へ」の印つきで、押せない形で並ぶ")
    assert(hit?.cards.filter((c) => c.enabled).length === 3, "順番を選ぶのは残りの3枚")
    const none = viewFor(open([VANILLA, VANILLA, VANILLA, VANILLA]), { kind: "player", pid: who }).cardPick
    assert(none?.cards.every((c) => c.enabled) === true && none.cards.length === 4, "該当なしなら4枚とも残り")
    if (who === "p1") assert(none?.ask.startsWith("該当なし。") === true && !hit!.ask.includes("該当なし"), "該当なしのときだけ、そう伝える")
}
{
    const s = open([VANILLA, HIT, VANILLA, VANILLA])
    assert(handleAction(s, "p1", { type: "resolveChoice", order: s.pendingChoice!.orderPick!.keys }) === null && s.revealedCards === undefined, "順番を決めれば終わり、記録も消える")
    assert(s.players.p1.deck.length === 23 && s.players.p1.hand.includes(HIT), "カードの枚数は変わらない")
}
console.log("すべてのチェックに合格しました 🎉（part2090）")
