// smoke パート1117（SD25 赤 004・X01：処理順の表 SD25_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
// 004-3（多色のアルティメットの足され方）は表の「確認待ち」の行のまま書いた
import {
    C001, C003, C004, CX01, DINO, MYOL, N001, N003, N004, NOISE, NX01, RW, RWU, STAR_FOE, STAR_U, U005, VAN, B1,
    ans, foe, foeName, foeUlt, nm, pick, scenario, summonLines, summoned, tired, gone, verifyParts, verifySD25, yes,
} from "./sd25red"
import type { ScenarioCtx } from "./sd25red"
import { assert, getCard } from "./helpers"

console.log("=== 前提: カードの機械確認 ===")
verifySD25()
verifyParts()
{
    const c = getCard(C004)
    const six = ["red", "purple", "green", "white", "yellow", "blue"]
    assert(six.every((x) => c.colors.includes(x as never)), "メテオドライアンは6色")
}
const MET = N004
const WGUN = "BS01-074" // バーサーカー・ガン（白・コスト1・バニラ）。白シンボルを持つ

// ---- 004 メテオドライアン（コスト5・軽減：青青青・シンボル：青・Lv1 BP4000／Lv2＝2コア BP6000） ----
console.log("=== 004-1 動く：赤のシンボルだけを持つ場でも、軽減シンボルが赤としても数えられる（コスト5のうち4を払う） ===")
scenario({
    name: "sd25-004-1-red",
    start: { me: { spirits: [{ card: VAN }], hand: [C004] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(C004, 4),
    ignore: summoned(MET),
})
console.log("=== 004-1 動く：白のシンボルだけを持つ場でも軽減できる（4を払う） ===")
scenario({
    name: "sd25-004-1-white",
    start: { me: { spirits: [{ card: WGUN }], hand: [C004] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(C004, 4),
    ignore: summoned(MET),
})
console.log("=== 004-1 動く：赤と白の2つのシンボルで軽減2（3を払う）。1つのシンボルは1つ分にしか使えない ===")
scenario({
    name: "sd25-004-1-two",
    start: { me: { spirits: [{ card: VAN }, { card: WGUN }], hand: [C004] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(C004, 3),
    ignore: summoned(MET),
})
console.log("=== 004-1 動かない：場にシンボルが無ければ軽減されない（5を払う） ===")
scenario({
    name: "sd25-004-1-none",
    start: { me: { hand: [C004] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(C004, 5),
    ignore: summoned(MET),
})

console.log("=== 004-2 動く：場のメテオドライアンのシンボルは白としても数えられる（ミョルニール 白白 のうち1を払う） ===")
scenario({
    name: "sd25-004-2-white",
    start: { me: { spirits: [{ card: C004 }], hand: [MYOL] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(MYOL, 1),
    ignore: summoned("神機ミョルニール"),
})
console.log("=== 004-2 動く：赤としても数えられる（ディノハウンド 赤赤 コスト2 のうち1を払う） ===")
scenario({
    name: "sd25-004-2-red",
    start: { me: { spirits: [{ card: C004 }], hand: [DINO] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(DINO, 1),
    ignore: summoned("ディノハウンド"),
})
console.log("=== 004-2 動かない：手札のメテオドライアンには効かない（軽減なしで2を払う） ===")
scenario({
    name: "sd25-004-2-hand",
    start: { me: { hand: [C004, MYOL] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 1 }),
    expect: summonLines(MYOL, 2, "フィールド", [C004, MYOL], [C004]),
    ignore: summoned("神機ミョルニール"),
})
console.log("=== 004-2 動かない：1つのシンボルで赤と白の2色分は軽減できない（赤白軽減 コスト3 のうち2を払う） ===")
scenario({
    name: "sd25-004-2-one-symbol",
    start: { me: { spirits: [{ card: C004 }], hand: [RW] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(RW, 2),
    ignore: summoned("赤白軽減役"),
})
console.log("=== 004-2 動かない：シンボルは増えない（アタックが通ると相手のライフは1だけ減る） ===")
scenario({
    name: "sd25-004-2-life",
    start: { phase: "attack", me: { spirits: [{ card: C004 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(MET) })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", MET), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

// 004-3：アルティメットの召喚のとき、召喚するアルティメットと同じ色のシンボルを2つ足す
console.log("=== 004-3（確認待ちの行）動く：赤のアルティメットの召喚で赤シンボル2つが足される（自身の1つと合わせて軽減3。コスト5のうち2を払う） ===")
scenario({
    name: "sd25-004-3-red",
    start: { me: { spirits: [{ card: C004 }], hand: [U005] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(U005, 2, "アルティメット"),
    ignore: summoned("アルティメット・シュリケラプトル"),
})
console.log("=== 004-3（確認待ちの行）動かない：赤/白のアルティメットでも足されるのは2つ（赤2つ・白2つの4つではない。コスト6のうち3を払う） ===")
scenario({
    name: "sd25-004-3-two-colors",
    start: { me: { spirits: [{ card: C004 }], hand: [RWU] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(RWU, 3, "アルティメット"),
    ignore: summoned("赤白のU"),
})
console.log("=== 004-3（確認待ちの行）動かない：スピリットカードの召喚では足されない（自身の1つだけ。星弓竜コスト4のうち3を払う） ===")
scenario({
    name: "sd25-004-3-spirit",
    start: { me: { spirits: [{ card: C004 }], hand: [C003] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(C003, 3),
    ignore: summoned(N003),
})
console.log("=== 004-3（確認待ちの行）動かない：召喚後は元のシンボル数に戻る（続けて召喚する星弓竜は3を払う） ===")
scenario({
    name: "sd25-004-3-after",
    start: { me: { spirits: [{ card: C004 }], hand: [U005, C003] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [
        `自分.手札: ${nm(U005, C003)} → なし`,
        "自分.アルティメット・シュリケラプトル.場所: なし → アルティメット",
        `自分.${N003}.場所: なし → フィールド`,
        "自分.トラッシュのコア: 0 → 5",
    ],
    ignore: summoned(`(アルティメット・シュリケラプトル|${N003})`),
})

// 004-4：バトル時、1枚引き、BP3000以下の相手のスピリット1体を破壊する
const at004 = (cores: number, opp: Record<string, unknown>, me: Record<string, unknown> = {}) => ({ phase: "attack" as const, interactive: true, me: { spirits: [{ card: C004, cores }], ...me }, opp })
const go004 = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(MET) })
}
const drew = ["自分.手札: なし → ロクケラトプス", "自分.デッキ枚数: 40 → 39"]
console.log("=== 004-4 動く：Lv2 でアタックして1枚引き、BP3000 の相手のスピリットを破壊する ===")
scenario({
    name: "sd25-004-4-attack",
    start: at004(2, { spirits: [{ card: foe(3000), label: "対象" }] }),
    steps: go004,
    expect: [tired("自分", MET), ...drew, gone("相手", "対象"), `相手.トラッシュ: なし → ${foeName(3000)}`],
    ignore: NOISE,
})
console.log("=== 004-4 動く：ブロックしたときも同じ（BP3000 の相手のスピリットを破壊し1枚引く） ===")
scenario({
    name: "sd25-004-4-block",
    start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: C004, cores: 2 }] }, opp: { spirits: [{ card: foe(4000), label: "攻撃役" }, { card: foe(3000), label: "対象" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(MET) })
        ans(t, pick(t, "対象"))
        t.closeFlash()
    },
    expect: [tired("自分", MET), ...drew, gone("相手", "対象"), gone("相手", "攻撃役"), `相手.トラッシュ: なし → ${nm(foe(3000), foe(4000))}`],
    ignore: NOISE,
})
console.log("=== 004-4 動かない：Lv1 では発揮しない ===")
scenario({
    name: "sd25-004-4-lv1",
    start: at004(1, { spirits: [{ card: foe(3000), label: "対象" }] }),
    steps: go004,
    expect: [tired("自分", MET)],
    ignore: NOISE,
})
console.log("=== 004-4 動かない：BP3001 しかいなければ引くだけ ===")
scenario({
    name: "sd25-004-4-bp3001",
    start: at004(2, { spirits: [{ card: foe(3001), label: "対象" }] }),
    steps: go004,
    expect: [tired("自分", MET), ...drew],
    ignore: NOISE,
})
console.log("=== 004-4 動かない：相手のアルティメット（BP3000以下）は選べない（引くだけ） ===")
scenario({
    name: "sd25-004-4-ult",
    start: at004(2, { ultimates: [{ card: foeUlt(3000), label: "相手のU" }] }),
    steps: go004,
    expect: [tired("自分", MET), ...drew],
    ignore: NOISE,
})
console.log("=== 004-4 動かない：デッキが0枚なら引けないが負けず、破壊は行う ===")
scenario({
    name: "sd25-004-4-empty-deck",
    start: at004(2, { spirits: [{ card: foe(3000), label: "対象" }] }, { deck: [] }),
    steps: go004,
    expect: [tired("自分", MET), gone("相手", "対象"), `相手.トラッシュ: なし → ${foeName(3000)}`],
    ignore: NOISE,
})

// ---- X01 南斗六星ブレイジング・ドラゴン（コスト8・Lv1 BP7000／Lv2＝2コア BP10000／Lv3＝5コア BP13000） ----
// X01-1：バースト【自分のライフ減少後】。ライフが4から3になる（相手のアタックを受ける）
const burstX01 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { life: 4, burst: CX01, ...me }, opp })
const lifeLoss = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
const X_SUM = summoned(NX01)
console.log("=== X01-1 動く：ライフが3になった後に発動し、BP10000 の相手のスピリットを破壊して、続けて南斗六星を召喚する ===")
scenario({
    name: "sd25-X01-1-ok",
    start: burstX01({}, { spirits: [{ card: foe(1000), label: "攻撃役" }, { card: foe(10000), label: "対象" }] }),
    steps(t) {
        lifeLoss(t)
        ans(t, yes)
        ans(t, pick(t, "対象"))
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 4 → 3", `自分.バースト: ${NX01} → なし`, `自分.${NX01}.場所: なし → フィールド`, gone("相手", "対象"), `相手.トラッシュ: なし → ${foeName(10000)}`],
    ignore: summoned(NX01),
})
console.log("=== X01-1 動かない：ライフが4以上なら破壊も召喚もなく、トラッシュへ行くだけ ===")
scenario({
    name: "sd25-X01-1-life4",
    start: { turn: "opp", phase: "attack", interactive: true, me: { life: 5, burst: CX01 }, opp: { spirits: [{ card: foe(1000), label: "攻撃役" }, { card: foe(10000), label: "対象" }] } },
    steps(t) {
        lifeLoss(t)
        ans(t, yes)
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", `自分.バースト: ${NX01} → なし`, `自分.トラッシュ: なし → ${NX01}`],
    ignore: NOISE,
})
console.log("=== X01-1 動かない：BP10001 しかいなければ破壊は不発（表の読みでは、それでも南斗六星は召喚される） ===")
scenario({
    name: "sd25-X01-1-bp10001",
    start: burstX01({}, { spirits: [{ card: foe(10001), label: "攻撃役" }] }),
    steps(t) {
        lifeLoss(t)
        ans(t, yes)
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 4 → 3", `自分.バースト: ${NX01} → なし`, `自分.${NX01}.場所: なし → フィールド`],
    ignore: X_SUM,
})
console.log("=== X01-1 動かない：相手のアルティメット（BP10000以下）は選べない（破壊は不発。召喚は表の読みどおり） ===")
scenario({
    name: "sd25-X01-1-ult",
    start: burstX01({}, { spirits: [{ card: foe(10001), label: "攻撃役" }], ultimates: [{ card: foeUlt(3000), label: "相手のU" }] }),
    steps(t) {
        lifeLoss(t)
        ans(t, yes)
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 4 → 3", `自分.バースト: ${NX01} → なし`, `自分.${NX01}.場所: なし → フィールド`],
    ignore: X_SUM,
})

// X01-2：バトル時に1枚引く
const at01 = (cores: number, me: Record<string, unknown> = {}) => ({ phase: "attack" as const, me: { spirits: [{ card: CX01, cores }], ...me }, opp: {} })
console.log("=== X01-2 動く：Lv2 でアタックして1枚引く ===")
scenario({
    name: "sd25-X01-2-attack",
    start: at01(2),
    steps: (t) => t.act("me", { type: "attack", instanceId: t.id(NX01) }),
    expect: [tired("自分", NX01), ...drew],
    ignore: NOISE,
})
console.log("=== X01-2 動く：ブロックしたときも1枚引く ===")
scenario({
    name: "sd25-X01-2-block",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: CX01, cores: 2 }] }, opp: { spirits: [{ card: foe(1000), label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(NX01) })
        t.closeFlash()
    },
    expect: [tired("自分", NX01), ...drew, gone("相手", "攻撃役"), `相手.トラッシュ: なし → ${foeName(1000)}`],
    ignore: NOISE,
})
console.log("=== X01-2 動かない：Lv1 では発揮しない ===")
scenario({
    name: "sd25-X01-2-lv1",
    start: at01(1),
    steps: (t) => t.act("me", { type: "attack", instanceId: t.id(NX01) }),
    expect: [tired("自分", NX01)],
    ignore: NOISE,
})
console.log("=== X01-2 動かない：デッキが0枚なら引けないが負けない ===")
scenario({
    name: "sd25-X01-2-empty-deck",
    start: at01(2, { deck: [] }),
    steps: (t) => t.act("me", { type: "attack", instanceId: t.id(NX01) }),
    expect: [tired("自分", NX01)],
    ignore: NOISE,
})

// X01-3：Lv3『自分のアタックステップ』系統「星竜」を持つ自分のスピリットがアタックしたとき、このスピリットは回復する
const at013 = (cores: number, attacker: { card: string; label?: string }, extra: Record<string, unknown> = {}, rested = true) => ({
    phase: "attack" as const,
    me: { spirits: [{ card: CX01, cores, rested }, attacker], ...extra },
    opp: {},
})
console.log("=== X01-3 動く：Lv3 で疲労している南斗六星が、星竜のスピリットのアタックで回復する ===")
scenario({
    name: "sd25-X01-3-ok",
    start: at013(5, { card: C001 }),
    steps: (t) => t.act("me", { type: "attack", instanceId: t.id(N001) }),
    expect: [tired("自分", N001), `自分.${NX01}.疲労: true → false`],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：Lv2 以下では回復しない ===")
scenario({
    name: "sd25-X01-3-lv2",
    start: at013(2, { card: C001 }),
    steps: (t) => t.act("me", { type: "attack", instanceId: t.id(N001) }),
    expect: [tired("自分", N001)],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：系統「星竜」でないスピリットのアタックでは回復しない ===")
scenario({
    name: "sd25-X01-3-not-star",
    start: at013(5, { card: B1 }),
    steps: (t) => t.act("me", { type: "attack", instanceId: t.id("槍兵のジェフリー") }),
    expect: [tired("自分", "槍兵のジェフリー")],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：星竜のアルティメットのアタックでは回復しない ===")
scenario({
    name: "sd25-X01-3-ult",
    start: at013(5, { card: B1 }, { ultimates: [{ card: STAR_U, label: "星竜のU" }] }),
    steps: (t) => t.act("me", { type: "attack", instanceId: t.id("星竜のU") }),
    expect: [tired("自分", "星竜のU")],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：相手のアタックステップ（相手の星竜のスピリットのアタック）では回復しない ===")
scenario({
    name: "sd25-X01-3-opp",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: CX01, cores: 5, rested: true }] }, opp: { spirits: [{ card: STAR_FOE, label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：すでに回復状態なら何も起きない ===")
scenario({
    name: "sd25-X01-3-untapped",
    start: at013(5, { card: C001 }, {}, false),
    steps: (t) => t.act("me", { type: "attack", instanceId: t.id(N001) }),
    expect: [tired("自分", N001)],
    ignore: NOISE,
})

console.log("すべてのチェックに合格しました 🎉（part1117）")
