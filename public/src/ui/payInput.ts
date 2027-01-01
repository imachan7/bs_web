// コスト支払いの入力（自動／手動の切り替え、コアの割り当て、支払いの送信）
import type { GameView, PaySource } from "../../../server/src/type"
import { tr } from "../../../shared/i18n"
import { effectiveCost, master } from "../renderer"
import { battlers, ownHandKeyword } from "../../../shared/rules"
import { payingAltPay, payingGrandwalkerAssigned, payingOnsokuEntry, payingOppReserveMax, payingTrashCoreToFieldAssigned, spendableNormals } from "./paying"
import { flashHandSummonKind, flashSummonPayableInstanceIds, placedCoresForSummon, sokuPayableInstanceIds, summonLevelCostBonus, summonLv1Lock, summonMinCores, minLevelCores } from "../../../shared/rules"
import { soulCorePaymentChoosable, summonSurcharge } from "../../../shared/cost"
import { view, ui, send, rerender } from "../main"
import { magicRequiresSoulCore, sendPlay } from "./play"
import { assignPayStageCore, fillReserve, initStagedPay } from "./payStages"

// コアの支払い方式はブラウザごとに覚える。保存できない環境（プライベートモード等）では毎回「自動」に戻る
export const PAY_MODE_KEY = "bs_pay_mode"

export function loadPayMode(): "auto" | "manual" {
    try {
        return localStorage.getItem(PAY_MODE_KEY) === "manual" ? "manual" : "auto"
    } catch {
        return "auto"
    }
}

export function savePayMode(mode: "auto" | "manual"): void {
    try {
        localStorage.setItem(PAY_MODE_KEY, mode)
    } catch {
        // 保存できなくても、このタブの間は切り替えた方式で動く
    }
}

export function payModeLabel(mode: "auto" | "manual"): string {
    return mode === "manual" ? tr`支払い：手動` : tr`支払い：自動`
}

export function payModeHint(mode: "auto" | "manual"): string {
    return mode === "manual"
        ? tr`手動：コストを払うたびに支払い画面を開き、リザーブ・フィールドのコア・[ソウルコア]から支払い元を選びます。\nクリックで「自動」に切り替え`
        : tr`自動：[ソウルコア]以外のリザーブのコアで足りるときは、支払い画面を出さずにリザーブから払います（[ソウルコア]は使いません）。\n足りないときは支払い画面を開き、フィールドのコアから選びます。\nクリックで「手動」に切り替え`
}

// 支払いモードの内容を確定して送信する。代替コスト（手札破棄／デッキ破棄）も一緒に送る
// 支払い元の割り当てから paySources を組み立てる。案B-inside: 割り当て数がその個体の通常コア数を
// 超えていたら[ソウルコア]込みの指定で送る（個体の上の[ソウルコア]もコストとして使える。2026-10-06）
export function buildPaySources(view: GameView, assigned: Record<string, number>, soulPayInstanceId?: string, soulPayMode?: "cost" | "maintain"): PaySource[] {
    // soulPayInstanceId（対象カード上の専用ボタンで選んだ[ソウルコア]支払い）は assigned とは別に1個足す
    const ids = new Set([...Object.keys(assigned), ...(soulPayInstanceId !== undefined ? [soulPayInstanceId] : [])])
    return [...ids].map((id) => {
        const soulIncluded = soulPayInstanceId === id
        return {
            instanceId: id,
            count: (assigned[id] ?? 0) + (soulIncluded ? 1 : 0),
            ...(soulIncluded && soulPayMode === "maintain" ? { soulCoreToMaintain: true } : {}),
            ...(soulIncluded && soulPayMode !== "maintain" ? { includeSoulCore: true } : {}),
        }
    })
}

