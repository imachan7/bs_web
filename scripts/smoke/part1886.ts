// smoke パート1886（#1949: ブラウザ内 AI が includes のエラーで止まる）
// 原因は新コード＋旧カードデータの版ずれ（removeCores.from 欠け）。
// Worker 起動時のカードデータ検査が、旧データ相当を対戦開始前に弾くこと。
import { assert, getCard } from "./helpers"
import { ALL_CARDS } from "../../server/src/logic/GameState"
import { assertCardDataCurrent } from "../../public/src/aiWorker/loadCards"
import type { CardData } from "../../server/src/type"

const MAMIRA = "BS02-017" // マミーラ（召喚時 removeCores。旧データでは from が無かった31件の1つ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MAMIRA).name === "マミーラ", "マミーラ")
    const e1 = getCard(MAMIRA).effects?.find((e) => e.id === "BS02-017-e1")
    assert(JSON.stringify(e1).includes('"removeCores"'), "e1 は removeCores")
}

function throwsWith(cards: CardData[], needle: string): boolean {
    try {
        assertCardDataCurrent(cards)
        return false
    } catch (e) {
        return e instanceof Error && e.message.includes(needle)
    }
}

console.log("=== 1. 現行データは通る ===")
{
    assert(!throwsWith(ALL_CARDS, ""), "全カードが検査を通る")
}

console.log("=== 2. 旧データ相当（removeCores.from 欠け）は開始前に弾く ===")
{
    const old = structuredClone(ALL_CARDS) as unknown as Record<string, unknown>[]
    const mamira = old.find((c) => c.cardId === MAMIRA)!
    const strip = (v: unknown): void => {
        if (v === null || typeof v !== "object") return
        if (Array.isArray(v)) return v.forEach(strip)
        const obj = v as Record<string, unknown>
        if (obj.type === "removeCores") delete obj.from
        Object.values(obj).forEach(strip)
    }
    strip(mamira.effects)
    assert(throwsWith(old as unknown as CardData[], "removeCores.from"), "from 欠けを弾く")
}

console.log("=== 3. lifeCrush.dest 欠けも弾く ===")
{
    const target = ALL_CARDS.find((c) => JSON.stringify(c.effects ?? []).includes('"lifeCrush"'))!
    const old = structuredClone([target]) as unknown as Record<string, unknown>[]
    const strip = (v: unknown): void => {
        if (v === null || typeof v !== "object") return
        if (Array.isArray(v)) return v.forEach(strip)
        const obj = v as Record<string, unknown>
        if (obj.type === "lifeCrush") delete obj.dest
        Object.values(obj).forEach(strip)
    }
    strip(old[0]!.effects)
    assert(throwsWith(old as unknown as CardData[], "lifeCrush.dest"), "dest 欠けを弾く")
}
