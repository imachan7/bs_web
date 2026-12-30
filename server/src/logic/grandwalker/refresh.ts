// 創界神ネクサスを回復させる（refreshGrandwalkers）。回復は refreshSpirit を通す（重疲労は1段だけ戻る・回復を止める効果も効く）
import type { ActionHandler } from "../actions/types"
import { matchingGrandwalkers } from "../../../../shared/rules/grandwalker"
import { refreshSpirit } from "../state/exhaust"
import { log } from "../GameState"
import { requestChoice } from "../targeting"

export const refreshGrandwalkersHandler: ActionHandler<"refreshGrandwalkers"> = (ctx, action) => {
    const { state, owner, self, sourceName, srcType, targetInstanceId } = ctx
    const cands = matchingGrandwalkers(state, owner, action.pick, self)
    if (cands.length === 0) {
        log(state, `${sourceName}の回復：回復できる創界神ネクサスがなかった。`)
        return
    }
    if (action.all === true) {
        for (const m of cands) refreshSpirit(state, m.pid, m.inst, srcType)
        return
    }
    let chosen: (typeof cands)[number] | undefined
    if (action.chosenByPlayer === true && targetInstanceId !== undefined) chosen = cands.find((m) => m.inst.instanceId === targetInstanceId)
    else if (state.interactiveTargets) {
        const prompt = `${sourceName}：回復させる創界神ネクサスを選んでください`
        requestChoice(state, owner, prompt, cands.map((m) => m.inst.instanceId), false, { ...action, chosenByPlayer: true }, self)
        return
    } else chosen = [...cands].sort((a, b) => Number(b.inst.isRested) - Number(a.inst.isRested) || b.inst.cores - a.inst.cores)[0]
    if (!chosen) return
    refreshSpirit(state, chosen.pid, chosen.inst, srcType)
}
