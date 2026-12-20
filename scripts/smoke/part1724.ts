// smoke パート1724（#1714：1体と合体中の異魔神ブレイヴの2体目合体の入口。
// クライアント候補 braveCombineCandidates(braveInstanceId) が空いた枠に絞ることと、
// AI の enumerateLegalMoves が2体目合体を挙げることを確かめる）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { braveCombineCandidates } from "../../shared/summon"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const IMAJIN = "BS37-073" // 悪龍魔神（異魔神ブレイヴ。左:コスト4以上／右:コスト5以上）
const HOST_COST4 = "BS01-089" // デュアルキャノン・ベル（コスト4・バニラ。左だけ満たす）
const HOST_COST5 = "BS03-009" // 火吹きメルト（コスト5・バニラ。右も満たす）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(IMAJIN).name === "悪龍魔神" && getCard(IMAJIN).type === "brave", "IMAJINは悪龍魔神")
    assert(JSON.stringify(getCard(IMAJIN).braveSlots) === JSON.stringify({ left: { minCost: 4 }, right: { minCost: 5 } }), "左4以上・右5以上")
    assert(getCard(HOST_COST4).cost === 4 && getCard(HOST_COST5).cost === 5, "ホストのコスト")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    return s
}

function put(s: GameState, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 1)
    s.players.p1.field.spirits.push(inst)
    return inst
}

console.log("=== 1. 1体と合体後、候補は空いた枠（右:コスト5以上）だけに絞られる ===")
{
    const s = game("imajin-second-1")
    const hostLeft = put(s, HOST_COST4)
    const hostCost4 = put(s, HOST_COST4)
    const hostCost5 = put(s, HOST_COST5)
    const brave = put(s, IMAJIN)
    assert(
        handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostLeft.instanceId }) === null,
        "1: 1体目（左）合体成功",
    )
    assert(hostLeft.braveRefs?.[0]?.slot === "left", "1: 1体目は left")
    const candidates = braveCombineCandidates(s, "p1", IMAJIN, { braveInstanceId: brave.instanceId })
    assert(candidates.includes(hostCost5.instanceId), "1: コスト5は2体目候補に出る")
    assert(!candidates.includes(hostCost4.instanceId), "1: コスト4（埋まった左だけ満たす）は候補に出ない")
    assert(!candidates.includes(hostLeft.instanceId), "1: 合体中のホスト自身は候補に出ない")

    // AI の手列挙にも2体目合体が出る（コスト5へだけ）
    const aiCombines = enumerateLegalMoves(s, "p1")
        .map((m) => m.action)
        .filter((a) => a.type === "combineBrave" && a.braveInstanceId === brave.instanceId)
    assert(aiCombines.length === 1 && aiCombines[0]!.type === "combineBrave" && aiCombines[0]!.hostInstanceId === hostCost5.instanceId, "1: AIは2体目合体をコスト5へだけ挙げる")

    assert(
        handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostCost5.instanceId }) === null,
        "1: 2体目（右）合体成功",
    )
    assert(hostCost5.braveRefs?.[0]?.slot === "right", "1: 2体目は right")
    assert(braveCombineCandidates(s, "p1", IMAJIN, { braveInstanceId: brave.instanceId }).length === 0, "1: 両枠埋まれば候補なし")
}

console.log("=== 2. 空いた枠を満たすホストがいなければ候補もAI手も無い ===")
{
    const s = game("imajin-second-2")
    const hostLeft = put(s, HOST_COST4)
    put(s, HOST_COST4)
    const brave = put(s, IMAJIN)
    assert(
        handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostLeft.instanceId }) === null,
        "2: 1体目合体成功",
    )
    assert(braveCombineCandidates(s, "p1", IMAJIN, { braveInstanceId: brave.instanceId }).length === 0, "2: 候補なし")
    const aiCombines = enumerateLegalMoves(s, "p1").filter(
        (m) => m.action.type === "combineBrave" && m.action.braveInstanceId === brave.instanceId,
    )
    assert(aiCombines.length === 0, "2: AI手も無い")
}
