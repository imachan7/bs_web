// アタック宣言で誘発する効果を1つの列にして同時発揮として解決する（TIMING_CHART ＞１-2・§0-3。解決順はターンプレイヤーが選ぶ）。
// アタッカーの疲労による「疲労したとき」も同じ列に入れる（＞１-1 の疲労はアタック宣言そのもの。2026-11-03 ユーザー確認）。
// アタック後バースト（＞１-3）は列を解決し終えてから判定する
import type { CardInstance, EventBurstCheck, GameState, PlayerId, TriggerRecollect } from "../type"
import { findCombatant } from "../../../shared/rules/tenshin"
import { findBattler, getCard, log, opponentOf, pushResumeFrames, recollectNewTriggers, resolveInOrder, suspend } from "./GameState"
import { eventBurstsFrame, fireEventBursts, fireFieldEventTriggers, fireTrigger, instColors } from "./EffectModules"
import { consumeNextAttackTimedEffects } from "./state/continuous"
import { exhaustedEvents } from "./state/exhaust"
import { instKind, attackEffectsTollActive, instAllCosts } from "../../../shared/rules"
import { presentAtDeclare } from "./blockDeclared"
import type { CollectedTrigger } from "./blockDeclared"
import { offerImmediateBurst } from "./keywords/burstImmediate"
import { ownSpiritAttackedHandFreeSummonItems, ownSpiritAttackedHandKourinItems } from "./handFreeSummon"
import { handSwapOnEventItems } from "./keywords/kansou"
import { burstSetSummonItem, offerBurstSetSummon } from "./burstSetSummon"
import { opponentBattlerAttackedCandidates, opponentBattlerAttackedItems } from "./summonOnOpponentAction"
import { collectTrashReturnOnEvent } from "./trashReturnOnEvent"

// アタック宣言の列に入る効果を集める（解決はしない）。宣言時だけでなく、列を1つ解決するたびの
// 集め直し（#1090）でも同じものを呼ぶ。バースト判定は宣言時に1回だけなので、checks を渡した
// ときだけ判定材料も一緒に積む（集め直しでは渡さない）
// directed：指定アタック。『バトル時』は相手が決まるブロック確定時に発火するので、ここでは積まない
export function collectAttackTriggers(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    directed: boolean,
    checks?: EventBurstCheck[],
    exhausted = true,
): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    // 手札の「アタックしたそのスピリットに《煌臨》で重ねられる」（BS43-033-2）も同じ列に並ぶ
    items.push(...ownSpiritAttackedHandKourinItems(state, pid, inst))
    items.push(...ownSpiritAttackedHandFreeSummonItems(state, pid, inst))
    items.push(...handSwapOnEventItems(state, pid, inst, "ownSpiritAttackOrBlock"))
    collectTrashReturnOnEvent(state, { event: "ownSpiritAttack", pid, subject: inst }, items)
    fireTrigger(state, pid, inst, "onAttack", undefined, undefined, undefined, undefined, undefined, undefined, items)
    if (!directed) fireTrigger(state, pid, inst, "onBattleStart", "attacker", undefined, undefined, undefined, undefined, undefined, items)
    const colors = instColors(inst)
    // 自分のアルティメットがバトルしたとき（BS24-053）。『バトル時』と同じ地点・同じ条件で発火する
    if (!directed && instKind(inst) === "ultimate") {
        fireFieldEventTriggers(state, pid, "ownUltimateBattled", { pid, inst }, colors, undefined, undefined, undefined, undefined, undefined, undefined, undefined, items)
    }
    // instAllCosts：本来のコストに加え、道化師クランの付与コストも含める（costFilter で絞る効果のため）
    const attacked = { costs: instAllCosts(inst) }
    // 相手のアルティメットがアタックしたとき（BS24-X03）。アタックした側から見た相手のフィールドで発火する
    if (instKind(inst) === "ultimate") {
        fireFieldEventTriggers(state, opponentOf(pid), "opponentUltimateAttacked", { pid, inst }, colors, undefined, undefined, attacked, undefined, undefined, undefined, undefined, items)
        // 自分のアルティメットがアタックしたとき（BS24-039）。アタックした側のフィールドで発火する
        fireFieldEventTriggers(state, pid, "ownUltimateAttacked", { pid, inst }, colors, undefined, undefined, attacked, undefined, undefined, undefined, undefined, items)
    }
    const events = [
        { pid, event: "anySpiritAttacked" as const, info: attacked },
        { pid: opponentOf(pid), event: "anySpiritAttacked" as const, info: attacked },
        ...(exhausted ? exhaustedEvents(pid, inst, { kind: "declaration", actorPid: pid }) : []),
    ]
    for (const ev of events) {
        // バースト判定（EventBurstCheck）にはアタックしたスピリットを target として載せる。
        // バースト条件の targetBpAtLeast 等が ctx.targetInstanceId から読むため、載せ忘れると条件が常に不成立になる（#776）。
        // なお fireFieldEventTriggers 側へは渡さない：観測効果の対象解決の前提が変わり、既存の選択フローが壊れるため
        const targetId = ev.event === "anySpiritAttacked" ? inst.instanceId : undefined
        fireFieldEventTriggers(state, ev.pid, ev.event, { pid, inst }, colors, undefined, undefined, ev.info, undefined, undefined, undefined, undefined, items)
        checks?.push({ pid: ev.pid, event: ev.event, subject: { pid, cardId: inst.cardId }, colors, info: ev.info, ...(targetId !== undefined ? { targetInstanceId: targetId } : {}) })
    }
    return items
}

