// 異魔神ブレイヴと合体したスピリットがバトル中に破壊され、異魔神を残しても、異魔神はバトルしているスピリットにならない
// Q575「バトル自体は継続しますが、残されたアタック/ブロックできないスピリット状態の異魔神ブレイヴがバトルしているスピリットにはなりません。」
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const IMAJIN = "BS35-067"
const NORMAL_BRAVE = "BS10-063" // 飛槍獣バリ・スター（合体条件：コスト5以上）
const HOST = "BS27-024"
const SMALL = "BS01-002"
assert(getCard(IMAJIN).name === "武龍魔神" && getCard(HOST).cost === 8 && getCard(NORMAL_BRAVE).type === "brave", "前提：カードの一致")

// owner の合体スピリットを、相手の効果で破壊する。返すのは残ったブレイヴ
function scene(seed: string, braveId: string, owner: PlayerId): { s: GameState; brave: ReturnType<typeof createInstance>; host: ReturnType<typeof createInstance> } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 5
    s.turnPlayer = "p1"
    s.phase = "attack"
    const host = createInstance(HOST, 1, 4)
    const brave = createInstance(braveId, 1, 0)
    host.braveRefs = [{ instanceId: brave.instanceId, slot: braveId === IMAJIN ? "right" : "single" }]
    const foe = createInstance(SMALL, 1, 1)
    const enemy: PlayerId = owner === "p1" ? "p2" : "p1"
    s.players[owner].field.spirits = [host]
    s.players[owner].field.combinedBraves = [brave]
    s.players[owner].reserve = 5
    s.players[enemy].field.spirits = [foe]
    refreshLevelAsOverrides(s)
    if (owner === "p1") assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットでアタック")
    else {
        assert(handleAction(s, "p1", { type: "attack", instanceId: foe.instanceId }) === null, "相手のアタック")
        for (let i = 0; i < 4 && s.isFlashTiming; i++) handleAction(s, s.priorityPlayer!, { type: "pass" })
        assert(handleAction(s, "p2", { type: "block", instanceId: host.instanceId }) === null, "合体スピリットでブロック")
    }
    resolveAction(s, enemy, foe, { type: "destroy", count: 1, filter: { cost: { min: 5 } } })
    for (let i = 0; s.pendingChoice && i < 8; i++) {
        const pc = s.pendingChoice
        assert(handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.options ? { option: pc.options[0]! } : { instanceId: pc.candidates[0]! }) }) === null, "ブレイヴを残す")
    }
    assert(s.players[owner].field.spirits.some((x) => x.instanceId === brave.instanceId), "ブレイヴがスピリット状態で残っている")
    return { s, brave, host }
}

console.log("=== アタック中：異魔神は引き継がず、ライフも減らない ===")
{
    const { s, brave } = scene("imajin-atk", IMAJIN, "p1")
    assert(s.battle?.attackerInstanceId !== brave.instanceId, "異魔神はアタックしているスピリットにならない")
    const life = s.players.p2.life
    for (let i = 0; i < 6 && s.isFlashTiming; i++) handleAction(s, s.priorityPlayer!, { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === life && s.battle === null, `ライフは減らず、バトルは終わる（${String(life)}→${String(s.players.p2.life)}）`)
}
console.log("=== ブロック中：異魔神は引き継がない ===")
{
    const { s, brave } = scene("imajin-blk", IMAJIN, "p2")
    assert(s.battle?.blockerInstanceId !== brave.instanceId, "異魔神はブロックしているスピリットにならない")
}
console.log("=== ふつうのブレイヴは、今までどおり引き継ぐ ===")
{
    const { s, brave } = scene("normal-atk", NORMAL_BRAVE, "p1")
    assert(s.battle?.attackerInstanceId === brave.instanceId, "残したブレイヴがアタックを引き継ぐ")
}
console.log("すべてのチェックに合格しました 🎉（part1878）")
