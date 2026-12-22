// smoke パート1725（#1716 異魔神ブレイヴのメインステップ交換とAI分離・交換・左右入れ替え。BRAVE.md §6.4.1・§11、Q71・Q576・Q577・Q11854）
import { act, assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides } from "./helpers"
import type { GameState } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { decideAiAction } from "../../server/src/ai"

const IMAJIN = "BS37-073" // 悪龍魔神（異魔神ブレイヴ・コスト5・左合体条件コスト4以上／右合体条件コスト5以上）
const HOST4 = "BS01-089" // デュアルキャノン・ベル（白・コスト4・効果の記述なし）
const HOST5 = "BS03-009" // 火吹きメルト（赤・コスト5・効果の記述なし）
const HOST1 = "BS01-002" // ロクケラトプス（赤・コスト1・効果の記述なし）
const CANNON = "BS10-062" // 砲凰竜フェニック・キャノン（通常ブレイヴ・コスト5・合体条件コスト3以上）
const BUSTER = "BS10-061" // 剣鎧竜バスター・ドラゴン（通常ブレイヴ・コスト3・合体条件は効果の記述を持たない）
const BARON = "BS12-006" // 竜拳士アルディ・バロン（赤・コスト5・【合体時】効果を持つホスト）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(IMAJIN).name === "悪龍魔神" && getCard(IMAJIN).type === "brave" && JSON.stringify(getCard(IMAJIN).braveSlots) === '{"left":{"minCost":4},"right":{"minCost":5}}', "IMAJINは悪龍魔神（左4以上・右5以上）")
    assert(getCard(HOST4).name === "デュアルキャノン・ベル" && getCard(HOST4).cost === 4 && getCard(HOST4).effect === "", "HOST4はコスト4の記述なし")
    assert(getCard(HOST5).name === "火吹きメルト" && getCard(HOST5).cost === 5 && getCard(HOST5).effect === "", "HOST5はコスト5の記述なし")
    assert(getCard(HOST1).name === "ロクケラトプス" && getCard(HOST1).cost === 1, "HOST1はコスト1")
    assert(getCard(CANNON).name === "砲凰竜フェニック・キャノン" && JSON.stringify(getCard(CANNON).braveCondition) === '{"minCost":3}', "CANNONはコスト3以上が条件の通常ブレイヴ")
    assert(getCard(BUSTER).name === "剣鎧竜バスター・ドラゴン" && JSON.stringify(getCard(BUSTER).braveCondition) === '{"vanilla":true}', "BUSTERは記述なしが条件の通常ブレイヴ")
    assert(getCard(BARON).name === "竜拳士アルディ・バロン" && getCard(BARON).cost === 5 && getCard(BARON).effects.some((e) => "whileCombined" in e && e.whileCombined === true), "BARONは合体時効果を持つコスト5")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 0
        p.trashCores = 0
        p.hand = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
    }
    return s
}

function put(s: GameState, cardId: string, cores: number, brave?: { cardId: string; slot: "left" | "right" | "single" }): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players.p1.field.spirits.push(inst)
    if (brave !== undefined) attachBrave(s, "p1", inst, createInstance(brave.cardId, s.turn, 0), { slot: brave.slot })
    refreshLevelAsOverrides(s)
    return inst
}

const refOn = (s: GameState, host: { instanceId: string }) =>
    s.players.p1.field.spirits.find((x) => x.instanceId === host.instanceId)?.braveRefs?.[0]
const braveCardOn = (s: GameState, host: { instanceId: string }): string | undefined =>
    s.players.p1.field.combinedBraves.find((b) => b.instanceId === refOn(s, host)?.instanceId)?.cardId
const exchangeFrom = (s: GameState, from: { instanceId: string }, to: { instanceId: string }) =>
    act(s, "p1", { type: "exchangeBrave", braveInstanceId: refOn(s, from)?.instanceId ?? "", toInstanceId: to.instanceId })

