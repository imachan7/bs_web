// smoke パート1095（SD20 白 006・007 スピリット：処理順の表 SD20_PLAN_white.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { MAGIC_BURST } from "./sd24blue"
import { LOWU, AIBAAN, R3, R4, tryAns } from "./sd19red"
import { C006, C007, FRES, HOLY, NOISE, VAN, nm, pick, castAfterBlock, verify, verifyParts, verifySD20 } from "./sd20white"

console.log("=== 前提: カードの機械確認 ===")
{
    verifySD20()
    verifyParts()
    verify(MAGIC_BURST, "退魔絶刀角", "magic", 5, "blue")
    verify(AIBAAN, "アイバーン", "spirit", 2, "red")
    verify(R3, "メタルバーン", "spirit", 3, "red")
    verify(R4, "ワイアーム", "spirit", 4, "red")
}
const ign = (name: string) => new RegExp(`${NOISE.source}|^自分\\.${name}\\.(疲労|コア|Lv|BP)$`)
const IG006 = ign("ウィングソルジャー")

// ---- 006 ----
// 召喚して、相手のスピリットを選ぶ（選べるものを先頭から試す）。選んだ分だけ手札へ
const summon006 = (t: ScenarioCtx, ...labels: string[]): void => {
    t.act("me", { type: "summon", handIndex: 0 })
    for (const l of labels) tryAns(t, pick(t, l))
}
const SUMMONED = ["自分.手札: ウィングソルジャー → なし", "自分.ウィングソルジャー.場所: なし → フィールド"]
const start006 = (life: number, opp: Record<string, unknown>) => ({ interactive: true, me: { life, hand: [C006] }, opp })
const gone = (l: string): string => `相手.${l}.場所: フィールド → なし`

console.log("=== 006-1 動く：ライフ3で、BP5000以下の相手のスピリット2体を同時に手札へ戻す（3体目は残る） ===")
scenario({
    name: "sd20-006-life3-two",
    start: start006(3, { spirits: [{ card: AIBAAN, label: "A" }, { card: R3, label: "B" }, { card: VAN, label: "C" }] }),
    steps(t) {
        summon006(t, "A", "B")
    },
    expect: [...SUMMONED, gone("A"), gone("B"), `相手.手札: なし → ${nm(AIBAAN, R3)}`],
    ignore: IG006,
})
console.log("=== 006-1 動かない：ライフ4なら1体だけ戻す ===")
scenario({
    name: "sd20-006-life4-one",
    start: start006(4, { spirits: [{ card: AIBAAN, label: "A" }, { card: R3, label: "B" }] }),
    steps(t) {
        summon006(t, "A", "B")
    },
    expect: [...SUMMONED, gone("A"), `相手.手札: なし → ${nm(AIBAAN)}`],
    ignore: IG006,
})
console.log("=== 006-1 動かない：ライフ3でも、候補が1体（BP6000の相手は選べない）なら1体だけ ===")
scenario({
    name: "sd20-006-life3-one-candidate",
    start: start006(3, { spirits: [{ card: AIBAAN, label: "A" }, { card: R4, cores: 3, label: "BP6000" }] }),
    steps(t) {
        summon006(t, "BP6000", "A", "BP6000")
    },
    expect: [...SUMMONED, gone("A"), `相手.手札: なし → ${nm(AIBAAN)}`],
    ignore: IG006,
})
console.log("=== 006-1 動かない：BP6000の相手のスピリットしかいなければ何も戻らない ===")
scenario({
    name: "sd20-006-bp6000",
    start: start006(3, { spirits: [{ card: R4, cores: 3, label: "BP6000" }] }),
    steps(t) {
        summon006(t, "BP6000")
    },
    expect: SUMMONED,
    ignore: IG006,
})
console.log("=== 006-1 動かない：相手のアルティメット（BP2000）は戻せない ===")
scenario({
    name: "sd20-006-opp-ultimate",
    start: start006(3, { ultimates: [{ card: LOWU, label: "低BPのU" }] }),
    steps(t) {
        summon006(t, "低BPのU")
    },
    expect: SUMMONED,
    ignore: IG006,
})
console.log("=== 006-1 動かない：【装甲：白】の相手は選べない（ライフ4。選べるのはAだけ） ===")
scenario({
    name: "sd20-006-armor-white",
    start: start006(4, { spirits: [{ card: FRES, label: "装甲", rested: true }, { card: AIBAAN, label: "A" }] }),
    steps(t) {
        summon006(t, "装甲", "A")
    },
    expect: [...SUMMONED, gone("A"), `相手.手札: なし → ${nm(AIBAAN)}`],
    ignore: IG006,
})

