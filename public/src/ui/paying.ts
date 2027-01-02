// コスト支払いモードの状態と、残りコスト・軽減の計算
import { summonPayOffOptions, summonCostWithPayOff } from "../../../shared/summonPayOff"
import { summonCostWithPrelude, summonPreludeDestroyIds, summonPreludeReturnedCores, summonPreludeSpecs, validateSummonPreludeTargets, type SummonOrigin, type SummonPreludeSpec, type SummonPreludeTarget } from "../../../shared/rules/summonPrelude"
import type { SummonMode } from "../../../shared/rules/summonModes"
import { activeMainStepSelfSummon, activeMainSummonFromTrash } from "../../../shared/rules/mainStepSelfSummon"
import type { CardData, Color, GameView, PaySource } from "../../../server/src/type"
import { canPayNexusCostByMill, canPayNexusCostByReserveOneCore, canPaySummonCostByHandDiscard, cantSummonByCostDenial, currentSummonCost, effectiveCost, exSymbolsOfTrashCard, selfMillDeckSpec, soulCorePaymentError, summonSoulCoreDiscount, summonSurcharge } from "../../../shared/cost"
import { activeFlashSummonFromTrash, activeSummonTrashCoreToFieldGrant, battlers, flashHandSummonKind, flashSummonPayableInstanceIds, grandwalkerPayCandidates, grandwalkerPayCoresAvailable, isSokuHandSummon, isSoulSokuSummon, hasKeyword, minLevelCores, placedCoresForSummon, reserveOrGrandwalkerEffect, sokuPayableInstanceIds, summonLevelCostBonus, summonLv1Lock, summonMinCores, trashCoreToFieldCandidates, handSizeOf, payAssistCandidates, type GrandwalkerPayEntry, type ReserveOrGrandwalkerEffect, type SummonTrashCoreToFieldGrant, type TrashCoreToFieldPayEntry } from "../../../shared/rules"
import { master } from "../renderer"
import { oppReservePayAllowance } from "../../../shared/rules/oppReservePay"
import { changeOppReservePayAllowance } from "../../../shared/rules/handAbilityCost"
import { isChangeEntry } from "../../../shared/rules/targetFilter"
import { matchesPick } from "../../../shared/rules/cardPick"
import { isTrashCardProtected } from "../../../shared/rules/level"

// 支払いに使える自分のフィールドのコア総数（スピリット/ネクサス上）。
// 【神速】召喚のときは基礎ルールでリザーブのみのため、sokuPaySourceGrant が許可した対象だけ数える
// 【ソウル神速】は余分（COST_MODEL §11）のみフィールドから支払える（判定はサーバー validateSummon と同一の共有実装）
export function payableFieldCores(view: GameView, cardId: string, zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand"): number {
    const player = view.players[view.you]
    const card = master(cardId)
    const allowed =
        zone === "tegamotoFaceDown"
            ? null
            : (() => {
                  const flashKind = flashHandSummonKind(view, view.you, cardId, zone)
                  return flashKind === "soulSoku" && summonSurcharge(view, view.you, card, false, [], undefined) === 0
                      ? sokuPayableInstanceIds(view, view.you, "shinsokuName")
                      : flashSummonPayableInstanceIds(view, view.you, cardId, zone)
              })()
    if (allowed !== null && allowed.size === 0) return 0
    // コアの下限（天守閣・マサムネなど）で取れないぶんは数えない。下限の判定はサーバーにしか無いので
    // GameView.costRemovalAllowed（[ソウルコア]込みの取り除ける合計）を使う（#743・#1279）
    const field = [...battlers(player), ...player.field.nexuses]
        .filter((i) => allowed === null || allowed.has(i.instanceId))
        .reduce((sum, i) => sum + (view.costRemovalAllowed?.[i.instanceId] ?? view.costSpendable?.[i.instanceId] ?? i.cores), 0)
    // 【音速】（#2525）：創界神ネクサスのコアは召喚コスト（余分コストを除く）まで支払いに数える（Q1026・Q1028）
    const onsoku = zone === "tegamotoFaceDown" ? undefined : reserveOrGrandwalkerEffect(view, view.you, cardId, zone)
    if (onsoku === undefined) return field
    const summonCostPart = Math.max(0, effectiveCost(view, view.you, card, false, [], false, true, false, zone === "tegamoto" ? "tegamoto" : undefined) - summonSurcharge(view, view.you, card, false, [], undefined))
    return field + Math.min(grandwalkerPayCoresAvailable(view, view.you, onsoku.grandwalkerPay.pick), summonCostPart)
}

// 1個体から支払いに使える通常コアの数。[ソウルコア]（専用ボタンで払う）と、コアの下限（GameView.costSpendable。#743）で取れないぶんを除く
export function spendableNormals(view: GameView, inst: { instanceId: string; cores: number }): number {
    const soul = view.players[view.you].soulCore
    const soulHere = soul?.zone === "instance" && soul.instanceId === inst.instanceId ? 1 : 0
    // 発生源の Lv 維持の下限（effectCostPay.sourceKeep。BSC18-028）では、その数を下回って取れない
    const keep = view.pendingChoice?.effectCostPay?.sourceKeep
    const sourceCap = keep !== undefined && keep.instanceId === inst.instanceId ? Math.max(0, inst.cores - keep.keepCores) : Infinity
    return Math.min(inst.cores - soulHere, view.costSpendable?.[inst.instanceId] ?? Infinity, sourceCap)
}

// コストだけの支払い（ブロックの追加コスト・【迷彩】・手札から使う効果）。置くコアが無いので[ソウルコア]は「コストに使う」だけ選べる
export function payingIsCostOnly(paying: PayingState): boolean {
    return paying.forBlock !== undefined || paying.forMeisai !== undefined || paying.forAttack !== undefined || paying.forHandAbility !== undefined
}

