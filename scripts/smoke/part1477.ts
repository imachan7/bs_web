// smoke パート1477（#1346：効果以外の項目の staging ズレ修正）
// SD03-011 鎧殻竜グラウン・ギラスはシンボルを持たない（カード画像・staging とも）。
// 合体しても合体スピリットのシンボルは増えない。
// あわせて levels のコア数が staging・カード画像とずれていた2枚の値を固定する。
import { assert, getCard } from "./helpers"
import { scenario } from "./scenario"
import { instanceSymbolCount } from "../../shared/rules/symbols"

const GIRAS = "SD03-011" // 鎧殻竜グラウン・ギラス（赤・ブレイヴ・コスト4・シンボル無し。合体条件コスト3以上）
const METABURN = "BS01-008" // メタルバーン（赤・スピリット・コスト3・Lv1 BP3000・シンボル赤1つ）
const MATENRO = "BS12-063" // 旅団の摩天楼（紫・ネクサス・コスト3）

console.log("=== 前提: データの機械確認 ===")
{
    assert(getCard(GIRAS).name === "鎧殻竜グラウン・ギラス" && getCard(GIRAS).symbol.length === 0, "グラウン・ギラスはシンボルを持たない")
    assert(getCard("BS14-069").levels[0]!.cores === 1, "タランチューのLv1はコア1個（カード画像・staging と同じ）")
    const dryan = getCard("BS28-X08").levels.map((l) => l.cores).join(",")
    assert(dryan === "1,2,4,6", `アルティメット・ドライアンのLv3〜6のコア数は1,2,4,6（実際: ${dryan}）`)
}

console.log("=== SD03-011 合体してもシンボルは増えず、ライフは1つだけ減る ===")
scenario({
    name: "girasCombineNoSymbol",
    start: {
        interactive: true,
        me: { spirits: [{ card: METABURN, cores: 1 }], hand: [GIRAS] },
        opp: { nexuses: [{ card: MATENRO, label: "摩天楼A" }, { card: MATENRO, label: "摩天楼B" }] },
    },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0, braveTargetInstanceId: t.id("メタルバーン") })
        t.act("me", { type: "resolveChoice", instanceId: t.id("摩天楼A") }) // 召喚時：Aを破壊
        const host = t.state.players[t.me].field.spirits.find((x) => x.cardId === METABURN)
        assert(host !== undefined && instanceSymbolCount(host) === 1, "合体スピリットのシンボルは赤1つのまま")
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("メタルバーン") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.手札: 鎧殻竜グラウン・ギラス → なし",
        "自分.リザーブ: 10 → 7", // コスト4−軽減1（メタルバーンの赤シンボル）
        "自分.トラッシュのコア: 0 → 3",
        "自分.鎧殻竜グラウン・ギラス.場所: なし → 合体",
        "自分.鎧殻竜グラウン・ギラス.疲労: なし → false",
        "自分.鎧殻竜グラウン・ギラス.コア: なし → 0",
        "自分.鎧殻竜グラウン・ギラス.Lv: なし → 1",
        "自分.メタルバーン.BP: 3000 → 6000", // 合体時BP+3000
        "自分.メタルバーン.疲労: false → true",
        "相手.摩天楼A.場所: ネクサス → なし",
        "相手.摩天楼B.場所: ネクサス → なし",
        "相手.トラッシュ: なし → 旅団の摩天楼、旅団の摩天楼",
        "相手.リザーブ: 10 → 13", // ネクサス2コア＋ライフ1コア
        "相手.ライフ: 5 → 4", // シンボル1つ分だけ減る
    ],
})

console.log("すべてのチェックに合格しました 🎉（part1477）")