export function submitPaying(): void {
    if (!view || !ui.paying) return
    const pay = ui.paying
    // 場を離れるときにブレイヴを残す（BRAVE.md §6.3）：選択待ちの解決として支払う
    if (pay.forBraveKeep !== undefined) {
        const paySources = buildPaySources(view, pay.assigned, pay.soulPayInstanceId, "maintain")
        send({
            type: "resolveChoice",
            option: pay.forBraveKeep.option,
            ...(paySources.length > 0 ? { paySources } : {}),
            placeSoulCoreFromReserve: pay.placeSoulCore === true,
        })
        ui.paying = null
        return
    }
    if (pay.forBlock !== undefined || pay.forMeisai !== undefined || pay.forAttack !== undefined) {
        const sources = buildPaySources(view, pay.assigned, pay.soulPayInstanceId, "cost")
        const payment = {
            ...(sources.length > 0 ? { paySources: sources } : {}),
            ...(pay.useSoulCore === true ? { paySoulCoreFromReserve: true } : {}),
            // 効果による召喚・配置で置くコアに充てる選択（#1428。送らないと通常コアが優先されて消える）
            placeSoulCoreFromReserve: pay.placeSoulCore === true, // 「置かない」も明示する（省略は自動配置になる。#1721）
        }
        if (pay.forBlock !== undefined) send({ type: "block", instanceId: pay.forBlock.instanceId, ...(pay.forBlock.targetAttackerInstanceId !== undefined ? { targetAttackerInstanceId: pay.forBlock.targetAttackerInstanceId } : {}), ...payment })
        else if (pay.forAttack !== undefined) send({ type: "attack", instanceId: pay.forAttack.instanceId, ...(pay.forAttack.coAttackerInstanceIds !== undefined && pay.forAttack.coAttackerInstanceIds.length > 0 ? { coAttackerInstanceIds: pay.forAttack.coAttackerInstanceIds } : {}), ...(pay.forAttack.targetSpiritInstanceId !== undefined ? { targetSpiritInstanceId: pay.forAttack.targetSpiritInstanceId } : {}), ...payment })
        else send({ type: "resolveChoice", option: pay.forMeisai!.option, ...payment })
        ui.paying = null
        return
    }
    // 任意分離（BRAVE.md §6.4）：手札ではなく場の合体中ブレイヴが起点なので、ここで先に分岐する
    if (pay.forDetachBraveInstanceId !== undefined) {
        const paySources = buildPaySources(view, pay.assigned, pay.soulPayInstanceId, "maintain")
        send({
            type: "detachBrave",
            braveInstanceId: pay.forDetachBraveInstanceId,
            ...(paySources.length > 0 ? { paySources } : {}),
            placeSoulCoreFromReserve: pay.placeSoulCore === true,
        })
        ui.paying = null
        return
    }
    // 選択待ちの解決として支払う場合（効果でマジックを使用等。choiceZone:"trash" のときもあるため hand 参照より先に分岐する）
    if (pay.forChoiceCardIndex !== undefined) {
        const paySources: PaySource[] = buildPaySources(view, pay.assigned, pay.soulPayInstanceId, pay.soulPayMode)
        send({
            type: "resolveChoice",
            cardIndex: pay.forChoiceCardIndex,
            ...(paySources.length > 0 ? { paySources } : {}),
            ...(pay.useSoulCore === true ? { paySoulCoreFromReserve: true } : {}),
        })
        ui.paying = null
        return
    }
    // トラッシュからの【アクセル】使用（BS42-XX01-1）またはトラッシュからの召喚（F8：BS31-088-2 の summonFromTrash）
    if (pay.fromTrash === true) {
        const paySources: PaySource[] = buildPaySources(view, pay.assigned, pay.soulPayInstanceId, pay.soulPayMode)
        if (pay.forHandAbility !== undefined) {
            send({
                type: "useHandAbility",
                handIndex: pay.handIndex,
                effectId: pay.forHandAbility.effectId,
                fromTrash: true,
                ...(paySources.length > 0 ? { paySources } : {}),
                ...(pay.useSoulCore === true ? { paySoulCoreFromReserve: true } : {}),
            })
            ui.paying = null
            return
        }
        if (pay.asMagic === true) {
            send({
                type: "castMagic",
                handIndex: pay.handIndex,
                fromTrash: true,
                timing: "flash",
                ...(paySources.length > 0 ? { paySources } : {}),
                ...(pay.useSoulCore === true ? { paySoulCoreFromReserve: true } : {}),
                ...(pay.exReductionTrashIndices && pay.exReductionTrashIndices.length > 0 ? { exReductionTrashIndices: pay.exReductionTrashIndices } : {}),
            })
            ui.paying = null
            return
        }
        const trashCardId = view.players[view.you].trashCards[pay.handIndex]
        if (trashCardId !== undefined && master(trashCardId).type === "nexus") {
            send({
                type: "setNexus",
                from: "trash",
                trashIndex: pay.handIndex,
                ...(paySources.length > 0 ? { paySources } : {}),
                ...(pay.level !== undefined ? { level: pay.level } : {}),
                ...(pay.cores !== undefined ? { cores: pay.cores } : {}),
                ...(pay.millPay > 0 ? { millPay: pay.millPay } : {}),
                ...(pay.reserveOneCorePay === true ? { reserveOneCorePay: true } : {}),
                ...(pay.useSoulCore === true ? { paySoulCoreFromReserve: true } : {}),
                ...(pay.placeSoulCore !== undefined ? { placeSoulCoreFromReserve: pay.placeSoulCore } : {}),
            })
            ui.paying = null
            return
        }
        send({
            type: "summonFromTrash",
            trashIndex: pay.handIndex,
            ...(pay.level !== undefined ? { level: pay.level } : {}),
            ...(pay.cores !== undefined ? { cores: pay.cores } : {}),
            ...(paySources.length > 0 ? { paySources } : {}),
            ...(pay.useSoulCore === true ? { paySoulCoreFromReserve: true } : {}),
            placeSoulCoreFromReserve: pay.placeSoulCore === true,
            ...(pay.exReductionTrashIndices && pay.exReductionTrashIndices.length > 0 ? { exReductionTrashIndices: pay.exReductionTrashIndices } : {}),
            ...(pay.extraDiscardHandIndices && pay.extraDiscardHandIndices.length > 0 ? { extraDiscardHandIndices: pay.extraDiscardHandIndices } : {}),
            ...(pay.extraExcludeTrashIndices && pay.extraExcludeTrashIndices.length > 0 ? { extraExcludeTrashIndices: pay.extraExcludeTrashIndices } : {}),
        })
        ui.paying = null
        return
    }
    const cardId = pay.fromTegamotoFaceDown === true ? view.players[view.you].tegamotoFaceDown?.[pay.handIndex] : pay.fromTegamoto === true ? view.players[view.you].tegamoto[pay.handIndex] : view.players[view.you].hand?.[pay.handIndex]
    if (cardId === undefined) {
        ui.paying = null
        rerender()
        return
    }
    const card = master(cardId)
    // 【音速】（#2525）・BS53-029（F5253-29）：①で割り当てた創界神払い／トラッシュコア置き先は paySources とは分けて送る
    const grandwalkerPay = payingGrandwalkerAssigned(view, pay)
    const trashCoreToFieldPay = payingTrashCoreToFieldAssigned(view, pay)
    const assignedForSources = { ...pay.assigned }
    for (const entry of [...grandwalkerPay, ...trashCoreToFieldPay]) {
        const left = (assignedForSources[entry.instanceId] ?? 0) - entry.count
        if (left > 0) assignedForSources[entry.instanceId] = left
        else delete assignedForSources[entry.instanceId]
    }
    const paySources: PaySource[] = buildPaySources(view, assignedForSources, pay.soulPayInstanceId, pay.soulPayMode)
    if (pay.forHandBurst === true) {
        send({
            type: "useHandBurstEffect",
            handIndex: pay.handIndex,
            ...(paySources.length > 0 ? { paySources } : {}),
            ...(pay.useSoulCore === true ? { paySoulCoreFromReserve: true } : {}),
        })
        ui.paying = null
        return
    }
    if (pay.forHandAbility !== undefined) {
        send({
            type: "useHandAbility",
            handIndex: pay.handIndex,
            effectId: pay.forHandAbility.effectId,
            ...(paySources.length > 0 ? { paySources } : {}),
            ...(pay.useSoulCore === true ? { paySoulCoreFromReserve: true } : {}),
            ...(payingOppReserveMax(view, pay) > 0 || (pay.oppReserveCores ?? 0) > 0 ? { oppReserveCores: pay.oppReserveCores ?? 0 } : {}),
        })
        ui.paying = null
        return
    }
    const soulNoneExplicit =
        pay.asMagic !== true &&
        card.type !== "magic" &&
        pay.useSoulCore !== true &&
        pay.placeSoulCore !== true &&
        pay.soulPayInstanceId === undefined &&
        view.players[view.you].soulCore?.zone === "reserve"
    sendPlay(
        pay.asMagic === true ? "magic" : card.type,
        pay.handIndex,
        pay.targetInstanceId,
        paySources.length > 0 ? paySources : pay.reserveOnlySummon === true ? [] : undefined,
        pay.level,
        pay.substituteInstanceId,
        pay.discardHandIndices.length > 0 ? pay.discardHandIndices : undefined,
        pay.millPay > 0 ? pay.millPay : undefined,
        pay.braveTargetInstanceId,
        pay.altSummonNexusInstanceIds,
        pay.shinsokuAssistInstanceIds,
        pay.exReductionTrashIndices,
        // [ソウルコア]がリザーブにあって「使わない」を選んだときは false を明示する。
        // 省略するとサーバーが自動支払いとみなして維持コアに[ソウルコア]を優先配置してしまう（#1715）
        pay.useSoulCore === true ? true : soulNoneExplicit ? false : undefined,
        pay.placeSoulCore === true ? true : soulNoneExplicit ? false : undefined,
        pay.payOffInstanceId,
        pay.fromTegamoto,
        pay.cores,
        pay.asMagic,
        pay.millDeckCount,
        pay.useOptionalCost,
        // 相手リザーブ払い（BS36-016-2）：使える場面では0も明示する（省略だとサーバーが不足分を自動充当する）
        payingOppReserveMax(view, pay) > 0 || (pay.oppReserveCores ?? 0) > 0 ? (pay.oppReserveCores ?? 0) : undefined,
        pay.mode,
        pay.preludeTargets?.filter((t) => t.instanceIds.length > 0 || (t.coreAllocations?.length ?? 0) > 0),
        pay.extraDiscardHandIndices && pay.extraDiscardHandIndices.length > 0 ? pay.extraDiscardHandIndices : undefined,
        pay.reserveOneCorePay === true ? true : undefined,
        pay.payAllCost,
        pay.extraExcludeTrashIndices && pay.extraExcludeTrashIndices.length > 0 ? pay.extraExcludeTrashIndices : undefined,
        pay.fromTegamotoFaceDown,
        grandwalkerPay.length > 0 ? grandwalkerPay : undefined,
        trashCoreToFieldPay.length > 0 ? trashCoreToFieldPay : undefined,
        pay.flashTrashExcludeIndices && pay.flashTrashExcludeIndices.length > 0 ? pay.flashTrashExcludeIndices : undefined,
    )
    ui.paying = null
}

