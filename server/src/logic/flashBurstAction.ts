// セット中のバーストをフラッシュで発動する入口（kind:"burst" の flashActivate。G51-4・BS51-027）。
// 相手のアタックステップのフラッシュで、発動コスト（創界神ディオニュソスのコア3個をボイドへ）を支払い、
// バースト条件を無視して発動する（Q8063）。成立判定は shared/rules/flashBurst.ts に一本化し、
// 画面ボタン・AI 合法手と同じ判定を読む。ここはサーバー側の完全な「バーストを発動できない」判定を渡す。
import { flashSetBurstDenial } from "../../../shared/rules/flashBurst"
import type { GameState, PlayerId } from "../type"
import { resolveAction } from "./EffectModules"
import { passFlashPriority } from "./GameEngine"
import { getCard, log, pushResumeFrames } from "./GameState"
import { activateBurstCard, burstActivationBlockedFor } from "./keywords/burst"

export function validateActivateSetBurst(state: GameState, pid: PlayerId): string | null {
    return flashSetBurstDenial(state, pid, (cardId) => burstActivationBlockedFor(state, pid, cardId))
}

export function doActivateSetBurst(state: GameState, pid: PlayerId): string | null {
    const error = validateActivateSetBurst(state, pid)
    if (error) return error
    const player = state.players[pid]
    const cardId = player.burst!
    const card = getCard(cardId)
    const entry = card.effects.find((e) => e.kind === "burst" && e.flashActivate !== undefined)
    if (!entry || entry.kind !== "burst" || !entry.flashActivate) return "セット中のバーストはフラッシュで発動できない。"
    // 宣言でオープンする（Q8063）。宣言前は相手に中身も使える旨も見せない（判定側で伏せてある）
    player.burstRevealedCardId = cardId
    log(state, `${player.name}はセット中の${card.name}をオープンし、フラッシュでバーストの発動を宣言した。`)
    // 発動コストを支払う。創界神コアの振り分け等で選択待ちになったら、支払い後に発動する続きを積む
    resolveAction(state, pid, null, entry.flashActivate.cost, undefined, card.colors, card.type, undefined, undefined, cardId)
    if (state.pendingChoice && !state.winner) {
        pushResumeFrames(state, [{ kind: "activateSetBurst", pid, cardId }])
    } else if (!state.winner) {
        finishActivateSetBurst(state, pid, cardId)
    }
    // フラッシュで行動したので優先権は相手へ（フラッシュマジック等と同じ。選択待ちの間も移す）
    passFlashPriority(state, pid)
    return null
}

// 発動コストの支払いが終わったあとの発動（条件無視）。宣言済みなので、ここで止まるのは
// 「バーストを発動できない」が支払い中に新たに働いた場合だけ。その場合も支払ったコストは戻らない
export function finishActivateSetBurst(state: GameState, pid: PlayerId, cardId: string): void {
    if (state.winner) return
    if (state.players[pid].burst !== cardId) return
    activateBurstCard(state, pid, cardId, "set", true)
}
