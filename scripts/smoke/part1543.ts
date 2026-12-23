// smoke パート1543（時代ごとの禁止・制限の仕組み。#1468・設計は docs/design/BANLIST_ERA.md）
// 判定（checkRegulation）・デッキ検証・レシピ指定・待ち行列の分離・おまかせ抽選の絞り込みを見る
import { assert, getCard, validateDeckCards } from "./helpers"
import { ALL_CARDS, CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { resolveDeckSpec } from "../../server/src/matchSetup"
import { MatchQueue } from "../../server/src/roomManager"
import { MatchTickets } from "../../server/src/matchTickets"
import { loadAllBanlists } from "../../data/loadBanlists"
import { eraIndexOfCardId, ERAS } from "../../shared/deckEra"
import {
    banlistForEra,
    checkRegulation,
    decksPassingRegulation,
    parseRegulation,
    setBanlists,
    type Regulation,
} from "../../shared/rules/regulation"

const EVIL = "BS01-124" // イビルオーラ（全時代で禁止）
const CLOAK = "BS01-141" // インビジブルクローク（剣刃編＝第11回で制限＜1＞）
const KERURU = "BS02-063" // 冥犬ケルル・ベロス（制限なしだけの禁止。改定の一覧には無い）
const LATER = "BS31-001" // ムシャトカゲ（烈火伝編）
const AFTER = "PB14-X01" // シーズグローリー（表の最後の編より後）
const OTHER = "ZZ99-01" // 編の決まっていない番号の仮のカード（収録済みのカードは全部どれかの編に入る。part1388）
setCardLookup(getCard) // 先に走ったパートが画面側の引き当てに差し替えていても、仮のカードを引けるようにする
CARD_DB.set(OTHER, { ...getCard("BS01-001"), cardId: OTHER })
const TOKEN = "BS22-T001" // 分身スピリット（トークン）
const KENJIN: Regulation = { from: null, to: 3, banlist: true } // 剣刃編まで・禁止制限あり
const NONE: Regulation = { from: null, to: null, banlist: false }

console.log("=== 前提: カードと改定データの機械確認 ===")
{
    assert(getCard(EVIL).name === "イビルオーラ" && banlistForEra(3)?.banned.includes("イビルオーラ") === true, "イビルオーラは剣刃編で禁止")
    assert(getCard(CLOAK).name === "インビジブルクローク" && banlistForEra(3)?.limit1.includes("インビジブルクローク") === true, "インビジブルクロークは剣刃編で制限＜1＞")
    assert(getCard(KERURU).name === "冥犬ケルル・ベロス" && banlistForEra(0)?.banned.includes("冥犬ケルル・ベロス") === false, "ケルル・ベロスは第3回の禁止に無い")
    assert(eraIndexOfCardId(LATER) === 5 && eraIndexOfCardId(AFTER) === ERAS.length && eraIndexOfCardId(OTHER) === null, "後の編・表の最後の編より後・その他の例")
}

// その時代までの、禁止・制限に当たらないカードだけで40枚組む（同名3枚まで）
function cleanDeck(era: number, extra: Record<string, number> = {}): Record<string, number> {
    const banlist = banlistForEra(era)!
    const bad = new Set([...banlist.banned, ...banlist.limit1])
    const deck: Record<string, number> = { ...extra }
    const names = new Set(Object.keys(extra).map((id) => getCard(id).name))
    let total = Object.values(deck).reduce((a, b) => a + b, 0)
    for (const c of ALL_CARDS) {
        if (total >= 40) break
        const e = eraIndexOfCardId(c.cardId)
        if (e === null || e > era || bad.has(c.name) || names.has(c.name) || c.limited) continue
        const n = Math.min(3, 40 - total)
        deck[c.cardId] = n
        total += n
        names.add(c.name)
    }
    return deck
}

console.log("=== 1. parseRegulation（外から来た値の検査） ===")
{
    assert(JSON.stringify(parseRegulation(undefined)) === JSON.stringify({ regulation: NONE }), "未指定は制限なし")
    assert(JSON.stringify(parseRegulation({ kind: "era", era: 3 })) === JSON.stringify({ regulation: KENJIN }), "era 3 は剣刃編")
    for (const bad of [null, "era3", { kind: "era", era: ERAS.length }, { kind: "era", era: -1 }, { kind: "era", era: 1.5 }, { kind: "foo" }, {}]) {
        assert("error" in parseRegulation(bad), `不正な指定は弾く: ${JSON.stringify(bad)}`)
    }
}

console.log("=== 2. checkRegulation（時代・禁止・制限＜1＞） ===")
{
    assert(checkRegulation(cleanDeck(3), KENJIN) === null, "剣刃編までの清いデッキは通る")
    assert((checkRegulation({ [EVIL]: 1 }, KENJIN) ?? "").includes("イビルオーラは剣刃編の禁止カードです"), "禁止カード名で弾く")
    assert(checkRegulation({ [CLOAK]: 1 }, KENJIN) === null, "制限＜1＞は1枚なら通る")
    assert((checkRegulation({ [CLOAK]: 2 }, KENJIN) ?? "").includes("制限カード＜1＞です（1枚まで、現在2枚）"), "制限＜1＞の2枚は弾く")
    assert((checkRegulation({ [LATER]: 1 }, KENJIN) ?? "").includes("剣刃編より後のカードです"), "後の編のカードは弾く")
    assert((checkRegulation({ [AFTER]: 1 }, { from: null, to: 5, banlist: true }) ?? "").includes("烈火伝編より後のカードです"), "烈火伝編より後は烈火伝編でも弾く")
    assert((checkRegulation({ [OTHER]: 1 }, { from: null, to: 5, banlist: true }) ?? "").includes("時代区分に入らないカードです"), "その他は弾く")
    assert(checkRegulation({ [EVIL]: 3, [LATER]: 3, [OTHER]: 3 }, NONE) === null, "制限なしは時代の判定をしない")
}

console.log("=== 3. validateDeckCards（制限なしは今と同じ・時代指定は改定の一覧が正） ===")
{
    const keruruDeck = cleanDeck(0, { [KERURU]: 1 })
    assert(validateDeckCards(keruruDeck, { from: null, to: 0, banlist: true }) === null, "ケルル・ベロスは時代指定では入る（当時の一覧に無い）")
    assert((validateDeckCards(keruruDeck) ?? "").includes("禁止カード"), "制限なしではケルル・ベロスは今までどおり禁止")
    assert(validateDeckCards(cleanDeck(3), KENJIN) === null, "剣刃編の清い40枚は通る")
    const cloakDeck = cleanDeck(3, { [CLOAK]: 2 })
    assert((validateDeckCards(cloakDeck, KENJIN) ?? "").includes("制限カード＜1＞"), "制限＜1＞2枚入りのデッキは時代指定で弾く")
    assert(validateDeckCards(cloakDeck) === null, "同じデッキは制限なしでは通る（今と同じ）")
    const tokenDeck = cleanDeck(3, { [TOKEN]: 1 })
    assert((validateDeckCards(tokenDeck, KENJIN) ?? "").includes("禁止カード"), "トークンは時代指定でも入れられない")
}

console.log("=== 4. レシピ指定も時代指定では中身を確かめる ===")
{
    assert("deck" in resolveDeckSpec("sd29", undefined, NONE), "制限なしではレシピはそのまま通る")
    const denied = resolveDeckSpec("sd29", undefined, { from: null, to: 0, banlist: true })
    assert("error" in denied && denied.error.includes("より後のカード"), "烈火伝編のレシピは第一弾〜超星では弾く")
    assert("deck" in resolveDeckSpec("sd01_blazing", undefined, { from: null, to: 0, banlist: true }), "その時代のレシピは通る")
}

console.log("=== 5. 改定データが無いときは黙って通さない ===")
{
    setBanlists([])
    assert((checkRegulation({ [EVIL]: 1 }, KENJIN) ?? "").includes("禁止・制限データがありません"), "データ無しはエラー文")
    setBanlists(loadAllBanlists())
    assert(checkRegulation(cleanDeck(3), KENJIN) === null, "戻せば通る")
}

console.log("=== 6. おまかせ抽選の絞り込み（shared の判定） ===")
{
    const candidates = [
        { value: "clean", cards: cleanDeck(3) },
        { value: "evil", cards: { [EVIL]: 3 } },
        { value: "later", cards: { [LATER]: 3 } },
    ]
    const passing = decksPassingRegulation(candidates, KENJIN).map((c) => c.value)
    assert(JSON.stringify(passing) === JSON.stringify(["clean"]), "剣刃編を通る候補だけ残る")
    assert(decksPassingRegulation(candidates, NONE).length === 3, "制限なしでは全候補が残る")
}

console.log("=== 7. socket のランダムマッチ列は同じ選択同士だけ組む ===")
{
    const queue = new MatchQueue()
    queue.add({ socketId: "s1", name: "アキラ", deck: "red", regulation: NONE })
    queue.add({ socketId: "s2", name: "ユウキ", deck: "blue", regulation: KENJIN })
    assert(queue.takePair() === null, "選択が違う2人は組まれない")
    assert(queue.sizeFor(NONE) === 1 && queue.sizeFor(KENJIN) === 1, "待ち人数は選択ごとに数える")
    queue.add({ socketId: "s3", name: "ミナ", deck: "green", regulation: NONE })
    const pair = queue.takePair()
    assert(pair?.[0]?.socketId === "s1" && pair?.[1]?.socketId === "s3", "同じ選択の2人が組まれる")
    assert(queue.size === 1, "剣刃編の人は待ったまま")
}

console.log("=== 8. 待ち合わせ（matchTickets）の分離と食い違い ===")
{
    let rooms = 0
    const tickets = new MatchTickets(() => `match-${++rooms}`)
    const a = tickets.poll(undefined, "random", { regulation: NONE })
    assert("ticket" in a && a.waiting === 1, "制限なしの1人目は待ち")
    const b = tickets.poll(undefined, "random", { regulation: KENJIN })
    assert("ticket" in b && b.waiting === 1, "剣刃編の人は制限なしとは組まれず待ち")
    assert(tickets.lobby().random === 2, "ロビーのランダム人数は合計")
    const c = tickets.poll(undefined, "random", { regulation: NONE })
    assert("roomId" in c && JSON.stringify(tickets.regulationForRoom(c.roomId)) === JSON.stringify(NONE), "制限なし同士が組まれ、部屋の選択が残る")

    const host = tickets.poll(undefined, "room:abc", { regulation: KENJIN })
    assert("ticket" in host, "合言葉ルームの1人目は待ち")
    const mismatch = tickets.poll(undefined, "room:abc", { regulation: NONE })
    assert("error" in mismatch && mismatch.error.includes("剣刃編まで（禁止・制限あり）"), "食い違う人は待ち始めで弾く")
    const guest = tickets.poll(undefined, "room:abc", { regulation: KENJIN })
    assert("roomId" in guest && JSON.stringify(tickets.regulationForRoom(guest.roomId)) === JSON.stringify(KENJIN), "同じ選択なら組まれる")

    const pub = tickets.poll(undefined, "pub:x1", { host: { name: "主" }, regulation: KENJIN })
    assert("ticket" in pub && JSON.stringify(tickets.poolRegulation("pub:x1")) === JSON.stringify(KENJIN), "公開ルームの選択は主のもの")
    const joinOnly = tickets.poll(undefined, "pub:x1", { joinOnly: true })
    assert("roomId" in joinOnly && JSON.stringify(tickets.regulationForRoom(joinOnly.roomId)) === JSON.stringify(KENJIN), "入るだけの人は部屋の選択で組まれる")
}

console.log("すべてのチェックに合格しました 🎉（part1543）")
