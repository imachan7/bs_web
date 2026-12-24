// smoke パート1441（#1279：ソウルコアのみのスピリットからコスト支払いにソウルコアを使えない）
// 画面の soulCoreSelectableOn が通常コア用の上限（GameView.costSpendable、ソウルコアを除く数）を
// ソウルコア選択にも流用していて、通常コア0個の個体ではソウルコア自体が選べなかった。
// 下限（天守閣）がある場合は、画面の選択可否とサーバー検証（validatePaySources）を揃える
import { act, assert, createGame, createInstance, enableSoulCore, getCard, refreshLevelAsOverrides, runTurnStart, viewFor } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { costSpendableField } from "../../server/src/logic/coreGate"
import { costPayPlan } from "../../server/src/logic/EffectModules"
import { validatePaySources } from "../../server/src/logic/RuleValidator"
import { moveSoulCore, soulCoreInTrash } from "../../server/src/logic/soulCore"
import { soulCoreSelectableOn } from "../../public/src/ui/payStages"
import { payableFieldCores, type PayingState } from "../../public/src/ui/paying"
import { setCardDb } from "../../public/src/renderer"
import { CARD_DB } from "../../server/src/logic/GameState"

const MAGIC = "BS01-123" // リターンドロー（赤マジック・コスト2・紫軽減2）
const TARGET = "BS01-006" // メラット（赤スピリット・コスト2・赤軽減2）
const RED = "BS01-002" // ロクケラトプス（赤・Lv1コア1）
const GREEN = "BS01-060" // イーグラス（緑・Lv1コア1）
const TENSHU = "BS12-065" // 大樹茂る天守閣（相手のターン、自分の緑のスピリットのコアはLv1コストより少なくならない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MAGIC).type === "magic" && getCard(MAGIC).cost === 2, "MAGICはコスト2のマジック")
    assert(getCard(TARGET).type === "spirit" && getCard(TARGET).cost === 2, "TARGETはコスト2のスピリット")
    assert(getCard(TENSHU).type === "nexus", "TENSHUはネクサス")
    setCardDb([...CARD_DB.values()])
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.deck = Array.from({ length: 40 }, () => RED)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED)
    enableSoulCore(s)
    return s
}

function spirit(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function paying(handIndex = 0): PayingState {
    return { handIndex, assigned: {}, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [], step: "cost", costAssigned: {}, costReserve: 0, placeReserve: 0 }
}

console.log("=== 1. マジック：ソウルコアのみのスピリットからソウルコアを選んで払える ===")
{
    const s = game("case1-magic")
    const host = spirit(s, "p1", RED, 0) // ソウルコアを載せると1になる（ソウルコアのみ）
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: host.instanceId })
    s.players.p1.reserve = 1 // 通常コア1（ソウルコアは場）
    s.players.p1.hand = [MAGIC]
    const v = viewFor(s, { kind: "player", pid: "p1" })
    assert(v.costSpendable?.[host.instanceId] === 0, "通常コアの上限は0（ソウルコアのみ）")
    assert(soulCoreSelectableOn(v, paying(), host.instanceId), "画面でソウルコアが選べる")
    assert(costSpendableField(s, "p1") === 1, `払いに使える場のコアはソウルコア込みで1（実際: ${String(costSpendableField(s, "p1"))}）`)
    assert(payableFieldCores(v, MAGIC) === 1, "画面の払える場のコア数も1")
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, paySources: [{ instanceId: host.instanceId, count: 1, includeSoulCore: true }] })
    assert(err === null, `マジックをソウルコア＋リザーブ1で使える（実際: ${String(err)}）`)
    assert(soulCoreInTrash(s.players.p1), "ソウルコアはトラッシュへ")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "コア0になったホストは消滅する")
}

