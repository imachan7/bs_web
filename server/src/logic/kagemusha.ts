// 【影武者】・【煌空蝉】（targetRedirect to:"summoned"）の候補収集・確認・召喚再開（BS32 u07・N2／BS43 u14c）
// docs/design/TARGET_REDIRECT.md §1・Q955〜Q968／BS43_PARTS.md §7.3・Q7035〜Q7042
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { CardInstance, CardType, Color, EffectAction, GameState, KagemushaResume, PendingChoice, PlayerId, ResolvedTargetFilter, ResumeFrame } from "../type"
import { currentLevel, effectSourceTypeMatches, effectSources, instColors, matchesTarget, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { summonMinCores } from "../../../shared/rules/summonLevelCost"
import { braveCombineCandidates } from "../../../shared/summon"
import { noteCoverage } from "../../../shared/coverage"
import type { ActionCtx, ActionHandler } from "./actions/types"
import { findBattler, findInstanceAnywhere, getCard, log, pushResumeFrames, setWaitingEvent, suspend } from "./GameState"
import { resolveAction } from "./EffectModules"
import { summonFreeFromKourinOrigin, summonFromHandFreeCandidateMatches } from "./summon"
import { summonDenial } from "./summonGate"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { resolveAskedBraveCombineChoice } from "./braveCombineChoice"
import { newRecordScope } from "./record"
import { exhaustDenial } from "./exhaustGate"
import { exhaustNexus } from "./state/exhaust"
import { settleSummonExtraCostAnswer } from "./summonCostRules"

export type RedirectEffect = Extract<NonNullable<ReturnType<typeof getCard>["effects"]>[number], { kind: "targetRedirect" }>
type RelaxEffect = Extract<NonNullable<ReturnType<typeof getCard>["effects"]>[number], { kind: "kagemushaIncludesRelax" }>
type FreeByExhaustEffect = Extract<NonNullable<ReturnType<typeof getCard>["effects"]>[number], { kind: "kagemushaFreeByExhaust" }>
export interface FieldRedirectOffer { source: CardInstance; effect: RedirectEffect; options: string[] }
export interface KourinOriginRedirectOffer {
    source: CardInstance
    effect: Extract<RedirectEffect, { to: "summoned" }>
    origins: { cardId: string; originIndex: number }[]
}

const DUMMY_PAY_SUMMON = { type: "summon" as const, from: "hand" as const, payCost: true as const, summonedBy: "kagemusha" }
const DUMMY_FREE_SUMMON = { type: "summon" as const, from: "hand" as const, summonedBy: "kagemusha" }
const NORMAL_PAY_LABEL = "通常どおりコストを支払って召喚する"

// カードが持つ手札の【影武者】/【真・影武者】（to:"summoned", summonFrom:"hand"）エントリを返す
export function kagemushaEffectOf(cardId: string): Extract<RedirectEffect, { to: "summoned"; summonFrom: "hand" }> | undefined {
    return getCard(cardId).effects.find(
        (e): e is Extract<RedirectEffect, { to: "summoned"; summonFrom: "hand" }> =>
            e.kind === "targetRedirect" && e.to === "summoned" && e.summonFrom === "hand",
    )
}

// 画面・ログに出す効果名（【真・影武者】は【影武者】として扱わない。Q12128）
export function kagemushaLabelOf(cardId: string): string {
    return kagemushaEffectOf(cardId)?.keyword === "shinKagemusha" ? "【真・影武者】" : "【影武者】"
}

function canSummonKourinOriginRedirect(state: GameState, holder: PlayerId, cardId: string, sourceColors: readonly Color[]): boolean {
    const card = getCard(cardId)
    if (card.type !== "spirit" && card.type !== "ultimate" && card.type !== "brave") return false
    if (summonDenial(state, { pid: holder, cardId, from: "kourinOrigin", cause: "effect" }) !== null) return false
    if (card.type === "brave" && braveCombineCandidates(state, holder, cardId).length > 0 && canPayFreeSummonSurcharge(state, holder, card, 0, false, false, undefined, sourceColors, undefined)) {
        return true
    }
    return canPayFreeSummonSurcharge(state, holder, card, summonMinCores(state, holder, card), false, false, undefined, sourceColors, undefined)
}

// 場の【煌空蝉】（to:"summoned", summonFrom:"kourinOrigin"）で召喚できる煌臨元カード候補を収集する（BS43_PARTS.md §7.3）
export function kourinOriginRedirectCandidates(
    state: GameState,
    holder: PlayerId,
    srcType: CardType | undefined,
    ids: string[],
    srcExtraTypes?: CardType[],
): KourinOriginRedirectOffer[] {
    const spirits = state.players[holder].field.spirits
    const out: KourinOriginRedirectOffer[] = []
    for (const source of effectSources(state, holder)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "targetRedirect" || effect.to !== "summoned" || effect.summonFrom !== "kourinOrigin") continue
            if (!entryActive(state, holder, source, effect, level)) continue
            if (effect.turn !== undefined && (effect.turn === "own") !== (holder === state.turnPlayer)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (!effectSourceTypeMatches(effect.sourceTypes as never, srcType, srcExtraTypes)) continue
            const inc = effect.includes
            if (inc === "bothSides") continue
            const involved =
                inc === "self"
                    ? ids.includes(source.instanceId)
                    : spirits.some((s) => ids.includes(s.instanceId) && (inc === "own" || matchesTarget(state, holder, s, inc.filter as unknown as ResolvedTargetFilter)))
            if (!involved) continue
            const rawOrigins = source.kourinOrigins ?? []
            const origins: { cardId: string; originIndex: number }[] = []
            for (let i = 0; i < rawOrigins.length; i++) {
                const cardId = rawOrigins[i]!
                if (canSummonKourinOriginRedirect(state, holder, cardId, getCard(source.cardId).colors)) origins.push({ cardId, originIndex: i })
            }
            if (origins.length > 0) out.push({ source, effect, origins })
        }
    }
    return out
}

