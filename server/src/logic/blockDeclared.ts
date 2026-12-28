// ブロック宣言の後に誘発する効果を1つの列にして同時発揮として解決する
// （TIMING_CHART ＞３-2B・§0-3。2026-10-08 ユーザー確認：解決順はターンプレイヤーが選ぶ）。
// ブロッカーの疲労による「疲労したとき」も同じ列に入れる（2026-11-03 ユーザー確認。アタック側と同じ）
import { instKind } from "../../../shared/rules"
import type { CardInstance, EventBurstCheck, GameState, PlayerId, ResumeFrame, TriggerRecollect } from "../type"
import { findCombatant } from "../../../shared/rules/tenshin"
import { fieldInstanceIdsOf, findBattler, getCard, opponentOf, pushResumeFrames, recollectNewTriggers, resolveInOrder } from "./GameState"
import {
    battleOpponentConditionedOnBattleStartIds,
    eventBurstsFrame,
    fireEventBursts,
    fireFieldEventTriggers,
    fireTrigger,
    hasFunsaiOnBlock,
    instColors,
    resolveFunsai,
} from "./EffectModules"
import { exhaustedEvents } from "./state/exhaust"
import { handSwapOnEventItems } from "./keywords/kansou"

// 収集モードで fireTrigger／fireFieldEventTriggers が積む1件。run は非対話時にその場で解決する用、
// frame は解決順を聞いたあと／中断したときに残りを再開スタックへ積む用
export type CollectedTrigger = {
    key: string
    // 「出た効果」の識別子（発生源の instanceId と効果エントリ id の組）。アタック時・ブロック時の
    // 集め直し（#1090）で、一度出た効果を二度出さないために使う。key はカード単位なので別に持つ
    firedKey?: string
    // 発生源の instanceId（合体中のブレイヴの効果はブレイヴ自身）。集め直しで「宣言時点で
    // フィールドにあったカードか」を見るために使う（#1090）
    sourceInstanceId?: string
    label: string
    frame: ResumeFrame
    run: () => void
    skip?: () => boolean
    // 疲労の出来事（Q22561：同時に何体疲労しても「疲労したとき」は1回）で、同じ効果エントリぶんを
    // 1つの派生の束に1項目だけ残すための鍵。holdDerived が重複を見て捨てる（oncePerSimultaneousExhaust の効果だけ付ける）
    mergeKey?: string
    subjectIds?: string[] // mergeKey で束ねるとき、捨てる項目の主語を残す項目の eventTargets へ足す（derivedSettle.holdDerived）
    lateLevel?: true // 集めた時点で Lv だけが足りなかった項目。取り出す時点でまだ足りなければログ無しで落とす（derivedSettle.takeLane）
}

