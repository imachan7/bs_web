// smoke パート1114（SD23 黄 013・014：処理順の表 SD23_PLAN_yellow.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { CARD_DB } from "../../server/src/logic/GameState"
import { getCard } from "./helpers"
import { B6, C003, C004, FLAME, LOWU, M013, M014, NOISE, OPP_U, VAN, ans, foe, nm, pick, skip, tryAns, verifyParts, verifySD23, yes } from "./sd23yellow"

console.log("=== 前提: カードの機械確認 ===")
verifySD23()
verifyParts()

const PAY: { type: "resolveChoice"; option: string } = { type: "resolveChoice", option: "支払う" }
// 「BP5000以下のスピリット2体を破壊する」マジック（偽。同時に2体破壊される場面用。フレイムサイクロンの count を2にしたもの）
const DESTROY2 = "TEST-DESTROY2"
CARD_DB.set(DESTROY2, { ...getCard(FLAME), cardId: DESTROY2, name: "二体破壊", effects: [{ id: "TEST-DESTROY2-e1", kind: "magic", timing: "flash", action: { type: "destroy", anySide: true, filter: { maxBp: 5000 }, count: 2 } }] } as never)

// ---- 013 シンフォニックバースト（バースト：相手による自分のスピリット破壊後。コスト3） ----
const N13 = "シンフォニックバースト"
const IV = "天使イヴェール"
const AE = "天使アエスタ"
const burstSet = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { burst: M013, ...me }, opp })
const atkers = { spirits: [{ card: foe(5000), label: "攻撃役" }, { card: foe(1000), label: "攻撃役B" }] }
// 相手のアタックを自分のスピリットがブロックして破壊される → バースト（発動 → 戻すカード → 支払うか → 確定）
const flow = (t: ScenarioCtx, blocker: string, pay: boolean | null = false): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "block", instanceId: t.id(blocker) })
    t.closeFlash()
    tryAns(t, yes)
    tryAns(t, { type: "resolveChoice", cardIndex: 0 })
    if (pay !== null) tryAns(t, pay ? yes : skip)
    if (pay) tryAns(t, PAY)
    t.closeFlash()
}
const T_A = "相手.攻撃役.疲労: false → true"
const BURST_USED = [`自分.バースト: ${N13} → なし`]
console.log("=== 013-1 動く：相手のスピリットとのバトルで破壊されたコスト2のスピリットが、トラッシュから手札に戻る ===")
scenario({
    name: "sd23-013-1-battle",
    start: burstSet({ spirits: [{ card: C003 }] }, atkers),
    steps: (t) => flow(t, IV),
    expect: [T_A, `自分.${IV}.場所: フィールド → なし`, `自分.手札: なし → ${IV}`, ...BURST_USED, `自分.トラッシュ: なし → ${N13}`],
    ignore: NOISE,
})
console.log("=== 013-1 動く：同時に2体破壊されても1枚だけ（自分が選ぶ）手札に戻る ===")
scenario({
    name: "sd23-013-1-two",
    start: burstSet({ spirits: [{ card: C003 }, { card: C004 }] }, { hand: [DESTROY2], spirits: [{ card: foe(1000), label: "攻撃役" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "pass" })
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.act("opp", pick(t, IV)())
        t.act("opp", pick(t, AE)())
        // 発動の確認で、どちらの破壊を発動の元にするかを選ぶ（戻せるのはその1枚：onlyEventCard）
        t.act("me", { type: "resolveChoice", option: "コスト2で発動する" })
        tryAns(t, { type: "resolveChoice", cardIndex: 0 })
        tryAns(t, skip)
        t.closeFlash()
    },
    expect: [T_A, "相手.手札: 二体破壊 → なし", "相手.トラッシュ: なし → 二体破壊", `自分.${IV}.場所: フィールド → なし`, `自分.${AE}.場所: フィールド → なし`, `自分.手札: なし → ${IV}`, ...BURST_USED, `自分.トラッシュ: なし → ${nm(M013, C004)}`],
    ignore: NOISE,
})
console.log("=== 013-1 動く：相手のアルティメットとのバトルで破壊されても発動する ===")
scenario({
    name: "sd23-013-1-vs-ult",
    start: burstSet({ spirits: [{ card: C003 }] }, { ultimates: [{ card: OPP_U, label: "攻撃役" }] }),
    steps: (t) => flow(t, IV),
    expect: [T_A, `自分.${IV}.場所: フィールド → なし`, `自分.手札: なし → ${IV}`, ...BURST_USED, `自分.トラッシュ: なし → ${N13}`],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：コスト6のスピリットは候補に出ず戻せない（バーストは発動してトラッシュへ） ===")
scenario({
    name: "sd23-013-1-cost6",
    start: burstSet({ spirits: [{ card: B6 }] }, { spirits: [{ card: foe(6000), label: "攻撃役" }] }),
    steps: (t) => flow(t, "ミスリル・ゴレム"),
    expect: [T_A, "自分.ミスリル・ゴレム.場所: フィールド → なし", ...BURST_USED, `自分.トラッシュ: なし → ${nm(B6, M013)}`],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：自分のアルティメットだけが破壊されても発動しない ===")
scenario({
    name: "sd23-013-1-own-ult",
    start: burstSet({ ultimates: [{ card: LOWU, label: "自分のU" }] }, atkers),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("自分のU") })
        t.closeFlash()
    },
    expect: [T_A, "自分.自分のU.場所: アルティメット → なし", `自分.トラッシュ: なし → ${nm(LOWU)}`],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：自分のマジックで自分のスピリットを破壊したときは発動しない ===")
scenario({
    name: "sd23-013-1-own-magic",
    start: { phase: "attack", interactive: true, me: { burst: M013, hand: [FLAME], spirits: [{ card: C003 }, { card: VAN, label: "攻撃役" }] }, opp: {} },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(IV) })
        tryAns(t, yes)
    },
    expect: ["自分.攻撃役.疲労: false → true", "自分.手札: フレイムサイクロン → なし", `自分.${IV}.場所: フィールド → なし`, `自分.トラッシュ: なし → ${nm(FLAME, C003)}`],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：もとからトラッシュにあったスピリットは選べない（破壊された1枚だけ戻る） ===")
scenario({
    name: "sd23-013-1-old-trash",
    start: burstSet({ spirits: [{ card: C003 }], trash: [C004] }, atkers),
    steps: (t) => flow(t, IV),
    expect: [T_A, `自分.${IV}.場所: フィールド → なし`, `自分.手札: なし → ${IV}`, ...BURST_USED, `自分.トラッシュ: ${nm(C004)} → ${nm(C004, M013)}`],
    ignore: NOISE,
})
console.log("=== 013-2・013-3 動く：コスト3を払って発揮し、バトル終了時にライフのコアが2個以下ならアタックステップが終わる（次のアタックができない） ===")
scenario({
    name: "sd23-013-3-ends",
    start: burstSet({ life: 2, spirits: [{ card: C003 }] }, atkers),
    steps(t) {
        // 戻せる候補が1枚なので手札に戻すカードは自動で決まる（flow の cardIndex を送らない）
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(IV) })
        t.closeFlash()
        tryAns(t, yes)
        tryAns(t, yes)
        tryAns(t, PAY)
        t.closeFlash()
        t.actRejected("opp", { type: "attack", instanceId: t.id("攻撃役B") })
    },
    // アタックステップが終わり、自分のターンのドローまで進む
    expect: [T_A, `自分.${IV}.場所: フィールド → なし`, "自分.デッキ枚数: 40 → 39", `自分.手札: なし → ${nm(VAN, C003)}`, ...BURST_USED, `自分.トラッシュ: なし → ${N13}`],
    ignore: NOISE,
})
console.log("=== 013-3 動かない：バトル終了時にライフのコアが3個以上なら終わらない（次のアタックができる） ===")
scenario({
    name: "sd23-013-3-continues",
    start: burstSet({ life: 3, spirits: [{ card: C003 }] }, atkers),
    steps(t) {
        flow(t, IV, true)
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役B") })
    },
    expect: [T_A, "相手.攻撃役B.疲労: false → true", `自分.${IV}.場所: フィールド → なし`, `自分.手札: なし → ${IV}`, ...BURST_USED, `自分.トラッシュ: なし → ${N13}`, "自分.ライフ: 3 → 3"].filter((l) => !l.endsWith("3 → 3")),
    ignore: NOISE,
})
console.log("=== 013-2 動かない：確認を断れば 013-3 は起きない（ライフ2でも次のアタックができる） ===")
scenario({
    name: "sd23-013-2-decline",
    start: burstSet({ life: 2, spirits: [{ card: C003 }] }, atkers),
    steps(t) {
        flow(t, IV, false)
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役B") })
    },
    expect: [T_A, "相手.攻撃役B.疲労: false → true", `自分.${IV}.場所: フィールド → なし`, `自分.手札: なし → ${IV}`, ...BURST_USED, `自分.トラッシュ: なし → ${N13}`],
    ignore: NOISE,
})
console.log("=== 013-2 動かない：払えなければ発揮しない（リザーブ0・場にコアが無い。バースト自体は発動できる） ===")
scenario({
    name: "sd23-013-2-cannot-pay",
    start: burstSet({ life: 2, reserve: 0, spirits: [{ card: C003 }] }, atkers),
    steps(t) {
        flow(t, IV, null)
        tryAns(t, skip)
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役B") })
    },
    expect: [T_A, "相手.攻撃役B.疲労: false → true", `自分.${IV}.場所: フィールド → なし`, `自分.手札: なし → ${IV}`, ...BURST_USED, `自分.トラッシュ: なし → ${N13}`],
    ignore: NOISE,
})

// ---- 014 バーストスナップ（バースト：自分のライフ減少後。コスト4） ----
const N14 = "バーストスナップ"
const burst14 = (opp: Record<string, unknown>, me: Record<string, unknown> = {}) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { burst: M014, ...me }, opp })
// 1回目のアタックでライフが減る → バースト（発動 → 支払うか → 確定）→ 指定（あれば）
const lifeLoss = (t: ScenarioCtx, pay: boolean | null, target?: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
    tryAns(t, yes)
    if (pay !== null) tryAns(t, pay ? yes : skip)
    if (pay) tryAns(t, PAY)
    if (target) ans(t, pick(t, target))
    t.closeFlash()
}
const second = (t: ScenarioCtx, label = "攻撃役B"): void => {
    t.act("opp", { type: "attack", instanceId: t.id(label) })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
const T_14 = ["相手.攻撃役.疲労: false → true", "相手.攻撃役B.疲労: false → true", `自分.バースト: ${N14} → なし`, `自分.トラッシュ: なし → ${N14}`]
const two14 = (costB: number, ult = false) => ({
    spirits: [{ card: foe(1000, 2), label: "攻撃役" }, ...(ult ? [] : [{ card: foe(1000, costB), label: "攻撃役B" }])],
    ...(ult ? { ultimates: [{ card: ULT3, label: "攻撃役B" }] } : {}),
})
// 奇数コストのアルティメット（偽）
const ULT3 = "TEST-ULT-COST3"
CARD_DB.set(ULT3, { ...getCard(OPP_U), cardId: ULT3, name: "奇数コストのU", cost: 3, levels: [{ level: 3, cores: 1, bp: 2000 }], effects: [] } as never)
for (const c of [3, 0, 11]) {
    console.log(`=== 014-1 動く：このターンの間、相手のコスト${c}のスピリットのアタックでは自分のライフは減らない ===`)
    scenario({
        name: `sd23-014-1-cost${c}`,
        start: burst14(two14(c)),
        steps(t) {
            lifeLoss(t, false)
            second(t)
        },
        expect: [...T_14, "自分.ライフ: 5 → 4"],
        ignore: NOISE,
    })
}
for (const c of [4, 2]) {
    console.log(`=== 014-1 動かない：コスト${c}のスピリットのアタックでは通常どおりライフが減る ===`)
    scenario({
        name: `sd23-014-1-cost${c}`,
        start: burst14(two14(c)),
        steps(t) {
            lifeLoss(t, false)
            second(t)
        },
        expect: [...T_14, "自分.ライフ: 5 → 3"],
        ignore: NOISE,
    })
}
console.log("=== 014-1 動かない：相手のアルティメットのアタックでは（奇数コストでも）通常どおり減る ===")
scenario({
    name: "sd23-014-1-ult",
    start: burst14(two14(0, true)),
    steps(t) {
        lifeLoss(t, false)
        second(t)
    },
    expect: [...T_14, "自分.ライフ: 5 → 3"],
    ignore: NOISE,
})
console.log("=== 014-1 動かない：ライフが減っていなければ発動しない（ブロックして受けた） ===")
scenario({
    name: "sd23-014-1-no-loss",
    start: burst14({ spirits: [{ card: foe(1000, 2), label: "攻撃役" }] }, { spirits: [{ card: VAN, label: "味方" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("味方") })
        t.closeFlash()
        tryAns(t, yes)
    },
    // BP1000 同士で相打ち（ライフは減らない）
    expect: ["相手.攻撃役.場所: フィールド → なし", "相手.トラッシュ: なし → 敵BP1000コスト2", "自分.味方.場所: フィールド → なし", "自分.トラッシュ: なし → ロクケラトプス"],
    ignore: NOISE,
})
console.log("=== 014-2・014-3 動く：コスト4を払い、相手のスピリット1体を指定すると、そのスピリットはこのターンアタックできない ===")
scenario({
    name: "sd23-014-3-designate",
    start: burst14(two14(2)),
    steps(t) {
        lifeLoss(t, true, "攻撃役B")
        t.actRejected("opp", { type: "attack", instanceId: t.id("攻撃役B") })
    },
    expect: ["相手.攻撃役.疲労: false → true", "自分.ライフ: 5 → 4", `自分.バースト: ${N14} → なし`, `自分.トラッシュ: なし → ${N14}`],
    ignore: NOISE,
})
console.log("=== 014-2 動かない：確認を断れば 014-3 は起きない（指定されないスピリットはアタックできる） ===")
scenario({
    name: "sd23-014-3-decline",
    start: burst14(two14(2)),
    steps(t) {
        lifeLoss(t, false)
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役B") })
    },
    expect: ["相手.攻撃役.疲労: false → true", "相手.攻撃役B.疲労: false → true", "自分.ライフ: 5 → 4", `自分.バースト: ${N14} → なし`, `自分.トラッシュ: なし → ${N14}`],
    ignore: NOISE,
})
console.log("=== 014-3 動かない：相手のアルティメットしかいなければ指定できず、払えない（アタックは通常どおり） ===")
scenario({
    name: "sd23-014-3-ult-only",
    start: burst14({ ultimates: [{ card: OPP_U, label: "攻撃役" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
        tryAns(t, yes)
        tryAns(t, skip)
        t.closeFlash()
    },
    expect: ["相手.攻撃役.疲労: false → true", "自分.ライフ: 5 → 4", `自分.バースト: ${N14} → なし`, `自分.トラッシュ: なし → ${N14}`],
    ignore: NOISE,
})
void AE
console.log("すべてのチェックに合格しました 🎉（part1114）")
