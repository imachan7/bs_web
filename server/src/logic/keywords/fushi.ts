// 【不死】：破壊されたとき、トラッシュからコストを支払って召喚する（revive.ts から切り出した。2026-12-20）

import { nexusInstances } from "../../../../shared/rules/grandwalker"
import { createSummoned } from "../summonInstance"
import { placeSummonedOnField } from "../summonPlacement"
import { takeFromTrash } from "../zones/trash"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage, noteKeyword } from "../../../../shared/coverage"
import { summonSurcharge, trashCardCostAs } from "../../../../shared/cost"
import { summonVoidToll, voidTollPayable } from "../../../../shared/rules/summonToll"
import { askSummonCores, summonCoreOptions, summonPayPlan } from "../summonCores"
import { askCostPay, askSurchargePay, canPayFreeSummonSurcharge, paySummonBurstDiscardToll, payVoidToll, surchargeOwed } from "../summonSurcharge"
import { summonDenial } from "../summonGate"
import type { CardData, PendingChoice, GameState, PlayerId } from "../../type"
import { currentLevel, getCard, log, summonMinCores, pushResumeFrames, suspend } from "../GameState"
import { placeSoulCoreOnSummoned } from "../soulCore"
import { effectiveCost } from "../../../../shared/cost"
import { timedPlayerRules, trashCardEffectsDisabled } from "../../../../shared/rules"
import { autoPayPlan, payAutoPlan, exhaustSpirit, fireSummonSequence, resolveTensho } from "../EffectModules"

// 【不死】召喚で実際に払うコスト。このターン最初の1回だけ0になる制約があれば0
// （BS14-098ダークリボーン。維持コアはここに含まない＝通常どおり要る）
function fushiCostOf(state: GameState, ownerPid: PlayerId, card: CardData): number {
    if (timedPlayerRules(state, ownerPid).some((c) => c.type === "freeFushiSummonForPid")) return summonSurcharge(state, ownerPid, card, true, card.colors, undefined)
    return effectiveCost(state, ownerPid, card, false, [], false, false, false, "trash", undefined, undefined, true, 0, card.colors)
}

// 通常のコスト＋維持コアを、リザーブとフィールドのコアで払えるか（支払い元はフィールドも含む。2026-10-15 ユーザー確認）
function fushiPayable(state: GameState, ownerPid: PlayerId, card: CardData): boolean {
    return summonCoreOptions(state, ownerPid, card, fushiCostOf(state, ownerPid, card)).length > 0
}

// kind:"fushiFreeByExhaust"（BS15-064冥府へ続く魔門Lv2）：未疲労のこのネクサスがあれば、
// カード記載コストが effect.maxCost 以下の【不死】スピリットを、このネクサスを疲労させることで
// コストを支払わずに召喚できる（維持コアは通常どおり要る）。該当する発生源のinstanceIdを返す
// （複数あれば最初に見つかったものを使う。決定的簡略化）
function fushiFreeExhaustSource(state: GameState, ownerPid: PlayerId, card: CardData): string | null {
    const player = state.players[ownerPid]
    for (const nexus of nexusInstances(player)) {
        if (nexus.isRested) continue
        const level = currentLevel(nexus).level
        const hit = getCard(nexus.cardId).effects.some(
            // F6：トラッシュにある間のコスト置換で上限を見る
            (e) => e.kind === "fushiFreeByExhaust" && entryActive(state, ownerPid, nexus, e, level) && (trashCardCostAs(state, ownerPid, card) ?? card.cost) <= e.maxCost,
        )
        if (hit) {
            noteCoverage(getCard(nexus.cardId).effects.find((e) => e.kind === "fushiFreeByExhaust"), "fushiFreeByExhaust")
        }
        if (hit) return nexus.instanceId
    }
    return null
}

