// F0911-6（CB09-020-2）：simultaneous 内で相手のスピリット/ネクサスどちらか1つを選ぶ破壊メンバー
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import type { CardInstance, EffectAction, PlayerId } from "../../type"
import { log } from "../GameState"
import { effectiveBp, pickEnemyCandidates, requestChoice, resistanceAgainst } from "../EffectModules"
import { targetableNexuses } from "../targeting"
import { attemptOf } from "./filter"
import type { ActionCtx } from "./types"

export function supportedDestroySpiritOrNexus(a: EffectAction): boolean {
    return (
        a.type === "removeOneOfAnyType" &&
        a.mode === "destroy" &&
        a.types !== undefined &&
        a.types.length === 2 &&
        a.types.includes("spirit") &&
        a.types.includes("nexus") &&
        a.imajinOnly !== true &&
        a.maxBpFromSelf !== true &&
        a.sameColorAsEventSubject !== true &&
        a.colors === undefined &&
        (a.count === undefined || a.count === 1) &&
        a.countCounter === undefined &&
        a.all !== true
    )
}

export function pickDestroySpiritOrNexusForSimultaneous(
    ctx: ActionCtx,
    action: Extract<EffectAction, { type: "simultaneous" }>,
    picked: string[],
    nextPick: () => string | undefined,
    targets: { pid: PlayerId; instanceId: string }[],
    nexusTargets: { pid: PlayerId; instanceId: string }[],
    addTarget: (pid: PlayerId, instanceId: string) => void,
    choiceExtra: { sourceCardId: string } | undefined,
): boolean {
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
    const spiritCandidates = pickEnemyCandidates(
        state,
        opp,
        owner,
        Infinity,
        (s) => !isTrashWaiting(s) && !targets.some((x) => x.instanceId === s.instanceId),
        srcColors,
        srcType,
        "other",
    )
    const nexusCandidates = targetableNexuses(
        state,
        opp,
        (n) =>
            !isTrashWaiting(n) &&
            !nexusTargets.some((x) => x.instanceId === n.instanceId) &&
            resistanceAgainst(state, opp, n, { ...attemptOf(ctx, "destroy", "targeted"), probing: true }) === null,
    )
    const candidates: CardInstance[] = [...spiritCandidates, ...nexusCandidates]
    let id = nextPick()
    if (id === undefined) {
        if (candidates.length === 0) {
            log(state, `${sourceName}の破壊効果：対象がいなかった。`)
            return false
        }
        if (state.interactiveTargets && candidates.length >= 2) {
            requestChoice(
                state,
                owner,
                `${sourceName}の破壊効果：破壊する相手のスピリット/ネクサスを選んでください`,
                candidates.map((c) => c.instanceId),
                false,
                { ...action, choosing: true, chosenIds: picked },
                self,
                "target",
                undefined,
                undefined,
                undefined,
                choiceExtra,
            )
            return true
        }
        id =
            spiritCandidates.length > 0
                ? spiritCandidates.reduce((best, s) => (effectiveBp(state, opp, s) > effectiveBp(state, opp, best) ? s : best)).instanceId
                : nexusCandidates[0]!.instanceId
        picked.push(id)
    }
    if (spiritCandidates.some((s) => s.instanceId === id)) {
        addTarget(opp, id)
    } else if (nexusCandidates.some((n) => n.instanceId === id)) {
        nexusTargets.push({ pid: opp, instanceId: id })
    }
    return false
}
