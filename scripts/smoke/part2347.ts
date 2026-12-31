// smoke パート2347（BS50-044 鋼鉄乙女006クリティエ：G50-11 相手効果による手札/手元の白カード破棄/除外でコア配置・orGrandwalker）
// 設計: docs/design/REST_PARTS_gw14.md
import {
    assert,
    createGame,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const KRITIE = "BS50-044" // 鋼鉄乙女006クリティエ（白・系統「界渡」「機人」・コスト5）
const ATHENA = "BS46-X11" // 創界神アテナ（白・創界神ネクサス）
const RED_CARD = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const WHITE_CARD = "BS12-025" // 白のスピリットカード

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KRITIE).name === "鋼鉄乙女006クリティエ" && getCard(KRITIE).family.includes("機人"), "KRITIEは鋼鉄乙女006クリティエ")
    assert(getCard(ATHENA).name === "創界神アテナ" && getCard(ATHENA).nexusKind === "grandwalker", "ATHENAは創界神アテナ")
    assert(getCard(WHITE_CARD).colors.includes("white"), "WHITE_CARDは白")
    assert(getCard(RED_CARD).colors.includes("red") && !getCard(RED_CARD).colors.includes("white"), "RED_CARDは赤（白ではない）")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => RED_CARD)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_CARD)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

console.log("=== 1. 相手の効果で手札の白2枚＋赤1枚を破棄 → 白の枚数ぶん2個コアが置かれる ===")
{
    const s = game("kritie-hand-discard", false)
    const kritie = putOnField(s, "p1", KRITIE, 1)
    s.players.p1.hand = [WHITE_CARD, RED_CARD, WHITE_CARD]
    const coresBefore = kritie.cores
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: "all" })
    assert(s.players.p1.hand.length === 0, "p1の手札がすべて破棄された")
    assert(kritie.cores === coresBefore + 2, `白2枚ぶんコアが2個置かれた（前=${coresBefore}, 後=${kritie.cores}）`)
}

console.log("=== 2. 相手の効果で手元の白カードを除外 → コアが1個置かれる ===")
{
    const s = game("kritie-tegamoto-exclude", false)
    const kritie = putOnField(s, "p1", KRITIE, 1)
    s.players.p1.tegamoto = [WHITE_CARD]
    const coresBefore = kritie.cores
    resolveAction(s, "p2", null, { type: "moveCards", from: "tegamoto", side: "opponent", dest: "excluded", count: 1 })
    assert(s.players.p1.tegamoto.length === 0, "p1の手元が除外された")
    assert(kritie.cores === coresBefore + 1, `手元除外でコアが1個置かれた（前=${coresBefore}, 後=${kritie.cores}）`)
}

console.log("=== 3. 相手の効果で手札の白カードを除外 → コアが1個置かれる ===")
{
    const s = game("kritie-hand-exclude", false)
    const kritie = putOnField(s, "p1", KRITIE, 1)
    s.players.p1.hand = [WHITE_CARD]
    const coresBefore = kritie.cores
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", side: "opponent", dest: "excluded", count: 1 })
    assert(s.players.p1.hand.length === 0, "p1の手札が除外された")
    assert(kritie.cores === coresBefore + 1, `手札除外でコアが1個置かれた（前=${coresBefore}, 後=${kritie.cores}）`)
}

console.log("=== 4. 自分の効果で自分の手札の白カードを破棄 → 発揮しない ===")
{
    const s = game("kritie-own-discard", false)
    const kritie = putOnField(s, "p1", KRITIE, 1)
    s.players.p1.hand = [WHITE_CARD]
    const coresBefore = kritie.cores
    resolveAction(s, "p1", null, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(s.players.p1.hand.length === 0, "手札は破棄された")
    assert(kritie.cores === coresBefore, "自分の効果による破棄ではコアが増えない")
}

console.log("=== 5. 対話モード：創界神アテナと機人スピリットのどちらも置き先として選べる ===")
{
    const s = game("kritie-choice-athena", true)
    const kritie = putOnField(s, "p1", KRITIE, 1)
    const athena = putOnField(s, "p1", ATHENA, 0)
    s.players.p1.hand = [WHITE_CARD, WHITE_CARD]
    const athenaBefore = athena.cores
    const kritieBefore = kritie.cores
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: "all" })
    // 1個目：創界神アテナを選ぶ
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "1個目の置き先選択が立つ")
    assert(
        s.pendingChoice!.candidates.includes(athena.instanceId) &&
            s.pendingChoice!.candidates.includes(kritie.instanceId),
        "創界神アテナと機人スピリットの両方が候補に入る",
    )
    handleAction(s, "p1", { type: "resolveChoice", instanceId: athena.instanceId })
    // 2個目：機人スピリット（クリティエ）を選ぶ
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "2個目の置き先選択が立つ")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: kritie.instanceId })
    assert(s.pendingChoice === null, "選択待ちが完了")
    assert(athena.cores === athenaBefore + 1, "創界神アテナにコアが1個置かれた")
    assert(kritie.cores === kritieBefore + 1, "機人スピリットにコアが1個置かれた")
}

console.log("すべてのチェックに合格しました 🎉（part2347）")