// 支払いモードで満たすべきコア数を、コスト（①）と置くコア（②）に分けて返す。
// 2段の画面（payStages.ts）はこの分け方で数える。段の無い支払い（ブロック・迷彩・分離など）は合計を cost 側に置く
export function payingStageNeeds(view: GameView, paying: PayingState): { cost: number; place: number } {
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return { cost: 0, place: 0 }
    if (paying.forBlock !== undefined) return { cost: paying.forBlock.need, place: 0 }
    if (paying.forAttack !== undefined) return { cost: paying.forAttack.need, place: 0 }
    if (paying.forHandAbility !== undefined) return { cost: paying.forHandAbility.need, place: 0 }
    if (paying.forMeisai !== undefined) {
        const cost = paying.forMeisai.placing === true ? Math.min(paying.forMeisai.costNeed ?? 0, paying.forMeisai.need) : paying.forMeisai.need
        return { cost, place: paying.forMeisai.need - cost }
    }
    const card = master(cardId)
    // ブレイヴの分離（§6.3・§6.4）はコストが無く、必要なのは置くコア（スピリット状態のLv1維持コスト）だけ
    if (paying.forDetachBraveInstanceId !== undefined || paying.forBraveKeep !== undefined) {
        return { cost: 0, place: minLevelCores(card) }
    }
    // 代替召喚（ネクサスをデッキの下に戻して払う）は召喚コストが0になる
    const exSymbols = exReductionSymbolsFor(view, paying.exReductionTrashIndices)
    const payOff = paying.payOffInstanceId === undefined ? undefined : summonPayOffOptions(view, view.you, cardId).find((o) => o.targetInstanceId === paying.payOffInstanceId)
    // サーバーの支払いと同じ出どころを渡す（違うと、手札にある間だけのコスト変更・軽減が外れて払えなくなる）。
    // 手元からの召喚は手札と同じ、手元からのマジックは手札以外（validateSummon・validateCastMagic）
    const fromTrash = paying.fromTrash === true || paying.choiceZone === "trash"
    const isMagicUse = paying.asMagic === true || card.type === "magic"
    const fromHand = paying.fromTrash !== true && !(isMagicUse && (paying.fromTegamoto === true || paying.fromTegamotoFaceDown === true))
    const isSoku = !isMagicUse && !fromTrash && paying.mode?.kind === "soku"
    const isSoulSoku = !isMagicUse && !fromTrash && paying.fromTegamotoFaceDown !== true && paying.forChoiceCardIndex === undefined && isSoulSokuSummon(view, view.you, cardId)
    const isSoulCoreToTrash = !isMagicUse && !fromTrash && paying.fromTegamotoFaceDown !== true && paying.forChoiceCardIndex === undefined && paying.mode?.kind === "soulCoreToTrash"
    const isFlashGwPay = !isMagicUse && !fromTrash && paying.fromTegamotoFaceDown !== true && paying.forChoiceCardIndex === undefined && paying.mode?.kind === "flashSummon" && paying.mode.grandwalkerPaySourceId !== undefined
    const excludeSymbolIds = !isMagicUse && !fromTrash && paying.fromTegamotoFaceDown !== true && paying.forChoiceCardIndex === undefined && paying.mode?.kind === "flashSummon" && paying.mode.returnSpiritInstanceId !== undefined ? new Set([paying.mode.returnSpiritInstanceId]) : undefined
    const millDeckCount = !isMagicUse && !fromTrash && paying.fromTegamotoFaceDown !== true && !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay && paying.forChoiceCardIndex === undefined ? (paying.millDeckCount ?? 0) : 0
    const costOrigin = fromTrash ? "trash" : paying.fromTegamotoFaceDown === true ? "tegamotoFaceDown" : paying.fromTegamoto === true ? "tegamoto" : undefined
    const canPrelude = !isMagicUse && !fromTrash && !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay && paying.forChoiceCardIndex === undefined && !paying.altSummonNexusInstanceIds && paying.substituteInstanceId === undefined && payOff === undefined
    const isFreeFlashTrash =
        fromTrash &&
        view.isFlashTiming &&
        card.effects.some((e) => e.kind === "flashSummonFromHand" && e.from === "handOrTrash" && e.payment === "free")
    const flashTrashPermit = fromTrash && view.isFlashTiming ? activeFlashSummonFromTrash(view, view.you, cardId) : null
    const mainSelfHand = !isMagicUse && !fromTrash && paying.mode?.kind === "mainStepSelfSummon" ? activeMainStepSelfSummon(view, view.you, cardId, "hand") : null
    const mainSelfTrash = fromTrash ? activeMainStepSelfSummon(view, view.you, cardId, "trash") : null
    const fixedFlashTrashCost = mainSelfHand?.fixedCost ?? mainSelfTrash?.fixedCost ?? (flashTrashPermit?.payRequirement === "fixed" ? flashTrashPermit.fixedCost : undefined)
    const cost = paying.payAllCost !== undefined
        ? paying.payAllCost
        : paying.altSummonNexusInstanceIds || isFreeFlashTrash || (fromTrash && activeMainSummonFromTrash(view, view.you, cardId) !== null)
          ? 0
          : fixedFlashTrashCost !== undefined
            ? fixedFlashTrashCost
          : isSoulSoku || isSoulCoreToTrash
            ? 1 + summonSurcharge(view, view.you, card, false, [], undefined)
            : isFlashGwPay
              ? summonSurcharge(view, view.you, card, false, [], undefined)
              : payOff !== undefined
              ? summonCostWithPayOff(view, view.you, cardId, payOff, exSymbols)
              : canPrelude
                ? summonCostWithPrelude(view, view.you, cardId, paying.preludeTargets, {
                      exReductionSymbols: exSymbols,
                      fromHand,
                      ...(costOrigin !== undefined ? { origin: costOrigin } : {}),
                      summonOrigin: payingSummonOrigin(paying),
                      ...(paying.useOptionalCost !== undefined ? { costOverride: paying.useOptionalCost } : {}),
                      ...(millDeckCount > 0 ? { millDeckCount } : {}),
                      ...(paying.flashTrashExcludeIndices && paying.flashTrashExcludeIndices.length > 0 ? { flashTrashExcludeCount: paying.flashTrashExcludeIndices.length } : {}),
                      ...(isSoku ? { viaShinsoku: true } : {}),
                      ...(excludeSymbolIds !== undefined ? { excludeSymbolIds } : {}),
                      ...(paying.mode?.kind === "flashSummon" ? { flashSummonEffectId: paying.mode.effectId } : {}),
                  })
                : effectiveCost(view, view.you, card, false, exSymbols, false, fromHand, false, costOrigin, isMagicUse ? undefined : paying.useOptionalCost, isMagicUse, false, millDeckCount, undefined, undefined, paying.flashTrashExcludeIndices?.length ?? 0, isSoku, excludeSymbolIds, !isMagicUse && paying.mode?.kind === "flashSummon" ? paying.mode.effectId : undefined)
    // 置くコア数。サーバー（placedCoresForSummon）と同じ計算。《真界放》マーカー付きで
    // [ソウルコア]を維持コアに使う選択ならwaiver配置（1コア）になる
    const maintain =
        isMagicUse || paying.braveTargetInstanceId !== undefined
            ? 0
            : placedCoresForSummon(card, paying.level, { placeSoulCoreFromReserve: paying.placeSoulCore === true, cores: paying.cores, levelCostBonus: summonLevelCostBonus(view, view.you, card), lv1Lock: summonLv1Lock(view, view.you, card) })
    // 代替コスト（手札破棄／デッキ破棄）は**コスト側だけ**を肩代わりする（置くコアには使えない）
    const alt = payingAltPay(view, paying)
    // kind:"payAssistByExhaust"（BS16-021）：疲労させたスピリット1体につきeffect.cost分、
    // 召喚コストを肩代わりする（置くコアには使えない）
    const shinsokuDiscount = payingShinsokuAssistDiscount(view, paying)
    const baseCost = Math.max(0, cost - Math.min(alt.used, cost) - shinsokuDiscount)
    const soulForCost = paying.useSoulCore === true || (paying.soulPayInstanceId !== undefined && paying.soulPayMode !== "maintain")
    const soulDiscount = !isMagicUse && !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay ? summonSoulCoreDiscount(view, view.you, card, baseCost, soulForCost) : 0
    return { cost: baseCost - soulDiscount, place: maintain }
}

