// 対戦中のクリック操作：手札・スピリットを押したときの召喚・アタック・選択の応答
import { nexusKindRules } from "../../../shared/rules/grandwalker"
import type { CardData, GameAction, GameView, PaySource } from "../../../server/src/type"
import { flashSummonEntryIsReserveOnly, flashSummonTrashExcludeCandidates, flashSummonTrashExcludeCostMod, type GrandwalkerPayEntry, type TrashCoreToFieldPayEntry } from "../../../shared/rules/flashSummon"
import { accelOf, attackingIds, battleSides, coAttackCandidatesFor, battlers, combatants, findCombatant, normalWithSoulCoreEffect, ownHandKeyword, onlyColors, magicEffectsOf } from "../../../shared/rules"
import { isChangeEntry } from "../../../shared/rules/targetFilter"
import { handUsageOptions, handUseDenialReason, tegamotoFaceDownUsageOptions, tegamotoUsageOptions, trashKourinOptions, type HandUsageOption } from "../../../shared/rules/handUsage"
import type { SummonMode } from "../../../shared/rules/summonModes"
import { activeMainStepSelfSummon, activeMainSummonFromTrash } from "../../../shared/rules/mainStepSelfSummon"
import { magicUseTiming } from "../../../shared/magicTiming"
import { canBlockAttacker, canDirectAttack, effectiveCost, master, matchesDirectedAttackFilter, showToast } from "../renderer"
import { summonPayOffOptions } from "../../../shared/summonPayOff"
import { summonPreludeSpecs, type SummonOrigin, type SummonPreludeTarget } from "../../../shared/rules/summonPrelude"
import { exReductionSymbolsFor, type ExReductionGroup, payableFieldCores, payingMillDeckCountAffordable, payingOnsokuEntry, payingStageNeeds, payingTrashCoreToFieldGrant, summonExtraDiscardPlan, summonExtraExcludePlan } from "./paying"
import { extraExcludeHasChoice, pickAutoSummonExtraExclude } from "../../../shared/rules/summonExtraExclude"
import { activeFlashSummonFromTrash, canAltSummonFromHand, flashHandSummonKind, isSokuHandSummon, isSoulSokuSummon, attackTollTotal, attackHandDiscardRequirement, attackSelfCoreToll, blockSelfCoreToll, attackPayTollCount, instMinLevelCores, payAssistCandidates, placedCoresForSummon, summonLevelCostBonus, summonLv1Lock, summonLevels, summonMinCores, timedContentsOn } from "../../../shared/rules"
import { canCastMagicBySoulCoreOnly, canPayNexusCostByMill, canPayNexusCostByReserveOneCore, canPaySummonCostByHandDiscard, exTrashReductionCandidateIndices, handAbilityEffectiveCost, hasSummonSoulCoreAsTwo, onSummonMovesReserveSoulCore, selfMillDeckSpec, soulCorePaymentChoosable, summonSurcharge } from "../../../shared/cost"
import { braveCombineCandidates, canBattleSwapSummon, isSummonableCardType } from "../../../shared/summon"
import { blockFieldCoreTollCount, blockPayCost } from "../../../shared/block"
import { oppReservePayAllowance } from "../../../shared/rules/oppReservePay"
import { changeOppReservePayAllowance } from "../../../shared/rules/handAbilityCost"
import { startChoicePaying, assignPayCore } from "./payInput"
import { fillFromReserve, fillReserve, initStagedPay, togglePayPreludeByInstance } from "./payStages"
import { stepCoreAlloc } from "./coreAllocSheet"
import { stepSpreadPlan } from "./coreSpreadDock"
import { toggleOrderPick } from "./orderPick"
import { toggleCardPick } from "./cardPickPanel"
import { activeDesignatedBlockerIds } from "./infoPanels"
import { view, ui, send, rerender, opponentOf } from "../main"
import { cardName, tr } from "../../../shared/i18n"

// 器BM（BS13-043 鳥人イカロッシュ）／器BU（BS13-047 深海大帝ノーグ・デンス）：
// アタック・ブロックの宣言そのものに追加コストが要る場面で、押し間違いでコアやマジックを
// 失わないよう確認をはさむ（2026-09-10 ユーザー確認：断ればアタック／ブロックしない）。
// サーバーは宣言が成立したら自動で支払う（払えないときは validateAttack / validateBlock が弾く）ので、
// 「断る＝そもそも宣言しない」をクライアント側で表現する。
// アタックの送信口が3か所（通常・指定アタックの対象選択・相手プレイヤーへの指定）あるため send() に1つ置く
export function confirmExtraCost(action: GameAction): boolean {
    if (!view) return true
    if (action.type === "attack" || action.type === "block") {
        // このスピリット／アルティメット自身のコアを置く支払い（BS27-013）。維持コアを割れば消滅することも先に知らせる
        // 同時アタックでは複数枚それぞれが自分のコアを置く
        const ids = [action.instanceId, ...(action.type === "attack" && action.coAttackerInstanceIds !== undefined ? action.coAttackerInstanceIds : [])]
        for (const own of combatants(view.players[view.you]).filter((s) => ids.includes(s.instanceId))) {
            const self = (action.type === "attack" ? attackSelfCoreToll : blockSelfCoreToll)(view, view.you, own)
            if (self > 0) {
                const name = cardName(master(own.cardId))
                const verb = action.type === "attack" ? tr`アタック` : tr`ブロック`
                const vanish = own.cores - self < instMinLevelCores(own) ? `\n${tr`維持コアを下回るため、${name}は消滅します。`}` : ""
                if (!window.confirm(tr`${name}の${verb}には、${name}のコア${self}個をトラッシュに置く必要があります。${vanish}\n\n支払って${verb}しますか？`)) return false
            }
        }
    }
    if (action.type === "attack") {
        const v = view
        const inst = findCombatant(v.players[v.you], action.instanceId)
        const cos = (action.coAttackerInstanceIds ?? [])
            .map((id) => findCombatant(v.players[v.you], id))
            .filter((c): c is NonNullable<typeof c> => c !== undefined)
        const toll = inst ? attackTollTotal(v, v.you, inst, cos) - (action.paySources ? attackPayTollCount(v, v.you, inst, cos) : 0) : 0
        // F31-9：手札破棄が要るアタックも宣言前に確認する（破棄する1枚はサーバーの選択待ちで選ぶ）
        const discard = inst ? attackHandDiscardRequirement(v, v.you, inst, cos).count : 0
        if (inst && discard > 0) {
            const name = cardName(master(inst.cardId))
            if (!window.confirm(tr`${name}のアタックには、手札${discard}枚を破棄する必要があります。\n\n破棄してアタックしますか？`)) return false
        }
        if (!inst || toll === 0) return true
        const name = cardName(master(inst.cardId))
        return window.confirm(
            tr`${name}のアタックには、リザーブのコア${toll}個をトラッシュに置く必要があります。\n\n支払ってアタックしますか？`,
        )
    }
    if (action.type === "block") {
        const battle = view.battle
        const attacker = battle ? findCombatant(view.players[battleSides(view).attackerPid], action.targetAttackerInstanceId ?? battle.attackerInstanceId) : undefined
        const costs = attacker ? timedContentsOn(view, attacker) : []
        if (costs.some((c) => c.type === "blockCost" && c.cost === "discardHand")) {
            return window.confirm(tr`ブロックするには、手札1枚を破棄する必要があります。\n\n破棄してブロックしますか？`)
        }
        if (costs.some((c) => c.type === "blockCost" && c.cost === "excludeHand")) {
            return window.confirm(tr`ブロックするには、手札をゲームから除外する必要があります。\n\n除外してブロックしますか？`)
        }
        if (!costs.some((c) => c.type === "blockCost" && c.cost === "discardMagic")) return true
        return window.confirm(
            tr`ブロックするには、手札のマジックカード1枚を破棄する必要があります。\n\n破棄してブロックしますか？`,
        )
    }
    return true
}

// スピリット／ネクサスからコアを1個取り除く。
// 自分のスピリットが**維持コア（Lv1）を下回る**ときは、消滅することを断ってから送る
// （コアをリザーブへ引き上げて他の召喚や別のスピリットへ回すために、あえて退かせる操作。
// 2026-08-23 ユーザー要望）。ネクサスは Lv1 が0コアなのでこの確認は出ない
export function sendCoreRemove(instanceId: string): void {
    const inst = view ? battlers(view.players[view.you]).find((s) => s.instanceId === instanceId) : undefined
    if (inst && inst.cores - 1 < instMinLevelCores(inst)) {
        const name = cardName(master(inst.cardId))
        const ok = window.confirm(
            tr`${name}のコアを取り除くと維持コア（Lv1）を下回るため、${name}は消滅します。\n残っているコアはリザーブに戻ります。\n\nよろしいですか？`,
        )
        if (!ok) return
        send({ type: "moveCore", instanceId, direction: "remove", confirmDeplete: true })
        return
    }
    send({ type: "moveCore", instanceId, direction: "remove" })
}

// [ソウルコア]をリザーブへ戻す。取り除くと維持コアを割るなら確認を取る（通常コアと同じ流れ）
export function sendSoulCoreRemove(instanceId: string): void {
    const inst = view ? battlers(view.players[view.you]).find((s) => s.instanceId === instanceId) : undefined
    if (inst && inst.cores - 1 < instMinLevelCores(inst)) { // 案B-inside: 取り除いた後の cores で見る
        const name = cardName(master(inst.cardId))
        const ok = window.confirm(
            tr`${name}の[ソウルコア]を取り除くと維持コア（Lv1）を下回るため、${name}は消滅します。\nよろしいですか？`,
        )
        if (!ok) return
        send({ type: "moveCore", instanceId, direction: "remove", confirmDeplete: true, soulCore: true })
        return
    }
    send({ type: "moveCore", instanceId, direction: "remove", soulCore: true })
}

