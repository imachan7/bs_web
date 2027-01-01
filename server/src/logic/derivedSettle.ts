// 効果の中で待機に入った破壊・消滅・戻す待機の出口（docs/design/DERIVED_AFTER_EFFECT.md §8）。
// 効果の一番外側の出口（EffectModules.resolveAction）と、区切りの action settleDerived から呼ぶ。
// 誘発の収集・列の解決・確定・破壊後バーストはここから始まる。効果の外の破壊（バトル・維持コア割れ・召喚の支払いなど）はここを通らない
import { finishMagicsWaitingFor } from "./magic/inUse"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { ActionHandler } from "./actions/types"
import type { EffectAction, GameState, PlayerId, ResumeFrame } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import { zeroCounterFrameSkipped } from "./zeroCounter"
import { levelMet } from "./levelRecheck"
import { pushResumeFrames, resolveInOrder, setWaitingEvent } from "./GameState"
import { runActionFrame } from "./choice"
import type { DestroyEntry } from "./removal"
import { collectNexusDestructionItems, commitOrDefer, commitPendingDestruction, driveNexusDestruction, grantedFamilies, resumeDestroyNexusCommit, runDestroyQueue } from "./removal"
import { flushBounces } from "./bounce"
import { askNextPickMany } from "./revivePickMany"
import { collectBraveDestroyItems, resumeBraveDestroy } from "./brave"
import { currentRecordScope, newRecordScope, recordDestroyedCount, recordDestroyedLevel, recordDestroyedSymbols } from "./record"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { randomId } from "../../../shared/randomId"
import { battlers } from "../../../shared/rules"
import { consumeEffectDrawTwoTriggers } from "./effectDrawStreak"

type DestroyBatchFrame = Extract<ResumeFrame, { kind: "destroyBatch" }>
const PIDS: PlayerId[] = ["p1", "p2"]

// この効果の続きがまだ再開スタックに残っているか（残っているあいだは効果が終わっていない）
export function hasPendingFramesOfEffect(state: GameState, effectId: string): boolean {
    return state.resumeStack.some(
        (f) =>
            (f.kind === "action" && f.effectId === effectId) ||
            (f.kind === "burstFinish" && !f.trashReturnOnly && f.settleEffectId === effectId) ||
            (f.kind === "destroyBatch" && f.context?.effectId === effectId) ||
            (f.kind === "kagemushaStep" && f.effectId === effectId) ||
            (f.kind === "coreRemoveRedirectStep" && f.resume.effectId === effectId),
    )
}

// どれかの効果の続きがまだ再開スタックに残っているか。resolveAction の外で再開される破壊の確定
// （destroyBatch／destroyCommit フレーム）では currentEffectSource が立たないため、こちらで
// 「まだ効果の途中か」を見る（#885）。action フレームは pushResumeFrames が解決中だった効果の id を
// 写す。destroyBatch フレームは中断した破壊そのものが効果の続きなので、context の effectId を見る
export function hasPendingEffectFrames(state: GameState): boolean {
    return state.resumeStack.some(
        (f) =>
            (f.kind === "action" && f.effectId !== undefined) ||
            (f.kind === "burstFinish" && !f.trashReturnOnly && f.settleEffectId !== undefined) ||
            (f.kind === "destroyBatch" && f.context?.effectId !== undefined) ||
            (f.kind === "kagemushaStep" && f.effectId !== undefined) ||
            (f.kind === "coreRemoveRedirectStep" && f.resume.effectId !== undefined),
    )
}

// 待機に effectId が残っているカードの id を全部（安全網。resolveAction を通らなかった経路の取りこぼしを拾う）
export function pendingEffectIds(state: GameState): string[] {
    const ids = new Set<string>()
    for (const pid of PIDS) {
        const f = state.players[pid].field
        for (const inst of [...f.spirits, ...nexusInstances(state.players[pid]), ...f.combinedBraves]) {
            const w = inst.waiting
            if ((w?.kind === "destroy" || w?.kind === "vanish") && w.effectId !== undefined) ids.add(w.effectId)
        }
    }
    for (const d of state.derivedItems ?? []) ids.add(d.effectId)
    // 最後の確認を断って終わった効果は出口を通らない。引いた枚数の集計もここで締める（BS22-009 のもう1度）
    for (const id of Object.keys(state.effectDrawStreak ?? {})) ids.add(id)
    return [...ids]
}

