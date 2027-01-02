// デッキからオープンされたカード自身の節（openedBy）と、場の継続効果によるオープン時処理（openedExtraToHand・openedDirectCombineSummon）の型定義
import type { AuraCondition } from "./auraCondition"
import type { DeckEffectSourceFilter } from "./deckSourceFilter"
import type { EffectPay } from "./effectPay"
import type { GrandwalkerPick } from "./grandwalkerAction"
import type { CardPick, Color, EffectAction, FamilyFilter, Keyword, Phase, PlayerId } from "../type"

// openedExtraToHand の手札に加える枚数（F52A-4：基本枚数＋条件つき加算を判別できる共用体）
export type OpenedExtraToHandCount =
    | 1
    | "all"
    | "any"
    | { base: number; plusWhen: { cond: AuraCondition; amount: number } }

// オープンした時点で有効だった openedExtraToHand の控え（revealedCards に載せて運ぶ）
export interface RevealedExtraToHandSlot {
    ownerPid: PlayerId
    sourceCardId: string
    sourceName: string
    effectId: string
    pick: CardPick
    count: number | "all" | "any" // 残り枚数（数値）・すべて・好きなだけ（0枚も可。対話では1枚ずつ聞き、やめたら次の控えへ：BS50-064-e2）
}

// オープンした時点で有効だった openedDirectCombineSummon の控え（WSB-6）
export interface OpenedDirectCombineSlot {
    ownerPid: PlayerId
    sourceCardId: string
    sourceName: string
    effectId: string
    pick: CardPick
    hostGrandwalker: GrandwalkerPick
    optional: true
}