// 支払い元ごとのコア内訳（通常コアと[ソウルコア]を分けて持つ。将来[ソウルコア]が稼働したときにバッジを足せる形）
export interface PaySourceSplit {
    normal: number
    soul: number
}

export function paySourceSplitOf(paying: PayingState, sourceId: "reserve" | string): PaySourceSplit {
    if (sourceId === "reserve") {
        return {
            normal: (paying.costReserve ?? 0) + (paying.placeReserve ?? 0),
            soul: paying.useSoulCore === true || paying.placeSoulCore === true ? 1 : 0,
        }
    }
    return {
        normal: paying.assigned[sourceId] ?? 0,
        soul: paying.soulPayInstanceId === sourceId ? 1 : 0,
    }
}

// 支払いモードで満たすべき合計コア数（フィールド割り当て＋リザーブの合計がこれに達すれば送信可能）
export function payingNeed(view: GameView, paying: PayingState): number {
    const n = payingStageNeeds(view, paying)
    return n.cost + n.place
}

// 2段の画面で、その段にいま積んである数（リザーブ・フィールド・[ソウルコア]）。
// [ソウルコア]は、コスト支払いに使う／フィールドの個体の上からコストとして使うのは①、維持コアとして置くのは②に数える
export function payingStageFilled(paying: PayingState, stage: "cost" | "place"): number {
    const sumOf = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0)
    const costField = sumOf(paying.costAssigned ?? {})
    if (stage === "cost") {
        return (paying.costReserve ?? 0) + costField + (paying.oppReserveCores ?? 0) + (paying.useSoulCore === true ? 1 : 0) + (paying.soulPayInstanceId !== undefined && paying.soulPayMode !== "maintain" ? 1 : 0)
    }
    return (paying.placeReserve ?? 0) + (sumOf(paying.assigned) - costField) + (paying.placeSoulCore === true ? 1 : 0) + (paying.soulPayInstanceId !== undefined && paying.soulPayMode === "maintain" ? 1 : 0)
}

// 支払いモードでの残り不足コア数（0なら送信可能）
export function payingRemaining(view: GameView, paying: PayingState): number {
    if (payingCardId(view, paying) === undefined) return 0
    // 2段の画面は、リザーブの取り分も画面の上で数えているので、段ごとの不足の合計で見る
    if (paying.step !== undefined) {
        const n = payingStageNeeds(view, paying)
        const stageShort = Math.max(n.cost - payingStageFilled(paying, "cost"), 0) + Math.max(n.place - payingStageFilled(paying, "place"), 0)
        // ブロックの fieldCoreToTrash 分はリザーブで埋めても不足のまま（BS25-015）
        const fieldShort = Math.max(0, (paying.forBlock?.fieldNeed ?? 0) - Object.values(paying.assigned).reduce((a, b) => a + b, 0) - (paying.soulPayInstanceId !== undefined ? 1 : 0))
        return Math.max(stageShort, fieldShort)
    }
    const need = payingNeed(view, paying)
    const assignedTotal = Object.values(paying.assigned).reduce((a, b) => a + b, 0)
    // 案B-inside: reserve の数値には[ソウルコア]が含まれる。使う選択ならそのまま、使わないなら通常コアぶんを差し引く
    const soulInReserve = view.players[view.you].soulCore?.zone === "reserve"
    // [ソウルコア]をコストか維持コアに使う選択なら総コア、使わないなら通常コアで支払い力を見る
    const soulUsed = paying.useSoulCore === true || paying.placeSoulCore === true
    const reserve = soulUsed
        ? view.players[view.you].reserve
        : view.players[view.you].reserve - (soulInReserve ? 1 : 0)
    // フィールドの個体から[ソウルコア]を支払うとき（soulPayInstanceId）も1個ぶん支払い力に数える
    const soulFromField = paying.soulPayInstanceId !== undefined ? 1 : 0
    const fieldShort = Math.max(0, (paying.forBlock?.fieldNeed ?? 0) - assignedTotal - soulFromField)
    return Math.max(need - reserve - assignedTotal - soulFromField - (paying.oppReserveCores ?? 0), fieldShort, 0)
}

