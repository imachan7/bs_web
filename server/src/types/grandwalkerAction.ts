// 創界神ネクサスのアクション：【神技】の支払い、《神託》の誘発の種類、コアを置く／取る部品（GRANDWALKER_PARTS.md §2.1・§2.2）
import type { Color, EffectCounter, FamilyFilter, Oracle, TargetFilter } from "../type"
import type { CardPick } from "./cardPick"
import type { Runtime, EffectAction } from "./effectAction"

export type GrandwalkerPick = {
    side: "own" | "opponent" | "any" // 必須
    color?: Color | Color[] // 「赤の」「赤/青の」。指定色のどれかを含めばよい
    onlyColor?: Color[] // 「赤1色の」「赤1色/緑1色の」。どれか1色だけのもの
    minColors?: number // 「6色の」など、今の色の種類数がこれ以上（G45-24・BS45-10thX03）
    family?: string | string[] // 「系統：「オリン」を持つ」。配列はどれか1つを持てばよい（甲竜／インディーダ）
    name?: string // 「カード名：「創界神ゼウス」」完全一致
    excludeName?: string // 完全一致で除く（天翔ける創界神アレックス以外＝BS50-CP01 の【神技】）
    tenshin?: true // 【転神】している創界神ネクサスだけ（isTenshin）
    nameIncludes?: string | string[] // 「カード名に「プロデューサー」を含む」。配列はどれか1つを含めばよい（「弾」/「ダン」。BS52-CP09）
    minCores?: number
    maxCores?: number // 「コアが4個以上置かれている」「コア3個以下の」
    level?: number
    self?: true // 発生源のこの創界神ネクサス自身のみ（「このネクサスのコアを〜」「このネクサスにコアを置く」。BS47-X08・BS47-XX02）。発生源が合体中のブレイヴなら合体先を指す（BS52-CP07）
    excludeSelf?: true // 発生源のこの創界神ネクサス自身は除く（「自分の他の創界神ネクサスに置く」。BSC32-011）。合体中のブレイヴ発生源では合体先を除く
    eventTarget?: true // fieldEvent の対象になった創界神ネクサス（bindEventTargets が instanceIn へ結ぶ。未結合のまま読まれたら不一致）
    instanceIn?: Runtime<string[]> // 内部専用（bindEventTargets が eventTarget から結ぶ）
} & (
    | { combinedWithSagaBrave?: true; uncombined?: never } // 神話ブレイヴ（braveKind:"saga"）と合体している創界神ネクサスだけ（SD48-X01。Q29236）
    | { uncombined: true; combinedWithSagaBrave?: never } // ブレイヴと合体していない創界神ネクサスだけ（F5253-18・BS52-CP05）
)

export type GrandwalkerCoreFrom = "void" | "ownTrash" | "ownLife" | "self"
export type GrandwalkerCoreTo = "void" | "ownTrash" | "ownerReserve" | "self" | "ownSpirit" | "lastSummonedBurstSelf" // lastSummonedBurstSelf＝同じ効果で召喚した発動中バーストのカード自身（C-16。召喚しなかったら置かない）
export type GrandwalkerCoreShare = "one" | "spread" | "each"

// 【神技】自身の割引（G46-29・BS46-X11：手元の系統「機人」1枚につき-1個、最大-3個）
export type GrandwalkerSkillDiscount = {
    per: "ownTegamoto"
    pick: CardPick
    amount: number
    max: number
}

// 「このネクサスのコアN個をボイドに置く」。count は印刷された N で、実際に払う数は grandwalkerSkillCost（shared/rules/grandwalker.ts）で求める
export type GrandwalkerDestroyFilter =
    | null // 条件なしの創界神ネクサス破壊（BS54-X02「相手の創界神ネクサス1つを破壊する」）
    | { tenshinOnly: true; familyExclude?: never; piercesTenshinOnly?: never } // 【転神】している創界神ネクサスだけ
    | { familyExclude: FamilyFilter; tenshinOnly?: never; piercesTenshinOnly?: never } // 指定系統を持たない創界神ネクサスだけ
    | { familyExclude: FamilyFilter; tenshinOnly?: never; piercesTenshinOnly: true } // F5253-24（BS52-X09-3）：指定系統を持たない創界神ネクサスを、【転神】だけ貫通して破壊する（効果を受けない・【転神】以外の破壊されない効果では防げる。Q25706）

