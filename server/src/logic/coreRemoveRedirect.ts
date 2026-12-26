// コア除去効果の対象指定し直し（targetRedirect to:"summonedAndRedesignate"。BS47-033 剣獣女王メーディア F47-4・Q7576〜Q7582）。
// 相手のコア除去効果の指定が確定した時点で手札のこのカードの召喚を提示し、召喚したら対象（または陣営）を指定し直す。
// 割り込み先は removeCores の target:"one"／"all"（side:"both" の all は分解前にここへ来る）。
import { boardResistanceAgainst } from "../../../shared/rules/resistance"
import { resolveEffectPay } from "../../../shared/rules/effectPay"
import { battlers, matchesTarget, summonMinCores, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { braveCombineCandidates } from "../../../shared/summon"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, CoreRemoveRedirectResume, EffectAction, GameState, PendingChoice, PlayerId, ResolvedTargetFilter, ResumeFrame } from "../type"
import type { ActionCtx } from "./actions/types"
import { normalizeFilter, SELF_REQUIRED } from "./actions/filter"
import { findBattler, findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames, setWaitingEvent, suspend } from "./GameState"
import { resolveAction } from "./EffectModules"
import { coreRemovalAllowed } from "./coreGate"
import { summonDenial } from "./summonGate"
import { summonPayPlan } from "./summonCores"
import { countedAmount } from "./counted"
import { newRecordScope } from "./record"

type RemoveCoresAction = Extract<EffectAction, { type: "removeCores" }>
type RedirectEffect = Extract<NonNullable<ReturnType<typeof getCard>["effects"]>[number], { kind: "targetRedirect"; to: "summonedAndRedesignate" }>

export function coreRemoveRedirectEffectOf(cardId: string): RedirectEffect | undefined {
    return getCard(cardId).effects.find(
        (e): e is RedirectEffect => e.kind === "targetRedirect" && e.to === "summonedAndRedesignate" && e.summonFrom === "hand" && e.onlyOp === "coreRemove",
    )
}

// 指定された対象の中に、持ち主の includes 条件に合う自分のスピリットが含まれるか（提示条件。2枚目も提示時点の指定で固定する）
function includesMatch(state: GameState, holder: PlayerId, designatedIds: string[], effect: RedirectEffect): boolean {
    return state.players[holder].field.spirits.some(
        (s) => designatedIds.includes(s.instanceId) && matchesTarget(state, holder, s, effect.includes.filter as unknown as ResolvedTargetFilter),
    )
}

function canSummonRedirect(state: GameState, holder: PlayerId, cardId: string, effect: RedirectEffect): boolean {
    const card = getCard(cardId)
    if (card.type !== "spirit" && card.type !== "ultimate" && card.type !== "brave") return false
    if (summonDenial(state, { pid: holder, cardId, from: "hand", cause: "effect", mayCombine: true, paid: true }) !== null) return false
    const maintain = card.type === "brave" && braveCombineCandidates(state, holder, cardId).length > 0 ? 0 : summonMinCores(state, holder, card)
    const cost = resolveEffectPay(state, holder, card, effect.pay, { fromHand: true, effectSummon: true }).cost
    return summonPayPlan(state, holder, cost + maintain) !== null
}

// 手札から今提示できるカードの cardId 一覧（重複は枚数ぶん返す）
export function coreRemoveRedirectHandCandidates(state: GameState, holder: PlayerId, designatedIds: string[]): string[] {
    const result: string[] = []
    for (const cardId of state.players[holder].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const eff = coreRemoveRedirectEffectOf(cardId)
        if (!eff) continue
        if (!includesMatch(state, holder, designatedIds, eff)) continue
        if (!canSummonRedirect(state, holder, cardId, eff)) continue
        result.push(cardId)
    }
    return result
}

function payLabel(effect: RedirectEffect): string {
    const pay = effect.pay
    if (typeof pay === "object" && "fixed" in pay) return `${pay.fixed}コスト支払って`
    if (typeof pay === "object" && "as" in pay) return `コスト${pay.as}として`
    return pay === "free" ? "コストを支払わずに" : "コストを支払って"
}