// ブロック宣言の列に入る効果を集める（解決はしない）。宣言時だけでなく、列を1つ解決するたびの
// 集め直し（#1090）でも同じものを呼ぶ。バースト判定は宣言時に1回だけなので、checks を渡した
// ときだけ判定材料も一緒に積む（集め直しでは渡さない）
// directed：指定アタック（resolveDirectedBlock）経由のブロック確定。この場合アタッカーの
// 『バトル時』は resolveDirectedBlock が確定後に全件発火するため、ここではbattleOpponentMatches条件付きを発火しない
// exhausted：ブロック宣言で疲労した pid のスピリット（追加ブロッカーを含む）
export function collectBlockTriggers(
    state: GameState,
    pid: PlayerId,
    blocker: CardInstance | undefined,
    instanceId: string,
    directed = false,
    exhausted: CardInstance[] = [],
    checks?: EventBurstCheck[],
    coBlocker?: CardInstance | undefined, // 【連刃】の2体目
    coBlockerInstanceId?: string,
): CollectedTrigger[] {
    const battle = state.battle
    if (!battle) return []
    const items: CollectedTrigger[] = []
    const attackerId = battle.attackerInstanceId
    for (const inst of exhausted) {
        const colors = instColors(inst)
        for (const ev of exhaustedEvents(pid, inst, { kind: "declaration", actorPid: pid })) {
            fireFieldEventTriggers(state, ev.pid, ev.event, { pid, inst }, colors, undefined, undefined, ev.info, undefined, undefined, undefined, undefined, items)
            checks?.push({ pid: ev.pid, event: ev.event, subject: { pid, cardId: inst.cardId }, colors, info: ev.info })
        }
    }
    const fieldEvent = (
        firePid: PlayerId,
        event: "ownSpiritDeclaredBlock" | "anySpiritDeclaredBlock" | "ownSpiritBlocked",
        self: CardInstance,
        selfPid: PlayerId,
        targetId: string,
    ) => {
        fireFieldEventTriggers(state, firePid, event, { pid: selfPid, inst: self }, instColors(self), targetId, undefined, undefined, undefined, undefined, undefined, undefined, items)
        checks?.push({ pid: firePid, event, subject: { pid: selfPid, cardId: self.cardId }, colors: instColors(self), targetInstanceId: targetId })
    }
    // ブロッカー側の『ブロック時』『バトル時』「ブロックしたとき」は、【連刃】では2体とも同時に集める（Q937）
    const blockers = [blocker, coBlocker].filter((b): b is CardInstance => b !== undefined)
    for (const blocker of blockers) {
        items.push(...handSwapOnEventItems(state, pid, blocker, "ownSpiritAttackOrBlock"))
        fireTrigger(state, pid, blocker, "onBlock", undefined, attackerId, undefined, undefined, undefined, undefined, items)
        fieldEvent(pid, "ownSpiritDeclaredBlock", blocker, pid, attackerId)
        fieldEvent(pid, "anySpiritDeclaredBlock", blocker, pid, attackerId)
        fieldEvent(opponentOf(pid), "anySpiritDeclaredBlock", blocker, pid, attackerId)
        fireTrigger(state, pid, blocker, "onBattleStart", "blocker", attackerId, undefined, undefined, undefined, undefined, items)
        // 自分のアルティメットがバトルしたとき（BS24-053）。ブロック側も『バトル時』と同じ地点で発火する
        if (instKind(blocker) === "ultimate") {
            fireFieldEventTriggers(state, pid, "ownUltimateBattled", { pid, inst: blocker }, instColors(blocker), undefined, undefined, undefined, undefined, undefined, undefined, undefined, items)
        }
        if (hasFunsaiOnBlock(state, pid)) {
            items.push({
                key: `funsaiOnBlock:${pid}`,
                firedKey: `funsaiOnBlock:${pid}:${blocker.instanceId}`,
                sourceInstanceId: blocker.instanceId,
                label: `${state.players[pid].name}の【粉砕】`,
                frame: { kind: "action", selfInstanceId: blocker.instanceId, action: { type: "funsaiOnBlock" }, actorPid: pid },
                run: () => resolveFunsai(state, pid, blocker),
            })
        }
    }
    const blockerIds = [instanceId, ...(coBlockerInstanceId !== undefined ? [coBlockerInstanceId] : [])]
    const attackerPid = state.turnPlayer // 強制ブロックではブロッカーの持ち主(pid)＝アタッカー側なので opponentOf(pid) は使えない
    const attacker = findCombatant(state.players[attackerPid], attackerId)
    // アタッカーの『このスピリットのバトル時』のうちバトル相手を条件に持つもの
    // （condition.battleOpponentMatches）は、アタック宣言の時点ではブロッカーがまだ
    // 決まっていないため条件不成立で見送られている。ブロックが確定したこの時点で
    // 改めて発火する（PX14 戦皇ゴッドスレイヤー・ドラゴン「名前に『神』を持つ相手の
    // スピリットとバトルしているとき BP+5000」）。無条件の『バトル時』はアタック宣言時に
    // すでに発火済みなので、ここでは条件付きだけを onlyEffectIds で絞って発火する
    if (!directed && !state.winner && attacker) {
        const conditionedIds = battleOpponentConditionedOnBattleStartIds(state, attackerPid, attacker)
        if (conditionedIds.length > 0) {
            fireTrigger(state, attackerPid, attacker, "onBattleStart", "attacker", instanceId, undefined, undefined, undefined, conditionedIds, items)
        }
    }
    if (attacker) {
        // アタッカー側の「ブロックされたとき」は【連刃】でも1回のアタックで1回だけ（仮。PR の未決欄）。
        // partnerFilter はブロッカーのどちらか1体が合えば集める（CP01-1）
        const seen = new Set<string>()
        for (const blockerId of blockerIds) {
            const tmp: CollectedTrigger[] = []
            fireTrigger(state, attackerPid, attacker, "onBlocked", "attacker", blockerId, undefined, undefined, undefined, undefined, tmp, undefined, undefined, undefined, undefined, undefined, undefined, directed)
            for (const item of tmp) {
                const key = item.firedKey ?? item.key
                if (seen.has(key)) continue
                seen.add(key)
                items.push(item)
            }
        }
        const seenField = new Set<string>()
        for (const blockerId of blockerIds) {
            const tmp: CollectedTrigger[] = []
            const tmpChecks: EventBurstCheck[] = []
            fireFieldEventTriggers(state, attackerPid, "ownSpiritBlocked", { pid: attackerPid, inst: attacker }, instColors(attacker), blockerId, undefined, undefined, undefined, undefined, undefined, undefined, tmp)
            tmpChecks.push({ pid: attackerPid, event: "ownSpiritBlocked", subject: { pid: attackerPid, cardId: attacker.cardId }, colors: instColors(attacker), targetInstanceId: blockerId })
            let added = false
            for (const item of tmp) {
                const key = item.firedKey ?? item.key
                if (seenField.has(key)) continue
                seenField.add(key)
                items.push(item)
                added = true
            }
            if (added || blockerId === blockerIds[0]) checks?.push(...tmpChecks)
        }
    }
    return items
}

