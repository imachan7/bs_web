// smoke パート1178（SD27-003 エリダヌス・ドラゴン Lv2：疲労させて軽減を満たしたものとし、支払いをエリダヌス自身のコアから行う。リザーブが負にならない。2026-12-03 ユーザー指摘）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { effectiveCost } from "../../shared/cost"

const ERI = "SD27-003"
const PYX = "SD27-001"
const TAU = "BS12-X01" // 金牛龍神ドラゴニック・タウラス（光導・コスト7・軽減[赤]4）

console.log("=== 前提 ===")
{
    assert(getCard(ERI).name === "エリダヌス・ドラゴン" && getCard(PYX).name === "ピクシスリザード", "エリダヌス・ピクシス")
    assert(getCard(TAU).family.includes("光導") && getCard(TAU).cost === 7, "タウラスは光導・コスト7")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

for (const reserve of [0, 1, 3]) {
    console.log(`=== リザーブ${reserve}個・エリダヌスLv2（コア4）・ピクシスLv2 からタウラスを召喚 ===`)
    const s = game(`r${reserve}`)
    s.phase = "main"
    const eri = put(s, "p1", ERI, 4)
    put(s, "p1", PYX, 3)
    s.players.p1.reserve = reserve
    s.players.p1.hand = [TAU]
    const cost = effectiveCost(s, "p1", getCard(TAU))
    console.log(`  コスト（ピクシス・場の軽減込み）=${cost}`)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, payOffInstanceId: eri.instanceId, paySources: [{ instanceId: eri.instanceId, count: 2 }] })
    console.log(`  結果: err=${err ?? "なし"} reserve=${s.players.p1.reserve} eriCores=${s.players.p1.field.spirits.find((x) => x.instanceId === eri.instanceId)?.cores} pending=${s.pendingChoice?.kind ?? "-"} ${s.pendingChoice?.prompt ?? ""}`)
    const eriAfter = s.players.p1.field.spirits.find((x) => x.instanceId === eri.instanceId)
    assert(s.players.p1.reserve >= 0, `リザーブが負にならない（${s.players.p1.reserve}）`)
    assert(eriAfter?.cores === 2, `エリダヌスのコアから2個払われる（${eriAfter?.cores}）`)
    assert(eriAfter?.isRested === true, "エリダヌスは疲労している")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === TAU), "タウラスが召喚されている")
}
console.log("すべてのチェックに合格しました 🎉（part1178）")
