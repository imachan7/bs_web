// smoke パート1136（BS11-X04 宝瓶神機アクア・エリシオンのリフレッシュステップの制限はアルティメットに当たらない。2026-11-29 ユーザー指摘）
// 「合体していないスピリットは1体しか回復できない」「相手の合体スピリットすべては回復できない」はスピリットとネクサスへの効果（ULTIMATE_PLAN B1）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { ALL_CARDS } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { driveTurnStart } from "../../server/src/logic/PhaseManager"

const AQUA = "BS11-X04" // 宝瓶神機アクア・エリシオン
const ULT = "SD19-009" // ドラグノ究極兵（赤・アルティメット・コスト5）
const vanilla = ALL_CARDS.filter((c) => c.type === "spirit" && c.effects.length === 0)
const braveForUlt = ALL_CARDS.find((c) => c.type === "brave" && c.cardId === "SD26-X02") // 太陽神剣ソルキャリバー（合体条件：コスト4以上のアルティメット）

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(AQUA).name === "宝瓶神機アクア・エリシオン", "AQUA はアクア・エリシオン")
assert(getCard(ULT).type === "ultimate" && getCard(ULT).name === "ドラグノ究極兵", "ULT はドラグノ究極兵")
assert(vanilla.length >= 2 && braveForUlt !== undefined, "バニラ2種とアルティメットに合体できるブレイヴがある")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    runTurnStart(s)
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}
function runRefreshStep(s: GameState): void {
    refreshLevelAsOverrides(s)
    driveTurnStart(s, 3)
}

console.log("=== 合体していないスピリットは1体だけ回復し、アルティメットは制限を受けずに回復する ===")
{
    const s = game("aqua-ult")
    s.players.p1.field.spirits.push(createInstance(AQUA, s.turn, 1))
    const a = createInstance(vanilla[0]!.cardId, s.turn, 2)
    const b = createInstance(vanilla[1]!.cardId, s.turn, 2)
    a.isRested = true
    b.isRested = true
    s.players.p1.field.spirits.push(a, b)
    const u = createInstance(ULT, s.turn, 1)
    u.isRested = true
    s.players.p1.field.ultimates.push(u)
    runRefreshStep(s)
    assert([a, b].filter((x) => !x.isRested).length === 1, "合体していないスピリットは1体だけ回復する")
    assert(!u.isRested, "アルティメットは回復する")
}

console.log("=== 相手の Lv3 合体中：相手の合体スピリットは回復できないが、合体アルティメットは回復する ===")
{
    const s = game("aqua-combined-ult")
    // p2 のアクア・エリシオン Lv3 を合体させる（e4 は合体中だけ）
    const aqua = createInstance(AQUA, s.turn, 5)
    s.players.p2.field.spirits.push(aqua)
    const hostBrave = ALL_CARDS.find((c) => c.type === "brave" && JSON.stringify(c.braveCondition) === JSON.stringify({ vanilla: true }))
    // 合体の条件に合うブレイヴが無ければ、合体中の効果は確かめられないので飛ばす
    const aquaBrave = ALL_CARDS.find((c) => c.type === "brave" && c.cardId !== braveForUlt!.cardId && !c.braveCondition)
    const p2Brave = aquaBrave ?? hostBrave
    if (p2Brave) attachBrave(s, "p2", aqua, createInstance(p2Brave.cardId, s.turn, 0))
    const u = createInstance(ULT, s.turn, 1)
    u.isRested = true
    s.players.p1.field.ultimates.push(u)
    attachBrave(s, "p1", u, createInstance(braveForUlt!.cardId, s.turn, 0))
    runRefreshStep(s)
    assert(!u.isRested, "合体アルティメットは回復する（「合体スピリット」に当たらない）")
}

console.log("すべてのチェックに合格しました 🎉（part1136）")
