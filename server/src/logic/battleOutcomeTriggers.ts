// BP 比較で片方だけが破壊されたバトルの、勝敗を条件にする誘発（「BPを比べ相手のスピリットだけを破壊したとき／に破壊されたとき」）。
// どれも敗者の破壊を条件にするので、敗者の破壊待機の列に並べる。解決する時点で敗者が破壊待機状態でなければ発揮しない
// （「残る／戻る」が先に解決したとき。2026-11-14 ユーザー確認。#554。docs/design/TIMING_CHART.md §2）。
// 「だけ」は BP 比較の結果で決まる：相打ちではここを通らず、片方が残っても発揮しない
import { isTrashWaiting } from "../../../shared/rules/waiting"
import type { CardInstance, GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import { battlePartnerMatchesKinds, battleSides, effectSources, hostsOf, instColors, isVirtualSource } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { fireBattleWonTriggers, matchesBattleWinnerCondition } from "./stepTriggers"
import { fireTrigger, isStillOnField } from "./triggers"
import { collectTrashReturnOnBattleWon } from "./trashReturnOnBattleWon"
import { resolveAction } from "./EffectModules"
import { levelStillMet } from "./levelRecheck"
import { withWaitingEvent, currentLevel, findBattler, findInstanceAnywhere, getCard, opponentOf } from "./GameState"
import { findSpiritAny } from "./EffectModules"
import { findCombatant } from "../../../shared/rules/tenshin"

export type BattleWinner = { pid: PlayerId; instanceId: string; role: "attacker" | "blocker" }

export function collectBattleOutcomeTriggers(
    state: GameState,
    loserPid: PlayerId,
    loser: CardInstance,
    winner: BattleWinner,
    collect: CollectedTrigger[],
    // 同時破壊バッチ全体で共有する重複排除の鍵（【連刃】で敗者が2体いても勝者側の誘発は1回だけ。Q936）
    seen?: Set<string>,
): void {
    const winnerInst = findCombatant(state.players[winner.pid], winner.instanceId)
    if (!winnerInst) return
    const raw: CollectedTrigger[] = []
    fireTrigger(state, winner.pid, winnerInst, "onBattleWin", winner.role, undefined, undefined, undefined, undefined, undefined, raw, undefined, undefined, loser.instanceId)
    // 【転神】の創界神ネクサスが勝ったときは、与えられた『BPを比べ〜だけを破壊したとき』（onBattleWin）だけを拾う（BS51-RV012）。
    // ほかの勝利の誘発は、公開済みのカードの挙動を変えないため出さないままにしている
    if (findBattler(state.players[winner.pid], winner.instanceId) !== undefined) {
        fireTrigger(state, winner.pid, winnerInst, "onBattleDestroy", winner.role, undefined, undefined, undefined, undefined, undefined, raw, undefined, undefined, loser.instanceId)
        fireBattleWonTriggers(state, winner.pid, winnerInst, winner.role, loser, raw)
        collectTrashReturnOnBattleWon(state, winner.pid, winnerInst, loser, raw)
        fireFieldEventTriggers(state, winner.pid, "ownSpiritBattleWon", { pid: winner.pid, inst: winnerInst }, instColors(winnerInst), loser.instanceId, undefined, undefined, undefined, undefined, undefined, undefined, raw)
    }
    // 勝者側は同じ勝者・同じエントリで1回だけ（敗者側は敗者ごとに集める）
    const winnerItems = raw.filter((item) => {
        if (seen === undefined) return true
        const key = `battleOutcome:${winner.instanceId}:${item.firedKey ?? item.key}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
    })
    const loserItems: CollectedTrigger[] = []
    // 敗者側の「相手のスピリットだけに破壊されたとき」の既定判定のために、勝者の id を相手役として渡す
    fireFieldEventTriggers(state, loserPid, "ownSpiritBattleLost", { pid: loserPid, inst: loser }, instColors(loser), winner.instanceId, undefined, undefined, undefined, undefined, undefined, undefined, loserItems)
    // 勝敗の誘発は敗者の破壊待機で誘発した効果。主語の勝者は待機していないので、敗者の出来事をここで渡す
    const event = loser.waiting?.event
    for (const item of [...winnerItems, ...loserItems]) {
        collect.push({
            ...item,
            skip: () => !isTrashWaiting(loser) || item.skip?.() === true,
            run: () => withWaitingEvent(state, event, item.run),
            frame: item.frame.kind === "action" ? { ...item.frame, requiresPendingDestructionOf: loser.instanceId, ...(event !== undefined ? { waitingEvent: event } : {}) } : item.frame,
        })
    }
}

// 【連刃】でBPを比べ破壊した相手スピリット1体につき解決する battleWon（perRenjinDestroyedSpirit。BS31-X01-3）。
// 相打ちでも発揮する（Q5330）ので「だけを破壊したとき」の収集とは別に、破壊待機の列へここで集める。
// 破壊した体数は誘発の引数（renjinDestroyedCount）で運び、解決時点でまだ破壊待機の体数だけ数える。
// 合体アタッカーが破壊されてブレイヴが残った場合、後継のブレイヴでは発揮しない（仮。PR の未決欄）
export function collectRenjinDestroyedTriggers(
    state: GameState,
    attackerPid: PlayerId,
    attackerInstanceId: string,
    destroyedSpiritIds: string[],
    collect: CollectedTrigger[],
    seen?: Set<string>,
): void {
    const attacker = findBattler(state.players[attackerPid], attackerInstanceId)
    if (!attacker || destroyedSpiritIds.length === 0) return
    for (const inst of effectSources(state, attackerPid)) {
        const card = getCard(inst.cardId)
        const level = currentLevel(inst).level
        for (const effect of card.effects) {
            if (effect.kind !== "battleWon" || effect.perRenjinDestroyedSpirit !== true) continue
            if (effect.role !== "any" && effect.role !== "attacker") continue
            if (effect.selfOnly && inst.instanceId !== attacker.instanceId && !hostsOf(state.players[attackerPid], inst).some((h) => h.instanceId === attacker.instanceId)) continue
            if (effect.lentOnly && !isVirtualSource(inst)) continue
            if (!entryActive(state, attackerPid, inst, effect, level)) continue
            if (effect.turn === "own" && attackerPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && attackerPid === state.turnPlayer) continue
            if (!matchesBattleWinnerCondition(state, attackerPid, attacker, inst, effect)) continue
            const key = `renjinDestroyed:${inst.instanceId}:${effect.id}`
            if (seen !== undefined) {
                if (seen.has(key)) continue
                seen.add(key)
            }
            noteCoverage(effect, "battleWon")
            const action = { type: "renjinDestroyedCount" as const, destroyedSpiritIds: [...destroyedSpiritIds], action: effect.action }
            const stillWaiting = (): boolean =>
                destroyedSpiritIds.some((id) => {
                    const found = findInstanceAnywhere(state, id)
                    return found !== undefined && isTrashWaiting(found)
                })
            collect.push({
                key: `${attackerPid}:${inst.cardId}`,
                firedKey: `${inst.instanceId}:${effect.id}`,
                sourceInstanceId: inst.instanceId,
                label: `${state.players[attackerPid].name}の${card.name}`,
                frame: {
                    kind: "action" as const,
                    selfInstanceId: attacker.instanceId,
                    action,
                    actorPid: attackerPid,
                    levelRecheck: { instanceId: inst.instanceId, effectId: effect.id },
                    sourceCardId: inst.cardId,
                    sourceInstanceId: inst.instanceId,
                },
                skip: () =>
                    !stillWaiting() ||
                    (!isVirtualSource(inst) && !isStillOnField(state, attackerPid, inst.instanceId)) ||
                    !levelStillMet(state, { instanceId: inst.instanceId, effectId: effect.id }),
                run: () => {
                    const event = findInstanceAnywhere(state, destroyedSpiritIds[0]!)?.waiting?.event
                    withWaitingEvent(state, event, () =>
                        resolveAction(state, attackerPid, attacker, action, undefined, undefined, undefined, undefined, undefined, inst.cardId, undefined, undefined, inst.instanceId),
                    )
                },
            })
        }
    }
}

// 指定アタックで成立したバトル相手がバトル中に消滅/破壊された1体につき解決する battleWon（perBattleOpponentLeft。BS34-X01-e4）。
// 解決時点で発生源が場または破壊待機でLv条件を満たすときだけ発揮し、消滅/バウンス待機・Lv低下時は不発（Q5727・Q5729・Q5730）
export function collectBattleOpponentLeftTriggers(
    state: GameState,
    sourceInstanceId: string,
    effectId: string,
    opponentIds: string[],
    collect: CollectedTrigger[],
    seen?: Set<string>,
    alreadyCommitted?: true,
): void {
    const { attackerPid } = battleSides(state)
    const source = findBattler(state.players[attackerPid], sourceInstanceId)
    if (!source || opponentIds.length === 0) return
    if (source.waiting?.kind === "vanish" || source.waiting?.kind === "return") return
    const card = getCard(source.cardId)
    const effect = card.effects.find((e) => e.id === effectId && e.kind === "battleWon" && e.perBattleOpponentLeft === true)
    if (!effect || effect.kind !== "battleWon") return
    if (!entryActive(state, attackerPid, source, effect, currentLevel(source).level)) return
    if (!matchesBattleWinnerCondition(state, attackerPid, source, source, effect)) return
    if (seen !== undefined) {
        const key = `battleOpponentLeft:${sourceInstanceId}:${effectId}`
        if (seen.has(key)) return
        seen.add(key)
    }
    noteCoverage(effect, "battleWon")
    const action = {
        type: "battleOpponentLeftCount" as const,
        opponentIds: [...opponentIds],
        sourceInstanceId,
        effectId,
        ...(alreadyCommitted ? { alreadyCommitted: true as const } : {}),
    }
    const anyOpponentValid = (): boolean =>
        opponentIds.some((id) => {
            const found = findSpiritAny(state, id)
            return alreadyCommitted ? (found === null || isTrashWaiting(found.inst)) : (found !== null && isTrashWaiting(found.inst))
        })
    // 待機の出来事は、まだ待機している相手（2体目でもよい）から読む（#1343）
    const waitingEvent = opponentIds
        .map((id) => findInstanceAnywhere(state, id)?.waiting?.event)
        .find((event) => event !== undefined)
    collect.push({
        key: `${attackerPid}:${source.cardId}`,
        firedKey: `${source.instanceId}:${effect.id}`,
        sourceInstanceId: source.instanceId,
        label: `${state.players[attackerPid].name}の${card.name}`,
        frame: {
            kind: "action" as const,
            selfInstanceId: source.instanceId,
            action,
            actorPid: attackerPid,
            sourceCardId: source.cardId,
            sourceInstanceId: source.instanceId,
            ...(waitingEvent !== undefined ? { waitingEvent } : {}),
        },
        skip: () => {
            if (!anyOpponentValid()) return true
            const cur = findBattler(state.players[attackerPid], sourceInstanceId)
            if (!cur || cur.waiting?.kind === "vanish" || cur.waiting?.kind === "return") return true
            return !entryActive(state, attackerPid, cur, effect, currentLevel(cur).level)
        },
        run: () => {
            const event = opponentIds
                .map((id) => findInstanceAnywhere(state, id)?.waiting?.event)
                .find((e) => e !== undefined)
            withWaitingEvent(state, event, () =>
                resolveAction(state, attackerPid, source, action, undefined, undefined, undefined, undefined, undefined, source.cardId, undefined, undefined, source.instanceId),
            )
        },
    })
}

// 通常バトル（指定アタック含む）でバトルしている相手が手段を問わず消滅/破壊されたとき解決する battleWon（onBattleOpponentLeft。BSC22-071-1・BSC22-X03-2）。
// 離脱した側がブロッカー（coBlocker・指定アタック相手含む）ならアタッカー側、アタッカーならブロッカー側の発生源を走査する。
export function collectNormalBattleOpponentLeftTriggers(
    state: GameState,
    leavingPid: PlayerId,
    leavingInst: CardInstance,
    collect: CollectedTrigger[],
    seen?: Set<string>,
    alreadyCommitted?: true,
): void {
    const battle = state.battle
    if (!battle) return
    const { attackerPid, defenderPid } = battleSides(state)
    if (attackerPid === defenderPid) return
    let triggerPid: PlayerId
    let role: "attacker" | "blocker"
    let partnerIds: string[]
    if (
        leavingPid === defenderPid &&
        (battle.blockerInstanceId === leavingInst.instanceId ||
            battle.coBlockerInstanceId === leavingInst.instanceId ||
            battle.directedOpponents?.includes(leavingInst.instanceId) === true)
    ) {
        triggerPid = attackerPid
        role = "attacker"
        partnerIds = [battle.attackerInstanceId]
    } else if (leavingPid === attackerPid && battle.attackerInstanceId === leavingInst.instanceId) {
        triggerPid = defenderPid
        role = "blocker"
        partnerIds = [battle.blockerInstanceId, battle.coBlockerInstanceId].filter((id): id is string => id !== null && id !== undefined)
    } else {
        return
    }
    const partners = partnerIds
        .map((id) => findBattler(state.players[triggerPid], id))
        .filter((p): p is CardInstance => p !== undefined)
    if (partners.length === 0) return

    const leavingStillValid = (): boolean => {
        if (alreadyCommitted) {
            const found = findSpiritAny(state, leavingInst.instanceId)
            return found === null || isTrashWaiting(found.inst)
        }
        return isTrashWaiting(leavingInst)
    }

    for (const partner of partners) {
        for (const inst of effectSources(state, triggerPid)) {
            if (inst.waiting?.kind === "vanish" || inst.waiting?.kind === "return") continue
            const card = getCard(inst.cardId)
            const level = currentLevel(inst).level
            for (const effect of card.effects) {
                if (effect.kind !== "battleWon" || effect.onBattleOpponentLeft !== true) continue
                if (effect.role !== "any" && effect.role !== role) continue
                if (effect.selfOnly && inst.instanceId !== partner.instanceId && !hostsOf(state.players[triggerPid], inst).some((h) => h.instanceId === partner.instanceId)) continue
                if (effect.lentOnly && !isVirtualSource(inst)) continue
                if (!entryActive(state, triggerPid, inst, effect, level)) continue
                if (effect.turn === "own" && triggerPid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && triggerPid === state.turnPlayer) continue
                if (!matchesBattleWinnerCondition(state, triggerPid, partner, inst, effect)) continue
                if (!battlePartnerMatchesKinds(leavingInst, effect.loserKinds)) continue
                const key = `normalBattleOpponentLeft:${inst.instanceId}:${effect.id}:${partner.instanceId}`
                if (seen !== undefined) {
                    if (seen.has(key)) continue
                    seen.add(key)
                }
                noteCoverage(effect, "battleWon")
                const actionSelf = effect.selfMode === "source" ? inst : partner
                const waitingEvent = leavingInst.waiting?.event
                collect.push({
                    key: `${triggerPid}:${inst.cardId}`,
                    firedKey: `${inst.instanceId}:${effect.id}`,
                    sourceInstanceId: inst.instanceId,
                    label: `${state.players[triggerPid].name}の${card.name}`,
                    frame: {
                        kind: "action" as const,
                        selfInstanceId: actionSelf.instanceId,
                        action: effect.action,
                        actorPid: triggerPid,
                        levelRecheck: { instanceId: inst.instanceId, effectId: effect.id },
                        sourceCardId: inst.cardId,
                        sourceInstanceId: inst.instanceId,
                        ...(!alreadyCommitted ? { requiresPendingDestructionOf: leavingInst.instanceId } : {}),
                        ...(waitingEvent !== undefined ? { waitingEvent } : {}),
                    },
                    skip: () => {
                        if (!leavingStillValid()) return true
                        if (!isVirtualSource(inst) && !isStillOnField(state, triggerPid, inst.instanceId)) return true
                        if (inst.waiting?.kind === "vanish" || inst.waiting?.kind === "return") return true
                        return !entryActive(state, triggerPid, inst, effect, currentLevel(inst).level)
                    },
                    run: () => {
                        withWaitingEvent(state, leavingInst.waiting?.event, () =>
                            resolveAction(state, triggerPid, actionSelf, effect.action, undefined, undefined, undefined, undefined, undefined, inst.cardId, undefined, undefined, inst.instanceId),
                        )
                    },
                })
            }
        }
    }
}

export type CapturedBlockerGone = { blockerPid: PlayerId; blockerInstanceId: string; items: CollectedTrigger[] }

// ブロックした相手のスピリット/アルティメットが消滅/破壊される確定直前に、アタッカーが持つ onBlockerGone（BS50-010【激突X】等）を捕捉する。
// 同じ BP で相打ちになった場合でも、確定前に捕捉した効果を引数で運ぶことで失わずに解決できる（Q7903）。
// 確定後にブロックした側がフィールドに残っていたら（復活など）発火させない（finishDestroyBatch の collectLeftByOwnCause と同じ時点）
export function captureBlockerGoneTriggers(
    state: GameState,
    candidates: readonly { pid: PlayerId; inst: CardInstance }[],
): CapturedBlockerGone[] {
    const battle = state.battle
    if (!battle) return []
    const { attackerPid, defenderPid } = battleSides(state)
    if (attackerPid === defenderPid) return []
    const attacker = findBattler(state.players[attackerPid], battle.attackerInstanceId)
    if (!attacker) return []
    const captured: CapturedBlockerGone[] = []
    for (const { pid, inst } of candidates) {
        if (pid !== defenderPid) continue
        if (inst.waiting?.kind !== "destroy" && inst.waiting?.kind !== "vanish") continue
        if (getCard(inst.cardId).type === "nexus") continue
        const isBlocker =
            battle.blockerInstanceId === inst.instanceId ||
            battle.coBlockerInstanceId === inst.instanceId ||
            battle.directedOpponents?.includes(inst.instanceId) === true
        if (!isBlocker) continue
        const items: CollectedTrigger[] = []
        fireTrigger(state, attackerPid, attacker, "onBlockerGone", "attacker", undefined, undefined, undefined, undefined, undefined, items, undefined, undefined, inst.instanceId)
        if (items.length > 0) captured.push({ blockerPid: pid, blockerInstanceId: inst.instanceId, items })
    }
    return captured
}
