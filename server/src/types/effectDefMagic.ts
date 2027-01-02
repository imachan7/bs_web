// 効果の定義のうち、マジックの使用・効果を制限する・無効にする・変える継続効果
import type { AuraCondition, AuraCounter, Color, EffectAction, FamilyFilter, GrandwalkerPick, Keyword, Phase, ResolvedTargetFilter, WhileCombined } from "../type"
import type { CardPick } from "./cardPick"
import type { MoveKourinOriginAction } from "./kourinOrigin"

export type EffectDefMagic =
    | ({
          id: string
          kind: "magicNegate" // カード自体は通常どおりトラッシュへ。「マジック使用時」誘発は発揮される
          levels: number[] | null
          keyword?: "shoKaihou" // 【小界放】の表示用ラベル（LM18-06）
          whileKourin?: true // 【煌臨中】のときだけ無効にできる（BS43-X01-2。entryActive が判定）
          during?: "selfAttacking" // このスピリットがアタックしている間だけ無効にできる（『このスピリットのアタック時』見出しの下の誘発。BSC30-003。省略＝場にいる間）
          alsoBurst?: true // 相手のバースト効果（【Uハンド】含む）発揮時にも無効にできる（マジック・バースト間で oncePerTurn を共有。BS36-XX01・Q5970・Q5971）
          alsoAccel?: true // 相手の【アクセル】使用時にも無効にできる（無効にした【アクセル】カードは手元に置かれずトラッシュへ：BS41-RV008-3・Q6617）
          alsoHandDiscardMagic?: true // 手札から破棄して発揮するマジックカードの効果（BS38-073等）も無効にできる（BS53-072・Q25714）
          handUseNegate?: { zones: "hand" | "handOrTegamoto"; maxCardCost: number | null; flashOnly?: true; useCurrentCost?: true } // 相手が手札（zones:"handOrTegamoto" なら手元も）のカードを使用したとき（マジック・【アクセル】・《煌臨》・【神速】・手札誘発召喚・手札破棄発揮効果）すべてを無効にできる。maxCardCost は使用したカード自体の印刷コスト上限（null＝上限なし。Q7867）。flashOnly:true ならフラッシュ効果だけ（BS50-X03）。トラッシュ・バースト/【Uハンド】は対象外（BS47-X09 Q22949〜Q22957／BS49-X05 Q7858〜Q7867）
          colors?: Color[]
          phase?: Phase
          turn?: "own" | "opponent"
          afterNegate?: "selfToDeckBottom" // 「その後」＝結果であり支払いではない。無効にしなければ戻らない（2026-08-16確認）
          oncePerTurn?: true
          onceScope?: "name" // oncePerTurnと併用。プレイヤーごと・カード名ごとに1回
      } & (
          | {
                fromHand: { discardSelf: true } // 手札にあるこのカードのコストを支払って破棄することで無効にする（F5253-38・BS53-072）
                cost: { paySelfCost: true }
            }
          | {
                fromHand?: { summonAfter: "free" } // 手札にあるこのカードをオープンして無効にし、無効にしたらコストを支払わずに召喚する（強制。BS50-X03）
                cost:
                    | { selfCoresToVoid: number }
                    | { selfCoresToTrash: number }
                    | { exhaustSelf: true }
                    | { none: true }
                    | { moveSoulCore: { from: "self" | "ownSpirit"; to: "trash" } }
                    | { millSelfDeck: number }
                    | { exhaustOwn: ResolvedTargetFilter } // 絞り込みに合う自分のスピリット1体を疲労（発生源自身も候補。対話では持ち主が選ぶ。BSC30-003）
                    | { moveKourinOrigin: MoveKourinOriginAction } // exhaustSelf=発生源を疲労（回復状態でなければ使えない）。selfCoresToTrash=selfCoresToVoid と同じ判定・支払いで行き先が持ち主のトラッシュ（BS21-X04 Lv3）。moveSoulCore=ソウルコアそのものをトラッシュへ置く（通常コア不可。from:"self"＝発生源上、"ownSpirit"＝自分のスピリット上）。millSelfDeck=自分のデッキを上からN枚破棄（N枚未満・破棄制限でN枚破棄できないときは不可：COST_MODEL。BS36-XX01）。moveKourinOrigin=このスピリットの煌臨元カードを破棄（BS41-RV008-3）／手札のカードをこのスピリットの煌臨元カードとして追加（BS43-X01-2。判定は moveKourinOriginAddPayable）
                    | { grandwalkerDomainCoresToTrash: { name: string; count: number } } // 指定名の自分の創界神ネクサスのコアをトラッシュに置き、その【神域】をコアをボイドに置いたものとして発揮する（FP18-1・LM18-06・Q19012）
                    | { excludeOwnFieldMagics: number } // 自分のフィールドにあるマジックカードN枚をゲームから除外（どのN枚かは持ち主が選ぶ。BS49-X05・Q7858〜Q7867）
                    | { excludeOwnTrash: { pick: CardPick; count: number } } // 自分のトラッシュの pick に合うカード count 枚をゲームから除外する（選ぶのは持ち主。FW1-23 SD51-CP01）
                    | { exhaustOwnGrandwalker: { name: string } } // 指定名の回復状態の自分の創界神ネクサス1つを疲労（複数なら持ち主が選ぶ。BS50-X03）
                    | { discardOwnTegamoto: { pick: CardPick; count: number } } // C13B-15（CB13-X03）：自分の手元の pick に合うカード count 枚を破棄する
            }
      ))
    | {
          id: string
          kind: "magicNegatePayByNexusGrant" // 【氷壁】の支払いを自分のネクサス1つの疲労で代替できる
          levels: number[] | null
          turn?: "own" | "opponent"
      }
    | {
          id: string
          kind: "magicNegateTurnOverrideGrant"
          levels: number[] | null
          turn: "own" | "opponent"
          lentOnly?: boolean
      }
    | {
          id: string
          kind: "magicAs" // N3（BS32-040 雪ガール・BS32-042 琵琶剣士ぼくぼく）：手札・手元・デッキ・トラッシュ・オープン中にあるこのスピリットカードをマジックカードとしても扱う（フィールド上は対象外）。読み手は shared/rules/magicAs.ts の isMagicCard
          levels: null
      }
    | {
          id: string
          kind: "magicAsGrant" // N3 付与形（BS32-X05-1 妖戒大将カシャネコ・イクサ）：指定系統を持つ自分のスピリットカードをマジックカードとしても扱い、仮想フラッシュ効果を与える（フィールド上は対象外）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          families: string[]
          magicEffect: { timing: "flash"; action: EffectAction }
      }
    | {
          id: string
          kind: "magicBuffBonus"
          levels: number[] | null
          turn?: "own" | "opponent"
          // 実装が常にstate.phase==="attack"を要求するため、『自分のアタックステップ』はturn:"own"で表す
          target: "self" | "ownOthers" | "ownAll" // ownOthers=発生源以外の持ち主の緑スピリット
          colorFilter?: Color
          amountBonus: number
          battleOnly?: true // 『アタック時』『ブロック時』など効果文に期間が書かれていないBP+はバトルの間だけ（バトル終了で消える）。省略時はターン終了時まで
      }
    | ({
          id: string
          kind: "magicRestriction"
          keyword?: Keyword // 【闇奥義・天獄】等のキーワード見出し（BS44-X06）
          levels: number[] | null
          whileCombined?: WhileCombined
          maxCost?: number | AuraCounter // restriction:"costLimitAll"専用：カード記載のコスト（軽減前）がこの値以下のマジックを使用できなくする（AuraCounter 指定時は参照のたびに持ち主基準で数える。BS37-X06）
          colors?: Color[] // restriction:"colorBanAll"専用：使用できない色
          notOnlyColor?: Color // restriction:"colorBanAll"専用：「青以外の」＝この色1色だけのマジックのほかを使用できなくする（この色を含む多色も使えない。Q8271）（F24・BS35-065-2）
          opponentOnly?: true // restriction:"costLimitAll"／"colorBanAll"用：発生源の持ち主の相手だけに効かせる（F24・BS35-065-2・072-2）
          fromHandOnly?: true // restriction:"costLimitAll"／"colorBanAll"用：手札からの使用だけに効かせる（F24・BS35-065-2・072-2）
          condition?: AuraCondition // 発生源が有効になる盤面条件（F24・BS35-065-2）
          lentOnly?: true // lendSelfThisTurn で貸した仮想発生源からのみ有効（F24・BS35-072-2）
          requireOwnKeyword?: Keyword // 指定時、持ち主のフィールドにこのキーワードを持つスピリットがいる間のみ有効
          requireOwnFamily?: FamilyFilter // 指定時、持ち主のフィールドにこの系統を持つスピリットがいる間のみ有効（アルティメットは「スピリット」に数えない）
          phase?: Phase
          turn?: "own" | "opponent" // 指定時、持ち主がturnPlayerのとき(own)／でないとき(opponent)のみ有効
      } & (
          | {
                restriction: "banAll" // 手札からのマジック（alsoAccel:true なら【アクセル】も、accelOnly:true なら【アクセル】のみ）使用を全面禁止（CB01 FC1-5c・CB01-046-3 Q12863／FC2-8b・CB02-046-1・CB02-051-2/3）
                alsoAccel: boolean
                accelOnly?: true // true＝手札の【アクセル】使用のみ禁止（通常のマジックカードは使用可。FC2-8b）
                opponentOnly?: true // 省略＝お互い／true＝発生源の持ち主から見た相手のみ
                fromHandOnly: true
                countsBurst?: never
            }
          | {
                restriction: "oncePerTurnAll" // お互い、ターンに1回しかマジック（alsoAccel:true なら【アクセル】も合わせて）を使えない（プレイヤー制限：手札耐性では防げない Q12118）
                alsoAccel: boolean // true＝マジックと【アクセル】を合わせてターンに1回（BSC30-005）／false＝マジックだけ（BS03-079・BS04-074・BS11-045）
                countsBurst: boolean // true＝マジックのバースト効果の発揮も1回に数え、1回使用後は発揮できない（Q3029・Q3030：BS03-079・BS04-074・BS11-045）／false＝バーストは数えない（Q19924：BSC30-005）
            }
          | {
                restriction:
                    | "oncePerTurnOpponent" // 相手は、ターンに1回しかマジックカードを使用できない（バーストの発動は「使用」ではない Q19924）
                    | "noReductionOpponent" // 相手は、マジック使用時に軽減シンボルによるコスト軽減ができない
                    | "noReductionOpponentNexus" // 相手は、ネクサス配置時に軽減シンボルによるコスト軽減ができない
                    | "noReductionOpponentAll" // 相手は、すべてのカードの使用・召喚・配置時に軽減シンボルによるコスト軽減ができない（BS44-X06【闇奥義・天獄】）
                    | "colorLockOpponent" // 相手は、自分（使用者）のフィールドのシンボルと同じ色を含まないマジックカードを使用できない
                    | "reserveOnlyOpponent" // 相手は、マジックのコストをすべてリザーブから支払わなければならない
                    | "noFreeCastOpponent" // 相手は、マジックの無償化を適用できない
                    | "costLimitAll" // お互い、maxCost以下のコストのマジックの効果を使用できない
                    | "noFlashAll" // お互い、マジックカードのフラッシュ効果を使用できない
                    | "trashColorLockOpponent" // 相手は、その相手自身のトラッシュにあるマジックカードと同じ色を含むマジックカードを使用できない
                    | "noFlashOpponent" // 相手は、マジックカードのフラッシュ効果を使用できない
                    | "noSpiritCoresOpponent" // 相手は、マジックのコストを支払うときスピリット上のコアでは支払えない
                    | "colorBanAll" // お互い、colors のいずれかの色のマジックカードを使用できない（BS19-066「お互い、緑/白/黄のマジックカードを使用できない」）
                alsoAccel?: never
                countsBurst?: never
            }
      ))
    | {
          id: string
          kind: "magicRepeatGrant" // 持ち主が使用したマジックの効果を解決後にもう1度だけ発揮する
          levels: number[] | null
          whileCombined?: WhileCombined
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: "selfInBattle" | { grandwalkers: GrandwalkerPick } // selfInBattle は magicFreeGrant と同じ。grandwalkers は grandwalkerSkillCoreRedirect と同じ
          pick?: CardPick // 使用したマジックカードの絞り込み（WS-8・BS48-081：系統「楽族」）
          oncePerBattle?: true
      }
