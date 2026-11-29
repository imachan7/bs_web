// smoke パート1100（SD20 白 X01 アルティメット：処理順の表 SD20_PLAN_white.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import { LOWU } from "./sd19red"
import { C001, FRES, NOISE, UX01, VAN, nm, pick, uTriggerNoBlockScenes, verify, verifyParts, verifySD20, whiteSpiritConditionScenes } from "./sd20white"
import { ans } from "./sd24blue"

const N = "アルティメット・オーディーン"
console.log("=== 前提: カードの機械確認 ===")
verifySD20()
verifyParts()
verify(UX01, N, "ultimate", 6, "white")
verify(LOWU, "低BPのU", "ultimate", 2)

console.log("=== X01-1 召喚条件（自分の白スピリット1体以上） ===")
whiteSpiritConditionScenes(UX01, N, 6)

// X01-2：召喚時、相手のスピリット1体を手札に戻す
const SUMMON = ["自分.手札: アルティメット・オーディーン → なし", `自分.${N}.場所: なし → アルティメット`]
const ignU = new RegExp(`${NOISE.source}|^自分\\.${N}\\.(疲労|コア|Lv|BP)$|^自分\\.ミサイルモービル\\.`)
const S012 = (opp: Record<string, unknown>) => ({ interactive: true, me: { spirits: [{ card: C001 }], hand: [UX01] }, opp })
console.log("=== X01-2 動く：召喚時に、相手のスピリット1体（自分が選ぶ）が手札へ戻る ===")
scenario({
    name: "sd20-X01-summon-return",
    start: S012({ spirits: [{ card: VAN, label: "戻す" }, { card: VAN, label: "残す" }] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "戻す"))
    },
    expect: [...SUMMON, "相手.戻す.場所: フィールド → なし", `相手.手札: なし → ${nm(VAN)}`],
    ignore: ignU,
})
console.log("=== X01-2 動かない：相手のスピリットがいなければ不発（召喚だけ成立する） ===")
scenario({
    name: "sd20-X01-summon-no-target",
    start: S012({}),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: SUMMON,
    ignore: ignU,
})
console.log("=== X01-2 動かない：相手のアルティメットだけの場合も不発 ===")
scenario({
    name: "sd20-X01-summon-only-ultimate",
    start: S012({ ultimates: [{ card: LOWU, label: "低BPのU" }] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "低BPのU"))
    },
    expect: SUMMON,
    ignore: ignU,
})
// アルティメットの効果は【装甲】で防げない（ULTIMATE_PLAN B10・Q492）
console.log("=== X01-2 動く：【装甲：白】の相手も戻る ===")
scenario({
    name: "sd20-X01-summon-armor",
    start: S012({ spirits: [{ card: FRES, rested: true, label: "装甲" }] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "装甲"))
    },
    expect: [...SUMMON, `相手.手札: なし → ${nm(FRES)}`, "相手.装甲.場所: フィールド → なし"],
    ignore: ignU,
})

console.log("=== X01-3 Uトリガー（Lv3・Lv4・Lv5。コスト5以下でヒット） ===")
uTriggerNoBlockScenes({ ult: UX01, name: N, hitCost: 5, cores: 1 })
uTriggerNoBlockScenes({ ult: UX01, name: N, hitCost: 5, cores: 3, suffix: "-lv4" })
uTriggerNoBlockScenes({ ult: UX01, name: N, hitCost: 5, cores: 4, suffix: "-lv5" })

// X01-4：Lv4・Lv5 の自分のエンドステップに回復
const END_IGN = new RegExp(`${NOISE.source}|^相手\\.`)
for (const [lv, cores] of [[4, 3], [5, 4]] as const) {
    console.log(`=== X01-4 動く：Lv${lv} で疲労状態なら自分のエンドステップに回復する ===`)
    scenario({
        name: `sd20-X01-end-refresh-lv${lv}`,
        start: { me: { ultimates: [{ card: UX01, cores, rested: true }] } },
        steps(t) {
            t.act("me", { type: "endTurn" })
        },
        expect: [`自分.${N}.疲労: true → false`],
        ignore: END_IGN,
    })
}
console.log("=== X01-4 動かない：Lv3 では回復しない ===")
scenario({
    name: "sd20-X01-end-refresh-lv3",
    start: { me: { ultimates: [{ card: UX01, cores: 1, rested: true }] } },
    steps(t) {
        t.act("me", { type: "endTurn" })
    },
    expect: [],
    ignore: END_IGN,
})
console.log("すべてのチェックに合格しました 🎉（part1100）")
