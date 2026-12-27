// G47-22（BS47-X04：次の相手のコア/ドロー/リフレッシュステップに自分も同じステップを行う）と
// G47-25（BS47-X08：スタートステップ終了後に追加でアタックステップを1回だけ行う）のアクションハンドラ
import type { ActionHandler, ActionRegistry } from "./types"
import { log } from "../GameState"

const STEP_LABELS: Record<"core" | "draw" | "refresh", string> = {
    core: "コアステップ",
    draw: "ドローステップ",
    refresh: "リフレッシュステップ",
}

const mirrorNextOpponentStepsHandler: ActionHandler<"mirrorNextOpponentSteps"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    const cur = state.mirrorOpponentSteps?.[owner] ?? { core: false, draw: false, refresh: false }
    const next = {
        core: cur.core || action.steps.includes("core"),
        draw: cur.draw || action.steps.includes("draw"),
        refresh: cur.refresh || action.steps.includes("refresh"),
    }
    state.mirrorOpponentSteps = { ...state.mirrorOpponentSteps, [owner]: next }
    const labels = action.steps.map((s) => STEP_LABELS[s]).join("・")
    log(state, `${sourceName}：次の相手の${labels}に、${state.players[owner].name}も同じステップを行う。`)
}

const extraAttackStepAfterStartHandler: ActionHandler<"extraAttackStepAfterStart"> = (ctx) => {
    const { state, owner, sourceName } = ctx
    if (state.turnPlayer !== owner) return
    if (state.extraAttackStepAfterStartPending === true) return
    state.extraAttackStepAfterStartPending = true
    log(state, `${sourceName}：スタートステップ終了後、追加でアタックステップを1回だけ行う。`)
}

const handlers: Pick<ActionRegistry, "mirrorNextOpponentSteps" | "extraAttackStepAfterStart"> = {
    mirrorNextOpponentSteps: mirrorNextOpponentStepsHandler,
    extraAttackStepAfterStart: extraAttackStepAfterStartHandler,
}

export default handlers
