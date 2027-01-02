// アクセル（十二神皇編）の発揮通知（#1514）と、手札オープン手元置き→【アクセル】順次無償発揮（BS38-XX02）。
// 使ったカードを手元に置く移動そのものは redirectUsedMagic to:"tegamoto" が持ち、
// 手元に置いた直後にハンドラが accelActivated を積む（アクセル持ちのときだけ）。
// ここでは「自分のアクセルの効果発揮後」（ownKeywordActivated、keyword:"accel"）を起こすだけ。
// 主体の個体は無く、使ったカード自身も運ばない（読む節が無いため。ownMagicUsed と同じ主体なしの形）。
import { isSelfInBattle, zoneCardCostAs } from "../../../../shared/cost"
import { noteCoverage } from "../../../../shared/coverage"
import { accelNeedsCostDenial, cardHasAccel, effectSources, isAttacking } from "../../../../shared/rules"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { entryActive } from "../../../../shared/rules/effectStop"
import { unknownCondition } from "../../../../shared/unknownCondition"
import type { CardData, CardInstance, EffectAction, EffectDef, GameState, PlayerId } from "../../type"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { emitEvent, requestCardChoice, requestChoice, resolveAction } from "../EffectModules"
import { fireFieldEventTriggers, queueHandReduced } from "../fieldEventTriggers"
import { notifyHandPlacedToTegamotoByEffect } from "../handDiscardSelf"
import { currentLevel, findInstanceAnywhere, getCard, log, pushResumeFrames } from "../GameState"
import { keywordActivatedHandItems } from "../handFreeSummon"
import { MAGIC_REPEAT_OPTIONS } from "../magic/resolve"
import { findUsableAccelEntry, stripTegamotoForAccel } from "./accelUse"
import { collectOpponentUsedMagicOrAccelRebirths, resolveWithRebirths } from "../rebirth"

type HandActivatedDef = Extract<EffectDef, { kind: "handActivated" }>

const accelActivatedHandler: ActionHandler<"accelActivated"> = (ctx, action) => {
    const { state, owner } = ctx
    resolveWithRebirths(state, "ownKeywordActivated", collectOpponentUsedMagicOrAccelRebirths(state, owner), (collect) => {
        fireFieldEventTriggers(
            state,
            owner,
            "ownKeywordActivated",
            undefined,
            undefined,
            undefined,
            undefined,
            {
                keyword: "accel",
                keywordCardId: action.cardId,
            },
            undefined,
            keywordActivatedHandItems(state, owner, "accel"),
            undefined,
            true,
            collect,
        )
    })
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
        const entry = findUsableAccelEntry(state, owner, cardId)
        if (!entry) {
            if (remaining.length > 0) ctx.resolve({ ...baseAction, pendingAccels: remaining })
            return
        }
        noteCoverage(entry, "handActivated")
        log(state, `${player.name}は${sourceName}の効果で${card.name}の【アクセル】をコストを支払わずに発揮した。`)
        const body = stripTegamotoForAccel(entry.action, cardId, true)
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
                undefined,
                { optionCards: pending.map((cardId) => ({ cardId, zone: "reveal" as const })) },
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
        const accels = ids.filter((id) => findUsableAccelEntry(state, owner, id) !== undefined && accelNeedsCostDenial(getCard(id), 0) === null)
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
        notifyHandPlacedToTegamotoByEffect(state, owner, [cardId], owner, ctx.srcInstanceId, { sourceCardId: ctx.sourceCardId, sourceType: ctx.srcType })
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
    notifyHandPlacedToTegamotoByEffect(state, owner, ids, owner, ctx.srcInstanceId, { sourceCardId: ctx.sourceCardId, sourceType: ctx.srcType })
    finishPlacement([...placed, ...ids])
}

// 使用者 pid のフィールドにある、有効な kind:"accelRepeatGrant" の発生源（F31：BS40-RV010-2・F43-47：BS43-056-3）
function findAccelRepeatGrantSource(state: GameState, pid: PlayerId): { source: CardInstance; oncePerBattle: boolean } | null {
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "accelRepeatGrant") continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (effect.condition === "selfInBattle") {
                if (!isSelfInBattle(state, source.instanceId)) continue
            } else if (effect.condition === "selfIsAttacking") {
                if (!isAttacking(state, source.instanceId)) continue
            } else {
                unknownCondition("accelRepeatGrant.condition", effect.condition)
                continue
            }
            if (effect.oncePerBattle && (!state.battle || (state.battle.oncePerBattleMagicFreeUsed ?? []).includes(source.instanceId))) continue
            noteCoverage(effect, "accelRepeatGrant")
            return { source, oncePerBattle: effect.oncePerBattle }
        }
    }
    return null
}

