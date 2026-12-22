// アクセル（十二神皇編）の発揮通知（#1514）と、手札オープン手元置き→【アクセル】順次無償発揮（BS38-XX02）。
// 使ったカードを手元に置く移動そのものは redirectUsedMagic to:"tegamoto" が持ち、
// 手元に置いた直後にハンドラが accelActivated を積む（アクセル持ちのときだけ）。
// ここでは「自分のアクセルの効果発揮後」（ownKeywordActivated、keyword:"accel"）を起こすだけ。
// 主体の個体は無く、使ったカード自身も運ばない（読む節が無いため。ownMagicUsed と同じ主体なしの形）。
import { zoneCardCostAs } from "../../../../shared/cost"
import { noteCoverage } from "../../../../shared/coverage"
import { matchesPick } from "../../../../shared/rules/cardPick"
import type { EffectAction, EffectDef } from "../../type"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { emitEvent, requestCardChoice, requestChoice, resolveAction } from "../EffectModules"
import { fireFieldEventTriggers, queueHandReduced } from "../fieldEventTriggers"
import { getCard, log } from "../GameState"

type HandActivatedDef = Extract<EffectDef, { kind: "handActivated" }>

const accelActivatedHandler: ActionHandler<"accelActivated"> = (ctx) => {
    const { state, owner } = ctx
    fireFieldEventTriggers(state, owner, "ownKeywordActivated", undefined, undefined, undefined, undefined, {
        keyword: "accel",
    })
}

// すでに手元へ置いたカードの【アクセル】を発揮するため、redirectUsedMagic(to:"tegamoto") を
// 二重移動しない accelActivated に差し替える（Q1006 の pay 辞退時は到達しない性質も保つ）
function stripTegamotoForOpenAccel(action: EffectAction): EffectAction {
    if (action.type === "redirectUsedMagic") {
        return action.to === "tegamoto" ? { type: "accelActivated" } : { type: "noop" }
    }
    if (action.type === "placeSelfOnField") return { type: "noop" }
    if (action.type === "sequence" || action.type === "simultaneous") {
        return { ...action, actions: action.actions.map(stripTegamotoForOpenAccel) }
    }
    if (action.type === "if") {
        return {
            ...action,
            then: stripTegamotoForOpenAccel(action.then),
            ...(action.else !== undefined ? { else: stripTegamotoForOpenAccel(action.else) } : {}),
        }
    }
    if (action.type === "pay") return { ...action, then: stripTegamotoForOpenAccel(action.then) }
    if (action.type === "chooseActionMode") {
        return {
            ...action,
            modes: action.modes.map((m) => ({ ...m, actions: m.actions.map(stripTegamotoForOpenAccel) })),
        }
    }
    return action
}

// オープンして手元に置いたカードから、タイミング不問で発揮できる【アクセル】節を探す（Q6162）。
// 相手マジック割り込み専用（timing:"onOpponentMagicUse"）は無効化対象が無いため除外する
function findOpenAccelEntry(cardId: string): HandActivatedDef | undefined {
    return getCard(cardId).effects.find(
        (e): e is HandActivatedDef => e.kind === "handActivated" && "pay" in e.cost && e.timing !== "onOpponentMagicUse",
    )
}