// 元のコア除去へ再入する。action には提示済み・指定し直しの結果を載せてある（removeCores 側が読む）
function reenterOriginal(state: GameState, resume: CoreRemoveRedirectResume, action: EffectAction): void {
    const prevBurst = state.resumeBurst
    const prevFlash = state.flashEffect
    state.recordScope = resume.recordScope ?? newRecordScope()
    setWaitingEvent(state, resume.waitingEvent)
    if (resume.effectId !== undefined) state.resumeEffectId = resume.effectId
    if (resume.effectDefId !== undefined) state.resumeEffectDefId = resume.effectDefId
    if (resume.burst !== undefined) state.resumeBurst = resume.burst
    if (resume.flashEffect) state.flashEffect = true
    const origSelf = resume.selfInstanceId ? findInstanceAnywhere(state, resume.selfInstanceId) ?? null : null
    resolveAction(
        state,
        resume.actorPid,
        origSelf,
        action,
        undefined,
        resume.effectSource?.colors,
        resume.effectSource?.type,
        undefined,
        undefined,
        resume.sourceCardId,
        undefined,
        undefined,
        resume.effectSource?.instanceId,
        resume.effectSource?.usedVia,
        resume.effectSource?.paidWithSoulCore,
        resume.effectSource?.soulCoreAtLeave,
    )
    delete state.resumeEffectId
    delete state.resumeEffectDefId
    if (prevBurst) state.resumeBurst = prevBurst
    else delete state.resumeBurst
    if (prevFlash) state.flashEffect = prevFlash
    else delete state.flashEffect
}

function finish(state: GameState, resume: CoreRemoveRedirectResume): void {
    const base = resume.action as RemoveCoresAction
    const action: RemoveCoresAction =
        resume.mode === "one"
            ? {
                  ...base,
                  coreRedirect: {
                      offered: true as const,
                      mode: resume.summonCount > 0 ? ("redesignated" as const) : ("designated" as const),
                      queue: resume.summonCount > 0 ? resume.currentIds : resume.designatedIds,
                      ...(resume.summonedInstanceId !== undefined ? { summonedId: resume.summonedInstanceId } : {}),
                  },
              }
            : {
                  ...base,
                  coreRedirect: {
                      offered: true as const,
                      ...(resume.chosenSide !== undefined ? { allSide: resume.chosenSide } : {}),
                      ...(resume.summonedInstanceId !== undefined ? { summonedId: resume.summonedInstanceId } : {}),
                  },
              }
    reenterOriginal(state, resume, action)
}

// 召喚の提示。候補が無ければそのまま元のコア除去へ進む（2枚目の提示もここを通る）
function askOffer(state: GameState, resume: CoreRemoveRedirectResume): void {
    const candidates = coreRemoveRedirectHandCandidates(state, resume.holder, resume.designatedIds)
    if (candidates.length === 0) {
        finish(state, resume)
        return
    }
    const handOptions: { label: string; cardId: string }[] = []
    for (const cardId of candidates) {
        if (handOptions.some((o) => o.cardId === cardId)) continue
        const eff = coreRemoveRedirectEffectOf(cardId)!
        handOptions.push({ label: `${getCard(cardId).name}を${payLabel(eff)}召喚する`, cardId })
    }
    const next: CoreRemoveRedirectResume = { ...resume, stage: "offer", handOptions }
    suspend(state, {
        pid: resume.holder,
        kind: "option",
        prompt: resume.summonCount > 0 ? "追加で手札のカードを召喚して、対象を指定し直しますか？" : "手札のカードを召喚して、コア除去効果の対象を指定し直しますか？",
        candidates: [],
        options: handOptions.map((o) => o.label),
        optionCards: handOptions.map((o) => ({ cardId: o.cardId, zone: "hand" as const })),
        optional: true,
        resolveOnSkip: true,
        skipLabel: resume.summonCount > 0 ? "これで確定する" : "召喚しない",
        coreRemoveRedirect: next,
        action: resume.action,
        selfInstanceId: resume.selfInstanceId,
        actorPid: resume.actorPid,
    })
}

