// F28（BS40-043-2）：相手のスピリット、アルティメット、ネクサス1つずつを好きな順番でデッキの上に戻す。
// 種別ごとに1つずつ対象を選び（候補0ならその種別はスキップ、2つ以上なら対話時は順番に選択）、
// 対象が出そろった時点で settleTargets（付け替え割り込み）を1回通してから、
// 残った対象が2枚以上あれば orderPick でデッキの上に戻す順番を決めて一斉に待機→戻す
import { boardResistanceAgainst, hasNexusEffectImmunity } from "../../../../shared/rules"
import type { CardInstance, EffectAction } from "../../type"
import { bounceDenial } from "../bounceGate"
import { settleTargets } from "../designation"
import { findSpiritAny, flushBounces, markBounce, pickEnemyCandidates, requestChoice } from "../EffectModules"
import { findNexus, log, suspend } from "../GameState"
import { recordMoved } from "../record"
import { markNexusBounce } from "../returnMoveOrder"
import { targetableNexuses } from "../targeting"
import { attemptOf } from "./filter"
import type { ActionCtx } from "./types"

export type EachKindReturnAction = Extract<EffectAction, { type: "return"; to: "deckTop" | "deckBottom" }> & {
    eachKinds: ("spirit" | "ultimate" | "nexus")[]
}

const KIND_LABEL: Record<"spirit" | "ultimate" | "nexus", string> = {
    spirit: "スピリット",
    ultimate: "アルティメット",
    nexus: "ネクサス",
}

function candidatesForKind(ctx: ActionCtx, kind: "spirit" | "ultimate" | "nexus", to: "deckTop" | "deckBottom"): CardInstance[] {
    const { state, owner, opp, srcColors, srcType } = ctx
    if (kind === "spirit" || kind === "ultimate") {
        return pickEnemyCandidates(state, opp, Infinity, () => true, srcColors, srcType, "bounce", { kinds: [kind] })
    }
    if (hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst)) {
        return []
    }
    return targetableNexuses(state, opp).filter(
        (n) =>
            boardResistanceAgainst(state, opp, n, {
                op: "bounce",
                scope: "area",
                actorPid: owner,
                ...(srcType !== undefined ? { sourceType: srcType } : {}),
                ...(state.currentEffectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}),
                ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
            }) === null && bounceDenial(state, opp, n, to) === null,
    )
}

export function returnEachKindToDeck(ctx: ActionCtx, action: EachKindReturnAction): void {
    const { state, owner, opp, self, sourceName } = ctx
    const posLabel = action.to === "deckTop" ? "上" : "下"
    const picked = [...(action.eachPicked ?? [])]
    let step = action.eachStep ?? 0
    // action.eachStep がある（自分が出した選択からの再入）ときだけ targetInstanceId を答えとして読む
    if (action.eachStep !== undefined && step < action.eachKinds.length && ctx.targetInstanceId !== undefined) {
        if (!picked.includes(ctx.targetInstanceId)) picked.push(ctx.targetInstanceId)
        step += 1
    }
    while (step < action.eachKinds.length) {
        const kind = action.eachKinds[step]!
        const candidates = candidatesForKind(ctx, kind, action.to)
        if (candidates.length === 0) {
            step += 1
            continue
        }
        if (candidates.length === 1 || !state.interactiveTargets) {
            const id = candidates[0]!.instanceId
            if (!picked.includes(id)) picked.push(id)
            step += 1
            continue
        }
        requestChoice(
            state,
            owner,
            `${sourceName}：デッキの${posLabel}に戻す相手の${KIND_LABEL[kind]}を1つ選んでください`,
            candidates.map((c) => c.instanceId),
            false,
            { ...action, eachPicked: picked, eachStep: step },
            self,
        )
        return
    }
    const baseIds = action.picked?.ids ?? picked
    if (baseIds.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：デッキの${posLabel}に戻せる対象がいなかった。`)
        return
    }
    // 同時に指定された対象が出そろった時点で付け替え割り込みを1回通す（TARGET_REDIRECT.md §1・Q962）
    const allCandidates = [...new Set([...baseIds, ...action.eachKinds.flatMap((k) => candidatesForKind(ctx, k, action.to).map((c) => c.instanceId))])]
    const settled = settleTargets(
        ctx,
        { ...action, eachPicked: baseIds, eachStep: action.eachKinds.length },
        baseIds,
        allCandidates,
        attemptOf(ctx, "bounce", "targeted"),
    )
    if (settled === null) return
    if (settled.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：デッキの${posLabel}に戻せる対象がいなかった。`)
        return
    }
    const ordered = action.orderedIds ?? []
    const remaining = settled.filter((id) => !ordered.includes(id))
    if (ctx.chosenOrder === undefined && state.interactiveTargets && remaining.length >= 2) {
        const cardIdOf = (id: string): string =>
            findSpiritAny(state, id)?.inst.cardId ?? findNexus(state.players[opp], id)?.cardId ?? ""
        suspend(state, {
            pid: owner,
            kind: "target",
            prompt: `${sourceName}：デッキの${posLabel}に戻す順番を選んでください（${remaining.length}枚。先に選んだカードが${posLabel}）`,
            candidates: remaining,
            orderPick: { keys: [...remaining], cardIds: remaining.map(cardIdOf) },
            optional: false,
            // 付け替え済みとして picked（settled 無し）を載せ、orderPick 再入時に settleTargets を再発火させない
            action: {
                ...action,
                eachPicked: settled,
                eachStep: action.eachKinds.length,
                picked: { ids: settled, passed: [], failed: [] },
                orderedIds: ordered,
            },
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    const finalOrder =
        ctx.chosenOrder !== undefined
            ? [...ordered, ...ctx.chosenOrder.filter((id) => remaining.includes(id))]
            : [...ordered, ...remaining]
    const movedCardIds: string[] = []
    let returned = 0
    for (let i = 0; i < finalOrder.length; i++) {
        const id = finalOrder[i]!
        // deckTop は rank の昇順で unshift するため先頭（i=0）が一番上になるよう逆順、deckBottom は push するため昇順
        const rank = action.to === "deckTop" ? finalOrder.length - 1 - i : i
        const found = findSpiritAny(state, id)
        if (found) {
            if (markBounce(state, found.pid, found.inst, action.to, sourceName)) {
                if (found.inst.waiting?.kind === "return") found.inst.waiting.rank = rank
                movedCardIds.push(found.inst.cardId)
                returned += 1
            }
            continue
        }
        const nexus = findNexus(state.players[opp], id)
        if (nexus && markNexusBounce(state, opp, nexus, action.to)) {
            if (nexus.waiting?.kind === "return") nexus.waiting.rank = rank
            movedCardIds.push(nexus.cardId)
            returned += 1
        }
    }
    recordMoved(state, movedCardIds)
    if (returned > 0) flushBounces(state)
    else log(state, `${sourceName}：デッキの${posLabel}に戻せる対象がいなかった。`)
}

export const returnEachKindToDeckTop = returnEachKindToDeck
