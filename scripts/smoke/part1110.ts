// smoke パート1110（SD23 黄 005・006・007：処理順の表 SD23_PLAN_yellow.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { ANGEL, C005, C006, C007, LOWU, NOISE, VAN, ans, foe, foeName, nm, pick, blockCrusher, endCrusher, piercer, verifyParts, verifySD23 } from "./sd23yellow"

console.log("=== 前提: カードの機械確認 ===")
verifySD23()
verifyParts()

const tired = (side: "自分" | "相手", name: string): string => `${side}.${name}.疲労: false → true`
const gone = (name: string, where = "フィールド"): string => `相手.${name}.場所: ${where} → なし`

// ---- 005 天使グレット（Lv1＝1コア BP2000／Lv3＝4コア BP5000） ----
const GR = "天使グレット"
const gr = (foes: { card: string; label?: string }[], cores = 1, me: Record<string, unknown> = {}, opp: Record<string, unknown> = {}) => ({
    phase: "attack" as const, interactive: true,
    me: { spirits: [{ card: C005, cores }], ...me }, opp: { spirits: foes, ...opp },
})
const atkGr = (t: ScenarioCtx): void => t.act("me", { type: "attack", instanceId: t.id(GR) })
console.log("=== 005-1 動く：BP3000 の相手を選んで BP0 になり破壊される ===")
scenario({
    name: "sd23-005-destroy",
    start: gr([{ card: foe(3000), label: "敵" }]),
    steps: atkGr,
    expect: [tired("自分", GR), gone("敵"), `相手.トラッシュ: なし → ${foeName(3000)}`],
    ignore: NOISE,
})
console.log("=== 005-1 動く：Lv3 でも発揮する ===")
scenario({
    name: "sd23-005-lv3",
    start: gr([{ card: foe(3000), label: "敵" }], 4),
    steps: atkGr,
    expect: [tired("自分", GR), gone("敵"), `相手.トラッシュ: なし → ${foeName(3000)}`],
    ignore: NOISE,
})
console.log("=== 005-1 動く：2体いれば自分が選んだ BP3000 のほうだけが破壊される ===")
scenario({
    name: "sd23-005-choose",
    start: gr([{ card: foe(3000), label: "低い" }, { card: foe(5000), label: "高い" }]),
    steps(t) {
        atkGr(t)
        ans(t, pick(t, "低い"))
    },
    expect: [tired("自分", GR), gone("低い"), `相手.トラッシュ: なし → ${foeName(3000)}`, "相手.高い.BP: 5000 → 5000"].filter((l) => !l.endsWith("5000 → 5000")),
    ignore: NOISE,
})
console.log("=== 005-1 動かない：BP5000 なら BP2000 のまま破壊しない ===")
scenario({
    name: "sd23-005-bp5000",
    start: gr([{ card: foe(5000), label: "敵" }]),
    steps: atkGr,
    expect: [tired("自分", GR), "相手.敵.BP: 5000 → 2000"],
    ignore: NOISE,
})
console.log("=== 005-1 動かない：-3000 の後にフラッシュのマジックで BP0 にしても破壊しない（Q16698） ===")
scenario({
    name: "sd23-005-other-zero",
    start: gr([{ card: foe(6000), label: "敵" }], 1, { hand: [ANGEL] }),
    steps(t) {
        atkGr(t)
        if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("敵") })
    },
    expect: [tired("自分", GR), "自分.手札: エンジェリックプレッシャー → なし", "自分.トラッシュ: なし → エンジェリックプレッシャー", "相手.敵.BP: 6000 → 0"],
    ignore: NOISE,
})
console.log("=== 005-1 動かない：すでに BP0 のスピリットに -3000 しても破壊しない（新しく BP0 になっていない） ===")
scenario({
    name: "sd23-005-already-zero",
    start: gr([{ card: foe(0), label: "敵" }]),
    steps: atkGr,
    expect: [tired("自分", GR)],
    ignore: NOISE,
})
console.log("=== 005-1 動かない：相手のアルティメットしかいなければ不発 ===")
scenario({
    name: "sd23-005-ult-only",
    start: gr([], 1, {}, { ultimates: [{ card: LOWU, label: "相手のU" }] }),
    steps: atkGr,
    expect: [tired("自分", GR)],
    ignore: NOISE,
})