console.log("=== 1. 1体合体中の異魔神を空いているスピリットへ移す：元の左右の枠を保ち、コアは動かない ===")
{
    const s = game("imajin-move")
    const a = put(s, HOST5, 3, { cardId: IMAJIN, slot: "right" })
    const b = put(s, HOST5, 2)
    assert(exchangeFrom(s, a, b) === null, "リザーブ0でも異魔神を交換できる")
    assert(braveCardOn(s, b) === IMAJIN && refOn(s, b)?.slot === "right", "移り先でも右合体のまま")
    assert(braveCardOn(s, a) === undefined, "移動元には何も残らない")
    assert(a.cores === 3 && b.cores === 2 && s.players.p1.reserve === 0, "コアは動かない")
    assert(s.players.p1.field.combinedBraves.length === 1, "異魔神はスピリット状態にならない")
}

console.log("=== 2. 元の枠の条件を満たさない移り先では、反対の枠に入る ===")
{
    const s = game("imajin-move-other-slot")
    const a = put(s, HOST5, 3, { cardId: IMAJIN, slot: "right" }) // 右はコスト5以上
    const b = put(s, HOST4, 2) // コスト4は左（4以上）だけ満たす
    assert(exchangeFrom(s, a, b) === null, "左の条件を満たすので移せる")
    assert(braveCardOn(s, b) === IMAJIN && refOn(s, b)?.slot === "left", "移り先では左合体になる")
}

console.log("=== 3. できない：左右どちらの条件も満たさないスピリットへは移せない ===")
{
    const s = game("imajin-move-denied")
    const a = put(s, HOST4, 3, { cardId: IMAJIN, slot: "left" })
    const b = put(s, HOST1, 2)
    assert(exchangeFrom(s, a, b) !== null, "コスト1へは移せない")
    assert(braveCardOn(s, a) === IMAJIN && refOn(s, a)?.slot === "left" && braveCardOn(s, b) === undefined, "盤面は変わらない")
}

console.log("=== 4. 通常ブレイヴを異魔神合体中のホストへ交換すると入れ替わる（異魔神は元の枠のまま） ===")
{
    const s = game("normal-to-imajin-host")
    const a = put(s, HOST5, 3, { cardId: CANNON, slot: "single" })
    const b = put(s, HOST4, 2, { cardId: IMAJIN, slot: "left" })
    assert(exchangeFrom(s, a, b) === null, "通常ブレイヴと異魔神を入れ替えられる")
    assert(braveCardOn(s, b) === CANNON && refOn(s, b)?.slot === "single", "通常ブレイヴが異魔神のホストへ移る")
    assert(braveCardOn(s, a) === IMAJIN && refOn(s, a)?.slot === "left", "異魔神は左合体のまま通常ブレイヴのホストへ移る")
    assert(a.cores === 3 && b.cores === 2, "コアは動かない")
}

console.log("=== 5. 異魔神側から通常ブレイヴのホストへ交換しても入れ替わる ===")
{
    const s = game("imajin-to-normal-host")
    const a = put(s, HOST4, 3, { cardId: IMAJIN, slot: "left" })
    const b = put(s, HOST5, 2, { cardId: BUSTER, slot: "single" })
    assert(exchangeFrom(s, a, b) === null, "異魔神側からも入れ替えられる")
    assert(braveCardOn(s, b) === IMAJIN && refOn(s, b)?.slot === "left", "異魔神が通常ブレイヴのホストへ移る")
    assert(braveCardOn(s, a) === BUSTER && refOn(s, a)?.slot === "single", "通常ブレイヴが異魔神のホストへ戻る")
}

console.log("=== 6. できない：入れ替えで戻る側が条件を満たさない（Q66） ===")
{
    const s = game("swap-denied")
    const a = put(s, HOST1, 3, { cardId: BUSTER, slot: "single" }) // コスト1のホストは悪龍魔神の左右どちらも満たさない
    const b = put(s, HOST4, 2, { cardId: IMAJIN, slot: "left" })
    assert(exchangeFrom(s, a, b) !== null, "異魔神が戻れないので入れ替えられない")
    assert(braveCardOn(s, a) === BUSTER && braveCardOn(s, b) === IMAJIN, "盤面は変わらない")
}

