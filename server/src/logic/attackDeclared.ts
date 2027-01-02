// アタック宣言で誘発する効果を1つの列にして同時発揮として解決する（TIMING_CHART ＞１-2・§0-3。解決順はターンプレイヤーが選ぶ）。
// アタッカーの疲労による「疲労したとき」も同じ列に入れる（＞１-1 の疲労はアタック宣言そのもの。2026-11-03 ユーザー確認）。
// アタック後バースト（＞１-3）は列を解決し終えてから判定する
import { payCoresToTrash } from "./soulCore"
import { reservePayableToTrash } from "../../../shared/rules/soulCoreTrashBlock"
import type { CardInstance, EventBurstCheck, GameState, PlayerId, TriggerRecollect } from "../type"
import { findCombatant } from "../../../shared/rules/tenshin"
import { isReturnWaiting } from "../../../shared/rules/waiting"
import { findBattler, getCard, log, opponentOf, pushResumeFrames, recollectNewTriggers, resolveInOrder, suspend } from "./GameState"
import { eventBurstsFrame, fireEventBursts, fireFieldEventTriggers, fireTrigger, instColors } from "./EffectModules"
import { consumeNextAttackTimedEffects } from "./state/continuous"
import { exhaustedEvents } from "./state/exhaust"
import { instKind, attackEffectsTollActive, instAllCosts, instPrimaryName } from "../../../shared/rules"
import { grantedFamilies } from "./removal"
import { presentAtDeclare } from "./blockDeclared"
import type { CollectedTrigger } from "./blockDeclared"
import { offerImmediateBurst } from "./keywords/burstImmediate"
import { offerTrashBurstOnOpponentAttack } from "./keywords/burstTrashOnAttack"
import { ownSpiritAttackedHandFreeSummonItems, ownSpiritAttackedHandKourinItems } from "./handFreeSummon"
import { handSwapOnEventItems } from "./keywords/kansou"
import { burstSetSummonItem, offerBurstSetSummon } from "./burstSetSummon"
import { opponentBattlerAttackedCandidates, opponentBattlerAttackedItems, opponentSpiritAttackedHandMagicItems } from "./summonOnOpponentAction"
import { opponentBattlerAttackedHadouItems } from "./hadou"
import { collectTrashReturnOnEvent } from "./trashReturnOnEvent"
import { collectAttackRebirths } from "./rebirth"
import { collectUnseal, unsealAttackItems } from "./creationStone/unseal"

