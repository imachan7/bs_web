// smoke パート1092（SD19 赤 011・012 ネクサス：処理順の表 SD19_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { MAGIC_FLASH_DESTROY } from "./sd24blue"
import { LOWU, MEGA, N011, N012, NOISE, OPP_U, R3, R4, TORN, VAN, WGUN, nm, verify, verifySD19 } from "./sd19red"

const BLUE_NEXUS = "BS06-089" // 鎖縛の武舞台（青ネクサス・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    verifySD19()
    verify(BLUE_NEXUS, "鎖縛の武舞台", "nexus", 3, "blue")
    verify(MAGIC_FLASH_DESTROY, "フレイムサイクロン", "magic", 5, "red")
    verify(WGUN, "バーサーカー・ガン", "spirit", 1, "white")
}
// ネクサスの Lv：狩る者の集落 は 0コア＝Lv1・2コア＝Lv2。赤き黎明の空 は 0コア＝Lv1・1コア＝Lv2

// ---- 011-1 ----
const nextToAttack = (t: ScenarioCtx): void => t.act("me", { type: "nextPhase" })
const BOARD011 = (cores: number) => ({
    me: { nexuses: [{ card: N011, cores }], spirits: [{ card: VAN }, { card: WGUN }], ultimates: [{ card: OPP_U }] },
    opp: { spirits: [{ card: R3 }] },
})

console.log("=== 011-1 動く：アタックステップに入ると、自分の赤のスピリットと赤のアルティメットが+2000（Lv2） ===")
scenario({
    name: "sd19-011-1-lv2",
    start: BOARD011(2),
    steps: nextToAttack,
    expect: ["自分.ロクケラトプス.BP: 1000 → 3000", "自分.アルティメット・ゴラドン.BP: 6000 → 8000"],
    ignore: NOISE,
})

console.log("=== 011-1 動く：Lv1（0コア）でも同じ。白のスピリットと相手の赤のスピリットは+2000にならない ===")
scenario({
    name: "sd19-011-1-lv1",
    start: BOARD011(0),
    steps: nextToAttack,
    expect: ["自分.ロクケラトプス.BP: 1000 → 3000", "自分.アルティメット・ゴラドン.BP: 6000 → 8000"],
    ignore: NOISE,
})

console.log("=== 011-1 動かない：メインステップでは+2000にならない ===")
scenario({
    name: "sd19-011-1-main",
    start: BOARD011(2),
    steps() {},
    expect: [],
    ignore: NOISE,
})

console.log("=== 011-1 動かない：相手のアタックステップ（自分のアタックステップではない）では+2000にならない ===")
scenario({
    name: "sd19-011-1-opp-step",
    start: { turn: "opp", phase: "attack", ...BOARD011(2) },
    steps() {},
    expect: [],
    ignore: NOISE,
})

// ---- 011-2 ----
// 相手（TORN＝BP9000が攻撃役）のアタックを自分が受けてライフが減る。target は相手の場にいる2体目
const oppAttackTakeLife = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
const BOARD011_2 = (o: { cores: number; ult: boolean; second: { card: string; cores: number } }) => ({
    turn: "opp" as const,
    phase: "attack" as const,
    me: { nexuses: [{ card: N011, cores: o.cores }], ultimates: o.ult ? [{ card: OPP_U }] : [] },
    opp: { spirits: [{ card: TORN, cores: 3, label: "攻撃役" }, { card: o.second.card, cores: o.second.cores, label: "二体目" }] },
})
const LIFE = ["自分.ライフ: 5 → 4", "相手.攻撃役.疲労: false → true"]
const DESTROYED = (name: string) => ["相手.二体目.場所: フィールド → なし", `相手.トラッシュ: なし → ${name}`]

console.log("=== 011-2 動く：Lv2、相手のアタックでライフが減り、BP4000以下の相手のスピリット1体を破壊する ===")
scenario({
    name: "sd19-011-2-bp4000",
    start: BOARD011_2({ cores: 2, ult: false, second: { card: R4, cores: 2 } }),
    steps: oppAttackTakeLife,
    expect: [...LIFE, ...DESTROYED("ワイアーム")],
    ignore: NOISE,
})

