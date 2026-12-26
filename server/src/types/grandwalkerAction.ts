// 創界神ネクサスのアクション：【神技】の支払い、《神託》の誘発の種類、コアを置く／取る部品（GRANDWALKER_PARTS.md §2.1・§2.2）
import type { Color, EffectCounter, Oracle } from "../type"
import type { Runtime } from "./effectAction"

export interface GrandwalkerPick {
    side: "own" | "opponent" | "any" // 必須
    color?: Color // 「赤の」。赤を含めばよい
    onlyColor?: Color[] // 「赤1色の」「赤1色/緑1色の」。どれか1色だけのもの
    minColors?: number // 「6色の」など、今の色の種類数がこれ以上（G45-24・BS45-10thX03）
    family?: string // 「系統：「オリン」を持つ」
    name?: string // 「カード名：「創界神ゼウス」」完全一致
    nameIncludes?: string // 「カード名に「プロデューサー」を含む」
    minCores?: number
    maxCores?: number // 「コアが4個以上置かれている」「コア3個以下の」
    level?: number
    eventTarget?: true // fieldEvent の対象になった創界神ネクサス（bindEventTargets が instanceIn へ結ぶ。未結合のまま読まれたら不一致）
    instanceIn?: Runtime<string[]> // 内部専用（bindEventTargets が eventTarget から結ぶ）
}

export type GrandwalkerCoreFrom = "void" | "ownTrash" | "ownLife" | "self"
export type GrandwalkerCoreTo = "void" | "ownTrash" | "ownerReserve" | "self" | "ownSpirit"
export type GrandwalkerCoreShare = "one" | "spread" | "each"

// 「このネクサスのコアN個をボイドに置く」。count は印刷された N で、実際に払う数は grandwalkerSkillCost（shared/rules/grandwalker.ts）で求める
export type GrandwalkerAction =
    | { type: "grandwalkerCores"; count: number }
    | {
          type: "placeGrandwalkerCores"
          pick: GrandwalkerPick
          from: GrandwalkerCoreFrom
          count: number
          countCounter?: EffectCounter
          share: GrandwalkerCoreShare
          orSelf?: true // 発生源自身（スピリット）も置き先の候補に含める（「このスピリットか自分の紫の創界神ネクサスに置く」。BS44-X02）
          optional?: true // 「〜置ける」の任意実行（SD44-X02）
          upTo?: true // 最大 count 個まで（1〜上限から選ぶ。G47-15・BS47-083）
          // 再入用（内部専用）
          confirmed?: Runtime<true>
          chosenAmount?: Runtime<number>
          spreadRemaining?: Runtime<number>
          movedSoFar?: Runtime<number>
      }
    | {
          type: "takeGrandwalkerCores"
          pick: GrandwalkerPick
          to: GrandwalkerCoreTo
          count: number | "all"
          countCounter?: EffectCounter
          share: GrandwalkerCoreShare
          upTo?: true
          // 再入用（内部専用）
          chosenAmount?: Runtime<number>
          spreadRemaining?: Runtime<number>
          spreadPicked?: Runtime<Record<string, number>>
          movedSoFar?: Runtime<number>
          destSpiritId?: Runtime<string>
      }
    | {
          type: "useGrandwalkerSkill"
          paidBy: "treatedAsPaid" // コアをボイドに置いたものとして発揮する（BS44-CP01・LM18）
          targetGrandwalkerId?: Runtime<string> // 直前の pay（takeGrandwalkerCores share:"one"）で選んだ創界神ネクサス（内部専用）
      }
    | {
          type: "destroyGrandwalker"
          side: "opponent" | "own" | "any" // 対象にする陣営（BS46-023: "opponent"）
          keepPerName: number // 同名の創界神ネクサスごとに残す個数（残す個体は効果を使った側が選ぶ。BS46-023: 1）
          optional: boolean // 「破壊できる」の任意実行（BS46-023: true）
          // 再入用（内部専用）
          confirmed?: Runtime<true>
          keptIds?: Runtime<string[]>
      }

// 《神託》の誘発の種類。「配置での神託」は、条件に合うほかのネクサスを配置したときのこと。《神託》を持つネクサス自身の配置は含まない（Q622）
export type OracleArrivalKind = NonNullable<Oracle["limit"]>["on"][number]
