// smoke パート1123（SD26 赤 009・010・X02・011：処理順の表 SD26_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { assert, getCard } from "./helpers"
import {
    B3, B4, B5, BRAVE0, BRAVE3, C002, C006, C007, C009, C010, C011, CX02, FLAME, LOWU, N002, N006, N009, N010, N011, NBRAVE0, NOISE, NX02, OPP_U, R3, RED_NEXUS, RYU, SD19_U008, SD19_U009, SD19_U010, SD23_U008, SD25_U005, VAN, WGUN,
    ans, bpNow, cardPick, combineScenes, deckLines, foe, foeName, foeUlt, gone, newUnit, nm, pick, scenario, tired, top, verifyParts, verifySD26, yes, skip,
} from "./sd26red"
import type { ScenarioCtx } from "./sd26red"

console.log("=== 前提: カードの機械確認 ===")
verifySD26()
verifyParts()

const atkU = (t: ScenarioCtx, name: string): void => t.act("me", { type: "attack", instanceId: t.id(name) })

// ---- 009 火槍アルタイル（ブレイヴ・コスト2・Lv1＝1コア BP1000） ----
const ign9 = new RegExp(`リザーブ|トラッシュのコア|^自分\\.${N009}\\.`)
console.log("=== 009-1 動く：スピリット状態のメインステップ中は赤シンボル1つが加わり、コスト3の赤スピリットがリザーブ3で召喚できる（軽減1） ===")
scenario({
    name: "sd26-009-1-reduce",
    start: { me: { spirits: [{ card: C009 }], hand: [C002], reserve: 3 } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${nm(C002)} → なし`, `自分.${N002}.場所: なし → フィールド`],
    ignore: newUnit(N002, `^自分\\.${N002}\\.BP$|^自分\\.${N009}\\.`),
})
console.log("=== 009-1 動かない：この効果が無ければ軽減できず、同じリザーブ3では召喚できない（シンボルの無いブレイヴだけの場）")
scenario({
    name: "sd26-009-1-no-reduce",
    start: { me: { spirits: [{ card: BRAVE0 }], hand: [C002], reserve: 3 } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})
console.log("=== 009-1 動かない：アタックステップではシンボルが無く、ブロックされなくてもライフを減らせない ===")
scenario({
    name: "sd26-009-1-attack",
    start: { phase: "attack", me: { spirits: [{ card: C009 }] } },
    steps(t) {
        atkU(t, N009)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", N009)],
    ignore: NOISE,
})

console.log("=== 009-2 合体条件：コスト3以上のアルティメット ===")
combineScenes(
    C009,
    N009,
    [{ card: C006, name: N006, kind: "ultimate" }],
    [{ card: SD23_U008, name: "アルティメット・クレイオ", kind: "ultimate" }, { card: R3, name: "メタルバーン", kind: "spirit" }],
)

console.log("=== 009-3 動く：アルティメットに合体している間、メインステップは赤シンボル1つが加わり、軽減に使える ===")
scenario({
    name: "sd26-009-3-reduce",
    start: { me: { ultimates: [{ card: C006, cores: 1, brave: { card: C009 } }], hand: [C002], reserve: 3 } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${nm(C002)} → なし`, `自分.${N002}.場所: なし → フィールド`],
    ignore: newUnit(N002, `^自分\\.${N002}\\.BP$`),
})
console.log("=== 009-3 動かない：合体していなければ軽減できない ===")
scenario({
    name: "sd26-009-3-no-brave",
    start: { me: { ultimates: [{ card: C006, cores: 1 }], hand: [C002], reserve: 3 } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})
console.log("=== 009-3 動かない：アタックステップでは増えず、ライフは1しか減らない（極シンボル） ===")
scenario({
    name: "sd26-009-3-attack",
    start: { phase: "attack", me: { ultimates: [{ card: C006, cores: 1, brave: { card: C009 } }] }, opp: { deck: [] } },
    steps(t) {
        atkU(t, N006)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", N006), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

// ---- 010 炎星斧エルナト（ブレイヴ・コスト4・Lv1＝1コア BP3000） ----
// 010-1：召喚時（スピリット状態・合体のどちらでも）、トラッシュのコスト5以下の赤のアルティメットカード1枚を手札に戻す
const sum10 = (trash: string[], extra: Record<string, unknown> = {}) => ({ interactive: true, me: { hand: [C010], trash, ...extra } })
const ign10 = newUnit(N010, `^自分\\.${N010}\\.BP$`)
const summon10 = (t: ScenarioCtx): void => t.act("me", { type: "summon", handIndex: 0 })
console.log("=== 010-1 動く：コスト4と5の赤のアルティメットから自分が選んで（2枚目）手札に戻す ===")
scenario({
    name: "sd26-010-1-choose",
    start: sum10([SD19_U008, SD25_U005]),
    steps(t) {
        summon10(t)
        ans(t, cardPick(1))
    },
    expect: [`自分.手札: ${nm(C010)} → ${nm(SD25_U005)}`, `自分.トラッシュ: ${nm(SD19_U008, SD25_U005)} → ${nm(SD19_U008)}`, `自分.${N010}.場所: なし → フィールド`],
    ignore: ign10,
})
console.log("=== 010-1 動かない：コスト6の赤のアルティメット・赤でないアルティメット・スピリットカードは選べない（不発） ===")
scenario({
    name: "sd26-010-1-none",
    start: sum10([SD19_U010, SD23_U008, VAN]),
    steps: summon10,
    expect: [`自分.手札: ${nm(C010)} → なし`, `自分.${N010}.場所: なし → フィールド`],
    ignore: ign10,
})
console.log("=== 010-1 動かない：トラッシュが空なら不発 ===")
scenario({
    name: "sd26-010-1-empty",
    start: sum10([]),
    steps: summon10,
    expect: [`自分.手札: ${nm(C010)} → なし`, `自分.${N010}.場所: なし → フィールド`],
    ignore: ign10,
})
console.log("=== 010-1 動く：アルティメットに合体して召喚したときにも発揮する ===")
scenario({
    name: "sd26-010-1-combined",
    start: sum10([SD25_U005], { ultimates: [{ card: SD19_U008, cores: 1, label: "host" }] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0, braveTargetInstanceId: t.id("host") } as never)
    },
    expect: [`自分.手札: ${nm(C010)} → ${nm(SD25_U005)}`, `自分.トラッシュ: ${nm(SD25_U005)} → なし`, `自分.${N010}.場所: なし → 合体`],
    ignore: newUnit(N010, `^自分\\.${N010}\\.|^自分\\.host\\.(BP|コア)$`),
})

console.log("=== 010-2 合体条件：コスト3以上のスピリット/アルティメット ===")
combineScenes(
    C010,
    N010,
    [{ card: R3, name: "メタルバーン", kind: "spirit" }, { card: C006, name: N006, kind: "ultimate" }],
    [{ card: RYU, name: "ルーキー・リューマン", kind: "spirit" }, { card: SD23_U008, name: "アルティメット・クレイオ", kind: "ultimate" }],
)

// 010-3：【合体時】『このスピリット/アルティメットの合体アタック時』相手のネクサス1つを破壊する
const dstr = [`相手.トラッシュ: なし → ${nm(RED_NEXUS)}`]
const nexusGone = gone("相手", "集落", "ネクサス")
console.log("=== 010-3 動く：合体したスピリットの合体アタックで、相手のネクサス1つを破壊する ===")
scenario({
    name: "sd26-010-3-spirit",
    start: { phase: "attack", me: { spirits: [{ card: R3, label: "host", brave: { card: C010 } }] }, opp: { nexuses: [{ card: RED_NEXUS, cores: 0, label: "集落" }] } },
    steps: (t) => atkU(t, "host"),
    expect: [tired("自分", "host"), nexusGone, ...dstr],
    ignore: NOISE,
})
console.log("=== 010-3 動く：合体したアルティメットの合体アタックでも同じ ===")
scenario({
    name: "sd26-010-3-ult",
    start: { phase: "attack", me: { ultimates: [{ card: OPP_U, cores: 1, label: "host", brave: { card: C010 } }] }, opp: { nexuses: [{ card: RED_NEXUS, cores: 0, label: "集落" }] } },
    steps: (t) => atkU(t, "host"),
    expect: [tired("自分", "host"), nexusGone, ...dstr],
    ignore: NOISE,
})
console.log("=== 010-3 動く：ネクサスが2つなら自分が選んだ1つだけを破壊する ===")
scenario({
    name: "sd26-010-3-choose",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: R3, label: "host", brave: { card: C010 } }] }, opp: { nexuses: [{ card: RED_NEXUS, cores: 0, label: "集落" }, { card: RED_NEXUS, cores: 0, label: "集落2" }] } },
    steps(t) {
        atkU(t, "host")
        ans(t, pick(t, "集落2"))
    },
    expect: [tired("自分", "host"), gone("相手", "集落2", "ネクサス"), ...dstr],
    ignore: NOISE,
})
console.log("=== 010-3 動かない：合体していないアタックでは発揮しない ===")
scenario({
    name: "sd26-010-3-no-brave",
    start: { phase: "attack", me: { spirits: [{ card: R3, label: "host" }] }, opp: { nexuses: [{ card: RED_NEXUS, cores: 0, label: "集落" }] } },
    steps: (t) => atkU(t, "host"),
    expect: [tired("自分", "host")],
    ignore: NOISE,
})
console.log("=== 010-3 動かない：相手のネクサスがいなければ不発 ===")
scenario({
    name: "sd26-010-3-none",
    start: { phase: "attack", me: { spirits: [{ card: R3, label: "host", brave: { card: C010 } }] } },
    steps: (t) => atkU(t, "host"),
    expect: [tired("自分", "host")],
    ignore: NOISE,
})