// removeCores の指定確定時点で呼ぶ。提示したら true（呼び出し側は中断する）
export function askCoreRemoveRedirect(
    ctx: ActionCtx,
    action: RemoveCoresAction,
    mode: CoreRemoveRedirectResume["mode"],
    designatedIds: string[],
): boolean {
    const { state, owner, self } = ctx
    const holder = opponentOf(owner)
    if (!state.interactiveTargets) return false
    if (coreRemoveRedirectHandCandidates(state, holder, designatedIds).length === 0) return false
    const cur = state.currentEffectSource
    const resume: CoreRemoveRedirectResume = {
        holder,
        actorPid: owner,
        selfInstanceId: self ? self.instanceId : null,
        action,
        mode,
        stage: "offer",
        designatedIds,
        currentIds: mode === "one" ? designatedIds : [],
        summonCount: 0,
        ...(cur?.effectId !== undefined ? { effectId: cur.effectId } : {}),
        ...(cur?.effectDefId !== undefined ? { effectDefId: cur.effectDefId } : {}),
        ...(cur?.burst === true && cur.cardId !== undefined ? { burst: { pid: cur.pid, cardId: cur.cardId } } : {}),
        ...(state.flashEffect ? { flashEffect: true as const } : {}),
        ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
        effectSource: {
            ...(ctx.srcType !== undefined ? { type: ctx.srcType } : {}),
            ...(ctx.srcExtraTypes !== undefined ? { extraSourceTypes: ctx.srcExtraTypes } : {}),
            ...(ctx.srcColors !== undefined ? { colors: ctx.srcColors } : {}),
            ...(ctx.srcInstanceId !== undefined ? { instanceId: ctx.srcInstanceId } : {}),
            ...(ctx.usedVia !== undefined ? { usedVia: ctx.usedVia } : {}),
            ...(ctx.paidWithSoulCore ? { paidWithSoulCore: true as const } : {}),
            ...(ctx.soulCoreAtLeave ? { soulCoreAtLeave: true as const } : {}),
        },
        ...(state.recordScope !== undefined ? { recordScope: state.recordScope } : {}),
        ...(state.waitingEvent !== undefined ? { waitingEvent: state.waitingEvent } : {}),
    }
    askOffer(state, resume)
    return true
}

function launchSummon(state: GameState, resume: CoreRemoveRedirectResume, cardId: string): void {
    const eff = coreRemoveRedirectEffectOf(cardId)
    const handIndex = state.players[resume.holder].hand.indexOf(cardId)
    if (!eff || handIndex < 0 || !canSummonRedirect(state, resume.holder, cardId, eff)) {
        finish(state, resume)
        return
    }
    noteCoverage(eff, "targetRedirect")
    const beforeSpiritIds = state.players[resume.holder].field.spirits.map((s) => s.instanceId)
    // 続きのフレームを先に積むことで、召喚の派生（召喚時効果等）が元のコア除去の解決後に回る（【影武者】と同じ）
    pushResumeFrames(state, [{ kind: "coreRemoveRedirectStep", resume, beforeSpiritIds, summonedCardId: cardId }])
    const prevEffectId = state.resumeEffectId
    if (resume.effectId !== undefined) state.resumeEffectId = resume.effectId
    resolveAction(
        state,
        resume.holder,
        null,
        {
            type: "summonFreeIndexInternal",
            zone: "hand",
            index: handIndex,
            ...(eff.pay === "free" ? {} : { effectPay: eff.pay }),
            summonedBy: "coreRemoveRedirect",
        },
        undefined,
        getCard(cardId).colors,
        "spirit",
        undefined,
        undefined,
        cardId,
    )
    if (prevEffectId !== undefined) state.resumeEffectId = prevEffectId
    else delete state.resumeEffectId
}

