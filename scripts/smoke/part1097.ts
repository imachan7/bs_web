// smoke パート1097（SD20 白 011・012 ネクサス：処理順の表 SD20_PLAN_white.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { NEXUS, SELF_DESTROY, ans } from "./sd24blue"
import { MEGA, OPP_U, R4, tryAns } from "./sd19red"
import { C001, N011, N012, NOISE, U008, VAN, nm, pick, verify, verifySD20 } from "./sd20white"

const DRAGHOWL = "BS09-084" // ドラゴニックハウル（青マジック・コスト6・フラッシュ：自分のデッキの上1枚を破棄し、同じコストの相手のスピリットすべてを破壊）
const ELIM = "BS09-070" // エリミネイション（紫マジック・コスト3・フラッシュ：自分のスピリットのコア1個を捨てることで、相手は相手のスピリットのコア1個をトラッシュへ）
console.log("=== 前提: カードの機械確認 ===")
{
    verifySD20()
    verify(NEXUS, "鎖縛の武舞台", "nexus", 3, "blue")
    verify(SELF_DESTROY, "ライフチェイン", "magic", 5, "green")
    verify(DRAGHOWL, "ドラゴニックハウル", "magic", 6, "blue")
    verify(ELIM, "エリミネイション", "magic", 3, "purple")
    verify(MEGA, "城塞龍メガロン", "spirit", 5, "red")
    verify(OPP_U, "アルティメット・ゴラドン", "ultimate", 4, "red")
}

// ---- 011-1 ----
const NX = "ローガルド北方指令部"
const BASE011 = (turn: "me" | "opp", cores: number) => ({
    turn,
    me: { nexuses: [{ card: N011, cores }], spirits: [{ card: C001 }, { card: VAN }], ultimates: [{ card: U008, cores: 1 }] },
    opp: { spirits: [{ card: C001, label: "相手の白" }] },
})
const ignN = new RegExp(`${NOISE.source}|^自分\\.${NX}\\.`)
console.log("=== 011-1 動く：相手のアタックステップに入ると、自分の白のスピリットと白のアルティメットが BP+2000（赤のスピリットは付かない・相手の白も付かない） ===")
scenario({
    name: "sd20-011-bp",
    start: BASE011("opp", 0),
    steps(t) {
        t.act("opp", { type: "nextPhase" })
    },
    expect: ["自分.ミサイルモービル.BP: 1000 → 3000", "自分.アルティメットキャノン・ベル.BP: 7000 → 9000"],
    ignore: ignN,
})
console.log("=== 011-1 動く：Lv2（コア1）でも同じ ===")
scenario({
    name: "sd20-011-bp-lv2",
    start: BASE011("opp", 1),
    steps(t) {
        t.act("opp", { type: "nextPhase" })
    },
    expect: ["自分.ミサイルモービル.BP: 1000 → 3000", "自分.アルティメットキャノン・ベル.BP: 7000 → 9000"],
    ignore: ignN,
})
console.log("=== 011-1 動かない：自分のアタックステップでは付かない ===")
scenario({
    name: "sd20-011-own-attack-step",
    start: BASE011("me", 0),
    steps(t) {
        t.act("me", { type: "nextPhase" })
    },
    expect: [],
    ignore: ignN,
})
console.log("=== 011-1 動かない：相手のメインステップの間は付かない（ステップに入るまで変化なし） ===")
scenario({
    name: "sd20-011-opp-main",
    start: BASE011("opp", 0),
    steps() {},
    expect: [],
    ignore: ignN,
})

// ---- 011-2 ----
// 場面は組めなかった：『相手のアルティメットの効果で自分のライフが2以上減る』カードも、同じアルティメットが同じターンに2回減らす場面も手元のカードに無く、
// 「1しか減らない」を観測できる盤面にならない（報告に理由を書く）

