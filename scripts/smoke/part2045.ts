// smoke パート2045（BS45-X02-4「相手のスピリット/アルティメット/創界神ネクサスのコア1個」の対象の範囲）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction } from "./helpers"

const s = createGame("p2045", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
s.interactiveTargets = true
const field = s.players.p2.field
const spirit = createInstance("BS01-002", 1, 3)
const ultimate = createInstance("BS29-041", 1, 3)
const nexus = createInstance("BS44-079", 1, 3)
const walker = createInstance("BS44-X07", 1, 3)
field.spirits.push(spirit)
field.ultimates.push(ultimate)
field.nexuses.push(nexus)
field.grandwalkers.push(walker)
refreshLevelAsOverrides(s)
const effect = getCard("BS45-X02").effects.find((e) => e.id === "BS45-X02-e4")
if (effect?.kind !== "fieldEvent" || effect.action === undefined) throw new Error("BS45-X02-e4 が fieldEvent でない")
resolveAction(s, "p1", null, effect.action, undefined, ["purple"], "spirit")
const candidates = s.pendingChoice?.candidates ?? []
assert([spirit, ultimate, walker].every((i) => candidates.includes(i.instanceId)), "スピリット・アルティメット・創界神ネクサスから1つ選ぶ")
assert(!candidates.includes(nexus.instanceId), "ふつうのネクサスは選べない")

console.log("すべてのチェックに合格しました 🎉（part2045）")