// カード種別に応じたアクションを送信する（paySources/targetInstanceId/levelは値がある場合のみキーを含める）
export function sendPlay(
    cardType: CardData["type"],
    handIndex: number,
    targetInstanceId?: string,
    paySources?: PaySource[],
    level?: number,
    substituteInstanceId?: string,
    discardHandIndices?: number[],
    millPay?: number,
    braveTargetInstanceId?: string,
    altSummonNexusInstanceIds?: string[],
    shinsokuAssistInstanceIds?: string[],
    exReductionTrashIndices?: number[],
    paySoulCoreFromReserve?: boolean, // リザーブの[ソウルコア]をコスト支払い1個ぶんとして使う
    placeSoulCoreFromReserve?: boolean, // リザーブの[ソウルコア]を維持コアとして召喚/配置した個体に置く
    payOffInstanceId?: string, // kind:"summonPayOff"：破壊して召喚コストを払ったものとして扱う個体
    fromTegamoto?: boolean, // handIndex は手元の添字（#512）
    cores?: number, // 置くコアの数（level より優先。召喚・配置のみ）
    asMagic?: boolean, // マジックカードとしても扱うスピリット等をマジックとして使用する（BS32-040 等）
    millDeckCount?: number, // F12（BS33-019-1）：召喚時にデッキ上から破棄する枚数
    useOptionalCost?: number, // N1（BS36 五賢龍帝）：任意コスト変更（コスト5として召喚等）で選んだコスト値
    oppReserveCores?: number, // kind:"summonPayFromOppReserve"（BS36-016-2）：相手リザーブから充当する個数（0＝使わない明示）
    mode?: SummonMode, // 召喚の方式（#1756）
    preludeTargets?: SummonPreludeTarget[], // kind:"summonPrelude"（N3：BS39-023-1・BS39-040-1）
    extraDiscardHandIndices?: number[], // kind:"summonExtraDiscard"（X13-12）：召喚の追加コストで破棄する手札
    reserveOneCorePay?: boolean, // BS42-095：リザーブのコア1個をトラッシュに置いて配置
    payAllCost?: number, // F47-33：「payAllCostコストで召喚コストすべてを支払う」を選んだときの額
    extraExcludeTrashIndices?: number[], // kind:"summonExtraExclude"（CB06-041）：召喚の追加コストでゲームから除外するトラッシュのカード
    fromTegamotoFaceDown?: boolean, // handIndex は裏向き手元の添字（S3）
    grandwalkerPay?: GrandwalkerPayEntry[], // 【音速】（#2525）：創界神ネクサスのコアをボイドに置いて払う召喚コスト分
    trashCoreToFieldPay?: TrashCoreToFieldPayEntry[], // F5253-29（BS53-029）：トラッシュの[ソウルコア]以外のコアを自分のスピリット/創界神ネクサスに置いて払う召喚コスト分
    flashTrashExcludeIndices?: number[], // F54C-10（BS54-X06・Q8556）：フラッシュ召喚でトラッシュからゲームから除外してコストを下げるカード
): void {
    const tg = fromTegamotoFaceDown === true ? { fromTegamotoFaceDown: true as const } : fromTegamoto === true ? { fromTegamoto: true as const } : {}
    const effectiveType: CardData["type"] = asMagic === true ? "magic" : cardType
    // ブレイヴは単体で場に出すとスピリットとして扱われるので、召喚はこちらを通る（BRAVE.md §1.1）
    if (isSummonableCardType(effectiveType)) {
        send({
            type: "summon",
            handIndex,
            ...(mode !== undefined ? { mode } : {}),
            ...tg,
            ...(paySources ? { paySources } : {}),
            ...(level !== undefined ? { level } : {}),
            ...(cores !== undefined ? { cores } : {}),
            ...(substituteInstanceId ? { substituteInstanceId } : {}),
            ...(discardHandIndices ? { discardHandIndices } : {}),
            ...(extraDiscardHandIndices && extraDiscardHandIndices.length > 0 ? { extraDiscardHandIndices } : {}),
            ...(extraExcludeTrashIndices && extraExcludeTrashIndices.length > 0 ? { extraExcludeTrashIndices } : {}),
            ...(braveTargetInstanceId ? { braveTargetInstanceId } : {}),
            ...(altSummonNexusInstanceIds ? { altSummonNexusInstanceIds } : {}),
            ...(shinsokuAssistInstanceIds && shinsokuAssistInstanceIds.length > 0 ? { shinsokuAssistInstanceIds } : {}),
            ...(exReductionTrashIndices && exReductionTrashIndices.length > 0 ? { exReductionTrashIndices } : {}),
            ...(flashTrashExcludeIndices && flashTrashExcludeIndices.length > 0 ? { flashTrashExcludeIndices } : {}),
            ...(paySoulCoreFromReserve !== undefined ? { paySoulCoreFromReserve } : {}),
            ...(placeSoulCoreFromReserve !== undefined ? { placeSoulCoreFromReserve } : {}),
            ...(payOffInstanceId ? { payOffInstanceId } : {}),
            ...(preludeTargets && preludeTargets.length > 0 ? { preludeTargets } : {}),
            ...(millDeckCount !== undefined && millDeckCount > 0 ? { millDeckCount } : {}),
            ...(useOptionalCost !== undefined ? { useOptionalCost } : {}),
            ...(payAllCost !== undefined ? { payAllCost } : {}),
            ...(oppReserveCores !== undefined ? { oppReserveCores } : {}),
            ...(grandwalkerPay !== undefined && grandwalkerPay.length > 0 ? { grandwalkerPay } : {}),
            ...(trashCoreToFieldPay !== undefined && trashCoreToFieldPay.length > 0 ? { trashCoreToFieldPay } : {}),
        })
    } else if (effectiveType === "nexus") {
        send({ type: "setNexus", handIndex, ...tg, ...(paySources ? { paySources } : {}), ...(level !== undefined ? { level } : {}), ...(cores !== undefined ? { cores } : {}), ...(millPay !== undefined ? { millPay } : {}), ...(reserveOneCorePay === true ? { reserveOneCorePay: true } : {}), ...(paySoulCoreFromReserve !== undefined ? { paySoulCoreFromReserve } : {}), ...(placeSoulCoreFromReserve !== undefined ? { placeSoulCoreFromReserve } : {}) })
    } else if (effectiveType === "magic") {
        // **マジックのときだけ** castMagic を送る。かつてここは「それ以外はすべて castMagic」
        // という取りこぼしの受け皿になっており、ブレイヴが追加されたときに
        // 手札のブレイヴが castMagic として送られて場に出せなくなっていた（2026-08-28 修正）。
        // 今後カード種別が増えたときも、ここに書き足すまでは黙って誤送信されない
        send({
            type: "castMagic",
            handIndex,
            ...tg,
            ...(ui.magicTiming ? { timing: ui.magicTiming } : {}),
            ...(targetInstanceId ? { targetInstanceId } : {}),
            ...(paySources ? { paySources } : {}),
            ...(exReductionTrashIndices && exReductionTrashIndices.length > 0 ? { exReductionTrashIndices } : {}),
            ...(paySoulCoreFromReserve ? { paySoulCoreFromReserve } : {}),
        })
    } else if (effectiveType === "ultimate") {
        // 召喚手順を足すまでは出せない（ULTIMATE.md 段3）
    } else {
        // カード種別の網羅チェック。**新しい種別が増えるとここで typecheck が落ちる**ので、
        // 出し方を決めないまま既存のアクションへ紛れ込むことがない（2026-08-28 ユーザー指示）
        const unknown: never = effectiveType
        console.error(`このカード種別の出し方が未実装です: ${String(unknown)}`)
    }
}

// 使うタイミングのマジック効果に requiresSoulCorePayment（BS31-101-2）があるか
export function magicRequiresSoulCore(v: GameView, card: CardData, requestedTiming?: "main" | "flash" | null, asMagic?: boolean): boolean {
    if (card.type !== "magic" && asMagic !== true) return false
    const timing = magicUseTiming(card, !!v.battle, requestedTiming ?? undefined, v, v.you)
    if (timing === null) return false
    return magicEffectsOf(card, v, v.you).some((e) => e.timing === timing && e.requiresSoulCorePayment === true)
}

// トラッシュ一覧の候補インデックスを同一カード単位のグループにまとめる（《継召》・summonExtraExclude 共用）
function groupTrashIndices(trash: readonly string[], indices: readonly number[]): ExReductionGroup[] {
    const groups: ExReductionGroup[] = []
    for (const idx of indices) {
        const trashCardId = trash[idx]!
        const group = groups.find((g) => g.trashCardId === trashCardId)
        if (group) group.indices.push(idx)
        else groups.push({ trashCardId, indices: [idx], count: 0 })
    }
    return groups
}

// トラッシュ一覧の「召喚」ボタンから支払い画面を開く（F8：BS31-088-2 の summonFromTrash）
export function startTrashSummon(trashIndex: number, extraDiscard?: number[], extraExclude?: number[]): void {
    if (!view || view.pendingChoice) return
    if (!view.trashSummonable?.includes(trashIndex)) return
    const cardId = view.players[view.you].trashCards[trashIndex]
    if (cardId === undefined) return
    ui.targeting = null
    ui.awakenTarget = null
    ui.battleSwapSummon = null
    ui.braveSummonSelect = null
    ui.altSummonSelect = null
    ui.exReductionSelect = null
    ui.soulCoreOnlySelect = null
    ui.magicConfirm = null
    ui.soulSwapSelect = null
    ui.combineBrave = null
    const card = master(cardId)
    const isFreeFlashTrash =
        view.isFlashTiming &&
        card.effects.some((e) => e.kind === "flashSummonFromHand" && e.from === "handOrTrash" && e.payment === "free")
    // サーバーと同じ activeFlashSummonFromTrash で支払い方式を決める（CB04-034 reserveOnly／CB10-067 normal／BSC20-006 soulCore）
    const flashTrash = activeFlashSummonFromTrash(view, view.you, cardId)
    const mainSelfTrash = activeMainStepSelfSummon(view, view.you, cardId, "trash")
    const reserveOnlyTrash = flashTrash?.payRequirement === "reserveOnly"
    const normalPayTrash =
        mainSelfTrash !== null ||
        activeMainSummonFromTrash(view, view.you, cardId) !== null || // コストは支払わず、除外する札だけを選ぶ（CB15-029）
        flashTrash?.payRequirement === "normal" ||
        flashTrash?.payRequirement === "fixed" ||
        (view.isFlashTiming && card.effects.some((e) => e.kind === "flashSummonFromHand" && e.from === "handOrTrash" && e.payment === "normal"))
    // 手札の破棄で払う召喚（SD41-002）：支払いの欄を開く前に、破棄する手札を選ぶ（手札から出すときと同じ選び方）
    const discardPlan = summonExtraDiscardPlan(view, card, null, isFreeFlashTrash)
    if (discardPlan !== null && extraDiscard === undefined && discardPlan.eligible.length > discardPlan.count) {
        ui.extraDiscardPick = {
            handIndex: -1, // 召喚するカードはトラッシュにある
            cardId,
            eligible: discardPlan.eligible,
            count: discardPlan.count,
            picked: [],
            resume: (picked) => startTrashSummon(trashIndex, picked, extraExclude),
        }
        rerender()
        return
    }
    // kind:"summonExtraExclude"（CB06-041）：トラッシュからゲームから除外するカードを選ぶ（選ぶ余地が無ければ選ばずに進む）
    const excludePlan = summonExtraExcludePlan(view, card, [trashIndex], true)
    if (excludePlan !== null && extraExclude === undefined && extraExcludeHasChoice(view, view.you, card, excludePlan.eligible, excludePlan.count)) {
        ui.exReductionSelect = {
            kind: "extraExclude",
            handIndex: -1,
            cardId,
            requiredCount: excludePlan.count,
            groups: groupTrashIndices(view.players[view.you].trashCards, excludePlan.eligible),
            resume: (picked) => startTrashSummon(trashIndex, extraDiscard, picked),
        }
        rerender()
        return
    }
    ui.paying = {
        handIndex: trashIndex,
        fromTrash: true,
        ...(discardPlan !== null ? { extraDiscardHandIndices: extraDiscard ?? discardPlan.eligible.slice(0, discardPlan.count) } : {}),
        ...(excludePlan !== null ? { extraExcludeTrashIndices: extraExclude ?? (pickAutoSummonExtraExclude(view, view.you, card, excludePlan.eligible, excludePlan.count) ?? excludePlan.eligible) } : {}),
        ...(reserveOnlyTrash ? { reserveOnlySummon: true as const } : (isFreeFlashTrash || normalPayTrash) ? {} : { requiresSoulCore: true as const }),
        assigned: {},
        discardHandIndices: [],
        millPay: 0,
        shinsokuAssistInstanceIds: [],
    }
    initStagedPay(view, ui.paying, { forceCostStage: true, levelChoosable: true, empty: true })
    const needs = payingStageNeeds(view, ui.paying)
    const soulInReserve = view.players[view.you].soulCore?.zone === "reserve"
    if (soulInReserve && needs.cost >= 1) ui.paying.useSoulCore = true
    fillReserve(view, ui.paying)
    rerender()
}

