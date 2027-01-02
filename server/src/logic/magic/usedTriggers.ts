// マジック使用時の誘発（ownMagicUsed／opponentMagicUsed）。コストを払った時点で決め、効果の解決後に処理する
// （2026-11-25 ユーザー決定・#709。解決中に場へ出たものは反応せず、処理時に場を離れた・Lv を満たさないものは発揮しない）
import type { CardData, EffectAction, GameState, PlayerId } from "../../type"
import type { MagicUsedDecision, PresentedHandCard } from "../../types/choice"
import type { CollectedTrigger } from "../blockDeclared"
import { findInstanceAnywhere, opponentOf, pushResumeFrames, resolveInOrder, setWaitingEvent } from "../GameState"
import { runActionFrame } from "../choice"
import { fireFieldEventTriggers, resolveCollected } from "../fieldEventTriggers"
import { collectOpponentUsedMagicOrAccelRebirths } from "../rebirth"
import { oracleMagicUseItems } from "../grandwalker/oracle"
import { magicUsedHandItems } from "../handFreeSummon"
import { soulCoreTrashedHandItems } from "../summonOnOpponentAction"
import { revertOncePerTurn } from "../triggers"
import { collectTrashReturnOnEvent } from "../trashReturnOnEvent"

type Held = MagicUsedDecision["own"][number]

// F16（BS32-039-1・X05-2）：誘発収集時に使ったマジックの一意ID（magicUseId）を action へ結び、
// 誘発解決中の別マジック割り込みや同名2連発でも取り違えないようにする。
// summonInsteadOfTegamoto（BS37-X05）：【アクセル】無償化で手元置きのかわりに無償召喚できる印を明示的に渡す
export function bindMagicUseId(a: EffectAction, magicUseId: string | undefined, summonInsteadOfTegamoto?: true): EffectAction {
    if (magicUseId === undefined) return a
    if (a.type === "redirectUsedMagic") {
        return { ...a, magicUseId, ...(summonInsteadOfTegamoto && a.to === "tegamoto" ? { summonInsteadOfTegamoto: true as const } : {}) }
    }
    if (a.type === "sequence" || a.type === "simultaneous") {
        return { ...a, actions: a.actions.map((x) => bindMagicUseId(x, magicUseId, summonInsteadOfTegamoto)) }
    }
    if (a.type === "if") {
        return { ...a, then: bindMagicUseId(a.then, magicUseId, summonInsteadOfTegamoto), ...(a.else ? { else: bindMagicUseId(a.else, magicUseId, summonInsteadOfTegamoto) } : {}) }
    }
    if (a.type === "pay") {
        return { ...a, then: bindMagicUseId(a.then, magicUseId, summonInsteadOfTegamoto) }
    }
    if (a.type === "endCurrentStep") {
        return { ...a, then: bindMagicUseId(a.then, magicUseId, summonInsteadOfTegamoto) }
    }
    if (a.type === "chooseActionMode") {
        return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => bindMagicUseId(x, magicUseId, summonInsteadOfTegamoto)) })) }
    }
    if (a.type === "bpMinus" && a.onResult !== undefined) {
        return { ...a, onResult: { newlyZero: bindMagicUseId(a.onResult.newlyZero, magicUseId, summonInsteadOfTegamoto), notZero: bindMagicUseId(a.onResult.notZero, magicUseId, summonInsteadOfTegamoto) } }
    }
    return a
}