console.log("=== 011-2 動く：自分のアルティメットがいればかわりにBP5000以下（BP5000の相手のスピリット）を破壊する ===")
scenario({
    name: "sd19-011-2-bp5000-ult",
    start: BOARD011_2({ cores: 2, ult: true, second: { card: MEGA, cores: 1 } }),
    steps: oppAttackTakeLife,
    expect: [...LIFE, ...DESTROYED("城塞龍メガロン")],
    ignore: NOISE,
})

console.log("=== 011-2 動かない：アルティメットがいなければBP5000の相手のスピリットは破壊できない（不発） ===")
scenario({
    name: "sd19-011-2-bp5000-no-ult",
    start: BOARD011_2({ cores: 2, ult: false, second: { card: MEGA, cores: 1 } }),
    steps: oppAttackTakeLife,
    expect: LIFE,
    ignore: NOISE,
})

console.log("=== 011-2 動かない：Lv1（0コア）では発揮しない ===")
scenario({
    name: "sd19-011-2-lv1",
    start: BOARD011_2({ cores: 0, ult: false, second: { card: R4, cores: 2 } }),
    steps: oppAttackTakeLife,
    expect: LIFE,
    ignore: NOISE,
})

console.log("=== 011-2 動かない：ブロックしてライフが減らなければ発揮しない ===")
scenario({
    name: "sd19-011-2-blocked",
    start: { ...BOARD011_2({ cores: 2, ult: false, second: { card: R4, cores: 2 } }), me: { nexuses: [{ card: N011, cores: 2 }], spirits: [{ card: VAN }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("ロクケラトプス") })
        t.closeFlash()
    },
    expect: ["相手.攻撃役.疲労: false → true", "自分.ロクケラトプス.場所: フィールド → なし", "自分.トラッシュ: なし → ロクケラトプス"],
    ignore: NOISE,
})

console.log("=== 011-2 動かない：相手のアルティメット（BP2000）しかいなければ不発（アルティメットは選べない） ===")
scenario({
    name: "sd19-011-2-opp-ult-only",
    start: { turn: "opp", phase: "attack", me: { nexuses: [{ card: N011, cores: 2 }], ultimates: [{ card: OPP_U }] }, opp: { ultimates: [{ card: LOWU, label: "攻撃役" }] } },
    steps: oppAttackTakeLife,
    expect: LIFE,
    ignore: NOISE,
})

// ---- 012-1 ----
const ult = "アルティメット・ゴラドン"
const draw1 = ["自分.デッキ枚数: 40 → 39", `自分.手札: なし → ${nm(VAN)}`]

console.log("=== 012-1 動く：そのターンの最初のアタックが自分のアルティメットなら1枚引く ===")
scenario({
    name: "sd19-012-1-ult-first",
    start: { phase: "attack", me: { nexuses: [{ card: N012, cores: 0 }], ultimates: [{ card: OPP_U }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ult) })
    },
    expect: [`自分.${ult}.疲労: false → true`, ...draw1],
    ignore: NOISE,
})

console.log("=== 012-1 動く：同じネクサスが2つあれば2枚引く ===")
scenario({
    name: "sd19-012-1-two-nexus",
    start: { phase: "attack", me: { nexuses: [{ card: N012, cores: 0, label: "黎明A" }, { card: N012, cores: 0, label: "黎明B" }], ultimates: [{ card: OPP_U }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ult) })
    },
    expect: [`自分.${ult}.疲労: false → true`, "自分.デッキ枚数: 40 → 38", `自分.手札: なし → ${nm(VAN, VAN)}`],
    ignore: NOISE,
})

