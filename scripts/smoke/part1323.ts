// smoke パート1323（#943：デッキをリンク／文字列で別端末へ移す。#953：版「2.」の符号化。符号化の往復と棚への追加計画）
// 符号化・復号は非同期（版「1.」の展開に CompressionStream を使う）。ランナーの集計（summary）は同期に走るので、
// 非同期側の失敗はこのパート内で数えて process.exitCode に反映する（失敗があっても合格扱いにしないため）
import { assert, getCard } from "./helpers"
import { DECK_RECIPES } from "../../data/constants"
import { loadAllCards } from "../../data/loadCards"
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
const payloadProbeV2 = "2.dGVzdA"
const foundD = extractDeckLinkPayload(`https://bs-web-battle.app/deck.html#d=${payloadProbe}`)
assert(foundD?.kind === "d" && foundD.payload === payloadProbe, "#d= リンクから取り出せる")
const foundDs = extractDeckLinkPayload(`https://bs-web-battle.app/deck.html#ds=${payloadProbe}`)
assert(foundDs?.kind === "ds" && foundDs.payload === payloadProbe, "#ds= リンクから取り出せる")
const foundRaw = extractDeckLinkPayload(payloadProbe)
assert(foundRaw?.kind === "raw" && foundRaw.payload === payloadProbe, "文字列そのままでも取り出せる")
const foundRawV2 = extractDeckLinkPayload(payloadProbeV2)
assert(foundRawV2?.kind === "raw" && foundRawV2.payload === payloadProbeV2, "版「2.」の文字列そのままでも取り出せる")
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

void (async () => {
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

        // ① 全カードの往復：loadAllCards() の全 cardId が、版「2.」で元に戻る（枚数は1〜5を回して逃がし形も通す）
        const allIds = loadAllCards().map((c) => c.cardId)
        const allCards: Record<string, number> = {}
        allIds.forEach((id, i) => {
            allCards[id] = (i % 5) + 1
        })
        check(Object.keys(allCards).length === allIds.length, `全カードの cardId が重複していない（${allIds.length}枚）`)
        const allCardsBack = await decodeDeckString(await encodeDeckString([{ name: "全カード", cards: allCards }]))
        check(
            allCardsBack.length === 1 && sameDeckCards(allCardsBack[0]!.cards, allCards),
            `全${allIds.length}カードの往復で ID と枚数が元に戻る`,
        )

        // ② 版「1.」の文字列も読める（#953 より前に出回ったリンク。旧符号化で作った文字列を固定で持つ）
        const legacy = await decodeDeckString(
            "1.AVYAqf9beyJuYW1lIjoi5pen44Oq44Oz44Kv44Gu44OH44OD44KtIiwiY2FyZHMiOnsiQlMwMS0wMDEiOjMsIkJTMzAtWDA3IjoxLCJTRDI2LVgwMiI6Mn19XQ",
        )
        check(
            legacy.length === 1 &&
                legacy[0]!.name === "旧リンクのデッキ" &&
                sameDeckCards(legacy[0]!.cards, { "BS01-001": 3, "BS30-X07": 1, "SD26-X02": 2 }),
            "版「1.」の文字列も読める",
        )

        // ③ 18種・40枚のデッキで版「2.」が100字未満（#953 の目的。版「1.」では154字だった）
        const eighteen: DeckLinkEntry = { name: "測定用デッキ", cards: {} }
        for (let i = 1; i <= 18; i++) eighteen.cards[`BS01-${String(i).padStart(3, "0")}`] = i <= 4 ? 3 : 2
        const eighteenString = await encodeDeckString([eighteen])
        check(eighteenString.length < 100, `18種40枚デッキの文字列が100字未満（${eighteenString.length}文字）`)
        const eighteenBack = await decodeDeckString(eighteenString)
        check(
            eighteenBack.length === 1 && sameDeckCards(eighteenBack[0]!.cards, eighteen.cards),
            "18種40枚デッキの往復で元に戻る",
        )
        // 並びは ID 昇順で決まる：カードの並びが違っても同じ文字列になる
        const shuffled: DeckLinkEntry = {
            name: eighteen.name,
            cards: Object.fromEntries(Object.entries(eighteen.cards).reverse()),
        }
        check((await encodeDeckString([shuffled])) === eighteenString, "カードの並びが違っても同じ文字列になる")

        // 壊れた文字列は decode で例外になる
        for (const bad of ["", "3.abc", "1.", "2.", "1.!!!", "2.!!!", "1.AAAA", "2.AAAA", "2.abc"]) {
            let threw = false
            try {
                await decodeDeckString(bad)
            } catch {
                threw = true
            }
            check(threw, `壊れた文字列を弾く: ${JSON.stringify(bad)}`)
        }

        // 長さの実測（PR 記載用）：40枚デッキ1つと、構築済み36デッキまとめて
        const recipes36: DeckLinkEntry[] = Object.values(DECK_RECIPES).map((v) => ({
            name: v.label.replace(/（構築済み\d+枚）$/, ""),
            cards: v.cards,
        }))
        check(recipes36.length === 36, `構築済みは36デッキ（${recipes36.length}）`)
        const allString = await encodeDeckString(recipes36)
        const allBack = await decodeDeckString(allString)
        check(
            allBack.length === 36 && allBack.every((d, i) => d.name === recipes36[i]!.name && sameDeckCards(d.cards, recipes36[i]!.cards)),
            "36デッキまとめての往復で元に戻る",
        )
        console.log(
            `デッキ文字列の長さ: 18種40枚デッキ1つ=${eighteenString.length}文字、40枚デッキ1つ=${single.length}文字、構築済み36デッキまとめて=${allString.length}文字`,
        )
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
})()
