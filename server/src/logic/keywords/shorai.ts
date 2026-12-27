// 【招雷】（BS25）：『このスピリットのバトル時』バトル終了時にこのスピリットを破壊することで、
// このスピリットと同じ系統を持つ指定コスト（shoraiCosts）のスピリットカード1枚を手札から無償召喚する。
// 破壊と召喚は両方できるときだけ発動でき（CONJUNCTION「AすることでB」）、
// 召喚を解決してから発動した側を破壊する（Q4813：破壊時効果は招雷の召喚の後）。
// 召喚の由来は CardInstance.summonedBy === "shorai" で運ぶ（051-1 の「かわりに」・082-1 のトラッシュ誘発が読む）。
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../../type"
import { currentLevel, findInstanceAnywhere, getCard, log, pushResumeFrames, returnTrashCardToHand, suspend } from "../GameState"
import { destroySpirit } from "../removal"
import { destroyDenial } from "../destroyGate"
import { coreRemovalAllowed } from "../coreGate"
import { summonFreeFromHandIndex, summonFreeFromTrashIndex } from "../summon"
import { isSpiritCardInHand } from "../actions/revealAction"
import { claimOnce, isOnceUsed, revertOnceUsed } from "../oncePerTurn"
import { entryActive } from "../../../../shared/rules/effectStop"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import { battlers, cardHasFamily, effectActiveAtLevel, effectSources, instColors, noteHeldKeyword } from "../../../../shared/rules"
import { soulCoreToTrashBlocked, trashCardEffectsDisabled } from "../../../../shared/rules/constraints"
import { normalCoresOn } from "../soulCore"
import { noteCoverage } from "../../../../shared/coverage"
import { trashCardCostAs, zoneCardCostAs } from "../../../../shared/cost"

const SHORAI_LABEL = "発動する"
const ZONE_HAND = "手札から"
const ZONE_TRASH = "トラッシュから"

// inst が現在のLvで持つ【招雷】の宣言エントリ（コストの列を返す）。付与された【招雷】はコストを持たないので対象外
function shoraiCostsOf(inst: CardInstance): number[] | undefined {
    const level = currentLevel(inst).level
    for (const effect of getCard(inst.cardId).effects) {
        if (effect.kind !== "keyword" || effect.keyword !== "shorai") continue
        if (!effectActiveAtLevel(effect.levels ?? null, level)) continue
        return effect.shoraiCosts ?? []
    }
    return undefined
}

// 各コスト1体ずつ召喚できるLvなら、picked を召喚したあとに続けて召喚できるコスト（BS26-041 Lv2。Q4890）
function shoraiRemainingCosts(inst: CardInstance, costs: number[], pickedCost: number): number[] {
    const level = currentLevel(inst).level
    const each = getCard(inst.cardId).effects.some((e) => e.kind === "keyword" && e.keyword === "shorai" && e.shoraiEachLevels?.includes(level) === true)
    return each ? costs.filter((c) => c !== pickedCost) : []
}

// 手札の【招雷】の召喚候補（同じ系統を1つ以上共有しコストが一致するスピリットカード）のインデックス
// 手札のアルティメットカードをスピリットカードとして扱う（BS29-051/054 の handAsSpiritCard。
// 054-2 は shoraiOnly なので招雷のときだけ。isSpiritCardInHand が手札にあること自体も見る）
function shoraiHandCandidates(state: GameState, pid: PlayerId, inst: CardInstance, costs: number[]): number[] {
    const selfFamily = getCard(inst.cardId).family
    return state.players[pid].hand
        .map((cardId, index) => ({ cardId, index }))
        .filter(({ cardId }) => {
            const card = getCard(cardId)
            return isSpiritCardInHand(state, pid, cardId, true) && costs.includes(zoneCardCostAs(state, pid, card, "hand") ?? card.cost) && cardHasFamily(state, pid, card, selfFamily)
        })
        .map(({ index }) => index)
}

