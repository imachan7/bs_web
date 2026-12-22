// smoke パート1405（指定アタックで「ブロックできない」スピリット・ブロックに支払いが要るアタッカーを指定できない。Q320・Q331・Q330、issue #1198）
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
const BILL = "BS18-035" // バッファロング・ビル（コスト6以上の相手はこのスピリットを指定しなければならない）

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

// テスト用：コスト6の指定アタック（BS18-035 の縛りを受ける）
const DIRECT6 = "TEST-1198-DIRECT6"
CARD_DB.set(DIRECT6, {
    ...getCard(VANILLA),
    cardId: DIRECT6,
    name: "指定アタックコスト6テスト",
    cost: 6,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    effects: [{ id: "TEST-1198-DIRECT6-e1", kind: "constraint", levels: [1], constraint: { type: "canDirectAttack", targetFilter: "any" } }],
} as never)
// テスト用：指定アタック＋ブロックに支払いが要る制約（宣言前から付いている形）
const DIRECT_PAY = "TEST-1198-DIRECT-PAY"
CARD_DB.set(DIRECT_PAY, {
    ...getCard(VANILLA),
    cardId: DIRECT_PAY,
    name: "指定アタック支払いテスト",
    cost: 5,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    effects: [
        { id: "TEST-1198-DIRECT-PAY-e1", kind: "constraint", levels: [1], constraint: { type: "canDirectAttack", targetFilter: "any" } },
        { id: "TEST-1198-DIRECT-PAY-e2", kind: "constraint", levels: [1], constraint: { type: "blockPayCost", count: 1 } },
    ],
} as never)
// テスト用：コスト6の指定アタック＋ブロックに支払いが要る制約（BS18-035 の縛りと重なる形）
const DIRECT6_PAY = "TEST-1198-DIRECT6-PAY"
CARD_DB.set(DIRECT6_PAY, {
    ...getCard(VANILLA),
    cardId: DIRECT6_PAY,
    name: "指定アタックコスト6支払いテスト",
    cost: 6,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    effects: [
        { id: "TEST-1198-DIRECT6-PAY-e1", kind: "constraint", levels: [1], constraint: { type: "canDirectAttack", targetFilter: "any" } },
        { id: "TEST-1198-DIRECT6-PAY-e2", kind: "constraint", levels: [1], constraint: { type: "blockPayCost", count: 1 } },
    ],
} as never)
// テスト用：指定アタック＋『アタック時』ブロックに支払いが付く（BS11-037 などの形）
const DIRECT_PAY_ONATTACK = "TEST-1198-DIRECT-PAY-ONATTACK"
CARD_DB.set(DIRECT_PAY_ONATTACK, {
    ...getCard(VANILLA),
    cardId: DIRECT_PAY_ONATTACK,
    name: "指定アタック時支払いテスト",
    cost: 5,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    effects: [
        { id: "TEST-1198-DIRECT-PAY-ONATTACK-e1", kind: "constraint", levels: [1], constraint: { type: "canDirectAttack", targetFilter: "any" } },
        {
            id: "TEST-1198-DIRECT-PAY-ONATTACK-e2",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "timedEffect", target: "self", content: [{ type: "blockCost", cost: "reserveCoreToTrash", count: 1 }], duration: "battle" },
        },
    ],
} as never)
// テスト用：指定アタック＋『アタック時』アルティメットでブロックするときだけ支払い（BS26-016 の形）
const DIRECT_ULTPAY_ONATTACK = "TEST-1198-DIRECT-ULTPAY-ONATTACK"
CARD_DB.set(DIRECT_ULTPAY_ONATTACK, {
    ...getCard(VANILLA),
    cardId: DIRECT_ULTPAY_ONATTACK,
    name: "指定アタック時アルティメット支払いテスト",
    cost: 5,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    effects: [
        { id: "TEST-1198-DIRECT-ULTPAY-ONATTACK-e1", kind: "constraint", levels: [1], constraint: { type: "canDirectAttack", targetFilter: "any" } },
        {
            id: "TEST-1198-DIRECT-ULTPAY-ONATTACK-e2",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "timedEffect", target: "self", content: [{ type: "blockCost", cost: "lifeCoreToReserve", count: 1, ultimateOnly: true }], duration: "battle" },
        },
    ],
} as never)

