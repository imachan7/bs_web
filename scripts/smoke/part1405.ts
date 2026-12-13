// smoke パート1405（指定アタックで「ブロックできない」スピリットを指定できない。Q320・Q331、issue #1198）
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
import { CARD_DB } from "../../server/src/logic/GameState"
import { validateAttack } from "../../server/src/logic/RuleValidator"
import { directAttackFilter } from "../../shared/rules"
import { matchesDirectedAttackFilter } from "../../shared/block"

const CANT_BLOCK = "BS01-009" // ヴォルク・バブーン（赤・コスト3。「ブロックできない」）
const MANDATORY = "X13-13" // ダーク・ティラノザウラー・オーバーレックス（必ず指定アタック）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// テスト用：指定アタック（canDirectAttack、対象は状態を問わない）
const DIRECT = "TEST-1198-DIRECT"
CARD_DB.set(DIRECT, {
    ...getCard(VANILLA),
    cardId: DIRECT,
    name: "指定アタックテスト",
    cost: 5,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    effects: [{ id: "TEST-1198-DIRECT-e1", kind: "constraint", levels: [1], constraint: { type: "canDirectAttack", targetFilter: "any" } }],
} as never)
// テスト用：指定アタック＋『アタック時』相手のスピリットすべてはこのバトルの間ブロックできない
const DIRECT_CANTBLOCK = "TEST-1198-DIRECT-CANTBLOCK"
CARD_DB.set(DIRECT_CANTBLOCK, {
    ...getCard(VANILLA),
    cardId: DIRECT_CANTBLOCK,
    name: "指定アタック時ブロック不可テスト",
    cost: 5,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    effects: [
        { id: "TEST-1198-DIRECT-CANTBLOCK-e1", kind: "constraint", levels: [1], constraint: { type: "canDirectAttack", targetFilter: "any" } },
        {
            id: "TEST-1198-DIRECT-CANTBLOCK-e2",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "timedEffect", content: [{ type: "cantBlock" }], duration: "battle" },
        },
    ],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CANT_BLOCK).name === "ヴォルク・バブーン" && getCard(CANT_BLOCK).cost === 3, "CANT_BLOCKはヴォルク・バブーン")
    assert(getCard(MANDATORY).name === "ダーク・ティラノザウラー・オーバーレックス", "MANDATORYはダーク・ティラノザウラー・オーバーレックス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "VANILLAは効果なし")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn - 1, 1)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. ブロックできない相手は指定できない（Q320） ===")
{
    const s = game("cant-block-designate")
    const atk = put(s, "p1", DIRECT)
    const def = put(s, "p2", CANT_BLOCK)
    const filter = directAttackFilter(s, "p1", atk)
    assert(filter !== null && matchesDirectedAttackFilter(filter, def, s, "p2", { pid: "p1", inst: atk }) !== null, "共有層：ブロックできない相手は指定先にならない")
    assert(validateAttack(s, "p1", atk.instanceId, def.instanceId) !== null, "ブロックできない相手への指定アタックは拒否される")
    assert(validateAttack(s, "p1", atk.instanceId) === null, "通常のアタックはできる")
}
{
    // 必ず指定アタック（mandatory）でも、指定できる相手がいなければ通常のアタックができる
    const s = game("mandatory-cant-block")
    const atk = put(s, "p1", MANDATORY)
    const def = put(s, "p2", CANT_BLOCK)
    assert(validateAttack(s, "p1", atk.instanceId, def.instanceId) !== null, "mandatoryでもブロックできない相手は指定できない")
    assert(validateAttack(s, "p1", atk.instanceId) === null, "候補が0なら通常のアタックができる")
}

console.log("=== 2. 疲労状態の相手は指定できる ===")
{
    const s = game("rested-designate")
    const atk = put(s, "p1", DIRECT)
    const def = put(s, "p2", VANILLA)
    def.isRested = true
    assert(validateAttack(s, "p1", atk.instanceId, def.instanceId) === null, "疲労状態の相手を指定できる")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: def.instanceId }) === null, "指定アタックが成立する")
    assert(s.battle?.blockerInstanceId === def.instanceId, "疲労状態のままブロックが確定する")
}

console.log("=== 3. 宣言後にブロックできなくなれば通常のアタックに戻る ===")
{
    const s = game("cant-block-after-declare")
    const atk = put(s, "p1", DIRECT_CANTBLOCK)
    const def = put(s, "p2", VANILLA)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: def.instanceId }) === null, "指定アタックを宣言する")
    assert(s.battle !== null && s.battle.blockerInstanceId === null, "アタック時効果でブロックできなくなったらブロックは確定しない")
    assert(s.isFlashTiming, "ブロック前フラッシュのある通常のアタックに戻る")
}
{
    const s = game("designate-control")
    const atk = put(s, "p1", DIRECT)
    const def = put(s, "p2", VANILLA)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: def.instanceId }) === null, "通常の指定アタック")
    assert(s.battle?.blockerInstanceId === def.instanceId, "ブロックできなくならなければブロックが確定する")
}

console.log("すべてのチェックに合格しました 🎉（part1405）")
