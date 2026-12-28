// ブレイヴの種類（普通・異魔神）が共通して持つ決まり。カードの効果ではなくルールなので、効果の打ち消しでは無くならない（Q571）。
// 種類を足すときはここに1行足す。カードの effects や個別の処理には書かない
import type { BraveKind } from "../../server/src/type"
import { card } from "../cardDb"

export interface BraveKindRules {
    attacks: boolean // スピリット状態でアタックできる
    blocks: boolean // スピリット状態でブロックできる
    exhausts: boolean // 疲労する（合体・分離で合体元の疲労状態も引き継ぐ。Q564・Q568）
    maxHosts: 1 | 2 // 同時に合体できる数（Q565）
    combinesGrandwalker: boolean // 創界神ネクサスとも合体できる（Q1202・Q29236）
}

const RULES: Record<BraveKind, BraveKindRules> = {
    normal: { attacks: true, blocks: true, exhausts: true, maxHosts: 1, combinesGrandwalker: false },
    imajin: { attacks: false, blocks: false, exhausts: false, maxHosts: 2, combinesGrandwalker: false },
    saga: { attacks: true, blocks: true, exhausts: true, maxHosts: 1, combinesGrandwalker: true },
    pilot: { attacks: false, blocks: false, exhausts: true, maxHosts: 1, combinesGrandwalker: false },
}

// ブレイヴ以外（種類の欄が無い）には種類による制限が無い
export function braveKindRules(cardId: string): BraveKindRules {
    return RULES[card(cardId).braveKind ?? "normal"]
}

// 場に出す・合体元から離すときの疲労状態
export function restedByKind(cardId: string, rested: boolean): boolean {
    return rested && braveKindRules(cardId).exhausts
}