// 支払いモード中に、代替コストの支払い量を変える。
// 手札破棄（ビクティム）は「すべて、または一部」なので1枚ずつ増減し、どの手札かは手札クリック側で選ぶ。
// デッキ破棄（栄光の表彰台）は**コア払いと併用できない**ので、全額払う／払わないのトグル（delta は見ない）
export function changeAltPay(delta: number): void {
    if (!view || !ui.paying) return
    const alt = payingAltPay(view, ui.paying)
    if (alt.kind === "mill") {
        ui.paying.millPay = ui.paying.millPay > 0 ? 0 : alt.max
    } else if (alt.kind === "reserveOneCore") {
        ui.paying.reserveOneCorePay = ui.paying.reserveOneCorePay !== true
    } else if (alt.kind === "handDiscard" && delta < 0) {
        ui.paying.discardHandIndices.pop()
    }
    rerender()
}

// 選択待ちで選んだカードのコストがリザーブだけでは足りないとき、通常の召喚と同じ
// 支払いモードを開始する（開始したら true）。フィールドのコアでも足りないカードは
// そもそもサーバーが候補に入れないので、ここでは不足＝フィールドから払う場面とみなす。
// 対象は「コストを支払う」2種：
//   summon{from:"hand"}.payCost   手札から召喚（BS08帝竜騎サイクル）
//   moveCards.pay:"cost"         トラッシュから召喚（BS07常闇の聖堂）・トラッシュのマジックを使用（BS08-X33ミカファール）
export function startChoicePaying(cardIndex: number): boolean {
    if (!view || !view.pendingChoice) return false
    // 既にこの選択の支払い中なら、クリックでは何もしない（割り当てをリセットさせない）
    if (ui.paying?.forChoiceCardIndex !== undefined) return true
    const action = view.pendingChoice.action as { type?: string; pay?: string; dest?: string } | undefined
    const zone = view.pendingChoice.cardZone === "trash" ? "trash" : "hand"
    // 召喚の支払いは、カードを選んだあとにサーバーが置くコアの待ち（effectCostPay）で聞く。ここで先に払うのはマジックの使用だけ
    const paysCost = action?.type === "moveCards" && action.pay === "cost" && action.dest !== "summon"
    if (!paysCost) return false
    const player = view.players[view.you]
    const cardId = zone === "trash" ? player.trashCards[cardIndex] : player.hand?.[cardIndex]
    if (cardId === undefined) return false
    const card = master(cardId)
    const isMagicChoice = action?.dest === "cast" || card.type === "magic"
    // マジックには「置くコア」が無いのでコストだけ
    const need = effectiveCost(view, view.you, card, false, [], false, zone !== "trash", false, zone === "trash" ? "trash" : undefined, undefined, isMagicChoice) + (isMagicChoice ? 0 : summonMinCores(view, view.you, card))
    const requiresSoulCore = isMagicChoice && magicRequiresSoulCore(view, card, null, card.type !== "magic")
    const soulLoc = player.soulCore
    const soulPayable = soulLoc?.zone === "reserve" || (soulLoc?.zone === "instance" && (view.costRemovalAllowed?.[soulLoc.instanceId] ?? Infinity) > 0)
    const soulChoosable = isMagicChoice && soulPayable && soulCorePaymentChoosable(card, need)
    // 案B-inside: [ソウルコア]ぶんを差し引いた通常コアでauto判定する。ソウルコア必須／選択ボーナスありのときは手札から使うときと同様にシートを開く
    if (ui.payMode === "auto" && !requiresSoulCore && !soulChoosable && player.reserve - (player.soulCore?.zone === "reserve" ? 1 : 0) >= need) return false
    ui.paying = {
        handIndex: cardIndex,
        ...(isMagicChoice && card.type !== "magic" ? { asMagic: true as const } : {}),
        ...(requiresSoulCore ? { requiresSoulCore: true as const } : {}),
        forChoiceCardIndex: cardIndex,
        ...(zone === "trash" ? { choiceZone: zone } : {}),
        assigned: {},
        discardHandIndices: [],
        millPay: 0,
        shinsokuAssistInstanceIds: [],
    }
    initStagedPay(view, ui.paying, { empty: true })
    if (requiresSoulCore && soulLoc?.zone === "reserve" && need >= 1) ui.paying.useSoulCore = true
    fillReserve(view, ui.paying)
    rerender()
    return true
}

