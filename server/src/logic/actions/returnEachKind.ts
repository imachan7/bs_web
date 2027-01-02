// F28（BS40-043-2）：相手のスピリット、アルティメット、ネクサス1つずつを好きな順番でデッキの上に戻す。
// 種別ごとに1つずつ対象を選び（候補0ならその種別はスキップ、2つ以上なら対話時は順番に選択）、
// 対象が出そろった時点で settleTargets（付け替え割り込み）を1回通してから、
// 残った対象が2枚以上あれば orderPick でデッキの上に戻す順番を決めて一斉に待機→戻す
import { boardResistanceAgainst, burstZoneChoiceId, hasNexusEffectImmunity, pierces, type Pierce } from "../../../../shared/rules"
import type { EffectAction } from "../../type"
import { bounceDenial } from "../bounceGate"
import { settleTargets } from "../designation"
import { findSpiritAny, flushBounces, markBounce, pickEnemyCandidates, requestChoice } from "../EffectModules"
import { findNexus, getCard, log, suspend } from "../GameState"
import { burstCardIgnoresEffects } from "../keywords/burst"
import { recordMoved } from "../record"
import { markNexusBounce } from "../returnMoveOrder"
import { setBurstLeaveBlocked } from "../../../../shared/rules/burstStop"
import { targetableNexuses } from "../targeting"
import { attemptOf } from "./filter"
import type { ActionCtx } from "./types"

export type EachKindSlot = "spirit" | "ultimate" | "nexus" | "spiritOrUltimate" | "nexusOrBurst"

export type EachKindReturnAction = Extract<EffectAction, { type: "return"; to: "deckTop" | "deckBottom" }> & {
    eachKinds: EachKindSlot[]
}

const KIND_LABEL: Record<EachKindSlot, string> = {
    spirit: "スピリット",
    ultimate: "アルティメット",
    nexus: "ネクサス",
    spiritOrUltimate: "スピリット/アルティメット",
    nexusOrBurst: "ネクサス/バースト",
}

function nexusCandidates(ctx: ActionCtx, to: "deckTop" | "deckBottom", pierce?: Pierce): string[] {
    const { state, owner, opp, srcType } = ctx
    if (!pierces(pierce, null) && hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst)) {
        return []
    }
    return targetableNexuses(state, opp)
        .filter(
            (n) =>
                boardResistanceAgainst(state, opp, n, {
                    op: "bounce",
                    scope: "area",
                    actorPid: owner,
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                    ...(state.currentEffectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}),
                    ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
                    ...(pierce !== undefined ? { pierce } : {}),
                }) === null && bounceDenial(state, opp, n, to, false, pierce) === null,
        )
        .map((n) => n.instanceId)
}

function candidatesForKind(ctx: ActionCtx, kind: EachKindSlot, to: "deckTop" | "deckBottom", pierce?: Pierce): string[] {
    const { state, owner, opp, srcColors, srcType } = ctx
    if (kind === "spirit" || kind === "ultimate") {
        return pickEnemyCandidates(state, opp, owner, Infinity, () => true, srcColors, srcType, "bounce", { kinds: [kind] }, pierce).map((c) => c.instanceId)
    }
    if (kind === "spiritOrUltimate") {
        return pickEnemyCandidates(state, opp, owner, Infinity, () => true, srcColors, srcType, "bounce", { kinds: ["spirit", "ultimate"] }, pierce).map((c) => c.instanceId)
    }
    if (kind === "nexus") {
        return nexusCandidates(ctx, to, pierce)
    }
    const ids = nexusCandidates(ctx, to, pierce)
    const burstCardId = state.players[opp].burst
    if (burstCardId !== null && !setBurstLeaveBlocked(state, opp, "deck") && (pierces(pierce, null) || !burstCardIgnoresEffects(state, opp, burstCardId, owner))) {
        ids.push(burstZoneChoiceId(opp))
    }
    return ids
}

