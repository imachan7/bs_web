// smoke パート1134（効果の通知：Uトリガーのヒットで予約した「バトル終了時」の効果にも、発生源のカードと見出しが付く）
import { assert, createGame, createInstance, fireTrigger, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"

const ULT = "SD28-X01"
const VANILLA = "BS01-002"

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(ULT).name === "アルティメット・ウシワカ" && getCard(ULT).type === "ultimate", "SD28-X01はアルティメット・ウシワカ")

console.log("=== バトル終了時の通知に発生源と見出しが入る ===")
{
    const s = createGame("notice1", { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    const u = createInstance(ULT, s.turn, 5)
    s.players.p1.field.ultimates.push(u)
    refreshLevelAsOverrides(s)
    fireTrigger(s, "p1", u, "onBattleStart")
    const before = s.events.length
    fireTrigger(s, "p1", u, "onBattleEnd")
    const ev = s.events.slice(before).filter((e) => e.type === "effect")
    assert(ev.length >= 1, "バトル終了時に effect イベントが出る")
    const e = ev[0]
    assert(e?.type === "effect" && e.cardId === ULT && e.instanceId === u.instanceId, "発生源はこのアルティメット")
    assert(e?.type === "effect" && e.trigger === "バトル終了時" && (e.heading ?? "").includes("このアルティメットのバトル時"), `見出し「${e?.type === "effect" ? e.heading : ""}」と誘発「${e?.type === "effect" ? e.trigger : ""}」`)
}
console.log("すべてのチェックに合格しました 🎉（part1134）")
