// バースト条件を無視したバースト発動（BS18-016 セット中 / BS18-X05 公開中 / BS25-006 手札）
import type { ActionHandler, ActionRegistry } from "./types"
import { getCard, log, pushResumeFrames, pushSameEffectContinuation, suspend } from "../GameState"
import { requestActivationConfirm, requestCardChoice } from "../targeting"
import { activateBurstCard, burstCardIgnoresEffects, canDeclareHandIgnoredBurst, declareDiscardedBurst, declareHandIgnoredBurst, removeBurstEffectSuppression } from "../keywords/burst"
import { withBurstColor } from "../fieldEventTriggers"
import { sourceAtLevels } from "../levelRecheck"
import { matchesPick } from "./revealAction"
import { zoneCardCostAs } from "../../../../shared/cost"
import { randomId } from "../../../../shared/randomId"
import type { EffectDef, GameState } from "../../type"
import { queueHandReduced, restoreHandCardAt, takeFromHand } from "../zones/hand"

function hasKidoBurstRemovedCounter(value: unknown): boolean {
    if (value === null || typeof value !== "object") return false
    if (Array.isArray(value)) return value.some(hasKidoBurstRemovedCounter)
    if ("kidoBurstRemovedOpponentSpirits" in value) return true
    return Object.values(value).some(hasKidoBurstRemovedCounter)
}

function bindKidoBurstTrackId<T>(value: T, trackId: string): T {
    if (value === null || typeof value !== "object") return value
    if (Array.isArray(value)) return value.map((x) => bindKidoBurstTrackId(x, trackId)) as T
    const obj = value as Record<string, unknown>
    if (obj.kidoBurstRemovedOpponentSpirits === true) return { ...obj, kidoBurstRemovedOpponentSpirits: trackId } as T
    let changed = false
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) {
        const next = bindKidoBurstTrackId(v, trackId)
        if (next !== v) changed = true
        out[k] = next
    }
    return changed ? (out as T) : value
}

function clearKidoBurstRemovedCount(state: GameState, trackId: string | undefined): void {
    if (trackId === undefined || state.kidoBurstRemovedCounts === undefined) return
    delete state.kidoBurstRemovedCounts[trackId]
    if (Object.keys(state.kidoBurstRemovedCounts).length === 0) delete state.kidoBurstRemovedCounts
}

