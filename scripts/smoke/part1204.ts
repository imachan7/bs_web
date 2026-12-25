// smoke パート1204（「〜することで、このスピリットは回復する」と【強襲】は、疲労状態で回復できるときだけ払える。Q6926・Q13095・Q13151。CONFIRMED_RULES 2026-12-25 ユーザー確認）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const FALCON = "BS07-052" // 隼の剣士ファルコニア（【強襲：1】）
const NEXUS = "BS07-065"
const LIBRARY = "BS24-094" // 封印されし魔導書図書館（お互いのスピリットは効果によって回復しない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FALCON).name === "隼の剣士ファルコニア", "FALCON")
    assert(getCard(NEXUS).type === "nexus", "NEXUS はネクサス")
    assert(getCard(LIBRARY).name === "封印されし魔導書図書館", "LIBRARY")
}

const KYOSHU: EffectAction = { type: "pay", cost: { type: "exhaust", side: "own", nexusOnly: true, count: 1 }, then: { type: "refresh", target: "self" }, limitByKeyword: "kyoshu" }

function game(seed: string, library = false): { s: GameState; falcon: ReturnType<typeof createInstance>; nexus: ReturnType<typeof createInstance> } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const falcon = createInstance(FALCON, s.turn, 1)
    s.players.p1.field.spirits.push(falcon)
    const nexus = createInstance(NEXUS, s.turn, 0)
    s.players.p1.field.nexuses.push(nexus)
    if (library) s.players.p2.field.nexuses.push(createInstance(LIBRARY, s.turn, 0))
    refreshLevelAsOverrides(s)
    return { s, falcon, nexus }
}

console.log("=== 動く：疲労状態なら【強襲】で回復し、回数を使う ===")
{
    const { s, falcon, nexus } = game("kyoshu-rested")
    falcon.isRested = true
    resolveAction(s, "p1", falcon, KYOSHU)
    assert(nexus.isRested && !falcon.isRested, "ネクサスが疲労し、スピリットが回復する")
    assert(falcon.kyoshuUsed?.count === 1, "【強襲】の回数を1使う")
}

console.log("=== 動かない：すでに回復状態なら【強襲】のネクサスを疲労させない ===")
{
    const { s, falcon, nexus } = game("kyoshu-ready")
    resolveAction(s, "p1", falcon, KYOSHU)
    assert(!nexus.isRested && falcon.kyoshuUsed === undefined, "ネクサスは疲労せず、回数も使わない")
}

console.log("=== 動かない：効果で回復できないときは払わない（回復状態でも疲労状態でも） ===")
for (const rested of [false, true]) {
    const { s, falcon, nexus } = game(`kyoshu-library-${rested}`, true)
    falcon.isRested = rested
    resolveAction(s, "p1", falcon, KYOSHU)
    assert(!nexus.isRested && falcon.isRested === rested && falcon.kyoshuUsed === undefined, `魔導書図書館があると払わない（${rested ? "疲労" : "回復"}状態）`)
}

console.log("=== 動かない：【強襲】の回数を使い切ったら疲労状態でも払わない ===")
{
    const { s, falcon, nexus } = game("kyoshu-limit")
    falcon.isRested = true
    falcon.kyoshuUsed = { turn: s.turn, count: 1 }
    resolveAction(s, "p1", falcon, KYOSHU)
    assert(!nexus.isRested, "上限に達していればネクサスは疲労しない")
}

console.log("すべてのチェックに合格しました 🎉（part1204）")
