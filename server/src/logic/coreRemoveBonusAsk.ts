// F54B-4 拡張（BS55-024・Q8633）：任意の coreRemoveBonus（scope:"ownAll"）の適用確認と同名ターン1回消費。
// 対話時は使うか聞き、使わなければターン1回を消費しない。非対話時は自動適用する。
import { noteCoverage } from "../../../shared/coverage"
import { coresToOpponentReserveGoToTrash } from "../../../shared/rules/coreRedirect"
import { optionalCoreRemoveBonuses } from "../../../shared/rules/kyoka"
import type { EffectAction } from "../type"
import type { ActionCtx } from "./actions/types"
import { getCard, log } from "./GameState"
import { markOnceNameUsed } from "./oncePerTurn"
import { requestChoice } from "./targeting"

type RemoveCoresAction = Extract<EffectAction, { type: "removeCores" }>

function isEligibleForOptionalCoreRemoveBonus(ctx: ActionCtx, action: RemoveCoresAction): "reserve" | "trash" | null {
    if (action.kyokaSettled === true) return null
    if (typeof action.count !== "number") return null
    if (action.target === "all") return null
    if (action.side === "own") return null
    const from = action.from
    const takesSpirits = from.includes("spirit") || from.includes("field")
    if (!takesSpirits || from.includes("life")) return null
    if (action.downTo !== undefined || (action.leaveAtLeast !== undefined && (action.count as unknown) === "all")) return null
    const baseTo = action.to ?? "reserve"
    const redirectSource = {
        pid: ctx.owner,
        ...(ctx.self !== null ? { inst: ctx.self } : {}),
        ...(ctx.sourceCardId !== undefined ? { cardId: ctx.sourceCardId } : {}),
    }
    const effectiveTo =
        baseTo === "reserve" && coresToOpponentReserveGoToTrash(ctx.state, ctx.opp, ctx.srcType, redirectSource)
            ? "trash"
            : baseTo
    return effectiveTo === "reserve" || effectiveTo === "trash" ? effectiveTo : null
}

export function resolveOptionalCoreRemoveBonus(
    ctx: ActionCtx,
    action0: RemoveCoresAction,
): { suspended: true } | { suspended: false; action: RemoveCoresAction } {
    const { state, owner } = ctx
    let action = action0
    if (action.coreRemoveBonusAsking !== undefined && ctx.chosenOption !== undefined) {
        const asking = action.coreRemoveBonusAsking
        const { coreRemoveBonusAsking: _done, ...rest } = action
        const asked = [...(action.coreRemoveBonusAsked ?? []), asking.key]
        if (ctx.chosenOption.includes("使う")) {
            markOnceNameUsed(state, owner, asking.cardId, asking.effectId)
            const eff = getCard(asking.cardId).effects.find((e) => e.id === asking.effectId)
            if (eff && eff.kind === "coreRemoveBonus") noteCoverage(eff, "coreRemoveBonus")
            log(state, `${getCard(asking.cardId).name}の効果で、置くコアの数を+${asking.amount}個した。`)
            action = { ...rest, coreRemoveBonusAsked: asked, extraCoreRemoveBonus: (action.extraCoreRemoveBonus ?? 0) + asking.amount }
        } else {
            // Q8633：使わなければターンに1回を消費しない
            action = { ...rest, coreRemoveBonusAsked: asked }
        }
    }
    const effectiveTo = isEligibleForOptionalCoreRemoveBonus(ctx, action)
    if (effectiveTo === null) return { suspended: false, action }
    const asked = action.coreRemoveBonusAsked ?? []
    const bonuses = optionalCoreRemoveBonuses(state, owner, effectiveTo, ctx.self).filter((b) => !asked.includes(b.key))
    if (bonuses.length === 0) return { suspended: false, action }
    if (state.interactiveTargets) {
        const next = bonuses[0]!
        requestChoice(
            state,
            owner,
            `${next.name}の効果で、リザーブ/トラッシュに置くコアの数を+${next.amount}個しますか？`,
            [],
            false,
            { ...action, coreRemoveBonusAsking: { cardId: next.cardId, effectId: next.effectId, key: next.key, amount: next.amount } },
            ctx.self,
            "option",
            [`使う（+${next.amount}個）`, "使わない"],
        )
        return { suspended: true }
    }
    let extra = action.extraCoreRemoveBonus ?? 0
    const nextAsked = [...asked]
    for (const b of bonuses) {
        markOnceNameUsed(state, owner, b.cardId, b.effectId)
        noteCoverage(b.effect, "coreRemoveBonus")
        log(state, `${b.name}の効果で、置くコアの数を+${b.amount}個した。`)
        extra += b.amount
        nextAsked.push(b.key)
    }
    return { suspended: false, action: { ...action, coreRemoveBonusAsked: nextAsked, extraCoreRemoveBonus: extra } }
}
