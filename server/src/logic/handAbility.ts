// 手札から使う効果（kind:"handActivated"・【アクセル】等）。
// マジックの使用ではないので「マジックを使用したとき」系の誘発は出さず、【氷壁】の対象にもならない（Q999）。
import { FROM_HAND, tegamotoUseFrom } from "../../../shared/rules/handCardTax"
import { handAbilityEffectiveCost } from "../../../shared/cost"
import { isChangeEntry } from "../../../shared/rules/targetFilter"
import { KEYWORD_REGISTRY } from "../../../shared/keywords"
import { noteCoverage } from "../../../shared/coverage"
import { accelOf } from "../../../shared/rules"
import type { EffectAction, EffectDef, GameState, PaySource, PlayerId } from "../type"
import { getCard, log } from "./GameState"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { commitTegamotoDiscardOrExclude } from "./zones/tegamotoLeave"
import { validateUseHandAbility } from "./handAbilityGate"
import { payHandCardUseTax } from "./effectTax"
import { markPayConfirmed } from "./actions/pay"
import { resolveAction } from "./EffectModules"
import { queueHandReduced } from "./fieldEventTriggers"
import { runAccelUse } from "./keywords/accelUse"
import { runChangeUse } from "./keywords/change"
import { tryOfferHandUseNegate } from "./magic/negate"
import { tryArmorShinkaSubstitute } from "./keywords/onstage"
import { recordOncePerTurnByName } from "./record"

function bindSelfCard(action: EffectAction, cardId: string): EffectAction {
    if (action.type === "moveCards" && action.onlySelfCard) return { ...action, onlyCardIds: [cardId] }
    if (action.type === "pay") return { ...action, then: bindSelfCard(action.then, cardId) }
    return action
}

// 解決の入口で、どの効果かを渡す（選択の画面が、その効果の文だけを出す）
function withEffectId<T extends EffectAction>(state: GameState, effect: { id: string; action: T }): T {
    state.resumeEffectDefId = effect.id
    return effect.action
}

