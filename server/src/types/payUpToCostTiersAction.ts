// 可変コスト支払い段階効果（payUpToCostTiers）アクションの型定義（C13B-16・CB13-X05）
import type { EffectAction, Phase } from "../type"

export type PayUpToCostTier = {
    minPaid: number
    oncePerTurnInstance: boolean
    phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" } | null
    actions: EffectAction[]
}

// C13B-16（CB13-X05 アルケーガンダム・Q14240〜Q14248）・C16B-9（CB16-049・Q14656〜Q14660）：1〜maxCost までを支払うことで、支払ったコスト以上の段を上から順に同時発揮
export type PayUpToCostTiersAction = {
    type: "payUpToCostTiers"
    maxCost: number
    tiers: [PayUpToCostTier, ...PayUpToCostTier[]]
    paidCost?: number // 内部用：effectCostPay の支払い完了後に再開するとき、支払ったコスト数を受け渡す
} & (
    | { noSelfDeplete: true; requireLevelsAfterPay?: never } // 発生源自身が消滅する支払いは不可（Q14246）
    | { noSelfDeplete: false; requireLevelsAfterPay: number[] } // 支払いにより消滅/Lv低下しても支払えるが、支払い後に Lv が満たされなければ後続は不発（Q14660）
)