// この効果から派生して settleDerived が解決する項目・待機があるか（Q5582 の提示判定に使う）
export function hasDerivedForEffect(state: GameState, effectId: string): boolean {
    if (state.derivedItems?.some((d) => d.effectId === effectId && d.items.length > 0)) return true
    if ((state.effectDrawStreak?.[effectId]?.reachedTwoBy.length ?? 0) > 0) return true
    for (const pid of PIDS) {
        const f = state.players[pid].field
        for (const inst of [...battlers(state.players[pid]), ...nexusInstances(state.players[pid]), ...f.combinedBraves]) {
            const w = inst.waiting
            if ((w?.kind === "destroy" || w?.kind === "vanish") && w.effectId === effectId) return true
        }
        for (const inst of [...battlers(state.players[pid]), ...nexusInstances(state.players[pid])]) {
            if (inst.waiting?.kind === "return" && inst.waiting.resolving !== true) return true
        }
    }
    return false
}

// 効果の中で起きたら、出来事の時点で誘発を集めて効果の出口まで遅らせる出来事（待機を持たない出来事。DERIVED_AFTER_EFFECT §10）。
// 破壊・戻すは別の経路なので入れない。召喚は fireSummonSequence が自分の『召喚時』と一緒に積む
const HELD_EVENTS = new Set<string>([
    "ownSpiritExhausted", "anySpiritExhausted", "ownNexusExhausted", "ownBofuExhausted", "opponentSpiritExhaustedByOwnSpiritEffect",
    "onRefreshed", "ownSpiritRefreshed", "anySpiritRefreshed", "ownGrandwalkerRefreshed",
    "opponentDrew", "opponentDrewByEffect", "ownDrew", "opponentHandAdded", "anyHandAdded", "opponentHandReduced", "ownHandDiscardedOrPlacedToTegamotoOrTrash",
    "opponentCorePlaced", "coresGainedFromVoid", "lifeCorePlaced", "ownSeimeiLifeCharged", "opponentLifeCoreFromVoid",
    "opponentSpiritCoresEmptied", "ownSpiritCoresRemovedByOpponent", "opponentSpiritCoresToReserve",
    "ownLifeLost", "ownLifeDamaged", "opponentLifeLost", "onLifeReduced", "ownChimeiMilled", "ownSpiritReducedLife",
    "opponentDeckMilled", "ownDeckMilled", "ownDeckMillPrevented", "ownUltimateDeckMilledMagic",
    "ownSpiritSummoned", "anySpiritSummoned", "anyBraveSummoned", "anySpiritCombined", "ownEffectOpenedDeck",
    "ownBurstSet", "ownBurstDiscardedByOpponent", "ownTensho", "soulCorePlaced", "onTenshoTarget", "ownUTriggerHit", "ownUTriggerGuarded", "ownUTriggered", "opponentUTriggerPlaced", "ownNexusDeployed", "onDeploy", "ownOraclePlaced", "anyGrandwalkerSkill", "anyChangeResolved", "ownTenshin", "ownKeywordActivated", "ownKeywordResolved", "ownHyohekiUsed", "ownBunshinPlaced", "ownCountIncreased", "ownFlipped", "onFlip",
])

// 効果の中なら、いま解決している効果の id（効果の外・勝敗決定後は undefined ＝その場で解決する）
export function heldEffectId(state: GameState): string | undefined {
    return state.winner ? undefined : state.currentEffectSource?.effectId
}

// 遅らせる出来事なら、それを起こした効果の id
export function derivedHoldId(state: GameState, event: string): string | undefined {
    return HELD_EVENTS.has(event) ? heldEffectId(state) : undefined
}

export function holdDerived(state: GameState, effectId: string, items: CollectedTrigger[]): void {
    holdInLane(state, effectId, items, "derived")
}

// 効果の解決中に起きたが、効果が終わったとき派生する効果より先に解決するもの（BS41-069「ただちに召喚できる」。Q1156・#2147）。
// 効果の途中では割り込まず、出口（settleDerived）で派生の列より先に解決する
export function holdBeforeDerived(state: GameState, effectId: string, items: CollectedTrigger[]): void {
    holdInLane(state, effectId, items, "beforeDerived")
}

