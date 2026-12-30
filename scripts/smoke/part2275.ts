// smoke パート2275（「BP0になったとき破壊する」で破壊したスピリットのコアに、BS46-X05 Lv3 が働く。Q7536）
import { assert, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"
import { findUnmarkedBpZeroDestroy } from "../validate-cards"

const SEKHMET = "BS46-X05" // Lv3はコア5個
const RAN = "SD50-009" // アタック時：相手のスピリット1体をBP-3000し、BP0になったとき破壊
const WEAK = "BS01-001" // コア4個でもBP3000以下
assert(getCard(SEKHMET).name === "太陽神獣セクメトゥーム" && getCard(RAN).name === "［スターライト学園制服］紫吹 蘭" && getCard(WEAK).name === "ゴラドン", "カードの確認")

function reserveGain(sekhmetCores: number): number {
    const s = createGame(`bp-zero-${sekhmetCores}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.phase = "attack"
    const ran = createInstance(RAN, 0, 1)
    const target = createInstance(WEAK, 0, 4)
    s.players.p1.field.spirits.push(createInstance(SEKHMET, 0, sekhmetCores), ran)
    s.players.p2.field.spirits.push(target)
    const before = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "attack", instanceId: ran.instanceId }) === null, "アタックできる")
    assert(!s.players.p2.field.spirits.includes(target), "BP0になって破壊された")
    return s.players.p2.reserve - before
}
console.log("=== 1. BP0になって破壊されたスピリットのコア3個はボイドへ ===")
assert(reserveGain(5) === 1, "Lv3：4個のうち3個はボイド、1個だけリザーブ")
assert(reserveGain(1) === 4, "Lv1：4個ともリザーブ")

console.log("=== 2. 印の付け忘れを validate:cards が見つける ===")
{
    const card = structuredClone(getCard(RAN))
    assert(findUnmarkedBpZeroDestroy([card]).length === 0, "印があれば出ない")
    const bare = JSON.parse(JSON.stringify(card).replaceAll(',"bpZeroDestroy":true', "")) as typeof card
    assert(findUnmarkedBpZeroDestroy([bare]).length === 2, "印を消すと2件出る")
}

console.log("すべてのチェックに合格しました 🎉（part2275）")
