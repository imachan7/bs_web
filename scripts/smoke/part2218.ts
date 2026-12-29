// smoke パート2218（段1：battleSides によるアタックする側・される側の分離。docs/design/ATTACK_SIDES.md §段1）
import { flashFirstPlayer } from "../../shared/rules/flashOrder"
import { battleSides } from "../../shared/rules/battleSides"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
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

const ON_OPP_DESTROY = "BS16-038" // クラブソーサラー・スケアクロウ（黄・スピリット・コスト3・Lv1 BP2000・相手によって四道スピリットが破壊されたとき1ドロー）
const ON_OPP_LIFE = "BS01-107" // 命の果実（緑・ネクサス・コスト4・Lv1 相手によって自分のライフが減らされたとき1ドロー）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ON_OPP_DESTROY).name === "クラブソーサラー・スケアクロウ" && getCard(ON_OPP_DESTROY).type === "spirit", "ON_OPP_DESTROYはクラブソーサラー・スケアクロウ")
    assert(getCard(ON_OPP_LIFE).name === "命の果実" && getCard(ON_OPP_LIFE).type === "nexus", "ON_OPP_LIFEは命の果実")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setupSelfAttack(s: GameState, side: PlayerId, attackerId: string): void {
    s.battle = {
        attackerInstanceId: attackerId,
        attackerPid: side,
        defenderPid: side,
        blockerInstanceId: null,
        directed: false,
    }
    s.isFlashTiming = true
    s.flashCount = 0
    s.priorityPlayer = flashFirstPlayer(s)
}

console.log("=== 1. フラッシュ開始プレイヤーは defenderPid（同じ側でも） ===")
{
    const s1 = game("flash-p2")
    const atkP2 = putSpirit(s1, "p2", ON_OPP_DESTROY, 1, true)
    setupSelfAttack(s1, "p2", atkP2.instanceId)
    assert(battleSides(s1).attackerPid === "p2" && battleSides(s1).defenderPid === "p2", "p2自陣アタックの battleSides は両方 p2")
    assert(s1.priorityPlayer === "p2", "p1ターンに p2 へのアタックは p2 からフラッシュ開始")

    const s2 = game("flash-p1")
    const atkP1 = putSpirit(s2, "p1", ON_OPP_DESTROY, 1, true)
    setupSelfAttack(s2, "p1", atkP1.instanceId)
    assert(battleSides(s2).attackerPid === "p1" && battleSides(s2).defenderPid === "p1", "p1自陣アタックの battleSides は両方 p1")
    assert(s2.priorityPlayer === "p1", "p1ターンでも p1 がアタックされているなら p1 からフラッシュ開始")
}

console.log("=== 2. 自陣アタックを自分のスピリットでブロック・同BP相打ちで「相手によって破壊」不発 ===")
{
    const s = game("self-block-mutual")
    const atk = putSpirit(s, "p2", ON_OPP_DESTROY, 1, true)
    const blk = putSpirit(s, "p2", ON_OPP_DESTROY, 1, false)
    setupSelfAttack(s, "p2", atk.instanceId)

    // フラッシュ①を閉じる（p2 → p1）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ① p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ① p1 パス")
    assert(s.isFlashTiming === false, "フラッシュ①終了")

    const aiMoves = enumerateLegalMoves(s, "p2").map((m) => m.action)
    assert(aiMoves.some((a) => a.type === "block" && a.instanceId === blk.instanceId) && aiMoves.some((a) => a.type === "takeLife"), "AI の手にも p2 のブロックとライフで受けるが出る")
    assert(enumerateLegalMoves(s, "p1").length === 0, "p1 には手が出ない")

    // p2 が自分のスピリットでブロックできる（アタッカー自身は不可）
    assert(handleAction(s, "p2", { type: "block", instanceId: atk.instanceId }) !== null, "アタッカー自身ではブロックできない")
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "p2 が自分の別スピリットでブロック宣言できる")
    assert(s.isFlashTiming === true && s.priorityPlayer === "p2", "ブロック後フラッシュも defenderPid（p2）から開始")

    // フラッシュ②を閉じてBP比較（2000 vs 2000 相打ち）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ② p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ② p1 パス")
    assert(s.battle === null, "バトル終了")
    assert(s.players.p2.field.spirits.length === 0, "相打ちで両方破壊された")
    assert(s.players.p2.hand.length === 0, "自陣同士の相打ちでは『相手によって破壊されたとき』が働かない")
}

console.log("=== 3. 自陣アタックをライフで受け「相手によってライフが減ったとき」不発 ===")
{
    const s = game("self-takelife")
    const atk = putSpirit(s, "p2", ON_OPP_DESTROY, 1, true)
    putNexus(s, "p2", ON_OPP_LIFE, 0)
    setupSelfAttack(s, "p2", atk.instanceId)

    // フラッシュ①を閉じる
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ① p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ① p1 パス")

    // p2 がライフで受ける
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "p2 がブロックせずライフで受けられる")
    assert(s.battle === null, "バトル終了")
    assert(s.players.p2.life === 4, "p2 のライフが 5 → 4 に減った")
    assert(s.players.p2.hand.length === 0, "自陣アタックのライフ減少では『相手によってライフが減らされたとき』が働かない")
}

console.log("=== 4. 通常アタックでは同じ2つの効果が今までどおり働く ===")
{
    // 4a. 通常アタックの同BP相打ちで「相手によって破壊されたとき」が働く
    const s1 = game("normal-block-mutual")
    const atk = putSpirit(s1, "p1", ON_OPP_DESTROY, 1, false)
    const blk = putSpirit(s1, "p2", ON_OPP_DESTROY, 1, false)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1 が通常アタック")
    assert(s1.priorityPlayer === "p2", "通常アタックのフラッシュは防御側 p2 から開始")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "フラッシュ① p2 パス")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "フラッシュ① p1 パス")
    assert(handleAction(s1, "p2", { type: "block", instanceId: blk.instanceId }) === null, "p2 がブロック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "フラッシュ② p2 パス")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "フラッシュ② p1 パス")
    assert(s1.battle === null, "バトル終了")
    assert(s1.players.p1.field.spirits.length === 0 && s1.players.p2.field.spirits.length === 0, "相打ちで両方破壊")
    assert(s1.players.p2.hand.length === 1, "通常アタックの相打ちでは p2 の『相手によって破壊されたとき』が働き1ドロー")
    assert(s1.players.p1.hand.length === 1, "通常アタックの相打ちでは p1 の『相手によって破壊されたとき』も働き1ドロー")

    // 4b. 通常アタックのライフ減少で「相手によって自分のライフが減らされたとき」が働く
    const s2 = game("normal-takelife")
    const atk2 = putSpirit(s2, "p1", ON_OPP_DESTROY, 1, false)
    putNexus(s2, "p2", ON_OPP_LIFE, 0)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "p1 が通常アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "フラッシュ① p2 パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "フラッシュ① p1 パス")
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "p2 がライフで受ける")
    assert(s2.battle === null, "バトル終了")
    assert(s2.players.p2.life === 4, "p2 のライフが 5 → 4 に減った")
    assert(s2.players.p2.hand.length === 1, "通常アタックのライフ減少では命の果実が働き1ドロー")
}

console.log("すべてのチェックに合格しました 🎉（part2218）")
