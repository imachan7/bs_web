// smoke パート1745（異魔神ブレイヴ2体合体中の左右入れ替え。2026-12-21 ユーザー指定：
// スマホで左を押して交換を選んだとき、交換先に右ホストも出して右と左を交換できる）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides } from "./helpers"
import type { GameState } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { imajinDualSwapHosts } from "../../shared/rules"

const IMAJIN = "BS37-073" // 悪龍魔神（異魔神ブレイヴ・左合体条件コスト4以上／右合体条件コスト5以上）
const HOST4 = "BS01-089" // デュアルキャノン・ベル（白・コスト4・効果の記述なし）
const HOST5 = "BS03-009" // 火吹きメルト（赤・コスト5・効果の記述なし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(IMAJIN).name === "悪龍魔神" && JSON.stringify(getCard(IMAJIN).braveSlots) === '{"left":{"minCost":4},"right":{"minCost":5}}', "IMAJINは悪龍魔神（左4以上・右5以上）")
    assert(getCard(HOST4).name === "デュアルキャノン・ベル" && getCard(HOST4).cost === 4, "HOST4はコスト4")
    assert(getCard(HOST5).name === "火吹きメルト" && getCard(HOST5).cost === 5, "HOST5はコスト5")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 0
        p.hand = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
    }
    return s
}

function dual(s: GameState, leftCardId: string, rightCardId: string) {
    const left = createInstance(leftCardId, s.turn, 3)
    const right = createInstance(rightCardId, s.turn, 2)
    s.players.p1.field.spirits.push(left, right)
    const brave = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", left, brave, { slot: "left" })
    attachBrave(s, "p1", right, brave, { slot: "right" })
    refreshLevelAsOverrides(s)
    return { left, right, brave }
}

const slotOf = (s: GameState, host: { instanceId: string }) =>
    s.players.p1.field.spirits.find((x) => x.instanceId === host.instanceId)?.braveRefs?.[0]?.slot

console.log("=== 1. 両ホストが反対側の条件を満たすとき、左右を入れ替えられる ===")
{
    const s = game("dual-swap")
    const { left, right, brave } = dual(s, HOST5, HOST5)
    assert(imajinDualSwapHosts(s, "p1", brave.instanceId) !== null, "入れ替え可能と判定される")
    assert(act(s, "p1", { type: "swapImajinSlot", braveInstanceId: brave.instanceId }) === null, "左右入れ替えが通る")
    assert(slotOf(s, left) === "right" && slotOf(s, right) === "left", "左ホストが右、右ホストが左になる")
    assert(left.cores === 3 && right.cores === 2, "コアは動かない")
    assert(act(s, "p1", { type: "swapImajinSlot", braveInstanceId: brave.instanceId }) === null, "もう一度入れ替えて戻せる")
    assert(slotOf(s, left) === "left" && slotOf(s, right) === "right", "元に戻る")
}

console.log("=== 2. 左ホストが右の条件を満たさないときは入れ替えられない ===")
{
    const s = game("dual-swap-denied")
    const { left, right, brave } = dual(s, HOST4, HOST5)
    assert(imajinDualSwapHosts(s, "p1", brave.instanceId) === null, "入れ替え不可と判定される")
    assert(act(s, "p1", { type: "swapImajinSlot", braveInstanceId: brave.instanceId }) !== null, "左右入れ替えが拒否される")
    assert(slotOf(s, left) === "left" && slotOf(s, right) === "right", "枠は変わらない")
}

console.log("すべてのチェックに合格しました 🎉（part1745）")