export function fushiCandidates(
    state: GameState,
    ownerPid: PlayerId,
    destroyedCosts: number[],
    destroyedFamilies: string[] = [],
): number[] {
    // 『お互いのアタックステップ』：アタックステップ以外では発揮しない
    if (state.phase !== "attack") return []
    const player = state.players[ownerPid]
    const found: number[] = []
    for (let i = 0; i < player.trashCards.length; i++) {
        const cardId = player.trashCards[i]
        if (cardId === undefined) continue
        const card = getCard(cardId)
        // 【不死】で召喚するのはスピリットに限らない：ブレイヴカードならスピリット状態で場に出る（BS20-X07）
        if (card.type !== "spirit" && card.type !== "brave") continue
        if (trashCardEffectsDisabled(state, cardId, ownerPid)) continue
        const hit = card.effects.some((e) => {
            if (e.kind !== "keyword" || e.keyword !== "fushi") return false
            if ((e.triggerCosts ?? []).some((c) => destroyedCosts.includes(c))) return true
            const triggerFamilies = e.triggerFamilies
            if (triggerFamilies === undefined) return false
            const families = Array.isArray(triggerFamilies) ? triggerFamilies : [triggerFamilies]
            return families.some((f) => destroyedFamilies.includes(f))
        })
        if (!hit) continue
        const maintain = summonMinCores(state, ownerPid, card)
        // 通常どおりコスト+維持コアを払えるか。払えなくても、未疲労のLv2魔門があり
        // コストがmaxCost以下なら、維持コアだけで無償召喚の候補になる（BS15-064）
        const canPayNormally =
            summonDenial(state, { pid: ownerPid, cardId, from: "trash", cause: "effect", paid: true }) === null &&
            fushiPayable(state, ownerPid, card)
        const canPayFree =
            summonDenial(state, { pid: ownerPid, cardId, from: "trash", cause: "effect" }) === null &&
            canPayFreeSummonSurcharge(state, ownerPid, card, maintain, false, false, undefined, card.colors, undefined) &&
            fushiFreeExhaustSource(state, ownerPid, card) !== null
        if (!canPayNormally && !canPayFree) continue
        noteKeyword(getCard(cardId).effects, "fushi")
        found.push(i)
    }
    return found
}

function suspendFushiSummon(state: GameState, ownerPid: PlayerId, trashIndex: number): void {
    const cardId = state.players[ownerPid].trashCards[trashIndex]
    if (cardId === undefined) return
    const card = getCard(cardId)
    const player = state.players[ownerPid]
    const maintain = summonMinCores(state, ownerPid, card)
    const canPayNormally = fushiPayable(state, ownerPid, card)
    const freeSource = fushiFreeExhaustSource(state, ownerPid, card)
    const canPayFree = freeSource !== null && canPayFreeSummonSurcharge(state, ownerPid, card, maintain, false, false, undefined, card.colors, undefined)
    // 払える側だけ選択肢に出す（COST_MODEL.md §1：払えない道は提示しない）。
    // 魔門（BS15-064 Lv2）で無償召喚できないときは、従来どおり「召喚する」1つだけの確認にする
    const options: string[] = []
    if (canPayFree) {
        if (canPayNormally) options.push("コストを支払って召喚する")
        options.push("魔門を疲労させて無償で召喚する")
    } else if (canPayNormally) {
        options.push("召喚する")
    }
    if (options.length === 0) return
    suspend(state, {
        pid: ownerPid,
        kind: "option",
        prompt: canPayFree
            ? `${card.name}：【不死】でトラッシュから召喚しますか？（通常のコスト${String(fushiCostOf(state, ownerPid, card))}）`
            : `${card.name}：【不死】でトラッシュからコスト${String(fushiCostOf(state, ownerPid, card))}を支払って召喚しますか？`,
        candidates: [],
        options,
        optional: true,
        confirm: true,
        fushiSummon: {
            pid: ownerPid,
            cardId,
            trashIndex,
            ...(canPayFree ? { freeNexusInstanceId: freeSource } : {}),
        },
        action: { type: "noop" },
        selfInstanceId: null,
    })
}

