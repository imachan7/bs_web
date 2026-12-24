// smoke パート1531（#1431：召喚時に置くコアへリザーブの[ソウルコア]を選んでも通常コアを追加できる。
// 《真界放》の waiver 配置（[ソウルコア]1個固定）だけは従来どおり増やせない）
import { assert, createGame, enableSoulCore, getCard, runTurnStart, viewFor } from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardDb } from "../../public/src/renderer"
import { reservePayableNow } from "../../public/src/ui/payStages"
import { payingStageFilled, payingStageNeeds, type PayingState } from "../../public/src/ui/paying"

const TARGET = "BS01-006" // メラット（赤スピリット・コスト2・Lv1維持コア1）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "メラット" && getCard(TARGET).type === "spirit", "TARGETはメラット")
    setCardDb([...CARD_DB.values()])
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    enableSoulCore(s)
    s.players.p1.reserve = 5 // 通常4＋[ソウルコア]1
    s.players.p1.hand = [TARGET]
    s.players.p1.deck = Array.from({ length: 40 }, () => TARGET)
    s.players.p2.deck = Array.from({ length: 40 }, () => TARGET)
    return s
}

// ②置くコア段で、リザーブの[ソウルコア]を「置く」に選んだ状態
function paying(): PayingState {
    return {
        handIndex: 0,
        assigned: {},
        discardHandIndices: [],
        millPay: 0,
        shinsokuAssistInstanceIds: [],
        step: "place",
        levelChoosable: true,
        costAssigned: {},
        costReserve: 0,
        placeReserve: 0,
        placeSoulCore: true,
    }
}

console.log("=== 1. [ソウルコア]を先に選んでも通常コアを追加できる ===")
{
    const s = game("soul-first")
    const v = viewFor(s, { kind: "player", pid: "p1" })
    const pay = paying()
    assert(payingStageFilled(pay, "place") === 1 && payingStageNeeds(v, pay).place === 1, "最小の維持コアは[ソウルコア]で満たしている")
    assert(reservePayableNow(v, pay), "それでもリザーブの通常コアをさらに取れる")
}

console.log("=== 2. 通常コアを積んでから[ソウルコア]を選んだ形でも同じ ===")
{
    const s = game("normal-first")
    const v = viewFor(s, { kind: "player", pid: "p1" })
    const pay = { ...paying(), placeReserve: 1, cores: 2 }
    assert(payingStageFilled(pay, "place") === 2 && payingStageNeeds(v, pay).place === 2, "置く2個（通常1＋[ソウルコア]1）で満たしている")
    assert(reservePayableNow(v, pay), "さらに通常コアを取れる")
}

console.log("=== 3. 《真界放》の waiver 配置は1コア固定のまま ===")
{
    const s = game("waiver")
    // 対象カードの Lv2 に《真界放》マーカー（soulCoreRequired）を付けた写しで画面側だけ差し替える
    const cards = [...CARD_DB.values()].map((c) =>
        c.cardId === TARGET
            ? { ...c, levels: c.levels.map((l, i) => (i === c.levels.length - 1 ? { ...l, soulCoreRequired: true as const } : l)) }
            : c,
    )
    setCardDb(cards)
    try {
        const v = viewFor(s, { kind: "player", pid: "p1" })
        const pay = paying()
        assert(payingStageNeeds(v, pay).place === 1, "waiver 配置の置く数は1で固定")
        assert(!reservePayableNow(v, pay), "通常コアは追加できない")
    } finally {
        setCardDb([...CARD_DB.values()])
    }
}

console.log("すべてのチェックに合格しました 🎉（part1531）")
