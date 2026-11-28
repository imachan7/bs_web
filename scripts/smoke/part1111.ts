// smoke パート1111（SD23 黄 008・009：処理順の表 SD23_PLAN_yellow.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { FLAME, NOISE, T, U008, U009, foe, foeName, uBpLifeScenes, verifyParts, verifySD23, yellowSpiritConditionScenes } from "./sd23yellow"

console.log("=== 前提: カードの機械確認 ===")
verifySD23()
verifyParts()

// ---- 008 アルティメット・クレイオ（コスト2。Lv3＝1コア BP3000） ----
console.log("=== 008-1 召喚条件：自分の黄スピリット1体以上 ===")
yellowSpiritConditionScenes(U008, "アルティメット・クレイオ", 2)
console.log("=== 008-2 Uトリガー：ヒット（置いた札のコスト1以下）でスピリット1体を BP-5000、ブロックされたらライフのコア1個 ===")
uBpLifeScenes({ ult: U008, name: "アルティメット・クレイオ", cores: 1, hitCost: 1, minus: 5000, life: true })

// ---- 009 アルティメット・バーチュ（コスト5。Lv3＝1コア BP8000） ----
console.log("=== 009-1 召喚条件：自分の黄スピリット1体以上 ===")
yellowSpiritConditionScenes(U009, "アルティメット・バーチュ", 5)
console.log("=== 009-3 Uトリガー：ヒット（置いた札のコスト4以下）でスピリット1体を BP-10000、ブロックされたらライフのコア1個 ===")
uBpLifeScenes({ ult: U009, name: "アルティメット・バーチュ", cores: 1, hitCost: 4, minus: 10000, life: true })

// 009-2：手札のマジックのコスト-1。赤のフレイムサイクロン（コスト5・軽減は赤赤で、黄のアルティメットでは軽減されない）をリザーブ4で使えるかで見る
const UN = "アルティメット・バーチュ"
const base = (reserve: number, foes: { card: string; label: string }[], hand: string[] = [FLAME]) => ({
    phase: "attack" as const,
    me: { ultimates: [{ card: U009, cores: 1 }], hand, reserve },
    opp: { deck: [], spirits: foes },
})
const castFlame = (t: ScenarioCtx, target: string): void => {
    if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
    t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(target) })
}
const FLAME_LINES = ["自分.手札: フレイムサイクロン → なし", "自分.トラッシュ: なし → フレイムサイクロン"]
console.log("=== 009-2 動く：Lv3 でアタックしブロックされ、手札のコスト5のマジックがバトルの間コスト4になり、リザーブ4で使える ===")
scenario({
    name: "sd23-009-2-blocked",
    start: base(4, [{ card: foe(3000), label: "敵" }]),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(UN) })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("敵") })
        castFlame(t, "敵")
        t.closeFlash()
    },
    expect: [T(UN), ...FLAME_LINES, "自分.リザーブ: 4 → 0", "相手.敵.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(3000)}`, "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== 009-2 動く：ブロックされなかったアタックでも-1になる ===")
scenario({
    name: "sd23-009-2-unblocked",
    start: base(4, [{ card: foe(3000), label: "敵" }]),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(UN) })
        castFlame(t, "敵")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [T(UN), ...FLAME_LINES, "自分.リザーブ: 4 → 0", "相手.敵.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(3000)}`, "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 12"],
    ignore: /トラッシュのコア/,
})
console.log("=== 009-2 動く：自分のアルティメットがブロックしたときも発揮する ===")
scenario({
    name: "sd23-009-2-block",
    start: { turn: "opp", phase: "attack", me: { ultimates: [{ card: U009, cores: 1 }], hand: [FLAME], reserve: 4 }, opp: { deck: [], spirits: [{ card: foe(3000), label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(UN) })
        castFlame(t, "攻撃役")
        t.closeFlash()
    },
    expect: [T(UN), ...FLAME_LINES, "自分.リザーブ: 4 → 0", "相手.攻撃役.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(3000)}`, "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== 009-2 動かない：リザーブが3ならコスト4のマジックは使えない（-1 は1つぶんだけ） ===")
scenario({
    name: "sd23-009-2-short",
    start: base(3, [{ card: foe(3000), label: "敵" }]),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(UN) })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("敵") })
        if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("敵") })
    },
    expect: [T(UN), "相手.敵.疲労: false → true"],
    ignore: /トラッシュのコア/,
})
console.log("=== 009-2 動かない：手札にマジックが無ければ何も起きない ===")
scenario({
    name: "sd23-009-2-no-magic",
    start: base(4, [{ card: foe(3000), label: "敵" }], []),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(UN) })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [T(UN), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: NOISE,
})
console.log("すべてのチェックに合格しました 🎉（part1111）")
