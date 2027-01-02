// 両面カード（転醒カード）の面判定とデッキ構築の同名キー（docs/design/TENSEI.md §2）。
import type { CardData, CardInstance } from "../../server/src/type"
import { card } from "../cardDb"

export function isBackFace(c: Pick<CardData, "face">): boolean {
    return c.face === "back"
}

// 場の1枚を場の外の置き場へ移す・探すときのカード番号。裏の面なら表の番号（frontFace）に戻す（Q1262・Q1293）。
export function zoneCardId(inst: Pick<CardInstance, "cardId">, lookup: (cardId: string) => CardData = card): string {
    const c = lookup(inst.cardId)
    return c.face === "back" ? c.frontFace : inst.cardId
}

// デッキ構築時の同名判定キー（Q1264・Q542・Q544）。
// 普通のカードはカード名そのまま。両面カード（表）は「表の名前＋裏の名前」で数え、
// 片面だけ同じ名前のカードは別のカードとして扱えるようにする。
export function deckCardNameKey(c: CardData, lookup: (cardId: string) => CardData = card): string {
    const nameOf = (x: CardData): string => x.deckName ?? x.name
    if (c.face === "front") return `${nameOf(c)}\0${nameOf(lookup(c.backFace))}`
    return nameOf(c)
}

// 「仮面ライダーファイズ ［2］」のような番号付きのカードは、ゲーム中は番号の無いカードと同じ名前として扱い、
// デッキには別のカードとして3枚ずつ入れられる（公式Q&A Q13270・Q14531 ほか）。カードを読み込むときに1回だけ通す
export function splitDeckName(c: CardData): CardData {
    const gameName = c.name.replace(/\s*［\d+］$/, "")
    return gameName === c.name ? c : { ...c, name: gameName, deckName: c.name }
}