function holdInLane(state: GameState, effectId: string, items: CollectedTrigger[], lane: "beforeDerived" | "derived"): void {
    const frames = items.map((i) => {
        if (i.frame.kind !== "action") throw new Error(`派生の項目が action フレームでない: ${i.frame.kind}`)
        return { lane, key: i.key, label: i.label, frame: i.frame, ...(i.mergeKey !== undefined ? { mergeKey: i.mergeKey } : {}), ...(i.subjectIds !== undefined ? { subjectIds: i.subjectIds } : {}), ...(i.lateLevel === true ? { lateLevel: true as const } : {}) }
    })
    if (frames.length === 0) return
    const list = (state.derivedItems ??= [])
    const slot = list.find((d) => d.effectId === effectId)
    // 疲労の出来事の mergeKey（Q22561）：同じ効果の解決の束の中で、同じ効果エントリの項目は1つだけ残す
    const target = slot ?? { effectId, items: [] }
    if (!slot) list.push(target)
    const seen = new Set(target.items.map((x) => x.mergeKey).filter((k) => k !== undefined))
    for (const f of frames) {
        if (f.mergeKey !== undefined && seen.has(f.mergeKey)) {
            const kept = target.items.find((x) => x.mergeKey === f.mergeKey)
            if (kept?.frame.kind === "action" && f.frame.kind === "action" && kept.frame.action.type === "zeroCounterWindow" && f.frame.action.type === "zeroCounterWindow") {
                kept.frame = { ...kept.frame, action: { ...kept.frame.action, subjects: [...kept.frame.action.subjects, ...f.frame.action.subjects] } }
                continue
            }
            if (kept?.subjectIds !== undefined && f.subjectIds !== undefined) {
                const ids = [...new Set([...kept.subjectIds, ...f.subjectIds])]
                kept.frame = { ...kept.frame, action: widenEventTargets(kept.frame.action, kept.subjectIds, ids) }
                kept.subjectIds = ids
            }
            continue
        }
        if (f.mergeKey !== undefined) seen.add(f.mergeKey)
        target.items.push(f)
    }
}

// 効果の外のコスト支払いで起きた消滅の誘発を積む列の id。召喚なら召喚時効果と同じ列に並べ（Q22616・Q20428）、
// マジックなら使用中の番号に付け替えて、効果を発揮した後に解決する（Q22617・Q20429）。それ以外の支払いは行動の終わりに settleAllDerived が流す
export const COST_PAYMENT = "cost"
const magicCostId = (state: GameState): string => `${COST_PAYMENT}:${state.magicsInUse?.length ?? 0}`

export function claimCostForMagic(state: GameState): void {
    const slot = state.derivedItems?.find((d) => d.effectId === COST_PAYMENT)
    if (slot) slot.effectId = magicCostId(state)
}

export function settleMagicCost(state: GameState): void {
    if (state.derivedItems?.some((d) => d.effectId === magicCostId(state))) settleDerived(state, magicCostId(state))
}

export function takeCostItems(state: GameState): CollectedTrigger[] {
    return takeDerived(state, COST_PAYMENT).items
}

// 指定した列の項目だけを取り出す。もう一方の列は預けたまま残す（beforeDerived の解決で選択待ちになったら、
// 派生の列は答えの後の settleDerived で取り出す）
function takeLane(state: GameState, effectId: string, lane: "beforeDerived" | "derived"): { items: CollectedTrigger[] } {
    const list = state.derivedItems
    const i = list?.findIndex((d) => d.effectId === effectId) ?? -1
    if (!list || i < 0) return { items: [] }
    const slot = list[i]!
    // 集めた時点で Lv だけが足りなかった項目は、取り出す時点でも足りなければログを出さずに落とす
    // （働かない効果を解決順の画面に並べない・出来事のたびに「発揮しなかった」ログを出さない。#2415 レビュー）
    const taken = slot.items.filter((x) => x.lane === lane && !(x.lateLevel === true && x.frame.levelRecheck !== undefined && !levelMet(state, x.frame.levelRecheck)))
    slot.items = slot.items.filter((x) => x.lane !== lane)
    if (slot.items.length === 0) list.splice(i, 1)
    if (list.length === 0) delete state.derivedItems
    const items: CollectedTrigger[] = taken.map((x) => ({
        key: x.key,
        label: x.label,
        frame: x.frame,
        skip: () => zeroCounterFrameSkipped(state, x.frame.action),
        run: () => {
            runActionFrame(state, x.frame.actorPid ?? state.turnPlayer, x.frame)
            setWaitingEvent(state, undefined)
        },
    }))
    return { items }
}

