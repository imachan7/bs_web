// smoke パート1363（BS31 u01：N2 ブロッカーの指定。issue #1145）
// 指定の時点は相手がブロックを宣言するとき、連刃なら2体（Q5259）。疲労状態のものも指定でき、
// 疲労のままブロックする。装甲・効果耐性で 004 の効果を受けないものは指定できない。
// 真・激突でない「相手は可能ならブロックする」だけの効果では指定できない（shinGekitotsu の印）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const HAGANE = "BS31-004" // ハガネヴルム（赤・家臣/武竜・Lv1 BP3000 Lv2 BP5000）
const RAIZAN = "BS31-005" // 鬼武者ライザン（赤・真・激突 Lv1 BP4000）
const X01 = "BS31-X01" // 戦国龍ソウルドラゴン（赤・連刃 Lv1 BP7000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）
const ARMOR_RED = "BS02-040" // ロブスターク（装甲：赤 Lv1 BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HAGANE).name === "ハガネヴルム" && getCard(HAGANE).type === "spirit", "HAGANEはハガネヴルム")
    assert(getCard(RAIZAN).name === "鬼武者ライザン" && getCard(X01).name === "戦国龍ソウルドラゴン", "RAIZAN/X01")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(ULT).type === "ultimate" && getCard(ARMOR_RED).name === "ロブスターク", "VANILLA/ULT/ARMOR_RED")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

// cores は通常コア数。soul=true ならソウルコアも載せる（合計 cores+1）
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    return inst
}

function attackAndCloseFlash(s: GameState, attackerId: string): void {
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attackerId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
}

console.log("=== 1. 真・激突のアタックで疲労状態の相手アルティメットを指定する ===")
{
    const s = game("designate-rested-ultimate")
    put(s, "p1", HAGANE, 1)
    const atk = put(s, "p1", RAIZAN, 1) // Lv1 真・激突
    const ult = put(s, "p2", ULT, 3)
    ult.isRested = true
    const other = put(s, "p2", VANILLA, 1)
    const armor = put(s, "p2", ARMOR_RED, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(s.pendingChoice?.blockerDesignate !== undefined && s.pendingChoice.pid === "p1", "アタック側に指定の選択待ちが立つ")
    assert(s.pendingChoice?.candidates.includes(ult.instanceId) === true, "疲労状態のアルティメットも候補に入る")
    assert(s.pendingChoice?.candidates.includes(armor.instanceId) === false, "装甲：赤持ちは候補に入らない")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: ult.instanceId })
    assert(s.battle?.designatedBlockerIds?.[0] === ult.instanceId, "指定がバトルに記録される")
    assert(handleAction(s, "p2", { type: "takeLife" }) !== null, "指定個体がブロックできる間はライフで受けられない")
    assert(handleAction(s, "p2", { type: "block", instanceId: other.instanceId }) !== null, "指定個体以外ではブロック宣言できない")
    assert(handleAction(s, "p2", { type: "block", instanceId: ult.instanceId }) === null, "疲労状態の指定個体でブロックできる")
    assert(s.battle?.blockerInstanceId === ult.instanceId && ult.isRested, "疲労のままブロッカーになる")
}

console.log("=== 2. 連刃では可能な限り2体を指定する（Q5259） ===")
{
    const s = game("designate-renjin-two")
    put(s, "p1", HAGANE, 1)
    const atk = put(s, "p1", X01, 1, true) // 連刃の支払いでソウルコアをトラッシュへ
    const b1 = put(s, "p2", VANILLA, 1)
    b1.isRested = true
    const b2 = put(s, "p2", VANILLA, 1)
    const b3 = put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(s.battle?.renjin !== undefined, "連刃が立っている")
    assert(s.pendingChoice?.blockerDesignate?.count === 2, "指定は2体")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: b1.instanceId })
    assert(s.pendingChoice?.blockerDesignate !== undefined && s.pendingChoice.optional === false, "候補が残る限り2体目も必須")
    assert(s.pendingChoice?.candidates.includes(b1.instanceId) === false, "1体目は2体目の候補に入らない")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: b2.instanceId })
    assert(s.battle?.designatedBlockerIds?.length === 2, "2体が指定される")
    assert(handleAction(s, "p2", { type: "block", instanceId: b3.instanceId }) !== null, "指定されていない個体では宣言できない")
    assert(handleAction(s, "p2", { type: "block", instanceId: b1.instanceId }) === null, "疲労状態の指定個体で1体目を宣言できる")
    assert(s.pendingChoice?.renjinSecondBlocker !== undefined && s.pendingChoice.optional === false, "2体目の宣言も必須")
    assert(s.pendingChoice?.candidates.length === 1 && s.pendingChoice.candidates[0] === b2.instanceId, "2体目は残りの指定個体だけ")
    handleAction(s, "p2", { type: "resolveChoice", instanceId: b2.instanceId })
    assert(s.battle?.blockerInstanceId === b1.instanceId && s.battle?.coBlockerInstanceId === b2.instanceId, "指定した2体でブロックする")
}

console.log("=== 3. 指定しなければ相手が通常どおり選ぶ ===")
{
    const s = game("designate-skip")
    put(s, "p1", HAGANE, 1)
    const atk = put(s, "p1", RAIZAN, 1)
    const b1 = put(s, "p2", VANILLA, 1)
    const b2 = put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(s.pendingChoice?.blockerDesignate !== undefined, "指定の選択待ちが立つ")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.battle?.designatedBlockerIds === undefined, "指定は記録されない")
    assert(handleAction(s, "p2", { type: "block", instanceId: b2.instanceId }) === null, "相手が選んだ個体でブロックできる")
    assert(s.battle?.blockerInstanceId === b2.instanceId && b1.instanceId !== b2.instanceId, "選んだ方がブロッカーになる")
}

console.log("=== 4. 真・激突／連刃でないアタックでは指定できない ===")
{
    const s = game("designate-none")
    put(s, "p1", HAGANE, 1)
    const atk = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(s.pendingChoice === null, "選択待ちは立たない")
}
{
    // 「相手は可能ならブロックする」だけの効果（真・激突でない記録）でも指定できない
    const s = game("designate-plain-must-block")
    put(s, "p1", HAGANE, 1)
    const atk = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    s.timedEffects.push({
        content: [{ type: "opponentMustBlock", includeUltimate: true }],
        target: { kind: "instance", instanceId: atk.instanceId },
        until: "battle",
        ownerPid: "p1",
    })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.pendingChoice === null, "真・激突でない義務では選択待ちは立たない")
}

console.log("すべてのチェックに合格しました 🎉（part1363）")
