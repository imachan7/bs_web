// 使用したマジック／【アクセル】カードの行き先変更アクション型（effectAction.ts の肥大化を抑えるため切り出し）
import type { TargetFilter } from "../type"
import type { Runtime } from "./effectAction"

// F16（BS32-039-1・X05-2・BS38-X01・BS43-049・074）：直前に使用したマジック／【アクセル】カードの行き先を手元または無償召喚へ変える
export type UsedMagicDestAction =
    | {
          type: "redirectUsedMagic"
          to: "tegamoto"
          includeFieldPlaced?: true
          after?: {
              kind: "summonInstead"
              require: { ownFieldHas: TargetFilter } | { discardHand: 1 }
          }
          magicUseId?: Runtime<string>
          summonInsteadOfTegamoto?: Runtime<true>
          discardConfirmed?: Runtime<true>
          summonNow?: Runtime<true>
      }
    | {
          type: "redirectUsedMagic"
          to: "trash"
          includeFieldPlaced?: true
          after: {
              kind: "summonInstead"
              require: "none"
          }
          magicUseId?: Runtime<string>
      }
    | {
          type: "redirectUsedMagic"
          to: "summonFree"
          includeFieldPlaced?: true
          magicUseId?: Runtime<string>
      }
