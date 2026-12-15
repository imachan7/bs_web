// smoke パート1442（#1281：「ランダム対戦する」の候補絞り込みと押下時抽選）
// 画面側（ボタン2つ・デッキ名表示・編バッジなし）は ui-gallery の aiDeckRandomEra 場面で固定する
import { assert } from "./helpers"
import { decksInEraRange, pickRandomDeck } from "../../public/src/deckEra"

console.log("=== ランダム対戦の候補は範囲内だけ ===")
{
    const decks = [
        { value: "a", eraIndex: 0 },
        { value: "b", eraIndex: 1 },
        { value: "c", eraIndex: 3 },
        { value: "d", eraIndex: null },
        { value: "e", eraIndex: 6 },
    ]
    assert(decksInEraRange(decks, { kind: "all" }).length === 5, "全区分はその他・烈火伝編より後も候補")
    assert(decksInEraRange(decks, { kind: "upTo", eraIndex: 1 }).map((d) => d.value).join(",") === "a,b", "〜星座編はそれ以前だけ")
    assert(decksInEraRange(decks, { kind: "only", eraIndex: 3 }).map((d) => d.value).join(",") === "c", "剣刃編のみは剣刃編だけ")
    assert(decksInEraRange(decks, { kind: "only", eraIndex: 5 }).length === 0, "候補0件の範囲は0件（押した時点で分かる）")
}

console.log("=== 押したその場の抽選は範囲内から引く ===")
{
    const decks = [
        { value: "a", eraIndex: 0 },
        { value: "b", eraIndex: 1 },
        { value: "c", eraIndex: 1 },
        { value: "d", eraIndex: 4 },
    ]
    // 現在の選択に関係なく、範囲内の候補のどれも引ける
    for (const r of [0, 0.49, 0.5, 0.99]) {
        const picked = pickRandomDeck(decksInEraRange(decks, { kind: "only", eraIndex: 1 }), { kind: "all" }, "", () => r)
        assert(picked?.value === "b" || picked?.value === "c", `星座編のみから引く（rand=${r}）`)
    }
    assert(pickRandomDeck(decksInEraRange(decks, { kind: "only", eraIndex: 5 }), { kind: "all" }, "") === null, "候補0件は引けない（null。開始せず表示する）")
}

console.log("すべてのチェックに合格しました 🎉（part1442）")
