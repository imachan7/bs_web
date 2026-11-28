// smoke パート1089（SD19 赤 006・007 スピリットと 013 マジック：処理順の表 SD19_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { ans } from "./sd24blue"
import { C006, C007, LOWU, M013, MEGA, NOISE, OPP_U, R3, R4, RATA, VAN, nm, verify, verifySD19 } from "./sd19red"

const NEXUS = "BS06-089" // 鎖縛の武舞台（青ネクサス・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    verifySD19()
    verify(NEXUS, "鎖縛の武舞台", "nexus", 3, "blue")
    verify(R3, "メタルバーン", "spirit", 3, "red")
    verify(RATA, "ラタトスカ", "spirit", 1, "white")
}
const draw = (n: number): string => nm(...Array.from({ length: n }, () => VAN))

// ---- 006-1 ----
const ign006 = new RegExp(`${NOISE.source}|^自分\\.ドラゴナイト\\.(疲労|コア|Lv|BP)$`)
const summon006 = (t: ScenarioCtx): void => t.act("me", { type: "summon", handIndex: 0 })
const HEAD006 = ["自分.手札: ドラゴナイト → なし", "自分.ドラゴナイト.場所: なし → フィールド"]
const TWO_NEXUS = [{ card: NEXUS, cores: 0, label: "ネクサスA" }, { card: NEXUS, cores: 0, label: "ネクサスB" }]

console.log("=== 006-1 動く：自分のアルティメットがいるとき、相手のネクサス2つから1つを選んで破壊する ===")
scenario({
    name: "sd19-006-1-ult",
    start: { interactive: true, me: { hand: [C006], ultimates: [{ card: OPP_U }] }, opp: { nexuses: TWO_NEXUS } },
    steps(t) {
        summon006(t)
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("ネクサスB") }))
    },
    expect: [...HEAD006, "相手.ネクサスB.場所: ネクサス → なし", "相手.トラッシュ: なし → 鎖縛の武舞台"],
    ignore: ign006,
})

console.log("=== 006-1 動かない：自分のアルティメットがいなければ破壊しない ===")
scenario({
    name: "sd19-006-1-no-ult",
    start: { me: { hand: [C006] }, opp: { nexuses: TWO_NEXUS } },
    steps: summon006,
    expect: HEAD006,
    ignore: ign006,
})

console.log("=== 006-1 動かない：相手のアルティメットだけがいるときは破壊しない ===")
scenario({
    name: "sd19-006-1-opp-ult",
    start: { me: { hand: [C006] }, opp: { ultimates: [{ card: OPP_U }], nexuses: TWO_NEXUS } },
    steps: summon006,
    expect: HEAD006,
    ignore: ign006,
})

console.log("=== 006-1 動かない：相手のネクサスがいなければ不発 ===")
scenario({
    name: "sd19-006-1-no-nexus",
    start: { me: { hand: [C006], ultimates: [{ card: OPP_U }] } },
    steps: summon006,
    expect: HEAD006,
    ignore: ign006,
})

// ---- 006-2 ----
const atk006 = (t: ScenarioCtx): void => t.act("me", { type: "attack", instanceId: t.id("ドラゴナイト") })

