// デッキから破棄されたカードを、その場でコストを支払わずに召喚する（BS13-034）
import { askSummonExtraCosts, paySummonExtraCosts } from "./summonCostRules"
import { createSummoned } from "./summonInstance"
import { placeSummonedOnField } from "./summonPlacement"
import { takeFromTrash } from "./zones/trash"
import { summonVoidToll } from "../../../shared/rules/summonToll"
import { askSummonCores } from "./summonCores"
import { askSurchargePay, canPayFreeSummonSurcharge, payFreeSummonSurchargeKeeping, paySummonBurstDiscardToll, payVoidToll, surchargeOwed } from "./summonSurcharge"
import { summonDenial } from "./summonGate"
import { askBraveCombineChoice, braveChoiceHostId } from "./braveCombineChoice"
import { attachBrave } from "./brave"
import type { BraveCombineChoice, PendingChoice, GameState, PlayerId, SummonExtraCostAnswer } from "../type"
import { getCard, log, summonMinCores, pushResumeFrames, suspend, findBattler } from "./GameState"
import { placeSoulCoreOnSummoned } from "./soulCore"
import { fireSummonSequence, resolveTensho } from "./EffectModules"

// BS13-034ミノガメン「相手のデッキ破棄効果で破棄されたこのカードは、コストを支払わずに
// 召喚できる。さらに、このターンの間、自分のデッキは破棄されない」。「できる」＝任意なので確認を出す
// （非対話は自動で召喚する。fushiSummonと同じ形）。破棄されたその瞬間にしか呼ばれない
// （BS13_PLAN.md §1 #27＝トラッシュに残っていてもあとから召喚はできない）
export function spiritMillFreeSummonOrConfirm(state: GameState, ownerPid: PlayerId, trashIndex: number, beforeTrash?: true): void {
    const cardId = state.players[ownerPid].trashCards[trashIndex]
    if (cardId === undefined) return
    const millCard = getCard(cardId)
    if (summonDenial(state, { pid: ownerPid, cardId, from: "trash", cause: "effect", ...(beforeTrash ? { beforeTrash: true as const } : {}) }) !== null) return
    if (!canPayFreeSummonSurcharge(state, ownerPid, millCard, 0, false, false, undefined, millCard.colors, undefined)) {
        log(state, `${getCard(cardId).name}：転召の祭壇などの余分のコストを払えず、召喚できなかった。`)
        return
    }
    if (!state.interactiveTargets) {
        applySpiritMillFreeSummon(state, { pid: ownerPid, cardId, trashIndex, ...(beforeTrash ? { beforeTrash: true as const } : {}) })
        return
    }
    suspend(state, {
        pid: ownerPid,
        kind: "option",
        prompt: `${getCard(cardId).name}：コストを支払わずに召喚しますか？`,
        candidates: [],
        options: ["召喚する"],
        optional: true,
        confirm: true,
        spiritMillFreeSummon: { pid: ownerPid, cardId, trashIndex, ...(beforeTrash ? { beforeTrash: true as const } : {}) },
        action: { type: "noop" },
        selfInstanceId: null,
    })
}

export function declineSpiritMillFreeSummon(state: GameState, info: NonNullable<PendingChoice["spiritMillFreeSummon"]>): void {
    log(state, `${getCard(info.cardId).name}：召喚しなかった。`)
}

