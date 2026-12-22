// smoke パート1328（BSC17-u02 の新しい部品 F6・F8。issue #1018）
// F6：バースト条件が『このブレイヴの召喚時』だったか（BSC17-006-2。eventInfo.summonSourceType）
// F8：付与誘発の中の個数＝Uトリガーのヒット数（BSC17-002-3。withUTriggerHits が grantTrigger の action へ入る）
import { assert, getCard } from "./helpers"
import { scenario } from "./scenario"

const BENKEI = "BSC17-006" // アルティメット・グラント・ベンケイ（緑・アルティメット・コスト5）
const SWORDMASTER = "BSC17-002" // アルティメット・ソードマスター・ドラゴン（赤・アルティメット・コスト7）
const BRAVE = "BS10-064" // 骸戦車ゲパルバート（紫・ブレイヴ・コスト3・『このブレイヴの召喚時』1枚ドロー）
const SPIRIT = "BS01-030" // グリプ・ハンズ（紫・スピリット・コスト3・『このスピリットの召喚時』1枚ドロー）
const GREEN = "BS01-050" // ビートビートル（緑・スピリット・コスト0・バニラ。召喚条件用）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BSC17-010" // アルティメット・ヒポグリフィー（黄・アルティメット・コスト5・Lv3 BP6000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BENKEI).name === "アルティメット・グラント・ベンケイ" && getCard(BENKEI).type === "ultimate", "BENKEIはグラント・ベンケイ")
    assert(getCard(SWORDMASTER).name === "アルティメット・ソードマスター・ドラゴン" && getCard(SWORDMASTER).type === "ultimate", "SWORDMASTERはソードマスター・ドラゴン")
    assert(getCard(BRAVE).name === "骸戦車ゲパルバート" && getCard(BRAVE).type === "brave" && getCard(BRAVE).cost === 3, "BRAVEは骸戦車ゲパルバート")
    assert(getCard(SPIRIT).name === "グリプ・ハンズ" && getCard(SPIRIT).type === "spirit" && getCard(SPIRIT).cost === 3, "SPIRITはグリプ・ハンズ")
    assert(getCard(GREEN).name === "ビートビートル" && getCard(GREEN).colors.includes("green"), "GREENは緑スピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ULT).name === "アルティメット・ヒポグリフィー" && getCard(ULT).type === "ultimate", "ULTはヒポグリフィー")
}

console.log("=== F6: BSC17-006-2 『このブレイヴの召喚時』発揮後なら、召喚のその後相手は手札1枚を破棄する ===")
scenario({
    name: "F6-ブレイヴの召喚時発揮後→バースト召喚＋相手は手札1枚を破棄する",
    start: {
        turn: "opp", phase: "main",
        me: { burst: BENKEI, spirits: [{ card: GREEN, label: "G" }] },
        opp: { hand: [BRAVE, VANILLA] },
    },
    steps(t) {
        t.act("opp", { type: "summon", handIndex: 0 })
    },
    expect: [
        "自分.バースト: アルティメット・グラント・ベンケイ → なし",
        "自分.アルティメット・グラント・ベンケイ.場所: なし → アルティメット",
        "自分.アルティメット・グラント・ベンケイ.疲労: なし → false",
        "自分.アルティメット・グラント・ベンケイ.コア: なし → 1",
        "自分.アルティメット・グラント・ベンケイ.Lv: なし → 3",
        "自分.アルティメット・グラント・ベンケイ.BP: なし → 8000",
        "自分.リザーブ: 10 → 9",
        "相手.骸戦車ゲパルバート.場所: なし → フィールド",
        "相手.骸戦車ゲパルバート.疲労: なし → false",
        "相手.骸戦車ゲパルバート.コア: なし → 1",
        "相手.骸戦車ゲパルバート.Lv: なし → 1",
        "相手.骸戦車ゲパルバート.BP: なし → 2000",
        "相手.手札: ロクケラトプス、骸戦車ゲパルバート → ロクケラトプス",
        "相手.トラッシュ: なし → ロクケラトプス",
        "相手.デッキ枚数: 40 → 39",
        "相手.リザーブ: 10 → 6",
        "相手.トラッシュのコア: 0 → 3",
    ],
})
scenario({
    name: "F6-スピリットの召喚時発揮後→バースト召喚のみで手札破棄はしない",
    start: {
        turn: "opp", phase: "main",
        me: { burst: BENKEI, spirits: [{ card: GREEN, label: "G" }] },
        opp: { hand: [SPIRIT, VANILLA] },
    },
    steps(t) {
        t.act("opp", { type: "summon", handIndex: 0 })
    },
    expect: [
        "自分.バースト: アルティメット・グラント・ベンケイ → なし",
        "自分.アルティメット・グラント・ベンケイ.場所: なし → アルティメット",
        "自分.アルティメット・グラント・ベンケイ.疲労: なし → false",
        "自分.アルティメット・グラント・ベンケイ.コア: なし → 1",
        "自分.アルティメット・グラント・ベンケイ.Lv: なし → 3",
        "自分.アルティメット・グラント・ベンケイ.BP: なし → 8000",
        "自分.リザーブ: 10 → 9",
        "相手.グリプ・ハンズ.場所: なし → フィールド",
        "相手.グリプ・ハンズ.疲労: なし → false",
        "相手.グリプ・ハンズ.コア: なし → 1",
        "相手.グリプ・ハンズ.Lv: なし → 1",
        "相手.グリプ・ハンズ.BP: なし → 2000",
        "相手.手札: グリプ・ハンズ、ロクケラトプス → ロクケラトプス、ロクケラトプス",
        "相手.デッキ枚数: 40 → 39",
        "相手.リザーブ: 10 → 6",
        "相手.トラッシュのコア: 0 → 3",
    ],
})