// 相手アタック誘発召喚（opponentBattlerAttacked）の候補を宣言時点で確定する（【粉砕】前。Q8053・S10）
export function recordOpponentAttackSummonCandidates(state: GameState, pid: PlayerId, inst: CardInstance): void {
    if (state.battle) state.battle.opponentAttackSummonCandidates = opponentBattlerAttackedCandidates(state, pid, inst)
}

export function resolveAttackDeclared(state: GameState, pid: PlayerId, inst: CardInstance, directed: boolean, exhausted = true): void {
    // BS20-072 Lv2（attackEffectsToll）：アタッカーの『アタック時』より先に支払いを聞く（2026-11-05 ユーザー確認）。
    // 応答したらこの関数をやり直すので、聞いたかどうかを BattleState に印して二度聞きを防ぐ
    const battle = state.battle
    if (battle && !battle.attackEffectsTollAsked && attackEffectsTollActive(state, pid)) {
        battle.attackEffectsTollAsked = true
        const player = state.players[pid]
        if (player.reserve <= 0) {
            battle.attackEffectsSuppressed = true
            log(state, `${player.name}のリザーブにコアが無いため、${getCard(inst.cardId).name}の『アタック/バトル時』効果すべては発揮されない。`)
        } else if (!state.interactiveTargets) {
            player.reserve -= 1
            player.trashCores += 1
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
    offerImmediateBurst(state, pid, inst)
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "attackDeclared", attackerPid: pid, attackerInstanceId: inst.instanceId, directed, exhausted }])
        return
    }
    continueAttackDeclared(state, pid, inst, directed, exhausted)
}

// 「ただちに」発動するバーストの後、アタック時効果の列を集める前に
// セット中カード自身の召喚宣言（burstSetSummonOnAttack）を聞く（Q17015）。
// immediateOn の続き（attackDeclared フレーム）からもここへ来る
export function continueAttackDeclared(state: GameState, pid: PlayerId, inst: CardInstance, directed: boolean, exhausted: boolean): void {
    if (state.winner) return
    const offer = offerBurstSetSummon(state, pid, inst)
    if (offer.kind === "asked") {
        pushResumeFrames(state, [{
            kind: "attackDeclared",
            attackerPid: pid,
            attackerInstanceId: inst.instanceId,
            directed,
            exhausted,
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
): void {
    const inst = findCombatant(state.players[pid], attackerInstanceId)
    if (!state.battle || !inst) return
    const checks: EventBurstCheck[] = []
    const items = collectAttackTriggers(state, pid, inst, directed, checks, exhausted)
    // 宣言済みのセット中カード召喚は列の1項目として並ぶ（順番はターンプレイヤー。Q17015）。
    // 集め直し（collectAttackTriggers）には入れないので、解決中にセットした同名は出ない（Q17016）
    if (declaredBurstSetSummon !== undefined) {
        items.push(burstSetSummonItem(state, pid, declaredBurstSetSummon.cardId, declaredBurstSetSummon.effectId))
    }
    // 相手アタック誘発召喚（opponentBattlerAttacked）は宣言時点で確定した候補だけを列に入れる（Q8053・S10）。
    // 集め直し（collectAttackTriggers）には入れないので、解決中に来た同名は出ない
    items.push(...opponentBattlerAttackedItems(state, state.battle.opponentAttackSummonCandidates ?? []))
    // 1つ解決するたびに集め直す（#1090）。すでに出た効果は firedKeys で二度出さず、
    // 宣言時点でフィールドに無かったカードの効果は足さない
    const recollect: TriggerRecollect = {
        kind: "attack",
        attackerPid: pid,
        attackerInstanceId: inst.instanceId,
        directed,
        ...(!exhausted ? { attackerNotExhausted: true as const } : {}),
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