// トラッシュ一覧の「配置」ボタンから支払い画面を開く（F1012-22：CB10-071-1 の deployFromTrash）
export function startTrashDeploy(trashIndex: number): void {
    if (!view || view.pendingChoice) return
    if (!view.trashDeployable?.includes(trashIndex)) return
    const cardId = view.players[view.you].trashCards[trashIndex]
    if (cardId === undefined) return
    ui.targeting = null
    ui.awakenTarget = null
    ui.battleSwapSummon = null
    ui.braveSummonSelect = null
    ui.altSummonSelect = null
    ui.exReductionSelect = null
    ui.soulCoreOnlySelect = null
    ui.magicConfirm = null
    ui.soulSwapSelect = null
    ui.combineBrave = null
    ui.paying = {
        handIndex: trashIndex,
        fromTrash: true,
        assigned: {},
        discardHandIndices: [],
        millPay: 0,
        shinsokuAssistInstanceIds: [],
    }
    initStagedPay(view, ui.paying, { forceCostStage: true, levelChoosable: true, empty: true })
    fillReserve(view, ui.paying)
    rerender()
}

// 軽減後コスト（+維持コア）がリザーブで足りるなら即送信、足りなければ支払いモードを開始する
export function tryPlay(handIndex: number, card: CardData, targetInstanceId: string | undefined, level?: number, substituteInstanceId?: string, braveTargetInstanceId?: string, altSummonNexusInstanceIds?: string[], exReductionTrashIndices?: number[], soulOnlyDeclined?: boolean, soulWaiver?: boolean, fromTegamoto?: boolean, cores?: number, asMagic?: boolean, useOptionalCost?: number, mode?: SummonMode, extraDiscard?: number[], discardPay?: number[], payAllCost?: number, extraExclude?: number[], fromTegamotoFaceDown?: boolean, flashTrashExclude?: number[]): void {
    if (!view) return
    const reserveOnlySummon = (mode?.kind === "soku" || (mode?.kind === "flashSummon" && flashSummonEntryIsReserveOnly(card.cardId, mode.effectId))) && !view.isFlashTiming ? true : undefined
    const actAsMagic = asMagic === true || card.type === "magic"
    // 手元（tegamoto / tegamotoFaceDown）から出すときは、途中の選択画面の状態にも印を持たせて送信まで運ぶ（#512・S3）
    const tg = fromTegamotoFaceDown === true ? { fromTegamotoFaceDown: true as const } : fromTegamoto === true ? { fromTegamoto: true as const } : {}
    const fromAnyTegamoto = fromTegamoto === true || fromTegamotoFaceDown === true
    const costOrigin = fromTegamotoFaceDown === true ? "tegamotoFaceDown" : fromTegamoto === true ? "tegamoto" : undefined
    const fieldZone = fromTegamotoFaceDown === true ? "tegamotoFaceDown" : fromTegamoto === true ? "tegamoto" : "hand"
    const zoneCards = fromTegamotoFaceDown === true ? view.players[view.you].tegamotoFaceDown : fromTegamoto === true ? view.players[view.you].tegamoto : view.players[view.you].hand
    // 《ソウルマジック》(kind:"soulCoreOnlyCast")：「自分の◯シンボルがあれば[ソウルコア]だけで使用できる」。
    // 無償化（cost0）のときは軽減も支払いも不要なので選択を出さない。soulOnlyDeclinedは「通常どおり」を選んだ済みの印
    const v = view // view はモジュール変数のためクロージャ内では絞り込みが効かない。先に取り出す
    if (
        soulOnlyDeclined !== true &&
        actAsMagic &&
        effectiveCost(view, view.you, card, false, undefined, true) > 0 &&
        // [ソウルコア]はリザーブでも自分のスピリット/ネクサスの上でも使える（2026-10-06・2026-12-16 ユーザー確認）
        (view.players[view.you].soulCore?.zone === "reserve" || view.players[view.you].soulCore?.zone === "instance") &&
        canCastMagicBySoulCoreOnly(v, v.you, card)
    ) {
        ui.targeting = null
        ui.awakenTarget = null
        ui.paying = null
        ui.directedAttack = null
        ui.battleSwapSummon = null
        ui.braveSummonSelect = null
        ui.altSummonSelect = null
        ui.exReductionSelect = null
        ui.soulCoreOnlySelect = { handIndex, ...tg, cardId: card.cardId, ...(targetInstanceId ? { targetInstanceId } : {}) }
        rerender()
        return
    }
    // 《継召》(kind:"exTrashReduction")：コストを支払う通常のスピリット/ブレイヴ単体の召喚・マジックの使用で、
    // トラッシュにEXシンボル持ちカードがあるとき、除外するカードを選ばせてから先へ進む
    // （exReductionTrashIndices が未指定のときだけ開く。空配列＝「使わない」を選んだ済み）
    if (
        payAllCost === undefined &&
        reserveOnlySummon !== true &&
        exReductionTrashIndices === undefined &&
        (card.type === "spirit" || card.type === "brave" || actAsMagic) &&
        // マジックが効果で無償化（cost 0）されているときは軽減するものが無いため選択モードを開かない
        effectiveCost(view, view.you, card, false, undefined, actAsMagic) > 0 &&
        card.effects.some((e) => e.kind === "exTrashReduction") &&
        substituteInstanceId === undefined &&
        braveTargetInstanceId === undefined &&
        altSummonNexusInstanceIds === undefined
    ) {
        // 候補は軽減に効くカード（色一致）だけ。同一カードは1グループにまとめて枚数で選ばせる
        const trash = view.players[view.you].trashCards
        const useful = exTrashReductionCandidateIndices(view, view.you, card).filter((i) =>
            onlyColors(master(trash[i]!).symbol).some((c) => card.reduction.includes(c)),
        )
        if (useful.length > 0) {
            const groups = groupTrashIndices(trash, useful)
            ui.targeting = null
            ui.awakenTarget = null
            ui.paying = null
            ui.directedAttack = null
            ui.battleSwapSummon = null
            ui.braveSummonSelect = null
            ui.altSummonSelect = null
            ui.exReductionSelect = { kind: "exReduction", handIndex, ...tg, cardId: card.cardId, ...(targetInstanceId ? { targetInstanceId } : {}), phase: "ask", groups }
            rerender()
            return
        }
    }
    // F54C-10（BS54-X06・Q8556）：フラッシュ召喚でトラッシュのカードを0〜max枚ゲームから除外してコストを下げる
    if (
        !actAsMagic &&
        mode?.kind === "flashSummon" &&
        flashTrashExclude === undefined &&
        substituteInstanceId === undefined &&
        braveTargetInstanceId === undefined &&
        altSummonNexusInstanceIds === undefined
    ) {
        const mod = flashSummonTrashExcludeCostMod(view, view.you, card.cardId, fieldZone)
        if (mod !== undefined) {
            const cands = flashSummonTrashExcludeCandidates(view, view.you, card.cardId, fieldZone)
            if (cands.length > 0) {
                ui.targeting = null
                ui.awakenTarget = null
                ui.paying = null
                ui.directedAttack = null
                ui.battleSwapSummon = null
                ui.braveSummonSelect = null
                ui.altSummonSelect = null
                ui.exReductionSelect = {
                    kind: "flashTrashExclude",
                    handIndex,
                    ...tg,
                    cardId: card.cardId,
                    maxCount: mod.max,
                    groups: groupTrashIndices(view.players[view.you].trashCards, cands),
                    resume: (picked) => tryPlay(handIndex, card, targetInstanceId, level, substituteInstanceId, braveTargetInstanceId, altSummonNexusInstanceIds, exReductionTrashIndices, soulOnlyDeclined, soulWaiver, fromTegamoto, cores, asMagic, useOptionalCost, mode, extraDiscard, discardPay, payAllCost, extraExclude, fromTegamotoFaceDown, picked),
                }
                rerender()
                return
            }
        }
    }
    // 代替召喚（kind:"altSummonFromHand"）は召喚コストを支払わない。維持コアは通常どおり必要
    const isSoulSoku = !actAsMagic && fromTegamotoFaceDown !== true && isSoulSokuSummon(view, view.you, card.cardId)
    const cost = payAllCost ?? (altSummonNexusInstanceIds ? 0 : isSoulSoku ? 1 + summonSurcharge(view, view.you, card, false, [], undefined) : effectiveCost(view, view.you, card, false, exReductionSymbolsFor(view, exReductionTrashIndices), false, !(actAsMagic && fromAnyTegamoto), false, costOrigin, actAsMagic ? undefined : useOptionalCost, actAsMagic, false, 0, undefined, undefined, flashTrashExclude?.length ?? 0, !actAsMagic && mode?.kind === "soku", undefined, !actAsMagic && mode?.kind === "flashSummon" ? mode.effectId : undefined))
    
    const reserve = view.players[view.you].reserve
    // 栄光の表彰台Lv1：ネクサスの配置コストを、コアの代わりにデッキ破棄で払える。
    // **コア払いとの併用はできない**ので全額（＝実効コスト）払えるときだけ選択肢になる
    // （判定を揃えないと、サーバーが受け付ける配置をクライアントが支払いモードに入れてしまう）
    const millPayable =
        reserveOnlySummon !== true &&
        !actAsMagic &&
        card.type === "nexus" &&
        canPayNexusCostByMill(view, view.you) &&
        view.players[view.you].deckCount >= cost
            ? cost
            : 0

    // BS08ビクティム：スピリットの召喚コストは、コアで足りない分を手札破棄で払える。
    // **召喚するカード自身は破棄に使えない**ので手札枚数から1枚引く
    const handDiscardPayable =
        payAllCost === undefined &&
        reserveOnlySummon !== true &&
        !actAsMagic &&
        card.type === "spirit" && canPaySummonCostByHandDiscard(view, view.you)
            ? Math.min(cost, Math.max(0, view.players[view.you].handCount - (fromTegamoto === true ? 0 : 1)))
            : 0

    // 代替コスト（手札破棄／デッキ破棄）が使えるなら、**コアが足りていても支払いモードへ入る**。
    // 手札破棄はどこまで代替で払うか、デッキ破棄はコアで払うかデッキで払うかをプレイヤーが選ぶ
    // （そのまま確定すれば従来どおり全額コア払いになる）
    const payOffAvailable = payAllCost === undefined && reserveOnlySummon !== true && !actAsMagic && isSummonableCardType(card.type) && summonPayOffOptions(view, view.you, card.cardId).length > 0
    const preludeOrigin: SummonOrigin = { zone: fieldZone, index: handIndex }
    const preludeAvailable = payAllCost === undefined && !actAsMagic && altSummonNexusInstanceIds === undefined && substituteInstanceId === undefined && isSummonableCardType(card.type) && summonPreludeSpecs(view, view.you, card.cardId, preludeOrigin).length > 0
    const millDeckSpec = fromTegamotoFaceDown !== true && payAllCost === undefined && reserveOnlySummon !== true && !actAsMagic && !altSummonNexusInstanceIds && isSummonableCardType(card.type) ? selfMillDeckSpec(view, view.you, card, false, fromTegamoto === true ? "tegamoto" : "hand") : null
    const millDeckMax = millDeckSpec ? Math.min(millDeckSpec.maxCount, view.players[view.you].deckCount) : 0
    const shinsokuAssistAvailable =
        payAllCost === undefined &&
        reserveOnlySummon !== true &&
        !actAsMagic &&
        payAssistCandidates(view, view.you, { cardId: card.cardId, flash: mode?.kind === "soku" || isSokuHandSummon(view, view.you, card.cardId) }).length > 0
    const reserveOneCorePayable =
        reserveOnlySummon !== true &&
        !actAsMagic &&
        card.type === "nexus" &&
        canPayNexusCostByReserveOneCore(view, view.you) &&
        reserve >= 1 &&
        cost > 1
    const altAvailable = millPayable > 0 || reserveOneCorePayable || (handDiscardPayable > 0 && discardPay === undefined) || payOffAvailable || preludeAvailable || millDeckMax > 0 || shinsokuAssistAvailable
    // 案B-inside: reserveには[ソウルコア]が含まれる。auto即送信は通常コアで足りるときだけにして、
    // [ソウルコア]を使うかどうかは支払いモードのトグルでプレイヤーが選ぶ（2026-10-05確定）
    const soulInReserve = view.players[view.you].soulCore?.zone === "reserve"
    // 入れ替え召喚（substituteInstanceId あり）の場合は強制Lv1（維持コア=minLevelCores）になるためレベル選択をスキップする
    // ダイレクトブレイヴ（braveTargetInstanceId あり）は合体状態のLv1固定でコアを置かないため、
    // 入れ替え召喚と同じくレベル選択をスキップする（サーバーもレベル指定を受け付けない）
    let chooseInSheet = false
    if (!actAsMagic && level === undefined && cores === undefined && substituteInstanceId === undefined && braveTargetInstanceId === undefined && soulWaiver !== true && (card.type === "spirit" || card.type === "ultimate" || card.type === "nexus" || card.type === "brave")) {
        const cardIdForField = zoneCards?.[handIndex]
        // コストも置くコアも、リザーブに加えてフィールドのコアで賄える（2026-08-01）ため、
        // 選択肢に出すレベルの判定にもフィールドのコアを含める
        const fieldCores = reserveOnlySummon === true ? 0 : cardIdForField ? payableFieldCores(view, cardIdForField, fieldZone) : 0
        const affordableLevels = summonLevels(view, view.you, card).filter((l) => reserve + fieldCores >= cost + l.cores)
        // 《真界放》のwaiver配置（[ソウルコア]1個でLv2）が選べるなら、レベルが1つしか
        // 買えなくても選択ステップを出す（3パターンの選択。2026-10-07 ユーザー指示）
        const soulInReserveEarly = view.players[view.you].soulCore?.zone === "reserve"
        const waiverAvailable =
            card.levels.some((l) => l.soulCoreRequired === true) && soulInReserveEarly && reserve + fieldCores >= cost + 1

        // 維持コアより1個でも多く置けるなら選択を出す（Lv の境目以外の数も置けるように。2026-11-24 ユーザー決定：案B）
        const minCores = summonMinCores(view, view.you, card)
        const extraPlaceable = nexusKindRules(card.cardId).coresMovable && reserve + fieldCores >= cost + minCores + 1
        const reserveOnlyOk = ui.payMode === "auto" && !altAvailable && reserve - (soulInReserve ? 1 : 0) >= (isSoulSoku ? cost - 1 : cost) + minCores
        // 選べるときも Lv の画面は出さず、支払いのシートの②で選ぶ（Lv のボタンは1回押すと召喚まで進み、ほかの道と動きが違った。2026-11-25 ユーザー指摘）
        // PC は選ぶものが無くても1回シートを挟む（手札を1回押しただけで召喚まで進んでいた。2026-11-25 ユーザー指摘）。
        // スマホは手札を押すと下の欄の「召喚」を挟むので、選ぶものが無ければそのまま出す
        const pc = !window.matchMedia("(max-width: 768px)").matches
        chooseInSheet = reserveOnlyOk && (pc || affordableLevels.length > 1 || extraPlaceable || waiverAvailable)
    }

    // 置くコア数。サーバー（placedCoresForSummon）と同じ計算。soulWaiver＝《真界放》の
    // waiver配置（[ソウルコア]1個のみでLv2。2026-10-07）のときはレベルではなく1コア
    const maintain =
        soulWaiver === true
            ? 1
            : actAsMagic || braveTargetInstanceId !== undefined
              ? 0
              : placedCoresForSummon(card, level, { cores, levelCostBonus: summonLevelCostBonus(view, view.you, card), lv1Lock: summonLv1Lock(view, view.you, card) })

    const isTrashCoreToField = !actAsMagic && mode?.kind === "flashSummon" && mode.trashCoreToFieldPay === true
    const isNormalWithSoulCore = !actAsMagic && !isTrashCoreToField && mode?.kind === "flashSummon" && normalWithSoulCoreEffect(view, view.you, card.cardId, fromTegamotoFaceDown === true ? "tegamotoFaceDown" : fromTegamoto === true ? "tegamoto" : "hand")?.id === mode.effectId
    const requiresSoulCore = magicRequiresSoulCore(view, card, ui.magicTiming, actAsMagic) || isNormalWithSoulCore || (!actAsMagic && !fromAnyTegamoto && (view.summonConditionRequiresSoulCore?.includes(card.cardId) ?? false))
    // 任意の「[ソウルコア]で払っていたら」追加効果（BS33-079等）は、通常コアで足りても
    // 自動即送信せず支払いシートを開いて選ばせる（#1425。メイン／フラッシュ共通）
    const soulLoc = view.players[view.you].soulCore
    const soulPayable = soulInReserve || (soulLoc?.zone === "instance" && (view.costRemovalAllowed?.[soulLoc.instanceId] ?? Infinity) > 0)
    // 召喚時【封印】（リザーブのソウルコアをライフへ）は、自動即送信の維持コア優先配置で
    // ソウルコアを持ち去られると封印できないので、シートを開いて置くかどうか選ばせる（#1731）
    const soulPaymentChoosable = !isSoulSoku && soulPayable && (soulCorePaymentChoosable(card, cost) || (!actAsMagic && cost >= 2 && hasSummonSoulCoreAsTwo(view, view.you, card)) || (!actAsMagic && soulInReserve && onSummonMovesReserveSoulCore(card)))
    // 相手リザーブ払い（BS36-016-2）：充当数を選べるよう、自分のコアで足りていても支払いシートの①から開く（#1715）
    const oppReserveAllowance = payAllCost === undefined && reserveOnlySummon !== true && !actAsMagic && !isSoulSoku && altSummonNexusInstanceIds === undefined && isSummonableCardType(card.type) ? oppReservePayAllowance(view, view.you, card) : 0
    // kind:"summonExtraDiscard"（X13-12）：破棄する手札を選ぶ余地があれば、支払いの欄を開く前に選ばせる
    // （欄を開いた後だと、スマホでは欄が手札を隠して押せない）
    const discardPlan = actAsMagic ? null : summonExtraDiscardPlan(view, card, fromAnyTegamoto ? null : handIndex, mode?.kind === "flashSummon")
    if (discardPlan !== null && extraDiscard === undefined && discardPlan.eligible.length > discardPlan.count) {
        ui.targeting = null
        ui.braveSummonSelect = null
        ui.altSummonSelect = null
        ui.exReductionSelect = null
        ui.soulCoreOnlySelect = null
        ui.magicConfirm = null
        ui.extraDiscardPick = {
            handIndex,
            ...tg,
            cardId: card.cardId,
            eligible: discardPlan.eligible,
            count: discardPlan.count,
            picked: [],
            resume: (picked) => tryPlay(handIndex, card, targetInstanceId, level, substituteInstanceId, braveTargetInstanceId, altSummonNexusInstanceIds, exReductionTrashIndices, soulOnlyDeclined, soulWaiver, fromTegamoto, cores, asMagic, useOptionalCost, mode, picked, discardPay, payAllCost, extraExclude, fromTegamotoFaceDown),
        }
        rerender()
        return
    }
    // BS08ビクティム（handDiscard）：支払いの欄を開く前に破棄する手札を選ぶ（0〜handDiscardPayable枚。PC・スマホ共通）
    if (handDiscardPayable > 0 && discardPay === undefined) {
        const hand = view.players[view.you].hand ?? []
        const excluded = new Set(extraDiscard ?? (discardPlan !== null ? discardPlan.eligible.slice(0, discardPlan.count) : []))
        const eligible = hand.map((_, i) => i).filter((i) => (fromAnyTegamoto || i !== handIndex) && !excluded.has(i))
        const maxPick = Math.min(handDiscardPayable, eligible.length)
        if (maxPick > 0) {
            ui.targeting = null
            ui.braveSummonSelect = null
            ui.altSummonSelect = null
            ui.exReductionSelect = null
            ui.soulCoreOnlySelect = null
            ui.magicConfirm = null
            ui.extraDiscardPick = {
                handIndex,
                ...tg,
                cardId: card.cardId,
                eligible,
                count: maxPick,
                picked: [],
                optional: true,
                resume: (picked) => tryPlay(handIndex, card, targetInstanceId, level, substituteInstanceId, braveTargetInstanceId, altSummonNexusInstanceIds, exReductionTrashIndices, soulOnlyDeclined, soulWaiver, fromTegamoto, cores, asMagic, useOptionalCost, mode, extraDiscard, picked, payAllCost, extraExclude, fromTegamotoFaceDown),
            }
            rerender()
            return
        }
    }
    // kind:"summonExtraExclude"（CB06-041）：トラッシュからゲームから除外するカードを選ぶ（選ぶ余地が無ければ選ばずに進む）
    const excludePlan = actAsMagic ? null : summonExtraExcludePlan(view, card, exReductionTrashIndices)
    if (excludePlan !== null && extraExclude === undefined && extraExcludeHasChoice(view, view.you, card, excludePlan.eligible, excludePlan.count)) {
        ui.targeting = null
        ui.braveSummonSelect = null
        ui.altSummonSelect = null
        ui.soulCoreOnlySelect = null
        ui.magicConfirm = null
        ui.extraDiscardPick = null
        ui.exReductionSelect = {
            kind: "extraExclude",
            handIndex,
            ...tg,
            cardId: card.cardId,
            requiredCount: excludePlan.count,
            groups: groupTrashIndices(view.players[view.you].trashCards, excludePlan.eligible),
            resume: (picked) => tryPlay(handIndex, card, targetInstanceId, level, substituteInstanceId, braveTargetInstanceId, altSummonNexusInstanceIds, exReductionTrashIndices, soulOnlyDeclined, soulWaiver, fromTegamoto, cores, asMagic, useOptionalCost, mode, extraDiscard, discardPay, payAllCost, picked, fromTegamotoFaceDown),
        }
        rerender()
        return
    }
    // waiver配置は維持コア1個を[ソウルコア]が担うため、通常コアはコストぶんだけで足りる
    if (soulWaiver === true && !soulPaymentChoosable && extraDiscard === undefined && discardPay === undefined && oppReserveAllowance === 0 && ui.payMode === "auto" && !altAvailable && soulInReserve && reserve - 1 >= cost) {
        sendPlay(card.type, handIndex, targetInstanceId, undefined, undefined, substituteInstanceId, undefined, undefined, braveTargetInstanceId, altSummonNexusInstanceIds, undefined, exReductionTrashIndices, undefined, true, undefined, fromTegamoto, undefined, asMagic, undefined, useOptionalCost, undefined, mode, undefined, undefined, undefined, payAllCost, extraExclude, fromTegamotoFaceDown, undefined, undefined, flashTrashExclude)
        return
    }
    if (!chooseInSheet && !isTrashCoreToField && ui.payMode === "auto" && !altAvailable && !requiresSoulCore && !soulPaymentChoosable && extraDiscard === undefined && discardPay === undefined && oppReserveAllowance === 0 && soulWaiver !== true && (!isSoulSoku || soulInReserve) && reserve - (soulInReserve ? 1 : 0) >= (isSoulSoku ? cost - 1 : cost) + maintain) {
        sendPlay(card.type, handIndex, targetInstanceId, reserveOnlySummon === true ? [] : undefined, level, substituteInstanceId, undefined, undefined, braveTargetInstanceId, altSummonNexusInstanceIds, undefined, undefined, isSoulSoku ? true : undefined, reserveOnlySummon === true ? false : undefined, undefined, fromTegamoto, cores, asMagic, undefined, useOptionalCost, undefined, mode, undefined, undefined, undefined, payAllCost, extraExclude, fromTegamotoFaceDown, undefined, undefined, flashTrashExclude)
        return
    }
    // コアが足りない、または代替コストを選べる → 支払いモードを開始（他のモードは排他的に解除する）
    ui.targeting = null
    ui.awakenTarget = null
    ui.awakenSoulPick = null
    ui.battleSwapSummon = null
    ui.braveSummonSelect = null
    ui.altSummonSelect = null
    ui.exReductionSelect = null
    ui.soulCoreOnlySelect = null
    ui.magicConfirm = null
    ui.soulSwapSelect = null
    ui.combineBrave = null
    ui.paying = { 
        handIndex, 
        ...tg,
        ...(asMagic === true ? { asMagic: true as const } : {}),
        ...(requiresSoulCore ? { requiresSoulCore: true as const } : {}),
        ...(targetInstanceId ? { targetInstanceId } : {}), 
        assigned: {}, 
        discardHandIndices: discardPay ?? [],
        ...(discardPlan !== null ? { extraDiscardHandIndices: extraDiscard ?? discardPlan.eligible.slice(0, discardPlan.count) } : {}),
        ...(excludePlan !== null ? { extraExcludeTrashIndices: extraExclude ?? (pickAutoSummonExtraExclude(view, view.you, card, excludePlan.eligible, excludePlan.count) ?? excludePlan.eligible) } : {}),
        millPay: 0,
        shinsokuAssistInstanceIds: [],
        ...(exReductionTrashIndices && exReductionTrashIndices.length > 0 ? { exReductionTrashIndices } : {}),
        ...(flashTrashExclude && flashTrashExclude.length > 0 ? { flashTrashExcludeIndices: flashTrashExclude } : {}),
        ...(level !== undefined ? { level } : {}),
        ...(cores !== undefined ? { cores } : {}),
        ...(substituteInstanceId ? { substituteInstanceId } : {}),
        ...(braveTargetInstanceId ? { braveTargetInstanceId } : {}),
        ...(altSummonNexusInstanceIds ? { altSummonNexusInstanceIds } : {}),
        ...(useOptionalCost !== undefined ? { useOptionalCost } : {}),
        ...(payAllCost !== undefined ? { payAllCost } : {}),
        ...(reserveOnlySummon === true ? { reserveOnlySummon: true as const } : {}),
        ...(mode !== undefined ? { mode } : {}),
    }
    // §8.4：自動ではソウルコアを使わない（通常コアだけで足りないときは支払い画面で注意を出し、手動でソウルコアの札を選ばせる）
    // waiver配置（[ソウルコア]1個のみでLv2）を選んだときは[ソウルコア]の使い方を「維持コア」に
    // 固定して支払いモードに入る（3択トグルで「使わない」に変えれば通常のLv1配置に戻る）
    if (soulWaiver === true && soulInReserve) ui.paying.placeSoulCore = true
    // 召喚・配置・マジックすべて同じ支払いシート（payStages.ts）で払う。Lv／置く数は通常の召喚・配置（単独召喚のブレイヴ含む）だけ②で選べる
    if (millDeckMax > 0) {
        let initialMill = 0
        for (let n = 0; n <= millDeckMax; n++) {
            if (payingMillDeckCountAffordable(view, ui.paying, n)) {
                initialMill = n
                break
            }
        }
        ui.paying.millDeckCount = initialMill
    }
    const levelChoosable = !actAsMagic && (card.type === "spirit" || card.type === "ultimate" || card.type === "nexus" || card.type === "brave") && substituteInstanceId === undefined && braveTargetInstanceId === undefined && soulWaiver !== true
    // ①（コスト段）から開く理由。リザーブだけで埋めて②から始める近道より優先する（#1489：近道が①を上書きし、
    // ソウルコアでコストを払うか選べず起導などの追加効果が出なかった）
    const startAtCostStage = altAvailable || requiresSoulCore || soulPaymentChoosable || oppReserveAllowance > 0 || isTrashCoreToField
    initStagedPay(view, ui.paying, { forceCostStage: startAtCostStage, levelChoosable, empty: true })
    // ソウルコア必須のマジック（BS31-101-2）はリザーブにあれば最初から選択状態にしておき、外すと確定できなくなる
    if (requiresSoulCore && soulInReserve && cost >= 1) {
        ui.paying.useSoulCore = true
        ui.paying.costReserve = Math.min(reserve - 1, Math.max(0, cost - 1))
    }
    // 相手リザーブ払いの初期値：自分のコア（リザーブ通常＋フィールド）で足りない分だけ充当しておく。
    // 自分のコアで足りる盤面では0（温存したいときだけステッパーで増やす）
    if (oppReserveAllowance > 0) {
        const cardIdForOpp = zoneCards?.[handIndex]
        const ownPayable = reserve - (soulInReserve ? 1 : 0) + (cardIdForOpp ? payableFieldCores(view, cardIdForOpp, fieldZone) : 0)
        ui.paying.oppReserveCores = Math.min(oppReserveAllowance, cost, Math.max(0, cost + maintain - ownPayable))
    }
    // 自動でリザーブだけで払えるときは、最小の置き方まで埋めて②から始める（押すのは「召喚」1回。増やすなら②で足す）
    // コア以外でも払える（手札・デッキの破棄など）ときは、先に入れておくと取り過ぎになるので空で開く
    if (chooseInSheet && !startAtCostStage) fillFromReserve(view, ui.paying)
    else if (!altAvailable) fillReserve(view, ui.paying)
    rerender()
}

