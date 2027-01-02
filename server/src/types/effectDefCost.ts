// 効果の定義のうち、コスト・軽減・支払い方を変えるもの
import type { AuraCondition, AuraCounter, CardPick, CardType, Color, EffectAction, EffectCounter, FamilyFilter, Keyword, Phase, ResolvedTargetFilter, TargetFilter, WhileCombined, BraveHostKind } from "../type"
import type { GrandwalkerPick } from "./grandwalkerAction"
import type { SoulCoreZoneCond } from "./soulCoreCond"

export type EffectDefCost =
    | {
          id: string
          kind: "reductionFill" // F52B-20（BS52-X08 Lv2【神域】）：指定条件のカードを召喚/配置/使用するとき、色・種別を問わず軽減シンボルを count 個満たす
          scope?: never
          levels: number[] | null
          on: ("summon" | "deploy" | "magic")[]
          pick: CardPick
          count: number
          uniqueByName: boolean // true＝〔重複不可〕（同名カードが複数あっても1枚分だけ）
      }
    | {
          id: string
          kind: "reductionFill" // F54B-10（BS54-021・BS55-011）：手札にあるこのカード自身の召喚時に、条件とタイミングを満たせば軽減シンボルを count 個満たす
          scope: "self"
          levels: null
          from: "hand"
          via: "soku" | "any" // "soku"＝【神速】での召喚時のみ（BS54-021）、"any"＝召喚方法不問（BS55-011）
          phaseTurn: { phase: Phase | "any"; turn: "own" | "opponent" | "both" }
          condition: AuraCondition
          count: number
      }
    | {
          id: string
          kind: "reductionFill" // F54A-12（BS54-TX01(A)）：指定条件（OR配列）のカードを召喚/配置/使用するとき、指定色の軽減シンボルだけを count 個満たす
          scope: "colored"
          levels: number[] | null
          targets: { on: ("summon" | "deploy" | "magic")[]; pick: CardPick }[]
          colors: Color[] // 満たせる軽減シンボルの色（他色や究極軽減は満たさない）
          count: number
          uniqueByName: boolean // true＝〔重複不可〕（同名カードが複数あっても1枚分だけ）
      }
    | {
          id: string
          kind: "reductionFill" // C13A-14（CB13-042）：場の発生源が、指定条件のカードを手札等から召喚/配置/使用するとき、軽減シンボルすべてを満たしたものとして扱う
          scope: "full"
          levels: number[] | null
          from: "hand" | "any"
          phaseTurn: { phase: Phase | "any"; turn: "own" | "opponent" | "both" }
          on: ("summon" | "deploy" | "magic")[]
          pick: CardPick
      }
    | ({
          id: string
          kind: "symbolWhenSummoning" // 自分が team／minCost に合うスピリットカードを召喚する時、このカードに color のシンボルを count 個（省略時1）追加する（shared/cost.ts の軽減計算で足す）
          on: ("summon" | "deploy" | "change" | "magic")[] // どのタイミングの軽減計算に効くか（必須。FCB06-5。magic＝マジックカード使用時：W49-11。deploy＝ネクサス配置時：PR19-8）
          levels: number[] | null
          whileCombined?: WhileCombined // ブレイヴの【合体中】（hostKinds・ability と一緒に書く。F5253-37・BS53-064）
          hostKinds?: readonly BraveHostKind[]
          count?: number
          perOwnFieldMagics?: CardPick // 自分のフィールドにある条件一致マジック1枚につき count 個ぶんの指定色軽減シンボルを満たす（W49-11：BS49-053・095）
          team?: string
          minCost?: number
          pick?: CardPick // 召喚するカードの絞り込み（cardType/family/cost/color/nameIncludes/team。shared/rules/level.ts の cardMatchesSummonPick）
          changePick?: CardPick // on に "change" を含み、召喚時と【チェンジ】使用時で対象条件が異なるときに指定する（FCB08-3・CB08-017-e2）
          condition?: { selfHasSoulCore: true } // 発生源自身に[ソウルコア]が置かれている間だけ有効（entryActive が判定）
          fromHandOnly?: true // 手札から召喚するときだけ追加する（BS31-062-1）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 指定のステップ・ターンでのみ有効（CB10-019・旧 ownMainStepOnly）
          opponentSpiritVanishedThisTurn?: true // このターンに相手のスピリットが消滅（維持コア割れ）していたときだけ有効（state.spiritVanishedThisTurn）
          toOwnSpiritsCost?: number // 追加先を「コストNの自分のスピリットすべて」にする。該当する個体ごとに count 個ぶん足す（召喚中の軽減計算にだけ効く）
          toOwnSpiritsFamily?: FamilyFilter // 追加先を「この系統を持つ自分のスピリットすべて」にする（toOwnSpiritsCost の系統版。BS24-085）
      } & (
          | {
                color: Color | "ultimate" | "summoned" | Color[] // Color[]＝追加するシンボル1つが、配列のどれか1色として使える（Q5060。BS28-037）。"ultimate"＝【スピリットソウル：究極】（BS39-017）
                addColors?: never
                mode?: "replace" | "alsoColors" // 省略時は追加。replace＝このカードの元のシンボルを color×count に置き換える（BS42-038）。alsoColors＝このカードの元のシンボル1つずつを color の色としても扱う（総数は増えない。BS42-081）
            }
          | {
                addColors: Color[] // 配列の各色を count 個（省略時1）ずつ追加する（例: ["red", "purple"]＝赤1と紫1の計2シンボル。FCB08-3・CB08-017-e2）
                color?: never
                mode?: never
            }
      ) & (
          | {
                alsoToOwnName: string // 追加先を発生源自身＋自分のカード名:alsoToOwnName すべてにする（BS44-079-3。個体ごとに count 個ぶん足す）
                mode?: never
                toOwnSpiritsCost?: never
                toOwnSpiritsFamily?: never
                perOwnFieldMagics?: never
            }
          | { alsoToOwnName?: never }
      ))
    | {
          id: string
          kind: "symbolWhenSummoningSelf" // このカード自身が召喚されるとき、条件に合う自分の場のカードすべてに指定色のシンボルを追加する（BS45-X02・BS50-036）
          levels: null
          fromHandOnly?: true // 手札から召喚するときだけ有効（BS50-036）
          color: Color
          count: number
          target: { cardType: "spirit"; nameContains: string } | { cardType: "spirit"; family: FamilyFilter }
      }
    | {
          id: string
          kind: "fchangeCostAs" // 手札のこのカードは、自分の【Fチェンジ】の召喚候補を判定する時、自分か相手のライフが anyLifeAtMost 以下なら cost としても扱う（summon.ts の候補判定）
          levels: null
          cost: number
          anyLifeAtMost: number
      }
    | {
          id: string
          kind: "sokuPaySourceGrant" // 発生源が場にある間、持ち主の【神速】（match:"shinsokuName" は効果名に「神速」を含む効果すべて）の召喚コストと置くコアをフィールドのコアからも支払えるようにする（基礎ルールはリザーブのみ）
          levels: number[] | null
          scope: "anyField" | "self" // anyField=フィールドのスピリット/ネクサスすべて／self=発生源自身の上のみ
          match: "soku" | "shinsokuName" // soku=【神速】のみ／shinsokuName=効果名に「神速」を含む効果（【神速】・《神速封印》・【ソウル神速】。BS39-062・Q22778）
          phase?: Phase // 指定時はこのステップ中のみ有効
          turn?: "own" // 指定時、持ち主がturnPlayerのときのみ有効（『自分のアタックステップ』）
          condition?: { selfHasSoulCore: true } // 発生源自身に[ソウルコア]が置かれている間だけ有効（F1。読みは entryActive の1か所）
      }
    | {
          id: string
          kind: "summonTrashCoreToFieldGrant" // F5253-29（BS53-029-e1・Q8346〜Q8349）：発生源が場にありレベル有効の間、持ち主が keywords のいずれかを持つカードを召喚するとき、召喚コストすべてを自分のトラッシュの[ソウルコア]以外のコアを to の自分の個体へ置くことでも支払える（混ぜ払い不可・軽減必須）
          levels: number[] | null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          keywords: Keyword[]
          to: ("spirit" | "grandwalker")[]
      }
    | {
          id: string
          kind: "effectCostExhaustDiscount" // 発生源が場にありレベル有効の間、持ち主の「team を持つカードの効果」の「Nコスト支払う」（pay の removeCores／起動の reserveToTrash）で、発生源を疲労させて amount コスト払ったものとして扱える（任意。〔重複不可〕＝1回の支払いにつき1つだけ）。カードの召喚・使用コストは対象外。効果による召喚の支払いは未対応
          levels: number[] | null
          team: string // 払う効果の発生源が持つチーム
          amount: number
      }
    | {
          id: string
          kind: "payAssistByExhaust" // 発生源（スピリット／ネクサス）が場にありレベル有効の間、持ち主のスピリットカードの召喚時、発生源自身を疲労させることを追加コストに、軽減後の残りコストからcostまでを支払ったものとして扱う
          levels: number[] | null
          cost: number // 肩代わりする召喚コストの上限
          phase?: Phase // 指定時はこのステップ中のみ有効
          via?: "shinsoku" | "any" | "magic" // 省略＝【神速】での召喚のときだけ。"any"＝通常の召喚でも。"magic"＝マジックカードの使用時（召喚では効かない。BS19-054）
          minBaseCost?: number // 召喚するカードの**印刷コスト**（軽減前）がこれ以上のときだけ
          summonedFamily?: string // 召喚するカードが印刷でこの系統を持つときだけ（手札のカードなので盤面の付与は見ない）
          summonedNameIncludes?: string | string[] // 召喚するカードの名前にこの文字列（配列時はいずれか）が入っているときだけ
          oncePerTurn?: true // 発生源1つにつきターンに1回（PlayerState.payAssistUsedThisTurn。同名を2枚置けば2回使える）
          onceScope?: "name" // oncePerTurn と併用。個体でなくプレイヤーごと・カード名ごとに1回（「この効果はターンに1回しか使えない」）
          exhaustTarget?: never
      }
    | {
          id: string
          kind: "payAssistByExhaust" // F46-24（BS46-079）：発生源が場にありレベル有効の間、持ち主が pick に合うカードを召喚するとき、exhaustTarget に合う自分の回復個体1体を疲労させることで、軽減後の残りコストから cost までを支払ったものとして扱う
          levels: number[] | null
          cost: number
          phase: Phase
          turn: "own" | "opponent" | "both"
          exhaustTarget: "ownSpiritOrUltimate"
          pick: CardPick
          via?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          id: string
          kind: "summonPayByNexusExhaustGrant" // 発生源が場にありレベル有効の間、持ち主が pick に合うカードを召喚するとき、回復状態の自分のネクサスを好きなだけ疲労させ、1つにつき costPerNexus コストを支払ったものとして扱える（軽減後の残りコスト超過不可・維持コアには充当不可。BS32-047-1）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          pick: CardPick
          costPerNexus: number
      }
    | {
          id: string
          kind: "summonPayOff" // 発生源が場にありレベル有効の間、持ち主が pick に合う手札のカードを召喚するとき、destroy の個体を破壊することを追加コストに、召喚コストを treatAs の形で払ったものとして扱える（任意。Summon アクションの payOffInstanceId で指定）。【合体時】は whileCombined
          levels: number[] | null
          pick: CardPick
          payBy?: "exhaust" // 省略＝破壊。exhaust は破壊でなく疲労（destroy:"self" のときだけ。回復状態の発生源だけが候補）
          destroy: "self" | "brave" // brave＝発生源に合体しているブレイヴ1つ
          treatAs: "braveCost" | "fullReduction" // braveCost＝軽減後の支払うコストから、破壊したブレイヴの印刷コストだけ引く（Q4478）。fullReduction＝軽減シンボルをすべて満たしたものとして軽減を計算する（Q4566）
          whileCombined?: WhileCombined
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | ({
          id: string
          kind: "summonPrelude" // 召喚コスト支払いの前に既存 EffectAction を1つ解決し、その結果で召喚するカードのコストを下げる（N3：BS39-023-1・BS39-040-1）
          action: EffectAction
          onFreeSummon: "ask" | "skip" // 効果による無償召喚（summonFreeFromHandIndex）で使うか（必須）
          reduceBy:
              | { kind: "perCount"; amount: number } // 解決で実際に動いた/破壊した対象1つにつき -amount（BS39-040-1）
              | { kind: "targetCost"; perCost: number; source: "exhausted" | "destroyed" } // 解決で実際に疲労させた／破壊した対象のコスト1につき -perCost（BS39-023-1・CB01-052-1）
              | { kind: "fixed"; amount: number } // 解決が成立したとき固定で -amount（BS43-RV004-1）
              | { kind: "setCost"; cost: number } // 解決が成立したとき召喚コストを cost にする（軽減前・costMod の setTo と同じ順）
      } & (
          // 手札/手元の召喚するカード自身の効果（levels は null 固定、pick・phaseTurn は持たない）
          | {
                scope: "self"
                levels: null
                fromHandOnly?: true // 「手札にあるこのカードを召喚するとき」（手元・トラッシュ・デッキからの召喚では働かない）
            }
          // 場の発生源が持ち主の召喚に掛ける効果（levels と pick 必須、phaseTurn・oncePerTurn は任意）
          | {
                scope: "field"
                levels: number[] | null
                pick: CardPick
                phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
                oncePerTurn?: never
                onceScope?: never
            }
          | {
                scope: "field"
                levels: number[] | null
                pick: CardPick
                phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
                oncePerTurn: true
                onceScope: "name"
            }
      ))
    | {
          id: string
          kind: "summonPrelude" // C13B-9（CB13-070 Lv2）：場の発生源を選んで使うことで、召喚するカードの軽減シンボルすべてを満たす（個体ごとターン1回：Q23847）
          scope: "field"
          levels: number[] | null
          pick: CardPick
          fromHandOnly: true
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition: AuraCondition
          action?: never
          onFreeSummon: "skip"
          reduceBy: { kind: "fillAllReduction" }
          oncePerTurn: true
          onceScope?: never // 個体ごとにターン1回（名前スコープでない）
      }
    | {
          id: string
          kind: "nexusCostMillPay" // 発生源が場にありレベル有効の間、持ち主はネクサスの配置コストを「コスト1につきデッキ上から1枚破棄」で支払える（コアは払えない）。
          // 全額コアか全額デッキ破棄かのどちらかを選ぶ
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "burstSetCost" // 発生源が場にありレベル有効の間、相手がバーストをセットするにはリザーブのコアreserveToTrash個をトラッシュに置かなければならない
          levels: number[] | null
          reserveToTrash: number
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // own/opponentは持ち主基準
      }
    | {
          id: string
          kind: "braveFreeSummonByCoreTrash" // 持ち主が手札/手元のブレイヴを召喚するとき、リザーブのコア1個をトラッシュに置くことでコストを支払わずに召喚できる（何回でも。その召喚の『このブレイヴの召喚時』は発揮されない）。維持コアは通常どおりリザーブから置く
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "summonNeedsCost" // このカード自身の召喚条件：minCostコスト以上支払わなければ召喚できない（軽減でminCost未満になる場合・効果によるコストなしの召喚・余分コストでの穴埋めは不可。Q20363・Q20364・Q20641・Q20642・Q20647）
          levels: null
          minCost: number // 必要な最小支払いコスト（必須。1コスト以上なら 1、2コスト以上なら 2）
      }
    | {
          id: string
          kind: "summonConditionIgnoreSelf" // オープンされたこのカードが召喚されるとき、召喚条件を無視する（F46-12・BS46-075・BS46-X07・Q19503・Q19511）。手札・手元・トラッシュ・バースト召喚では無視しない
          levels: null
          from: "revealed"
      }
    | {
          id: string
          kind: "accelNeedsCost" // このカード自身の【アクセル】使用制約：1コスト以上支払わなければ使えない（軽減で0になる場合・無償使用効果でも不可。BS43-018）
          levels: null
      }
    | {
          id: string
          kind: "noFreeSummon" // このカード自身の召喚条件：コストを支払わなければ召喚・配置できない。軽減で0になる通常の召喚は支払ったことになる＝成り立つ。「コストを支払わずに」の効果での召喚・配置が不可（summonNeedsCost は1コスト以上の読み）
          levels: null
      }
    | {
          id: string
          kind: "summonExtraDiscard" // このカード自身の召喚の追加コスト：手札のcardType（省略時は種別不問）のカードcount枚を破棄しなければ召喚できない
          levels: null
          count: number
          cardType?: CardType
          dest?: "exclude" // 「ゲームから除外しなければ」。破棄ではないので、手札が破棄されたときの誘発は起きない
      }
    | {
          id: string
          kind: "summonExtraExclude" // このカード自身の召喚の追加コスト：トラッシュのpickに合うカードcount枚をゲームから除外しなければ召喚できない（CB06-041 Q13349・Q13350）
          levels: null
          from: "trash"
          pick: CardPick
          count: number
      }
    | {
          id: string
          kind: "trashExcludeCountAs" // トラッシュにある間、自分の指定カード名の効果でpickに合うカードをゲームから除外するとき、そのカードをcountAs枚分としても扱う（CB08-021）
          levels: null
          zone: "trash"
          sourceName: string
          pick: CardPick
          countAs: number
      }
    | {
          id: string
          kind: "summonCostHandDiscardPay" // 発生源が場（このターンの仮想発生源）にある間、持ち主はスピリットの召喚コストを「コスト1につき手札1枚破棄」で支払える
          levels: null // 貸与専用（マジックがlendSelfThisTurnで自分を貸す）。仮想発生源はLv0なのでnull固定
      }
    | {
          id: string
          kind: "costMod" // 加算：軽減後コストにamountを足す
          levels: number[] | null
          whileCombined?: WhileCombined // 【合体中】効果用（F5054-17・SD53-010-3）
          uniqueByName?: true // 〔重複不可〕：同名の発生源が複数あっても1枚分だけ加算（F5054-17・SD53-010-3）
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurnで貸したもの）からのみ有効（BSC23-049-1）
          mode?: undefined // 置換は下のmode:"set"側の枝。ここでsetを書けないようにして両者を排他にする
          amount: number // 軽減後コストに加算する量（amountCounter指定時はamount×カウンタ値）
          amountCounter?: EffectCounter // 指定時、amountはカウンタ1につきの増分にする
          beforeReduction?: true // 指定時、この加算は軽減の前に総コストへ足す
          colorFilter?: Color | Color[] // 対象カードの色（配列＝OR。省略時は色不問。両陣営に効く）
          notOnlyColor?: Color // 「紫以外の」＝この色1色だけのカードは対象外（この色を含む多色は対象。Q8271）
          familyFilter?: FamilyFilter // 対象カードが持つ系統（配列＝OR。置換の枝と同じ判定）
          cardType?: CardType // 対象カードの種別
          cardTypes?: CardType[] // cardType の複数版（どれかに一致）。Q4338：コストは印刷のコストで見る
          magicAsSpiritOnly?: true // マジックカードとしても扱うスピリットカード（kind:"magicAs" 持ち）だけ（BS43-051-1・Q6967）
          scope?: "self" // 指定時は「手札にあるこのカード自身」の効果（置換の枝と同じ）
          asSurcharge?: true // 余分のコストとして扱う：軽減の後に足し、「コストを支払わずに」の召喚でも払う（COST_MODEL §11。summonSurcharge が読む）
          alsoAccel?: true // cardType:"magic" と併用。【アクセル】の使用時にも同じ加算を掛ける（asSurcharge:true は余分コスト F48-14・BS48-094、通常加算は手札耐性を尊重 F5054-17・SD53-010/015・Q21672・Q26649）
          effectSummonOnly?: true // 効果による召喚だけ（通常召喚には掛からない）
          hasTrigger?: "onSummon" // 対象カードが『このスピリット/アルティメットの召喚時』の誘発効果を持つものだけ（BS51-073-2。Q8115。判定は cardPick の hasTriggeredEffect）
          fromHandOnly?: true // 「手札にある」カードだけ（トラッシュ・デッキから使うカードには効かない。BS31-059-2）
          zones?: ("hand" | "tegamoto" | "deck" | "trash" | "revealed")[] // 加算が効くゾーン。未指定は全ゾーン（従来どおり。BSC23-049-1）
          costIn?: number[] // 対象カードの印刷のコストがこの一覧のどれか
          minOriginalCost?: number // 対象カードの印刷のコストがこの値以上（SD33-010）
          side?: "opponent" | "own" // 指定時は「発生源の持ち主から見て相手／自分」のカードのみに適用
          cardName?: string // 対象カードのカード名（完全一致）。手札以外からの召喚は区別しない（BS23-046の簡略化）
          keywordFilter?: Keyword // 対象カードが静的に持つキーワード（手札のカードはLv表記を問わず印刷キーワードで見る。BS24-014）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 持ち主基準のステップ・turn条件
          turn?: "own" | "opponent" // phaseTurnと違いステップを問わないturn限定
          whileAttacking?: true // 発生源がアタックしている間だけ有効（F51-9・BS51-022）
          condition?:
              | { ownFamilyCountAtLeast: { family: FamilyFilter; count: number } } // フィールドに指定系統がcount体以上
              | { opponentFieldColorsAtLeast: number } // 相手フィールドの色の種類数がこれ以上
              | { soulCoreIn: SoulCoreZoneCond } // [ソウルコア]が指定の場所にある間だけ（#1553）
              | { selfHasSoulCore: true } // 発生源自身に[ソウルコア]が置かれている間だけ（F25・BS35-083-2）
              | { grandwalkers: GrandwalkerPick } // 創界神の条件。発生源が合体中のブレイヴなら合体先の創界神を self と見る（BS50-079）
              | { ownAttackerMatches: TargetFilter } // 絞り込みに合う自分のスピリット/アルティメットがアタックしている間だけ（F48-14・BS48-094）
      }
    | {
          id: string
          // 置換：使用コストをsetToにする。
          // effectiveCostは「置換→costMod加算」の順で適用し、置換が効くときは軽減シンボルを一切適用しない（原文の値をそのまま使う）。
          // 加算側のフィールド（colorFilter/cardType/side/phaseTurn/condition）はここには書けない（costSetOverrideが読まないため型で塞いである）。
          // costSetOverrideはeffectSources(board, usingPid)＝自分の発生源しか見ないため、「相手のカードのコストを◯にする」は構造上表現できない
          kind: "costMod"
          levels: number[] | null
          lentOnly?: boolean
          mode: "set"
          setTo: number // 置換後のコスト値（2026-07-26に旧amountから改名。「+5」と読み違えないため）。setToCounter指定時は無視される
          setToCounter?: "ownLife" // 指定時はsetToでなく、その時点の値を置換後のコストにする
          familyFilter?: FamilyFilter // 対象カードが持つ系統
          colorFilter?: Color // 対象カードの色
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 持ち主基準のステップ・turn条件
          fromHandOnly?: true // 「手札にある」カードの召喚だけ（トラッシュ・デッキからの召喚には効かない）
          zones?: ("hand" | "tegamoto" | "deck" | "trash" | "revealed")[] // 置き換えが効くゾーン。未指定は全ゾーン（従来どおり）。BS30-005-1（Q5196：デッキからオープンされた札もコスト4で召喚できる）。"hand"／"trash" はその場所にある間の置換で、読みは shared/cost.ts の zoneCardCostAs 1か所（召喚コストだけでなく、その場所にある間のコストを見る判定すべて。F6・BS31-095-2）
          keywordFilter?: Keyword // 対象カードが静的に持つキーワード
          costFilter?: { max?: number; min?: number } // 対象カードの元コストの範囲
          nameContains?: string // 対象カードのカード名にこの文字列を含むもののみ
          cardName?: string // 対象カードのカード名（完全一致。加算側の同名軸と同じ判定）
          cardTypeFilter?: CardType // 対象カードの種別
          scope?: "self" // 指定時は「手札にあるこのカード自身」の効果
          anyZone?: true // scope:"self" 限定。「手札にある」と書かれていない「このカードは、召喚するときコスト◯として扱う」（BSC17-X02-2）：効果による召喚（トラッシュ・デッキ等から）でも効く
          condition?: { soulCoreIn: SoulCoreZoneCond } | { ownNexusAtLeast: number } | { grandwalkers: GrandwalkerPick } | { ownLifeAtMost: number } | { ownTrashFamilyCountAtLeast: { family: FamilyFilter; count: number } } | { ownBurstSet: boolean } | { opponentSpiritCostAtMost: number } | { ownNoSpirit: true } | { ownUltimateAtLeast: number; color?: Color } | { ownFamilyCountAtLeast: { family: FamilyFilter; count: number } } | { ownColorSpiritsAtLeast: { color: Color; count: number } } | { ownSpiritWithColorOtherThan: Color } | { ownFieldNameAtLeast: { nameContains?: string; nameIs?: string; count: number } } | { ownFieldHasNames: string[] } | { ownAttackerMatches: TargetFilter } | { keywordSpirit: { side: "own" | "opponent" | "both"; keyword: Keyword } } | { deckCount: { whose: "own" | "opponent"; atMost: number; atLeast?: number } | { whose: "own" | "opponent"; atLeast: number; atMost?: number } } | { ownFieldMagics: CardPick } | { opponentFieldMagics: CardPick } | { count: AuraCounter; atLeast: number; atMost?: never } | { count: AuraCounter; atMost: number; atLeast?: number } // opponentSpiritCostAtMost＝相手のフィールドにコストがこれ以下のスピリットがいるときのみ有効／ownNoSpirit＝自分のスピリットがいないときのみ有効（26RBS03-017/037）。ownLifeAtMost＝ライフがこれ以下のときのみ有効。ownUltimateAtLeast＝自分のアルティメットがこれ以上いる間だけ有効（アルティメットはスピリットの数に入らない。ULTIMATE_PLAN B1・B7。BS24-010）。color を付けるとその色のアルティメットだけを数える（BS25-007）。ownColorSpiritsAtLeast＝指定色の自分のスピリットがcount体以上いる間だけ有効（色で判定し、シンボル追加だけでは数えない。reductionGrant の同名軸と同じ数え方。BS30-020-1）。ownSpiritWithColorOtherThan＝指定色でない色を持つ自分のスピリットがいる間だけ有効（指定色を含む多色も数える。Q5349。BS31-XX02-1）。ownFieldNameAtLeast＝カード名に nameContains を含む（nameIs は完全一致）自分のスピリットが count 体以上いる間だけ有効（名前扱い込み・待機状態も数える・アルティメットは数えない。F29。BSC19-012-1）。ownFieldHasNames＝指定カード名の自分のスピリットがそれぞれ1体以上いる間だけ有効（数え方は ownFieldNameAtLeast と同じ。SJ15-05-2）。ownAttackerMatches＝自分のアタック中スピリットが条件に合う間だけ有効（AuraCondition の同名軸を共用。BS39-077）。keywordSpirit＝指定陣営のフィールドに指定キーワードを持つスピリットがいる間だけ有効（BS44-035）。deckCount＝指定陣営のデッキ枚数条件（atMost/atLeast のどちらか必須。CB07-047・FCB07-9）。ownFieldMagics／opponentFieldMagics＝自分／相手のフィールドに置かれているマジックカードの中に条件に合うものがある間だけ有効（FCB08-5・CB08-022/023/024/028/030/067・Q13625・F50-3・BS50-023）
          // scope:"self"用：発生源の持ち主のネクサス数がこれ以上のときのみ有効。ownBurstSet＝バーストセット中(true)／未セット(false)のみ有効
          // ownTrashFamilyCountAtLeast＝トラッシュにある指定系統（配列＝OR）のスピリットカード枚数がcount以上のときのみ有効
      }
    | {
          id: string
          kind: "costMod" // 置換（総コスト＋軽減シンボルをまとめて置き換える。BS42-X02-2 の accelCostMod と同じ形。BS43-RV025-1）
          levels: number[] | null
          mode: "replace"
          cost: number // 置換後の総コスト
          reduction: Color[] // 置換後の軽減シンボル
          cardTypeFilter?: CardType // 対象カードの種別
          fromHandOnly?: true // 手札にあるカードだけ
          zones?: ("hand" | "tegamoto" | "deck" | "trash" | "revealed")[] // 置き換えが効くゾーン
          nameContains?: string // 対象カードのカード名にこの文字列を含むもののみ（G34-11）
          lentOnly?: true // 仮想発生源（lendSelfThisTurn で貸したもの）からのみ有効（G34-11）
      }
    | {
          id: string
          kind: "tenshoSelfCostBonus" // 持ち主が【転召】を持つスピリットカードを召喚するとき、このスピリット自身のコストを+amountとして扱う。
          // 【転召】は「コストN以上の自分のスピリット1体」を生贄に要求するため、これがあると本来コストの足りない自身も生贄に選べる。
          // 効くのは転召の生贄判定だけで、召喚コストやinstAllCosts一般には影響しない
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          amount: number
          target?: "ownAll" // 省略時は「このカード自身」（従来＝グングニル）。"ownAll"指定時は持ち主のスピリットすべてが対象
          familyFilter?: FamilyFilter // target:"ownAll"用。指定系統（配列＝OR）を持つスピリットのみ
      }
    | ({
          id: string
          kind: "levelCostMod" // 発生源が場にありレベル有効の間、対象スピリット／ネクサスすべての「Lvコスト」（各レベルに必要なコア数）を変更する。
          // Lv1のコストも上がるので、コアが足りなくなった個体は維持コア割れで消滅する（2026-08-14確認。BS09-017蛇凰神バァラル）
          levels: number[] | null
          kinds?: ("spirit" | "ultimate")[] // 対象の種類（省くと ["spirit"]。target が opponentNexusesAll のときは無視。BS41-RV004-4 は ["spirit", "ultimate"]）
          familyFilter?: FamilyFilter // 指定時はこの系統（配列＝OR）を持つスピリットのみ（F7。BSC17-X02-3）
          name?: string // 指定時はこのカード名と完全一致する対象のみ（BS44-073「カード名：「創界神アポローン」」。Q636）
          nameContains?: string // 指定時はこの文字列をカード名に含む（nameAsGrant 込み）スピリットのみ（CB01 FC1-5e・CB01-054-2）
          nameExcludes?: string[] // 指定時はこれらとカード名が一致する（nameAsGrant 込み）対象を除く（CB06-039「『アークオルフェノク』以外の」）
          costIn?: number[] // 対象をこのコストのスピリットに限る（BS32-X02-2 の 0/2/4/7）。場の個体は instAllCosts、召喚・配置で置くコア数は印刷コストで見る（述語は shared/rules/summonLevelCost.ts の levelCostModCostIn 1か所）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 指定時はそのステップ・ターン中のみ有効（BS45-089 Lv2）
          condition?: { soulCoreIn: SoulCoreZoneCond } | { selfHasSoulCore: true } // [ソウルコア]が指定の場所にある間だけ（F5。BS31-017-2）／発生源に[ソウルコア]が置かれている間だけ（BS32-X02-2）。読みはどちらも entryActive 1か所
      } & (
          | {
                target: "ownAll" | "opponentAll" | "opponentNexusesAll" | "ownGrandwalkers" | "opponentGrandwalkers" | "self" // opponentNexusesAll=対象がスピリットでなく相手のネクサスすべて。ownGrandwalkers=自分の創界神ネクサスすべて（BS44-073・Q636）。opponentGrandwalkers=相手の創界神ネクサスすべて（BS46-X08・Q19529）。self=F44-7（BS44-020）発生源自身のみ（召喚時コア計算には効かない Q7182）
                excludeSelf?: never
            }
          | {
                target: "ownAll"
                excludeSelf: true // 発生源自身を除く（同名の別個体は対象に含む。F54B-7・BS54-017・Q8495）
            }
      ) & (
          | {
                color?: Color // 指定時はこの色を持つスピリットのみ（P16-06-2・BS40-068-2）
                onlyColor?: never
            }
          | {
                color?: never
                onlyColor: Color // 指定時はこの1色だけのスピリットのみ（多色不可。F54B-7・BS54-017）
            }
      ) & (
          | {
                amount: number // 各Lv（または targetLevels のLv）のコストへの増減値（負は軽減）
                targetLevels: "all" | number[] // どのLvのコストに効くか（"all"＝全Lv、配列＝指定したLvのみ。省略不可。F21・BS40-068-2）
                minCost?: number // 下限（負の amount で 0 未満・1 未満にしないとき。BS40-068-2「ただし、Lvコストは0にならない」は 1。Q22795）
                setLevel?: never
                setLv1?: never
            }
          | {
                setLevel: { level: number; value: number } // 指定した Lv のコストを value にする（P16-06-2「Lv2コストを2にする」）。ほかの Lvコスト増減では変わらず、Lv1コストの方が大きいときは Lv1コストまで上がる（Q24386）
                amount?: never
                targetLevels?: never
                minCost?: never
                setLv1?: never
            }
          | {
                setLv1: { value: number; lock: true } // 最低Lvのコストを value に固定し、他の Lvコスト増減（amount・levelCostUp）では変えない（F7。「この効果以外でLv1コストは変更されない」。BSC17-X02-3。Q19620・Q19621）
                amount?: never
                targetLevels?: never
                minCost?: never
                setLevel?: never
            }
      ))
    | {
          id: string
          kind: "grandwalkerSkillCostSet" // 自分の創界神ネクサスの指定Lvの【神技：from】を【神技：to】に変更する（BS44-075-3。Q22843：Lvの維持コア自体は変わらない）。読むのは shared/rules/grandwalker.ts の grandwalkerSkillCost 1か所だけ
          levels: number[] | null
          name: string // 対象の創界神ネクサスのカード名（完全一致。必須）
          level: number // 対象の【神技】のLv（必須）
          from: number // 変更前の印刷された必要数（必須）
          to: number // 変更後の必要数（必須）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // ステップ限定（省略時は限定なし。G47-24・BS47-X07）
          oncePerTurn?: true // ターンに1回（そのターン最初の【神技】発揮時に必ず消費。G47-24・BS47-X07・Q22946）
          selfOnly?: true // 発生源の創界神ネクサス自身だけ（「このネクサスの【神技：4】」。G47-24・BS47-X07）
      }
    | {
          id: string
          kind: "grandwalkerSkillCostMod" // 自分または相手の創界神ネクサス（合体中の神話ブレイヴ含む）の【神技】（includeTenshin時は【転神】も）のボイドに置くコア数を delta 増減する（下限0。BS45-090 Lv2 Q22876・BS46-X08 Lv4 Q19516〜19528・BS49-086 Lv2 Q22988〜22990）。読むのは shared/rules/grandwalker.ts の grandwalkerSkillCost 1か所だけ
          levels: number[] | null
          side?: "own" | "opponent" // 省略時は "own"。"opponent" は相手の創界神ネクサスすべて（G45-22・BS46-X08）
          name?: string // 対象の創界神ネクサスのカード名（完全一致。省略時はすべて）
          colors?: Color[] // 対象の創界神ネクサスの色（合体中のブレイヴの色も含む instColors のいずれかが一致。省略時は色不問。WSB-13・BS49-086）
          condition?: AuraCondition // 発動条件（省略時は常時。WSB-13・BS49-086「自分の創界神アレスがある間」）
          includeTenshin?: true // 【転神】で指定されたコアの数にも効かせる（省略時は【神技】のみ。WSB-13・BS49-086）
          delta: number // 増減値（例: -1, +3。必須）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // ステップ限定（省略時は限定なし）
          whileCombined?: true // ブレイヴの【合体中】（hostKinds・ability と一緒に書く）
          hostKinds?: readonly BraveHostKind[]
          hostOnly?: true // 発生源のブレイヴの合体先の創界神ネクサスだけ（side:"own" のみ）
          min?: number // この効果で下げられる下限（side:"own" のみ。もとから下回る数は上げない）
      }
    | {
          id: string
          kind: "alsoCostGrant" // 発生源が場にありレベル有効の間、持ち主のスピリットすべてを「コストNのスピリットとしても扱う」
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          target: "ownAll"
          cost?: number // 「このコストとしても扱う」値
          costs?: number[] // 複数の値を同時に与える
          whenDestroyedOnly?: true // 指定時は破壊されたときの判定にだけ効く（【不死】の引き金コスト判定だけが読む）。
          // 効果文が場面を限っているため常時のalsoCostsContinuous（コスト参照の効果すべてに効く）とは別の置き場にする（2026-09-02確認。BS11-064 Lv1）
          plus?: number // 指定時は固定値ではなく「元のコスト+plus」として扱う。
          // 目的は【転召：コスト◯以上】の条件を満たしやすくすること（2026-08-16確認。docs/design/SD02_PLAN.md §1）
          familyFilter?: FamilyFilter // 指定時はこの系統（配列＝OR）を持つスピリットのみ
          combinedOnly?: true // 合体スピリットのみ対象
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurnで貸したもの）からのみ有効
      }
    | {
          id: string
          kind: "reductionGrant" // 発生源が場にありレベル有効の間、条件成立時に対象カード種別/色の使用コストへ軽減シンボルを付与する
          levels: number[] | null
          cardType?: CardType // 対象カード種別（省略時は種別不問）
          cardColor?: Color // 対象カードの色（省略時は色不問）
          keywordFilter?: Keyword // 対象手札カードがこのキーワードを静的に持つ場合のみ付与
          familyFilter?: FamilyFilter // 対象カードが持つ系統（カード静的なfamilyのみ）。配列＝OR
          selfOnly?: true // 対象を発生源自身のカード（手札にあるこのカード）だけに絞る
          zone?: "hand" | "trash" // 付与対象カードのあるゾーン（省略時はゾーン不問）。コスト計算時のゾーンと一致するときだけ付与する（BS11-013グラシャハウンド：トラッシュの【不死】のみが対象で、手札召喚には効かない。#777）
          symbolCountFromFamily?: FamilyFilter // symbolsを固定1組ではなく、持ち主のフィールドの指定系統（配列＝OR）のスピリット数ぶん繰り返し付与する
          symbols: Color[] // 与える軽減シンボル（symbolCountFromFamily指定時は先頭の1色を繰り返す）
          vanillaFilter?: true // 指定時は対象カードが効果の記述を持たない（バニラ）ときのみ付与
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurnで貸したもの）からのみ有効
          phase?: Phase // 指定時はこのステップ中のみ有効
          turn?: "own" | "opponent" // phaseと併用: 指定時、持ち主がturnPlayerのとき(own)／でないとき(opponent)のみ有効
          condition?:
              | { ownColorTotalAtLeast: { color: Color; count: number } } // スピリット+ネクサス合計が指定色でcount以上
              | { ownColorSpiritsAtLeast: { color: Color; count: number } } // 指定色スピリットがcount体以上
              | { opponentFieldColorsAtLeast: number; spiritsOnly?: true } // 相手フィールドの色の種類数がこれ以上
              | { opponentBurstSet: boolean } // 相手がバーストをセットしている(false=していない)間だけ付与（BS25-078-1）
      }
    | {
          id: string
          kind: "reductionAlsoColor" // 持ち主の手札の対象カードの軽減シンボルすべてを、印刷の色のまま color としても数える（追加。赤の軽減も残る：BS22 Q22534）
          levels: number[] | null
          color?: Color | "ultimate" // "ultimate"＝[極]（アルティメットのシンボルで満たす枠。BS25-064 Q22588）
          fromSymbol?: Color // この色の軽減シンボルだけを color としても扱う（「軽減シンボル[赤]1つを」。BS25-064）
          limitPerSource?: 1 // 指定時はこの発生源1つにつき対象カードの軽減シンボルのうち1つだけを color としても扱う（「[赤]1つを[極]としても扱う」。BS25-064。複数の発生源は加算）
          colors?: Color[] // scope:"self" のとき複数色を1エントリで書く
          scope?: "self" // 手札のこのカード自身の軽減シンボルに効く（場に無くても発揮。selfOnly の reductionGrant と同じ扱い）
          accelAlso?: true // scope:"self" 限定。「このカード/【アクセル】の軽減シンボルは〜としても扱う」（BS48-XX01。handAbilityEffectiveCost が読む）
          on?: ("summon" | "change" | "magic")[] // scope:"self" 限定。どのコストの軽減に効くか（省略時は召喚・マジック使用。F0911-26・CB09-XX01-1 は ["change"]、C17A-1・CB17-003 は ["summon", "magic"]）
          cardColor?: Color
          cardTypes?: CardType[]
          familyFilter?: FamilyFilter // 対象カードが持つ系統（配列＝OR。BS39-061-2）
          phase?: Phase
          turn?: "own" | "opponent"
      }
    | {
          id: string
          kind: "trashSymbolReduction" // 対象のカードは、フィールドのシンボルに加え自分のトラッシュにあるカードのシンボルでも召喚コストを軽減できる
          levels: number[] | null
          scope: "self" | "ownHand" // self=手札にあるこのカード自身にだけ効く／ownHand=持ち主の手札のカードに効く（092＝ネクサス）
          cardType?: CardType // scope:"ownHand"用の絞り込み（092＝spirit）
          cardColor?: Color // scope:"ownHand"用の絞り込み（092＝yellow）
          zones?: ("hand" | "tegamoto")[] // scope:"ownHand"用：対象のカードの置き場。書いたときは召喚・配置・マジックの使用のどれでも軽減する（CB15-CP04 Q23874）
          pick?: CardPick // zones と一緒に書く、対象のカードの絞り込み（CB15-CP04＝「仮面」と「導魔」を持つカード）
          trashCardTypes?: CardType[] // トラッシュのシンボルを数えるカード種別の絞り込み（BS45-063＝["nexus"]）
      }
    | {
          id: string
          kind: "exTrashReduction" // 《継召》等：トラッシュのEXシンボル持ちカードを除外することで、そのカードのシンボル数ぶん召喚コストを軽減できる。効果は「召喚しようとするこのカード自身」が持っているかで判定（手札以外＝トラッシュ等からコストを支払う召喚でも効く）。除外するカードはプレイヤーが召喚時に選ぶ（summon アクションの exReductionTrashIndices）。軽減の合計はこのカードの軽減シンボル数を超えない
          levels: number[] | null
      }
    | {
          id: string
          // 手札のこのカード自身の召喚コストの注記（shared/cost.ts の effectiveCost が読む）。
          // fullReduction＝軽減シンボルすべてを満たす（軽減シンボルの数だけ軽減。軽減できない状況では効かない）／
          // trashSymbols＝自分のトラッシュのシンボルでも軽減できる／
          // perOppReserveCore＝相手のリザーブのコア1個につき軽減シンボル1つを（色を問わず）満たせる（軽減シンボルの数が上限）／
          // perOwnFamilySpirit＝family を持つ自分のスピリット1体につきコストを per ずつ増減する（maxTotal が累計の上限。軽減の前に総コストへ足す）
          // perOwnCount＝自分のカウント1につきコストを per ずつ増減する（BS53-XX01-1。軽減の前に総コストへ足す）
          kind: "selfSummonCost"
          levels: null
          // setCost＝総コストを setTo にする（そこから軽減できる）。oncePerTurnName＝同じカード名でターンに1回（この注記で setTo になった状態で召喚したら1回。2026-10-10 ユーザー確認）
          // soulCoreToTrash＝フィールド／リザーブの[ソウルコア]をトラッシュに置くことでコストを支払わずに召喚できる（F47-12。BS47-050。Q7608：通常召喚）
          mode: "fullReduction" | "trashSymbols" | "perOppReserveCore" | "perOwnFamilySpirit" | "perOwnCount" | "perAllFieldCards" | "perOwnTrashCards" | "setCost" | "millDeckUpTo" | "soulCoreToTrash"
          side?: "own" | "both" // perAllFieldCards 用："both"＝お互いのフィールドにあるカードすべて（FCB08-24・CB08-XX01-1）
          from?: "hand" | "tegamoto" // 指定時はその領域から召喚するときだけ有効（BS37-023：手元／BS47-060：手札）
          effectSummonOnly?: true // 効果で召喚するときだけ有効（BS47-060「手札にあるこのカードを効果で召喚するとき、コスト2にする」。通常召喚・対象選択のコスト判定には効かない Q7620）
          viaSoryo?: true // 【操霊】で召喚する時だけ有効
          condition?:
              | { ownAttacksAtLeast: number }
              | { ownMagicUsedThisTurn: CardPick }
              | { ownTrashAllColor: Color }
              | { ownEffectDestroyedOwnSpirit: true }
              | { ownFieldNameAtLeast: { nameContains?: string; nameIs?: string; count: number } }
              | { ownInBattleMatches: TargetFilter }
              | { ownTrashCountAtLeast: { pick: CardPick; count: number } }
          setTo?: number
          oncePerTurnName?: true
          family?: FamilyFilter
          familyAll?: string[] // perOwnTrashCards 用：書いた系統をすべて持つカードのみ
          per?: number
          maxCount?: number
          maxTotal?: number
      }
    | {
          id: string
          kind: "selfSummonCost" // F54B-9（BS54-020）：自分の条件に合うネクサス（創界石含む）1つにつき手札のこのカードのコストを per ずつ増減（maxTotal 上限付き）
          levels: null
          mode: "perOwnNexus"
          from: "hand"
          nexusFilter: ResolvedTargetFilter
          per: number
          maxTotal: number
      }
    | {
          id: string
          kind: "optionalSummonCost" // 手札にあるこのカードはコスト setTo としても召喚できる（任意。本来のコストでの召喚と選べる。BS36 五賢龍帝 007/008/009/010/X01。Q5861〜Q5864）
          levels: null
          setTo: number
      }
    | {
          id: string
          kind: "optionalEffectSummonCost" // 自分が「手札/トラッシュにあるカードを召喚する」効果を発揮するとき、任意でこのカードをコスト setTo として扱える（候補のコスト条件判定・有償召喚コスト支払いの双方。通常のメインステップ召喚やオープン召喚では使えない。F55A-22・BS55-039）
          levels: null
          zones: ("hand" | "trash")[]
          setTo: number
      }
    | {
          id: string
          kind: "grantedOptionalSummonCost" // マジックが貸した仮想発生源（lendSelfThisTurn）が有効な間、持ち主の手札にある効果名に「神速」を含む効果を持つスピリットカードを、コスト setTo としても召喚できる（任意。BSC29-021。Q26205）
          // optionalSummonCost の「発生源の手札のカードが持つ」版。総コストの置換で、軽減はそのあとに効く（CONFIRMED_RULES 142行）。読みは shared/cost.ts の optionalSummonCosts の1か所
          levels: null
          setTo: number
      }
    | {
          id: string
          kind: "summonCostAllFor" // 発生源が場にありレベル有効の間、持ち主の手札にある cardName（完全一致）のカードを召喚するとき、任意で pay コストで召喚コストすべて（軽減・余分コスト込み）を支払える（F47-33。BSC32-007-2、Q12239：通常召喚でもそのカード自身の効果による召喚でも使える）。読みは shared/rules/summonCostAll.ts の1か所。方式は召喚操作の payAllCost で明示する
          levels: number[] | null
          cardName: string // 対象カードのカード名（完全一致。必須）
          pay: number // 召喚コストすべてとして支払う額（必須）
      }
    | {
          id: string
          kind: "soulCoreOnlyCast" // 「自分の◯シンボルがあれば[ソウルコア]だけで使用できる」（26系マジック32枚。2026-10-05ユーザー確定）: 自分のフィールドに color のシンボルが1つ以上あるなら、使用コスト全額をリザーブの[ソウルコア]1個だけで支払って使用できる（軽減シンボルは無関係。ソウルコアは支払いとしてトラッシュへ。リザーブに[ソウルコア]がなければこの道は使えない）。castMagic の useSoulCoreOnly で指定
          levels: null // 使用コストの性質でレベルの概念が無いため常にnull
          color: Color // 「自分の◯シンボル」の色
          symbolAs?: { family: string; color: Color } // 指定系統を持つ自分のスピリット/ネクサスのシンボルを color としても数える（このマジックをソウルマジックで使用できるかの判定のときだけ。26RDB01-060）
      }
    | {
          id: string
          kind: "selfCostAs" // 手札・トラッシュ・デッキ/オープン・手元・バースト・煌臨元カードで、このカード自身のコストを counter の値として扱う（BS41-CP04-1・SD41-RVX01-1）。合体時のブレイヴのコスト加算は通常どおり
          levels: null
          // 場に出ている間は本来のコストのまま（Q16923「フィールドのスピリットの間、コストは変わりません」・Q5350。BS41-CP04 は 2026-12-26 ユーザー確認）
          counter: "ownLife" | { fixed: number }
          // anyBraveOnField＝お互いの場にブレイヴ（合体中・スピリット状態とも）がある間（SD41-RVX01-1）。ownLifeAtMost＝自分のライフがこの数以下の間（SD44-006-1）
          condition?: { anyBraveOnField: true } | { ownLifeAtMost: number }
      }
    | {
          id: string
          kind: "costDelta" // 発生源が場にありレベル有効の間、対象スピリットのコストをamountだけ増減する（継続）。
          // ⚠️ 増減は置き換えであって追加ではない（tempCostDeltaと同じ。「コスト+3」したスピリットは「コスト3以下を破壊」にもう当たらない）。BS11-017 Lv2-3＝『自分のアタックステップ』コスト+3
          levels: number[] | null

          amount?: number // 増減量（setTo を書くときは省略）
          amountPerUnderCard?: number // 対象個体の下にあるカード1枚につきの増減量（BS27-009。amount の代わりに書く。コストは0未満にならない）
          amountCounter?: EffectCounter // 量を数で決める（amount × カウンタ値。発生源の持ち主基準で数え、対象ごとに変わる軸は使わない。刻印は continuous.ts。BS30-032-1・BS30-049-3）
          setTo?: number // 「コストNとして扱う」の置き換え（BS25-008）。複数が効いたら後から効いた発生源が上書き
          familyFilter?: FamilyFilter // target:"ownAll"用。指定系統（配列＝OR）を持つ対象のみ
          colorFilter?: Color // target:"ownAll"用。この色を持つ対象のみ（BS25-010「紫のアルティメットすべて」）
          kinds?: ("spirit" | "ultimate" | "nexus")[] // target:"ownAll"／"opponentAll"用。対象にする場の個体の種別。省略時はスピリットだけ（ULTIMATE_PLAN B1）。nexus は BSC20-019-3
          condition?: { selfHasSoulCore: true } | { soulCoreIn: SoulCoreZoneCond } // 発生源自身に[ソウルコア]が置かれている間だけ有効（entryActive が共通判定。BSC20-019-3）。soulCoreIn も entryActive（#1553）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 指定時はこのステップかつturn条件のときのみ有効
          whileCombined?: WhileCombined // 合体しているときだけ有効（BS30-058-2。continuous.ts の entryActive が見る）
          uncombinedOnly?: true // 対象を合体していない個体だけに絞る（BS30-X08-4。continuous.ts の costDelta 適用ループが見る）
          combinedOnly?: true // 対象を合体している個体だけに絞る（BS38-064-2。uncombinedOnly と併用しない）
          lentOnly?: true // 仮想発生源（lendSelfThisTurn でこのターンだけ貸したもの）からのみ有効。実在する発生源からは適用しない（BS25-010『このターンの間』。発生源が場を離れても残り、後から出た個体にも効く）
      } & (
          | {
                target: "ownAll" | "opponentAll"
                filter?: ResolvedTargetFilter
            }
          | {
                target: "self" | "braveHost"
                filter?: never
            }
      )
      // target: braveHost＝合体中のブレイヴから合体先全体へ（BS46-085）／opponentAll＝相手の場（BS26-X01-2）。
      // filter＝aura.filter と同名・同判定（matchesTarget）の対象絞り込み（「カード名に「ウルトラマン」を含む」。PB18-U04）。
      // self/braveHost は対象が決まっているので filter は書けない
    | {
          id: string
          kind: "triggerCounterFree" // 発生源の持ち主は、【トリガーカウンター】で使うカードをコストを支払わずに召喚・使用できる（通常の召喚・使用には効かない）
          levels: number[] | null
          cardType: "brave" | "magic"
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "magicFreeGrant" // 発生源の持ち主は、指定色のマジックカードをコストを支払わずに使用できる
          keyword?: Keyword // 効果の見出しに付くキーワードのラベル（【輝石奥義・地】BS43-CP03-e4）
          levels: number[] | null
          colorFilter?: Color // scope省略時にこの色のマジックのみ無償化（scope指定時は色不問なので省略する）
          typeTag?: string // 指定時はこのタイプタグ（【歌】等）を持つマジックのみ無償化する（F31-6・BSC31-033-1）
          hasBurst?: true // 指定時は【バースト】効果を持つマジックカードだけ無償化する
          scope?: "allMagicHandAndTegamoto" | "allMagicHand" | "allAccelHand" | "allMagicAndAccelHand" // 色を問わず、持ち主の手札/手元(tegamoto)または手札のみのマジックカード／【アクセル】を無償化（allAccelHand＝BS37-X05、allMagicAndAccelHand＝BS39-X05）
          summonInsteadOfTegamoto?: true // allAccelHand 等で無償使用した【アクセル】の使い終わりで、手元に置かずにコストを支払わずに召喚できる（BS37-X05）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: "selfInBattle" | "selfIsAttacking" | { selfHasSoulCore: true } // 指定時、条件を満たすときのみ有効（selfIsAttacking＝発生源自身がアタック中のときだけ。BSC25-031 一角魔神）
          maxCost?: number // 指定時は印刷コストがこの値以下のマジックカードだけ無償化する（F3435-29・SJ19-04「コスト5以下」）
          hostOnlyColorIgnoringBraves?: Color // 指定時は合体元自身がちょうどこの1色の間だけ有効（合体ブレイヴから与えられる色を除く。F3435-28・SJ19-04 黄枝。condition の selfIsAttacking と併記できるよう別欄）
          whileCombined?: WhileCombined
          whileKourin?: true // 【煌臨中】の間だけ有効（entryActive が判定。BS43-054-3）
          oncePerBattle?: true // 指定時、この発生源が無償化できるのは1バトルにつきマジック1枚だけ
          oncePerStep?: true // 指定時、この発生源が無償化できるのは1ステップにつきマジック1枚だけ（Q5344）
          trashCondition?: { ownTrashOnlySymbolColor: Color; ownTrashColorSymbolsAtLeast: { color: Color; count: number } } // 【輝石奥義・地】のトラッシュ条件（triggered の同名 condition と同じ形・同じ判定）。アタック宣言時ではなく、無償使用の可否を決める時点で見る（BS43-CP03-e4・Q7153）
          onUse?: EffectAction // この権利でコストを支払わずに使用したときの続き（BS43-CP03-e4「このターンの間、このスピリットはブロックされない」）。あえてコストを払って使ったときは解決しない。解決は magic/cast.ts の consumeOncePerBattleMagicFree の1か所
      }
    | {
          id: string
          kind: "accelCostMod" // 発生源の持ち主の手札の【アクセル】/【チェンジ】のコストを変える（delta＝総コスト増減、replace＝総コストと軽減シンボルをまとめて置き換える、fullReduction＝軽減シンボルすべてを満たす。BS37-077-2・BS42-X02-2・FCB06-1）
          keyword: "accel" | "change" // どのキーワードに効くか（必須）
          levels: number[] | null
          mode: "delta"
          scope?: never
          delta: number
          cardColor?: Color // 指定時はこの色を持つカードにのみ適用
          familyFilter?: FamilyFilter // 指定時はこの系統を持つカードにのみ適用
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileCombined?: WhileCombined
          heading?: "attack" // 『このスピリットのアタック時』：発生源（合体中はホスト）がアタックしている間だけ有効
      }
    | {
          id: string
          kind: "accelCostMod" // 手札のこのカード自身の【アクセル】/【チェンジ】の総コストを自分の手元の枚数に応じて増減する（F0911-17・CB09-061）
          keyword: "accel" | "change"
          levels: null
          mode: "delta"
          scope: "self"
          perOwnTegamoto: { each: number; max: number }
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "accelCostMod"
          keyword: "accel" | "change"
          levels: number[] | null
          mode: "replace"
          scope?: never
          cost: number
          reduction: Color[]
          nameContains?: string // 対象カードのカード名にこの文字列を含むもののみ（G34-11）
          cardTypeFilter?: CardType // 対象カードの種別（G34-11）
          zones?: ("hand" | "tegamoto")[] // 置き換えが効くゾーン。未指定は手札だけ（G34-11）
          lentOnly?: true // 仮想発生源（lendSelfThisTurn で貸したもの）からのみ有効（G34-11）
          cardColor?: Color // 指定時はこの色を持つカードにのみ適用
          familyFilter?: FamilyFilter // 指定時はこの系統を持つカードにのみ適用
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileCombined?: WhileCombined
          heading?: "attack"
      }
    | {
          id: string
          kind: "accelCostMod" // 手札のこのカード自身の【アクセル】/【チェンジ】の総コストと軽減シンボルを置き換える（CB06-006/007/008）
          keyword: "accel" | "change"
          levels: null
          mode: "replace"
          scope: "self"
          cost: number
          reduction: Color[]
          condition: { ownFieldNameAtLeast: { nameIs?: string; nameContains?: string; count: number } }
      }
    | {
          id: string
          kind: "accelCostMod" // 発生源の持ち主が使用する【アクセル】/【チェンジ】の軽減シンボルすべてを満たしたものとして扱う（CB06-004-2）
          keyword: "accel" | "change"
          levels: number[] | null
          mode: "fullReduction"
          cardColor?: Color
          familyFilter?: FamilyFilter
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileCombined?: WhileCombined
          heading?: "attack"
      }
    | {
          id: string
          kind: "magicSoulCoreOnlyGrant" // 発生源が場にありレベル有効の間、持ち主がマジックカードを使用するとき自分の[ソウルコア]1個（リザーブ／自フィールド）でコストすべてを支払える（余分コストは別。バーストの thenPay では読まない。PX15-05）
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "summonSoulCoreAsTwo" // 発生源が場にありレベル有効の間、持ち主が条件に合うスピリットカードの召喚コストを支払うとき、任意で[ソウルコア]1個を2コスト分として支払える（BS35-076 竜骸山脈。Q22731：支払うコストが1のときは効果を発揮せず1コストとして払える）
          levels: number[] | null
          cardType: "spirit"
          familyFilter?: FamilyFilter
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "trashSummonGrant" // 発生源が場にある間、持ち主は自分のトラッシュにある pick に合うカードを、召喚コストを通常どおり支払って召喚できる（F8。BS31-088-2）。道そのものは GameAction "summonFromTrash"（logic/trashSummon.ts）で、ここは「どのカードを・いつ・どんな支払い条件で」の付与だけを持つ
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 指定時はこのステップかつturn条件のときのみ有効（BS31-088-2 は自分のメインステップ）
          pick: CardPick // トラッシュのカードの絞り込み（cardType/family等。matchesPick で見る）
          payRequirement: "soulCore" // 召喚コストの支払いに[ソウルコア]を含めることが条件（判定は shared/cost.ts の soulCorePaymentError）
      }
    | {
          id: string
          kind: "flashSummonFromTrash" // トラッシュにあるこのカード自身を、phaseTurn のフラッシュタイミングで召喚コストを支払って召喚できる（N1。BSC20-006-1）。道そのものは GameAction "summonFromTrash"（logic/trashSummon.ts）を共用する
          flashEffect: boolean // 見出しに「フラッシュ」があるか（flashSummonFromHand.flashEffect と同じ。CB10-067 は見出し無しで false）
          levels: null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          ownBattler?: ResolvedTargetFilter // 指定時は、自分のバトルしているスピリット（アタック/ブロック両方）がこの絞り込みに合う間だけ有効（F1012-20）
          payRequirement: "soulCore" // 召喚コストの支払いに[ソウルコア]を含めることが条件（判定は shared/cost.ts の soulCorePaymentError）
          condition?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          id: string
          kind: "flashSummonFromTrash" // 支払いと上に置くコアはリザーブからだけ（CB04-034-1）
          flashEffect: boolean // 見出しに「フラッシュ」があるか（flashSummonFromHand.flashEffect と同じ。CB10-067 は見出し無しで false）
          levels: null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          ownBattler?: ResolvedTargetFilter
          payRequirement: "reserveOnly"
          condition?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          id: string
          kind: "flashSummonFromTrash" // 通常の召喚コスト支払い（[ソウルコア]必須でもリザーブのみでもない。Q21061・F1012-20・CB10-067-1）
          flashEffect: boolean // 見出しに「フラッシュ」があるか（flashSummonFromHand.flashEffect と同じ。CB10-067 は見出し無しで false）
          levels: null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          ownBattler?: ResolvedTargetFilter
          payRequirement: "normal"
          condition?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          // F55A-13（BS55-016-1・Q8608）：場の条件を満たすとき、同名でターンに1回、通常の召喚コスト支払いでトラッシュから召喚できる
          id: string
          kind: "flashSummonFromTrash"
          flashEffect: boolean
          levels: null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          ownBattler?: never
          payRequirement: "normal"
          condition: AuraCondition
          oncePerTurn: true
          onceScope: "name"
      }
    | {
          // F5253-3（BS52-011-1・Q8182）：トラッシュにあるこのカード自身を、相手の場に条件に合うスピリットがいるとき、
          // phaseTurn のフラッシュタイミングで固定コスト（軽減なし）を支払って召喚できる
          id: string
          kind: "flashSummonFromTrash"
          levels: null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          flashEffect: boolean // 見出しに「フラッシュ」があるか（flashSummonFromHand.flashEffect と同じ）
          opponentSpiritFilter: ResolvedTargetFilter
          ownBattler?: never
          payRequirement: "fixed"
          fixedCost: number
          condition?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          id: string
          kind: "deployFromTrash" // F1012-22（CB10-071-1）：トラッシュにあるこのネクサスカード自身を、自分のメインステップに通常コスト（軽減あり）で配置できる（GameAction "setNexus" from:"trash"）
          levels: null
      }
    | {
          id: string
          kind: "summonPayFromOppReserve" // 発生源が場にありレベル有効の間、持ち主が条件に合うカードを召喚するとき、相手のリザーブの[ソウルコア]以外のコアからも召喚コストを支払える（自分のコアと混在可・使った相手コアは相手のトラッシュへ。維持コアには使えない。BS36-016-2・Q5891・Q5892）
          levels: number[] | null
          cardTypes: ("spirit" | "brave" | "ultimate")[]
          familyFilter?: FamilyFilter
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
      }
    | {
          id: string
          kind: "changePayFromOppReserve" // このカードの【チェンジ】を phaseTurn に使用するとき、相手のリザーブの[ソウルコア]以外のコアでもコストを支払える（自分のコアと混在可・使った相手コアは相手のトラッシュへ。CB07-X03・Q13526・Q13527）
          levels: null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          oncePerTurn: true
          onceScope: "name"
      }
    | {
          id: string
          kind: "suppressOpponentSpiritsDuringSummon" // このスピリットカードが召喚されるとき（召喚宣言〜召喚完了）、相手のスピリットすべては効果すべてを失う（N6。BS36-041・Q5913）
          levels: null
      }
    | {
          id: string
          kind: "suppressOpponentSpiritsDuringSummon" // 場の発生源による召喚時相手スピリット効果封じ（宣言時〜召喚完了まで。召喚完了後の召喚時効果封じ等は止めない：CB05-056-e2 Q23758〜Q23760・BSC33-CP02-e3 Q23684〜Q23687）
          levels: number[]
          turn?: "own" | "opponent" | "both"
          phase?: Phase // 指定時はこのステップ中だけ（B35-6・BSC35-036『自分のアタックステップ』は phase:"attack"＋turn:"own"）
          // byOwnSpiritFamilyEffectSummon＝系統を持つ自分のスピリットが効果でスピリットカードを召喚するとき全般
          // （コストを支払う効果召喚を含む。B35-6・BSC35-036 Q23689〜Q23691。《煌臨》は召喚ではないので含めず、
          // 通常の召喚にも働かない。すでに発揮している効果は止めず、召喚完了後は相手効果が働く）
          scope: { byKeywords: Keyword[] } | { byOwnSpiritFamilyFree: string } | { byOwnSpiritFamilyEffectSummon: string }
          banOpponentHandUntilEffectEnd?: true // Q23760：その効果発揮後まで、相手は手札のカードを使用できない（CB05-056-e2）
      }
    | {
          // 自分のメインステップに、手札/トラッシュにあるこのカード自身を固定コスト（軽減なし）で召喚できる（F55A-7・BS55-010・Q8603）
          id: string
          kind: "mainStepSelfSummon"
          levels: null
          zones: ("hand" | "trash")[]
          fixedCost: number
          condition: AuraCondition
          oncePerTurn: true
          onceScope: "name"
      }
    | {
          // C16B-3・CB16-044：ターン1回制限なしの自分のメインステップ自己召喚
          id: string
          kind: "mainStepSelfSummon"
          levels: null
          zones: ("hand" | "trash")[]
          fixedCost: number
          condition: AuraCondition
          oncePerTurn: false
          onceScope?: never
      }
    | {
          // C15A-9（CB15-029）：自分のメインステップに、トラッシュにあるこのカード以外の指定カード count 枚をゲームから除外することで、コストを支払わずに召喚できる
          id: string
          kind: "mainSummonFromTrash"
          levels: null
          excludeTrash: { pick: CardPick; count: number }
      }
