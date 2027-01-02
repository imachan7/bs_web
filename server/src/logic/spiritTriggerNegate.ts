// F52B-13（BS52-TX03(A)-3・Q23105〜Q23107）：相手のスピリットが『召喚/煌臨/転醒時』の効果を発揮するとき、
// 対象確認後・解決前に自分のスピリット1体を疲労させることで、ただちにその効果を無効にする（kind:"spiritTriggerNegate"）。
// どの効果かは fireTrigger が action に載せ（stampSpiritTriggerNegate）、
// 無効にできるネクサスがある時だけ resolveAction の入口（offerSpiritTriggerNegate）で盤面の写しを1回試す。
// 発揮する側の選択待ちが立ち、まだ盤面が変わっていなければ選び途中として本物を進め、
// 選択が済んで適用に入る直前で「無効にしますか？」を対象名つきで聞く（対象が無く何も起きない効果・条件不成立は聞かない）。
// 無効にしたときは summonEffectSources.resolved を立てないため、発揮後バーストも発動できない（Q23107）。
import type { CardInstance, CardType, Color, EffectAction, EffectDef, GameState, PaySource, PendingChoice, PlayerId, ResumeFrame } from "../type"
import { battlers, boardResistanceAgainst, coreZoneChoiceId, effectSources, instColors, instKind, matchesTarget, nexusInstances } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { noteCoverage } from "../../../shared/coverage"
import { currentLevel, findInstanceAnywhere, getCard, log, opponentOf, stampResumeFrame, suspend } from "./GameState"
import { exhaustDenial } from "./exhaustGate"
import { exhaustSpirit } from "./state/exhaust"

export type SpiritTriggerNegateKind = "onSummon" | "onKourin" | "onFlip"

export interface SpiritTriggerNegateStamp {
    trigger: SpiritTriggerNegateKind
    sourceInstanceId: string
    sourceCardId: string
    effectDefId: string
    token: string
    pickedIds?: string[]
}

type ActionFrame = Extract<ResumeFrame, { kind: "action" }>
type NegateEffect = Extract<EffectDef, { kind: "spiritTriggerNegate" }>
type Stamped = EffectAction & { spiritTriggerNegate?: SpiritTriggerNegateStamp; spiritTriggerNegateUnstamped?: EffectAction }
type NegateReplay = NonNullable<NonNullable<PendingChoice["spiritTriggerNegate"]>["replay"]>

const TRIGGER_LABELS: Record<SpiritTriggerNegateKind, string> = {
    onSummon: "召喚時",
    onKourin: "煌臨時",
    onFlip: "転醒時",
}

// 1つの『召喚/煌臨/転醒時』効果（sequence / chooseActionMode の複数段を含む）に対する無効化応答の状態。
// GameState に保持するため structuredClone（AI先読み・試走・保存/復元）でも失われず、効果の解決が終わったら消す。
function getTokenStatus(state: GameState, token: string): "negated" | "declined" | undefined {
    return state.spiritTriggerNegateByToken?.[token]
}

function setTokenStatus(state: GameState, token: string, status: "negated" | "declined"): void {
    if (!state.spiritTriggerNegateByToken) state.spiritTriggerNegateByToken = {}
    state.spiritTriggerNegateByToken[token] = status
}

export function markSpiritTriggerNegateDeclined(state: GameState, token: string): void {
    setTokenStatus(state, token, "declined")
}

// 続きのフレームや選択待ちに残っていない token の記録を GameState から掃除する
export function cleanupSpiritTriggerNegateTokens(state: GameState): void {
    const rec = state.spiritTriggerNegateByToken
    if (!rec) return
    const active = new Set<string>()
    if (state.pendingChoice?.spiritTriggerNegate?.token !== undefined) active.add(state.pendingChoice.spiritTriggerNegate.token)
    const pendingStamp = state.pendingChoice !== null ? getSpiritTriggerNegateStamp(state.pendingChoice.action) : undefined
    if (pendingStamp !== undefined) active.add(pendingStamp.token)
    for (const f of state.resumeStack) {
        if (f.kind === "action") {
            const st = getSpiritTriggerNegateStamp(f.action)
            if (st !== undefined) active.add(st.token)
        }
    }
    for (const k of Object.keys(rec)) {
        if (!active.has(k)) delete rec[k]
    }
    if (Object.keys(rec).length === 0) delete state.spiritTriggerNegateByToken
}

