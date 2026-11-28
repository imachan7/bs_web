// smoke パート1115（SD23 黄 015・016：処理順の表 SD23_PLAN_yellow.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { ANGEL, ARMOR_Y, LOWU, M015, M016, NOISE, OPP_U, VAN, foe, foeName, foeUlt, foeUltName, nm, verifyParts, verifySD23 } from "./sd23yellow"

console.log("=== 前提: カードの機械確認 ===")
verifySD23()
verifyParts()

// ---- 015 エンジェルストライク（フラッシュ。コスト5） ----
const N15 = "エンジェルストライク"
const strike = (foes: Record<string, unknown>, hand: string[] = [M015]) => ({
    phase: "attack" as const,
    me: { hand, spirits: [{ card: VAN, label: "攻撃役" }] },
    opp: foes,
})
const startAtk = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
    t.act("opp", { type: "pass" })
}
const cast15 = (t: ScenarioCtx, target: string): void => t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(target) })
const L15 = ["自分.攻撃役.疲労: false → true", `自分.手札: ${N15} → なし`, `自分.トラッシュ: なし → ${N15}`]
console.log("=== 015-1 動く：相手のアルティメット（BP4000）を選んで BP0 になり破壊される ===")
scenario({
    name: "sd23-015-ult",
    start: strike({ ultimates: [{ card: foeUlt(4000), label: "標的" }] }),
    steps(t) {
        startAtk(t)
        cast15(t, "標的")
    },
    expect: [...L15, "相手.標的.場所: アルティメット → なし", `相手.トラッシュ: なし → ${foeUltName(4000)}`],
    ignore: NOISE,
})
console.log("=== 015-1 動く：相手のスピリット（BP5000）を選んで BP0 になり破壊される ===")
scenario({
    name: "sd23-015-spirit",
    start: strike({ spirits: [{ card: foe(5000), label: "標的" }] }),
    steps(t) {
        startAtk(t)
        cast15(t, "標的")
    },
    expect: [...L15, "相手.標的.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(5000)}`],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：BP8000 を選ぶと BP3000 で破壊されない ===")
scenario({
    name: "sd23-015-bp8000",
    start: strike({ spirits: [{ card: foe(8000), label: "標的" }] }),
    steps(t) {
        startAtk(t)
        cast15(t, "標的")
    },
    expect: [...L15, "相手.標的.BP: 8000 → 3000"],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：フラッシュの別のマジックで先に BP0 にしてから使っても破壊しない ===")
scenario({
    name: "sd23-015-already-zero-by-other",
    start: strike({ spirits: [{ card: foe(3000), label: "標的" }] }, [ANGEL, M015]),
    steps(t) {
        startAtk(t)
        cast15(t, "標的")
        if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
        cast15(t, "標的")
    },
    expect: ["自分.攻撃役.疲労: false → true", `自分.手札: ${nm(ANGEL, M015)} → なし`, `自分.トラッシュ: なし → ${nm(ANGEL, M015)}`, "相手.標的.BP: 3000 → 0"],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：すでに BP0 のものに -5000 しても破壊しない（新しく BP0 になっていない） ===")
scenario({
    name: "sd23-015-already-zero",
    start: strike({ spirits: [{ card: foe(0), label: "標的" }] }),
    steps(t) {
        startAtk(t)
        cast15(t, "標的")
    },
    expect: L15,
    ignore: NOISE,
})
console.log("=== 015-1 動かない：相手のスピリット/アルティメットがいなければ使用できない ===")
scenario({
    name: "sd23-015-no-target",
    start: strike({}),
    steps(t) {
        startAtk(t)
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["自分.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：【装甲：黄】のスピリットしかいなければ選べず使用できない ===")
scenario({
    name: "sd23-015-armor",
    start: strike({ spirits: [{ card: ARMOR_Y, label: "装甲持ち" }] }),
    steps(t) {
        startAtk(t)
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("装甲持ち") })
    },
    expect: ["自分.攻撃役.疲労: false → true"],
    ignore: NOISE,
})

// ---- 016 リバーサルフォース（フラッシュ。コスト7。自分のターンでは使えない） ----
const N16 = "リバーサルフォース"
const L16 = [`自分.手札: ${N16} → なし`, `自分.トラッシュ: なし → ${N16}`]
const oppTurn16 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, me: { hand: [M016], ...me }, opp })
const cast16 = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
}
console.log("=== 016-1 動く：相手のターンに使い、自分と相手の疲労状態のスピリットが回復し、回復状態のスピリットが疲労する ===")
scenario({
    name: "sd23-016-flip",
    start: oppTurn16(
        { spirits: [{ card: VAN, label: "自疲", rested: true }, { card: VAN, label: "自元" }] },
        { spirits: [{ card: foe(1000), label: "攻撃役" }, { card: foe(1000), label: "傍観" }, { card: foe(1000), label: "相手疲", rested: true }] },
    ),
    steps: cast16,
    // 攻撃役はアタックで疲労し、このマジックで回復する（最初の状態に戻る）
    expect: [...L16, "自分.自疲.疲労: true → false", "自分.自元.疲労: false → true", "相手.傍観.疲労: false → true", "相手.相手疲.疲労: true → false"],
    ignore: NOISE,
})
console.log("=== 016-1 動かない：アルティメットは回復・疲労のどちらも変わらない ===")
scenario({
    name: "sd23-016-ult",
    start: oppTurn16({ ultimates: [{ card: LOWU, label: "自U" }, { card: LOWU, label: "自U疲", rested: true }] }, { spirits: [{ card: foe(1000), label: "攻撃役" }], ultimates: [{ card: OPP_U, label: "相手U" }] }),
    steps: cast16,
    expect: L16,
    ignore: NOISE,
})
console.log("=== 016-1 動かない：【装甲：黄】のスピリットは変わらない ===")
scenario({
    name: "sd23-016-armor",
    start: oppTurn16({}, { spirits: [{ card: foe(1000), label: "攻撃役" }, { card: ARMOR_Y, label: "装甲持ち" }, { card: ARMOR_Y, label: "装甲疲", rested: true }] }),
    steps: cast16,
    expect: L16,
    ignore: NOISE,
})
console.log("=== 016-1 動かない：スピリットが1体もいなくても使用できて何も起きない（相手のアルティメットのアタック中） ===")
scenario({
    name: "sd23-016-no-spirits",
    start: oppTurn16({}, { ultimates: [{ card: OPP_U, label: "攻撃役" }] }),
    steps: cast16,
    expect: [...L16, "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 016-2 動かない：自分のターンのアタックステップ（バトル中）では使用できない ===")
scenario({
    name: "sd23-016-own-attack",
    start: { phase: "attack", me: { hand: [M016], spirits: [{ card: VAN, label: "攻撃役" }] }, opp: { spirits: [{ card: foe(1000), label: "敵" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["自分.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 016-2 動かない：自分のターンのメインステップでは使用できない ===")
scenario({
    name: "sd23-016-own-main",
    start: { me: { hand: [M016], spirits: [{ card: VAN, label: "自元" }] }, opp: {} },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "main" })
    },
    expect: [],
    ignore: NOISE,
})
console.log("すべてのチェックに合格しました 🎉（part1115）")