// 支払いモード：コストをフィールドのコア／代替コストで賄うための一時状態
export interface PayingState {
    handIndex: number
    asMagic?: true // N3（BS32-040/042・X05-1）：スピリットカードをマジックとして使用している印（維持コア0・castMagic 送信）
    fromTegamoto?: true // handIndex を手元（tegamoto）の添字として読む。summon／castMagic にも付けて送る（#512）
    fromTegamotoFaceDown?: true // handIndex を裏向き手元（tegamotoFaceDown）の添字として読む（S3）
    fromTrash?: true // handIndex をトラッシュ（trashCards）の添字として読む（F8：BS31-088-2 の summonFromTrash）
    requiresSoulCore?: true // 支払いに[ソウルコア]を含めることが必須（F8：summonFromTrash／requiresSoulCorePayment マジック）
    // 選択待ち（pendingChoice）の解決として送る場合の手札インデックス。
    // 「コストを支払って召喚できる」起動効果（BS08帝竜騎サイクル＝summon{from:"hand"} の payCost）で、
    // リザーブだけでは払えないときに通常の召喚と同じ支払いUIを流用するためのもの。
    // 立っているときは summon ではなく resolveChoice を送る（2026-08-23）
    forChoiceCardIndex?: number
    // 選択待ちの解決として支払うとき、選んだカードがどのゾーンにあるか（既定は手札）。
    // "trash" のときは handIndex を trashCards の添字として読む
    // （BS07常闇の聖堂＝トラッシュから召喚／BS08-X33ミカファール＝トラッシュのマジックを使用。2026-08-24）
    choiceZone?: "hand" | "trash"
    targetInstanceId?: string // マジックで対象選択済みの場合のみ
    level?: number // 召喚レベル指定用
    cores?: number // 置くコアの数（level より優先）
    substituteInstanceId?: string // 入れ替え召喚の入れ替え元
    braveTargetInstanceId?: string // ダイレクトブレイヴの合体先スピリット（維持コアは置かない）
    altSummonNexusInstanceIds?: string[] // 代替召喚でデッキの下に戻すネクサス（召喚コストは0になる）
    // 支払いの3つ目の起点（BRAVE.md §6.4）：**メインステップの任意分離**。
    // 手札／トラッシュのカードではなく**場の合体中ブレイヴ**が起点で、必要数はそのブレイヴの
    // スピリット状態のLv1維持コスト。立っているときは summon ではなく detachBrave を送る。
    // リザーブだけで払えるときは支払いモードに入らず、そのまま detachBrave を送っている
    forDetachBraveInstanceId?: string
    // 支払いの4つ目の起点（BRAVE.md §6.3）：**場を離れるときにブレイヴを残す**ときのコア。
    // 起点は場のどこにも無い（脇に置かれている）ので、カードと必要数を選択待ちから受け取って持つ。
    // 立っているときは resolveChoice（option＋paySources）を送る
    forBraveKeep?: { option: string; cardId: string; need: number }
    // 支払いの5つ目の起点：**ブロックの追加コスト**（制約 blockPayCost。26RDB01-X06）。
    // 起点はブロックするスピリット。block（instanceId＋paySources）を送る
    forBlock?: { instanceId: string; targetAttackerInstanceId?: string; need: number; fieldNeed?: number } // need＝合計（blockPayCost＋fieldCoreToTrash）、fieldNeed＝うちフィールドのコアでしか払えない分（BS25-015）
    // 支払いの7つ目の起点：**アタックの追加コスト**（制約 attackPayToll。26RSD06-011）。起点はアタックするスピリット。attack（instanceId＋paySources）を送る
    forAttack?: { instanceId: string; need: number; targetSpiritInstanceId?: string; coAttackerInstanceIds?: string[] }
    // 支払いの6つ目の起点：**【迷彩：N】のコスト**（PendingChoice.meisaiPay）。起点は指定しようとしている相手のスピリット。
    // resolveChoice（option＋paySources＋paySoulCoreFromReserve）を送る
    forMeisai?: { option: string; cardId: string; need: number; effectCost?: true; placing?: true; costNeed?: number; optionIndex?: number } // effectCost：効果の「Nコスト支払う」（PendingChoice.effectCostPay）。表示文言だけ違う。placing：効果による召喚の置くコア（自動でも確定ボタンまで送らない）
    // 手札のマジックのバースト効果を発揮する支払い（handBurstEffectGrant）。マジックの使用ではないので castMagic ではなく useHandBurstEffect を送る
    forHandBurst?: true
    // 手札からコストを払って使う効果（kind:"handActivated" の cost.pay）。castMagic ではなく useHandAbility を送る
    forHandAbility?: { effectId: string; need: number }
    assigned: Record<string, number> // instanceId -> 割り当てたコア数（2段の画面では①と②の合計。サーバーへはこれを送る）
    // 召喚・配置の2段の画面（payStages.ts）。step が立っているときだけ2段として扱い、自動送信しない。
    // ①②は画面の上で分けて数えるだけで、送る形は変えない（②のフィールド取り分 = assigned − costAssigned）
    step?: "cost" | "place"
    costAssigned?: Record<string, number>
    costReserve?: number // ①でリザーブから取った数（[ソウルコア]を除く）
    placeReserve?: number
    levelChoosable?: true // ②で Lv／置く数を選べる（通常の召喚・配置。入れ替え・ダイレクトブレイヴ・waiver 配置は固定）
    folded?: boolean // スマホで支払いの欄をたたんでいるか（場からコアを取るときに自分の場を隠さない。#962）
    // 代替コスト（コア以外での支払い）。1つにつきコスト1が減る
    discardHandIndices: number[] // 破棄する手札のindex（BS08ビクティム。スピリット召喚のみ）
    extraDiscardHandIndices?: number[] // kind:"summonExtraDiscard"（X13-12）の追加コストで破棄する手札のindex
    extraExcludeTrashIndices?: number[] // kind:"summonExtraExclude"（CB06-041）の追加コストでゲームから除外するトラッシュのindex
    millPay: number // デッキ破棄で払う枚数（BS04栄光の表彰台。ネクサス配置のみ）
    reserveOneCorePay?: boolean // BS42-095：リザーブのコア1個をトラッシュに置いて配置（ネクサス配置のみ）
    // kind:"payAssistByExhaust"（BS16-021）：疲労させて召喚コストの一部を肩代わりする自分のスピリット
    // （【神速】召喚のみ。任意で選ぶ。省略/空配列＝使わない）
    shinsokuAssistInstanceIds?: string[]
    // kind:"summonPayOff"：破壊して召喚コストを払ったものとして扱う個体（省略＝使わない）
    payOffInstanceId?: string
    // kind:"summonPrelude"（N3：BS39-023-1・BS39-040-1）：召喚前に破壊・疲労させる対象の選択
    preludeTargets?: SummonPreludeTarget[]
    // コストを減らす効果（preludeTargets・millDeckCount）を使うかを決め終えた（payStages.ts の payReducing）
    reduceDone?: boolean
    // リザーブの[ソウルコア]をコスト支払い1個ぶんとして使う（docs/design/SOULCORE.md 部品3）。
    // 支払いでプレイヤーが選ぶ（2026-10-05 ユーザー確認）。置くコアだけの支払いでは使わない
    useSoulCore?: boolean
    // [ソウルコア]を維持コアとして召喚/配置した個体に置く（2026-10-06。useSoulCoreとの排他）
    placeSoulCore?: boolean
    // フィールドの個体の上の[ソウルコア]をコスト支払いに使うときの支払い元（2026-10-06。
    // クリック回数ではなく対象カード上の専用ボタンで明示的に選ぶ。assignedとは独立に+1個）
    soulPayInstanceId?: string | undefined
    // [ソウルコア]の使い方: "cost"=コストとして支払う（→トラッシュ）/"maintain"=維持コアとして置く
    // （→召喚/配置した個体の上。2026-10-06 ユーザー確認。soulPayInstanceIdとセットで使う）
    soulPayMode?: "cost" | "maintain" | undefined
    // 《継召》(kind:"exTrashReduction")：除外して軽減するトラッシュのインデックス（trashCards内）。
    // summon アクションと一緒に送る（省略/空配列＝使わない）
    exReductionTrashIndices?: number[]
    flashTrashExcludeIndices?: number[] // F54C-10（BS54-X06・Q8556）：フラッシュ召喚でトラッシュからゲームから除外してコストを下げるカード
    millDeckCount?: number // F12（BS33-019-1）：召喚時にデッキ上から破棄する枚数（0〜maxCount）
    useOptionalCost?: number // N1（BS36 五賢龍帝）：任意コスト変更（コスト5として召喚等）で選んだコスト値
    payAllCost?: number // F47-33：「payAllCostコストで召喚コストすべてを支払う」を選んだときの額
    reserveOnlySummon?: true // メインステップの神速・神速封印召喚（#1756）、トラッシュからリザーブだけで払う召喚（CB04-034）。フィールドのコアを選ばせない
    mode?: SummonMode // 召喚の方式（#1756）
    oppReserveCores?: number // kind:"summonPayFromOppReserve"（BS36-016-2）：相手リザーブの通常コアから召喚コストに充当する個数（①のみ。0＝使わない明示。省略だとサーバーが不足分を自動充当する）
}

