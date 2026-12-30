// 概念: バースト発動前の強制効果（B35-12・BSC35-X03）。
// 「このメインステップの間、相手のバーストが発動するとき、相手のスピリット/トラッシュのコア4個をボイドに置く」
// （Q12434：バースト効果を発揮する前に、4個に満たなくても可能な限り処理し、その後相手はバーストを発動する。
// Q12435：セットしているとき効果を受けないバーストでも置ける。この効果はバーストを対象にした効果ではない）。
// effectTax（払えなければ発揮できない税）とは別物で、発動自体も効果の発揮も止めない。
// 記録は timedEffect（duration:"step"・side:"opponent"）の playerRule としてバーストを発動する側に掛かり、
// 解決は掛けた側の効果として行う（配分の選択も掛けた側。発生源の色・種別も掛けた側のカードのもの）。
import { timedPlayerRulesWithOwner } from "../../../shared/rules/constraints"
import type { EffectAction, GameState, PlayerId } from "../type"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import { resolveAction } from "./EffectModules"
import { findInstanceAnywhere, log } from "./GameState"

// バースト効果の解決前に解決する分を、バーストの action の前に並べる。
// 税（effectTax）の外側に置く：税を断ってバースト効果が発揮されなくても、発動したこと自体でこちらは解決する。
// メインステップでないときは置かない（記録の寿命は step だが、召喚がアタックステップだった場合に
// そのステップのバーストへ効かないよう、ここでもステップを見る）
export function withBurstPreEffects(state: GameState, payer: PlayerId, action: EffectAction): EffectAction {
    if (state.phase !== "main") return action
    const pre: EffectAction[] = []
    for (const { rule, ownerPid } of timedPlayerRulesWithOwner(state, payer)) {
        if (rule.type !== "burstPreEffectForPid") continue
        pre.push({
            type: "burstPreEffectInternal",
            actorPid: ownerPid,
            action: rule.action,
            ...(rule.sourceCardId !== undefined ? { sourceCardId: rule.sourceCardId } : {}),
            ...(rule.sourceInstanceId !== undefined ? { sourceInstanceId: rule.sourceInstanceId } : {}),
            ...(rule.sourceColors !== undefined ? { sourceColors: rule.sourceColors } : {}),
            ...(rule.sourceType !== undefined ? { sourceType: rule.sourceType } : {}),
        })
    }
    if (pre.length === 0) return action
    return { type: "sequence", actions: [...pre, action] }
}

const burstPreEffectInternalHandler: ActionHandler<"burstPreEffectInternal"> = (ctx, action) => {
    const { state } = ctx
    log(state, `${state.players[action.actorPid].name}の効果により、バースト効果の解決前に処理する。`)
    const self = action.sourceInstanceId !== undefined ? findInstanceAnywhere(state, action.sourceInstanceId) ?? null : null
    resolveAction(
        state,
        action.actorPid,
        self,
        action.action,
        undefined,
        action.sourceColors,
        action.sourceType,
        undefined,
        undefined,
        action.sourceCardId,
    )
}

const handlers = { burstPreEffectInternal: burstPreEffectInternalHandler } satisfies Partial<ActionRegistry>
export default handlers
