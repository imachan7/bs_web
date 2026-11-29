// smoke パート1107（SD22 緑 012・013：処理順の表 SD22_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { C003, C001, DOUBLE, G1, M013, MEGA, N012, NOISE, OPP_U, U008, U009, VAN, ans, nm, pick, pickOption, skip, tryAns, verify, verifyParts, verifySD22, yes } from "./sd22green"

console.log("=== 前提: カードの機械確認 ===")
verifySD22()
verifyParts()

// ---- 012-1 ----
const nex = (cores: number) => ({ card: N012, cores, label: "大樹" })
const oppAtk = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
const base12 = (me: Record<string, unknown>, atk: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, me, opp: atk })
const ATKV = { spirits: [{ card: VAN, label: "攻撃役" }] }
const T_ATK = "相手.攻撃役.疲労: false → true"
console.log("=== 012-1 動く：相手のスピリットのアタックでライフが減り、1枚引く ===")
scenario({
    name: "sd22-012-draw-spirit",
    start: base12({ nexuses: [nex(0)] }, ATKV),
    steps: oppAtk,
    expect: ["自分.ライフ: 5 → 4", "自分.手札: なし → ロクケラトプス", "自分.デッキ枚数: 40 → 39", T_ATK],
    ignore: /リザーブ|トラッシュのコア/,
})
console.log("=== 012-1 動く：相手のアルティメットのアタックでも引く ===")
scenario({
    name: "sd22-012-draw-ult",
    start: base12({ nexuses: [nex(0)] }, { ultimates: [{ card: OPP_U, label: "攻撃役" }] }),
    steps: oppAtk,
    expect: ["自分.ライフ: 5 → 4", "自分.手札: なし → ロクケラトプス", "自分.デッキ枚数: 40 → 39", T_ATK],
    ignore: /リザーブ|トラッシュのコア/,
})
console.log("=== 012-1 動く：シンボル2つで2個減っても1枚だけ ===")
scenario({
    name: "sd22-012-draw-once",
    start: base12({ nexuses: [nex(0)] }, { spirits: [{ card: DOUBLE, cores: 1, label: "攻撃役" }] }),
    steps: oppAtk,
    expect: ["自分.ライフ: 5 → 3", "自分.手札: なし → ロクケラトプス", "自分.デッキ枚数: 40 → 39", T_ATK],
    ignore: /リザーブ|トラッシュのコア/,
})
console.log("=== 012-1 動かない：このネクサスが場にいなければ引かない ===")
scenario({
    name: "sd22-012-no-nexus",
    start: base12({}, ATKV),
    steps: oppAtk,
    expect: ["自分.ライフ: 5 → 4", T_ATK],
    ignore: /リザーブ|トラッシュのコア/,
})
console.log("=== 012-1 動かない：自分のアタックでの相手のライフ減少・自分のライフは減らないので引かない ===")
scenario({
    name: "sd22-012-own-attack",
    start: { phase: "attack", me: { nexuses: [nex(0)], spirits: [{ card: VAN, label: "攻撃役" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.攻撃役.疲労: false → true", "相手.ライフ: 5 → 4"],
    ignore: /リザーブ|トラッシュのコア/,
})

// ---- 012-2 ----
const N8 = "アルティメット・ティガルド"
const SUM8 = [`自分.手札: ${N8} → なし`, `自分.${N8}.場所: なし → アルティメット`]
const ign12 = new RegExp(`${NOISE.source}|^自分\\.${N8}\\.(疲労|コア|Lv|BP)$`)
const own12 = (cores: number, hand: string[]) => ({ nexuses: [nex(cores)], hand, spirits: [{ card: G1 }] })
const AB = [{ card: VAN, label: "a" }, { card: VAN, label: "b" }]
console.log("=== 012-2 動く：Lv2 で自分のアルティメットを召喚すると、相手の回復状態のスピリット1体を自分が選んで疲労 ===")
scenario({
    name: "sd22-012-ult-summon",
    start: { interactive: true, me: own12(3, [U008]), opp: { spirits: AB } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "a"))
    },
    expect: [...SUM8, "相手.a.疲労: false → true"],
    ignore: ign12,
})
console.log("=== 012-2 動かない：Lv1 では発揮しない ===")
scenario({
    name: "sd22-012-ult-summon-lv1",
    start: { interactive: true, me: own12(0, [U008]), opp: { spirits: AB } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "a"))
    },
    expect: SUM8,
    ignore: ign12,
})
console.log("=== 012-2 動かない：相手のスピリットが全員疲労済み・アルティメットだけなら不発 ===")
scenario({
    name: "sd22-012-ult-summon-none",
    start: { interactive: true, me: own12(3, [U008]), opp: { spirits: [{ card: VAN, label: "疲労済み", rested: true }], ultimates: [{ card: OPP_U, label: "相手のU" }] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "相手のU"))
    },
    expect: SUM8,
    ignore: ign12,
})
console.log("=== 012-2 動かない：自分のスピリットの召喚では発揮しない ===")
scenario({
    name: "sd22-012-spirit-summon",
    start: { interactive: true, me: { nexuses: [nex(3)], hand: [C001] }, opp: { spirits: AB } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "a"))
    },
    expect: ["自分.手札: スピアント → なし", "自分.スピアント.場所: なし → フィールド"],
    ignore: new RegExp(`${NOISE.source}|^自分\\.スピアント\\.(疲労|コア|Lv|BP)$`),
})
console.log("=== 012-2 動かない：相手のアルティメットの召喚では発揮しない（相手の召喚。自分のスピリットは疲労しない） ===")
scenario({
    name: "sd22-012-opp-ult-summon",
    start: { turn: "opp", interactive: true, me: { nexuses: [nex(3)], spirits: [{ card: VAN, label: "守り" }] }, opp: { hand: [OPP_U], spirits: [{ card: VAN, label: "条件" }] } },
    steps(t) {
        t.act("opp", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "守り"))
    },
    expect: ["相手.手札: アルティメット・ゴラドン → なし", "相手.アルティメット・ゴラドン.場所: なし → アルティメット"],
    ignore: new RegExp(`${NOISE.source}|^相手\\.アルティメット・ゴラドン\\.(疲労|コア|Lv|BP)$`),
})

