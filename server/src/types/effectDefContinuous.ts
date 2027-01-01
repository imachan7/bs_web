// 効果の定義のうち、場にある間ずっと効く継続効果と付与（〜Grant・〜As・抑制など）
import type { ProfileAs } from "./cardInstance"
import type { AuraCondition, AuraCounter, AuraDef, CardPick, CardType, Color, ConstraintDef, EffectAction, EffectCounter, EffectPay, FamilyFilter, GlobalConstraintDef, GrandwalkerPick, GrantableKeyword, Keyword, LevelDef, Phase, ResolvedTargetFilter, SymbolMark, TargetFilter, TriggerEvent, WhileCombined } from "../type"
import type { EffectDef } from "./effectDef"
import type { EffectDefLifeGuard } from "./effectDefLifeGuard"
import type { SoulCoreZoneCond } from "./soulCoreCond"
import type { SelfSoulCoreToTrashRewriteDef } from "./effectDefSoulCoreRewrite"
import type { DateRange } from "../../../shared/rules/dateRange"
import type { Pierce } from "../../../shared/rules/pierce"

export type EffectDefContinuous =
    | {
          id: string
          kind: "aura"
          levels: number[] | null
          whileCombined?: WhileCombined
          aura: AuraDef
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurnで貸した効果）からだけ有効（2026-08-24）
          whileInTegamoto?: true // 手元にある間だけ働き、場では効かない（entryActive が inTegamoto と排他に判定。BS50-055）
          whileOwnBurstSet?: true
          uniqueByName?: true // 〔重複不可〕：同じカード名の発生源は対象1体につき1回分だけ効く
      }
    | {
          id: string
          kind: "castRestriction" // マジックカードの使用条件の制限（メインステップ不可／指定フェイズ・ターンのみ／本来のコスト支払い必須。2026-10-08・F47-35）
          levels: null
          notInMainStep?: true
          usablePhaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 「自分のアタックステップでしか使用できず」（BSC32-010・BSC32-040）
          mustPayOriginalCost?: true // 「本来のコストを支払わなければ使用できない」（無償化・ソウルコア1個支払い・効果による無償使用を不可。通常の軽減は可。BSC32-010・BSC32-040）
      }
    | {
          id: string
          kind: "constraint"
          keyword?: Keyword // 効果の見出しに付くキーワードのラベル（【連鎖】を含む継続効果＝Q774）
          levels: number[] | null
          whileCombined?: WhileCombined
          whileKourin?: true // 【煌臨中】：煌臨元カードが1枚以上ある間だけ有効（BS39-XX02。Q1041・KOURIN.md §2）
          separateEffect?: true // 『』の見出しの区切り（triggered と同じ。BS13-049イリテバンが借りる単位）
          whileSpirit?: true // ブレイヴがスピリット状態（単独）のときだけ。whileCombinedの逆
          whileOwnBurstSet?: true
          condition?: AuraCondition
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          turn?: "own" | "opponent" | "both"
          constraint: ConstraintDef
          unnegatable?: true // 「この効果は無効にされない」：効果無効化を受けてもこの制約だけ残る（P16-16-1）
      }
    | {
          id: string
          kind: "targetRedirect" // 設計は docs/design/TARGET_REDIRECT.md §2.1・BS43_PARTS.md §7.3
          keyword?: Keyword // ラベル参照用（【煌空蝉】等）
          levels: number[] | null
          turn?: "own" | "opponent"
          phase?: Phase
          sourceTypes?: CardType[] // 付け替えられる相手の効果の発生源の種類（省略＝問わない）
          includes: "self" | "own" | "bothSides" | { filter: TargetFilter }
          to: "self" | "chosenOwn" | "side"
          requireReceivable?: true // 付け替え先は、その指定の候補に入り、効果を受けられるものに限る
          optional?: true
      }
    | {
          id: string
          kind: "targetRedirect" // 設計は docs/design/TARGET_REDIRECT.md §2.1・BS43_PARTS.md §7.3
          keyword: "kagemusha" | "shinKagemusha" // 【影武者】と【真・影武者】は別枠（Q12128。無償化・条件緩和は kagemusha だけに効く）
          levels: number[] | null
          turn?: "own" | "opponent"
          phase?: Phase
          sourceTypes?: CardType[] // 付け替えられる相手の効果の発生源の種類（省略＝問わない）
          includes: "self" | "own" | "bothSides" | { filter: TargetFilter }
          to: "summoned"
          summonFrom: "hand"
          orOpponentIsSelf?: never
          requireReceivable?: true // 付け替え先は、その指定の候補に入り、効果を受けられるものに限る
          optional?: true
      }
    | {
          id: string
          kind: "targetRedirect" // 設計は docs/design/TENMA_KAGEMUSHA.md（SD57-X02・Q17274〜Q17293。【影武者】としては扱わない）
          keyword: "tenmaKagemusha"
          levels: number[] | null
          turn?: "own" | "opponent"
          phase?: Phase
          sourceTypes?: CardType[] // 付け替えられる相手の効果の発生源の種類（省略＝問わない）
          includes: "self" | "own" | "bothSides" | { filter: TargetFilter }
          to: "summoned"
          summonFrom: "hand"
          orOpponentIsSelf: true
          requireReceivable?: true // 付け替え先は、その指定の候補に入り、効果を受けられるものに限る
          optional?: true
      }
    | {
          id: string
          kind: "targetRedirect" // 設計は docs/design/TARGET_REDIRECT.md §2.1・BS43_PARTS.md §7.3
          keyword: "kouutsusemi" // 【煌空蝉】
          levels: number[] | null
          turn?: "own" | "opponent"
          phase?: Phase
          sourceTypes?: CardType[] // 付け替えられる相手の効果の発生源の種類（省略＝問わない）
          includes: "self" | "own" | "bothSides" | { filter: TargetFilter }
          to: "summoned"
          summonFrom: "kourinOrigin"
          requireReceivable?: true // 付け替え先は、その指定の候補に入り、効果を受けられるものに限る
          optional?: true
      }
    | {
          id: string
          kind: "targetRedirect" // BS47-033（F47-4。Q7576〜Q7582）：相手のコア除去効果の対象に includes の自分のスピリットが含まれるとき、手札のこのカードを pay で召喚し、そのコア除去の対象を指定し直す。キーワードは無い
          levels: null
          includes: { filter: TargetFilter }
          to: "summonedAndRedesignate"
          summonFrom: "hand"
          pay: EffectPay
          onlyOp: "coreRemove"
          optional: true
      }
    | {
          id: string
          kind: "kagemushaFreeByExhaust" // 自分の【影武者】でスピリットカードを召喚するとき、このネクサスを疲労させることでコストを支払わずに召喚できる（BS32-066）
          levels: number[]
      }
    | {
          id: string
          kind: "kagemushaIncludesRelax" // 自分の【影武者】の発揮条件（ソウルコア）を、指定条件を満たす自分のスピリットにも緩める（BS32-X04）
          levels: number[]
          filter: TargetFilter
      }
    | {
          id: string
          kind: "voidCoreRedirect" // 相手が効果でボイドからコアを増やすとき、その置き先を変更する（to:"self"＝このスピリット／このネクサス。BS24-013 Q4648〜Q4653・BS43-081 Q22828〜Q22831。to:"ownLife"＝このカードの持ち主のライフ。BS42-052 Q6746〜Q6749）
          levels: number[] | null
          to: "self" | "ownLife"
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          // お互い、効果でボイドからコアを増やすとき、ボイドではなく効果の持ち主のライフから置く。この減少ではお互いバーストを発動できない（BS32-011。Q5374〜Q5379・Q28729・Q28730）。
          // 「相手のライフ減少後」が条件のバーストはカードプールに0件のため、バースト抑止は既存の lifeLossByNoOwnBurst を使う
          kind: "voidCoreFromLife"
          levels: number[] | null
          phase?: Phase
          burstRestriction: "cantActivate"
          oracleExcludeFamily?: never
      }
    | {
          id: string
          // F5253-19（BS52-RV002）：お互い、ボイドからコアを増やすか、指定系統を持たない創界神ネクサスに《神託》でコアを置くとき、ボイドではなく効果の持ち主のライフから置く。バーストは発動できるが効果を発揮できない（Q8248〜Q8250・Q28732・Q28733）
          kind: "voidCoreFromLife"
          levels: number[] | null
          phase?: Phase
          burstRestriction: "cantResolveEffect"
          oracleExcludeFamily: string
      }
    | {
          id: string
          // F52A-6（BS52-031-2 Q8209〜Q8213・BS53-TX03 Q23127〜Q23132）：自分の効果でボイドからコアが増えるとき、
          // コアを増やすかわりにデッキから drawCount 枚ドローする（optional:false＝強制）／できる（optional:true＝任意）。
          // 創界神ネクサスへの配置・カウント増加は対象外。重複せず1回のみ
          kind: "voidCoreGainToDraw"
          levels: number[] | null
          optional: boolean // 必須：false＝必ずドロー（BS52-031）、true＝ドローできる（BS53-TX03）
          drawCount: number
          sourceFilter?: { color?: Color; family?: FamilyFilter }
          excludeSelf?: true
      }
    | {
          id: string
          kind: "countAsMultiple" // 持ち主の効果が「スピリットの数を数える」とき（ネクサスでは数を数える効果すべてで）、この個体をcount体／つ分として数える
          levels: number[] | null
          count: number
          sourceTypes?: CardType[] // 数える側の効果の発生源種別。省略時は種別を問わない
          whileOwnNameAttacking?: string // 自分のこのカード名の個体がアタックしている間だけ有効（Q22712）
      }
    | {
          id: string
          kind: "burstActivationNegate" // 相手のバーストが発動したとき、destroyFamily の系統を持つ自分のスピリット1体を破壊して発動を無効にし破棄する（任意）。効果を受けないバーストには効かない（Q7012）
          levels: number[] | null
          phase?: Phase
          destroyFamily: string
          excludeOwnTegamotoFaceDown?: never
          pay?: never
      }
    | {
          id: string
          kind: "burstActivationNegate" // F49-9（BS49-019-2）：相手のバーストが発動するとき、自分の手元にある裏向きのカードN枚をゲームから除外することで、そのバーストを破棄し発揮させない（Q7778〜Q7781）。トラッシュ発動・耐性持ち・破棄不可には支払いも不可
          levels: number[] | null
          phase?: Phase
          excludeOwnTegamotoFaceDown: number
          destroyFamily?: never
          pay?: never
      }
    | {
          id: string
          kind: "burstActivationNegate" // FW1-24（SD51-X03）：手札にあるこのカードは、相手がバーストの発動を宣言するとき、固定コストを支払ってただちに召喚できる。そうしたとき、その宣言されたバースト1つを破棄し（破棄できないバーストでも召喚と then は解決する。Q17115）、then をこのスピリットを発生源として解決する。宣言されたバースト以外は破棄できない（Q17118）。levels は常に null（手札のカードに Lv は無い）
          levels: null
          phase?: Phase
          pay: { fixed: number }
          then: EffectAction
          destroyFamily?: never
          excludeOwnTegamotoFaceDown?: never
      }
    | {
          // F52B-13（BS52-TX03(A)-3・Q23105〜Q23107）：相手のスピリットが『召喚/煌臨/転醒時』の効果を発揮するとき、
          // 対象確認後・解決前に自分のスピリット1体を疲労させることで、ただちにその効果を無効にする
          id: string
          kind: "spiritTriggerNegate"
          levels: number[] | null
          triggers: ("onSummon" | "onKourin" | "onFlip")[]
          exhaustCost: { filter: ResolvedTargetFilter; count: 1 }
      }
    | {
          id: string
          kind: "soulDriveAltPay" // 【ソウルドライブ】の[ソウルコア]除外を代替支払いする（FP18-4・LM18-10・Q24483〜Q24485）
          levels: number[] | null
          phase?: Phase
          turn?: "own" | "opponent"
          attackerFilter: ResolvedTargetFilter // アタック中の発生源の絞り込み（LM18-10: kinds:["ultimate"], family:"邪神"）
          cost: "allSelfCoresToVoid" // このネクサスのコアすべてをボイドに置く
      }
    | SelfSoulCoreToTrashRewriteDef
    | {
          id: string
          kind: "familySuppression"
          levels: number[] | null
          target: "anyAll" | "opponentAll" // anyAll=両陣営のスピリットすべて／opponentAll=相手のスピリットすべて
          maxCores?: number
          turn?: "own" | "opponent"
          lentOnly?: boolean
      }
    | {
          id: string
          kind: "handKeywordGrant" // 手札には書き込まず判定時に発生源を見る（tempHandKeywordGrantsと違う点）
          levels: number[] | null
          keyword: Keyword
          familyFilter?: string
          vanillaFilter?: true
          cardType?: CardType // 省略時はスピリット
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: { selfHasSoulCore: true }
      }
    | {
          id: string
          kind: "destroyOpponentAtBattleEnd" // 発生源の持ち主のスピリットとバトルした相手のスピリットを、バトル終了時に破壊する
          // 判定はバトル解決時（BP比較の前）。予約した後に発生源が離れても破壊する（BS23-042。Q4551〜Q4553）
          levels: number[] | null
          opponentRole: "blocker" | "attacker" | "either" // 相手の立場。"blocker"＝自分がアタッカーで相手がブロッカー／"either"＝どちらでも（BS01-111 Lv2）
          ownCost?: number // 発生源の持ち主の側のスピリットのコスト（省略時は問わない）
          opponentLevel?: number // 相手のスピリットのレベル
          opponentFilter?: ResolvedTargetFilter // 相手のスピリットの絞り込み
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "battleBpAsLevel" // 持ち主のfromLevelのスピリットは、バトルのBP比較のときだけuseLevelのBPを使う
          levels: number[] | null
          fromLevel?: number // 省略時はどのLvにも効く
          useLevel: number | "max" // "max"＝対象カードが持つ最高Lv
          maxCost?: number
          side?: "both" // 指定時は持ち主だけでなく両陣営のスピリットが対象
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          keywordFilter?: Keyword
          lentOnly?: boolean
      }
    | {
          id: string
          kind: "destroyAsMaxLevelGrant" // 対象は相手効果でコア0になったとき消滅でなく最高Lv破壊（onDestroy誘発あり）扱い
          // 「相手の効果で」は、currentEffectSourceが持ち主と異なるpidのspirit/brave/magicを指しているかで見る
          levels: number[] | null
          target: "self" | "ownAll" // self=発生源自身／ownAll=持ち主のスピリットすべて
          whileCombined?: WhileCombined // target:"self"時は発生源自身が対象
      }
    | {
          id: string
          kind: "noDeckMillSuppression" // 相手の（発生源の持ち主から見て）コストmaxCost以下のスピリット/ネクサスがフィールドで持つ「デッキは破棄されない」効果を無効にする（BS24-X08）
          levels: number[] | null
          maxCost: number
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "constraintSuppression" // 持ち主の対象スピリットが持つ指定タイプの制約を発揮させない
          levels: number[] | null
          target: "ownAll"
          constraintType: ConstraintDef["type"]
          nameContains?: string
          phase?: Phase
          turn?: "own" | "opponent"
      }
    | {
          id: string
          kind: "targetNegateByHandDiscard" // 持ち主の対象スピリットが、相手の bySourceType(s) の効果の対象になるたび、手札をdiscardCount枚破棄してその効果を受けない
          // 払うかは対象1体ごとに守る側へ確認する（askPayToNegateIfNeeded）。probing（候補列挙）では払わない＝対象にはなる。非対話（テスト・自動解決）だけ払える限り自動で払う（破棄は手札末尾から）
          levels: number[] | null
          familyFilter?: FamilyFilter // 省略可。filter と併用すると両方に合うものだけ
          filter?: ResolvedTargetFilter // 受け手（持ち主のスピリット）の絞り込み
          bySourceType?: "spirit" // bySourceTypes の旧書式（BS08-055）。どちらか1つを書く。両方省くと相手の全種別の効果
          bySourceTypes?: CardType[]
          discardCount: number
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileCombined?: WhileCombined
          whileKourin?: true // 【煌臨中】：煌臨元カードが1枚以上ある間だけ有効（CB10-X04・F1012-27。判定は共通の entryActive）
          oncePerTurn?: true // ターンに1回（個体ごと）。払って防いだときだけ消費する
          target?: "self" // 発生源自身が対象になるときだけ
      }
    | ({
          id: string
          kind: "targetNegateByExhaust" // 発生源自身が相手の効果の対象になるとき、疲労のコストを払ってその効果を受けない
          // 払うかは対象1体ごとに守る側へ確認する（askTargetNegateIfNeeded）。probing（候補列挙）では払わない＝対象にはなる。非対話（テスト・自動解決）だけ払える限り自動で払う
          levels: number[] | null
          target: "self" // 省略不可（発生源自身が対象になるときだけ）
      } & (
          // 回復状態の発生源自身を疲労させる（BS39-RV019）。発生源の種別は問わない
          | {
                pay: { kind: "self" }
                bySourceTypes?: never
            }
          // カード名 excludeName 以外の相手のスピリット1体を疲労させる（BSC32-003。Q12229）。
          // 対象になる効果の発生源種別（スピリット/マジック）の絞りは必須。疲労させた相手は
          // opponentSpiritExhaustBecomesHeavy があれば重疲労する
          | {
                pay: { kind: "opponentSpirit"; excludeName: string }
                bySourceTypes: CardType[]
            }
      ))
    | {
          id: string
          kind: "targetNegateByBraveSwap" // 【合体中】発生源自身が相手の効果の対象になるとき、固定コストを払ってこのスピリットのブレイヴ1つと手元の合体できるブレイヴカード1枚を入れ替えることで、その効果を受けない（F1012-30・CB12-023・Q14074〜Q14083）
          levels: number[] | null
          target: "self" // 省略不可（発生源自身のみ）
          whileCombined: true // 【合体中】のみ有効（entryActive が判定）
          pay: number // 支払う固定コスト（省略不可）
      }
    | {
          id: string
          kind: "targetNegateByKourin" // 手札にあるこのカードは、自分のスピリットが相手の効果の対象になるとき、[ソウルコア]をトラッシュに置いたものとして、そのスピリットに《煌臨》できる。そうしたとき、このスピリットはその効果を受けない（F0911-18・CB09-064・Q13773〜Q13781）
          soul: "treatAsPlaced"
      }
    | {
          id: string
          kind: "targetNegateByTegamotoToHand" // 発生源自身が相手の効果を受けるとき、自分の手元の指定系統カードを手札に戻すことでその効果を受けない（F47-10。BS47-045。Q7598-Q7603）
          // targeted だけでなく area（全体BP-など）も対象にする。probing では払わず、適用直前に守る側へ確認する（非対話は自動払い）
          levels: number[] | null
          target: "self" // 省略不可（発生源自身のみ）
          familyFilter?: FamilyFilter // 手元から戻せるカードの系統条件
          count: number // 戻す枚数（省略不可）
      }
    | {
          id: string
          kind: "exhaustPreventByPay" // 持ち主の filter 合致スピリットが相手の bySourceTypes の効果で疲労するとき、疲労する1体ごとに cost を払って疲労を防げる（BS18-014）
          // exhaustSpirit（疲労の唯一の入口）で判定する。対話では確認を出して、疲労をその答えまで保留する（同じ効果の後続は先に進む）
          levels: number[] | null
          filter: TargetFilter
          bySourceTypes: CardType[]
          cost: EffectAction // 払えるかは pay と同じ canPayResolve で判定。払えなければ確認も出さず疲労する
      }
    | {
          id: string
          kind: "coreFloorByPay" // 発生源自身のコアが相手の効果で取り除かれ、その除去でLv1コストを下回るとき、cost を払ってコアの数をLv1コストで止められる（BS24-022）
          // removeCores 系（取り除く効果の唯一の入口）で判定する。1回の除去につき1回だけ払う
          levels: number[] | null
          cost: EffectAction // 払えるかは pay と同じ canPayResolve で判定。払わなければ床は無い
      }
    | {
          id: string
          kind: "vanishSaveByPay" // filter 合致の自分のスピリットが相手のアルティメット以外の効果で消滅するとき、リザーブのコアを好きなだけ置くことで回復状態でフィールドに残る（BS24-038）
          // 判定は coreRemoval.ts の取り除く瞬間（消滅が決まる直前）。対話では removeCores アクションが
          // 取り除く前に「置くコアの数（0＝消滅）」を持ち主に聞き、答えは action.vanishPayAnswers で運ぶ
          levels: number[] | null
          filter: TargetFilter
          payLifeOne?: true // リザーブでなく、自分のライフのコア1個を置く。相手のアルティメットの効果による消滅にも使える（BS26-070）
      }
    | {
          id: string
          kind: "deckMillNegate" // 持ち主のデッキが破棄されるとき、コストを払って無効にできる
          // 任意コストなので確認を出す。破棄処理の途中では中断できないため、millDeckは見送ってpendingDeckMillNegatesへ積みhandleActionの末尾で確認する。非対話（smoke）では自動で支払う
          levels: number[] | null
          by: "opponentSpiritEffect" | "opponentEffect" // opponentSpiritEffect=相手のスピリットの効果で／opponentEffect=相手によって
          turn?: "opponent" // 相手のフラッシュ効果で自分のターン中に破棄されたときは無効にできない
          exceptFunsai?: true
          cost: { ownLifeToReserve: number } | { exhaustSelf: true } // ownLifeToReserve=ライフのコアをこの数だけリザーブへ（足りなければ確認自体を出さない）
          thenReturnCauseToDeckBottom?: true // 破壊済みならno-op
      }
    | {
          // Q22605：相手のデッキ破棄効果で指定種別の札が破棄された時点で残りの破棄を止め、このターンの間デッキを破棄されない状態にする
          id: string
          kind: "deckMillStopOnType"
          levels: number[] | null
          cardType: CardType
      }
    | {
          id: string
          kind: "globalConstraint"
          levels: number[] | null
          whileInTegamoto?: true // 手元にある間だけ働く（effectSources が player.tegamoto から合成し、entryActive が場と手元を排他に判定）
          whileCombined?: WhileCombined
          whileKourin?: true // 【煌臨中】：煌臨元カードが1枚以上ある間だけ有効（Q1041・KOURIN.md §2）
          whileOwnBurstSet?: true
          whileSelfAttacking?: true // アタック中窓。hasGlobalConstraintが見る
          constraint: GlobalConstraintDef // 持ち主を問わず効く。ただしownNexusIndestructibleは持ち主自身のみ
          condition?: AuraCondition
          keyword?: Keyword // 【連鎖】の継続効果（Q774）。condition を無視させる効果が rensa だけを見る
          phase?: Phase
          turn?: "own" | "opponent" | "both" // opponentCantAttackByCostのopponentは「相手のアタックステップ」
          unnegatable?: true // 「この効果は無効にされない」：効果無効化を受けてもこの制約だけ残る（CB12-028 Q23822）
      }
    | {
          id: string
          kind: "mustBlockGrant" // 持ち主のスピリットのアタックに対し、相手は可能なら必ずブロックする
          levels: number[] | null
          condition?: { selfHasSoulCore: true } // 発生源自身に[ソウルコア]が置かれている間だけ有効（F1。読みは entryActive の1か所。SD29-004-1）
          selfOnly?: true // 発生源自身のアタックにだけ付く（F2。SD29-004-1）
          colorFilter?: Color[] // アタッカーがこの色のいずれかを持つときだけ付く（F2。判定は instColors＝合体ブレイヴの色も含む。SD29-011-2）
          familyFilter?: FamilyFilter
          blockerMaxBp?: number
          firstAttackOnly?: boolean
          includeUltimate?: true // ブロック義務がアルティメットにも掛かる（【真・激突】。B4 の【激突】と違い除かない。BS25-052）
          shinGekitotsu?: true // 真・激突の付与（BS31-004-1 の指定が付く。timedContent の同名の印と同じ意味）
          kinds?: ("spirit" | "ultimate")[]
          combinedBraveColors?: Color[] // 合体ブレイヴのいずれかがこの色を持つアタッカーにだけ付与（BS29-003。`triggered`・`fieldEvent` と同軸）
          phase?: Phase
          turn?: "own" | "opponent"
      }
    | {
          id: string
          kind: "blockerDesignateGrant" // 自分のスピリットが真・激突／連刃を発揮するとき、相手がブロックするスピリット/アルティメットを指定できる（疲労状態も可。BS31-004-1）。指定の選択待ちはブロック宣言に入る直前に GameEngine が立てる
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "summonedExhaustGrant" // 相手のスピリットが召喚されたとき疲労する
          levels: number[] | null
          condition?: { selfRested?: true; ownBurstSet?: true }
          filter?: ResolvedTargetFilter // 召喚されたスピリットがこれに合うときだけ（コストは印刷された値＝軽減前）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "burstMagicFreeEffect" // 解決後にコストを支払わずメイン/フラッシュのどちらか1つを発揮できる（任意）
          levels: number[] | null
      }
    | {
          id: string
          // 発揮であって【バースト】の発動でもマジックの使用でもない（ユーザー確認 2026-10-17）。操作は GameAction "useHandBurstEffect"
          kind: "handBurstEffectGrant"
          levels: number[] | null
          attackerKeyword: Keyword[]
      }
    | {
          id: string
          kind: "shoraiTrashSource" // 自分のスピリットの【招雷】の召喚元に、自分のトラッシュを加える（手札かトラッシュかは召喚のとき選ぶ）。同名で1回（Q4975）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          oncePerTurn: true
          onceScope: "name"
      }
    | {
          id: string
          kind: "handAsSpiritCard" // 手札にあるこのアルティメットカードを、スピリットカードとして扱う。shoraiOnly＝【招雷】の召喚元としてだけ。levels は常に null（手札のカードに Lv は無い）。読み手は revealAction.ts の isSpiritCardInHand（shoraiHandCandidates・moveCards の手札 pick・summonFromHandFreeCandidateMatches）
          levels: null
          shoraiOnly?: true
      }
    | {
          id: string
          kind: "revealedAs" // F46-4（BS46-087・090・RV009〜RV012）・FCB08-21（CB08-076）：自分の（指定色の／省略時は任意色の）効果でデッキからオープンされたとき（alsoInTrash:true ならトラッシュにある間も）、指定種別・指定系統のカードとしても扱う（召喚・配置可否は本来の種別で判定：Q22903・Q25602・Q25604・Q26287）
          byOwnColor?: Color
          alsoInTrash?: true
          cardType: CardType
          addFamily: string
      }
    | {
          id: string
          kind: "handTriggerCounterGrant" // 自分の手札の【トリガーカウンター】を持たないマジックに、guardIfHitCard だけの【トリガーカウンター】を与える。判定時に発生源を見る（書き込まない）。元の効果は付かない
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          guardIfHitCard: CardPick
      }
    | {
          id: string
          kind: "bpBuffSuppression" // BPを-する効果は対象外
          levels: number[] | null
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurnで貸したもの）からのみ有効。ブレイヴの召喚時に貸す P13-09 用
          phase?: Phase
          turn?: "own" | "opponent"
      }
    | {
          id: string
          kind: "triggerSuppression" // 指定トリガーを発揮させない。既定は発生源の持ち主の相手だけ（古代闘技場Lv2）
          levels: number[] | null
          trigger: TriggerEvent
          phase?: Phase
          turn?: "own" | "opponent" // 発生源の持ち主とターンプレイヤーの関係（affectedSide とは別物）
          affectedSide?: "opponent" | "both" // 止める範囲。省略時は "opponent"（相手だけ）。"both" は両陣営（BS30-015-2）
          kinds?: ("spirit" | "brave" | "ultimate" | "nexus")[] // 止める対象のカテゴリ（『このスピリットの召喚時』は ["spirit"]）。省略時は種別不問（従来どおり）
          keyword?: Keyword // 【連鎖】の印（condition の条件無視が効く）
          condition?: { ownColorSymbolsAtLeast: { color: SymbolMark; count: number } } | { soulCoreIn: SoulCoreZoneCond } | { grandwalkers: GrandwalkerPick } // 【連鎖】の条件は isTriggerSuppressed の中で ownColorSymbolsMet で見る（entryActive は広げない。#935 論点2）。soulCoreIn は entryActive が判定（#1553）。grandwalkers は AuraCondition と同じ型（C-3・BSC32-009）
      }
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
          kind: "allowChangeSwapAsNexus" // FCB08-19（CB08-072-2）：このネクサスを changeCardPick に合う【チェンジ】の入れ替え対象にできる（Q23793）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          changeCardPick: CardPick
          minCores: number
      }
    | {
          id: string
          kind: "tegamotoUseGrant" // FCB08-20（CB08-074-1）：手元の pick に合うカードに【チェンジ】／《煌臨》の使用を許可する
          levels: number[] | null
          pick: CardPick
          allow: ("change" | "kourin")[]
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
          kind: "extraCoreStep" // 自分のコアステップを2回続けて行う（N4。BS40-042-2。Q6402）
          levels: number[] | null
          oncePerTurnByName: true // 「この効果はターンに1回しか使えない」（カード名単位）
      }
    | {
          id: string
          kind: "braveLeaveReplace" // pick に合う自分の合体中のブレイヴが、相手によって合体元ごと／ブレイヴだけでフィールドを離れるとき、行き先のかわりに手元に置ける（Q23746・Q23747。CB04-070）
          levels: number[] | null
          pick: CardPick
          to: "tegamoto"
      }
    | {
          id: string
          kind: "coreStepReplace" // 自分のコアステップでコアを増やすかわりに別の効果を発揮する（N4。BS40-042-3）
          levels: number[] | null
          optional: boolean // 「〜できる」なら true、強制なら false
          action: EffectAction
      }
    | {
          id: string
          kind: "ownHandDiscardMod" // 持ち主の手札を破棄する枚数の増減（BS28-071-2）。発生源の色・種別で絞る
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          color: Color
          sourceTypes: CardType[]
          amount: number
      }
    | {
          id: string
          kind: "keywordGrant" // 持ち主のfamilyFilter一致スピリットすべてに付与
          levels: number[] | null
          whileCombined?: WhileCombined
          whileKourin?: true // 【煌臨中】：煌臨元カードが1枚以上ある間だけ有効（entryActive が判定。BS42-042-3）
          onlyWhileSpiritState?: true // whileCombinedの逆。combinedBravesは合体中もeffectSourcesに含まれ続けるため、付けない継続付与は既定では合体後も効き続ける
          keyword: GrantableKeyword // 参照専用キーワードは付与しても発揮しないので型で書けなくする（#1274。分類は KEYWORD_GRANT_FORMS）
          kyoka?: "bpDestroy" | "coreRemove" | "exhaust" | "refresh" | "bpMinus" | "deckMill" // keyword:"kyoka" のとき、与える【強化】の種類（kyokaBonus が付与分を数える）
          exceptUltimate?: true // keyword:"kyoka" の付与がアルティメットの効果には乗らない（keyword エントリの同名欄と同じ）
          target: "ownAll"
          filter?: ResolvedTargetFilter // 付与先の絞り込み（keywordFilter の統一軸。ラベル専用キーワードの参照＝【連鎖】持ちなどはここに書く。Q774：Lvで判定される）
          combinedFilter?: true
          uncombinedFilter?: true // combinedFilter の逆（付与先が合体していないスピリットのみ）
          familyFilter?: FamilyFilter
          colorFilter?: Color
          lentOnly?: boolean
          keywordFilter?: Keyword
          keywordFilterAny?: Keyword[]
          colors?: Color[]
          sourceMaxCost?: number
          costFilter?: { max?: number; min?: number }
          phase?: Phase
          turn?: "own" | "opponent"
          condition?: { selfHasSoulCore: true } | { soulCoreIn: SoulCoreZoneCond } // どちらも entryActive が判定（#1553）
          vanillaFilter?: true
          braveInSpiritState?: true
          minBp?: number
          count?: number
      }
    | {
          id: string
          kind: "braveImmuneGrant" // 【装甲】【重装甲】とは別枠の第3の耐性軸
          levels: number[] | null
          target: "self" | "ownAll" // self=発生源自身／ownAll=持ち主のスピリットすべて
          scope: "all" | "matchArmorColors" | "matchArmorFamilyColors" // matchArmorColors=対象が持つ【装甲】の色と一致する色の相手ブレイヴだけ防ぐ。matchArmorFamilyColors=効果名に「装甲」と入っている効果（【装甲】【重装甲】【超装甲】）で指定された色（BS39-RV033）
          filter?: ResolvedTargetFilter // 付与先（持ち主のスピリット）の絞り込み。発生源自身も同じ filter を通る
          phase?: Phase
          turn?: "own" | "opponent"
          condition?: { soulCoreIn: SoulCoreZoneCond } // entryActive が判定（#1553）
      }
    | {
          id: string
          kind: "armorEffectiveGrant" // 【合体時】等で、発生源が持つ実効【装甲】（付与分込み）を自分のスピリットすべてに与える
          // keywordGrantのkeyword:"armor"と違い、発生源自身の実効【装甲】色を都度算出して配る
          levels: number[] | null
          target?: "self" | "ownAll" // 省略時 "ownAll"（自分のスピリットすべて）。"self"＝エントリ持ち自身だけ（BS28-031）
          armorKind?: "armor" | "superArmor" // 省略時 "armor"。 "superArmor"＝写すのは【超装甲】だけ（【装甲】とは別の効果。Q843）
          sourceFilter?: ResolvedTargetFilter // 写し元の絞り込み（エントリ持ちでなく、写し元のスピリットに掛ける。armorKind:"superArmor" のときだけ読む）
          whileCombined?: WhileCombined
      }
    | {
          id: string
          kind: "effectEntryGrant"
          // effectGrantは誘発しか配れないため、常在エントリを配る兄弟。疲労コストは配られた側自身を疲労させる
          levels: number[] | null
          target: "ownAll"
          keywordFilterAny?: Keyword[]
          familyFilter?: FamilyFilter
          granted: Extract<EffectDef, { kind: "magicNegate" }>
      }
    | {
          id: string
          kind: "familyGrant" // 持ち主の対象スピリットに付与
          levels: number[] | null
          whileCombined?: WhileCombined
          whileKourin?: true
          target: "ownAll" | "self"
          alsoOutsideField?: true // target:"self" 専用：手札・トラッシュ・デッキ等、場の外のカード状態でも系統を得る（BS38-RV011 イグア・バギー）
          oracleAsSpirit?: true // FW1-7（BS48-069）：この系統を持つスピリットを対象とする《神託》の判定でだけ、このカード／個体をスピリットとしても扱う（配置時のデッキ3枚・召喚時の両方。Q19561）。《神託》以外の「スピリット」の判定は変えない。読み手は grandwalker/oracle.ts の oraclePickFor
          family?: string
          familyFromChoice?: true // 発生源インスタンスのlentChoiceFamily（貸与時に選んだ系統）
          familiesFromOwnField?: true // 持ち主のフィールドのスピリットが（カード静的に）持つ系統すべてを動的に付与
          familyFilter?: FamilyFilter
          filter?: ResolvedTargetFilter // 付与先の絞り込み（keywordGrant の filter と同じ判定。付与した系統をこの軸で参照すると自己再帰するので、family 軸には書かない）
          lentOnly?: boolean
          colorFilter?: Color
          costFilter?: number
          phase?: Phase
          turn?: "own" | "opponent"
          condition?: { ownColorTotalAtLeast: { color: Color; count: number } } | { ownSpiritMatches: ResolvedTargetFilter } | { selfHasSoulCore: true } | { soulCoreIn: SoulCoreZoneCond } // ownColorTotalAtLeast はスピリット+ネクサスの合計で数える。ownSpiritMatches は自分の場に絞りに合う個体が1体以上いる間（F21）。selfHasSoulCore は発生源自身に[ソウルコア]が置かれている間（entryActive が読む）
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
    | ({
          // §4.2 C：そのキーワード（【増食】等）の revealOpen の枚数を変える。
          // 「+N枚する」（mode: "add"、delta を足す）と「N枚にする」（mode: "set"、
          // count へ置き換える。体数分積み上がらない）は判別共用体で書き分ける（#1749）。
          // keyword は対象のキーワードであって保持ラベルではない（hasKeyword 等から除外）。
          // どのキーワードの解決中かは revealOpen.keyword で運ぶ。読み手は keywordReveal.ts
          id: string
          kind: "keywordRevealCount"
          levels: number[] | null
          keyword: Keyword
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: { selfHasSoulCore: true } | { soulCoreIn: SoulCoreZoneCond } // entryActive の横断読み
      } & (
          | {
                mode: "add"
                delta: number
            }
          | {
                mode: "set"
                count: number
            }
      ))
    | {
          // §4.2 E：そのキーワードの「残りを破棄する」（moveCards from:"revealed" count:"all"
          // dest:"trash" keyword 付き）を、pick に合うカードだけ dest へ置き換える。
          // optional は印刷の「できる」で、解決時に使う人に確認する。sourceOnly＝「このスピリットの」。
          // sourceTeam＝そのチームを持つ自分のスピリットのキーワードだけ（BSC28-022）。
          // thenRepeat＝置き換えが起きたとき、そのキーワードをもう1度だけ発揮する（BSC28-022。
          // keywordRepeat と両方あってももう1度は1回だけ。判定は keywordRepeatAfter）
          id: string
          kind: "keywordRevealRest"
          levels: number[] | null
          keyword: Keyword
          sourceOnly?: true
          sourceTeam?: string
          pick?: CardPick
          dest: "hand" | "deckTop"
          optional?: true
          thenRepeat?: true
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          // §4.2 H：そのキーワードの召喚（moveCards dest:"summon" exhausted summonedBy:keyword）の
          // exhausted を打ち消し、回復状態で召喚する。sourceOnly＝「このスピリットの」
          id: string
          kind: "keywordSummonRefreshed"
          levels: number[] | null
          keyword: Keyword
          scope?: never
          cardTypes?: never
          sourceOnly?: true
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          // F13（BSC28-X05-2）：自分の効果で指定種別のカードを召喚するとき、回復状態で召喚する。
          // keyword の省略で黙って対象が広がるのを防ぐため、scope:"allOwnEffects" と cardTypes を必須の別枝に分ける
          id: string
          kind: "keywordSummonRefreshed"
          levels: number[] | null
          scope: "allOwnEffects"
          cardTypes: CardType[]
          keyword?: never
          sourceOnly?: never
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "keywordRevealCostAs" // 【フレンド】/【増食】でオープンされた pick に合うカードは、キーワードの条件（cost・costIn）の判定でだけ cost として扱う（TWELVE_GODS.md §4.2 B。#1563）。
          // keyword 欄は「このキーワードを持つ」のラベルではない（hasKeyword 等のラベル判定から除外する）。
          // openedBy timing:"costAs" と同じ判定関数（keywordRevealCost）を通す
          levels: number[] | null
          keyword: Keyword // どのキーワードでオープンされたカードに効くか
          sourceOnly?: true // 「このスピリットの【フレンド】」＝発生源自身が発揮したキーワードのときだけ
          pick: CardPick // 対象カードの絞り込み（名前・系統など。コスト軸は判定側が読むので書かない）
          cost: number // 扱うコスト
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "keywordRevealCostMod" // 自分の【フレンド】等でオープンされた pick に合うカードのコストを、召喚判定の前に任意で自身の[ソウルコア]をトラッシュへ置くことで deltas のいずれか1つ変更する（BSC28-051-3。Q23629・Q23630）
          // keyword 欄は「このキーワードを持つ」のラベルではない（hasKeyword 等のラベル判定から除外する）
          levels: number[] | null
          keyword: Keyword // どのキーワードでオープンされたカードに効くか
          pick: CardPick // 対象カードの絞り込み（cardType:"spirit" 等）
          deltas: number[] // 選べるコスト増減値（例: [1, -1]）
          cost: "selfSoulCoreToTrash" // 支払いコスト（自身の[ソウルコア]を自分のトラッシュへ置く）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "friendCostOverride" // 発生源自身の【フレンド】のコスト条件（moveCards pick.costIn）を、有効な間だけ costIn に差し替える（F31-4・BSC31-019-2。元のフレンドのエントリは1つのまま。判定は logic/keywords/openedBy.ts の friendCostOverridePick 1か所）
          levels: number[] | null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          costIn: number[]
      }
    | {
          id: string
          kind: "aikatsuOnstagePickChange" // 自分の【アイカツオンステージ】で手元に置くカードの条件を、元の pick と並べて選べる形で pick へ変更できる（B35-13・BSC35-XA01 Q12438。発揮するスピリットと同じカード名を含むカードは変更先に含めない。判定と書き換えは logic/keywords/aikatsuOnstage.ts 1か所）
          levels: number[] | null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          pick: { cardType: "spirit"; familyAll: string[] } // 変更先は系統をすべて持つスピリットカードだけ（ほかの軸は書けない）
      }
    | {
          id: string
          kind: "allTeams" // cardHasTeamが全チームに当たる。カード単体で見る場所だけ
          levels: null
      }
    | {
          // 個体に指定チーム名を与える継続効果（colorAs のチーム版。BS28-038）。levels が有効な間、
          // 対象の teamsAsContinuous へ積み、ownTeamAtLeast・ownAllHaveTeam・ownTeam・matchesTarget の team 絞りが読む
          id: string
          kind: "grantTeams"
          levels: number[] | null
          whileCombined?: WhileCombined // 【合体時】限定。合体中のブレイヴが発生源になり、target:"self" はホストを指す（symbolAddGrant と同じ。BSC16-031-2）
          target: "self" // 038-2 は発生源自身だけ
          teams: string[]
      }
    | ({
          id: string
          kind: "immunityGrant" // target:"self"は発生源自身だけが受けない。whileCombined のブレイヴでは合体先ホストに寄せる（BS30-055-3）
          keyword?: Keyword // 効果の見出しに付くキーワードのラベル（ソロパート。spiritHasLabeledKeyword が判定）
          levels: number[] | null
          whileCombined?: WhileCombined // 【合体時】限定。合体中のブレイヴが発生源になり、target:"self" はホストを指す
          whileKourin?: true
          target: "ownAll" | "self"
          familyFilter?: FamilyFilter
          includeSelf?: boolean // familyFilterに関わらず発生源自身も対象に含む
          colorFilter?: Color | Color[] // 配列＝OR（多色が二重に数えられないよう1エントリで書く）
          keywordFilter?: Keyword
          combinedFilter?: true
          filter?: TargetFilter // 対象の共通の絞り込み。新しい条件は、下の専用の欄を増やさずここに書く（BS40-009-3 の【煌臨中】）
          vanillaFilter?: true
          nameIncludes?: string[] // 配列＝OR・部分一致（constraintGrant.nameIncludes と同じ）
          kinds?: ("spirit" | "ultimate")[] // target:"ownAll" で届く種別。省略はスピリットだけ（「スピリット」と書いた効果はアルティメットに当たらない）
          toDeck?: true // against:"bounce"限定。デッキの上/下に戻す効果も防ぐ（省略時は手札に戻す効果だけ防ぐ）
          sourceTypes?: CardType[] // bounce・destroy：防ぐ相手の効果の種類（省略＝すべて）。ブレイヴ自身の効果は "brave"、【合体時】は "spirit"
          condition?: { ownCostCountAtLeast: { cost: number; count: number } } | { selfRested: boolean } | { ownHasKeyword: Keyword } | { selfHasSoulCore: true } | { soulCoreIn: SoulCoreZoneCond } | { ownHandAtMost: number } | { ownSpiritMatches: ResolvedTargetFilter } | { grandwalkers: GrandwalkerPick } | { count: AuraCounter; atLeast: number } | { ownNexusAtLeast: number } // selfRested＝発生源自身が疲労状態(true)／回復状態(false)の間だけ防ぐ（BS25-038-1「回復状態のこのスピリットは〜破壊されない」）。ownHasKeyword＝指定キーワードを持つ自分のスピリットがいる間だけ防ぐ（BS28-010）。selfHasSoulCore＝発生源自身に[ソウルコア]が置かれている間だけ防ぐ（ソロパート BSC23-001-2。判定は aura／triggered の同名軸と同じ selfHasSoulCore）。ownHandAtMost＝自分の手札枚数がこれ以下（BS36-053・BS35-059-1）。ownSpiritMatches＝絞り込みに合う自分のスピリット/アルティメットがいる間だけ防ぐ（BS38-024-2）。grandwalkers＝条件に合う創界神ネクサスがある間だけ防ぐ（G45-5・BS45-027/087）。count＝AuraCounter が atLeast 以上の間だけ防ぐ（F48-11・BS48-093）。ownNexusAtLeast＝自分のネクサス（創界神ネクサス含む：Q618・Q635）が N つ以上ある間だけ防ぐ（F3435-30・PB02-G06）
      } & (
          // F48-18（BS48-061）：phaseTurn（ステップ＋ターン）と turn（ステップを問わないターン指定）は同時に書けない
          | {
                phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
                turn?: never
            }
          | {
                phaseTurn?: never
                turn: "own" | "opponent"
            }
      ) & (
          // 破壊は「相手の効果で破壊されない」と「効果で破壊されず」（自分の効果も含む。F17。
          // BS40-CP01〜03。Q6467）の2通りあるので、どちらかを必須で書く。既定値は置かない。
          // マジック・バウンスは従来どおり相手の効果だけが対象で by は書けない
          | {
                against: "destroy"
                by: "opponent" | "any"
                alsoBattle?: true // F47-34：相手の効果だけでなく、バトルのBP比較による破壊も防ぐ（by:"opponent" 専用。「相手によって破壊されない」）
                sourceMaxCost?: number // 発生源のコストがこの値以下の効果による破壊だけを防ぐ（合体スピリットは合体後のコストで見る。CB08-059）
            }
          | {
                against: "magic" | "bounce"
                by?: never
            }
      ))
    | ({
          // sourceFamily の自分のスピリットの効果が選ぶ・当たる相手の側に、アルティメットも加える（SD27-005。Q19723）。
          // 数える効果・ブロックの人数の制限には効かない（Q19725・Q19726）
          id: string
          kind: "targetKindsGrant"
          levels: number[] | null
          whileCombined?: WhileCombined
          turn?: "own" // 省略＝自分のターンの制限なし（BS29-002-2 は Uトリガーのヒット効果の最中に読む）
          phase?: Phase // 省略＝ステップの制限なし（BS39-006-2）
          kinds: "ultimate"[]
      } & (
          | {
                kidoBurstOnly: true // 自分の【起導】で発動したバースト効果の解決中だけ効く（BS38-005。Q6103・Q6104。thenPay のフラッシュ効果は除く）
            }
          | {
                kidoBurstOnly?: undefined
                sourceFamily?: FamilyFilter // 旧形（SD27-005）。sourceFilter とどちらか一方
                sourceFilter?: ResolvedTargetFilter // ヒット効果の発生源（Uトリガーのアルティメット）への絞り込み。nameContains・combined・kinds の既存の軸で見る（BS29-002-2）
                uTriggerHitOnly?: true // 指定時は Uトリガーのヒット効果（段4 で印を付けた action）のときだけ効く（BS29-002-2）
            }
      ))
    | {
          // F5253-2（BS52-008-3・Q8178・Q8179）：自分のスピリットの「ネクサス破壊効果」の対象に、
          // 条件に合う創界神ネクサスも加える。すべての軸は省略時の既定値を作らず必須にする
          id: string
          kind: "nexusDestroyGrandwalkerGrant"
          levels: number[] | null
          sourceFilter: ResolvedTargetFilter
          grandwalkerFilter: { familyExclude: FamilyFilter }
      }
    | {
          // 自分の colorFilter のアルティメットカードの召喚条件を無視する（SD28-007）。バースト効果による召喚には効かない（Q19740）
          id: string
          kind: "summonConditionIgnore"
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // F47-6（BS47-076）：指定時はそのステップの間だけ有効
          colorFilter?: Color
          familyFilter?: FamilyFilter // 対象カードが持つ系統（BS30-041-2。系統「竜人」のアルティメットカードだけ）
          maxPrintedCost?: number // カードに書かれたコストがこの値以下のものだけ（Q19191・Q19197。効果でコストが変わっていても印刷のコストで見る）
          burstOnly?: true // 指定時はバースト効果による召喚（from === "burst"）のときにだけ効く（BS28-066）
          nameIncludes?: string // カード名にこの文字列を含むカードだけ（BS34-002-1）
          requiresSoulCorePayment?: true // 召喚コストの支払いに[ソウルコア]を含めることで条件を無視する（BS34-002-1。Q5624）
          exhaustSelf?: true // 発生源を疲労させることで条件を無視する（SD36-005。バースト召喚・魂状態は対象外＝Q24211・Q24213。requiresSoulCorePayment とは併用しない）
      }
    | {
          // Q22600・Q22601：召喚条件の判定でだけ自分のアルティメットもスピリットに含めて数え、スピリット対象の他効果には当たらない
          id: string
          kind: "summonConditionUltimatesAsSpirits"
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          familyFilter?: FamilyFilter
          // 指定時は自分のアルティメットでなく、この発生源（ネクサス）自身を「コスト cost の color のスピリット count 体」として数える（BS27-074。Q22623）。ほかにスピリットがいなくてよい。色・コストで絞る召喚条件にだけ当たる
          selfAsSpirits?: { color: Color; cost: number; count: number }
          selfOnly?: true // 指定時は自分のアルティメット全体でなく、発生源アルティメット自身1体だけをそのままの色・コスト・系統のスピリットとして数える（SD36-002。Q19750。selfAsSpirits とは併用しない）
      }
    | {
          // この合体スピリットの「相手への疲労効果」の対象をスピリットからアルティメットに、効果ごとの確認つきで変える（SD28-006）
          id: string
          kind: "exhaustKindSwitch"
          levels: number[] | null
          whileCombined?: WhileCombined
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "colorlessGrant"
          levels: number[] | null
          whileAttacking?: true // アタックしている間だけ。宣言前の指定アタックの判定にも効く（colorlessWhenAttacking）。期間の指定が無い「色を無いものとして扱う」
          whileBattling?: true // バトルしている間だけ（アタック側もブロック側も）。whileAttacking とどちらか一方を書く（BS27-071。Q22614・Q22615）
          whileCombined?: WhileCombined
          whileKourin?: true // 【煌臨中】の間だけ（F30-5。BSC30-007-3）
          phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" } // 指定時はその時間帯だけ（phase 省略はターン全体。BS38-015・BS53-016）
          keepSymbolColor?: true // Q8313・Q17272：スピリットの色だけ無色にし、シンボルの色は残す（BS53-016）
          target: "self" | "ownSpirits" // ownSpirits＝持ち主のスピリット（subjectFilter.kinds 指定時はアルティメットも含める）のうち subjectFilter に合うもの
          subjectFilter?: ResolvedTargetFilter // 「アタックしている◯◯のスピリット/アルティメット」の◯◯（fieldEvent の subjectFilter と同じ判定）
      }
    | {
          id: string
          kind: "handSelfColorless" // 手札にある間、このカード自身の色を無色（[]）として扱う（CB02-053・056・057。Q12978・Q12990・Q12994）
          levels: null
      }
    | {
          id: string
          kind: "levelAs"
          keyword?: Keyword // 【連鎖】の印。条件の無視（SD11-X02）と「【連鎖】を持つ」の参照に効く
          levels: number[] | null // null＝レベル不問。list＝発生源がその Lv のときだけ（BS08-039 等。entryActive が読む）
          whileCombined?: WhileCombined
          combinedOnly?: true // 対象を合体している個体だけに絞る（BS29-036 竜人職人ガガ Lv1･Lv2。whileCombined は発生源側の条件で別物）
          whileAttacking?: true
          target: "self" | "ownNexusesAll" | "opponentNexusesAll" | "ownSpiritsAll" | "ownSpiritsByKeyword" | "ownSpiritsByFamily" | "ownSpiritsVanilla" | "opponentSpiritsAll" | "opponentBlockersOfOwnKeyword" // ByKeyword＝keywordFilter 一致（Lv不問）／ByFamily＝familyFilter のどれか／Vanilla＝効果の記述を持たないスピリット
          treatAs: number | "max" | "coresScaled" | { plus: number } | { plusCounter: AuraCounter } | "source" // 数値=固定／"max"=対象カードの最高Lv（対象ごとに算出）／"coresScaled"=コア数で換算／{plus:N}=相対（2026-08-25確認で「文字どおり」）／{plusCounter}=カウンタ分の相対加算（F52B-17：BS52-X06）。"source"=発生源の現在Lv。⚠️相対シフトは最高Lvで頭打ち（レベル定義が無いとlevelOfが黙って無視し効果が無言で消える）
          costMinFilter?: number
          subjectEmptiedByDomain?: string // このカード名の【神域】の Lv1コスト固定で、コア0個になっているスピリットだけ（BS51-078）
          subjectFilter?: ResolvedTargetFilter // 対象個体ごとの絞り込み（matchesTarget で判定。BS32-053-1 は hasSoulCore）。⚠️ Lv で変わる軸（BP 等）を入れると Lv 扱いの計算が循環するため書かない
          subjectCondition?: { ownSpiritSameColorWithFamily: FamilyFilter } // 対象個体ごとの条件。対象と色を1色以上共有する指定系統の自分のスピリットがいる間だけ効く（BS34-061-2）
          nameContains?: string
          nameExcludes?: string[] // カード名がこのいずれかに完全一致するものを対象から除く（「[カード名]以外の」。BS28-X08）
          keywordFilter?: Keyword // target:"opponentBlockersOfOwnKeyword"では「このキーワードを持つ自分のスピリットをブロックしている相手」を指す。ラベル系キーワード（【連鎖】等）は現在Lvで「持つ」（Q774）
          attackerOnly?: true // 対象をいまアタックしている個体（board.battle.attackerInstanceId）だけに絞る（「〜がアタックしたとき、そのスピリットは」の継続版。BS19-096）
          familyFilter?: FamilyFilter
          kinds?: ("spirit" | "ultimate")[] // target:"ownSpiritsByFamily"・"ownSpiritsAll" 等。対象にする場の個体の種別。省略時はスピリットだけ（ULTIMATE_PLAN B1）。「スピリット/アルティメット」「アルティメット」と書いた効果だけ書く。nameContains と併用可（BS25-005）
          effectsOnly?: true // 効果の発揮判定にだけ効かせ、displayLevelは無視する。「Lv◯効果は発揮されない」用
          summonedThisTurnOnly?: true
          phase?: Phase
          turn?: "own" | "opponent"
          lentOnly?: boolean
          condition?:
              | { maxOwnSpirits: number } // 発生源自身を含む
              | { anyFieldHasColorSpirit: Color } // 自分か相手のどちらかのフィールドに指定色のスピリットがいる間
              | { ownFieldHasFamily: string }
              | { ownSpiritCountBelowOpponent: true } // 自分のスピリット数が相手より少ない間
              | { grandwalkers: GrandwalkerPick } // 条件に合う創界神ネクサスがある間（matchingGrandwalkers。発生源が合体中のブレイヴなら合体先を self にする。084-3 など）
              | { ownSpiritMatches: ResolvedTargetFilter } // 発生源自身も数える
              | { ownBurstSet: true }
              | { ownLifeAtLeast: number }
              | { opponentTrashAtLeast: number } // 相手のトラッシュの枚数
              | { ownAllSpiritsHaveFamily: string[] } // 0体では不成立
              | { ownAllUltimatesHaveFamily: string[] } // 自分のアルティメットがすべて指定系統のどれかを持つ間。0体では不成立
              | { opponentFieldColorsAtLeast: number; spiritsOnly?: true } // 相手フィールドの色の種類数
              | { ownColorSymbolsAtLeast: { color: SymbolMark; count: number } } // 自分のフィールドの指定色のシンボルがcount個以上の間（ネクサス・創界神も数える。【連鎖：条件《青シンボル》】[青][青] 等。BS25-X01-2・Q600）
              | { ownTeamAtLeast: { team: string; count: number; restedOnly?: true } } // AuraCondition.ownTeamAtLeast と同じ判定（BSC18-017-3）
              | { selfHasSoulCore: true } // 発生源自身に[ソウルコア]が置かれている間だけ（entryActive が判定）
          sourceMinLevel?: number // 素のレベル（コア数基準。上書き無視）
          sourceLevels?: number[] // 素のレベル（上書き無視）がこのどれかのとき
          subjectRawLevels?: number[] // 対象の素のレベル（コア数基準・上書き無視）がこのどれかのときだけ（BS40-RV011「Lv1/Lv2の自分のスピリットすべては、Lv2として扱う」）
          pierce?: Pierce // 耐性の貫通（F49-6・BS49-052-3 Q7819：【重装甲】/【超装甲】以外では防げない）
      }
    | {
          id: string
          kind: "handUseBanImmune" // 手札にあるこのカード自身は、相手の「手札のカードを使用できない」効果を受けない（BS40-008。Q6366。手札破棄など他の効果への耐性は与えない）
          levels: null
      }
    | {
          id: string
          kind: "coresAs" // 持ち主のカード名に nameContains を含むネクサスを、コアが count 個置かれているものとして扱う（coresOverride。Lv判定に効く。Q4578）
          levels: number[] | null
          nameContains: string
          count: number
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "bpAs"
          levels: number[] | null // 発生源のレベル
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileCombined?: WhileCombined
          target: "ownSpiritsByFamily" | "allUltimates" | "opponentBattlers" // allUltimates＝お互いのアルティメットすべて（BS30-X03-2）。opponentBattlers＝相手のスピリット/アルティメットすべて（BS32-XX02-3）。相手側は【装甲】等の判定を通す
          familyFilter?: FamilyFilter // ownSpiritsByFamily のときだけ
          targetLevels?: number[] // 対象の現在レベルがこのどれかのときだけ置き換える（「Lv3/Lv4/Lv5BPを1000にする」は [3,4,5]。Lv6 は変えない）
          condition?: { ownSymbolCountAtLeast: { color: Color; count: number } } // 自分の指定色シンボルが count 個以上の間だけ（BS32-XX02-3）
          amount: number
      }
    | {
          id: string
          kind: "kaihouVoidCount" // 自分の、カード名が cardName のカードの【界放】（keyword）でボイドに置くコアの数を count にする。upTo なら0〜count個から持ち主が選ぶ（Q8026）。読み口は shared/rules/kaihou.ts
          levels: number[] | null
          cardName: string
          keyword: "tenkaihou" | "yamikaihou"
          count: number
          upTo?: true
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileInTrash?: true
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
          kind: "optionalSummonExhausted" // 召喚するとき、プレイヤーが選べば疲労状態で召喚でき、選んだときだけ then を解決する（P16-03。選択は召喚の方式 SummonMode.exhausted で操作に載る）
          levels: number[] | null
          turn: "own" // 持ち主のターンの召喚だけ
          cardType: "spirit" // 召喚するカードの種別（スピリットカードのみ。ブレイヴ・アルティメットは対象外）
          color: Color // 召喚するカードがこの色を持つとき（手札のカードの色）
          condition?: { dateRange: DateRange } // entryActive が読む
          then: EffectAction // 疲労状態で召喚したあと、召喚が済んでから解決する（発生源はこの効果を持つ個体）
      }
    | {
          id: string
          kind: "bpEqualizeFamily" // Lv別BPを発生源の実効BP（合体時込み）と同じとして扱う全面上書き
          levels: number[] | null
          familyFilter?: FamilyFilter // nameContains とどちらか一方
          nameContains?: string // カード名に含む文字列。includeSameName 無し時は発生源と同名のカードを除外（「[発生源名]以外」。BS23-036）
          includeSameName?: true // 同名の別個体も対象に含める（BS34-039-3）
          fixed?: true // 受けた側への他の BP 修正・ブレイヴ BP+ を上乗せしない固定（bpFixedContinuous。Q5686）
          condition?: { selfHasSoulCore: true } // 発生源自身に[ソウルコア]が置かれている間だけ（entryActive が判定）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "nexusAsSpiritDuringAttackStep" // 自分のネクサスをお互いのアタックステップ中だけスピリット扱いにする
          // field.nexuses→field.spiritsへ同じインスタンスのまま移し、ステップ終了・発生源喪失で戻す
          levels: number[] | null
          nameContains?: string
          minCores?: number
          cost: number
          family: string[]
          spiritLevels: LevelDef[]
          cantCombine?: true // スピリットとして扱う間は合体できない（Q5974：BS36-XX02）
      }
    | ({
          id: string
          kind: "colorAs" // target:"ownAll"は持ち主のスピリットすべて、"bothAllFields"は両陣営のスピリット/アルティメット/ネクサスすべて
          levels: number[] | null
          whileCombined?: WhileCombined // 合体中のみ発揮し、合体先（ホスト）へ載せる（WS-4・SD48-X02。symbolAddGrant と同じ）
          colors: Color[]
          alsoUltimateSymbol?: true // シンボルを究極シンボルとしても扱う（カードの色には加えない。G45-35・BS45-X09）
          alsoGodSymbol?: true // シンボルを神シンボルとしても扱う（カードの色には加えない。FCB08-10・CB08-044）
          target?: "self" | "ownAll" | "ownNexusesAll" | "bothAllFields" | "ownGrandwalkers" // 省略時は"self"
          familyFilter?: FamilyFilter // target:"ownGrandwalkers" 等で系統を絞る（G46-25・BS46-X09/X12）
          replace?: true // true は元の色とシンボルを置き換え（colorOverrideContinuous）。省略時は追加（colorsAsContinuous）
          phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" }
          lentOnly?: boolean
          name?: string
          nameIncludes?: string
          turn?: "own" | "opponent"
      } & (
          | {
                symbolOnly?: true // シンボルのみ（F3435-27・Q18137）
                colorOnly?: never
            }
          | {
                colorOnly?: true // カードの色だけ（シンボルの色には足さない。Q23053）
                symbolOnly?: never
            }
      ))
    | {
          id: string
          kind: "colorFromTegamotoBraves" // 自分の手元にあるブレイヴカードの色すべてをこのスピリットの色として得る（シンボル色は変えない。Q6294。N4・BS39-X04）
          levels: number[] | null
      }
    | {
          id: string
          kind: "braveStatsAs" // スピリット状態のブレイヴのコスト・系統・BP・シンボルを上書き（合体中は対象外＝BRAVE.md §12.7）
          // そのブレイヴが元から持つ効果は上書きしない
          levels: number[] | null
          target: "ownAll"
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 指定時はその時間帯だけ有効（BS38-RVX06＝自分のアタックステップ）
          filter?: { imajinOnly?: true; minCores?: number } // 対象のスピリット状態のブレイヴの絞り込み（BS38-RVX06＝コア1個以上の異魔神）
          cost: number
          family: string[]
          braveLevels: LevelDef[] // スピリット状態は常にLv1のみ1件（§2.2）
          symbolCount?: number // 省略時はシンボルを上書きしない（BS38-RVX06＝シンボルを与えない）。指定時は発生源のシンボル色で symbolCount 個を与える
      }
    | {
          id: string
          kind: "effectGrant" // 持ち主の対象スピリットに付与
          keyword?: Keyword // 表示・保持判定用のキーワードラベル（BS50-010【激突X】。Q7901）
          levels: number[] | null
          target: "ownAll"
          includeSelf?: true // 絞り込み条件（familyFilter 等）に一致しない発生源自身も含めて付与する（BS49-009-2）
          uniqueByName?: true // 「この効果は重複しない」：同名の発生源から同じ効果は対象1体につき1回だけ付与する（BS49-009-2）
          filter?: ResolvedTargetFilter // 付与先の絞り込み（keywordGrant の filter と同じ判定。コスト下限・合体していない等）
          nameIncludes?: string // 省略時は自分のスピリットすべて（発生源自身も一致すれば含む）
          colorFilter?: Color
          familyFilter?: FamilyFilter
          keywordFilter?: Keyword // 効果で得たキーワードも含む（2026-09-25 ユーザー確認）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileCombined?: WhileCombined
          condition?: AuraCondition // 発生源の継続条件（selfHasSoulCore・soulCoreIn・count 等。F52B-15：BS52-X04。読みは entryActive と grantReaches）
          granted: {
              trigger: TriggerEvent
              action: EffectAction
              oncePerTurn?: true // 付与された個体ごとにターンに1回だけ（BS29-X01。Q5189）。記録は受け手個体の triggeredUsedTurn に付与エントリの id で乗せる（logic/triggers.ts の collectGrantedTriggerActions）。確認式で、断ったら消費しない
              mandatoryOnce?: true // oncePerTurn:true を強制発揮にする（確認を出さない。F52B-15：BS52-X04「ターンに1回ずつ、回復する」）
              condition?: { targetMaxCost: number } | { targetMaxBp: number } | "selfWasAttacker" | "selfDestroyedByOpponent" // targetMaxBp は onBattleEnd 用。selfWasAttacker は付与された個体自身がこのバトルのアタッカーだったときだけ発火（BS14-032）。selfDestroyedByOpponent は onDestroy 限定で、相手によって破壊されたときだけ発火（バトルのBP比較も含む。triggered.condition の同名軸と同じ判定。BS30-028-1）
              keywordBody?: Keyword // この誘発がキーワードの本体（【聖命】等）。同じキーワードは重ねて持っても1回なので、元から持つ個体には付けず、付与が重なっても1回
          } // 付与される誘発効果（levelsは常に有効扱い）
          lendFrom?: "sourceBraves" | "self" // granted.action のかわりに、ブレイヴが持つ onAttack＋whileCombined のエントリすべてを与える。sourceBraves＝発生源に合体しているブレイヴ（BS23-031）、self＝付与された個体自身（BS23-044）。2026-11-08 ユーザー決定：『合体アタック時』と【合体時】『アタック時』を区別しない。granted.action は使われない
          lentOnly?: boolean
      }
    | {
          id: string
          kind: "drawDouble" // スピリット/マジックの効果によるドローのみ
          levels: number[] | null
          phaseTurn: { phase: Phase; turn: "own" }
          sourceTypes?: CardType[] // ドローする効果の発生源の種別（省略＝スピリット/マジック。BS24-094「自分のマジックの効果で」）
          cost?: { exhaustSelf: true } // ドロー倍化にこのネクサスの疲労が要る（任意。答えは draw アクションの drawDoublePaid に溜める。BS24-094）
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
          kind: "keywordRepeat" // キーワード（【フレンド】【増食】）の解決後、もう1度だけ発揮する（§4.2 D。logic/keywords/keywordRepeat.ts）
          levels: number[] | null
          keyword: Keyword
          sourceOnly?: true // 発生源自身のキーワードだけ（BSC28-017「このスピリットの【フレンド】発揮後」）。省略時は自分のスピリットすべてのそのキーワード（BS37-052）
          when: "afterResolved" | "notSummoned" // afterResolved＝発揮後いつでも。notSummoned＝そのキーワードでスピリットが召喚されなかったときだけ（BS37-052）
          optional?: true // 「もう1度だけ発揮できる」
          noStack?: true // 「この効果は重複しない」：同じ効果（同じエントリid）が複数あっても1回だけ
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "voidCoreEffectRepeat" // 〔重複不可〕自分の指定色の効果でボイドからコアが増えたとき、その効果発揮後、同じ効果をもう1度だけ発揮できる（BS42-XX02-2。BS42_PARTS.md §8.1。logic/voidCoreEffectRepeat.ts）
          levels: number[] | null
          phaseTurn: { turn: "own" }
          color: Color
      }
    | {
          id: string
          kind: "nameAsGrant" // 持ち主の対象スピリットに付与
          levels: number[] | null
          target: "ownAll" | "self" | "anyAll" // anyAll＝両陣営のスピリットすべて
          nameIncludes: string
          replace?: true // F45-7（BS45-014 Lv2）：追加ではなく元のカード名を nameIncludes へ置換する（「カード名は『〜』として扱う」。Q7322）
          costFilter?: number
          colorFilter?: Color
          familyFilter?: FamilyFilter // 対象をこの系統を持つものだけに絞る（フィールド側。BS29-068 翡翠の老木 Lv2「系統：殻人」）
          includeZones?: true // ゾーンにあるスピリットカードにも付与する（BS29-068 翡翠の老木 Lv2「スピリット/スピリットカードすべて」。読み手は revealAction.ts の grantedZoneNames 経由の matchesPick と moveCards の名前チェック）
          selfInZones?: true // target:"self" 用。このスピリット/スピリットカード自身は、手札・デッキ・トラッシュにあるときも名前照合に効く（F32。BSC19-014-1。読み手は grantedZoneNames と trashCardNameMatches。場では通常の自己付与として働く）
          whileCombined?: WhileCombined // ブレイヴの【合体時】限定。合体中の間、ホスト（合体スピリット）に付与する（P044 星鎧龍ジーク・ブレイヴ）
          lentOnly?: boolean
      }
    | {
          id: string
          kind: "trashNameAs"
          levels: null
          name: string
      }
    | {
          id: string
          kind: "fieldCountAsName" // F0911-12（CB09-042-3）：対象（side・targetKinds）すべてを、持ち主のフィールドにあるカード名：「name」としても数えられる。countOwnFieldByName が読む（この効果を受けないスピリット/ネクサスは数えない。Q13737）
          levels: number[] | null
          name: string
          side: "own" | "opponent" | "both"
          targetKinds: ("spirit" | "nexus")[]
      }
    | {
          id: string
          kind: "vanillaAsGrant"
          levels: number[] | null
          target: "ownAll" | "chosenInstance" | "self" // chosenInstance＝targetChoiceLendThisTurnで選んだ1体だけ
          whileCombined?: WhileCombined
          familyFilter?: FamilyFilter
          colorFilter?: Color
          lentOnly?: boolean
      }
    | {
          id: string
          kind: "spiritEffectsDisabledGrant"
          // vanillaAsGrantと違い、対象判定用の述語でなく発揮自体を止める
          levels: number[] | null
          target: "ownAll" | "opponentAll" | "bothAll" | "chosenInstance" // ownAll=持ち主のスピリットすべて／opponentAll=相手のスピリットすべて／bothAll=お互い／chosenInstance=targetChoiceLendThisTurnで選んだ1体だけ
          familyFilter?: FamilyFilter
          filter?: TargetFilter // コスト・名前のように状態を読まない軸だけ使う（BP軸などは再構築中に自己参照する）
          keywordExclude?: Keyword // 静的に持たないスピリットのみ。一時/継続付与を見ないのは、spiritHasKeywordがeffectsDisabledContinuousを見て自己参照になるため
          blockingOnly?: true
          blockingSelfOnly?: true // 発生源自身がアタッカーであるバトルで、発生源をブロックしている相手スピリットのみ対象（CB01 FC1-5a・CB01-011-2。Q12814）
          lentOnly?: boolean
          phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" } // 指定時はその時間帯だけ（phase省略＝そのターンの間ずっと。BS28-015・BS36-070）
          condition?: { selfHasSoulCore: true } // 発生源自身に[ソウルコア]が置かれている間だけ（BS36-070。entryActive が判定）
      }
    | {
          id: string
          kind: "profileAsGrant"
          // 対象すべてを、効果を発揮せず profile のスピリットとして扱う（BSC32-027 Lv2・C-8）。
          // profile の欄は全部必須。効果無効は spiritEffectsDisabledGrant と同じ目印に乗せる
          levels: number[] | null
          target: "opponentAll"
          kinds: ["spirit", "ultimate"]
          profile: ProfileAs
          effectsDisabled: true
      }
    | {
          id: string
          // 対象のカードの効果すべては発揮されない（判定は shared/rules/effectStop.ts の effectStoppedFor）。
          // stop の形で対象が決まる：both＝お互いの、指定コストのネクサス（場）とマジックカード（場所を問わない）の効果を
          // 指定ステップの間止める（BS43-036-3。Q6933〜Q6935・Q6937。手札耐性では防げず、発揮済みの持続効果は止めない）／
          // opponent＝相手の、filter に合うスピリットすべての効果を止める（BS43-059-1。Q6984）
          kind: "effectStop"
          levels: number[] | null
          stop:
              | { side: "both"; cardTypes: ["nexus", "magic"]; cost: number; phase: Phase }
              | { side: "opponent"; cardTypes: ["spirit"]; filter: TargetFilter }
      }
    | {
          id: string
          kind: "nexusEffectsDisabled"
          levels: number[] | null
          target: "opponentAll" | "bothAll" // bothAll（白1色縛り）は両陣営に効く（2026-09-17確認）
          targetLevels?: number[] // levelsは発生源自身の有効Lv、こちらは止める側の対象ネクサスのLv
          coresBelowOpponentUnderCards?: true // 止める対象を、コアが「止められる側のスピリット/アルティメットの下のカード合計」より少ないネクサスに絞る。同数は止めない（BS27-012-3。Q4926）
          targetEffectLevels?: number[] // 止める対象は「Lvが合う」エントリ。levels が null か、これのいずれかを含むエントリが止まる（ネクサスの現在Lvは問わない）
          phase?: Phase
          turn?: "own" | "opponent" // F50-15（BS50-053）：指定時、発生源の持ち主のターン（own）／相手のターン（opponent）だけ有効
          condition?: { ownFieldOnlyColor: Color; spiritsOnly?: true } | { selfHasSoulCore: true } // ownFieldOnlyColor は target:"bothAll" 用の発揮条件。selfHasSoulCore は発生源自身に[ソウルコア]が置かれている間（BS31-094-2。entryActive を通らない読み口なので nexusEffectsDisabledFor の中で読む）
          filter?: ResolvedTargetFilter // 止める対象ネクサスの絞り込み（BS31-094-2＝カード名に「No.」が入っていない）。対象が渡されていない呼び出しでは止めない側に倒す
          lentOnly?: boolean
      }
    | {
          id: string
          kind: "destroyedCoresToTrash" // 破壊/消滅したスピリット上のコアを持ち主のリザーブでなくトラッシュへ置く
          levels: number[] | null
          turn?: "own" | "opponent"
      }
    | {
          id: string
          // 破壊された自分のスピリットのコアすべては、リザーブではなくこのスピリットに置かれる（BS20-X01 Lv1）。
          // 破壊された個体自身と破壊待機中の個体は行き先になれない。候補が複数なら持ち主が、
          // トラッシュ/ボイド行き（destroyedCoresToTrash・timed の destroyedCoresTo）と衝突するときはターンプレイヤーが選ぶ
          kind: "destroyedCoresToSelf"
          levels: number[] | null
      }
    | ({
          id: string
          // 場を離れる相手のスピリット/アルティメットのコアのうち count 個を、リザーブではなく dest へ置く（C-20）。
          // 離れ方（leave）と行き先（dest）は判別子で結ぶ：破壊→ボイド（BSC22-101 古龍の縄張り・BS46-X05 セクメトゥーム。
          // ソウルコアはボイドへ行けない）、デッキの下→トラッシュ（BSC33-X05。Q12311〜Q12315）。
          // scope: perSpirit＝個体ごとに count 個／perBatch＝同時に離れた個体全体から合計 count 個
          // （2体いれば合算。Q7534・Q7535・Q12314）。残りのコアは通常の行き先（リザーブ等）へ。
          // 対象のスピリット/アルティメットを対象にした効果ではないので、【重装甲】・コア除去耐性では防げない（Q12312）。
          // デッキの下側は待機戻し経路（bounce.ts moveReturned）だけが対象で、復活の振り替え等の迂回経路では効かない
          kind: "leavingCoresPartial"
          levels: number[] | null
          side: "opponent"
          phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" } // entryActive が見る（『自分のアタックステップ』等）
          kinds: ["spirit"] | ["spirit", "ultimate"]
          scope: "perSpirit" | "perBatch"
          count: number
      } & (
          | {
                leave: "destroyed"
                dest: "void"
                byBpZeroOnly?: true // BP0を条件に破壊する効果で破壊されたときのみ（Q7536）
            }
          | {
                leave: "deckBottom"
                dest: "trash"
                // countedLast＝通常コアを優先して数え、足りない分だけ[ソウルコア]もトラッシュへ／
                // reserve＝[ソウルコア]は数えずリザーブへ（Q&Aなし。BSC33-X05 は countedLast の読み）
                soulCore: "countedLast" | "reserve"
            }
      ))
    | {
          id: string
          kind: "exhaustOnManualCoreAdd" // スピリット/ネクサス/マジックの効果以外（moveCore/awaken）でコアが増えたとき
          levels: number[] | null
          trigger?: "manual" | "effect" | "nonSummon" // 省略時"manual"（moveCore/awakenのみ、持ち主の相手のメインステップ限定）。"effect"＝効果によるコア増加時で、フェーズ不問。"nonSummon"＝効果・手操作の区別なくコアを置かれたとき（083。召喚の維持コア配置はそもそもこの検査に来ない。対象側のターンのメインステップ限定）
          onRemove?: boolean
          colorFilter?: Color
          scope?: "opponent" | "any" // 省略時"opponent"
          anyPhase?: true // trigger:"manual"でもメインステップ限定を外す
      }
    | {
          id: string
          kind: "constraintGrant" // 持ち主フィールドの対象に付与
          levels: number[] | null
          keyword?: Keyword // 効果の見出しに付くキーワードのラベル（triggered と同型。【連鎖】を含む継続効果＝Q774）
          whileCombined?: WhileCombined
          whileKourin?: true
          target: "ownAll" | "opponentAll" | "ownAllNexuses" | "ownAllGrandwalkers" // opponentAll＝発生源の持ち主から見て相手のスピリットすべて（BS21_PLAN §3 の N9）。ownAllNexuses＝自分の通常ネクサスすべて（BS36-XX02）。ownAllGrandwalkers＝自分の創界神ネクサスすべて（F5558-6・SD56-RV005）
          condition?: AuraCondition
          filter?: ResolvedTargetFilter // 付与先の絞り込み。発生源は selfInstanceId として渡す
          // filter に移していない唯一の残り。ラベル系キーワード（【激突】）は matchesTarget だと見方が変わる（要判断。BS07-X25）
          keywordFilter?: Keyword
          lentOnly?: boolean
          combinedBraveColors?: Color[]
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          turn?: "own" | "opponent" | "both"
          alsoJumetsugekiCost?: true // constraint:{type:"lifeDamageToVoid"} 限定。Q4730：この制約の持ち主が【呪滅撃】のコスト（opponentLifeOneToTrash）で置く相手のライフのコアもボイドへ（BS24-X02 Lv2-3。スライミー等の既存の付与には付けない）
          constraint: ConstraintDef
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
          kind: "kyoshuIncludeGrandwalker" // このスピリット（scope:"self"）または自分のスピリットすべて（scope:"ownAll"）の指定した強襲系効果で疲労させる対象に自分の創界神ネクサスも含める（BS45-061 Lv2・BSC32-020 神域）
          levels: number[] | null
          scope: "self" | "ownAll"
          forKeywords: ("kyoshu" | "daikyoshu" | "chokyoshu")[]
          excludeSelf?: true // この創界神ネクサス自身は疲労対象に含めない（BSC32-020）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "oracleDeployReplace" // 自分の pick に合う創界神ネクサスの配置時《神託》でデッキからトラッシュに置くかわりに、トラッシュに置かずボイドからコア count 個をその創界神ネクサスに置く（任意・重複不可。G45-19・BS45-088 Lv1-2）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          pick: GrandwalkerPick
          count: number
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
          condition?: AuraCondition
      }
    | {
          id: string
          kind: "coreRemoveBonus" // F54B-4（BS54-015。後続 BS55-024 は scope:"ownAll" の枝で足せる形）：【強化】ではない「コア除去効果」で to の行き先に置くコア数に amount を足す。読み手は shared/rules/kyoka.ts の coreRemoveBonusTotal 1か所で、opponentKyokaSuppressed には掛からない
          levels: number[] | null
          scope: "self" // 発生源自身のコア除去効果（合体中ブレイヴ由来の効果もホストが self なので含む）
          to: ("reserve" | "trash")[] // 加算が乗る行き先（BS54-015 は ["reserve"]、BS55-024 は ["reserve", "trash"]）
          amount: number
          condition?: AuraCondition
      }
    | {
          id: string
          kind: "uTriggerGuard" // Uトリガーで置かれたとき、そのUトリガーをガードする（札側の静的な性質。ultimateMaxCost 以下のコストのアルティメットに対してだけ。省略＝コスト不問）
          levels: number[] | null
          ultimateMaxCost?: number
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
          kind: "flashLockWhileAttackingFamily" // 相手はフラッシュで手札のカードを使用できない
          levels: number[] | null
          familyFilter?: FamilyFilter // 省略時は系統を問わない
          minSymbols?: number // アタッカーのシンボル数がこれ以上の間だけ
          cardType?: CardType // その種別の手札のカードだけ使えない（手元・バーストの発動は止めない。2026-10-23 ユーザー確認）
      }
    | {
          id: string
          kind: "blockTriggersAsAttackGrant"
          keyword?: Keyword // 【連鎖】の印
          levels: number[] | null
          target: "ownAll"
          familyFilter?: FamilyFilter
          kinds?: ("spirit" | "ultimate")[] // 省略時はスピリットだけ。アルティメットを含むときは書く（BS29-069）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileOwnBurstSet?: true
          condition?: { ownColorSymbolsAtLeast: { color: SymbolMark; count: number } } // 自分のフィールドの指定色のシンボルがcount個以上の間だけ（【連鎖】の条件。BS25-X01-2・Q600）
      }
    | {
          id: string
          kind: "summonTriggersAsAttackGrant" // 対象スピリットの『このスピリットの召喚時』効果すべてを『このスピリットのアタック時』効果に変更する（置き換え。召喚時は不発で、召喚時効果を持たない扱い。SD36-004。Q19756〜Q19759）
          levels: number[] | null
          target: "ownAll"
          colors: Color[] // 対象スピリットの色（どれか1色でも合えば対象。多色が2回発揮されないよう配列1エントリで書く）
          turn?: "own" | "opponent" // 発生源の持ち主基準（『自分のターン』＝own）
      }
    | EffectDefLifeGuard
    | {
          id: string
          kind: "attackTriggersAsBlockGrant"
          levels: number[] | null
          target: "anyAll" | "ownAll" | "self" // anyAll=両陣営のスピリット／self=発生源自身のみ
          familyFilter?: FamilyFilter
          keywordFilter?: Keyword
          nameContains?: string
          combinedOnly?: true // 合体スピリットの『合体アタック時』だけ（【合体時】『アタック時』は入らない）。BS27-028
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "accelRepeatGrant" // 持ち主が使用した【アクセル】の効果発揮後、手元でもう1度だけ同じ効果を発揮できる（F31。BS40-RV010-2・BS43-056-3。Q6439・Q6440・Q6976〜Q6978）
          levels: number[] | null
          condition: "selfInBattle" | "selfIsAttacking"
          oncePerBattle: boolean // true＝バトルに1回（BS40-RV010-2）、false＝何度でも（BS43-056-3）
          heading?: "attack" // 『このスピリットのアタック時』の見出し
      }
    | {
          id: string
          kind: "ownMagicColorless" // 自分が使用する指定色のマジック／【アクセル】の色を無いものとして扱う（BS15-015・P14-21・BS42-026-2）
          target: "magic" | "accel" // どちらに効くかは必ず書く（BS42_PARTS.md §1）
          levels: number[] | null
          color?: Color // 省略＝すべての色
          whileBattling?: true // selfInBattleと同じ判定だが、フィールドに名前がある方が読みやすいため別名
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          useOnly?: true // バーストの発動には及ばない（Q17877：バーストの発動は使用ではない）。省略した BS15-015 は発動にも及ぶ
      }
    | {
          id: string
          kind: "exhaustImmunityGrant"
          levels: number[] | null
          sourceTypes?: CardType[] // 防ぐ相手の効果の種類（省略＝すべて）。ブレイヴ自身の効果は "brave"、【合体時】は "spirit"
          familyFilter?: string // scope:"self"のときは省略可（familyFilterとscopeは排他）
          filter?: ResolvedTargetFilter // 付与先の絞り込み（BS36-012：シンボルを持たないブレイヴと合体している自分の合体スピリット）
          scope?: "self"
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "flashUseTax" // 相手プレイヤーがフラッシュ効果を使うとき払う代価。解決時でなく宣言のときに払う（Q13785）
          levels: number[] | null
          heading: "attackOrBlock" // 『このスピリットのアタック/ブロック時』
          tax: Extract<import("./timedContent").FlashTax, { type: "cores" }>
      }
    | {
          id: string
          kind: "effectTax" // cost（相手視点で解決する）を支払わなければ効果を発揮できない（blocksUse 指定時はカードを使用できない）
          levels: number[] | null
          on: "magic" | "burst" | "deckMill" | "accel" | "magicOrAccel" | "handCard" // deckMill＝このカードの持ち主のデッキを破棄する効果（破棄する側が払う。084）。handCard＝相手の手札のカードの使用すべて（召喚・配置・マジック・アクセル・チェンジ・煌臨・手札効果。FP18-12・PB18-U06）
          cost: EffectAction
          whileKourinCost?: EffectAction // 発生源（合体中はホスト）が【煌臨中】のときに cost の代わりに要求する代価（BS42-077-2）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // turnは発生源の持ち主から見る
          whileCombined?: WhileCombined
          heading?: "attack" // 『このスピリットのアタック時』：発生源（合体中はホスト）がアタックしている間だけ有効
          condition?: AuraCondition // 発生源が有効になる盤面条件（BS35-X02-1：自分の合体スピリットがアタックしている間）
          blocksUse?: true // 払えなければ使用自体を禁止し、使用宣言後は任意に断れない（BS35-X02-1・BS42-077-2）
          alsoTegamoto?: true // on:"handCard" と併用。手元（表向き・裏向き）から使うカードにも掛ける（BS50-080。耐性は tegamotoImmuneFor で見る）
      }
    | {
          id: string
          kind: "handAccelGrant" // 発生源の持ち主の手札にある【アクセル】の記述を持たない pick に合うカードすべてに、この発生源が持つ【アクセル】を与える（BS42-XX01-3）
          levels: number[] | null
          pick: CardPick
      }
    | {
          id: string
          kind: "actionTaxNegate" // 相手の特定動作の解決直前に割り込み、任意コストを払うことで相手に taxCost コストを課し、払わなければその動作だけを無効にする（N4。Q5515・Q5516）
          levels: number[] | null
          sourceTypes: CardType[]
          actionTypes: ("endAttackStep" | "endAttackStepAfterBattle" | "endCurrentStep")[]
          cost: EffectAction
          taxCost: number
      }
    | {
          id: string
          kind: "sokuFreeSummon" // 持ち主が【神速】で手札から召喚するとき（フラッシュタイミング）、ターンに1回コストを支払わずに召喚できる（維持コアは置く）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          oncePerTurn: true
      }
    | {
          id: string
          kind: "seimeiReplace" // 持ち主の【聖命】すべてのライフ増加を、発揮のたびに聞いて action に置き換える
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          action: EffectAction
      }
    | {
          id: string
          kind: "replaceOwnLifeGain" // F53B-9（BS53-X05・Q8433）：自分のライフが増えるとき、ライフを増やすかわりに action を発揮できる（何体いても1回のみ置換）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          optional: boolean
          action: EffectAction
      }
    | {
          id: string
          kind: "seimeiCoreCount" // 持ち主のスピリットの【聖命】でライフに置くコア数を count 個にする（複数あれば最大値。BSC20-016-2）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: { selfHasSoulCore: true } // entryActive が読む
          count: number
      }
    | {
          id: string
          kind: "deckRule" // デッキ構築の規則。継続効果ではなく印（盤面では読まない。deckCopyLimit が読む）
          rule: "anyCopies" // 同名カードの枚数上限を外す（CP13-01）
      }
    | {
          id: string
          kind: "deckRule" // カード自身の文面による同名カードの枚数上限（SJ15-02。deckPolicy の公式禁止・制限リストとは別。2026-12-16 確認）
          rule: "maxCopies"
          count: number
      }
    | {
          id: string
          kind: "braveExtraCombine" // このブレイヴ自身の特性：requireHostBraveName＝要求した名前のブレイヴと合体中の自分のホストに、合体条件・数を無視して1つだけ追加で合体できる（Q20340〜Q20342）。requireHostBraveFamily＝要求した系統を持つブレイヴと合体中の自分のホストに、ブレイヴ数だけを無視して1つだけ追加で合体できる（合体条件は通常どおり要る：SD53-012・Q21683）。hostName＝カード名が完全一致するホストの合体可能なブレイヴ数に数えない（合体条件は通常どおり要る：Q20926）。hostNameContains＝カード名に文字列を含むホストの合体可能なブレイヴ数に数えない（異魔神ブレイヴとは同時に合体できない：Q21636・Q21637）
          requireHostBraveName?: string
          requireHostBraveFamily?: string
          hostName?: string
          hostNameContains?: string
          hostOnlyColor?: Color // hostName／hostNameContains と一緒に書く。合体先の今の色（合体中のブレイヴの色も含む）がこの1色だけのときだけ数えない（BS50-079・Q20705）
      }
    | {
          id: string
          kind: "braveConditionLocked" // このブレイヴ自身の特性：合体条件を無視して合体できる効果（ignoreBraveCondition・braveExtraCombine）でも合体条件を無視できない。効果をすべて失っても有効（Q20447・Q20448。BS27-X07）
          levels: null
      }
    | {
          id: string
          kind: "rensaIgnoreCondition" // 合体中のブレイヴの【合体時】効果。ホストスピリットの【連鎖】の条件（if ownColorSymbols）を無視して発揮させる（SD11-X02）
          levels: number[] | null
          whileCombined?: WhileCombined
      }
    | {
          id: string
          kind: "godatsuAllowAccel" // 自分の【強奪】で相手のスピリットカードも選べ、その【アクセル】（メイン効果の【アクセル】も含む）をコストを支払わずにただちに発揮できる。カードはトラッシュから移動しない（BS39-065 Lv2・Q22783）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: { soulCoreIn: SoulCoreZoneCond }
      }
    | {
          id: string
          kind: "uTriggerHitSummonCount" // 『Uトリガーがヒットしている間』型の常時効果（CONFIRMED_RULES §7 の②。【トリガーカウンター】より前に効く）。condition.uTriggerHitting に合う自分のアルティメットのUトリガーのヒット効果のうち、トラッシュ/手札からスピリットを召喚する moveCards（dest:"summon"）の枚数を count までに増やせる（任意。BS25-013-2。複数枚あっても最大値だけ効く）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition: { uTriggerHitting: ResolvedTargetFilter } // ヒットしているアルティメットの絞り込み（AuraCondition の uTriggerHitting と同じ形）
          count: number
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
          // このアルティメットのヒットした Uトリガーを、クリティカルヒットとする（BS29-063-3）。
          // 段4 で読む：pick を持つ hitBonus の合致数をヒット札の総数にし、uTriggerHitCost の条件を満たしたものとして扱う
          id: string
          kind: "uTriggerForceCritical"
          levels: number[] | null
          whileCombined?: WhileCombined
      }
    | {
          // このアルティメットの Uトリガーを、自分の symbolColor のシンボルの数だけ追加で発揮する（BS29-X06-4。Q19359〜Q19362）。
          // 段6 のあとに数え直して次の Uトリガーを始める。済んだ回数は uTrigger action の uTriggerRepeatCount に持つ
          id: string
          kind: "uTriggerRepeat"
          levels: number[] | null
          whileCombined?: WhileCombined
          symbolColor: Color
      }
    | {
          // このアルティメットの Uトリガーでヒットしたカードがすべて maxHitCardCost 以下（uTriggerHitCost 条件と同じ値。Q20492）のとき、
          // そのヒット効果（action.hit）のかわりに action をターン終了時に予約する（BS29-X07-3）。hitBonus と段5 の派生は止めない。
          // onceScope:"name"＝同名でターンに1回（Q20489）。置き換えを選んだときにだけ枠を取る（断っても消費しない）
          id: string
          kind: "uTriggerHitReplace"
          levels: number[] | null
          whileCombined?: WhileCombined
          onceScope?: "name"
          maxHitCardCost: number
          action: EffectAction
      }
    | {
          id: string
          kind: "alsoRefreshAtOpponentRefreshStep" // 『相手のリフレッシュステップ』自分もリフレッシュステップを行う（BS25-033-3）。トラッシュのコアのリザーブ戻しと全回復を行うが、『自分のリフレッシュステップ』に書かれた効果は発揮しない（Q4794）
          levels: number[] | null
      }
    | {
          id: string
          kind: "coreCap" // 対象スピリット上のコア個数上限（【虚空域】BS43-X02。Q7025〜Q7026・Q7032・Q30234）。settleRuleProcessing で超過分を持ち主のリザーブへ戻す
          keyword?: Keyword
          levels: number[] | null
          side: "opponent"
          filter: ResolvedTargetFilter
          max: number
      }
    | {
          id: string
          kind: "followBraveOnKeywordSummon" // 【合体時】合体スピリットが指定キーワード（【超進化】等）で召喚するとき、このブレイヴを回復状態にし、召喚されたスピリットに合体できる（CB03-CP01-2 ズバモン。FC2-1c。Q20986〜Q20988）
          levels: null
          whileCombined: WhileCombined
          keyword: Keyword
          refreshOnFollow?: true
          optional: true
      }
    | {
          id: string
          kind: "changeDiscardToTegamoto" // 自分の手札から使用した【チェンジ】のカードを破棄せずに、オープンして手元に置ける（CB08-048・FCB08-13）
          levels: number[] | null
          fromHandOnly: true
          optional: true
      }
    | {
          id: string
          kind: "ownHandDiscardToTegamoto" // 自分の手札を条件に合う自分の効果で破棄するとき、破棄するカードすべてを破棄したものとしてオープンして手元に置ける（F51-17・BS51-040-1）
          levels: number[] | null
          optional: true
          oncePerGameByName: true
          bySources: ({ cardName: string } | { cardType: "spirit"; family: FamilyFilter })[]
      }
    | {
          id: string
          kind: "grandwalkerSkillCoreRedirect" // 【神技】/【転神】でボイドに置くコアのうち最大 maxCores 個を to（自分のトラッシュ）に置ける（WS-12・BS48-X07）
          levels: number[] | null
          whileCombined?: WhileCombined
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: { grandwalkers: GrandwalkerPick }
          maxCores: number // 振り替え上限（BS48-X07: 3）
          to: "ownTrash" // 振り替え先（必須）
          oncePerTurn: boolean // ターンに1回（個体ごと。使わないと選んだら消費しない）
      }
    | {
          id: string
          kind: "pierceGrant" // 継続効果による耐性貫通付与（WSB-9・BS49-082-1・BS49-083-2）。shared/rules/pierceGrant.ts の grantedPierceFor が読む
          levels: number[] | null
          whileCombined?: WhileCombined
          whileSelfAttacking?: true // 発生源自身（合体中ブレイヴはホスト）がアタックしている間だけ有効（BS49-082-1）
          sourceFilter?: ResolvedTargetFilter // 場にいる自分のスピリット/アルティメットの絞り込み（手札【アクセル】・バーストは対象外：Q20690）
          includeSelfHost?: true // 発生源自身（合体中ブレイヴは合体先ホスト）が発揮する効果も含める
          categories: ("exhaust" | "heavyExhaust" | "bounceToHand")[]
          pierce: Pierce
      }
    | {
          id: string
          kind: "rokutenColorBonus" // FTS-5（SD57-CP01 Lv2【神域】Q24300）：自分の【六天連鎖】/《六天転醒》の条件にあるシンボルの色数を+amount色満たす。通常の「自分のシンボルの色1色につき」等には足さない
          levels: number[]
          amount: number
      }
