// smoke パート1440（#1277：環境区分（編）の判定・範囲・ランダム選択・棚の区分け）
import { assert } from "./helpers"
import {
    ERAS,
    deckEraIndex,
    eraInRange,
    eraIndexOfCardId,
    eraIndexOfSeries,
    eraLabel,
    AFTER_ERA_INDEX,
    eraRangeOptions,
    groupByEra,
    parseEraRange,
    pickRandomDeck,
} from "../../shared/deckEra"
import { seriesByEra } from "../../public/src/deck/logic/series"

console.log("=== 編の定義とカード・弾の判定 ===")
{
    assert(ERAS.length === 11, "編は11")
    assert(eraIndexOfSeries("BS01") === 0 && eraIndexOfSeries("BS09") === 0, "BS01-09は第一弾〜超星")
    assert(eraIndexOfSeries("SD02") === 0 && eraIndexOfSeries("SD03") === 1, "SD02まで第一弾〜超星、SD03から星座編")
    assert(eraIndexOfSeries("BS13") === 1 && eraIndexOfSeries("BS14") === 2, "BS13星座編・BS14覇王編")
    assert(eraIndexOfSeries("SD18") === 3 && eraIndexOfSeries("SD19") === 4, "SD18剣刃編・SD19アルティメット編")
    assert(eraIndexOfSeries("BS30") === 4 && eraIndexOfSeries("BS31") === 5, "BS30アルティメット編・BS31烈火伝編")
    assert(eraIndexOfSeries("SD29") === 5 && eraIndexOfSeries("SD32") === 5, "SD29-32は烈火伝編")
    assert(eraIndexOfSeries("SD33") === 6 && eraIndexOfSeries("BSC29") === 6, "SD33・BSC29は十二神皇編")
    assert(eraIndexOfSeries("BS34") === 5 && eraIndexOfSeries("BS39") === 6 && eraIndexOfSeries("BS55") === 10 && eraIndexOfSeries("BS56") === AFTER_ERA_INDEX, "BS39は十二神皇編・BS55は転醒編・BS56はその後")
    assert(eraIndexOfCardId("BS12-001") === 1, "カードIDから判定できる")
    assert(eraIndexOfCardId("BS55-XX01") === 10, "BS55-XX01は転醒編")
}

console.log("=== デッキの環境区分は最も新しい編 ===")
{
    assert(deckEraIndex({ "BS01-001": 40 }) === 0, "BS01のみは第一弾〜超星")
    assert(deckEraIndex({ "BS01-001": 39, "BS12-001": 1 }) === 1, "1枚でも新しい編があればそちら")
    assert(deckEraIndex({ "BS12-001": 39, "SD29-001": 1 }) === 5, "SDも判定に入る")
    assert(deckEraIndex({ "BS12-001": 39, "BSC15-001": 1 }) === 4, "BSC15はアルティメット編として判定に入る")
    assert(deckEraIndex({ "BS12-001": 39, "P13-01": 1 }) === 3, "P13は剣刃編として判定に入る")
    assert(deckEraIndex({ "BSC15-001": 40 }) === 4, "BSCのみでも区分が決まる")
    assert(deckEraIndex({ "P13-01": 40 }) === 3, "P13のみは剣刃編")
    assert(deckEraIndex({ "ZZ99-001": 40 }) === null, "判定できるカードが無ければその他")
    assert(deckEraIndex({ "BS33-001": 39, "BS56-XX01": 1 }) === AFTER_ERA_INDEX, "将来弾が入れば転醒編より後")
    assert(deckEraIndex({ "BS31-001": 0, "BS01-001": 40 }) === 0, "枚数0のカードは数えない")
    assert(deckEraIndex({}) === null, "空デッキはその他")
    assert(eraLabel(1) === "星座編" && eraLabel(null) === "その他" && eraLabel(AFTER_ERA_INDEX) === "転醒編より後", "表示名")
}

