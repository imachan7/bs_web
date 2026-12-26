// smoke パート2022（BS36-072 フレイムバリケード：《封印時》「このバトルの間、〜1体はBP比べでは破壊されない」）
// 期間 battle の noBpCompareDestroy を自分の1体に置く形が、無言で不発になっていた（#2125 の全件確認で見つけた）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BARRICADE = "BS36-072"
const WEAK = "BSC29-001" // 丁未機グロリアス・ラクーン（BP3000）
const WALL = "BS31-046" // モロクリザード（効果なし・BP11000）

function game(sealed: boolean, use: boolean): { s: GameState; mine: ReturnType<typeof createInstance> } {
    const s = createGame(`2022-${sealed}-${use}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as PlayerId[]) s.players[pid].field.spirits = []
    s.players.p1.soulCore = { zone: sealed ? "life" : "reserve" }
    const mine = createInstance(WEAK, 1, 1)
    const wall = createInstance(WALL, 1, 1)
    s.players.p1.field.spirits.push(mine)
    s.players.p2.field.spirits.push(wall)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: mine.instanceId }) === null, "アタック")
    if (use) {
        const entry = getCard(BARRICADE).effects.find((e) => e.kind === "magic")
        if (entry?.kind !== "magic") throw new Error("BS36-072 のマジックの効果が無い")
        resolveAction(s, "p1", null, entry.action, undefined, ["red"], "magic", undefined, undefined, BARRICADE)
    }
    const pass = (): void => assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "パス")
    while (s.isFlashTiming && s.battle?.blockerInstanceId === null) pass()
    assert(handleAction(s, "p2", { type: "block", instanceId: wall.instanceId }) === null, "ブロック")
    for (let i = 0; i < 6 && s.battle; i++) pass()
    assert(!s.battle, "バトルが終わった")
    return { s, mine }
}

assert(getCard(BARRICADE).name === "フレイムバリケード" && getCard(WEAK).family.some((f) => f === "神皇" || f === "十冠"), "カードの確認")
for (const [sealed, use, stays] of [[true, true, true], [false, true, false], [true, false, false]] as const) {
    const { s, mine } = game(sealed, use)
    assert(s.players.p1.field.spirits.includes(mine) === stays, `封印=${sealed}・使用=${use}：BPで負けて${stays ? "も残る" : "破壊される"}`)
}
console.log("すべてのチェックに合格しました 🎉（part2022）")
