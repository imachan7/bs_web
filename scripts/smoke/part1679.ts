// smoke パート1679（#1670：自己対戦の不変条件違反を、種・行動記録・盤面つきで残す）
import { assert, assertSoulCoreConsistent, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import { createGame as engineCreateGame } from "../../server/src/logic/GameState"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import {
    SMOKE_SEED_ENV,
    formatSoulCoreViolation,
    installSeededRandom,
    makeSeededRandom,
    parseSmokeSeed,
} from "./selfPlayTrace"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLAはロクケラトプス")
}

console.log("=== 1. 種の読み取りと再現性 ===")
{
    assert(parseSmokeSeed(undefined) === null, "未指定は null（その場で決める）")
    assert(parseSmokeSeed("424242") === 424242, "整数の種を読む")
    let threw = false
    try {
        parseSmokeSeed("abc")
    } catch {
        threw = true
    }
    assert(threw, "整数でない種は黙って別の対戦にせず例外にする")

    const a = makeSeededRandom(424242)
    const b = makeSeededRandom(424242)
    const seqA = [a(), a(), a()]
    const seqB = [b(), b(), b()]
    assert(seqA.every((v, i) => v === seqB[i]), "同じ種は同じ乱数列になる")
    assert(makeSeededRandom(424243)() !== seqA[0], "違う種は違う列になる")

    const savedEnv = process.env[SMOKE_SEED_ENV]
    process.env[SMOKE_SEED_ENV] = "12345"
    const seeded = installSeededRandom()
    const first = Math.random()
    seeded.restore()
    if (savedEnv === undefined) delete process.env[SMOKE_SEED_ENV]
    else process.env[SMOKE_SEED_ENV] = savedEnv
    assert(seeded.seed === 12345 && seeded.fromEnv, "環境変数の種を使う")
    assert(first === makeSeededRandom(12345)(), "差し替えた Math.random が種の列になる")
}

console.log("=== 2. わざと不変条件を破る盤面で記録が出る ===")
{
    const s = engineCreateGame("trace-violation", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" }, "p1", { soulCore: true })
    runTurnStart(s)
    const carrier = createInstance(VANILLA, s.turn, 1)
    s.players.p2.field.spirits.push(carrier)
    refreshLevelAsOverrides(s)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: carrier.instanceId })
    assert(assertSoulCoreConsistent(s) === null, "壊す前は不変条件を満たす")

    carrier.cores = 0
    const problem = assertSoulCoreConsistent(s)
    assert(problem !== null && problem.includes(carrier.instanceId), "コア0で不変条件違反になる")

    const moves = Array.from({ length: 35 }, (_, i) => `白vs黄 ${i + 1}手目 p1: 行動${i + 1}`)
    const record = formatSoulCoreViolation(s, problem!, 424242, moves)
    assert(record.includes("乱数の種: 424242"), "記録に種が出る")
    assert(record.includes(`${SMOKE_SEED_ENV}=424242`), "記録に再現の渡し方が出る")
    assert(record.includes("行動35") && record.includes("行動6"), "最後の30手が出る")
    assert(!record.includes("行動5\n") && !record.endsWith("行動5"), "30手より前は出ない")
    assert(record.includes(`${VANILLA} ${carrier.instanceId} コア0`), "違反個体の盤面（カード・コア数）が出る")
    assert(record.includes(`"instanceId":"${carrier.instanceId}"`), "[ソウルコア]の置き場が出る")
    assert(record.includes("p1:") && record.includes("p2:"), "両者の盤面が出る")
}

console.log("すべてのチェックに合格しました 🎉（part1679）")