// この支払いで使える代替コストの種類と上限。
// kind が null なら代替コストは使えない（＝従来どおりコアだけで払う）
export interface AltPayInfo {
    kind: "handDiscard" | "mill" | "reserveOneCore" | null
    used: number
    max: number
}

// 《継召》(kind:"exTrashReduction")：除外するトラッシュカードのシンボル列（effectiveCost の第5引数へ渡す）。
// サーバー（RuleValidator.doValidateSummon）と同じ「除外カードのシンボル列」の作り方にすること
export function exReductionSymbolsFor(view: GameView, indices: number[] | undefined): Color[] {
    return (indices ?? []).flatMap((i) => exSymbolsOfTrashCard(view, view.you, i))
}

// 《継召》：同一カードごとの除外候補グループ。同一カードは1ボタンにまとめ、count で枚数を選ぶ
export interface ExReductionGroup {
    trashCardId: string // 除外候補のカード（trashCards の cardId）
    indices: number[] // そのカードの候補インデックス（trashCards 内・出現順）
    count: number // 選んだ枚数
}

// 《継召》：選ばれた除外カードが軽減に効く個数（色ごとに軽減シンボル数で頭打ち）。
// 軽減に効かない枚は対象外（ユーザー確定 2026-10-05）
export function exReductionEffectiveCount(card: CardData, symbols: Color[]): number {
    const budget = new Map<string, number>()
    for (const c of card.reduction) budget.set(c, (budget.get(c) ?? 0) + 1)
    let used = 0
    for (const c of symbols) {
        const b = budget.get(c) ?? 0
        if (b > 0) {
            budget.set(c, b - 1)
            used++
        }
    }
    return used
}

