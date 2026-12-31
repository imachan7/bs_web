// 両面カード（転醒カード）の面判定とデッキ構築の同名キー（docs/design/TENSEI.md §2）。
import type { CardData } from "../../server/src/type"
import { card } from "../cardDb"

export function isBackFace(c: Pick<CardData, "face">): boolean {
    return c.face === "back"
}

// デッキ構築時の同名判定キー（Q1264・Q542・Q544）。
// 普通のカードはカード名そのまま。両面カード（表）は「表の名前＋裏の名前」で数え、
// 片面だけ同じ名前のカードは別のカードとして扱えるようにする。
export function deckCardNameKey(c: CardData, lookup: (cardId: string) => CardData = card): string {
    if (c.face === "front") return `${c.name}\0${lookup(c.backFace).name}`
    return c.name
}
