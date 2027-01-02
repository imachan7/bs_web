// 使用したマジック／【アクセル】カードの行き先変更アクション型（effectAction.ts の肥大化を抑えるため切り出し）
import type { TargetFilter } from "../type"
import type { Runtime } from "./effectAction"
import type { EffectPay } from "./effectPay"

// F16（BS32-039-1・X05-2・BS38-X01・BS43-049・074）：直前に使用したマジック／【アクセル】カードの行き先を手元または無償召喚へ変える
export type UsedMagicDestAction =
    | {
          type: "redirectUsedMagic"
          to: "tegamoto"
          includeFieldPlaced?: true
          after?:
              | {
                    kind: "summonInstead" // 条件を満たせば手元に置かずに召喚できる（pay 省略時は無償＝BS43-049・074、pay 指定時は条件＋有償＝CB07-X05・FCB07-20）
                    require: { ownFieldHas: TargetFilter } | { discardHand: 1 }
                    pay?: Exclude<EffectPay, "free">
                }
              | {
                    kind: "summonInstead" // 手元に置かずに pay を支払って召喚できる（F47-27。SD47-006「1コスト支払って召喚する」＝{ fixed: 1 }）
                    pay: Exclude<EffectPay, "free">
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
          after:
              | {
                    kind: "summonInstead"
                    require: "none" | { payLifeCoreToTrash: 1 }
                }
              | {
                    kind: "summonInstead" // F51-26（BS51-RV004）：トラッシュに置かずに pay（固定コスト）を支払って召喚できる
                    pay: Exclude<EffectPay, "free">
                }
              | {
                    kind: "swapWithOwnSpirit" // C15A-1（CB15-003 等）：破棄するか、条件に合う自分のスピリット1体と指定状態で入れ替える（非召喚・元のスピリットは手札へ）
                    filter: TargetFilter
                    posture: "keep" | "refreshed"
                }
          magicUseId?: Runtime<string>
          swapConfirmed?: Runtime<true>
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
          optional?: never
          oncePerTurnByName?: never
          magicUseId?: Runtime<string>
      }
    | {
          // FTS-2（SD55-012）：使用したこのマジックを任意で手札に戻す（同名でターンに1回・バーストの thenPay 経由も可）
          type: "redirectUsedMagic"
          to: "hand"
          optional: true
          oncePerTurnByName: true
          magicUseId?: Runtime<string>
      }
    | {
          // F50-16（BS50-RV013）：使用中のこのマジック自身をゲームから除外する（公開ゾーン excludedCards へ）
          type: "redirectUsedMagic"
          to: "excluded"
          magicUseId?: Runtime<string>
      }
    | {
          // トラッシュから使用したマジックの効果発揮後、デッキの下に戻す。
          // orHandIf を満たすときはデッキの下に戻すかわりに手札に戻せる（任意）
          type: "redirectUsedMagic"
          to: "deckBottom"
          onlyFromTrash?: true
          orHandIf?: { ownAttackerMatches: TargetFilter }
          magicUseId?: Runtime<string>
      }
    | {
          type: "redirectUsedMagic"
          to: "summonFree"
          includeFieldPlaced?: true
          magicUseId?: Runtime<string>
      }
