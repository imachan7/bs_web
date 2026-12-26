// smoke パート1994（BS35-067：指定したスピリットに、BP+とシンボルの追加の両方が付く。timedEffect の symbolAdd は target:"lastTargets" を読まず、対象を選び直していた）
import { assert, createGame, createInstance, effectiveBp, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { instAllCosts } from "../../shared/rules"

const SOUL = "BS34-X01" // 戦国龍皇バーニング・ソウルドラゴン（武竜・コスト9）
const OROCHI = "BS35-067"
const BIG = "BS43-X01" // 創龍神グラン・ジークフリード（自分の、BPが一番高い別のスピリット。武竜ではない）

for (const interactive of [false, true]) {
    const s = createGame(`p1994-${interactive}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = interactive
    const host = createInstance(SOUL, s.turn, 3)
    const brave = createInstance(OROCHI, s.turn, 0)
    host.braveRefs = [{ instanceId: brave.instanceId, slot: "right" }]
    s.players.p1.field.combinedBraves.push(brave)
    s.players.p1.field.spirits.push(host)
    const big = createInstance(BIG, s.turn, 5)
    s.players.p1.field.spirits.push(big)
    refreshLevelAsOverrides(s)
    assert(!getCard(BIG).family.includes("武竜"), "もう1体は武竜ではない")
    assert(instAllCosts(host).some((c) => c >= 10), "合体してコスト10以上")
    const before = { bp: effectiveBp(s, "p1", host), own: instanceSymbolCount(host), other: instanceSymbolCount(big) }
    const e1 = getCard(OROCHI).effects.find((e) => e.id === "BS35-067-e1")
    if (e1?.kind !== "triggered") throw new Error("BS35-067-e1 が無い")
    resolveAction(s, "p1", host, e1.action)
    assert(s.pendingChoice === null, `シンボルを追加する対象を選び直さない（${s.pendingChoice?.prompt ?? "選択待ちなし"}）`)
    assert(effectiveBp(s, "p1", host) === before.bp + 5000, "指定したスピリットがBP+5000")
    assert(instanceSymbolCount(host) === before.own + 1, "同じスピリットに赤のシンボルが1つ付く")
    assert(instanceSymbolCount(big) === before.other, "指定していないスピリットには付かない")
}

console.log("すべてのチェックに合格しました 🎉（part1994）")
