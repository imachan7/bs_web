// smoke パート1325（BSC15-010 ブリガン・ゴレム e2／BSC19-001 デストロイア（幼体）e2：
// 全カードの火入れでは条件がそろわず未実行だった2件の場面テスト。issue #1014）
import { assert, getCard } from "./helpers"
import { scenario } from "./scenario"

const BRIGAND = "BSC15-010" // ブリガン・ゴレム（青・スピリット・コスト4・Lv1 BP3000）
const DESTROYAH = "BSC19-001" // デストロイア（幼体）（赤・スピリット・コスト1・Lv1 BP1000）
const SPINO = "BS01-015" // スピノアックス（「ブロックされない」効果を持つスピリット・Lv1 BP3000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BRIGAND).name === "ブリガン・ゴレム" && getCard(BRIGAND).type === "spirit" && getCard(BRIGAND).cost === 4, "BRIGANDはブリガン・ゴレム")
    assert(getCard(DESTROYAH).name === "デストロイア（幼体）" && getCard(DESTROYAH).type === "spirit" && getCard(DESTROYAH).cost === 1, "DESTROYAHはデストロイア（幼体）")
    assert(getCard(SPINO).name === "スピノアックス" && getCard(SPINO).type === "spirit", "SPINOはスピノアックス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

console.log("=== BSC15-010-e2 フラッシュ『相手のアタックステップ』自分のスピリット1体を疲労させることで、「ブロックされない」効果を持つ相手のスピリット1体を破壊する ===")
scenario({
    name: "BSC15-010-e2-自分を疲労させて「ブロックされない」効果を持つ相手スピリットを破壊する（持たない相手スピリットは残る）",
    start: {
        turn: "opp", phase: "attack",
        me: { spirits: [{ card: BRIGAND, label: "G" }] },
        opp: { spirits: [{ card: SPINO, label: "U" }, { card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("U") })
        t.act("me", { type: "activateAbility", instanceId: t.id("G"), effectId: "BSC15-010-e2" })
    },
    expect: [
        "自分.G.疲労: false → true",
        "相手.U.場所: フィールド → なし",
        "相手.トラッシュ: なし → スピノアックス",
        "相手.リザーブ: 10 → 11",
    ],
})
scenario({
    name: "BSC15-010-e2-「ブロックされない」効果を持つ相手スピリットがいなければ起動できない（疲労もしない）",
    start: {
        turn: "opp", phase: "attack",
        me: { spirits: [{ card: BRIGAND, label: "G" }] },
        opp: { spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("V") })
        t.actRejected("me", { type: "activateAbility", instanceId: t.id("G"), effectId: "BSC15-010-e2" })
    },
    expect: ["相手.V.疲労: false → true"],
})

console.log("=== BSC19-001-e2 『自分のメインステップ』「デストロイア」名の自分のスピリット4体を破壊することで、手札の「デストロイア」名スピリット1枚を無償召喚する ===")
scenario({
    name: "BSC19-001-e2-デストロイア4体を破壊して手札のデストロイアを無償召喚する",
    start: {
        me: {
            hand: [DESTROYAH],
            spirits: [
                { card: DESTROYAH, label: "D1" }, { card: DESTROYAH, label: "D2" },
                { card: DESTROYAH, label: "D3" }, { card: DESTROYAH, label: "D4" },
            ],
        },
    },
    steps(t) {
        t.act("me", { type: "activateAbility", instanceId: t.id("D1"), effectId: "BSC19-001-e2" })
    },
    expect: [
        "自分.D1.場所: フィールド → なし",
        "自分.D2.場所: フィールド → なし",
        "自分.D3.場所: フィールド → なし",
        "自分.D4.場所: フィールド → なし",
        "自分.トラッシュ: なし → デストロイア（幼体）、デストロイア（幼体）、デストロイア（幼体）、デストロイア（幼体）",
        "自分.手札: デストロイア（幼体） → なし",
        "自分.リザーブ: 10 → 13",
        "自分.デストロイア（幼体）.場所: なし → フィールド",
        "自分.デストロイア（幼体）.疲労: なし → false",
        "自分.デストロイア（幼体）.コア: なし → 1",
        "自分.デストロイア（幼体）.Lv: なし → 1",
        "自分.デストロイア（幼体）.BP: なし → 1000",
    ],
})
scenario({
    name: "BSC19-001-e2-デストロイアが3体しかいなければ起動できない（破壊も召喚もしない）",
    start: {
        me: {
            hand: [DESTROYAH],
            spirits: [
                { card: DESTROYAH, label: "D1" }, { card: DESTROYAH, label: "D2" },
                { card: DESTROYAH, label: "D3" },
            ],
        },
    },
    steps(t) {
        t.actRejected("me", { type: "activateAbility", instanceId: t.id("D1"), effectId: "BSC19-001-e2" })
    },
    expect: [],
})

console.log("すべてのチェックに合格しました 🎉（part1325）")
