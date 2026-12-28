// 「このスピリットの[ソウルコア]をトラッシュに置く」効果を「Nコスト支払う」に変更できる継続効果（F3435-21・BSC35-X02・Q12433）
import type { Phase, ResolvedTargetFilter } from "../type"

export type SelfSoulCoreToTrashRewriteDef =
    | {
          id: string
          kind: "selfSoulCoreToTrashRewrite"
          levels: number[] | null
          phase?: Phase
          turn?: "own" | "opponent" | "both"
          filter: ResolvedTargetFilter
          payCost: number
      }
