// smoke パート1104（SD22 緑 007・011：処理順の表 SD22_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
// 【神速】を持つ札は、場のクイック・モスキー（BS21-019）・レディバド・アルティメット・ティガルドを使う（印刷の【神速】を場でも「持つ」と読む＝表の「確かめたいこと」007-1）
import { scenario } from "./scenario"
import { C002, C007, N011, NOISE, SOKU, U008, VAN, ans, pick, verify, verifyParts, verifySD22 } from "./sd22green"

console.log("=== 前提: カードの機械確認 ===")
verifySD22()
verifyParts()

// 自分のアタック中のフラッシュで召喚する（アタック宣言の後、相手が先にパスする）
const ownAtkSummon = (t: import("./scenario").ScenarioCtx, n = 1): void => {
    t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
    t.act("opp", { type: "pass" })
    for (let i = 0; i < n; i++) {
        if (i > 0) t.act("opp", { type: "pass" })
        t.act("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    }
}
const ATK = [{ card: VAN, label: "攻撃役" }]
const ATKL = "自分.攻撃役.疲労: false → true"
// ---- 007-1 ----
const N7 = "グラディタイガー"
const MOSQ = "クイック・モスキー"
const ULT8 = "アルティメット・ティガルド"
console.log("=== 007-1 動く：自分のアタックステップに入ると、【神速】持ちの自分のスピリット・アルティメットが BP+3000。持たないもの・相手の【神速】持ちは変わらない ===")
scenario({
    name: "sd22-007-aura",
    start: { me: { spirits: [{ card: C007 }, { card: SOKU, label: "神速持ち" }, { card: VAN, label: "持たない" }], ultimates: [{ card: U008, cores: 1 }] }, opp: { spirits: [{ card: SOKU, label: "相手の神速" }] } },
    steps(t) {
        t.act("me", { type: "nextPhase" })
    },
    expect: ["自分.神速持ち.BP: 1000 → 4000", `自分.${ULT8}.BP: 5000 → 8000`],
})
console.log("=== 007-1 動かない：相手のアタックステップでは働かない ===")
scenario({
    name: "sd22-007-aura-opp-turn",
    start: { turn: "opp", me: { spirits: [{ card: C007 }, { card: SOKU, label: "神速持ち" }] } },
    steps(t) {
        t.act("opp", { type: "nextPhase" })
    },
    expect: [],
})
console.log("=== 007-1 動く：解決後に（フラッシュ【神速】で）出た【神速】持ちにも効く ===")
scenario({
    name: "sd22-007-aura-later",
    start: { phase: "attack", me: { hand: [SOKU], spirits: [{ card: C007 }, ...ATK] } },
    steps: ownAtkSummon,
    expect: [ATKL, "自分.手札: クイック・モスキー → なし", `自分.${MOSQ}.場所: なし → フィールド`, `自分.${MOSQ}.疲労: なし → false`, `自分.${MOSQ}.コア: なし → 1`, `自分.${MOSQ}.Lv: なし → 1`, `自分.${MOSQ}.BP: なし → 4000`],
    ignore: NOISE,
})

// ---- 007-2 ----
const atk7 = (t: import("./scenario").ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(N7) })
    t.closeFlash()
}
const T7 = `自分.${N7}.疲労: false → true`
// 007-1 でアタックステップは BP+3000 済み（start が attack）。モスキーは 1 → 2 個で Lv2（BP 2000+3000）
const MOSQ_UP = (l: string) => [`自分.${l}.コア: 1 → 2`, `自分.${l}.Lv: 1 → 2`, `自分.${l}.BP: 4000 → 5000`]
const ULT_UP = (l: string) => [`自分.${l}.コア: 1 → 2`]
console.log("=== 007-2 動く：Lv2 のアタック時、【神速】持ちの2体（アルティメットも選べる）に1個ずつ。3体目には置かれない ===")
scenario({
    name: "sd22-007-attack-two",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C007, cores: 3 }, { card: SOKU, label: "A" }, { card: SOKU, label: "C" }], ultimates: [{ card: U008, cores: 1, label: "B" }] } },
    steps(t) {
        atk7(t)
        ans(t, pick(t, "A"))
        ans(t, pick(t, "B"))
    },
    expect: [T7, ...MOSQ_UP("A"), ...ULT_UP("B")],
})
console.log("=== 007-2 動かない：【神速】持ちが1体だけなら1個だけ ===")
scenario({
    name: "sd22-007-attack-one",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C007, cores: 3 }, { card: SOKU, label: "A" }, { card: VAN, label: "持たない" }] } },
    steps(t) {
        atk7(t)
        ans(t, pick(t, "A"))
    },
    expect: [T7, ...MOSQ_UP("A")],
})
console.log("=== 007-2 動かない：【神速】持ちがいなければ不発 ===")
scenario({
    name: "sd22-007-attack-none",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C007, cores: 3 }, { card: VAN, label: "持たない" }] } },
    steps: atk7,
    expect: [T7],
})
console.log("=== 007-2 動かない：Lv1 のアタックでは置かれない ===")
scenario({
    name: "sd22-007-attack-lv1",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C007, cores: 1 }, { card: SOKU, label: "A" }] } },
    steps: atk7,
    expect: [T7],
})

