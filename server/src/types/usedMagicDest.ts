// 使用したマジック／【アクセル】カードの行き先変更アクション型（effectAction.ts の肥大化を抑えるため切り出し）
import type { TargetFilter } from "../type"
import type { Runtime } from "./effectAction"

// F16（BS32-039-1・X05-2・BS38-X01・BS43-049・074）：直前に使用したマジック／【アクセル】カードの行き先を手元または無償召喚へ変える
export type UsedMagicDestAction =
    | {
          type: "redirectUsedMagic"
          to: "tegamoto"
          includeFieldPlaced?: true
          after?:
              | {
                    kind: "summonInstead"
                    require: { ownFieldHas: TargetFilter } | { discardHand: 1 }
                }
              | {
                    kind: "stackAsKourinOrigin" // F44-3（BS44-008）：手元に置くかわりに、targetFilter に合う自分のスピリット等の下に煌臨元カードとして追加できる
                    targetFilter: TargetFilter
                }
          magicUseId?: Runtime<string>
          summonInsteadOfTegamoto?: Runtime<true>
          discardConfirmed?: Runtime<true>
          summonNow?: Runtime<true>
          stackOriginConfirmed?: Runtime<true>
      }
    | {
          type: "redirectUsedMagic"
          to: "trash"
          includeFieldPlaced?: true
          after: {
              kind: "summonInstead"
              require: "none" | { payLifeCoreToTrash: 1 }
          }
          magicUseId?: Runtime<string>
      }
    | {
          // F47-39（BSC32-036）：使用中のこのマジック自身をバーストとしてセットする。
          // ターン1回のセット制限（burstSetThisTurn）は消費しない（Q26201）。
          // バーストの thenPay 経由では magicUseId が無く、カードはバーストエリアに残っている
          type: "redirectUsedMagic"
          to: "burstSet"
          magicUseId?: Runtime<string>
      }
    | {
          // 【ゼロカウンター】（#2147）：この効果発揮後、固定コストを払って使用したこのマジックを手札に戻す
          type: "redirectUsedMagic"
          to: "hand"
          magicUseId?: Runtime<string>
      }
    | {
          type: "redirectUsedMagic"
          to: "summonFree"
          includeFieldPlaced?: true
          magicUseId?: Runtime<string>
      }
