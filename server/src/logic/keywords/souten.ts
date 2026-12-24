// 【装填】と「重ねた直後・煌臨時の前」に働く煌臨元カード自身の効果（docs/design/KOURIN.md §7.3・SOUTEN_QA.md）。
// 順番：重ねる → 合体条件見直し・維持コア確認 → ここ（【装填】の合体選択等）→ 『煌臨時』・「《煌臨》したとき」（Q1115）。
// BS42-X01 の「煌臨元になったこのカードを召喚できる」（Q6793）も同じ入口に載せる
import { noteCoverage } from "../../../../shared/coverage"
import { battlers } from "../../../../shared/rules/level"
import { braveCombineCandidates } from "../../../../shared/summon"
import type { CardInstance, EffectDef, GameState, PlayerId, StackedOntoInfo } from "../../type"
import type { BraveCombineChoice } from "../../types/effectAction"
import type { ActionRegistry } from "../actions/types"
import { attachBrave } from "../brave"
import { resolveAskedBraveCombineChoice } from "../braveCombineChoice"
import { createInstance, getCard, log, pushResumeFrames, suspend } from "../GameState"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { refreshLevelAsOverrides } from "../state/continuous"
import { summonFreeFromKourinOrigin } from "../summon"
import { summonDenial } from "../summonGate"

type SoutenCombineEffect = Extract<EffectDef, { kind: "soutenCombine" }>
type KourinOriginFreeSummonEffect = Extract<EffectDef, { kind: "kourinOriginFreeSummon" }>

function findSoutenCombine(originCardId: string): SoutenCombineEffect | undefined {
    return getCard(originCardId).effects.find((e): e is SoutenCombineEffect => e.kind === "soutenCombine")
}

function findOriginFreeSummon(originCardId: string, effectId: string): KourinOriginFreeSummonEffect | undefined {
    return getCard(originCardId).effects.find(
        (e): e is KourinOriginFreeSummonEffect => e.kind === "kourinOriginFreeSummon" && e.id === effectId,
    )
}

// 煌臨元カードになったブレイヴを、重ねたスピリットへ合体させる（召喚ではない：Q1114）。
// 煌臨元カードから抜くので、ほかに煌臨元カードが無ければ【煌臨中】ではなくなる（Q1112・Q1117）
function applySoutenCombine(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    originCardId: string,
    effect: SoutenCombineEffect,
): CardInstance | undefined {
    const origins = target.kourinOrigins
    if (!origins) return undefined
    const idx = origins.indexOf(originCardId)
    if (idx < 0) return undefined
    noteCoverage(effect, "soutenCombine")
    origins.splice(idx, 1)
    if (origins.length === 0) delete target.kourinOrigins
    const braveInst = createInstance(originCardId, state.turn, 0)
    attachBrave(state, pid, target, braveInst)
    log(
        state,
        `${state.players[pid].name}は【装填】で煌臨元カードの${getCard(originCardId).name}を${getCard(target.cardId).name}に合体させた。`,
    )
    refreshLevelAsOverrides(state)
    return braveInst
}

