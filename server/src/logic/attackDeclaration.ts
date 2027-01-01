// アタック宣言の後半（アタックの記録・【粉砕】・アタック時の誘発）と、指定アタックの指定し直しの再開
import type { ActionHandler } from "./actions/types"
import type { CardInstance, GameState, PlayerId } from "../type"
import { getCard, log, findBattler } from "./GameState"
import { recordOpponentAttackSummonCandidates, resolveAttackDeclared } from "./attackDeclared"
import { instAllCosts, instanceSymbolCount } from "../../../shared/rules"
import { resolveFunsai } from "./EffectModules"
import { applyDirectAttackTargetBonus } from "./battleResolve"

export function finishAttackDeclaration(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    coInsts: CardInstance[],
    targetSpiritInstanceId: string | undefined,
    exhaustedByAttack: boolean,
    coExhaustedIds: string[],
): void {
    const player = state.players[pid]
    if (targetSpiritInstanceId !== undefined) {
        applyDirectAttackTargetBonus(state, pid, inst, targetSpiritInstanceId)
    }

    // このターンのアタック回数を加算する（誘発より前に更新する）。持ち主自身へのアタックはターンプレイヤーのアタックに数えない（Q22984）
    if (pid === state.turnPlayer) state.attacksThisTurn += 1
    inst.attackedThisTurn = true
    for (const coInst of coInsts) coInst.attackedThisTurn = true
    player.maxAttackSymbolsThisTurn = Math.max(player.maxAttackSymbolsThisTurn ?? 0, instanceSymbolCount(inst), ...coInsts.map((c) => instanceSymbolCount(c)))
    player.minAttackCostThisTurn = Math.min(player.minAttackCostThisTurn ?? Infinity, ...instAllCosts(inst), ...coInsts.flatMap((c) => instAllCosts(c)))

    // 直前の【粉砕】の記録をクリアする（粉砕を持たないスピリットのアタック時に前回の値を拾わないように）
    delete state.lastFunsai

    recordOpponentAttackSummonCandidates(state, pid, inst, coInsts) // 【粉砕】前に候補確定（Q8053・S10）
    // 【粉砕】：アタック時、相手のデッキを上からこのスピリットのLvと同じ枚数破棄する（共通処理は resolveFunsai）。
    // onAttack の誘発より先に解決する：「【粉砕】で破棄した◯枚につき」の onAttack 効果が state.lastFunsai を参照するため、
    // 順序が逆だと常に空のまま発揮されてしまう
    resolveFunsai(state, pid, inst)
    for (const coInst of coInsts) resolveFunsai(state, pid, coInst)

    // アタック時・『バトル時』・アタックしたとき・アタッカーが疲労したときは同時発揮。続けてアタック後バースト（attackDeclared.ts）
    if (!state.winner) resolveAttackDeclared(state, pid, inst, targetSpiritInstanceId !== undefined, exhaustedByAttack, coExhaustedIds)
    if (state.pendingChoice) return
    // アタック時の効果で場を離れてもフラッシュ①は行う（TIMING_CHART §1.8。2026-11-16 ユーザー確認）。
    // バトルの終了は、フラッシュ①が閉じた後に endBattleIfAttackerLeftField が見る

    if (state.winner) state.battle = null
}

export const attackDeclareRedirectInternalHandler: ActionHandler<"attackDeclareRedirectInternal"> = (ctx, action) => {
    const { state, owner, opp } = ctx
    const inst = findBattler(state.players[owner], action.attackerInstanceId)
    if (!inst) return
    const coInsts = action.coAttackerIds
        .map((id) => findBattler(state.players[owner], id))
        .filter((c): c is CardInstance => c !== undefined)
    let effectiveTarget: string | undefined = action.targetSpiritInstanceId
    if (owner === opp) {
        // Q17280：【天魔・影武者】の②：自分のスピリットは指定してアタックできないため通常のアタックになる
        if (state.battle) {
            state.battle.directed = false
            delete state.battle.directedTargetInstanceId
            delete state.battle.directedByEffectIds
            delete state.battle.directedMustTarget
        }
        log(state, `${getCard(inst.cardId).name}：自分のスピリットは指定してアタックできないため、通常のアタックになった。`)
        effectiveTarget = undefined
    } else if (action.picked?.redirectedTo !== undefined) {
        effectiveTarget = action.picked.redirectedTo
        if (state.battle) {
            state.battle.directed = true
            state.battle.directedTargetInstanceId = effectiveTarget
        }
    }
    finishAttackDeclaration(state, owner, inst, coInsts, effectiveTarget, action.exhaustedByAttack, action.coExhaustedIds)
}
