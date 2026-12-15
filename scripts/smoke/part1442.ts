// smoke パート1442（#1281：「ランダム対戦する」の候補絞り込みと押下時抽選／#1285：範囲の細かい指定）
// 画面側（ボタン2つ・デッキ名表示・編バッジなし）は ui-gallery の aiDeckRandomEra 場面で、
// 範囲指定（トグル・候補選択・候補件数）は aiDeckRandomScope 場面で固定する
import { assert } from "./helpers"
import { decksInEraRange, pickRandomDeck, randomCandidates, type RandomScopeSettings } from "../../public/src/deckEra"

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

console.log("=== 選択したデッキだけを相手にする（#1285） ===")
{
    const decks = [
        { value: "custom:自作A", eraIndex: 1 },
        { value: "custom:自作B", eraIndex: 4 },
        { value: "sd02", eraIndex: 0 },
        { value: "sd29", eraIndex: 5 },
        { value: "sj13_robo", eraIndex: 3 },
    ]
    const off: RandomScopeSettings = { selectedOnly: false, selectedValues: ["sd29"] }
    const values = (scope: RandomScopeSettings, range: Parameters<typeof randomCandidates>[1] = { kind: "all" }) =>
        randomCandidates(decks, range, scope).map((d) => d.value).join(",")

    // トグルOFFは今までどおり編範囲が候補（選択集合は効かない）
    assert(values(off) === "custom:自作A,custom:自作B,sd02,sd29,sj13_robo", "トグルOFF・全区分は全候補")
    assert(values(off, { kind: "upTo", eraIndex: 1 }) === "custom:自作A,sd02", "トグルOFFは編範囲で絞る")
    // トグルONは選択集合だけが候補。編範囲とは別（構築済み・ネタデッキも環境と無関係に選べる）
    const on: RandomScopeSettings = { selectedOnly: true, selectedValues: ["sd29", "custom:自作A"] }
    assert(values(on, { kind: "only", eraIndex: 0 }) === "custom:自作A,sd29", "選択デッキだけは編範囲に関係なく選択集合")
    assert(values({ ...on, selectedValues: [] }) === "", "未選択のまま選択デッキだけは候補0件")
    assert(values({ ...on, selectedValues: ["消えたデッキ"] }) === "", "存在しない選択は候補に入らない")
    // 選択集合からの抽選も集合内だけを引く
    for (const r of [0, 0.49, 0.5, 0.99]) {
        const picked = pickRandomDeck(randomCandidates(decks, { kind: "all" }, on), { kind: "all" }, "", () => r)
        assert(picked?.value === "custom:自作A" || picked?.value === "sd29", `選択集合から引く（rand=${r}）`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1442）")