// 場の有効な kagemushaIncludesRelax（BS32-X04：系統「主君」/「家臣」ならソウルコアなしでも【影武者】可）
function activeRelaxEntries(state: GameState, holder: PlayerId): RelaxEffect[] {
    const out: RelaxEffect[] = []
    for (const source of effectSources(state, holder)) {
        const level = currentLevel(source).level
        for (const e of getCard(source.cardId).effects) {
            if (e.kind !== "kagemushaIncludesRelax") continue
            if (!entryActive(state, holder, source, e, level)) continue
            out.push(e)
        }
    }
    return out
}

// 場の疲労していない kagemushaFreeByExhaust ネクサス一覧（BS32-066 天守ドッグ）
function freeByExhaustNexuses(state: GameState, holder: PlayerId): { nexus: CardInstance; effect: FreeByExhaustEffect }[] {
    const out: { nexus: CardInstance; effect: FreeByExhaustEffect }[] = []
    for (const nexus of nexusInstances(state.players[holder])) {
        if (nexus.isRested || exhaustDenial(state, { ownerPid: holder, target: nexus, cause: { kind: "cost", actorPid: holder, sourceType: "nexus" } })) continue
        const level = currentLevel(nexus).level
        for (const e of getCard(nexus.cardId).effects) {
            if (e.kind !== "kagemushaFreeByExhaust") continue
            if (!entryActive(state, holder, nexus, e, level)) continue
            out.push({ nexus, effect: e })
        }
    }
    return out
}

// 召喚できるかの判定（コスト・維持コア・召喚できない制約・召喚条件）は既存の summonFromHandFreeCandidateMatches をそのまま使う
function canSummonKagemusha(state: GameState, holder: PlayerId, cardId: string): { canPay: boolean; canFree: boolean } {
    const canPay = summonFromHandFreeCandidateMatches(state, holder, null, DUMMY_PAY_SUMMON, cardId)
    // 無償化（BS32-066）は【影武者】だけ。【真・影武者】には効かない（Q12128）
    const canFree = kagemushaEffectOf(cardId)?.keyword === "kagemusha" && freeByExhaustNexuses(state, holder).length > 0 && summonFromHandFreeCandidateMatches(state, holder, null, DUMMY_FREE_SUMMON, cardId)
    return { canPay, canFree }
}

// ids の中に、この【影武者】の includes 条件（例：ソウルコアが置かれている自分のスピリット）または場の緩和条件を満たす自分のスピリットが含まれるか
function kagemushaIncludesMatch(state: GameState, holder: PlayerId, srcType: CardType | undefined, ids: string[], effect: RedirectEffect, srcExtraTypes?: CardType[]): boolean {
    if (effect.to === "summonedAndRedesignate") return false // コア除去の指定し直しは coreRemoveRedirect.ts が扱う（BS47-033）
    if (effect.turn !== undefined && (effect.turn === "own") !== (holder === state.turnPlayer)) return false
    if (effect.phase !== undefined && state.phase !== effect.phase) return false
    if (!effectSourceTypeMatches(effect.sourceTypes as never, srcType, srcExtraTypes)) return false
    const inc = effect.includes
    if (inc === "self" || inc === "bothSides") return false
    const spirits = state.players[holder].field.spirits.filter((s) => ids.includes(s.instanceId))
    if (spirits.some((s) => inc === "own" || matchesTarget(state, holder, s, inc.filter as unknown as ResolvedTargetFilter))) return true
    // 条件緩和（BS32-X04）は【影武者】だけ。【真・影武者】には効かない（Q12128）
    if (effect.to !== "summoned" || effect.summonFrom !== "hand" || effect.keyword !== "kagemusha") return false
    for (const relax of activeRelaxEntries(state, holder)) {
        if (spirits.some((s) => matchesTarget(state, holder, s, relax.filter as unknown as ResolvedTargetFilter))) {
            noteCoverage(relax, "kagemushaIncludesRelax")
            return true
        }
    }
    return false
}

