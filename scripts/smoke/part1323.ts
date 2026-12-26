// smoke パート1323（#943：デッキをリンク／文字列で別端末へ移す。符号化の往復と棚への追加計画）
// 符号化は CompressionStream を使うため非同期。ランナーの集計（summary）は同期に走るので、
// 非同期側の失敗はこのパート内で数えて process.exitCode に反映する（失敗があっても合格扱いにしないため）
import { deflateRawSync } from "node:zlib"
import { assert, asyncPart, getCard } from "./helpers"
import { loadAllCards } from "../../data/loadCards"
import { DECK_RECIPES } from "../../data/constants"
import { deckCopyLimit } from "../../shared/deckLimit"
import { validateImport } from "../../public/src/deck/logic/deckImport"
import {
    decodeDeckString,
    encodeDeckString,
    extractDeckLinkPayload,
    planShelfImport,
    sameDeckCards,
    type DeckLinkEntry,
} from "../../public/src/deck/logic/deckLink"

// ── 同期で済む部分（リンクからの取り出し・棚への追加計画） ──

const payloadProbe = "1.dGVzdA"
const foundD = extractDeckLinkPayload(`https://bs-web-battle.app/deck.html#d=${payloadProbe}`)
assert(foundD?.kind === "d" && foundD.payload === payloadProbe, "#d= リンクから取り出せる")
const foundDs = extractDeckLinkPayload(`https://bs-web-battle.app/deck.html#ds=${payloadProbe}`)
assert(foundDs?.kind === "ds" && foundDs.payload === payloadProbe, "#ds= リンクから取り出せる")
const foundRaw = extractDeckLinkPayload(payloadProbe)
assert(foundRaw?.kind === "raw" && foundRaw.payload === payloadProbe, "文字列そのままでも取り出せる")
assert(extractDeckLinkPayload("ただの文章") === null, "関係ないテキストは null")

const deckA: DeckLinkEntry = { name: "赤デッキ", cards: { "BS01-001": 3 } }
const deckA2: DeckLinkEntry = { name: "赤デッキ", cards: { "BS01-002": 3 } }
const deckA3: DeckLinkEntry = { name: "赤デッキ", cards: { "BS01-003": 3 } }
// #d= も #ds= と同じく棚への追加（編集中のデッキには触らない）。#d= の中身1件を planShelfImport に通すと、
// 棚に無ければそのまま足し、同名・同内容なら飛ばし、同名・別内容なら「（2）」を付ける
const planD = planShelfImport([deckA], [deckA2])
assert(planD.add.length === 1 && planD.add[0]!.name === "赤デッキ（2）", "#d= の1件も棚への追加で（2）が付く")
const planDSame = planShelfImport([deckA], [deckA])
assert(planDSame.skipped.length === 1 && planDSame.add.length === 0, "#d= の同名・同内容は棚へ足さない")
const plan1 = planShelfImport([deckA], [deckA, deckA2, { name: "青デッキ", cards: { "BS01-004": 3 } }])
assert(plan1.skipped.length === 1 && plan1.skipped[0]! === "赤デッキ", "同名・同内容は飛ばす")
assert(plan1.add.length === 2 && plan1.add[0]!.name === "赤デッキ（2）" && plan1.add[1]!.name === "青デッキ", "同名・別内容は（2）を付け、新規はそのまま足す")
assert(plan1.renamed.length === 1 && plan1.renamed[0]!.to === "赤デッキ（2）", "名前変更が記録される")
const plan2 = planShelfImport([deckA, { name: "赤デッキ（2）", cards: deckA2.cards }], [deckA2, deckA3])
assert(plan2.skipped.length === 1, "（2）側に同内容があれば飛ばす")
assert(plan2.add.length === 1 && plan2.add[0]!.name === "赤デッキ（3）", "（2）が埋まっていれば（3）になる")
const plan3 = planShelfImport([], [deckA, deckA])
assert(plan3.add.length === 1 && plan3.skipped.length === 1, "同じものが2件入っていても1件だけ足す")

// ── 非同期の部分（符号化の往復・validateImport との接続・長さの実測） ──

const cardOf = (cardId: string): ReturnType<typeof getCard> | undefined => {
    try {
        return getCard(cardId)
    } catch {
        return undefined
    }
}
const nameLimitOf = (cards: Record<string, number>): ((name: string) => number) => {
    const byName = new Map<string, number>()
    for (const id of Object.keys(cards)) {
        const c = getCard(id)
        byName.set(c.name, Math.min(byName.get(c.name) ?? Infinity, deckCopyLimit(c)))
    }
    return (name) => byName.get(name) ?? 3
}

