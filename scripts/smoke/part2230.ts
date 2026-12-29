// smoke パート2230（BS48-032 ウサノコ：「〜することで、相手のスピリットを手元に置く」が払える）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const USANOKO = "BS48-032"
const GREEN_GW = "BSC32-015" // ゴーディ・ダーイン（緑1色。《神託》がウサノコに反応しない）
const WHITE_GW = "BS46-X11" // 創界神アテナ（白1色）
const VANILLA = "BS01-002"
const ULT = "BS29-041"

assert(getCard(USANOKO).name === "ウサノコ" && getCard(USANOKO).cost === 3, "ウサノコ")
assert(getCard(GREEN_GW).colors.join() === "green" && getCard(WHITE_GW).colors.join() === "white", "緑1色と白1色の創界神ネクサス")
assert(getCard(ULT).type === "ultimate" && getCard(VANILLA).name === "ロクケラトプス", "アルティメットとVANILLA")

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 15
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 30 }, () => VANILLA)
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, rested: boolean) {
    const inst = createInstance(cardId, s.turn, 5)
    inst.isRested = rested
    s.players[pid].field[getCard(cardId).type === "ultimate" ? "ultimates" : "spirits"].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putGW(s: GameState, cardId: string) {
    const inst = createInstance(cardId, s.turn, 2)
    s.players.p1.field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function summon(s: GameState): void {
    s.players.p1.hand = [USANOKO]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "召喚できる")
}

console.log("=== 1. 疲労状態の相手のスピリットを手元に置く ===")
{
    const s = game("2187-1")
    const gw = putGW(s, GREEN_GW)
    put(s, "p2", VANILLA, true)
    summon(s)
    assert(s.players.p2.tegamoto.includes(VANILLA) && s.players.p2.field.spirits.length === 0, "相手の手元に置かれる")
    assert(gw.cores === 1, "緑1色の創界神ネクサスのコア1個を払う")
}
console.log("=== 2. 払う意味が無いときは確認も出ず、コアも減らない ===")
for (const [label, gwId, target, rested] of [
    ["回復状態の相手だけ", GREEN_GW, VANILLA, false],
    ["疲労状態のアルティメットだけ", GREEN_GW, ULT, true],
    ["緑1色の創界神ネクサスが無い", WHITE_GW, VANILLA, true],
] as const) {
    const s = game(`2187-2-${label}`, true)
    const gw = putGW(s, gwId)
    put(s, "p2", target, rested)
    summon(s)
    assert(s.pendingChoice === null, `${label}：確認が出ない`)
    assert(gw.cores === 2 && s.players.p2.tegamoto.length === 0, `${label}：コアも相手も動かない`)
}
console.log("=== 3. 断ると何も起きない ===")
{
    const s = game("2187-3", true)
    const gw = putGW(s, GREEN_GW)
    put(s, "p2", VANILLA, true)
    summon(s)
    assert(s.pendingChoice !== null, "発動するかを聞く")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(gw.cores === 2 && s.players.p2.field.spirits.length === 1, "断るとコアも相手もそのまま")
}
console.log("=== 4. 【神速】で召喚できる ===")
{
    const s = game("2187-4")
    const atk = put(s, "p1", VANILLA, false)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    s.players.p2.hand = [USANOKO]
    assert(handleAction(s, "p2", { type: "summon", mode: { kind: "soku" }, handIndex: 0, cores: 1 }) === null, "相手のアタック中のフラッシュで召喚できる")
}

console.log("すべてのチェックに合格しました 🎉（part2230）")
