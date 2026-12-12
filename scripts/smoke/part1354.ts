// smoke パート1354（#1039：疲労状態も「疲労させる」、回復状態も「回復させる」の対象に選べる
// ＝確定規則298行目。コストとしての「疲労させることで」は疲労状態では払えない）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SAISHURA = "BSC19-023" // 最珠羅（Lv1･Lv2『アタック時』相手のスピリット1体を疲労させる）
const POTION = "BS02-102" // ホワイトポーション（自分のスピリット1体を回復させる）
const BRIGAND = "BSC15-010" // ブリガン・ゴレム（自分のスピリット1体を疲労させることで〜破壊する）
const SPINO = "BS01-015" // スピノアックス（「ブロックされない」効果を持つ）
const VANILLA = "BS01-002" // ロクケラトプス（バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SAISHURA).name === "最珠羅", "SAISHURAは最珠羅")
    assert(getCard(POTION).name === "ホワイトポーション", "POTIONはホワイトポーション")
    assert(getCard(BRIGAND).name === "ブリガン・ゴレム", "BRIGANDはブリガン・ゴレム")
    assert(getCard(SPINO).name === "スピノアックス", "SPINOはスピノアックス")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLAはロクケラトプス")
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== BSC19-023-2 アタック時、疲労済みの相手スピリットも選べる（回復状態を残せる） ===")
{
    const s = game("saishura-rested", true)
    const attacker = put(s, "p1", SAISHURA)
    const rested = put(s, "p2", VANILLA, 1, true)
    const refreshed = put(s, "p2", VANILLA)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "最珠羅でアタック")
    const pc = s.pendingChoice
    assert(pc !== null && pc.candidates.includes(rested.instanceId), "疲労済みも候補に入る")
    assert(pc !== null && pc.candidates.includes(refreshed.instanceId), "回復状態も候補に入る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: rested.instanceId }) === null, "疲労済みを選ぶ")
    assert(rested.isRested, "選んだ疲労済みは疲労のまま")
    assert(!refreshed.isRested, "選ばなかった回復状態は回復のまま")
}

console.log("=== BS02-102 回復させる：回復状態の自分のスピリットも選べる（疲労状態を残せる） ===")
{
    const s = game("potion-refreshed", true)
    const rested = put(s, "p1", VANILLA, 1, true)
    const refreshed = put(s, "p1", VANILLA)
    s.players.p1.hand = [POTION]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ホワイトポーションを使用")
    const pc = s.pendingChoice
    assert(pc !== null && pc.candidates.includes(refreshed.instanceId), "回復状態も候補に入る")
    assert(pc !== null && pc.candidates.includes(rested.instanceId), "疲労状態も候補に入る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: refreshed.instanceId }) === null, "回復状態を選ぶ")
    assert(!refreshed.isRested, "選んだ回復状態は回復のまま")
    assert(rested.isRested, "選ばなかった疲労状態は疲労のまま")
}

console.log("=== BSC15-010-2 コストの「疲労させることで」は、自分のスピリットが疲労状態だけでは払えない ===")
{
    const s = game("brigand-cost-rested", true)
    const brigand = put(s, "p1", BRIGAND, 1, true) // コストで疲労させる自分のスピリットが疲労済みだけ
    const spino = put(s, "p2", SPINO)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: spino.instanceId }) === null, "相手がアタック")
    assert(act(s, "p1", { type: "activateAbility", instanceId: brigand.instanceId, effectId: "BSC15-010-e2" }) !== null, "疲労状態ではコストを払えず起動できない")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === spino.instanceId), "スピノアックスは破壊されない")
}
console.log("=== BSC15-010-2 回復状態の自分のスピリットがいればコストを払える（対照） ===")
{
    const s = game("brigand-cost-ready", true)
    const brigand = put(s, "p1", BRIGAND)
    const spino = put(s, "p2", SPINO)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: spino.instanceId }) === null, "相手がアタック")
    assert(act(s, "p1", { type: "activateAbility", instanceId: brigand.instanceId, effectId: "BSC15-010-e2" }) === null, "回復状態なら起動できる")
    assert(brigand.isRested, "コストで疲労した")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === spino.instanceId), "スピノアックスが破壊された")
}

console.log("すべてのチェックに合格しました 🎉（part1354）")