// 非対話（テスト・AI）では収集順＝従来の発火順で解決する（ブロッカーの疲労による誘発が先頭）。
export function resolveBlockDeclared(
    state: GameState,
    pid: PlayerId,
    blocker: CardInstance | undefined,
    instanceId: string,
    directed = false,
    exhausted: CardInstance[] = [],
    coBlocker?: CardInstance | undefined,
    coBlockerInstanceId?: string,
): void {
    const battle = state.battle
    if (!battle) return
    const checks: EventBurstCheck[] = []
    const items = collectBlockTriggers(state, pid, blocker, instanceId, directed, exhausted, checks, coBlocker, coBlockerInstanceId)
    // 1つ解決するたびに集め直す（#1090）。すでに出た効果は firedKeys で二度出さず、
    // 宣言時点でフィールドに無かったカードの効果は足さない
    const recollect: TriggerRecollect = {
        kind: "block",
        attackerPid: state.turnPlayer,
        attackerInstanceId: battle.attackerInstanceId,
        blockerPid: pid,
        ...(blocker !== undefined ? { blockerInstanceId: blocker.instanceId } : {}),
        blockerInstanceIds: [instanceId, ...(coBlockerInstanceId !== undefined ? [coBlockerInstanceId] : [])],
        directed,
        exhaustedInstanceIds: exhausted.map((x) => x.instanceId),
        firedKeys: items.flatMap((i) => (i.firedKey !== undefined ? [i.firedKey] : [])),
        presentAtDeclare: presentAtDeclare(state),
    }
    resolveInOrder(state, items, {
        skip: (i) => i.skip?.() === true,
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: {
            pid: state.turnPlayer,
            label: (i) => i.label,
            key: (i) => i.key,
        },
        recollect: { data: recollect, collectNew: () => recollectNewTriggers(state, recollect) },
    })
    if (state.winner || !state.battle) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [eventBurstsFrame(state, checks)])
        return
    }
    fireEventBursts(state, checks)
}

// 宣言の時点でフィールドにあった instanceId（両プレイヤー。合体中のブレイヴはブレイヴ自身、
// 場のマジックも含む）。集め直しで足してよい発生源の範囲（#1090）
export function presentAtDeclare(state: GameState): string[] {
    return (["p1", "p2"] as PlayerId[]).flatMap((pid) => [
        ...fieldInstanceIdsOf(state, pid),
    ])
}
