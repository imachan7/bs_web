// simultaneous の draw＋destroyGrandwalker メンバー（F5253-24・BS52-X09-3）。
// 「1枚ドローする。さらに、相手の創界神ネクサス1つを破壊する」は同時で、破壊する創界神は
// 引いたカードを見る前に指定する（Q29696）。そのため対象の指定だけを先に済ませ、
// 指定が終わってからドローと破壊をこの順で解決する（派生効果は通常どおり後で解決する）
import type { EffectAction } from "../../type"
import { getCard, log, resolveInOrder } from "../GameState"
import { grandwalkerDestroyCandidates } from "../grandwalker/cores"
import { requestChoice } from "../targeting"
import type { ActionCtx } from "./types"

type SimultaneousAction = Extract<EffectAction, { type: "simultaneous" }>
type DrawAction = Extract<EffectAction, { type: "draw" }>
type DestroyGrandwalkerAction = Extract<EffectAction, { type: "destroyGrandwalker"; count: number }>

// この形として書けるのは draw{count:数} 1つと destroyGrandwalker{count:数} 1つの組だけ
// （findBadSimultaneous・effectAction.ts の注記と同じ形にすること）
export function drawGrandwalkerMembers(
    action: SimultaneousAction,
): { draw: DrawAction; destroy: DestroyGrandwalkerAction } | null {
    if (action.actions.length !== 2) return null
    const draw = action.actions.find((a): a is DrawAction => a.type === "draw")
    const destroy = action.actions.find(
        (a): a is DestroyGrandwalkerAction => a.type === "destroyGrandwalker" && a.count !== undefined,
    )
    if (draw === undefined || destroy === undefined) return null
    if (typeof draw.count !== "number" || draw.countCounter !== undefined || draw.side !== undefined) return null
    return { draw, destroy }
}

export function simultaneousDrawGrandwalkerHandler(ctx: ActionCtx, action: SimultaneousAction): void {
    const { state, owner, self, sourceName } = ctx
    const members = drawGrandwalkerMembers(action)
    if (members === null) {
        log(state, `${sourceName}：同時に解決できない効果が含まれているため発揮しなかった。`)
        return
    }
    const { draw, destroy } = members
    const sourceCardId = ctx.sourceCardId ?? state.currentEffectSource?.cardId ?? self?.cardId
    const candidates = grandwalkerDestroyCandidates(state, owner, destroy, {
        type: ctx.srcType ?? state.currentEffectSource?.type ?? (self !== null ? getCard(self.cardId).type : undefined),
        colors:
            state.currentEffectSource?.colors ??
            (sourceCardId !== undefined ? getCard(sourceCardId).colors : self !== null ? getCard(self.cardId).colors : undefined),
        cardId: sourceCardId,
        instanceId: self?.instanceId ?? state.currentEffectSource?.instanceId,
    })
    const pickedIds = [...(action.chosenIds ?? [])]
    if (
        ctx.targetInstanceId !== undefined &&
        !pickedIds.includes(ctx.targetInstanceId) &&
        candidates.some((c) => c.m.instanceId === ctx.targetInstanceId)
    ) {
        pickedIds.push(ctx.targetInstanceId)
    }
    if (pickedIds.length < destroy.count && candidates.length > destroy.count) {
        const remaining = candidates.filter((c) => !pickedIds.includes(c.m.instanceId))
        if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：破壊する創界神ネクサスを選んでください`,
                remaining.map((c) => c.m.instanceId),
                false,
                { ...action, choosing: true, chosenIds: pickedIds },
                self,
                "target",
                undefined,
                undefined,
                undefined,
                self === null && ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : undefined,
            )
            return
        }
        for (const c of remaining.slice(0, destroy.count - pickedIds.length)) pickedIds.push(c.m.instanceId)
    }
    // 指定が済んでからドローと破壊を解決する。途中で選択待ちになっても後ろが残るよう
    // sequence と同じ resolveInOrder で積む
    const actions: EffectAction[] = [draw, { ...destroy, pickedIds }]
    resolveInOrder(state, actions, {
        resolve: (a) => ctx.resolve(a),
        frame: (a) => ({
            kind: "action" as const,
            selfInstanceId: self ? self.instanceId : null,
            action: a,
            actorPid: owner,
            ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
            ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
            ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
        }),
    })
}
