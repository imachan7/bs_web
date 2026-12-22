// smoke パート1444（BS31-106 タイムリワインド：return{to:"deckBottom",nexus:"only"} が相手ネクサスをデッキ下へ戻すこと）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TARGET = "BS31-106" // タイムリワインド（白・マジック・コスト3）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "タイムリワインド" && getCard(TARGET).type === "magic", "TARGETはタイムリワインド")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "NEXUSは燃えさかる戦場")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 動く場面: メイン効果で相手のネクサス1つをデッキの下に戻し、相手のスピリットは残る ===")
{
    const s = game("bs31-106-main-ok")
    s.players.p1.hand = [TARGET]
    putNexus(s, "p2", NEXUS, 1)
    putSpirit(s, "p2", VANILLA, 1)
    const deckLenBefore = s.players.p2.deck.length

    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, `メイン効果を使用できる（err=${String(err)}）`)
    assert(s.players.p2.field.nexuses.length === 0, "相手のネクサスが場を離れる")
    assert(s.players.p2.deck.length === deckLenBefore + 1, "相手のデッキが1枚増える")
    assert(s.players.p2.deck.at(-1) === NEXUS, "相手のネクサスがデッキの一番下に戻る")
    assert(s.players.p2.field.spirits.length === 1, "相手のスピリットは場に残る")
}

console.log("=== 2. 動かない場面: 相手のネクサスが0個（スピリットのみ）ならメイン効果を使用できない ===")
{
    const s = game("bs31-106-main-no-nexus")
    s.players.p1.hand = [TARGET]
    putSpirit(s, "p2", VANILLA, 1)
    const deckLenBefore = s.players.p2.deck.length

    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err !== null, "相手のネクサスがいなければメイン効果は使用できない")
    assert(s.players.p1.hand.includes(TARGET), "使用できず手札に残る")
    assert(s.players.p2.field.spirits.length === 1, "相手のスピリットは戻されない")
    assert(s.players.p2.deck.length === deckLenBefore, "相手のデッキ枚数は変わらない")
}

console.log("すべてのチェックに合格しました 🎉（part1444）")
