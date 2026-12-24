// smoke パート1936（BS43 u09：デッキ破棄に割り込む6枚。#2007）
// 全エントリ発火＋条件つき節の不発場面。設計は docs/design/BS43_PARTS.md §2
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const CARDS = ["BS43-RV003", "BS43-RV006", "BS43-RV011", "BS43-RV016", "BS43-RV021", "BS43-RV027"]
const VANILLA = "BS01-002" // 赤・コスト1・地竜・効果なし
const DOUBLE = "BS33-059" // シンボル2つ・効果なし

console.log("=== 前提: カードの機械確認 ===")
{
    for (const id of CARDS) assert(getCard(id).effects.length === 4, `${id} のエントリ数=4`)
    assert(getCard(DOUBLE).symbol.length === 2, "DOUBLEはシンボル2つ")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p2"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 10
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 20 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function answer(s: GameState, pid: PlayerId, includes: string): void {
    const opt = s.pendingChoice?.options?.find((o) => o.includes(includes))
    assert(opt !== undefined, `選択肢に「${includes}」がある（${s.pendingChoice?.prompt} / ${s.pendingChoice?.options?.join(",")}）`)
    if (opt !== undefined) {
        assert(handleAction(s, pid, { type: "resolveChoice", option: opt }) === null, `「${opt}」を選ぶ`)
    }
}

// 召喚時の置くコア選択など、残りの選択を既定で答える
function settleChoices(s: GameState): void {
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] })
        } else if (pc.kind === "card") {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] })
        } else if (pc.allocation !== undefined) {
            handleAction(s, pc.pid, { type: "resolveChoice", allocation: pc.allocation })
        } else {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0] })
        }
    }
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 12 && s.battle && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function millByOpponent(s: GameState, side: "opponent" | "own" = "opponent", count = 3): void {
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side, count }, undefined, ["red"], "magic")
}

console.log("=== 1. 6枚とも：破棄して防ぐ／召喚して防ぐ／使わない ===")
for (const id of CARDS) {
    const name = getCard(id).name
    // 破棄
    const s = game(`discard-${id}`)
    s.players.p1.hand = [id]
    millByOpponent(s)
    assert(s.pendingChoice?.pid === "p1", `${id}: 割り込み確認が出る`)
    answer(s, "p1", "を破棄する")
    settleChoices(s)
    assert(s.players.p1.deck.length === 20, `${id}: 破棄でその破棄を防ぐ`)
    assert(s.players.p1.trashCards.includes(id), `${id}: 破棄したカードはトラッシュへ`)
    // 同じターンの別の破棄も防ぐ（2枚目は聞かない）
    millByOpponent(s)
    assert(s.pendingChoice === null && s.players.p1.deck.length === 20, `${id}: 同じターンの別の破棄も防ぐ`)
    millByOpponent(s, "own")
    assert(s.players.p2.deck.length === 20, `${id}: 相手自身のデッキも破棄されない`)

    // 召喚
    const g = game(`summon-${id}`)
    g.players.p1.hand = [id]
    millByOpponent(g)
    answer(g, "p1", "召喚する")
    settleChoices(g)
    assert(g.players.p1.field.spirits.some((x) => x.cardId === id), `${id}: 無償召喚できる`)
    assert(g.players.p1.deck.length === 20, `${id}: 召喚でその破棄を防ぐ`)

    // 使わない
    const n = game(`decline-${id}`)
    n.players.p1.hand = [id]
    millByOpponent(n)
    assert(handleAction(n, "p1", { type: "resolveChoice" }) === null, `${id}: 使わないを選べる`)
    assert(n.players.p1.deck.length === 17, `${id}: 使わなければ破棄が解決する`)
    assert(n.players.p1.hand.includes(id), `${id}: 使わなければ手札に残る`)
    void name
}

console.log("=== 2. 相手自身のデッキ破棄でも割り込める（Q7071）／破棄でない効果では出ない／2枚持ち ===")
{
    const s = game("own-deck-mill")
    s.players.p1.hand = [CARDS[0]!]
    millByOpponent(s, "own")
    assert(s.pendingChoice?.pid === "p1", "相手自身のデッキ破棄でも確認が出る")
    answer(s, "p1", "を破棄する")
    settleChoices(s)
    assert(s.players.p2.deck.length === 20, "相手自身のデッキ破棄も防ぐ")

    const n = game("non-mill")
    n.players.p1.hand = [CARDS[0]!]
    resolveAction(n, "p2", null, { type: "draw", count: 2 }, undefined, ["red"], "magic")
    assert(n.pendingChoice === null, "デッキ破棄効果でないマジックでは出ない")

    const t = game("two-copies")
    t.players.p1.hand = [CARDS[0]!, CARDS[1]!]
    millByOpponent(t)
    answer(t, "p1", `${getCard(CARDS[0]!).name}を破棄する`)
    settleChoices(t)
    assert(t.pendingChoice === null, "1枚目で防いだら2枚目は聞かない")
    assert(t.players.p1.hand.includes(CARDS[1]!), "2枚目は手札に残る")
    assert(t.players.p1.deck.length === 20, "破棄は防がれている")

    // 次のターンには残らない
    const nx = game("next-turn")
    nx.players.p1.hand = [CARDS[0]!]
    millByOpponent(nx)
    answer(nx, "p1", "を破棄する")
    settleChoices(nx)
    assert(nx.players.p1.deck.length === 20, "防いだターンは破棄されない")
    for (let i = 0; i < 20 && !(nx.turnPlayer === "p1" && nx.phase === "main"); i++) {
        settleChoices(nx)
        handleAction(nx, nx.turnPlayer, nx.phase === "attack" ? { type: "endTurn" } : { type: "nextPhase" })
    }
    settleChoices(nx)
    assert(nx.turnPlayer === "p1" && nx.phase === "main", `次のターンへ進んだ（turn=${nx.turn} player=${nx.turnPlayer} phase=${nx.phase} pending=${nx.pendingChoice?.prompt}）`)
    const deckBefore = nx.players.p1.deck.length
    millByOpponent(nx)
    settleChoices(nx)
    assert(nx.players.p1.deck.length === deckBefore - 3, "次のターンには破棄防止が残らない")
}

