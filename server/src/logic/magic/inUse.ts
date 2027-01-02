// 使用中のマジック：効果と派生効果を解決し終えるまで、使ったマジックは手札にもトラッシュにも無い
// （Wiki「マジック」の使用手順④〜⑥。2026-11-05 ユーザー確認。RULES_BATSPI_WIKI のマジックの行）
import type { GameState, PlayerId } from "../../type"
import type { ActionHandler } from "../actions/types"
import { getCard, log, opponentOf, pushResumeFrames } from "../GameState"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { claimCostForMagic, settleMagicCost } from "../derivedSettle"
import { collectOwnChangeResolvedRebirths, resolveWithRebirths } from "../rebirth"
import type { CollectedTrigger } from "../blockDeclared"
import { randomId } from "../../../../shared/randomId"
import { battlers, nexusInstances } from "../../../../shared/rules"
import { addToHand } from "../zones/hand"
import { putToTrash } from "../zones/trash"

export type MagicInUseEntry = NonNullable<GameState["magicsInUse"]>[number]

export function beginMagicUse(state: GameState, pid: PlayerId, cardId: string, opts?: { isChange?: true; fromTrash?: true }): string {
    const id = randomId()
    ;(state.magicsInUse ??= []).push({
        id,
        pid,
        cardId,
        ...(opts?.isChange === true
            ? {
                  isChange: true as const,
                  presentAtChangeIds: [...state.players[pid].field.spirits, ...nexusInstances(state.players[pid])].map((s) => s.instanceId),
              }
            : {}),
        ...(opts?.fromTrash === true ? { fromTrash: true as const } : {}),
    })
    claimCostForMagic(state)
    return id
}

// 解決が選択待ちで止まっていれば、トラッシュへ置くのを再開スタックに積む（使用は解決の外側の層なので、
// 残りのエントリ・派生効果のフレームより後に解決される。RESUME_STACK §3）
export function finishMagicUseOrDefer(state: GameState, magicUseId?: string, opts?: { negated?: true }): void {
    // 無効にされた【チェンジ】は「効果発揮後」にならず anyChangeResolved を起こさない（F0911-4・CB09-014）
    if (opts?.negated === true && magicUseId !== undefined) {
        const entry = state.magicsInUse?.find((e) => e.id === magicUseId)
        if (entry) delete entry.isChange
    }
    if (!state.pendingChoice) settleMagicCost(state)
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, action: { type: "finishMagicUse", ...(magicUseId !== undefined ? { magicUseId } : {}) } }])
        return
    }
    finishMagicUse(state, magicUseId)
}

// 《転醒》を持つマジックが壊した相手が、まだ破壊待ちなら、その破壊を起こした効果の id（BS54-TX04・Q25792）。
// 別の効果の中でマジックを使うと（BS08-X33）、破壊の派生は外側の効果の出口まで待つ。それまで使用中のままにしないと転醒を選べない
function ownDestroyWaitingEffectId(state: GameState, entry: MagicInUseEntry): string | undefined {
    if (entry.dest !== undefined || state.winner) return undefined
    const card = getCard(entry.cardId)
    if (card.face !== "front" || !card.rebirth.some((r) => r.when.some((w) => w.on === "selfMagicDestroysOpponent"))) return undefined
    for (const inst of battlers(state.players[opponentOf(entry.pid)])) {
        const w = inst.waiting
        if (w?.kind !== "destroy" || w.derived === undefined || w.effectId === undefined) continue
        if ((w.derived.context ?? w.context)?.sourceCardId === entry.cardId) return w.effectId
    }
    return undefined
}

// この効果の派生の解決が終わった（選択待ちなら、その続きの後）ので、待たせていたマジックを片付ける
export function finishMagicsWaitingFor(state: GameState, effectId: string): void {
    for (const entry of [...(state.magicsInUse ?? [])]) {
        if (entry.finishAfterEffectId !== effectId) continue
        delete entry.finishAfterEffectId
        finishMagicUseOrDefer(state, entry.id)
    }
}

