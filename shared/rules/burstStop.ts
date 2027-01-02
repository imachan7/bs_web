// F55C-15（BS55-XX02：お互いのセット中のバーストは破棄されず、手札/デッキに戻らない）と
// F55C-16（BS55-XX03：お互い、「バーストは発動できない/バースト効果を発揮できない」効果は使えない）の判定。
import type { Board } from "../board"
import type { EffectAction, PlayerId, TimedContent } from "../../server/src/type"
import { globalConstraintWindowOpen, hasGlobalConstraint } from "./constraints"

// F55C-15（BS55-XX02・Q8757・Q8758）：pid のセット中のバーストが dest へ離れられない状態か。
// バースト効果を発揮している最中（発動宣言して表向きになっている間）はセット中ではないため対象外（Q8758）
// fromPid：その人の「離れない」効果だけを見る（「相手の効果では防げない」効果が、自分の側の効果では防がれるかを見るとき）
export function setBurstLeaveBlocked(board: Board, pid: PlayerId, dest: "discard" | "hand" | "deck", fromPid?: PlayerId): boolean {
    const p = board.players[pid]
    if (!p.burstSet) return false
    const raw = p as { burst?: string | null; burstRevealedCardId?: string }
    if (typeof raw.burst === "string" && raw.burstRevealedCardId === raw.burst) return false
    return hasGlobalConstraint(
        board,
        "noSetBurstLeave",
        (effect, sourcePid) =>
            effect.constraint.type === "noSetBurstLeave" &&
            (fromPid === undefined || fromPid === sourcePid) &&
            effect.constraint.prevent.includes(dest) &&
            globalConstraintWindowOpen(board, effect, sourcePid),
    )
}

// F55C-16（BS55-XX03・Q8759〜Q8762）：お互い、「バーストは発動できない/バースト効果を発揮できない」効果が使えない状態か。
// プレイヤーを対象とする効果なので、スピリット側の「効果を受けない」耐性では防げない（Q8759）
export function burstStopEffectsBlocked(board: Board): boolean {
    return hasGlobalConstraint(
        board,
        "noBurstStopEffects",
        (effect, sourcePid) =>
            effect.constraint.type === "noBurstStopEffects" &&
            globalConstraintWindowOpen(board, effect, sourcePid),
    )
}

// F55C-16（Q8762）：timedEffect の中身のうち「バーストは発動できない／バースト効果を発揮できない」にあたるものか
export function isBurstStopTimedContent(c: TimedContent): boolean {
    if (c.type === "battleLock" && c.lock === "burst") return true
    if (
        c.type === "playerRule" &&
        (c.rule.type === "noBurstActivation" ||
            c.rule.type === "noBurstEffectForPid" ||
            c.rule.type === "noBurstEffectUnlessOwnFieldSymbolColor")
    ) {
        return true
    }
    return false
}

// F55C-16（Q8760）：「〜することで」の後続がバーストを止める効果だけかどうか（支払うこと自体ができない判定）
export function actionIsOnlyBurstStop(action: EffectAction): boolean {
    if (action.type === "timedEffect") {
        return action.content.length > 0 && action.content.every(isBurstStopTimedContent)
    }
    if (action.type === "sequence") {
        return action.actions.length > 0 && action.actions.every(actionIsOnlyBurstStop)
    }
    return false
}
