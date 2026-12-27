// smoke パート2113（封印中にライフで受け、[ソウルコア]を含めるか選んだあとも、効果でなくアタックによるライフ減少として進む。2026-12-27 ユーザー報告）
import { assert, createGame, createInstance, getCard, handleAction } from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA はロクケラトプス")

for (const pick of ["残す", "含める"]) {
    console.log(`=== [ソウルコア]を${pick} ===`)
    const s = createGame(`life-soul-${pick}`, { p1: "アキラ", p2: "ユウキ" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.turn = 3
    s.turnPlayer = "p1"
    s.interactiveTargets = true
    const atk = createInstance(VANILLA, 1, 1)
    s.players.p1.field.spirits.push(atk)
    s.players.p2.life = 5
    s.players.p2.soulCore = { zone: "life" }
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックする")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.pendingChoice?.kind === "option", "[ソウルコア]を含めるか聞く")
    const from = s.events.length === 0 ? 0 : s.events[s.events.length - 1]!.seq
    const label = s.pendingChoice!.options!.find((o) => o.includes(pick))!
    assert(handleAction(s, "p2", { type: "resolveChoice", option: label }) === null, `「${label}」を選ぶ`)
    const after = s.events.filter((e) => e.seq > from)
    assert(s.players.p2.life === 4 && after.some((e) => e.type === "lifeDamage"), "ライフが1減る")
    assert(!after.some((e) => e.type === "effect"), "効果の通知は出ない")
    assert((s.players.p2.soulCore?.zone === "life") === (pick === "残す"), `[ソウルコア]は${pick === "残す" ? "ライフに残る" : "ライフを離れる"}`)
    assert(s.battle === null || s.battle === undefined, "バトルが終わる")
    assert(s.currentEffectSource === undefined, "「効果を解決中」の印が残らない")
}

console.log("すべてのチェックに合格しました 🎉（part2113）")