// 【不死】の確認で「召喚する」が選ばれたときの後処理。**コストはここで支払う**
// 【不死】1枚を解決する。実対戦では「召喚しますか？」の確認を出し、非対話では確認せず召喚する
// （既存の任意効果と同じ簡略化）。破壊で誘発した効果の列から呼ばれる
export function fushiSummonOrConfirm(state: GameState, ownerPid: PlayerId, trashIndex: number): void {
    if (state.interactiveTargets) {
        suspendFushiSummon(state, ownerPid, trashIndex)
        return
    }
    const cardId = state.players[ownerPid].trashCards[trashIndex]
    if (cardId === undefined) return
    const player = state.players[ownerPid]
    const card = getCard(cardId)
    const maintain = summonMinCores(state, ownerPid, card)
    // 非対話（テスト）の既定：味方のコアを削らずに通常どおり払えるならそちらを優先する（召喚時効果も発揮できて得なため）。
    // そうでなければ、未疲労のLv2魔門があれば無償召喚を使う（BS15-064冥府へ続く魔門）。どちらの道を選ぶかの好みで、払えるかの判定ではない
    if (autoPayPlan(state, ownerPid, fushiCostOf(state, ownerPid, card) + maintain + summonVoidToll(state, card, ownerPid, undefined), true, undefined, undefined, maintain >= 1) === null) {
        const freeSource = fushiFreeExhaustSource(state, ownerPid, card)
        if (freeSource !== null && canPayFreeSummonSurcharge(state, ownerPid, card, maintain, false, false, undefined, card.colors, undefined)) {
            applyFushiSummon(state, { pid: ownerPid, cardId, trashIndex, freeNexusInstanceId: freeSource }, true)
            return
        }
    }
    applyFushiSummon(state, { pid: ownerPid, cardId, trashIndex })
}

