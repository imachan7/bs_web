// smoke パート1677（BS35 u11：N3 anyHandAdded・F26 highestCost・BS35-X06）
import {
    assert,
    createGame,
    createInstance,
    draw,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolMarks } from "../../shared/rules"

const X06 = "BS35-X06" // 千獣の王者ドス・ダイモス（青・スピリット・コスト8）
const S064 = "BS35-064" // 海将軍カニメデス（青・スピリット・コスト6）
const S066 = "BS35-066" // 雷神明王（青・スピリット・コスト7）
const M100 = "BS35-100" // オーシャンエナジー（青・マジック・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X06).name === "千獣の王者ドス・ダイモス" && getCard(X06).cost === 8, "X06は千獣の王者ドス・ダイモス")
    assert(getCard(S064).name === "海将軍カニメデス" && getCard(S064).cost === 6, "064は海将軍カニメデス")
    assert(getCard(S066).name === "雷神明王" && getCard(S066).cost === 7, "066は雷神明王")
    assert(getCard(M100).name === "オーシャンエナジー" && getCard(M100).cost === 3, "100はオーシャンエナジー")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N3 動く（対話あり）：ドローステップで自分の手札が4枚以上になり、0〜3枚残しで破棄する（Q5835・Q5836） ===")
{
    const s = game("bs35-u11-1a", true)
    put(s, "p1", X06, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    // ドローステップの通常ドロー（fromDrawStep=true）で3→4枚
    draw(s, "p1", 1, true)
    assert(s.pendingChoice !== null, "手札が4枚になり破棄の選択待ちが立つ")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice?.optional === false, "4枚なのでキャンセル不可で自分が選ぶ")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.players.p1.hand.length === 3, "1枚破棄して3枚になった")
    assert(s.pendingChoice !== null && s.pendingChoice.optional === true, "3枚以下になった後はキャンセル可で追加破棄を選べる")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.players.p1.hand.length === 2, "さらに1枚破棄して2枚残しにできる")
    assert(s.pendingChoice !== null && s.pendingChoice.optional === true, "2枚でもキャンセル可")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.pendingChoice === null && s.players.p1.hand.length === 2, "キャンセルで確定し手札2枚で残る")
}

console.log("=== 2. N3 動く（対話あり）：相手の手札が4枚以上になり、相手自身が選んで破棄する（Q5837） ===")
{
    const s = game("bs35-u11-1b", true)
    put(s, "p1", X06, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    draw(s, "p2", 1, true)
    assert(s.pendingChoice !== null, "相手の手札が4枚になり選択待ちが立つ")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice?.optional === false, "破棄する手札は相手自身が選ぶ")
    handleAction(s, "p2", { type: "resolveChoice", cardIndex: 0 })
    assert(s.players.p2.hand.length === 3 && s.pendingChoice?.optional === true, "相手が1枚破棄して3枚になりキャンセル可")
    handleAction(s, "p2", { type: "resolveChoice" })
    assert(s.pendingChoice === null && s.players.p2.hand.length === 3, "相手の手札が3枚で確定")
}

console.log("=== 3. N3 動く：手札5枚から効果で1枚ドローし1枚破棄して枚数が変わらなくても3枚以下にする（Q5839） ===")
{
    const s = game("bs35-u11-1c", false)
    const x06 = put(s, "p1", X06, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    resolveAction(
        s,
        "p1",
        x06,
        {
            type: "sequence",
            actions: [
                { type: "draw", count: 1 },
                { type: "discard", from: "hand", side: "own", count: 1 },
            ],
        },
        undefined,
        ["blue"],
        "spirit",
    )
    assert(s.players.p1.hand.length === 3, "ドロー後に破棄して5枚のままであっても3枚以下になるよう破棄される")
}

console.log("=== 4. N3 動かない：召喚時にすでに相手の手札が4枚あってもその場では破棄しない（Q5838） ===")
{
    const s = game("bs35-u11-1d", false)
    s.players.p1.hand = [X06]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === X06), "ドス・ダイモスを召喚できた")
    assert(s.players.p2.hand.length === 4, "召喚時点で4枚あっても破棄されない")
}

console.log("=== 5. N3 動かない：手札が増えても3枚以下なら破棄しない ===")
{
    const s = game("bs35-u11-1e", false)
    put(s, "p1", X06, 1)
    s.players.p2.hand = [VANILLA, VANILLA]
    draw(s, "p2", 1, true)
    assert(s.players.p2.hand.length === 3, "3枚になっただけでは破棄されない")
}

console.log("=== 6. F26 動く（対話あり）：最もコストの高い相手スピリットだけが候補になり、手札2枚以下で青シンボル+1 ===")
{
    const s = game("bs35-u11-2a", true)
    const x06 = put(s, "p1", X06, 3) // Lv2
    const low = put(s, "p2", VANILLA, 1) // コスト1
    const high1 = put(s, "p2", S064, 1) // コスト6
    const high2 = put(s, "p2", S064, 1) // コスト6（同率最大）
    s.players.p1.hand = [VANILLA, VANILLA]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: x06.instanceId })
    assert(s.pendingChoice !== null, "同率最高コストが2体いるため対象選択になる")
    const candIds = s.pendingChoice?.candidates ?? []
    assert(candIds.length === 2 && candIds.includes(high1.instanceId) && candIds.includes(high2.instanceId), "候補は最高コストの2体だけ")
    assert(!candIds.includes(low.instanceId), "コスト1のスピリットは候補に入らない")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: high1.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === high1.instanceId), "選んだ最高コスト1体が破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === high2.instanceId), "もう1体は残っている")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === low.instanceId), "低コストは残っている")
    const blues = instanceSymbolMarks(x06).filter((m) => m === "blue").length
    assert(blues === 2, "手札2枚以下なので青シンボルが1つ追加され2つになった")
}

console.log("=== 7. F26 動かない：最高コスト以外は破壊されず、手札3枚以上では青シンボルは増えない ===")
{
    const s = game("bs35-u11-2b", false)
    const x06 = put(s, "p1", X06, 3) // Lv2
    const low = put(s, "p2", VANILLA, 1) // コスト1
    const high = put(s, "p2", S066, 1) // コスト7
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: x06.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === high.instanceId), "最高コスト7が破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === low.instanceId), "コスト1は残っている")
    const blues = instanceSymbolMarks(x06).filter((m) => m === "blue").length
    assert(blues === 1, "手札3枚以上なので青シンボルは増えない")
}

console.log("すべてのチェックに合格しました 🎉（part1677）")