// 010-4：【合体時】『このアルティメットの合体アタック時』Uトリガーがヒットしたとき、このアルティメットを BP+7000（そのバトルの間）
// ホストはドラグノ究極兵（Uトリガー Lv3・コスト5）。合体すると合計コスト9。BP の絶対値はブレイヴの BP の足し方に依らないよう、アタック前との差で見る
const u4 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ phase: "attack" as const, me, opp })
console.log("=== 010-4 動く：自分のアルティメットのUトリガーがヒット（コスト3の札）したら BP+7000。バトルが終われば戻る ===")
scenario({
    name: "sd26-010-4-hit",
    start: u4({ ultimates: [{ card: SD19_U009, cores: 1, brave: { card: C010 } }] }, { deck: top(B3) }),
    steps(t) {
        const b0 = bpNow(t, "自分.ドラグノ究極兵")
        atkU(t, "ドラグノ究極兵")
        t.closeFlash()
        assert(bpNow(t, "自分.ドラグノ究極兵") === b0 + 7000, "ヒットで BP+7000")
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", "ドラグノ究極兵"), ...deckLines(B3), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 010-4 動かない：ほかのアルティメットのUトリガーがヒットしても、合体した側は上がらない ===")
scenario({
    name: "sd26-010-4-other",
    start: u4({ ultimates: [{ card: SD19_U009, cores: 1, label: "攻撃U" }, { card: C006, cores: 1, label: "合体U", brave: { card: C010 } }] }, { deck: top(B3) }),
    steps(t) {
        const b0 = bpNow(t, "自分.合体U")
        atkU(t, "攻撃U")
        t.closeFlash()
        assert(bpNow(t, "自分.合体U") === b0, "合体した側は上がらない")
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", "攻撃U"), ...deckLines(B3), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 010-4 動かない：スピリットの合体では発揮しない（Uトリガーも行わない） ===")
scenario({
    name: "sd26-010-4-spirit",
    start: u4({ spirits: [{ card: R3, label: "host", brave: { card: C010 } }] }, { deck: top(B3) }),
    steps: (t) => atkU(t, "host"),
    expect: [tired("自分", "host")],
    ignore: NOISE,
})

// ---- X02 太陽神剣ソルキャリバー（ブレイヴ・コスト5・Lv1＝1コア BP4000） ----
console.log("=== X02-1 合体条件：コスト4以上のアルティメット ===")
combineScenes(
    CX02,
    NX02,
    [{ card: C007, name: "リューマン・スカイハイ", kind: "ultimate" }],
    [{ card: C006, name: N006, kind: "ultimate" }, { card: B5, name: "戦闘獣バン・ファロー", kind: "spirit" }],
)

// X02-2：【合体時】このブレイヴをコスト0として扱う。合体先のコストは増えない（ドラグノ究極兵のコスト5のまま）
const blockerFor = (bp: number) => ({ spirits: [{ card: foe(bp), label: "ブロッカー" }] })
console.log("=== X02-2 動く：合体してもコストは5のまま。コスト4の札でヒットし、相手は必ずブロックする ===")
scenario({
    name: "sd26-X02-2-hit",
    start: u4({ ultimates: [{ card: SD19_U009, cores: 1, brave: { card: CX02 } }] }, { deck: top(B4), ...blockerFor(5000) }),
    steps(t) {
        atkU(t, "ドラグノ究極兵")
        t.closeFlash()
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [tired("自分", "ドラグノ究極兵"), ...deckLines(B4, [foe(5000)]), gone("相手", "ブロッカー"), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== X02-2 動かない：コスト5の札はヒットしない（ブレイヴのコスト5を足していたらヒットしてしまう） ===")
scenario({
    name: "sd26-X02-2-miss",
    start: u4({ ultimates: [{ card: SD19_U009, cores: 1, brave: { card: CX02 } }] }, { deck: top(B5), ...blockerFor(5000) }),
    steps(t) {
        atkU(t, "ドラグノ究極兵")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", "ドラグノ究極兵"), ...deckLines(B5), "相手.ライフ: 5 → 3"],
    ignore: NOISE,
})

// X02-3：【合体時】『このアルティメットの合体アタック時』BP4000以下の相手のスピリット1体を破壊する
console.log("=== X02-3 動く：合体アルティメットの合体アタックで BP4000 の相手のスピリットを破壊する ===")
scenario({
    name: "sd26-X02-3-hit",
    start: u4({ ultimates: [{ card: OPP_U, cores: 1, label: "host", brave: { card: CX02 } }] }, { spirits: [{ card: foe(4000), label: "対象" }] }),
    steps: (t) => atkU(t, "host"),
    expect: [tired("自分", "host"), gone("相手", "対象"), `相手.トラッシュ: なし → ${foeName(4000)}`],
    ignore: NOISE,
})
console.log("=== X02-3 動かない：BP5000 しかいなければ不発 ===")
scenario({
    name: "sd26-X02-3-high",
    start: u4({ ultimates: [{ card: OPP_U, cores: 1, label: "host", brave: { card: CX02 } }] }, { spirits: [{ card: foe(5000), label: "対象" }] }),
    steps: (t) => atkU(t, "host"),
    expect: [tired("自分", "host")],
    ignore: NOISE,
})
console.log("=== X02-3 動かない：相手のアルティメットしかいなければ不発（「スピリット」に当たらない） ===")
scenario({
    name: "sd26-X02-3-ult",
    start: u4({ ultimates: [{ card: OPP_U, cores: 1, label: "host", brave: { card: CX02 } }] }, { ultimates: [{ card: foeUlt(1000), label: "相手のU" }] }),
    steps: (t) => atkU(t, "host"),
    expect: [tired("自分", "host")],
    ignore: NOISE,
})
// X02-4：【合体時】『このアルティメットの合体アタック時』Uトリガーがヒットしたとき、ヒットしたカードがアルティメットカードなら、相手の合体していないアルティメット1体を破壊する
const u9x2 = { ultimates: [{ card: SD19_U009, cores: 1, brave: { card: CX02 } }] }
console.log("=== X02-4 動く：アルティメットカードでヒットし、相手の合体していないアルティメットを破壊する（合体している側は選べない） ===")
scenario({
    name: "sd26-X02-4-hit",
    start: u4(u9x2, { deck: top(LOWU), ultimates: [{ card: foeUlt(3000), label: "裸" }, { card: SD19_U009, cores: 1, label: "合体済み", brave: { card: C009 } }] }),
    steps: (t) => atkU(t, "ドラグノ究極兵"),
    expect: [tired("自分", "ドラグノ究極兵"), ...deckLines(LOWU, [foeUlt(3000)]), gone("相手", "裸", "アルティメット")],
    ignore: NOISE,
})
console.log("=== X02-4 動かない：置いたカードがスピリットカードなら（ヒットしても）何も起きない ===")
scenario({
    name: "sd26-X02-4-spirit-card",
    start: u4(u9x2, { deck: top(B4), ultimates: [{ card: foeUlt(3000), label: "裸" }] }),
    steps: (t) => atkU(t, "ドラグノ究極兵"),
    expect: [tired("自分", "ドラグノ究極兵"), ...deckLines(B4)],
    ignore: NOISE,
})
console.log("=== X02-4 動かない：相手のアルティメットがすべて合体していれば不発 ===")
scenario({
    name: "sd26-X02-4-all-combined",
    start: u4(u9x2, { deck: top(LOWU), ultimates: [{ card: SD19_U009, cores: 1, label: "合体済み", brave: { card: C009 } }] }),
    steps: (t) => atkU(t, "ドラグノ究極兵"),
    expect: [tired("自分", "ドラグノ究極兵"), ...deckLines(LOWU)],
    ignore: NOISE,
})

// ---- 011 燃える竜人の聖地（ネクサス・コスト3・Lv1＝0コア／Lv2＝1コア） ----
// お互いのアタックステップ：名前に「リューマン」の自分のスピリット/アルティメットは、相手の効果で破壊されたとき、疲労状態でフィールドに残ることができる
const n11 = (cores: number, me: Record<string, unknown> = {}, opp: Record<string, unknown> = {}, hand: string[] = [FLAME]) => ({
    turn: "opp" as const,
    phase: "attack" as const,
    interactive: true,
    me: { nexuses: [{ card: C011, cores }], spirits: [{ card: RYU, label: "リューマン" }], ...me },
    opp: { hand, spirits: [{ card: foe(5000), label: "攻撃役" }], ...opp },
})
const flame = (t: ScenarioCtx, target: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.act("me", { type: "pass" })
    t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(target) })
}
const oppCast = [tired("相手", "攻撃役"), `相手.手札: ${nm(FLAME)} → なし`, `相手.トラッシュ: なし → ${nm(FLAME)}`]
console.log("=== 011-1 動く：相手のマジックで破壊された「リューマン」は、確認に答えると疲労状態で残る（Lv1） ===")
scenario({
    name: "sd26-011-1-remain",
    start: n11(0),
    steps(t) {
        flame(t, "リューマン")
        ans(t, { type: "resolveChoice", option: "復活させる" })
        t.closeFlash()
    },
    expect: [...oppCast, tired("自分", "リューマン")],
    ignore: NOISE,
})
console.log("=== 011-1 動く：Lv2 でも同じ ===")
scenario({
    name: "sd26-011-1-remain-lv2",
    start: n11(1),
    steps(t) {
        flame(t, "リューマン")
        ans(t, { type: "resolveChoice", option: "復活させる" })
        t.closeFlash()
    },
    expect: [...oppCast, tired("自分", "リューマン")],
    ignore: NOISE,
})
console.log("=== 011-1 動かない：残らないと答えれば破壊される ===")
scenario({
    name: "sd26-011-1-decline",
    start: n11(0),
    steps(t) {
        flame(t, "リューマン")
        ans(t, skip)
        t.closeFlash()
    },
    expect: [...oppCast, gone("自分", "リューマン"), "自分.トラッシュ: なし → ルーキー・リューマン"],
    ignore: NOISE,
})
console.log("=== 011-1 動かない：バトルの BP 比べで破壊されたときは残れない ===")
scenario({
    name: "sd26-011-1-battle",
    start: n11(0),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("リューマン") })
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), gone("自分", "リューマン"), "自分.トラッシュ: なし → ルーキー・リューマン"],
    ignore: NOISE,
})
console.log("=== 011-1 動かない：自分の効果での破壊では残れない ===")
scenario({
    name: "sd26-011-1-own-effect",
    start: n11(0, { hand: [FLAME] }, {}, []),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("リューマン") })
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), `自分.手札: ${nm(FLAME)} → なし`, gone("自分", "リューマン"), `自分.トラッシュ: なし → ${nm(FLAME, RYU)}`],
    ignore: NOISE,
})
console.log("=== 011-1 動かない：名前に「リューマン」が無いスピリットは残れない ===")
scenario({
    name: "sd26-011-1-other",
    start: n11(0, { spirits: [{ card: VAN, label: "他" }] }),
    steps(t) {
        flame(t, "他")
        t.closeFlash()
    },
    expect: [...oppCast, gone("自分", "他"), "自分.トラッシュ: なし → ロクケラトプス"],
    ignore: NOISE,
})