let nextTokenSeq = 1

export function stampSpiritTriggerNegate(
    action: EffectAction,
    stamp: Omit<SpiritTriggerNegateStamp, "token"> & { token?: string },
): EffectAction {
    const full: SpiritTriggerNegateStamp = { ...stamp, token: stamp.token ?? `stn_${nextTokenSeq++}` }
    return { ...action, spiritTriggerNegate: full, spiritTriggerNegateUnstamped: unstampSpiritTriggerNegate(action) } as Stamped
}

export function getSpiritTriggerNegateStamp(action: EffectAction): SpiritTriggerNegateStamp | undefined {
    return (action as Stamped).spiritTriggerNegate
}

export function forwardSpiritTriggerNegate(from: EffectAction, to: EffectAction): EffectAction {
    const stamp = getSpiritTriggerNegateStamp(from)
    return stamp !== undefined ? stampSpiritTriggerNegate(to, stamp) : to
}

export function forwardSpiritTriggerNegateSeq(from: EffectAction, actions: EffectAction[]): EffectAction[] {
    const stamp = getSpiritTriggerNegateStamp(from)
    return stamp !== undefined ? actions.map((a) => stampSpiritTriggerNegate(a, stamp)) : actions
}

export function unstampSpiritTriggerNegate(action: EffectAction): EffectAction {
    const stamped = action as Stamped
    if (stamped.spiritTriggerNegate === undefined) return action
    // EffectAction は種類が多く、そのまま分解すると型の計算が上限を超えるので、ただの記録として分ける
    const { spiritTriggerNegate: _s, spiritTriggerNegateUnstamped: _u, ...rest } = stamped as unknown as Record<string, unknown>
    const orig = stamped.spiritTriggerNegateUnstamped
    const a = rest
    const b = (orig ?? {}) as Record<string, unknown>
    const same = orig !== undefined && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k])
    return (same ? orig : (rest as unknown)) as EffectAction
}

interface FoundNegateSource {
    holder: PlayerId
    negSrc: CardInstance
    effect: NegateEffect
    candidates: CardInstance[]
}

function findSpiritTriggerNegateSource(state: GameState, owner: PlayerId, self: CardInstance | null, stamp: SpiritTriggerNegateStamp): FoundNegateSource | null {
    if (self === null || instKind(self) !== "spirit") return null
    const holder = opponentOf(owner)
    for (const negSrc of effectSources(state, holder)) {
        const level = currentLevel(negSrc).level
        for (const effect of getCard(negSrc.cardId).effects) {
            if (effect.kind !== "spiritTriggerNegate") continue
            if (!effect.triggers.includes(stamp.trigger)) continue
            if (!entryActive(state, holder, negSrc, effect, level)) continue
            // Q23106：相手のスピリットを対象にする効果なので、効果を受けない相手スピリットの効果は無効にできない
            if (
                boardResistanceAgainst(state, owner, self, {
                    op: "other",
                    scope: "targeted",
                    actorPid: holder,
                    sourceType: getCard(negSrc.cardId).type,
                    sourceColors: instColors(negSrc),
                    sourceInstanceId: negSrc.instanceId,
                    sourceCardId: negSrc.cardId,
                }) !== null
            ) {
                continue
            }
            const candidates = battlers(state.players[holder]).filter(
                (sp) =>
                    instKind(sp) === "spirit" &&
                    !sp.isRested &&
                    !isTrashWaiting(sp) &&
                    matchesTarget(state, holder, sp, effect.exhaustCost.filter) &&
                    exhaustDenial(state, {
                        ownerPid: holder,
                        target: sp,
                        cause: {
                            kind: "cost",
                            actorPid: holder,
                            sourceType: getCard(negSrc.cardId).type,
                            sourceInstanceId: negSrc.instanceId,
                        },
                    }) === null,
            )
            if (candidates.length === 0) continue
            return { holder, negSrc, effect, candidates }
        }
    }
    return null
}

