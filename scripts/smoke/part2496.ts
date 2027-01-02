// smoke パート2496：アタックしていたスピリットが消滅/破壊されてバトルが終わったときも、
// 「このバトルが終了したとき、アタックステップを終了する」が働く（2027-01-02 ユーザー報告。BS52-034 ラグナ・セイヴァー、サイレントウォール）
import { assert, createGame, handleAction, putOnField, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import { ALL_CARDS } from "../../server/src/logic/GameState"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"

const V = "BS01-002" // ロクケラトプス
const RAGNA = "BS52-034" // 醒皇機ラグナ・セイヴァー（フラッシュで転醒。転醒時：このバトルが終了したとき、アタックステップを終了する）
const WALL = ALL_CARDS.find((c) => c.name === "サイレントウォール")!.cardId

function must(s: GameState, pid: PlayerId, a: GameAction, what: string): void {
    const err = handleAction(s, pid, a)
    if (err !== null) throw new Error(`${what}: ${err}`)
}
function drain(s: GameState): void {
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        must(s, c.pid, c.kind === "option" ? { type: "resolveChoice", option: c.options![0]! } : { type: "resolveChoice", instanceId: c.candidates[0]! }, c.prompt)
    }
    if (s.pendingChoice) throw new Error("選択が終わらない")
}
function start(): { s: GameState; ragna: CardInstance; atk: CardInstance; next: CardInstance } {
    const s = createGame("g2496", { p1: "A", p2: "B" }, { p1: { [V]: 40 }, p2: { [V]: 40 } })
    runTurnStart(s)
    s.turn = 4
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].reserve = 8
    }
    const ragna = putOnField(s, "p1", RAGNA, 3)
    const atk = putOnField(s, "p2", V, 1)
    const next = putOnField(s, "p2", V, 1)
    refreshLevelAsOverrides(s)
    must(s, "p2", { type: "attack", instanceId: atk.instanceId }, "アタック")
    drain(s)
    return { s, ragna, atk, next }
}
// フラッシュの優先権を持つ側がパスし続けて、フラッシュタイミングを閉じる
function closeFlash(s: GameState): void {
    for (let i = 0; i < 4 && s.battle && s.isFlashTiming; i++) {
        must(s, s.priorityPlayer!, { type: "pass" }, "パス")
        drain(s)
    }
}
const ended = (s: GameState): boolean => s.turnPlayer === "p1"
type Step = (x: ReturnType<typeof start>) => void
const flip: Step = ({ s, ragna }) => {
    must(s, "p1", { type: "rebirthFlash", instanceId: ragna.instanceId }, "転醒")
    drain(s)
    if (ragna.cardId !== `${RAGNA}_B`) throw new Error("転醒していない")
}
const wall: Step = ({ s }) => {
    s.players.p1.hand = [WALL]
    must(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }, "サイレントウォール")
    drain(s)
}
const vanish: Step = ({ s, ragna, atk }) => resolveAction(s, "p1", ragna, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, atk.instanceId)
const destroy: Step = ({ s, ragna, atk }) => resolveAction(s, "p1", ragna, { type: "destroy", count: 1 }, atk.instanceId)

console.log("=== アタッカーがいなくなってバトルが終わる ===")
for (const [name, steps] of [
    ["ラグナが転醒 → アタッカーが消滅", [flip, vanish]],
    ["アタッカーが消滅 → ラグナが転醒", [vanish, flip]],
    ["ラグナが転醒 → アタッカーが破壊", [flip, destroy]],
    ["サイレントウォール → アタッカーが消滅", [wall, vanish]],
    ["アタッカーが消滅 → サイレントウォール", [vanish, wall]],
] as const) {
    const x = start()
    for (const step of steps) step(x)
    if (x.s.players.p2.field.spirits.includes(x.atk)) throw new Error(`${name}：アタッカーが残っている`)
    assert(!ended(x.s), `${name}：フラッシュが閉じるまではバトルが続く`)
    closeFlash(x.s)
    assert(ended(x.s), `${name}：アタックステップが終わる`)
    assert(x.s.endAttackStepAfterBattle === false, `${name}：予約が次のバトルに残らない`)
}

console.log("=== 終わらない場面・今までどおりの場面 ===")
{
    const x = start()
    vanish(x)
    closeFlash(x.s)
    assert(!ended(x.s) && x.s.battle === null && x.s.phase === "attack", "予約が無ければ、アタッカーが消滅してもアタックステップは続く")
    assert(handleAction(x.s, "p2", { type: "attack", instanceId: x.next.instanceId }) === null, "次のスピリットがアタックできる")
}
for (const how of ["takeLife", "block"] as const) {
    const x = start()
    flip(x)
    closeFlash(x.s)
    must(x.s, "p1", how === "block" ? { type: "block", instanceId: x.ragna.instanceId } : { type: "takeLife" }, how)
    drain(x.s)
    closeFlash(x.s)
    assert(ended(x.s), `アタッカーがいるまま${how === "block" ? "ブロック" : "ライフで受ける"}：今までどおり終わる`)
}

console.log("すべてのチェックに合格しました 🎉（part2496）")
