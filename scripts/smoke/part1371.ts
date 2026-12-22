// smoke パート1371（BS31 u09 / F9：BS31-028 甲蛾忍トックリワスプの「デッキから召喚されたとき」条件 selfSummonedFrom）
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

const TARGET = "BS31-028" // 甲蛾忍トックリワスプ（緑・スピリット・コスト3・忍風）
const OPENER = "BS31-031" // 甲蛾忍シュリカブト（緑・スピリット・コスト4・忍風）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "甲蛾忍トックリワスプ" && getCard(TARGET).type === "spirit" && getCard(TARGET).cost === 3, "TARGETは甲蛾忍トックリワスプ")
    assert(getCard(OPENER).name === "甲蛾忍シュリカブト" && getCard(OPENER).type === "spirit" && getCard(OPENER).cost === 4, "OPENERは甲蛾忍シュリカブト")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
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

console.log("=== 1. 成立する場面（BS31-031のアタック時効果でデッキから直接召喚） ===")
{
    const s = game("case1", false)
    const opener = put(s, "p1", OPENER, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: opener.instanceId }
    opener.soulCoreOn = true
    s.players.p1.deck[0] = TARGET
    const opp = put(s, "p2", VANILLA, 1)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: opener.instanceId })

    const wasp = s.players.p1.field.spirits.find((sp) => sp.cardId === TARGET)
    assert(wasp !== undefined, "BS31-031の効果でデッキからBS31-028が召喚される")
    assert(wasp?.summonedFrom === "deck", "召喚元が deck として記録される")
    assert(wasp?.cores === 2, "召喚時効果でボイドからコア1個が自身に置かれる（維持1+1=2）")
    assert(opp.isRested === true, "デッキから召喚されたため相手スピリット1体が疲労する")
}

console.log("=== 2. 成立しない場面（手札から通常召喚） ===")
{
    const s = game("case2", false)
    s.players.p1.hand = [TARGET]
    const opp = put(s, "p2", VANILLA, 1)

    handleAction(s, "p1", { type: "summon", handIndex: 0 })

    const wasp = s.players.p1.field.spirits.find((sp) => sp.cardId === TARGET)
    assert(wasp !== undefined, "手札からBS31-028が召喚される")
    assert(wasp?.summonedFrom === "hand", "召喚元が hand として記録される")
    assert(wasp?.cores === 2, "召喚時効果の前半（ボイドからコア1個）は発動する（維持1+1=2）")
    assert(opp.isRested === false, "手札からの召喚では相手スピリットは疲労しない")
}

console.log("すべてのチェックに合格しました 🎉（part1371）")