export interface TriggerNegateSourceInfo {
    targetInstanceId: string | undefined
    sourceColors: Color[] | undefined
    sourceType: CardType | undefined
    sourceCardId: string | undefined
    sourceInstanceId: string | undefined
    paidWithSoulCore: boolean | undefined
    chosenOption: string | undefined
    chosenCardIndex: number | undefined
    paySources: PaySource[] | undefined
    chosenOrder: string[] | undefined
    paySoulCoreFromReserve: boolean | undefined
    suppressOpponentBurst: boolean | undefined
}

function allFieldInstances(state: GameState): { pid: PlayerId; inst: CardInstance }[] {
    const out: { pid: PlayerId; inst: CardInstance }[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const f = state.players[pid].field
        for (const s of f.spirits) out.push({ pid, inst: s })
        for (const u of f.ultimates) out.push({ pid, inst: u })
        for (const b of f.combinedBraves) out.push({ pid, inst: b })
        for (const n of nexusInstances(state.players[pid])) out.push({ pid, inst: n })
    }
    return out
}

function hasBoardOrEffectChange(before: GameState, after: GameState): boolean {
    if (before.winner !== after.winner || before.turn !== after.turn || before.phase !== after.phase) return true
    if (JSON.stringify(before.players) !== JSON.stringify(after.players)) return true
    if (JSON.stringify(before.timedEffects) !== JSON.stringify(after.timedEffects)) return true
    if (JSON.stringify(before.revealedCards) !== JSON.stringify(after.revealedCards)) return true
    if (JSON.stringify(before.derivedItems) !== JSON.stringify(after.derivedItems)) return true
    if (JSON.stringify(before.battle) !== JSON.stringify(after.battle)) return true
    return false
}

function removedCardIds(before: string[] | undefined, after: string[] | undefined): string[] {
    const b = before ?? []
    const a = after ?? []
    const counts = new Map<string, number>()
    for (const cid of a) counts.set(cid, (counts.get(cid) ?? 0) + 1)
    const removed: string[] = []
    for (const cid of b) {
        const n = counts.get(cid) ?? 0
        if (n > 0) counts.set(cid, n - 1)
        else removed.push(cid)
    }
    return removed
}

function describeSpreadEntry(state: GameState, id: string, count: number): string {
    const inst = findInstanceAnywhere(state, id)
    if (inst) return `${getCard(inst.cardId).name}からコア${count}個`
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        if (id === coreZoneChoiceId("reserve", pid)) return `リザーブからコア${count}個`
        if (id === coreZoneChoiceId("trash", pid)) return `トラッシュからコア${count}個`
    }
    return `コア${count}個`
}