// 支払いモード中、指定スピリットにコアを1個割り当てる。合計が必要数に達したら自動送信する。
export function assignPayCore(instanceId: string): void {
    if (!view || !ui.paying) return
    const pay = ui.paying
    // 召喚・配置の2段の画面は、①②のどちらの段に数えるかを payStages が決める
    if (pay.step !== undefined) {
        assignPayStageCore(instanceId)
        return
    }
    const player = view.players[view.you]
    const inst =
        battlers(player).find((s) => s.instanceId === instanceId) ??
        player.field.nexuses.find((n) => n.instanceId === instanceId)
    if (!inst) return
    // 残すブレイヴに置くコア（BRAVE.md §6.3）。起点は場のどこにも無いので必要数は選択待ちから来る
    if (pay.forBraveKeep !== undefined) {
        assignOneCore(pay, instanceId, spendableNormals(view, inst), pay.forBraveKeep.need, player.reserve)
        return
    }
    if (pay.forAttack !== undefined) {
        const soulLoc = player.soulCore
        const normals = spendableNormals(view, inst)
        const usable = instanceId === pay.forAttack.instanceId ? Math.min(normals, inst.cores - minLevelCores(master(inst.cardId))) : normals
        assignOneCore(pay, instanceId, usable, pay.forAttack.need, player.reserve - (soulLoc?.zone === "reserve" ? 1 : 0))
        return
    }
    if (pay.forBlock !== undefined) {
        // ブロックするスピリット自身は維持コア（Lv1）を残す（割ると宣言と同時に消滅する。サーバーも弾く）
        const soulLoc = player.soulCore
        const normals = spendableNormals(view, inst)
        const usable = instanceId === pay.forBlock.instanceId ? Math.min(normals, inst.cores - minLevelCores(master(inst.cardId))) : normals
        assignOneCore(pay, instanceId, usable, pay.forBlock.need, player.reserve - (soulLoc?.zone === "reserve" ? 1 : 0))
        return
    }
    if (pay.forMeisai !== undefined) {
        const soulLoc = player.soulCore
        const normals = spendableNormals(view, inst)
        assignOneCore(pay, instanceId, normals, pay.forMeisai.need, player.reserve - (soulLoc?.zone === "reserve" ? 1 : 0))
        return
    }
    // 任意分離（BRAVE.md §6.4）は**手札が起点ではない**ので、先にここで分岐する。
    // コストは無く、必要なのは置くコア（そのブレイヴのスピリット状態のLv1維持コスト）だけ
    if (pay.forDetachBraveInstanceId !== undefined) {
        const brave = player.field.combinedBraves.find((b) => b.instanceId === pay.forDetachBraveInstanceId)
        if (!brave) {
            ui.paying = null
            rerender()
            return
        }
        // 案B-inside: coresには[ソウルコア]が含まれる。[ソウルコア]は専用ボタンで支払うため上限は通常コア
        const soulLoc = view.players[view.you].soulCore
        const soulOnDetachSrc = soulLoc !== null && soulLoc.zone === "instance" && soulLoc.instanceId === inst.instanceId
        assignOneCore(pay, instanceId, Math.min(inst.cores - (soulOnDetachSrc ? 1 : 0), spendableNormals(view, inst)), minLevelCores(master(brave.cardId)), player.reserve)
        return
    }
    const cardId = pay.fromTegamotoFaceDown === true ? player.tegamotoFaceDown?.[pay.handIndex] : pay.fromTegamoto === true ? player.tegamoto[pay.handIndex] : player.hand?.[pay.handIndex]
    if (cardId === undefined) {
        ui.paying = null
        rerender()
        return
    }
    const card = master(cardId)
    // 【神速】／【ソウル神速】／flashSummonFromHand 召喚の支払い制限（判定はサーバー validateSummon と同一の共有実装）
    if (pay.fromTegamotoFaceDown !== true) {
        const flashZone = pay.fromTegamoto === true ? "tegamoto" : "hand"
        const flashKind = pay.asMagic === true ? null : flashHandSummonKind(view, view.you, cardId, flashZone)
        const payableIds = pay.asMagic === true ? null : flashSummonPayableInstanceIds(view, view.you, cardId, flashZone)
        if (payableIds !== null && !payableIds.has(instanceId)) return
        if (flashKind === "soulSoku" && summonSurcharge(view, view.you, card, false, [], undefined) === 0 && !sokuPayableInstanceIds(view, view.you, "shinsokuName").has(instanceId)) return
    }
    // payingRemaining（renderer）と同じ計算にすること。
    // 代替召喚は召喚コスト0、ダイレクトブレイヴは維持コアを置かない
    const isMagicUse = pay.asMagic === true || card.type === "magic"
    const costOrigin = pay.fromTegamotoFaceDown === true ? "tegamotoFaceDown" : pay.fromTegamoto === true ? "tegamoto" : undefined
    const cost = pay.payAllCost ?? (pay.altSummonNexusInstanceIds ? 0 : effectiveCost(view, view.you, card, false, [], false, !(isMagicUse && costOrigin !== undefined), false, costOrigin, isMagicUse ? undefined : pay.useOptionalCost, isMagicUse, false, isMagicUse || pay.fromTegamotoFaceDown === true ? 0 : (pay.millDeckCount ?? 0), undefined, undefined, 0, !isMagicUse && pay.mode?.kind === "soku"))
    // [ソウルコア]を維持コアに使う選択の《真界放》マーカー付きはwaiver配置（1コア）
    const maintain =
        isMagicUse || pay.braveTargetInstanceId !== undefined
            ? 0
            : placedCoresForSummon(card, pay.level, { placeSoulCoreFromReserve: pay.placeSoulCore === true, cores: pay.cores, levelCostBonus: summonLevelCostBonus(view, view.you, card), lv1Lock: summonLv1Lock(view, view.you, card) })
    const assignedTotal = Object.values(pay.assigned).reduce((a, b) => a + b, 0)
    const already = pay.assigned[instanceId] ?? 0
    // 【音速】（#2525）：段の無い支払いでもフィールドのコアは置くコア＋余分コストまで
    if (payingOnsokuEntry(view, pay) !== undefined && assignedTotal >= maintain + summonSurcharge(view, view.you, card, false, [], undefined)) return
    // 代替コスト（手札破棄／デッキ破棄）で肩代わりしたぶん、コアで払う額が減る
    const alt = payingAltPay(view, pay)
    const need = cost + maintain - Math.min(alt.used, cost)
    // フィールドのコアはコストにも置くコアにも充当できるため、上限は need
    // 案B-inside: [ソウルコア]トグルを使っていないときは通常コアぶんで足りるかを見る
    const soulUsable = pay.useSoulCore === true || pay.placeSoulCore === true || player.soulCore?.zone !== "reserve"
    // 案B-inside: coresには[ソウルコア]が含まれる。[ソウルコア]は専用ボタンで支払うため上限は通常コア
    const soulLoc2 = player.soulCore
    const soulOnPayingSrc = soulLoc2 !== null && soulLoc2.zone === "instance" && soulLoc2.instanceId === inst.instanceId
    assignOneCore(pay, instanceId, Math.min(inst.cores - (soulOnPayingSrc ? 1 : 0), spendableNormals(view, inst)), need, soulUsable ? player.reserve : player.reserve - 1)
}

// 支払い元1つにコアを1個割り当て、必要数に達したら送信する。
// 召喚・配置と任意分離で共通（need の求め方だけが呼び出し側で違う）
export function assignOneCore(
    pay: { assigned: Record<string, number>; soulPayInstanceId?: string | undefined },
    instanceId: string,
    instCores: number,
    need: number,
    reserve: number,
    autoSubmit = true,
): void {
    const assignedTotal = Object.values(pay.assigned).reduce((a, b) => a + b, 0)
    const already = pay.assigned[instanceId] ?? 0
    // 必要数に到達済みならそれ以上割り当てない（[ソウルコア]ボタンぶんも数える。過払いは選べない）
    if (assignedTotal + (pay.soulPayInstanceId !== undefined ? 1 : 0) >= need) return
    if (already >= instCores) return // このスピリットのコアを使い切った
    pay.assigned[instanceId] = already + 1
    if (autoSubmit && ui.payMode === "auto" && reserve + assignedTotal + 1 + (pay.soulPayInstanceId !== undefined ? 1 : 0) >= need) {
        // 必要数に達したので送信する（代替コストの選択も submitPaying が一緒に送る）
        submitPaying()
        return
    }
    rerender()
}
