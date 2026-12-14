// smoke パート1410（#1221：BS32-023・BS32-077 のSバーストがドローステップの
// 通常ドローでも発動する）。「相手の効果によって相手の手札が増えた後」は、
// 相手自身の効果で増えたときだけ発動し、通常ドローや自分の効果では発動しない。
import { act, assert, createGame, getCard, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { notifyHandGained } from "../../server/src/logic/fieldEventTriggers"

const JAGAN = "BS32-023" // 異牙忍ジャガン（Sバースト。相手の手札5枚以上が条件）
const NEEDLE = "BS32-077" // 螺旋ニードル（Sバースト）
const VANILLA = "BS01-002" // ロクケラトプス

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
        p.burst = null
        p.burstSet = false
    }
    return s
}

function setBurst(s: GameState, cardId: string): void {
    s.players.p1.burst = cardId
    s.players.p1.burstSet = true
    s.players.p2.hand = Array.from({ length: 5 }, () => VANILLA)
}

console.log("=== 前提: カード確認 ===")
{
    assert(getCard(JAGAN).name === "異牙忍ジャガン", "JAGAN確認")
    assert(getCard(NEEDLE).name === "螺旋ニードル", "NEEDLE確認")
    for (const id of [JAGAN, NEEDLE]) {
        const burst = getCard(id).effects.find((e) => e.kind === "burst")
        assert(burst?.kind === "burst" && burst.event === "opponentHandAdded" && burst.byOpponentEffectOnly === true, `${id} のバーストに byOpponentEffectOnly がある`)
    }
}

for (const [label, cardId] of [["異牙忍ジャガン", JAGAN], ["螺旋ニードル", NEEDLE]] as const) {
    console.log(`=== ${label}: 通常ドローでは発動しない ===`)
    {
        const s = game(`1221-${cardId}-normal-draw`)
        setBurst(s, cardId)
        // ドローステップの通常ドロー（効果ではないので effectPid なし）
        s.players.p2.hand.push(s.players.p2.deck.shift()!)
        notifyHandGained(s, "p2", 1)
        assert(s.pendingChoice === null, "発動確認は出ない")
        assert(s.players.p1.burst === cardId && s.players.p1.burstSet, "セットされたまま残る")
    }

    console.log(`=== ${label}: 自分の効果で相手の手札が増えても発動しない ===`)
    {
        const s = game(`1221-${cardId}-own-effect`)
        setBurst(s, cardId)
        s.players.p2.hand.push(s.players.p2.deck.shift()!)
        notifyHandGained(s, "p2", 1, "p1")
        assert(s.pendingChoice === null, "発動確認は出ない")
        assert(s.players.p1.burst === cardId && s.players.p1.burstSet, "セットされたまま残る")
    }

    console.log(`=== ${label}: 相手の効果で相手の手札が増えたら発動できる ===`)
    {
        const s = game(`1221-${cardId}-opponent-effect`)
        setBurst(s, cardId)
        s.players.p2.hand.push(s.players.p2.deck.shift()!)
        notifyHandGained(s, "p2", 1, "p2")
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "発動確認が出る")
        assert(act(s, "p1", { type: "resolveChoice" }) === null, "発動しないを選べる")
        assert(s.players.p1.burst === cardId && s.players.p1.burstSet, "発動しなければセットされたまま残る")
    }
}

// 統合経路: notifyHandGained への直接指定ではなく、相手が実際にマジックの
// 効果でドローし、効果解決中の currentEffectSource から相手起因が導かれる形
for (const [label, cardId] of [["異牙忍ジャガン", JAGAN], ["螺旋ニードル", NEEDLE]] as const) {
    console.log(`=== ${label}: 相手がマジックの効果でドローしたら発動できる（統合経路） ===`)
    {
        const s = game(`1221-${cardId}-magic-draw`)
        setBurst(s, cardId)
        // ストームドロー（BS01-132）: 3枚ドローして手札2枚を破棄する
        s.players.p2.hand = ["BS01-132", VANILLA, VANILLA, VANILLA, VANILLA]
        assert(act(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がストームドローを使用")
        assert(s.players.p2.hand.length === 7, "効果で相手の手札が増えている")
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "発動確認が出る")
        assert(act(s, "p1", { type: "resolveChoice" }) === null, "発動しないを選べる")
        assert(s.players.p1.burst === cardId && s.players.p1.burstSet, "発動しなければセットされたまま残る")
    }
}

console.log("すべてのチェックに合格しました 🎉（part1410）")
