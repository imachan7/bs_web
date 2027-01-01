// プレイヤーの操作 GameAction（クライアントからサーバーへ送る1手）
import { PaySource } from "../type";
import type { OracleMode } from "./playerState";
import type { SummonMode } from "../../../shared/rules/summonMode";

// 召喚コスト支払い前の効果（kind:"summonPrelude"）で破壊・疲労させる対象／創界神ネクサスからのコア配分
export interface SummonPreludeTarget {
    effectId: string
    sourceInstanceId?: string
    instanceIds: string[]
    coreAllocations?: { instanceId: string; count: number }[]
}

// 手元（表向き／裏向き）の出どころ指定。両方は同時に書けない
type SummonTegamotoOrigin =
    | { fromTegamoto?: true; fromTegamotoFaceDown?: never }
    | { fromTegamoto?: never; fromTegamotoFaceDown: true }
type CastMagicTegamotoOrigin =
    | { fromTegamoto?: boolean; fromTegamotoFaceDown?: never; fromTrash?: never }
    | { fromTegamoto?: never; fromTegamotoFaceDown: true; fromTrash?: never }
    | { fromTegamoto?: never; fromTegamotoFaceDown?: never; fromTrash: true }

export type GameAction =
    | ({ type: "summon"; handIndex: number; mode?: SummonMode; level?: number; cores?: number; paySources?: PaySource[]; substituteInstanceId?: string; payOffInstanceId?: string; preludeTargets?: SummonPreludeTarget[]; discardHandIndices?: number[]; braveTargetInstanceId?: string; altSummonNexusInstanceIds?: string[]; shinsokuAssistInstanceIds?: string[]; exReductionTrashIndices?: number[]; flashTrashExcludeIndices?: number[]; paySoulCoreFromReserve?: boolean; placeSoulCoreFromReserve?: boolean; sokuFreeChoice?: boolean; braveFreeChoice?: boolean; extraDiscardHandIndices?: number[]; extraExcludeTrashIndices?: number[]; millDeckCount?: number; oppReserveCores?: number; useOptionalCost?: number; payAllCost?: number; conditionExhaustSourceId?: string; grandwalkerPay?: { instanceId: string; count: number }[]; trashCoreToFieldPay?: { instanceId: string; count: number }[]; lifeTollPaid?: true } & SummonTegamotoOrigin) // payAllCost＝kind:"summonCostAllFor" の「payAllCostコストで召喚コストすべてを支払う」を選んだときの額（F47-33。省略＝通常の支払い）。conditionExhaustSourceId＝召喚条件を疲労で無視できる発生源が2つ以上あるとき、疲労させる発生源の選択の答え（SD36-005。クライアントが最初から送ってもよく、サーバーは候補に入っているかを確かめる） // mode＝召喚の方式（shared/rules/summonModes.ts。省略時は normal。#1756） // braveFreeChoice＝kind:"braveFreeSummonByCoreTrash" の使用時確認の答え（true=コアをトラッシュに置いて無償で召喚／false=通常どおり。省略＝非対話は無償、対話は聞く） // sokuFreeChoice＝kind:"sokuFreeSummon" の使用時確認の答え（true=コストを支払わずに召喚／false=あえて支払う。省略＝まだ聞いていない） // paySoulCoreFromReserve指定時はリザーブの[ソウルコア]をコスト支払い1個ぶんとして使う（ソウルコアはトラッシュへ）。placeSoulCoreFromReserve指定時は[ソウルコア]を**コストでなく維持コアとして**召喚したスピリットに置く（false＝[ソウルコア]を使わない明示。省略時の自動支払いでは維持コアに[ソウルコア]を優先配置するが、false ではしない。#1715）（通常コアがコスト+残りの維持コアを担う。2026-10-06 ユーザー確定。両方の同時指定は不可）。**《真界放》マーカー付きカードではwaiver配置**＝[ソウルコア]1個のみを置く（level指定を問わず1コア。placedCoresForSummon。2026-10-07 ユーザー裁定。レベル選択の3パターン「Lv1分置く/Lv2分置く/Lv2を[ソウルコア]で置く」の3つ目） // exReductionTrashIndices指定時は《継召》(kind:"exTrashReduction")：トラッシュのEXシンボル持ちカード（trashCards内インデックス）を除外して1枚につき召喚コスト1を軽減する。候補は shared/cost.ts の exTrashReductionCandidateIndices // shinsokuAssistInstanceIds指定時はkind:"payAssistByExhaust"（BS16-021）：疲労させることで召喚コストの一部を肩代わりする（【神速】召喚限定） // braveTargetInstanceId指定時は**ダイレクトブレイヴ**＝そのスピリットに合体した状態でブレイヴを召喚する（維持コアを置かない。docs/design/BRAVE.md §5）。省略時、ブレイヴは単体のスピリットとして召喚される // discardHandIndices指定時は、その手札を破棄して**1枚につきコスト1**を支払う（BS08ビクティム）。省略時は従来どおり「コアで足りない分を自動で手札破棄に回す」（非対話・旧クライアント互換） // 召喚（神速持ちはフラッシュ時も可）。level指定時はそのレベルに必要なコア数をリザーブから置いて召喚する（省略時はLv1）。substituteInstanceId指定時は kind:"battleSwapSummon" の召喚＝バトル中の自分のスピリット1体を手札に戻し（追加コスト）、その代わりに疲労状態で召喚してバトルを引き継ぐ（召喚コストは通常どおり必要。発動可否は shared/rules.ts の canBattleSwapSummon で判定できる。BS07ブラックカラカロッサム） // altSummonNexusInstanceIds指定時は kind:"altSummonFromHand" の代替召喚＝指定したネクサス（自分の色一致・cost.countぶん）を自分のデッキの下に戻すことを支払いとし、召喚コストは支払わない（維持コアはリザーブから通常どおり置く。発動可否は shared/rules.ts の canAltSummonFromHand で判定できる。BS10-058水星神龍メルクリウス・サーペント）
    | { type: "summonFromTrash"; trashIndex: number; handCostIndices?: number[]; level?: number; cores?: number; paySources?: PaySource[]; paySoulCoreFromReserve?: boolean; placeSoulCoreFromReserve?: boolean; exReductionTrashIndices?: number[]; extraDiscardHandIndices?: number[]; extraExcludeTrashIndices?: number[]; conditionExhaustSourceId?: string; lifeTollPaid?: true } // kind:"trashSummonGrant"（F8。BS31-088-2）：自分のトラッシュのカードを、召喚コストを通常どおり支払って召喚する。支払いに[ソウルコア]を含めることが条件（paySoulCoreFromReserve か paySources の includeSoulCore が必須。判定は shared/cost.ts の soulCorePaymentError）。召喚できるトラッシュのインデックス一覧は GameView.trashSummonable（本人にだけ）
    | { type: "setBurst"; handIndex: number; fromTegamoto?: true } // バーストのセット。自分のターンのメインステップ限定・ターン1回（docs/design/BURST.md）。既にセット済みなら旧カードをトラッシュへ送ってから新しいものをセットする。fromTegamoto 指定時は handIndex が手元の添字（F48-8・BS48-046）
    | { type: "activateSetBurst" } // セット中のバーストをフラッシュで発動する（kind:"burst" の flashActivate。G51-4・BS51-027）。相手のアタックステップのフラッシュで優先権があるときだけ。判定は shared/rules/flashBurst.ts、解決は logic/flashBurstAction.ts
    | ({ type: "setNexus"; level?: number; cores?: number; paySources?: PaySource[]; millPay?: number; reserveOneCorePay?: boolean; paySoulCoreFromReserve?: boolean; placeSoulCoreFromReserve?: boolean } & (({ from?: "hand"; handIndex: number } & SummonTegamotoOrigin) | { from: "trash"; trashIndex: number; fromTegamoto?: never; fromTegamotoFaceDown?: never })) // from 省略／"hand"＝手札・手元から通常配置（#2544）、from:"trash"＝トラッシュから配置（F1012-22・CB10-071-1。kind:"deployFromTrash"）。paySoulCoreFromReserve指定時はリザーブの[ソウルコア]を配置コスト支払い1個ぶんとして使う。placeSoulCoreFromReserve指定時は[ソウルコア]を維持コアとして配置したネクサスに置く（2026-10-06。両方同時は不可）。**《真界放》マーカー付きネクサスではwaiver配置**＝[ソウルコア]1個のみを置く（summonと同じ。placedCoresForSummon。2026-10-07） // millPayは配置コストの支払い方法の選択（BS04栄光の表彰台）。0＝コアで払う／実効コストと同じ値＝その枚数だけデッキを上から破棄して払う。**中間の枚数は不可**（併用できない）。省略時は「コアで足りるならコア、足りなければ全額デッキ破棄」 // reserveOneCorePay指定時はリザーブのコア1個をトラッシュに置くことでコストを支払わずに配置する（F-B5。BS42-095） // 配置。level指定時はそのレベルに必要なコア数をリザーブから置いて配置する（省略時はLv1）
    | ({ type: "castMagic"; handIndex: number; timing?: "main" | "flash"; targetInstanceId?: string; paySources?: PaySource[]; exReductionTrashIndices?: number[]; paySoulCoreFromReserve?: boolean; useSoulCoreOnly?: true } & CastMagicTegamotoOrigin) // useSoulCoreOnly指定時は「自分の◯シンボルがあれば[ソウルコア]だけで使用できる」（kind:"soulCoreOnlyCast"）: フィールドに該当色シンボル＋リザーブの[ソウルコア]1個でコスト全額を支払う（通常コア・軽減・paySourcesは使わない） // paySoulCoreFromReserve指定時はリザーブの[ソウルコア]を使用コスト支払い1個ぶんとして使う // exReductionTrashIndices指定時は《継召》(kind:"exTrashReduction")：トラッシュのEXシンボル持ちカード（trashCards内インデックス）を除外して使用コストを軽減する（summonと同じ仕様。2026-10-05ユーザー確定）。fromTegamoto指定時はhandIndexが手元(tegamoto)のインデックスを指す（手元からの使用でも《継召》は有効）
    | { type: "useHandBurstEffect"; handIndex: number; paySources?: PaySource[]; paySoulCoreFromReserve?: boolean } // 手札のマジックのバースト効果を、コストを支払って発揮する（handBurstEffectGrant。バースト発動でもマジック使用でもない）
    | { type: "useHandAbility"; handIndex: number; effectId: string; fromTrash?: true; fromTegamoto?: true; paySources?: PaySource[]; paySoulCoreFromReserve?: boolean; oppReserveCores?: number } // 手札（fromTrash 指定時はトラッシュ、fromTegamoto 指定時は手元）にあるカードを使う効果（kind:"handActivated"。マジックではない）。paySources/paySoulCoreFromReserve は castMagic と同じ意味。oppReserveCores は kind:"changePayFromOppReserve"（CB07-X03）で相手リザーブの通常コアから充当する個数（0＝使わない明示）
    | { type: "handSwapWithField"; handIndex: number; effectId: string; targetInstanceId?: string } // 手札のカードと自分の場のスピリットを非召喚で同じ状態のまま入れ替える（kind:"handSwapWithField"。BS35-XX02）
    | { type: "kourin"; handIndex: number; targetInstanceId: string; fromTegamoto?: true; fromTrash?: never; payLifeToVoid?: true; payTargetCore?: never } // 《煌臨》（KOURIN.md §2）：[ソウルコア]は1個しか無いため場所は送らず、手札（fromTegamoto 時は手元）のカードを targetInstanceId に重ねる。payLifeToVoid＝手札の altPayLifeToVoid で[ソウルコア]のかわりに自分のライフのコア1個をボイドに置いて重ねる（F1012-16・CB10-048）
    | { type: "kourin"; handIndex: number; targetInstanceId: string; fromTegamoto?: true; fromTrash?: never; payLifeToVoid?: never; payTargetCore: true } // F0911-2（CB09-006・010）：[ソウルコア]のかわりに重ねる先スピリットの通常コア1個をトラッシュに置いて重ねる
    | { type: "kourin"; handIndex: number; targetInstanceId: string; fromTrash: true; fromTegamoto?: never; payLifeToVoid?: never; payTargetCore?: true } // トラッシュからの《煌臨》（SD45-CP01）：handIndex は trashCards の添字
    | { type: "swapSoulCore"; fromInstanceId: string; toInstanceId: string } // メインステップの1:1交換（docs/design/SOULCORE.md §1.4）: [ソウルコア]が載った自分の個体1つと、通常コア1個以上を持つ自分の個体1つの間で「[ソウルコア]1個と通常コア1個」を同時に交換する。消滅判定は挟まない（「同時に移動している」ため）。コア増加の誘発（夢魔の寝所）は両方の個体に発火する
    | { type: "moveCore"; instanceId: string; direction: "add" | "remove"; confirmDeplete?: true; soulCore?: true } // soulCore指定時は[ソウルコア]を動かす（add=リザーブの[ソウルコア]をこの個体へ置く／remove=この個体の[ソウルコア]をリザーブへ戻す。docs/design/SOULCORE.md §1.4と同じメインステップの自由なコア移動の一部。通常コアの数値は一切不変でポインタだけ移る。removeで維持コアを割るときはconfirmDepleteが要る）。confirmDeplete指定時は、維持コア（Lv1）を下回るコアの取り除きを許可し、そのスピリットを消滅させる（コアを他へ回すために自分のスピリットをあえて退かせる操作。クライアントが確認を取ってから送る。2026-08-23 ユーザー要望）
    | {
          type: "awaken" // 覚醒：fromInstanceId のコアを instanceId へ移す
          instanceId: string
          fromInstanceId: string
          count: number
          includeSoulCore?: boolean // 移動元に[ソウルコア]と通常コアの両方があるとき、[ソウルコア]を含めて移すか（省略時は従来どおり通常コア優先）
      }
    | { type: "combineBrave"; braveInstanceId: string; hostInstanceId: string } // メインステップの任意合体（docs/design/BRAVE.md §6.4）。スピリット状態のブレイヴを自分のスピリット1体へ合体させる。ブレイヴが載せていたコアは**リザーブへ戻す**（§1.1 の出典とは異なる。分離でリザーブから払うことと対称にするための決定）。合体先の候補は shared/summon.ts の braveCombineCandidates を通す（サーバーとUIで判定を共有する。§5.0）
    | { type: "detachBrave"; braveInstanceId: string; hostInstanceId?: string; paySources?: PaySource[]; placeSoulCoreFromReserve?: boolean } // メインステップの任意分離（§6.4）。⚠️ **Effect の "detachBrave"（効果による分離。コア不要）とは別物**。hostInstanceId 指定時はそのホストからだけ外す（異魔神の左右合体で残りと合体継続。コアは置かない）。省略時は全ホストから外してスピリット状態にし、braveKeepCores（スピリット状態のLv1維持コスト）以上のコアを置く必要がある。paySources 省略時はリザーブから自動で払い、リザーブが足りなければ拒否する（クライアントは支払いUIへ入って paySources を付けて再送する）
    | { type: "exchangeBrave"; braveInstanceId: string; toInstanceId: string; fromHostInstanceId?: string } // メインステップの交換（BRAVE.md §6.4.1）。合体中のブレイヴを分離せずに toInstanceId へ移す（相手も合体していれば入れ替える）。fromHostInstanceId 指定時は異魔神の左右合体のその側だけ交換し、残りと合体継続する（#1736）。コアは動かさない
    | { type: "swapImajinSlot"; braveInstanceId: string } // メインステップの異魔神ブレイヴ左右入れ替え（Q576）。1体合体中にスピリット状態にせず左右の枠だけを入れ替える。コア・疲労は動かさない
    | { type: "attack"; instanceId: string; coAttackerInstanceIds?: string[]; targetSpiritInstanceId?: string; paySources?: PaySource[]; paySoulCoreFromReserve?: boolean } // coAttackerInstanceIds＝同時アタック（BS49-X08・BS50-X03）の2体目以降。paySources＝制約 attackPayToll の支払いをフィールドのコアからも払う（省略時はリザーブから）。 targetSpiritInstanceId 指定時は指定アタック（canDirectAttack 持ちのみ）
    | { type: "block"; instanceId: string; targetAttackerInstanceId?: string; paySources?: PaySource[]; paySoulCoreFromReserve?: boolean } // targetAttackerInstanceId＝2体同時アタック時にどちらをブロックするか（省略時は attackerInstanceId）。paySources＝ブロックの追加コスト（制約 blockPayCost）をフィールドのコアからも払う。省略時はリザーブから払う
    | { type: "activateAbility"; instanceId: string; effectId: string } // 起動能力の発動（kind:"activated"、コストを払って任意発動する能力）
    | { type: "rebirthFlash"; instanceId: string } // お互いのアタックステップのフラッシュタイミングに使う《転醒》（flashTiming。フラッシュ効果ではない。BS52-034）
    | { type: "resolveChoice"; instanceId?: string; option?: string; cardIndex?: number; order?: string[]; paySources?: PaySource[]; paySoulCoreFromReserve?: boolean; placeSoulCoreFromReserve?: boolean; allocation?: Record<string, number> } // allocation は【烈神速】の置き先ごとの数をまとめて送る（distributeCores）。order は順番選択（PendingChoice.orderPick）の答えで、keys の並べ替えを1回で全部送る（#1784）。pendingChoice への応答（kind:"target"はinstanceId、kind:"option"はoption、kind:"card"はcardIndex。すべて省略＝スキップ。optionalのときのみ許可）。// paySources指定時は、選んだカードの召喚コストをフィールドのコアからも支払う（「コストを支払って召喚できる」起動効果＝summon{from:"hand"}のpayCost。通常の召喚と同じ支払いUIから送られる。2026-08-23）
    | { type: "setOracleMode"; mode: OracleMode } // いつでも（選択待ちの途中でも）送れる
    | { type: "setPayToNegate"; enabled: boolean } // ⚠️ **廃止予定・効果は無い**（2026-08-17。効果ごとに聞く形へ移した）。UI からトグルが消えたら PlayerState.payToNegate ごと削除する。// 「手札を破棄して効果を受けない」（BS08竜騎集う円卓Lv2）を払うかどうかの方針を切り替える。
    // 効果の判定自体は装甲と同じ同期の述語なので、**その場で聞くのではなく、あらかじめ盤面の状態にしておく**（PlayerState.payToNegate）。
    // 手順の外側の操作なので、自分のターンでなくても選択待ち中でも受け付ける。既定は true（従来どおり払って防ぐ）
    | { type: "takeLife" }
    | { type: "pass" } // フラッシュの優先権を相手に渡す
    | { type: "nextPhase" } // main → attack
    | { type: "endTurn" }
    | { type: "surrender" }
