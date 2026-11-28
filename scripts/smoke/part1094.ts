// smoke パート1094（SD20 白 002〜005 スピリット：処理順の表 SD20_PLAN_white.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { ans } from "./sd24blue"
import { tryAns } from "./sd19red"
import {
    C001, C002, C003, C004, C005, U008, DINO, FLAME, GOBLET, HOLY, MEGA, NOISE, OPP_U, QSAND, R4, NEXUS_GATE, VAN, WGUN, nm,
    castAfterBlock, pick, verify, verifyParts, verifySD20,
} from "./sd20white"

console.log("=== 前提: カードの機械確認 ===")
{
    verifySD20()
    verifyParts()
    verify(OPP_U, "アルティメット・ゴラドン", "ultimate", 4, "red")
    verify(MEGA, "城塞龍メガロン", "spirit", 5, "red")
    verify(R4, "ワイアーム", "spirit", 4, "red")
    verify(WGUN, "バーサーカー・ガン", "spirit", 1, "white")
}
const ignNew = (name: string) => new RegExp(`${NOISE.source}|^(自分|相手)\\.${name}\\.(疲労|コア|Lv|BP)$`)

// ---- 002 ----
console.log("=== 002-1 動く：赤赤軽減のスピリットを、ムゲンドラの赤（赤としても扱う）1つぶん軽減して召喚できる（コスト2＋Lv1の2コア＝3個） ===")
scenario({
    name: "sd20-002-red-reduce",
    start: { me: { spirits: [{ card: C002 }], hand: [DINO], reserve: 3 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: ディノハウンド → なし", "自分.ディノハウンド.場所: なし → フィールド"],
    ignore: ignNew("ディノハウンド"),
})
console.log("=== 002-1 動かない：1つのシンボルは1つぶんしか軽減しない（赤赤でもリザーブ2では召喚できない） ===")
scenario({
    name: "sd20-002-one-symbol-one-reduce",
    start: { me: { spirits: [{ card: C002 }], hand: [DINO], reserve: 2 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== 002-1 動かない：場にいない手札のムゲンドラには効かない（場は白のバニラだけ。リザーブ3では召喚できない） ===")
scenario({
    name: "sd20-002-hand-only",
    start: { me: { spirits: [{ card: WGUN }], hand: [DINO, C002], reserve: 3 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== 002-1 動く：赤のスピリットを召喚条件にするアルティメットを、ムゲンドラ（白＋赤）だけで召喚できる ===")
scenario({
    name: "sd20-002-red-condition",
    start: { me: { spirits: [{ card: C002 }], hand: [OPP_U] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: アルティメット・ゴラドン → なし", "自分.アルティメット・ゴラドン.場所: なし → アルティメット"],
    ignore: new RegExp(`${NOISE.source}|^自分\\.アルティメット・ゴラドン\\.(疲労|コア|Lv|BP)$|^自分\\.ムゲンドラ\\.(疲労|コア|Lv|BP)$|^相手\\.(デッキ枚数|トラッシュ|手札)$`),
})
console.log("=== 002-1 動かない：白だけのスピリット（ミサイルモービル）では赤の召喚条件を満たさない ===")
scenario({
    name: "sd20-002-white-only-no-red",
    start: { me: { spirits: [{ card: C001 }], hand: [OPP_U] } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== 002-1 動く：白のスピリットを召喚条件にするアルティメットも、ムゲンドラ（白を失わない）で召喚できる ===")
scenario({
    name: "sd20-002-keeps-white",
    start: { me: { spirits: [{ card: C002 }], hand: [U008] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: アルティメットキャノン・ベル → なし", "自分.アルティメットキャノン・ベル.場所: なし → アルティメット"],
    ignore: new RegExp(`${NOISE.source}|^自分\\.アルティメットキャノン・ベル\\.(疲労|コア|Lv|BP)$|^自分\\.ムゲンドラ\\.(疲労|コア|Lv|BP)$|^相手\\.(デッキ枚数|トラッシュ|手札)$`),
})
console.log("=== 002-1 動かない：シンボルは増えない（アタックが通ってもライフは1しか減らない） ===")
scenario({
    name: "sd20-002-one-symbol-life",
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
// 相手のアタック（攻撃役）を 003 がブロックする。ライフと攻撃役の BP で、ブロック時 BP+3000（ライフ3以下はさらに+3000）の有無を勝敗で見る
const oppAttackBlock = (t: ScenarioCtx, blocker: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "block", instanceId: t.id(blocker) })
}
const BOTH_DIE = (atk: string): string[] => [
    "自分.ディフェンザード.場所: フィールド → なし",
    `自分.トラッシュ: なし → ディフェンザード`,
    "相手.攻撃役.場所: フィールド → なし",
    `相手.トラッシュ: なし → ${nm(atk)}`,
]
console.log("=== 003-1 動く：ライフ5でブロックして BP+3000（Lv1 2000→5000）。BP5000の相手と相打ち ===")
scenario({
    name: "sd20-003-block-plus3000",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C003, cores: 1 }] }, opp: { spirits: [{ card: MEGA, cores: 1, label: "攻撃役" }] } },
    steps(t) {
        oppAttackBlock(t, "ディフェンザード")
        t.closeFlash()
    },
    expect: BOTH_DIE(MEGA),
    ignore: NOISE,
})
console.log("=== 003-1 動く：ライフ3でブロックして合計+6000（Lv1 2000→8000）。BP8000の相手と相打ち ===")
scenario({
    name: "sd20-003-block-life3",
    start: { turn: "opp", phase: "attack", me: { life: 3, spirits: [{ card: C003, cores: 1 }] }, opp: { spirits: [{ card: MEGA, cores: 3, label: "攻撃役" }] } },
    steps(t) {
        oppAttackBlock(t, "ディフェンザード")
        t.closeFlash()
    },
    expect: BOTH_DIE(MEGA),
    ignore: NOISE,
})
console.log("=== 003-1 動かない：ライフ4なら+3000だけ（Lv1 5000）。BP6000の相手に負けて破壊される ===")
scenario({
    name: "sd20-003-block-life4",
    start: { turn: "opp", phase: "attack", me: { life: 4, spirits: [{ card: C003, cores: 1 }] }, opp: { spirits: [{ card: R4, cores: 3, label: "攻撃役" }] } },
    steps(t) {
        oppAttackBlock(t, "ディフェンザード")
        t.closeFlash()
    },
    expect: ["自分.ディフェンザード.場所: フィールド → なし", "自分.トラッシュ: なし → ディフェンザード", "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 003-1 動く：Lv2（BP4000）でライフ5。+3000で7000になり、BP6000の相手を破壊して残る ===")
scenario({
    name: "sd20-003-block-lv2",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C003, cores: 2 }] }, opp: { spirits: [{ card: R4, cores: 3, label: "攻撃役" }] } },
    steps(t) {
        oppAttackBlock(t, "ディフェンザード")
        t.closeFlash()
    },
    expect: ["自分.ディフェンザード.疲労: false → true", "相手.攻撃役.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(R4)}`],
    ignore: NOISE,
})
console.log("=== 003-1 動く：ライフ3でブロックした後、バトル中にライフが4になれば後半の+3000は外れる（8000→5000でBP6000に負ける） ===")
scenario({
    name: "sd20-003-block-life3-then-4",
    start: { turn: "opp", phase: "attack", me: { life: 3, hand: [HOLY], spirits: [{ card: C003, cores: 1 }] }, opp: { spirits: [{ card: R4, cores: 3, label: "攻撃役" }] } },
    steps(t) {
        oppAttackBlock(t, "ディフェンザード")
        castAfterBlock(t)
        t.closeFlash()
    },
    expect: ["自分.ライフ: 3 → 4", "自分.手札: ホーリーエリクサー → なし", `自分.トラッシュ: なし → ${nm(HOLY, C003)}`, "自分.ディフェンザード.場所: フィールド → なし", "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 003-1 動かない：このスピリットがアタックする側なら発揮しない（Lv1 BP2000のまま、BP5000のブロッカーに負ける） ===")
scenario({
    name: "sd20-003-attacker",
    start: { phase: "attack", me: { spirits: [{ card: C003, cores: 1 }] }, opp: { spirits: [{ card: MEGA, cores: 1, label: "ブロッカー" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ディフェンザード") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: ["自分.ディフェンザード.場所: フィールド → なし", "自分.トラッシュ: なし → ディフェンザード", "相手.ブロッカー.疲労: false → true"],
    ignore: NOISE,
})

// ---- 004 ----
const oppAtk = (t: ScenarioCtx, label: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id(label) })
    t.closeFlash()
}
console.log("=== 004-1 動く：疲労状態でも、相手のスピリットのアタックをブロックできる（BP3000がBP1000に勝つ） ===")
scenario({
    name: "sd20-004-rested-block-spirit",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C004, rested: true }] }, opp: { spirits: [{ card: VAN, label: "攻撃役" }] } },
    steps(t) {
        oppAtk(t, "攻撃役")
        t.act("me", { type: "block", instanceId: t.id("シールドモービル") })
        t.closeFlash()
    },
    expect: ["相手.攻撃役.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(VAN)}`],
    ignore: NOISE,
})
console.log("=== 004-1 動く：疲労状態でも、相手のアルティメットのアタックをブロックできる ===")
scenario({
    name: "sd20-004-rested-block-ultimate",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C004, rested: true }] }, opp: { ultimates: [{ card: OPP_U, label: "攻撃役" }] } },
    steps(t) {
        oppAtk(t, "攻撃役")
        t.act("me", { type: "block", instanceId: t.id("シールドモービル") })
        t.closeFlash()
    },
    expect: ["自分.シールドモービル.場所: フィールド → なし", "自分.トラッシュ: なし → シールドモービル", "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 004-1 動かない：疲労状態のほかのスピリットはブロックできない（効果は004だけ） ===")
scenario({
    name: "sd20-004-other-rested",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C004, rested: true }, { card: VAN, rested: true, label: "疲労したバニラ" }] }, opp: { spirits: [{ card: VAN, label: "攻撃役" }] } },
    steps(t) {
        oppAtk(t, "攻撃役")
        t.actRejected("me", { type: "block", instanceId: t.id("疲労したバニラ") })
    },
    expect: ["相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 004-2 動く：Lv2、相手の赤のマジック（BP5000以下を破壊）の対象に選べない ===")
scenario({
    name: "sd20-004-heavy-red-magic",
    start: { turn: "opp", me: { spirits: [{ card: C004, cores: 2 }] }, opp: { hand: [FLAME] } },
    steps(t) {
        t.actRejected("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("シールドモービル") })
    },
    expect: [],
    ignore: NOISE,
})
console.log("=== 004-2 動かない：Lv1 では効かず、相手の赤のマジックで破壊される ===")
scenario({
    name: "sd20-004-heavy-lv1",
    start: { turn: "opp", me: { spirits: [{ card: C004, cores: 1 }] }, opp: { hand: [FLAME] } },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("シールドモービル") })
    },
    expect: ["自分.シールドモービル.場所: フィールド → なし", "自分.トラッシュ: なし → シールドモービル", "相手.手札: フレイムサイクロン → なし", `相手.トラッシュ: なし → ${nm(FLAME)}`],
    ignore: NOISE,
})
console.log("=== 004-2 動かない：相手の青のマジックの効果は受ける（Lv2でも破壊される） ===")
scenario({
    name: "sd20-004-heavy-blue-magic",
    start: { turn: "opp", me: { spirits: [{ card: C004, cores: 2 }] }, opp: { hand: [GOBLET] } },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["自分.シールドモービル.場所: フィールド → なし", "自分.トラッシュ: なし → シールドモービル", "相手.手札: マーキュリーゴブレット → なし", `相手.トラッシュ: なし → ${nm(GOBLET)}`],
    ignore: NOISE,
})
console.log("=== 004-2 動かない：自分の赤のマジックの効果は受ける（Lv2でも自分のフレイムサイクロンで破壊される） ===")
scenario({
    name: "sd20-004-heavy-own-red",
    start: { me: { spirits: [{ card: C004, cores: 2 }], hand: [FLAME] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("シールドモービル") })
    },
    expect: ["自分.シールドモービル.場所: フィールド → なし", "自分.手札: フレイムサイクロン → なし", `自分.トラッシュ: なし → ${nm(FLAME, C004)}`],
    ignore: NOISE,
})
console.log("=== 004-2 動く：相手の赤のネクサス（配置時にBP5000以下を破壊）の効果を受けない（Lv2） ===")
scenario({
    name: "sd20-004-heavy-red-nexus",
    start: { turn: "opp", me: { spirits: [{ card: C004, cores: 2 }] }, opp: { hand: [NEXUS_GATE] } },
    steps(t) {
        t.act("opp", { type: "setNexus", handIndex: 0 })
    },
    expect: ["相手.手札: 天下眺める絶景門 → なし", "相手.天下眺める絶景門.場所: なし → ネクサス"],
    ignore: ignNew("天下眺める絶景門"),
})

// ---- 005 ----
console.log("=== 005-1 動く：Lv1 から【重装甲：赤】。相手の赤のマジックの対象に選べない ===")
scenario({
    name: "sd20-005-heavy-red-magic",
    start: { turn: "opp", me: { spirits: [{ card: C005, cores: 1 }] }, opp: { hand: [FLAME] } },
    steps(t) {
        t.actRejected("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("トルーパーモービル") })
    },
    expect: [],
    ignore: NOISE,
})
console.log("=== 005-1 動く：相手の赤のスピリットの召喚時の破壊を受けない ===")
scenario({
    name: "sd20-005-heavy-red-spirit",
    start: { turn: "opp", me: { spirits: [{ card: C005, cores: 1 }] }, opp: { hand: [QSAND] } },
    steps(t) {
        t.act("opp", { type: "summon", handIndex: 0 })
    },
    expect: ["相手.手札: クイックサンド・ドラゴン → なし", "相手.クイックサンド・ドラゴン.場所: なし → フィールド"],
    ignore: ignNew("クイックサンド・ドラゴン"),
})
console.log("=== 005-1 動かない：相手の青のマジックの効果は受ける ===")
scenario({
    name: "sd20-005-heavy-blue-magic",
    start: { turn: "opp", me: { spirits: [{ card: C005, cores: 1 }] }, opp: { hand: [GOBLET] } },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["自分.トルーパーモービル.場所: フィールド → なし", "自分.トラッシュ: なし → トルーパーモービル", "相手.手札: マーキュリーゴブレット → なし", `相手.トラッシュ: なし → ${nm(GOBLET)}`],
    ignore: NOISE,
})
console.log("=== 005-1 動かない：自分の赤のマジックの効果は受ける ===")
scenario({
    name: "sd20-005-heavy-own-red",
    start: { me: { spirits: [{ card: C005, cores: 1 }], hand: [FLAME] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("トルーパーモービル") })
    },
    expect: ["自分.トルーパーモービル.場所: フィールド → なし", "自分.手札: フレイムサイクロン → なし", `自分.トラッシュ: なし → ${nm(FLAME, C005)}`],
    ignore: NOISE,
})

// 005-2：ブロック時、ボイドのコア1個を自分の白のスピリット1体に置く
const blockLine = ["自分.トルーパーモービル.疲労: false → true", "相手.攻撃役.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(VAN)}`]
const BLOCK005 = (me: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me, opp: { spirits: [{ card: VAN, label: "攻撃役" }] } })
const block005 = (t: ScenarioCtx): void => {
    oppAtk(t, "攻撃役")
    t.act("me", { type: "block", instanceId: t.id("トルーパーモービル") })
}
console.log("=== 005-2 動く：Lv2 のブロック時、白のスピリット2体のうち選んだ1体（白A）にコアが置かれる ===")
scenario({
    name: "sd20-005-block-core-choose",
    start: BLOCK005({ spirits: [{ card: C005, cores: 2 }, { card: WGUN, cores: 1, label: "白A" }] }),
    steps(t) {
        block005(t)
        ans(t, pick(t, "白A"))
        t.closeFlash()
    },
    expect: ["自分.白A.コア: 1 → 2", ...blockLine],
    ignore: new RegExp(`${NOISE.source}|^自分\\.白A\\.(Lv|BP)$`),
})
console.log("=== 005-2 動く：白のスピリットが自分だけなら、ブロックしたこのスピリット自身に置く ===")
scenario({
    name: "sd20-005-block-core-self",
    start: BLOCK005({ spirits: [{ card: C005, cores: 2 }] }),
    steps(t) {
        block005(t)
        ans(t, pick(t, "トルーパーモービル"))
        t.closeFlash()
    },
    expect: ["自分.トルーパーモービル.コア: 2 → 3", ...blockLine],
    ignore: NOISE,
})
console.log("=== 005-2 動かない：白のアルティメットと白以外のスピリットは置く先に選べない（選べるのは白A だけ） ===")
scenario({
    name: "sd20-005-block-core-candidates",
    start: BLOCK005({ spirits: [{ card: C005, cores: 2 }, { card: WGUN, cores: 1, label: "白A" }, { card: VAN, label: "赤のバニラ" }], ultimates: [{ card: U008, cores: 1, label: "白のU" }] }),
    steps(t) {
        block005(t)
        tryAns(t, pick(t, "白のU"), pick(t, "赤のバニラ"), pick(t, "白A"))
        t.closeFlash()
    },
    expect: ["自分.白A.コア: 1 → 2", ...blockLine],
    ignore: new RegExp(`${NOISE.source}|^自分\\.白A\\.(Lv|BP)$`),
})
console.log("=== 005-2 動かない：Lv1 では発揮しない（コアは置かれない） ===")
scenario({
    name: "sd20-005-block-core-lv1",
    start: BLOCK005({ spirits: [{ card: C005, cores: 1 }, { card: WGUN, cores: 1, label: "白A" }] }),
    steps(t) {
        block005(t)
        tryAns(t, pick(t, "白A"))
        t.closeFlash()
    },
    expect: blockLine,
    ignore: NOISE,
})
console.log("=== 005-2 動かない：アタックする側なら発揮しない（アタック時にコアは置かれない） ===")
scenario({
    name: "sd20-005-attacker",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C005, cores: 2 }, { card: WGUN, cores: 1, label: "白A" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("トルーパーモービル") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.トルーパーモービル.疲労: false → true", "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("すべてのチェックに合格しました 🎉（part1094）")
