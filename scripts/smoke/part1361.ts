// smoke パート1361：疲労済みのとき「このスピリットを疲労させる。そうしたとき〜」の起動を AI の合法手に載せない。
// フラッシュでは使うたびに相手へ手番が渡り、相手がパスするたびに同じ起動を繰り返して進行が止まった（2026-12-13 今関さん報告）
import { assert, createGame, createInstance, refreshLevelAsOverrides } from "./helpers"
import type { GameState } from "./helpers"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const SHARK = "BS30-037" // 異海獣アビスシャーク
const VAN = "BS01-002"

function base(rested: boolean, main = false): GameState {
    const s = createGame("p1361", { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.turn = 3
    s.turnPlayer = main ? "p1" : "p2"
    s.priorityPlayer = "p1"
    s.phase = (main ? "main" : "attack") as GameState["phase"]
    s.interactiveTargets = true
    s.isFlashTiming = !main
    if (!main) s.battle = { attackerPid: "p2", attackerInstanceId: "dummy", phase: "flash" } as unknown as GameState["battle"]
    const p1 = s.players.p1
    p1.reserve = 5
    p1.hand = []
    p1.field.nexuses = []
    p1.field.combinedBraves = []
    p1.soulCore = null
    const shark = createInstance(SHARK, s.turn - 1, 1)
    shark.isRested = rested
    p1.field.spirits = [shark]
    s.players.p2.field.spirits = [createInstance(VAN, s.turn - 1, 1)]
    refreshLevelAsOverrides(s)
    return s
}

const sharkMoves = (s: GameState) => enumerateLegalMoves(s, "p1").filter((m) => m.action.type === "activateAbility" && m.action.effectId === "BS30-037-e1")

console.log("=== アビスシャーク：回復状態なら AI の合法手に載る ===")
assert(sharkMoves(base(false)).length === 1, "回復状態ではフラッシュ効果が合法手にある")

console.log("=== アビスシャーク：疲労済みなら AI の合法手に載らない ===")
assert(sharkMoves(base(true)).length === 0, "疲労済みではフラッシュ効果が合法手に無い")

console.log("=== アビスシャーク：自分のメインステップでも、回復状態なら載り、疲労済みなら載らない ===")
assert(sharkMoves(base(false, true)).length === 1, "メインステップの回復状態ではフラッシュ効果が合法手にある")
assert(sharkMoves(base(true, true)).length === 0, "メインステップの疲労済みではフラッシュ効果が合法手に無い")

console.log("すべてのチェックに合格しました 🎉（part1361）")