// BS27-045：【招雷】の召喚元に自分のトラッシュを加える継続効果の発生源（同名で1回使ったあとは無い）
function shoraiTrashGrant(state: GameState, pid: PlayerId): { src: CardInstance; effect: Extract<EffectDef, { kind: "shoraiTrashSource" }> } | undefined {
    for (const src of effectSources(state, pid)) {
        const level = currentLevel(src).level
        for (const effect of getCard(src.cardId).effects) {
            if (effect.kind !== "shoraiTrashSource" || !entryActive(state, pid, src, effect, level)) continue
            if (isOnceUsed(state, pid, src, effect, "triggeredUsedTurn")) continue
            return { src, effect }
        }
    }
    return undefined
}

// トラッシュの召喚候補。同じ系統・指定コストのスピリットカードだけ（アルティメットは type が違うので入らない。Q4974）
function shoraiTrashCandidates(state: GameState, pid: PlayerId, inst: CardInstance, costs: number[]): number[] {
    if (shoraiTrashGrant(state, pid) === undefined) return []
    const selfFamily = getCard(inst.cardId).family
    return state.players[pid].trashCards
        .map((cardId, index) => ({ cardId, index }))
        .filter(({ cardId }) => {
            const card = getCard(cardId)
            // F6：トラッシュにある間のコスト置換で指定コストを見る
            return card.type === "spirit" && costs.includes(trashCardCostAs(state, pid, card) ?? card.cost) && cardHasFamily(state, pid, card, selfFamily)
        })
        .map(({ index }) => index)
}

