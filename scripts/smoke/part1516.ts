// smoke パート1516（BSC20_24 u09：F14 AuraCondition duringBattleCompare と auraAmount の amountPer+condition 対応。BSC22-016-2）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { battleBp } from "../../server/src/logic/stepTriggers"
import { cantBlockReason } from "../../shared/rules"
import { combatBp } from "../../server/src/ai/damageCalc"

const JOW = "BSC22-016" // スケルトン・ジョウ（赤・コスト5・Lv1 BP10000 / Lv2(2コア) BP15000）
const TRI = "BSC22-012" // トライソードン（赤・コスト4・Lv2(4コア) BP7000・cantBlockLowerBp）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000・バニラ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(JOW).name === "スケルトン・ジョウ" && getCard(JOW).type === "spirit" && getCard(JOW).cost === 5, "JOWはBSC22-016")
    assert(getCard(TRI).name === "トライソードン" && getCard(TRI).type === "spirit" && getCard(TRI).cost === 4, "TRIはBSC22-012")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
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
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    while (s.isFlashTiming) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. 動く場面：相手スピリット3体でアタックし、BP比べの瞬間だけ +6000 して BP18000 ブロッカーを破壊 ===")
{
    const s = game("case1")
    const jow = put(s, "p1", JOW, 2) // Lv2 BP15000
    const blocker = put(s, "p2", VANILLA, 1)
    s.timedEffects.push({ content: [{ type: "bp", amount: 17000 }], target: { kind: "instance", instanceId: blocker.instanceId }, until: "turn", ownerPid: "p2" })
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", blocker) === 18000, `前提：ブロッカーのBPは18000（実際:${effectiveBp(s, "p2", blocker)}）`)

    // AI の combatBp はアタック前から BP比べ時の +6000 を見込む
    assert(combatBp(viewFor(s, { kind: "player", pid: "p1" }), "p1", jow, "attacker") === 21000, `combatBpはBP比べ込みで21000（実際:${combatBp(viewFor(s, { kind: "player", pid: "p1" }), "p1", jow, "attacker")}）`)

    handleAction(s, "p1", { type: "nextPhase" }) // メイン→アタック
    handleAction(s, "p1", { type: "attack", instanceId: jow.instanceId })

    // BP比べ前（フラッシュ①中）は通常の実効BPなので +6000 されない
    assert(effectiveBp(s, "p1", jow) === 15000, `BP比べ前のeffectiveBpは15000（実際:${effectiveBp(s, "p1", jow)}）`)
    // BP比べ中（battleBp）だけ +6000 されて 21000
    assert(battleBp(s, "p1", jow) === 21000, `BP比べ中のbattleBpは21000（実際:${battleBp(s, "p1", jow)}）`)

    closeFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    closeFlash(s)

    assert(s.players.p1.field.spirits.some((x) => x.instanceId === jow.instanceId), "スケルトン・ジョウは生き残る")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "BP18000のブロッカーはBP21000に負けて破壊される")
}

console.log("=== 2. 動かない場面①：ブロック宣言前の判定（cantBlockLowerBp）ではBPが上がっていない ===")
{
    const s = game("case2")
    const jow = put(s, "p1", JOW, 2) // Lv2 BP15000
    const tri = put(s, "p2", TRI, 4) // Lv2 BP7000・cantBlockLowerBp
    s.timedEffects.push({ content: [{ type: "bp", amount: 9000 }], target: { kind: "instance", instanceId: tri.instanceId }, until: "turn", ownerPid: "p2" }) // BP16000
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", tri) === 16000, `前提：トライソードンのBPは16000（実際:${effectiveBp(s, "p2", tri)}）`)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: jow.instanceId })
    closeFlash(s)

    const reason = cantBlockReason(s, "p2", tri, "p1", jow)
    assert(
        reason !== null,
        `ブロック宣言前のBPは15000のままなのでBP16000のトライソードンはブロックできない（jowBp:${effectiveBp(s, "p1", jow)} triBp:${effectiveBp(s, "p2", tri)} reason:${String(reason)}）`,
    )
}

console.log("=== 3. 動かない場面②：相手アルティメットのみ（スピリット0体）では +0 ===")
{
    const s = game("case3")
    const jow = put(s, "p1", JOW, 2) // Lv2 BP15000
    put(s, "p2", ULT, 3)
    put(s, "p2", ULT, 3)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: jow.instanceId })

    assert(battleBp(s, "p1", jow) === 15000, `相手アルティメットは数えないのでBP15000（実際:${battleBp(s, "p1", jow)}）`)
}

console.log("=== 4. 動かない場面③：Lv1 では効かず、アタックしていないときも効かない ===")
{
    const s = game("case4")
    const jowLv1 = put(s, "p1", JOW, 1) // Lv1 BP10000
    const jowIdle = put(s, "p1", JOW, 2) // Lv2 BP15000（アタックしない）
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: jowLv1.instanceId })

    assert(battleBp(s, "p1", jowLv1) === 10000, `Lv1ではBP+されず10000（実際:${battleBp(s, "p1", jowLv1)}）`)
    assert(battleBp(s, "p1", jowIdle) === 15000, `アタックしていないLv2はBP+されず15000（実際:${battleBp(s, "p1", jowIdle)}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1516）")
