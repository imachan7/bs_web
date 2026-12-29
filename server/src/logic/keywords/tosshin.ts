// 【突進】（BS36-X06。Q5954〜Q5969）：
// アタック時に最もコストの低い相手のスピリット1体を指定してアタックし、
// ブロックしたスピリットを効果やBP比べで破壊したとき、破壊待機の列で次の最低コスト相手スピリット1体を指定する。
// そのタイミングで発揮している効果・バーストをすべて解決した後、ブロック宣言タイミングへ戻り強制的にブロックさせる
import { clearBlockers } from "../battler"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardInstance, Color, GameState, PlayerId } from "../../type"
import type { CollectedTrigger } from "../blockDeclared"
import { findBattler, getCard, log, opponentOf } from "../GameState"
import { pickTargets } from "../pickTargets"
import { targetableSpirits } from "../targeting"
import { resolveAction } from "../EffectModules"
import { finishBlockDeclaration } from "../GameEngine"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import { battleSides } from "../../../../shared/rules/battleSides"
import {
    instKind,
    blockPaymentRequired,
    boardResistanceAgainst,
    cantBlockReason,
    effectiveBp,
    instBaseCost,
    instColors,
    instEffectsSuppressed,
} from "../../../../shared/rules"

// 【突進】の指定対象になれるか（Q5955・Q5956・Q5967）：
// 相手のスピリット（アルティメット不可）で、待機状態でなく、効果耐性で防がれず、疲労を無視してブロックでき支払い不要であること
export function isTosshinTargetValid(
    state: GameState,
    attackerPid: PlayerId,
    defenderPid: PlayerId,
    attacker: CardInstance,
    sourceColors: Color[],
    target: CardInstance,
): boolean {
    if (instKind(target) !== "spirit") return false
    if (target.waiting !== undefined) return false
    const resisted = boardResistanceAgainst(state, defenderPid, target, {
        actorPid: attackerPid,
        op: "other",
        scope: "targeted",
        sourceType: "spirit",
        sourceColors,
    })
    if (resisted) return false
    if (cantBlockReason(state, defenderPid, target, attackerPid, attacker, { ignoreRested: true }) !== null) return false
    if (blockPaymentRequired(state, attackerPid, attacker, target)) return false
    return true
}

// 【突進】で指定できる相手スピリットのうち最もコストが低い個体群（Q5956）
export function tosshinCandidates(
    state: GameState,
    attackerPid: PlayerId,
    defenderPid: PlayerId,
    attacker: CardInstance,
    sourceColors: Color[],
): CardInstance[] {
    const valid = targetableSpirits(state, defenderPid, (s) =>
        isTosshinTargetValid(state, attackerPid, defenderPid, attacker, sourceColors, s),
    )
    if (valid.length === 0) return []
    const minCost = Math.min(...valid.map((s) => instBaseCost(s)))
    return valid.filter((s) => instBaseCost(s) === minCost)
}

const tosshinHandler: ActionHandler<"tosshin"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName } = ctx
    const battle = state.battle
    if (!self || !battle || battle.blockerInstanceId !== null || battle.directedTargetInstanceId !== undefined || battle.attackerInstanceId !== self.instanceId) {
        return
    }
    const sourceColors = instColors(self)
    const candidates = tosshinCandidates(state, owner, opp, self, sourceColors)
    if (candidates.length === 0) {
        // 最初の指定ができなかったときは連鎖も発揮しない（Q5968・Q5969）
        log(state, `${sourceName}：【突進】で指定できる相手のスピリットがいなかった。`)
        return
    }
    let chosen: CardInstance | undefined
    if (candidates.length === 1) {
        chosen = candidates[0]
    } else if (state.interactiveTargets) {
        const ids = pickTargets(ctx, action, {
            candidates: candidates.map((s) => s.instanceId),
            count: 1,
            upTo: false,
            prompt: `${sourceName}：【突進】で指定してアタックする相手のスピリットを選んでください`,
            verb: "指定する",
        })
        if (ids === null) return
        chosen = candidates.find((s) => s.instanceId === ids[0])
    } else {
        chosen = candidates.reduce((best, c) => (effectiveBp(state, opp, c) < effectiveBp(state, opp, best) ? c : best))
    }
    if (!chosen) return
    battle.directed = true
    battle.directedTargetInstanceId = chosen.instanceId
    battle.directedSeq = ++state.eventSeq
    delete battle.renjin
    battle.tosshin = {
        attackerInstanceId: self.instanceId,
        sourceColors,
        active: false,
    }
    log(state, `${state.players[owner].name}の${getCard(self.cardId).name}の【突進】：${getCard(chosen.cardId).name}を指定してアタックする。`)
}