console.log("=== 弾の絞り込み（編 → 通常弾・デッキ・BSC・プロモ） ===")
{
    const groups = seriesByEra(["BS55", "P@", "BS12", "SD03", "BSC15", "P@5", "BS31", "BS01", "BSC20", "SD29"])
    assert(groups.map((g) => g.heading).join(",") === "第一弾〜超星,星座編,アルティメット編,烈火伝編,転醒編,その他", "編の古い順。表に無い編も名前から分ける。空の編は出さない")
    const rekka = groups.find((g) => g.heading === "烈火伝編")!
    assert(rekka.items.map((i) => `${i.row}:${i.value}`).join(",") === "通常弾:BS31,デッキ:SD29,BSC:BSC20,プロモ:P@5", "編の中は通常弾・デッキ・BSC・プロモの順")
    assert(rekka.items[0]!.text === "BS31 烈火伝 第1章" && rekka.items[3]!.text === "P", "弾は番号と名前、プロモは頭の英字")
}

console.log("=== 範囲（全区分／〜○○編／○○編のみ） ===")
{
    assert(eraRangeOptions().length === 1 + ERAS.length * 2, "選択肢は全区分＋編の数×2")
    assert(parseEraRange("all").kind === "all", "all")
    assert(parseEraRange("upTo:1").kind === "upTo", "upTo")
    assert(parseEraRange("only:5").kind === "only", "only")
    assert(parseEraRange("bogus").kind === "all", "不正な値は全区分")
    assert(parseEraRange("only:99").kind === "all", "範囲外の編は全区分")
    assert(eraInRange(null, { kind: "all" }), "その他は全区分に入る")
    assert(!eraInRange(null, { kind: "upTo", eraIndex: 5 }), "その他は〜○○編に入らない")
    assert(!eraInRange(null, { kind: "only", eraIndex: 0 }), "その他は○○編のみに入らない")
    assert(eraInRange(0, { kind: "upTo", eraIndex: 1 }) && eraInRange(1, { kind: "upTo", eraIndex: 1 }), "〜星座編はそれ以前全部")
    assert(!eraInRange(2, { kind: "upTo", eraIndex: 1 }), "〜星座編に覇王編は入らない")
    assert(eraInRange(1, { kind: "only", eraIndex: 1 }) && !eraInRange(0, { kind: "only", eraIndex: 1 }), "星座編のみ")
    assert(eraInRange(AFTER_ERA_INDEX, { kind: "all" }), "転醒編より後は全区分に入る")
    assert(!eraInRange(AFTER_ERA_INDEX, { kind: "upTo", eraIndex: 5 }), "転醒編より後は〜烈火伝編に入らない")
    assert(!eraInRange(AFTER_ERA_INDEX, { kind: "only", eraIndex: 5 }), "転醒編より後は烈火伝編のみに入らない")
}

console.log("=== ランダム選択 ===")
{
    const decks = [
        { value: "a", eraIndex: 0 },
        { value: "b", eraIndex: 1 },
        { value: "c", eraIndex: 1 },
        { value: "d", eraIndex: null },
    ]
    assert(pickRandomDeck(decks, { kind: "only", eraIndex: 3 }, "a") === null, "候補0件はnull（選ばない）")
    assert(pickRandomDeck(decks, { kind: "only", eraIndex: 0 }, "x", () => 0)?.value === "a", "候補1件はそれ")
    // 再抽選では現在のデッキを避ける（乱数がどこを指しても現在以外）
    for (const r of [0, 0.49, 0.5, 0.99]) {
        const picked = pickRandomDeck(decks, { kind: "only", eraIndex: 1 }, "b", () => r)
        assert(picked?.value === "c", `現在bを避けてcを選ぶ（rand=${r}）`)
    }
    // 候補が現在の1件だけならそれを選ぶ
    assert(pickRandomDeck(decks, { kind: "only", eraIndex: 0 }, "a", () => 0)?.value === "a", "候補が現在のみなら現在")
    // 全区分にはその他も入る
    assert(pickRandomDeck(decks, { kind: "all" }, "a", () => 0.99)?.value === "d", "全区分はその他も候補")
}