console.log("=== 2. 召喚：同じ形でもソウルコアを選んで払える ===")
{
    const s = game("case2-summon")
    const host = spirit(s, "p1", RED, 0) // ソウルコアを載せると1になる（ソウルコアのみ）
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: host.instanceId })
    s.players.p1.reserve = 2 // コスト2（赤シンボルで軽減1）＋維持1＝2を、ソウルコア1＋リザーブ1で賄う想定でも足りる数
    s.players.p1.hand = [TARGET]
    const v = viewFor(s, { kind: "player", pid: "p1" })
    assert(soulCoreSelectableOn(v, paying(), host.instanceId), "召喚の支払いでも画面でソウルコアが選べる")
    const err = act(s, "p1", { type: "summon", handIndex: 0, paySources: [{ instanceId: host.instanceId, count: 1, includeSoulCore: true }] })
    assert(err === null, `召喚コストにソウルコアを使える（実際: ${String(err)}）`)
    assert(soulCoreInTrash(s.players.p1), "ソウルコアはトラッシュへ")
}

console.log("=== 3. 下限あり：ソウルコアのみで下限に触れるなら選べず、サーバーも弾く ===")
{
    const s = game("case3-floor")
    const tenshu = createInstance(TENSHU, s.turn, 0)
    s.players.p1.field.nexuses.push(tenshu)
    const host = spirit(s, "p1", GREEN, 0)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: host.instanceId })
    s.turnPlayer = "p2" // 天守閣の下限は相手のターン
    s.players.p1.reserve = 0
    s.players.p1.hand = [MAGIC]
    const v = viewFor(s, { kind: "player", pid: "p1" })
    assert(!soulCoreSelectableOn(v, paying(), host.instanceId), "下限で取り除けないソウルコアは画面で選べない")
    assert(validatePaySources(s, "p1", 1, [{ instanceId: host.instanceId, count: 1, includeSoulCore: true }]) !== null, "サーバーも同じ支払いを弾く")
    assert(costSpendableField(s, "p1") === 0, "払いに使える場のコアは0")
}

console.log("=== 4. 下限あり：通常コア＋ソウルコアの合計が下限を超える分は選べない ===")
{
    const s = game("case4-floor-total")
    const tenshu = createInstance(TENSHU, s.turn, 0)
    s.players.p1.field.nexuses.push(tenshu)
    const host = spirit(s, "p1", GREEN, 1) // ソウルコアを載せると2（通常1＋ソウルコア1）、下限1なので取り除けるのは合計1まで
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: host.instanceId })
    s.turnPlayer = "p2"
    s.players.p1.reserve = 0
    s.players.p1.hand = [MAGIC]
    const v = viewFor(s, { kind: "player", pid: "p1" })
    assert(soulCoreSelectableOn(v, paying(), host.instanceId), "割り当て0ならソウルコア1個は選べる")
    const assigned = paying()
    assigned.assigned = { [host.instanceId]: 1 }
    assigned.costAssigned = { [host.instanceId]: 1 }
    assert(!soulCoreSelectableOn(v, assigned, host.instanceId), "通常コア1を割り当て済みならソウルコアは追加で選べない（合計が下限を超える）")
    assert(validatePaySources(s, "p1", 1, [{ instanceId: host.instanceId, count: 1, includeSoulCore: true }]) === null, "サーバーはソウルコア1個の支払いを通す")
    assert(validatePaySources(s, "p1", 2, [{ instanceId: host.instanceId, count: 2, includeSoulCore: true }]) !== null, "サーバーは合計2個の支払いを弾く")
    assert(costSpendableField(s, "p1") === 1, "払いに使える場のコアは合計1")
}

console.log("=== 5. 自動支払い（効果コスト・AI）：場のソウルコアも最後の手段として数える ===")
{
    const s = game("case5-auto")
    const host = spirit(s, "p1", RED, 0)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: host.instanceId })
    s.players.p1.reserve = 0
    const plan = costPayPlan(s, "p1", 1)
    assert(plan !== null && plan.paySources.some((src) => src.instanceId === host.instanceId && src.includeSoulCore === true), "ソウルコアのみでも自動支払い計画が立つ")
    const s2 = game("case5-auto-floor")
    const tenshu = createInstance(TENSHU, s2.turn, 0)
    s2.players.p1.field.nexuses.push(tenshu)
    const host2 = spirit(s2, "p1", GREEN, 0)
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: host2.instanceId })
    s2.turnPlayer = "p2"
    s2.players.p1.reserve = 0
    assert(costPayPlan(s2, "p1", 1) === null, "下限で取り除けないなら自動支払い計画も立たない")
}
