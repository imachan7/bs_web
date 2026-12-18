// smoke パート1551（#1498：takeLifeCores。ライフに[ソウルコア]があるときの取り出し。Q988・Q990・Q991）
import { assert, createGame, createInstance, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { takeLifeCores } from "../../server/src/logic/lifeCores"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

function game(seed: string, life: number, soulInLife: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.players.p1.life = life
    s.players.p1.soulCore = soulInLife ? { zone: "life" } : { zone: "reserve" }
    return s
}

console.log("=== 1. void 行き：[ソウルコア]は外さない（Q991） ===")
{
    const s = game("void3", 5, true)
    const r = takeLifeCores(s, "p1", 3, "void")
    assert(r.taken === 3 && r.soulTaken === false, "void行き3個は通常のコア3個だけ取る")
    assert(s.players.p1.life === 2, "ライフは5→2")
    assert(s.players.p1.soulCore?.zone === "life", "[ソウルコア]はライフのまま")
}
{
    const s = game("voidSoulOnly", 1, true)
    const r = takeLifeCores(s, "p1", 1, "void")
    assert(r.taken === 0 && r.soulTaken === false, "ライフが[ソウルコア]1個だけならvoid行きは0個")
    assert(s.players.p1.life === 1, "ライフは減らない")
    assert(s.players.p1.soulCore?.zone === "life", "[ソウルコア]はライフのまま")
}

console.log("=== 2. reserve 行き：通常のコアが足りるときは既定で残し、soulFromLife で外す（Q990） ===")
{
    const s = game("reserveKeep", 5, true)
    const r = takeLifeCores(s, "p1", 2, "reserve")
    assert(r.taken === 2 && r.soulTaken === false, "既定は通常のコア2個だけ取る")
    assert(s.players.p1.life === 3, "ライフは5→3")
    assert(s.players.p1.soulCore?.zone === "life", "[ソウルコア]はライフのまま")
}
{
    const s = game("reserveSoul", 5, true)
    const r = takeLifeCores(s, "p1", 2, "reserve", { soulFromLife: true })
    assert(r.taken === 2 && r.soulTaken === true, "soulFromLife指定で[ソウルコア]も外れる")
    assert(s.players.p1.life === 3, "ライフは5→3")
    assert(s.players.p1.soulCore?.zone === "reserve", "[ソウルコア]の所在はreserve")
}

console.log("=== 3. 通常のコアが足りなければ[ソウルコア]も外れる ===")
{
    const s = game("reserveShort", 2, true)
    const r = takeLifeCores(s, "p1", 3, "reserve")
    assert(r.taken === 2 && r.soulTaken === true, "ライフ2で3個要求は2個とも取り[ソウルコア]も外れる")
    assert(s.players.p1.life === 0, "ライフは2→0")
    assert(s.players.p1.soulCore?.zone === "reserve", "[ソウルコア]の所在はreserve")
}
{
    const s = game("trashShort", 2, true)
    const r = takeLifeCores(s, "p1", 2, "trash")
    assert(r.taken === 2 && r.soulTaken === true, "trash行きでも通常のコアが足りなければ[ソウルコア]も外れる")
    assert(s.players.p1.soulCore?.zone === "trash", "[ソウルコア]の所在はtrash")
}

console.log("=== 4. [ソウルコア]がライフに無い通常の取り出し ===")
{
    const s = game("noSoul", 5, false)
    const r = takeLifeCores(s, "p1", 3, "void")
    assert(r.taken === 3 && r.soulTaken === false, "void行き3個をそのまま取る")
    assert(s.players.p1.life === 2, "ライフは5→2")
    assert(s.players.p1.soulCore?.zone === "reserve", "[ソウルコア]の所在は変わらない")
}
{
    const s = game("overLife", 2, false)
    const r = takeLifeCores(s, "p1", 5, "reserve")
    assert(r.taken === 2 && r.soulTaken === false, "nがライフを超えたらライフの分だけ取る")
    assert(s.players.p1.life === 0, "ライフは2→0")
}

console.log("=== 5. instance 行き：所在と soulCoreOn の写し ===")
{
    const s = game("instance", 2, true)
    const inst = createInstance(VANILLA, s.turn, 1)
    s.players.p1.field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    const r = takeLifeCores(s, "p1", 2, "instance", { toInstanceId: inst.instanceId })
    assert(r.taken === 2 && r.soulTaken === true, "通常のコアが足りなければ[ソウルコア]も外れる")
    const soul = s.players.p1.soulCore
    assert(soul?.zone === "instance" && soul.instanceId === inst.instanceId, "[ソウルコア]の所在はその個体")
    assert(inst.soulCoreOn === true, "soulCoreOn の写しが立つ")
    assert(inst.soulCorePlacedSeq !== undefined, "置かれた時点が刻まれる")
}

console.log("すべてのチェックに合格しました 🎉（part1551）")
