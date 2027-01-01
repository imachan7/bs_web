// 効果の定義のうち、デッキから破棄されたときに起きる誘発（effectDefTrigger.ts から切り出し。validate:size 対策）
import type { EffectAction } from "../type"
import type { DeckEffectSourceFilter } from "./deckSourceFilter"
import type { GrandwalkerPick } from "./grandwalkerAction"

export type EffectDefMilled =
    | {
          id: string
          kind: "milledMagicToTegamoto" // デッキが相手の効果で破棄されるとき、中のマジックをトラッシュでなく手元(tegamoto)へ置き手札同様に使用できるようにする
          levels: number[] | null
      }
    | {
          id: string
          kind: "onMilledFromDeck" // このカード自身がデッキから破棄されたときに発揮（手札・フィールドからの破棄は対象外）。
          // millDeck が破棄したカードを1枚ずつ見て発火。トラッシュへ入れた直後に取り除いて解決するため、破棄されたカードはトラッシュに残らない
          levels: null // デッキのカードにレベルは無いので常にnull
          by: "opponentEffect" | "opponentSpiritEffect" | "opponentUTriggerOnly" | "anyEffect" | "ownEffect" // opponentSpiritEffect＝相手のスピリットの効果で。opponentUTriggerOnly＝相手の【Uトリガー】で置かれたときだけ（通常のデッキ破棄経路では発揮しない。BS29-008-1・024-1）。anyEffect＝お互いのデッキ破棄効果で（自分の効果も含む）。ownEffect＝自分の効果で（freeSummonFromHandOnDiscarded.by と同じ軸・値）
          sourceName?: string // 破棄を引き起こした発生源のカード名一致（BS39-031：自分の［未の十二神皇グロリアス・シープ］の効果で）
          then: "castThisMagicFree" | "deployThisNexusFree" | "summonThisSpiritFree" | "destroyMillSource" | "voidOpponentLife" | "returnThisToHand"
          // destroyMillSource＝破棄を引き起こした相手のスピリットを破壊（発生源はトラッシュに残る）。最初の1枚で打ち切る（2026-09-21）
          // voidOpponentLife＝lifeCrush count:1 dest:"void" に委譲し、相手のライフのコア1個をボイドに置く
          // returnThisToHand＝強制で手札に戻る（BS25-080。Uトリガーで置かれた経路でも同じく手札へ）
          thenAction?: never
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand?: never
          optional?: true // summonThisSpiritFree・castThisMagicFree 専用。非対話は自動で召喚・発揮する
          alsoByOpponentUTrigger?: true // 相手の【Uトリガー】でデッキからトラッシュに置かれたときも発揮（ULTIMATE_PLAN C2：Uトリガーはデッキ破棄ではないので、この欄が無い札は発揮しない）
          thenProtectDeckThisTurn?: true // 破棄された時点で（召喚の成否・確認より先に）このターンの間デッキは相手の効果では破棄されなくなり、その回の残りの破棄も止まる
          beforeTrash?: true // 効果文が「破棄されるとき、トラッシュに置くかわりに」「トラッシュに置かれる前に」のとき。トラッシュのカードの効果を使えない間もデッキを守り、自身の召喚・発揮もできる（Q6491・Q25546）。「破棄されたとき」「破棄されたこのカードは」は書かない（Q12320）
          thenProtectDeckGame?: true // thenProtectDeckThisTurn と同じ時点で、ゲームの間デッキは相手の効果で破棄されなくなる（BSC34-002・005。Q12318〜Q12324。召喚を断っても残る）
          thenBlockAllDeckMillThisTurn?: true // then:"destroyMillSource" 専用。破壊解決後、このターンの間自分の効果も含めデッキは破棄されなくなる
      }
    | {
          id: string
          kind: "onMilledFromDeck" // thenAction 枝（BS29-008-1：draw count:2。BS35-044-1：thenAction 後に任意で自身を無償召喚）。then と併用させないため判別共用体で分離
          levels: null
          by: "opponentEffect" | "opponentSpiritEffect" | "opponentUTriggerOnly" | "anyEffect" | "ownEffect"
          sourceName?: string
          then?: never
          thenAction: EffectAction
          thenSummonThisSpiritFree?: true // thenAction 解決後に自身を任意で無償召喚する（BS35-044-1。Q5813：thenAction を行わなくても召喚できる）
          thenReturnThisToHand?: never // 自身の行き先は召喚と手札で両立しないため判別共用体で分離
          alsoByOpponentUTrigger?: true
          thenProtectDeckThisTurn?: true
      }
    | {
          id: string
          kind: "onMilledFromDeck" // thenAction＋thenReturnThisToHand 枝（BS42-093-1：相手スピリット1体を手札に戻し、このカードを手札に加えることができる）。全体が任意で確認は1回だけ
          levels: null
          by: "opponentEffect" | "opponentSpiritEffect" | "opponentUTriggerOnly" | "anyEffect" | "ownEffect"
          sourceName?: string
          then?: never
          thenAction: EffectAction
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand: true // thenAction 解決後にこのカードをトラッシュから手札に加える（相手スピリットがいなくても加える）
          alsoByOpponentUTrigger?: true
          thenProtectDeckThisTurn?: true
      }
    | {
          id: string
          kind: "onMilledFromDeck" // 破棄される前にトラッシュへ置かず手札へ加え、このターンの残りのデッキ破棄も止める（FC2-9・CB02-069-1 グレイソード。Q26256・Q26257）
          levels: null
          by: "opponentEffect"
          sourceName?: string
          interceptBeforeTrash: true
          preventFurtherMillThisTurn: true
          toHand: true
          alsoOnExclude?: never
          toFieldMagic?: never
          then?: never
          thenAction?: never
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand?: never
          alsoByOpponentUTrigger?: true
          thenProtectDeckThisTurn?: true
      }
    | {
          id: string
          kind: "onMilledFromDeck" // 相手の効果でデッキから破棄/除外されるとき、トラッシュに置かれる/ゲームから除外される前に自分のフィールドに置く（F49-7・BS49-RV009〜RV013）
          levels: null
          by: "opponentEffect"
          sourceName?: string
          interceptBeforeTrash: true
          alsoOnExclude: true
          toFieldMagic: true
          toHand?: never
          preventFurtherMillThisTurn?: never
          then?: never
          thenAction?: never
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand?: never
          alsoByOpponentUTrigger?: never
          thenProtectDeckThisTurn?: never
      }
    | {
          id: string
          kind: "onMilledFromDeck" // 発生源絞り込み版（《神託》含む。BS44-086/088/092）
          levels: null
          by: "source"
          source: DeckEffectSourceFilter
          alsoOracle: boolean
          oracleOnly?: true // 「《神託》で」だけに反応し、同じ創界神の【神技】などの効果では反応しない（alsoOracle:true と一緒に書く）
          alsoFromRevealed?: true // 「デッキから」が付かず、オープン後の破棄でも反応する形（BS46-091/092/094/095。Q25600）
          alsoFromHandDiscard?: true // 手札から破棄されてトラッシュに置かれた後（発生源の【神技】で）も反応する形（BS50-024-1。G50-7）
          optional: true
          then: "returnThisToHand" | "placeThisToTegamoto"
          payGrandwalkerCore?: GrandwalkerPick // 手札に加えるとき、pick に合う自分の創界神ネクサスのコア1個をボイドに置く（PR19-1 P19-17。払えない・払わないときはトラッシュに残る）
          thenIfAddedFromTrash?: EffectAction
          thenAction?: never
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand?: never
      }
    | {
          id: string
          kind: "onMilledFromDeck" // 発生源絞り込み・トラッシュ自己召喚版（《神託》含む。BS45-034・G50-2 BS50-001等。Q7353）
          levels: null
          by: "source"
          source: DeckEffectSourceFilter
          alsoOracle: boolean
          optional: true
          then: "summonThis"
          payGrandwalkerCore?: never
          pay: { fixed: number } | "free"
          thenIfAddedFromTrash?: never
          thenAction?: never
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand?: never
      }
    | {
          id: string
          kind: "onMilledFromDeck" // 発生源絞り込み・強制手札回収か固定コスト配置（《神託》含む。BSC32-009・Q28146）
          levels: null
          by: "source"
          source: DeckEffectSourceFilter
          alsoOracle: boolean
          optional: false
          then: ["returnThisToHand", "placeNexus"]
          payGrandwalkerCore?: never
          placePay: { fixed: number }
          thenIfAddedFromTrash?: never
          thenAction?: never
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand?: never
      }
    | {
          id: string
          kind: "onMilledFromDeck" // 発生源絞り込み・トラッシュに残ったままアクション解決版（《神託》含む。F5253-15 BS52-074・BS53-078）
          levels: null
          by: "source"
          source: DeckEffectSourceFilter
          alsoOracle: boolean
          oracleOnly?: true
          optional: boolean
          then?: never
          thenAction: EffectAction
          payGrandwalkerCore?: never
          thenIfAddedFromTrash?: never
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand?: never
      }