export function returnEachKindToDeck(ctx: ActionCtx, action: EachKindReturnAction): void {
    const { state, owner, opp, self, sourceName } = ctx
    const posLabel = action.to === "deckTop" ? "上" : "下"
    const burstId = burstZoneChoiceId(opp)
    const picked = [...(action.eachPicked ?? [])]
    let step = action.eachStep ?? 0
    // action.eachStep がある（自分が出した選択からの再入）ときだけ targetInstanceId を答えとして読む
    if (action.eachStep !== undefined && step < action.eachKinds.length && ctx.targetInstanceId !== undefined) {
        if (!picked.includes(ctx.targetInstanceId)) picked.push(ctx.targetInstanceId)
        step += 1
    }
    while (step < action.eachKinds.length) {
        const kind = action.eachKinds[step]!
        const candidates = candidatesForKind(ctx, kind, action.to, action.pierce)
        if (candidates.length === 0) {
            step += 1
            continue
        }
        if (candidates.length === 1 || !state.interactiveTargets) {
            const id = candidates[0]!
            if (!picked.includes(id)) picked.push(id)
            step += 1
            continue
        }
        requestChoice(
            state,
            owner,
            `${sourceName}：デッキの${posLabel}に戻す相手の${KIND_LABEL[kind]}を1つ選んでください`,
            candidates,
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
    // 同時に指定されたフィールド対象が出そろった時点で付け替え割り込みを1回通す（TARGET_REDIRECT.md §1・Q961・Q962。バーストは付け替え対象外）
    const hasBurst = baseIds.includes(burstId)
    const fieldBaseIds = baseIds.filter((id) => id !== burstId)
    let settledField = fieldBaseIds
    if (fieldBaseIds.length > 0) {
        const allFieldCandidates = [
            ...new Set([
                ...fieldBaseIds,
                ...action.eachKinds.flatMap((k) => candidatesForKind(ctx, k, action.to, action.pierce).filter((id) => id !== burstId)),
            ]),
        ]
        const s = settleTargets(
            ctx,
            { ...action, eachPicked: baseIds, eachStep: action.eachKinds.length },
            fieldBaseIds,
            allFieldCandidates,
            attemptOf(ctx, "bounce", "targeted", action.pierce !== undefined ? { pierce: action.pierce } : undefined),
        )
        if (s === null) return
        settledField = s
    }
    const settled = hasBurst ? [...settledField, burstId] : settledField
    if (settled.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：デッキの${posLabel}に戻せる対象がいなかった。`)
        return
    }
    // バーストをデッキの下に戻すときは、順番を決める前に内容を確認する（CB07-X04 Q13530）
    if (settled.includes(burstId)) {
        const burstCardId = state.players[opp].burst
        if (burstCardId !== null && state.players[opp].burstRevealedCardId !== burstCardId) {
            state.players[opp].burstRevealedCardId = burstCardId
            log(state, `${state.players[opp].name}のバースト「${getCard(burstCardId).name}」が公開された。`)
        }
    }
    const ordered = action.orderedIds ?? []
    const remaining = settled.filter((id) => !ordered.includes(id))
    if (ctx.chosenOrder === undefined && state.interactiveTargets && remaining.length >= 2) {
        const cardIdOf = (id: string): string =>
            id === burstId
                ? (state.players[opp].burst ?? "")
                : (findSpiritAny(state, id)?.inst.cardId ?? findNexus(state.players[opp], id)?.cardId ?? "")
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
        if (id === burstId) {
            const burstCardId = state.players[opp].burst
            if (burstCardId !== null && action.to === "deckBottom") {
                state.players[opp].burstWaiting = {
                    kind: "return",
                    to: "deckBottom",
                    rank,
                    ...(sourceName !== undefined ? { sourceName } : {}),
                }
                movedCardIds.push(burstCardId)
                returned += 1
            }
            continue
        }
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

