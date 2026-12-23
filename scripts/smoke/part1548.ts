// smoke パート1548（対戦の条件を「から・まで・禁止制限」の組に広げる。#1483・設計は docs/design/BANLIST_ERA.md「対戦の条件」節）
// parse（新しい形・旧い形の読み替え・不正）・判定（from／to／banlist ありなし）・ケルル・ベロス・
// 公開ルーム一覧への条件掲載・入るときの部屋の条件での確認・ランダムの分離を見る
import { assert, getCard, validateDeckCards } from "./helpers"
import { ALL_CARDS, CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { resolveDeckSpec } from "../../server/src/matchSetup"
import { MatchQueue } from "../../server/src/roomManager"
import { MatchTickets } from "../../server/src/matchTickets"
import { eraIndexOfCardId, ERAS } from "../../shared/deckEra"
import {
    banlistForEra,
    checkRegulation,
    isNoRegulation,
    parseRegulation,
    regulationKey,
    regulationLabel,
    type Regulation,
} from "../../shared/rules/regulation"

const EVIL = "BS01-124" // イビルオーラ（第一弾〜超星。全時代で禁止）
const CLOAK = "BS01-141" // インビジブルクローク（剣刃編＝第11回で制限＜1＞）
const KERURU = "BS02-063" // 冥犬ケルル・ベロス（改定の一覧には無い）
const LATER = "BS31-001" // ムシャトカゲ（烈火伝編）
const AFTER = "PB14-X01" // シーズグローリー（表の最後の編より後）
const OTHER = "ZZ99-01" // 編の決まっていない番号の仮のカード（収録済みのカードは全部どれかの編に入る。part1388）
setCardLookup(getCard) // 先に走ったパートが画面側の引き当てに差し替えていても、仮のカードを引けるようにする
CARD_DB.set(OTHER, { ...getCard("BS01-001"), cardId: OTHER })
const NONE: Regulation = { from: null, to: null, banlist: false }
const FROM_KENJIN: Regulation = { from: 3, to: null, banlist: false } // 剣刃編から・禁止制限なし
const TO_KENJIN_NO_BAN: Regulation = { from: null, to: 3, banlist: false } // 剣刃編まで・禁止制限なし
const TO_KENJIN_BAN: Regulation = { from: null, to: 3, banlist: true } // 剣刃編まで・禁止制限あり

console.log("=== 前提: カードと改定データの機械確認 ===")
{
    assert(getCard(EVIL).name === "イビルオーラ" && eraIndexOfCardId(EVIL) === 0, "イビルオーラは第一弾〜超星")
    assert(banlistForEra(3)?.banned.includes("イビルオーラ") === true, "イビルオーラは剣刃編で禁止")
    assert(banlistForEra(3)?.limit1.includes("インビジブルクローク") === true, "インビジブルクロークは剣刃編で制限＜1＞")
    assert(getCard(KERURU).name === "冥犬ケルル・ベロス" && banlistForEra(0)?.banned.includes("冥犬ケルル・ベロス") === false, "ケルル・ベロスは第3回の禁止に無い")
    assert(eraIndexOfCardId(LATER) === 5 && eraIndexOfCardId(AFTER) === ERAS.length && eraIndexOfCardId(OTHER) === null, "烈火伝編・表の最後の編より後・その他の例")
}

// その時代までの、禁止・制限に当たらないカードだけで40枚組む（同名3枚まで。part1543 と同じ作り）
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

console.log("=== 1. parseRegulation（新しい形・旧い形の読み替え・不正） ===")
{
    const same = (value: unknown, expected: Regulation) =>
        JSON.stringify(parseRegulation(value)) === JSON.stringify({ regulation: expected })
    assert(same(undefined, NONE), "未指定は制限なし")
    assert(same({ from: 3, to: null, banlist: false }, FROM_KENJIN), "from のみが通る")
    assert(same({ from: null, to: 3, banlist: false }, TO_KENJIN_NO_BAN), "to のみ・banlist なしが通る")
    assert(same({ from: 2, to: 3, banlist: true }, { from: 2, to: 3, banlist: true }), "from・to・banlist ありが通る")
    assert(same({ kind: "none" }, NONE), "旧い形 none は制限なしに読み替える")
    assert(same({ kind: "era", era: 3 }, TO_KENJIN_BAN), "旧い形 era は to その時代・banlist ありに読み替える")
    for (const bad of [
        null,
        "era3",
        { kind: "era", era: ERAS.length },
        { kind: "foo" },
        {},
        { from: null, to: null, banlist: true }, // banlist ありは to 指定が要る
        { from: 3, to: null, banlist: true },
        { from: 4, to: 3, banlist: false }, // from > to
        { from: ERAS.length, to: null, banlist: false }, // 範囲外
        { from: null, to: -1, banlist: false },
        { from: 1.5, to: null, banlist: false },
        { from: null, to: 3, banlist: "yes" }, // banlist が boolean でない
        { from: null, to: 3 }, // banlist が無い
    ]) {
        assert("error" in parseRegulation(bad), `不正な指定は弾く: ${JSON.stringify(bad)}`)
    }
    assert(isNoRegulation(NONE) && !isNoRegulation(FROM_KENJIN) && !isNoRegulation(TO_KENJIN_BAN), "isNoRegulation は全部指定なし・banlist なしだけ")
    assert(regulationKey(NONE) === "none", "制限なしのキーは今のまま")
    assert(regulationKey(TO_KENJIN_BAN) === "f-t3b1" && regulationKey(FROM_KENJIN) === "f3t-b0", "キーは組を表す")
    assert(regulationLabel(NONE) === "制限なし", "ラベル: 制限なし")
    assert(regulationLabel(TO_KENJIN_BAN) === "剣刃編まで（禁止・制限あり）", "ラベル: to だけ・banlist あり")
    assert(regulationLabel(FROM_KENJIN) === "剣刃編から（禁止・制限なし）", "ラベル: from だけ")
    assert(regulationLabel({ from: 2, to: 3, banlist: false }) === "覇王編から剣刃編まで（禁止・制限なし）", "ラベル: from・to")
}

console.log("=== 2. checkRegulation（from の下限・to の上限・banlist ありなし） ===")
{
    assert((checkRegulation({ [EVIL]: 1 }, FROM_KENJIN) ?? "").includes("イビルオーラは剣刃編より前のカードです"), "from より前のカードは弾く")
    assert(checkRegulation({ [LATER]: 1 }, FROM_KENJIN) === null, "from 以後のカードは通る")
    assert(checkRegulation({ [AFTER]: 1 }, FROM_KENJIN) === null, "from だけなら表の最後の編より後も通る")
    assert((checkRegulation({ [OTHER]: 1 }, FROM_KENJIN) ?? "").includes("時代区分に入らないカードです（剣刃編からの対戦では使えません）"), "from だけでもその他は弾く")
    assert((checkRegulation({ [LATER]: 1 }, TO_KENJIN_NO_BAN) ?? "").includes("剣刃編より後のカードです"), "to より後のカードは弾く")
    assert((checkRegulation({ [OTHER]: 1 }, TO_KENJIN_NO_BAN) ?? "").includes("剣刃編の時代区分に入らないカードです"), "to 指定でもその他は弾く")
    assert((checkRegulation({ [EVIL]: 1 }, TO_KENJIN_BAN) ?? "").includes("イビルオーラは剣刃編の禁止カードです"), "banlist ありで禁止が効く")
    assert((checkRegulation({ [CLOAK]: 2 }, TO_KENJIN_BAN) ?? "").includes("制限カード＜1＞です（1枚まで、現在2枚）"), "banlist ありで制限＜1＞が効く")
    assert(checkRegulation({ [EVIL]: 3, [CLOAK]: 3 }, TO_KENJIN_NO_BAN) === null, "banlist なしでは禁止・制限が効かない")
    assert(checkRegulation({ [EVIL]: 3, [LATER]: 3, [OTHER]: 3 }, NONE) === null, "制限なしは時代の判定をしない")
}

console.log("=== 3. ケルル・ベロス（banlist なしでは範囲指定でも禁止、ありのときだけ入る） ===")
{
    const keruruDeck = cleanDeck(0, { [KERURU]: 1 })
    assert((validateDeckCards(keruruDeck) ?? "").includes("禁止カード"), "制限なしでは今までどおり禁止")
    assert(
        (validateDeckCards(keruruDeck, { from: null, to: 0, banlist: false }) ?? "").includes("禁止カード"),
        "to 指定・banlist なしでも禁止のまま",
    )
    assert(
        (validateDeckCards(cleanDeck(5, { [KERURU]: 1 }), { from: 0, to: null, banlist: false }) ?? "").includes("禁止カード"),
        "from 指定・banlist なしでも禁止のまま",
    )
    assert(validateDeckCards(keruruDeck, { from: null, to: 0, banlist: true }) === null, "banlist ありでは入る（当時の一覧に無い）")
}

console.log("=== 4. 公開ルームの一覧に条件が載る／入るときは部屋の条件で弾く ===")
{
    let rooms = 0
    const tickets = new MatchTickets(() => `match-${++rooms}`)
    const host = tickets.poll(undefined, "pub:x1", { host: { name: "主" }, regulation: FROM_KENJIN })
    assert("ticket" in host, "公開ルームの主は待ち")
    const listed = tickets.lobby().rooms
    assert(listed.length === 1 && JSON.stringify(listed[0]!.regulation) === JSON.stringify(FROM_KENJIN), "一覧に部屋の条件が載る")
    assert(listed[0]!.regulationLabel === "剣刃編から（禁止・制限なし）", "一覧に表示用ラベルが載る")
    // 入るだけの人は部屋の条件で確かめる（index.ts の joinOnly は poolRegulation、socket join も同じ resolveDeckSpec を通る）
    const roomRegulation = tickets.poolRegulation("pub:x1")
    assert(roomRegulation !== null, "部屋の条件が引ける")
    const denied = resolveDeckSpec(undefined, { [EVIL]: 1 }, roomRegulation!)
    assert("error" in denied && denied.error.includes("剣刃編より前のカード"), "from より前のカード入りデッキは入るときに弾く")
    const mismatch = tickets.poll(undefined, "pub:x1", { regulation: NONE })
    assert("error" in mismatch && mismatch.error.includes("剣刃編から（禁止・制限なし）"), "条件が食い違う人は待ち始めで弾く")
}

console.log("=== 5. ランダムは条件の組がまったく同じ人どうしだけ組む ===")
{
    let rooms = 0
    const tickets = new MatchTickets(() => `match-${++rooms}`)
    const base: Regulation = { from: 2, to: 3, banlist: true }
    const a = tickets.poll(undefined, "random", { regulation: base })
    assert("ticket" in a && a.waiting === 1, "1人目は待ち")
    for (const [label, variant] of [
        ["from が違う", { from: 1, to: 3, banlist: true }],
        ["to が違う", { from: 2, to: 4, banlist: true }],
        ["banlist が違う", { from: 2, to: 3, banlist: false }],
    ] as [string, Regulation][]) {
        const r = tickets.poll(undefined, "random", { regulation: variant })
        assert("ticket" in r && r.waiting === 1, `${label}人は組まれず待ち`)
    }
    const same = tickets.poll(undefined, "random", { regulation: { from: 2, to: 3, banlist: true } })
    assert("roomId" in same && JSON.stringify(tickets.regulationForRoom(same.roomId)) === JSON.stringify(base), "まったく同じ組の人だけ組まれる")

    const queue = new MatchQueue()
    queue.add({ socketId: "s1", name: "アキラ", deck: "red", regulation: base })
    queue.add({ socketId: "s2", name: "ユウキ", deck: "blue", regulation: { from: 2, to: 3, banlist: false } })
    assert(queue.takePair() === null, "socket の列でも banlist が違う2人は組まれない")
    queue.add({ socketId: "s3", name: "ミナ", deck: "green", regulation: base })
    const pair = queue.takePair()
    assert(pair?.[0]?.socketId === "s1" && pair?.[1]?.socketId === "s3", "socket の列でも同じ組の2人が組まれる")
}

console.log("すべてのチェックに合格しました 🎉（part1548）")