// ---- 013 ----
const N13 = "トライアングルバースト"
const burst13 = (me: Record<string, unknown>, atk: Record<string, unknown>, opp: Record<string, unknown> = {}) => ({
    turn: "opp" as const, phase: "attack" as const, interactive: true,
    me: { burst: M013, ...me }, opp: { ...atk, ...opp },
})
const BURST_LINES = ["自分.ライフ: 5 → 4", "自分.バースト: トライアングルバースト → なし", `自分.トラッシュ: なし → ${nm(M013)}`, T_ATK]
// アタック宣言の後（ブロック・ライフの前）にバーストの確認が出る。発動 → 置くコアの数 → 支払うか → （払うなら）確定 → after（効果の選択）→ ライフを受ける
const coreLevel = (t: ScenarioCtx): void => {
    if (t.state.pendingChoice?.options?.[0]?.startsWith("コア")) pickOption(t, 0)
}
const flow = (t: ScenarioCtx, pay: boolean, after?: () => void): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    tryAns(t, yes)
    coreLevel(t)
    tryAns(t, pay ? yes : skip)
    if (pay) tryAns(t, { type: "resolveChoice", option: "支払う" })
    after?.()
    t.closeFlash()
    after?.() // 効果の選択がフラッシュを閉じた後に出る場面もある（待ちが無ければ何もしない）
    t.act("me", { type: "takeLife" })
}
const ign13 = (name: string) => new RegExp(`${NOISE.source}|^自分\\.${name}\\.(疲労|コア|Lv|BP)$`)
console.log("=== 013-1 動く：手札のコスト4以下のスピリットを召喚し、そのスピリットの『召喚時』は発揮されない（刃虫にコアが置かれない） ===")
scenario({
    name: "sd22-013-summon-spirit",
    start: burst13({ hand: [C003], spirits: [{ card: C001, label: "刃虫" }] }, ATKV),
    steps: (t) => flow(t, false),
    expect: [...BURST_LINES, "自分.手札: クローフォックス → なし", "自分.クローフォックス.場所: なし → フィールド"],
    ignore: ign13("クローフォックス"),
})
console.log("=== 013-1 動く：コスト4以下の手札のアルティメット（召喚条件を満たす）も召喚できる ===")
scenario({
    name: "sd22-013-summon-ult",
    start: burst13({ hand: [U008], spirits: [{ card: G1 }] }, ATKV),
    steps: (t) => flow(t, false),
    expect: [...BURST_LINES, `自分.手札: ${N8} → なし`, `自分.${N8}.場所: なし → アルティメット`],
    ignore: ign13(N8),
})
console.log("=== 013-1 動かない：相手のアルティメットのアタック後には発動しない ===")
scenario({
    name: "sd22-013-opp-ult-attack",
    start: burst13({ hand: [C003] }, { ultimates: [{ card: OPP_U, label: "攻撃役" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        tryAns(t, yes)
        t.act("me", { type: "takeLife" })
    },
    expect: ["自分.ライフ: 5 → 4", T_ATK],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：コスト5のカードは選べない（候補なし。発動はできて召喚しない） ===")
scenario({
    name: "sd22-013-cost5",
    start: burst13({ hand: [U009], spirits: [{ card: G1 }] }, ATKV),
    steps: (t) => flow(t, false),
    expect: BURST_LINES,
    ignore: NOISE,
})
console.log("=== 013-1 動かない：召喚条件を満たさないアルティメットは召喚されず手札に残る ===")
scenario({
    name: "sd22-013-cond-fail",
    start: burst13({ hand: [U008], spirits: [{ card: VAN }] }, ATKV),
    steps: (t) => flow(t, false),
    expect: BURST_LINES,
    ignore: NOISE,
})

const OPP3 = { spirits: [{ card: VAN, label: "攻撃役" }, { card: VAN, label: "a" }, { card: VAN, label: "b" }, { card: VAN, label: "c" }, { card: MEGA, label: "大" }] }
const OPP1 = { spirits: [{ card: VAN, label: "攻撃役" }, { card: VAN, label: "a" }] }
const tired = (l: string) => `相手.${l}.疲労: false → true`
console.log("=== 013-2・013-3 動く：コスト3を払い、前者（相手の回復状態のスピリット1体）を選んで疲労 ===")
scenario({
    name: "sd22-013-pay-one",
    start: burst13({}, OPP1),
    steps: (t) => flow(t, true, () => {
        pickOption(t, 0)
        ans(t, pick(t, "a"))
    }),
    expect: [...BURST_LINES, tired("a")],
    ignore: NOISE,
})
console.log("=== 013-2・013-3 動く：後者（コスト4以下の相手のスピリット3体）を選んで同時に疲労（コスト5は対象外） ===")
scenario({
    name: "sd22-013-pay-three",
    start: burst13({}, OPP3),
    steps: (t) => flow(t, true, () => {
        pickOption(t, 1)
        ans(t, pick(t, "a"))
        ans(t, pick(t, "b"))
        ans(t, pick(t, "c"))
    }),
    expect: [...BURST_LINES, tired("a"), tired("b"), tired("c")],
    ignore: NOISE,
})
console.log("=== 013-2 動かない：払うのを断れば 013-3 は起きない ===")
scenario({
    name: "sd22-013-no-pay",
    start: burst13({}, OPP1),
    steps: (t) => flow(t, false),
    expect: BURST_LINES,
    ignore: NOISE,
})
console.log("=== 013-2 動かない：払えない（リザーブ0・場にコアなし。減ったライフの1個だけ）なら発揮しない ===")
scenario({
    name: "sd22-013-cannot-pay",
    start: burst13({ reserve: 0 }, OPP1),
    steps: (t) => flow(t, true, () => {
        pickOption(t, 0)
        pickOption(t, 1)
    }),
    expect: BURST_LINES,
    ignore: NOISE,
})
// 「または」の選択肢は対象がいなくても全部出す（2026-08-16 ユーザー確認。control.ts）。どちらを選んでも何も起きない
console.log("=== 013-3 動かない：相手の回復状態のスピリットが（攻撃役の疲労後）いなければ、どちらを選んでも何も起きない ===")
scenario({
    name: "sd22-013-pay-no-target",
    start: burst13({}, ATKV),
    steps: (t) => flow(t, true, () => { if (t.state.pendingChoice?.kind === "option") pickOption(t, 0) }),
    expect: BURST_LINES,
    ignore: NOISE,
})
console.log("すべてのチェックに合格しました 🎉（part1107）")