// ---- 012 ----
const ign012 = new RegExp(`${NOISE.source}|^相手\\.鎖縛の武舞台\\.(疲労|コア|Lv|BP)$`)
const oppAtk = (t: ScenarioCtx, label: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id(label) })
    t.closeFlash()
}
const BLOCKER_DIES = ["自分.防御役.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(VAN)}`, "相手.攻撃役.疲労: false → true"]
const START012 = (cores: number, opp: Record<string, unknown>) => ({
    turn: "opp" as const,
    phase: "attack" as const,
    interactive: true,
    me: { nexuses: [{ card: N012, cores }], spirits: [{ card: VAN, label: "防御役" }] },
    opp,
})
const blockAndDie = (t: ScenarioCtx): void => {
    oppAtk(t, "攻撃役")
    t.act("me", { type: "block", instanceId: t.id("防御役") })
    t.closeFlash()
}
const ANSWER = (t: ScenarioCtx): void => {
    for (let i = 0; i < 2; i++) tryAns(t, pick(t, "戻すネクサス"), pick(t, "戻すスピリット"))
}

console.log("=== 012-1 動く：相手のスピリットとのBP比較で自分のスピリットが破壊され、相手のネクサス1つが手札に戻る（戻すのは自分が選ぶ） ===")
scenario({
    name: "sd20-012-battle",
    start: START012(0, { spirits: [{ card: MEGA, label: "攻撃役" }], nexuses: [{ card: NEXUS, cores: 0, label: "戻すネクサス" }, { card: NEXUS, cores: 0, label: "残すネクサス" }] }),
    steps(t) {
        blockAndDie(t)
        ANSWER(t)
    },
    expect: [...BLOCKER_DIES, "相手.戻すネクサス.場所: ネクサス → なし", "相手.手札: なし → 鎖縛の武舞台"],
    ignore: NOISE,
})
console.log("=== 012-1 動く：相手のアルティメットとのBP比較で破壊されても戻る ===")
scenario({
    name: "sd20-012-battle-ult",
    start: START012(0, { ultimates: [{ card: OPP_U, label: "攻撃役" }], nexuses: [{ card: NEXUS, cores: 0, label: "戻すネクサス" }] }),
    steps(t) {
        blockAndDie(t)
        ANSWER(t)
    },
    expect: [...BLOCKER_DIES, "相手.戻すネクサス.場所: ネクサス → なし", "相手.手札: なし → 鎖縛の武舞台"],
    ignore: NOISE,
})
console.log("=== 012-1 動く：相手の効果（ドラゴニックハウル）で自分のスピリット2体が同時に破壊されても、誘発は1回（ネクサス1つだけ戻る） ===")
scenario({
    name: "sd20-012-effect-two-at-once",
    start: {
        turn: "opp",
        interactive: true,
        me: { nexuses: [{ card: N012, cores: 0 }], spirits: [{ card: VAN, label: "A" }, { card: VAN, label: "B" }] },
        opp: { hand: [DRAGHOWL], nexuses: [{ card: NEXUS, cores: 0, label: "戻すネクサス" }, { card: NEXUS, cores: 0, label: "残すネクサス" }] },
    },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash" })
        ANSWER(t)
    },
    expect: [
        "自分.A.場所: フィールド → なし",
        "自分.B.場所: フィールド → なし",
        `自分.トラッシュ: なし → ${nm(VAN, VAN)}`,
        "相手.戻すネクサス.場所: ネクサス → なし",
        "相手.手札: ドラゴニックハウル → 鎖縛の武舞台",
        "相手.デッキ枚数: 40 → 39",
        `相手.トラッシュ: なし → ${nm(DRAGHOWL, VAN)}`,
    ],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：自分の効果（ライフチェイン）で自分のスピリットを破壊しても誘発しない ===")
scenario({
    name: "sd20-012-own-effect",
    start: { me: { nexuses: [{ card: N012, cores: 0 }], spirits: [{ card: VAN, label: "防御役" }], hand: [SELF_DESTROY] }, opp: { nexuses: [{ card: NEXUS, cores: 0, label: "戻すネクサス" }] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["自分.防御役.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(VAN, SELF_DESTROY)}`, "自分.手札: ライフチェイン → なし"],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：相手にネクサスがいなければ不発（破壊だけが起きる） ===")
scenario({
    name: "sd20-012-no-nexus",
    start: START012(0, { spirits: [{ card: MEGA, label: "攻撃役" }] }),
    steps: blockAndDie,
    expect: BLOCKER_DIES,
    ignore: NOISE,
})
console.log("=== 012-1 動かない：相手の効果でコアを外されて自分のスピリットが「消滅」しても誘発しない（消滅は破壊ではない） ===")
scenario({
    name: "sd20-012-vanish",
    start: {
        turn: "opp",
        interactive: true,
        me: { nexuses: [{ card: N012, cores: 0 }], spirits: [{ card: VAN, cores: 1, label: "消える" }] },
        opp: { hand: [ELIM], spirits: [{ card: VAN, cores: 2, label: "コア役" }], nexuses: [{ card: NEXUS, cores: 0, label: "戻すネクサス" }] },
    },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash" })
        tryAns(t, pick(t, "コア役"), pick(t, "消える"))
        tryAns(t, pick(t, "消える"), pick(t, "コア役"))
        ANSWER(t)
    },
    expect: [
        "自分.消える.場所: フィールド → なし",
        `自分.トラッシュ: なし → ${nm(VAN)}`,
        "相手.コア役.コア: 2 → 1",
        "相手.手札: エリミネイション → なし",
        `相手.トラッシュ: なし → ${nm(ELIM)}`,
    ],
    ignore: new RegExp(`${NOISE.source}|^相手\\.コア役\\.(Lv|BP)$`),
})
console.log("=== 012-1 動かない：Lv1 でも同じく誘発する（Lv1 の場面は上のコア0＝Lv1 の場面）。Lv2 では相手のスピリットも戻る ===")
scenario({
    name: "sd20-012-lv2-attack-step",
    start: START012(1, {
        spirits: [{ card: MEGA, label: "攻撃役" }, { card: R4, cores: 2, label: "戻すスピリット" }],
        nexuses: [{ card: NEXUS, cores: 0, label: "戻すネクサス" }],
    }),
    steps(t) {
        blockAndDie(t)
        ANSWER(t)
    },
    expect: [...BLOCKER_DIES, "相手.戻すネクサス.場所: ネクサス → なし", "相手.戻すスピリット.場所: フィールド → なし", `相手.手札: なし → ${nm(NEXUS, R4)}`],
    ignore: NOISE,
})
console.log("=== 012-2 動かない：Lv1（コア0）ではネクサスだけ戻る（スピリットは戻らない） ===")
scenario({
    name: "sd20-012-lv1-no-spirit",
    start: START012(0, {
        spirits: [{ card: MEGA, label: "攻撃役" }, { card: R4, cores: 2, label: "戻すスピリット" }],
        nexuses: [{ card: NEXUS, cores: 0, label: "戻すネクサス" }],
    }),
    steps(t) {
        blockAndDie(t)
        ANSWER(t)
    },
    expect: [...BLOCKER_DIES, "相手.戻すネクサス.場所: ネクサス → なし", "相手.手札: なし → 鎖縛の武舞台"],
    ignore: NOISE,
})
console.log("=== 012-2 動かない：相手の場にアルティメットしかスピリット側にいなければ不発（ネクサスだけ戻る） ===")
scenario({
    name: "sd20-012-lv2-only-ult",
    start: START012(1, { ultimates: [{ card: OPP_U, label: "攻撃役" }], nexuses: [{ card: NEXUS, cores: 0, label: "戻すネクサス" }] }),
    steps(t) {
        blockAndDie(t)
        ANSWER(t)
    },
    expect: [...BLOCKER_DIES, "相手.戻すネクサス.場所: ネクサス → なし", "相手.手札: なし → 鎖縛の武舞台"],
    ignore: NOISE,
})
console.log("=== 012-2 動かない：自分のアタックステップ中の破壊では、ネクサスだけ戻る（スピリットは戻らない） ===")
scenario({
    name: "sd20-012-lv2-own-attack-step",
    start: {
        phase: "attack",
        interactive: true,
        me: { nexuses: [{ card: N012, cores: 1 }], spirits: [{ card: VAN, label: "防御役" }] },
        opp: { spirits: [{ card: MEGA, label: "ブロッカー" }, { card: R4, cores: 2, label: "戻すスピリット" }], nexuses: [{ card: NEXUS, cores: 0, label: "戻すネクサス" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("防御役") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
        ANSWER(t)
    },
    expect: ["自分.防御役.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(VAN)}`, "相手.ブロッカー.疲労: false → true", "相手.戻すネクサス.場所: ネクサス → なし", "相手.手札: なし → 鎖縛の武舞台"],
    ignore: NOISE,
})
console.log("すべてのチェックに合格しました 🎉（part1097）")
