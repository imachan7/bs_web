// smoke パート1515（BSC20_24 u40：filter の sameCostAsAnyLast。issue #1400）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const DARKZAGI = "BSC24-040" // 暗黒破壊神ダークザギ（コスト7）
const COST1 = "BS01-002" // ロクケラトプス（コスト1）
const COST2 = "BS01-003" // テラノセイバー（コスト2）
const COST3 = "BSC24-036" // 棲星怪獣ジャミラ（コスト3）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => COST1)
    s.players.p2.deck = Array.from({ length: 40 }, () => COST1)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(COST2).cost === 2 && getCard(COST3).cost === 3, "コストの前提")
}

console.log("=== BSC24-040-1 対話: 相手デッキ8枚を破棄し、その中のどれかと同じコストの相手を破壊する ===")
{
    const s = game("u40-darkzagi", true)
    // 相手デッキの上8枚：コスト1が7枚＋コスト2が1枚（先頭はコスト1）
    s.players.p2.deck = [COST1, COST1, COST1, COST1, COST1, COST1, COST1, COST2, ...Array.from({ length: 32 }, () => COST1)]
    const victim = put(s, "p2", COST2, 1)
    const bystander = put(s, "p2", COST3, 1)
    s.players.p1.hand = [DARKZAGI]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ダークザギを召喚する")
    for (let guard = 0; guard < 12 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.some((o) => o.includes("相手のデッキ"))) {
            assert(act(s, "p1", { type: "resolveChoice", option: pc.options.find((o) => o.includes("相手のデッキ"))! }) === null, "相手のデッキを選ぶ")
        } else if (pc.candidates?.includes(victim.instanceId)) {
            assert(!pc.candidates.includes(bystander.instanceId), "コストが合わない相手は候補に入らない")
            assert(act(s, "p1", { type: "resolveChoice", instanceId: victim.instanceId }) === null, "コスト2の相手を選ぶ")
        } else if (pc.kind === "option") {
            assert(act(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "置くコアを選ぶ")
        } else {
            assert(false, `想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    assert(s.players.p2.deck.length === 32, "相手デッキが8枚破棄された")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === victim.instanceId), "破棄した中のどれかと同じコストの相手が破壊された")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === bystander.instanceId), "コストが合わない相手は残る")
}

console.log("=== BSC24-040-1 動かない: 破棄した8枚のどれともコストが合わなければ破壊できない ===")
{
    const s = game("u40-darkzagi-none", true)
    s.players.p2.deck = Array.from({ length: 40 }, () => COST1)
    const bystander = put(s, "p2", COST3, 1)
    s.players.p1.hand = [DARKZAGI]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ダークザギを召喚する")
    for (let guard = 0; guard < 12 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.some((o) => o.includes("相手のデッキ"))) {
            assert(act(s, "p1", { type: "resolveChoice", option: pc.options.find((o) => o.includes("相手のデッキ"))! }) === null, "相手のデッキを選ぶ")
        } else if (pc.kind === "option") {
            assert(act(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "置くコアを選ぶ")
        } else {
            assert(false, `想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === bystander.instanceId), "コストが合わない相手は破壊されない")
}
