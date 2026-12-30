// 【アクセル】関連のアクション型（effectAction.ts の肥大化を抑えるため概念単位で切り出し）
import type { CardPick } from "./cardPick"
import type { Runtime } from "./effectAction"

export type AccelUseAs = "use" | "resolve"
export type AccelUsePay = "printed" | "free"
export type AccelUseAfter = "asPrinted" | "stay" | "trash"

// 効果から【アクセル】を使用／発揮する（BS42_PARTS.md §1。BS42-026-1・061-2・059-1・071-2・XX01-1・X05-2）。
// 4軸（from・as・pay・after）はすべて必須で、省略時の既定値は作らない
export type UseAccelAction = {
    type: "useAccel"
    from: "trash" | "revealed" | "opponentTrash" | "field" | "handOrField" | "tegamoto"
    as: AccelUseAs
    pay: AccelUsePay
    after: AccelUseAfter
    pick?: CardPick
    optional?: true
    all?: true // 候補の【アクセル】すべてを好きな順番で発揮する（from:"revealed"。BS42-059-1）
    includeMagic?: true // マジックカードのメイン/フラッシュ効果も対象に含める（from:"opponentTrash" | "trash"。BS42-071-2・CB09-043-2）
    lastMovedOnly?: true // 直前の moveCards で移動したカードだけを対象にする（from:"opponentTrash"。BS42-071-2）
    pendingCardIds?: Runtime<string[]> // 進行中の対象カードID列（all:true の逐次発揮で使用）
    candidateKeys?: Runtime<string[]>
    flashTaxPaid?: Runtime<true>
    flashTaxPickedKey?: Runtime<string>
    flashTaxPickedIndex?: Runtime<number>
    flashTaxTiming?: Runtime<"main" | "flash">
}

export type AccelAction =
    | {
          type: "openHandToTegamotoAndFireAccels"
          upTo: number
          pick?: CardPick
          drawPerPlaced?: number
          // 手元へ置いたカード群と進行状態は recordScope を使わず Runtime 引数で明示的に次へ運ぶ（BS38-XX02・Q6161〜Q6163）
          placed?: Runtime<string[]>
          awaitingSkip?: Runtime<true>
          pendingAccels?: Runtime<string[]>
          confirmingCardId?: Runtime<string>
      }
    | UseAccelAction