function timedCantBlock(s: GameState, inst: { instanceId: string }): void {
    s.timedEffects = [
        ...s.timedEffects,
        { content: [{ type: "cantBlock" }], target: { kind: "instance", instanceId: inst.instanceId }, until: "turn", ownerPid: "p1" },
    ] as never
    refreshLevelAsOverrides(s)
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CANT_BLOCK).name === "ヴォルク・バブーン" && getCard(CANT_BLOCK).cost === 3, "CANT_BLOCKはヴォルク・バブーン")
    assert(getCard(MANDATORY).name === "ダーク・ティラノザウラー・オーバーレックス", "MANDATORYはダーク・ティラノザウラー・オーバーレックス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "VANILLAは効果なし")
    assert(getCard(BILL).name === "バッファロング・ビル", "BILLはバッファロング・ビル")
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

console.log("=== 4. ブロックできない縛りの発生源は数えない（ほかの相手を指定できる） ===")
{
    const s = game("bill-cant-block-other")
    const atk = put(s, "p1", DIRECT6)
    const bill = put(s, "p2", BILL)
    const other = put(s, "p2", VANILLA)
    timedCantBlock(s, bill)
    assert(validateAttack(s, "p1", atk.instanceId, other.instanceId) === null, "BS18-035がブロックできない間は別の相手を指定できる")
    assert(validateAttack(s, "p1", atk.instanceId, bill.instanceId) !== null, "ブロックできないBS18-035自体は指定できない")
    assert(validateAttack(s, "p1", atk.instanceId) === null, "縛りが解けている間は通常のアタックもできる")
}
{
    const s = game("bill-control")
    const atk = put(s, "p1", DIRECT6)
    const bill = put(s, "p2", BILL)
    const other = put(s, "p2", VANILLA)
    assert(validateAttack(s, "p1", atk.instanceId, other.instanceId) !== null, "ブロックできる間はBS18-035しか指定できない")
    assert(validateAttack(s, "p1", atk.instanceId, bill.instanceId) === null, "BS18-035を指定できる")
    assert(validateAttack(s, "p1", atk.instanceId) !== null, "縛りがある間は通常のアタックができない")
}

console.log("=== 5. ブロックに支払いが要るアタッカーは指定できない（Q330） ===")
{
    const s = game("pay-before-declare")
    const atk = put(s, "p1", DIRECT_PAY)
    const def = put(s, "p2", VANILLA)
    assert(validateAttack(s, "p1", atk.instanceId, def.instanceId) !== null, "宣言前から支払いが付いていれば指定できない")
    assert(validateAttack(s, "p1", atk.instanceId) === null, "通常のアタックはできる")
}
{
    const s = game("pay-on-attack")
    const atk = put(s, "p1", DIRECT_PAY_ONATTACK)
    const def = put(s, "p2", VANILLA)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: def.instanceId }) === null, "指定アタックを宣言する")
    assert(s.battle !== null && s.battle.blockerInstanceId === null, "アタック時に支払いが付いたらブロックは確定しない")
    assert(s.isFlashTiming, "ブロック前フラッシュのある通常のアタックに戻る")
}
{
    // BS26-016 の形：アルティメットでブロックするときだけ支払い。相手スピリットは指定できる
    const s = game("ultpay-spirit")
    const atk = put(s, "p1", DIRECT_ULTPAY_ONATTACK)
    const def = put(s, "p2", VANILLA)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: def.instanceId }) === null, "相手スピリットを指定できる")
    assert(s.battle?.blockerInstanceId === def.instanceId, "スピリットには支払いが掛からないのでブロックが確定する")
}
{
    // 縛りと支払いが重なっても詰まない：指定はできないが通常のアタックができる
    const s = game("bill-pay")
    const atk = put(s, "p1", DIRECT6_PAY)
    const bill = put(s, "p2", BILL)
    const other = put(s, "p2", VANILLA)
    assert(validateAttack(s, "p1", atk.instanceId, bill.instanceId) !== null, "支払いが要るのでBS18-035を指定できない")
    assert(validateAttack(s, "p1", atk.instanceId, other.instanceId) !== null, "支払いが要るので別の相手も指定できない")
    assert(validateAttack(s, "p1", atk.instanceId) === null, "縛りを数えないので通常のアタックができる")
}

console.log("すべてのチェックに合格しました 🎉（part1405）")
