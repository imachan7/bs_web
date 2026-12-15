// smoke パート1442（#1281：AIデッキ「開始まで不明ランダム」の候補絞り込みと開始時抽選）
// 画面側（ケース・セレクト・保存値に名前が出ない／手動選択で解除）は ui-gallery の aiDeckRandomEra 場面で固定する
import { assert } from "./helpers"
import { decksInEraRange, pickRandomDeck } from "../../public/src/deckEra"

console.log("=== 不明ランダムの候補は範囲内だけ ===")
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

console.log("=== 開始時の抽選は範囲内から引く ===")
{
    const decks = [
        { value: "a", eraIndex: 0 },
        { value: "b", eraIndex: 1 },
        { value: "c", eraIndex: 1 },
        { value: "d", eraIndex: 4 },
    ]
    // 開始時は現在の選択（目印）を持たないので、候補のどれも引ける
    for (const r of [0, 0.49, 0.5, 0.99]) {
        const picked = pickRandomDeck(decksInEraRange(decks, { kind: "only", eraIndex: 1 }), { kind: "all" }, "", () => r)
        assert(picked?.value === "b" || picked?.value === "c", `星座編のみから引く（rand=${r}）`)
    }
    assert(pickRandomDeck(decksInEraRange(decks, { kind: "only", eraIndex: 5 }), { kind: "all" }, "") === null, "候補0件は開始時に引けない（null）")
}

console.log("すべてのチェックに合格しました 🎉（part1442）")
