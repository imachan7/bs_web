// smoke パート1088（SD19 赤 002〜005 スピリット：処理順の表 SD19_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import { AIBAAN, C002, C003, C004, C005, MEGA, MYOL, NOISE, OPP_U, LOWU, R3, R4, TORN, VAN, nm, verify, verifySD19 } from "./sd19red"

console.log("=== 前提: カードの機械確認 ===")
{
    verifySD19()
    verify(MYOL, "神機ミョルニール", "spirit", 2, "white")
    verify(R4, "ワイアーム", "spirit", 4, "red")
    verify(MEGA, "城塞龍メガロン", "spirit", 5, "red")
    verify(TORN, "トルネードラ", "spirit", 6, "red")
    verify(AIBAAN, "アイバーン", "spirit", 2, "red")
}
const ignNew = (name: string) => new RegExp(`${NOISE.source}|^自分\\.${name}\\.(疲労|コア|Lv|BP)$`)

// ---- 002 ----
console.log("=== 002-1 動く：ムゲンドラの赤シンボルが白としても数えられ、白シンボル1つぶん軽減できる（白白軽減のミョルニール：コスト2＋Lv1の2コア＝3個で召喚） ===")
scenario({
    name: "sd19-002-white-reduce",
    start: { me: { spirits: [{ card: C002 }], hand: [MYOL], reserve: 3 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: 神機ミョルニール → なし", "自分.神機ミョルニール.場所: なし → フィールド"],
    ignore: ignNew("神機ミョルニール"),
})

console.log("=== 002-1 動かない：1シンボルは1つぶんしか軽減しない（白白でもリザーブ2では召喚できない） ===")
scenario({
    name: "sd19-002-one-symbol-one-reduce",
    start: { me: { spirits: [{ card: C002 }], hand: [MYOL], reserve: 2 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})

console.log("=== 002-1 動かない：場にいない手札のムゲンドラには効かない（場は赤のバニラだけ。リザーブ3では召喚できない） ===")
scenario({
    name: "sd19-002-hand-only",
    start: { me: { spirits: [{ card: VAN }], hand: [MYOL, C002], reserve: 3 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})

console.log("=== 002-1 動かない：シンボルは増えない（アタックが通ってもライフは1しか減らない） ===")
scenario({
    name: "sd19-002-one-symbol-life",
    start: { phase: "attack", me: { spirits: [{ card: C002 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ムゲンドラ") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.ムゲンドラ.疲労: false → true", "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})

// ---- 003 ----
console.log("=== 003-1 動く：Lv2 でアタックして1枚引く ===")
scenario({
    name: "sd19-003-lv2-draw",
    start: { phase: "attack", me: { spirits: [{ card: C003, cores: 2 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ルーキー・リューマン") })
    },
    expect: ["自分.ルーキー・リューマン.疲労: false → true", `自分.手札: なし → ${nm(VAN)}`, "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})

console.log("=== 003-1 動かない：Lv1 のアタックでは引かない ===")
scenario({
    name: "sd19-003-lv1",
    start: { phase: "attack", me: { spirits: [{ card: C003, cores: 1 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ルーキー・リューマン") })
    },
    expect: ["自分.ルーキー・リューマン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 003-1 動かない：デッキ0枚では引けないが負けない ===")
scenario({
    name: "sd19-003-empty-deck",
    start: { phase: "attack", me: { spirits: [{ card: C003, cores: 2 }], deck: [] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ルーキー・リューマン") })
    },
    expect: ["自分.ルーキー・リューマン.疲労: false → true"],
    ignore: NOISE,
})

// ---- 004 ----
// 相手の attacker（BP5000以上）のアタックを自分のバズ・リューマンがブロックして破壊される。相手の場にはほかに R4（BP4000）
const oppAttackAndBlock = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0], attacker: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id(attacker) })
    t.closeFlash()
    t.act("me", { type: "block", instanceId: t.id("バズ・リューマン") })
    t.closeFlash()
}

console.log("=== 004-1 動く：Lv1 でバトルに負けて破壊され、BP4000以下の相手のスピリット1体を破壊する ===")
scenario({
    name: "sd19-004-lv1",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C004, cores: 1 }] }, opp: { spirits: [{ card: MEGA, label: "攻撃役" }, { card: R4, cores: 2 }] } },
    steps(t) {
        oppAttackAndBlock(t, "攻撃役")
    },
    expect: [
        "自分.バズ・リューマン.場所: フィールド → なし",
        "自分.トラッシュ: なし → バズ・リューマン",
        "相手.攻撃役.疲労: false → true",
        "相手.ワイアーム.場所: フィールド → なし",
        "相手.トラッシュ: なし → ワイアーム",
    ],
    ignore: NOISE,
})

console.log("=== 004-1 動く：Lv2 でも同じ ===")
scenario({
    name: "sd19-004-lv2",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C004, cores: 5 }] }, opp: { spirits: [{ card: TORN, cores: 3, label: "攻撃役" }, { card: R4, cores: 2 }] } },
    steps(t) {
        oppAttackAndBlock(t, "攻撃役")
    },
    expect: [
        "自分.バズ・リューマン.場所: フィールド → なし",
        "自分.トラッシュ: なし → バズ・リューマン",
        "相手.攻撃役.疲労: false → true",
        "相手.ワイアーム.場所: フィールド → なし",
        "相手.トラッシュ: なし → ワイアーム",
    ],
    ignore: NOISE,
})

console.log("=== 004-1 動かない：BP5000の相手のスピリットしかいなければ不発 ===")
scenario({
    name: "sd19-004-bp5000",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C004, cores: 1 }] }, opp: { spirits: [{ card: MEGA, label: "攻撃役" }, { card: MEGA, label: "もう1体" }] } },
    steps(t) {
        oppAttackAndBlock(t, "攻撃役")
    },
    expect: ["自分.バズ・リューマン.場所: フィールド → なし", "自分.トラッシュ: なし → バズ・リューマン", "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 004-1 動かない：相手のアルティメット（BP4000以下）しかいなければ不発 ===")
scenario({
    name: "sd19-004-ult-only",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C004, cores: 1 }] }, opp: { spirits: [{ card: MEGA, label: "攻撃役" }], ultimates: [{ card: LOWU }] } },
    steps(t) {
        oppAttackAndBlock(t, "攻撃役")
    },
    expect: ["自分.バズ・リューマン.場所: フィールド → なし", "自分.トラッシュ: なし → バズ・リューマン", "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 004-1 動かない：維持コア割れの消滅では誘発しない ===")
scenario({
    name: "sd19-004-vanish",
    start: { me: { spirits: [{ card: C004, cores: 1 }] }, opp: { spirits: [{ card: R4, cores: 2 }] } },
    steps(t) {
        t.act("me", { type: "moveCore", instanceId: t.id("バズ・リューマン"), direction: "remove", confirmDeplete: true })
    },
    expect: ["自分.バズ・リューマン.場所: フィールド → なし", "自分.トラッシュ: なし → バズ・リューマン"],
    ignore: NOISE,
})

// ---- 005 ----
const atk005 = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0]): void => {
    t.act("me", { type: "attack", instanceId: t.id("エッジ・ウルフ") })
}

console.log("=== 005-1 動く：アタック時に BP+3000、自分のアルティメットがいればさらに+3000（Lv1：3000→9000） ===")
scenario({
    name: "sd19-005-with-ult",
    start: { phase: "attack", me: { spirits: [{ card: C005, cores: 1 }], ultimates: [{ card: OPP_U }] } },
    steps: atk005,
    expect: ["自分.エッジ・ウルフ.疲労: false → true", "自分.エッジ・ウルフ.BP: 3000 → 9000"],
    ignore: NOISE,
})

console.log("=== 005-1 動かない：自分のアルティメットがいなければ+3000だけ ===")
scenario({
    name: "sd19-005-no-ult",
    start: { phase: "attack", me: { spirits: [{ card: C005, cores: 1 }] } },
    steps: atk005,
    expect: ["自分.エッジ・ウルフ.疲労: false → true", "自分.エッジ・ウルフ.BP: 3000 → 6000"],
    ignore: NOISE,
})

console.log("=== 005-1 動かない：相手のアルティメットだけがいるときは+3000だけ（「自分の」） ===")
scenario({
    name: "sd19-005-opp-ult",
    start: { phase: "attack", me: { spirits: [{ card: C005, cores: 1 }] }, opp: { ultimates: [{ card: OPP_U }] } },
    steps: atk005,
    expect: ["自分.エッジ・ウルフ.疲労: false → true", "自分.エッジ・ウルフ.BP: 3000 → 6000"],
    ignore: NOISE,
})

console.log("すべてのチェックに合格しました 🎉（part1088）")
