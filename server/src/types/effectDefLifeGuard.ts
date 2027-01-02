// 効果の定義のうち、ライフが減るときに働くもの（減らさない・置き換える・減るときに使う）
import type { BraveHostKind, CardPick, CardType, Color, EffectAction, EffectPay, FamilyFilter, Keyword, Phase, WhileCombined } from "../type"

export type EffectDefLifeGuard =
    | {
          id: string
          kind: "lifeDamageMillGuard" // 持ち主のライフが相手のアタックで減るとき、デッキ上1枚を破棄し、matchに一致すればライフが減らない
          // 「〜できる」は自動適用の簡略化
          levels: number[] | null
          match: { color?: Color; cardType: CardType }
          keepToHandIfType?: CardType // 守れたかに関わらず手札に加える
          keepToHandIfKeyword?: Keyword
          attackerFilter?: { maxLevel?: number; keywordExclude?: Keyword }
          turn?: "own" | "opponent"
      }
    | {
          id: string
          kind: "tegamotoLifeDamageGuard" // 相手の効果で自分のライフが減るとき、手元のこのカードを破棄することでその1回のライフ減少を無効にする（BS37-049・055・CP03。Q6031・Q6038・Q6093）
          zone?: "fieldMagic" // フィールドに置かれているこのカードを破棄する形（BS48-092。省略時は手元）
      }
    | {
          id: string
          kind: "trashExcludeLifeLossReduce" // トラッシュにあるこのカードは、相手の効果で自分のライフが減るとき、ゲームから除外することで、その1回の減るコアの数を -reduceBy 個する（F5253-4・BS52-013。Q8183・Q8184）
          levels: null
          reduceBy: number
      }
    | {
          id: string
          kind: "beforeOwnLifeDamagedFromHand" // 相手の効果で自分のライフが減るとき、手札にあるこのカードを破棄することでその1回のライフ減少量を maxDamage 以下に抑える（BS38-073。Q25489）
          mode?: never
          cause?: never // 召喚枝専用の軸。破棄枝は相手の効果限定で固定
          from?: never // 召喚枝専用の軸。破棄枝は手札固定
          maxDamage: number // 0＝減らない、1＝1しか減らない
          reduceBy?: never
          thenPay: "flash" | "main" | "none" | { summonSelf: Exclude<EffectPay, "free">; skipOracle?: true } | { action: EffectAction } // 破棄後、コストを支払って自身のマジック効果を発揮するか、固定コスト等で自身を召喚するか、続きのアクションをそのまま発揮するか（G47-8・BS47-040・FW1-5 BS48-036）
      }
    | {
          id: string
          kind: "beforeOwnLifeDamagedFromHand" // 相手の効果で自分のライフが減るとき、手札にあるこのカードを破棄することで、その1回の減るコアの数を -reduceBy 個する（F52A-8・BS52-RV008）
          mode?: never
          cause?: never
          from?: never
          maxDamage?: never
          reduceBy: number
          thenPay: "none"
      }
    | {
          id: string
          kind: "beforeOwnLifeDamagedFromHand" // 相手によって自分のライフが1度に minLoss 以上減るとき、このカードを pay で召喚することでその1回のライフ減少を防ぐ（BS44-048・SD46-X03。Q7227〜Q7229・Q17028）
          mode: "summon"
          cause: "opponentEffect" | "opponentAny" // opponentEffect＝相手の効果限定（アタック不可）、opponentAny＝アタック・効果のどちらでも
          from: "hand" | "handOrTegamoto" // このカードの置き場
          minLoss: number
          pay: Exclude<EffectPay, "free"> // 例: { fixed: 1 }
          ownTrashMonoColor?: Color // 自分のトラッシュが指定色1色のカードのみ（空不可・多色不可。Q7228）
      }
    | {
          id: string
          kind: "freeMagicOnLifeLoss" // 手札にあるこのマジックカードは、自分のライフが1度に minLoss 以上減るとき、コストを支払わずに使用できる（BS41-091。Q29691）
          levels: null
          minLoss: number
      }
    | {
          id: string
          kind: "lifeDamageDeckMillGuard" // 相手によって自分のライフが減るとき、自分のデッキを上から millCount 枚破棄することでそのライフ減少を無効にする（BS35-X04-2。アタック・効果の両方。Q5832）
          levels: number[] | null
          millCount: number
          cost?: never
          byAttackOnly?: true
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "lifeDamageDeckMillGuard" // 相手によって自分のライフが減るとき、このスピリットをデッキの下に戻すことでそのライフ減少を無効にする（BSC28-041-1。Q12068）
          levels: number[] | null
          cost: "selfToDeckBottom"
          whileCombined?: never
          hostKinds?: never
          oncePerGameByName?: never
          millCount?: never
          byAttackOnly?: true
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "lifeDamageDeckMillGuard" // C13B-7（CB13-059）：【合体中】相手によって自分のライフが減るとき、合体先スピリットをデッキの下に戻すことで減らさない（ゲーム中同名1回：Q21130）
          levels: null
          cost: "selfToDeckBottom"
          whileCombined: WhileCombined
          hostKinds: readonly BraveHostKind[]
          oncePerGameByName: true
          millCount?: never
          byAttackOnly?: never
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "lifeDamageDeckMillGuard" // 相手によって自分のライフが減るとき、このスピリットの煌臨元カード1枚を破棄することでそのライフ減少を無効にする（SD39-008-3。同時に何点減っても1枚：Q16866）
          levels: number[] | null
          cost: "discardSelfKourinOrigin"
          millCount?: never
          byAttackOnly?: true
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "lifeDamageDeckMillGuard" // 相手によって自分のライフが減るとき、発生源の創界神ネクサスのコア count 個をボイドに置くことで減らさない。ターンに1回（BS51-X08）
          levels: number[] | null
          cost: "grandwalkerCores"
          count: number
          oncePerTurn: true
          onceScope: "name"
          millCount?: never
          byAttackOnly?: true
          byEffectOnly?: never
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "lifeDamageDeckMillGuard" // F55C-5（BS55-TCP10裏）：相手の効果で自分のライフが減るとき、発生源の創界神ネクサスのコア count 個をボイドに置くことで減らさない（回数制限なし）
          levels: number[] | null
          cost: "grandwalkerCores"
          count: number
          byEffectOnly: true
          millCount?: never
          byAttackOnly?: never
          oncePerTurn?: never
          onceScope?: never
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "lifeLossReveal" // 相手によって自分のライフが減るとき、デッキ上1枚をオープンし、pick に合えば自分のライフは減らない。オープンしたカードは手札に加える（BS43-086-2。Q22840：重複しない）
          levels: number[]
          pick: CardPick
          noStack: true
          count?: never
          optional?: never
          dest?: never
          phaseTurn?: never
      }
    | {
          id: string
          kind: "lifeLossReveal" // F54C-8（BS54-RV004・Q8544）：自分のライフが減るとき、デッキ上 count 枚を任意でオープンし、pick があればライフは減らない。オープンしたカードは dest へ（重複可・1体ずつ解決）
          levels: number[]
          pick: CardPick
          noStack: false
          count: number
          optional: true
          dest: "excluded"
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "lifeDamageNegate" // 発生源の持ち主のライフが減らない
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "lifeDamageReplace" // 減ったライフは「ライフの減少」として後続を通す
          levels: number[] | null
          target: "self" | "ownAll" // self=発生源自身／ownAll=持ち主のスピリットすべて
          familyFilter?: FamilyFilter
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          noLifeReduction?: true // action がライフを動かさない置換（ドロー等）の印。提示は action 自身の成立条件で見て、実行したらライフは1つも減らない（BS29-005。Q5110・Q5111）。省略時＝action 自身が相手のライフを減らす形（BS17-051）
          action: EffectAction
      }
