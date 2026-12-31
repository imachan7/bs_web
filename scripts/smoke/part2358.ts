// smoke パート2358（AI が、創界神ネクサスに合体できるブレイヴを手札・裏向きの手元に持つとき、手を数える途中で例外になり降参していた）
import { assert, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { loadAllCards } from "../../data/loadCards"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { pumpAiSync } from "../../server/src/ai/runner"
import { braveCombineCandidates } from "../../shared/summon"
import { isSagaBrave } from "../../shared/rules/sagaBrave"

const DAN = "BS48-SP01" // 馬神 弾（創界神ネクサス・赤）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(DAN).name === "馬神 弾" && getCard(DAN).nexusKind === "grandwalker", "BS48-SP01 は創界神ネクサスの馬神 弾")
const SAGA = loadAllCards().filter((c) => isSagaBrave(c.cardId)).map((c) => c.cardId)
const GRANDWALKERS = loadAllCards().filter((c) => c.nexusKind === "grandwalker").map((c) => c.cardId)
assert(SAGA.length >= 21, `創界神ネクサスに合体できるブレイヴ（${SAGA.length}枚）`)

function game(seed: string, gw: string): { s: GameState; gwId: string } {
    const s = createGame(seed, { p1: "CPU", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.pendingChoice = null
    s.players.p1.reserve = 20
    s.players.p1.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    const inst = createInstance(gw, 1, 4)
    s.players.p1.field.grandwalkers.push(inst)
    return { s, gwId: inst.instanceId }
}

console.log("=== 1. 合体できるブレイヴ全部で、手札・裏向きの手元から創界神ネクサスに合体させる手が出る ===")
for (const brave of SAGA) {
    const gw = [DAN, ...GRANDWALKERS].find((id) => {
        const { s, gwId } = game("probe", id)
        return braveCombineCandidates(s, "p1", brave).includes(gwId)
    })
    assert(gw !== undefined, `${brave}：合体できる創界神ネクサスがある`)
    if (gw === undefined) continue
    for (const zone of ["hand", "tegamotoFaceDown"] as const) {
        const { s, gwId } = game(`${zone}-${brave}`, gw)
        s.players.p1[zone].push(brave)
        const moves = enumerateLegalMoves(s, "p1")
        const move = moves.find((m) => m.action.type === "summon" && m.action.braveTargetInstanceId === gwId)
        if (zone === "tegamotoFaceDown") continue // 裏向きの手元から召喚できるかはカードによるので、例外にならないことだけを見る
        assert(move !== undefined && move.reason.includes(getCard(gw).name), `${brave}：${getCard(gw).name}に合体させる手が出る`)
        if (move) assert(handleAction(s, "p1", move.action) === null, `${brave}：その手をサーバーが受け付ける`)
    }
}

console.log("=== 2. 馬神 弾が場にいて、合体できるブレイヴが手札にある CPU が、降参せずに番を進める ===")
{
    const brave = SAGA.find((id) => braveCombineCandidates(game("p", DAN).s, "p1", id).length > 0)
    assert(brave !== undefined, `馬神 弾に合体できるブレイヴがある（${brave}）`)
    const { s } = game("dan", DAN)
    s.players.p1.hand.push(brave!)
    const acted = pumpAiSync(s, "p1", 40)
    assert(acted > 0 && s.winner === null, `CPU が手を進め、対戦が終わっていない（${acted}手）`)
}

console.log("すべてのチェックに合格しました 🎉（part2358）")