// ---- 006 妖精アクティア（Lv1＝1コア BP3000／Lv2＝3コア BP6000） ----
const AC = "妖精アクティア"
const defendAc = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "block", instanceId: t.id(AC) })
    t.closeFlash()
}
const atkAc = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(AC) })
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
    t.closeFlash()
}
const ign6 = /トラッシュのコア/
console.log("=== 006-1 動く：Lv1 で相手の BP3000 のスピリットのアタックをブロックし、BP を比べずブロックされなかったものとして扱うアタックでもライフが減らない ===")
scenario({
    name: "sd23-006-no-life-loss",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C006, cores: 1 }] }, opp: { spirits: [{ card: piercer(3000), label: "攻撃役" }] } },
    steps: defendAc,
    expect: [tired("相手", "攻撃役"), tired("自分", AC)],
    ignore: ign6,
})
console.log("=== 006-1 動かない：相手のスピリットが BP4000 なら効かず、ブロックされなかったものとして扱うアタックでライフのコア1個がリザーブへ ===")
scenario({
    name: "sd23-006-bp4000",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C006, cores: 1 }] }, opp: { spirits: [{ card: piercer(4000), label: "攻撃役" }] } },
    steps: defendAc,
    expect: [tired("相手", "攻撃役"), tired("自分", AC), "自分.ライフ: 5 → 4", "自分.リザーブ: 10 → 11"],
    ignore: ign6,
})
console.log("=== 006-1 動かない：ブロック宣言の時点で減ったライフは止まらない（2026-11-29 ユーザー確認） ===")
scenario({
    name: "sd23-006-block-time-loss",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C006, cores: 1 }] }, opp: { spirits: [{ card: blockCrusher(3000), label: "攻撃役" }] } },
    steps: defendAc,
    expect: [gone("攻撃役"), "相手.トラッシュ: なし → ブロック時減らし役BP3000", "自分.妖精アクティア.場所: フィールド → なし", "自分.トラッシュ: なし → 妖精アクティア", "自分.ライフ: 5 → 4", "相手.リザーブ: 10 → 11", "自分.リザーブ: 10 → 12"],
    ignore: ign6,
})
console.log("=== 006-1 動く：このバトルの間は、相手のスピリットの効果（バトル終了時）でもライフが減らない ===")
scenario({
    name: "sd23-006-battle-end-effect",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C006, cores: 1 }] }, opp: { spirits: [{ card: endCrusher(3000), label: "攻撃役" }] } },
    steps: defendAc,
    expect: [tired("相手", "攻撃役"), tired("自分", AC)],
    ignore: ign6,
})
console.log("=== 006-1・006-2 動く：Lv2 の相手のアタックステップで両方発揮する（ライフは減らず、コア1個がリザーブへ） ===")
scenario({
    name: "sd23-006-lv2-defend",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C006, cores: 3 }] }, opp: { spirits: [{ card: piercer(3000), label: "攻撃役" }] } },
    steps: defendAc,
    expect: [tired("相手", "攻撃役"), tired("自分", AC), "自分.リザーブ: 10 → 11"],
    ignore: ign6,
})
console.log("=== 006-2 動く：Lv2 で自分のアタックがブロックされ、相手の BP3000 のスピリットとのバトルでコア1個がリザーブへ ===")
scenario({
    name: "sd23-006-core",
    start: { phase: "attack", me: { spirits: [{ card: C006, cores: 3 }] }, opp: { spirits: [{ card: foe(3000), label: "ブロッカー" }] } },
    steps: atkAc,
    expect: [tired("自分", AC), gone("ブロッカー"), `相手.トラッシュ: なし → ${foeName(3000)}`, "相手.リザーブ: 10 → 11", "自分.リザーブ: 10 → 11"],
    ignore: ign6,
})
console.log("=== 006-2 動かない：Lv1 では置かない ===")
scenario({
    name: "sd23-006-core-lv1",
    start: { phase: "attack", me: { spirits: [{ card: C006, cores: 1 }] }, opp: { spirits: [{ card: foe(2000), label: "ブロッカー" }] } },
    steps: atkAc,
    expect: [tired("自分", AC), gone("ブロッカー"), `相手.トラッシュ: なし → ${foeName(2000)}`, "相手.リザーブ: 10 → 11"],
    ignore: ign6,
})
console.log("=== 006-2 動かない：相手のスピリットが BP4000 なら置かない ===")
scenario({
    name: "sd23-006-core-bp4000",
    start: { phase: "attack", me: { spirits: [{ card: C006, cores: 3 }] }, opp: { spirits: [{ card: foe(4000), label: "ブロッカー" }] } },
    steps: atkAc,
    expect: [tired("自分", AC), gone("ブロッカー"), `相手.トラッシュ: なし → ${foeName(4000)}`, "相手.リザーブ: 10 → 11"],
    ignore: ign6,
})
console.log("=== 006-2 動かない：相手のアルティメットとのバトルでは置かない ===")
scenario({
    name: "sd23-006-core-ult",
    start: { phase: "attack", me: { spirits: [{ card: C006, cores: 3 }] }, opp: { ultimates: [{ card: LOWU, label: "ブロッカー" }] } },
    steps: atkAc,
    expect: [tired("自分", AC), gone("ブロッカー", "アルティメット"), `相手.トラッシュ: なし → ${nm(LOWU)}`, "相手.リザーブ: 10 → 11"],
    ignore: ign6,
})

