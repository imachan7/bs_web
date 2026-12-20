// smoke パート1654（BS36 u02：BS36-069 No.28 ソルジャーストアハウス配置時の paidWithSoulCore 受け渡し）
import {
    assert,
    createGame,
    getCard,
    handleAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const TARGET = "BS36-069" // No.28 ソルジャーストアハウス（白・ネクサス・コスト5）
const BRAVE = "BS36-057" // 火魔神（赤・ブレイヴ・コスト4）
const KIJIN = "BS36-033" // 丁戦機ヘルヴォル（白・スピリット・コスト4・機人）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "No.28 ソルジャーストアハウス" && getCard(TARGET).type === "nexus", "TARGETはNo.28 ソルジャーストアハウス")
    assert(getCard(BRAVE).name === "火魔神" && getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")
    assert(getCard(KIJIN).name === "丁戦機ヘルヴォル" && getCard(KIJIN).type === "spirit" && getCard(KIJIN).family.includes("機人"), "KIJINは機人スピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [TARGET]
    s.players.p1.deck = [BRAVE, KIJIN, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. 動く：配置コストに[ソウルコア]を含めて配置 → ブレイヴ＋機人スピリットを回収 ===")
{
    const s = game("bs36-069-soul-on")
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコアを含めて配置できる（err=${err}）`)
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === TARGET), "BS36-069が配置される")
    assert(s.players.p1.soulCore?.zone === "trash", "支払いに使ったソウルコアはトラッシュへ移動する")
    assert(s.players.p1.hand.includes(BRAVE), "オープンした4枚からブレイヴ1枚を手札に加える")
    assert(s.players.p1.hand.includes(KIJIN), "ソウルコア使用時の分岐で機人スピリット1枚も手札に加える")
    assert(s.players.p1.hand.length === 2, `手札に加えた枚数は2枚（実=${s.players.p1.hand.length}）`)
    assert(s.players.p1.trashCards.length === 2 && s.players.p1.trashCards.every((id) => id === VANILLA), "残った2枚は破棄される")
}

console.log("=== 2. 動かない：配置コストに[ソウルコア]を含めずに配置 → ブレイヴのみ回収し機人は破棄 ===")
{
    const s = game("bs36-069-soul-off")
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, paySoulCoreFromReserve: false })
    assert(err === null, `ソウルコアを含めずに配置できる（err=${err}）`)
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === TARGET), "BS36-069が配置される")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブに残る")
    assert(s.players.p1.hand.includes(BRAVE), "オープンした4枚からブレイヴ1枚を手札に加える")
    assert(!s.players.p1.hand.includes(KIJIN), "ソウルコア未使用なので機人スピリットは手札に加わらない")
    assert(s.players.p1.hand.length === 1, `手札に加えた枚数は1枚（実=${s.players.p1.hand.length}）`)
    assert(s.players.p1.trashCards.includes(KIJIN) && s.players.p1.trashCards.length === 3, "機人を含む残った3枚が破棄される")
}

console.log("すべてのチェックに合格しました 🎉（part1654）")