function takeDerived(state: GameState, effectId: string): { items: CollectedTrigger[] } {
    return takeLane(state, effectId, "derived")
}

// 破壊の列が無い効果の派生：派生だけで1本の列にして、列の後にイベントバースト
function settleDerivedOnly(state: GameState, derived: { items: CollectedTrigger[] }): void {
    resolveInOrder(state, derived.items, {
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
}

export function settleAllDerived(state: GameState): void {
    for (const id of pendingEffectIds(state)) {
        if (state.pendingChoice) return
        // 安全網：ここに残っている効果は解決済み（出口で settleDerived を見送られた分）なので、
        // 確定の直後の分離も行う（settleDerived の separateAfterCommit と同じ意味）
        settleDerived(state, id, undefined, true)
    }
    if (!state.pendingChoice) flushBounces(state)
}

// 戻り値は、列を解決し終えて実際にトラッシュに置かれたスピリットの数（列が選択待ちで止まったときは 0。区切りの後の数え直しは未対応）
// recordTo：区切りの action から呼ぶとき、列で確定した数を書く元の効果の記録の枠
// separateAfterCommit：効果の出口からの列のとき true。破壊の確定の直後に合体条件・合体数上限の分離を行う
// （#885・imachan7 回答 2026-12-09）。区切りの action（効果の途中）からは立てない：
// 確定で条件が崩れても、効果の出口の分離（resolveAction・runMagicActions）が受け持つ
export function settleDerived(state: GameState, effectId: string, recordTo?: string, separateAfterCommit = false): number {
    // 列で解決される効果は元の効果とは別の効果。元の効果の記録（破壊した数・動かしたカード）に混ぜない
    const prevScope = state.recordScope
    state.recordScope = newRecordScope()
    try {
        const n = settleAll(state, effectId, recordTo, separateAfterCommit)
        finishMagicsWaitingFor(state, effectId) // この効果の中で使ったマジックの片付けを、派生の解決（《転醒》の選択）まで待たせていた分
        return n
    } finally {
        // 選択待ちで止まったときは suspend が枠を控えているので、ここで戻してよい
        if (prevScope !== undefined) state.recordScope = prevScope
        else delete state.recordScope
    }
}

// 分離の確認が立った効果の出口で、その効果の派生を答えの後に解決するためのフレームを積む
// （PR #886 レビュー指摘。出口で settleDerived が見送られた分を、他の続きより先に取り戻す）。
// 分離の確認は suspend 経由で立つため suspend が resumeInsertAt を 0 に戻しており、
// ここで積んだフレームは再開スタックの先頭に入る。フレーム自身の出口では分離が再度走るが、
// すでに分離済みなら何もしない。派生の解決で新たに別ブレイヴの条件が崩れた場合、確認が立って
// 空のフレームがもう1つ積まれることがあるが、分離は1体ずつ進み有限で終わるため無害で、
// その後の settleDerived は空振りする
export function pushSettleDerivedAfterSeparation(state: GameState, effectId: string, actorPid: PlayerId): void {
    pushResumeFrames(state, [
        {
            kind: "action",
            selfInstanceId: null,
            actorPid,
            action: { type: "settleDerived", separateAfterCommit: true },
            effectId,
        },
    ])
}

function settleAll(state: GameState, effectId: string, recordTo?: string, separateAfterCommit = false): number {
    // 「派生より先」の列（BS41-069。Q1156・#2147）を、派生の列より先に解決する。
    // 選択待ちになったら、残りの派生は答えの後にこの続き（settleDerived のフレーム）で解決する。
    // フレームは resolveInOrder が積んだ残りの項目の後ろに入る（pushResumeFrames の挿入位置が進んでいるため）
    for (;;) {
        const before = takeLane(state, effectId, "beforeDerived")
        if (before.items.length === 0 || state.winner) break
        resolveInOrder(state, before.items, {
            skip: (i) => i.skip?.() === true,
            resolve: (i) => i.run(),
            frame: (i) => i.frame,
            askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
        })
        if (state.pendingChoice && !state.winner) {
            pushResumeFrames(state, [
                {
                    kind: "action",
                    selfInstanceId: null,
                    actorPid: state.turnPlayer,
                    action: { type: "settleDerived", ...(separateAfterCommit ? { separateAfterCommit: true } : {}) },
                    effectId,
                    ...(recordTo !== undefined ? { recordScope: recordTo } : {}),
                },
            ])
            return 0
        }
        if (state.pendingChoice) break
    }
    const derived = takeDerived(state, effectId)
    if (separateAfterCommit) consumeEffectDrawTwoTriggers(state, effectId, derived.items)
    if (state.winner) derived.items.length = 0
    const entries = collectSpiritEntries(state, effectId)
    if (state.winner) {
        for (const e of entries.list) commitPendingDestruction(state, e.pid, e.inst)
        settleBraves(state, effectId)
        settleNexuses(state, effectId)
        return 0
    }
    // スピリット・合体中のブレイヴ・ネクサスの破壊と派生を、1本の列で解決する（2026-11-17 ユーザー決定）。
    // 確定（トラッシュに置く・「残る」の解除・破壊した側の続き・バースト）は列の後で、それぞれの今の手順のまま行う
    const items: CollectedTrigger[] = [...derived.items.splice(0)]
    const tail = collectBraveNexusItems(state, effectId, items)
    mergeCollectedByKey(state, items)
    let trashed = 0
    if (entries.list.length === 0 && tail.length === 0) {
        // 破壊が無い効果の派生は、単独の列にする
        if (items.length > 0) settleDerivedOnly(state, { items })
    } else {
        trashed = settleQueue(state, entries, items, tail, recordTo, separateAfterCommit)
        // 選択待ちで止まったときは tail を再開スタックへ預け済み。止まらなければ settleQueue が流し終えている
        if (state.pendingChoice && !state.winner) return 0
    }
    // 戻す待機：入れ子の出口ごとではなく、効果の出口でまとめて流す
    if (!state.pendingChoice) flushBounces(state)
    return state.pendingChoice ? 0 : trashed
}

function collectSpiritEntries(state: GameState, effectId: string): { list: DestroyEntry[]; pickMany: Record<string, string[]> } {
    const list: DestroyEntry[] = []
    const pickMany: Record<string, string[]> = {}
    for (const pid of PIDS) {
        for (const inst of battlers(state.players[pid])) {
            const w = inst.waiting
            if ((w?.kind !== "destroy" && w?.kind !== "vanish") || w.effectId !== effectId || w.derived === undefined) continue
            const d = w.derived
            list.push({
                pid,
                inst,
                cause: w.kind === "vanish" ? "deplete" : "destroy",
                context: d.context,
                options: d.options,
                byBattle: false,
                wasAttacker: d.wasAttacker,
                bySpiritEffect: d.bySpiritEffect,
                byOpponentEffect: d.byOpponentEffect,
                sourceInstanceId: d.sourceInstanceId,
                ...(d.byKagemushaEffect ? { byKagemushaEffect: true } : {}),
            })
            Object.assign(pickMany, d.pickMany)
            delete w.effectId
            delete w.derived
        }
    }
    return { list, pickMany }
}

// 合体中のブレイヴとネクサスの誘発を items へ集め、列の後に確定する手順（既存の再開フレーム）を返す。ブレイヴ→ネクサスの順
function collectBraveNexusItems(state: GameState, effectId: string, items: CollectedTrigger[]): ResumeFrame[] {
    const tail: ResumeFrame[] = []
    for (const pid of PIDS) {
        const events: string[] = []
        for (const b of state.players[pid].field.combinedBraves) {
            const w = b.waiting
            if (w?.kind !== "destroy" || w.effectId !== effectId) continue
            delete w.effectId
            if (!events.includes(w.event)) events.push(w.event)
        }
        for (const event of events) {
            const braves = state.players[pid].field.combinedBraves.filter((b) => b.waiting?.kind === "destroy" && b.waiting.event === event)
            collectBraveDestroyItems(state, pid, braves, items)
            tail.push({ kind: "braveDestroy", ownerPid: pid, event, phase: "commit" })
        }
    }
    for (const pid of PIDS) {
        for (const inst of [...nexusInstances(state.players[pid])]) {
            const w = inst.waiting
            if (w?.kind !== "destroy" || w.effectId !== effectId || w.nexus === undefined) continue
            const { byOpponentEffect, effectActorPid, after, suppressOwnEffects, destroyer } = w.nexus
            delete w.effectId
            delete w.nexus
            if (!isTrashWaiting(inst)) continue
            collectNexusDestructionItems(state, pid, inst, byOpponentEffect, items, suppressOwnEffects === true, effectActorPid)
            tail.push({ kind: "destroyNexusCommit", pid, instanceId: inst.instanceId, byOpponentEffect, ...(after ? { after } : {}), ...(destroyer ? { destroyer } : {}) })
        }
    }
    return tail
}

// 列の後の確定を順に行う。選択待ちが立っていたら、残りは再開スタックへ（先に積まれた列の続き・スピリットの確定より後ろに入る）
function runTail(state: GameState, tail: ResumeFrame[]): void {
    while (tail.length > 0) {
        if (state.pendingChoice && !state.winner) {
            pushResumeFrames(state, tail)
            return
        }
        const f = tail.shift()!
        if (f.kind === "braveDestroy") resumeBraveDestroy(state, f)
        else if (f.kind === "destroyNexusCommit") resumeDestroyNexusCommit(state, f)
    }
}

function settleQueue(state: GameState, collected: { list: DestroyEntry[]; pickMany: Record<string, string[]> }, items: CollectedTrigger[], tail: ResumeFrame[], recordTo?: string, separateAfterCommit = false): number {
    const entries = collected.list
    const prevGroup = state.destroyGroup
    const familiesByPid: Partial<Record<PlayerId, string[]>> = {}
    for (const e of entries) familiesByPid[e.pid] = [...new Set([...(familiesByPid[e.pid] ?? []), ...grantedFamilies(state, e.pid, e.inst)])]
    // 全員ぶんを1つの同時破壊として1本の列に並べる。「1回」は待機の出来事ごと（groupOnce の鍵に出来事が入っている）。
    // スピリットの破壊が無くネクサス・ブレイヴだけのときも自分のグループを張る。張らないと
    // 列の後の確定（flushDeferredCommits）が外側の同時破壊グループの待機中スピリットまで
    // 確定してしまい、外側の列に残った「破壊時」がガードで空振りする（クリスタニードル2体同時破壊）
    state.destroyGroup = { id: randomId(), memberIds: entries.map((e) => e.inst.instanceId), used: [], familiesByPid, ...(Object.keys(collected.pickMany).length > 0 ? { pickMany: collected.pickMany } : {}) }
    if (entries.length > 0) {
        askNextPickMany(
            state,
            entries.map((e) => ({ pid: e.pid, instanceId: e.inst.instanceId, ...(e.context ? { context: e.context } : {}) })),
        )
        for (const e of entries) commitOrDefer(state, e.pid, e.inst)
    }
    const extraSoulPids: PlayerId[] = []
    const preCommitItems: CollectedTrigger[] = []
    for (const item of items) {
        if (item.key.startsWith("handFreeSummonOnOwnSoulCoreToReserve:") && item.frame.kind === "action" && item.frame.actorPid) {
            extraSoulPids.push(item.frame.actorPid)
        } else {
            preCommitItems.push(item)
        }
    }
    const frame: DestroyBatchFrame = { kind: "destroyBatch", ownerPid: state.turnPlayer, targets: [], phase: "start", settle: true, ...(separateAfterCommit ? { separateAfterCommit: true } : {}), ...(recordTo !== undefined ? { recordTo } : {}), ...(extraSoulPids.length > 0 ? { soulToReservePids: [...new Set(extraSoulPids)] } : {}), ...(prevGroup ? { prevGroup } : {}) }
    const trashed = runDestroyQueue(state, frame, entries, { items: preCommitItems })
    runTail(state, tail)
    return trashed
}

// 勝敗決定後だけ使う、ブレイヴ・ネクサスの個別の破壊手順（通常は settleAll が1本の列にまとめる）
// 合体中のブレイヴ：出来事（event）ごとに、いままでの braveDestroy の手順へ渡す
function settleBraves(state: GameState, effectId: string): void {
    for (const pid of PIDS) {
        const events: string[] = []
        for (const b of state.players[pid].field.combinedBraves) {
            const w = b.waiting
            if (w?.kind !== "destroy" || w.effectId !== effectId) continue
            delete w.effectId
            if (!events.includes(w.event)) events.push(w.event)
        }
        for (const event of events) {
            resumeBraveDestroy(state, { kind: "braveDestroy", ownerPid: pid, event, phase: "triggers" })
            if (state.pendingChoice && !state.winner) return
        }
    }
}

// ネクサス：1体ずつ、いままでの手順（列→確定→破壊した側の続き→バースト）
function settleNexuses(state: GameState, effectId: string): void {
    for (const pid of PIDS) {
        for (const inst of [...nexusInstances(state.players[pid])]) {
            const w = inst.waiting
            if (w?.kind !== "destroy" || w.effectId !== effectId || w.nexus === undefined) continue
            const { byOpponentEffect, effectActorPid, after, suppressOwnEffects, destroyer } = w.nexus
            delete w.effectId
            delete w.nexus
            if (!isTrashWaiting(inst)) continue
            driveNexusDestruction(state, pid, inst, byOpponentEffect, after, suppressOwnEffects === true, effectActorPid, destroyer)
            if (state.pendingChoice && !state.winner) return
        }
    }
}

export const settleDerivedHandler: ActionHandler<"settleDerived"> = (ctx, action) => {
    const { state } = ctx
    const effectId = state.currentEffectSource?.effectId
    if (effectId === undefined) return
    // 列の項目は新しい効果として解決する（効果の出口と同じ。入れ子として扱うと、その派生が元の効果の最後まで待たされる）
    const saved = state.currentEffectSource
    delete state.currentEffectSource
    try {
        // 区切りの後で「この効果で破壊した数」を読む札（Q25205）のために、列で確定した数を元の効果の記録へ渡す。
        // 列が選択待ちで止まったときも、再開して確定した時点で destroyBatch の recordTo が書く。破壊が無ければ 0 のまま
        const scope = currentRecordScope(state)
        recordDestroyedCount(state, 0, scope)
        recordDestroyedSymbols(state, 0, scope)
        recordDestroyedLevel(state, 0, scope)
        settleDerived(state, effectId, scope, action.separateAfterCommit === true)
    } finally {
        if (saved !== undefined) state.currentEffectSource = saved
    }
}

// bindEventTargets が書いた instanceIn / waitingEventSubjects（from と同じ並びのもの）を ids に置き換える
export function widenEventTargets(action: EffectAction, from: string[], ids: string[]): EffectAction {
    const widen = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(widen)
        if (v === null || typeof v !== "object") return v
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
            out[k] = (k === "instanceIn" || k === "waitingEventSubjects") && Array.isArray(x) && x.length === from.length && x.every((y, i) => y === from[i]) ? ids : widen(x)
        }
        return out
    }
    return widen(action) as EffectAction
}