function describeNegateTargets(
    before: GameState,
    after: GameState,
    action: EffectAction,
    stamp: SpiritTriggerNegateStamp,
    src: TriggerNegateSourceInfo,
): string {
    // 1. removeCores / takeGrandwalkerCores の配分（spreadPlan）または複数体/1体からのコア減少
    if (action.type === "removeCores" || action.type === "takeGrandwalkerCores") {
        if (action.type === "removeCores") {
            const spreadAction = action as Extract<EffectAction, { type: "removeCores" }> & { spreadPlan?: Record<string, number>; spreadRemaining?: number }
            if (spreadAction.spreadPlan !== undefined) {
                const plan: Record<string, number> = { ...spreadAction.spreadPlan }
                if (spreadAction.spreadRemaining !== undefined && src.targetInstanceId !== undefined) {
                    plan[src.targetInstanceId] = (plan[src.targetInstanceId] ?? 0) + 1
                }
                const parts = Object.entries(plan)
                    .filter(([, n]) => n > 0)
                    .map(([id, n]) => describeSpreadEntry(before, id, n))
                if (parts.length > 0) return parts.join("、")
            }
        }
        const afterMap = new Map(allFieldInstances(after).map(({ inst }) => [inst.instanceId, inst]))
        const coreParts: string[] = []
        for (const { inst: b } of allFieldInstances(before)) {
            const a = afterMap.get(b.instanceId)
            const diff = a ? b.cores - a.cores : b.cores
            if (diff > 0) coreParts.push(`${getCard(b.cardId).name}からコア${diff}個`)
        }
        if (coreParts.length > 0) return coreParts.join("、")
    }

    // 2. 明示的に選ばれた場の対象（stamp.pickedIds / action.chosenIds / action.picked / slotsChosen / targetInstanceId）
    const explicitIds: string[] = []
    const addId = (id: string | undefined | null): void => {
        if (id && !explicitIds.includes(id)) explicitIds.push(id)
    }
    for (const id of stamp.pickedIds ?? []) addId(id)
    const anyAct = action as Record<string, unknown>
    if (Array.isArray(anyAct.chosenIds)) for (const id of anyAct.chosenIds) if (typeof id === "string") addId(id)
    if (Array.isArray(anyAct.slotsChosen)) for (const id of anyAct.slotsChosen) if (typeof id === "string") addId(id)
    const picked = anyAct.picked as { ids?: string[] } | undefined
    if (Array.isArray(picked?.ids)) for (const id of picked.ids) addId(id)
    addId(src.targetInstanceId)
    const explicitNames = explicitIds
        .map((id) => findInstanceAnywhere(before, id))
        .filter((inst): inst is CardInstance => inst !== undefined)
        .map((inst) => getCard(inst.cardId).name)
    if (explicitNames.length > 0) return explicitNames.join("・")

    // 3. 手札・トラッシュ・手元・バーストから動いたカード（moveCards / summon 等）
    const movedCardNames: string[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const bp = before.players[pid]
        const ap = after.players[pid]
        for (const cid of removedCardIds(bp.trashCards, ap.trashCards)) movedCardNames.push(getCard(cid).name)
        for (const cid of removedCardIds(bp.tegamoto, ap.tegamoto)) movedCardNames.push(getCard(cid).name)
        if (bp.burst !== null && ap.burst === null) movedCardNames.push(getCard(bp.burst).name)
        if (src.chosenCardIndex !== undefined || action.type === "moveCards" || action.type === "summon") {
            for (const cid of removedCardIds(bp.hand ?? [], ap.hand ?? [])) movedCardNames.push(getCard(cid).name)
        }
    }
    if (movedCardNames.length > 0) return movedCardNames.join("・")

    // 4. 候補1体などで自動選択された場の対象（lastTargets・盤面差分・新規 timedEffects）
    const inferredIds: string[] = []
    const addInferred = (id: string | undefined): void => {
        if (id && !inferredIds.includes(id)) inferredIds.push(id)
    }
    const recorded = after.lastTargets?.[after.recordScope ?? 0] ?? []
    for (const id of recorded) addInferred(id)
    const afterMap = new Map(allFieldInstances(after).map(({ inst }) => [inst.instanceId, inst]))
    for (const { inst: b } of allFieldInstances(before)) {
        const a = afterMap.get(b.instanceId)
        if (!a) {
            addInferred(b.instanceId)
        } else if (
            a.cores !== b.cores ||
            a.isRested !== b.isRested ||
            a.heavyRested !== b.heavyRested ||
            a.cardId !== b.cardId ||
            (a.braveRefs?.length ?? 0) !== (b.braveRefs?.length ?? 0)
        ) {
            addInferred(b.instanceId)
        }
    }
    for (let i = before.timedEffects.length; i < after.timedEffects.length; i++) {
        const te = after.timedEffects[i]
        if (te && "targetInstanceId" in te && typeof te.targetInstanceId === "string") addInferred(te.targetInstanceId)
    }
    const inferredNames = inferredIds
        .map((id) => findInstanceAnywhere(before, id))
        .filter((inst): inst is CardInstance => inst !== undefined)
        .map((inst) => getCard(inst.cardId).name)
    return inferredNames.join("・")
}

function buildPrompt(negSrc: CardInstance, targetSourceCardId: string, trigger: SpiritTriggerNegateKind, targetSummary: string): string {
    const negName = getCard(negSrc.cardId).name
    const srcName = getCard(targetSourceCardId).name
    const trigLabel = TRIGGER_LABELS[trigger]
    const targetPart = targetSummary.length > 0 ? `（対象：${targetSummary}）` : ""
    return `${negName}：相手の${srcName}の『${trigLabel}』効果${targetPart}を無効にしますか？（疲労させる自分のスピリットを選択）`
}

