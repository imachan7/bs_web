// smoke パート1550（#1491：BS34-080 舞華ドローのフラッシュ効果。BP-3000でBP0になった相手を破壊して1枚ドローする。内側 sequence に keepScope が無く破壊だけ空振りしていた）
import { assert, getCard } from "./helpers"
import { scenario } from "./scenario"

const MAIKA = "BS34-080" // 舞華ドロー（黄・マジック・コスト3・フラッシュ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000・バニラ）
const SIEGFRIED = "BS01-X01" // 龍皇ジークフリード（赤・コスト6・Lv1 BP4000）
const NEO_ARK = "BS25-003" // 生還者ネオ・アーク（赤・コスト3・Lv1 BP3000・相手の効果で破壊されない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MAIKA).name === "舞華ドロー" && getCard(MAIKA).type === "magic" && getCard(MAIKA).cost === 3 && getCard(MAIKA).flash === true, "MAIKAはコスト3のフラッシュマジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).levels[0]!.bp === 1000, "VANILLAはLv1 BP1000")
    assert(getCard(SIEGFRIED).name === "龍皇ジークフリード" && getCard(SIEGFRIED).levels[0]!.bp === 4000, "SIEGFRIEDはLv1 BP4000")
    assert(getCard(NEO_ARK).name === "生還者ネオ・アーク" && getCard(NEO_ARK).levels[0]!.bp === 3000, "NEO_ARKはLv1 BP3000")
    assert(getCard(NEO_ARK).effect.includes("相手の効果で破壊されない"), "NEO_ARKは相手の効果で破壊されない")
}

const castLines = ["自分.リザーブ: 10 → 7", "自分.トラッシュのコア: 0 → 3", "自分.トラッシュ: なし → 舞華ドロー"]
const cast = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0], target: string) => {
    t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(target) })
    t.closeFlash()
}

// BP1000にBP-3000 → BP0になったので破壊し、1枚ドローする
scenario({
    name: "maika-destroy-and-draw",
    start: { me: { hand: [MAIKA] }, opp: { spirits: [{ card: VANILLA }] } },
    steps: (t) => cast(t, "ロクケラトプス"),
    expect: [
        ...castLines,
        "自分.手札: 舞華ドロー → ロクケラトプス",
        "自分.デッキ枚数: 40 → 39",
        "相手.ロクケラトプス.場所: フィールド → なし",
        "相手.リザーブ: 10 → 11",
        "相手.トラッシュ: なし → ロクケラトプス",
    ],
})

// BP4000はBP-3000してもBP1000で残る。破壊もドローも無い
scenario({
    name: "maika-bp4000-no-destroy-no-draw",
    start: { me: { hand: [MAIKA] }, opp: { spirits: [{ card: SIEGFRIED }] } },
    steps: (t) => cast(t, "龍皇ジークフリード"),
    expect: [...castLines, "自分.手札: 舞華ドロー → なし", "相手.龍皇ジークフリード.BP: 4000 → 1000"],
})

// 破壊されない相手がBP0になっても、破壊はされずドローはできる（Q25474）
scenario({
    name: "maika-indestructible-draw-only",
    start: { me: { hand: [MAIKA] }, opp: { spirits: [{ card: NEO_ARK }] } },
    steps: (t) => cast(t, "生還者ネオ・アーク"),
    expect: [
        ...castLines,
        "自分.手札: 舞華ドロー → ロクケラトプス",
        "自分.デッキ枚数: 40 → 39",
        "相手.生還者ネオ・アーク.BP: 3000 → 0",
    ],
})

console.log("すべてのチェックに合格しました 🎉（part1550）")