export function doUseHandAbility(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    effectId: string,
    passFlash: (state: GameState, pid: PlayerId) => void,
    paySources?: PaySource[],
    paySoulCoreFromReserve?: boolean,
    fromTrash?: boolean,
    oppReserveCores?: number,
    fromTegamoto?: boolean,
): string | null {
    const error = validateUseHandAbility(state, pid, handIndex, effectId, paySources, paySoulCoreFromReserve, fromTrash, oppReserveCores, fromTegamoto)
    if (error) return error

    const player = state.players[pid]
    const zone = fromTrash ? "trash" : fromTegamoto ? "tegamoto" : "hand"
    const cardId = fromTrash ? player.trashCards[handIndex] : fromTegamoto ? player.tegamoto[handIndex] : player.hand[handIndex]
    if (cardId === undefined) return fromTrash ? "トラッシュにカードがありません" : fromTegamoto ? "手元にカードがありません" : "手札にカードがありません"
    const card = getCard(cardId)
    const effect = fromTegamoto
        ? card.effects.find(
              (e): e is Extract<EffectDef, { kind: "handActivated" }> =>
                  e.kind === "handActivated" && e.id === effectId && ("discardSelfFromTegamoto" in e.cost || isChangeEntry(e)),
          )
        : accelOf(state, pid, cardId, zone).find((e) => e.id === effectId) ??
          (!fromTrash
              ? card.effects.find(
                    (e): e is Extract<EffectDef, { kind: "handActivated" }> =>
                        e.kind === "handActivated" && !("discardSelfFromTegamoto" in e.cost) && (!("pay" in e.cost) || isChangeEntry(e)) && e.id === effectId,
                )
              : undefined)
    if (!effect) return "効果が見つかりません"
    noteCoverage(effect, "handActivated")

    if ("discardSelf" in effect.cost) {
        // 手札から自身を破棄して発揮する効果も手札の使用（Q7866）。効果発揮前に割り込む
        if (zone === "hand") {
            const res = tryOfferHandUseNegate(state, pid, cardId, { kind: "handDiscardSelf", effectId: effect.id, handIndex, passFlash: effect.timing === "flash" }, effect.timing === "flash", handIndex)
            if (res === "asked" || res === "negated") return null
        }
        executeHandDiscardSelf(state, pid, cardId, effect, handIndex, effect.timing === "flash" ? passFlash : undefined)
        return null
    }

    if ("discardSelfFromTegamoto" in effect.cost) {
        const idx = player.tegamoto[handIndex] === cardId ? handIndex : player.tegamoto.indexOf(cardId)
        if (idx < 0) return "手元にカードがありません"
        payHandCardUseTax(state, pid, tegamotoUseFrom(false, cardId), card.type === "spirit" ? "spiritEffect" : "normal")
        if (effect.oncePerTurnByName) recordOncePerTurnByName(state, pid, card.name, effect.timing)
        player.tegamoto.splice(idx, 1)
        commitTegamotoDiscardOrExclude(state, pid, pid, "trash", [{ cardId, faceDown: false }], card.name, { srcColors: card.colors, srcType: "spirit" })
        log(state, `${player.name}は手元の${card.name}を破棄して効果を発動した。`)
        resolveAction(state, pid, null, markPayConfirmed(withEffectId(state, effect)), undefined, card.colors, "spirit", undefined, undefined, cardId)
        if (effect.timing === "flash") passFlash(state, pid)
        return null
    }

    if ("present" in effect.cost) {
        if (zone === "hand") payHandCardUseTax(state, pid, FROM_HAND, card.type === "spirit" ? "spiritEffect" : "normal")
        if (effect.oncePerTurnByName) recordOncePerTurnByName(state, pid, card.name, effect.timing)
        const kw = effect.keyword !== undefined ? `【${KEYWORD_REGISTRY[effect.keyword].label}】` : "効果"
        log(state, `${player.name}は手札の${card.name}を提示し、${kw}を発揮した。`)
        const action = markPayConfirmed(bindSelfCard(effect.action, cardId))
        if (!tryArmorShinkaSubstitute(state, pid, cardId, effect, action)) {
            state.resumeEffectDefId = effect.id
            resolveAction(state, pid, null, action, undefined, card.colors, "spirit", undefined, undefined, cardId)
        }
        if (effect.timing === "flash") passFlash(state, pid)
        return null
    }

    if ("pay" in effect.cost) {
        if (effect.action.type === "change") {
            const changeCost = handAbilityEffectiveCost(state, pid, effect.cost.pay, effect.cost.reduction, card, zone, "change")
            const fieldPaid = (paySources ?? []).reduce((sum, src) => sum + src.count, 0)
            if (zone !== "trash") payHandCardUseTax(state, pid, zone === "hand" ? FROM_HAND : tegamotoUseFrom(false, cardId), card.type === "spirit" ? "spiritEffect" : "normal", Math.max(0, changeCost - fieldPaid), paySources)
            if (effect.oncePerTurnByName) recordOncePerTurnByName(state, pid, card.name, effect.timing)
            runChangeUse(
                state,
                pid,
                { from: fromTegamoto ? "tegamoto" : "hand", pay: "printed", swapMode: "normal" },
                { cardId, effect, index: handIndex, paySources, paySoulCoreFromReserve, oppReserveCores, passFlash },
            )
            return null
        }
        runAccelUse(
            state,
            pid,
            { from: fromTrash ? "trash" : "hand", as: "use", pay: "printed", after: "asPrinted" },
            { cardId, effect, handIndex, paySources, paySoulCoreFromReserve, passFlash },
        )
        return null
    }

    const exhaustive: never = effect.cost
    throw new Error(`未対応の handActivated cost: ${String(exhaustive)}`)
}

// 手札から自身を破棄して発揮する効果の実行（税・回数記録・破棄・通知・解決）。
// 最初の使用（doUseHandAbility）と、無効化を断った後の再開（magic/negate.ts）の両方から呼ぶ
export function executeHandDiscardSelf(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    effect: Extract<EffectDef, { kind: "handActivated" }>,
    handIndex: number,
    passFlash: ((state: GameState, pid: PlayerId) => void) | undefined,
): void {
    const player = state.players[pid]
    const card = getCard(cardId)
    const idx = player.hand[handIndex] === cardId ? handIndex : player.hand.indexOf(cardId)
    if (idx < 0) return
    payHandCardUseTax(state, pid, FROM_HAND, card.type === "spirit" ? "spiritEffect" : "normal")
    if (effect.oncePerTurnByName) recordOncePerTurnByName(state, pid, card.name, effect.timing)
    player.hand.splice(idx, 1)
    player.trashCards.push(cardId)
    queueHandReduced(state, pid, 1)
    notifyCardsPutToTrashByEffect(state, pid, [{ cardId, from: "hand" }])
    log(state, `${player.name}は手札の${card.name}を破棄して効果を発動した。`)
    resolveAction(state, pid, null, markPayConfirmed(withEffectId(state, effect)), undefined, card.colors, "spirit", undefined, undefined, cardId)
    if (passFlash !== undefined) passFlash(state, pid)
}