console.log("=== 006-2 動く：Lv2 でアタックして1枚引く ===")
scenario({
    name: "sd19-006-2-lv2",
    start: { phase: "attack", me: { spirits: [{ card: C006, cores: 3 }] } },
    steps: atk006,
    expect: ["自分.ドラゴナイト.疲労: false → true", `自分.手札: なし → ${draw(1)}`, "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})

console.log("=== 006-2 動く：Lv1 でも引く（Lv1･Lv2） ===")
scenario({
    name: "sd19-006-2-lv1",
    start: { phase: "attack", me: { spirits: [{ card: C006, cores: 1 }] } },
    steps: atk006,
    expect: ["自分.ドラゴナイト.疲労: false → true", `自分.手札: なし → ${draw(1)}`, "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})

console.log("=== 006-2 動かない：デッキ0枚では引けないが負けない ===")
scenario({
    name: "sd19-006-2-empty-deck",
    start: { phase: "attack", me: { spirits: [{ card: C006, cores: 3 }], deck: [] } },
    steps: atk006,
    expect: ["自分.ドラゴナイト.疲労: false → true"],
    ignore: NOISE,
})

// ---- 007-1 ----
const atk007 = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id("アイゼンドラゴン") })
    t.closeFlash()
    t.act("opp", { type: "takeLife" }) // ブロックされないアタックでも『バトル時』は発揮する
}
const TIRED007 = "自分.アイゼンドラゴン.疲労: false → true"
const LIFE007 = ["相手.ライフ: 5 → 4"]

console.log("=== 007-1 動く：ブロックされないアタックでもBP3000以下の相手のスピリットを破壊し、アルティメットがいるので1枚引く ===")
scenario({
    name: "sd19-007-ult",
    start: { phase: "attack", me: { spirits: [{ card: C007 }], ultimates: [{ card: OPP_U }] }, opp: { spirits: [{ card: R3 }] } },
    steps: atk007,
    expect: [TIRED007, ...LIFE007, "相手.メタルバーン.場所: フィールド → なし", "相手.トラッシュ: なし → メタルバーン", `自分.手札: なし → ${draw(1)}`, "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})

console.log("=== 007-1 動く：ブロック時にも発揮する（相手のメタルバーンのアタックをブロックすると、メタルバーンを破壊して1枚引く） ===")
scenario({
    name: "sd19-007-block",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C007 }], ultimates: [{ card: OPP_U }] }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("メタルバーン") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("アイゼンドラゴン") })
        t.closeFlash()
    },
    expect: ["相手.メタルバーン.場所: フィールド → なし", "相手.トラッシュ: なし → メタルバーン", `自分.手札: なし → ${draw(1)}`, "自分.デッキ枚数: 40 → 39", "自分.アイゼンドラゴン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 007-1 動かない：自分のアルティメットがいなければ破壊だけ（引かない） ===")
scenario({
    name: "sd19-007-no-ult",
    start: { phase: "attack", me: { spirits: [{ card: C007 }] }, opp: { spirits: [{ card: R3 }] } },
    steps: atk007,
    expect: [TIRED007, ...LIFE007, "相手.メタルバーン.場所: フィールド → なし", "相手.トラッシュ: なし → メタルバーン"],
    ignore: NOISE,
})

console.log("=== 007-1 動かない：BP4000の相手のスピリットしかいなければ破壊は不発（アルティメットがいるのでドローは起きる） ===")
scenario({
    name: "sd19-007-bp4000-draw",
    start: { phase: "attack", me: { spirits: [{ card: C007 }], ultimates: [{ card: OPP_U }] }, opp: { spirits: [{ card: R4, cores: 2 }] } },
    steps: atk007,
    expect: [TIRED007, ...LIFE007, `自分.手札: なし → ${draw(1)}`, "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})

console.log("=== 007-1 動かない：相手のアルティメット（BP2000）しかいなければ破壊は不発（アルティメットは選べない） ===")
scenario({
    name: "sd19-007-opp-ult-only",
    start: { phase: "attack", me: { spirits: [{ card: C007 }], ultimates: [{ card: OPP_U }] }, opp: { ultimates: [{ card: LOWU }] } },
    steps: atk007,
    expect: [TIRED007, ...LIFE007, `自分.手札: なし → ${draw(1)}`, "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})

console.log("=== 007-1 動かない：BP4000の相手のスピリットだけでアルティメットもいなければ何も起きない ===")
scenario({
    name: "sd19-007-nothing",
    start: { phase: "attack", me: { spirits: [{ card: C007 }] }, opp: { spirits: [{ card: MEGA }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アイゼンドラゴン") })
    },
    expect: [TIRED007],
    ignore: NOISE,
})

// ---- 013-1 メイン ----
const cast013 = (t: ScenarioCtx): void => t.act("me", { type: "castMagic", handIndex: 0, timing: "main" })
const TRASH013 = "自分.トラッシュ: なし → ネオ・ダブルドロー"
const hand013 = (n: number): string => `自分.手札: ネオ・ダブルドロー → ${draw(n)}`

console.log("=== 013-1 動く：自分のアルティメットがいて、2枚＋1枚の合計3枚引く ===")
scenario({
    name: "sd19-013-main-ult",
    start: { me: { hand: [M013], ultimates: [{ card: OPP_U }] } },
    steps: cast013,
    expect: [hand013(3), TRASH013, "自分.デッキ枚数: 40 → 37"],
    ignore: NOISE,
})

console.log("=== 013-1 動かない：アルティメットがいなければ2枚 ===")
scenario({
    name: "sd19-013-main-no-ult",
    start: { me: { hand: [M013] } },
    steps: cast013,
    expect: [hand013(2), TRASH013, "自分.デッキ枚数: 40 → 38"],
    ignore: NOISE,
})

console.log("=== 013-1 動かない：相手のアルティメットだけではいないのと同じ（2枚） ===")
scenario({
    name: "sd19-013-main-opp-ult",
    start: { me: { hand: [M013] }, opp: { ultimates: [{ card: OPP_U }] } },
    steps: cast013,
    expect: [hand013(2), TRASH013, "自分.デッキ枚数: 40 → 38"],
    ignore: NOISE,
})

console.log("=== 013-1 動かない：デッキが1枚なら引ける分（1枚）だけ引き、負けない ===")
scenario({
    name: "sd19-013-main-short-deck",
    start: { me: { hand: [M013], ultimates: [{ card: OPP_U }], deck: [VAN] } },
    steps: cast013,
    expect: [hand013(1), TRASH013, "自分.デッキ枚数: 1 → 0"],
    ignore: NOISE,
})

// ---- 013-2 フラッシュ ----
console.log("=== 013-2 動く：アタック中のフラッシュで相手のアルティメット1体を選んで BP+1000（自分・相手どちらも選べる） ===")
scenario({
    name: "sd19-013-flash-opp-ult",
    start: { phase: "attack", me: { hand: [M013], spirits: [{ card: VAN }] }, opp: { ultimates: [{ card: OPP_U, label: "相手のU" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ロクケラトプス") })
        t.act("opp", { type: "pass" }) // 防御側が先に譲る
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("相手のU") })
    },
    expect: ["自分.ロクケラトプス.疲労: false → true", "自分.手札: ネオ・ダブルドロー → なし", "自分.トラッシュ: なし → ネオ・ダブルドロー", "相手.相手のU.BP: 6000 → 7000"],
    ignore: NOISE,
})

console.log("=== 013-2 動かない：場にスピリットもアルティメットもいなければ使用できない（メイン効果は別。フラッシュ指定） ===")
scenario({
    name: "sd19-013-flash-no-target",
    start: { me: { hand: [M013] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [],
})

console.log("=== 013-2 動かない：【装甲：赤】のスピリットしかいなければ対象にできず使用できない ===")
scenario({
    name: "sd19-013-flash-armor-only",
    start: { me: { hand: [M013] }, opp: { spirits: [{ card: RATA }] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("ラタトスカ") })
    },
    expect: [],
})

console.log("=== 013-2 動かない：ターンが終われば+1000は消える ===")
scenario({
    name: "sd19-013-flash-turn-end",
    start: { me: { hand: [M013], spirits: [{ card: VAN }] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("ロクケラトプス") })
        t.act("me", { type: "endTurn" })
    },
    expect: ["自分.手札: ネオ・ダブルドロー → なし", "自分.トラッシュ: なし → ネオ・ダブルドロー"],
    ignore: new RegExp(`${NOISE.source}|^相手\\.|^自分\\.ロクケラトプス\\.(疲労|コア)$`),
})

console.log("すべてのチェックに合格しました 🎉（part1089）")