// アタック宣言の列に入る効果を集める（解決はしない）。宣言時だけでなく、列を1つ解決するたびの
// 集め直し（#1090）でも同じものを呼ぶ。バースト判定は宣言時に1回だけなので、checks を渡した
// ときだけ判定材料も一緒に積む（集め直しでは渡さない）
// directed：指定アタック。『バトル時』は相手が決まるブロック確定時に発火するので、ここでは積まない
export function collectAttackTriggers(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance | undefined,
    directed: boolean,
    checks?: EventBurstCheck[],
    exhausted = true,
    coInsts: readonly CardInstance[] = [],
    coExhaustedIds?: readonly string[],
): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    const attackers: { inst: CardInstance; exhausted: boolean }[] = []
    if (inst !== undefined) attackers.push({ inst, exhausted })
    for (const co of coInsts) {
        attackers.push({ inst: co, exhausted: coExhaustedIds !== undefined ? coExhaustedIds.includes(co.instanceId) : co.isRested })
    }
    if (attackers.length === 0) return items

    // 2体同時アタック（BS49-X08）：2枚の『このスピリットのアタック時』等を1つの列に並べて
    // ターンプレイヤーが順番を選ぶ（Q22998）。
    for (const a of attackers) {
        const cur = a.inst
        // 手札の「アタックしたそのスピリットに《煌臨》で重ねられる」（BS43-033-2）も同じ列に並ぶ
        items.push(...ownSpiritAttackedHandKourinItems(state, pid, cur))
        const handFreeSummons = ownSpiritAttackedHandFreeSummonItems(state, pid, cur)
        items.push(...handFreeSummons)
        items.push(...handSwapOnEventItems(state, pid, cur, "ownSpiritAttackOrBlock"))
        collectTrashReturnOnEvent(state, { event: "ownSpiritAttack", pid, subject: cur }, items)
        const hasReturnAttackerSummon = handFreeSummons.some(
            (x) => x.frame.kind === "action" && x.frame.action.type === "resolveHandFreeSummon" && x.frame.action.returnAttackerAsCost === true,
        )
        const onAttackItems: CollectedTrigger[] = []
        fireTrigger(state, pid, cur, "onAttack", undefined, undefined, undefined, undefined, undefined, undefined, onAttackItems)
        if (hasReturnAttackerSummon) {
            // アタックしたスピリットを手札に戻して召喚する効果を先に解決したら、手札に戻ったスピリットの『アタック時』は発揮しない（Q13721・Q13734）
            for (const item of onAttackItems) {
                const origRun = item.run
                item.run = () => {
                    const activeInst = findBattler(state.players[pid], cur.instanceId)
                    if (activeInst === undefined || isReturnWaiting(activeInst)) return
                    origRun()
                }
                if (item.frame.kind === "action") {
                    item.frame = { ...item.frame, requiresActiveOnFieldOf: cur.instanceId }
                }
            }
        }
        items.push(...onAttackItems)
        if (!directed) fireTrigger(state, pid, cur, "onBattleStart", "attacker", undefined, undefined, undefined, undefined, undefined, items)
        const colors = instColors(cur)
        // 自分のアルティメットがバトルしたとき（BS24-053）。『バトル時』と同じ地点・同じ条件で発火する
        if (!directed && instKind(cur) === "ultimate") {
            fireFieldEventTriggers(state, pid, "ownUltimateBattled", { pid, inst: cur }, colors, undefined, undefined, undefined, undefined, undefined, undefined, undefined, items)
        }
        // instAllCosts：本来のコストに加え、道化師クランの付与コストも含める（costFilter で絞る効果のため）
        const attacked = { costs: instAllCosts(cur) }
        // 相手のアルティメットがアタックしたとき（BS24-X03）。アタックした側から見た相手のフィールドで発火する
        if (instKind(cur) === "ultimate") {
            fireFieldEventTriggers(state, opponentOf(pid), "opponentUltimateAttacked", { pid, inst: cur }, colors, undefined, undefined, attacked, undefined, undefined, undefined, undefined, items)
            // 自分のアルティメットがアタックしたとき（BS24-039）。アタックした側のフィールドで発火する
            fireFieldEventTriggers(state, pid, "ownUltimateAttacked", { pid, inst: cur }, colors, undefined, undefined, attacked, undefined, undefined, undefined, undefined, items)
        }
    }

    // 他のカードの「〜のスピリットがアタックしたとき」（anySpiritAttacked）は、
    // 2枚とも条件に合っても1回だけ発揮する（Q27668）。firedKey で重複を除く
    const seenAnyAttackedKeys = new Set<string>()
    for (const a of attackers) {
        const cur = a.inst
        const colors = instColors(cur)
        const attacked = { costs: instAllCosts(cur), attacker: { kind: instKind(cur), families: grantedFamilies(state, pid, cur), names: [instPrimaryName(cur), ...(cur.namesAsContinuous ?? [])] } }
        const anyEvents = [
            { pid, event: "anySpiritAttacked" as const, info: attacked },
            { pid: opponentOf(pid), event: "anySpiritAttacked" as const, info: attacked },
        ]
        for (const ev of anyEvents) {
            const targetId = cur.instanceId
            const collected: CollectedTrigger[] = []
            fireFieldEventTriggers(state, ev.pid, ev.event, { pid, inst: cur }, colors, undefined, undefined, ev.info, undefined, undefined, undefined, undefined, collected)
            for (const item of collected) {
                if (item.firedKey !== undefined) {
                    if (seenAnyAttackedKeys.has(item.firedKey)) continue
                    seenAnyAttackedKeys.add(item.firedKey)
                }
                items.push(item)
            }
            checks?.push({ pid: ev.pid, event: ev.event, subject: { pid, cardId: cur.cardId }, colors, info: ev.info, targetInstanceId: targetId })
        }
        if (a.exhausted) {
            for (const ev of exhaustedEvents(pid, cur, { kind: "declaration", actorPid: pid })) {
                fireFieldEventTriggers(state, ev.pid, ev.event, { pid, inst: cur }, colors, undefined, undefined, ev.info, undefined, undefined, undefined, undefined, items)
                checks?.push({ pid: ev.pid, event: ev.event, subject: { pid, cardId: cur.cardId }, colors, info: ev.info })
            }
        }
    }
    const seenUnseal = new Set<string>()
    for (const a of attackers) {
        const extras = unsealAttackItems(state, pid, a.inst).filter((x) => {
            const id = x.selfInstanceId ?? ""
            if (seenUnseal.has(id)) return false
            seenUnseal.add(id)
            return true
        })
        items.push(...collectUnseal(state, extras))
    }
    collectAttackRebirths(
        state,
        pid,
        attackers.map((a) => a.inst),
        attackers.filter((a) => a.exhausted).map((a) => a.inst),
        items,
        `attack:${inst?.instanceId ?? attackers[0]?.inst.instanceId ?? "none"}`,
    )
    return items
}

