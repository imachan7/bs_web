// smoke パート1108（SD22 緑 014・015・016：処理順の表 SD22_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { B3, B4, B5, G1, G3, LOWU, M014, M015, M016, MEGA, NOISE, OPP_U, SOKU, U008, VAN, ans, nm, pick, pickOption, skip, tryAns, verify, verifyParts, verifySD22, yes } from "./sd22green"

console.log("=== 前提: カードの機械確認 ===")
verifySD22()
verifyParts()
verify(MEGA, "城塞龍メガロン", "spirit", 5, "red")

const MOSQ = "クイック・モスキー"
const N8 = "アルティメット・ティガルド"
const OPPATK = { spirits: [{ card: MEGA, label: "攻撃役" }] }
const T_ATK = "相手.攻撃役.疲労: false → true"
const cast = (t: ScenarioCtx, timing: "main" | "flash", target?: string): void =>
    t.act("me", { type: "castMagic", handIndex: 0, timing, ...(target ? { targetInstanceId: t.id(target) } : {}) })
// 相手のアタックのフラッシュ（自分が防御側で先に優先権を持つ）
const oppAttack = (t: ScenarioCtx): void => t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
const flashBase = (hand: string[], me: Record<string, unknown> = {}) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { hand, ...me }, opp: OPPATK })
const HAND = (card: string) => [`自分.手札: ${nm(card)} → なし`, `自分.トラッシュ: なし → ${nm(card)}`]