// pendingChoiceが自分宛かつkind:"card"・cardZone:"hand"、クリックしたhandIndexが候補内なら
// resolveChoice を送信する。送信したら true を返す（呼び出し側はそこで処理を打ち切る）
export function tryResolveCardChoice(handIndex: number): boolean {
    if (!view || !view.pendingChoice) return false
    if (view.pendingChoice.pid !== view.you) return false
    if (view.pendingChoice.kind !== "card" || view.pendingChoice.cardZone !== "hand") return false
    if (!(view.pendingChoice.cardIndices ?? []).includes(handIndex)) return false
    // 順番選択中（#1784）：手札を押しても即送信せず、順番を振る
    if (view.pendingChoice.orderPick) {
        toggleOrderPick(String(handIndex))
        rerender()
        return true
    }
    // 「コストを支払って召喚できる」起動効果（BS08帝竜騎サイクル）で、リザーブだけでは
    // 払えないときは支払いモードへ入る（フィールドのコアの割り当てを決めてから送る）
    if (startChoicePaying(handIndex)) return true
    send({ type: "resolveChoice", cardIndex: handIndex })
    return true
}

// バーストセットボタン（docs/design/BURST.md）。すでにバーストがセットされている場合は
// 上書き（旧カードがトラッシュへ送られる）ことになるので、押し間違い防止に確認をはさむ
export function onBurstSetClick(handIndex: number, fromTegamoto?: true): void {
    if (!view) return
    if (view.players[view.you].burstSet) {
        ui.burstResetConfirm = fromTegamoto ? { handIndex, fromTegamoto: true } : { handIndex }
        rerender()
        return
    }
    send({ type: "setBurst", handIndex, ...(fromTegamoto ? { fromTegamoto: true as const } : {}) })
}