const activateBurstIgnoringConditionHandler: ActionHandler<"activateBurstIgnoringCondition"> = (ctx, action) => {
    const { state, owner, self, sourceName, sourceCardId, chosenCardIndex } = ctx
    const needsTrack = action.via === "kido" && action.then !== undefined && hasKidoBurstRemovedCounter(action.then)
    // then（BSC17-X01-3）：実際に発動できたときだけ、そのバーストの解決後に続ける。
    // バーストの解決が選択待ちで止まっていたら、burstFinish フレームの後ろへ積む
    // （pushResumeFrames は積んだ順に実行されるので、後から積んだ then が後になる）
    const runThen = (activatedCardId: string, trackId?: string): void => {
        if (action.then === undefined) return
        // 起導・煌起導の後続（「そのバースト発動後、〜」）は、発生源が場にいて発揮できるLvのときだけ（Q952・Q954）。
        // 煌起導（BS43-039）は起導扱いしない（Q6948）ので via は付けないが、後続のLv判定は同じ。
        // バースト発動自体は止めない。選択待ちが残れば再開フレームに判定を添えて運ぶ
        const guard = action.thenLevels !== undefined ? (self ? { instanceId: self.instanceId, levels: action.thenLevels } : null) : undefined
        if (guard === null) {
            clearKidoBurstRemovedCount(state, trackId)
            return
        }
        const colorBound = withBurstColor(action.then, getCard(activatedCardId).colors)
        const boundThen = trackId !== undefined ? bindKidoBurstTrackId(colorBound, trackId) : colorBound
        const thenFrame = {
            kind: "action" as const,
            selfInstanceId: self ? self.instanceId : null,
            action: boundThen,
            actorPid: owner,
            ...(guard !== undefined ? { requiresSourceAtLevels: guard } : {}),
            ...(trackId !== undefined ? { clearBurstTrackId: trackId } : {}),
        }
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [
                ...(trackId !== undefined ? [{ kind: "action" as const, selfInstanceId: null, action: { type: "settleDerived" as const }, actorPid: owner }] : []),
                thenFrame,
            ])
            return
        }
        if (trackId !== undefined) {
            ctx.resolve({ type: "settleDerived" })
            if (state.pendingChoice) {
                pushSameEffectContinuation(state, [thenFrame])
                return
            }
        }
        if (guard === undefined || sourceAtLevels(state, guard)) {
            ctx.resolve(boundThen)
        }
        clearKidoBurstRemovedCount(state, trackId)
    }
    const treatLifeFor = (id: string): number | undefined => {
        const spec = action.treatOwnLifeAs
        if (spec === undefined) return undefined
        return spec.nameContains === undefined || getCard(id).name.includes(spec.nameContains) ? spec.value : undefined
    }
    if (action.from === "revealed") {
        ctx.resolve(
            {
                type: "moveCards",
                from: "revealed",
                count: 1,
                dest: "activateBurst",
                ignoreBurstCondition: true,
                ...(action.optional ? { optional: true as const } : {}),
                pick: { ...action.filter, hasBurst: true },
            },
            { sourceColors: ctx.srcColors, sourceType: ctx.srcType },
        )
        return
    }
    if (action.from === "discarded") {
        if (action.side === "opponent") {
            const oppTrash = state.players[ctx.opp].trashCards
            const pool = action.cardId !== undefined ? [action.cardId] : (self?.burstsDiscardedBySelf ?? [])
            const candidates = [...new Set(pool)].filter((id) => {
                const inOppTrash = oppTrash.includes(id) || (state.declaredBursts ?? []).some((d) => d.pid === ctx.opp && d.origin === "trash" && !d.stayInTrash && d.cardId === id)
                if (!inOppTrash) return false
                const entry = getCard(id).effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst")
                return entry !== undefined && matchesPick(id, action.filter)
            })
            if (candidates.length === 0) {
                log(state, `${sourceName}：発動できる破棄された相手のバーストがなかった。`)
                return
            }
            let picked = candidates[0]!
            if (candidates.length > 1 && state.interactiveTargets) {
                if (ctx.chosenOption !== undefined) {
                    const matched = candidates.find((id) => getCard(id).name === ctx.chosenOption)
                    if (matched !== undefined) picked = matched
                } else {
                    suspend(state, {
                        pid: owner,
                        kind: "option",
                        prompt: `${sourceName}：発動する相手のバーストを選んでください`,
                        candidates: [],
                        options: candidates.map((id) => getCard(id).name),
                        optionCards: candidates.map((cardId) => ({ cardId, zone: "burst" as const })),
                        optional: true,
                        action,
                        selfInstanceId: self ? self.instanceId : null,
                    })
                    return
                }
            }
            // BS34-054-3（Q5715）：activateWhenDiscardedByOpponent を持つ札でも相手とは別に自分が宣言できる。
            // 即解決せず declaredBursts へ積み、同時宣言時は applyDeclaredBursts でブロック側を先に解決する
            declareDiscardedBurst(state, owner, picked, {
                cardOwnerPid: ctx.opp,
                ...(action.stayInTrash ? { stayInTrash: true as const } : {}),
            })
            return
        }
        // 相手によって破棄されたばかりのセット中のバースト（BS28-040-1）。cardId は出来事が運んできたもの（bindEventAction が結ぶ）
        const cardId = action.cardId
        if (cardId === undefined || !state.players[owner].trashCards.includes(cardId)) {
            log(state, `${sourceName}：破棄されたバーストが見つからなかった。`)
            return
        }
        const burstEntry = getCard(cardId).effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst")
        if (!burstEntry || !matchesPick(cardId, action.filter)) {
            log(state, `${sourceName}：発動できるバーストがなかった。`)
            return
        }
        // カード自身に「相手によって破棄されたとき発動できる」がある札は、カード自身の経路で確認済み（する・しないを問わず）なので、ここでは何もしない（発動は1回だけ）
        if (burstEntry.activateWhenDiscardedByOpponent) return
        // 即解決はせず、宣言だけする（適用は applyDeclaredBursts が、発揮中の効果が終わってから行う。Q474・Q5062）
        declareDiscardedBurst(state, owner, cardId)
        return
    }
    if (action.from === "handOrSet") {
        // F47-42：「自分の手札にあるかセットしている〜のバースト1つを発動できる」。
        // 候補が片側だけならその経路へ、両方あれば持ち主が発動元を選ぶ（断ることもできる）
        const player = state.players[owner]
        const handOk = player.hand.some(
            (cardId) => getCard(cardId).effects.some((e) => e.kind === "burst") && matchesPick(cardId, { ...action.filter, hasBurst: true }, zoneCardCostAs(state, owner, getCard(cardId), "hand")),
        )
        const setId = player.burst
        const setOk =
            setId !== null &&
            !burstCardIgnoresEffects(state, owner, setId, owner) &&
            getCard(setId).effects.some((e) => e.kind === "burst") &&
            matchesPick(setId, action.filter)
        if (!handOk && !setOk) {
            log(state, `${sourceName}：発動できるバーストがなかった。`)
            return
        }
        const HAND_OPTION = "手札にあるバーストを発動する"
        const SET_OPTION = "セットしているバーストを発動する"
        if (handOk && setOk && state.interactiveTargets && ctx.chosenOption === undefined) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：発動するバーストを選んでください`,
                candidates: [],
                options: [HAND_OPTION, SET_OPTION],
                optional: true,
                action,
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        const useSet = setOk && (!handOk || ctx.chosenOption === SET_OPTION)
        ctx.resolve(useSet ? { ...action, from: "set" } : { ...action, from: "hand" })
        return
    }
    if (action.from === "hand") {
        const player = state.players[owner]
        // 手札の候補＝バースト効果を持ち、filter（色など）に合うカード
        const isMatch = (cardId: string): boolean => getCard(cardId).effects.some((e) => e.kind === "burst") && matchesPick(cardId, { ...action.filter, hasBurst: true }, zoneCardCostAs(state, owner, getCard(cardId), "hand"))
        const indices: number[] = []
        for (let i = 0; i < player.hand.length; i++) if (isMatch(player.hand[i]!)) indices.push(i)
        // count:"any"（BS38-X06【ソウルドライブ】・Q19472〜Q19474）：
        // 手札のバーストを好きなだけ1枚ずつ宣言し、即解決せず declaredBursts へ積む。
        // 他のアタック時効果等がすべて終わった後に applyDeclaredBursts が宣言順で1枚ずつ解決する
        if (action.count === "any") {
            const isDeclarable = (cardId: string): boolean => isMatch(cardId) && canDeclareHandIgnoredBurst(state, owner, cardId)
            if (chosenCardIndex !== undefined) {
                const cardId = player.hand[chosenCardIndex]
                if (cardId !== undefined && isDeclarable(cardId)) {
                    declareHandIgnoredBurst(state, owner, cardId)
                    const nextAction = { ...action, confirmed: true as const }
                    const restIndices: number[] = []
                    for (let i = 0; i < player.hand.length; i++) if (isDeclarable(player.hand[i]!)) restIndices.push(i)
                    if (restIndices.length === 0) return
                    if (state.pendingChoice) {
                        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, action: nextAction, actorPid: owner }])
                        return
                    }
                    requestCardChoice(state, owner, `${sourceName}：発動するバーストを持つカードを選んでください（選ばずに終了できます）`, "hand", restIndices, true, nextAction, self, true)
                }
                return
            }
            const declarableIndices = indices.filter((i) => canDeclareHandIgnoredBurst(state, owner, player.hand[i]!))
            if (declarableIndices.length === 0) {
                if (!action.confirmed) log(state, `${sourceName}：手札に発動できるバーストがなかった。`)
                return
            }
            if (state.interactiveTargets) {
                requestCardChoice(state, owner, `${sourceName}：発動するバーストを持つカードを選んでください（選ばずに終了できます）`, "hand", declarableIndices, true, { ...action, confirmed: true }, self, true)
                return
            }
            // 非対話：手札の先頭から順に発動できるバーストをすべて宣言する
            const cardIds = declarableIndices.map((i) => player.hand[i]!)
            for (const cardId of cardIds) {
                if (!player.hand.includes(cardId)) continue
                declareHandIgnoredBurst(state, owner, cardId)
                if (state.pendingChoice) {
                    pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, action: { ...action, confirmed: true }, actorPid: owner }])
                    return
                }
            }
            return
        }
        if (indices.length === 0) {
            log(state, `${sourceName}：手札に発動できるバーストがなかった。`)
            return
        }
        const idx = action.handIndex ?? chosenCardIndex ?? (state.interactiveTargets ? undefined : indices[0])
        if (idx === undefined) {
            // 選んだ時点で発動の意思を聞いたことになるので、再入では確認を挟まずに発動する
            requestCardChoice(state, owner, `${sourceName}：発動するバーストを持つカードを選んでください`, "hand", indices, action.optional === true, { ...action, confirmed: true }, self, action.optional === true)
            return
        }
        const cardId = player.hand[idx]
        if (cardId === undefined || !isMatch(cardId)) {
            log(state, `${sourceName}：発動できるバーストがなかった。`)
            return
        }
        if (action.optional && !action.confirmed && state.interactiveTargets) {
            requestActivationConfirm(state, owner, `${sourceName}：${getCard(cardId).name}のバーストを、バースト条件を無視して発動しますか？`, { ...action, handIndex: idx, confirmed: true }, self, undefined, { sourceCardId })
            return
        }
        takeFromHand(state, owner, idx, { noReduceReason: "tempProxy" })
        const trackId = needsTrack ? randomId() : undefined
        if (!activateBurstCard(state, owner, cardId, "hand", true, false, action.via, action.targetAll, ctx.srcType, treatLifeFor(cardId), trackId)) {
            restoreHandCardAt(state, owner, idx, cardId)
            log(state, `${sourceName}：${getCard(cardId).name}は発動を禁じられているため発動できなかった。`)
            return
        }
        queueHandReduced(state, owner, 1)
        runThen(cardId, trackId)
        return
    }
    const cardId = state.players[owner].burst
    // 払ったスピリットとの関係（maxCostAsPaid・sameColorAsPaid）は pay が値に置き換え済み
    if (cardId === null || burstCardIgnoresEffects(state, owner, cardId, owner) || !getCard(cardId).effects.some((e) => e.kind === "burst") || !matchesPick(cardId, action.filter)) {
        log(state, `${sourceName}：発動できるバーストがなかった。`)
        return
    }
    if (action.optional && !action.confirmed && state.interactiveTargets) {
        requestActivationConfirm(state, owner, `${sourceName}：${getCard(cardId).name}のバーストを、バースト条件を無視して発動しますか？`, { ...action, confirmed: true }, self, undefined, { sourceCardId })
        return
    }
    const trackId = needsTrack ? randomId() : undefined
    let suppressionId: string | undefined
    if (action.from === "set" && action.suppressOpponentUntilAfterBurst !== undefined) {
        suppressionId = randomId()
        const srcCard = sourceCardId !== undefined ? getCard(sourceCardId) : undefined
        const sup = {
            id: suppressionId,
            stopperPid: owner,
            cardTypes: action.suppressOpponentUntilAfterBurst.cardTypes,
            maxCost: action.suppressOpponentUntilAfterBurst.maxCost,
            ...(srcCard !== undefined
                ? {
                      source: {
                          type: ctx.srcType ?? srcCard.type,
                          colors: ctx.srcColors ?? srcCard.colors,
                          ...(self ? { instanceId: self.instanceId } : {}),
                          cardId: srcCard.cardId,
                      },
                  }
                : {}),
        }
        state.burstEffectSuppressions = state.burstEffectSuppressions ? [...state.burstEffectSuppressions, sup] : [sup]
    }
    const unpreventable =
        action.from === "set" &&
        action.unpreventableIfMatch !== undefined &&
        matchesPick(cardId, action.unpreventableIfMatch, undefined, undefined, state, owner)
            ? (true as const)
            : undefined
    if (!activateBurstCard(state, owner, cardId, "set", true, false, action.via, action.targetAll, ctx.srcType, treatLifeFor(cardId), trackId, suppressionId, unpreventable)) {
        removeBurstEffectSuppression(state, suppressionId)
        log(state, `${sourceName}：${getCard(cardId).name}は発動を禁じられているため発動できなかった。`)
        return
    }
    runThen(cardId, trackId)
}

const handlers = {
    activateBurstIgnoringCondition: activateBurstIgnoringConditionHandler,
} satisfies Partial<ActionRegistry>

export default handlers