// 相手アタック誘発召喚（opponentBattlerAttacked）の候補を宣言時点で確定する（【粉砕】前。Q8053・S10）
export function recordOpponentAttackSummonCandidates(state: GameState, pid: PlayerId, inst: CardInstance, coInsts: readonly CardInstance[] = []): void {
    if (state.battle) state.battle.opponentAttackSummonCandidates = opponentBattlerAttackedCandidates(state, pid, inst, coInsts)
}

export function resolveAttackDeclared(state: GameState, pid: PlayerId, inst: CardInstance, directed: boolean, exhausted = true, coExhaustedIds?: string[]): void {
    // BS20-072 Lv2（attackEffectsToll）：アタッカーの『アタック時』より先に支払いを聞く（2026-11-05 ユーザー確認）。
    // 応答したらこの関数をやり直すので、聞いたかどうかを BattleState に印して二度聞きを防ぐ
    const battle = state.battle
    if (battle && !battle.attackEffectsTollAsked && attackEffectsTollActive(state, pid)) {
        battle.attackEffectsTollAsked = true
        const player = state.players[pid]
        if (reservePayableToTrash(state, pid) <= 0) {
            battle.attackEffectsSuppressed = true
            log(state, `${player.name}のリザーブにコアが無いため、${getCard(inst.cardId).name}の『アタック/バトル時』効果すべては発揮されない。`)
        } else if (!state.interactiveTargets) {
            payCoresToTrash(player, 1)
            log(state, `${player.name}はリザーブのコア1個をトラッシュに置いた。`)
        } else {
            suspend(state, {
                pid,
                kind: "option",
                prompt: `リザーブのコア1個をトラッシュに置きますか？（置かなければ${getCard(inst.cardId).name}の『アタック/バトル時』効果すべては発揮できない）`,
                candidates: [],
                options: ["置く", "置かない"],
                optional: false,
                action: { type: "noop" },
                selfInstanceId: inst.instanceId,
                attackEffectsToll: { attackerPid: pid, attackerInstanceId: inst.instanceId, directed, ...(!exhausted ? { attackerNotExhausted: true as const } : {}) },
            })
            return
        }
    }
    // アタック宣言の時点で付与される予約（BS27-059-3）はアタック時効果より前に反映する（2026-12-04 ユーザー確認）
    delete inst.burstsDiscardedBySelf
    consumeNextAttackTimedEffects(state, pid, inst)
    const coInsts = (battle?.coAttackerInstanceIds ?? [])
        .map((id) => findCombatant(state.players[pid], id))
        .filter((s): s is CardInstance => s !== undefined)
    for (const coInst of coInsts) {
        delete coInst.burstsDiscardedBySelf
        consumeNextAttackTimedEffects(state, pid, coInst)
    }
    offerImmediateBurst(state, pid, inst, coInsts)
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "attackDeclared", attackerPid: pid, attackerInstanceId: inst.instanceId, directed, exhausted }])
        return
    }
    continueAttackDeclared(state, pid, inst, directed, exhausted, coExhaustedIds)
}

// 「ただちに」発動するバーストの後、アタック時効果の列を集める前に
// トラッシュからの相手アタック時バースト宣言（allowFromTrashOnOpponentAttack・Q7949）と
// セット中カード自身の召喚宣言（burstSetSummonOnAttack・Q17015）を聞く。
// immediateOn の続き（attackDeclared フレーム）からもここへ来る
export function continueAttackDeclared(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    directed: boolean,
    exhausted: boolean,
    coExhaustedIds?: string[],
    trashBurstRemaining?: string[],
): void {
    if (state.winner) return
    const coInsts = (state.battle?.coAttackerInstanceIds ?? [])
        .map((id) => findCombatant(state.players[pid], id))
        .filter((s): s is CardInstance => s !== undefined)
    // C13B-11（CB13-076・Q26312）：相手スピリットがアタックしたとき、アタック時効果より先に手札マジックをただちに使用宣言・解決する
    if (
        state.battle &&
        !state.battle.opponentSpiritAttackedMagicAsked &&
        state.battle.attackOwnSide === undefined &&
        [inst, ...coInsts].some((a) => instKind(a) === "spirit")
    ) {
        state.battle.opponentSpiritAttackedMagicAsked = true
        const magicItems = opponentSpiritAttackedHandMagicItems(state, pid)
        if (magicItems.length > 0) {
            resolveInOrder(state, magicItems, {
                resolve: (i) => i.run(),
                frame: (i) => i.frame,
            })
            if (state.winner) return
            if (state.pendingChoice) {
                pushResumeFrames(state, [{
                    kind: "attackDeclared",
                    attackerPid: pid,
                    attackerInstanceId: inst.instanceId,
                    directed,
                    exhausted,
                }])
                return
            }
        }
    }
    if (trashBurstRemaining === undefined || trashBurstRemaining.length > 0) {
        const trashRes = offerTrashBurstOnOpponentAttack(state, pid, inst, coInsts, trashBurstRemaining)
        if (state.winner) return
        if (trashRes !== null) {
            pushResumeFrames(state, [{
                kind: "attackDeclared",
                attackerPid: pid,
                attackerInstanceId: inst.instanceId,
                directed,
                exhausted,
                trashBurstRemaining: trashRes.remaining,
            }])
            return
        }
    }
    const offer = offerBurstSetSummon(state, pid, inst, coInsts)
    if (offer.kind === "asked") {
        pushResumeFrames(state, [{
            kind: "attackDeclared",
            attackerPid: pid,
            attackerInstanceId: inst.instanceId,
            directed,
            exhausted,
            trashBurstRemaining: [],
            burstSetSummon: { cardId: offer.cardId, effectId: offer.effectId, declared: false },
        }])
        return
    }
    resolveAttackTriggers(
        state,
        pid,
        inst.instanceId,
        directed,
        exhausted,
        offer.kind === "declared" ? { cardId: offer.cardId, effectId: offer.effectId } : undefined,
        coExhaustedIds,
    )
}