// セット中バーストの「発動する」ボタン（flashActivate。G51-4）。押した要素がそのボタンなら発動を送る
export function onActivateSetBurstClick(t: HTMLElement): boolean {
    if (!t.closest("[data-activate-set-burst]")) return false
    send({ type: "activateSetBurst" })
    return true
}

export function onHandAbilityClick(handIndex: number, effectId: string, fromTegamoto?: true): void {
    if (!view) return
    // 手元の起動効果は表向き手元のみ（裏向き手元は使用不可：Q653）
    const cardId = fromTegamoto === true ? view.players[view.you].tegamoto[handIndex] : view.players[view.you].hand?.[handIndex]
    if (cardId === undefined) return
    const card = master(cardId)
    const effect =
        (fromTegamoto ? undefined : accelOf(view, view.you, cardId, "hand").find((e) => e.id === effectId)) ??
        card.effects.find((e) => e.kind === "handActivated" && e.id === effectId)
    if (effect && effect.kind === "handActivated" && "pay" in effect.cost) {
        const cost = handAbilityEffectiveCost(view, view.you, effect.cost.pay, effect.cost.reduction, card, "hand", isChangeEntry(effect) ? "change" : "accel")
        ui.targeting = null
        ui.awakenTarget = null
        ui.battleSwapSummon = null
        ui.braveSummonSelect = null
        ui.altSummonSelect = null
        ui.exReductionSelect = null
        ui.soulCoreOnlySelect = null
        ui.magicConfirm = null
        ui.soulSwapSelect = null
        ui.combineBrave = null
        ui.paying = { handIndex, forHandAbility: { effectId, need: cost }, assigned: {}, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [] }
        const oppAllowance = isChangeEntry(effect) ? changeOppReservePayAllowance(view, view.you, card) : 0
        if (oppAllowance > 0) {
            const me = view.players[view.you]
            const ownReserve = me.reserve - (me.soulCore?.zone === "reserve" ? 1 : 0)
            ui.paying.oppReserveCores = Math.min(oppAllowance, cost, Math.max(0, cost - ownReserve))
        }
        initStagedPay(view, ui.paying, { forceCostStage: true })
        rerender()
        return
    }
    send({ type: "useHandAbility", handIndex, effectId, ...(fromTegamoto ? { fromTegamoto: true as const } : {}) })
}

