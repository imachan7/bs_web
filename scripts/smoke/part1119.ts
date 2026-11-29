// smoke パート1119（SD25 赤 006・007：処理順の表 SD25_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import {
    BRAVE3, FLAME, LOWU, M006, M007, NOISE, PAY, VAN,
    ans, foe, foeUlt, nm, pick, pickOption, scenario, skip, tired, gone, tryAns, verifyParts, verifySD25, yes,
} from "./sd25red"
import type { ScenarioCtx } from "./sd25red"

console.log("=== 前提: カードの機械確認 ===")
verifySD25()
verifyParts()

const N006 = "フレイムブラスト"
const N007 = "エナジーバースト"

// ---- 006 フレイムブラスト（バースト：相手による自分のスピリット破壊後。コスト4） ----
const burst6 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { burst: M006, ...me }, opp })
const oppSide = (target = 4000, hand: string[] = []) => ({ hand, spirits: [{ card: foe(5000), label: "攻撃役" }, { card: foe(target), label: "対象" }] })
const mine = { spirits: [{ card: foe(1000), label: "味方" }] }
// 相手のアタックを味方がブロックして破壊される → バースト（発動 → 払うか → 確定）
const battleFlow = (t: ScenarioCtx, pay: boolean | null, blocker = "味方"): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "block", instanceId: t.id(blocker) })
    t.closeFlash()
    tryAns(t, yes)
    if (pay !== null) tryAns(t, pay ? yes : skip)
    if (pay) tryAns(t, PAY)
    ans(t, pick(t, "対象"))
    t.closeFlash()
}
const drew2 = [`自分.手札: なし → ${nm(VAN, VAN)}`, "自分.デッキ枚数: 40 → 38"]
const used6 = [`自分.バースト: ${N006} → なし`]
const lost = gone("自分", "味方")
console.log("=== 006-1 動く：バトルで破壊された後に発動 → 2枚引き、コスト4を払って BP4000 の相手のスピリットを破壊する ===")
scenario({
    name: "sd25-006-1-battle-pay",
    start: burst6({ ...mine }, oppSide()),
    steps: (t) => battleFlow(t, true),
    expect: [tired("相手", "攻撃役"), lost, ...drew2, ...used6, `自分.トラッシュ: なし → ${nm(M006, foe(1000))}`, gone("相手", "対象"), `相手.トラッシュ: なし → ${nm(foe(4000))}`],
    ignore: NOISE,
})
console.log("=== 006-1 動く：相手のマジックの効果で破壊された後にも発動する ===")
scenario({
    name: "sd25-006-1-effect-pay",
    start: burst6({ ...mine }, oppSide(4000, [FLAME])),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "pass" })
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.act("opp", pick(t, "味方")())
        tryAns(t, yes)
        tryAns(t, yes)
        tryAns(t, PAY)
        ans(t, pick(t, "対象"))
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), lost, ...drew2, ...used6, `自分.トラッシュ: なし → ${nm(M006, foe(1000))}`, gone("相手", "対象"), "相手.手札: フレイムサイクロン → なし", `相手.トラッシュ: なし → ${nm(FLAME, foe(4000))}`],
    ignore: NOISE,
})
console.log("=== 006-1 動かない：コストを払わなければドローだけ（BP4000 の相手のスピリットは破壊されない） ===")
scenario({
    name: "sd25-006-1-no-pay",
    start: burst6({ ...mine }, oppSide()),
    steps: (t) => battleFlow(t, false),
    expect: [tired("相手", "攻撃役"), lost, ...drew2, ...used6, `自分.トラッシュ: なし → ${nm(M006, foe(1000))}`],
    ignore: NOISE,
})
console.log("=== 006-1 動かない：BP4001 しかいなければ払う確認も出ず、ドローだけ ===")
scenario({
    name: "sd25-006-1-no-target",
    start: burst6({ ...mine }, oppSide(4001)),
    steps: (t) => battleFlow(t, null),
    expect: [tired("相手", "攻撃役"), lost, ...drew2, ...used6, `自分.トラッシュ: なし → ${nm(M006, foe(1000))}`],
    ignore: NOISE,
})
console.log("=== 006-1 動かない：自分のアルティメットが破壊されたときは発動しない ===")
scenario({
    name: "sd25-006-1-ult",
    start: burst6({ ultimates: [{ card: LOWU, label: "自分のU" }] }, oppSide()),
    steps: (t) => battleFlow(t, true, "自分のU"),
    expect: [tired("相手", "攻撃役"), gone("自分", "自分のU", "アルティメット"), `自分.トラッシュ: なし → ${nm(LOWU)}`],
    ignore: NOISE,
})
console.log("=== 006-1 動かない：自分の効果で自分のスピリットを破壊したときは発動しない ===")
scenario({
    name: "sd25-006-1-own-effect",
    start: { interactive: true, me: { burst: M006, hand: [FLAME], ...mine }, opp: {} },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        ans(t, pick(t, "味方"))
    },
    expect: [lost, "自分.手札: フレイムサイクロン → なし", `自分.トラッシュ: なし → ${nm(FLAME, foe(1000))}`],
    ignore: NOISE,
})

