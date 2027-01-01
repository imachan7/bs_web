// 「自分の創界神ネクサスのコアを使うことで、その【神技】／【神域】を発揮する」の支払いで、選べる創界神ネクサスの候補（actions/pay.ts が使う）
import type { CardInstance, CardType, EffectAction, GameState, PlayerId } from "../../type"
import { coreIntakeRefused } from "../../../../shared/rules/coreIntake"
import { grandwalkerTakeableCores, matchingGrandwalkers } from "../../../../shared/rules/grandwalker"
import { opponentOf } from "../GameState"
import { countedAmount } from "../counted"
import { canPayResolve } from "../actions/pay"
import { usableGrandwalkerDomains, usableGrandwalkerSkills } from "./skill"

type TakeCores = Extract<EffectAction, { type: "takeGrandwalkerCores" }>

// コアを移動した**あと**の状態で usable が成り立つ創界神ネクサス
function candidatesAfterTake(state: GameState, owner: PlayerId, self: CardInstance | null, cost: TakeCores, srcType: CardType | undefined, usable: (gw: CardInstance, delta: number) => boolean): CardInstance[] {
    if (cost.to === "self" && (self === null || coreIntakeRefused(self, self.instanceId))) return []
    const need = cost.count === "all" ? 1 : cost.countCounter !== undefined ? countedAmount(state, owner, opponentOf(owner), self, cost.count, cost.countCounter, srcType) : cost.count
    if (need <= 0) return []
    return matchingGrandwalkers(state, owner, cost.pick)
        .filter((m) => m.pid === owner)
        .filter((m) => {
            const takeable = grandwalkerTakeableCores(state, m.pid, m.inst, cost.to, owner, state.currentEffectSource)
            return takeable >= need && usable(m.inst, cost.count === "all" ? takeable : need)
        })
        .map((m) => m.inst)
}

// 発揮できる【神技】が1つ以上ある（BS44-CP01・Q7301〜Q7304）
export function grandwalkerSkillCandidates(state: GameState, owner: PlayerId, self: CardInstance | null, cost: TakeCores, srcType?: CardType, treatedCount: number | null = null): CardInstance[] {
    return candidatesAfterTake(state, owner, self, cost, srcType, (gw, delta) => usableGrandwalkerSkills(state, owner, gw, delta, canPayResolve, treatedCount).length > 0)
}

// 発揮できる【神域】がある（FP18-1）
export function grandwalkerDomainCandidates(state: GameState, owner: PlayerId, self: CardInstance | null, cost: TakeCores, domainAction: Extract<EffectAction, { type: "useGrandwalkerDomain" }>, eventTargetId: string | undefined, srcType?: CardType): CardInstance[] {
    return candidatesAfterTake(state, owner, self, cost, srcType, (gw, delta) => usableGrandwalkerDomains(state, owner, gw, delta, domainAction, eventTargetId, canPayResolve).length > 0)
}