// アタック宣言の列を解決する。ただちに発動したバーストの解決でアタックしたスピリットがいなくなっていたら何もしない
export function resolveAttackTriggers(
    state: GameState,
    pid: PlayerId,
    attackerInstanceId: string,
    directed: boolean,
    exhausted: boolean,
    declaredBurstSetSummon?: { cardId: string; effectId: string },
    coExhaustedIds?: string[],
): void {
    if (!state.battle) return
    const inst = findCombatant(state.players[pid], attackerInstanceId)
    const coInsts = (state.battle.coAttackerInstanceIds ?? [])
        .map((id) => findCombatant(state.players[pid], id))
        .filter((s): s is CardInstance => s !== undefined)
    if (!inst && coInsts.length === 0) return
    const coExhIds = coExhaustedIds ?? coInsts.filter((c) => c.isRested).map((c) => c.instanceId)
    const checks: EventBurstCheck[] = []
    const items = collectAttackTriggers(state, pid, inst, directed, checks, exhausted, coInsts, coExhIds)
    // 宣言済みのセット中カード召喚は列の1項目として並ぶ（順番はターンプレイヤー。Q17015）。
    // 集め直し（collectAttackTriggers）には入れないので、解決中にセットした同名は出ない（Q17016）
    if (declaredBurstSetSummon !== undefined) {
        items.push(burstSetSummonItem(state, pid, declaredBurstSetSummon.cardId, declaredBurstSetSummon.effectId))
    }
    // 相手アタック誘発召喚（opponentBattlerAttacked）は宣言時点で確定した候補だけを列に入れる（Q8053・S10）。
    // 集め直し（collectAttackTriggers）には入れないので、解決中に来た同名は出ない
    items.push(...opponentBattlerAttackedItems(state, state.battle.opponentAttackSummonCandidates ?? []))
    // 【覇導】相手アタック時（BS55-TCP04 等）。手札から無償で使用できる
    items.push(...opponentBattlerAttackedHadouItems(state, opponentOf(pid)))
    // 1つ解決するたびに集め直す（#1090）。すでに出た効果は firedKeys で二度出さず、
    // 宣言時点でフィールドに無かったカードの効果は足さない
    const coNotExhaustedIds = coInsts.filter((c) => !coExhIds.includes(c.instanceId)).map((c) => c.instanceId)
    const recollect: TriggerRecollect = {
        kind: "attack",
        attackerPid: pid,
        attackerInstanceId: inst?.instanceId ?? attackerInstanceId,
        ...(coInsts.length > 0 ? { coAttackerInstanceIds: coInsts.map((c) => c.instanceId) } : {}),
        directed,
        ...(!exhausted ? { attackerNotExhausted: true as const } : {}),
        ...(coNotExhaustedIds.length > 0 ? { coAttackerNotExhaustedIds: coNotExhaustedIds } : {}),
        firedKeys: items.flatMap((i) => (i.firedKey !== undefined ? [i.firedKey] : [])),
        presentAtDeclare: presentAtDeclare(state),
    }
    resolveInOrder(state, items, {
        skip: (i) => i.skip?.() === true,
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
        recollect: { data: recollect, collectNew: () => recollectNewTriggers(state, recollect) },
    })
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [eventBurstsFrame(state, checks)])
        return
    }
    fireEventBursts(state, checks)
}
