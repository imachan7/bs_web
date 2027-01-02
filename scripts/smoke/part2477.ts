// smoke パート2477（AI：ブレイヴを「残す」ために、場のスピリットを消滅させない。2027-01-02 ユーザー報告）
// コア1個の合体スピリットに煌臨 → 合体条件を満たさなくなったブレイヴを残すか聞かれる →
// 煌臨したスピリットの最後のコアをブレイヴに置いて消滅させていた
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides } from "./helpers"
import type { GameState } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const HOST = "BS01-018" // ドラグノ王（コスト5）
const KOURIN = "BS40-045" // カミチュー（コスト2・《煌臨：コスト2以上》）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（合体条件：コスト3以上・維持コア1）
const VAN = "BS01-002"

function build(seed: string, spareCores: number, reserve = 1): { s: GameState; hostId: string; spareId: string | undefined } {
    const s = createGame(seed, { p1: "A", p2: "B" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = pid === "p1" ? reserve : 0
        p.hand = pid === "p1" ? [KOURIN] : []
        p.deck = Array.from({ length: 30 }, () => VAN)
        p.trashCards = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
        p.burst = null
        p.burstSet = false
        p.soulCore = pid === "p1" ? { zone: "reserve" } : null
    }
    const host = createInstance(HOST, 1, 1)
    s.players.p1.field.spirits = [host]
    const spare = spareCores > 0 ? createInstance(VAN, 1, spareCores) : undefined
    if (spare) s.players.p1.field.spirits.push(spare)
    attachBrave(s, "p1", host, createInstance(BRAVE, 1, 0))
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットでアタック")
    for (let i = 0; i < 5 && s.priorityPlayer !== "p1"; i++) act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `煌臨できる: ${err ?? ""}`)
    for (let i = 0; i < 5 && s.pendingChoice && !s.pendingChoice.braveKeep; i++) act(s, s.pendingChoice.pid, { type: "resolveChoice" })
    assert(s.pendingChoice?.braveKeep !== undefined, `${getCard(BRAVE).name}を残すか聞かれる`)
    return { s, hostId: host.instanceId, spareId: spare?.instanceId }
}
const keepMoves = (s: GameState) => enumerateLegalMoves(s, "p1").filter((m) => m.action.type === "resolveChoice" && m.action.option === "残す")

console.log("=== 1. ほかに置けるコアが無い：AI は「残す」を選ばず、煌臨したスピリットは場に残る ===")
for (const spareCores of [0, 1]) {
    const { s, hostId } = build(`p2477-none-${spareCores}`, spareCores)
    assert(keepMoves(s).length === 0, `「残す」が候補に無い（ほかのスピリットのコア${spareCores}個）`)
    const moves = enumerateLegalMoves(s, "p1")
    assert(moves.length > 0, "断る手はある（固まらない）")
    assert(act(s, "p1", moves[0]!.action) === null, "断れる")
    const inst = s.players.p1.field.spirits.find((x) => x.instanceId === hostId)
    assert(inst?.cardId === KOURIN && inst.cores === 1, "煌臨したスピリットはコア1個のまま場に残る")
}

console.log("=== 2. ほかのスピリットに余りのコアがある：そこから払って残す ===")
{
    const { s, hostId, spareId } = build("p2477-spare", 2)
    const moves = keepMoves(s)
    assert(moves.length === 1, "「残す」が候補にある")
    assert(act(s, "p1", moves[0]!.action) === null, "残せる")
    const f = s.players.p1.field.spirits
    assert(f.some((x) => x.cardId === BRAVE && x.cores === 1), "ブレイヴがコア1個で残る")
    assert(f.find((x) => x.instanceId === hostId)?.cores === 1, "煌臨したスピリットのコアは減らない")
    assert(f.find((x) => x.instanceId === spareId)?.cores === 1, "余りのあるスピリットから1個払う")
}

console.log("=== 3. リザーブで払える：これまでどおり残せる ===")
{
    const { s, hostId } = build("p2477-reserve", 0, 2)
    const moves = keepMoves(s)
    assert(moves.length === 1, "「残す」が候補にある")
    assert(act(s, "p1", moves[0]!.action) === null, "残せる")
    assert(s.players.p1.reserve === 0 && s.players.p1.field.spirits.some((x) => x.instanceId === hostId), "リザーブから払い、煌臨したスピリットも残る")
}

console.log("=== 4. 人の操作は変えない：自分で選べば、最後のコアを使って残せる ===")
{
    const { s, hostId } = build("p2477-human", 0)
    assert(act(s, "p1", { type: "resolveChoice", option: "残す" }) === null, "「残す」を送れば通る")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === hostId), "煌臨したスピリットは消滅する")
}
