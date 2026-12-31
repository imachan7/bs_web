// ブロック宣言の後に誘発する効果を1つの列にして同時発揮として解決する
// （TIMING_CHART ＞３-2B・§0-3。2026-10-08 ユーザー確認：解決順はターンプレイヤーが選ぶ）。
// ブロッカーの疲労による「疲労したとき」も同じ列に入れる（2026-11-03 ユーザー確認。アタック側と同じ）
import { battleSides, instKind } from "../../../shared/rules"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { CardInstance, EffectAction, EventBurstCheck, GameState, PlayerId, ResumeFrame, TriggerRecollect } from "../type"
import { findCombatant } from "../../../shared/rules/tenshin"
import { findBattler, getCard, log, opponentOf, pushResumeFrames, recollectNewTriggers, resolveInOrder } from "./GameState"
import {
    battleOpponentConditionedOnBattleStartIds,
    eventBurstsFrame,
    fireEventBursts,
    fireFieldEventTriggers,
    fireTrigger,
    hasFunsaiOnBlock,
    instColors,
    resolveAction,
    resolveFunsai,
} from "./EffectModules"
import { exhaustedEvents, refreshSpirit } from "./state/exhaust"
import { hasKyoshuOnBlock } from "./keywords/kyoshu"
import { activeConstraintsWithSource, blockersMustBeRestedActive } from "../../../shared/rules/constraints"
import { matchesTarget, resolveSelfRelative } from "../../../shared/rules/targetFilter"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { handSwapOnEventItems } from "./keywords/kansou"
import { collectBlockRebirths } from "./rebirth"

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
    // 集めた時点で付けた「ターンに1回」等の使用記録を戻す。集め直しで捨てた項目に使う（断った効果は1回を消費しない。確定規則）
    unclaim?: () => void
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
    const { attackerPid } = battleSides(state)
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
    // 指定アタックの同時アタック（Q22997・BS49-X08・BS50-X03）：アタック宣言時は directed のため
    // onBattleStart を集めない。ブロック確定時の同じ列に、2枚目以降の『このスピリットのバトル時』も並べる
    if (directed && !state.winner) {
        for (const coId of battle.coAttackerInstanceIds ?? []) {
            const coAttacker = findCombatant(state.players[attackerPid], coId)
            if (coAttacker) {
                fireTrigger(state, attackerPid, coAttacker, "onBattleStart", "attacker", undefined, undefined, undefined, undefined, undefined, items)
            }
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
    const allBlockers = [blocker, coBlocker].filter((b): b is CardInstance => b !== undefined)
    collectBlockRebirths(state, pid, attackerPid, attacker, allBlockers, exhausted, items, `block:${instanceId}`)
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
        attackerPid: battleSides(state).attackerPid,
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

// 宣言の時点でフィールドにあった「instanceId:cardId」（両プレイヤー。合体中のブレイヴはブレイヴ自身、
// 場のマジックも含む）。集め直しで足してよい発生源の範囲（#1090）。
// 入れ替え（CB10-016・Q13851/Q13852）で同じ instanceId 上のカードが差し替わったとき、
// 入れ替わった側の『アタック時』『ブロック時』が後から発揮しないよう cardId も組で持つ
export function presentAtDeclare(state: GameState): string[] {
    return (["p1", "p2"] as PlayerId[]).flatMap((pid) => {
        const p = state.players[pid]
        return [...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p), ...p.field.combinedBraves, ...p.field.magics].map(
            (inst) => `${inst.instanceId}:${inst.cardId}`,
        )
    })
}

// ブロックを宣言したスピリットを疲労させる（TIMING_CHART.md §3「１Ｂ」→「２Ｂ」）。
// 2026-09-17 までは resolveBattle で疲労させていて、ブロック後のフラッシュの間ずっと回復状態のままだった（smoke part340）
export function exhaustDeclaredBlocker(
    state: GameState,
    defenderPid: PlayerId,
    blocker: CardInstance,
    attacker: CardInstance,
    withKyoshu: boolean,
): boolean {
    const { attackerPid } = battleSides(state)
    // ブロックのルール変更（blockersMustBeRested。BS32-018-2、Q5392）：疲労状態でブロックしたスピリットは、
    // 疲労させる代わりに回復する。ルール変更なので耐性（装甲・効果を受けない）は見ない。
    // 回復は唯一の入口 refreshSpirit を通す（重疲労は疲労へ1段戻るだけ、回復を止める印もその判定どおり）
    if (blocker.isRested && blockersMustBeRestedActive(state, defenderPid, blocker, attackerPid, attacker)) {
        refreshSpirit(state, defenderPid, blocker, "spirit")
        if (withKyoshu && hasKyoshuOnBlock(state, defenderPid)) {
            resolveAction(state, defenderPid, blocker, KYOSHU_PAY)
        }
        return false
    }
    // 発生源つきで取るのは、「ターンに1回」を**ネクサス1枚ごと**に数えるため（下記）
    const matched = activeConstraintsWithSource(state, defenderPid, blocker).filter(
        ({ constraint: c }) => c.type === "noRestWhenBlocking" && matchesTarget(state, attackerPid, attacker, resolveSelfRelative(c.filter, blocker)),
    )
    // 「ターンに1回」（oncePerTurn）は発生源1つにつき1回数える（同名ネクサスを2枚置けば2回使える。2026-08-24）。
    // このターン既に使った発生源の制約は数に入れない。回数制限の無い制約が同時にあるならそちらが働くので消費もしない
    const isOnce = (e: (typeof matched)[number]): boolean =>
        e.constraint.type === "noRestWhenBlocking" && e.constraint.oncePerTurn === true
    const usedIds = state.players[defenderPid].noRestWhenBlockingUsedThisTurn ?? []
    const usable = matched.filter((e) => !(isOnce(e) && usedIds.includes(e.sourceInstanceId)))
    const skipRest = usable.length > 0
    if (skipRest && usable.every(isOnce)) {
        const consumed = usable[0]
        if (consumed) state.players[defenderPid].noRestWhenBlockingUsedThisTurn = [...usedIds, consumed.sourceInstanceId]
        log(state, `${getCard(blocker.cardId).name}はブロックしても疲労しない（ターンに1回）。`)
    }
    // 「疲労したとき」はブロック宣言の同時発揮の列で解決するので、exhaustSpirit を通さず立てる（アタッカーと同じ。2026-11-03 ユーザー確認）
    const exhausted = !skipRest && !blocker.isRested && !isTrashWaiting(blocker)
    if (exhausted) blocker.isRested = true
    // 【強襲】を『このスピリットのブロック時』にも発揮させる継続付与。疲労の直後に置く（回復状態のままだと【強襲】が空振りする）。バトルしない側のブロッカーには発揮しない
    if (withKyoshu && hasKyoshuOnBlock(state, defenderPid)) {
        resolveAction(state, defenderPid, blocker, KYOSHU_PAY)
    }
    return exhausted
}

const KYOSHU_PAY: EffectAction = {
    type: "pay",
    cost: { type: "exhaust", side: "own", nexusOnly: true, count: 1 },
    then: { type: "refresh", target: "self" },
    limitByKeyword: "kyoshu",
}