// トラッシュから直接使う【アクセル】（BS42-XX01-1）。手札の onHandAbilityClick と同じ支払いUIへ入る
export function onTrashAccelClick(trashIndex: number, effectId: string): void {
    if (!view) return
    const cardId = view.players[view.you].trashCards[trashIndex]
    if (cardId === undefined) return
    const card = master(cardId)
    const effect = accelOf(view, view.you, cardId, "trash").find((e) => e.id === effectId)
    if (!effect || !("pay" in effect.cost)) return
    const cost = handAbilityEffectiveCost(view, view.you, effect.cost.pay, effect.cost.reduction, card, "trash")
    ui.targeting = null
    ui.awakenTarget = null
    ui.battleSwapSummon = null
    ui.braveSummonSelect = null
    ui.altSummonSelect = null
    ui.exReductionSelect = null
    ui.soulCoreOnlySelect = null
    ui.magicConfirm = null
    ui.soulSwapSelect = null
    ui.combineBrave = null
    ui.paying = { handIndex: trashIndex, fromTrash: true, forHandAbility: { effectId, need: cost }, assigned: {}, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [] }
    initStagedPay(view, ui.paying, { forceCostStage: true })
    rerender()
}

// トラッシュから直接使うマジック（allowFromTrash）。支払いUIへ入る
export function onTrashMagicClick(trashIndex: number): void {
    if (!view) return
    const cardId = view.players[view.you].trashCards[trashIndex]
    if (cardId === undefined) return
    ui.targeting = null
    ui.awakenTarget = null
    ui.battleSwapSummon = null
    ui.braveSummonSelect = null
    ui.altSummonSelect = null
    ui.exReductionSelect = null
    ui.soulCoreOnlySelect = null
    ui.magicConfirm = null
    ui.soulSwapSelect = null
    ui.combineBrave = null
    ui.paying = { handIndex: trashIndex, fromTrash: true, asMagic: true, assigned: {}, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [] }
    initStagedPay(view, ui.paying, { forceCostStage: true })
    rerender()
}

// 手札のマジックのバースト効果を発揮する（handBurstEffectGrant）。通常のマジック使用（onHandClick）とは別操作
export function onHandBurstEffectClick(handIndex: number): void {
    if (!view) return
    const cardId = view.players[view.you].hand?.[handIndex]
    if (cardId === undefined) return
    const cost = effectiveCost(view, view.you, master(cardId))
    const player = view.players[view.you]
    const soulInReserve = player.soulCore?.zone === "reserve"
    if (ui.payMode === "auto" && player.reserve - (soulInReserve ? 1 : 0) >= cost) {
        send({ type: "useHandBurstEffect", handIndex })
        return
    }
    ui.targeting = null
    ui.awakenTarget = null
    ui.battleSwapSummon = null
    ui.braveSummonSelect = null
    ui.altSummonSelect = null
    ui.exReductionSelect = null
    ui.soulCoreOnlySelect = null
    ui.magicConfirm = null
    ui.soulSwapSelect = null
    ui.combineBrave = null
    ui.paying = { handIndex, forHandBurst: true, assigned: {}, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [] }
    initStagedPay(view, ui.paying)
    rerender()
}

// ブレイヴの召喚方法（スピリット状態／合体）を選ばせる。メインとフラッシュの神速で共有する
function openBraveSummonSelect(handIndex: number, cardId: string, mode?: SummonMode, fromTegamoto?: true, fromTegamotoFaceDown?: true): void {
    if (!view) return
    ui.targeting = null
    ui.awakenTarget = null
    ui.paying = null
    ui.directedAttack = null
    ui.battleSwapSummon = null
    ui.altSummonSelect = null
    ui.exReductionSelect = null
    ui.magicConfirm = null
    ui.braveSummonSelect = {
        handIndex,
        cardId,
        candidateIds: braveCombineCandidates(view, view.you, cardId),
        ...(mode !== undefined ? { mode } : {}),
        ...(fromTegamotoFaceDown ? { fromTegamotoFaceDown: true as const } : fromTegamoto ? { fromTegamoto: true as const } : {}),
    }
    rerender()
}

// ブレイヴの召喚方法を選んだ。"single"＝スピリット状態で単体召喚（通常の召喚フロー）、それ以外は合体先の instanceId＝ダイレクトブレイヴ
export function chooseBraveSummon(choice: string): void {
    if (!ui.braveSummonSelect) return
    const { handIndex, cardId, mode, fromTegamoto, fromTegamotoFaceDown } = ui.braveSummonSelect
    ui.braveSummonSelect = null
    tryPlay(handIndex, master(cardId), undefined, undefined, undefined,
        choice === "single" ? undefined : choice, undefined, undefined, undefined, undefined, fromTegamoto, undefined, undefined, undefined, mode, undefined, undefined, undefined, undefined, fromTegamotoFaceDown)
}

// 《煌臨》の対象（煌臨元スピリット）を選ばせる
function openKourinSelect(handIndex: number, cardId: string, candidateIds: string[], fromTegamoto?: true, fromTrash?: true, payLifeToVoid?: true, payTargetCore?: true): void {
    if (!view) return
    ui.targeting = null
    ui.awakenTarget = null
    ui.paying = null
    ui.directedAttack = null
    ui.battleSwapSummon = null
    ui.braveSummonSelect = null
    ui.altSummonSelect = null
    ui.combineBrave = null
    ui.exReductionSelect = null
    ui.soulCoreOnlySelect = null
    ui.magicConfirm = null
    ui.abilitySelect = null
    ui.burstResetConfirm = null
    ui.kourinSelect = {
        handIndex,
        cardId,
        candidateIds,
        ...(fromTrash ? { fromTrash: true as const } : fromTegamoto ? { fromTegamoto: true as const } : {}),
        ...(payTargetCore ? { payTargetCore: true as const } : payLifeToVoid ? { payLifeToVoid: true as const } : {}),
    }
    rerender()
}

// ui.kourinSelect から送信する kourin 操作を組み立てる（通常／手元／トラッシュ／ライフ払い／煌臨元コア払い）
export function buildKourinAction(sel: NonNullable<typeof ui.kourinSelect>, targetInstanceId: string): GameAction {
    if (sel.fromTrash) {
        return { type: "kourin", handIndex: sel.handIndex, targetInstanceId, fromTrash: true, ...(sel.payTargetCore ? { payTargetCore: true as const } : {}) }
    }
    if (sel.payTargetCore) {
        return { type: "kourin", handIndex: sel.handIndex, targetInstanceId, ...(sel.fromTegamoto ? { fromTegamoto: true as const } : {}), payTargetCore: true }
    }
    return {
        type: "kourin",
        handIndex: sel.handIndex,
        targetInstanceId,
        ...(sel.fromTegamoto ? { fromTegamoto: true as const } : {}),
        ...(sel.payLifeToVoid ? { payLifeToVoid: true as const } : {}),
    }
}

// トラッシュから直接《煌臨》する（SD45-CP01）。手札／手元と同じ対象選択へ入る
export function onTrashKourinClick(trashIndex: number): void {
    if (!view) return
    const cardId = view.players[view.you].trashCards[trashIndex]
    if (cardId === undefined) return
    const opt = trashKourinOptions(view, view.you, trashIndex).find((o) => o.usable)
    if (!opt) return
    openKourinSelect(trashIndex, cardId, opt.candidateIds, undefined, true, undefined, opt.action.payTargetCore)
}

// 共有の handUsageOptions / tegamotoUsageOptions / tegamotoFaceDownUsageOptions から選ばれた1項目を実行する（PC 確認欄・スマホドック・単独押下の共通口）
export function executeHandUsageOption(handIndex: number, card: CardData, opt: HandUsageOption, chosen = false): void {
    const fromTegamoto = "fromTegamoto" in opt.action && opt.action.fromTegamoto === true ? true : undefined
    const fromTegamotoFaceDown = "fromTegamotoFaceDown" in opt.action && opt.action.fromTegamotoFaceDown === true ? true : undefined
    if (opt.kind === "summon") {
        const useOptionalCost = opt.action.type === "summon" ? opt.action.useOptionalCost : undefined
        const payAllCost = opt.action.type === "summon" ? opt.action.payAllCost : undefined
        if (opt.mode.kind === "resshinsoku") send({ type: "summon", handIndex, mode: opt.mode })
        else proceedHandSummon(handIndex, card, useOptionalCost, opt.mode, fromTegamoto, payAllCost, fromTegamotoFaceDown)
    } else if (opt.kind === "magic") {
        startMagic(handIndex, card, opt.timing, chosen, fromTegamoto, fromTegamotoFaceDown)
    } else if (opt.kind === "handAbility") {
        onHandAbilityClick(handIndex, opt.effectId, fromTegamoto)
    } else if (opt.kind === "handBurstEffect") {
        onHandBurstEffectClick(handIndex)
    } else if (opt.kind === "handSwap") {
        send(opt.action)
    } else if (opt.kind === "kourin") {
        openKourinSelect(handIndex, card.cardId, opt.candidateIds, fromTegamoto, undefined, opt.action.payLifeToVoid, opt.action.payTargetCore)
    } else if (opt.kind === "setBurst") {
        onBurstSetClick(handIndex, fromTegamoto)
    } else {
        const exhaustive: never = opt
        throw new Error(`未対応の HandUsageOption: ${String(exhaustive)}`)
    }
}

// 召喚・配置を選ぶと決まった手札カードをそのまま進める（PC の確認欄・スマホのドック共通）
export function proceedHandSummon(handIndex: number, card: CardData, useOptionalCost?: number, mode?: SummonMode, fromTegamoto?: true, payAllCost?: number, fromTegamotoFaceDown?: true): void {
    if (!view) return
    const reserveOnlySummon = (mode?.kind === "soku" || (mode?.kind === "flashSummon" && flashSummonEntryIsReserveOnly(card.cardId, mode.effectId))) && !view.isFlashTiming ? true : undefined
    const myTurn = view.turnPlayer === view.you
    const myMainFree = myTurn && view.phase === "main" && !view.battle
    const inFlash = !!view.battle && view.isFlashTiming && view.priorityPlayer === view.you
    const fromAnyTegamoto = fromTegamoto === true || fromTegamotoFaceDown === true
    if (myMainFree) {
        if (card.type === "brave") {
            openBraveSummonSelect(handIndex, card.cardId, mode, fromTegamoto, fromTegamotoFaceDown)
            return
        }
        if (card.type === "spirit") {
            ui.magicConfirm = null
            if (!fromAnyTegamoto && useOptionalCost === undefined && payAllCost === undefined && reserveOnlySummon !== true) {
                const alt = canAltSummonFromHand(view, view.you, handIndex)
                if (alt.ok) {
                    ui.targeting = null
                    ui.awakenTarget = null
                    ui.paying = null
                    ui.directedAttack = null
                    ui.battleSwapSummon = null
                    ui.braveSummonSelect = null
                    ui.exReductionSelect = null
                    ui.altSummonSelect = { handIndex, cardId: card.cardId, candidateNexusIds: alt.candidateNexusIds }
                    rerender()
                    return
                }
            }
            tryPlay(handIndex, card, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, fromTegamoto, undefined, undefined, useOptionalCost, mode, undefined, undefined, payAllCost, undefined, fromTegamotoFaceDown)
            return
        }
        if (card.type === "nexus" || card.type === "ultimate") {
            ui.magicConfirm = null
            tryPlay(handIndex, card, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, fromTegamoto, undefined, undefined, useOptionalCost, mode, undefined, undefined, payAllCost, undefined, fromTegamotoFaceDown)
            return
        }
    }
    if ((card.type === "spirit" || card.type === "brave" || card.type === "ultimate") && inFlash && fromTegamotoFaceDown !== true) {
        const swapOpt = fromTegamoto !== true && card.type === "spirit" && useOptionalCost === undefined ? canBattleSwapSummon(view, view.you, handIndex) : null
        const flashKind = flashHandSummonKind(view, view.you, card.cardId, fromTegamoto === true ? "tegamoto" : "hand")
        if (swapOpt) {
            ui.battleSwapSummon = { handIndex, substituteInstanceIds: swapOpt.substituteInstanceIds }
            rerender()
            return
        }
        if (flashKind !== null && card.type === "brave") {
            openBraveSummonSelect(handIndex, card.cardId, mode, fromTegamoto)
            return
        }
        if (flashKind !== null) {
            tryPlay(handIndex, card, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, fromTegamoto, undefined, undefined, useOptionalCost, mode, undefined, undefined, payAllCost)
            return
        }
        if (fromTegamoto !== true && useOptionalCost === undefined && ownHandKeyword(view, card.cardId, "resshinsoku") && view.players[view.you].trashCores >= 5) {
            send({ type: "summon", handIndex, mode: { kind: "resshinsoku" } })
            return
        }
    }
}