// 手札の【アクセル】を1枚使ったときの、付与の消費。「1枚を無償で使い、その効果をもう1度」は同じ1枚の話なので、
// oncePerBattle: true の権利は最初に使った1枚で使い切る（断っても、2枚目には付かない）。oncePerBattle: false（BS43-056-3）は消費しない。
// 戻り値＝もう1度の発生源（解決の前に決めておく）
export function takeAccelGrants(state: GameState, pid: PlayerId, card: CardData, accelFree: { sourceInstanceId: string } | null): CardInstance | null {
    const repeat = cardHasAccel(card) ? findAccelRepeatGrantSource(state, pid) : null
    if (!state.battle) return repeat?.source ?? null
    const used = (state.battle.oncePerBattleMagicFreeUsed ??= [])
    const freeSource = accelFree === null ? undefined : findInstanceAnywhere(state, accelFree.sourceInstanceId)
    const freeOnce =
        freeSource !== undefined &&
        getCard(freeSource.cardId).effects.some(
            (e) => e.kind === "magicFreeGrant" && (e.scope === "allAccelHand" || e.scope === "allMagicAndAccelHand") && e.oncePerBattle === true,
        )
    for (const source of [freeOnce ? freeSource : undefined, repeat?.oncePerBattle ? repeat.source : undefined]) {
        if (source && !used.includes(source.instanceId)) used.push(source.instanceId)
    }
    return repeat?.source ?? null
}

// 【アクセル】の解決の直後に、もう1度発揮するかの確認へ進む（解決が選択待ちなら、そのあとに回す）
export function repeatAccelAfter(state: GameState, pid: PlayerId, cardId: string, effectId: string, repeatSource: CardInstance | null): void {
    if (repeatSource === null || state.winner) return
    const action = { type: "accelRepeatAfter" as const, cardId, effectId, sourceInstanceId: repeatSource.instanceId }
    if (state.pendingChoice) pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: pid, action }])
    else resolveAction(state, pid, null, action)
}

// F31（BS40-RV010-2）：【アクセル】の効果発揮後、手元でもう1度だけ同じ効果を発揮する（Q6439）。
// もう1度の前にカードが手札やデッキなど非公開の場所へ移っていれば発揮しない（Q6440）
const accelRepeatAfterHandler: ActionHandler<"accelRepeatAfter"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    if (state.winner) return
    const player = state.players[owner]
    const card = getCard(action.cardId)
    const effect = card.effects.find(
        (e): e is HandActivatedDef => e.kind === "handActivated" && e.id === action.effectId,
    )
    if (!effect) return
    // Q6440：手元に無い（デッキや手札に戻り非公開情報になった等）ならもう1度発揮しない
    if (!player.tegamoto.includes(action.cardId)) {
        log(state, `${card.name}は手元にないため、【アクセル】の効果をもう1度発揮できなかった。`)
        return
    }
    const repeatSource = findInstanceAnywhere(state, action.sourceInstanceId)
    if (action.confirmed !== true && state.interactiveTargets) {
        const sourceLabel = repeatSource ? getCard(repeatSource.cardId).name : "効果"
        requestChoice(
            state,
            owner,
            `${sourceLabel}：${card.name}の【アクセル】の効果をもう1度発揮しますか？`,
            [],
            false,
            { ...action, confirmed: true },
            repeatSource ?? null,
            "option",
            MAGIC_REPEAT_OPTIONS,
        )
        return
    }
    if (action.confirmed === true) {
        if (chosenOption === MAGIC_REPEAT_OPTIONS[1]) {
            log(state, `${card.name}の【アクセル】の効果をもう1度は発揮しなかった。`)
            return
        }
        if (chosenOption !== MAGIC_REPEAT_OPTIONS[0]) {
            unknownCondition("accelRepeatAfter.chosenOption", chosenOption as never)
            return
        }
    }
    log(state, `${card.name}の【アクセル】の効果をもう1度発揮する（手元）。`)
    // Q6439：手元で発揮するため、手元置き（redirectUsedMagic to:"tegamoto"）は二重移動しない accelActivated に差し替える
    const body = stripTegamotoForAccel(effect.action, card.cardId, true)
    const srcType = effect.asSpiritEffect ? "spirit" : card.type
    resolveAction(
        state,
        owner,
        null,
        body,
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

const handlers = {
    accelActivated: accelActivatedHandler,
    accelRepeatAfter: accelRepeatAfterHandler,
    openHandToTegamotoAndFireAccels: openHandToTegamotoAndFireAccelsHandler,
} satisfies Partial<ActionRegistry>

export default handlers
