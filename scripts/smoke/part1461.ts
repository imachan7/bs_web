// smoke パート1461（BS34 u18・BS34-080 舞華ドロー：F31 trashReturnAtEndStep の soulCoreIn 条件。docs/design/BS34_PLAN_yellow.md 080-1）
import {
    assert,
    createGame,
    fireStepTriggers,
    getCard,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const MAIKA = "BS34-080" // 舞華ドロー（黄・マジック・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    const c = getCard(MAIKA)
    assert(c.name === "舞華ドロー" && c.type === "magic" && c.cost === 3, "MAIKAは黄コスト3マジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "blue" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.players.p1.hand = []
    s.players.p1.trashCards = [MAIKA, MAIKA]
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. 動く場面: 自分のトラッシュにソウルコアがある自分のエンドステップに1枚だけ手札に戻る ===")
{
    const s = game("bs34-080-ok")
    s.players.p1.soulCore = { zone: "trash" }
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(s.players.p1.hand.filter((id) => id === MAIKA).length === 1, "舞華ドローが1枚だけ手札に戻る")
    assert(s.players.p1.trashCards.filter((id) => id === MAIKA).length === 1, "2枚目はトラッシュに残る")
}

console.log("=== 2. 動かない場面: ソウルコアが自分のリザーブにあるときは戻らない ===")
{
    const s = game("bs34-080-ng")
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(s.players.p1.hand.length === 0, "ソウルコアがリザーブでは手札に戻らない")
    assert(s.players.p1.trashCards.filter((id) => id === MAIKA).length === 2, "トラッシュに2枚のまま残る")
}

console.log("すべてのチェックに合格しました 🎉（part1461）")