// 集めるだけで解決しない。「ターンに1回」は処理する時点で消費する（相手側 opponentMagicUsed に oncePerTurn つきの効果はデータに無い）
export function decideMagicUsedTriggers(
    state: GameState,
    owner: PlayerId,
    card: CardData,
    timing: "main" | "flash",
    paidCost: boolean,
    paidWithSoulCore?: boolean,
    fromHand?: boolean,
    magicUseId?: string,
    isUse = false,
): MagicUsedDecision {
    const collect = (
        pid: PlayerId,
        event: "ownMagicUsed" | "opponentMagicUsed",
        info: { paidCost?: boolean; paidWithSoulCore?: boolean | undefined; claimOnceAtResolve?: true; magicCardId?: string; magicCost?: number; magicTiming?: "main" | "flash"; fromHand?: boolean },
    ): Held[] => {
        const sink: CollectedTrigger[] = []
        fireFieldEventTriggers(state, pid, event, undefined, undefined, undefined, undefined, info, undefined, undefined, undefined, undefined, sink)
        return sink.flatMap((i) =>
            i.frame.kind === "action"
                ? [{ key: i.key, label: i.label, frame: { ...i.frame, notice: true as const, action: bindMagicUseId(i.frame.action, magicUseId) } }]
                : [],
        )
    }
    const oracleItems: Held[] = isUse
        ? oracleMagicUseItems(state, owner, card.cardId).map((i) => ({
              key: i.key,
              label: i.label,
              frame: { kind: "action" as const, selfInstanceId: i.selfInstanceId, actorPid: i.actorPid, action: i.action, notice: true as const },
          }))
        : []
    const trashReturnSink: CollectedTrigger[] = []
    collectTrashReturnOnEvent(state, { event: "ownMagicUsed", pid: owner, magicCardId: card.cardId }, trashReturnSink)
    const trashReturnItems: Held[] = trashReturnSink.flatMap((i) =>
        i.frame.kind === "action" ? [{ key: i.key, label: i.label, frame: { ...i.frame, notice: true as const } }] : [],
    )
    return {
        own: [
            ...collect(owner, "ownMagicUsed", {
                paidCost,
                paidWithSoulCore,
                claimOnceAtResolve: true,
                magicCardId: card.cardId,
                ...(fromHand !== undefined ? { fromHand } : {}),
            }),
            ...oracleItems,
            ...trashReturnItems,
        ],
        // コストは軽減前の素のコスト。magicCardId は magicHasEndAttackStep（効果の中身で絞る軸。BS25-011）が読む
        opponent: collect(opponentOf(owner), "opponentMagicUsed", { magicCardId: card.cardId, magicCost: card.cost, magicTiming: timing }),
    }
}

// 効果が無効にされたマジックも通す（使用宣言とコストの支払いは済んでいるため）
export function runMagicUsedTriggers(
    state: GameState,
    owner: PlayerId,
    card: CardData,
    decision: MagicUsedDecision,
    presentedHand?: PresentedHandCard[],
    soulCoreTrashed?: boolean,
    presentedOppSoulCoreHand?: PresentedHandCard[],
    fromHand?: boolean,
): void {
    state.lastMagicUsed = { pid: owner, cardId: card.cardId }
    const ownItems = [...decision.own, ...magicUsedHandItems(state, owner, card, presentedHand, fromHand)]
    const oppItems = [...decision.opponent, ...(soulCoreTrashed === true ? soulCoreTrashedHandItems(state, owner, presentedOppSoulCoreHand) : [])]
    for (const items of [ownItems, oppItems]) {
        if (state.winner) return
        resolveInOrder(state, items, {
            skip: (i) => {
                const ref = i.frame.levelRecheck
                // 場を離れていたら発揮しない（findInstanceAnywhere は場にあるものだけを探す）。
                // Lv は frame の消化時に runActionFrame が見直す（Q2717）
                return ref !== undefined && findInstanceAnywhere(state, ref.instanceId) === undefined
            },
            resolve: (i) => {
                delete state.effectFizzled
                runActionFrame(state, i.frame.actorPid ?? owner, i.frame)
                // 非対話で何も起きなかったら、処理時に取った「ターンに1回」を戻す（fieldEvent の通常経路と同じ）
                if (state.effectFizzled && i.frame.onceClaim) {
                    const src = findInstanceAnywhere(state, i.frame.onceClaim.instanceId)
                    if (src) revertOncePerTurn(state, src, i.frame.onceClaim.key ?? i.frame.onceClaim.effectId)
                }
                delete state.effectFizzled
                setWaitingEvent(state, undefined)
            },
            frame: (i) => i.frame,
            askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
        })
    }
    if (state.winner) return
    const oppRebirths = collectOpponentUsedMagicOrAccelRebirths(state, owner)
    if (oppRebirths.length > 0) {
        if (state.pendingChoice) pushResumeFrames(state, oppRebirths.map((r) => r.frame))
        else resolveCollected(state, oppRebirths)
    }
}
