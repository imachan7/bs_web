// smoke パート1844（「自分のライフが減ったとき」は原因を問わない。Q6216：自分の効果でライフのコアを動かしたときも発揮する）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState } from "./helpers"

const ODDSEY = "BS04-036" // オッドセイ「自分のライフが減ったとき、このスピリットは回復する」
const ATTACKER = "BS01-002" // ロクケラトプス（赤・効果なし）

function game(): { s: GameState; inst: ReturnType<typeof createInstance> } {
    const s = createGame("p1844", { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    s.turn = 3
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    const inst = createInstance(ODDSEY, 1, 1)
    inst.isRested = true
    s.players.p1.field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return { s, inst }
}

assert(getCard(ODDSEY).name === "オッドセイ", "BS04-036はオッドセイ")

{
    const { s, inst } = game()
    s.turnPlayer = "p1"
    s.phase = "main"
    resolveAction(s, "p1", inst, { type: "removeCores", from: ["life"], side: "own", to: "reserve", count: 1 })
    assert(s.players.p1.life === 4, `自分の効果でライフが1減る（実際: ${s.players.p1.life}）`)
    assert(!inst.isRested, "自分の効果で減ったときも回復する")
}
{
    const { s, inst } = game()
    s.turnPlayer = "p2"
    s.phase = "main"
    const atk = createInstance(ATTACKER, 1, 1)
    s.players.p2.field.spirits.push(atk)
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    for (let i = 0; i < 4 && s.players.p1.life === 5; i++) {
        if (s.priorityPlayer !== null && s.priorityPlayer !== undefined && handleAction(s, s.priorityPlayer, { type: "pass" }) === null) continue
        handleAction(s, "p1", { type: "takeLife" })
    }
    assert(s.players.p1.life === 4 && !inst.isRested, `相手のアタックで減ったときも、今までどおり回復する（ライフ ${s.players.p1.life}）`)
}
{
    const { s, inst } = game()
    resolveAction(s, "p1", inst, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p2.life === 4 && inst.isRested, "相手のライフが減っても回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1844）")
