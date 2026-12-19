// 【アクセル】関連のアクション型（effectAction.ts の肥大化を抑えるため概念単位で切り出し）
import type { CardPick } from "./cardPick"
import type { Runtime } from "./effectAction"

export type AccelAction = {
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
