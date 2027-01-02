// 効果の定義のうち、ほかの効果で動かす数や、効果の基準の値を足す継続効果（〜Bonus）
import type { AuraCondition, AuraCounter, CardType, Color, EffectCounter, FamilyFilter, GrandwalkerPick, Phase, ResolvedTargetFilter, WhileCombined } from "../type"
import type { SoulCoreZoneCond } from "./soulCoreCond"
import type { DateRange } from "../../../shared/rules/dateRange"
import type { Pierce } from "../../../shared/rules/pierce"

export type EffectDefAmountBonus =
    | {
          id: string
          kind: "coreBonus" // ボイド由来
          levels: number[] | null
          amount: number
          from?: "void" // 省略時は取り元を問わない（BS01-057 等）。"void" はボイドから置かれるときだけ（BSC22-057-2）
          sourceTypes?: CardType[] // 省略時は発生源種別を問わない。指定時は effectSourceTypeMatches で判定
      }
    | {
          id: string
          kind: "coreReturnBonus" // お互いのスピリットから効果でリザーブへ置かれるコアの数を+amountする
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          amount: number
          targetSide?: "opponent" // 相手のスピリットから取り除くときだけ
          includeTrash?: true
          ownBurstOnly?: true // 持ち主のバースト効果を解決している間だけ
          selfOnly?: true // この発生源（合体中のブレイヴを含む）の効果で取り除くときだけ（CB07-X02・FCB07-17）
      }
    | {
          id: string
          kind: "coreReturnBonus" // お互いのスピリットから効果でリザーブへ置かれるコアの数を+amountCounterする（CB07-X02・FCB07-17）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          amountCounter: EffectCounter
          targetSide?: "opponent"
          includeTrash?: true
          ownBurstOnly?: true
          selfOnly?: true
      }
    | {
          id: string
          kind: "drawStepBonus" // 持ち主のドローステップのドロー枚数
          levels: number[] | null
          amount: number
          uniqueByName?: true
          condition?: { ownTrashAtLeast: number } | { ownLifeAtMost: number }
      }
    | {
          id: string
          kind: "coreStepBonus" // 持ち主のコアステップで得られるコア
          levels: number[] | null
          amount: number
          uniqueByName?: true // 〔重複しない〕：同名の発生源は合計に1回だけ足す（drawStepBonus.uniqueByName と同じ。BS25-038-3）
          condition?: { ownFieldHasNames: string[] } | { ownFieldHasFamily: string } | { ownLifeAtMost: number } | { ownFamilyCountAtLeast: { family: FamilyFilter; count: number } } | { ownFieldOnlySymbolColor: Color } // ownLifeAtMost は toLife と併用（ライフがこの値以下のときだけ行き先を変える）。ownFamilyCountAtLeast は配列＝OR・合計count体以上（BS25-038-3）
          toLife?: true // コアステップでリザーブに置く1個のかわりにライフに置く（amount の追加コアはリザーブのまま。「置くことができる」＝任意だが、条件を満たせば自動で置く簡略化。BS19-092）
      }
    | {
          id: string
          kind: "keywordCountBonus" // 合体中のブレイヴがホストの keyword の置く枚数（placeUnder.countBonusKeyword）に足す枚数。置く時点で読む
          levels: number[] | null
          keyword: "dokuba"
          amount: number
          whileCombined?: WhileCombined
      }
    | {
          id: string
          kind: "chimeiBonus" // 【地鳴：N】のNを増やす。millハンドラが発生源のレベル・phaseTurnを見て合計を足す
          levels: number[] | null
          amount: number
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "destroyBpThresholdBonus" // ブレイヴ自身・ネクサスの効果には効かない（Q22378〜Q22382）
          levels: number[] | null
          whileCombined?: WhileCombined // 【合体中】効果用（F5054-18・SD53-011-3）
          amount: number
          amountCounter?: AuraCounter // 指定時は amount × countAuraCounter(amountCounter) を加算する（BS46-010・BS51-RV005。共有側 destroyBonusTotal が数える）
          metric?: "cost" // 指定時はBPでなくコスト破壊効果の上限に加算する（数値指定の上限だけ。BS34-051-1。Q5707）
          forUltimate?: true // アルティメットの効果（合体中のブレイヴ側の効果も、合体アルティメット1体として）の、数値で書かれた上限だけに乗る。省略時はスピリット・マジックの効果にだけ乗る（SD26-006）
          sourceTypes?: (CardType | "grandwalker")[] // 乗る発生源の種別（BS32-007-2 は ["spirit"]、009-3 は ["spirit","brave","magic"]、SD44-CP01 は ["spirit","grandwalker","magic"]）。"grandwalker" と通常 "nexus" は区別する。書いたエントリは数値で指定された上限だけに乗る。省略時は従来どおりスピリット・マジック（forUltimate ならアルティメット）
          sourceScope?: "self" | "excludeSelf" // "self"＝この効果を持つ個体自身の効果のみ／"excludeSelf"＝この個体以外の効果のみ（SD44-CP01）
          sourceFamily?: FamilyFilter // 発生源の系統（合体ブレイヴの系統・付与系統も含む。バーストはカード記載の系統。BS34-051-1）
          cardName?: string // 発生源のカード名（完全一致。合体ブレイヴの効果はホスト名で見る。BS34-002-2・Q5626）
          nameContains?: string // 発生源のカード名（部分一致。名前扱い込み、アクセル・バーストは発揮するカード名で見る。F5054-18・SD53-011-3・Q21679）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 指定時はそのステップの間だけ（BS34-002-2）
          pierce?: Pierce // 対象の「BP破壊効果」が防げない耐性（BS34-002-2・BS45-003・Q5627〜Q5628・Q7310〜Q7312）
          sourceColor?: Color // 発生源（効果を発揮するスピリット）がこの色を持つときだけ（P16-10-1「自分の赤のスピリットの」）。省略時は色を問わない（既存のエントリの意味は変えない）
          sourceOnlyColor?: Color // 発生源の今の色がこの1色だけのときだけ（BS50-074「赤1色のスピリット」。赤を含む多色は対象外）
          whileInTegamoto?: true // 手元にある間だけ効き、場では効かない（entryActive が inTegamoto と排他に判定。BS42-001・008）
          whileInTrash?: true // トラッシュにある間だけ効き、場・手元では効かない（entryActive が inTrash と排他に判定。G50-1・BS50-001等。Q7889）
          condition?: { selfHasSoulCore: true } | { soulCoreIn: SoulCoreZoneCond } | { dateRange: DateRange } | { grandwalkers: GrandwalkerPick } | { selfAttacking: true } // entryActive が読むのは前の2つ。grandwalkers は発生源（合体中はホスト）の創界神ネクサス側で判定（BS51-RV005：このネクサスにコア3個以上）。selfAttacking は発生源（合体中はホスト）がアタックしている間（F53A-4・BS53-008）
      }
    | {
          id: string
          kind: "drawEffectBonus" // 指定系統の自分のスピリットの効果による1回のドロー枚数を+amountする（ドローステップは対象外。BS42-020-2。Q6709）
          levels: number[] | null
          amount: number
          sourceType: "spirit"
          sourceFamily: string
      }
    | {
          id: string
          kind: "funsaiBonus" // 【粉砕】の破棄枚数への加算。scope は必須（省略＝全体、と読むと「このスピリットの【粉砕】」が他にも乗る。#1751）
          levels: number[] | null
          scope: "self" | "ownAll" // self＝発生源自身の【粉砕】だけ／ownAll＝持ち主のスピリットすべての【粉砕】
          amount?: number // amountPerSymbolColor / amountPerBurstCount指定時は無視される
          amountPerSymbolColor?: Color
          amountPerBurstCount?: true // 自分と相手のバースト1つにつき+1（合計0〜2）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          lentOnly?: boolean
      }
    | {
          id: string
          kind: "daikyoshuMillBonus" // このスピリットの【大強襲】で破棄するカードを、自分の指定色シンボル1つにつき+1枚（BS43-RV031-3。funsaiBonus と同型で scope は必須）
          levels: number[] | null
          scope: "self"
          amountPerSymbolColor: Color
      }
    | {
          id: string
          kind: "millCapBonus" // 「◯枚まで」の上限（mill.countMax）に足す。破棄枚数そのものではない
          levels: number[] | null
          amount: number
          lentOnly?: boolean
      }
    | {
          id: string
          kind: "deckMillBonus" // 自分の「相手へのデッキ破棄効果」の破棄枚数を増やす（【粉砕】専用ではなく一般の相手デッキ破棄＋【粉砕】に効く。BS37-064 ナマケル／S8：BS46-079／G47-27：BS47-X09）
          levels: number[] | null
          sourceFilter: "any" | { cardName: string } | { fieldSpiritOnly: true; family: string[] } // S8・G47-27：どの発生源のデッキ破棄効果に乗るか（必須。"any"＝すべて、{ cardName }＝カード名完全一致、{ fieldSpiritOnly: true, family }＝フィールドにいる指定系統の自分のスピリットのみ：Q22958）
          alsoExclude?: true // G47-27（BS47-X09 Lv2）：「相手へのデッキ破棄/除外効果」＝deckMillToExclude 変換後のデッキ除外効果にも加算する
          uniqueByName?: true
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileSelfAttacking?: true // 発生源自身がアタックしている間だけ有効（BS46-X06 Lv2『このスピリットのアタック時』）
          amountPer: number
          counter: EffectCounter
          amount?: never
          costListRewrite?: never
      }
    | {
          id: string
          kind: "deckMillBonus" // 固定値加算版（BS46-X06 Lv2『このスピリットのアタック時』／G47-27 BS47-X09 Lv2）
          levels: number[] | null
          sourceFilter: "any" | { cardName: string } | { fieldSpiritOnly: true; family: string[] } | { self: true } // { self }＝発生源自身の効果だけ（BS48-063）
          alsoExclude?: true
          uniqueByName?: true
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileSelfAttacking?: true
          condition?: AuraCondition
          amount: number
          amountPer?: never
          counter?: never
          costListRewrite?: never
      }
    | {
          id: string
          kind: "deckMillBonus" // FW1-8（BS48-071）：sourceFilter のカード名の効果に書かれたコスト一覧 from を to に変更する継続効果。破棄枚数の加算ではないので amount は持たない（判別共用体で加算版と混ぜられない）。読み手は logic/deckMillBonus.ts の rewrittenLastCostIn（if の cond.last／lastAll の costIn 判定）
          levels: number[] | null
          sourceFilter: { cardName: string }
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          costListRewrite: { from: number[]; to: number[] }
          amount?: never
          amountPer?: never
          counter?: never
          alsoExclude?: never
          uniqueByName?: never
          whileSelfAttacking?: never
          condition?: never
      }
    | {
          id: string
          kind: "bpMinusBonus" // 自分の「BP-効果」の減少量に amount を足す（【強化】ではない。BS48-095・BS49-055・BS51-092。読み手は shared/rules/kyoka.ts の bpMinusBonusTotal 1か所で、【強化】の数・opponentKyokaSuppressed には掛からない）
          levels: number[] | null
          whileCombined?: WhileCombined // 合体中だけ効く（BS51-RV008。読み手は entryActive の合体ゲート）
          amount: number
          counter?: AuraCounter // F55C-1（BS55-RV005）：指定時は countAuraCounter × amount を加算する（省略時は固定 amount）
          condition?: AuraCondition
      }
    | {
          id: string
          kind: "coreRemoveBonus" // F54B-4（BS54-015）：【強化】ではない「コア除去効果」で to の行き先に置くコア数に amount を足す。読み手は shared/rules/kyoka.ts の coreRemoveBonusTotal 1か所で、opponentKyokaSuppressed には掛からない
          levels: number[] | null
          scope: "self" // 発生源自身のコア除去効果（合体中ブレイヴ由来の効果もホストが self なので含む）
          to: ("reserve" | "trash")[] // 加算が乗る行き先（BS54-015 は ["reserve"]）
          amount: number
          condition?: AuraCondition
          phaseTurn?: never
          sourceFilter?: never
          optional?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          id: string
          kind: "coreRemoveBonus" // F54B-4 拡張（BS55-024・Q8633）：条件に合う自分のスピリットすべての「コア除去効果」で to に置くコア数を任意で +amount できる（使わなければターン1回を消費しない）
          levels: number[] | null
          scope: "ownAll"
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          sourceFilter: ResolvedTargetFilter
          to: ("reserve" | "trash")[]
          amount: number
          optional: true
          oncePerTurn: true
          onceScope: "name"
          condition?: AuraCondition
      }
    | {
          id: string
          kind: "bofuCountBonus" // 持ち主のスピリットの【暴風】の指定数（静的keywordのcount）
          // 暴風を持たない（base=0）スピリットには加算しない
          levels: number[] | null
          amount: number
      }
    | {
          id: string
          kind: "uTriggerPlacedCostBonus" // 相手のUトリガーで自分のデッキから置かれた札の、ヒット判定に使うコストに加算する（ULTIMATE_PLAN C3「置かれた札は印刷コスト」への例外。BS25-033-2・040-2）。判定と「ヒットしたカードのコスト」の参照の両方に効く
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 『相手のアタックステップ』などの有効な時間帯（BS25-069-2）
          amount: number
          payUnderCard?: true // 下のカード1枚を破棄することが条件（BS25-069-2）。判定の前に持ち主が確認する（uTrigger.ts）。無ければ効かない
          familyFilter?: FamilyFilter // 置かれた札の系統（配列＝OR）。省略時は系統を問わない
          cardTypeFilter?: CardType[] // 置かれた札の種別。省略時はスピリット/アルティメットの両方
      }
    | {
          id: string
          kind: "rokutenColorBonus" // FTS-5（SD57-CP01 Lv2【神域】Q24300）：自分の【六天連鎖】/《六天転醒》の条件にあるシンボルの色数を+amount色満たす。通常の「自分のシンボルの色1色につき」等には足さない
          levels: number[]
          amount: number
      }