// ---- 007 ----
const lifeTaken = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
const ATK = (me: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, me, opp: { spirits: [{ card: VAN, label: "攻撃役" }] } })
const J = "ホワイトジェットドラグーン"
console.log("=== 007-1 動く：ライフ4→3になった時点で BP+4000（Lv1 3000→7000） ===")
scenario({
    name: "sd20-007-life3",
    start: ATK({ life: 4, spirits: [{ card: C007, cores: 1 }] }),
    steps: lifeTaken,
    expect: ["自分.ライフ: 4 → 3", `自分.${J}.BP: 3000 → 7000`, "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 007-1 動く：Lv2（BP6000）もライフ3以下で+4000（10000） ===")
scenario({
    name: "sd20-007-life3-lv2",
    start: ATK({ life: 4, spirits: [{ card: C007, cores: 3 }] }),
    steps: lifeTaken,
    expect: ["自分.ライフ: 4 → 3", `自分.${J}.BP: 6000 → 10000`, "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 007-1 動かない：ライフ5→4では BP は増えない ===")
scenario({
    name: "sd20-007-life4",
    start: ATK({ life: 5, spirits: [{ card: C007, cores: 1 }] }),
    steps: lifeTaken,
    expect: ["自分.ライフ: 5 → 4", "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 007-1 動く：ライフが回復して4になれば消える（3のとき7000 → 4で3000。アタックの宣言後のフラッシュで回復） ===")
scenario({
    name: "sd20-007-life-recover",
    start: ATK({ life: 3, hand: [HOLY], spirits: [{ card: C007, cores: 1 }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
    },
    expect: ["自分.ライフ: 3 → 4", `自分.${J}.BP: 7000 → 3000`, "自分.手札: ホーリーエリクサー → なし", `自分.トラッシュ: なし → ${nm(HOLY)}`, "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 007-1 動く：ブロックした後のバトル中にライフが4になれば BP も戻る（同じ条件を読む） ===")
scenario({
    name: "sd20-007-life-recover-in-battle",
    start: ATK({ life: 3, hand: [HOLY], spirits: [{ card: C007, cores: 1 }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(J) })
        castAfterBlock(t)
        t.closeFlash()
    },
    expect: ["自分.ライフ: 3 → 4", `自分.${J}.BP: 7000 → 3000`, `自分.${J}.疲労: false → true`, "自分.手札: ホーリーエリクサー → なし", `自分.トラッシュ: なし → ${nm(HOLY)}`, "相手.攻撃役.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(VAN)}`],
    ignore: NOISE,
})

const ATK007 = (cores: number, opp: Record<string, unknown>) => ({ phase: "attack" as const, me: { spirits: [{ card: C007, cores }] }, opp })
console.log("=== 007-2 動く：Lv2 のアタック時、相手のバースト1つがトラッシュへ（発動しない） ===")
scenario({
    name: "sd20-007-burst-discard",
    start: ATK007(3, { burst: MAGIC_BURST }),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(J) })
        t.closeFlash()
    },
    expect: [`自分.${J}.疲労: false → true`, "相手.バースト: 退魔絶刀角 → なし", `相手.トラッシュ: なし → ${nm(MAGIC_BURST)}`],
    ignore: NOISE,
})
console.log("=== 007-2 動かない：相手にバーストが無ければ何も起きない ===")
scenario({
    name: "sd20-007-no-burst",
    start: ATK007(3, {}),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(J) })
        t.closeFlash()
    },
    expect: [`自分.${J}.疲労: false → true`],
    ignore: NOISE,
})
console.log("=== 007-2 動かない：Lv1 では発揮しない（バーストは残る） ===")
scenario({
    name: "sd20-007-burst-lv1",
    start: ATK007(1, { burst: MAGIC_BURST }),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(J) })
        t.closeFlash()
    },
    expect: [`自分.${J}.疲労: false → true`],
    ignore: NOISE,
})
console.log("すべてのチェックに合格しました 🎉（part1095）")
