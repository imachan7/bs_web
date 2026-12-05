// smoke パート1241（BS27 u12：召喚されたときに山札から三龍神を召喚する（同名がいる札は召喚できない）・破壊することで引く・2体にコアを置く）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const LANCER = "BS27-006"
const SAGITT = "SD25-X02" // アルティメット・サジット・アポロドラゴン（三龍神。条件：赤スピリット1体以上）
const CHIRON = "BS27-005"
const RURI = "BS27-021"
const RED = "BS01-002"
assert(getCard(LANCER).name === "リューマン・レイランサー" && getCard(SAGITT).family.includes("三龍神") && getCard(CHIRON).name === "賢龍ケイローン" && getCard(RURI).name === "六分儀剣のルリ・オーサ" && getCard(RED).colors.includes("red"), "カードの確認")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.field.spirits.push(createInstance(RED, s.turn, 1))
    refreshLevelAsOverrides(s)
    return s
}
const actionOf = (id: string, n: number): EffectAction => (getCard(id).effects[n] as { action: EffectAction }).action

for (const dup of [false, true]) {
    console.log(`=== 006：${dup ? "同じカード名のアルティメットがいれば召喚できず、5枚とも破棄" : "三龍神のアルティメットを召喚し、残り4枚を破棄"} ===`)
    const s = game(`u12-006-${dup}`)
    s.players.p1.deck = [RED, SAGITT, RED, RED, RED, RED]
    s.players.p1.reserve = 5
    if (dup) s.players.p1.field.ultimates.push(createInstance(SAGITT, s.turn, 1))
    refreshLevelAsOverrides(s)
    const trash = s.players.p1.trashCards.length
    resolveAction(s, "p1", s.players.p1.field.spirits[0]!, actionOf(LANCER, 0))
    assert(s.players.p1.field.ultimates.length === 1, `アルティメットの数 ${s.players.p1.field.ultimates.length}`)
    assert(s.players.p1.trashCards.length - trash === (dup ? 5 : 4), `破棄の枚数 ${s.players.p1.trashCards.length - trash}`)
}

for (const has of [true, false]) {
    console.log(`=== 005：BP5000以下の相手スピリットが${has ? "いれば破壊して1枚引く" : "いなければ引かない"} ===`)
    const s = game(`u12-005-${has}`)
    if (has) s.players.p2.field.spirits.push(createInstance(RED, s.turn, 1))
    const hand = s.players.p1.hand.length
    resolveAction(s, "p1", s.players.p1.field.spirits[0]!, actionOf(CHIRON, 0))
    assert(s.players.p2.field.spirits.length === 0 && s.players.p1.hand.length - hand === (has ? 1 : 0), "破壊とドロー")
}

console.log("=== 021：赤のスピリット2体に1個ずつ。1体しかいなければ1個 ===")
for (const n of [2, 1]) {
    const s = game(`u12-021-${n}`)
    if (n === 2) s.players.p1.field.spirits.push(createInstance(RED, s.turn, 1))
    resolveAction(s, "p1", s.players.p1.field.spirits[0]!, actionOf(RURI, 0))
    assert(s.players.p1.field.spirits.every((x) => x.cores === 2), "1個ずつ置く")
}

console.log("すべてのチェックに合格しました 🎉（part1241）")
