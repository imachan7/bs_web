// smoke パート1172（BS25-D1：処理順が結果を変える節の確認。設計の参照先：BS25_PLAN_white 028-3）
import {
    assert,
    createGame,
    createInstance,
    fireTrigger,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TARGET = "BS25-028" // 生還者ウル・ディフェンダー（白・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BLUE = "BS03-071" // 戦闘獣ブルトップ（青・コスト0・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "生還者ウル・ディフェンダー" && getCard(TARGET).type === "spirit", "TARGETはウル・ディフェンダー")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(BLUE).colors.includes("blue"), "BLUEは青のカード")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 青シンボルがあるブロック時: BP+2000の後、2枚ドローしてから2枚破棄（連鎖） ===")
{
    const s = game("case1")
    const me = put(s, "p1", TARGET, 1)
    put(s, "p1", BLUE, 1) // 青シンボル
    const deckBefore = s.players.p1.deck.length
    const handBefore = s.players.p1.hand.length
    fireTrigger(s, "p1", me, "onBlock")
    assert(s.players.p1.deck.length === deckBefore - 2, "連鎖で2枚ドローした")
    assert(s.players.p1.hand.length === handBefore, "ドロー+2・破棄-2で手札は元の枚数のまま（ドローの後に破棄が起きた）")
}

console.log("=== 2. 青シンボルが無いブロック時: BP+2000だけで連鎖は発揮しない ===")
{
    const s = game("case2")
    const me = put(s, "p1", TARGET, 1)
    const deckBefore = s.players.p1.deck.length
    const handBefore = s.players.p1.hand.length
    fireTrigger(s, "p1", me, "onBlock")
    assert(s.players.p1.deck.length === deckBefore, "ドローしない")
    assert(s.players.p1.hand.length === handBefore, "破棄もしない")
}

console.log("すべてのチェックに合格しました 🎉（part1172）")
