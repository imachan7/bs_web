// smoke パート1846（BS36-067-e2：【封印時】相手の効果で破壊された神皇/十冠を、手札1枚の破棄で疲労状態で残す。一斉発火のテストはカードの並びで当たり外れがあるので、場面を固定する）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction } from "./helpers"

const NEXUS = "BS36-067" // No.16 リッチマウンテン（Lv2＝コア1）
const SHINNOU = "PX16-01" // 古の神皇 豹のブライガン（系統：神皇）
const VANILLA = "BS01-002" // ロクケラトプス（神皇でない）

assert(getCard(SHINNOU).family.includes("神皇") && !getCard(VANILLA).family.includes("神皇"), "カードの前提")

for (const [label, target, sealed, hand, stays] of [
    ["封印時・神皇", SHINNOU, true, 1, true],
    ["封印時でない", SHINNOU, false, 1, false],
    ["手札が無い", SHINNOU, true, 0, false],
    ["神皇でない", VANILLA, true, 1, false],
] as const) {
    const s = createGame("p1846", { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
    s.turn = 3
    s.turnPlayer = "p2"
    s.phase = "main"
    const p1 = s.players.p1
    p1.field.nexuses.push(createInstance(NEXUS, 1, 1))
    const inst = createInstance(target, 1, 1)
    p1.field.spirits.push(inst)
    p1.hand = Array.from({ length: hand }, () => VANILLA)
    if (sealed) p1.soulCore = { zone: "life" }
    const src = createInstance(VANILLA, 1, 1)
    s.players.p2.field.spirits.push(src)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", src, { type: "destroy", count: 1 })
    const here = p1.field.spirits.find((x) => x.instanceId === inst.instanceId)
    assert((here !== undefined) === stays, `${label}：${stays ? "残る" : "残らない"}`)
    if (stays) assert(here!.isRested && p1.hand.length === 0, `${label}：疲労状態で、手札1枚を破棄している`)
}

console.log("すべてのチェックに合格しました 🎉（part1846）")