function executeNegateNow(
    state: GameState,
    holder: PlayerId,
    negSrc: CardInstance,
    effect: NegateEffect,
    targetSourceCardId: string,
    trigger: SpiritTriggerNegateKind,
    token: string,
    costSpirit: CardInstance,
    effectId?: string,
): void {
    setTokenStatus(state, token, "negated")
    noteCoverage(effect, "spiritTriggerNegate")
    exhaustSpirit(state, holder, costSpirit, {
        kind: "cost",
        actorPid: holder,
        sourceType: getCard(negSrc.cardId).type,
        sourceInstanceId: negSrc.instanceId,
    })
    log(
        state,
        `${getCard(negSrc.cardId).name}：${getCard(costSpirit.cardId).name}を疲労させ、相手の${getCard(targetSourceCardId).name}の『${TRIGGER_LABELS[trigger]}』効果を無効にした。`,
    )
    if (effectId !== undefined) {
        state.resumeStack = state.resumeStack.filter((f) => !("effectId" in f && f.effectId === effectId))
    }
}

export function applySpiritTriggerNegate(
    state: GameState,
    holder: PlayerId,
    payload: NonNullable<PendingChoice["spiritTriggerNegate"]>,
    chosenInstanceId: string,
): void {
    const costSpirit = battlers(state.players[holder]).find((sp) => sp.instanceId === chosenInstanceId)
    const negSrc = findInstanceAnywhere(state, payload.negateSourceInstanceId)
    if (!costSpirit || !negSrc) return
    const effect = getCard(payload.negateSourceCardId).effects.find((e): e is NegateEffect => e.kind === "spiritTriggerNegate" && e.id === payload.negateEffectId)
    if (!effect) return
    executeNegateNow(state, holder, negSrc, effect, payload.targetSourceCardId, payload.trigger, payload.token, costSpirit, payload.effectId)
    if (state.pendingChoice === null) cleanupSpiritTriggerNegateTokens(state)
}

function buildReplay(src: TriggerNegateSourceInfo): NegateReplay | undefined {
    const replay: NegateReplay = {
        ...(src.chosenOption !== undefined ? { chosenOption: src.chosenOption } : {}),
        ...(src.chosenCardIndex !== undefined ? { chosenCardIndex: src.chosenCardIndex } : {}),
        ...(src.paySources !== undefined ? { paySources: src.paySources } : {}),
        ...(src.chosenOrder !== undefined ? { chosenOrder: src.chosenOrder } : {}),
        ...(src.paySoulCoreFromReserve !== undefined ? { paySoulCoreFromReserve: src.paySoulCoreFromReserve } : {}),
        ...(src.suppressOpponentBurst !== undefined ? { suppressOpponentBurst: src.suppressOpponentBurst } : {}),
    }
    return Object.keys(replay).length > 0 ? replay : undefined
}

