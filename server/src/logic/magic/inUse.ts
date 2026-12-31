// 使用中のマジック：効果と派生効果を解決し終えるまで、使ったマジックは手札にもトラッシュにも無い
// （Wiki「マジック」の使用手順④〜⑥。2026-11-05 ユーザー確認。RULES_BATSPI_WIKI のマジックの行）
import type { GameState, PlayerId } from "../../type"
import type { ActionHandler } from "../actions/types"
import { getCard, log, opponentOf, pushResumeFrames } from "../GameState"
import { fireFieldEventTriggers, notifyHandGained } from "../fieldEventTriggers"
import { claimCostForMagic, settleMagicCost } from "../derivedSettle"
import { notifyTrashGained } from "../rebirth"
import { randomId } from "../../../../shared/randomId"

export type MagicInUseEntry = NonNullable<GameState["magicsInUse"]>[number]

export function beginMagicUse(state: GameState, pid: PlayerId, cardId: string, opts?: { isChange?: true; fromTrash?: true }): string {
    const id = randomId()
    ;(state.magicsInUse ??= []).push({
        id,
        pid,
        cardId,
        ...(opts?.isChange === true ? { isChange: true as const } : {}),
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

// 使用中のマジックを、行き先（既定はトラッシュ）へ置く。場に置かれたもの・手元へ置かれたもの・召喚されたものは置き済み
function finishMagicUse(state: GameState, magicUseId?: string): void {
    const list = state.magicsInUse
    if (!list || list.length === 0) return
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
        player.hand.push(entry.cardId)
        log(state, `${getCard(entry.cardId).name}は手札に戻った。`)
        notifyHandGained(state, entry.pid, 1)
    } else if (entry.dest === "deckBottom") {
        player.deck.push(entry.cardId)
        log(state, `${getCard(entry.cardId).name}はデッキの下に戻った。`)
    } else {
        player.trashCards.push(entry.cardId)
        if (entry.fromTrash !== true) notifyTrashGained(state, entry.pid, [entry.cardId])
    }
    if (entry.isChange === true && !state.winner) {
        for (const pid of [state.turnPlayer, opponentOf(state.turnPlayer)]) {
            fireFieldEventTriggers(state, pid, "anyChangeResolved", undefined, undefined, undefined, undefined, { changeUserPid: entry.pid })
        }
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