console.log("=== 棚の区分け（古い順・その他は最後・空の編は出さない） ===")
{
    const items = [
        { name: "x", eraIndex: 5 },
        { name: "y", eraIndex: null },
        { name: "z", eraIndex: 0 },
        { name: "w", eraIndex: 5 },
        { name: "v", eraIndex: AFTER_ERA_INDEX },
    ]
    const groups = groupByEra(items, (it) => it.eraIndex)
    assert(groups.map((g) => g.heading).join(",") === "第一弾〜超星,烈火伝編,転醒編より後,その他", "見出しの順")
    assert(groups[1]!.items.length === 2, "同じ編はまとまる")
    assert(groupByEra([], (it: { eraIndex: number | null }) => it.eraIndex).length === 0, "空なら見出しなし")
}

console.log("=== 現在のプールの全接頭辞・番号帯の区分（#1277追加指示） ===")
{
    // data/cards の cardId 接頭辞一覧（2026-12-15 時点）。新しい接頭辞が増えたらここに足す
    const expected: Record<string, number | null> = {
        BSC05: 1, BSC15: 4, BSC16: 4, BSC17: 4, BSC18: 4, BSC19: 4,
        CP13: 3, EX13: 3, LM13: 3, P13: 3, PX13: 3, SJ13: 3, X13: 3, PB13: 3,
        SJ12: 2, KA12: 2, KF: 2, PB12: 2, GX12: 2,
        CP14: 4, P14: 4, PX14: 4, LM14: 4, SJ14: 4, LM15: 5,
        PB15: 5,
        PB14: AFTER_ERA_INDEX, BS55: 10,
    }
    for (const [series, era] of Object.entries(expected)) {
        assert(eraIndexOfSeries(series) === era, `${series} は ${eraLabel(era)}`)
    }
    // BSC の期割り当て境界
    assert(eraIndexOfSeries("BSC04") === 0 && eraIndexOfSeries("BSC08") === 1 && eraIndexOfSeries("BSC11") === 2, "BSC01-04/05-08/09-11")
    assert(eraIndexOfSeries("BSC14") === 3 && eraIndexOfSeries("BSC20") === 5 && eraIndexOfSeries("BSC24") === 5, "BSC12-14/20-24")
    assert(eraIndexOfSeries("BSC25") === 6 && eraIndexOfSeries("BSC30") === 7 && eraIndexOfSeries("BSC32") === 8 && eraIndexOfSeries("BSC34") === 9 && eraIndexOfSeries("BSC36") === 10 && eraIndexOfSeries("BSC38") === AFTER_ERA_INDEX, "BSC25は十二神皇編・BSC30は煌臨編・BSC32は神煌臨編・BSC34は超煌臨編・BSC36は転醒編・BSC38はその後")
    // 第7期プロモ（プールにまだ無い）と単体確認カード
    assert(eraIndexOfSeries("P15") === 5 && eraIndexOfSeries("PX15") === 5 && eraIndexOfSeries("SJ15") === 5, "P15・PX15・SJ15は烈火伝編")
    assert(eraIndexOfCardId("X13-09") === 5 && eraIndexOfCardId("X13-01") === 3, "X13-09だけ烈火伝編、他は剣刃編")
    assert(eraIndexOfCardId("PB14-X01") === AFTER_ERA_INDEX, "PB14-X01は真・転醒編（転醒編より後）")
    // 年なし連番の番号帯（境の両側）
    const bands: [string, number][] = [
        ["P001", 0], ["P026", 0], ["P027", 1], ["P048", 1], ["P049", 2], ["P084", 2],
        ["PX01", 0], ["PX07", 0], ["PX08", 1], ["PX13", 1], ["PX14", 2], ["PX19", 2],
        ["X001", 0], ["X004", 0], ["X005", 1], ["X011", 1], ["X012", 2], ["X022", 2],
        ["EX001", 0], ["EX006", 0], ["EX007", 1], ["EX014", 1], ["EX015", 2], ["EX026", 2], ["EX027", 3], ["EX032", 3],
        ["GX01", 1], ["GX02", 0], ["GX08", 0], ["GX09", 1], ["GX20", 1], ["GX21", 2], ["GX26", 2],
    ]
    for (const [cardId, era] of bands) {
        assert(eraIndexOfCardId(cardId) === era, `${cardId} は ${eraLabel(era)}`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1440）")
