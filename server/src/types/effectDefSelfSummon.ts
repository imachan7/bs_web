// 手札・トラッシュ・手元にあるカード自身の「〜のとき、召喚できる」（freeSummonFromHand 系）。支払いは EffectPay（SHINKOURIN_PARTS.md §2）
import type { EffectPay } from "./effectPay"
import type { HandSummonBefore } from "./handSummonBefore"
import type { CardPick, CardType, Color, EffectAction, FamilyFilter, Keyword, Phase, ResolvedTargetFilter, TargetFilter } from "../type"

export type HandDiscardByAtom =
    | "opponentSpirit"
    | "opponent"
    | "ownEffect"
    | "any"
    | { ownGrandwalkerSkill: string }
    | { ownSpiritNameContains: string }
    | { ownCardName: string } // 自分の指定名のカードの効果（BS53-057「自分のカード名：「創界神ラクシュミー」の効果」。【転神】中も含む Q23115）

export type EffectDefSelfSummon =
    | ({
          id: string
          kind: "freeSummonFromHandOnDiscarded" // 手札にあるこのカード自身の効果（破棄されるとき/されたときに召喚できる）
          pay: EffectPay // 支払い方法（必須。無償も "free" と明示する。SHINKOURIN_PARTS §2）
          then?: EffectAction // 召喚に成功したときに続けて解決する効果（BS45-032-1）
          levels: null // 手札のカードにレベルは無いので常にnull
      } & (
          | {
              zone?: never
              alsoToDeck?: never
              by: HandDiscardByAtom | { anyOf: [HandDiscardByAtom, HandDiscardByAtom, ...HandDiscardByAtom[]] } // opponentSpirit＝相手のスピリットの効果（BS09-025）／opponent＝相手の効果（BS14-040）／ownEffect＝自分の効果（BS36-056）／any＝自分・相手どちらの効果でも（BS46-X02）／{ ownGrandwalkerSkill }＝自分の指定名創界神ネクサスの【神技】（G46-6・BS47-019）／{ anyOf }＝複数条件のOR（F5253-33・BS53-057）
              phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // F55B-8（BS55-059）：指定ステップ・ターン限定（「お互いのアタックステップなら」等）
              oncePerTurnByName?: true // F55B-8（BS55-059・Q8684）：プレイヤー・同名カードごとにターン1回まで
            }
          // 手札では働かない。裏向きの手元からトラッシュへ動く直前に聞く（zones/tegamotoLeave.ts）。
          // alsoToDeck の「デッキに戻るとき」は、裏向きの手元をデッキへ戻す keepAndReturnRest が取り出す前に聞く
          | {
              zone: "tegamotoFaceDown"
              by: "opponent"
              alsoToDeck?: true
              phaseTurn?: never
              oncePerTurnByName?: never
            }
      ))
    | {
          id: string
          kind: "grantSummonOnHandDiscarded" // 場の発生源の継続効果：手札にある pick に合うカードが、系統 sourceFamily を持つ自分のスピリットの効果で手札から破棄されるとき、トラッシュに置くかわりに pay を支払って召喚できる（BS50-062-2）。読むのは handFreeSummon.ts の tryFreeSummonOnHandDiscard だけ
          levels: number[] | null
          turn: "own" // 発生源の持ち主のターンだけ
          pick: CardPick // 破棄されるカードの絞り込み
          sourceFamily: string // 破棄した自分のスピリットの系統（付与された系統も含む）
          pay: EffectPay // 支払い方法（必須。無償も "free" と明示する）
      }
    | {
          id: string
          kind: "freeSummonFromHandOnOwnSummoned" // 手札/トラッシュにあるこのカード自身の効果（「できる」＝任意）。きっかけの召喚の『召喚時』と同じ列に並ぶ。召喚条件は召喚の直前に判定する（ULTIMATE_PLAN A2）。同名が複数あれば1枚ずつ（Q19150・Q11953・Q11959）
          when: "ultimateSummoned" | "shoraiSummoned" | "braveSummoned" | "ownEffectSpiritOrBraveSummoned" // ultimateSummoned＝自分のアルティメットが召喚されたとき／shoraiSummoned＝【招雷】で自分のスピリットが召喚されたとき／braveSummoned＝自分のブレイヴが召喚されたとき（合体した状態・スピリット状態のどちらも。BS30-X02-1）／ownEffectSpiritOrBraveSummoned＝自分の効果で自分のスピリット/ブレイヴが召喚されたとき（BS34-044-1）
          zones: ("hand" | "trash")[] // 誘発する領域（必須。省略で手札にしない）
          pay: EffectPay // 支払い方法（必須。無償も "free" と明示する。SHINKOURIN_PARTS §2）
          familyFilter?: FamilyFilter // when:"braveSummoned" 用。召喚されたブレイヴの系統の絞り込み（配列＝OR）
          bravePick?: CardPick // when:"braveSummoned" 用。召喚されたブレイヴの絞り込み（BS36 F1）
          levels: null
      }
    | {
          id: string
          kind: "freeSummonFromHandOnOwnSummoned"
          when: "spiritSummoned" // 特定のカード名の自分のスピリットが召喚されたとき（BSC25-028・Q11953）
          spiritName: string // 召喚された自分のスピリットのカード名（完全一致。必須）
          zones: ("hand" | "trash")[] // 誘発する領域（必須。省略で手札にしない）
          pay: EffectPay // 支払い方法（必須。無償も "free" と明示する。SHINKOURIN_PARTS §2）
          levels: null
      }
    | {
          id: string
          kind: "freeSummonFromHandOnOwnDeckMill" // 手札にあるこのカード自身の効果（「できる」＝任意）。自分の「相手へのデッキ破棄効果」（【粉砕】を含む。Uトリガーのヒット効果は含まない）で相手のデッキから破棄されたとき。手札に同名が複数あれば1枚ずつ（Q18344）
          pay: EffectPay // 支払い方法（必須。無償も "free" と明示する。SHINKOURIN_PARTS §2）
          levels: null // 手札のカードにレベルは無いので常にnull
          milledPick?: CardPick // 破棄されたカードの中に pick に合うカードが1枚以上あるときだけ（fieldEvent の milledPick と同名・同義。F22）
      }
    | {
          id: string
          kind: "freeSummonFromHand" // 手札/トラッシュ/手元にあるこのカード自身の効果（「できる」＝任意）。自分のスピリットが破壊/消滅/バウンスされた列に並ぶ（SD42-008・BS43-X06 等）
          levels: null // 手札のカードにレベルは無いので常にnull
          event: "ownSpiritDestroyed"
          pay: EffectPay // 支払い方法（必須。無償も "free" と明示する。SHINKOURIN_PARTS §2）
          cause: { destroyed: "any" | "opponent" | "opponentEffect"; vanished: "none" | "opponent" | "opponentEffect" } // 破壊・消滅それぞれの対象範囲（省略不可。opponentEffect＝相手の効果のみ・バトルのBP比べは含まない）
          zones: ("hand" | "trash" | "tegamoto" | "tegamotoFaceDown")[] // 誘発するゾーン（必須。省略で手札にしない）
          filter?: TargetFilter // 破壊/消滅された自分のスピリットの絞り込み（色・コスト）
          alsoOnReturnByOpponent?: "handOrDeck" | "leave" // 相手の効果で戻るときも同じ filter で誘発する。handOrDeck＝手札・デッキだけ（BS37-047-1・Q6023）、leave＝手札・手元・デッキ・除外（F3435-24・BSC35-XXA01・Q12447）
          byOpponentSpirit?: true // 相手のスピリットの効果または相手のスピリットとのBP比べで破壊されたときだけ（Q11868）
          then?: EffectAction // 召喚に成功したときに続けて解決する効果
          reviveDestroyedIfName?: { name: string; rested: boolean } // 召喚に成功したあと、破壊待機中の元スピリットが指定名（完全一致）ならフィールドに残す（BSC26 F4・BSC26-026）
          reviveAllDestroyedOwn?: { rested: boolean; optional: boolean } // 召喚に成功したあと、破壊待機中の自分のスピリットすべてを rested 状態でフィールドに残す（optional:true なら任意確認。CB01 FC1-4c・CB01-038-2）
          reviveOneDestroyedOwn?: { filter: ResolvedTargetFilter; rested?: never } | { filter: ResolvedTargetFilter; rested: true } // 召喚に成功したあと、破壊待機中の自分のスピリットで filter に合う1体を持ち主が選んで同じ状態（疲労／回復そのまま）でフィールドに残す（BS49-038-1）。同時破壊で複数いれば持ち主が1体選ぶ
          returnOneLeavingOwnToHand?: { filter: ResolvedTargetFilter } // 召喚に成功したあと、フィールドを離れる待機中（破壊・消滅・戻し）の自分のスピリットで filter に合う1体を持ち主が選んで手札に戻す（F3435-24・BSC35-XXA01・Q12447）。複数いれば持ち主が1体選ぶ
          oncePerTurnByName?: true // 「この効果はターンに1回しか使えない」（同名カード単位。SD53-004・Q17180）
          uniqueByName?: never
      }
    | {
          id: string
          kind: "freeSummonFromHand" // 手札にあるこのカード自身の効果（「できる」＝任意）。event の出来事で誘発した効果の列に並ぶ
          levels: null // 手札のカードにレベルは無いので常にnull
          // ownUTriggerGuarded＝自分のUトリガーのガードで誘発した列に並ぶ（ULTIMATE_PLAN C12 段5）／coresGainedFromVoid＝ボイドからコアが増えた出来事の列に並ぶ（Q5537）／ownSpiritVanishedByAwaken＝【覚醒】で自分のスピリットが消滅した列に並ぶ（Q5512）／opponentSpiritVanishedByOwnEffect＝自分の効果で相手のスピリット/アルティメットが消滅した列に並ぶ（BS38-016）／ownMagicUsed＝自分のマジック使用の効果発揮後に並ぶ（Q5581・Q5582）／opponentSoulCoreTrashed＝相手の[ソウルコア]が相手のトラッシュに置かれたとき、その効果発揮後（派生効果前に提示・解決後に召喚。Q5733〜Q5740）／opponentBurstActivated＝相手のバースト発動後（効果解決終了後。Q11697）／ownNexusDeployed＝自分のネクサスが配置されたとき（通常・効果・復活いずれも含む）
          event: "ownUTriggerGuarded" | "coresGainedFromVoid" | "ownSpiritVanishedByAwaken" | "ownMagicUsed" | "ownAttackEnded" | "opponentSoulCoreTrashed" | "opponentBurstActivated" | "ownKeywordActivated"
          pay: EffectPay // 支払い方法（必須。無償も "free" と明示する。SHINKOURIN_PARTS §2）
          nexusPick?: never
          keywordActivatedFilter?: Keyword // ownKeywordActivated 限定：発揮されたキーワードで絞る（BSC23-043-1：onstage）
          zones: ("hand" | "trash")[] // 誘発するゾーン（必須。省略で手札にしない）
          attackerFilter?: ResolvedTargetFilter // ownAttackEnded 限定：アタック終了した自分のスピリットの絞り込み
          returnAttackerAsCost?: true // ownAttackEnded 限定：アタックしたそのスピリットを手札に戻すことをコストにする（BS34-XX02-1）
          oncePerEvent?: true // ownAttackEnded 限定：1回のアタック終了につき1枚まで召喚する
          reducedOpponentLife?: true // ownAttackEnded 限定：アタックしたスピリットがこのバトルで相手のライフを減らし（アタック・そのスピリットの効果）、まだ場にいる（Q8002）
          oncePerTurnByName?: true // ownAttackEnded 限定：「この効果はターンに1回しか使えない」（同名カード単位。断った分は数えない）
          phase?: Phase // ownMagicUsed 限定
          turn?: "own" | "opponent" // ownMagicUsed 限定（省略＝お互い）
          magicPick?: CardPick // ownMagicUsed 限定
          ownerSide?: "own" | "opponent" // coresGainedFromVoid 限定：誰の効果でコアが増えたときか（省略＝相手の効果。"own"＝自分の効果/《神託》。G46-8・BS46-041）
          alsoOracle?: true // coresGainedFromVoid 限定：《神託》で自分の創界神ネクサスにコアが置かれたときも誘発する（G46-8・BS46-041）
          then?: EffectAction // 召喚に成功したときに続けて解決する効果
          uniqueByName?: never
      }
    | {
          // 「自分/相手の◯◯ネクサスが配置されたとき、手札にあるこのカードを召喚できる」（BS14-060・F55A-16・BS55-026・BS55-030）。
          // 配置されたネクサスの絞り込み（nexusPick）は省略不可（絞らないなら null と明示する）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownNexusDeployed" | "opponentNexusDeployed"
          pay: EffectPay
          zones: ("hand" | "trash")[]
          nexusPick: CardPick | null
          beforeDeployTrigger?: never
          then?: EffectAction
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          reducedOpponentLife?: never
          oncePerTurnByName?: never
          phase?: never
          turn?: never
          magicPick?: never
          ownerSide?: never
          alsoOracle?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // F55B-6（BS55-052・Q8671）：相手が『このネクサスの配置時』効果を持つネクサスを配置したとき、その配置時効果より先に手札から召喚する割り込み
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentDeployTriggerNexusDeployed"
          beforeDeployTrigger: true
          pay: EffectPay
          zones: ("hand" | "trash")[]
          nexusPick: CardPick | null
          then?: EffectAction
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          reducedOpponentLife?: never
          oncePerTurnByName?: never
          phase?: never
          turn?: never
          magicPick?: never
          ownerSide?: never
          alsoOracle?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「自分の◯◯のスピリットの効果で相手のスピリット/アルティメットが消滅したとき」（BS38-016）。
          // 誰の効果か・何が消滅したかは省略すると意味が変わるので必須にする
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentSpiritVanishedByOwnEffect"
          pay: EffectPay
          sourceFilter: ResolvedTargetFilter // 消滅させた自分のスピリットの絞り込み
          subjectKinds: ("spirit" | "ultimate")[] // 消滅した相手の種別
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「自分のライフが減ったとき、召喚できる」（このカード自身。ownLifeLost の列に並ぶ。2026-12-23 ユーザー確認）。
          // 原因とゾーンは省略すると意味が変わるので必須：any＝原因を問わない／opponent＝相手による減少（アタックでも効果でも）／opponentSpirit＝相手のスピリット（アタックでも効果でも。アルティメットは含まない）によるものだけ。
          // zones＝このカードがある場所（手札／トラッシュ。F3435-31・PB02-G08 はトラッシュ限定）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownLifeLost"
          pay: EffectPay
          cause: "any" | "opponent" | "opponentSpirit"
          zones: ("hand" | "trash")[]
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 『相手のアタックステップ』等の限定（省略＝いつでも）
          condition?: { ownLifeAtMost: number } // 減った後のライフがこの数以下のときだけ
          cost?: { trashToDeckBottom: { pick: CardPick; count: number } } // C16A-5（CB16-009）：自分のトラッシュの条件に合うカードN枚をデッキの下に戻すことで召喚する
          then?: EffectAction // 召喚したときの原因を問わない後続（F5253-20・BS52-RV005）
          thenOnEffectLoss?: never
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「自分のライフが減ったとき、召喚できる」のうち、効果でライフが減っていたときだけの後続（BS46-062）。then と併用させないため判別共用体で分離
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownLifeLost"
          pay: EffectPay
          cause: "any" | "opponent" | "opponentSpirit"
          zones: ("hand" | "trash")[]
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: { ownLifeAtMost: number }
          then?: EffectAction // 召喚したときの原因を問わない後続（F55A-21・BS55-038）
          thenOnEffectLoss: EffectAction
          effectLossByOpponentOnly?: true // true＝相手の効果で減っていたときだけ thenOnEffectLoss を実行（省略時＝効果による減少全般。BS46-062 は省略、BS55-038 は true）
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「手札/手元にあるこのカードは、自分のカード名：「◯◯」がアタックしたとき、召喚できる」（BS43-RVX05-1）。
          // アタック宣言の列に並ぶ。アタックしたスピリットの名前（完全一致）と誘発するゾーンは必須
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownSpiritAttacked"
          pay: EffectPay
          attackerName: string
          zones: ("hand" | "tegamoto")[]
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: true // アタックしたそのスピリットを手札に戻すことをコストにする（F0911-9・CB09-038/039/042。Q13733〜Q13736）
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「手札にあるこのスピリットカードは、自分の◯のバースト発動後、召喚できる」（BS38-030。Q6129）。
          // 色を絞らないときは "any" を明示し、省略による既定値を作らない
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownBurstActivated"
          pay: EffectPay
          burstColor: Color | "any"
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「手札にあるこのカードは、自分の◯◯が（【オンステージ】で）召喚されたとき、召喚できる」（LM16-D04・PB16-D03・BS44-007）。
          // 召喚されたスピリットの絞り込みと召喚の由来は、省略すると意味が変わるので必須にする（問わない由来は "any"）。
          // 召喚された側のスピリット自身は手札にいないので、自分自身の召喚では誘発しない
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownSpiritSummoned"
          pay: EffectPay
          subjectFilter: ResolvedTargetFilter
          summonedBy: "any" | "onstage" // 使うカードが出たら値を足す（誤字を型で止める）
          zones: ("hand" | "trash" | "tegamoto")[]
          uniqueByName?: true // 「この効果は重複しない」：同名が複数あっても1回の召喚で聞くのは1枚だけ（P16-22）
          oncePerTurnByName?: true // 「この効果はターンに1回しか使えない」（同名カード単位。ownSpiritSwappedIn と枠を共有。CB07-051・Q21010）
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
      }
    | {
          // 「手札/トラッシュにあるこのカードは、自分の◯◯と入れ替わったとき、召喚できる」（CB07-051・FCB07-12）。
          // 入れ替えで場に出た自分のスピリットを subjectFilter で照合する（handSwap.ts の swapCardWithFieldSpirit 1か所から送出）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownSpiritSwappedIn"
          pay: EffectPay
          subjectFilter: ResolvedTargetFilter
          zones: ("hand" | "trash" | "tegamoto")[]
          fromZone?: "hand" // 「手札から入れ替わったとき」の絞り込み（CB06-074）。省略時は手札/トラッシュどちらの入れ替えでも誘発
          uniqueByName?: true
          oncePerTurnByName?: true // 「この効果はターンに1回しか使えない」（同名カード単位。ownSpiritSummoned と枠を共有。CB07-051・Q21010）
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
      }
    | {
          // 「トラッシュ/手札にあるこのスピリットカードは、自分の◯◯が《煌臨》したとき、召喚できる」（BS41-060。Q6593）。
          // 《煌臨》した自分のスピリットを、重ねた後の姿で見る。subjectFilter・zones は必須
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownKourinStacked"
          pay: EffectPay
          subjectFilter: ResolvedTargetFilter
          zones: ("hand" | "trash" | "tegamoto")[]
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: true
      }
    | {
          // C16B-6②（CB16-061）：「手札にあるこのカードは、カード名に〜を含む自分のスピリットを召喚/《煌臨》/転醒したとき、1コスト支払って召喚できる」。
          // 召喚・《煌臨》は重ねた後の姿、転醒は転醒前の姿で subjectFilter を照合する（転醒後→転醒前の戻りでは誘発しない。Q21220）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownSpiritSummonedOrKourinOrFlipped"
          pay: EffectPay
          subjectFilter: ResolvedTargetFilter
          zones: ("hand" | "trash" | "tegamoto")[]
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「手札にあるこのスピリットカードは、相手がブレイヴを召喚したとき、召喚できる」（BS41-XX01。Q6643〜Q6647）。
          // 召喚されたブレイヴの『召喚時』と同じ列に並び、ターンプレイヤーが解決順を決める
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentBraveSummoned"
          pay: EffectPay
          excludeFamily?: string // 指定した系統を持つブレイヴの召喚では誘発しない（BS42-069「神銃」を持たないブレイヴ）
          destroysEventBrave?: true // 召喚されたそのブレイヴを破壊してからこのカードを召喚する（既に場に無ければ不発＝Q6769。BS42-069）
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「バースト効果以外で相手がコストを支払わずにスピリットを召喚したとき、手札にあるこのスピリットカードは、ただちに召喚できる」（BS41-069。Q6600）。
          // 召喚された側の『召喚時』の列より前に確認して解決する。exceptBurst: true は必須
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentSpiritFreeSummoned"
          pay: EffectPay
          exceptBurst: true
          then?: EffectAction
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 『お互いのアタックステップ』等に相手のスピリット/アルティメットが召喚された/《煌臨》したとき、
          // 手札/トラッシュから召喚できる（CB01 FC1-4b・CB01-028-1。Q12836〜Q12838）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentBattlerSummonedOrKourined"
          pay: EffectPay
          kinds: ("spirit" | "ultimate")[]
          zones: ("hand" | "trash" | "tegamoto")[]
          excludeKourin?: true // C16B-6（CB16-047）：《煌臨》を除外し通常召喚のみに限定
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // F31-13：「〔重複不可〕手札/トラッシュにあるこのカードは、自分のフィールドに【歌】を持つ
          // マジックカードが置かれたとき、召喚できる」（BSC31-X03-1）。
          // 置かれたマジックのタイプ（typeTag）と誘発するゾーンは必須。uniqueByName:true 必須
          // （同名が手札とトラッシュの両方にあっても1回の配置で聞くのは1枚だけ。手札を優先する）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownFieldMagicPlaced"
          pay: EffectPay
          typeTag: string
          zones: ("hand" | "trash")[]
          uniqueByName: true
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
      }
    | {
          // F45-14：「手札にあるこのカードは、相手の『このスピリットの煌臨時』効果が発揮したとき、
          // 相手のスピリット1体を手札に戻すことで、Nコスト支払って召喚できる」（BS45-040-1・Q7356）。
          // 提示時点は S3（finishSummonEffect → opponentSummonEffectResolved の fromKourin:true）と同じ。
          // 召喚前コストは省略すると意味が変わるので必須
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentKourinEffectResolved"
          pay: EffectPay
          cost: { kind: "returnOpponentSpiritToHand" }
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // FCB08-2（CB08-014）・F0911-4（CB09-014）：お互いのアタックステップに、お互いの【チェンジ】の効果発揮後、手札/トラッシュから召喚できる
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "anyChangeResolved"
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          zones: ("hand" | "trash")[] // 誘発するゾーン（必須。省略で手札にしない）
          pay: EffectPay
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // 「手札/トラッシュにあるこのカードは、相手の◯◯がアタックしたとき、召喚できる」（S10・BS49-013／BS49-060／BS51-021）。
          // 候補はアタック宣言時点でそのゾーンにあった札だけ（Q8053。【粉砕】や「ただちに」バーストで来た札は入らない）。
          // アタッカーの絞り込み subject と誘発するゾーンは、省略すると意味が変わるので必須。
          // 召喚した個体には summonedBy に自 cardId が記録され、「このスピリットの効果で召喚していたとき」は
          // if { selfSummonedBy: 自cardId } で書く（通常召喚・他の効果での召喚と区別する。BS51-021-2）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentBattlerAttacked"
          pay: EffectPay
          subject: ResolvedTargetFilter // アタックした相手の個体の絞り込み（kinds 省略＝スピリットのみ）
          zones: ("hand" | "trash")[]
          ignoreSummonCondition?: true // 召喚条件を無視して召喚する（WSB-7・BS49-078-e1）
          then?: EffectAction // 召喚に成功したときに続けて解決する効果（「そうしたとき、〜」。BS49-060-2）
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          reviveOneDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // 「手札/トラッシュにあるこのカードは、セットしている自分の◯◯が相手によって破棄されたとき、召喚できる」（S10・BS50-011-1）。
          // 破棄されたバーストの絞り込み burstPick と誘発するゾーンは必須
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownBurstDiscardedByOpponent"
          pay: EffectPay
          burstPick: CardPick // 破棄された自分のバーストカードの絞り込み（カード名は name で完全一致）
          zones: ("hand" | "trash")[]
          then?: EffectAction
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          reviveOneDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // 「手札にあるこのカードは、相手がバースト効果以外で1コストも支払わずにスピリットを召喚したとき、召喚できる」（S10・BS51-055-1。Q8093・Q8094）。
          // 「コストを支払わずに召喚する」効果だけでなく、0コスト／軽減で0になった通常召喚・効果召喚も含む（実際に払った召喚コストが0）。
          // バースト効果での召喚は含まない。召喚されたスピリットの『召喚時』と同じ列に並び、ターンプレイヤーが順序を選ぶ。
          // opponentSpiritFreeSummoned（BS41-069「ただちに」）とは別：あちらは無償効果召喚だけ・列の前
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentSummonedWithoutPaying"
          pay: EffectPay
          zones: ("hand" | "trash")[]
          then?: EffectAction // 召喚に成功したときに続けて解決する効果（「そうしたとき、〜」）
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          reviveOneDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // 「手札にあるこのカードは、自分が◯のマジックカードを、手札から使用/バーストで発動したとき、その効果発揮後、〜召喚できる」（F3435-7・BSC34-018・Q19638）。
          // 使用側（ownMagicUsed）とバースト発動側（ownBurstActivated）の両方の列で受ける。
          // useFrom は使用側の元のゾーンを明示する（"hand"＝手札から使用のみ、"any"＝元を問わない）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownMagicUsedOrBurst"
          pay: EffectPay
          zones: ("hand" | "trash")[]
          magicPick: CardPick
          useFrom: "hand" | "any"
          then?: EffectAction
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          reviveOneDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // F48-6 ①（BS48-040-1）：相手が追加のターンを行う効果を発揮したとき、手札にあるこのカードを pay で召喚することで、次の追加のターンは行えない
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentExtraTurn"
          pay: EffectPay
          zones: ("hand")[]
          then: { type: "cancelNextExtraTurn" }
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          reviveOneDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // CB09-037-1（Q13717・Q13718）：手札にあるこのカードは、指定ステップで自分のリザーブに[ソウルコア]が置かれたとき、pay で召喚できる。
          // phaseTurn と pay は省略時の既定値を作らず必須にする
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownSoulCoreToReserve"
          pay: EffectPay
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          reviveOneDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // F5253-1（BS52-005-1・Q8173・Q8174）：相手の効果名に「界放」を含む効果で創界神ネクサスから指定されたコアが置かれたとき、
          // 手札にあるこのカードを pay で召喚でき、そうしたとき、そのコアすべてをボイドに置く
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentKaihouCoresPlaced"
          pay: EffectPay
          zones: ("hand")[]
          afterSummon: "voidPlacedCores"; then?: never
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          reviveOneDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // F5253-6（BS52-018-1）：裏向きで手元にあるこのカードは、自分の指定色の創界神ネクサスが破壊されたとき、pay で召喚できる。そうしたとき、then を解決する
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownGrandwalkerDestroyed"
          pay: EffectPay
          zones: "tegamotoFaceDown"[]
          grandwalkerColor: Color
          then: EffectAction
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          phaseTurn?: never
          magicPick?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          reviveOneDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // 転醒編の手札誘発召喚4枝（F52B-4・16・21／F53B-5）は、きっかけ・払い方・前に付く処理・
          // 「そうしたとき」の続き・重複不可の単位だけが違う。使わない組み合わせは枝ごとに書けなくする。
          // 共通の欄（zones・pay・beforeSummon・then・uniqueByName）はすべて必須で、省略時の既定値はない（beforeSummon は HandSummonBefore の枝を1つに絞った形）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentKourined" // 相手が《煌臨》したとき。『煌臨時』と同じ列に並び、提示後にターンプレイヤーが順を決める（BS52-058-1・Q8240）
          zones: ("hand")[]
          pay: EffectPay
          beforeSummon: Extract<HandSummonBefore, { kind: "eventSpiritStillOnField" }>
          then: EffectAction // 召喚できたときの続き（thenTargetInstanceId に煌臨したスピリットが渡る）
          uniqueByName: false
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownFamilySpiritFlippedOrLeftByOpponent" // 系統 family の自分のスピリットが転醒した／相手によって場を離れたとき（BS52-X05-1・Q8266・Q8267・Q8269）
          zones: ("hand")[]
          pay: EffectPay
          family: string // 転醒は転醒前の面、場離れは離れた時点の系統で見る
          beforeSummon: Extract<HandSummonBefore, { kind: "returnOpponentSpiritToDeckBottom" }>
          then: null
          uniqueByName: true // 「この効果は重複しない」
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownCountIncreased" // 自分のカウントが増えたとき。『転醒時』と同じ列に並ぶ（BS52-XX01〜03-1・Q8272〜Q8274）
          zones: ("hand")[]
          pay: EffectPay
          countAtLeast: number // 増えた後のカウントがこの数以上のときだけ（条件が無いカードは1と書く）
          beforeSummon: Extract<HandSummonBefore, { kind: "notSummonedNameContainsThisTurn" }>
          then: EffectAction
          uniqueByName: false
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownFlipped" // 自分の転醒前スピリット/ネクサスが転醒したとき。『転醒時』と同じ列に並ぶ（BS53-X01-1・Q8416・Q8417）
          zones: ("hand")[]
          pay: EffectPay
          subject: { family: string; onlyColor: Color; types: ("spirit" | "nexus")[] } // 転醒前の面の系統・色（onlyColor 1色だけ）・種別で見る
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          beforeSummon: Extract<HandSummonBefore, { kind: "none" }>
          then: EffectAction
          uniqueByName: true // 「この効果は重複しない」
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "anyFlipped" // F55C-2（BS55-RV006）：自分か相手の転醒前スピリット/転醒前ネクサスが転醒したとき。『転醒時』と同じ列に並ぶ
          zones: ("hand")[]
          pay: EffectPay
          kinds: ("spirit" | "nexus")[] // 転醒前の面の種別
          beforeSummon: Extract<HandSummonBefore, { kind: "none" }>
          then: EffectAction | null
          uniqueByName: true // 〔重複不可〕
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentLifeLost" // C13A-10（CB13-035 レイダーガンダム）：相手のライフが減ったとき opponentLifeAtMost 以下なら pay で召喚できる
          zones: ("hand")[]
          pay: EffectPay
          opponentLifeAtMost: number // 減った後の相手ライフがこの数以下のときだけ
          then: EffectAction | null
          uniqueByName: boolean
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentHandAddedBySource" // C13A-10（CB13-037 カラミティガンダム）：相手の sourceTypes の効果で相手の手札が増えたとき pay で召喚できる
          zones: ("hand")[]
          pay: EffectPay
          sourceTypes: [CardType, ...CardType[]] // 手札を増やした相手の効果の発生源の種別
          then: EffectAction | null
          uniqueByName: boolean
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownSpiritOrNexusDestroyedByOpponent" // C13A-10（CB13-038(A) ジャスティスガンダム）：指定系統の自分のスピリット/ネクサスが相手によって破壊されたとき pay で召喚できる
          zones: ("hand")[]
          pay: EffectPay
          families: [string, ...string[]] // 破壊されたスピリット/ネクサスの系統（OR）
          then: EffectAction | null
          uniqueByName: boolean
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "anyAttackLifeLostOrSpiritDestroyed" // C13B-16（CB13-X05 アルケーガンダム・Q14245）：スピリットのアタックによって自分か相手のライフが減ったか、スピリットが破壊されたとき pay で召喚できる
          zones: ("hand")[]
          pay: EffectPay
          then: EffectAction | null
          uniqueByName: boolean
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownBraveDestroyedByOpponent" // C13B-18（CB13-XX01 ユニコーンガンダム［覚醒］）：指定系統の自分のブレイヴが相手によって破壊されたとき、そのブレイヴすべてを手札に戻すことで pay で召喚できる
          zones: ("hand")[]
          pay: EffectPay
          family: string
          beforeSummon: Extract<HandSummonBefore, { kind: "returnAllDestroyedBravesToHand" }>
          then: EffectAction | null
          uniqueByName: boolean
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownNexusDestroyed" // C15B-4（CB15-048）：自分のネクサスが破壊されたとき、手札から pay で召喚できる
          zones: ("hand" | "trash")[]
          pay: EffectPay
          colorFilter: Color | null // 破壊されたネクサスの色（null＝色指定なし）
          byOpponentEffectOnly: boolean // true＝相手の効果で破壊されたときのみ
          then: EffectAction | null
          uniqueByName: boolean
      }
    | {
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownBraveOrNexusDestroyedByOpponent" // C16A-9（CB16-020-1）：onlyColor 1色の自分のブレイヴ（合体中・スピリット状態とも）/ネクサスが相手によって（効果・バトル）破壊されたとき、手札/手元から pay で召喚できる
          zones: ("hand" | "tegamoto")[]
          pay: EffectPay
          onlyColor: Color // 破壊されたブレイヴ/ネクサスの色（1色だけ。多色は対象外）
          then: EffectAction | null
          uniqueByName: boolean
      }
    | {
          // 「セットしているこのカードは、自分の◯◯がアタックしたとき、Nコスト支払って召喚できる。そうしたとき、〜」（SD46-005-1。Q17014〜Q17016）。
          // 宣言はアタック時効果の解決順を決める前に持ち主だけへ聞き、使うと宣言して初めてオープンする。
          // 断ればカード名・番号は相手に見せない。解決中に新しくセットした同名は同じアタックでは宣言できない。
          // アタッカーの絞り込みと支払い方法は、省略すると意味が変わるので必須
          id: string
          kind: "burstSetSummonOnAttack"
          attackerFilter: ResolvedTargetFilter
          pay: EffectPay
          then?: EffectAction // 召喚に成功したときに続けて解決する効果（「そうしたとき、〜」）
          levels: null // セット中のカードにレベルは無いので常にnull
      }