// 指定し直しの候補：お互いのスピリット/アルティメットで、元の効果の条件に合い、
// コアを置ける個数があり、召喚したカードの効果で指定できるもの（Q7578・Q7579。元の効果への耐性では絞らない）
function redesignateCandidates(state: GameState, resume: CoreRemoveRedirectResume, chosenIds: string[]): { pid: PlayerId; inst: CardInstance }[] {
    const action = resume.action as RemoveCoresAction
    const origSelf = resume.selfInstanceId ? findInstanceAnywhere(state, resume.selfInstanceId) ?? null : null
    const ctx = {
        state,
        owner: resume.actorPid,
        opp: resume.holder,
        self: origSelf,
        sourceName: "",
        srcColors: resume.effectSource?.colors,
        srcType: resume.effectSource?.type,
        srcExtraTypes: resume.effectSource?.extraSourceTypes,
        sourceCardId: resume.sourceCardId,
        srcInstanceId: resume.effectSource?.instanceId,
    } as unknown as ActionCtx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) return []
    const count =
        action.count === "any"
            ? 0
            : typeof action.count === "number" && action.countCounter !== undefined
              ? countedAmount(state, resume.actorPid, origSelf, action.count, action.countCounter, resume.effectSource?.type)
              : action.count
    const summoned = resume.summonedInstanceId ? findBattler(state.players[resume.holder], resume.summonedInstanceId) : undefined
    const out: { pid: PlayerId; inst: CardInstance }[] = []
    for (const pid of [resume.holder, resume.actorPid] as PlayerId[]) {
        for (const inst of battlers(state.players[pid])) {
            if (chosenIds.includes(inst.instanceId)) continue
            if ((action.excludeIds ?? []).includes(inst.instanceId)) continue
            if (!matchesTarget(state, pid, inst, filter, origSelf?.instanceId)) continue
            // 置ける個数：元の個数を置ける対象だけ指定できる（Q7578）。all／toLowerLevel は1個以上置ければよい
            const leave = action.leaveAtLeast ?? 0
            const needed = typeof count === "number" ? count : 1
            if (inst.cores - leave < needed) continue
            if (count === "toLowerLevel" && inst.cores <= leave) continue
            const allowed = coreRemovalAllowed(state, {
                ownerPid: pid,
                target: inst,
                amount: Math.max(needed, inst.cores),
                cause: "effect",
                actorPid: resume.actorPid,
                ...(resume.effectSource?.type !== undefined ? { sourceType: resume.effectSource.type } : {}),
                ...(action.to === "trash" || action.to === "void" || action.to === "life" ? {} : { toReserve: true as const }),
            })
            if (allowed < needed) continue
            // 指定し直しは召喚したカードの効果なので、その色・種別で耐性を見る（Q7579）。
            // resistanceAgainst は currentEffectSource を引き継ぐ副作用があるので boardResistanceAgainst を明示する
            if (summoned) {
                const resisted = boardResistanceAgainst(state, pid, inst, {
                    op: "coreRemove",
                    scope: "targeted",
                    actorPid: resume.holder,
                    sourceType: "spirit",
                    sourceColors: getCard(summoned.cardId).colors,
                    sourceInstanceId: summoned.instanceId,
                    sourceCardId: summoned.cardId,
                })
                if (resisted) continue
            }
            out.push({ pid, inst })
        }
    }
    return out
}