export type EffectDefOpenedBy =
    | ({
          id: string
          kind: "openedBy" // 【フレンド】/【増食】・特定カード名・発生源絞り込みの効果でオープンされたこのカード自身の節（TWELVE_GODS.md §4.2 A。#1563・BS38-002/006）。
          // 判定は revealOpen が keyword つきのエントリ／特定カード名から呼ばれたときと、
          // キーワードの召喚の選択（moveCards summonedBy が keyword と一致するとき）・手札回収時（timing:"onHandReturn"）だけ。
          // keyword 欄は「このキーワードを持つ」のラベルではない（hasKeyword 等のラベル判定から除外する）
          levels: null // オープン中のカードにレベルは無い
      } & (
          | ({
                keyword: Keyword // どのキーワードでオープンされたときの節か
                ownKeywordOnly?: true // 「自分の【フレンド】」＝キーワードの持ち主がこのカードの持ち主と同じときだけ
                sameTeam?: true // 「同じチームの【フレンド】」＝発揮したスピリットとこのカードがチームを1つ以上共有するときだけ
            } & (
                | {
                      timing: "immediate" // オープンした直後、キーワードの選択より先に解決（「ただちに」。Sバーストは activateBurstIgnoringCondition from:"revealed" で書く）
                      action: EffectAction
                  }
                | {
                      timing: "option" // キーワードの選択と同じ場面の選択肢（手札に加える／無償召喚／無償配置。条件を満たさなくても選べる）
                      dest: "hand" | "summon" | "placeNexus"
                      exhausted?: true // dest:"summon" 限定。疲労状態で召喚する（記載が無ければ回復状態）
                  }
                | {
                      timing: "costAs" // キーワードの条件の判定でだけ、このカードのコストを cost として扱う
                      cost: number
                      alsoOriginalCost?: never
                  }
                | {
                      timing: "costAs" // 「コストNとしても扱う」：印刷コストと cost の両方で条件に一致する（P16-25。Q18002）
                      cost: number
                      alsoOriginalCost: true
                  }
            ))
          | {
                sourceName: string // 特定カード名の効果でオープンされたときの節（BS38-002・006。Q6095・Q6105）
                ownSourceOnly?: true // 「自分の[〜]の効果で」＝発生源の持ち主がこのカードの持ち主と同じときだけ
                timing: "onHandReturn" // オープン時に召喚を宣言し、【砲撃】等で手札に加えるタイミングで無償召喚する
                dest: "summon"
                exhausted?: true // 疲労状態で召喚する（記載が無ければ回復状態）
            }
          | {
                keywordLabelContains: string // 効果名に指定文字列を含むキーワード効果でオープンされたときの節（F23。BS40-005「効果名に「砲撃」を含む効果」。Q6362・Q6363）
                timing: "withLifeCrush" // その効果のライフ減少と同時に解決する（ライフ減少が無い経路では公開ゾーンの移動直前に解決）
                action: EffectAction
            }
          | {
                by: "anyDeckOpen" // お互いのどの効果でデッキからオープンされたときでも（F-SD2。SD40-004-1・SD40-X03-1。Q16887・Q16906。dest:"placeNexus"＝ネクサスをコストを支払わずに配置できる。BS43-083-1）
                timing: "immediate"
                dest: "hand" | "placeNexus"
                optional: true
                condition?: AuraCondition // F49-1（BS49-090-2）：オープンされた時点で満たす必要がある条件
            }
          | {
                by: "sourceDeckOpen" // 発生源絞り込みオープン（BS44-077/086/088/092・BS46-091/092/094/095・BS51-036・W49-1 BS49-007）
                source: DeckEffectSourceFilter
                timing: "immediate"
                dest: "hand" | "placeNexus" | "tegamoto" | "fieldMagic"
                optional: true
                pay?: never
                exhausted?: never
                uniquePerOpen?: never
                handAtMost?: number // オープンされた時点の持ち主の手札枚数の上限（Q8071）
                oncePerTurnByName?: true // カード名ごとにターンに1回（召喚の枝と同じ onceByNameUsed。PR19-2 P19-22）
                thenIfAdded?: EffectAction // 手札に加えた／配置した直後に解決する追加アクション（G46-15。BS46-091/092/094/095）
            }
          | {
                by: "sourceDeckOpen" // 発生源絞り込みオープン・コストを支払って召喚（BS49-001・BS51-044・Q8081）
                source: DeckEffectSourceFilter
                timing: "immediate"
                dest: "summon"
                optional: true
                pay: "cost" | { fixed: number } // moveCards の pay と同じ書き方・同じ支払いの処理を使う
                exhausted?: never
                uniquePerOpen?: never
                placePay?: never
                handAtMost?: never
                oncePerTurnByName?: true // カード名ごとにターンに1回（onceByNameUsed を使う）
                thenIfAdded?: never
            }
          | {
                by: "sourceDeckOpen" // F5558-18（SD58-001）：発生源絞り込みオープン・コストを支払わずに召喚。疲労状態かと「この効果は重複しない」（同じオープンで同名が複数開いても1枚だけ。CONFIRMED_RULES 71行）かは省略時の既定を作らず両方必須で書く
                source: DeckEffectSourceFilter
                timing: "immediate"
                dest: "summon"
                optional: true
                pay: "free"
                exhausted: boolean
                uniquePerOpen: boolean
                placePay?: never
                handAtMost?: never
                oncePerTurnByName?: never
                thenIfAdded?: EffectAction // 召喚した直後に解決する追加アクション（CB16-058「そうしたとき、ボイドからコア1個を自分の創界神ネクサスに置く」）
            }
          | {
                by: "sourceDeckOpen" // 発生源絞り込みオープン・強制手札回収か固定コスト配置（BSC32-009・Q28146）
                source: DeckEffectSourceFilter
                timing: "immediate"
                dest: ["hand", "placeNexus"]
                placePay: { fixed: number }
                optional: false
                pay?: never
                exhausted?: never
                uniquePerOpen?: never
                handAtMost?: never
                oncePerTurnByName?: never
                thenIfAdded?: never
            }
          | {
                by: "sourceDeckOpen" // FW1-6（BS48-065・BS47-034）：発生源絞り込みオープンでカードは動かさずアクションだけを実行する
                source: DeckEffectSourceFilter
                timing: "immediate"
                dest?: never
                action: EffectAction
                optional?: never
                pay?: never
                exhausted?: never
                uniquePerOpen?: never
                placePay?: never
                handAtMost?: never
                oncePerTurnByName?: never
                thenIfAdded?: never
            }
          | {
                ownGrandwalkerSkill: string // 自分の指定名の創界神ネクサスの【神技】でデッキからオープンされたときの節（G47-4。BS47-030/032。Q7575）
                timing: "withSkillSummon" // 【神技】の召喚対象指定と同時に宣言し同時召喚する
                pay: Exclude<EffectPay, "free">
            }
      ))
    | {
          id: string
          kind: "openedExtraToHand" // 発生源の継続効果：自分のスピリットの効果で自分のデッキからオープンされたカードから、元の効果の回収後に追加で手札に加える（F5054-8。SD52-004・SD54-002・SD54-013・BS49-042）
          levels: number[] | null
          opener: "self" | "ownSpirit" | "ownEffect" | { kind: "ownSpirit"; family: FamilyFilter } // オープンした効果の主体（self＝このスピリット自身／ownSpirit＝自分のスピリット／{ kind: "ownSpirit", family }＝指定系統を持つ自分のスピリット（F5558-4。SD56-RV002）／ownEffect＝自分の効果すべて。マジック・ネクサスも含み、発生源がスピリットであることを問わない。BS50-064）
          openerColor?: Color // オープンした効果の色（BS51-033「自分の緑の効果で」）
          pick: CardPick // 手札に加えるカードの絞り込み
          count: OpenedExtraToHandCount // 手札に加える枚数（1枚・すべて・好きなだけ・条件つき加算）
          phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" } // phase 省略＝ステップを問わないターン指定
          condition?: AuraCondition
      }
    | {
          id: string
          kind: "openerOpenedImmediate" // F5558-17（SD58-011-3。Q17309・Q17310）：このスピリット自身の keyword のオープンで、pick に合うカードがオープンされたとき、召喚/配置の選択より前にただちに1回だけ解決する（合うカードが複数枚でも1回）。判定は revealOpen が keyword つきで呼ばれ、発生源がこの個体自身のときだけ
          levels: number[]
          keyword: Keyword
          pick: CardPick
          action: EffectAction
      }
    | {
          id: string
          kind: "openedDirectCombineSummon" // 場のカードの継続効果：自分のデッキが効果でオープンされたとき、その中の神話ブレイヴ1枚を自分の創界神ネクサスへ直接合体するようにノーコスト召喚できる（WSB-6。BS49-063・BS49-072）
          levels: number[] | null
          pick: CardPick // 召喚できる神話ブレイヴの絞り込み
          hostGrandwalker: GrandwalkerPick // 直接合体先の創界神ネクサスの絞り込み
          optional: true
      }