// ---- 006-2 フラッシュ：BP4000以下の相手のスピリット1体を破壊する ----
const flash6 = (opp: Record<string, unknown>, me: Record<string, unknown> = {}) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { hand: [M006], ...me }, opp })
const oppAtk = (t: ScenarioCtx): void => t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
console.log("=== 006-2 動く：バトル中のフラッシュで BP4000 の相手のスピリットを破壊する ===")
scenario({
    name: "sd25-006-2-ok",
    start: flash6(oppSide()),
    steps(t) {
        oppAtk(t)
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), `自分.手札: ${N006} → なし`, `自分.トラッシュ: なし → ${N006}`, gone("相手", "対象"), `相手.トラッシュ: なし → ${nm(foe(4000))}`],
    ignore: NOISE,
})
console.log("=== 006-2 動かない：BP4001 しかいなければ使用できない ===")
scenario({
    name: "sd25-006-2-bp4001",
    start: flash6(oppSide(4001)),
    steps(t) {
        oppAtk(t)
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [tired("相手", "攻撃役")],
    ignore: NOISE,
})
console.log("=== 006-2 動かない：相手のアルティメットだけ（BP4000以下でも）では使用できない ===")
scenario({
    name: "sd25-006-2-ult",
    start: flash6({ spirits: [{ card: foe(5000), label: "攻撃役" }], ultimates: [{ card: foeUlt(1000), label: "相手のU" }] }),
    steps(t) {
        oppAtk(t)
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [tired("相手", "攻撃役")],
    ignore: NOISE,
})
console.log("=== 006-2 動かない：コストを払えなければ使えない（リザーブ0・場にコアなし） ===")
scenario({
    name: "sd25-006-2-cannot-pay",
    start: flash6(oppSide(), { reserve: 0 }),
    steps(t) {
        oppAtk(t)
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [tired("相手", "攻撃役")],
    ignore: NOISE,
})

// ---- 007 エナジーバースト（バースト：自分のライフ減少後。コスト5） ----
const burst7 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { burst: M007, ...me }, opp })
const oppSide7 = (extra: Record<string, unknown> = {}) => ({
    spirits: [{ card: foe(8000), label: "攻撃役" }, { card: foe(6000), label: "A" }, { card: foe(1000), label: "B" }, { card: foe(3000), label: "C" }],
    ...extra,
})
const lifeLoss7 = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
const common7 = [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", `自分.バースト: ${N007} → なし`]
const trash7 = (...cards: string[]) => `自分.トラッシュ: なし → ${nm(M007, ...cards)}`
console.log("=== 007-1 動く：BP6000 と BP1000（合計7000）を同時に破壊する（コストは払わない） ===")
scenario({
    name: "sd25-007-1-two",
    start: burst7({}, oppSide7()),
    steps(t) {
        lifeLoss7(t)
        ans(t, yes)
        ans(t, pick(t, "A"))
        ans(t, pick(t, "B"))
        ans(t, skip)
        tryAns(t, skip)
        t.closeFlash()
    },
    expect: [...common7, trash7(), gone("相手", "A"), gone("相手", "B"), `相手.トラッシュ: なし → ${nm(foe(6000), foe(1000))}`],
    ignore: NOISE,
})
console.log("=== 007-1 動かない：合計が7000を超える組み合わせ（BP6000 と BP3000）は選べない ===")
scenario({
    name: "sd25-007-1-over",
    start: burst7({}, oppSide7()),
    steps(t) {
        lifeLoss7(t)
        ans(t, yes)
        ans(t, pick(t, "A"))
        t.actRejected("me", pick(t, "C")())
        ans(t, skip)
        tryAns(t, skip)
        t.closeFlash()
    },
    expect: [...common7, trash7(), gone("相手", "A"), `相手.トラッシュ: なし → ${nm(foe(6000))}`],
    ignore: NOISE,
})
console.log("=== 007-1 動く：0体を選んで確定してもよい（何も破壊しない） ===")
scenario({
    name: "sd25-007-1-zero",
    start: burst7({}, oppSide7()),
    steps(t) {
        lifeLoss7(t)
        ans(t, yes)
        ans(t, skip)
        tryAns(t, skip)
        t.closeFlash()
    },
    expect: [...common7, trash7()],
    ignore: NOISE,
})
console.log("=== 007-1 動かない：相手のアルティメット（BP7000以下）は候補に出ない ===")
scenario({
    name: "sd25-007-1-ult",
    start: burst7({}, { spirits: [{ card: foe(8000), label: "攻撃役" }], ultimates: [{ card: foeUlt(1000), label: "相手のU" }] }),
    steps(t) {
        lifeLoss7(t)
        ans(t, yes)
        tryAns(t, skip)
        tryAns(t, skip)
        t.closeFlash()
    },
    expect: [...common7, trash7()],
    ignore: NOISE,
})
console.log("=== 007-1→007-2 動く：続けてコスト5を払い、このターンの間、自分のアルティメットを BP+3000 する ===")
scenario({
    name: "sd25-007-1-pay-bp",
    start: burst7({ ultimates: [{ card: LOWU, label: "自分のU" }] }, oppSide7()),
    steps(t) {
        lifeLoss7(t)
        ans(t, yes)
        ans(t, skip)
        tryAns(t, yes)
        tryAns(t, PAY)
        pickOption(t, 0)
        ans(t, pick(t, "自分のU"))
        t.closeFlash()
    },
    expect: [...common7, trash7(), "自分.自分のU.BP: 2000 → 5000"],
    ignore: NOISE,
})
console.log("=== 007-1→007-2 動く：続けてコスト5を払い、相手の合体スピリットのブレイヴを破壊する ===")
scenario({
    name: "sd25-007-1-pay-brave",
    start: burst7({}, { spirits: [{ card: foe(8000), label: "攻撃役" }, { card: VAN, label: "ホスト", brave: { card: BRAVE3, label: "ブレイヴ" } }] }),
    steps(t) {
        lifeLoss7(t)
        ans(t, yes)
        ans(t, skip)
        tryAns(t, yes)
        tryAns(t, PAY)
        pickOption(t, 1)
        t.closeFlash()
    },
    expect: [...common7, trash7(), "相手.ブレイヴ.場所: 合体 → なし", "相手.トラッシュ: なし → 剣鎧竜バスター・ドラゴン"],
    ignore: new RegExp(`リザーブ|トラッシュのコア|^相手\\.ホスト\\.BP$`),
})

// ---- 007-2 フラッシュ：このターンの間スピリット/アルティメット1体を BP+3000／または相手の合体スピリットのブレイヴ1つを破壊 ----
const flash7 = (opp: Record<string, unknown>, me: Record<string, unknown> = {}) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { hand: [M007], ...me }, opp })
const cast7 = (t: ScenarioCtx): void => {
    oppAtk(t)
    t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
}
const used7 = [`自分.手札: ${N007} → なし`, `自分.トラッシュ: なし → ${N007}`]
console.log("=== 007-2 動く：自分のスピリットを BP+3000 する（自分のものでも相手のものでも選べる） ===")
scenario({
    name: "sd25-007-2-bp",
    start: flash7({ spirits: [{ card: foe(1000), label: "攻撃役" }] }, { spirits: [{ card: foe(2000), label: "味方" }] }),
    steps(t) {
        cast7(t)
        pickOption(t, 0)
        ans(t, pick(t, "味方"))
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), ...used7, "自分.味方.BP: 2000 → 5000"],
    ignore: NOISE,
})
console.log("=== 007-2 動く：自分のアルティメットも BP+3000 できる ===")
scenario({
    name: "sd25-007-2-bp-ult",
    start: flash7({ spirits: [{ card: foe(1000), label: "攻撃役" }] }, { ultimates: [{ card: LOWU, label: "自分のU" }] }),
    steps(t) {
        cast7(t)
        pickOption(t, 0)
        ans(t, pick(t, "自分のU"))
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), ...used7, "自分.自分のU.BP: 2000 → 5000"],
    ignore: NOISE,
})
console.log("=== 007-2 動く：相手の合体スピリットのブレイヴだけを破壊する（ホストは残る） ===")
scenario({
    name: "sd25-007-2-brave",
    start: flash7({ spirits: [{ card: VAN, label: "攻撃役", brave: { card: BRAVE3, label: "ブレイヴ" } }] }),
    steps(t) {
        cast7(t)
        pickOption(t, 1)
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), ...used7, "相手.ブレイヴ.場所: 合体 → なし", "相手.トラッシュ: なし → 剣鎧竜バスター・ドラゴン"],
    ignore: new RegExp(`リザーブ|トラッシュのコア|^相手\\.攻撃役\\.BP$`),
})
console.log("=== 007-2 動かない：相手が合体していなくてもブレイヴの選択肢は出て、選ぶと何も破壊しない ===")
scenario({
    name: "sd25-007-2-brave-none",
    start: flash7({ spirits: [{ card: foe(1000), label: "攻撃役" }] }),
    steps(t) {
        cast7(t)
        pickOption(t, 1)
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), ...used7],
    ignore: NOISE,
})
console.log("=== 007-2 動かない：スピリットもアルティメットもブレイヴの対象もいなければ使用できない ===")
scenario({
    name: "sd25-007-2-no-target",
    start: { me: { hand: [M007] }, opp: {} },
    steps: (t) => t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" }),
    expect: [],
})

console.log("すべてのチェックに合格しました 🎉（part1119）")