function notifyDenial(zone: "hand" | "tegamoto" | "tegamotoFaceDown", index: number): void {
    const reason = view ? handUseDenialReason(view, zone, index) : null
    if (reason !== null) showToast(reason)
}

function pickExtraDiscard(handIndex: number): void {
    const pick = ui.extraDiscardPick
    if (pick === null || !pick.eligible.includes(handIndex)) return
    if (pick.picked.includes(handIndex)) {
        pick.picked = pick.picked.filter((i) => i !== handIndex)
    } else if (pick.picked.length < pick.count) {
        pick.picked = [...pick.picked, handIndex]
    }
    if (pick.optional === true || pick.picked.length < pick.count) {
        rerender()
        return
    }
    ui.extraDiscardPick = null
    pick.resume(pick.picked)
}

export function onHandClick(handIndex: number): void {
    if (!view) return
    // 選択待ち中は通常の手札操作（召喚等）をすべて抑止する。自分宛のkind:"card"・cardZone:"hand"
    // なら選択を送信し、それ以外（相手宛や別kind）は何もしない
    if (view.pendingChoice) {
        tryResolveCardChoice(handIndex)
        return
    }
    if (ui.extraDiscardPick !== null) {
        pickExtraDiscard(handIndex)
        return
    }
    if (ui.awakenTarget !== null || ui.soulSwapSelect !== null) return // 覚醒/[ソウルコア]交換モード中は手札操作を抑止
    if (ui.paying !== null) return // 支払いモード中は手札操作を抑止（破棄する手札は欄を開く前の extraDiscardPick で選ぶ）
    if (ui.directedAttack !== null || ui.coAttack !== null || ui.blockTarget !== null) return // アタック・ブロックの相手を選ぶ間は手札操作を抑止
    const hand = view.players[view.you].hand
    const cardId = hand?.[handIndex]
    if (cardId === undefined) return
    const card: CardData = master(cardId)

    const inFlash = !!view.battle && view.isFlashTiming && view.priorityPlayer === view.you
    const options = handUsageOptions(view, view.you, handIndex, {
        fieldCores: payableFieldCores(view, cardId),
        pendingChoice: !!view.pendingChoice,
    })
    const available = options.filter((o) => o.usable || o.usableField)
    if (available.length === 0) {
        notifyDenial("hand", handIndex)
        return
    }

    // 使える項目が2つ以上（メイン＋フラッシュ、召喚＋アクセル等）なら既存の確認欄で選ばせる。
    // 1つだけならそのまま進む（マジック単独のみ従来の確認欄を挟む）
    if (available.length >= 2 || available[0]!.kind === "magic") {
        ui.magicTiming = null
        ui.targeting = null
        ui.braveSummonSelect = null
        ui.altSummonSelect = null
        ui.battleSwapSummon = null
        ui.exReductionSelect = null
        ui.soulCoreOnlySelect = null
        ui.abilitySelect = null
        ui.combineBrave = null
        ui.burstResetConfirm = null
        ui.magicConfirm = { handIndex, cardId, choosable: false, inFlash, options: available }
        rerender()
        return
    }
    executeHandUsageOption(handIndex, card, available[0]!, false)
}

// 手元のカードを押したとき：tegamotoUsageOptions の一覧だけを見て実行／確認欄を開く
export function onTegamotoClick(tegamotoIndex: number): void {
    if (!view) return
    if (view.pendingChoice || ui.extraDiscardPick !== null) return
    if (ui.awakenTarget !== null || ui.soulSwapSelect !== null || ui.paying !== null || ui.directedAttack !== null || ui.coAttack !== null || ui.blockTarget !== null) return
    const cardId = view.players[view.you].tegamoto[tegamotoIndex]
    if (cardId === undefined) return
    const card: CardData = master(cardId)
    const inFlash = !!view.battle && view.isFlashTiming && view.priorityPlayer === view.you
    const options = tegamotoUsageOptions(view, view.you, tegamotoIndex, {
        fieldCores: payableFieldCores(view, cardId, "tegamoto"),
        pendingChoice: !!view.pendingChoice,
    })
    const available = options.filter((o) => o.usable || o.usableField)
    if (available.length === 0) {
        notifyDenial("tegamoto", tegamotoIndex)
        return
    }
    if (available.length >= 2) {
        ui.magicTiming = null
        ui.targeting = null
        ui.braveSummonSelect = null
        ui.altSummonSelect = null
        ui.battleSwapSummon = null
        ui.exReductionSelect = null
        ui.soulCoreOnlySelect = null
        ui.abilitySelect = null
        ui.combineBrave = null
        ui.burstResetConfirm = null
        ui.magicConfirm = { handIndex: tegamotoIndex, cardId, choosable: false, inFlash, fromTegamoto: true, options: available }
        rerender()
        return
    }
    executeHandUsageOption(tegamotoIndex, card, available[0]!, false)
}

// 裏向きの手元のカードを押したとき：持ち主へ中身と操作（召喚・使用）を手元と同じ確認欄に出す（S3）
export function onTegamotoFaceDownClick(tegamotoIndex: number): void {
    if (!view || view.spectating) return
    const cardId = view.players[view.you].tegamotoFaceDown?.[tegamotoIndex]
    if (cardId === undefined) return
    const inFlash = !!view.battle && view.isFlashTiming && view.priorityPlayer === view.you
    const options = tegamotoFaceDownUsageOptions(view, view.you, tegamotoIndex, {
        fieldCores: payableFieldCores(view, cardId, "tegamotoFaceDown"),
        pendingChoice: !!view.pendingChoice,
    })
    const available = options.filter((o) => o.usable || o.usableField)
    const denial = available.length === 0 ? (options.find((o) => o.denial !== null)?.denial ?? handUseDenialReason(view, "tegamotoFaceDown", tegamotoIndex) ?? undefined) : undefined
    ui.targeting = null
    ui.awakenTarget = null
    ui.paying = null
    ui.directedAttack = null
    ui.battleSwapSummon = null
    ui.braveSummonSelect = null
    ui.altSummonSelect = null
    ui.exReductionSelect = null
    ui.soulCoreOnlySelect = null
    ui.soulSwapSelect = null
    ui.combineBrave = null
    ui.magicConfirm = {
        handIndex: tegamotoIndex,
        cardId,
        choosable: false,
        inFlash,
        fromTegamotoFaceDown: true,
        ...(denial !== undefined ? { denial } : {}),
        options: available,
    }
    rerender()
}

// 使うタイミングが決まったマジックを使用へ進める。選ばせたときだけ timing を送信に付ける
// 対象は先に選ばない：コストを払ってからサーバーの選択待ちで選ぶ（バトスピ Wiki「マジック」の使用手順。2026-11-30 ユーザー指摘）
export function startMagic(handIndex: number, card: CardData, timing: "main" | "flash", chosen = false, fromTegamoto?: boolean, fromTegamotoFaceDown?: boolean): void {
    if (chosen) ui.magicTiming = timing
    tryPlay(handIndex, card, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, fromTegamoto, undefined, true, undefined, undefined, undefined, undefined, undefined, undefined, fromTegamotoFaceDown)
}

// pendingChoiceが自分宛かつクリックしたinstanceIdが候補内なら resolveChoice を送信する。
// 送信したら true を返す（呼び出し側はそこで処理を打ち切る）
export function tryResolveChoice(instanceId: string): boolean {
    if (!view || !view.pendingChoice) return false
    if (view.pendingChoice.pid !== view.you) return false
    // 【烈神速】の配分中：押したスピリット／アルティメット／ネクサスに1個置く（ui/coreAllocSheet.ts）
    if (view.pendingChoice.distributeCores?.destinations.includes(instanceId)) {
        ui.coreAlloc = stepCoreAlloc(view.pendingChoice, ui.coreAlloc ?? {}, instanceId, 1)
        rerender()
        return true
    }
    // コア取り除き spread のドックが出ている間は、盤面クリックも即送信せず予定にためる（#927）
    if (view.pendingChoice.coreSpread) {
        if (!view.pendingChoice.candidates.includes(instanceId)) return false
        ui.coreSpreadPlan = stepSpreadPlan(view, view.pendingChoice, ui.coreSpreadPlan, instanceId, 1)
        ui.coreSpreadAuto = false
        rerender()
        return true
    }
    // 順番選択中（#1784）：場のカードを押しても即送信せず、順番を振る
    if (view.pendingChoice.orderPick) {
        if (!view.pendingChoice.orderPick.keys.includes(instanceId)) return false
        toggleOrderPick(instanceId)
        rerender()
        return true
    }
    if (!view.pendingChoice.candidates.includes(instanceId)) return false
    // カードから選ぶ欄に並んでいる場のカードは、欄で押したのと同じ（印だけ付け、「決定」で送る）
    if (view.cardPick && toggleCardPick(view.cardPick, instanceId)) {
        rerender()
        return true
    }
    send({ type: "resolveChoice", instanceId })
    return true
}

