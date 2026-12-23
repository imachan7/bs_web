// ネクサスの戻す待機状態と、待機時誘発の解決後に戻される側が順番を決める選択（Q29480・BS32-029-2）。
// removal.ts の行数上限を避けるため、待機ネクサスと誘発後の順番選択をここに分離する
import type { CardInstance, GameState, PendingChoice, PlayerId } from "../type"
import { getCard, log, suspend } from "./GameState"
import { emitEvent } from "./EffectModules"
import { bounceDenial } from "./bounceGate"
import { recordLeftCost } from "./record"
import { soulCoreLeavesField } from "./soulCore"
import { trashUnderCards } from "./zones/underCards"
import { isReturnWaiting } from "../../../shared/rules/waiting"
import { battlers, instBaseCost } from "../../../shared/rules"

const PIDS: PlayerId[] = ["p1", "p2"]

export function markNexusBounce(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    to: "deckTop" | "deckBottom",
    opts?: { orderAfterTriggers?: true; orderChooser?: PlayerId },
): boolean {
    const player = state.players[ownerPid]
    if (!player.field.nexuses.some((n) => n.instanceId === inst.instanceId)) return false
    if (isReturnWaiting(inst)) return false
    const denied = bounceDenial(state, ownerPid, inst, to)
    if (denied) {
        log(state, `${getCard(inst.cardId).name}はデッキの${to === "deckTop" ? "上" : "下"}に戻らなかった（${denied}）。`)
        return false
    }
    const srcPid = state.currentEffectSource?.pid
    inst.waiting = {
        kind: "return",
        event: inst.instanceId,
        to,
        ...(srcPid !== undefined && srcPid !== ownerPid ? { byOpponent: true as const } : {}),
        ...(srcPid !== undefined ? { sourcePid: srcPid } : {}),
        ...(state.currentEffectSource?.type !== undefined ? { sourceType: state.currentEffectSource.type } : {}),
        ...(opts?.orderAfterTriggers ? { orderAfterTriggers: true as const } : {}),
        ...(opts?.orderChooser !== undefined ? { orderChooser: opts.orderChooser } : {}),
    }
    recordLeftCost(state, inst.cardId, instBaseCost(inst))
    return true
}

// 待機時誘発の解決後に、まだ戻す待機に残っているカードが2枚以上あれば戻される側へ順番を聞く（Q29480）
export function suspendReturnMoveOrderIfNeeded(state: GameState, event: string, order?: string[]): boolean {
    if (!state.interactiveTargets || state.winner) return false
    const decided = new Set(order ?? [])
    const needOrder: { pid: PlayerId; inst: CardInstance; chooser: PlayerId }[] = []
    for (const pid of PIDS) {
        const player = state.players[pid]
        for (const inst of [...battlers(player), ...player.field.nexuses]) {
            const w = inst.waiting
            if (w?.kind !== "return" || w.event !== event || w.orderAfterTriggers !== true || decided.has(inst.instanceId)) continue
            needOrder.push({ pid, inst, chooser: w.orderChooser ?? pid })
        }
    }
    if (needOrder.length < 2) return false
    const chooser = needOrder[0]!.chooser
    const ids = needOrder.filter((x) => x.chooser === chooser).map((x) => x.inst.instanceId)
    if (ids.length < 2) return false
    suspend(state, {
        pid: chooser,
        kind: "target",
        prompt: `デッキの下に戻す順番を選んでください（${ids.length}枚）`,
        candidates: ids,
        orderPick: {
            keys: [...ids],
            cardIds: ids.map((id) => needOrder.find((x) => x.inst.instanceId === id)?.inst.cardId ?? ""),
        },
        optional: false,
        returnMoveOrder: { event, chooser, remaining: ids, picked: [], ...(order ? { baseOrder: order } : {}) },
        action: { type: "noop" },
        selfInstanceId: null,
    })
    return true
}

export function applyReturnMoveOrderChoice(
    state: GameState,
    pending: PendingChoice,
    order: string[] | undefined,
    onDone: (state: GameState, event: string, order: string[]) => void,
): string | null {
    const info = pending.returnMoveOrder
    // 順番は1回で全部受ける（#1784。並べ替えの検証は choice.ts が済ませている）
    if (!info || order === undefined) return "選択できない対象です"
    state.pendingChoice = null
    const picked = [...info.picked, ...order.filter((id) => info.remaining.includes(id))]
    onDone(state, info.event, [...(info.baseOrder ?? []), ...picked])
    return null
}

// セット中のバーストを非公開のまま（カード名を出さず）持ち主のデッキの一番下へ戻す（BS34-079-2）
export function returnBurstToDeckBottom(state: GameState, pid: PlayerId, sourceName?: string): boolean {
    const player = state.players[pid]
    const cardId = player.burst
    if (cardId === null) return false
    player.burst = null
    player.burstSet = false
    delete player.burstRevealedCardId
    player.deck.push(cardId)
    const prefix = sourceName !== undefined ? `${sourceName}：` : ""
    log(state, `${prefix}${player.name}のバーストはデッキの一番下に戻った。`)
    return true
}

// 戻す待機のネクサスなら実際にデッキの上/下へ移して true を返す（移動手順は returnNexusToDeckTop / Bottom と揃える）
export function moveReturnedNexusIfNexus(state: GameState, pid: PlayerId, inst: CardInstance, sourceNames: Map<string, string>): boolean {
    if (getCard(inst.cardId).type !== "nexus") return false
    const top = inst.waiting?.kind === "return" && inst.waiting.to === "deckTop"
    const sourceName = sourceNames.get(inst.instanceId)
    sourceNames.delete(inst.instanceId)
    const player = state.players[pid]
    const index = player.field.nexuses.findIndex((n) => n.instanceId === inst.instanceId)
    if (index === -1) return true
    player.field.nexuses.splice(index, 1)
    delete inst.waiting
    trashUnderCards(state, pid, inst)
    soulCoreLeavesField(player, inst)
    player.reserve += inst.cores
    if (top) player.deck.unshift(inst.cardId)
    else player.deck.push(inst.cardId)
    const name = getCard(inst.cardId).name
    const prefix = sourceName !== undefined ? `${sourceName}：` : ""
    log(state, `${prefix}${player.name}の${name}（ネクサス）はデッキの一番${top ? "上" : "下"}に戻った。`)
    emitEvent(state, {
        type: "returnToDeck",
        pid,
        cardName: name,
        instanceId: inst.instanceId,
        position: top ? "top" : "bottom",
        ...(sourceName !== undefined ? { sourceName } : {}),
    })
    return true
}