console.log("=== F8: BSC17-002-3 ヒットしたUトリガー1回につき、相手のスピリットにブロックされたらライフのコア1個をリザーブへ ===")
const deck2hit = [VANILLA, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
const deck1hit = [VANILLA, SWORDMASTER, ...Array.from({ length: 38 }, () => VANILLA)]
scenario({
    name: "F8-2回ヒットしてスピリットにブロックされたらライフのコア2個をリザーブへ",
    start: {
        turn: "me", phase: "attack",
        me: { ultimates: [{ card: SWORDMASTER, label: "S", cores: 3 }] },
        opp: { deck: deck2hit, spirits: [{ card: VANILLA, label: "B" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("S") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("B") })
        t.closeFlash()
    },
    expect: [
        "自分.S.疲労: false → true",
        "相手.B.場所: フィールド → なし",
        "相手.トラッシュ: なし → ロクケラトプス、ロクケラトプス、ロクケラトプス",
        "相手.デッキ枚数: 40 → 38",
        "相手.ライフ: 5 → 3",
        "相手.リザーブ: 10 → 13",
    ],
})
scenario({
    name: "F8-1回だけヒットしてスピリットにブロックされたらライフのコア1個だけをリザーブへ",
    start: {
        turn: "me", phase: "attack",
        me: { ultimates: [{ card: SWORDMASTER, label: "S", cores: 3 }] },
        opp: { deck: deck1hit, spirits: [{ card: VANILLA, label: "B" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("S") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("B") })
        t.closeFlash()
    },
    expect: [
        "自分.S.疲労: false → true",
        "相手.B.場所: フィールド → なし",
        "相手.トラッシュ: なし → アルティメット・ソードマスター・ドラゴン、ロクケラトプス、ロクケラトプス",
        "相手.デッキ枚数: 40 → 38",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 12",
    ],
})
scenario({
    name: "F8-2回ヒットしても相手のアルティメットにブロックされたらライフは減らない",
    start: {
        turn: "me", phase: "attack",
        me: { ultimates: [{ card: SWORDMASTER, label: "S", cores: 3 }] },
        opp: { deck: deck2hit, ultimates: [{ card: ULT, label: "U" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("S") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("U") })
        t.closeFlash()
    },
    expect: [
        "自分.S.疲労: false → true",
        "相手.U.場所: アルティメット → なし",
        "相手.トラッシュ: なし → アルティメット・ヒポグリフィー、ロクケラトプス、ロクケラトプス",
        "相手.デッキ枚数: 40 → 38",
        "相手.リザーブ: 10 → 11",
    ],
})

console.log("すべてのチェックに合格しました 🎉（part1328）")