export function onMySpiritClick(instanceId: string): void {
    if (!view) return
    if (tryResolveChoice(instanceId)) return

    // 指定アタックの対象選択モード中：自分のスピリットのクリックは無視する
    // （対象は相手スピリット。プレイヤーへアタックは専用ボタン、キャンセルは対象選択をやめるボタン）
    if (ui.directedAttack !== null || ui.blockTarget !== null || ui.extraDiscardPick !== null) return
    if (ui.coAttack !== null) {
        const { attackerInstanceId, coAttackerInstanceIds, targetSpiritInstanceId, candidateIds } = ui.coAttack
        if (!candidateIds.includes(instanceId)) return
        const v = view
        const nextCoIds = [...coAttackerInstanceIds, instanceId]
        const first = findCombatant(v.players[v.you], attackerInstanceId)
        const nextCoInsts = nextCoIds.map((id) => findCombatant(v.players[v.you], id)).filter((c): c is NonNullable<typeof c> => c !== undefined)
        const nextCandidates = first ? coAttackCandidatesFor(v, v.you, first, nextCoInsts).map((s) => s.instanceId) : []
        if (nextCandidates.length > 0) {
            ui.coAttack = { attackerInstanceId, coAttackerInstanceIds: nextCoIds, candidateIds: nextCandidates, ...(targetSpiritInstanceId !== undefined ? { targetSpiritInstanceId } : {}) }
            rerender()
            return
        }
        ui.coAttack = null
        sendAttack(attackerInstanceId, targetSpiritInstanceId, nextCoIds)
        return
    }

    // 支払いモード中：summonPrelude の対象切り替え、またはクリックしたスピリットに1個割り当てる
    if (ui.paying !== null) {
        if (togglePayPreludeByInstance(instanceId, "own")) return
        const clicked = findCombatant(view.players[view.you], instanceId)
        // 【音速】（#2525）・BS53-029（F5253-29）の支払い中は候補の創界神ネクサス（転神中含む）を押して割り当てられる
        const onsokuEntry = payingOnsokuEntry(view, ui.paying)
        const trashCoreGrant = payingTrashCoreToFieldGrant(view, ui.paying)
        const gwPayCandidate = (onsokuEntry !== undefined || trashCoreGrant !== undefined) && view.players[view.you].field.grandwalkers.some((g) => g.instanceId === instanceId)
        if (clicked && !nexusKindRules(clicked.cardId).coresMovable && !gwPayCandidate) {
            showToast(tr`創界神ネクサスのコアは移動できず、支払いにも使えません`)
            return
        }
        assignPayCore(instanceId)
        return
    }

    // 覚醒モード中：クリックしたスピリットからコアを1個移す（移動先の再クリックでキャンセル）
    if (ui.awakenTarget !== null) {
        if (instanceId === ui.awakenTarget) {
            ui.awakenTarget = null
            rerender()
            return
        }
        const player = view.players[view.you]
        const src = player.field.spirits.find((s) => s.instanceId === instanceId)
        const soulOnSrc = player.soulCore?.zone === "instance" && player.soulCore.instanceId === instanceId
        // 移動元に[ソウルコア]と通常コアの両方があるときだけ、どちらを動かすか選ばせる（#1719）
        if (src && soulOnSrc && src.cores >= 2) {
            ui.awakenSoulPick = { instanceId: ui.awakenTarget, fromInstanceId: instanceId }
            ui.awakenTarget = null
            rerender()
            return
        }
        send({
            type: "awaken",
            instanceId: ui.awakenTarget,
            fromInstanceId: instanceId,
            count: 1,
        })
        ui.awakenTarget = null
        return
    }

    // [ソウルコア]の1:1交換モード中: クリックした個体と交換する（通常コア1個以上必要。
    // 自分自身の再クリック＝キャンセル。条件を満たさない相手は無視してモードを続ける）
    if (ui.soulSwapSelect !== null) {
        const from = ui.soulSwapSelect.fromInstanceId
        if (instanceId === from) {
            ui.soulSwapSelect = null
            rerender()
            return
        }
        const target = battlers(view.players[view.you]).find((s) => s.instanceId === instanceId)
        if (target && target.cores >= 1) {
            ui.soulSwapSelect = null
            send({ type: "swapSoulCore", fromInstanceId: from, toInstanceId: instanceId })
        }
        return
    }

    // 入れ替え召喚の対象選択モード中
    if (ui.battleSwapSummon !== null) {
        if (ui.battleSwapSummon.substituteInstanceIds.includes(instanceId)) {
            const handIndex = ui.battleSwapSummon.handIndex
            const cardId = view.players[view.you].hand?.[handIndex]
            ui.battleSwapSummon = null
            if (cardId !== undefined) {
                tryPlay(handIndex, master(cardId), undefined, undefined, instanceId)
            }
        }
        return
    }

    if (ui.targeting?.side === "self") {
        const handIndex = ui.targeting.handIndex
        const cardId = view.players[view.you].hand?.[handIndex]
        ui.targeting = null
        if (cardId !== undefined) {
            tryPlay(handIndex, master(cardId), instanceId)
        }
        return
    }

    const myTurn = view.turnPlayer === view.you
    const isDefender = !!view.battle && battleSides(view).defenderPid === view.you
    // ブロック宣言はフラッシュタイミングの外（フラッシュ①終了後）でのみ行える
    const canDefend = isDefender && !view.isFlashTiming

    if (canDefend && !view.battle?.blockerInstanceId) {
        const designated = activeDesignatedBlockerIds(view, view.you)
        if (designated.length > 0 && !designated.includes(instanceId)) return
        const { attackerPid } = battleSides(view)
        const blocker = findCombatant(view.players[view.you], instanceId)
        const pair = attackingIds(view)
        if (pair.length === 2 && blocker) {
            const v = view
            const targets = pair.filter((id) => {
                const atk = findCombatant(v.players[attackerPid], id)
                return atk !== undefined && canBlockAttacker(v, v.you, blocker, attackerPid, atk, { ignoreRested: designated.includes(instanceId) })
            })
            if (targets.length === 2) {
                ui.blockTarget = { blockerInstanceId: instanceId, attackerIds: targets }
                rerender()
                return
            }
            sendBlock(instanceId, targets[0])
            return
        }
        sendBlock(instanceId)
        return
    }

    if (myTurn && view.phase === "attack" && !view.battle) {
        const inst = findCombatant(view.players[view.you], instanceId)
        const filter = inst ? canDirectAttack(view, view.you, inst) : null
        const oppPid = opponentOf(view.you)
        const oppSpirits = battlers(view.players[oppPid])
        const currentView = view
        const hasValidTarget =
            filter !== null &&
            inst !== undefined &&
            oppSpirits.some((s) =>
                matchesDirectedAttackFilter(filter, s, currentView, oppPid, { pid: currentView.you, inst }),
            )
        if (filter !== null && hasValidTarget) {
            // 指定アタック可能で、条件に合う相手がいる：対象選択モードを開始する
            ui.directedAttack = { attackerInstanceId: instanceId, filter }
            rerender()
            return
        }
        sendAttack(instanceId)
    }
}

function sendBlock(instanceId: string, targetAttackerInstanceId?: string): void {
    if (!view) return
    const target = targetAttackerInstanceId !== undefined ? { targetAttackerInstanceId } : {}
    // ブロックの追加コスト（blockPayCost＋fieldCoreToTrash）：リザーブで払えるならそのまま送り、足りなければ支払いモードへ入る。
    // fieldCoreToTrash（BS25-015）はフィールドのコアでしか払えないので、必ず支払いモードで払い元を選ばせる（#1715）
    const { attackerPid } = battleSides(view)
    const attackerId = targetAttackerInstanceId ?? view.battle?.attackerInstanceId
    const attacker = findCombatant(view.players[attackerPid], attackerId)
    const payNeed = blockPayCost(view, attackerPid, attacker)
    const fieldNeed = blockFieldCoreTollCount(view, attacker)
    const need = payNeed + fieldNeed
    const me = view.players[view.you]
    // [ソウルコア]が使える位置（リザーブ・自分の場）にあるときは、使うかを選ばせるため必ず支払いモードへ（2026-10-08 ユーザー要望）
    const soulSelectable = me.soulCore !== null && me.soulCore.zone !== "trash" && me.soulCore.zone !== "removed"
    if (need > 0 && (fieldNeed > 0 || soulSelectable || !(ui.payMode === "auto" && me.reserve >= need))) {
        ui.paying = { handIndex: -1, forBlock: { instanceId, ...target, need, fieldNeed }, assigned: {}, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [] }
        initStagedPay(view, ui.paying)
        rerender()
        return
    }
    send({ type: "block", instanceId, ...target })
}

// アタックの追加コスト（attackPayToll）：リザーブで払えるならそのまま送り、足りなければ支払いモードへ入る（ブロックと同じ。2026-10-11 ユーザー確認）
// coAttackerInstanceIds：同時にアタックする2体目以降（空配列＝1枚でアタックすると決めた。省略＝選べるなら聞く）
export function sendAttack(instanceId: string, targetSpiritInstanceId?: string, coAttackerInstanceIds?: string[]): void {
    const inst = view ? findCombatant(view.players[view.you], instanceId) : undefined
    if (view && inst && coAttackerInstanceIds === undefined) {
        const candidateIds = coAttackCandidatesFor(view, view.you, inst).map((s) => s.instanceId)
        if (candidateIds.length > 0) {
            ui.directedAttack = null
            ui.coAttack = { attackerInstanceId: instanceId, coAttackerInstanceIds: [], candidateIds, ...(targetSpiritInstanceId !== undefined ? { targetSpiritInstanceId } : {}) }
            rerender()
            return
        }
    }
    const coIds = coAttackerInstanceIds !== undefined && coAttackerInstanceIds.length > 0 ? coAttackerInstanceIds : undefined
    const extra = {
        ...(targetSpiritInstanceId !== undefined ? { targetSpiritInstanceId } : {}),
        ...(coIds !== undefined ? { coAttackerInstanceIds: coIds } : {}),
    }
    const coInsts = view && coIds ? coIds.map((id) => findCombatant(view!.players[view!.you], id)).filter((c): c is NonNullable<typeof c> => c !== undefined) : []
    const need = view && inst ? attackPayTollCount(view, view.you, inst, coInsts) : 0
    if (view && need > 0) {
        const me = view.players[view.you]
        const soulSelectable = me.soulCore !== null && me.soulCore.zone !== "trash" && me.soulCore.zone !== "removed"
        if (soulSelectable || !(ui.payMode === "auto" && me.reserve >= need)) {
            ui.paying = { handIndex: -1, forAttack: { instanceId, need, ...extra }, assigned: {}, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [] }
            initStagedPay(view, ui.paying)
            rerender()
            return
        }
    }
    send({ type: "attack", instanceId, ...extra })
}

export function onOppSpiritClick(instanceId: string): void {
    if (!view) return
    if (tryResolveChoice(instanceId)) return
    if (ui.paying !== null) {
        togglePayPreludeByInstance(instanceId, "opponent")
        return
    }
    if (ui.awakenTarget !== null || ui.coAttack !== null) return // 覚醒モード・同時アタックのもう1枚を選ぶ間は相手側の操作を抑止
    if (ui.blockTarget !== null) {
        const { blockerInstanceId, attackerIds } = ui.blockTarget
        if (!attackerIds.includes(instanceId)) return
        ui.blockTarget = null
        sendBlock(blockerInstanceId, instanceId)
        return
    }
    // 指定アタックの対象選択モード中：フィルタに合う相手スピリットをクリックしたら指定アタックを送信する
    if (ui.directedAttack !== null) {
        const filter = ui.directedAttack.filter
        const oppPid = opponentOf(view.you)
        const target = battlers(view.players[oppPid]).find(
            (s) => s.instanceId === instanceId,
        )
        const attackerInst = findCombatant(view.players[view.you], ui.directedAttack.attackerInstanceId)
        if (
            target &&
            attackerInst &&
            matchesDirectedAttackFilter(filter, target, view, oppPid, { pid: view.you, inst: attackerInst })
        ) {
            sendAttack(ui.directedAttack.attackerInstanceId, instanceId)
            ui.directedAttack = null
        }
        return
    }
    if (ui.targeting?.side === "opponent") {
        const handIndex = ui.targeting.handIndex
        const cardId = view.players[view.you].hand?.[handIndex]
        ui.targeting = null
        if (cardId !== undefined) {
            tryPlay(handIndex, master(cardId), instanceId)
        }
    }
}