export type GrandwalkerAction =
    | { type: "grandwalkerCores"; count: number; discount?: GrandwalkerSkillDiscount; exactPrintedCount?: true; forTenshin?: Runtime<true> }
    | {
          type: "discardAndFireSummonAsSkill" // 創界神ヘラ（BS46-X10）【神技：4】：手札から条件に合うスピリットカード1枚を任意で破棄し、その『このスピリットの召喚時』効果1つをこのネクサスの無色の【神技】として強制発揮する（Q22915〜Q22921・Q27879）
          pick: CardPick
          // 再入用（内部専用）：破棄済みカードに召喚時効果が2つ以上あり、どれを発揮するか選んだあとの再開
          discardedCardId?: Runtime<string>
      }
    | ({
          type: "placeGrandwalkerCores"
          pick: GrandwalkerPick
          from: GrandwalkerCoreFrom
          count: number | "all"
          countCounter?: EffectCounter
          orSelf?: true // 発生源自身（スピリット）も置き先の候補に含める（「このスピリットか自分の紫の創界神ネクサスに置く」。BS44-X02）
          optional?: true // 「〜置ける」の任意実行（SD44-X02）
          upTo?: true // 最大 count 個まで（1〜上限から選ぶ。G47-15・BS47-083）
          // 再入用（内部専用）
          confirmed?: Runtime<true>
          chosenAmount?: Runtime<number>
          spreadRemaining?: Runtime<number>
          movedSoFar?: Runtime<number>
          chosenHosts?: Runtime<string[]> // share:"each" で置き先を1つずつ選んでいる途中の個体 id（内部専用。hosts を決めるまで）
          selfVoidDrawPending?: Runtime<true> // orSelf:true・from:"void" で任意 voidCoreGainToDraw の選択待ちを出した再入印（内部専用）
      } & (
          // hosts＝置き先の創界神ネクサスの数（share:"each" のみ）。候補がこの数より多いときだけ持ち主が1つずつ選ぶ
          | { share: "each"; hosts?: number }
          | { share: "one" | "spread"; hosts?: never }
      ))
    | ({
          type: "takeGrandwalkerCores"
          pick: GrandwalkerPick
          count: number | "all"
          countCounter?: EffectCounter
          share: GrandwalkerCoreShare
          optional?: true // 「〜置ける」の任意実行（W49-3・Q7849）
          upTo?: true
          // 再入用（内部専用）
          confirmed?: Runtime<true>
          chosenAmount?: Runtime<number>
          spreadRemaining?: Runtime<number>
          spreadPicked?: Runtime<Record<string, number>>
          movedSoFar?: Runtime<number>
          destSpiritId?: Runtime<string>
          reserveSoulTakeCount?: Runtime<number>
      } & (
          | { to: "ownSpirit"; destFilter?: TargetFilter; alsoFromReserve?: true; kaihouVoid?: never; kaihouKeyword?: Runtime<"tenshokaihou" | "tenkaihou">; asPlacedChoice?: Runtime<"asPlaced" | "normal"> } // destFilter＝コアを置く自分のスピリットの絞り込み（FCB07-16・CB07-CP01/CP03）。alsoFromReserve＝同じ支払いで自分のリザーブのコアも混ぜて使える（G50-31・BS50-10thX03-4）
          | { to: "self" | "lastSummonedBurstSelf"; destFilter?: never; alsoFromReserve?: never; kaihouVoid?: never; kaihouKeyword?: Runtime<"tenshokaihou" | "tenkaihou">; asPlacedChoice?: Runtime<"asPlaced" | "normal"> }
          | { to: "void"; destFilter?: never; alsoFromReserve?: never; kaihouVoid?: "tenkaihou" | "yamikaihou"; kaihouKeyword?: never; asPlacedChoice?: never } // kaihouVoid は【界放】でボイドに置く数（ボイドに置く所だけ書ける）
          | { to: "ownTrash" | "ownerReserve"; destFilter?: never; alsoFromReserve?: never; kaihouVoid?: never; kaihouKeyword?: never; asPlacedChoice?: never }
      ))
    | {
          type: "useGrandwalkerSkill"
          paidBy: "treatedAsPaid" // コアをボイドに置いたものとして発揮する（BS44-CP01・LM18・BS48-077）
          treatedCount: number | null // 必須：「コアN個をボイドに置いたものとして」＝N（印刷個数がちょうどNの【神技】／モードだけ発揮。LM18-01・Q19005）。個数の書かれていない形は null（exactPrintedCount の【神技】は発揮できない。Q22913）
          target?: "self" // 省略時は直前の pay（takeGrandwalkerCores share:"one"）で選んだ創界神ネクサス（targetGrandwalkerId）。"self" は発生源（合体中ブレイヴなら合体先）の創界神ネクサス自身（WS-7・BS48-077）
          levels?: number[] // 発揮できる【神技】の Lv を絞る（「Lv1・Lv2【神技】」＝[1, 2]。省略時は全Lv対象）
          optional?: true // 「発揮できる」の任意実行（WS-7・BS48-077）
          // 再入用（内部専用）
          confirmed?: Runtime<true>
          targetGrandwalkerId?: Runtime<string> // 直前の pay（takeGrandwalkerCores share:"one"）で選んだ創界神ネクサス（内部専用）
      }
    | {
          type: "useGrandwalkerDomain"
          paidBy: "treatedAsPaid" // コアをボイドに置いたものとして【神域】を発揮する（FP18-1・LM18-04）
          replaceUltimateWithSpirit?: true // 【神域】の文の「アルティメット」を「スピリット」に読み替えて発揮する（LM18-04）
          targetGrandwalkerId?: Runtime<string> // 直前の pay（takeGrandwalkerCores share:"one"）で選んだ創界神ネクサス（内部専用）
      }
    | (
          | {
                // 形①：同名ごとに残す（BS46-023）。残す個体は効果を使った側が選ぶ
                type: "destroyGrandwalker"
                side: "opponent" | "own" | "any" // 対象にする陣営（BS46-023: "opponent"）
                keepPerName: number // 同名の創界神ネクサスごとに残す個数（BS46-023: 1）
                optional: boolean // 「破壊できる」の任意実行（BS46-023: true）
                all?: never
                pick?: never
                keepTotal?: never
                count?: never
                filter?: never
                thenOnDestroyed?: never
                // 再入用（内部専用）
                confirmed?: Runtime<true>
                keptIds?: Runtime<string[]>
            }
          | {
                // 形②：候補から使った側が count 個を選んで破壊する（BS50-XX02【神技：3】の【転神】中1つ／F5558-5：SD56-RV004・SD57-RV001 の系統除外つき1〜2つ）
                type: "destroyGrandwalker"
                side: "opponent" | "own" | "any"
                count: number
                filter: GrandwalkerDestroyFilter
                all?: never
                pick?: never
                keepPerName?: never
                keepTotal?: never
                optional?: never
                keptIds?: never
                thenOnDestroyed?: never
                // 再入用（内部専用）：複数選ぶときの選択済み個体 id
                pickedIds?: Runtime<string[]>
                suppressOwnEffects?: true // F55A-3（BS55-004）：破壊した創界神ネクサス自身の効果を発揮させない
            }
          | {
                // 形③：対象陣営の創界神ネクサス全体で keepTotal 個だけ残して残りを破壊する（F55A-19・BS55-033・BS55-TCP06裏）。残す個体は効果を使った側が選ぶ
                type: "destroyGrandwalker"
                side: "opponent" | "own" | "any"
                keepTotal: number
                optional: boolean
                thenOnDestroyed?: EffectAction // 1つ以上実際に破壊したときに実行する後続（BS55-033）
                all?: never
                pick?: never
                keepPerName?: never
                count?: never
                filter?: never
                pickedIds?: never
                suppressOwnEffects?: true
                // 再入用（内部専用）
                confirmed?: Runtime<true>
                keptIds?: Runtime<string[]>
            }
          | {
                // 形④：pick に合う創界神ネクサスすべてを破壊する（F55C-3・BS55-X01「6色の創界神ネクサスすべてを破壊でき、破壊したスピリット/ネクサスの効果を発揮させない」）
                type: "destroyGrandwalker"
                all: true
                pick: GrandwalkerPick
                suppressOwnEffects: boolean
                side?: never
                keepPerName?: never
                keepTotal?: never
                count?: never
                filter?: never
                optional?: never
                keptIds?: never
                pickedIds?: never
                thenOnDestroyed?: never
            }
      )
    | {
          type: "useGrandwalkerTenshin" // 持ち主が、合う創界神ネクサスごとに【転神】を発揮するか確かめて発揮する（BS51-026-2・Q8061）
          pick: GrandwalkerPick
          // 再入用（内部専用）：「いいえ」と答えた個体・発揮を承認された個体の id（残りの個体に続けて聞くために運ぶ）
          declined?: Runtime<string[]>
          acceptedId?: Runtime<string>
      }
    | {
          type: "tenshin" // 【転神】：この創界神ネクサスをスピリットとしても扱う印を付ける（docs/design/SAGA_BRAVE.md §3。Q1170〜Q1193）
          bp: number
          until: "turn" | "battle"
          noRefresh?: true
      }

// 《神託》の誘発の種類。「配置での神託」は、条件に合うほかのネクサスを配置したときのこと。《神託》を持つネクサス自身の配置は含まない（Q622）
export type OracleArrivalKind = NonNullable<Oracle["limit"]>["on"][number]