// 使用中のマジックを、行き先（既定はトラッシュ）へ置く。場に置かれたもの・手元へ置かれたもの・召喚されたものは置き済み
function finishMagicUse(state: GameState, magicUseId?: string): void {
    const list = state.magicsInUse
    if (!list || list.length === 0) return
    const target = magicUseId !== undefined ? list.find((e) => e.id === magicUseId) : list[list.length - 1]
    const waitingEffectId = target !== undefined ? ownDestroyWaitingEffectId(state, target) : undefined
    if (target !== undefined && waitingEffectId !== undefined) {
        target.finishAfterEffectId = waitingEffectId
        return
    }
    let entry: MagicInUseEntry | undefined
    if (magicUseId !== undefined) {
        const idx = list.findIndex((e) => e.id === magicUseId)
        if (idx === -1) return
        entry = list.splice(idx, 1)[0]
    } else {
        entry = list.pop()
    }
    if (list.length === 0) delete state.magicsInUse
    if (!entry) return
    const player = state.players[entry.pid]
    if (entry.dest === "field" || entry.dest === "tegamoto" || entry.dest === "summoned" || entry.dest === "burstSet" || entry.dest === "excluded") {
        // すでに移動済み
    } else if (entry.dest === "hand") {
        addToHand(state, entry.pid, [entry.cardId], { gate: "checked", beforeNotify: () => log(state, `${getCard(entry.cardId).name}は手札に戻った。`) })
    } else if (entry.dest === "deckBottom") {
        player.deck.push(entry.cardId)
        log(state, `${getCard(entry.cardId).name}はデッキの下に戻った。`)
    } else {
        putToTrash(state, entry.pid, entry.cardId, entry.fromTrash === true ? { noNotifyReason: "returnFromTrash" } : undefined)
    }
    if (entry.isChange === true && !state.winner) {
        const rebirths: CollectedTrigger[] = []
        collectOwnChangeResolvedRebirths(state, entry.pid, entry.cardId, entry.presentAtChangeIds ?? [], rebirths, `change:${entry.id}`)
        resolveWithRebirths(state, "anyChangeResolved", rebirths, (collect) => {
            for (const pid of [state.turnPlayer, opponentOf(state.turnPlayer)]) {
                fireFieldEventTriggers(state, pid, "anyChangeResolved", undefined, undefined, undefined, undefined, { changeUserPid: entry.pid, changeCardId: entry.cardId }, undefined, undefined, undefined, undefined, collect)
            }
        })
    }
}

// このマジックが使用中で、まだ行き先が決まっていないか
export function inUseOf(state: GameState, pid: PlayerId, cardId: string): boolean {
    return (state.magicsInUse ?? []).some((e) => e.pid === pid && e.cardId === cardId && e.dest === undefined)
}

// 使用中のこのマジックの行き先を変える（「このマジックカードは手札/デッキの下に戻る」・場に残るマジック）。使用中でなければ false
export function redirectMagicInUse(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    dest: "hand" | "field" | "deckBottom",
    fieldInstanceId?: string,
): boolean {
    const entry = [...(state.magicsInUse ?? [])].reverse().find((e) => e.pid === pid && e.cardId === cardId && e.dest === undefined)
    if (!entry) return false
    entry.dest = dest
    if (fieldInstanceId !== undefined) entry.fieldInstanceId = fieldInstanceId
    return true
}

// F16（BS32-039-1・X05-2）：一意IDで指定された使用中マジックを取得する。
// すでに手札や手元など別領域へ移っている場合は null（追わない）。
// allowFieldPlaced=true のとき、場に置かれたマジックも fieldInstanceId で厳密に照合して返す（Q5430）
export function findMagicInUseById(
    state: GameState,
    pid: PlayerId,
    magicUseId: string,
    opts?: { allowFieldPlaced?: boolean },
): { entry: MagicInUseEntry; fromField: boolean } | null {
    const entry = (state.magicsInUse ?? []).find((e) => e.id === magicUseId && e.pid === pid)
    if (!entry) return null
    if (entry.dest === undefined) return { entry, fromField: false }
    if (entry.dest === "field" && opts?.allowFieldPlaced === true) {
        const fid = entry.fieldInstanceId
        if (fid === undefined) return null
        const onField = state.players[pid].field.magics.some((m) => m.instanceId === fid)
        if (!onField) return null
        return { entry, fromField: true }
    }
    return null
}

export const finishMagicUseHandler: ActionHandler<"finishMagicUse"> = (ctx, action) => {
    finishMagicUseOrDefer(ctx.state, action.magicUseId)
}