// resolveAction の入口で呼ぶ。
// 戻り値：null＝無効化した、または確認待ちを立てたので解決を止める。EffectAction＝このまま解決を続ける
export function offerSpiritTriggerNegate(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    stamped: EffectAction,
    src: TriggerNegateSourceInfo,
    runProbe: (probeState: GameState, probeSelf: CardInstance | null, probeAction: EffectAction) => void,
): EffectAction | null {
    const stamp = getSpiritTriggerNegateStamp(stamped)
    if (stamp === undefined) return stamped

    // 同じ効果（複数段の sequence 等）がすでに無効化／見送り済みなら再確認しない
    const status = getTokenStatus(state, stamp.token)
    if (status === "negated") return null
    if (status === "declined") return unstampSpiritTriggerNegate(stamped)

    const found = findSpiritTriggerNegateSource(state, owner, self, stamp)
    if (found === null || self === null) return unstampSpiritTriggerNegate(stamped)

    // 入れ物（if / suppressOpponentBurst / sequence / chooseActionMode）は中の枝へ印を運ぶ
    if (stamped.type === "if" || stamped.type === "suppressOpponentBurst" || stamped.type === "sequence" || stamped.type === "chooseActionMode") {
        return stamped
    }

    // removeCores(spread) は選ぶ途中で盤面を変えないよう配分宣言経路（resolveDeclaredSpread）へ寄せる
    let prepared: Stamped = stamped
    if (
        state.interactiveTargets &&
        stamped.type === "removeCores" &&
        stamped.target === "spread" &&
        stamped.declareBeforeRedirect !== true
    ) {
        prepared = stampSpiritTriggerNegate({ ...unstampSpiritTriggerNegate(stamped), declareBeforeRedirect: true } as EffectAction, stamp)
    }

    const unstamped = unstampSpiritTriggerNegate(prepared)

    // 盤面の写しで1回試走する：発揮側の選択待ちが立ち、まだ盤面が変わっていないなら選び途中として本物を進める
    const probe = structuredClone(state)
    const probeSelf = findInstanceAnywhere(probe, self.instanceId) ?? null
    runProbe(probe, probeSelf, unstamped)

    const ownerStillChoosing = probe.pendingChoice !== null && probe.pendingChoice.pid === owner
    const mutated = hasBoardOrEffectChange(state, probe)
    const opponentPrompted = probe.pendingChoice !== null && probe.pendingChoice.pid !== owner

    if (ownerStillChoosing && !mutated) {
        // 途中で選んだ対象（スピリット・ブレイヴ・ネクサス等）を印へ控え、本物の選択を進める
        const isSpreadCoreAction =
            (prepared.type === "removeCores" && prepared.target === "spread") ||
            (prepared.type === "takeGrandwalkerCores" && prepared.share === "spread")
        if (src.targetInstanceId !== undefined && !isSpreadCoreAction) {
            const nextPicked = stamp.pickedIds?.includes(src.targetInstanceId)
                ? stamp.pickedIds
                : [...(stamp.pickedIds ?? []), src.targetInstanceId]
            return stampSpiritTriggerNegate(unstamped, { ...stamp, pickedIds: nextPicked })
        }
        return prepared
    }

    // 対象が0件・条件不成立・コスト支払い不可などで何も起きない効果は聞かない
    if (!mutated && !opponentPrompted) {
        return unstamped
    }

    const effectId = state.currentEffectSource?.effectId ?? state.resumeEffectId
    if (!state.interactiveTargets) {
        executeNegateNow(state, found.holder, found.negSrc, found.effect, stamp.sourceCardId, stamp.trigger, stamp.token, found.candidates[0]!, effectId)
        return null
    }

    const targetSummary = describeNegateTargets(state, probe, unstamped, stamp, src)
    const original: ActionFrame = {
        kind: "action",
        selfInstanceId: self.instanceId,
        actorPid: owner,
        action: unstamped,
        ...(src.targetInstanceId !== undefined ? { targetInstanceId: src.targetInstanceId } : {}),
        ...(src.sourceColors !== undefined ? { sourceColors: src.sourceColors, sourceColorsBound: true as const } : {}),
        ...(src.sourceType !== undefined ? { sourceType: src.sourceType } : {}),
        ...(src.sourceCardId !== undefined ? { sourceCardId: src.sourceCardId } : {}),
        ...(src.sourceInstanceId !== undefined ? { sourceInstanceId: src.sourceInstanceId } : {}),
        ...(src.paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
    }
    const replay = buildReplay(src)
    suspend(state, {
        pid: found.holder,
        kind: "target",
        prompt: buildPrompt(found.negSrc, stamp.sourceCardId, stamp.trigger, targetSummary),
        candidates: found.candidates.map((c) => c.instanceId),
        optional: true,
        skipLabel: "無効にしない",
        action: { type: "noop" },
        selfInstanceId: found.negSrc.instanceId,
        sourceCardId: found.negSrc.cardId,
        effectDefId: found.effect.id,
        spiritTriggerNegate: {
            negateSourceInstanceId: found.negSrc.instanceId,
            negateSourceCardId: found.negSrc.cardId,
            negateEffectId: found.effect.id,
            targetSourceCardId: stamp.sourceCardId,
            trigger: stamp.trigger,
            token: stamp.token,
            ...(effectId !== undefined ? { effectId } : {}),
            original: stampResumeFrame(state, original) as ActionFrame,
            ...(replay !== undefined ? { replay } : {}),
        },
    })
    return null
}