export function applyFushiSummon(
    state: GameState,
    info: NonNullable<PendingChoice["fushiSummon"]>,
    // true指定時：info.freeNexusInstanceId のネクサスを疲労させ、コストを支払わずに召喚する
    // （維持コアは通常どおり要る）。召喚時効果は発揮されない（skipOnSummonと同じ印。BS15-064冥府へ続く魔門Lv2）
    useFree?: true,
    // 支払い待ち（effectCostPay）で払い済み。維持コアだけリザーブから置く
    prepaid?: true,
    // 置くコアの選択待ちで選ばれた数（未指定は最小レベルの数）
    placeCores?: number,
    // 置くコアにリザーブの[ソウルコア]を選んだ（#1428）
    placeSoulCore?: true,
): void {
    const player = state.players[info.pid]
    // 確認を出したあとにトラッシュが動いている可能性があるので、位置が食い違えばカードIDで取り直す
    const index =
        player.trashCards[info.trashIndex] === info.cardId
            ? info.trashIndex
            : player.trashCards.indexOf(info.cardId)
    if (index === -1) return
    const card = getCard(info.cardId)
    const maintain = placeCores ?? summonMinCores(state, info.pid, card)
    const freeNexus =
        useFree && info.freeNexusInstanceId !== undefined
            ? nexusInstances(player).find((n) => n.instanceId === info.freeNexusInstanceId && !n.isRested)
            : undefined
    if (useFree && !freeNexus) {
        log(state, `${player.name}は魔門を疲労させて【不死】を無償で召喚できなかった。`)
        return
    }
    // 無償（魔門）でも相手の転召の祭壇などの余分は払う（2026-10-15）
    const cost = freeNexus ? surchargeOwed(state, info.pid, card, false, true, card.colors, undefined) : fushiCostOf(state, info.pid, card)
    const voidToll = summonVoidToll(state, card, info.pid, undefined)
    if (!voidTollPayable(state, info.pid, voidToll)) {
        log(state, `${player.name}はボイドにコアを置けず、${card.name}を召喚できなかった。`)
        return
    }
    if (!prepaid) {
        const payable = summonPayPlan(state, info.pid, cost + maintain + voidToll, false, false, undefined, maintain) !== null
        if (!payable) {
            log(state, `${player.name}は【不死】のコストを支払えず、${card.name}を召喚できなかった。`)
            return
        }
        const resume = { type: "trashSummonPaidInternal", via: freeNexus ? "fushiFree" : "fushi", cardId: info.cardId, trashIndex: index, ...(freeNexus ? { freeNexusInstanceId: freeNexus.instanceId } : {}) } as const
        const asked = askSummonCores(state, info.pid, card, cost, resume, freeNexus !== undefined, false, true)
            ? true
            : freeNexus
            ? askSurchargePay(state, info.pid, card, false, maintain, resume, { declinable: true, effectSourceColors: card.colors, summonSuppression: undefined })
            : askCostPay(state, info.pid, cost, maintain, `【不死】${card.name}：${cost}コストを支払ってください`, info.cardId, resume, { declineLabel: "発動しない" })
        if (asked) return
    }
    if (!paySummonBurstDiscardToll(state, info.pid, card, "trash", undefined)) return
    if (takeFromTrash(state, info.pid, index, { effectOf: info.pid, sourceCardId: info.cardId }) === null) return
    payVoidToll(state, info.pid, card, undefined)
    let placedFromField = 0
    let soulMaintain = placeSoulCore === true && maintain >= 1 && player.soulCore?.zone === "reserve"
    if (!prepaid) {
        const plan = summonPayPlan(state, info.pid, cost + maintain, false, false, undefined, maintain)!
        ;({ placedFromField, soulMaintain } = payAutoPlan(state, info.pid, cost, maintain, plan))
    }
    if (freeNexus) {
        exhaustSpirit(state, info.pid, freeNexus, { kind: "cost", actorPid: info.pid, sourceType: undefined })
    } else {
        // コスト0になる制約は**このターン最初の1回だけ**なので、使ったらここで取り除く（BS14-098）
        const freeIndex = state.timedEffects.findIndex(
            (r) => r.target.kind === "player" && r.target.pid === info.pid && r.content.some((c) => c.type === "playerRule" && c.rule.type === "freeFushiSummonForPid"),
        )
        if (freeIndex !== -1) state.timedEffects.splice(freeIndex, 1)
    }
    // 維持コアはリザーブからスピリットの上へ（無償召喚でも通常どおり要る）
    player.reserve -= maintain - placedFromField - (soulMaintain ? 1 : 0)
    const inst = createSummoned(state, info.pid, info.cardId, maintain, "trash", undefined, undefined, info.pid)
    if (soulMaintain) placeSoulCoreOnSummoned(player, inst)
    if (freeNexus) inst.noOnSummon = true
    // 【不死】持ちは現行データではスピリットのみ。場に出す入口は共通化し、
    // ブレイヴがこの経路に来たら聞き漏れ検査が拾う（#1476）
    placeSummonedOnField(state, info.pid, inst)
    log(
        state,
        `${player.name}は【不死】で${card.name}をトラッシュから召喚した。` +
            (freeNexus ? `（${getCard(freeNexus.cardId).name}を疲労させ、コストを支払わずに）` : `（コスト${String(cost)}）`),
    )
    // 「召喚」なので【転召】は通常どおり解決する（無償召喚でも必ず行う。skipOnSummonと同じ規則）
    if (!state.winner) resolveTensho(state, info.pid, inst, false, true)
    if (state.winner) return
    // 魔門を疲労させた無償召喚は、このスピリット自身の召喚時効果だけを止める（inst.noOnSummon。ほかのカードの「召喚されたとき」は出る。RESUME_STACK §6）
    if (freeNexus) log(state, `${card.name}：『召喚時』効果は発揮されない。`)
    if (state.pendingChoice) {
        // 【転召】の途中で中断したら、召喚時効果以降は再開フレームに任せる（doSummon と同じ形）
        pushResumeFrames(state, [
            { kind: "action", selfInstanceId: inst.instanceId, action: { type: "summonSequence", byFushi: true } },
        ])
        return
    }
    // 【不死】も「召喚」なので、召喚時効果だけでなく「自分のスピリットが召喚されたとき」の
    // フィールド誘発も通常どおり起こす（byFushi=true。BS09-013ミミズクロ／BS09-071イモータルドロー）
    fireSummonSequence(state, info.pid, inst, true)
}