// ---- 011 ----
const OPPATK = { spirits: [{ card: VAN, label: "攻撃役" }] }
const bornM = (bp: number, cores: number, lv: number, hand = MOSQ, name = MOSQ): string[] => [
    `自分.手札: ${hand} → なし`, `自分.${name}.場所: なし → フィールド`, `自分.${name}.疲労: なし → false`,
    `自分.${name}.コア: なし → ${cores}`, `自分.${name}.Lv: なし → ${lv}`, `自分.${name}.BP: なし → ${bp}`,
]
const nex = (cores: number, label = "ネクサス") => ({ card: N011, cores, label })
console.log("=== 011-1 動く：自分のアタックステップの【神速】召喚で、そのスピリットが BP+4000（Lv1） ===")
scenario({
    name: "sd22-011-own-step",
    start: { phase: "attack", me: { hand: [SOKU], nexuses: [nex(0)], spirits: ATK } },
    steps: ownAtkSummon,
    expect: [ATKL, ...bornM(5000, 1, 1)],
    ignore: NOISE,
})
console.log("=== 011-1 動く：相手のアタックステップのフラッシュでも ===")
scenario({
    name: "sd22-011-opp-step",
    start: { turn: "opp", phase: "attack", me: { hand: [SOKU], nexuses: [nex(0)] }, opp: OPPATK },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    },
    expect: [...bornM(5000, 1, 1), "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 011-1 動かない：メインステップでの召喚では発揮しない ===")
scenario({
    name: "sd22-011-main",
    start: { me: { hand: [SOKU], nexuses: [nex(1)] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: bornM(1000, 1, 1),
    ignore: NOISE,
})
console.log("=== 011-1 動かない：相手の【神速】持ちの召喚では+されない ===")
scenario({
    name: "sd22-011-opp-soku",
    start: { phase: "attack", me: { nexuses: [nex(0)], spirits: [{ card: VAN, label: "攻撃役" }] }, opp: { hand: [SOKU] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    },
    expect: ["自分.攻撃役.疲労: false → true", "相手.手札: クイック・モスキー → なし", `相手.${MOSQ}.場所: なし → フィールド`, `相手.${MOSQ}.疲労: なし → false`, `相手.${MOSQ}.コア: なし → 1`, `相手.${MOSQ}.Lv: なし → 1`, `相手.${MOSQ}.BP: なし → 1000`],
    ignore: NOISE,
})

console.log("=== 011-2 動く：Lv2 で【神速】召喚すると、ボイドから1個がそのスピリットに置かれる（Lv2 BP2000+4000） ===")
scenario({
    name: "sd22-011-core-lv2",
    start: { phase: "attack", me: { hand: [SOKU], nexuses: [nex(1)], spirits: ATK } },
    steps: ownAtkSummon,
    expect: [ATKL, ...bornM(6000, 2, 2)],
    ignore: NOISE,
})
console.log("=== 011-2 動かない：Lv1 では置かれない（上の 011-1 の場面で コア1・Lv1 のまま） ===")
console.log("=== 011-2 動かない：同じターンの2体目の【神速】召喚には置かれない（1体目だけ コア2） ===")
scenario({
    name: "sd22-011-core-once",
    start: { phase: "attack", me: { hand: [SOKU, C002], nexuses: [nex(1)], spirits: ATK } },
    steps: (t) => ownAtkSummon(t, 2),
    expect: [ATKL, ...bornM(6000, 2, 2).filter((l) => !l.startsWith("自分.手札")), "自分.手札: クイック・モスキー、レディバド → なし", "自分.レディバド.場所: なし → フィールド", "自分.レディバド.疲労: なし → false", "自分.レディバド.コア: なし → 1", "自分.レディバド.Lv: なし → 1", "自分.レディバド.BP: なし → 6000"],
    ignore: NOISE,
})
console.log("=== 011-2 動かない：同名のネクサス2枚（Lv2）があってもコアは1個だけ（Q24182。BP+4000 は2枚ぶん入る） ===")
scenario({
    name: "sd22-011-core-two-nexus",
    start: { phase: "attack", me: { hand: [SOKU], nexuses: [nex(1, "A"), nex(1, "B")], spirits: ATK } },
    steps: ownAtkSummon,
    expect: [ATKL, ...bornM(10000, 2, 2)],
    ignore: NOISE,
})
console.log("すべてのチェックに合格しました 🎉（part1104）")