// 手札から今【影武者】として提示・召喚できるカードの cardId 一覧（重複は枚数ぶん返す。すでに提示済みの excludeCardIds は枚数ぶん除く）
export function kagemushaHandCandidates(
    state: GameState,
    holder: PlayerId,
    srcType: CardType | undefined,
    ids: string[],
    excludeCardIds: string[] = [],
    srcExtraTypes?: CardType[],
): string[] {
    const excludeCounts = new Map<string, number>()
    for (const id of excludeCardIds) excludeCounts.set(id, (excludeCounts.get(id) ?? 0) + 1)
    const seenExcluded = new Map<string, number>()
    const result: string[] = []
    for (const cardId of state.players[holder].hand) {
        const ex = excludeCounts.get(cardId) ?? 0
        const seen = seenExcluded.get(cardId) ?? 0
        if (seen < ex) {
            seenExcluded.set(cardId, seen + 1)
            continue
        }
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const eff = kagemushaEffectOf(cardId)
        if (!eff) continue
        if (!kagemushaIncludesMatch(state, holder, srcType, ids, eff, srcExtraTypes)) continue
        const { canPay, canFree } = canSummonKagemusha(state, holder, cardId)
        if (!canPay && !canFree) continue
        result.push(cardId)
    }
    return result
}

function uniqueHandOptions(cardIds: string[], suffix: string): { label: string; cardId: string }[] {
    const seen = new Set<string>()
    const out: { label: string; cardId: string }[] = []
    for (const cardId of cardIds) {
        if (seen.has(cardId)) continue
        seen.add(cardId)
        out.push({ label: `${kagemushaLabelOf(cardId)}${getCard(cardId).name}${suffix}`, cardId })
    }
    return out
}

function fieldOptionsFrom(state: GameState, holder: PlayerId, fieldOffers: FieldRedirectOffer[]): { label: string; instanceId: string }[] {
    const ids = [...new Set(fieldOffers.flatMap((o) => o.options))]
    const nameCounts = new Map<string, number>()
    for (const id of ids) {
        const sp = findBattler(state.players[holder], id)
        if (!sp) continue
        const n = getCard(sp.cardId).name
        nameCounts.set(n, (nameCounts.get(n) ?? 0) + 1)
    }
    const used = new Map<string, number>()
    const out: { label: string; instanceId: string }[] = []
    for (const id of ids) {
        const sp = findBattler(state.players[holder], id)
        if (!sp) continue
        const n = getCard(sp.cardId).name
        const dup = (nameCounts.get(n) ?? 0) > 1
        const idx = (used.get(n) ?? 0) + 1
        used.set(n, idx)
        out.push({ label: `${dup ? `${n}(${idx})` : n}のみに付け替える`, instanceId: id })
    }
    return out
}

function kourinOptionsFrom(
    kourinOffers: KourinOriginRedirectOffer[],
): NonNullable<KagemushaResume["kourinOptions"]> {
    const out: NonNullable<KagemushaResume["kourinOptions"]> = []
    const usedLabels = new Set<string>()
    for (const offer of kourinOffers) {
        const seenCardIds = new Set<string>()
        for (const o of offer.origins) {
            if (seenCardIds.has(o.cardId)) continue
            seenCardIds.add(o.cardId)
            const name = getCard(o.cardId).name
            let label = `【煌空蝉】${name}を召喚する`
            if (usedLabels.has(label)) {
                let n = 2
                while (usedLabels.has(`【煌空蝉】${name}(${n})を召喚する`)) n++
                label = `【煌空蝉】${name}(${n})を召喚する`
            }
            usedLabels.add(label)
            out.push({
                label,
                sourceInstanceId: offer.source.instanceId,
                effectId: offer.effect.id,
                cardId: o.cardId,
                originIndex: o.originIndex,
            })
        }
    }
    return out
}