// ---- 014 ----
const N14 = "ハイスタンピード"
const H14 = [`自分.手札: ${N14} → なし`, `自分.トラッシュ: なし → ${N14}`]
console.log("=== 014-1 動く：このターンの間、【神速】持ちの自分のスピリット・アルティメットすべてが BP+5000（持たないもの・相手の【神速】持ちは変わらない） ===")
scenario({
    name: "sd22-014-main",
    start: { me: { hand: [M014], spirits: [{ card: SOKU, label: "神速持ち" }, { card: VAN, label: "持たない" }], ultimates: [{ card: U008, cores: 1 }] }, opp: { spirits: [{ card: SOKU, label: "相手の神速" }] } },
    steps: (t) => cast(t, "main"),
    expect: [...H14, "自分.神速持ち.BP: 1000 → 6000", `自分.${N8}.BP: 5000 → 10000`],
    ignore: NOISE,
})
console.log("=== 014-1 動く：解決より後に（同じターンに）出た【神速】持ちにも効く ===")
scenario({
    name: "sd22-014-main-later",
    start: { me: { hand: [M014, SOKU] } },
    steps(t) {
        cast(t, "main")
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.手札: ${nm(M014, SOKU)} → なし`, `自分.トラッシュ: なし → ${N14}`, `自分.${MOSQ}.場所: なし → フィールド`, `自分.${MOSQ}.疲労: なし → false`, `自分.${MOSQ}.コア: なし → 1`, `自分.${MOSQ}.Lv: なし → 1`, `自分.${MOSQ}.BP: なし → 6000`],
    ignore: NOISE,
})
console.log("=== 014-1 動かない：【神速】持ちがいなくても使用できる（BPは誰も変わらない） ===")
scenario({
    name: "sd22-014-main-none",
    start: { me: { hand: [M014], spirits: [{ card: VAN, label: "持たない" }] } },
    steps: (t) => cast(t, "main"),
    expect: H14,
    ignore: NOISE,
})
console.log("=== 014-2 動く：アタック中のフラッシュで自分のアルティメットを選んで BP+5000 ===")
scenario({
    name: "sd22-014-flash-own",
    start: flashBase([M014], { ultimates: [{ card: U008, cores: 1 }] }),
    steps(t) {
        oppAttack(t)
        cast(t, "flash", N8)
    },
    expect: [...H14, `自分.${N8}.BP: 5000 → 10000`, T_ATK],
    ignore: NOISE,
})
console.log("=== 014-2 動く：「の」が無いので相手のスピリットも選べる ===")
scenario({
    name: "sd22-014-flash-opp",
    start: flashBase([M014]),
    steps(t) {
        oppAttack(t)
        cast(t, "flash", "攻撃役")
    },
    expect: [...H14, "相手.攻撃役.BP: 5000 → 10000", T_ATK],
    ignore: NOISE,
})
console.log("=== 014-2 動かない：場にスピリットもアルティメットもいなければフラッシュ効果は使用できない ===")
scenario({
    name: "sd22-014-flash-no-target",
    start: { me: { hand: [M014] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [],
})

// ---- 015 ----
const N15 = "ネオ・ハンドリバース"
const D3 = [B3, B4, B5]
const deck3 = (extra: string[] = []) => [...D3, ...extra, ...Array.from({ length: 40 - D3.length - extra.length }, () => VAN)]
const answerYes = (t: ScenarioCtx): void => {
    tryAns(t, yes)
    tryAns(t, { type: "resolveChoice", option: "支払う" })
}
console.log("=== 015-1 動く：手札すべて（使用中のこのマジックは含まない）を破棄して3枚引く ===")
scenario({
    name: "sd22-015-main",
    start: { interactive: true, me: { hand: [M015, G1, G3], deck: deck3() } },
    steps(t) {
        cast(t, "main")
        answerYes(t)
    },
    expect: [`自分.手札: ${nm(M015, G1, G3)} → ${nm(B3, B4, B5)}`, `自分.トラッシュ: なし → ${nm(M015, G1, G3)}`, "自分.デッキ枚数: 40 → 37"],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：手札がこのマジックだけでは破棄できず引けない（Q26571） ===")
scenario({
    name: "sd22-015-no-hand",
    start: { interactive: true, me: { hand: [M015], deck: deck3() } },
    steps(t) {
        cast(t, "main")
        answerYes(t)
    },
    expect: HAND(M015),
    ignore: NOISE,
})
// 「〜することで」の後半を解決できないマジックは使用できない（COST_MODEL §1・#312）。結果は「破棄しない」で表と同じ
console.log("=== 015-1 動かない：デッキが3枚に足りない（2枚）なら使用できず、破棄もしない ===")
scenario({
    name: "sd22-015-short-deck",
    start: { interactive: true, me: { hand: [M015, G1], deck: [B3, B4] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "main" })
    },
    expect: [],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：破棄を断れば何も起きない ===")
scenario({
    name: "sd22-015-decline",
    start: { interactive: true, me: { hand: [M015, G1], deck: deck3() } },
    steps(t) {
        cast(t, "main")
        tryAns(t, skip)
    },
    expect: [`自分.手札: ${nm(M015, G1)} → ${nm(G1)}`, `自分.トラッシュ: なし → ${nm(M015)}`],
    ignore: NOISE,
})
console.log("=== 015-2 動く：アタック中のフラッシュで自分のアルティメットを選んで BP+5000 ===")
scenario({
    name: "sd22-015-flash",
    start: flashBase([M015], { ultimates: [{ card: U008, cores: 1 }] }),
    steps(t) {
        oppAttack(t)
        cast(t, "flash", N8)
    },
    expect: [...HAND(M015), `自分.${N8}.BP: 5000 → 10000`, T_ATK],
    ignore: NOISE,
})
console.log("=== 015-2 動かない：場にスピリットもアルティメットもいなければ使用できない ===")
scenario({
    name: "sd22-015-flash-no-target",
    start: { me: { hand: [M015] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [],
})

// ---- 016 ----
const N16 = "ネオ・バインディングソーン"
const TWO = [{ card: VAN, label: "a" }, { card: VAN, label: "b" }]
const burst16 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { burst: M016, ...me }, opp })
const BURST16 = ["自分.ライフ: 5 → 4", "自分.バースト: ネオ・バインディングソーン → なし", `自分.トラッシュ: なし → ${nm(M016)}`, T_ATK]
const atk16 = (t: ScenarioCtx): void => {
    oppAttack(t)
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
const flow16 = (t: ScenarioCtx, pay: boolean, first?: string, second?: string): void => {
    atk16(t)
    tryAns(t, yes)
    if (first) ans(t, pick(t, first))
    tryAns(t, pay ? yes : skip)
    if (pay) tryAns(t, { type: "resolveChoice", option: "支払う" })
    if (second) ans(t, pick(t, second))
    pickOption(t, 0)
}
const UA = { ultimates: [{ card: OPP_U, label: "攻撃役" }] }
console.log("=== 016-1 動く：相手のアルティメットのアタックでライフが減った後に発動し、相手の回復状態のスピリット1体を疲労 ===")
scenario({
    name: "sd22-016-burst",
    start: burst16({}, { ...UA, spirits: TWO }),
    steps: (t) => flow16(t, false, "a"),
    expect: [...BURST16, "相手.a.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 016-1 動かない：相手のスピリットが全員疲労済み・アルティメットだけなら不発（バーストはトラッシュへ） ===")
scenario({
    name: "sd22-016-burst-none",
    start: burst16({}, { ...UA, spirits: [{ card: VAN, label: "疲労済み", rested: true }] }),
    steps: (t) => flow16(t, false),
    expect: BURST16,
    ignore: NOISE,
})
console.log("=== 016-1 動かない：ライフが減っていなければ（ブロックしたので）発動しない ===")
scenario({
    name: "sd22-016-no-life-loss",
    start: burst16({ spirits: [{ card: VAN, label: "守り" }] }, { spirits: [{ card: MEGA, label: "攻撃役" }, ...TWO] }),
    steps(t) {
        oppAttack(t)
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("守り") })
        t.closeFlash()
    },
    expect: ["自分.守り.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(VAN)}`, T_ATK],
    ignore: NOISE,
})
console.log("=== 016-2・016-3 動く：コスト7を払い、相手のアルティメット1体を疲労（016-1 の疲労と合わせて2か所） ===")
const CAND = { ultimates: [{ card: OPP_U, label: "攻撃役" }, { card: LOWU, label: "控え" }], spirits: TWO }
scenario({
    name: "sd22-016-pay-ult",
    start: burst16({}, CAND),
    steps: (t) => flow16(t, true, "a", "控え"),
    expect: [...BURST16, "相手.a.疲労: false → true", "相手.控え.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 016-2 動く：016-1 が不発でも払えば 016-3 を発揮する ===")
scenario({
    name: "sd22-016-pay-after-fizzle",
    start: burst16({}, { ultimates: CAND.ultimates, spirits: [{ card: VAN, label: "疲労済み", rested: true }] }),
    steps: (t) => flow16(t, true, undefined, "控え"),
    expect: [...BURST16, "相手.控え.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 016-2 動かない：払うのを断れば 016-3 は発揮しない ===")
scenario({
    name: "sd22-016-no-pay",
    start: burst16({}, CAND),
    steps: (t) => flow16(t, false, "a"),
    expect: [...BURST16, "相手.a.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 016-2 動かない：払えない（リザーブ0・場にコアなし。減ったライフの1個だけ）なら発揮しない ===")
scenario({
    name: "sd22-016-cannot-pay",
    start: burst16({ reserve: 0 }, CAND),
    steps: (t) => flow16(t, true, "a"),
    expect: [...BURST16, "相手.a.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 016-3 動かない：相手のスピリット・アルティメットが全員疲労済みなら（払っても）使用できない ===")
scenario({
    name: "sd22-016-pay-no-target",
    start: burst16({}, { ...UA, spirits: [{ card: VAN, label: "疲労済み", rested: true }] }),
    steps: (t) => flow16(t, true),
    expect: BURST16,
    ignore: NOISE,
})
console.log("すべてのチェックに合格しました 🎉（part1108）")
