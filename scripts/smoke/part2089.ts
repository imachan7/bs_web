// smoke パート2089（画面へ渡す情報：残す確認の発生源のカード／効果の疲労の出来事）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"

const KEEPER = "SD27-003" // エリダヌス・ドラゴン（コスト3以下の自分のスピリットを残せる）
const VANILLA = "BS01-002"
const JOKER = "CB04-074" // ジョーカーエクストリーム（2体疲労→疲労状態の2体を手札へ）
const KAMEN = "CB04-002"

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, 1, 1)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 残す確認は、残す効果を持つカードを示す ===")
{
    assert(getCard(KEEPER).name === "エリダヌス・ドラゴン" && getCard(VANILLA).cost <= 3, "カードの確認")
    const s = game("keep")
    put(s, "p1", KEEPER)
    const target = put(s, "p1", VANILLA)
    const foe = put(s, "p2", VANILLA)
    resolveAction(s, "p2", foe, { type: "destroy", count: 1 }, target.instanceId)
    const pc = viewFor(s, { kind: "player", pid: "p1" }).pendingChoice
    assert(pc?.sourceCardId === KEEPER, `効果文を出すカードは残す側（${pc?.sourceCardId}）`)
    assert(pc?.effectDefId === "SD27-003-e1", `効果の節も残す効果（${pc?.effectDefId}）`)
    assert(pc?.prompt === `エリダヌス・ドラゴン：${getCard(VANILLA).name}を、破壊される代わりに復活させますか？`, `文に両方の名前が出る（${pc?.prompt}）`)
}

console.log("=== 2. 疲労させてから戻す効果は、疲労の出来事が戻す出来事より先に届く ===")
{
    const s = game("exhaust")
    put(s, "p1", KAMEN)
    const foes = [put(s, "p2", VANILLA), put(s, "p2", VANILLA)]
    s.players.p1.hand = [JOKER]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "使用できる")
    for (const f of foes) {
        const rest = s.events.find((e) => e.type === "exhaust" && e.instanceId === f.instanceId)
        const back = s.events.find((e) => e.type === "returnToHand" && e.instanceId === f.instanceId)
        assert(rest !== undefined && back !== undefined && rest.seq < back.seq, "疲労→手札へ戻る の順")
    }
}

console.log("すべてのチェックに合格しました 🎉（part2089）")