// 《継召》：各グループの選択枚数から、実際に除外する trashCards 内インデックスを返す
export function exReductionPickedIndices(groups: ExReductionGroup[]): number[] {
    return groups.flatMap((g) => g.indices.slice(0, g.count))
}

// 支払いモードで使える代替コストを求める。**サーバーの上限計算と同じ式にすること**
// （RuleValidator.summonHandDiscardPayAmount / nexusPay.nexusMillPayAmount。ズレると
//  「UIで選べるのにサーバーが弾く」形の食い違いになる）
// 支払い中のカードを取り出す（選択待ちの解決ならトラッシュを見ることもある）。
// **payingAltPay と payingRemaining は必ずこれを通す**（ゾーンの読み違いで別のカードを見ないように）
export function payingCardId(view: GameView, paying: PayingState): string | undefined {
    const player = view.players[view.you]
    if (paying.forBraveKeep !== undefined) return paying.forBraveKeep.cardId
    if (paying.forMeisai !== undefined) return paying.forMeisai.cardId
    if (paying.forBlock !== undefined) {
        const blockerId = paying.forBlock.instanceId
        return battlers(player).find((s) => s.instanceId === blockerId)?.cardId
    }
    if (paying.forAttack !== undefined) {
        const attackerId = paying.forAttack.instanceId
        return battlers(player).find((s) => s.instanceId === attackerId)?.cardId
    }
    if (paying.forDetachBraveInstanceId !== undefined) {
        return player.field.combinedBraves.find((b) => b.instanceId === paying.forDetachBraveInstanceId)?.cardId
    }
    if (paying.choiceZone === "trash" || paying.fromTrash === true) return player.trashCards[paying.handIndex]
    if (paying.fromTegamotoFaceDown === true) return player.tegamotoFaceDown?.[paying.handIndex]
    if (paying.fromTegamoto === true) return player.tegamoto[paying.handIndex]
    return player.hand?.[paying.handIndex]
}

// F8（BS31-088-2・BS31-101-2）：支払いに[ソウルコア]が必須のとき、shared/cost.ts の soulCorePaymentError で
// サーバーと同一条件を検証する。満たせば null、満たさなければ理由の文字列
export function payingSoulCoreError(view: GameView, paying: PayingState): string | null {
    if (paying.requiresSoulCore !== true) return null
    const cost = payingStageNeeds(view, paying).cost
    const paySources: PaySource[] | undefined =
        paying.soulPayInstanceId !== undefined && paying.soulPayMode !== "maintain"
            ? [{ instanceId: paying.soulPayInstanceId, count: 1, includeSoulCore: true }]
            : undefined
    return soulCorePaymentError({
        cost,
        paySoulCoreFromReserve: paying.useSoulCore === true,
        paySources,
        soulCore: view.players[view.you].soulCore,
    })
}

export function payingAltPay(view: GameView, paying: PayingState): AltPayInfo {
    if (paying.fromTrash === true || paying.payAllCost !== undefined) return { kind: null, used: 0, max: 0 }
    const player = view.players[view.you]
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return { kind: null, used: 0, max: 0 }
    const card = master(cardId)
    const cost = effectiveCost(view, view.you, card, false, exReductionSymbolsFor(view, paying.exReductionTrashIndices))
    if (card.type === "spirit" && canPaySummonCostByHandDiscard(view, view.you)) {
        // 召喚するカード自身は破棄に使えないので手札枚数から1枚引く
        const max = Math.min(cost, Math.max(0, handSizeOf(player) - 1))
        return { kind: "handDiscard", used: paying.discardHandIndices.length, max }
    }
    if (card.type === "nexus" && canPayNexusCostByReserveOneCore(view, view.you) && player.reserve >= 1 && cost > 1) {
        return { kind: "reserveOneCore", used: paying.reserveOneCorePay === true ? cost - 1 : 0, max: cost - 1 }
    }
    if (card.type === "nexus" && canPayNexusCostByMill(view, view.you)) {
        // 配置コストは**コア払いと併用できない**ので、選べるのは「全額デッキ破棄」か「使わない」の二択。
        // デッキが実効コストに足りなければ全額払えない＝この支払い方法自体が使えない
        if (player.deckCount < cost) return { kind: null, used: 0, max: 0 }
        return { kind: "mill", used: paying.millPay, max: cost }
    }
    return { kind: null, used: 0, max: 0 }
}

// kind:"payAssistByExhaust"：この支払いで選べる肩代わり候補
export function payingShinsokuAssistCandidates(view: GameView, paying: PayingState): { instanceId: string; discount: number }[] {
    if (paying.fromTrash === true || paying.payAllCost !== undefined) return []
    const card = payingCardId(view, paying)
    if (card === undefined) return []
    return payAssistCandidates(view, view.you, { cardId: card, flash: isSokuHandSummon(view, view.you, card) })
}

// 選択済みの肩代わり候補ぶんの合計割引
export function payingShinsokuAssistDiscount(view: GameView, paying: PayingState): number {
    const candidates = new Map(payingShinsokuAssistCandidates(view, paying).map((c) => [c.instanceId, c.discount]))
    return (paying.shinsokuAssistInstanceIds ?? []).reduce((sum, id) => sum + (candidates.get(id) ?? 0), 0)
}

// 【音速】（#2525）の支払い中か。①コスト段で創界神ネクサスを押した分（costAssigned のうち候補の個体）が
// 創界神支払いになり、残り計算（payingStageFilled）にもそのまま入る
export function payingOnsokuEntry(view: GameView, paying: PayingState): ReserveOrGrandwalkerEffect | undefined {
    if (paying.asMagic === true || paying.fromTrash === true || paying.forChoiceCardIndex !== undefined || paying.mode?.kind !== "flashSummon" || paying.mode.trashCoreToFieldPay === true) return undefined
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return undefined
    const entry = reserveOrGrandwalkerEffect(view, view.you, cardId, paying.fromTegamoto === true ? "tegamoto" : "hand")
    return entry !== undefined && paying.mode.effectId === entry.id ? entry : undefined
}