// N5：バトル終了時の【招雷】。バトルに参加して生き残っている個体に fireBattleEndFor から呼ぶ
export function tryShoraiOnBattleEnd(state: GameState, pid: PlayerId, inst: CardInstance): void {
    if (state.winner) return
    const costs = shoraiCostsOf(inst)
    if (costs === undefined) return
    if (shoraiHandCandidates(state, pid, inst, costs).length === 0 && shoraiTrashCandidates(state, pid, inst, costs).length === 0) return // 候補が無ければ破壊もしない（確認も出さない）
    if (destroyDenial(state, { ownerPid: pid, target: inst, cause: "effect", actorPid: pid, sourceType: "spirit" }) !== null) {
        log(state, `${getCard(inst.cardId).name}：破壊できないため【招雷】を発動できない。`)
        return
    }
    if (!state.interactiveTargets) {
        resolveShorai(state, pid, inst, costs, "battleEnd")
        return
    }
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${getCard(inst.cardId).name}の【招雷】を発動しますか？（このスピリットを破壊して、手札の同じ系統のコスト${costs.join("/")}のスピリットを召喚する）`,
        candidates: [],
        options: [SHORAI_LABEL],
        optional: true,
        confirm: true,
        action: { type: "shoraiDecide", targetInstanceId: inst.instanceId, mode: "battleEnd" },
        selfInstanceId: inst.instanceId,
    })
}

// 【招雷】の本体。手札から1枚無償召喚し、mode:"battleEnd" のときはその後に発動した側を破壊する
function resolveShorai(state: GameState, pid: PlayerId, inst: CardInstance, costs: number[], mode: "battleEnd" | "destroyed", second = false, zone?: "hand" | "trash"): void {
    const player = state.players[pid]
    const hand = zone === "trash" ? [] : shoraiHandCandidates(state, pid, inst, costs)
    const trash = zone === "hand" ? [] : shoraiTrashCandidates(state, pid, inst, costs)
    if (hand.length === 0 && trash.length === 0) {
        log(state, `【招雷】：手札に該当するスピリットカードが無い。`)
        return
    }
    const base = { type: "shoraiDecide" as const, targetInstanceId: inst.instanceId, mode, ...(second ? { costs } : {}) }
    // 手札とトラッシュの両方に候補があるとき、どちらから召喚するかを先に選ぶ（読み）。非対話は手札
    if (zone === undefined && hand.length > 0 && trash.length > 0 && state.interactiveTargets) {
        suspend(state, { pid, kind: "option", prompt: "【招雷】：召喚するカードを手札とトラッシュのどちらから選びますか？", candidates: [], options: [ZONE_HAND, ZONE_TRASH], optional: false, action: base, selfInstanceId: inst.instanceId })
        return
    }
    const pickZone: "hand" | "trash" = zone ?? (hand.length > 0 ? "hand" : "trash")
    const candidates = pickZone === "hand" ? hand : trash
    const zoneCards = pickZone === "hand" ? player.hand : player.trashCards
    if ((candidates.length > 1 || second) && state.interactiveTargets) {
        suspend(state, {
            pid,
            kind: "card",
            cardZone: pickZone,
            cardOwner: pid,
            candidates: [],
            cardIndices: candidates,
            prompt: `【招雷】：${second ? "続けて" : ""}召喚するスピリットカードを選んでください`,
            optional: second,
            action: { ...base, zone: pickZone },
            selfInstanceId: inst.instanceId,
        })
        return
    }
    // 非対話の自動選択はコスト最大の1枚（同コストは先頭側）
    const picked = candidates.reduce((a, b) => (getCard(zoneCards[b]!).cost > getCard(zoneCards[a]!).cost ? b : a), candidates[0]!)
    summonShoraiCard(state, pid, inst, mode, picked, pickZone)
}

// 手札の指定位置を【招雷】で無償召喚する。mode:"battleEnd" のときは召喚の解決後に自己破壊する（Q4813）
function summonShoraiCard(state: GameState, pid: PlayerId, inst: CardInstance, mode: "battleEnd" | "destroyed", handIndex: number, zone: "hand" | "trash" = "hand"): void {
    const player = state.players[pid]
    const shoraiCard = getCard((zone === "hand" ? player.hand : player.trashCards)[handIndex]!)
    // 招雷したカードのコストは、いた場所（手札／トラッシュ）にある間の置換で見る
    const remaining = mode === "battleEnd" ? shoraiRemainingCosts(inst, shoraiCostsOf(inst) ?? [], zoneCardCostAs(state, pid, shoraiCard, zone) ?? shoraiCard.cost) : []
    // 召喚の成否は手札の枚数では分からない（082-1 のトラッシュ誘発が召喚の解決中にカードを手札へ戻す）。
    // 【招雷】の由来が付いた新しい個体が場に出たかで見る（バトラーはスピリット＋アルティメット。BS29-054 はアルティメットを招雷召喚する）
    const beforeIds = new Set(battlers(player).map((i) => i.instanceId))
    if (zone === "trash") {
        // トラッシュからは同名で1回（Q4975）。召喚が成立しなかったら枠を戻す
        const grant = shoraiTrashGrant(state, pid)
        if (grant) {
            noteCoverage(grant.effect, "shoraiTrashSource")
            claimOnce(state, pid, grant.src, grant.effect, "triggeredUsedTurn")
        }
        summonFreeFromTrashIndex(state, pid, "【招雷】", handIndex, { summonedBy: "shorai", effectSourceColors: instColors(inst) })
        if (grant && !state.pendingChoice && !battlers(player).some((i) => !beforeIds.has(i.instanceId) && i.summonedBy === "shorai")) revertOnceUsed(state, grant.src, grant.effect.id, "triggeredUsedTurn")
    } else summonFreeFromHandIndex(state, pid, "【招雷】", handIndex, undefined, { summonedBy: "shorai", effectSourceColors: instColors(inst) })
    const summoned = battlers(player).some((i) => !beforeIds.has(i.instanceId) && i.summonedBy === "shorai")
    if (summoned || state.pendingChoice) noteHeldKeyword(state, pid, inst, "shorai")
    if (state.winner) return
    if (mode !== "battleEnd") return
    if (state.pendingChoice) {
        // 置くコアの数などの待ち。召喚は再開後に必ず成立するので、自己破壊をその後ろに積む
        pushResumeFrames(state, [
            ...(remaining.length > 0 ? [{ kind: "action" as const, selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "shoraiDecide" as const, targetInstanceId: inst.instanceId, mode: "destroyed" as const, costs: remaining } }] : []),
            { kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "shoraiDestroySelfInternal", targetInstanceId: inst.instanceId } },
        ])
        return
    }
    if (!summoned) return // 召喚できなかった（召喚できない状態など）ので破壊もしない
    if (remaining.length > 0 && shoraiHandCandidates(state, pid, inst, remaining).length > 0) {
        resolveShorai(state, pid, inst, remaining, "destroyed", true)
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "shoraiDestroySelfInternal", targetInstanceId: inst.instanceId } }])
            return
        }
    }
    destroyShoraiSelf(state, pid, inst)
}

function destroyShoraiSelf(state: GameState, pid: PlayerId, inst: CardInstance): void {
    const found = findInstanceAnywhere(state, inst.instanceId)
    if (!found || isTrashWaiting(found)) return
    destroySpirit(state, pid, inst.instanceId, "destroy", { sourcePid: pid, sourceType: "spirit" })
}

// N6：破壊済み（破壊待機中）のスピリットの【招雷】を発揮する（BS25-070-1）。自己破壊は行わない
function fireShoraiForDestroyed(state: GameState, pid: PlayerId, inst: CardInstance): void {
    const costs = shoraiCostsOf(inst)
    if (costs === undefined) return
    if (shoraiHandCandidates(state, pid, inst, costs).length === 0 && shoraiTrashCandidates(state, pid, inst, costs).length === 0) {
        log(state, `【招雷】：手札に該当するスピリットカードが無い。`)
        return
    }
    if (!state.interactiveTargets) {
        resolveShorai(state, pid, inst, costs, "destroyed")
        return
    }
    suspend(state, {
        pid,
        kind: "option",
        prompt: `破壊された${getCard(inst.cardId).name}の【招雷】を発動しますか？（手札の同じ系統のコスト${costs.join("/")}のスピリットを召喚する）`,
        candidates: [],
        options: [SHORAI_LABEL],
        optional: true,
        confirm: true,
        action: { type: "shoraiDecide", targetInstanceId: inst.instanceId, mode: "destroyed" },
        selfInstanceId: inst.instanceId,
    })
}

// 082-1：【招雷】で自分のスピリットが召喚されたとき、トラッシュのこのカード自身が手札に戻る。
// fireSummonSequence の後半（returnTrashOnNameSummoned と同じ段）から呼ぶ
export function tryTrashReturnOnShoraiSummon(state: GameState, pid: PlayerId, inst: CardInstance): void {
    if (inst.summonedBy !== "shorai") return
    const player = state.players[pid]
    for (let i = player.trashCards.length - 1; i >= 0; i--) {
        const cardId = player.trashCards[i]
        if (cardId === undefined || trashCardEffectsDisabled(state, cardId, pid)) continue
        const hit = getCard(cardId).effects.find((e) => e.kind === "trashReturnOnShoraiSummon")
        if (!hit) continue
        noteCoverage(hit, "trashReturnOnShoraiSummon")
        askShoraiTrashReturn(state, pid, cardId)
    }
}

function askShoraiTrashReturn(state: GameState, pid: PlayerId, cardId: string): void {
    if (!state.interactiveTargets) {
        applyShoraiTrashReturn(state, pid, cardId)
        return
    }
    const base = { type: "shoraiTrashReturnInternal", cardId } as const
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: pid, action: { ...base, ask: true } }])
        return
    }
    suspend(state, {
        pid,
        kind: "option",
        prompt: `【招雷】でスピリットが召喚された：トラッシュの${getCard(cardId).name}を、フィールドのコア1個をトラッシュに置いて手札に戻しますか？`,
        candidates: [],
        options: ["戻す"],
        optional: true,
        confirm: true,
        action: base,
        selfInstanceId: null,
    })
}

// フィールド（スピリット・アルティメット・ネクサス。ライフ・リザーブは含まない）のコア1個をトラッシュへ
function applyShoraiTrashReturn(state: GameState, pid: PlayerId, cardId: string): void {
    const player = state.players[pid]
    const removable = (i: CardInstance): boolean =>
        (soulCoreToTrashBlocked(state, pid) ? normalCoresOn(player, i) : i.cores) > 0 && coreRemovalAllowed(state, { ownerPid: pid, target: i, amount: 1, cause: "cost", actorPid: pid }) >= 1
    const candidates = [...battlers(player), ...player.field.nexuses].filter(removable)
    if (candidates.length === 0) {
        log(state, `${getCard(cardId).name}：フィールドにコアが無いため手札に戻らない。`)
        return
    }
    if (candidates.length > 1 && state.interactiveTargets) {
        suspend(state, {
            pid,
            kind: "target",
            prompt: `${getCard(cardId).name}：コア1個をトラッシュに置く対象を選んでください`,
            candidates: candidates.map((i) => i.instanceId),
            optional: false,
            action: { type: "shoraiTrashReturnCoreInternal", cardId },
            selfInstanceId: null,
        })
        return
    }
    payShoraiTrashReturnCore(state, pid, cardId, candidates[0]!)
}

function payShoraiTrashReturnCore(state: GameState, pid: PlayerId, cardId: string, from: CardInstance): void {
    from.cores -= 1
    state.players[pid].trashCores += 1
    log(state, `${state.players[pid].name}は${getCard(from.cardId).name}のコア1個をトラッシュに置いた。`)
    returnTrashCardToHand(state, pid, cardId)
}

const shoraiDecideHandler: ActionHandler<"shoraiDecide"> = (ctx, action) => {
    const { state, owner, chosenCardIndex, chosenOption } = ctx
    const inst = findInstanceAnywhere(state, action.targetInstanceId)
    if (!inst) return
    const costs = action.costs ?? shoraiCostsOf(inst)
    if (costs === undefined) return
    if (chosenCardIndex !== undefined) {
        // 手札のカード選択の答え。この時点ではまだ召喚していない
        summonShoraiCard(state, owner, inst, action.mode, chosenCardIndex, action.zone ?? "hand")
        return
    }
    if (chosenOption === ZONE_HAND || chosenOption === ZONE_TRASH) {
        resolveShorai(state, owner, inst, costs, action.mode, action.costs !== undefined, chosenOption === ZONE_HAND ? "hand" : "trash")
        return
    }
    // confirm 付きの確認に答えた＝発動する（断ったときは action は解決されない）
    resolveShorai(state, owner, inst, costs, action.mode, action.costs !== undefined)
}

const shoraiDestroySelfInternalHandler: ActionHandler<"shoraiDestroySelfInternal"> = (ctx, action) => {
    const { state } = ctx
    const inst = findInstanceAnywhere(state, ctx.targetInstanceId ?? action.targetInstanceId)
    if (!inst) return
    destroyShoraiSelf(ctx.state, ctx.owner, inst)
}

const fireShoraiHandler: ActionHandler<"fireShorai"> = (ctx) => {
    const { state, owner, targetInstanceId, self } = ctx
    const inst = (targetInstanceId !== undefined ? findInstanceAnywhere(state, targetInstanceId) : undefined) ?? self
    if (!inst) return
    fireShoraiForDestroyed(state, owner, inst)
}

const shoraiTrashReturnInternalHandler: ActionHandler<"shoraiTrashReturnInternal"> = (ctx, action) => {
    const { state, owner } = ctx
    if (action.ask) {
        askShoraiTrashReturn(state, owner, action.cardId)
        return
    }
    // confirm 付きの確認に答えた＝戻す（断ったときは action は解決されない）
    applyShoraiTrashReturn(state, owner, action.cardId)
}

const shoraiTrashReturnCoreInternalHandler: ActionHandler<"shoraiTrashReturnCoreInternal"> = (ctx, action) => {
    const { state, owner, targetInstanceId } = ctx
    const from = targetInstanceId !== undefined ? findInstanceAnywhere(state, targetInstanceId) : undefined
    if (!from) return
    payShoraiTrashReturnCore(state, owner, action.cardId, from)
}

export default {
    fireShorai: fireShoraiHandler,
    shoraiDecide: shoraiDecideHandler,
    shoraiDestroySelfInternal: shoraiDestroySelfInternalHandler,
    shoraiTrashReturnInternal: shoraiTrashReturnInternalHandler,
    shoraiTrashReturnCoreInternal: shoraiTrashReturnCoreInternalHandler,
} satisfies Partial<ActionRegistry>