// collectBraveNexusItems が直接 items へ積んだ項目も、holdDerived と同じ mergeKey＋subjectIds で1項目に束ねる
export function mergeCollectedByKey(state: GameState, items: CollectedTrigger[]): void {
    const keptByKey = new Map<string, CollectedTrigger>()
    for (let i = 0; i < items.length; ) {
        const cur = items[i]!
        if (cur.mergeKey === undefined) {
            i++
            continue
        }
        const kept = keptByKey.get(cur.mergeKey)
        if (kept === undefined) {
            keptByKey.set(cur.mergeKey, cur)
            i++
            continue
        }
        if (kept.subjectIds !== undefined && cur.subjectIds !== undefined && kept.frame.kind === "action") {
            const ids = [...new Set([...kept.subjectIds, ...cur.subjectIds])]
            const { requiresPendingDestructionOf: _r, ...restFrame } = kept.frame
            const widenedFrame = { ...restFrame, action: widenEventTargets(kept.frame.action, kept.subjectIds, ids) }
            kept.frame = widenedFrame
            kept.subjectIds = ids
            kept.run = () => {
                runActionFrame(state, widenedFrame.actorPid ?? state.turnPlayer, widenedFrame)
                setWaitingEvent(state, undefined)
            }
        }
        items.splice(i, 1)
    }
}