// 構築済みレシピから、合計がちょうど40枚になるデッキを作る（長さ測定と往復確認用）
function makeFortyCardDeck(): DeckLinkEntry {
    const recipe = Object.values(DECK_RECIPES)[0]!
    const cards: Record<string, number> = {}
    let total = 0
    for (const [id, n] of Object.entries(recipe.cards)) {
        const take = Math.min(n, 40 - total)
        if (take <= 0) break
        cards[id] = take
        total += take
    }
    if (total !== 40) throw new Error(`40枚デッキを用意できませんでした（${total}枚）`)
    return { name: "測定用デッキ", cards }
}

asyncPart((async () => {
    let failures = 0
    const check = (cond: boolean, label: string): void => {
        if (!cond) failures++
        assert(cond, label)
    }
    try {
        // 往復：日本語のデッキ名も含めて元に戻る
        const forty = makeFortyCardDeck()
        const single = await encodeDeckString([forty])
        check(single.startsWith("2."), "文字列は版「2.」で始まる")
        check(!/[+/=]/.test(single.slice(2)), "文字列は base64url（+ / = を含まない）")
        const back = await decodeDeckString(single)
        check(back.length === 1 && back[0]!.name === forty.name && sameDeckCards(back[0]!.cards, forty.cards), "1デッキの往復で元に戻る")

        // 往復したものは validateImport を通る
        const r = validateImport(back[0]!, cardOf, nameLimitOf(back[0]!.cards))
        check(r.errors.length === 0, `往復後のデッキが validateImport を通る（${r.errors.join("、")}）`)

        // 知らないカードが混ざった文字列は、展開はできても validateImport で止まる
        const bogus = await encodeDeckString([{ name: "だめなデッキ", cards: { "XX99-999": 3 } }])
        const bogusBack = await decodeDeckString(bogus)
        const rb = validateImport(bogusBack[0]!, cardOf, nameLimitOf({}))
        check(rb.errors.length === 1, "知らないカードは validateImport で弾かれる")

        // 壊れた文字列は decode で例外になる
        for (const bad of ["", "3.abc", "1.", "1.!!!", "1.AAAA", "2.", "2.!!!", "2.AAAA", "2.Af8"]) {
            let threw = false
            try {
                await decodeDeckString(bad)
            } catch {
                threw = true
            }
            check(threw, `壊れた文字列を弾く: ${JSON.stringify(bad)}`)
        }

        // 版「1.」（#943 で出回った形）も読める
        const v1 = "1." + deflateRawSync(Buffer.from(JSON.stringify([forty]))).toString("base64url")
        const v1Back = await decodeDeckString(v1)
        check(v1Back.length === 1 && v1Back[0]!.name === forty.name && sameDeckCards(v1Back[0]!.cards, forty.cards), "版「1.」の文字列を読める")
        check(extractDeckLinkPayload(v1)?.kind === "raw" && extractDeckLinkPayload(single)?.kind === "raw", "貼られた「1.」「2.」の文字列をどちらも拾う")

        // 全カードの cardId が、詰めて戻しても同じ ID に戻る（枚数 1〜3 と 4枚以上の両方）
        const allIds = loadAllCards().map((c) => c.cardId)
        const allCards: Record<string, number> = Object.fromEntries(allIds.map((id, i) => [id, (i % 5) + 1]))
        const allIdsBack = await decodeDeckString(await encodeDeckString([{ name: "全カード", cards: allCards }]))
        const mismatched = allIds.filter((id) => allIdsBack[0]!.cards[id] !== allCards[id])
        check(mismatched.length === 0 && Object.keys(allIdsBack[0]!.cards).length === allIds.length, `全${allIds.length}枚の cardId が往復で元に戻る（食い違い: ${mismatched.slice(0, 5).join("、")}）`)

        // 18種・40枚のデッキ1つで 100字未満（#953）
        check(single.length < 100, `40枚デッキ1つの文字列が100字未満（${single.length}字）`)

        // 長さの実測（PR 記載用）：40枚デッキ1つと、構築済みデッキ全部まとめて
        const allRecipes: DeckLinkEntry[] = Object.values(DECK_RECIPES).map((v) => ({
            name: v.label.replace(/（構築済み\d+枚）$/, ""),
            cards: v.cards,
        }))
        const allString = await encodeDeckString(allRecipes)
        const allBack = await decodeDeckString(allString)
        check(
            allBack.length === allRecipes.length && allBack.every((d, i) => d.name === allRecipes[i]!.name && sameDeckCards(d.cards, allRecipes[i]!.cards)),
            `構築済み${allRecipes.length}デッキまとめての往復で元に戻る`,
        )
        console.log(`デッキ文字列の長さ: 40枚デッキ1つ=${single.length}文字、構築済み${allRecipes.length}デッキまとめて=${allString.length}文字`)
    } catch (e) {
        failures++
        console.error("part1323で例外:", e)
    }
    if (failures > 0) {
        console.error(`part1323: ${failures}件の失敗があります`)
        process.exitCode = 1
        return
    }
    console.log("すべてのチェックに合格しました 🎉（part1323）")
})())
