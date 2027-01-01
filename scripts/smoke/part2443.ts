// smoke パート2443（CPU が、何も起きない・支払いを断った効果を、相手がパスするたびに出し続けて対戦が終わらなかった。SD48-009・SD52-014）
import { assert, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { pumpAiSync } from "../../server/src/ai/runner"

const MASEED = "SD48-009" // 轟天龍マ・シード -人態-（Lv2 フラッシュ：煌臨元カード1枚を1コストで召喚できる。煌臨元が無ければ何も起きない）
const VANILLA = "BS01-002"

console.log("=== 前提: カードの機械確認 ===")
const e3 = getCard(MASEED).effects.find((e) => e.id === "SD48-009-e3")
assert(e3?.kind === "activated" && JSON.stringify(e3.action).includes("kourinOrigin"), "SD48-009-e3 は煌臨元を使う起動効果")

function flash(seed: string): { s: GameState; maseedId: string } {
    const s = createGame(seed, { p1: "人", p2: "CPU" }, { p1: "red", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 4
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.pendingChoice = null
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 30 }, () => VANILLA)
        s.players[pid].field.spirits = []
    }
    const maseed = createInstance(MASEED, 4, 3)
    s.players.p2.field.spirits.push(maseed)
    s.players.p2.reserve = 3
    assert(handleAction(s, "p2", { type: "attack", instanceId: maseed.instanceId }) === null, "CPU 側のマ・シードがアタックした")
    return { s, maseedId: maseed.instanceId }
}

function play(seed: string, onPass: (s: GameState) => void): { s: GameState; used: number } {
    const { s, maseedId } = flash(seed)
    let used = 0
    for (let i = 0; i < 6 && !s.winner && s.battle; i++) {
        pumpAiSync(s, "p2", 60, (m) => {
            if (m.action.type === "activateAbility" && m.action.instanceId === maseedId) used++
        })
        if (s.battle && s.priorityPlayer === "p1" && !s.pendingChoice) {
            handleAction(s, "p1", { type: "pass" })
            onPass(s)
        }
    }
    return { s, used }
}

console.log("=== 1. 人がパスするたびに CPU を動かしても、同じ盤面で同じ効果を出し続けない ===")
{
    const { s, used } = play("cpu-repeat", () => {})
    assert(used >= 1, `前提：CPU が起動効果を使う場面になっている（${used}回）`)
    assert(used <= 2, `同じ盤面での起動は2回まで（${used}回）`)
    assert(s.battle === null || !s.isFlashTiming, `フラッシュが終わり、人がブロックするかを決める段階へ進む（${JSON.stringify({ flash: s.isFlashTiming, prio: s.priorityPlayer, battle: s.battle !== null })}）`)
}

console.log("=== 2. 盤面が変わっていれば、回数で止めない ===")
{
    const { used } = play("cpu-repeat-2", (s) => void s.players.p2.reserve++)
    assert(used > 2, `相手のパスの間にコアが増えたら、別の盤面として数え直す（${used}回）`)
}