// 011-2：Lv2『自分のアタックステップ』自分の赤のスピリット/アルティメットすべてを BP+3000
const a11 = (cores: number) => ({
    me: { nexuses: [{ card: C011, cores }], spirits: [{ card: VAN, label: "赤味方" }, { card: WGUN, label: "白" }], ultimates: [{ card: LOWU, label: "赤U" }] },
    opp: { spirits: [{ card: foe(1000), label: "相手赤" }] },
})
console.log("=== 011-2 動く：Lv2 の自分のアタックステップに入ると、自分の赤のスピリット・アルティメットが BP+3000。白・相手は上がらない ===")
scenario({
    name: "sd26-011-2-lv2",
    start: a11(1),
    steps: (t) => t.act("me", { type: "nextPhase" }),
    expect: ["自分.赤味方.BP: 1000 → 4000", "自分.赤U.BP: 2000 → 5000"],
    ignore: NOISE,
})
console.log("=== 011-2 動かない：Lv1 では上がらない ===")
scenario({
    name: "sd26-011-2-lv1",
    start: a11(0),
    steps: (t) => t.act("me", { type: "nextPhase" }),
    expect: [],
    ignore: NOISE,
})

void [B3, BRAVE3, NBRAVE0, SD19_U010, getCard]
console.log("すべてのチェックに合格しました 🎉（part1123）")
