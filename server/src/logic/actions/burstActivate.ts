// バースト条件を無視したバースト発動（BS18-016 セット中 / BS18-X05 公開中 / BS25-006 手札）
import type { ActionHandler, ActionRegistry } from "./types"
import { getCard, log, pushResumeFrames, pushSameEffectContinuation, suspend } from "../GameState"
import { requestActivationConfirm, requestCardChoice } from "../targeting"
import { activateBurstCard, declareDiscardedBurst } from "../keywords/burst"
import { withBurstColor } from "../fieldEventTriggers"
import { sourceAtLevels } from "../levelRecheck"
import { matchesPick } from "./revealAction"
import { zoneCardCostAs } from "../../../../shared/cost"
import type { EffectDef, GameState } from "../../type"

const activateBurstIgnoringConditionHandler: ActionHandler<"activateBurstIgnoringCondition"> = (ctx, action) => {
    const { state, owner, self, sourceName, sourceCardId, chosenCardIndex } = ctx
    // then（BSC17-X01-3）：実際に発動できたときだけ、そのバーストの解決後に続ける。
    // バーストの解決が選択待ちで止まっていたら、burstFinish フレームの後ろへ積む
    // （pushResumeFrames は積んだ順に実行されるので、後から積んだ then が後になる）
    const runThen = (activatedCardId: string): void => {
        if (action.then === undefined) return
        // 起導の後続（「そのバースト発動後、〜」）は、発生源が場にいて発揮できるLvのときだけ（Q952・Q954）。
        // バースト発動自体は止めない。選択待ちが残れば再開フレームに判定を添えて運ぶ
        const guard = action.via === "kido" && action.thenLevels !== undefined ? (self ? { instanceId: self.instanceId, levels: action.thenLevels } : null) : undefined
        if (guard === null) return
        const boundThen = withBurstColor(action.then, getCard(activatedCardId).colors)
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, action: boundThen, actorPid: owner, ...(guard !== undefined ? { requiresSourceAtLevels: guard } : {}) }])
        } else if (guard === undefined || sourceAtLevels(state, guard)) {
            ctx.resolve(boundThen)
        }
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
                if (!oppTrash.includes(id)) return false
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
    if (action.from === "hand") {
        const player = state.players[owner]
        // 手札の候補＝バースト効果を持ち、filter（色など）に合うカード
        const isMatch = (cardId: string): boolean => getCard(cardId).effects.some((e) => e.kind === "burst") && matchesPick(cardId, { ...action.filter, hasBurst: true }, zoneCardCostAs(state, owner, getCard(cardId), "hand"))
        const indices: number[] = []
        for (let i = 0; i < player.hand.length; i++) if (isMatch(player.hand[i]!)) indices.push(i)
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
        player.hand.splice(idx, 1)
        if (!activateBurstCard(state, owner, cardId, true, false, action.via, action.targetAll, ctx.srcType, treatLifeFor(cardId))) {
            player.hand.splice(idx, 0, cardId)
            log(state, `${sourceName}：${getCard(cardId).name}は発動を禁じられているため発動できなかった。`)
            return
        }
        runThen(cardId)
        return
    }
    const cardId = state.players[owner].burst
    // 払ったスピリットとの関係（maxCostAsPaid・sameColorAsPaid）は pay が値に置き換え済み
    if (cardId === null || !getCard(cardId).effects.some((e) => e.kind === "burst") || !matchesPick(cardId, action.filter)) {
        log(state, `${sourceName}：発動できるバーストがなかった。`)
        return
    }
    if (action.optional && !action.confirmed && state.interactiveTargets) {
        requestActivationConfirm(state, owner, `${sourceName}：${getCard(cardId).name}のバーストを、バースト条件を無視して発動しますか？`, { ...action, confirmed: true }, self, undefined, { sourceCardId })
        return
    }
    if (!activateBurstCard(state, owner, cardId, true, false, action.via, action.targetAll, ctx.srcType, treatLifeFor(cardId))) {
        log(state, `${sourceName}：${getCard(cardId).name}は発動を禁じられているため発動できなかった。`)
        return
    }
    runThen(cardId)
}

const handlers = {
    activateBurstIgnoringCondition: activateBurstIgnoringConditionHandler,
} satisfies Partial<ActionRegistry>

export default handlers
