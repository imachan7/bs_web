// smoke パート2019（条件を満たさない召喚時効果は、発揮していない）
// Q424「『～のとき』と条件が書かれた効果は、条件が満たされていないときは発揮自体しません」・Q449（召喚コストに[ソウルコア]）。
// 発揮していないので、相手の【相手の『召喚時』発揮後】のバーストは発動できない
import { assert, createGame, fireSummonTrigger, getCard, placeBurst, refreshLevelAsOverrides, createInstance, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002"
const BURST = "BS16-074" // 爆覇炎神剣【バースト：相手の『このスピリット/ブレイヴの召喚時』発揮後】

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 10
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 20 }, () => VANILLA)
        s.players[pid].field.spirits = []
    }
    placeBurst(s, "p2", BURST)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 3)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const asksBurst = (s: GameState): boolean => s.pendingChoice?.pid === "p2" && JSON.stringify(s.pendingChoice).includes("バースト")

assert(getCard(BURST).name === "爆覇炎神剣" && getCard("BSC31-010").type === "spirit" && getCard("BS31-081").type === "brave", "カードの確認")

console.log("=== 「効果で召喚されたとき」（BSC31-010） ===")
for (const byEffect of [false, true]) {
    const s = game(`cond-effect-${byEffect}`)
    put(s, "p2", VANILLA)
    const me = put(s, "p1", "BSC31-010")
    if (byEffect) me.summonedByEffectActor = "p1"
    fireSummonTrigger(s, "p1", me)
    assert(asksBurst(s) === byEffect, `効果で召喚=${byEffect}：相手のバーストは${byEffect ? "発動できる" : "発動できない（Q424）"} (${s.pendingChoice?.pid} ${s.pendingChoice?.kind})`)
}

console.log("=== 「召喚コストに[ソウルコア]を使用していたら」（BS31-081） ===")
for (const soul of [false, true]) {
    const s = game(`cond-soul-${soul}`)
    const me = put(s, "p1", "BS31-081")
    fireSummonTrigger(s, "p1", me, false, undefined, false, soul)
    assert(asksBurst(s) === soul, `ソウルコア=${soul}：相手のバーストは${soul ? "発動できる" : "発動できない（Q449）"} (${s.pendingChoice?.pid} ${s.pendingChoice?.kind})`)
}

console.log("=== 条件の無い召喚時効果は、対象がいなくても発揮している（Q421） ===")
{
    const s = game("cond-none")
    const summoner = "BS01-011"
    const me = put(s, "p1", summoner)
    fireSummonTrigger(s, "p1", me)
    assert(asksBurst(s), `${getCard(summoner).name}：対象がいなくてもバーストは発動できる (${s.pendingChoice?.pid})`)
}

console.log("すべてのチェックに合格しました 🎉（part2019）")
