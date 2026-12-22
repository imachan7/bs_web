// smoke パート1099（SD20 白 015・016 マジック：処理順の表 SD20_PLAN_white.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { pickOption } from "./sd24blue"
import { LOWU, MEGA, R3, R4, tryAns } from "./sd19red"
import { FRES, M015, M016, NOISE, U008, VAN, WGUN, nm, pick, verify, verifyParts, verifySD20 } from "./sd20white"

const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤ブレイヴ・コスト3・合体条件なし）
console.log("=== 前提: カードの機械確認 ===")
{
    verifySD20()
    verifyParts()
    verify(BRAVE, "剣鎧竜バスター・ドラゴン", "brave", 3, "red")
    verify(R4, "ワイアーム", "spirit", 4, "red")
    verify(LOWU, "低BPのU", "ultimate", 2)
}
const cast = (t: ScenarioCtx): void => t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
const gone = (l: string): string => `相手.${l}.場所: フィールド → なし`

// ---- 015 ----
const H15 = ["自分.手札: ラストリベリオン → なし", `自分.トラッシュ: なし → ${nm(M015)}`]
const S015 = (opp: Record<string, unknown>) => ({ interactive: true, me: { hand: [M015] }, opp })
console.log("=== 015-1 動く：A を選ぶと、コスト3以下の相手のスピリットすべてが同時に手札へ（コスト5は残る） ===")
scenario({
    name: "sd20-015-a",
    start: S015({ spirits: [{ card: VAN, label: "コスト1" }, { card: R3, label: "コスト3" }, { card: MEGA, label: "コスト5" }] }),
    steps(t) {
        cast(t)
        pickOption(t, 0)
    },
    expect: [...H15, gone("コスト1"), gone("コスト3"), `相手.手札: なし → ${nm(VAN, R3)}`],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：A でコスト4以上だけなら何も戻らない（対象を取らないので使用はできる） ===")
scenario({
    name: "sd20-015-a-none",
    start: S015({ spirits: [{ card: MEGA, label: "コスト5" }] }),
    steps(t) {
        cast(t)
        pickOption(t, 0)
    },
    expect: H15,
    ignore: NOISE,
})
console.log("=== 015-1 動かない：A は相手のアルティメット（コスト2）に当たらない ===")
scenario({
    name: "sd20-015-a-ultimate",
    start: S015({ ultimates: [{ card: LOWU, label: "低BPのU" }] }),
    steps(t) {
        cast(t)
        pickOption(t, 0)
    },
    expect: H15,
    ignore: NOISE,
})
console.log("=== 015-1 動かない：A は【装甲：白】の相手を戻さない（ほかのコスト3以下は戻る） ===")
scenario({
    name: "sd20-015-a-armor",
    start: S015({ spirits: [{ card: FRES, rested: true, label: "装甲" }, { card: VAN, label: "コスト1" }] }),
    steps(t) {
        cast(t)
        pickOption(t, 0)
    },
    expect: [...H15, gone("コスト1"), `相手.手札: なし → ${nm(VAN)}`],
    ignore: NOISE,
})
console.log("=== 015-1 動く：B を選ぶと、合体していない相手のスピリット1体を選んで手札へ（コスト5でも戻せる） ===")
scenario({
    name: "sd20-015-b",
    start: S015({ spirits: [{ card: MEGA, label: "選ぶ" }, { card: VAN, label: "残す" }] }),
    steps(t) {
        cast(t)
        pickOption(t, 1)
        tryAns(t, pick(t, "選ぶ"))
    },
    expect: [...H15, gone("選ぶ"), `相手.手札: なし → ${nm(MEGA)}`],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：B は合体しているスピリットを選べない（合体していない1体だけが戻る） ===")
scenario({
    name: "sd20-015-b-combined",
    start: S015({ spirits: [{ card: R4, cores: 2, label: "合体", brave: { card: BRAVE, label: "ブレイヴ" } }, { card: MEGA, label: "単体" }] }),
    steps(t) {
        cast(t)
        pickOption(t, 1)
        tryAns(t, pick(t, "合体"), pick(t, "単体"))
    },
    expect: [...H15, gone("単体"), `相手.手札: なし → ${nm(MEGA)}`],
    ignore: new RegExp(`${NOISE.source}|^相手\\.合体\\.(BP|Lv)$`),
})
console.log("=== 015-1 動かない：B は相手のアルティメットを選べない ===")
scenario({
    name: "sd20-015-b-ultimate",
    start: S015({ ultimates: [{ card: LOWU, label: "低BPのU" }], spirits: [{ card: MEGA, label: "単体" }] }),
    steps(t) {
        cast(t)
        pickOption(t, 1)
        tryAns(t, pick(t, "低BPのU"), pick(t, "単体"))
    },
    expect: [...H15, gone("単体"), `相手.手札: なし → ${nm(MEGA)}`],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：B は【装甲：白】の相手を選べない ===")
scenario({
    name: "sd20-015-b-armor",
    start: S015({ spirits: [{ card: FRES, rested: true, label: "装甲" }, { card: MEGA, label: "単体" }] }),
    steps(t) {
        cast(t)
        pickOption(t, 1)
        tryAns(t, pick(t, "装甲"), pick(t, "単体"))
    },
    expect: [...H15, gone("単体"), `相手.手札: なし → ${nm(MEGA)}`],
    ignore: NOISE,
})

// ---- 016 ----
const H16 = ["自分.手札: ブリッツオーダー → なし", `自分.トラッシュ: なし → ${nm(M016)}`]
const S016 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ interactive: true, me: { hand: [M016], ...me }, opp })
const run016 = (t: ScenarioCtx): void => {
    cast(t)
    for (let i = 0; i < 2; i++) tryAns(t, pick(t, "戻す"), pick(t, "回復する"))
}
console.log("=== 016-1 動く：相手のスピリット1体を戻し、その後、疲労状態の自分のスピリット1体を回復させる ===")
scenario({
    name: "sd20-016-both",
    start: S016({ spirits: [{ card: WGUN, rested: true, label: "回復する" }] }, { spirits: [{ card: VAN, label: "戻す" }] }),
    steps: run016,
    expect: [...H16, gone("戻す"), `相手.手札: なし → ${nm(VAN)}`, "自分.回復する.疲労: true → false"],
    ignore: NOISE,
})
console.log("=== 016-1 動かない：相手のスピリットがいなくても、自分のスピリットの回復だけは行う ===")
scenario({
    name: "sd20-016-only-refresh",
    start: S016({ spirits: [{ card: WGUN, rested: true, label: "回復する" }] }, {}),
    steps: run016,
    expect: [...H16, "自分.回復する.疲労: true → false"],
    ignore: NOISE,
})
console.log("=== 016-1 動かない：自分のスピリットがいなければ戻すだけ ===")
scenario({
    name: "sd20-016-only-return",
    start: S016({}, { spirits: [{ card: VAN, label: "戻す" }] }),
    steps: run016,
    expect: [...H16, gone("戻す"), `相手.手札: なし → ${nm(VAN)}`],
    ignore: NOISE,
})
console.log("=== 016-1 動かない：自分の疲労状態のアルティメットは回復できない（スピリットではない）。戻すだけ ===")
scenario({
    name: "sd20-016-ultimate-not-refreshed",
    start: S016({ ultimates: [{ card: U008, cores: 1, rested: true, label: "回復する" }] }, { spirits: [{ card: VAN, label: "戻す" }] }),
    steps: run016,
    expect: [...H16, gone("戻す"), `相手.手札: なし → ${nm(VAN)}`],
    ignore: NOISE,
})
console.log("=== 016-1 動かない：相手の【装甲：白】のスピリットは戻らない（自分の回復だけ行う） ===")
scenario({
    name: "sd20-016-armor",
    start: S016({ spirits: [{ card: WGUN, rested: true, label: "回復する" }] }, { spirits: [{ card: FRES, rested: true, label: "戻す" }] }),
    steps: run016,
    expect: [...H16, "自分.回復する.疲労: true → false"],
    ignore: NOISE,
})
console.log("=== 016-1 動かない：相手も自分もスピリットがいなければ使用できない ===")
scenario({
    name: "sd20-016-no-target",
    start: S016({}, {}),
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [],
    ignore: NOISE,
})
console.log("すべてのチェックに合格しました 🎉（part1099）")