function askRedesignate(state: GameState, resume: CoreRemoveRedirectResume): void {
    const chosenIds = resume.chosenIds ?? []
    if (chosenIds.length >= resume.designatedIds.length) {
        const { chosenIds: _done, ...restResume } = resume
        askOffer(state, { ...restResume, currentIds: chosenIds })
        return
    }
    const candidates = redesignateCandidates(state, resume, chosenIds)
    if (candidates.length === 0) {
        // 指定できる対象が無い枠は元の対象のままにする
        const fallback = resume.currentIds[chosenIds.length] ?? resume.designatedIds[chosenIds.length]!
        log(state, "コア除去効果の対象を指定し直せるスピリット/アルティメットがいなかった。")
        askRedesignate(state, { ...resume, chosenIds: [...chosenIds, fallback] })
        return
    }
    const next: CoreRemoveRedirectResume = { ...resume, stage: "redesignate", chosenIds }
    suspend(state, {
        pid: resume.holder,
        kind: "target",
        prompt: `コア除去効果の対象を指定してください${resume.designatedIds.length > 1 ? `（${chosenIds.length + 1}体目）` : ""}`,
        candidates: candidates.map((c) => c.inst.instanceId),
        optional: false,
        coreRemoveRedirect: next,
        action: resume.action,
        selfInstanceId: resume.selfInstanceId,
        actorPid: resume.actorPid,
    })
}

function askSide(state: GameState, resume: CoreRemoveRedirectResume): void {
    const holderName = state.players[resume.holder].name
    const actorName = state.players[resume.actorPid].name
    const next: CoreRemoveRedirectResume = { ...resume, stage: "side" }
    suspend(state, {
        pid: resume.holder,
        kind: "option",
        prompt: "コア除去効果の対象を、どちらのスピリット/アルティメットすべてに指定しますか？",
        candidates: [],
        options: [`${actorName}のスピリット/アルティメットすべて`, `${holderName}のスピリット/アルティメットすべて`],
        optional: false,
        coreRemoveRedirect: next,
        action: resume.action,
        selfInstanceId: resume.selfInstanceId,
        actorPid: resume.actorPid,
    })
}

// 再開スタックから呼ばれる：召喚が終わったら指定し直し（または2枚目の提示）へ進む
export function runCoreRemoveRedirectStep(state: GameState, frame: Extract<ResumeFrame, { kind: "coreRemoveRedirectStep" }>): void {
    const resume = frame.resume
    const before = new Set(frame.beforeSpiritIds)
    const summoned = state.players[resume.holder].field.spirits.find((s) => !before.has(s.instanceId) && s.cardId === frame.summonedCardId)
    if (!summoned) {
        log(state, `${getCard(frame.summonedCardId).name}を召喚できなかったため、対象は変更されなかった。`)
        finish(state, resume)
        return
    }
    const { chosenIds: _prevChosen, ...restResume } = resume
    const next: CoreRemoveRedirectResume = {
        ...restResume,
        summonCount: resume.summonCount + 1,
        summonedInstanceId: summoned.instanceId,
    }
    if (resume.mode === "one") askRedesignate(state, next)
    else if (resume.mode === "allSide") askSide(state, next)
    else askOffer(state, next) // allBoth：対象は変更できない（Q7582）。2枚目があれば提示し、無ければ一覧を作り直して進む
}

// choice.ts から呼ばれる pending.coreRemoveRedirect の応答処理
export function resolveCoreRemoveRedirectChoice(
    state: GameState,
    pending: PendingChoice,
    option: string | undefined,
    instanceId: string | undefined,
): string | null {
    const resume = pending.coreRemoveRedirect!
    if (resume.stage === "offer") {
        if (option !== undefined && !(pending.options ?? []).includes(option)) return "選択できない候補です"
        state.pendingChoice = null
        if (option === undefined) {
            finish(state, resume)
            return null
        }
        const pick = resume.handOptions?.find((o) => o.label === option)
        if (!pick) return "選択できない候補です"
        launchSummon(state, resume, pick.cardId)
        return null
    }
    if (resume.stage === "side") {
        if (option === undefined || !(pending.options ?? []).includes(option)) return "選択してください"
        state.pendingChoice = null
        const chosenSide = option.startsWith(state.players[resume.actorPid].name) ? resume.actorPid : resume.holder
        askOffer(state, { ...resume, chosenSide })
        return null
    }
    // redesignate
    if (instanceId === undefined || !pending.candidates.includes(instanceId)) return "選択できない候補です"
    state.pendingChoice = null
    askRedesignate(state, { ...resume, chosenIds: [...(resume.chosenIds ?? []), instanceId] })
    return null
}