// ①コスト段で創界神ネクサスに割り当てた分（payingShinsokuAssistDiscount と並ぶ肩代わり額）
export function payingGrandwalkerAssigned(view: GameView, paying: PayingState): GrandwalkerPayEntry[] {
    const entry = payingOnsokuEntry(view, paying)
    if (entry === undefined) return []
    const candidateIds = new Set(grandwalkerPayCandidates(view, view.you, entry.grandwalkerPay.pick).map((i) => i.instanceId))
    return Object.entries(paying.costAssigned ?? {})
        .filter(([id, n]) => candidateIds.has(id) && n > 0)
        .map(([instanceId, count]) => ({ instanceId, count }))
}

// F5253-29（BS53-029）：トラッシュの[ソウルコア]以外のコアを自分のスピリット/創界神ネクサスに置いて払う支払い中か
export function payingTrashCoreToFieldGrant(view: GameView, paying: PayingState): SummonTrashCoreToFieldGrant | undefined {
    if (paying.asMagic === true || paying.fromTrash === true || paying.forChoiceCardIndex !== undefined || paying.mode?.kind !== "flashSummon" || paying.mode.trashCoreToFieldPay !== true) return undefined
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return undefined
    return activeSummonTrashCoreToFieldGrant(view, view.you, cardId)
}

// ①コスト段でスピリット/創界神ネクサスに割り当てたトラッシュからのコア置き先（paySources とは分けて送る）
export function payingTrashCoreToFieldAssigned(view: GameView, paying: PayingState): TrashCoreToFieldPayEntry[] {
    const grant = payingTrashCoreToFieldGrant(view, paying)
    if (grant === undefined) return []
    const candidateIds = new Set(trashCoreToFieldCandidates(view, view.you, grant.to).map((c) => c.inst.instanceId))
    return Object.entries(paying.costAssigned ?? {})
        .filter(([id, n]) => candidateIds.has(id) && n > 0)
        .map(([instanceId, count]) => ({ instanceId, count }))
}


// 相手リザーブから召喚コストに充当できる上限（BS36-016-2）。効果が無い／対象外の支払いでは0。
// 【ソウル神速】は handUsageOptions と同じく対象外（コストが[ソウルコア]1個の形のため）
export function payingOppReserveMax(view: GameView, paying: PayingState): number {
    if (
        paying.asMagic === true ||
        paying.fromTrash === true ||
        paying.forChoiceCardIndex !== undefined ||
        paying.forMeisai !== undefined ||
        paying.forBlock !== undefined ||
        paying.forAttack !== undefined ||
        paying.forBraveKeep !== undefined ||
        paying.forDetachBraveInstanceId !== undefined ||
        paying.forHandBurst === true ||
        paying.altSummonNexusInstanceIds !== undefined ||
        paying.payAllCost !== undefined
    ) return 0
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return 0
    const card = master(cardId)
    if (paying.forHandAbility !== undefined) {
        const eff = card.effects.find((e) => e.kind === "handActivated" && e.id === paying.forHandAbility!.effectId)
        if (!eff || eff.kind !== "handActivated" || !isChangeEntry(eff)) return 0
        return Math.min(changeOppReservePayAllowance(view, view.you, card), payingStageNeeds(view, paying).cost)
    }
    if (card.type !== "spirit" && card.type !== "brave" && card.type !== "ultimate") return 0
    if (isSoulSokuSummon(view, view.you, cardId)) return 0
    return Math.min(oppReservePayAllowance(view, view.you, card), payingStageNeeds(view, paying).cost)
}

// ブロックの fieldCoreToTrash 分（フィールドのコアでしか払えない分）を満たしているか。
// リザーブ・リザーブの[ソウルコア]は数えず、場の割り当てと場の[ソウルコア]だけ数える
export function payingBlockFieldSatisfied(paying: PayingState): boolean {
    const fieldNeed = paying.forBlock?.fieldNeed ?? 0
    if (fieldNeed <= 0) return true
    const assignedTotal = Object.values(paying.assigned).reduce((a, b) => a + b, 0)
    return assignedTotal + (paying.soulPayInstanceId !== undefined ? 1 : 0) >= fieldNeed
}

// F12（BS33-019-1）：召喚時にデッキ上から破棄できる最大枚数（対象外の支払いなら 0）
export function payingMillDeckMax(view: GameView, paying: PayingState): number {
    if (
        paying.fromTrash === true ||
        paying.asMagic === true ||
        paying.altSummonNexusInstanceIds !== undefined ||
        paying.forChoiceCardIndex !== undefined ||
        paying.forMeisai !== undefined ||
        paying.forBlock !== undefined ||
        paying.forAttack !== undefined ||
        paying.forBraveKeep !== undefined ||
        paying.forDetachBraveInstanceId !== undefined ||
        paying.forHandBurst === true ||
        paying.forHandAbility !== undefined ||
        paying.fromTegamotoFaceDown === true ||
        paying.payAllCost !== undefined
    ) return 0
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return 0
    const card = master(cardId)
    if (card.type !== "spirit" && card.type !== "brave" && card.type !== "ultimate") return 0
    const spec = selfMillDeckSpec(view, view.you, card, false, paying.fromTegamoto === true ? "tegamoto" : "hand")
    if (!spec) return 0
    return Math.min(spec.maxCount, view.players[view.you].deckCount)
}

