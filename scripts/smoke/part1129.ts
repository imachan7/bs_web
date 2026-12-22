// smoke パート1129（SD28 緑 005・006・007：処理順の表 SD28_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import {
    B010, B011, BEAM, BRAVE0, C001, C005, C006, G3, GDUAL, GSP3, HAMU_SP, KARA_SP, KARA_U, LOWU, N001, N005, N006, N007, N010, N011S, NOISE, OPP_U, OTHER_SP, OTHER_U, PLAIN_GBRAVE, R3, SJ13, U007, UCOND, VAN,
    cost1ConditionScenes, drive, foe, foeUlt, nm, pickLabel, scenario, settle, tired, uScene, verifyParts, verifySD28,
} from "./sd28green"
import type { ScenarioCtx } from "./sd28green"

console.log("=== 前提: カードの機械確認 ===")
verifySD28()
verifyParts()

const ign = (name: string, side: "自分" | "相手" = "自分") => new RegExp(`${NOISE.source}|^${side}\\.${name}\\.(疲労|コア|Lv|BP)$`)

// ---- 005 ゴロンゴロー（スピリット・コスト4・殻人・Lv1＝1コア BP4000） ----
// 005-1：Lv1･Lv2『お互いのアタックステップ』系統：「殻人」/「刃虫」を持つ自分のスピリット/アルティメットすべてをBP+3000する
const KA = "殻人のスピリット"
const HA = "刃虫のスピリット"
const bpOf = (name: string, from: number, to = from + 3000): string => `自分.${name}.BP: ${from} → ${to}`
const own005 = (turn: "me" | "opp") => ({
    turn, phase: "main" as const,
    me: { spirits: [{ card: C005 }, { card: HAMU_SP }, { card: KARA_SP }, { card: OTHER_SP }], ultimates: [{ card: KARA_U }] },
    opp: { spirits: [{ card: KARA_SP, label: "敵殻人" }] },
})
const to005 = (who: "me" | "opp") => (t: ScenarioCtx): void => t.act(who, { type: "nextPhase" })
console.log("=== 005-1 動く：自分のアタックステップに入ると、殻人のこのスピリット自身・刃虫・殻人のスピリット・殻人のアルティメットが BP+3000（系統違いと相手のスピリットは変わらない） ===")
scenario({
    name: "sd28-005-1-own",
    start: own005("me"),
    steps: to005("me"),
    expect: [bpOf(N005, 4000), bpOf(HA, 2000), bpOf(KA, 2000), bpOf("殻人のU", 8000)],
})
console.log("=== 005-1 動く：相手のアタックステップでも BP+3000 ===")
scenario({
    name: "sd28-005-1-opp-turn",
    start: own005("opp"),
    steps: to005("opp"),
    expect: [bpOf(N005, 4000), bpOf(HA, 2000), bpOf(KA, 2000), bpOf("殻人のU", 8000)],
})
console.log("=== 005-1 動く：アタックステップ中にフラッシュ【神速】で後から出た殻人のスピリットにも、その時点から +3000 ===")
scenario({
    name: "sd28-005-1-late",
    start: { turn: "opp", phase: "attack", me: { hand: [C001], reserve: 2, spirits: [{ card: C005 }] }, opp: { spirits: [{ card: R3, label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    },
    expect: [
        `自分.手札: ${N001} → なし`, `自分.${N001}.場所: なし → フィールド`, `自分.${N001}.疲労: なし → false`, `自分.${N001}.コア: なし → 1`, `自分.${N001}.Lv: なし → 1`,
        `自分.${N001}.BP: なし → 5000`, "相手.攻撃役.疲労: false → true",
    ],
    ignore: NOISE,
})

// ---- 006 閃の剣聖ドルサリス（スピリット・コスト5・剣使/殻人・Lv1＝1コア／Lv2＝3コア／Lv3＝4コア） ----
// 006-1：Lv1･Lv2･Lv3『このスピリットの召喚時』自分の手札にある系統：「剣刃」を持つ緑のブレイヴカード1枚を、コストを支払わずに召喚できる
const NPLAIN = "剣刃でない緑ブレイヴ"
const sum6 = (extra: string[]) => [`自分.${N006}.場所: なし → フィールド`, ...extra]
const ign6 = new RegExp(`${NOISE.source}|^自分\\.(${N006}|${N011S}|${N010}|${NPLAIN})\\.(疲労|コア|Lv|BP)$`)
console.log("=== 006-1 動く：手札のプロキオン（合体条件：コスト3以上のスピリット/アルティメット）を、この 006 に合体して無償召喚する ===")
scenario({
    name: "sd28-006-1-combine",
    start: { interactive: true, me: { hand: [C006, B011] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { cards: [N011S], braves: { [N011S]: "combine" }, hosts: [N006] })
    },
    expect: ["自分.手札: " + nm(C006, B011) + " → なし", ...sum6([`自分.${N011S}.場所: なし → 合体`])],
    ignore: ign6,
})
console.log("=== 006-1 動く：手札のグライド（合体条件：アルティメットのみ）はスピリット状態で召喚できる ===")
scenario({
    name: "sd28-006-1-spirit-state",
    start: { interactive: true, me: { hand: [C006, B010] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { cards: [N010], braves: { [N010]: "spirit" } })
    },
    expect: ["自分.手札: " + nm(C006, B010) + " → なし", ...sum6([`自分.${N010}.場所: なし → フィールド`])],
    ignore: ign6,
})
console.log("=== 006-1 動かない：手札に剣刃の緑のブレイヴが無ければ（剣刃でない緑・剣刃の赤だけ）不発 ===")
scenario({
    name: "sd28-006-1-none",
    start: { interactive: true, me: { hand: [C006, PLAIN_GBRAVE, SJ13] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { cards: [] })
    },
    expect: [`自分.手札: ${nm(C006, PLAIN_GBRAVE, SJ13)} → ${nm(PLAIN_GBRAVE, SJ13)}`, ...sum6([])],
    ignore: ign6,
})
console.log("=== 006-1 動かない：確認を断れば召喚しない ===")
scenario({
    name: "sd28-006-1-decline",
    start: { interactive: true, me: { hand: [C006, B010] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { confirm: false })
    },
    expect: [`自分.手札: ${nm(C006, B010)} → ${N010}`, ...sum6([])],
    ignore: ign6,
})

// 006-2：Lv2･Lv3『このスピリットのアタック時』相手のスピリット1体を疲労させる
const a6 = (cores: number, opp: Record<string, unknown>) => ({ phase: "attack" as const, interactive: true, me: { spirits: [{ card: C006, cores, label: N006 }] }, opp })
const atk6 = (t: ScenarioCtx, pickName?: string): void => {
    t.act("me", { type: "attack", instanceId: t.id(N006) })
    if (pickName) pickLabel(t, pickName)
    settle(t, 3)
}
console.log("=== 006-2 動く：Lv2 でアタックし、相手の回復状態のスピリット1体を自分が選んで疲労 ===")
scenario({
    name: "sd28-006-2-ok",
    start: a6(3, { spirits: [{ card: foe(1000), label: "a" }, { card: foe(2000), label: "b" }] }),
    steps: (t) => atk6(t, "b"),
    expect: [tired("自分", N006), tired("相手", "b")],
    ignore: NOISE,
})
console.log("=== 006-2 動かない：Lv1 では発揮しない ===")
scenario({ name: "sd28-006-2-lv1", start: a6(1, { spirits: [{ card: foe(1000), label: "a" }] }), steps: (t) => atk6(t), expect: [tired("自分", N006)], ignore: NOISE })
console.log("=== 006-2 動かない：相手のアルティメットしかいなければ不発（アルティメットは「スピリット」に当たらない） ===")
scenario({ name: "sd28-006-2-ult-only", start: a6(3, { ultimates: [{ card: foeUlt(3000), label: "敵U" }] }), steps: (t) => atk6(t), expect: [tired("自分", N006)], ignore: NOISE })
console.log("=== 006-2 動かない：相手のスピリットが全員疲労済みなら不発 ===")
scenario({ name: "sd28-006-2-rested", start: a6(3, { spirits: [{ card: foe(1000), label: "a", rested: true }] }), steps: (t) => atk6(t), expect: [tired("自分", N006)], ignore: NOISE })

// 006-3：【合体時】Lv3『自分のアタックステップ』このスピリットの「相手への疲労効果」の対象をスピリットからアルティメットに変更できる
// 変更の確認・種類の選択の形は実装で決まるので、方針だけを渡して答える（ult＝アルティメットに変更する／keep＝変更しない）
const redirect = (want: "ult" | "keep") => (t: ScenarioCtx): void => {
    settle(t, 10, (tt) => {
        const pc = tt.state.pendingChoice
        if (!pc) return undefined
        if (pc.kind === "target") {
            // 疲労済みのアルティメットも候補に入るので、回復状態のほうを先に選ぶ
            const wantLabel = (want === "ult" ? ["敵U", "敵U2"] : ["a"]).sort((x, y) => {
                try { return Number(tt.inst(x).isRested) - Number(tt.inst(y).isRested) } catch { return 0 }
            })
            for (const l of wantLabel) {
                try {
                    if (pc.candidates.includes(tt.id(l))) return { type: "resolveChoice" as const, instanceId: tt.id(l) }
                } catch {
                    /* いない */
                }
            }
            return undefined
        }
        if (pc.options) {
            const hit = pc.options.find((o) => (want === "ult" ? /アルティメット/.test(o) : /しない|スピリット/.test(o)))
            if (hit !== undefined) return { type: "resolveChoice" as const, option: hit }
            if (want === "keep") return { type: "resolveChoice" as const }
        }
        return undefined
    })
}
const c6 = (cores: number, brave: boolean, extraOpp: Record<string, unknown> = {}) => ({
    phase: "attack" as const, interactive: true,
    me: { spirits: [{ card: C006, cores, label: N006, ...(brave ? { brave: { card: BRAVE0 } } : {}) }] },
    opp: { spirits: [{ card: foe(1000), label: "a" }], ultimates: [{ card: foeUlt(3000), label: "敵U" }], ...extraOpp },
})
const atk63 = (want: "ult" | "keep") => (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(N006) })
    redirect(want)(t)
}
const ign63 = new RegExp(`${NOISE.source}|^自分\\.無BPブレイヴ\\.`)
console.log("=== 006-3 動く：合体した Lv3 でアタックし、006-2 の疲労の対象をアルティメットに変更して相手のアルティメットを疲労させる ===")
scenario({ name: "sd28-006-3-ult", start: c6(4, true), steps: atk63("ult"), expect: [tired("自分", N006), tired("相手", "敵U")], ignore: ign63 })
console.log("=== 006-3 動かない：変更を断ればスピリットを疲労させる ===")
scenario({ name: "sd28-006-3-keep", start: c6(4, true), steps: atk63("keep"), expect: [tired("自分", N006), tired("相手", "a")], ignore: ign63 })
console.log("=== 006-3 動かない：Lv2 では変更できずスピリットを疲労させる ===")
scenario({ name: "sd28-006-3-lv2", start: c6(3, true), steps: atk63("ult"), expect: [tired("自分", N006), tired("相手", "a")], ignore: ign63 })
console.log("=== 006-3 動かない：合体していなければ（Lv3 でも）変更できない ===")
scenario({ name: "sd28-006-3-no-brave", start: c6(4, false), steps: atk63("ult"), expect: [tired("自分", N006), tired("相手", "a")], ignore: ign63 })
console.log("=== 006-3 動く：合体中のブレイヴの【合体時】の疲労効果（ビーム・ビートル）も、効果ごとにアルティメットへ変更できる ===")
scenario({
    name: "sd28-006-3-brave-effect",
    start: {
        phase: "attack", interactive: true,
        me: { spirits: [{ card: C006, cores: 4, label: N006, brave: { card: BEAM, label: "ビーム" } }] },
        opp: { spirits: [{ card: foe(1000), label: "a" }], ultimates: [{ card: foeUlt(3000), label: "敵U" }, { card: foeUlt(4000), label: "敵U2" }] },
    },
    steps: atk63("ult"),
    expect: [tired("自分", N006), tired("相手", "敵U"), tired("相手", "敵U2")],
    ignore: new RegExp(`${NOISE.source}|^自分\\.ビーム\\.`),
})

// ---- 007 コガネヒメ（アルティメット・コスト3・次代/殻人・Lv3＝1コア BP5000／Lv4＝3コア BP7000。シンボル極） ----
console.log("=== 007-1 動く／動かない：召喚条件「コスト1以上の自分のスピリット1体以上」 ===")
cost1ConditionScenes(U007, N007, 3)

// 007-2：Lv3･Lv4 自分の緑のアルティメットカードの召喚条件を無視する
const UC = "条件つき緑のU"
const ign2 = new RegExp(`${NOISE.source}|^自分\\.(${UC}|${N007})\\.(疲労|コア|Lv|BP)$`)
console.log("=== 007-2 動く：自分のスピリットが0体でも、緑のアルティメット（条件：赤スピリット1体以上）を手札から召喚できる（コストは払う） ===")
scenario({
    name: "sd28-007-2-ok",
    start: { me: { ultimates: [{ card: U007, cores: 1, label: N007 }], hand: [UCOND] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${UC} → なし`, `自分.${UC}.場所: なし → アルティメット`],
    ignore: ign2,
})
console.log("=== 007-2 動かない：緑でないアルティメットの召喚条件は無視しない ===")
scenario({
    name: "sd28-007-2-not-green",
    start: { me: { ultimates: [{ card: U007, cores: 1, label: N007 }], hand: [OPP_U] } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})
console.log("=== 007-2 動かない：このアルティメット自身の召喚には効かない（場にいないので）") 
scenario({
    name: "sd28-007-2-self",
    start: { me: { hand: [U007] } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})
console.log("=== 007-2 動かない：007 が場にいなければ緑のアルティメットも召喚できない ===")
scenario({
    name: "sd28-007-2-absent",
    start: { me: { hand: [UCOND] } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})
console.log("=== 007-2 動かない：召喚の支払い（コスト）は無視しない（リザーブ0では召喚できない） ===")
scenario({
    name: "sd28-007-2-cost",
    start: { me: { ultimates: [{ card: U007, cores: 1, label: N007 }], hand: [UCOND], reserve: 0 } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})

// 007-3：Lv3･Lv4 系統：「殻人」を持つ自分のアルティメットの究極シンボルすべてを緑のシンボルとしても扱う
const sumSp = (name: string) => [`自分.手札: ${name} → なし`, `自分.${name}.場所: なし → フィールド`]
console.log("=== 007-3 動く：007 と殻人のアルティメットの2つの極シンボルが緑としても軽減に使える（コスト3・緑緑のスピリットがリザーブ2個で召喚できる） ===")
scenario({
    name: "sd28-007-3-two",
    start: { me: { ultimates: [{ card: U007, cores: 1, label: N007 }, { card: KARA_U }], hand: [GSP3], reserve: 2 } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: sumSp("緑コスト3役"),
    ignore: ign("緑コスト3役"),
})
console.log("=== 007-3 動かない：殻人でないアルティメットの極シンボルは緑にならない（リザーブ2個では足りない） ===")
scenario({
    name: "sd28-007-3-other",
    start: { me: { ultimates: [{ card: U007, cores: 1, label: N007 }, { card: OTHER_U }], hand: [GSP3], reserve: 2 } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})
console.log("=== 007-3 動く：緑と極の両方が軽減にあるスピリットは、1つのシンボルを緑か極の一方として1回だけ数える（リザーブ3個で召喚できる） ===")
scenario({
    name: "sd28-007-3-dual-ok",
    start: { me: { ultimates: [{ card: U007, cores: 1, label: N007 }], hand: [GDUAL], reserve: 3 } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: sumSp("緑と極の軽減役"),
    ignore: ign("緑と極の軽減役"),
})
console.log("=== 007-3 動かない：緑と極の両方には数えない（リザーブ2個では召喚できない） ===")
scenario({
    name: "sd28-007-3-dual-short",
    start: { me: { ultimates: [{ card: U007, cores: 1, label: N007 }], hand: [GDUAL], reserve: 2 } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})
console.log("=== 007-3 動かない：相手の殻人のアルティメットには効かない（自分のアルティメットだけ） ===")
scenario({
    name: "sd28-007-3-opp",
    start: { me: { hand: [GSP3], reserve: 2 }, opp: { ultimates: [{ card: U007, cores: 1, label: "敵コガネ" }, { card: KARA_U, label: "敵殻人" }] } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})

// 007-4：【Uトリガー】Lv4『このアルティメットのアタック時』Uトリガーがヒットしたとき、相手のスピリット2体を疲労させる（コスト3 のため、コスト2以下がヒット）
const A3 = [{ card: foe(1000), label: "a" }, { card: foe(2000), label: "b" }, { card: foe(3000), label: "c" }]
const pk = (...names: string[]) => (t: ScenarioCtx): void => {
    for (const n of names) pickLabel(t, n)
}
console.log("=== 007-4 動く：Lv4 でアタックし、コスト2の札でヒット、相手の回復状態のスピリット2体を自分が選んで疲労 ===")
uScene({ ult: U007, name: N007, cores: 3, hitCost: 2, label: "hit", hit: true, interactive: true, opp: { spirits: A3 }, steps: pk("a", "b"), extra: [tired("相手", "a"), tired("相手", "b")] })
console.log("=== 007-4 動かない：コスト3の札ではヒットしない（同じはヒットしない） ===")
uScene({ ult: U007, name: N007, cores: 3, hitCost: 2, label: "miss", hit: false, interactive: true, opp: { spirits: A3 }, steps: pk("a", "b"), extra: [] })
console.log("=== 007-4 動かない：Lv3 では行わない（相手のデッキは動かない） ===")
uScene({ ult: U007, name: N007, cores: 1, hitCost: 2, label: "lv3", hit: true, interactive: true, noTrigger: true, opp: { spirits: A3 }, steps: pk("a", "b"), extra: [] })
console.log("=== 007-4 動かない：相手のスピリットが1体なら1体だけ疲労 ===")
uScene({ ult: U007, name: N007, cores: 3, hitCost: 2, label: "one", hit: true, interactive: true, opp: { spirits: [A3[0] as never] }, steps: pk("a"), extra: [tired("相手", "a")] })
console.log("=== 007-4 動かない：相手がアルティメットしかいなければ不発 ===")
uScene({ ult: U007, name: N007, cores: 3, hitCost: 2, label: "ult-only", hit: true, interactive: true, opp: { ultimates: [{ card: LOWU, label: "敵U" }] }, steps: pk("敵U"), extra: [] })
console.log("=== 007-4 動かない：相手のデッキが0枚ならヒットしない ===")
uScene({ ult: U007, name: N007, cores: 3, hitCost: 2, label: "empty", hit: true, interactive: true, opp: { deck: [], spirits: A3 }, steps: pk("a", "b"), extra: [] })

void [G3, KARA_SP, HAMU_SP, OTHER_SP, OTHER_U, VAN, R3, C001, BRAVE0, nm]

console.log("すべてのチェックに合格しました 🎉（part1129）")