// 重ねた直後・『煌臨時』の前に働く煌臨元カード自身の効果の単一入口（KOURIN.md §7.3）。
// 選択待ちで中断したら onDone を呼ばずに戻る（再開時に kourinAfterPostStackInternal が続く）
export function resolvePostStackOriginEffects(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    originCardId: string | undefined,
    fromLife: boolean,
    onDone: (summonedOriginInstanceId?: string) => void,
    stackedOnto?: StackedOntoInfo,
    originFreeSummonEffectId?: string,
): void {
    if (originCardId === undefined || !(target.kourinOrigins ?? []).includes(originCardId)) {
        onDone()
        return
    }
    const souten = findSoutenCombine(originCardId)
    if (souten && braveCombineCandidates(state, pid, originCardId).includes(target.instanceId)) {
        if (state.interactiveTargets) {
            suspend(state, {
                pid,
                kind: "option",
                prompt: `【装填】${getCard(originCardId).name}を${getCard(target.cardId).name}に合体させますか？`,
                candidates: [],
                options: ["合体する", "合体しない"],
                optional: false,
                action: {
                    type: "kourinPostStackOriginInternal",
                    targetInstanceId: target.instanceId,
                    originCardId,
                    fromLife,
                    ...(stackedOnto ? { stackedOnto } : {}),
                },
                selfInstanceId: target.instanceId,
            })
            return
        }
        const braveInst = applySoutenCombine(state, pid, target, originCardId, souten)
        if (braveInst !== undefined) {
            fireFieldEventTriggers(state, pid, "ownSoutenCombined", { pid, inst: target }, undefined, undefined, undefined, { soutenBraveInstanceId: braveInst.instanceId })
        }
        if (state.pendingChoice) {
            pushResumeFrames(state, [
                {
                    kind: "action",
                    actorPid: pid,
                    action: { type: "kourinAfterPostStackInternal", targetInstanceId: target.instanceId, fromLife, ...(stackedOnto ? { stackedOnto } : {}) },
                    selfInstanceId: null,
                },
            ])
            return
        }
        onDone()
        return
    }

    // 煌臨元カードになったこのカードをコストを支払わずに召喚できる（BS42-X01-2。Q6793）
    if (originFreeSummonEffectId !== undefined) {
        const freeEff = findOriginFreeSummon(originCardId, originFreeSummonEffectId)
        if (
            freeEff !== undefined &&
            summonDenial(state, { pid, cardId: originCardId, from: "kourinOrigin", cause: "effect" }) === null
        ) {
            if (state.interactiveTargets) {
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${getCard(originCardId).name}：この煌臨元カードをコストを支払わずに召喚しますか？`,
                    candidates: [],
                    options: ["召喚する", "召喚しない"],
                    optional: false,
                    action: {
                        type: "kourinPostStackOriginInternal",
                        targetInstanceId: target.instanceId,
                        originCardId,
                        fromLife,
                        originFreeSummonEffectId,
                        stage: "ask",
                        ...(stackedOnto ? { stackedOnto } : {}),
                    },
                    selfInstanceId: target.instanceId,
                })
                return
            }
            noteCoverage(freeEff, "kourinOriginFreeSummon")
            let summonedOriginInstanceId: string | undefined
            const result = summonFreeFromKourinOrigin(
                state,
                pid,
                getCard(originCardId).name,
                target.instanceId,
                originCardId,
                {},
                (progress) => ({
                    type: "kourinPostStackOriginInternal",
                    targetInstanceId: target.instanceId,
                    originCardId,
                    fromLife,
                    originFreeSummonEffectId,
                    stage: "summon",
                    ...(stackedOnto ? { stackedOnto } : {}),
                    ...(progress.braveChoice !== undefined ? { braveChoice: progress.braveChoice } : {}),
                }),
                { onSummoned: (inst) => { summonedOriginInstanceId = inst.instanceId } },
            )
            if (result === "pending") return
            if (state.pendingChoice) {
                pushResumeFrames(state, [
                    {
                        kind: "action",
                        actorPid: pid,
                        action: {
                            type: "kourinAfterPostStackInternal",
                            targetInstanceId: target.instanceId,
                            fromLife,
                            ...(stackedOnto ? { stackedOnto } : {}),
                            ...(summonedOriginInstanceId !== undefined ? { summonedOriginInstanceId } : {}),
                        },
                        selfInstanceId: null,
                    },
                ])
                return
            }
            onDone(summonedOriginInstanceId)
            return
        }
    }

    onDone()
}

const handlers = {
    kourinPostStackOriginInternal: (ctx, action) => {
        const { state, owner } = ctx
        const target = battlers(state.players[owner]).find((s) => s.instanceId === action.targetInstanceId)
        const next = {
            type: "kourinAfterPostStackInternal" as const,
            targetInstanceId: action.targetInstanceId,
            fromLife: action.fromLife,
            ...(action.stackedOnto ? { stackedOnto: action.stackedOnto } : {}),
        }

        if (action.originFreeSummonEffectId !== undefined) {
            const freeEff = findOriginFreeSummon(action.originCardId, action.originFreeSummonEffectId)
            let summonedOriginInstanceId: string | undefined
            const runSummon = (braveChoice?: BraveCombineChoice, placeCores?: number, placeSoulCore?: true): "done" | "pending" | "failed" => {
                if (!target || !freeEff || !(target.kourinOrigins ?? []).includes(action.originCardId)) return "failed"
                return summonFreeFromKourinOrigin(
                    state,
                    owner,
                    getCard(action.originCardId).name,
                    target.instanceId,
                    action.originCardId,
                    {
                        ...(braveChoice !== undefined ? { braveChoice } : {}),
                        ...(placeCores !== undefined ? { placeCores } : {}),
                        ...(placeSoulCore !== undefined ? { placeSoulCore } : {}),
                    },
                    (progress) => ({
                        type: "kourinPostStackOriginInternal",
                        targetInstanceId: action.targetInstanceId,
                        originCardId: action.originCardId,
                        fromLife: action.fromLife,
                        originFreeSummonEffectId: action.originFreeSummonEffectId!,
                        stage: "summon",
                        ...(action.stackedOnto ? { stackedOnto: action.stackedOnto } : {}),
                        ...(progress.braveChoice !== undefined ? { braveChoice: progress.braveChoice } : {}),
                    }),
                    { onSummoned: (inst) => { summonedOriginInstanceId = inst.instanceId } },
                )
            }

            if (action.stage === "summon") {
                const braveChoice =
                    action.braveChoice === "asked"
                        ? resolveAskedBraveCombineChoice(state, owner, action.originCardId, ctx.targetInstanceId)
                        : action.braveChoice
                const result = runSummon(braveChoice, action.placeCores, action.placeSoulCore)
                if (result === "pending") return
            } else if (ctx.chosenOption === "召喚する" && target !== undefined && freeEff !== undefined) {
                noteCoverage(freeEff, "kourinOriginFreeSummon")
                const result = runSummon()
                if (result === "pending") return
            } else {
                log(state, `${getCard(action.originCardId).name}は召喚せず、煌臨元カードのまま残った。`)
            }
            const nextWithSummon = {
                ...next,
                ...(summonedOriginInstanceId !== undefined ? { summonedOriginInstanceId } : {}),
            }
            if (state.pendingChoice) {
                pushResumeFrames(state, [{ kind: "action", actorPid: owner, action: nextWithSummon, selfInstanceId: null }])
                return
            }
            ctx.resolve(nextWithSummon)
            return
        }

        if (ctx.chosenOption === "合体する" && target !== undefined) {
            const souten = findSoutenCombine(action.originCardId)
            if (
                souten !== undefined &&
                (target.kourinOrigins ?? []).includes(action.originCardId) &&
                braveCombineCandidates(state, owner, action.originCardId).includes(target.instanceId)
            ) {
                const braveInst = applySoutenCombine(state, owner, target, action.originCardId, souten)
                if (braveInst !== undefined) {
                    fireFieldEventTriggers(state, owner, "ownSoutenCombined", { pid: owner, inst: target }, undefined, undefined, undefined, { soutenBraveInstanceId: braveInst.instanceId })
                }
            }
        } else {
            log(state, `${getCard(action.originCardId).name}は合体せず、煌臨元カードのまま残った。`)
        }
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "action", actorPid: owner, action: next, selfInstanceId: null }])
            return
        }
        ctx.resolve(next)
    },
} satisfies Partial<ActionRegistry>

export default handlers