// Q5530：破棄枚数 count のときのコスト＋最小維持コアが払えるか（召喚できない枚数は選べない）
export function payingMillDeckCountAffordable(view: GameView, paying: PayingState, count: number): boolean {
    const max = payingMillDeckMax(view, paying)
    if (count < 0 || count > max) return false
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return false
    const card = master(cardId)
    const millSpec = paying.fromTegamotoFaceDown === true ? null : selfMillDeckSpec(view, view.you, card, false, paying.fromTegamoto === true ? "tegamoto" : "hand")
    if (millSpec && cantSummonByCostDenial(view, view.you, card, "hand", currentSummonCost(view, view.you, card, "hand") + count * millSpec.per) !== null) return false
    const cost = payingStageNeeds(view, { ...paying, millDeckCount: count }).cost
    const minPlace = paying.braveTargetInstanceId !== undefined ? 0 : summonMinCores(view, view.you, card)
    const totalCores = view.players[view.you].reserve + payableFieldCores(view, cardId, paying.fromTegamotoFaceDown === true ? "tegamotoFaceDown" : paying.fromTegamoto === true ? "tegamoto" : "hand")
    return totalCores >= cost + minPlace
}

// 召喚するカードの出どころ（paying.handIndex はその置き場での位置。#2559）
function payingSummonOrigin(paying: PayingState): SummonOrigin {
    return paying.fromTegamotoFaceDown === true
        ? { zone: "tegamotoFaceDown", index: paying.handIndex }
        : paying.fromTegamoto === true
          ? { zone: "tegamoto", index: paying.handIndex }
          : { zone: "hand", index: paying.handIndex }
}

// kind:"summonPrelude"（N3：BS39-023-1・BS39-040-1）：この支払いで発動する召喚前効果の一覧。
// 裏向き手元からは自身の効果は出ないが、場の発生源の効果は出る（Q653）
export function payingPreludeSpecs(view: GameView, paying: PayingState): SummonPreludeSpec[] {
    if (
        paying.fromTrash === true ||
        paying.asMagic === true ||
        paying.altSummonNexusInstanceIds !== undefined ||
        paying.substituteInstanceId !== undefined ||
        paying.forChoiceCardIndex !== undefined ||
        paying.forMeisai !== undefined ||
        paying.forBlock !== undefined ||
        paying.forAttack !== undefined ||
        paying.forBraveKeep !== undefined ||
        paying.forDetachBraveInstanceId !== undefined ||
        paying.forHandBurst === true ||
        paying.forHandAbility !== undefined ||
        paying.payAllCost !== undefined
    ) return []
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return []
    const card = master(cardId)
    if (card.type !== "spirit" && card.type !== "brave" && card.type !== "ultimate") return []
    return summonPreludeSpecs(view, view.you, cardId, payingSummonOrigin(paying))
}

export function payingPreludeError(view: GameView, paying: PayingState): string | null {
    if (payingPreludeSpecs(view, paying).length === 0) return null
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return null
    return validateSummonPreludeTargets(view, view.you, cardId, paying.preludeTargets, payingSummonOrigin(paying))
}

export function payingPreludeDestroyIds(view: GameView, paying: PayingState): Set<string> {
    if (payingPreludeSpecs(view, paying).length === 0) return new Set()
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return new Set()
    return summonPreludeDestroyIds(view, view.you, cardId, paying.preludeTargets, payingSummonOrigin(paying))
}

export function payingPreludeReturnedCores(view: GameView, paying: PayingState): { normal: number; soul: boolean } {
    if (payingPreludeSpecs(view, paying).length === 0) return { normal: 0, soul: false }
    const cardId = payingCardId(view, paying)
    if (cardId === undefined) return { normal: 0, soul: false }
    return summonPreludeReturnedCores(view, view.you, cardId, paying.preludeTargets, payingSummonOrigin(paying))
}

// 召喚の追加コストの手札が「破棄」ではなく「ゲームから除外」か
export function extraCostExcludes(card: CardData): boolean {
    return card.effects.some((e) => e.kind === "summonExtraDiscard" && e.dest === "exclude")
}

// 召喚のために破棄する手札（kind:"summonExtraDiscard"（X13-12）と、手札の破棄で払うフラッシュ召喚（SD41-002））。
// exceptIndex＝召喚するカード自身（手札から出すとき）。flashFree＝いまコストを払わないフラッシュ召喚で出そうとしているか
export function summonExtraDiscardPlan(view: GameView, card: CardData, exceptIndex: number | null, flashFree: boolean): { count: number; eligible: number[] } | null {
    const extra = card.effects.find((e) => e.kind === "summonExtraDiscard")
    const flash = flashFree ? card.effects.find((e) => e.kind === "flashSummonFromHand" && e.payment === "free" && e.discardHandCost !== undefined) : undefined
    const count = extra?.kind === "summonExtraDiscard" ? extra.count : flash?.kind === "flashSummonFromHand" && flash.payment === "free" ? flash.discardHandCost : undefined
    if (count === undefined) return null
    const cardType = extra?.kind === "summonExtraDiscard" ? extra.cardType : undefined
    const eligible = (view.players[view.you].hand ?? []).flatMap((id, i) =>
        i !== exceptIndex && (cardType === undefined || master(id).type === cardType) ? [i] : [])
    return { count, eligible }
}

// 召喚の追加コストでトラッシュからゲームから除外するカード（kind:"summonExtraExclude"：CB06-041）
// fromTrash＝トラッシュにあるこのカードを召喚するとき（「〜7枚をゲームから除外することで、コストを支払わずに召喚する」CB15-029 もここで選ぶ）
export function summonExtraExcludePlan(view: GameView, card: CardData, reservedTrashIndices?: readonly number[], fromTrash = false): { count: number; eligible: number[] } | null {
    const extra = (fromTrash ? activeMainSummonFromTrash(view, view.you, card.cardId)?.excludeTrash : undefined) ?? card.effects.find((e) => e.kind === "summonExtraExclude")
    if (extra === undefined) return null
    const reserved = new Set(reservedTrashIndices ?? [])
    const trash = view.players[view.you].trashCards
    const eligible = trash.flatMap((id, i) =>
        !reserved.has(i) && !isTrashCardProtected(id, view, view.you, view.you, card.cardId) && matchesPick(id, extra.pick, undefined, card.cardId, view, view.you) ? [i] : [])
    return { count: extra.count, eligible }
}
