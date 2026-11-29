// smoke パート1096（SD20 白 008〜010 アルティメット：処理順の表 SD20_PLAN_white.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import { NOISE, U008, U009, U010, uTriggerNoBlockScenes, verify, verifySD20, whiteSpiritConditionScenes } from "./sd20white"

console.log("=== 前提: カードの機械確認 ===")
verifySD20()
verify(U008, "アルティメットキャノン・ベル", "ultimate", 4, "white")

console.log("=== 008-1 召喚条件（自分の白スピリット1体以上） ===")
whiteSpiritConditionScenes(U008, "アルティメットキャノン・ベル", 4)
console.log("=== 008-2 Uトリガー（Lv4。コスト3以下でヒット。Lv3 は行わない） ===")
uTriggerNoBlockScenes({ ult: U008, name: "アルティメットキャノン・ベル", hitCost: 3, cores: 2, noTriggerCores: 1 })

console.log("=== 009-1 召喚条件 ===")
whiteSpiritConditionScenes(U009, "アルティメット・アスク", 5)
console.log("=== 009-2 Uトリガー（Lv3 から。コスト4以下でヒット） ===")
uTriggerNoBlockScenes({ ult: U009, name: "アルティメット・アスク", hitCost: 4, cores: 1 })
uTriggerNoBlockScenes({ ult: U009, name: "アルティメット・アスク", hitCost: 4, cores: 4, suffix: "-lv5" })

console.log("=== 010-1 召喚条件 ===")
whiteSpiritConditionScenes(U010, "アルティメット・スルト", 6)
console.log("=== 010-2 Uトリガー（Lv3・Lv4。コスト5以下でヒット） ===")
uTriggerNoBlockScenes({ ult: U010, name: "アルティメット・スルト", hitCost: 5, cores: 1 })
uTriggerNoBlockScenes({ ult: U010, name: "アルティメット・スルト", hitCost: 5, cores: 2, suffix: "-lv4" })

// 010-3：自分のエンドステップに回復（Lv4）。endTurn で自分のエンドステップを通す（相手のターンの開始で動く相手側の行は見ない）
const END_IGN = new RegExp(`${NOISE.source}|^相手\\.`)
const N10 = "アルティメット・スルト"
console.log("=== 010-3 動く：Lv4 で疲労状態なら自分のエンドステップに回復する ===")
scenario({
    name: "sd20-010-end-refresh",
    start: { me: { ultimates: [{ card: U010, cores: 2, rested: true }] } },
    steps(t) {
        t.act("me", { type: "endTurn" })
    },
    expect: [`自分.${N10}.疲労: true → false`],
    ignore: END_IGN,
})
console.log("=== 010-3 動かない：Lv3 では回復しない ===")
scenario({
    name: "sd20-010-end-refresh-lv3",
    start: { me: { ultimates: [{ card: U010, cores: 1, rested: true }] } },
    steps(t) {
        t.act("me", { type: "endTurn" })
    },
    expect: [],
    ignore: END_IGN,
})
console.log("=== 010-3 動かない：すでに回復状態なら何も起きない ===")
scenario({
    name: "sd20-010-end-refresh-untapped",
    start: { me: { ultimates: [{ card: U010, cores: 2 }] } },
    steps(t) {
        t.act("me", { type: "endTurn" })
    },
    expect: [],
    ignore: END_IGN,
})
console.log("すべてのチェックに合格しました 🎉（part1096）")