const tosshinNextTargetHandler: ActionHandler<"tosshinNextTarget"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName } = ctx
    const battle = state.battle
    const tosshin = battle?.tosshin
    if (!battle || !tosshin || !tosshin.active) return
    const attacker = findBattler(state.players[owner], tosshin.attackerInstanceId) ?? self
    if (!attacker) return
    const candidates = tosshinCandidates(state, owner, opp, attacker, tosshin.sourceColors)
    if (candidates.length === 0) {
        log(state, `${sourceName}：【突進】で次に指定できる相手のスピリットがいなかった。`)
        return
    }
    let chosen: CardInstance | undefined
    if (candidates.length === 1) {
        chosen = candidates[0]
    } else if (state.interactiveTargets) {
        const ids = pickTargets(ctx, action, {
            candidates: candidates.map((s) => s.instanceId),
            count: 1,
            upTo: false,
            prompt: `${sourceName}：【突進】で次にブロックさせる相手のスピリットを選んでください`,
            verb: "指定する",
        })
        if (ids === null) return
        chosen = candidates.find((s) => s.instanceId === ids[0])
    } else {
        chosen = candidates.reduce((best, c) => (effectiveBp(state, opp, c) < effectiveBp(state, opp, best) ? c : best))
    }
    if (!chosen) return
    tosshin.nextTargetId = chosen.instanceId
    log(state, `${state.players[owner].name}の${getCard(attacker.cardId).name}の【突進】：次にブロックさせるスピリットとして${getCard(chosen.cardId).name}を指定した。`)
}

// 破壊待機の列へ【突進】の次の対象指定を並べる（Q5954・Q5964・Q5965）。
// 「フィールドに残る」より先に解決すれば次の指定が成立し、後回しにして破壊待機が解除されれば空振りする
export function collectTosshinTriggers(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    byBattle: boolean,
    byOpponentEffect: boolean,
    collect: CollectedTrigger[],
    seen?: Set<string>,
): void {
    const battle = state.battle
    const tosshin = battle?.tosshin
    if (!battle || !tosshin || !tosshin.active) return
    if (!byBattle && !byOpponentEffect) return
    const { attackerPid, defenderPid } = battleSides(state)
    if (ownerPid !== defenderPid) return
    if (battle.blockerInstanceId !== inst.instanceId && battle.coBlockerInstanceId !== inst.instanceId) return
    const attacker = findBattler(state.players[attackerPid], tosshin.attackerInstanceId)
    if (!attacker) return
    const key = `tosshin:${attacker.instanceId}:${inst.instanceId}`
    if (seen !== undefined) {
        if (seen.has(key)) return
        seen.add(key)
    }
    const action = { type: "tosshinNextTarget" as const, blockerInstanceId: inst.instanceId }
    collect.push({
        key: `${attackerPid}:${attacker.cardId}:tosshin`,
        firedKey: key,
        sourceInstanceId: attacker.instanceId,
        label: `${state.players[attackerPid].name}の${getCard(attacker.cardId).name}【突進】`,
        frame: {
            kind: "action" as const,
            selfInstanceId: attacker.instanceId,
            action,
            actorPid: attackerPid,
            requiresPendingDestructionOf: inst.instanceId,
            sourceCardId: attacker.cardId,
            sourceInstanceId: attacker.instanceId,
        },
        skip: () => !isTrashWaiting(inst),
        run: () => {
            resolveAction(state, attackerPid, attacker, action, undefined, undefined, undefined, undefined, undefined, attacker.cardId, undefined, undefined, attacker.instanceId)
        },
    })
}

// 【突進】で指定した次のスピリットへブロック宣言タイミングから強制ブロックさせる（Q5954・Q5962・Q5966・Q5967）。
// 戻れたら true、指定先不在・離脱・アタッカー不在などで戻れなければ false
export function tryTosshinChainBlock(state: GameState): boolean {
    const battle = state.battle
    const tosshin = battle?.tosshin
    if (!battle || !tosshin || !tosshin.active || tosshin.nextTargetId === undefined) return false
    const nextId = tosshin.nextTargetId
    delete tosshin.nextTargetId
    const { attackerPid, defenderPid } = battleSides(state)
    const attacker = findBattler(state.players[attackerPid], tosshin.attackerInstanceId)
    if (!attacker || instEffectsSuppressed(attacker)) return false
    const target = findBattler(state.players[defenderPid], nextId)
    if (!target || !isTosshinTargetValid(state, attackerPid, defenderPid, attacker, tosshin.sourceColors, target)) {
        log(state, `${getCard(attacker.cardId).name}の【突進】：指定したスピリットにブロックさせられないため、ブロック宣言タイミングには戻らない。`)
        return false
    }
    clearBlockers(battle)
    delete battle.blockerPid
    log(state, `${getCard(attacker.cardId).name}の【突進】：ブロック宣言タイミングに戻り、${getCard(target.cardId).name}に強制的にブロックさせる。`)
    finishBlockDeclaration(state, defenderPid, target.instanceId, true)
    return true
}

export default {
    tosshin: tosshinHandler,
    tosshinNextTarget: tosshinNextTargetHandler,
} satisfies Partial<ActionRegistry>
