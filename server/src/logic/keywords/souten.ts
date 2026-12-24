// 【装填】と「重ねた直後・煌臨時の前」に働く煌臨元カード自身の効果（docs/design/KOURIN.md §7.3・SOUTEN_QA.md）。
// 順番：重ねる → 合体条件見直し・維持コア確認 → ここ（【装填】の合体選択等）→ 『煌臨時』・「《煌臨》したとき」（Q1115）。
// BS42-X01 の「煌臨元になったこのカードを召喚できる」（Q6793）も同じ入口に載せる
import { noteCoverage } from "../../../../shared/coverage"
import { battlers } from "../../../../shared/rules/level"
import { braveCombineCandidates } from "../../../../shared/summon"
import type { CardInstance, EffectDef, GameState, PlayerId, StackedOntoInfo } from "../../type"
import type { ActionRegistry } from "../actions/types"
import { attachBrave } from "../brave"
import { createInstance, getCard, log, pushResumeFrames, suspend } from "../GameState"
import { refreshLevelAsOverrides } from "../state/continuous"

type SoutenCombineEffect = Extract<EffectDef, { kind: "soutenCombine" }>

function findSoutenCombine(originCardId: string): SoutenCombineEffect | undefined {
    return getCard(originCardId).effects.find((e): e is SoutenCombineEffect => e.kind === "soutenCombine")
}

// 煌臨元カードになったブレイヴを、重ねたスピリットへ合体させる（召喚ではない：Q1114）。
// 煌臨元カードから抜くので、ほかに煌臨元カードが無ければ【煌臨中】ではなくなる（Q1112・Q1117）
function applySoutenCombine(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    originCardId: string,
    effect: SoutenCombineEffect,
): void {
    const origins = target.kourinOrigins
    if (!origins) return
    const idx = origins.indexOf(originCardId)
    if (idx < 0) return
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
}

// 重ねた直後・『煌臨時』の前に働く煌臨元カード自身の効果の単一入口（KOURIN.md §7.3）。
// 選択待ちで中断したら onDone を呼ばずに戻る（再開時に kourinAfterPostStackInternal が続く）
export function resolvePostStackOriginEffects(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    originCardId: string | undefined,
    fromLife: boolean,
    onDone: () => void,
    stackedOnto?: StackedOntoInfo,
): void {
    if (originCardId === undefined || !(target.kourinOrigins ?? []).includes(originCardId)) {
        onDone()
        return
    }
    const souten = findSoutenCombine(originCardId)
    if (!souten) {
        onDone()
        return
    }
    // 合体条件・合体数上限を満たさないときは聞かず、煌臨元カードのまま残す（Q1118）
    if (!braveCombineCandidates(state, pid, originCardId).includes(target.instanceId)) {
        onDone()
        return
    }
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
    applySoutenCombine(state, pid, target, originCardId, souten)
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
}

const handlers = {
    kourinPostStackOriginInternal: (ctx, action) => {
        const { state, owner } = ctx
        const target = battlers(state.players[owner]).find((s) => s.instanceId === action.targetInstanceId)
        if (ctx.chosenOption === "合体する" && target !== undefined) {
            const souten = findSoutenCombine(action.originCardId)
            if (
                souten !== undefined &&
                (target.kourinOrigins ?? []).includes(action.originCardId) &&
                braveCombineCandidates(state, owner, action.originCardId).includes(target.instanceId)
            ) {
                applySoutenCombine(state, owner, target, action.originCardId, souten)
            }
        } else {
            log(state, `${getCard(action.originCardId).name}は合体せず、煌臨元カードのまま残った。`)
        }
        const next = {
            type: "kourinAfterPostStackInternal" as const,
            targetInstanceId: action.targetInstanceId,
            fromLife: action.fromLife,
            ...(action.stackedOnto ? { stackedOnto: action.stackedOnto } : {}),
        }
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "action", actorPid: owner, action: next, selfInstanceId: null }])
            return
        }
        ctx.resolve(next)
    },
} satisfies Partial<ActionRegistry>

export default handlers