console.log("=== 012-1 動かない：最初のアタックが自分のスピリットなら、あとのアルティメットのアタックでも引かない ===")
scenario({
    name: "sd19-012-1-spirit-first",
    start: { phase: "attack", me: { nexuses: [{ card: N012, cores: 0 }], spirits: [{ card: VAN }], ultimates: [{ card: OPP_U }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ロクケラトプス") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        t.act("me", { type: "attack", instanceId: t.id(ult) })
    },
    expect: ["自分.ロクケラトプス.疲労: false → true", `自分.${ult}.疲労: false → true`, "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})

console.log("=== 012-1 動かない：最初のアタックが自分のスピリットなら引かない ===")
scenario({
    name: "sd19-012-1-spirit-only",
    start: { phase: "attack", me: { nexuses: [{ card: N012, cores: 0 }], spirits: [{ card: VAN }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ロクケラトプス") })
    },
    expect: ["自分.ロクケラトプス.疲労: false → true"],
    ignore: NOISE,
})

// ---- 012-2 ----
const MYSPIRIT = { card: VAN, cores: 3 } // Lv3 BP4000
const oppBlock = (t: ScenarioCtx, blocker: string): void => {
    t.act("me", { type: "attack", instanceId: t.id("ロクケラトプス") })
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id(blocker) })
    t.closeFlash()
}
const SPIRIT012 = ["自分.ロクケラトプス.疲労: false → true"]

console.log("=== 012-2 動く：Lv2、自分のアタックで相手のスピリットがBP比べで破壊され、相手のネクサス1つを破壊する ===")
scenario({
    name: "sd19-012-2-bp-destroy",
    start: { phase: "attack", me: { nexuses: [{ card: N012, cores: 1 }], spirits: [MYSPIRIT] }, opp: { spirits: [{ card: R3, label: "ブロッカー" }], nexuses: [{ card: BLUE_NEXUS, cores: 0 }] } },
    steps(t) {
        oppBlock(t, "ブロッカー")
    },
    expect: [...SPIRIT012, "相手.ブロッカー.場所: フィールド → なし", "相手.鎖縛の武舞台.場所: ネクサス → なし", `相手.トラッシュ: なし → ${nm(R3, BLUE_NEXUS)}`],
    ignore: NOISE,
})

console.log("=== 012-2 動かない：Lv1（0コア）では発揮しない ===")
scenario({
    name: "sd19-012-2-lv1",
    start: { phase: "attack", me: { nexuses: [{ card: N012, cores: 0 }], spirits: [MYSPIRIT] }, opp: { spirits: [{ card: R3, label: "ブロッカー" }], nexuses: [{ card: BLUE_NEXUS, cores: 0 }] } },
    steps(t) {
        oppBlock(t, "ブロッカー")
    },
    expect: [...SPIRIT012, "相手.ブロッカー.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(R3)}`],
    ignore: NOISE,
})

console.log("=== 012-2 動かない：自分の効果（マジック）で破壊されたときは誘発しない ===")
scenario({
    name: "sd19-012-2-magic",
    start: { phase: "attack", me: { nexuses: [{ card: N012, cores: 1 }], spirits: [{ card: VAN }], hand: [MAGIC_FLASH_DESTROY] }, opp: { spirits: [{ card: R3 }], nexuses: [{ card: BLUE_NEXUS, cores: 0 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ロクケラトプス") })
        t.act("opp", { type: "pass" }) // 防御側が先に譲る
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [...SPIRIT012, "自分.手札: フレイムサイクロン → なし", "相手.メタルバーン.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(R3)}`, `自分.トラッシュ: なし → ${nm(MAGIC_FLASH_DESTROY)}`],
    ignore: NOISE,
})

console.log("=== 012-2 動かない：相手のアルティメットがBP比べで破壊されても誘発しない ===")
scenario({
    name: "sd19-012-2-opp-ult",
    start: { phase: "attack", me: { nexuses: [{ card: N012, cores: 1 }], spirits: [MYSPIRIT] }, opp: { ultimates: [{ card: LOWU, label: "ブロッカー" }], nexuses: [{ card: BLUE_NEXUS, cores: 0 }] } },
    steps(t) {
        oppBlock(t, "ブロッカー")
    },
    expect: [...SPIRIT012, "相手.ブロッカー.場所: アルティメット → なし", `相手.トラッシュ: なし → ${nm(LOWU)}`],
    ignore: NOISE,
})

console.log("すべてのチェックに合格しました 🎉（part1092）")