export function applySpiritMillFreeSummon(
    state: GameState,
    info: NonNullable<PendingChoice["spiritMillFreeSummon"]>,
    // 余分を支払い待ち（effectCostPay）で払い済み
    prepaid?: true,
    placeCores?: number,
    placeSoulCore?: true,
    braveChoice?: BraveCombineChoice,
    carried: SummonExtraCostAnswer = {},
): void {
    const player = state.players[info.pid]
    const index =
        player.trashCards[info.trashIndex] === info.cardId
            ? info.trashIndex
            : player.trashCards.indexOf(info.cardId)
    if (index === -1) return
    const card = getCard(info.cardId)
    if (braveChoice === undefined) {
        const askResume = {
            type: "trashSummonPaidInternal" as const,
            via: "mill" as const,
            cardId: info.cardId,
            trashIndex: index,
            braveChoice: "asked" as const,
            ...(info.beforeTrash ? { beforeTrash: true as const } : {}),
        }
        if (askBraveCombineChoice(state, info.pid, info.cardId, askResume, null, { sourceName: card.name, sourceCardId: info.cardId })) return
    }
    const braveHostId = braveChoiceHostId(braveChoice)
    // 直接合体でも置くコアを選べる（0個から。Q21005・#2358）
    const maintain = placeCores ?? (braveHostId !== undefined ? 0 : summonMinCores(state, info.pid, card))
    const askResume = {
        type: "trashSummonPaidInternal",
        via: "mill",
        cardId: info.cardId,
        trashIndex: index,
        ...(braveChoice !== undefined ? { braveChoice } : {}),
        ...(info.beforeTrash ? { beforeTrash: true as const } : {}),
    } as const
    const extraCost = askSummonExtraCosts(state, info.pid, card, carried, (answer) => ({ ...askResume, ...answer }), null, [index])
    if (extraCost === "asked") return
    const resume = { ...askResume, ...extraCost }
    if (!prepaid) {
        const owed = surchargeOwed(state, info.pid, card, false, true, card.colors, undefined)
        if (askSummonCores(state, info.pid, card, owed, resume, owed > 0, false, true, false, undefined, false, braveHostId !== undefined)) return
        if (askSurchargePay(state, info.pid, card, false, maintain + summonVoidToll(state, card, info.pid, undefined), resume, { declinable: true, effectSourceColors: card.colors, summonSuppression: undefined })) return
    }
    // 待ちで払い済みのときも、通行料はここでリザーブから払う（待ちが置くコアと一緒に取り置いてある）
    if (prepaid) payVoidToll(state, info.pid, card, undefined)
    const paid = prepaid ? { placedFromField: 0, soulMaintain: placeSoulCore === true && maintain >= 1 && player.soulCore?.zone === "reserve" } : payFreeSummonSurchargeKeeping(state, info.pid, card, false, maintain, false, undefined, card.colors, undefined)
    if (paid === null) {
        log(state, `${card.name}：転召の祭壇などの余分のコストを払えず、召喚できなかった。`)
        return
    }
    const { placedFromField: placed, soulMaintain } = paid
    if (!paySummonBurstDiscardToll(state, info.pid, card, "trash", undefined)) return
    if (takeFromTrash(state, info.pid, index, { effectOf: info.pid, sourceCardId: info.cardId, ...(info.beforeTrash ? { beforeTrash: true as const } : {}) }) === null) return
    // 召喚コストは無料だが、Lv1 に要るコアは通常の召喚と同じくリザーブから置く（ダイレクトブレイヴ時は 0 コア）
    const cores = soulMaintain ? maintain : Math.min(maintain - placed, player.reserve) + placed
    player.reserve -= cores - placed - (soulMaintain ? 1 : 0)
    paySummonExtraCosts(state, info.pid, card, extraCost, { trash: index })
    const inst = createSummoned(state, info.pid, info.cardId, cores, "trash", undefined, undefined, info.pid)
    if (soulMaintain) placeSoulCoreOnSummoned(player, inst)
    const braveHost = braveHostId !== undefined ? findBattler(player, braveHostId) : undefined
    if (braveHost !== undefined) {
        attachBrave(state, info.pid, braveHost, inst, { summoned: true })
    } else {
        placeSummonedOnField(state, info.pid, inst)
    }
    const braveNote = braveHost !== undefined ? `${getCard(braveHost.cardId).name}に合体させて` : ""
    log(state, `${player.name}は${braveNote}${card.name}をコストを支払わずに召喚した。`)
    if (!state.winner) resolveTensho(state, info.pid, inst, false, true)
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            { kind: "action", selfInstanceId: inst.instanceId, action: { type: "summonSequence" } },
        ])
        return
    }
    fireSummonSequence(state, info.pid, inst)
}