console.log("=== 3. 場にいる間：デッキ破棄不可＋アタックごとにスピリット1体から1まで ===")
for (const id of CARDS) {
    const s = game(`field-${id}`, false)
    s.turnPlayer = "p1"
    s.phase = "attack"
    put(s, "p1", id, 1)
    millByOpponent(s)
    millByOpponent(s, "own")
    assert(s.players.p1.deck.length === 20 && s.players.p2.deck.length === 20, `${id}-e2: お互いのデッキは破棄されない`)

    const atk = put(s, "p2", DOUBLE, 1)
    const lifeBefore = s.players.p1.life
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, `${id}: シンボル2つがアタック`)
    closeFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === lifeBefore - 1, `${id}-e3: シンボル2つでも1しか減らない（${lifeBefore}→${s.players.p1.life}・battle=${s.battle !== null}・flash=${s.isFlashTiming}・prio=${s.priorityPlayer}）`)
}

console.log("=== 4. 回復して再アタック／アタック中の効果で減ったらバトルでは減らない ===")
{
    const s = game("re-attack", false)
    s.phase = "attack"
    put(s, "p1", CARDS[0]!, 1)
    const atk = put(s, "p2", DOUBLE, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "1回目のアタック")
    closeFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === 4, "1回目は1減る")
    atk.isRested = false
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "回復して再アタック")
    closeFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === 3, "再アタックではまた1減る（Q7072）")

    const g = game("effect-plus-battle", false)
    g.phase = "attack"
    put(g, "p1", CARDS[0]!, 1)
    const gAtk = put(g, "p2", DOUBLE, 1)
    assert(handleAction(g, "p2", { type: "attack", instanceId: gAtk.instanceId }) === null, "アタック宣言")
    resolveAction(g, "p2", gAtk, { type: "lifeCrush", dest: "trash", count: 1 }, undefined, ["blue"], "spirit")
    assert(g.players.p1.life === 4, "アタック中の効果で1減る")
    closeFlash(g)
    handleAction(g, "p1", { type: "takeLife" })
    assert(g.players.p1.life === 4, "効果で減った分と合わせて1まで（Q7073）")
}

console.log("=== 5. Lv2以上の節（バウンス耐性・破壊耐性・コア下限） ===")
{
    const s = game("bounce-immune", false)
    const me = put(s, "p1", "BS43-RV003", 2) // Lv2
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "RV003-e4: Lv2は相手の効果で手札に戻らない")

    const g = game("destroy-immune", false)
    const gm = put(g, "p1", "BS43-RV016", 2) // Lv2
    resolveAction(g, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "spirit")
    assert(g.players.p1.field.spirits.some((x) => x.instanceId === gm.instanceId), "RV016-e4: Lv2は相手の効果で破壊されない")

    const c = game("core-floor", false)
    const cm = put(c, "p1", "BS43-RV011", 4) // Lv2・コア4
    resolveAction(c, "p2", null, { type: "removeCores", count: 3, from: "spirit" }, undefined, ["red"], "spirit")
    assert(cm.cores >= 3, `RV011-e4: 相手の効果でコア2個以下にならない（実際${cm.cores}）`)

    const s6 = game("bounce-immune-006", false)
    const m6 = put(s6, "p1", "BS43-RV006", 2)
    resolveAction(s6, "p2", null, { type: "return", to: "deckBottom", count: 1 }, undefined, ["purple"], "spirit")
    assert(s6.players.p1.field.spirits.some((x) => x.instanceId === m6.instanceId), "RV006-e4: Lv2は相手の効果でデッキに戻らない")

    const g21 = game("destroy-immune-021", false)
    const m21 = put(g21, "p1", "BS43-RV021", 2)
    resolveAction(g21, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["yellow"], "spirit")
    assert(g21.players.p1.field.spirits.some((x) => x.instanceId === m21.instanceId), "RV021-e4: Lv2は相手の効果で破壊されない")

    const c27 = game("core-floor-027", false)
    const m27 = put(c27, "p1", "BS43-RV027", 4)
    resolveAction(c27, "p2", null, { type: "removeCores", count: 3, from: "spirit" }, undefined, ["blue"], "spirit")
    assert(m27.cores >= 3, `RV027-e4: 相手の効果でコア2個以下にならない（実際${m27.cores}）`)
}