// 場の付け替えと手札の【影武者】・場の【煌空蝉】を1回の確認にまとめて並べる（TARGET_REDIRECT.md §1：1つの指定で付け替えは1回）。
// 確認は持ち主にだけ出し、相手の画面には手札や影武者の存在を見せない（GameState.maskPendingChoiceForOpponent）
export function askRedirectOrKagemusha(
    ctx: ActionCtx,
    action: EffectAction,
    ids: string[],
    fieldOffers: FieldRedirectOffer[],
    handCardIds: string[],
    kourinOffers: KourinOriginRedirectOffer[] = [],
): void {
    const { state, owner, self } = ctx
    const holder = owner === "p1" ? "p2" : "p1"
    const fieldOptions = fieldOptionsFrom(state, holder, fieldOffers)
    const handOptions = uniqueHandOptions(handCardIds, "を召喚する")
    const kourinOptions = kourinOptionsFrom(kourinOffers)
    const cur = state.currentEffectSource
    const info: KagemushaResume = {
        holder,
        actorPid: owner,
        selfInstanceId: self ? self.instanceId : null,
        originalIds: ids,
        action,
        stage: "choose",
        ...(fieldOptions.length > 0 ? { fieldOptions } : {}),
        ...(handOptions.length > 0 ? { handOptions } : {}),
        ...(kourinOptions.length > 0 ? { kourinOptions } : {}),
        presented: [],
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
    const handLabels = [...new Set(handCardIds.map((id) => kagemushaLabelOf(id)))].join("・")
    const prompt =
        fieldOptions.length === 0 && handOptions.length === 0 && kourinOptions.length > 0
            ? `${ctx.sourceName}：【煌空蝉】で煌臨元カードを召喚しますか？`
            : fieldOptions.length === 0 && kourinOptions.length === 0
              ? `${ctx.sourceName}：${handLabels}で手札のスピリットを召喚しますか？`
              : `${ctx.sourceName}：対象の付け替え${handOptions.length > 0 ? `または${handLabels}` : ""}${kourinOptions.length > 0 ? "・【煌空蝉】" : ""}を使いますか？`
    suspend(state, {
        pid: holder,
        kind: "option",
        prompt,
        candidates: [],
        options: [...fieldOptions.map((o) => o.label), ...handOptions.map((o) => o.label), ...kourinOptions.map((o) => o.label)],
        optionCards: [
            ...fieldOptions.map((o) => ({ cardId: findBattler(state.players[holder], o.instanceId)!.cardId, zone: "field" as const })),
            ...handOptions.map((o) => ({ cardId: o.cardId, zone: "hand" as const })),
            ...kourinOptions.map((o) => ({ cardId: o.cardId, zone: "kourinOrigin" as const })),
        ],
        optional: true,
        resolveOnSkip: true,
        skipLabel: fieldOptions.length > 0 ? "付け替えない" : "使わない",
        kagemusha: info,
        action,
        selfInstanceId: self ? self.instanceId : null,
        actorPid: owner,
    })
}

function toStepFrame(info: KagemushaResume, queue: string[]): Extract<ResumeFrame, { kind: "kagemushaStep" }> {
    return {
        kind: "kagemushaStep",
        holder: info.holder,
        actorPid: info.actorPid,
        selfInstanceId: info.selfInstanceId,
        originalIds: info.originalIds,
        action: info.action,
        queue,
        ...(info.effectId !== undefined ? { effectId: info.effectId } : {}),
        ...(info.burst !== undefined ? { burst: info.burst } : {}),
        ...(info.flashEffect ? { flashEffect: true as const } : {}),
        ...(info.sourceCardId !== undefined ? { sourceCardId: info.sourceCardId } : {}),
        ...(info.effectSource !== undefined ? { effectSource: info.effectSource } : {}),
        ...(info.recordScope !== undefined ? { recordScope: info.recordScope } : {}),
        ...(info.waitingEvent !== undefined ? { waitingEvent: info.waitingEvent } : {}),
    }
}

function askOrderOrQueue(state: GameState, info: KagemushaResume, presented: string[]): void {
    const names = presented.map((id) => getCard(id).name)
    log(state, `${state.players[info.holder].name}は手札の${[...new Set(presented.map((id) => kagemushaLabelOf(id)))].join("・")}を提示した：${names.join("、")}`)
    const distinct = new Set(presented)
    if (distinct.size >= 2) {
        askNextOrder(state, info, [], presented)
        return
    }
    pushResumeFrames(state, [toStepFrame(info, presented)])
}

function askNextOrder(state: GameState, info: KagemushaResume, ordered: string[], remaining: string[]): void {
    const unique: string[] = []
    for (const id of remaining) if (!unique.includes(id)) unique.push(id)
    const options = unique.map((id) => getCard(id).name)
    const { fieldOptions: _f, ...baseInfo } = info
    const nextInfo: KagemushaResume = {
        ...baseInfo,
        stage: "order",
        presented: [...ordered, ...remaining],
        ordered,
        remaining,
        handOptions: unique.map((id) => ({ label: getCard(id).name, cardId: id })),
    }
    suspend(state, {
        pid: state.turnPlayer,
        kind: "option",
        prompt: `${[...new Set(remaining.map((id) => kagemushaLabelOf(id)))].join("・")}の解決順を選んでください（${ordered.length + 1}番目）`,
        candidates: [],
        options,
        optionCards: unique.map((cardId) => ({ cardId, zone: "hand" as const })),
        optional: false,
        kagemusha: nextInfo,
        action: info.action,
        selfInstanceId: info.selfInstanceId,
        actorPid: info.actorPid,
    })
}

function reenterOriginal(state: GameState, info: KagemushaResume, fieldRedirectId?: string, redirectedTo?: string): void {
    const prevBurst = state.resumeBurst
    const prevFlash = state.flashEffect
    state.recordScope = info.recordScope ?? newRecordScope()
    setWaitingEvent(state, info.waitingEvent)
    if (info.effectId !== undefined) state.resumeEffectId = info.effectId
    if (info.effectDefId !== undefined) state.resumeEffectDefId = info.effectDefId
    if (info.burst !== undefined) state.resumeBurst = info.burst
    if (info.flashEffect) state.flashEffect = true
    const origSelf = info.selfInstanceId ? findInstanceAnywhere(state, info.selfInstanceId) ?? null : null
    const reentryAction = {
        ...info.action,
        choosing: true as const,
        picked: {
            ids: info.originalIds,
            passed: [],
            failed: [],
            settled: true as const,
            ...(redirectedTo !== undefined ? { redirectedTo } : {}),
        },
    } as unknown as EffectAction
    resolveAction(
        state,
        info.actorPid,
        origSelf,
        reentryAction,
        fieldRedirectId,
        info.effectSource?.colors,
        info.effectSource?.type,
        undefined,
        undefined,
        info.sourceCardId,
        undefined,
        undefined,
        info.effectSource?.instanceId,
        info.effectSource?.usedVia,
        info.effectSource?.paidWithSoulCore,
        info.effectSource?.soulCoreAtLeave,
    )
    delete state.resumeEffectId
    delete state.resumeEffectDefId
    if (prevBurst) state.resumeBurst = prevBurst
    else delete state.resumeBurst
    if (prevFlash) state.flashEffect = prevFlash
    else delete state.flashEffect
}

function askAddMoreOrOrder(state: GameState, info: KagemushaResume, presented: string[]): void {
    const more = kagemushaHandCandidates(state, info.holder, info.effectSource?.type, info.originalIds, presented, info.effectSource?.extraSourceTypes)
    if (more.length > 0) {
        const handOptions = uniqueHandOptions(more, "を追加で提示する")
        const { fieldOptions: _f, ...baseInfo } = info
        suspend(state, {
            pid: info.holder,
            kind: "option",
            prompt: `${[...new Set(more.map((id) => kagemushaLabelOf(id)))].join("・")}を追加で同時に提示しますか？`,
            candidates: [],
            options: handOptions.map((o) => o.label),
            optionCards: handOptions.map((o) => ({ cardId: o.cardId, zone: "hand" as const })),
            optional: true,
            resolveOnSkip: true,
            skipLabel: "これで確定する",
            kagemusha: { ...baseInfo, stage: "addMore", handOptions, presented },
            action: info.action,
            selfInstanceId: info.selfInstanceId,
            actorPid: info.actorPid,
        })
        return
    }
    askOrderOrQueue(state, info, presented)
}

// choice.ts から呼ばれる pending.kagemusha の応答処理
export function resolveKagemushaChoice(state: GameState, pending: PendingChoice, option: string | undefined): string | null {
    const info = pending.kagemusha!
    if (option !== undefined && !(pending.options ?? []).includes(option)) return "選択できない候補です"
    if (option === undefined && !pending.optional) return "選択してください"
    state.pendingChoice = null

    if (info.stage === "choose") {
        if (option === undefined) {
            // 断った：元の対象のまま解決し直す
            reenterOriginal(state, info)
            return null
        }
        const fieldPick = info.fieldOptions?.find((o) => o.label === option)
        if (fieldPick) {
            // 場の付け替え（古の魔王城・サンク系）：既存の settleTargets の再入分岐へ渡す
            reenterOriginal(state, info, fieldPick.instanceId)
            return null
        }
        const kourinPick = info.kourinOptions?.find((o) => o.label === option)
        if (kourinPick) {
            launchKourinOriginRedirectSummon(state, info, kourinPick)
            return null
        }
        const handPick = info.handOptions?.find((o) => o.label === option)
        if (!handPick) return "選択できない候補です"
        askAddMoreOrOrder(state, info, [handPick.cardId])
        return null
    }

    if (info.stage === "addMore") {
        if (option === undefined) {
            askOrderOrQueue(state, info, info.presented)
            return null
        }
        const handPick = info.handOptions?.find((o) => o.label === option)
        if (!handPick) return "選択できない候補です"
        askAddMoreOrOrder(state, info, [...info.presented, handPick.cardId])
        return null
    }

    if (info.stage === "freePay") {
        const fp = info.freePay!
        const baseFrame = toStepFrame(info, fp.queue)
        if (fp.currentTargetId !== undefined) baseFrame.currentTargetId = fp.currentTargetId
        if (option === undefined) {
            log(state, `${getCard(fp.cardId).name}の${kagemushaLabelOf(fp.cardId)}による召喚を見送った。`)
            pushResumeFrames(state, [baseFrame])
            return null
        }
        const handIndex = state.players[info.holder].hand.indexOf(fp.cardId)
        if (handIndex < 0) {
            pushResumeFrames(state, [baseFrame])
            return null
        }
        const nexusPick = fp.nexusOptions.find((o) => o.label === option)
        if (nexusPick) {
            const match = freeByExhaustNexuses(state, info.holder).find((x) => x.nexus.instanceId === nexusPick.instanceId)
            if (!match) return "選択できない候補です"
            exhaustNexus(state, info.holder, match.nexus, { kind: "cost", actorPid: info.holder, sourceType: "nexus" })
            noteCoverage(match.effect, "kagemushaFreeByExhaust")
            log(state, `${getCard(match.nexus.cardId).name}を疲労させ、${getCard(fp.cardId).name}をコストを支払わずに召喚する。`)
            launchKagemushaSummon(state, baseFrame, fp.queue, fp.currentTargetId, fp.cardId, handIndex, false)
            return null
        }
        if (option === NORMAL_PAY_LABEL && fp.canPay) {
            launchKagemushaSummon(state, baseFrame, fp.queue, fp.currentTargetId, fp.cardId, handIndex, true)
            return null
        }
        return "選択できない候補です"
    }

    // stage === "order"（ターンプレイヤーによる解決順の決定。Q959）
    const pick = info.handOptions?.find((o) => o.label === option)
    if (!pick) return "選択できない候補です"
    const remaining = [...(info.remaining ?? [])]
    const idx = remaining.indexOf(pick.cardId)
    if (idx < 0) return "選択できない候補です"
    remaining.splice(idx, 1)
    const ordered = [...(info.ordered ?? []), pick.cardId]
    if (new Set(remaining).size >= 2) {
        askNextOrder(state, info, ordered, remaining)
        return null
    }
    pushResumeFrames(state, [toStepFrame(info, [...ordered, ...remaining])])
    return null
}

function launchKagemushaSummon(
    state: GameState,
    frame: Extract<ResumeFrame, { kind: "kagemushaStep" }>,
    queue: string[],
    currentTargetId: string | undefined,
    nextCardId: string,
    handIndex: number,
    payCost: boolean,
): void {
    const beforeSpiritIds = state.players[frame.holder].field.spirits.map((s) => s.instanceId)
    // 続きのフレームを先に積むことで、召喚の派生（召喚時効果等）が元の効果の解決後に回る（derivedSettle.hasPendingFramesOfEffect）
    const nextFrame: Extract<ResumeFrame, { kind: "kagemushaStep" }> = {
        ...frame,
        queue,
        beforeSpiritIds,
        ...(currentTargetId !== undefined ? { currentTargetId } : {}),
    }
    pushResumeFrames(state, [nextFrame])
    const prevEffectId = state.resumeEffectId
    if (frame.effectId !== undefined) state.resumeEffectId = frame.effectId
    resolveAction(
        state,
        frame.holder,
        null,
        { type: "summonFreeIndexInternal", zone: "hand", index: handIndex, ...(payCost ? { payCost: true as const } : {}), summonedBy: "kagemusha" },
        undefined,
        getCard(nextCardId).colors,
        "spirit",
        undefined,
        undefined,
        nextCardId,
    )
    if (prevEffectId !== undefined) state.resumeEffectId = prevEffectId
    else delete state.resumeEffectId
}

function launchKourinOriginRedirectSummon(
    state: GameState,
    info: KagemushaResume,
    pick: NonNullable<KagemushaResume["kourinOptions"]>[number],
): void {
    const srcInst = findBattler(state.players[info.holder], pick.sourceInstanceId)
    const srcEff = srcInst
        ? getCard(srcInst.cardId).effects.find((e) => e.kind === "targetRedirect" && e.id === pick.effectId)
        : undefined
    if (srcEff) noteCoverage(srcEff, "targetRedirect")
    const sourceName = srcInst ? `${getCard(srcInst.cardId).name}の【煌空蝉】` : "【煌空蝉】"
    const beforeSpiritIds = state.players[info.holder].field.spirits.map((s) => s.instanceId)
    // 続きのフレームを先に積むことで、召喚の派生（召喚時効果等）が元の効果の解決後に回る（Q7039・Q7040）
    const nextFrame: Extract<ResumeFrame, { kind: "kagemushaStep" }> = {
        ...toStepFrame(info, []),
        beforeSpiritIds,
        kourinSource: { instanceId: pick.sourceInstanceId, effectId: pick.effectId },
    }
    pushResumeFrames(state, [nextFrame])
    const prevEffectId = state.resumeEffectId
    if (info.effectId !== undefined) state.resumeEffectId = info.effectId
    resolveAction(
        state,
        info.holder,
        srcInst ?? null,
        {
            type: "kourinOriginRedirectSummonInternal",
            sourceInstanceId: pick.sourceInstanceId,
            cardId: pick.cardId,
            originIndex: pick.originIndex,
            sourceName,
        },
        undefined,
        srcInst ? getCard(srcInst.cardId).colors : getCard(pick.cardId).colors,
        "spirit",
        undefined,
        undefined,
        srcInst?.cardId ?? pick.cardId,
    )
    if (prevEffectId !== undefined) state.resumeEffectId = prevEffectId
    else delete state.resumeEffectId
}

export const kourinOriginRedirectSummonInternalHandler: ActionHandler<"kourinOriginRedirectSummonInternal"> = (ctx, action) => {
    const { state, owner } = ctx
    const braveChoice =
        action.braveChoice === "asked"
            ? resolveAskedBraveCombineChoice(state, owner, action.cardId, ctx.targetInstanceId)
            : action.braveChoice
    const srcInst = findInstanceAnywhere(state, action.sourceInstanceId)
    const effectSourceColors = srcInst ? instColors(srcInst) : getCard(action.cardId).colors
    summonFreeFromKourinOrigin(
        state,
        owner,
        action.sourceName,
        action.sourceInstanceId,
        action.cardId,
        {
            ...(braveChoice !== undefined ? { braveChoice } : {}),
            ...(action.placeCores !== undefined ? { placeCores: action.placeCores } : {}),
            ...(action.placeSoulCore ? { placeSoulCore: true as const } : {}),
            originIndex: action.originIndex,
            effectSourceColors,
            extraCost: settleSummonExtraCostAnswer(action, ctx.chosenCardIndex),
        },
        (progress) => ({
            type: "kourinOriginRedirectSummonInternal",
            sourceInstanceId: action.sourceInstanceId,
            cardId: action.cardId,
            originIndex: action.originIndex,
            sourceName: action.sourceName,
            ...(progress.braveChoice !== undefined ? { braveChoice: progress.braveChoice } : {}),
            ...progress.extraCost,
        }),
    )
}

// 再開スタック（drainResumeStack）から呼ばれる：提示した【影武者】または【煌空蝉】を召喚し、最後に元の効果へ再入する
export function runKagemushaStep(state: GameState, frame: Extract<ResumeFrame, { kind: "kagemushaStep" }>): void {
    let currentTargetId = frame.currentTargetId
    if (frame.beforeSpiritIds !== undefined) {
        const before = new Set(frame.beforeSpiritIds)
        const summoned = state.players[frame.holder].field.spirits.find((s) => !before.has(s.instanceId))
        if (frame.kourinSource !== undefined) {
            // Q7036・Q7038：召喚先がスピリット（ブレイヴのスピリット状態を含む）であり、
            // かつ発生源が召喚後も場にいてその効果（Lv2以上）を維持しているときだけ対象を変更する
            const srcInst = state.players[frame.holder].field.spirits.find((s) => s.instanceId === frame.kourinSource!.instanceId)
            const srcEff = srcInst
                ? getCard(srcInst.cardId).effects.find((e): e is RedirectEffect => e.kind === "targetRedirect" && e.id === frame.kourinSource!.effectId)
                : undefined
            if (summoned && srcInst && srcEff && entryActive(state, frame.holder, srcInst, srcEff, currentLevel(srcInst).level)) {
                currentTargetId = summoned.instanceId
            }
        } else if (summoned) {
            currentTargetId = summoned.instanceId
            const eff = kagemushaEffectOf(summoned.cardId)
            if (eff) noteCoverage(eff, "targetRedirect")
        }
    }

    const queue = [...frame.queue]
    while (queue.length > 0) {
        const nextCardId = queue.shift()!
        const eff = kagemushaEffectOf(nextCardId)
        const targetIds = currentTargetId !== undefined ? [currentTargetId] : frame.originalIds
        // 2枚目以降は直前に召喚したスピリットが【影武者】の条件（ソウルコア等）を満たしているか見直す（Q959）。
        // 手札の位置は1枚目の召喚でずれるため、cardId で使う直前に引き直す
        const handIndex = state.players[frame.holder].hand.indexOf(nextCardId)
        const { canPay, canFree } = handIndex >= 0 ? canSummonKagemusha(state, frame.holder, nextCardId) : { canPay: false, canFree: false }
        const canSummon =
            eff !== undefined &&
            handIndex >= 0 &&
            !zoneSpiritEffectsDisabled(state, nextCardId) &&
            kagemushaIncludesMatch(state, frame.holder, frame.effectSource?.type, targetIds, eff) &&
            (canPay || canFree)
        if (!canSummon) {
            log(state, `${getCard(nextCardId).name}は${kagemushaLabelOf(nextCardId)}の条件を満たせないため召喚されず手札に残った。`)
            continue
        }
        if (canFree) {
            const seenCardIds = new Set<string>()
            const nexusOptions: { label: string; instanceId: string }[] = []
            for (const { nexus } of freeByExhaustNexuses(state, frame.holder)) {
                if (seenCardIds.has(nexus.cardId)) continue
                seenCardIds.add(nexus.cardId)
                nexusOptions.push({
                    label: `${getCard(nexus.cardId).name}を疲労させてコストを支払わずに召喚する`,
                    instanceId: nexus.instanceId,
                })
            }
            const info: KagemushaResume = {
                holder: frame.holder,
                actorPid: frame.actorPid,
                selfInstanceId: frame.selfInstanceId,
                originalIds: frame.originalIds,
                action: frame.action,
                stage: "freePay",
                presented: [],
                freePay: {
                    cardId: nextCardId,
                    nexusOptions,
                    canPay,
                    queue,
                    ...(currentTargetId !== undefined ? { currentTargetId } : {}),
                },
                ...(frame.effectId !== undefined ? { effectId: frame.effectId } : {}),
                ...(frame.burst !== undefined ? { burst: frame.burst } : {}),
                ...(frame.flashEffect ? { flashEffect: true as const } : {}),
                ...(frame.sourceCardId !== undefined ? { sourceCardId: frame.sourceCardId } : {}),
                ...(frame.effectSource !== undefined ? { effectSource: frame.effectSource } : {}),
                ...(frame.recordScope !== undefined ? { recordScope: frame.recordScope } : {}),
                ...(frame.waitingEvent !== undefined ? { waitingEvent: frame.waitingEvent } : {}),
            }
            suspend(state, {
                pid: frame.holder,
                kind: "option",
                prompt: `${kagemushaLabelOf(nextCardId)}${getCard(nextCardId).name}の召喚方法を選んでください`,
                candidates: [],
                options: [...nexusOptions.map((o) => o.label), ...(canPay ? [NORMAL_PAY_LABEL] : [])],
                optionCards: [...[...seenCardIds].map((cardId) => ({ cardId, zone: "field" as const, note: "疲労させる" })), ...(canPay ? [null] : [])],
                optional: !canPay,
                ...(!canPay ? { resolveOnSkip: true as const, skipLabel: "使わない" } : {}),
                kagemusha: info,
                action: frame.action,
                selfInstanceId: frame.selfInstanceId,
                actorPid: frame.actorPid,
            })
            return
        }
        launchKagemushaSummon(state, frame, queue, currentTargetId, nextCardId, handIndex, true)
        return
    }

    // 召喚がすべて終わった：元の効果の対象を最後に召喚したスピリットのみにして再入する
    if (currentTargetId !== undefined) {
        const targetSpirit = findBattler(state.players[frame.holder], currentTargetId)
        if (targetSpirit) {
            log(state, `${getCard(targetSpirit.cardId).name}に効果の対象を変更した（${frame.kourinSource !== undefined ? "【煌空蝉】" : kagemushaLabelOf(targetSpirit.cardId)}）。`)
        }
    }
    const info: KagemushaResume = {
        holder: frame.holder,
        actorPid: frame.actorPid,
        selfInstanceId: frame.selfInstanceId,
        originalIds: frame.originalIds,
        action: frame.action,
        stage: "choose",
        presented: [],
        ...(frame.effectId !== undefined ? { effectId: frame.effectId } : {}),
        ...(frame.burst !== undefined ? { burst: frame.burst } : {}),
        ...(frame.flashEffect ? { flashEffect: true as const } : {}),
        ...(frame.sourceCardId !== undefined ? { sourceCardId: frame.sourceCardId } : {}),
        ...(frame.effectSource !== undefined ? { effectSource: frame.effectSource } : {}),
        ...(frame.recordScope !== undefined ? { recordScope: frame.recordScope } : {}),
        ...(frame.waitingEvent !== undefined ? { waitingEvent: frame.waitingEvent } : {}),
    }
    reenterOriginal(state, info, undefined, currentTargetId)
}

// コア除去の指定し直し（coreRemoveRedirect.ts）の確認で【影武者】／【煌空蝉】が選ばれたときの入口。
// 同じ指定の段で使うものを1回の確認で選ぶため、提示済みの状態から通常の流れへ渡す
export function startKagemushaPresented(state: GameState, info: KagemushaResume, presented: string[]): void {
    askAddMoreOrOrder(state, info, presented)
}

export function startKourinOriginRedirect(
    state: GameState,
    info: KagemushaResume,
    pick: NonNullable<KagemushaResume["kourinOptions"]>[number],
): void {
    launchKourinOriginRedirectSummon(state, info, pick)
}
