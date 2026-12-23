// 《煌臨》（BS39-XX01・XX02。docs/design/KOURIN.md §2）。
// 召喚ではないためコスト支払い・召喚時効果・召喚反応バーストを通さない（Q1030・Q1036）。
// 元の個体（instanceId）の cardId を差し替えることで、コア・疲労状態・合体ブレイヴ・アタック中・
// 期間つき効果（「このターンの間」等）を引き継ぐ（Q1032・Q1034・Q1038・Q1066）。
import { noteCoverage } from "../../../../shared/coverage"
import { kourinCheck } from "../../../../shared/rules/kourin"
import type { CardInstance, GameState, PlayerId } from "../../type"
import type { ActionRegistry } from "../actions/types"
import { separateBravesLostCondition, separateBravesOverLimit } from "../braveConditionGate"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { fireLifeLostTriggers } from "../lifeReducedTriggers"
import { findBattler, getCard, log, pushResumeFrames, suspend } from "../GameState"
import { onDeckInsertAt } from "../zones/deckFaceUp"
import { recordLifeLoss, settleLifeZero } from "../lifeGate"
import { checkNexusDeplete } from "../nexusVanish"
import { destroySpirit } from "../removal"
import { wouldDeplete } from "../soulCore"
import { moveSoulCoreWithTrigger } from "../soulCorePlaced"
import { refreshLevelAsOverrides } from "../state/continuous"
import { requestChoice } from "../targeting"
import { fireTrigger } from "../triggers"

// 個体の煌臨元カードを取り出して欄を消す（場を離れるときの共通入口。Q1040）
export function takeKourinOrigins(inst: CardInstance): string[] {
    const ids = inst.kourinOrigins
    if (!ids || ids.length === 0) return []
    delete inst.kourinOrigins
    return [...ids]
}

// 煌臨元カードを本体と同じ行き先（トラッシュ・手札・手元・除外）へ移す（Q1040）
export function moveKourinOriginsTo(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    dest: "trash" | "hand" | "tegamoto" | "excluded",
): string[] {
    const origins = takeKourinOrigins(inst)
    if (origins.length === 0) return []
    const player = state.players[ownerPid]
    if (dest === "trash") player.trashCards.push(...origins)
    else if (dest === "hand") player.hand.push(...origins)
    else if (dest === "tegamoto") player.tegamoto.push(...origins)
    else player.excludedCards.push(...origins)
    return origins
}

function putCardsToDeck(state: GameState, ownerPid: PlayerId, cardIds: string[], top: boolean): void {
    const player = state.players[ownerPid]
    if (top) {
        player.deck.unshift(...cardIds)
        onDeckInsertAt(player, 0, cardIds.length)
    } else {
        player.deck.push(...cardIds)
    }
}

// スピリット本体と煌臨元カードをまとめてデッキの上／下へ戻す。
// 対話モードかつ2枚以上のときは、効果を発揮した側（chooserPid）が orderPick で順番を選ぶ（Q1040・KOURIN.md §2）
export function returnCardsToDeckWithOrder(
    state: GameState,
    ownerPid: PlayerId,
    chooserPid: PlayerId,
    cardIds: string[],
    top: boolean,
): void {
    if (cardIds.length === 0) return
    if (cardIds.length === 1 || !state.interactiveTargets || state.winner) {
        putCardsToDeck(state, ownerPid, cardIds, top)
        return
    }
    const action = { type: "kourinDeckOrderInternal" as const, ownerPid, cardIds: [...cardIds], top }
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", actorPid: chooserPid, action, selfInstanceId: null }])
        return
    }
    suspend(state, {
        pid: chooserPid,
        kind: "card",
        prompt: `デッキの${top ? "上" : "下"}に戻す順番を選んでください（${cardIds.length}枚）`,
        candidates: [],
        orderPick: { keys: cardIds.map((_, i) => String(i)), cardIds: [...cardIds] },
        optional: false,
        action,
        selfInstanceId: null,
        ...(chooserPid !== ownerPid ? { actorPid: chooserPid } : {}),
    })
}

function clearOldCardFields(target: CardInstance): void {
    // 煌臨元のカードに紐づくターン1回等の使用済み記録・常時マーク・再帰ガードだけを外す（Q1038・Q1039）
    delete target.activatedUsedTurn
    delete target.triggeredUsedTurn
    delete target.triggeredUsedCount
    delete target.stepUsedTurn
    delete target.magicNegateUsedTurn
    delete target.reviveOnDestroyUsedTurn
    delete target.sokuFreeSummonUsedTurn
    delete target.magicFreeUseTurn
    delete target.magicFreeUseCount
    delete target.kyoshuUsed
    delete target.noOnSummon
    delete target.noRefreshTargetInstanceId
    delete target.borrowedAttackEffectOnce
}

function fireKourinLifeLost(state: GameState, pid: PlayerId): void {
    if (state.winner) return
    fireLifeLostTriggers(state, pid, {
        lifeReduced: 1,
        lifeLossCause: { pid, kind: "cost" },
    }, "ownFirst")
}

function finishKourinAfterSeparate(state: GameState, pid: PlayerId, targetInstanceId: string, fromLife: boolean): void {
    if (state.winner) return
    const player = state.players[pid]
    const target = findBattler(player, targetInstanceId)
    if (target) {
        refreshLevelAsOverrides(state)
        // 維持コアが足りなければ重ねた時点で消滅になり、煌臨時効果は発揮しない（KOURIN.md §1）
        if (wouldDeplete(state, pid, target)) {
            destroySpirit(state, pid, target.instanceId, "deplete")
        } else {
            fireTrigger(state, pid, target, "onKourin")
        }
    }
    if (!fromLife || state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", actorPid: pid, action: { type: "kourinLifeLostInternal" }, selfInstanceId: null }])
    } else {
        fireKourinLifeLost(state, pid)
    }
}

