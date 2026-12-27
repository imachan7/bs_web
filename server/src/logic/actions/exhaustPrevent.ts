// 内部専用 exhaustPayDecide：kind:"exhaustPreventByPay" の確認への答えを受けて、払って防ぐか疲労させる
import type { ActionHandler, ActionRegistry } from "./types"
import { EXHAUST_PAY_LABEL, findExhaustPrevention, payExhaustPreventCost, preventExhaustByPay } from "../state/exhaustPrevent"
import { exhaustSpirit } from "../state/exhaust"
import type { ExhaustCause } from "../exhaustGate"
import { findSpiritAny } from "../EffectModules"

const exhaustPayDecideHandler: ActionHandler<"exhaustPayDecide"> = (ctx, action) => {
    const { state } = ctx
    const found = findSpiritAny(state, action.targetInstanceId)
    if (!found) return
    const cause = {
        causePid: action.causePid,
        causeType: action.causeType,
        bofuSourcePid: action.bofuSourcePid,
        bofuSourceInstanceId: action.bofuSourceInstanceId,
        sourceColors: action.sourceColors,
        effectSourceInstanceId: action.effectSourceInstanceId,
        sourceCardId: action.sourceCardId,
        extraSourceTypes: action.extraSourceTypes,
        scope: action.scope ?? "targeted",
    }
    // 確認の前に入口の耐性判定は通っている。発生源は action で運んだものを使う（#1641）
    const exhaustCause: ExhaustCause = {
        kind: "effect",
        source: {
            actorPid: cause.causePid,
            sourceType: cause.causeType,
            sourceColors: cause.sourceColors,
            sourceInstanceId: cause.effectSourceInstanceId,
            sourceCardId: cause.sourceCardId,
            extraSourceTypes: cause.extraSourceTypes,
            scope: cause.scope,
            pierce: null,
        },
        ...(cause.bofuSourcePid !== undefined ? { bofu: { pid: cause.bofuSourcePid, instanceId: cause.bofuSourceInstanceId } } : {}),
        skipPrevention: true,
    }
    if (action.ask) {
        // 再開スタックから確認を出す番。聞いている間に条件が崩れていれば（払えない等）そのまま疲労させる
        if (!preventExhaustByPay(state, found.pid, found.inst, cause, false)) exhaustSpirit(state, found.pid, found.inst, exhaustCause)
        return
    }
    if (action.resume !== undefined) {
        let prevented = false
        if (ctx.chosenOption === EXHAUST_PAY_LABEL) {
            const p = findExhaustPrevention(state, found.pid, found.inst, cause)
            if (p !== null) {
                payExhaustPreventCost(state, found.pid, p.source, p.effect, found.inst)
                prevented = true
            }
        }
        const next =
            action.resume.type === "summonPreludeResumeInternal" && action.resume.step.kind === "exhaustPrevent"
                ? { ...action.resume, step: { ...action.resume.step, prevented } }
                : action.resume
        ctx.resolve(next)
        return
    }
    if (ctx.chosenOption === EXHAUST_PAY_LABEL) {
        const p = findExhaustPrevention(state, found.pid, found.inst, cause)
        if (p !== null) {
            payExhaustPreventCost(state, found.pid, p.source, p.effect, found.inst)
            return
        }
    }
    exhaustSpirit(state, found.pid, found.inst, exhaustCause)
}

export default { exhaustPayDecide: exhaustPayDecideHandler } satisfies Partial<ActionRegistry>
