// chooseActionMode のモード判定（control.ts のハンドラが読む）
import { matchesTarget } from "../../../../shared/rules"
import type { EffectAction } from "../../type"
import { grandwalkerDestroyCandidates } from "../grandwalker/cores"
import { returnToHandCandidateCountForPay } from "./bounce"
import { normalizeFilter, SELF_REQUIRED } from "./filter"
import type { ActionCtx } from "./types"

// モードの先頭が相手への destroy のとき、破壊できる対象が1つでもあるか。destroy 以外は判定せず true（＝従来どおり先頭）
export function modeHasDestroyTarget(ctx: ActionCtx, first: EffectAction | undefined): boolean {
    if (!first) return true
    if (first.type === "destroy") {
        const filter = normalizeFilter(ctx, first)
        if (filter === SELF_REQUIRED) return false
        const field = ctx.state.players[ctx.opp].field
        return (first.nexus === "only" ? field.nexuses : field.spirits).some((i) => matchesTarget(ctx.state, ctx.opp, i, filter, ctx.self?.instanceId))
    }
    if (first.type === "destroyGrandwalker" && first.count !== undefined) {
        return grandwalkerDestroyCandidates(ctx.state, ctx.owner, first, {
            type: ctx.srcType,
            colors: ctx.srcColors,
            cardId: ctx.sourceCardId,
            instanceId: ctx.self?.instanceId,
        }).length > 0
    }
    // 先頭が return（相手へのバウンス）・discard（バースト破棄）のモードも同じ寄せ方（SD11-016）。
    // return の budget は見ない（予算に収まるかではなく、戻せる候補がいるかだけ）
    if (first.type === "return" && first.to === "hand" && first.side !== "own" && first.target === undefined && first.nexus === undefined && first.all !== true) {
        return returnToHandCandidateCountForPay(ctx.state, ctx.owner, ctx.self?.instanceId, first, ctx.srcColors, ctx.srcType) > 0
    }
    if (first.type === "discard" && first.from === "burst" && first.side !== "own") {
        return ctx.state.players[ctx.opp].burstSet
    }
    return true
}

// モードの中にイベント対象を名指しするアクション（eventTargetOnly）があるか。
// 単一モードの chooseActionMode（BS52-X02「ブロックした相手のスピリットを破壊する」の無色枝）は
// 選択ではないので、誘発が渡したイベント対象を中へ引き継がないと対象が消える。
// 2択以上の使い方と、eventTargetOnly を持たない単一モード（CB12-X01 の破壊3体など）は
// 従来どおり対象を渡さない（渡すと destroy が単体対象の枝に入ってしまう）
export function modeNeedsEventTarget(actions: EffectAction[]): boolean {
    for (const a of actions) {
        if ((a.type === "destroy" || a.type === "refresh") && a.eventTargetOnly === true) return true
        if (a.type === "sequence" && modeNeedsEventTarget(a.actions)) return true
        if (a.type === "pay" && (modeNeedsEventTarget([a.cost]) || modeNeedsEventTarget([a.then]))) return true
        if (a.type === "if" && (modeNeedsEventTarget([a.then]) || (a.else !== undefined && modeNeedsEventTarget([a.else])))) return true
        if (a.type === "chooseActionMode" && a.modes.some((m) => modeNeedsEventTarget(m.actions))) return true
    }
    return false
}
