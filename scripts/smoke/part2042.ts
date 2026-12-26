// smoke パート2042（BS45-027・031・066・087：手札・デッキにあるときに働く効果を、実際の操作で動かす）
import { assert, createGame, createInstance, enableSoulCore, handleAction, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const GREEN = "BS01-071" // 爆進獣ブランボアー（緑）
const BLUE_C3 = "BS03-081" // 青・コスト3以上のスピリット
const APOLLON = "BS44-X07" // 創界神アポローン
const MENELAOS = "BS45-027"
const MIRABILIS = "BS45-031"
const KABAMENES = "BS45-066"
const TEMPLE = "BS45-087"

function game(seed: string, phase: "main" | "attack" = "main"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 10
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 20 }, () => VANILLA)
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

console.log("=== 1. BS45-027：手札にある間、相手の効果で破棄されない ===")
{
    const s = game("p2042-hand")
    s.players.p1.hand = [MENELAOS]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s.players.p1.hand.includes(MENELAOS), "相手の効果では破棄されない")
    const own = game("p2042-hand-own")
    own.players.p1.hand = [MENELAOS]
    resolveAction(own, "p1", null, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(!own.players.p1.hand.includes(MENELAOS), "自分の効果では破棄できる")
}

console.log("=== 2. BS45-031：創界神ネクサスがあるとき、フラッシュでコスト4として召喚できる ===")
for (const withWalker of [true, false]) {
    const s = game(`p2042-flash-${withWalker}`, "attack")
    if (withWalker) s.players.p2.field.grandwalkers.push(createInstance(APOLLON, 1, 0))
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p2.hand = [MIRABILIS]
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックしてフラッシュタイミングに入る")
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS45-031-e1" } })
    const onField = s.players.p2.field.spirits.some((i) => i.cardId === MIRABILIS)
    if (withWalker) assert(err === null && onField && s.players.p2.trashCores === 4, `4コストで召喚した（${err} / 支払い ${s.players.p2.trashCores}）`)
    else assert(err !== null && !onField, "創界神ネクサスが無ければフラッシュで召喚できない")
}

console.log("=== 3. BS45-066：アタックステップに青のコスト3以上へ煌臨する ===")
{
    const s = game("p2042-kourin", "attack")
    enableSoulCore(s)
    const host = put(s, "p1", BLUE_C3, 2)
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [KABAMENES]
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がパスして優先権が回る")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null && host.cardId === KABAMENES, `煌臨した（${err}）`)
}

console.log("=== 4. BS45-087：自分の緑の効果でオープンされたら手札に加えられる ===")
for (const src of [GREEN, VANILLA]) {
    const s = game(`p2042-open-${src}`)
    s.interactiveTargets = true
    s.players.p1.deck.unshift(TEMPLE)
    resolveAction(s, "p1", put(s, "p1", src, 1), { type: "sequence", keepScope: true, actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", count: "all", dest: "trash" }] })
    for (let i = 0; i < 5 && s.pendingChoice; i++) handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", ...(s.pendingChoice.options?.[0] !== undefined ? { option: s.pendingChoice.options[0] } : { cardIndex: 0 }) })
    assert(s.players.p1.hand.includes(TEMPLE) === (src === GREEN), src === GREEN ? "緑の効果なら手札に加えられる" : "赤の効果では加えられない")
}

console.log("すべてのチェックに合格しました 🎉（part2042）")