console.log("=== 7. できない：2体と合体中の異魔神は片方だけ交換できない（Q11854） ===")
{
    const s = game("dual-denied")
    const left = put(s, HOST4, 3, { cardId: IMAJIN, slot: "left" })
    const imajin = s.players.p1.field.combinedBraves[0]!
    const right = put(s, HOST5, 2)
    attachBrave(s, "p1", right, imajin, { slot: "right" })
    refreshLevelAsOverrides(s)
    const empty = put(s, HOST5, 2)
    const normal = put(s, HOST5, 2, { cardId: CANNON, slot: "single" })
    assert(exchangeFrom(s, left, empty) !== null, "2体合体中の異魔神は空いているスピリットへも移せない")
    assert(exchangeFrom(s, normal, left) !== null, "通常ブレイヴを2体合体の片方と入れ替えることもできない")
    assert(braveCardOn(s, left) === IMAJIN && braveCardOn(s, right) === IMAJIN && braveCardOn(s, normal) === CANNON, "盤面は変わらない")
}

console.log("=== 8. 対話あり：合体召喚で左右を選んでから交換し、交換後に左右入れ替えで選び直せる ===")
{
    const s = game("interactive", true)
    s.players.p1.reserve = 10
    const a = put(s, HOST5, 3)
    const b = put(s, HOST5, 2)
    s.players.p1.hand = [IMAJIN]
    // 左右選択の待ち中はブレイヴ実体がまだ場に入らないため、保存則つきの act ではなく handleAction で進める
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: a.instanceId }) === null, "異魔神を合体して召喚する")
    assert(s.pendingChoice?.kind === "option", "左右どちらに合体するか聞かれる")
    assert(s.pendingChoice?.options?.includes("右に合体") === true, "右に合体の選択肢がある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "右に合体" }) === null, "右合体を選ぶ")
    assert(braveCardOn(s, a) === IMAJIN && refOn(s, a)?.slot === "right", "右合体で合体する")
    assert(exchangeFrom(s, a, b) === null, "対話ありでも交換できる")
    assert(s.pendingChoice === null, "交換では左右を聞き直さない（元の枠を保つ）")
    assert(braveCardOn(s, b) === IMAJIN && refOn(s, b)?.slot === "right", "交換先でも右合体")
    const imajinId = refOn(s, b)?.instanceId ?? ""
    assert(act(s, "p1", { type: "swapImajinSlot", braveInstanceId: imajinId }) === null, "交換後に左右入れ替えできる")
    assert(refOn(s, b)?.slot === "left", "左合体に選び直せる")
}

console.log("=== 9. AI：分離・交換・左右入れ替えが手に列挙される ===")
{
    const s = game("ai-moves")
    s.players.p1.reserve = 10
    const a = put(s, HOST5, 3, { cardId: IMAJIN, slot: "right" })
    put(s, HOST5, 2)
    put(s, HOST4, 2, { cardId: CANNON, slot: "single" })
    const moves = enumerateLegalMoves(s, "p1")
    assert(moves.some((m) => m.action.type === "detachBrave"), "AIに分離の手がある")
    assert(moves.some((m) => m.action.type === "exchangeBrave"), "AIに交換の手がある")
    assert(moves.some((m) => m.action.type === "swapImajinSlot"), "AIに左右入れ替えの手がある")
    const swaps = moves.filter((m) => m.action.type === "exchangeBrave" && m.action.toInstanceId === a.instanceId)
    assert(swaps.length <= 1, "入れ替えは両方向で二重に列挙されない")
}

console.log("=== 10. AI：合体時効果を持つホストへの交換を選び、往復しない ===")
{
    const s = game("ai-exchange-pick")
    const a = put(s, HOST5, 3, { cardId: CANNON, slot: "single" })
    const b = put(s, BARON, 2)
    refreshLevelAsOverrides(s)
    const pick = decideAiAction(s, "p1")
    assert(pick?.action.type === "exchangeBrave", `AIが交換を選ぶ（実際: ${pick?.action.type ?? "なし"}）`)
    if (pick?.action.type === "exchangeBrave") {
        assert(act(s, "p1", pick.action) === null, "AIの交換がサーバーに通る")
        assert(braveCardOn(s, b) === CANNON && braveCardOn(s, a) === undefined, "ブレイヴが合体時効果を持つホストへ移る")
        const next = decideAiAction(s, "p1")
        assert(next?.action.type !== "exchangeBrave", `AIが交換を往復しない（次: ${next?.action.type ?? "なし"}）`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1725）")
