// smoke パート2114（#2187：AI が手元のスピリット・ブレイヴを召喚できるようにする）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { scoreMove } from "../../server/src/ai/evaluate"

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3・合体条件：効果の記述を持たない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit" && getCard(VANILLA).cost === 1, "VANILLAは赤コスト1のスピリット")
    assert(getCard(BRAVE).name === "剣鎧竜バスター・ドラゴン" && getCard(BRAVE).type === "brave" && getCard(BRAVE).cost === 3, "BRAVEは赤コスト3のブレイヴ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p1.tegamoto = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 手元のスピリットの召喚が並び、実行して場に出る ===")
{
    const s = game("tegamoto-spirit")
    s.players.p1.tegamoto = [VANILLA]
    const moves = enumerateLegalMoves(s, "p1")
    const summonMoves = moves.filter((m) => m.action.type === "summon" && m.action.fromTegamoto === true && m.action.handIndex === 0)
    assert(summonMoves.length > 0, "手元のスピリット召喚が列挙される")
    assert(summonMoves.every((m) => m.added === true), "手元からの召喚手には added: true が付く")
    const chosen = summonMoves[0]!
    assert(scoreMove(viewFor(s, { kind: "player", pid: "p1" }), "p1", chosen) > 0, "evaluate.ts の scoreMove が手元召喚を評価できる")
    const err = handleAction(s, "p1", chosen.action)
    assert(err === null, `手元スピリット召喚が通る（err=${err}）`)
    assert(s.players.p1.tegamoto.length === 0, "召喚後は手元から消える")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "召喚したスピリットが場に出る")
}

console.log("=== 2. 手元のブレイヴで単体召喚と合体召喚の両方が並び、後者を実行して合体する ===")
{
    const s = game("tegamoto-brave")
    const host = put(s, "p1", VANILLA, 1)
    s.players.p1.tegamoto = [BRAVE]
    const moves = enumerateLegalMoves(s, "p1")
    const solo = moves.find(
        (m) => m.action.type === "summon" && m.action.fromTegamoto === true && m.action.handIndex === 0 && m.action.braveTargetInstanceId === undefined,
    )
    const direct = moves.find(
        (m) => m.action.type === "summon" && m.action.fromTegamoto === true && m.action.handIndex === 0 && m.action.braveTargetInstanceId === host.instanceId,
    )
    assert(solo !== undefined, "手元ブレイヴの単体召喚が列挙される")
    assert(direct !== undefined, "手元ブレイヴの合体先指定召喚が列挙される")
    assert(solo?.added === true && direct?.added === true, "手元ブレイヴの召喚手には added: true が付く")
    const err = handleAction(s, "p1", direct!.action)
    assert(err === null, `手元ブレイヴの合体召喚が通る（err=${err}）`)
    assert(s.players.p1.tegamoto.length === 0, "合体召喚後は手元から消える")
    assert((host.braveRefs ?? []).length === 1, "合体先スピリットにブレイヴが合体する")
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === BRAVE), "combinedBraves にブレイヴが置かれる")
}

console.log("=== 3. コアが足りないときは手元の召喚が並ばない ===")
{
    const s = game("tegamoto-short-cores")
    s.players.p1.reserve = 1 // ロクケラトプス（コスト1＋維持1＝2コア必要）に対して不足
    s.players.p1.tegamoto = [VANILLA]
    const moves = enumerateLegalMoves(s, "p1")
    const summonMoves = moves.filter((m) => m.action.type === "summon" && m.action.fromTegamoto === true)
    assert(summonMoves.length === 0, "コア不足のときは手元の召喚が並ばない")
}

console.log("すべてのチェックに合格しました 🎉（part2114）")