export function doKourin(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    targetInstanceId: string,
    passFlash: (state: GameState, pid: PlayerId) => void,
): string | null {
    const checked = kourinCheck(state, pid, handIndex, targetInstanceId)
    if (typeof checked === "string") return checked

    const player = state.players[pid]
    const kourinCardId = player.hand[handIndex]!
    const target = checked.candidates.find((s) => s.instanceId === targetInstanceId)!
    noteCoverage(checked.effect, "kourin")

    // 1. [ソウルコア]をトラッシュへ（Q1067：条件確認のあと、重ねる前）
    const soulBefore = player.soulCore!
    const fromLife = soulBefore.zone === "life"
    const fromInst =
        soulBefore.zone === "instance"
            ? (findBattler(player, soulBefore.instanceId) ?? player.field.nexuses.find((n) => n.instanceId === soulBefore.instanceId))
            : undefined
    moveSoulCoreWithTrigger(state, pid, { zone: "trash" }, { by: "effect", effectPid: pid })
    if (fromLife) {
        recordLifeLoss(state, pid, 1, null, "cost")
        if (settleLifeZero(state, pid) === "lost") return null
    } else if (fromInst && fromInst.instanceId !== target.instanceId) {
        // 煌臨先と別の個体から[ソウルコア]を払って維持コア割れになった場合はここで消滅させる
        if (findBattler(player, fromInst.instanceId) && wouldDeplete(state, pid, fromInst)) {
            destroySpirit(state, pid, fromInst.instanceId, "deplete")
        } else {
            checkNexusDeplete(state, pid, fromInst, pid)
        }
    }

    // 2. カードを差し替え（同じ instanceId を維持）
    player.hand.splice(handIndex, 1)
    const oldCardId = target.cardId
    target.kourinOrigins = [oldCardId, ...(target.kourinOrigins ?? [])]
    target.cardId = kourinCardId
    clearOldCardFields(target)
    log(state, `${player.name}は${getCard(oldCardId).name}に${getCard(kourinCardId).name}を《煌臨》した。`)
    refreshLevelAsOverrides(state)

    // 3. 合体条件・合体数上限の見直し（Q1034・Q1035・Q1045）
    separateBravesLostCondition(state)
    separateBravesOverLimit(state)

    // 4. 維持コア確認 → 消滅でなければ onKourin → ライフ減少後（Q1048）
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            { kind: "action", actorPid: pid, action: { type: "kourinAfterSeparateInternal", targetInstanceId: target.instanceId, fromLife }, selfInstanceId: null },
        ])
    } else {
        finishKourinAfterSeparate(state, pid, target.instanceId, fromLife)
    }

    passFlash(state, pid)
    return null
}

const handlers = {
    discardKourinOrigin: (ctx, action) => {
        const { state, owner, self, sourceName, chosenOption } = ctx
        if (!self) return
        const origins = self.kourinOrigins
        if (!origins || origins.length < action.count) {
            log(state, `${sourceName}：煌臨元カードが足りなかった。`)
            state.effectFizzled = true
            return
        }
        const player = state.players[owner]
        // 残り枚数と破棄枚数が同じ、または非対話時は先頭（一番上）から破棄する
        if (origins.length === action.count || !state.interactiveTargets) {
            const trashed = origins.splice(0, action.count)
            player.trashCards.push(...trashed)
            log(state, `${sourceName}：${player.name}は煌臨元カード${trashed.map((id) => getCard(id).name).join("・")}を破棄した。`)
            if (origins.length === 0) delete self.kourinOrigins
            refreshLevelAsOverrides(state)
            return
        }
        // 2枚以上あり破棄枚数より多いときは持ち主が選ぶ（KOURIN.md §2）
        if (chosenOption !== undefined) {
            const idx = parseInt(chosenOption, 10) - 1
            if (Number.isNaN(idx) || idx < 0 || idx >= origins.length) return
            const [trashed] = origins.splice(idx, 1)
            if (trashed !== undefined) {
                player.trashCards.push(trashed)
                log(state, `${sourceName}：${player.name}は煌臨元カード${getCard(trashed).name}を破棄した。`)
            }
            if (origins.length === 0) delete self.kourinOrigins
            refreshLevelAsOverrides(state)
            if (action.count > 1) ctx.resolve({ type: "discardKourinOrigin", count: action.count - 1 })
            return
        }
        const options = origins.map((id, i) => `${i + 1}. ${getCard(id).name}`)
        requestChoice(state, owner, `${sourceName}：破棄する煌臨元カードを選んでください`, [], false, action, self, "option", options)
    },
    kourinAfterSeparateInternal: (ctx, action) => {
        finishKourinAfterSeparate(ctx.state, ctx.owner, action.targetInstanceId, action.fromLife)
    },
    kourinLifeLostInternal: (ctx) => {
        fireKourinLifeLost(ctx.state, ctx.owner)
    },
    kourinDeckOrderInternal: (ctx, action) => {
        const { state, owner, chosenOrder } = ctx
        if (chosenOrder !== undefined) {
            const ordered = chosenOrder
                .map((k) => action.cardIds[parseInt(k, 10)])
                .filter((id): id is string => id !== undefined)
            putCardsToDeck(state, action.ownerPid, ordered.length === action.cardIds.length ? ordered : action.cardIds, action.top)
            return
        }
        returnCardsToDeckWithOrder(state, action.ownerPid, owner, action.cardIds, action.top)
    },
} satisfies Partial<ActionRegistry>

export default handlers