// BS38-XX02 黄の起源龍デルフィニュート：
// 1) 手札から最大 upTo 枚をオープンして手元に置く（Q6161: reveal で相手にも提示）
// 2) 置いた枚数×drawPerPlaced 枚ドロー
// 3) 置いたカードの【アクセル】すべてをタイミング不問・コスト0で順次発揮（Q6162・Q6163: 複数時の順序はターンプレイヤーが決定し、1つ目の派生効果まで解決後に2つ目へ）
const openHandToTegamotoAndFireAccelsHandler: ActionHandler<"openHandToTegamotoAndFireAccels"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex, chosenOption } = ctx
    const player = state.players[owner]
    const baseAction: Extract<EffectAction, { type: "openHandToTegamotoAndFireAccels" }> = {
        type: "openHandToTegamotoAndFireAccels",
        upTo: action.upTo,
        ...(action.pick !== undefined ? { pick: action.pick } : {}),
        ...(action.drawPerPlaced !== undefined ? { drawPerPlaced: action.drawPerPlaced } : {}),
    }

    const fireOneAccelAndContinue = (cardId: string, remaining: string[]): void => {
        const card = getCard(cardId)
        const entry = findOpenAccelEntry(cardId)
        if (!entry) {
            if (remaining.length > 0) ctx.resolve({ ...baseAction, pendingAccels: remaining })
            return
        }
        noteCoverage(entry, "handActivated")
        log(state, `${player.name}は${sourceName}の効果で${card.name}の【アクセル】をコストを支払わずに発揮した。`)
        const body = stripTegamotoForOpenAccel(entry.action)
        const srcType = entry.asSpiritEffect ? "spirit" : card.type
        // Q6163：1つ目の【アクセル】と派生効果（settleDerived）をすべて解決してから2つ目へ進む
        const nextSteps: EffectAction[] = [
            { type: "settleDerived" },
            ...(remaining.length > 0 ? [{ ...baseAction, pendingAccels: remaining }] : []),
        ]
        resolveAction(
            state,
            owner,
            null,
            { type: "sequence", actions: [body, ...nextSteps] },
            undefined,
            card.colors,
            srcType,
            undefined,
            undefined,
            card.cardId,
            undefined,
            undefined,
            undefined,
            "accel",
        )
    }

    // 段階3B：選んだ1枚の【アクセル】を発揮するかの任意確認から再開
    if (action.confirmingCardId !== undefined) {
        const cardId = action.confirmingCardId
        const remaining = action.pendingAccels ?? []
        if (chosenOption === "発揮する") {
            fireOneAccelAndContinue(cardId, remaining)
            return
        }
        log(state, `${player.name}は${getCard(cardId).name}の【アクセル】を発揮しなかった。`)
        if (remaining.length > 0) ctx.resolve({ ...baseAction, pendingAccels: remaining })
        return
    }

    // 段階3A：オープンしたカードの【アクセル】を順次解決
    if (action.pendingAccels !== undefined) {
        const pending = action.pendingAccels
        if (pending.length === 0) return
        const labels = pending.map((id, i) => `${i + 1}. ${getCard(id).name}`)
        if (chosenOption !== undefined) {
            const idx = Math.max(0, labels.indexOf(chosenOption))
            const chosenId = pending[idx]!
            const rest = pending.filter((_, i) => i !== idx)
            if (state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：${getCard(chosenId).name}の【アクセル】をコストを支払わずに発揮しますか？`,
                    [],
                    true,
                    { ...baseAction, pendingAccels: rest, confirmingCardId: chosenId },
                    self,
                    "option",
                    ["発揮する", "発揮しない"],
                )
                return
            }
            fireOneAccelAndContinue(chosenId, rest)
            return
        }
        if (pending.length >= 2 && state.interactiveTargets) {
            // Q6163：複数【アクセル】の解決順はターンプレイヤーが決める
            requestChoice(
                state,
                owner,
                `${sourceName}：先に解決する【アクセル】を選んでください`,
                [],
                false,
                { ...baseAction, pendingAccels: pending },
                self,
                "option",
                labels,
                state.turnPlayer,
            )
            return
        }
        if (state.interactiveTargets) {
            const onlyId = pending[0]!
            requestChoice(
                state,
                owner,
                `${sourceName}：${getCard(onlyId).name}の【アクセル】をコストを支払わずに発揮しますか？`,
                [],
                true,
                { ...baseAction, pendingAccels: [], confirmingCardId: onlyId },
                self,
                "option",
                ["発揮する", "発揮しない"],
            )
            return
        }
        fireOneAccelAndContinue(pending[0]!, pending.slice(1))
        return
    }

    // 段階1・2：手札から最大 upTo 枚をオープンして手元に置き、置き終えたらドロー→【アクセル】発揮へ
    const placed = action.placed ?? []
    const finishPlacement = (ids: string[]): void => {
        if (ids.length === 0) {
            log(state, `${sourceName}：手元に置かなかった。`)
            return
        }
        const drawCount = ids.length * (action.drawPerPlaced ?? 0)
        const accels = ids.filter((id) => findOpenAccelEntry(id) !== undefined)
        const after: EffectAction[] = []
        if (drawCount > 0) after.push({ type: "draw", count: drawCount })
        if (accels.length > 0) after.push({ ...baseAction, pendingAccels: accels })
        if (after.length === 1) ctx.resolve(after[0]!)
        else if (after.length >= 2) ctx.resolve({ type: "sequence", actions: after })
    }

    if (chosenCardIndex !== undefined) {
        const cardId = player.hand[chosenCardIndex]
        if (
            cardId === undefined ||
            !matchesPick(cardId, action.pick, zoneCardCostAs(state, owner, getCard(cardId), "hand"), self?.cardId, state, owner)
        ) {
            finishPlacement(placed)
            return
        }
        player.hand.splice(chosenCardIndex, 1)
        player.tegamoto.push(cardId)
        queueHandReduced(state, owner, 1)
        emitEvent(state, { type: "reveal", pid: owner, cardIds: [cardId] })
        log(state, `${player.name}は${getCard(cardId).name}をオープンして手元に置いた。`)
        const next = [...placed, cardId]
        if (next.length >= action.upTo) {
            finishPlacement(next)
            return
        }
        ctx.resolve({ ...baseAction, placed: next })
        return
    }

    if (action.awaitingSkip || placed.length >= action.upTo) {
        finishPlacement(placed)
        return
    }

    const indices = player.hand
        .map((_, i) => i)
        .filter((i) =>
            matchesPick(player.hand[i]!, action.pick, zoneCardCostAs(state, owner, getCard(player.hand[i]!), "hand"), self?.cardId, state, owner),
        )
    if (indices.length === 0) {
        finishPlacement(placed)
        return
    }

    if (state.interactiveTargets) {
        requestCardChoice(
            state,
            owner,
            `${sourceName}：オープンして手元に置くカードを選んでください（残り最大${action.upTo - placed.length}枚・選ばなければ終了）`,
            "hand",
            indices,
            true,
            { ...baseAction, placed, awaitingSkip: true },
            self,
            true,
            true,
        )
        return
    }

    // 非対話：条件に合う手札を末尾から上限まで一括オープンして手元へ（決定的簡略化）
    const take = indices.slice(-Math.min(indices.length, action.upTo - placed.length))
    const ids = take.map((i) => player.hand[i]!)
    player.hand = player.hand.filter((_, i) => !take.includes(i))
    player.tegamoto.push(...ids)
    queueHandReduced(state, owner, ids.length)
    emitEvent(state, { type: "reveal", pid: owner, cardIds: [...ids] })
    log(state, `${player.name}は「${ids.map((id) => getCard(id).name).join("、")}」をオープンして手元に置いた。`)
    finishPlacement([...placed, ...ids])
}

const handlers = {
    accelActivated: accelActivatedHandler,
    openHandToTegamotoAndFireAccels: openHandToTegamotoAndFireAccelsHandler,
} satisfies Partial<ActionRegistry>

export default handlers
