// smoke パート2086（自分の効果で指定させたアタックは、自分の耐性で消えない：BSC21-008／「BP合計N まで破壊」で破壊したスピリットの効果を止める：SD43-010。2026-12-27）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, summary } from "./helpers"
import type { GameState } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const ARMORED = "BS03-043" // ホタルリ（コスト4・【装甲：赤/紫】）
const ICHIGO = "BSC21-008" // 一期一振（『相手のアタックステップ開始時』相手のスピリット1体を指定。最初にこのスピリットへアタックさせる）
const RISING = "SD43-010" // ライジングフレイム（BP合計8000まで破壊。破壊したスピリットの効果は発揮されない）
const SMOKE = "BS11-009" // スモークロコ（『破壊時』1枚ドロー）
assert(getCard(ICHIGO).name === "一期一振" && getCard(RISING).name === "ライジングフレイム" && getCard(ARMORED).name === "ホタルリ", "カードの名前")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.interactiveTargets = false
    s.turn = 3
    s.phase = "main"
    return s
}

console.log("=== 赤のスピリットを、【装甲：赤】を持つ自分の合体スピリットへアタックさせられる ===")
{
    const s = game("p2086-1")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    const host = createInstance(ARMORED, 1, 2)
    s.players.p1.field.spirits = [host]
    attachBrave(s, "p1", host, createInstance(ICHIGO, 1, 0))
    const red = createInstance(VANILLA, 1, 1)
    s.players.p2.field.spirits = [red]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p2", { type: "attack", instanceId: red.instanceId }) !== null, "指定せずにはアタックできない")
    const err = handleAction(s, "p2", { type: "attack", instanceId: red.instanceId, targetSpiritInstanceId: host.instanceId })
    assert(err === null, `【装甲：赤】を持っていても、指定してアタックできる（${err}）`)
}

console.log("=== ライジングフレイムで破壊したスピリットの『破壊時』は発揮されない ===")
{
    const s = game("p2086-2")
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.players.p1.reserve = 15
    s.players.p1.hand = [RISING]
    s.players.p1.field.spirits = [createInstance(VANILLA, 1, 1)]
    s.players.p2.field.spirits = [createInstance(SMOKE, 1, 1)]
    const hand = s.players.p2.hand.length
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "使う")
    assert(s.players.p2.field.spirits.length === 0, "スモークロコを破壊した")
    assert(s.players.p2.hand.length === hand, `『破壊時』のドローが起きない（${hand}→${s.players.p2.hand.length}）`)
}

summary()
