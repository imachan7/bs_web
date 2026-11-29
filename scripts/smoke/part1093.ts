// smoke パート1093（SD19 赤 014〜016 マジック：処理順の表 SD19_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { ans, pickOption, SELF_DESTROY, skip, yes } from "./sd24blue"
import { AIBAAN, DOUBLE, LOWU, M014, M015, M016, MEGA, NOISE, OPP_U, R3, R4, TORN, VAN, WGUN, nm, pickLast, tryAns, verify, verifySD19 } from "./sd19red"

console.log("=== 前提: カードの機械確認 ===")
{
    verifySD19()
    verify(DOUBLE, "雷帝エール・クレル", "spirit", 6, "red")
    verify(SELF_DESTROY, "ライフチェイン", "magic", 5, "green")
    verify(WGUN, "バーサーカー・ガン", "spirit", 1, "white")
}

// ---- 014 ----
const BURST = { turn: "opp" as const, phase: "attack" as const, interactive: true }
const oppAttackTakeLife = (t: ScenarioCtx, attacker = "攻撃役"): void => {
    t.act("opp", { type: "attack", instanceId: t.id(attacker) })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
const id = (t: ScenarioCtx, label: string) => () => ({ type: "resolveChoice" as const, instanceId: t.id(label) })
const BURST_LINES = ["自分.バースト: ブレイジングバースト → なし", `自分.トラッシュ: なし → ${nm(M014)}`]

console.log("=== 014-1 動く：ライフ減少後、BP5000以下の相手のスピリット1体を破壊する（続けてコストを払うかは断る） ===")
scenario({
    name: "sd19-014-1-destroy",
    start: { ...BURST, me: { burst: M014, spirits: [{ card: VAN }] }, opp: { spirits: [{ card: TORN, cores: 3, label: "攻撃役" }, { card: MEGA, label: "標的" }] } },
    steps(t) {
        oppAttackTakeLife(t)
        ans(t, yes)
        tryAns(t, id(t, "標的"))
        ans(t, skip) // 払うかは断る
    },
    expect: ["自分.ライフ: 5 → 4", ...BURST_LINES, "相手.攻撃役.疲労: false → true", "相手.標的.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(MEGA)}`],
    ignore: NOISE,
})

console.log("=== 014-1 動かない：BP6000の相手のスピリットしかいなければ破壊は不発（発動はできる） ===")
scenario({
    name: "sd19-014-1-bp6000",
    start: { ...BURST, me: { burst: M014, spirits: [{ card: VAN }] }, opp: { spirits: [{ card: TORN, cores: 3, label: "攻撃役" }, { card: R4, cores: 3 }] } },
    steps(t) {
        oppAttackTakeLife(t)
        ans(t, yes)
        ans(t, skip)
    },
    expect: ["自分.ライフ: 5 → 4", ...BURST_LINES, "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 014-1 動かない：相手のアルティメット（BP2000）しかいなければ破壊は不発 ===")
scenario({
    name: "sd19-014-1-opp-ult",
    start: { ...BURST, me: { burst: M014, spirits: [{ card: VAN }] }, opp: { spirits: [{ card: TORN, cores: 3, label: "攻撃役" }], ultimates: [{ card: LOWU }] } },
    steps(t) {
        oppAttackTakeLife(t)
        ans(t, yes)
        ans(t, skip)
    },
    expect: ["自分.ライフ: 5 → 4", ...BURST_LINES, "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 014-1 動かない：ライフが減っていなければ（ブロックしたので）発動しない ===")
scenario({
    name: "sd19-014-1-no-life-loss",
    start: { ...BURST, me: { burst: M014, spirits: [{ card: VAN }] }, opp: { spirits: [{ card: TORN, cores: 3, label: "攻撃役" }, { card: MEGA }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("ロクケラトプス") })
        t.closeFlash()
    },
    expect: ["相手.攻撃役.疲労: false → true", "自分.ロクケラトプス.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(VAN)}`],
    ignore: NOISE,
})

console.log("=== 014-2・014-3 動く：破壊の後でコストを払い、赤のスピリット1体を破壊して、このターンの2回目のアタック（シンボル2つ）ではライフが1しか減らない ===")
scenario({
    name: "sd19-014-3-limit",
    start: { ...BURST, me: { burst: M014, spirits: [{ card: VAN }] }, opp: { spirits: [{ card: TORN, cores: 3, label: "攻撃役" }, { card: DOUBLE, cores: 3, label: "二体目" }] } },
    steps(t) {
        oppAttackTakeLife(t)
        ans(t, yes)
        ans(t, yes) // コストを払う
        tryAns(t, id(t, "ロクケラトプス")) // 破壊する赤のスピリット
        oppAttackTakeLife(t, "二体目")
    },
    expect: ["自分.ライフ: 5 → 3", ...BURST_LINES.slice(0, 1), `自分.トラッシュ: なし → ${nm(M014, VAN)}`, "自分.ロクケラトプス.場所: フィールド → なし", "相手.攻撃役.疲労: false → true", "相手.二体目.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 014-2 動かない：コストを払えなければ発揮されない（2回目のアタックでは通常どおり2減る） ===")
scenario({
    name: "sd19-014-2-cannot-pay",
    start: { ...BURST, me: { burst: M014, reserve: 0, spirits: [{ card: VAN, cores: 1 }] }, opp: { spirits: [{ card: TORN, cores: 3, label: "攻撃役" }, { card: DOUBLE, cores: 3, label: "二体目" }] } },
    steps(t) {
        oppAttackTakeLife(t)
        ans(t, yes)
        ans(t, yes) // 払えない
        oppAttackTakeLife(t, "二体目")
    },
    expect: ["自分.ライフ: 5 → 2", ...BURST_LINES, "相手.攻撃役.疲労: false → true", "相手.二体目.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 014-3 動く：手札から使うフラッシュで、赤のスピリット1体を破壊し、相手のスピリット（シンボル2つ）のアタックでライフが1しか減らない ===")
scenario({
    name: "sd19-014-3-flash",
    start: { ...BURST, me: { hand: [M014], spirits: [{ card: VAN }] }, opp: { spirits: [{ card: DOUBLE, cores: 3, label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        tryAns(t, yes, id(t, "ロクケラトプス"))
        tryAns(t, yes, id(t, "ロクケラトプス"))
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: ["自分.ライフ: 5 → 4", "自分.手札: ブレイジングバースト → なし", `自分.トラッシュ: なし → ${nm(M014, VAN)}`, "自分.ロクケラトプス.場所: フィールド → なし", "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 014-3 動く：使ってからこのターンの合計で1まで。2回目のアタックではライフが減らない（ブリザードウォールと同じ。2026-11-29 ユーザー確認） ===")
scenario({
    name: "sd19-014-3-total",
    start: { ...BURST, me: { hand: [M014], spirits: [{ card: VAN }] }, opp: { spirits: [{ card: DOUBLE, cores: 3, label: "攻撃役" }, { card: DOUBLE, cores: 3, label: "二番手" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        tryAns(t, yes, id(t, "ロクケラトプス"))
        tryAns(t, yes, id(t, "ロクケラトプス"))
        t.closeFlash()
        t.act("me", { type: "takeLife" })
        t.act("opp", { type: "attack", instanceId: t.id("二番手") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: ["自分.ライフ: 5 → 4", "自分.手札: ブレイジングバースト → なし", `自分.トラッシュ: なし → ${nm(M014, VAN)}`, "自分.ロクケラトプス.場所: フィールド → なし", "相手.攻撃役.疲労: false → true", "相手.二番手.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 014-3 動かない：赤のスピリットがいなければ（白のスピリットだけでは）発揮できない ===")
scenario({
    name: "sd19-014-3-no-red",
    start: { ...BURST, me: { hand: [M014], spirits: [{ card: WGUN }] }, opp: { spirits: [{ card: DOUBLE, cores: 3, label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})

// ---- 015 ----
const MAIN015 = (opp: Record<string, unknown>, trash: string[] = []) => ({ interactive: true, me: { hand: [M015], trash }, opp })
const cast = (t: ScenarioCtx): void => t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
const back = (t: ScenarioCtx): void => tryAns(t, { type: "resolveChoice", cardIndex: 0 })
const HAND015 = (to: string) => `自分.手札: ${nm(M015)} → ${to}`

console.log("=== 015-1 動く：BP3000＋BP2000の2体を選んで同時に破壊し、トラッシュのスピリットカード1枚を手札に戻す（マジックは戻さない） ===")
scenario({
    name: "sd19-015-two",
    start: MAIN015({ spirits: [{ card: R3, label: "A" }, { card: AIBAAN, label: "B" }] }, [VAN, SELF_DESTROY]),
    steps(t) {
        cast(t)
        ans(t, id(t, "A"))
        ans(t, id(t, "B"))
        ans(t, skip) // 選び終える
        back(t)
    },
    expect: [HAND015(nm(VAN)), `自分.トラッシュ: ${nm(VAN, SELF_DESTROY)} → ${nm(M015, SELF_DESTROY)}`, "相手.A.場所: フィールド → なし", "相手.B.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(R3, AIBAAN)}`],
    ignore: NOISE,
})

console.log("=== 015-1 動く：2体破壊しても戻すのは1枚（トラッシュにスピリットカードが2枚あっても） ===")
scenario({
    name: "sd19-015-only-one-back",
    start: MAIN015({ spirits: [{ card: R3, label: "A" }, { card: AIBAAN, label: "B" }] }, [VAN, VAN]),
    steps(t) {
        cast(t)
        ans(t, id(t, "A"))
        ans(t, id(t, "B"))
        ans(t, skip)
        back(t)
    },
    expect: [HAND015(nm(VAN)), `自分.トラッシュ: ${nm(VAN, VAN)} → ${nm(M015, VAN)}`, "相手.A.場所: フィールド → なし", "相手.B.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(R3, AIBAAN)}`],
    ignore: NOISE,
})

console.log("=== 015-1 動かない：合計が5000を超える組み合わせ（3000＋3000）は選べない。1体だけ破壊する ===")
scenario({
    name: "sd19-015-over-budget",
    start: MAIN015({ spirits: [{ card: R3, label: "A" }, { card: R3, label: "B" }] }, [VAN]),
    steps(t) {
        cast(t)
        ans(t, id(t, "A"))
        tryAns(t, { type: "resolveChoice", instanceId: t.id("B") }) // 選べない（拒否される）
        ans(t, skip)
        back(t)
    },
    expect: [HAND015(nm(VAN)), `自分.トラッシュ: ${nm(VAN)} → ${nm(M015)}`, "相手.A.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(R3)}`],
    ignore: NOISE,
})

console.log("=== 015-1 動く：BP6000の相手のスピリットしかいなくても使用でき、0体を選んで終える（何も戻さない） ===")
scenario({
    name: "sd19-015-zero",
    start: MAIN015({ spirits: [{ card: R4, cores: 3 }] }, [VAN]),
    steps(t) {
        cast(t)
        ans(t, skip)
    },
    expect: [`自分.手札: ${nm(M015)} → なし`, `自分.トラッシュ: ${nm(VAN)} → ${nm(M015, VAN)}`],
    ignore: NOISE,
})

console.log("=== 015-1 動かない：トラッシュにスピリットカードが無ければ戻せない（破壊は起きる） ===")
scenario({
    name: "sd19-015-no-trash-spirit",
    start: MAIN015({ spirits: [{ card: R3, label: "A" }] }, [SELF_DESTROY]),
    steps(t) {
        cast(t)
        ans(t, id(t, "A"))
        ans(t, skip)
        back(t)
    },
    expect: [`自分.手札: ${nm(M015)} → なし`, `自分.トラッシュ: ${nm(SELF_DESTROY)} → ${nm(M015, SELF_DESTROY)}`, "相手.A.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(R3)}`],
    ignore: NOISE,
})

console.log("=== 015-1 動かない：相手のアルティメット（BP2000）は選べない（破壊されず、何も戻さない） ===")
scenario({
    name: "sd19-015-opp-ult",
    start: MAIN015({ ultimates: [{ card: LOWU }] }, [VAN]),
    steps(t) {
        cast(t)
        ans(t, skip)
    },
    expect: [`自分.手札: ${nm(M015)} → なし`, `自分.トラッシュ: ${nm(VAN)} → ${nm(M015, VAN)}`],
    ignore: NOISE,
})

// ---- 016 ----
const MAIN016 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ interactive: true, me: { hand: [M016], ...me }, opp })
const HAND016 = `自分.手札: ${nm(M016)} → なし`

console.log("=== 016-1 動く（前者）：BP8000以下の相手のスピリット1体を破壊する ===")
scenario({
    name: "sd19-016-single",
    start: MAIN016({}, { spirits: [{ card: R4, cores: 5, label: "標的" }, { card: TORN, cores: 3, label: "BP9000" }] }),
    steps(t) {
        cast(t)
        pickOption(t, 0) // 前者
        tryAns(t, id(t, "標的"))
    },
    expect: [HAND016, `自分.トラッシュ: なし → ${nm(M016)}`, "相手.標的.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(R4)}`],
    ignore: NOISE,
})

console.log("=== 016-1 動く（後者）：BP4000以下のスピリットすべてを破壊する（自分のスピリットも。アルティメットは壊れない） ===")
scenario({
    name: "sd19-016-all",
    start: MAIN016({ spirits: [{ card: VAN, label: "自分の1000" }], ultimates: [{ card: OPP_U, label: "自分のU" }] }, { spirits: [{ card: R4, cores: 2, label: "相手の4000" }, { card: MEGA, label: "相手の5000" }], ultimates: [{ card: LOWU, label: "相手のU" }] }),
    steps(t) {
        cast(t)
        pickLast(t) // 後者
    },
    expect: [HAND016, `自分.トラッシュ: なし → ${nm(M016, VAN)}`, "自分.自分の1000.場所: フィールド → なし", "相手.相手の4000.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(R4)}`],
    ignore: NOISE,
})

console.log("=== 016-1 動かない：BP9000の相手のスピリットしかいなければ前者は選べず、後者は何も壊れない（使用はできる） ===")
scenario({
    name: "sd19-016-bp9000",
    start: MAIN016({}, { spirits: [{ card: TORN, cores: 3 }] }),
    steps(t) {
        cast(t)
        pickLast(t)
    },
    expect: [HAND016, `自分.トラッシュ: なし → ${nm(M016)}`],
    ignore: NOISE,
})

console.log("=== 016-1 動かない：BP5000以上のスピリットしかいなければ、後者は何も壊れない（使用はできる） ===")
scenario({
    name: "sd19-016-bp5000",
    start: MAIN016({}, { spirits: [{ card: MEGA }] }),
    steps(t) {
        cast(t)
        pickLast(t)
    },
    expect: [HAND016, `自分.トラッシュ: なし → ${nm(M016)}`],
    ignore: NOISE,
})

console.log("すべてのチェックに合格しました 🎉（part1093）")
