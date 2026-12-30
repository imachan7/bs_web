// smoke パート2273（コスト0の召喚・配置で、場の[ソウルコア]を置くコアに使う）
import { act, assert, assertSoulCoreConsistent, createGame, createInstance, enableSoulCore, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import { fieldSoulCostLeftDenial, moveSoulCore, soulCoreInTrash, soulCoreOnInstance } from "../../server/src/logic/soulCore"
import { fieldSoulToPlacedWhenFree } from "../../server/src/logic/payCost"
import type { GameState } from "./helpers"

const ROCK = "BS01-002" // ロクケラトプス（赤・コスト1・赤軽減1・Lv3はコア3）
const NOT_RED = "BS01-107" // 赤シンボルの無いネクサス
const FIELD = "BS01-098" // 燃えさかる戦場（赤・ネクサス・赤シンボル1）

assert(getCard(ROCK).cost === 1 && getCard(ROCK).reduction.length === 1, "ロクケラトプスは赤シンボル1つでコスト0")
assert(getCard(FIELD).type === "nexus" && getCard(FIELD).symbol.join() === "red", "燃えさかる戦場は赤シンボル1つ")
assert(getCard(NOT_RED).type === "nexus" && !getCard(NOT_RED).symbol.includes("red"), "赤シンボルの無いネクサス")

// 燃えさかる戦場にコア2個（1個は[ソウルコア]）。リザーブは通常コア1個
function game(seed: string, withSymbol: boolean): { s: GameState; nexusId: string; total: () => number } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    enableSoulCore(s)
    const p = s.players.p1
    const nexus = createInstance(withSymbol ? FIELD : NOT_RED, s.turn, 1)
    p.field.nexuses.push(nexus)
    p.reserve = 2
    moveSoulCore(p, { zone: "instance", instanceId: nexus.instanceId })
    p.hand = [ROCK]
    refreshLevelAsOverrides(s)
    return { s, nexusId: nexus.instanceId, total: () => p.reserve + p.trashCores + [...p.field.spirits, ...p.field.nexuses].reduce((n, x) => n + x.cores, 0) }
}

console.log("=== 1. コスト0：コストに使う指定でも、[ソウルコア]は召喚したスピリットに載る ===")
{
    const { s, nexusId, total } = game("free", true)
    const before = total()
    assert(act(s, "p1", { type: "summon", handIndex: 0, level: 3, paySources: [{ instanceId: nexusId, count: 2, includeSoulCore: true }] }) === null, "ネクサスのコア2個とリザーブ1個でLv3召喚")
    const sp = s.players.p1.field.spirits[0]!
    assert(sp.cores === 3 && soulCoreOnInstance(s.players.p1, sp.instanceId), "コア3個のうち1個が[ソウルコア]")
    assert(!soulCoreInTrash(s.players.p1) && s.players.p1.trashCores === 0, "トラッシュには置かれない")
    assert(total() === before, "コアの総数は変わらない")
    assert(assertSoulCoreConsistent(s) === null, "[ソウルコア]の所在と数が合う")
}

console.log("=== 2. コスト1：従来どおり[ソウルコア]はコストとしてトラッシュに置かれる ===")
{
    const { s, nexusId, total } = game("paid", false)
    const before = total()
    assert(act(s, "p1", { type: "summon", handIndex: 0, level: 2, paySources: [{ instanceId: nexusId, count: 2, includeSoulCore: true }] }) === null, "ネクサスのコア2個とリザーブ1個でLv2召喚")
    assert(soulCoreInTrash(s.players.p1) && s.players.p1.trashCores === 1, "[ソウルコア]がトラッシュに置かれる")
    assert(total() === before && assertSoulCoreConsistent(s) === null, "総数と所在が合う")
}

console.log("=== 3. 読み替えはコスト0のときだけ ===")
{
    const src = [{ instanceId: "a", count: 2, includeSoulCore: true as const }, { instanceId: "b", count: 1 }]
    assert(JSON.stringify(fieldSoulToPlacedWhenFree(src, 0)) === JSON.stringify([{ instanceId: "a", count: 2, soulCoreToMaintain: true }, { instanceId: "b", count: 1 }]), "コスト0は置くコアに読み替える")
    assert(fieldSoulToPlacedWhenFree(src, 1) === src, "コスト1以上はそのまま")
    assert(fieldSoulCostLeftDenial(src, 2, 0) !== null, "コストを別の手段で払い切ったら、[ソウルコア]をコストには使えない")
    assert(fieldSoulCostLeftDenial(src, 2, 1) === null && fieldSoulCostLeftDenial(src, 0, 0) === null, "払うコストが残っているとき・初めからコスト0のときは断らない")
}

console.log("すべてのチェックに合格しました 🎉（part2273）")