// ---- 007 天使ライエル（Lv1＝1コア BP5000／Lv2＝3コア BP7000） ----
const LI = "天使ライエル"
const li = (foes: { card: string; label?: string }[], cores = 1, opp: Record<string, unknown> = {}) => ({
    phase: "attack" as const, interactive: true,
    me: { spirits: [{ card: C007, cores }] }, opp: { spirits: foes, ...opp },
})
const atkLi = (t: ScenarioCtx): void => t.act("me", { type: "attack", instanceId: t.id(LI) })
console.log("=== 007-1 動く：BP7000 の相手を選び BP2000 になる ===")
scenario({
    name: "sd23-007-minus",
    start: li([{ card: foe(7000), label: "敵" }]),
    steps: atkLi,
    expect: [tired("自分", LI), "相手.敵.BP: 7000 → 2000"],
    ignore: NOISE,
})
console.log("=== 007-1 動かない：BP3000 のスピリットを選んで BP0 になっても破壊されない ===")
scenario({
    name: "sd23-007-zero-stays",
    start: li([{ card: foe(3000), label: "敵" }]),
    steps: atkLi,
    expect: [tired("自分", LI), "相手.敵.BP: 3000 → 0"],
    ignore: NOISE,
})
console.log("=== 007-1 動かない：相手のスピリットがいなければ不発 ===")
scenario({
    name: "sd23-007-no-foe",
    start: li([]),
    steps: atkLi,
    expect: [tired("自分", LI)],
    ignore: NOISE,
})
console.log("=== 007-1 動かない：相手のアルティメットしかいなければ不発 ===")
scenario({
    name: "sd23-007-ult-only",
    start: li([], 1, { ultimates: [{ card: LOWU, label: "相手のU" }] }),
    steps: atkLi,
    expect: [tired("自分", LI)],
    ignore: NOISE,
})
console.log("=== 007-2 動く：Lv2 でブロックしたBP3000のスピリットを解決時に破壊する（-5000 は別のスピリットへ） ===")
scenario({
    name: "sd23-007-destroy-blocker",
    start: li([{ card: foe(10000), label: "標的" }, { card: foe(3000), label: "ブロッカー" }], 3),
    steps(t) {
        atkLi(t)
        ans(t, pick(t, "標的"))
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [tired("自分", LI), gone("ブロッカー"), `相手.トラッシュ: なし → ${foeName(3000)}`],
    ignore: NOISE,
})
console.log("=== 007-2 動く：007-1 の -5000 の後に BP3000 以下になったブロッカーを破壊する ===")
scenario({
    name: "sd23-007-minus-then-destroy",
    start: li([{ card: foe(8000), label: "ブロッカー" }], 3),
    steps(t) {
        atkLi(t)
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [tired("自分", LI), gone("ブロッカー"), `相手.トラッシュ: なし → ${foeName(8000)}`],
    ignore: NOISE,
})
console.log("=== 007-2 動く：相手のアタックをブロックし、BP3000 のアタッカーを破壊する（ライフは減らない） ===")
scenario({
    name: "sd23-007-defend",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C007, cores: 3 }] }, opp: { spirits: [{ card: foe(3000), label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(LI) })
        t.closeFlash()
    },
    expect: [gone("攻撃役"), `相手.トラッシュ: なし → ${foeName(3000)}`, tired("自分", LI)],
    ignore: NOISE,
})
console.log("=== 007-2 動かない：バトルしている相手が BP9000 なら破壊しない（ライエルが負ける） ===")
scenario({
    name: "sd23-007-bp9000",
    start: li([{ card: foe(10000), label: "標的" }, { card: foe(9000), label: "ブロッカー" }], 3),
    steps(t) {
        atkLi(t)
        ans(t, pick(t, "標的"))
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [tired("相手", "ブロッカー"), "自分.天使ライエル.場所: フィールド → なし", "自分.トラッシュ: なし → 天使ライエル"],
    ignore: NOISE,
})
console.log("=== 007-2 動かない：相手のアルティメットとのバトルでは発揮しない（BP で比べるだけ） ===")
scenario({
    name: "sd23-007-vs-ult",
    start: li([], 3, { ultimates: [{ card: LOWU, label: "ブロッカー" }] }),
    steps(t) {
        atkLi(t)
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [tired("自分", LI), gone("ブロッカー", "アルティメット"), `相手.トラッシュ: なし → ${nm(LOWU)}`],
    ignore: NOISE,
})
void VAN
console.log("すべてのチェックに合格しました 🎉（part1110）")
