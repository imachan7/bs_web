// smoke パート1138（BS24-060 究極龍王リヴァイア：Lv4・Lv5『アタック時』トラッシュの赤スピリットカード1枚を手札に戻すことで、相手の合体スピリット1体を破壊する）
// 「ことで」は使う時点で達成できるかで見る（Q19745）。「合体スピリット」はアルティメットに当たらない（ULTIMATE_PLAN B1）
import { assert, fireTrigger, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const LEVI = "BS24-060" // 究極龍王リヴァイア（赤・アルティメット・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED = "BS01-001" // 赤のスピリット
const BLUE = "BS01-050" // ビートビートル（緑）
const HOST_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（合体条件：バニラ）
const BRAVE = "SD26-X02" // 太陽神剣ソルキャリバー（アルティメットに合体）

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(LEVI).name === "究極龍王リヴァイア" && getCard(LEVI).type === "ultimate" && getCard(LEVI).cost === 7, "LEVI はリヴァイア")
assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA")
assert(getCard(RED).type === "spirit" && getCard(RED).colors.includes("red"), "RED は赤のスピリット")
assert(getCard(BLUE).type === "spirit" && !getCard(BLUE).colors.includes("red"), "BLUE は赤でないスピリット")
assert(getCard(HOST_BRAVE).name === "剣鎧竜バスター・ドラゴン", "HOST_BRAVE")
assert(getCard(BRAVE).type === "brave", "BRAVE はブレイヴ")

function game(seed: string, leviCores: number, trash: string[], combined = true): { s: GameState; levi: string; combo: string } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.hand = []
    s.players.p1.trashCards = trash
    // Uトリガーはコスト10のカードでヒットさせない（e2 だけを見る）
    s.players.p2.deck = Array.from({ length: 20 }, () => "BS13-X01")
    s.players.p1.field.spirits.push(createInstance(RED, s.turn, 1))
    const u = createInstance(LEVI, s.turn, leviCores)
    s.players.p1.field.ultimates.push(u)
    const host = createInstance(VANILLA, s.turn, 1)
    s.players.p2.field.spirits.push(host)
    if (combined) attachBrave(s, "p2", host, createInstance(HOST_BRAVE, s.turn, 0))
    refreshLevelAsOverrides(s)
    return { s, levi: u.instanceId, combo: host.instanceId }
}
const leviInst = (s: GameState, id: string) => s.players.p1.field.ultimates.find((x) => x.instanceId === id)!
const alive = (s: GameState, id: string) => s.players.p2.field.spirits.some((x) => x.instanceId === id)

console.log("=== Lv4：トラッシュの赤スピリットを手札に戻し、相手の合体スピリットを破壊する ===")
{
    const { s, levi, combo } = game("levi-ok", 3, [RED])
    fireTrigger(s, "p1", leviInst(s, levi), "onAttack")
    assert(s.players.p1.hand.includes(RED) && !s.players.p1.trashCards.includes(RED), "赤のスピリットカードが手札に戻る")
    assert(!alive(s, combo), "相手の合体スピリットが破壊される")
}

console.log("=== トラッシュに赤のスピリットカードが無いと払えず、破壊しない ===")
{
    const { s, levi, combo } = game("levi-no-red", 3, [BLUE])
    fireTrigger(s, "p1", leviInst(s, levi), "onAttack")
    assert(s.players.p1.trashCards.includes(BLUE) && s.players.p1.hand.length === 0, "赤でないカードは戻らない")
    assert(alive(s, combo), "合体スピリットは残る")
}

console.log("=== Lv3 では発揮しない ===")
{
    const { s, levi, combo } = game("levi-lv3", 1, [RED])
    fireTrigger(s, "p1", leviInst(s, levi), "onAttack")
    assert(s.players.p1.trashCards.includes(RED), "トラッシュのカードは戻らない")
    assert(alive(s, combo), "合体スピリットは残る")
}

console.log("=== 相手の合体スピリットがいなければ、手札に戻さない（合体していないスピリット・合体アルティメットは対象外） ===")
{
    const { s, levi, combo: plain } = game("levi-no-target", 3, [RED], false)
    const u2 = createInstance("SD19-009", s.turn, 1)
    s.players.p2.field.ultimates.push(u2)
    attachBrave(s, "p2", u2, createInstance(BRAVE, s.turn, 0))
    refreshLevelAsOverrides(s)
    fireTrigger(s, "p1", leviInst(s, levi), "onAttack")
    assert(s.players.p1.trashCards.includes(RED) && !s.players.p1.hand.includes(RED), "コストを払わない")
    assert(alive(s, plain) && s.players.p2.field.ultimates.some((x) => x.instanceId === u2.instanceId), "どちらも残る")
}

console.log("すべてのチェックに合格しました 🎉（part1138）")
